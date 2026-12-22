import { App, Notice, Platform, type Tasks } from 'obsidian';
import { OperonIndexer } from '../indexer/indexer';
import { TaskWriter } from '../core/task-writer';
import { localNow, localToday } from '../core/local-time';
import { IndexedTask } from '../types/fields';
import { OperonSettings } from '../types/settings';
import { t } from '../core/i18n';
import { resolveAutomationWorkflowStatus, resolveReverseWorkflowFromTerminalDate } from '../types/pipeline';
import {
	buildTrackerRange,
	calculateDurationFromTrackers,
	formatDurationHuman,
	isLocalDateInRange,
	normalizeActiveTrackerValue,
	parseLocalDatetime,
	parseTrackerList,
	serializeTrackerList,
	splitTrackerRangeByMidnight,
} from './tracker-utils';
import {
	ActiveTrackerRecord,
	ActiveTrackerState,
	TimeTrackerTransitionState,
	TrackerHistoryDayGroup,
	TrackerSession,
	TrackerSource,
	TrackerStopReason,
} from '../types/tracker';
import { ActiveTrackerStoreLike, type ActiveTrackerRefreshResult, type ActiveTrackerChangeSource } from '../storage/active-tracker-store';
import { WindowIntervalHandle, clearWindowInterval, setWindowInterval } from '../core/dom-compat';
import { getAppLocale } from '../core/obsidian-app';
import { enginePerfLog } from '../core/engine-perf';

const LOCAL_TRACKER_ORIGIN_KEY = 'operon:quit-tracker-origin';

function trackerOrigin(record: ActiveTrackerRecord): string {
	return JSON.stringify([record.id, record.taskId, record.start, record.updatedAt]);
}

export type TimeTrackerEvent = 'tick' | 'state' | 'history' | 'transition';
export interface TimeTrackerEventContext {
	source: ActiveTrackerChangeSource;
	fromIndexRefresh?: true;
}
type TimeTrackerListener = (event: TimeTrackerEvent, context?: TimeTrackerEventContext) => void;

interface InternalActiveTracker {
	id: string;
	operonId: string | null;
	start: string;
	source: TrackerSource;
}

// Stores can reuse a record ID when the active task or start changes.
function activeSessionKey(record: InternalActiveTracker): string {
	return JSON.stringify([record.id, record.operonId, record.start]);
}

interface ResumeFromIndexOptions {
	migrateLegacy?: boolean;
	skipIdleRefresh?: boolean;
}

type ExternalTaskMutationPersist = (payload: Record<string, string>) => Promise<boolean>;
export type ExternalTaskMutationStopResult =
	| 'completed'
	| 'not-started'
	| 'task-write-failed'
	| 'task-write-outcome-unknown'
	| 'task-committed-tracker-clear-failed';
interface TimeTrackerAggregateRefreshResult {
	failedWriteCount: number;
}
export type TimeTrackerStatusChangeGuard = (
	task: IndexedTask,
	payload: Record<string, string>,
	context: { action: 'timer-start-reopen' | 'timer-start-tracking-status' },
) => Promise<boolean> | boolean;

interface HistoryCacheEntry {
	day: string;
	rangeDays: number;
	generation: number;
	locale: string;
	groups: TrackerHistoryDayGroup[];
}

export class TimeTracker {
	private app: App;
	private indexer: OperonIndexer;
	private writer: TaskWriter;
	private activeTrackerStore: ActiveTrackerStoreLike;
	private getSettings: () => OperonSettings;
	private refreshDurationAggregates: (
		operonId: string,
		modifiedTimestamp: string,
	) => Promise<TimeTrackerAggregateRefreshResult | void>;
	private finalizeDurationAggregateRefresh: (() => void) | null;
	private refreshStartMutation: ((
		beforeTask: IndexedTask,
		afterTask: IndexedTask | null,
		modifiedTimestamp: string,
	) => Promise<TimeTrackerAggregateRefreshResult | void>) | null;
	private finalizeStartMutationRefresh: (() => void) | null;
	private onDuplicateOperonId: ((operonId: string) => void) | null;
	private statusChangeGuard: TimeTrackerStatusChangeGuard | null;
	private listeners: Set<TimeTrackerListener> = new Set();
	private activeTracker: InternalActiveTracker | null = null;
	private tickerInterval: WindowIntervalHandle | null = null;
	private stopPromise: Promise<boolean> | null = null;
	private disposed = false;
	private readonly quitBatches = new WeakSet<Pick<Tasks, 'add'>>();
	private externalRefresh: Promise<ActiveTrackerRefreshResult> | null = null;
	private transitionQueue: Promise<unknown> = Promise.resolve();
	private sessionPredecessor: Promise<unknown> | null = null;
	private transitionState: TimeTrackerTransitionState | null = null;
	private finalizedActiveSessions: Set<string> = new Set();
	private historyCache: HistoryCacheEntry | null = null;
	private readonly sessionCreatedListeners = new Set<(session: TrackerSession) => void>();
	private readonly announcedSessions = new Set<string>();

	constructor(
		app: App,
		indexer: OperonIndexer,
		writer: TaskWriter,
		activeTrackerStore: ActiveTrackerStoreLike,
		getSettings: () => OperonSettings,
		onDuplicateOperonId: ((operonId: string) => void) | undefined,
		refreshDurationAggregates: (
			operonId: string,
			modifiedTimestamp: string,
		) => Promise<TimeTrackerAggregateRefreshResult | void>,
		statusChangeGuard?: TimeTrackerStatusChangeGuard,
		refreshStartMutation?: (
			beforeTask: IndexedTask,
			afterTask: IndexedTask | null,
			modifiedTimestamp: string,
		) => Promise<TimeTrackerAggregateRefreshResult | void>,
		finalizeStartMutationRefresh?: () => void,
		finalizeDurationAggregateRefresh?: () => void,
	) {
		this.app = app;
		this.indexer = indexer;
		this.writer = writer;
		this.activeTrackerStore = activeTrackerStore;
		this.getSettings = getSettings;
		this.refreshDurationAggregates = refreshDurationAggregates;
		this.refreshStartMutation = refreshStartMutation ?? null;
		this.finalizeStartMutationRefresh = finalizeStartMutationRefresh ?? null;
		this.finalizeDurationAggregateRefresh = finalizeDurationAggregateRefresh ?? null;
		this.onDuplicateOperonId = onDuplicateOperonId ?? null;
		this.statusChangeGuard = statusChangeGuard ?? null;
	}

	subscribe(listener: TimeTrackerListener): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	/** Internal UI notification; public Runtime events and persistence remain unchanged. */
	subscribeSessionCreated(listener: (session: TrackerSession) => void): () => void {
		this.sessionCreatedListeners.add(listener);
		return () => this.sessionCreatedListeners.delete(listener);
	}

