import { localToday } from '../core/local-time';
import { statusDockSessionKey } from './status-dock-card-content';
import type { TrackerSession } from '../types/tracker';
import { getRecentModifiedTasks, getTaskSearchBoxRecentModifiedCutoff } from './task-search-box-integration';
import type { IndexedTask } from '../types/fields';
import { isStatusDockSectionEnabled } from '../types/status-dock-sections';
import { Component, Notice, type App, type WorkspaceContainer, type WorkspaceLeaf } from 'obsidian';
import type { OperonIndexer } from '../indexer/indexer';
import type { TimeTracker } from '../systems/time-tracker';
import { canSelectFlowTimeTask, type FlowTimeBreakController } from '../systems/flow-time-break';
import { resolveStatusDockClickAction, type OperonSettings, type StatusDockPosition, type TaskFinderResultBehavior } from '../types/settings';
import { UpcomingTaskStatusModel } from '../core/upcoming-task-status';
import { getOwnerWindow } from '../core/dom-compat';
import type { FlowTimeControls } from '../systems/flow-time-controls';
import { resolveFlowTimeRenderedState } from '../systems/flow-time-optimistic';
import type { ActiveTrackerState } from '../types/tracker';
import { getNativeLightboxLeaves } from './native-lightbox-lifecycle';
import { t } from '../core/i18n';
import { StatusDockSessionCard, type StatusDockSessionActions } from './status-dock-session-card';
import { StatusDockTaskList } from './status-dock-task-list';
import { buildStatusDockTaskScopes, type StatusDockTaskScopes } from './status-dock-task-scope';
import { resolveStatusDockCalendar, StatusDockWidget, type StatusDockAlert, type StatusDockSnapshot } from './status-dock-widget';
import { getTaskDisplayTitle } from '../core/task-display-title';

interface StatusDockDependencies {
	toggleTaskTimer: (taskId: string, canCommit: () => boolean) => Promise<boolean>;
	indexer: Pick<OperonIndexer, 'getTask' | 'getAllTasks' | 'getGeneration'>;
	timeTracker: TimeTracker;
	breakController: FlowTimeBreakController;
	flowTimeControls: Pick<FlowTimeControls, 'mode' | 'minutes' | 'setMode' | 'subscribe' | 'begin' | 'editable'>;
 startHistoryTimer?: (id: string, canCommit: () => boolean) => Promise<boolean>;
 getPinnedTasks?: () => IndexedTask[];
 getPinnedGeneration?: () => number;
 subscribePinned?: (listener: () => void) => () => void;
	getSettings: () => OperonSettings;
	savePosition: (position: StatusDockPosition | null) => void;
	sessionActions?: Omit<StatusDockSessionActions, 'openTask'>;
	openTask: (taskId: string, anchor: HTMLElement, behavior: TaskFinderResultBehavior) => Promise<void>;
	openTaskSource: (taskId: string) => Promise<void>;
	pickTrackerTask: () => Promise<string | null>;
	openConflicts: () => void;
	startTimerForTask: (taskId: string, canCommit: () => boolean) => Promise<boolean>;
	createTrackerTask: (canUse: () => boolean) => Promise<string | null>;
}
interface DockWindow {
	widget: StatusDockWidget;
	sessionCard?: StatusDockSessionCard;
	taskList?: StatusDockTaskList;
	host: HTMLElement | null;
	leaf: WorkspaceLeaf | null;
	dispose: () => void;
}

/** Public workspace roots exclude sidebars; owned lightbox leaves never become hosts. */
export function isStatusDockLeaf(app: App, leaf: WorkspaceLeaf): boolean {
	const el = leaf.view.containerEl;
	return el.isConnected && !leaf.getContainer().win.closed && !getNativeLightboxLeaves(app).includes(leaf)
		&& !el.closest('.operon-task-media-lightbox')
		&& leaf.getRoot() === leaf.getContainer() && el.ownerDocument === leaf.getContainer().doc;
}

export class OperonStatusDock extends Component {
	private readonly windows = new Map<WorkspaceContainer, DockWindow>();
	private readonly recent = new Map<WorkspaceContainer, WorkspaceLeaf>();
	private readonly upcoming: UpcomingTaskStatusModel;
	private readonly owner: Window;
	private alert: StatusDockAlert = { state: 'hidden', count: 0 };
	private refreshTimer: number | null = null;
	private disposed = false;
	private visible: boolean;
	private scopeCacheKey = '';
	private scopeCache: StatusDockTaskScopes = { overdue: [], today: [] };
 private historyCacheKey = '';
 private historyRevision = 0;
 private historyCache: TrackerSession[] = [];
	private scopeTimer: number | null = null;
	private action: Promise<void> | null = null;
	private presentation: ((state: StatusDockSnapshot) => StatusDockSnapshot) | null = null;

