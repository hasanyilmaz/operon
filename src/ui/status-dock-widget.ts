import { normalizeStatusDockSections, isStatusDockSectionEnabled } from '../types/status-dock-sections';
import type { IndexedTask } from '../types/fields';
import { normalizeTaskFieldColor } from '../core/task-color-source';
import { normalizeTaskIconValue } from '../core/task-icon-value';
import { getConfiguredKeyMappingIcon } from '../core/key-mapping-icons';
import { setIcon } from 'obsidian';
import { t } from '../core/i18n';
import { asHTMLElement } from '../core/dom-compat';
import { humanizeUpcomingCountdown, type UpcomingTaskStatusSnapshot } from '../core/upcoming-task-status';
import { canSelectFlowTimeTask, type FlowTimeBreakSnapshot } from '../systems/flow-time-break';
import { getFlowTimeTargetSeconds, resolveFlowTimeDialState, type FlowTimeDialState } from '../systems/flow-time-dial-state';
import type { FlowTimeControls, FlowTimeTimerSettings } from '../systems/flow-time-controls';
import { formatDurationHuman } from '../systems/tracker-utils';
import { DEFAULT_STATUS_DOCK_TIMER_DIAL_SIZE, resolveStatusDockClickAction, type OperonSettings, type StatusDockPosition } from '../types/settings';
import type { ActiveTrackerState } from '../types/tracker';
import { setAccessibleLabelWithoutTooltip } from './accessibility-label';
import { bindOperonHoverTooltip, cleanupOperonHoverTooltips, closeBoundOperonHoverTooltip } from './operon-hover-tooltip';
import { bindDescendantFocusVisible, cleanupDescendantFocusVisible } from './descendant-focus-visible';
import { renderCompactTaskMarkdown } from './compact-task-markdown-renderer';
import { getTaskDisplayTitle } from '../core/task-display-title';
import { createFlowTimeDial, resolveFlowTimeDialAccent } from './flow-time-dial';
import { formatStatusDockSeconds } from './status-dock-duration';
import { bindStatusDockTaskClick } from './status-dock-card-content';

const DIAL_BASE_SIZE = 144;
const DIAL_GAP = 8;
const DIAL_EDGE_INSET = 8;

export type StatusDockAlert = { state: 'hidden' | 'conflict' | 'resolved'; count: number };
export interface StatusDockSnapshot {
	settings: OperonSettings;
	timerSettings: FlowTimeTimerSettings;
	active: ActiveTrackerState | null;
	breakSnapshot: FlowTimeBreakSnapshot;
	breakSeconds: number;
	pendingDescription: string | null;
	pendingTaskColor?: string;
	upcoming: UpcomingTaskStatusSnapshot;
	alert: StatusDockAlert;
	actionPending: boolean;
}
export interface StatusDockActions {
	findTask: (anchor: HTMLElement) => void | Promise<void>;
	openTracker: (anchor: HTMLElement, inNewTab: boolean) => void | Promise<void>;
	toggleTimer: () => void | Promise<void>;
	toggleTimerMode: () => void | Promise<void>;
	toggleBreak: (anchor: HTMLElement) => void | Promise<void>;
	startTask: (taskId: string, anchor: HTMLElement) => void | Promise<void>;
	openCurrentTask: (taskId: string, anchor: HTMLElement, inNewTab: boolean) => void | Promise<void>;
	openNextUpcoming: (anchor: HTMLElement, inNewTab: boolean) => void | Promise<void>;
	openUpcoming: (anchor: HTMLElement, inNewTab: boolean) => void | Promise<void>;
	openConflicts: () => void;
	createTask: (anchor: HTMLElement) => void | Promise<void>;
}

export function resolveStatusDockCalendar(snapshot: UpcomingTaskStatusSnapshot): {
 retained: IndexedTask | null;
 future: { task: IndexedTask; countdown: string | null } | null;
} {
 const current = snapshot.current ?? snapshot.due;
 return {
  retained: current && !snapshot.ongoing?.length ? snapshot.task : null,
  future: !current && snapshot.task ? { task: snapshot.task, countdown: snapshot.countdown } : snapshot.next ?? null,
 };
}

type CalendarTaskControl = { shell: HTMLElement; play: HTMLButtonElement; taskId: string | null };

function sourceLabelForSettings(settings: OperonSettings): string {
	const behavior = resolveStatusDockClickAction(settings.statusDockClickAction);
	return t('settings', behavior === 'source' ? 'taskFinderResultSourceOnly' : behavior === 'editor' ? 'taskFinderResultEditorOnly' : 'taskFinderResultSourceAndEditor');
}

function text(el: HTMLElement, value: string): void { if (el.textContent !== value) el.textContent = value; }