	notifyCreatedSessions(operonId: string, previousTrackers: string): void {
		const previous = new Map<string, number>();
		for (const entry of parseTrackerList(previousTrackers)) {
			const key = `${entry.start}/${entry.end}`;
			previous.set(key, (previous.get(key) ?? 0) + 1);
		}
		// Stored order means the newest midnight fragment becomes the visible record.
		for (const session of this.getTaskSessions(operonId).sort((a, b) => a.sessionIndex - b.sessionIndex)) {
			const range = `${session.start}/${session.end}`;
			const remaining = previous.get(range) ?? 0;
			if (remaining > 0) { previous.set(range, remaining - 1); continue; }
			const key = `${operonId}/${range}/${session.sessionIndex}`;
			if (this.announcedSessions.has(key)) continue;
			this.announcedSessions.add(key);
			if (this.announcedSessions.size > 256) {
				const oldest: unknown = this.announcedSessions.values().next().value;
				if (typeof oldest === 'string') this.announcedSessions.delete(oldest);
			}
			for (const listener of this.sessionCreatedListeners) {
				try { listener(session); } catch (error) { console.warn('Operon: session notification failed', error); }
			}
		}
	}

	private emit(event: TimeTrackerEvent, fromIndexRefresh?: true): void {
		for (const listener of this.listeners) {
			listener(event, {
				source: this.activeTrackerStore.getChangeSource?.() ?? 'local',
				...(fromIndexRefresh ? { fromIndexRefresh } : {}),
			});
		}
	}

	getTransitionState(): TimeTrackerTransitionState | null {
		return this.transitionState ? { ...this.transitionState } : null;
	}

	private setTransitionState(state: TimeTrackerTransitionState): void {
		this.transitionState = { ...state };
		enginePerfLog(
			'flowtime.optimisticTimer',
			`kind=${state.kind}`,
			'applied=true',
			`taskId=${state.taskId ?? 'none'}`,
			`source=${state.source}`,
			'fallbackReason=none',
		);
		this.emit('transition');
	}

	private clearTransitionState(): void {
		if (!this.transitionState) return;
		this.transitionState = null;
		this.emit('transition');
	}

	private startTicker(): void {
		if (this.tickerInterval) return;
		this.tickerInterval = setWindowInterval(() => {
			if (!this.activeTracker) {
				this.stopTicker();
				return;
			}
			this.emit('tick');
		}, 1000);
	}

	private stopTicker(): void {
		if (!this.tickerInterval) return;
		clearWindowInterval(this.tickerInterval);
		this.tickerInterval = null;
	}

	async resumeFromIndex(options: ResumeFromIndexOptions = {}): Promise<void> {
		// With the live store a regular resume only mirrors active state. A history edit
		// waits for this refresh, so join the transitions before it, never the edit itself.
		if (this.sessionPredecessor && !options.migrateLegacy && this.activeTrackerStore.refreshFromDisk) {
			await this.sessionPredecessor;
			// A session edit updates history even when no timer is running.
			return this.resumeFromIndexInternal({});
		}
		await this.enqueueTransition(() => this.resumeFromIndexInternal(options));
	}

	private async resumeFromIndexInternal(options: ResumeFromIndexOptions): Promise<void> {
		if (this.disposed) return;
		const fromIndexRefresh = options.migrateLegacy ? undefined : true;
		const storedActive = this.activeTrackerStore.getActiveForUser();
		if (storedActive) {
			this.activeTracker = this.activeRecordToInternal(storedActive);
			if (this.activeTracker.operonId && !this.indexer.getTask(this.activeTracker.operonId)
				&& !this.activeTrackerStore.refreshFromDisk) {
				await this.clearActiveTracker();
				this.stopTicker();
				this.emit('state', fromIndexRefresh);
				return;
			}
			this.startTicker();
			this.emit('state', fromIndexRefresh);
			return;
		}

		if (!options.migrateLegacy) {
			if (options.skipIdleRefresh && !this.activeTracker && !this.transitionState) return;
			this.activeTracker = null;
			this.stopTicker();
			this.emit('state', fromIndexRefresh);
			return;
		}

		const activeCandidates = this.indexer
			.getAllTasks()
			.map(task => ({
				task,
				start: normalizeActiveTrackerValue(task.fieldValues['activeTracker']),
			}))
			.filter(candidate => !!candidate.start)
			.sort((a, b) => {
				const aMs = parseLocalDatetime(a.start)?.getTime() ?? 0;
				const bMs = parseLocalDatetime(b.start)?.getTime() ?? 0;
				return bMs - aMs;
			});

		if (activeCandidates.length === 0) {
			if (this.activeTracker && !this.activeTracker.operonId) {
				this.startTicker();
				this.emit('state');
				return;
			}
			this.activeTracker = null;
			this.stopTicker();
			this.emit('state');
			return;
		}

		const [chosen, ...extras] = activeCandidates;
		if (extras.length > 0) {
			new Notice(t('notifications', 'multipleActiveTrackersResolved', { count: String(activeCandidates.length) }));
		}

		try {
			await this.setActiveTracker(chosen.task.operonId, chosen.start, 'command');
		} catch (error) {
			console.error('Operon: Failed to migrate legacy active tracker into runtime store', error);
			new Notice(t('notifications', 'taskSaveFailed'));
			this.activeTracker = null;
			this.stopTicker();
			this.emit('state');
			return;
		}

		for (const candidate of activeCandidates) {
			const cleared = await this.writer.writeTaskFields(candidate.task.operonId, { activeTracker: '' }, {
				reindex: 'none',
				touchAncestors: false,
			});
			if (cleared !== false) {
				await this.indexer.reindexFilePath(candidate.task.primary.filePath);
			} else {
				console.warn(`Operon: Failed to clear legacy activeTracker for ${candidate.task.operonId}`);
			}
		}

		this.startTicker();
		this.emit('state');
	}

	async start(
		operonId: string,
		source: TrackerSource = 'command',
		startOverride?: string | null,
		statusChangeGuardOverride?: TimeTrackerStatusChangeGuard,
		canCommit?: () => boolean,
	): Promise<boolean> {
		return this.enqueueFreshTransition(() => this.startInternal(
			operonId,
			source,
			startOverride,
			statusChangeGuardOverride,
			canCommit,
		), false);
	}

	/** Coalesced disk-to-memory refresh, serialized with local tracker transitions. */
	refreshExternalState(): Promise<ActiveTrackerRefreshResult> {
		if (this.externalRefresh) return this.externalRefresh;
		const run = this.enqueueTransition(() => this.refreshExternalStateInternal());
		this.externalRefresh = run;
		const clear = (): void => { if (this.externalRefresh === run) this.externalRefresh = null; };
		void run.then(clear, clear);
		return run;
	}

	private async refreshExternalStateInternal(): Promise<ActiveTrackerRefreshResult> {
		if (this.disposed) return 'unavailable';
		const result = await this.activeTrackerStore.refreshFromDisk?.(() => !this.disposed) ?? 'unchanged';
		if (result === 'changed' && !this.disposed) {
			this.syncActiveFromStore();
			if (this.activeTracker) this.startTicker(); else this.stopTicker();
			this.emit('state');
		}
		return result;
	}