	constructor(private readonly app: App, private readonly dependencies: StatusDockDependencies) {
		super();
		this.visible = dependencies.getSettings().statusDockVisible !== false;
		this.owner = getOwnerWindow(app.workspace.containerEl);
		this.upcoming = new UpcomingTaskStatusModel(dependencies.indexer, () => {
   const settings = dependencies.getSettings();
   return { ...settings, upcomingShowStatusBar: isStatusDockSectionEnabled(settings.statusDockSections, 'ongoing') || isStatusDockSectionEnabled(settings.statusDockSections, 'upcoming'), upcomingCountdownDisplay: 'seconds' };
  }, () => {},
			(callback, delay) => { const id = this.owner.setTimeout(callback, delay); return () => this.owner.clearTimeout(id); }, undefined, true);
	}

	onload(): void {
  const unsubscribePinned = this.dependencies.subscribePinned?.(() => this.renderWidgets());
  if (unsubscribePinned) this.register(unsubscribePinned);
		const { workspace } = this.app;
		this.register(this.upcoming.subscribe(() => this.renderWidgets()));
		this.register(this.dependencies.timeTracker.subscribe(event => {
			if (this.disposed) return;
			if (event === 'tick') {
				const snapshot = this.snapshot();
				for (const { widget } of this.windows.values()) widget.updateTrackerReading(snapshot);
				return;
			}
			if (event === 'history') this.historyRevision++;
			this.renderWidgets();
		}));
		const unsubscribeSessions = this.dependencies.timeTracker.subscribeSessionCreated?.(session => {
			if (this.disposed || !this.visible) return;
			for (const context of this.windows.values()) if (!context.widget.slot.hidden) { if (context.taskList) context.taskList.showSession(session); else context.sessionCard?.show(session); }
		});
		if (unsubscribeSessions) this.register(unsubscribeSessions);
		this.register(this.dependencies.breakController.subscribe(() => this.renderWidgets()));
		this.register(this.dependencies.flowTimeControls.subscribe(() => this.renderWidgets()));
		this.registerEvent(workspace.on('active-leaf-change', leaf => {
			if (leaf && isStatusDockLeaf(this.app, leaf)) this.recent.set(leaf.getContainer(), leaf);
			this.scheduleReconcile();
		}));
		this.registerEvent(workspace.on('layout-change', () => this.scheduleReconcile()));
		this.registerEvent(workspace.on('window-open', () => this.scheduleReconcile()));
		this.registerEvent(workspace.on('window-close', container => {
			this.removeWindow(container); this.scheduleReconcile();
		}));
		workspace.onLayoutReady(() => { if (!this.disposed) this.refresh(); });
		this.refresh();
		this.refreshScopesOnClock();
	}

	private refreshScopesOnClock(): void {
		if (this.disposed) return;
		this.renderWidgets();
		this.scopeTimer = this.owner.setTimeout(() => this.refreshScopesOnClock(), 60_000);
	}

	refresh(): void {
		if (this.disposed) return;
		this.applyVisibility();
		this.upcoming.refresh();
		this.reconcile();
	}

	private applyVisibility(): void {
		const visible = this.dependencies.getSettings().statusDockVisible !== false;
		if (this.visible === visible) return;
		this.visible = visible;
		for (const { widget, sessionCard, taskList } of this.windows.values()) {
			widget.setVisible(this.visible);
			if (!this.visible) { taskList?.close(false); sessionCard?.clear(); }
		}
	}

	setDuplicateAlert(state: StatusDockAlert['state'], count = 0): void {
		if (this.alert.state === state && this.alert.count === count) return;
		this.alert = { state, count };
		this.renderWidgets();
	}

	onunload(): void {
		if (this.scopeTimer !== null) this.owner.clearTimeout(this.scopeTimer);
		this.scopeTimer = null;
		this.scopeCache = { overdue: [], today: [] };
		this.disposed = true;
		this.presentation = null;
		if (this.refreshTimer !== null) this.owner.clearTimeout(this.refreshTimer);
		this.refreshTimer = null;
		this.upcoming.destroy();
		for (const container of [...this.windows.keys()]) this.removeWindow(container);
	}