/** Persistent controls: ticks only patch text, attributes and visibility. */
export class StatusDockWidget {
	readonly slot: HTMLElement;
	readonly root: HTMLElement;
	private readonly grip: HTMLButtonElement;
	private readonly tracker: HTMLElement;
	private readonly trackerTime: HTMLElement;
	private readonly trackerTimePrefix: HTMLElement;
	private readonly trackerTimeSeconds: HTMLElement;
	private readonly trackerName: HTMLElement;
	private readonly coffee: HTMLButtonElement;
	private readonly breakFinder: HTMLButtonElement;
	private readonly creator: HTMLButtonElement;
	private readonly timerAction: HTMLButtonElement;
	private readonly taskArea: HTMLElement;
	private readonly currentHost: HTMLElement;
	private readonly currentReadings = new Map<string, { host: HTMLElement; button: HTMLElement; icon: HTMLElement; time: HTMLElement; name: HTMLElement; divider: HTMLElement }>();
	private readonly createCurrentReading: (id: string) => { host: HTMLElement; button: HTMLElement; icon: HTMLElement; time: HTMLElement; name: HTMLElement; divider: HTMLElement };
	private readonly upcoming: HTMLElement;
	private readonly upcomingTime: HTMLElement;
	private readonly upcomingName: HTMLElement;
	private readonly nextUpcoming: HTMLElement;
	private readonly nextTime: HTMLElement;
	private readonly nextName: HTMLElement;
	private readonly futureArea: HTMLElement;
	private layoutOrder = '';
	private readonly sectionDividers = new Map<string, HTMLElement>();
	private readonly alertDivider: HTMLElement;
	private readonly alert: HTMLButtonElement;
	private readonly alertIcon: HTMLElement;
	private readonly alertCount: HTMLElement;
	private readonly calendarControls = new Map<HTMLElement, CalendarTaskControl>();
	private readonly tooltipKeys = new Map<HTMLElement, string>();
	private readonly icons = new Map<HTMLElement, string>();
	private readonly nameKeys = new Map<HTMLElement, string>();
	private lastSnapshot: StatusDockSnapshot | null = null;
	private width = 0;
	private visible = true;
	private viewport = { width: 0, height: 0, left: 0, top: 0 };
	private position: StatusDockPosition | null;
	private stopDrag: (() => void) | null = null;
 private clearDragClick: (() => void) | null = null;
	onPositionChanged?: () => void;
	onPositionCommitted?: (position: StatusDockPosition | null) => void;
	private readonly resizeObserver: ResizeObserver;
	private dialHost: HTMLElement | null = null;
	private dial: ReturnType<typeof createFlowTimeDial> | null = null;
	private dialLayoutFrame: number | null = null;
	private readonly dialObstructions = new Set<'task-list' | 'session-card'>();