	private enqueueFreshTransition<T>(operation: () => Promise<T>, blocked: T): Promise<T> {
		const revision = this.activeTrackerStore.getExternalRevision?.() ?? 0;
		return this.enqueueTransition(async () => {
			const result = await this.refreshExternalStateInternal();
			if (this.disposed) return blocked;
			if (result === 'unavailable' || revision !== (this.activeTrackerStore.getExternalRevision?.() ?? 0)) {
				new Notice(t('notifications', 'trackerStateChanged'));
				return blocked;
			}
			try { return await operation(); }
			finally { await this.refreshExternalStateInternal(); }
		});
	}

	/** Called only after an Operon-owned delete commits, never from sync/index absence. */
	async confirmTaskRemoval(operonIds: readonly string[]): Promise<void> {
		const expected = this.activeTrackerStore.getActiveForUser();
		if (!expected?.taskId || !operonIds.includes(expected.taskId)) return;
		await this.enqueueTransition(async () => {
			if (await this.refreshExternalStateInternal() === 'unavailable') return;
			const active = this.activeTrackerStore.getActiveForUser();
			if (!active?.taskId || active.id !== expected.id || active.start !== expected.start
				|| active.taskId !== expected.taskId) return;
			await this.clearActiveTracker();
			this.stopTicker();
			this.emit('state');
		});
	}

	async canStartWithStatusGuard(
		operonId: string,
		statusChangeGuard: TimeTrackerStatusChangeGuard,
	): Promise<boolean> {
		const task = this.indexer.getTask(operonId);
		return !!task && await this.guardTaskStartStatusChanges(task, statusChangeGuard);
	}

	previewStartTaskFields(
		operonId: string,
		modifiedTimestamp: string,
	): Record<string, string> | null {
		const task = this.indexer.getTask(operonId);
		if (!task) return null;
		const payload = this.buildTerminalReopenPayload(task) ?? {};
		const taskForTracking = this.previewTaskWithPayload(task, payload);
		const settings = this.getSettings();
		const trackingWorkflow = resolveAutomationWorkflowStatus(
			settings.pipelines,
			taskForTracking.fieldValues['status'],
			settings.defaultPipelineName,
			'tracking',
		);
		if (
			trackingWorkflow
			&& (taskForTracking.fieldValues['status'] ?? '') !== trackingWorkflow.value
		) {
			payload['status'] = trackingWorkflow.value;
		}
		if (Object.keys(payload).length > 0) {
			payload['datetimeModified'] = modifiedTimestamp;
		}
		return payload;
	}

	previewStopTaskFields(
		operonId: string,
		end: string,
	): Record<string, string> | null {
		this.syncActiveFromStore();
		const current = this.activeTracker;
		if (!current || current.operonId !== operonId) return null;
		const task = this.indexer.getTask(operonId);
		if (!task) return null;
		const existingSessions = parseTrackerList(task.fieldValues['trackers'] ?? '');
		if (
			this.finalizedActiveSessions.has(activeSessionKey(current))
			|| existingSessions.some(session => session.start === current.start)
		) return {};
		const trackers = serializeTrackerList([
			...existingSessions.map(session => session.raw),
			...this.buildStoredSessionRanges(current.start, end),
		]);
		return {
			trackers,
			duration: trackers ? String(calculateDurationFromTrackers(trackers)) : '',
			datetimeModified: end,
		};
	}

	private async startInternal(
		operonId: string,
		source: TrackerSource = 'command',
		startOverride?: string | null,
		statusChangeGuardOverride?: TimeTrackerStatusChangeGuard,
		canCommit?: () => boolean,
	): Promise<boolean> {
		if (canCommit && !canCommit()) return false;
		this.syncActiveFromStore();
		if (
			typeof (this.indexer as OperonIndexer & { hasDuplicateOperonIdConflict?: (id: string) => boolean }).hasDuplicateOperonIdConflict === 'function'
			&& (this.indexer as OperonIndexer & { hasDuplicateOperonIdConflict: (id: string) => boolean }).hasDuplicateOperonIdConflict(operonId)
		) {
			this.onDuplicateOperonId?.(operonId);
			return false;
		}
			if (this.activeTracker?.operonId === operonId) {
				return true;
			}

			let task = this.indexer.getTask(operonId);
			if (!task) return false;
			const statusChangeAllowed = statusChangeGuardOverride
				? await this.guardTaskStartStatusChanges(task, statusChangeGuardOverride)
				: await this.guardTaskStartStatusChanges(task);
			if (!statusChangeAllowed || (canCommit && !canCommit())) {
				return false;
			}

			if (this.activeTracker && this.activeTracker.operonId && this.activeTracker.operonId !== operonId) {
				const stopped = await this.stopActive('switch', undefined, canCommit);
				if (!stopped) return false;
			}

			const previousActiveState = this.getActiveState();
		const previousActive = this.activeTrackerStore.getActiveForUser();
		// Attaching an unassigned timer keeps its original start and ownership.
		const isLocalStart = !previousActive || previousActive.taskId !== null || this.ownsTrackerOrigin(previousActive);
		const start = this.activeTracker && !this.activeTracker.operonId
			? this.activeTracker.start
			: (startOverride?.trim() || localNow());
		let committedStartMutation: {
			beforeTask: IndexedTask;
			afterTask: IndexedTask | null;
			modifiedTimestamp: string;
		} | null = null;
		let startedRecord: ActiveTrackerRecord;
		try {
			startedRecord = await this.setActiveTracker(operonId, start, source, canCommit);
			this.setTransitionState({
				kind: 'starting',
				taskId: operonId,
				start,
				source,
				startedAtMs: Date.now(),
				previousActive: previousActiveState,
			});
			this.startTicker();
		} catch (error) {
			console.error('Operon: Failed to start active timer', error);
			new Notice(t('notifications', 'taskSaveFailed'));
			enginePerfLog(
				'flowtime.optimisticTimer',
				'kind=starting',
				'applied=false',
				`taskId=${operonId}`,
				`source=${source}`,
				'fallbackReason=active-store-write-failed',
			);
			this.syncActiveFromStore();
			this.emit('state');
			return false;
		}

		try {
			if (canCommit && !canCommit()) throw new Error('Timer start is no longer allowed');
			// Coalesce the terminal reopen and the tracking-status transition into
			// one write + one reindex instead of two sequential write/reindex cycles.
			const startPayload: Record<string, string> = {};
			const reopenPayload = this.buildTerminalReopenPayload(task);
			let taskForTracking = task;
			if (reopenPayload) {
				Object.assign(startPayload, reopenPayload);
				taskForTracking = this.previewTaskWithPayload(task, reopenPayload);
			}
			const settings = this.getSettings();
			const trackingWorkflow = resolveAutomationWorkflowStatus(
				settings.pipelines,
				taskForTracking.fieldValues['status'],
				settings.defaultPipelineName,
				'tracking',
			);
			if (trackingWorkflow && (taskForTracking.fieldValues['status'] ?? '') !== trackingWorkflow.value) {
				startPayload['status'] = trackingWorkflow.value;
			}
			if (Object.keys(startPayload).length > 0) {
				const modifiedTimestamp = startOverride?.trim() || localNow();
				startPayload['datetimeModified'] = modifiedTimestamp;
				const controlledAggregateChain = this.refreshStartMutation !== null;
				await this.activeTrackerStore.assertSourceCurrent?.();
				const wrote = await this.writer.writeTaskFields(operonId, startPayload, controlledAggregateChain
					? { reindex: 'none', touchAncestors: false, canCommit }
					: { reindex: 'none', canCommit });
				if (wrote === false) {
					throw new Error('Failed to apply task updates before starting timer');
				}
				await this.indexer.reindexFilePath(
					task.primary.filePath,
					controlledAggregateChain ? { notify: false } : undefined,
				);
				if (controlledAggregateChain) {
					committedStartMutation = {
						beforeTask: task,
						afterTask: this.indexer.getTask(operonId) ?? null,
						modifiedTimestamp,
					};
				}
			}
		} catch (error) {
			console.error('Operon: Failed to apply task updates for timer start', error);
			new Notice(t('notifications', 'taskSaveFailed'));
			await this.restoreActiveRecord(previousActive);
			this.clearTransitionState();
			this.emit('state');
			return false;
		}
		if (committedStartMutation && this.refreshStartMutation) {
			const refreshCommittedMutation = async (): Promise<void> => {
				const result = await this.refreshStartMutation?.(
					committedStartMutation.beforeTask,
					committedStartMutation.afterTask,
					committedStartMutation.modifiedTimestamp,
				);
				if (result && result.failedWriteCount > 0) {
					throw new Error(`Timer-start aggregate refresh reported ${result.failedWriteCount} failed writes`);
				}
			};
			try {
				await refreshCommittedMutation();
			} catch (error) {
				// The task write and runtime tracker record are already committed. Retry
				// the idempotent aggregate chain once, but never roll the timer back while
				// leaving the task reopened on disk.
				console.warn('Operon: timer-start aggregate refresh failed; retrying once', error);
				try {
					await refreshCommittedMutation();
				} catch (retryError) {
					console.warn('Operon: timer-start aggregate refresh retry failed', retryError);
				}
			} finally {
				try {
					this.finalizeStartMutationRefresh?.();
				} catch (refreshError) {
					console.warn('Operon: timer-start final view refresh failed', refreshError);
				}
			}
		}

		if (isLocalStart) this.rememberTrackerOrigin(startedRecord);
		this.clearTransitionState();
		this.startTicker();
		this.emit('state');
		return true;
	}