	private scheduleReconcile(): void {
		if (this.disposed || this.refreshTimer !== null) return;
		this.refreshTimer = this.owner.setTimeout(() => { this.refreshTimer = null; this.reconcile(); }, 0);
	}

	private reconcile(): void {
		if (this.disposed) return;
		// Keep each dock owned by its window even when active leaves move.
		for (const [container, context] of this.windows) {
			if (context.widget.slot.ownerDocument !== container.doc) this.removeWindow(container);
		}
		const candidates = new Map<WorkspaceContainer, WorkspaceLeaf[]>();
		this.app.workspace.iterateAllLeaves(leaf => {
			if (!isStatusDockLeaf(this.app, leaf)) return;
			const container = leaf.getContainer();
			const leaves = candidates.get(container) ?? []; leaves.push(leaf); candidates.set(container, leaves);
		});
		for (const container of [...this.windows.keys()]) if (!candidates.has(container)) this.removeWindow(container);
		for (const [container, leaves] of candidates) {
			const mostRecent = this.app.workspace.getMostRecentLeaf(container);
			const remembered = this.recent.get(container);
			const leaf = mostRecent && leaves.includes(mostRecent) ? mostRecent
				: remembered && leaves.includes(remembered) ? remembered : leaves[0];
			this.recent.set(container, leaf);
			let context = this.windows.get(container);
			if (context && context.widget.slot.ownerDocument !== container.doc) { this.removeWindow(container); context = undefined; }
			if (!context) { context = this.createWindow(container); this.windows.set(container, context); }
			const host = container.doc.body;
			if (context.host !== host || context.widget.slot.parentElement !== host) {
				context.widget.closeTooltips();
				context.host = host; context.leaf = leaf;
				host.appendChild(context.widget.slot);
			}
			context.leaf = leaf;
			this.updateViewport(container, context.widget);
		}
		this.renderWidgets();
	}

	private createWindow(container: WorkspaceContainer): DockWindow {
		const { flowTimeControls } = this.dependencies;
		const widget = new StatusDockWidget(container.doc, {
			startTask: (taskId, anchor) => this.startCalendarTask(taskId, anchor),
			openTracker: (anchor, inNewTab) => this.openTracker(anchor, inNewTab),
			toggleTimer: () => this.toggleTimer(),
			toggleTimerMode: () => flowTimeControls.setMode(flowTimeControls.mode === 'flowtime' ? 'tracktime' : 'flowtime'),
			toggleBreak: anchor => this.activateSecondaryAction(anchor),
			createTask: anchor => this.createDockTask(anchor),
			findTask: anchor => this.selectTaskForTimer(anchor),
			openUpcoming: (anchor, inNewTab) => this.runAction(async () => {
				const task = this.upcoming.getSnapshot().task;
				if (task) await this.openTaskFromDock(task.operonId, anchor, inNewTab);
			}),
			openCurrentTask: (taskId, anchor, inNewTab) => this.runAction(async () => {
				const task = this.upcoming.getSnapshot().ongoing?.find(candidate => candidate.operonId === taskId);
				if (task) await this.openTaskFromDock(task.operonId, anchor, inNewTab);
			}),
			openNextUpcoming: (anchor, inNewTab) => this.runAction(async () => {
				const task = resolveStatusDockCalendar(this.upcoming.getSnapshot()).future?.task;
				if (task) await this.openTaskFromDock(task.operonId, anchor, inNewTab);
			}),
			openConflicts: this.dependencies.openConflicts,
		}, error => { console.warn('Operon: status dock action failed', error); new Notice(t('notifications', 'taskSaveFailed')); },
		flowTimeControls, this.dependencies.getSettings().statusDockPosition);
		widget.setVisible(this.visible);
		const context: DockWindow = { widget, host: null, leaf: null, dispose: () => {} };
		if (this.dependencies.sessionActions) context.sessionCard = new StatusDockSessionCard(widget.root, {
			onVisibilityChange: visible => widget.setDialObscured('session-card', visible),
			getSettings: this.dependencies.getSettings, getTask: id => this.dependencies.indexer.getTask(id),
			getSessions: id => this.dependencies.timeTracker.getTaskSessions(id),
			isTracking: id => this.dependencies.timeTracker.isTimerRunning(id), actions: {
				...this.dependencies.sessionActions,
				openTask: (id, anchor, inNewTab) => this.openTaskFromDock(id, anchor, inNewTab),
			},
		});
		if (this.dependencies.sessionActions && context.sessionCard) context.taskList = new StatusDockTaskList(widget.root, {
			onVisibilityChange: visible => widget.setDialObscured('task-list', visible),
			getSettings: this.dependencies.getSettings, getTask: id => this.dependencies.indexer.getTask(id),
			isSessionCurrent: session => this.getHistorySnapshot().some(current => statusDockSessionKey(current) === statusDockSessionKey(session)),
   startHistoryTimer: (id, guard) => this.runAction(async () => { await this.dependencies.startHistoryTimer?.(id, guard); }),
   isTaskInScope: (scope, id) => this.getTaskScopes()[scope]?.some(task => task.operonId === id) === true,
			isTracking: id => this.dependencies.timeTracker.isTimerRunning(id), sessionCard: context.sessionCard,
			toggleTimer: (id, canCommit) => this.runAction(async () => { await this.dependencies.toggleTaskTimer(id, canCommit); }),
			actions: { ...this.dependencies.sessionActions,
				openTask: (id, anchor, inNewTab) => this.openTaskFromDock(id, anchor, inNewTab),
			},
		});
		widget.onPositionChanged = () => context.taskList?.refreshPosition();
		widget.onPositionCommitted = this.dependencies.savePosition;
		const resize = () => this.updateViewport(container, widget);
		const refresh = () => { if (!this.disposed) { this.upcoming.refresh(); this.scheduleReconcile(); } };
		container.win.addEventListener('resize', resize);
		container.win.addEventListener('focus', refresh);
		container.win.visualViewport?.addEventListener('resize', resize);
		container.win.visualViewport?.addEventListener('scroll', resize);
		container.doc.addEventListener('visibilitychange', refresh);
		context.dispose = () => {
			container.win.removeEventListener('resize', resize); container.win.removeEventListener('focus', refresh);
			container.doc.removeEventListener('visibilitychange', refresh);
			container.win.visualViewport?.removeEventListener('resize', resize);
			container.win.visualViewport?.removeEventListener('scroll', resize); context.taskList?.destroy(); context.sessionCard?.destroy(); widget.destroy();
		};
		return context;
	}