	constructor(
		doc: Document,
		actions: StatusDockActions,
		onError: (error: unknown) => void,
		private readonly timerControls: Pick<FlowTimeControls, 'begin' | 'editable'>,
		initialPosition: StatusDockPosition | null = null,
	) {
		this.position = initialPosition;
		this.slot = doc.win.createDiv(); this.slot.className = 'operon-status-dock-slot';
		this.root = this.slot.createDiv('operon-status-dock');
		this.root.setAttribute('role', 'toolbar');
		setAccessibleLabelWithoutTooltip(this.root, t('settings', 'statusDockSection'));
		const button = (parent: HTMLElement, cls: string, action: (anchor: HTMLElement) => void | Promise<void>) => {
			const el = parent.createEl('button', { cls, attr: { type: 'button' } });
			el.addEventListener('click', event => {
				event.stopPropagation();
				try { const result = action(el); if (result) void result.catch(onError); } catch (error) { onError(error); }
			});
			return el;
		};
		const reading = (parent: HTMLElement, cls: string, icon: string | null, action: (anchor: HTMLElement, inNewTab: boolean) => void | Promise<void>, plainable = false) => {
			const shell = plainable ? parent : parent.createSpan('operon-status-dock-calendar-task');
			const el = shell.createSpan(`operon-status-dock-reading ${cls}`);
			if (icon) this.icon(el.createSpan('operon-status-dock-leading-icon'), icon);
			const copy = el.createSpan('operon-status-dock-copy');
			const duration = plainable
				? button(copy, 'operon-status-dock-time operon-status-dock-mode', actions.toggleTimerMode)
				: copy.createSpan('operon-status-dock-time');
			const name = copy.createSpan('operon-status-dock-name');
			if (!plainable) { name.setAttribute('role', 'button'); name.tabIndex = 0; }
			bindStatusDockTaskClick(el, name, inNewTab => {
				if (name.getAttribute('role') !== 'button') return;
				try { const result = action(name, inNewTab); if (result) void result.catch(onError); } catch (error) { onError(error); }
			});
			name.addEventListener('keydown', event => {
				if (name.getAttribute('role') !== 'button' || (event.key !== 'Enter' && event.key !== ' ')) return;
				event.preventDefault(); event.stopPropagation(); name.click();
			});
			if (!plainable) {
				const control: CalendarTaskControl = { shell, play: button(shell, 'operon-status-dock-action operon-status-dock-task-play', anchor => {
					if (control.taskId && !control.play.disabled && !control.play.hidden) return actions.startTask(control.taskId, anchor);
				}), taskId: null };
				this.icon(control.play, 'play'); this.calendarControls.set(el, control);
				bindDescendantFocusVisible(shell);
			}
			return { el, duration, name };
		};
		this.grip = button(this.root, 'operon-status-dock-action operon-status-dock-grip', () => {});
		this.icon(this.grip, 'grip-vertical');
		this.grip.addEventListener('pointerdown', event => this.startDrag(event, doc.win));
		const directions: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
		let movingWithKeyboard = false;
		this.grip.addEventListener('keydown', event => {
			const direction = directions[event.key];
			if (event.key !== 'Home' && !direction) return;
			event.preventDefault(); event.stopPropagation(); this.stopDrag?.(); this.clearDragClick?.(); this.closeTooltips(); this.dial?.cancelDrag();
			if (event.key === 'Home') {
				movingWithKeyboard = false;
				this.position = null;
				this.root.style.removeProperty('transform');
				this.place();
				this.onPositionCommitted?.(null);
				return;
			}
			const start = this.currentPosition(), step = event.shiftKey ? 1 : 10;
			this.position = { x: start.x + direction[0] * step, y: start.y + direction[1] * step }; this.place();
			movingWithKeyboard = true;
		});
		this.grip.addEventListener('keyup', event => {
			if (!movingWithKeyboard || !directions[event.key]) return;
			movingWithKeyboard = false;
			if (this.visible) this.onPositionCommitted?.(this.position);
		});
		this.grip.addEventListener('blur', () => { movingWithKeyboard = false; });
		this.tracker = this.root.createDiv('operon-status-dock-tracker');
		this.tracker.dataset.statusDockSection = 'tracker';
		this.timerAction = button(this.tracker, 'operon-status-dock-action operon-status-dock-timer-action', actions.toggleTimer);
		const tracker = reading(this.tracker, 'operon-status-dock-tracker-reading', null, actions.openTracker, true);
		this.trackerTime = tracker.duration; this.trackerName = tracker.name;
		const timeText = this.trackerTime.createSpan('operon-status-dock-mode-text');
		this.trackerTimePrefix = timeText.createSpan();
		this.trackerTimeSeconds = timeText.createSpan('operon-status-dock-mode-seconds');
		const controls = this.tracker.createDiv('operon-status-dock-timer-controls');
		this.coffee = button(controls, 'operon-status-dock-action', actions.toggleBreak); this.icon(this.coffee, 'coffee');
		this.breakFinder = button(controls, 'operon-status-dock-action operon-status-dock-break-finder', actions.findTask); this.icon(this.breakFinder, 'scan-search');
		this.creator = button(this.root, 'operon-status-dock-action operon-status-dock-creator', actions.createTask);
		this.creator.dataset.statusDockSection = 'creator';
		this.icon(this.creator, 'list-plus');
		this.taskArea = this.root.createDiv('operon-status-dock-task-area');
		this.taskArea.dataset.statusDockSection = 'ongoing';
		this.configureCalendarArea(this.taskArea, 'statusDockSection_ongoing');
		const upcoming = reading(this.taskArea, 'operon-status-dock-upcoming', 'calendar-clock', actions.openUpcoming);
		this.upcoming = upcoming.el; this.upcomingTime = upcoming.duration; this.upcomingName = upcoming.name;
		this.currentHost = this.taskArea.createDiv('operon-status-dock-current-items');
		this.createCurrentReading = id => {
			const host = this.currentHost.createDiv('operon-status-dock-current-item'); host.dataset.taskId = id;
			const divider = host.createSpan('operon-status-dock-divider'); divider.setAttribute('aria-hidden', 'true');
			const item = reading(host, 'operon-status-dock-upcoming operon-status-dock-current is-current', 'calendar-clock', (anchor, inNewTab) => actions.openCurrentTask(id, anchor, inNewTab));
			return { host, button: item.el, icon: item.el.querySelector<HTMLElement>('.operon-status-dock-leading-icon')!, time: item.duration, name: item.name, divider };
		};
		this.futureArea = this.root.createDiv('operon-status-dock-task-area');
		this.futureArea.dataset.statusDockSection = 'upcoming';
		this.configureCalendarArea(this.futureArea, 'statusDockSection_upcoming');
		const next = reading(this.futureArea, 'operon-status-dock-next', 'calendar', actions.openNextUpcoming);
		this.nextUpcoming = next.el; this.nextTime = next.duration; this.nextName = next.name;
		this.alertDivider = this.root.createSpan('operon-status-dock-divider'); this.alertDivider.setAttribute('aria-hidden', 'true');
		this.alert = button(this.root, 'operon-status-dock-alert', actions.openConflicts);
		this.alertIcon = this.alert.createSpan('operon-status-dock-leading-icon'); this.alertCount = this.alert.createSpan();
		const Resize = (doc.win as Window & { ResizeObserver: typeof ResizeObserver }).ResizeObserver;
		this.resizeObserver = new Resize(() => this.place());
		this.resizeObserver.observe(this.root);
	}

	setVisible(visible: boolean): void {
		this.visible = visible; this.slot.hidden = !visible;
		if (!visible) { this.hideDial(); this.stopDrag?.(); this.clearDragClick?.(); this.closeTooltips(); }
		else this.place();
	}

	setDialObscured(source: 'task-list' | 'session-card', visible: boolean): void {
		if (visible) {
			this.dialObstructions.add(source);
			this.hideDial();
		} else if (this.dialObstructions.delete(source)) {
			this.scheduleDialLayout();
		}
	}