	private async guardTaskStartStatusChanges(
		task: IndexedTask,
		statusChangeGuardOverride?: TimeTrackerStatusChangeGuard,
		canCommit?: () => boolean,
	): Promise<boolean> {
		const statusChangeGuard = statusChangeGuardOverride ?? this.statusChangeGuard;
		if (!statusChangeGuard) return true;
		const reopenPayload = this.buildTerminalReopenPayload(task);
		let taskForTracking = task;
		if (reopenPayload) {
			const allowed = await statusChangeGuard(task, reopenPayload, { action: 'timer-start-reopen' });
			if (!allowed) return false;
			taskForTracking = this.previewTaskWithPayload(task, reopenPayload);
		}

		const settings = this.getSettings();
		const trackingWorkflow = resolveAutomationWorkflowStatus(
			settings.pipelines,
			taskForTracking.fieldValues['status'],
			settings.defaultPipelineName,
			'tracking',
		);
		if (trackingWorkflow && (taskForTracking.fieldValues['status'] ?? '') !== trackingWorkflow.value) {
			return await statusChangeGuard(taskForTracking, {
				status: trackingWorkflow.value,
				datetimeModified: localNow(),
			}, { action: 'timer-start-tracking-status' });
		}
		return true;
	}

	private buildTerminalReopenPayload(task: IndexedTask): Record<string, string> | null {
		if (task.checkbox === 'open') return null;
		const settings = this.getSettings();
		const terminalKey = task.checkbox === 'done' ? 'dateCompleted' : 'dateCancelled';
		const resolution = resolveReverseWorkflowFromTerminalDate(
			settings.pipelines,
			task.fieldValues['status'],
			settings.defaultPipelineName,
			terminalKey,
			'',
		);
		if (!resolution.isValid || !resolution.workflow) return null;
		return {
			status: resolution.workflow.value,
			_checkbox: resolution.checkbox,
			dateCompleted: '',
			dateCancelled: '',
			datetimeModified: localNow(),
		};
	}

	private previewTaskWithPayload(task: IndexedTask, payload: Record<string, string>): IndexedTask {
		const fieldValues = { ...task.fieldValues };
		for (const [key, value] of Object.entries(payload)) {
			if (key.startsWith('_')) continue;
			if (value) {
				fieldValues[key] = value;
			} else {
				delete fieldValues[key];
			}
		}
		return {
			...task,
			checkbox: payload['_checkbox'] === 'open' || payload['_checkbox'] === 'done' || payload['_checkbox'] === 'cancelled'
				? payload['_checkbox']
				: task.checkbox,
			fieldValues,
		};
	}

	async startUnassigned(
		source: TrackerSource = 'command',
		startOverride?: string | null,
	): Promise<boolean> {
		return this.enqueueFreshTransition(() => this.startUnassignedInternal(source, startOverride), false);
	}

	private async startUnassignedInternal(
		source: TrackerSource = 'command',
		startOverride?: string | null,
	): Promise<boolean> {
		this.syncActiveFromStore();
		if (this.activeTracker) {
			return !this.activeTracker.operonId;
		}

		try {
			const record = await this.setActiveTracker(null, startOverride?.trim() || localNow(), source);
			this.rememberTrackerOrigin(record);
		} catch (error) {
			console.error('Operon: Failed to start unassigned active timer', error);
			new Notice(t('notifications', 'taskSaveFailed'));
			this.syncActiveFromStore();
			this.emit('state');
			return false;
		}
		this.startTicker();
		this.emit('state');
		return true;
	}

	scheduleStopOnQuit(tasks: Pick<Tasks, 'add'>, end = localNow()): void {
		if (this.disposed || !this.getSettings().trackerStopOnObsidianQuit || this.quitBatches.has(tasks)) return;
		const record = this.activeTrackerStore.getActiveForUser();
		if (!record?.taskId || !this.ownsTrackerOrigin(record)) return;
		const startTime = parseLocalDatetime(record.start)?.getTime();
		const endTime = parseLocalDatetime(end)?.getTime();
		if (startTime === undefined || endTime === undefined || endTime < startTime) return;

		const expected = trackerOrigin(record);
		const canCommit = (): boolean => {
			const current = this.activeTrackerStore.getActiveForUser();
			return !this.disposed && this.getSettings().trackerStopOnObsidianQuit
				&& !!current && trackerOrigin(current) === expected && this.ownsTrackerOrigin(current);
		};
		this.quitBatches.add(tasks);
		tasks.add(async () => {
			try {
				await this.stop('obsidian-quit', end, canCommit);
			} catch (error) {
				console.warn('Operon: Failed to stop timer during Obsidian exit', error);
			}
		});
	}