	private updateViewport(container: WorkspaceContainer, widget: StatusDockWidget): void {
		const viewport = container.win.visualViewport;
		const width = viewport?.width ?? container.win.innerWidth;
		widget.slot.style.left = `${viewport?.offsetLeft ?? 0}px`;
		widget.slot.style.width = `${width}px`;
		widget.slot.style.bottom = `${12 + Math.max(0, container.win.innerHeight - (viewport?.offsetTop ?? 0) - (viewport?.height ?? container.win.innerHeight))}px`;
		widget.setViewport(width, viewport?.height ?? container.win.innerHeight, viewport?.offsetLeft ?? 0, viewport?.offsetTop ?? 0);
	}

	private async startCalendarTask(taskId: string, anchor: HTMLElement): Promise<void> {
		const canStart = () => {
			const upcoming = this.upcoming.getSnapshot();
			return !this.disposed && anchor.isConnected && !getOwnerWindow(anchor).closed
				&& ((isStatusDockSectionEnabled(this.dependencies.getSettings().statusDockSections, 'ongoing')
      && (resolveStatusDockCalendar(upcoming).retained?.operonId === taskId || upcoming.ongoing?.some(task => task.operonId === taskId)))
     || (isStatusDockSectionEnabled(this.dependencies.getSettings().statusDockSections, 'upcoming')
      && resolveStatusDockCalendar(upcoming).future?.task.operonId === taskId));
		};
		await this.runAction(async () => {
			if (!canStart() || this.dependencies.timeTracker.getActiveState()?.operonId === taskId) return;
			if (canSelectFlowTimeTask(this.dependencies.timeTracker.getActiveState(), this.dependencies.breakController.getSnapshot())) {
				await this.dependencies.breakController.selectPendingTask(async () => taskId, 'status-bar', canStart);
			} else await this.dependencies.startTimerForTask(taskId, canStart);
		});
	}

	private openTaskFromDock(taskId: string, anchor: HTMLElement, inNewTab: boolean): Promise<void> {
		if (inNewTab) return this.dependencies.openTaskSource(taskId);
		return this.dependencies.openTask(taskId, anchor, resolveStatusDockClickAction(this.dependencies.getSettings().statusDockClickAction));
	}

	private async openTracker(anchor: HTMLElement, inNewTab = false): Promise<void> {
		await this.runAction(async () => {
			const { timeTracker, breakController } = this.dependencies;
			const expected = timeTracker.getActiveState();
			const pending = breakController.getSnapshot().pendingTaskId;
			const taskId = expected?.operonId ?? pending;
			if (taskId) await this.openTaskFromDock(taskId, anchor, inNewTab);
		});
	}