	setViewport(width: number, height: number, left: number, top: number): void {
		const previous = this.viewport;
		if (width !== previous.width || height !== previous.height || left !== previous.left || top !== previous.top) {
			this.dial?.cancelDrag();
		}
		this.viewport = { width, height, left, top }; this.setWidth(width); this.place();
	}

	private configureCalendarArea(area: HTMLElement, label: string): void {
		area.tabIndex = 0; area.setAttribute('role', 'group');
		setAccessibleLabelWithoutTooltip(area, t('settings', label));
		area.addEventListener('scroll', () => this.closeTooltips(), { passive: true });
		area.addEventListener('wheel', event => {
			if (event.ctrlKey || event.metaKey || event.shiftKey || event.deltaX || area.scrollWidth <= area.clientWidth) return;
			const before = area.scrollLeft; area.scrollLeft += event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? area.clientWidth : 1);
			if (area.scrollLeft !== before) event.preventDefault();
		}, { passive: false });
	}

	setWidth(width: number): void {
		if (width === this.width) return;
		this.width = width;
		if (this.lastSnapshot) this.update(this.lastSnapshot);
	}

	update(snapshot: StatusDockSnapshot): void {
		const { settings, active, breakSnapshot, upcoming, alert } = snapshot;
		const ongoing = upcoming.ongoing ?? [];
  const sections = settings.statusDockSections;
  const ongoingEnabled = isStatusDockSectionEnabled(sections, 'ongoing');
  const { retained, future } = resolveStatusDockCalendar(upcoming);
  const upcomingVisible = ongoingEnabled && (!!retained || ongoing.length > 0);
  const nextVisible = isStatusDockSectionEnabled(sections, 'upcoming') && !!future;
  this.taskArea.hidden = !upcomingVisible;
  this.futureArea.hidden = !nextVisible;
  this.updateCurrentTasks(ongoingEnabled ? ongoing : [], settings, sourceLabelForSettings(settings));
  this.nextUpcoming.hidden = !nextVisible;
		const alertVisible = alert.state !== 'hidden';
		this.slot.hidden = !this.visible;
		this.tracker.hidden = !isStatusDockSectionEnabled(sections, 'tracker'); this.upcoming.hidden = !ongoingEnabled || !retained; this.alert.hidden = !alertVisible;
		this.alertDivider.hidden = !alertVisible;
		setAccessibleLabelWithoutTooltip(this.grip, t('settings', 'statusDockMove'));
		this.timerAction.classList.toggle('is-running', !!active);
		this.root.classList.toggle('is-break', !!breakSnapshot.breakState);
		this.root.classList.toggle('is-idle', !active && !breakSnapshot.breakState);
		this.updateTrackerReading(snapshot);
		const creatorStartsTimer = settings.statusDockCreatorStartsTimer !== false;
		const sourceLabel = sourceLabelForSettings(settings);
		const finderHint = t('commands', 'trackDifferentTask');
		const busy = snapshot.actionPending || breakSnapshot.actionPending;
		this.root.classList.toggle('is-timer-pending', busy);
		const choosing = canSelectFlowTimeTask(active, breakSnapshot);
		const primaryFinder = choosing && !breakSnapshot.breakState;
		this.icon(this.coffee, primaryFinder ? 'scan-search' : 'coffee');
		this.breakFinder.hidden = !choosing || !breakSnapshot.breakState; this.breakFinder.disabled = busy;
		this.label(this.breakFinder, t('commands', 'openTaskFinder'), finderHint);
		this.coffee.disabled = busy || (!choosing && !breakSnapshot.breakState && !active?.operonId);
		this.creator.hidden = !isStatusDockSectionEnabled(sections, 'creator');
		this.creator.disabled = busy;
		this.label(this.creator, t('taskEditor', 'dockTaskCreatorTitle'), t('taskEditor', creatorStartsTimer ? 'dockCreateAndTrack' : 'dockCreateOnly'));
		if (primaryFinder) this.coffee.removeAttribute('aria-pressed');
		else this.coffee.setAttribute('aria-pressed', String(!!breakSnapshot.breakState));
		this.label(this.coffee, primaryFinder ? t('commands', 'openTaskFinder') : t('taskEditor', breakSnapshot.breakState ? 'flowTimeEndBreak' : 'flowTimeStartBreak'),
			primaryFinder ? finderHint : undefined);
		this.timerAction.disabled = busy;
		this.icon(this.timerAction, active ? 'square' : 'play');
		this.label(this.timerAction, t('taskEditor', active ? 'stopActiveTracker' : 'startTracker'));
		const current = upcoming.current ?? upcoming.due;
		this.upcoming.classList.toggle('is-current', current);
		this.upcoming.querySelector<HTMLElement>('.operon-status-dock-leading-icon')!.style.color = normalizeTaskFieldColor(upcoming.task?.fieldValues.taskColor) ?? '';
		this.nextUpcoming.querySelector<HTMLElement>('.operon-status-dock-leading-icon')!.style.color = normalizeTaskFieldColor(future?.task.fieldValues.taskColor) ?? '';
		this.icon(this.upcoming.querySelector<HTMLElement>('.operon-status-dock-leading-icon')!, normalizeTaskIconValue(upcoming.task?.fieldValues.taskIcon) || getConfiguredKeyMappingIcon(current ? 'dateScheduled' : 'dateDue', settings.keyMappings) || (current ? 'calendar-clock' : 'calendar'));
		this.icon(this.nextUpcoming.querySelector<HTMLElement>('.operon-status-dock-leading-icon')!, normalizeTaskIconValue(future?.task.fieldValues.taskIcon) || getConfiguredKeyMappingIcon('dateDue', settings.keyMappings) || 'calendar');
		const nextRemaining = formatStatusDockSeconds(humanizeUpcomingCountdown(future?.countdown ?? null, future?.countdown?.startsWith('00:00:') === true));
		text(this.nextTime, nextRemaining ?? ''); this.nextTime.hidden = nextRemaining === null;
		const nextTitle = (future?.task
			? getTaskDisplayTitle(future.task, settings.fileTaskDisplayTitleEnabled)
			: '') || t('pinnedTasks', 'untitledTask');
		this.name(this.nextName, nextTitle, settings.language);
		this.label(this.nextName, t('taskEditor', 'dockNextTask'), nextTitle,
			`${t('taskEditor', 'dockNextTask')}: ${nextTitle}${nextRemaining ? `, ${nextRemaining}` : ''}`);
		if (!nextVisible) closeBoundOperonHoverTooltip(this.nextName);
		const remaining = current ? null
			: formatStatusDockSeconds(humanizeUpcomingCountdown(upcoming.countdown, upcoming.countdown?.startsWith('00:00:') === true));
		text(this.upcomingTime, remaining ?? '');
		this.upcomingTime.hidden = remaining === null;
		const nextDescription = (upcoming.task
			? getTaskDisplayTitle(upcoming.task, settings.fileTaskDisplayTitleEnabled)
			: '') || t('pinnedTasks', 'untitledTask');
		this.name(this.upcomingName, nextDescription, settings.language);
		this.upcoming.classList.toggle('is-due', upcoming.due);
		this.label(this.upcomingName, sourceLabel, current ? `${t('taskEditor', 'trackerNow')}: ${nextDescription}` : nextDescription, `${sourceLabel}: ${current ? t('taskEditor', 'trackerNow') + ': ' : ''}${nextDescription}${remaining ? `, ${remaining}` : ''}`);
		this.updateCalendarControl(this.upcoming, upcoming.task, snapshot);
		this.updateCalendarControl(this.nextUpcoming, future?.task ?? null, snapshot);
		for (const task of ongoing) {
			const item = this.currentReadings.get(task.operonId);
			if (item) this.updateCalendarControl(item.button, task, snapshot);
		}
		this.icon(this.alertIcon, alert.state === 'resolved' ? 'shield-check' : 'shield-alert');
		this.alert.classList.toggle('is-resolved', alert.state === 'resolved');
		text(this.alertCount, alert.state === 'conflict' ? String(alert.count) : '');
		this.label(this.alert, alert.state === 'conflict' ? t('duplicateOperonId', 'statusBarConflictLabel', { count: String(alert.count) })
			: t('duplicateOperonId', 'statusBarResolvedLabel'));
		if (this.breakFinder.hidden) closeBoundOperonHoverTooltip(this.breakFinder);
		if (this.creator.hidden) closeBoundOperonHoverTooltip(this.creator);
		if (this.upcoming.hidden) closeBoundOperonHoverTooltip(this.upcomingName);
		if (!alertVisible) closeBoundOperonHoverTooltip(this.alert);
		if (this.tracker.hidden) this.closeTrackerTooltips();
		this.refreshSectionLayout();
	}

	updateTrackerReading(snapshot: StatusDockSnapshot): void {
		this.lastSnapshot = snapshot;
		const { settings, active, breakSnapshot } = snapshot;
		const creatorStartsTimer = settings.statusDockCreatorStartsTimer !== false;
		const description = (active?.task ? getTaskDisplayTitle(active.task, settings.fileTaskDisplayTitleEnabled) : '')
			|| (active?.isUnassigned ? t('taskEditor', creatorStartsTimer ? 'dockSelectTask' : 'dockSelectTaskOnly') : snapshot.pendingDescription ?? '');
		const breakState = breakSnapshot.breakState;
		const { flowTimeMode, flowTimeSessionMinutes } = snapshot.timerSettings;
		const timer = resolveFlowTimeDialState(
			flowTimeMode,
			breakState ? snapshot.breakSeconds : active?.elapsedSeconds ?? 0,
			breakState?.targetSeconds ?? getFlowTimeTargetSeconds(flowTimeSessionMinutes),
		);
		this.updateDial(snapshot, timer);
		const isFlowTime = flowTimeMode === 'flowtime';
		const modeLabel = t('taskEditor', isFlowTime ? 'flowTimeModeFlowTime' : 'flowTimeModeTrackTime');
		const nextModeLabel = t('taskEditor', isFlowTime ? 'flowTimeModeTrackTime' : 'flowTimeModeFlowTime');
		const running = !!active || !!breakState;
		const precision = settings.statusDockShowSeconds || timer.displaySeconds < 60 ? 'seconds' : 'minutes';
		const reading = formatStatusDockSeconds(formatDurationHuman(timer.displaySeconds, precision));
		const duration = `${timer.overtime ? '+' : ''}${reading}`;
		const showSeconds = running && precision === 'seconds';
		this.trackerTimeSeconds.hidden = !showSeconds;
		text(this.trackerTimeSeconds, showSeconds ? duration.slice(-3) : '');
		text(this.trackerTimePrefix, showSeconds ? duration.slice(0, -3) : running ? duration : modeLabel);
		if (running) {
			const width = `${isFlowTime ? '+' : ''}${reading.replace(/\d+/gu, digits => '0'.repeat(Math.max(2, digits.length)))}`;
			if (this.trackerTime.dataset.durationWidth !== width) this.trackerTime.dataset.durationWidth = width;
		} else {
			delete this.trackerTime.dataset.durationWidth;
		}
		this.trackerTime.classList.toggle('is-flowtime', isFlowTime);
		const switchMode = t('settings', 'statusDockSwitchTimerMode', { mode: nextModeLabel });
		const timerLabel = running ? `${modeLabel}, ${duration}. ${switchMode}` : `${modeLabel}. ${switchMode}`;
		setAccessibleLabelWithoutTooltip(this.trackerTime, timerLabel, this.trackerTime.parentElement ?? undefined);
		const hasTask = !!(active?.operonId || breakSnapshot.pendingTaskId);
		this.trackerName.hidden = !description;
		if (hasTask) this.name(this.trackerName, description, settings.language);
		else { this.nameKeys.delete(this.trackerName); text(this.trackerName, description); }
		const sourceLabel = sourceLabelForSettings(settings);
		const trackerAction = active?.operonId || breakSnapshot.pendingTaskId ? sourceLabel : t('commands', 'openTaskFinder');
		if (hasTask) {
			this.trackerName.setAttribute('role', 'button'); this.trackerName.tabIndex = 0;
			this.label(this.trackerName, trackerAction, description,
				`${trackerAction}: ${running ? duration + ', ' : ''}${description}`);
		} else {
			this.trackerName.removeAttribute('role'); this.trackerName.removeAttribute('tabindex');
			cleanupOperonHoverTooltips(this.trackerName); this.tooltipKeys.delete(this.trackerName);
			setAccessibleLabelWithoutTooltip(this.trackerName, '', this.trackerName.parentElement ?? undefined);
		}
	}

 /** Keep DOM and keyboard order identical; a tick never reattaches unchanged controls. */
 refreshSectionLayout(): void {
  if (!this.lastSnapshot) return;
  const sections = normalizeStatusDockSections(this.lastSnapshot.settings.statusDockSections);
  const elements = new Map(Array.from(this.root.children)
   .filter((element): element is HTMLElement => !!asHTMLElement(element)?.dataset.statusDockSection)
   .map(element => [element.dataset.statusDockSection!, element]));
  const order = sections.filter(section => elements.has(section.id));
  const orderKey = order.map(section => section.id).join(',');
  for (const section of order) {
   let divider = this.sectionDividers.get(section.id);
   if (!divider) {
    divider = this.root.createSpan('operon-status-dock-divider');
    divider.setAttribute('aria-hidden', 'true');
    this.sectionDividers.set(section.id, divider);
   }
  }
  if (this.layoutOrder !== orderKey) {
   this.closeTooltips();
   for (const section of order) {
    this.root.insertBefore(this.sectionDividers.get(section.id)!, this.alertDivider);
    this.root.insertBefore(elements.get(section.id)!, this.alertDivider);
   }
   this.layoutOrder = orderKey;
  }
  let visible = false;
  for (const section of order) {
   const element = elements.get(section.id)!;
   this.sectionDividers.get(section.id)!.hidden = element.hidden || !visible;
   if (!element.hidden) visible = true;
  }
  this.alertDivider.hidden = this.alert.hidden || !visible;
  this.root.classList.toggle('is-empty', !visible && this.alert.hidden);
  this.scheduleDialLayout();
 }

	closeTooltips(): void {
		this.closeTrackerTooltips();
		for (const { play } of this.calendarControls.values()) closeBoundOperonHoverTooltip(play);
		for (const item of this.currentReadings.values()) closeBoundOperonHoverTooltip(item.name);
		for (const el of [this.upcomingName, this.nextName, this.creator, this.alert]) closeBoundOperonHoverTooltip(el);
	}

	private updateCalendarControl(button: HTMLElement, task: IndexedTask | null, snapshot: StatusDockSnapshot): void {
		const control = this.calendarControls.get(button)!;
		control.shell.hidden = button.hidden;
		control.taskId = task?.operonId ?? null;
		control.play.hidden = button.hidden || !task || snapshot.active?.operonId === task.operonId;
		control.play.disabled = snapshot.actionPending || snapshot.breakSnapshot.actionPending;
		control.shell.classList.toggle('has-task-play', !control.play.hidden);
		control.play.style.color = normalizeTaskFieldColor(task?.fieldValues.taskColor) ?? '';
		const title = task
			? getTaskDisplayTitle(task, snapshot.settings.fileTaskDisplayTitleEnabled)
			: '';
		this.label(control.play, t('taskEditor', 'startTracker'), title || t('pinnedTasks', 'untitledTask'));
		if (control.play.hidden || control.play.disabled) closeBoundOperonHoverTooltip(control.play);
	}

	private updateCurrentTasks(tasks: readonly IndexedTask[], settings: OperonSettings, sourceLabel: string): void {
		const wanted = new Set(tasks.map(task => task.operonId));
		for (const [id, item] of this.currentReadings) {
			if (wanted.has(id)) continue;
			cleanupOperonHoverTooltips(item.host); cleanupDescendantFocusVisible(item.host);
			const control = this.calendarControls.get(item.button)!;
			this.icons.delete(control.play); this.tooltipKeys.delete(control.play); this.calendarControls.delete(item.button);
			this.icons.delete(item.icon); this.nameKeys.delete(item.name); this.tooltipKeys.delete(item.name);
			item.host.remove(); this.currentReadings.delete(id);
		}
		this.currentHost.hidden = tasks.length === 0;
		for (const [index, task] of tasks.entries()) {
			let item = this.currentReadings.get(task.operonId);
			if (!item) { item = this.createCurrentReading(task.operonId); this.currentReadings.set(task.operonId, item); }
			if (this.currentHost.children[index] !== item.host) this.currentHost.insertBefore(item.host, this.currentHost.children[index] ?? null);
			item.divider.hidden = index === 0;
			this.icon(item.icon, normalizeTaskIconValue(task.fieldValues.taskIcon) || getConfiguredKeyMappingIcon('dateScheduled', settings.keyMappings) || 'calendar-clock');
			item.icon.style.color = normalizeTaskFieldColor(task.fieldValues.taskColor) ?? '';
			const now = `${t('taskEditor', 'trackerNow')}:`,
				description = getTaskDisplayTitle(task, settings.fileTaskDisplayTitleEnabled) || t('pinnedTasks', 'untitledTask');
			text(item.time, ''); item.time.hidden = true; this.name(item.name, description, settings.language);
			this.label(item.name, sourceLabel, `${now} ${description}`, `${sourceLabel}: ${now} ${description}`);
		}
	}

	private updateDial(snapshot: StatusDockSnapshot, timer: FlowTimeDialState): void {
		if (!this.isDialEnabled()) {
			this.hideDial();
			return;
		}
		if (!this.dial) {
			this.dialHost = this.slot.createDiv('operon-status-dock-dial');
			this.dialHost.hidden = true;
			this.dial = createFlowTimeDial(this.dialHost, this.timerControls);
			this.resizeObserver.observe(this.tracker);
			this.resizeObserver.observe(this.trackerTime);
		}
		const taskColor = snapshot.active?.task?.fieldValues.taskColor ?? snapshot.pendingTaskColor;
		this.dial.update(timer, resolveFlowTimeDialAccent(taskColor));
	}

	private shouldShowDial(): boolean {
		return this.dialObstructions.size === 0 && this.isDialEnabled();
	}

	private isDialEnabled(): boolean {
		return this.lastSnapshot?.settings.statusDockShowTimerDial === true && !this.slot.hidden && !this.tracker.hidden;
	}

	private hideDial(): void {
		if (this.dialHost) this.dialHost.hidden = true;
		this.dial?.cancelDrag();
	}

	private scheduleDialLayout(): void {
		if (!this.dialHost || !this.shouldShowDial() || this.dialLayoutFrame !== null || this.dial?.isDragging()) return;
		this.dialLayoutFrame = this.slot.ownerDocument.win.requestAnimationFrame(() => {
			this.dialLayoutFrame = null;
			this.positionDial();
		});
	}

	private positionDial(): void {
		const host = this.dialHost;
		if (!host || !this.shouldShowDial() || this.dial?.isDragging()) return;
		const viewport = this.viewport;
		const root = this.root.getBoundingClientRect();
		const snapshot = this.lastSnapshot;
		const anchor = snapshot?.active || snapshot?.breakSnapshot.breakState ? this.trackerTime : this.tracker;
		const anchorRect = anchor.getBoundingClientRect();
		const scale = snapshot?.settings.statusDockTimerDialSize ?? DEFAULT_STATUS_DOCK_TIMER_DIAL_SIZE;
		const size = Math.floor(Math.min(DIAL_BASE_SIZE * scale, viewport.width - 2 * DIAL_EDGE_INSET, root.top - viewport.top - DIAL_GAP));
		host.hidden = size <= 0;
		if (host.hidden) return;
		const preferredLeft = anchorRect.left + (anchorRect.width - size) / 2;
		const left = Math.max(viewport.left + DIAL_EDGE_INSET,
			Math.min(preferredLeft, viewport.left + viewport.width - size - DIAL_EDGE_INSET));
		host.setCssProps({
			left: `${left}px`,
			top: `${root.top - size - DIAL_GAP}px`,
			width: `${size}px`,
		});
	}

	/** Coordinates are relative to the owning window's visible viewport. */
	private currentPosition(): StatusDockPosition {
		const rect = this.root.getBoundingClientRect();
		return { x: rect.left - this.viewport.left, y: rect.top - this.viewport.top };
	}

	private place(): void {
		this.scheduleDialLayout();
		if (!this.position || this.slot.hidden || !this.viewport.width) { this.onPositionChanged?.(); return; }
		const { width, height } = this.root.getBoundingClientRect();
		// Retain a small edge inset whenever the window has room for it.
		const insetX = Math.min(12, Math.max(0, (this.viewport.width - width) / 2));
		const insetY = Math.min(12, Math.max(0, (this.viewport.height - height) / 2));
		const x = Math.max(insetX, Math.min(this.position.x, this.viewport.width - width - insetX));
		const y = Math.max(insetY, Math.min(this.position.y, this.viewport.height - height - insetY));
		this.position = { x, y };
		this.root.style.transform = `translate(${x - (this.viewport.width - width) / 2}px, ${y - (this.viewport.height - 12 - height)}px)`;
  this.onPositionChanged?.();
	}

	private startDrag(event: PointerEvent, owner: Window): void {
		if (event.button !== 0 || event.isPrimary === false || this.stopDrag) return;
		event.preventDefault(); event.stopPropagation(); this.closeTooltips(); this.dial?.cancelDrag();
		this.clearDragClick?.();
  const start = this.currentPosition(), previous = this.position, pointerId = event.pointerId;
  let moved = false, cancelled = false;
  const clearClick = () => {
   owner.removeEventListener('click', click, true); owner.removeEventListener('pointerdown', clearClick, true);
   owner.removeEventListener('blur', clearClick); this.clearDragClick = null;
  };
  const click = (next: MouseEvent) => {
   if (next.detail === 0 || ('pointerId' in next && next.pointerId !== pointerId)) return;
   clearClick();
   if (moved || cancelled) { next.preventDefault(); next.stopImmediatePropagation(); }
  };
  this.clearDragClick = clearClick;
  owner.addEventListener('click', click, true); owner.addEventListener('pointerdown', clearClick, true);
  owner.addEventListener('blur', clearClick);
		this.root.classList.add('is-dragging'); this.grip.setPointerCapture?.(pointerId);
		const move = (next: PointerEvent) => {
			if (next.pointerId !== pointerId) return;
   moved ||= Math.hypot(next.clientX - event.clientX, next.clientY - event.clientY) >= 4;
			this.position = { x: start.x + next.clientX - event.clientX, y: start.y + next.clientY - event.clientY }; this.place();
		};
		const finish = (next: PointerEvent) => {
			if (next.pointerId !== pointerId) return;
			this.stopDrag?.();
			if (next.type === 'pointercancel' || !moved) clearClick();
			else this.onPositionCommitted?.(this.position);
		};
		const cancel = () => this.stopDrag?.();
		const key = (next: KeyboardEvent) => {
			if (next.key !== 'Escape') return;
			next.preventDefault(); next.stopPropagation(); cancelled = true; cancel(); this.position = previous;
			this.root.style.removeProperty('transform'); this.place();
		};
		this.stopDrag = () => {
			this.stopDrag = null; this.root.classList.remove('is-dragging');
			owner.removeEventListener('pointermove', move); owner.removeEventListener('pointerup', finish);
			owner.removeEventListener('pointercancel', finish); owner.removeEventListener('blur', cancel);
			owner.removeEventListener('keydown', key, true);
			if (this.grip.hasPointerCapture?.(pointerId)) this.grip.releasePointerCapture(pointerId);
		};
		owner.addEventListener('pointermove', move); owner.addEventListener('pointerup', finish);
		owner.addEventListener('pointercancel', finish); owner.addEventListener('blur', cancel);
		owner.addEventListener('keydown', key, true);
	}

	destroy(): void {
		this.onPositionChanged = undefined;
		this.onPositionCommitted = undefined;
		this.setVisible(false);
		if (this.dialLayoutFrame !== null) this.slot.ownerDocument.win.cancelAnimationFrame(this.dialLayoutFrame);
		this.resizeObserver.disconnect();
		cleanupOperonHoverTooltips(this.slot);
		cleanupDescendantFocusVisible(this.slot);
		this.slot.remove();
	}
	private closeTrackerTooltips(): void {
		for (const el of [this.trackerName, this.coffee, this.breakFinder, this.timerAction]) closeBoundOperonHoverTooltip(el);
	}
	private icon(el: HTMLElement, icon: string): void {
		if (this.icons.get(el) === icon) return;
		this.icons.set(el, icon);
		// Obsidian appends SVGs; replace only the old glyph and retain labels/tooltips.
		for (const child of Array.from(el.children)) if (child.tagName.toLowerCase() === 'svg') child.remove();
		setIcon(el, icon);
	}
	private name(el: HTMLElement, value: string, language: string): void {
		const key = JSON.stringify([value, language]);
		if (this.nameKeys.get(el) === key) return;
		this.nameKeys.set(el, key); el.empty(); renderCompactTaskMarkdown(el, { value, mode: 'visual-only', maxCharacters: 35 });
	}
	private label(el: HTMLElement, title: string, content?: string, accessible?: string): void {
  if (el.classList.contains('operon-status-dock-name')) {
   cleanupOperonHoverTooltips(el); this.tooltipKeys.delete(el);
   setAccessibleLabelWithoutTooltip(el, accessible ?? [title, content].filter(Boolean).join(': '), el.parentElement ?? undefined); return;
  }
		setAccessibleLabelWithoutTooltip(el, accessible ?? title);
		const key = JSON.stringify([title, content]);
		if (this.tooltipKeys.get(el) === key) return;
		this.tooltipKeys.set(el, key); bindOperonHoverTooltip(el, { title, content, taskColor: null });
	}
}