	async stop(
		_reason: TrackerStopReason = 'manual',
		endOverride?: string | null,
		canCommit?: () => boolean,
	): Promise<boolean> {
		if (canCommit && !canCommit()) return false;
		if (this.stopPromise) return this.stopPromise;
		this.stopPromise = this.enqueueFreshTransition(
			() => this.stopActive(_reason, endOverride, canCommit), false,
		).finally(() => {
			this.stopPromise = null;
		});
		return this.stopPromise;
	}

	async stopActiveWithExternalTaskMutation(
		operonId: string,
		end: string,
		persistPayload: ExternalTaskMutationPersist,
	): Promise<ExternalTaskMutationStopResult> {
		if (this.stopPromise) return 'not-started';
		return await this.enqueueFreshTransition(() => this.stopActiveWithExternalTaskMutationInternal(
			operonId,
			end,
			persistPayload,
		), 'not-started');
	}

	async clearActiveTrackerAfterVerifiedSession(
		operonId: string,
		start: string,
	): Promise<boolean> {
		return await this.enqueueFreshTransition(async () => {
			this.syncActiveFromStore();
			if (
				!this.activeTracker
				|| this.activeTracker.operonId !== operonId
				|| this.activeTracker.start !== start
			) return false;
			const task = this.indexer.getTask(operonId);
			if (!task) return false;
			const sessions = parseTrackerList(task.fieldValues['trackers'] ?? '');
			if (!sessions.some(session => session.start === start)) return false;
			const sessionKey = activeSessionKey(this.activeTracker);
			await this.clearActiveTracker();
			this.finalizedActiveSessions.delete(sessionKey);
			this.clearTransitionState();
			this.stopTicker();
			this.emit('history');
			this.emit('state');
			return true;
		}, false);
	}

	async switchActiveTrackerAfterVerifiedSession(
		previousOperonId: string,
		previousStart: string,
		targetOperonId: string,
		targetStart: string,
		source: TrackerSource = 'command',
	): Promise<boolean> {
		return await this.enqueueFreshTransition(async () => {
			this.syncActiveFromStore();
			if (
				!this.activeTracker
				|| this.activeTracker.operonId !== previousOperonId
				|| this.activeTracker.start !== previousStart
			) return false;
			const previousTask = this.indexer.getTask(previousOperonId);
			const targetTask = this.indexer.getTask(targetOperonId);
			if (!previousTask || !targetTask) return false;
			const sessions = parseTrackerList(previousTask.fieldValues['trackers'] ?? '');
			if (!sessions.some(session => session.start === previousStart)) return false;
			const previousSessionKey = activeSessionKey(this.activeTracker);
			const record = await this.setActiveTracker(targetOperonId, targetStart, source);
			this.rememberTrackerOrigin(record);
			this.finalizedActiveSessions.delete(previousSessionKey);
			this.clearTransitionState();
			this.startTicker();
			this.emit('history');
			this.emit('state');
			return true;
		}, false);
	}

	/**
	 * Pure payload projection used by Runtime transition preview so recurrence
	 * rendering can seal the same terminal task source that apply will write.
	 */
	previewExternalStopPayload(operonId: string, end: string): Record<string, string> | null {
		this.syncActiveFromStore();
		const current = this.activeTracker;
		if (!current || current.operonId !== operonId) return null;
		const task = this.indexer.getTask(operonId);
		if (!task) return null;
		const existingSessions = parseTrackerList(task.fieldValues['trackers'] ?? '');
		const alreadyPersisted = this.finalizedActiveSessions.has(activeSessionKey(current))
			|| existingSessions.some(session => session.start === current.start);
		if (alreadyPersisted) return {};
		const trackers = serializeTrackerList([
			...existingSessions.map(session => session.raw),
			...this.buildStoredSessionRanges(current.start, end),
		]);
		return {
			trackers,
			duration: trackers ? String(calculateDurationFromTrackers(trackers)) : '',
		};
	}

	private async stopActive(
		_reason: TrackerStopReason,
		endOverride?: string | null,
		canCommit?: () => boolean,
	): Promise<boolean> {
		if (canCommit && !canCommit()) return false;
		this.syncActiveFromStore();
		if (!this.activeTracker) return false;

		const current = this.activeTracker;
		const quitting = _reason === 'obsidian-quit';
		if (quitting && (!current.operonId || !this.indexer.getTask(current.operonId)
			|| this.indexer.hasDuplicateOperonIdConflict(current.operonId))) return false;
		const previousActive = this.getActiveState();
		this.setTransitionState({
			kind: 'stopping',
			taskId: current.operonId,
			start: current.start,
			source: current.source,
			startedAtMs: Date.now(),
			previousActive,
		});

		if (!current.operonId) {
			try {
				await this.clearActiveTracker(canCommit);
			} catch (error) {
				console.error('Operon: Failed to clear unassigned active timer', error);
				new Notice(t('notifications', 'taskSaveFailed'));
				this.clearTransitionState();
				this.startTicker();
				this.emit('state');
				return false;
			}
			this.clearTransitionState();
			this.stopTicker();
			this.emit('state');
			return true;
		}

		const task = this.indexer.getTask(current.operonId);
		if (!task) {
			if (this.activeTrackerStore.refreshFromDisk) {
				this.clearTransitionState();
				new Notice(t('notifications', 'trackerStateChanged'));
				return false;
			}
			try {
				await this.clearActiveTracker(canCommit);
			} catch (error) {
				console.error('Operon: Failed to clear missing-task active timer', error);
				new Notice(t('notifications', 'taskSaveFailed'));
				this.clearTransitionState();
				this.startTicker();
				this.emit('state');
				return false;
			}
			this.clearTransitionState();
			this.stopTicker();
			this.emit('state');
			return false;
		}

		const end = endOverride?.trim() || localNow();
		const previousTrackers = task.fieldValues['trackers'] ?? '';
		const existingSessions = parseTrackerList(previousTrackers);
		const alreadyPersisted = this.finalizedActiveSessions.has(activeSessionKey(current))
			|| existingSessions.some(session => session.start === current.start);
		if (!alreadyPersisted) {
			try {
				await this.activeTrackerStore.assertSourceCurrent?.();
				await this.persistTaskSessions(
					task,
					serializeTrackerList([
						...existingSessions.map(session => session.raw),
						...this.buildStoredSessionRanges(current.start, end),
					]),
					end,
					{},
					canCommit,
					true,
					quitting ? previousTrackers : undefined,
				);
				this.finalizedActiveSessions.add(activeSessionKey(current));
			} catch (error) {
				console.error('Operon: Failed to stop time tracker', error);
				new Notice(t('notifications', 'taskSaveFailed'));
				this.clearTransitionState();
				this.startTicker();
				this.emit('state');
				return false;
			}
		}

		try {
			await this.clearActiveTracker(quitting ? canCommit : undefined);
			this.finalizedActiveSessions.delete(activeSessionKey(current));
		} catch (error) {
			console.error('Operon: Failed to clear active timer after saving session', error);
			new Notice(t('notifications', 'taskSaveFailed'));
			this.clearTransitionState();
			this.startTicker();
			this.emit('history');
			this.emit('state');
			return false;
		}
		this.clearTransitionState();
		this.stopTicker();
		this.emit('history');
		this.emit('state');
		return true;
	}