	private removeWindow(container: WorkspaceContainer): void {
		this.windows.get(container)?.dispose(); this.windows.delete(container); this.recent.delete(container);
	}

	private snapshot(): StatusDockSnapshot {
		const { dependencies } = this;
		const breakSnapshot = dependencies.breakController.getSnapshot();
		const settings = dependencies.getSettings();
		const pendingTask = breakSnapshot.pendingTaskId ? dependencies.indexer.getTask(breakSnapshot.pendingTaskId) : null;
		const timerSettings = {
			flowTimeMode: dependencies.flowTimeControls.mode,
			flowTimeSessionMinutes: dependencies.flowTimeControls.minutes,
		};
		const state = { settings, timerSettings, active: dependencies.timeTracker.getActiveState(), breakSnapshot,
			breakSeconds: dependencies.breakController.getElapsedSeconds(),
			pendingDescription: pendingTask ? getTaskDisplayTitle(pendingTask, settings.fileTaskDisplayTitleEnabled) : null,
			pendingTaskColor: pendingTask?.fieldValues.taskColor,
			upcoming: this.upcoming.getSnapshot(), alert: this.alert, actionPending: this.action !== null };
		return this.presentation?.(state) ?? state;
	}

	private renderWidgets(): void {
		if (this.disposed) return;
		const snapshot = this.snapshot();
  this.getTaskScopes();
		for (const { widget, sessionCard, taskList } of this.windows.values()) {
			widget.update(snapshot); sessionCard?.refresh(); taskList?.update(this.scopeCache, this.getHistorySnapshot()); widget.refreshSectionLayout();
		}
	}

 private getHistorySnapshot(): TrackerSession[] {
  const settings = this.dependencies.getSettings();
  const key = JSON.stringify([this.dependencies.indexer.getGeneration(), this.historyRevision, localToday(), settings.trackerHistoryDays, settings.language]);
  if (key !== this.historyCacheKey) {
   this.historyCacheKey = key;
   this.historyCache = this.dependencies.timeTracker.getHistory?.(settings.trackerHistoryDays).flatMap(group => group.sessions) ?? [];
  }
  return this.historyCache;
 }

 private getTaskScopes(): StatusDockTaskScopes {
  const settings = this.dependencies.getSettings();
  const now = Date.now();
  const scopeKey = JSON.stringify([this.dependencies.indexer.getGeneration(), Math.floor(now / 60_000),
   this.dependencies.getPinnedGeneration?.(), settings.pinnedTaskSortMode, settings.priorities, settings.taskFinderRecentModifiedDays]);
  if (scopeKey !== this.scopeCacheKey) {
   this.scopeCacheKey = scopeKey;
   const tasks = this.dependencies.indexer.getAllTasks();
   this.scopeCache = { ...buildStatusDockTaskScopes(tasks), pinned: this.dependencies.getPinnedTasks?.() ?? [],
    modified: getRecentModifiedTasks(tasks, getTaskSearchBoxRecentModifiedCutoff(settings, now)) };
  }
  return this.scopeCache;
 }

	private async createDockTask(anchor: HTMLElement): Promise<void> {
		const canUse = () => !this.disposed && anchor.isConnected && !getOwnerWindow(anchor).closed;
		await this.runAction(async () => {
			if (this.dependencies.getSettings().statusDockCreatorStartsTimer === false) {
				await this.dependencies.createTrackerTask(canUse);
				return;
			}
			const { timeTracker, breakController } = this.dependencies;
			const active = timeTracker.getActiveState();
			let created: string | null = null;
			const create = async () => {
				created = await this.dependencies.createTrackerTask(canUse);
				return created;
			};
			let started: boolean;
			if (active?.operonId) {
				const taskId = await create();
				if (!taskId || !canUse()) return;
				const isOriginal = (current: ActiveTrackerState | null) =>
					current?.operonId === active.operonId && current?.start === active.start;
				// Keep a newer session safe while Creator is open. The existing switch
				// clears the old record before it allocates the new one.
				started = isOriginal(timeTracker.getActiveState()) && await this.dependencies.startTimerForTask(taskId, () => {
					const current = timeTracker.getActiveState();
					return canUse() && (!current || isOriginal(current) || current.operonId === taskId);
				});
			} else {
				started = await breakController.selectPendingTask(create, 'status-bar', canUse);
			}
			if (created && !started && canUse()) new Notice(t('notifications', 'creatorPostCreateFinalizeFailed'));
		});
	}

	private async selectTaskForTimer(anchor: HTMLElement): Promise<void> {
		await this.runAction(async () => { await this.dependencies.breakController.selectPendingTask(this.dependencies.pickTrackerTask, 'status-bar',
			() => !this.disposed && anchor.isConnected && !getOwnerWindow(anchor).closed); });
	}

	private async activateSecondaryAction(anchor: HTMLElement): Promise<void> {
		const { breakController, timeTracker } = this.dependencies;
		if (!breakController.getSnapshot().breakState && canSelectFlowTimeTask(timeTracker.getActiveState(), breakController.getSnapshot())) {
			await this.selectTaskForTimer(anchor);
		} else {
			await this.runAction(async () => { await breakController.toggleBreak(); },
				this.previewTimerAction(breakController.getSnapshot().breakState ? 'end-break' : 'break'));
		}
	}

	private async toggleTimer(): Promise<void> {
		const { timeTracker, breakController } = this.dependencies;
		const expected = timeTracker.getActiveState();
		await this.runAction(async () => {
			if (expected) {
				await timeTracker.stop('manual', undefined, () => {
					const active = timeTracker.getActiveState();
					return !this.disposed && !breakController.getSnapshot().actionPending && active?.operonId === expected.operonId && active?.start === expected.start;
				});
			} else if (breakController.getSnapshot().pendingTaskId) await breakController.resumePending('status-bar');
			else await timeTracker.startUnassigned('status-bar');
		}, this.previewTimerAction(expected ? 'stop' : 'start'));
	}

	/** Visual only: domain state and persistence are never changed before commit. */
	private previewTimerAction(kind: 'stop' | 'start' | 'break' | 'end-break'): (state: StatusDockSnapshot) => StatusDockSnapshot {
		const { timeTracker, breakController, indexer } = this.dependencies;
		const expected = timeTracker.getActiveState(), before = breakController.getSnapshot(), now = Date.now();
		const sameActive = (active: ActiveTrackerState | null | undefined) => active?.operonId === expected?.operonId && active?.start === expected?.start;
		const taskId = kind === 'start' ? before.pendingTaskId : expected?.operonId ?? before.pendingTaskId;
		let current = true;
		return state => {
			const next = state.breakSnapshot;
			if (next.pendingTaskId !== before.pendingTaskId || next.breakState?.startMs !== before.breakState?.startMs
				|| next.breakState?.taskId !== before.breakState?.taskId) current = false;
			if (state.active && !sameActive(state.active)) {
				const transition = timeTracker.getTransitionState();
				if (kind !== 'start' || transition?.kind !== 'starting' || transition.taskId !== taskId
					|| !sameActive(transition.previousActive) || state.active.start !== transition.start) current = false;
			}
			if (!current) return state;
			const task = taskId ? indexer.getTask(taskId) ?? null : null;
			if (taskId && !task) return state;
			const rendered = resolveFlowTimeRenderedState({ active: state.active, pendingTask: task, pendingDraft: null,
				transition: { kind: kind === 'start' ? 'starting' : 'stopping', taskId: taskId ?? null,
					start: new Date(now).toISOString(), source: 'status-bar', startedAtMs: now }, nowMs: now,
				getTask: id => indexer.getTask(id) });
			const breakState = kind === 'break' && taskId
				? { taskId, startMs: now, targetSeconds: Math.max(60, state.settings.flowTimePauseMinutes * 60) } : null;
			const pendingTaskId = kind === 'break' ? taskId ?? null : kind === 'end-break' ? before.pendingTaskId : null;
			return { ...state, active: rendered.active, breakSnapshot: { ...next, breakState, pendingTaskId }, breakSeconds: 0, pendingTaskColor: task?.fieldValues.taskColor,
				pendingDescription: pendingTaskId && task ? getTaskDisplayTitle(task, state.settings.fileTaskDisplayTitleEnabled) : null };
		};
	}

	private async runAction(action: () => Promise<void>, presentation?: (state: StatusDockSnapshot) => StatusDockSnapshot): Promise<void> {
		if (this.disposed || this.action || this.dependencies.breakController.getSnapshot().actionPending) return;
		this.presentation = presentation ?? null;
		this.action = Promise.resolve().then(async () => { if (!this.disposed) await action(); });
		this.renderWidgets();
		try { await this.action; } finally { this.presentation = null; this.action = null; this.renderWidgets(); }
	}

}