	private async stopActiveWithExternalTaskMutationInternal(
		operonId: string,
		end: string,
		persistPayload: ExternalTaskMutationPersist,
	): Promise<ExternalTaskMutationStopResult> {
		this.syncActiveFromStore();
		const current = this.activeTracker;
		if (!current || current.operonId !== operonId) return 'not-started';
		const previousActive = this.getActiveState();
		this.setTransitionState({
			kind: 'stopping',
			taskId: current.operonId,
			start: current.start,
			source: current.source,
			startedAtMs: Date.now(),
			previousActive,
		});

		const task = this.indexer.getTask(operonId);
		if (!task) {
			this.clearTransitionState();
			return 'not-started';
		}

		const existingSessions = parseTrackerList(task.fieldValues['trackers'] ?? '');
		const alreadyPersisted = this.finalizedActiveSessions.has(activeSessionKey(current))
			|| existingSessions.some(session => session.start === current.start);
		const timerPayload: Record<string, string> = {};
		if (!alreadyPersisted) {
			const trackers = serializeTrackerList([
				...existingSessions.map(session => session.raw),
				...this.buildStoredSessionRanges(current.start, end),
			]);
			timerPayload['trackers'] = trackers;
			timerPayload['duration'] = trackers ? String(calculateDurationFromTrackers(trackers)) : '';
		}

		const previousTrackers = task.fieldValues['trackers'] ?? '';
		let persisted = false;
		try {
			await this.activeTrackerStore.assertSourceCurrent?.();
			persisted = await persistPayload(timerPayload);
		} catch (error) {
			console.error('Operon: Failed to stop time tracker with external task mutation', error);
			this.clearTransitionState();
			this.startTicker();
			this.emit('state');
			return 'task-write-outcome-unknown';
		}
		if (!persisted) {
			this.clearTransitionState();
			this.startTicker();
			this.emit('state');
			return 'task-write-failed';
		}
		if (!alreadyPersisted) {
			this.finalizedActiveSessions.add(activeSessionKey(current));
			this.notifyCreatedSessions(operonId, previousTrackers);
		}

		try {
			await this.clearActiveTracker();
			this.finalizedActiveSessions.delete(activeSessionKey(current));
		} catch (error) {
			console.error('Operon: Failed to clear active timer after external task mutation', error);
			this.clearTransitionState();
			this.startTicker();
			this.emit('history');
			this.emit('state');
			return 'task-committed-tracker-clear-failed';
		}
		this.invalidateHistoryCache();
		this.clearTransitionState();
		this.stopTicker();
		this.emit('history');
		this.emit('state');
		return 'completed';
	}

	getTaskSessions(operonId: string): TrackerSession[] {
		const task = this.indexer.getTask(operonId);
		if (!task) return [];

		return parseTrackerList(task.fieldValues['trackers'] ?? '')
			.map((session, index) => ({
				operonId: task.operonId,
				sessionIndex: index,
				start: session.start,
				end: session.end,
				durationSeconds: session.durationSeconds,
				task,
			}))
			.sort((a, b) => b.start.localeCompare(a.start));
	}

	getSessionsForRange(rangeStartDate: string, rangeEndDate: string): TrackerSession[] {
		const rangeStart = parseLocalDatetime(`${rangeStartDate}T00:00:00`);
		const rangeEnd = parseLocalDatetime(`${rangeEndDate}T23:59:59`);
		if (!rangeStart || !rangeEnd || rangeEnd.getTime() < rangeStart.getTime()) return [];

		const sessions: TrackerSession[] = [];
		for (const task of this.indexer.getAllTasks()) {
			const parsedSessions = parseTrackerList(task.fieldValues['trackers'] ?? '');
			for (let index = 0; index < parsedSessions.length; index++) {
				const session = parsedSessions[index];
				const start = parseLocalDatetime(session.start);
				const end = parseLocalDatetime(session.end);
				if (!start || !end || end.getTime() <= start.getTime()) continue;
				if (end.getTime() < rangeStart.getTime() || start.getTime() > rangeEnd.getTime()) continue;
				sessions.push({
					operonId: task.operonId,
					sessionIndex: index,
					start: session.start,
					end: session.end,
					durationSeconds: session.durationSeconds,
					task,
				});
			}
		}

		return sessions.sort((left, right) => {
			const startRank = left.start.localeCompare(right.start);
			if (startRank !== 0) return startRank;
			const endRank = left.end.localeCompare(right.end);
			if (endRank !== 0) return endRank;
			return left.operonId.localeCompare(right.operonId);
		});
	}

	async addSession(operonId: string, start: string, end: string, canCommit?: () => boolean): Promise<boolean> {
		return await this.runSessionWrite('add tracker session', async () => {
			if (canCommit && !canCommit()) return false;
			const task = this.indexer.getTask(operonId);
			if (!task) return false;

			const existingSessions = parseTrackerList(task.fieldValues['trackers'] ?? '');
			const nextTrackers = serializeTrackerList([
				...existingSessions.map(session => session.raw),
				...this.buildStoredSessionRanges(start, end),
			]);
			await this.persistTaskSessions(task, nextTrackers, localNow(), {}, canCommit, true);
			this.emit('history');
			this.emit('state');
			return true;
		});
	}

	async updateSession(operonId: string, sessionIndex: number, start: string, end: string): Promise<boolean> {
		return await this.runSessionWrite('update tracker session', async () => {
			const task = this.indexer.getTask(operonId);
			if (!task) return false;

			const sessions = parseTrackerList(task.fieldValues['trackers'] ?? '');
			if (sessionIndex < 0 || sessionIndex >= sessions.length) return false;

			const nextSessionRanges = sessions.map(session => session.raw);
			nextSessionRanges.splice(sessionIndex, 1, ...this.buildStoredSessionRanges(start, end));
			await this.persistTaskSessions(
				task,
				serializeTrackerList(nextSessionRanges),
				localNow(),
			);
			this.emit('history');
			this.emit('state');
			return true;
		});
	}

	async updateSessionByRange(
		operonId: string,
		originalStart: string,
		originalEnd: string,
		nextStart: string,
		nextEnd: string,
		originalSessionIndex?: number,
		canCommit?: () => boolean,
	): Promise<boolean> {
		return await this.runSessionWrite('update tracker session by range', async () => {
			if (canCommit?.() === false) return false;
			const task = this.indexer.getTask(operonId);
			if (!task) return false;

			const sessions = parseTrackerList(task.fieldValues['trackers'] ?? '');
			const sessionIndex = this.resolveSessionIndexByRange(
				sessions,
				originalStart,
				originalEnd,
				originalSessionIndex,
			);
			if (sessionIndex < 0) return false;

			const nextSessionRanges = sessions.map(session => session.raw);
			nextSessionRanges.splice(sessionIndex, 1, ...this.buildStoredSessionRanges(nextStart, nextEnd));
			await this.persistTaskSessions(
				task,
				serializeTrackerList(nextSessionRanges),
				localNow(),
				{}, canCommit,
			);
			this.emit('history');
			this.emit('state');
			return true;
		});
	}

	async deleteSession(operonId: string, sessionIndex: number): Promise<boolean> {
		return await this.runSessionWrite('delete tracker session', async () => {
			const task = this.indexer.getTask(operonId);
			if (!task) return false;

			const sessions = parseTrackerList(task.fieldValues['trackers'] ?? '');
			if (sessionIndex < 0 || sessionIndex >= sessions.length) return false;

			sessions.splice(sessionIndex, 1);
			await this.persistTaskSessions(
				task,
				serializeTrackerList(sessions.map(session => session.raw)),
				localNow(),
			);
			this.emit('history');
			this.emit('state');
			return true;
		});
	}

	async deleteSessionByRange(
		operonId: string,
		originalStart: string,
		originalEnd: string,
		originalSessionIndex?: number,
		canCommit?: () => boolean,
	): Promise<boolean> {
		return await this.runSessionWrite('delete tracker session by range', async () => {
			if (canCommit?.() === false) return false;
			const task = this.indexer.getTask(operonId);
			if (!task) return false;

			const sessions = parseTrackerList(task.fieldValues['trackers'] ?? '');
			const sessionIndex = this.resolveSessionIndexByRange(
				sessions,
				originalStart,
				originalEnd,
				originalSessionIndex,
			);
			if (sessionIndex < 0) return false;

			sessions.splice(sessionIndex, 1);
			await this.persistTaskSessions(
				task,
				serializeTrackerList(sessions.map(session => session.raw)),
				localNow(),
				{}, canCommit,
			);
			this.emit('history');
			this.emit('state');
			return true;
		});
	}

	async runSerializedSessionMutation<T>(operation: () => Promise<T>): Promise<T> {
		// The vault lock serializes Runtime session edits. Other writers stay queued through postflight.
		this.sessionPredecessor = this.transitionQueue;
		try {
			return await this.enqueueTransition(operation);
		} finally {
			this.sessionPredecessor = null;
		}
	}

	private async runSessionWrite(context: string, operation: () => Promise<boolean>): Promise<boolean> {
		try {
			return await this.enqueueTransition(operation);
		} catch (error) {
			console.error(`Operon: Failed to ${context}`, error);
			return false;
		}
	}

	private resolveSessionIndexByRange(
		sessions: ReturnType<typeof parseTrackerList>,
		originalStart: string,
		originalEnd: string,
		originalSessionIndex?: number,
	): number {
		if (typeof originalSessionIndex === 'number') {
			const session = sessions[originalSessionIndex];
			if (session?.start === originalStart && session.end === originalEnd) {
				return originalSessionIndex;
			}
		}

		const matchingIndexes = sessions
			.map((session, index) => session.start === originalStart && session.end === originalEnd ? index : -1)
			.filter(index => index >= 0);
		return matchingIndexes.length === 1 ? matchingIndexes[0] : -1;
	}

	hasUnresolvedActiveTask(): boolean {
		const record = this.activeTrackerStore.getActiveForUser();
		return !!record?.taskId && !this.indexer.getTask(record.taskId);
	}

	getActiveState(): ActiveTrackerState | null {
		this.syncActiveFromStore();
		if (!this.activeTracker) return null;
		const task = this.activeTracker.operonId
			? this.indexer.getTask(this.activeTracker.operonId) ?? null
			: null;
		if (this.activeTracker.operonId && !task) return null;

		return {
			operonId: this.activeTracker.operonId,
			start: this.activeTracker.start,
			task,
			elapsedSeconds: this.getElapsedSeconds(),
			isUnassigned: !this.activeTracker.operonId,
		};
	}

	getHistory(rangeDays: number): TrackerHistoryDayGroup[] {
		const generation = this.getIndexerGeneration();
		const locale = getAppLocale(this.app) ?? '';
		const day = localToday();
		if (
			this.historyCache
			&& this.historyCache.day === day
			&& this.historyCache.rangeDays === rangeDays
			&& this.historyCache.generation === generation
			&& this.historyCache.locale === locale
		) {
			return this.historyCache.groups;
		}

		const groups = new Map<string, TrackerHistoryDayGroup>();

		for (const task of this.indexer.getAllTasks()) {
			const sessions = parseTrackerList(task.fieldValues['trackers'] ?? '');
			for (let index = 0; index < sessions.length; index++) {
				const session = sessions[index];
				const dateKey = session.start.substring(0, 10);
				if (!isLocalDateInRange(dateKey, rangeDays)) continue;

				let group = groups.get(dateKey);
				if (!group) {
					group = {
						date: dateKey,
						label: this.formatDayLabel(dateKey),
						totalSeconds: 0,
						sessions: [],
					};
					groups.set(dateKey, group);
				}

				const historySession: TrackerSession = {
					operonId: task.operonId,
					sessionIndex: index,
					start: session.start,
					end: session.end,
					durationSeconds: session.durationSeconds,
					task,
				};
				group.totalSeconds += session.durationSeconds;
				group.sessions.push(historySession);
			}
		}

		const result = Array.from(groups.values())
			.sort((a, b) => b.date.localeCompare(a.date))
			.map(group => ({
				...group,
				sessions: group.sessions.sort((a, b) => b.start.localeCompare(a.start)),
			}));
		this.historyCache = {
			day,
			rangeDays,
			generation,
			locale,
			groups: result,
		};
		return result;
	}

	getActiveOperonId(): string | null {
		this.syncActiveFromStore();
		return this.activeTracker?.operonId ?? null;
	}

	isTimerRunning(operonId: string): boolean {
		this.syncActiveFromStore();
		return this.activeTracker?.operonId === operonId;
	}

	getElapsedSeconds(): number {
		this.syncActiveFromStore();
		if (!this.activeTracker) return 0;
		const startDate = parseLocalDatetime(this.activeTracker.start);
		if (!startDate) return 0;
		return Math.max(0, Math.floor((Date.now() - startDate.getTime()) / 1000));
	}

	getDisplaySeconds(task: IndexedTask): number {
		const base = parseInt(task.fieldValues['duration'] ?? '0', 10) || 0;
		if (!this.isTimerRunning(task.operonId)) return base;
		return base + this.getElapsedSeconds();
	}

	getActiveSessionSeconds(operonId?: string | null): number {
		this.syncActiveFromStore();
		if (!this.activeTracker) return 0;
		if (operonId && this.activeTracker.operonId !== operonId) return 0;
		return this.getElapsedSeconds();
	}

	describeActiveDuration(): string {
		const state = this.getActiveState();
		if (!state) return '';
		return formatDurationHuman(state.elapsedSeconds);
	}

	async flushPendingTransitions(): Promise<void> {
		await this.transitionQueue;
	}

	runWithTransitionLock<T>(operation: () => Promise<T>): Promise<T> {
		return this.enqueueTransition(operation);
	}

	cancelExternalRefresh(): void { this.disposed = true; }

	destroy(): void {
		this.disposed = true;
		this.stopTicker();
		this.listeners.clear();
		this.sessionCreatedListeners.clear();
		this.announcedSessions.clear();
		this.activeTracker = null;
	}

	private async persistTaskSessions(
		task: IndexedTask,
		trackers: string,
		now: string,
		extraFields: Record<string, string> = {},
		canCommit?: () => boolean,
		created = false,
		expectedTrackers?: string,
	): Promise<void> {
		const previousTrackers = task.fieldValues['trackers'] ?? '';
		const duration = trackers ? String(calculateDurationFromTrackers(trackers)) : '';
		// Ancestor timestamps are handled by the duration aggregate refresh below
		// in the same write as totalDuration; touching them here would write every
		// ancestor file twice per session change.
		const wrote = await this.writer.writeTaskFields(task.operonId, {
			trackers,
			duration,
			datetimeModified: now,
			...extraFields,
			}, {
				reindex: 'none',
				canCommit,
				expectedFieldValues: expectedTrackers === undefined ? undefined : { trackers: expectedTrackers },
				touchAncestors: false,
			});
		if (wrote === false) {
			throw new Error('Failed to persist tracker sessions');
		}
		await this.indexer.reindexFilePath(task.primary.filePath, { notify: false });
		this.invalidateHistoryCache();
		await this.refreshAggregateChains(task.operonId, now);
		if (created) this.notifyCreatedSessions(task.operonId, previousTrackers);
		else this.announcedSessions.clear();
	}

	private activeRecordToInternal(record: ActiveTrackerRecord): InternalActiveTracker {
		return {
			id: record.id,
			operonId: record.taskId,
			start: record.start,
			source: record.source,
		};
	}

	private syncActiveFromStore(): void {
		const record = this.activeTrackerStore.getActiveForUser();
		this.activeTracker = record ? this.activeRecordToInternal(record) : null;
	}

	private ownsTrackerOrigin(record: ActiveTrackerRecord): boolean {
		if (!Platform.isDesktopApp) return false;
		try {
			return this.app.loadLocalStorage?.(LOCAL_TRACKER_ORIGIN_KEY) === trackerOrigin(record);
		} catch {
			return false;
		}
	}

	private rememberTrackerOrigin(record: ActiveTrackerRecord | null): void {
		if (!Platform.isDesktopApp) return;
		try {
			this.app.saveLocalStorage?.(LOCAL_TRACKER_ORIGIN_KEY, record ? trackerOrigin(record) : null);
		} catch (error) {
			console.warn('Operon: Failed to update the local timer origin', error);
		}
	}

	private async setActiveTracker(operonId: string | null, start: string, source: TrackerSource, canCommit?: () => boolean): Promise<ActiveTrackerRecord> {
		const record = await this.activeTrackerStore.setActiveForUser({
			taskId: operonId,
			start,
			source,
			createdAt: start,
			updatedAt: localNow(),
		}, canCommit);
		this.activeTracker = this.activeRecordToInternal(record);
		return record;
	}

	private async clearActiveTracker(canCommit?: () => boolean): Promise<void> {
		const previous = this.activeTrackerStore.getActiveForUser();
		await this.activeTrackerStore.clearActiveForUser(undefined, canCommit);
		if (previous && this.ownsTrackerOrigin(previous)) this.rememberTrackerOrigin(null);
		this.activeTracker = null;
	}

	private async restoreActiveRecord(record: ActiveTrackerRecord | null): Promise<void> {
		try {
			if (record) {
				const restored = await this.activeTrackerStore.setActiveForUser(record);
				this.activeTracker = this.activeRecordToInternal(restored);
				this.startTicker();
				return;
			}
			await this.clearActiveTracker();
			this.stopTicker();
		} catch (error) {
			console.error('Operon: Failed to restore previous active timer state', error);
			this.syncActiveFromStore();
			if (this.activeTracker) {
				this.startTicker();
			} else {
				this.stopTicker();
			}
		}
	}

	private async enqueueTransition<T>(operation: () => Promise<T>): Promise<T> {
		const run = this.transitionQueue.then(operation, operation);
		this.transitionQueue = run.catch(() => {});
		return run;
	}

	private buildStoredSessionRanges(start: string, end: string): string[] {
		const fragments = this.getSettings().trackerSplitSessionsAtMidnight
			? splitTrackerRangeByMidnight(start, end)
			: [{ start, end }];
		return fragments.map(fragment => buildTrackerRange(fragment.start, fragment.end));
	}

	private async refreshAggregateChains(operonId: string, modifiedTimestamp: string): Promise<void> {
		const refreshCommittedDuration = async (): Promise<void> => {
			const result = await this.refreshDurationAggregates(operonId, modifiedTimestamp);
			if (result && result.failedWriteCount > 0) {
				throw new Error(`Tracker-duration aggregate refresh reported ${result.failedWriteCount} failed writes`);
			}
		};
		try {
			await refreshCommittedDuration();
		} catch (error) {
			// The session write and child reindex already committed. Retry the
			// idempotent parent rollup once without turning the saved stop/session edit
			// into a failed operation or leaving its active timer running.
			console.warn('Operon: tracker-duration aggregate refresh failed; retrying once', error);
			try {
				await refreshCommittedDuration();
			} catch (retryError) {
				console.warn('Operon: tracker-duration aggregate refresh retry failed', retryError);
			}
		} finally {
			try {
				this.finalizeDurationAggregateRefresh?.();
			} catch (refreshError) {
				console.warn('Operon: tracker-duration final view refresh failed', refreshError);
			}
		}
	}

	private invalidateHistoryCache(): void {
		this.historyCache = null;
	}

	private getIndexerGeneration(): number {
		const maybeIndexer = this.indexer as OperonIndexer & { getGeneration?: () => number };
		return typeof maybeIndexer.getGeneration === 'function'
			? maybeIndexer.getGeneration()
			: 0;
	}

	private formatDayLabel(dateKey: string): string {
		const date = parseLocalDatetime(`${dateKey}T00:00:00`);
		if (!date) return dateKey;
		return new Intl.DateTimeFormat(getAppLocale(this.app), {
			weekday: 'short',
			month: 'short',
			day: 'numeric',
		}).format(date);
	}
}
