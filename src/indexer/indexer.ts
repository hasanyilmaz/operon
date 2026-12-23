import { restoreNativePropertySource, type NativePropertyInline } from './native-property-persistence';
import { applyNativeTextProjection, projectInlineTaskFields } from '../core/inline-property-source';
import { getNativePropertyIndex, NativePropertyIndex, sameSourceValue, type NativePropertySource } from './native-property-index';
/**
 * Operon task indexer.
 * Builds and maintains the in-memory task index with storage-managed persistence.
 *
 * Architecture (from Architecture doc Section 3):
 * - Unified index with three tiers: Hot (open/in-progress), Warm (completed < 90 days), Cold (completed > 90 days)
 * - Primary index: Map<operonId, IndexedTask> for O(1) lookup
 * - Full reindex on startup, incremental updates via file watcher
 * - Atomic persistence (temp-write + replace)
 *
 * Performance targets (Spec Section 17.3):
 * - Full index build (5000 tasks, 1000 files): < 3s
 * - Incremental update (1 file): < 100ms
 * - Find by operonId: < 50ms (O(1) Map lookup)
 */

import { App, TFile } from 'obsidian';
import {
	DuplicateOperonConflict,
	DuplicateRegistrySnapshot,
	IndexedTask,
	IndexedTaskInstance,
	IndexData,
	PlainCheckboxProgress,
	TaskLocation,
} from '../types/fields';
import { CheckboxState, TASK_STATS_CANONICAL_KEYS } from '../types/keys';
import type { KeyMapping, OperonSettings } from '../types/settings';
import { OperonStorage, type IndexV8RecoveryMarkerStatus } from '../storage/operon-storage';
import { type FileScanResult, scanFileWithMappings, inlineLocation, yamlLocation } from './file-scanner';
import { SecondaryIndexes } from './secondary-indexes';
import { clonePipeline, Pipeline, resolveWorkflowStatus } from '../types/pipeline';
import { resolveYamlTaskEffectiveTimestamps } from '../core/yaml-task-file-stat-sync';
import { isOperonExcludedPath } from '../core/operon-path-exclusions';
import { runAsyncAction } from '../core/async-action';
import {
	enginePerfLog,
	enginePerfNow,
	formatEnginePerfTraceMetadata,
	IndexPerfContext,
	isOperonEnginePerfDebugEnabled,
} from '../core/engine-perf';
import { WindowTimeoutHandle, clearWindowTimeout, getOwnerWindow, setWindowTimeout } from '../core/dom-compat';
import { parseTaskStatsReadModel } from '../core/task-stats-read-model';
import { getManagedYamlAliases } from '../core/yaml-fields';
import { buildWorkflowStatusSemanticsSignature } from '../core/workflow-status-semantics';
import {
	buildWorkflowStatusIdentityIndex,
	type WorkflowStatusIdentityIndex,
} from '../core/workflow-status-identity';
import { computeIndexTier } from './index-tier';
import { buildIndexV8SemanticsSignature } from './persistence/index-v8-semantics';
import type {
	IndexV8CoherenceBasis,
	IndexV8RuntimeCoherenceBasis,
} from './persistence/index-v8-contract';
import {
	IndexV8PersistenceCoordinator,
	sealIndexData,
	type IndexV8PersistenceInput,
	type IndexV8PrimaryInput,
	type IndexV8RuntimePhase,
} from './persistence/index-v8-persistence-coordinator';
import type { IndexV8MaintenanceRunResult } from './persistence/index-v8-maintenance-scheduler';
import {
	IndexV8StorageError,
	type IndexV8CleanupPlan,
	type IndexV8CleanupResult,
	type IndexV8MaintenanceDiagnostics,
	type IndexV8CanonicalResetPlan,
	type IndexV8CanonicalResetResult,
	type IndexV8LoadResult,
} from './persistence/index-v8-store';
import {
	prepareIndexV8Startup,
	type IndexV8FallbackReason,
} from './persistence/index-v8-startup';
import {
	IndexV8CodecError,
	buildIndexV8Snapshot,
	getIndexV8CanonicalInstanceKeys,
	hasValidIndexV8Provenance,
	projectIndexDataToV8Sources,
	type IndexV8SourceStat,
} from './persistence/index-v8-codec';
import {
	IndexV8ParityError,
	projectIndexV8IncrementalParity,
} from './persistence/index-v8-parity';
import { IndexV8IncrementalCompileError } from './persistence/index-v8-incremental-compiler';
import {
	getIndexV8ShardId,
	normalizeIndexV8SourcePath,
} from './persistence/index-v8-partition';
import type { IndexV8ShardId } from './persistence/index-v8-contract';

// The final bounded confirmation allows a snapshot that first becomes complete
// at the 7-second probe to prove stability without exceeding ~15 seconds.
const INDEX_V8_SETTLE_DELAYS_MS = [1_000, 3_000, 7_000, 3_000] as const;
const INDEX_V8_RETRY_AT_MS = [10_000, 30_000, 60_000] as const;
const INDEX_V8_MARKDOWN_QUIET_MS = 2_000;
const AGGREGATE_FIELD_PATCH_KEYS = new Set([
	'progress',
	...TASK_STATS_CANONICAL_KEYS,
	'totalDuration',
	'totalEstimate',
	'datetimeModified',
]);

export interface DescendantTaskSummary {
	total: number;
	done: number;
	cancelled: number;
	hasDescendants: boolean;
	allDone: boolean;
}

export interface IndexedTaskDelta {
	before: IndexedTask | null;
	after: IndexedTask | null;
}

export type IndexReconciliationEvent =
	| { kind: 'full'; generation: number }
	| { kind: 'incremental'; generation: number; affectedOperonIds: string[]; changes?: readonly IndexedTaskDelta[]; sourcePaths?: string | readonly string[] };

export type IndexDurableRevisionState =
	| 'available'
	| 'missing'
	| 'recovery-required'
	| 'unavailable';

export type IndexDurableRevisionSnapshot =
	| {
		status: 'available';
		snapshotId: string;
		committedAt: string;
	}
	| {
		status: Exclude<IndexDurableRevisionState, 'available'>;
	};

export interface IndexRevisionSourceSnapshot {
	ramGeneration: number;
	durable: Readonly<IndexDurableRevisionSnapshot>;
}

export type IndexRamSettlementState = 'settled' | 'unloading';

export interface IndexRamSettlementSnapshot {
	state: IndexRamSettlementState;
	ramGeneration: number;
}

export type IndexRecoveryStatus = 'recovering' | 'review-required';

export type IndexLiveReadAuthorityState =
	| 'verified'
	| 'settling'
	| 'recovery-required'
	| 'unverified'
	| 'unloading';

/**
 * Primitive-only statement of whether the current RAM index is suitable for a
 * live verified read. It intentionally exposes no persistence or index service.
 */
export interface IndexLiveReadAuthoritySnapshot {
	state: IndexLiveReadAuthorityState;
	recoveryStatus?: IndexRecoveryStatus;
	ramGeneration: number;
	settled: boolean;
	coherenceBasis: IndexV8RuntimeCoherenceBasis;
	lastFullScanAt: string | null;
	durable: Readonly<IndexDurableRevisionSnapshot>;
}

export type IndexedTaskSnapshot = Readonly<
	Omit<IndexedTask, 'fieldValues' | 'tags' | 'primary' | 'plainCheckboxProgress' | 'legacyPlainCheckboxProgress'>
	& {
		fieldValues: Readonly<Record<string, string>>;
		tags: readonly string[];
		primary: Readonly<TaskLocation>;
		plainCheckboxProgress?: Readonly<NonNullable<IndexedTask['plainCheckboxProgress']>>;
		legacyPlainCheckboxProgress?: Readonly<NonNullable<IndexedTask['legacyPlainCheckboxProgress']>>;
	}
>;

export type IndexedTaskInstanceSnapshot = Readonly<
	IndexedTaskSnapshot & Pick<IndexedTaskInstance, 'instanceKey'>
>;

export interface ReindexOptions {
	notify?: boolean;
	perfContext?: IndexPerfContext;
}

interface CommittedMutationReindexOptions extends ReindexOptions {
	deferPersistWhile?: () => boolean;
	/** Return false if the watcher has already taken over this source's notification. */
	onCommittedScan?: (file: TFile, scan: FileScanResult) => boolean | void;
	requireAllSources?: boolean;
	/** Destination to previous path for confirmed moves, including rolled-back moves. */
	renamedFrom?: ReadonlyMap<string, string>;
}

export type CachedIndexLoadResult =
	| {
		status: 'loaded';
		source: 'v8';
		requiresFullReindex: boolean;
		fallbackReason?: IndexV8FallbackReason;
	}
	| { status: 'missing'; fallbackReason?: IndexV8FallbackReason }
	| {
		status: 'incompatible';
		reason: 'version';
		expectedVersion: number;
		cachedVersion: number | null;
	}
	| {
		status: 'incompatible';
		reason: 'workflow-semantics';
		expectedSignature: string;
		cachedSignature: string | null;
	}
	| {
		status: 'incompatible';
		reason: 'index-semantics';
		expectedSignature: string;
		cachedSignature: string;
	};

export interface IndexV8ReadStore {
	load(): Promise<IndexV8LoadResult>;
	load(verifiedManifest: string | undefined): Promise<IndexV8LoadResult | undefined>;
	stillMissingShard?(base: Extract<IndexV8LoadResult, { status: 'incomplete' }>): Promise<boolean>;
	manifestPayloadMatches?(expectedPayload: string): Promise<boolean>;
	planCleanup?(): Promise<IndexV8CleanupPlan>;
	applyCleanup?(plan: IndexV8CleanupPlan, isActive?: () => boolean): Promise<IndexV8CleanupResult>;
	diagnoseMaintenance?(): Promise<IndexV8MaintenanceDiagnostics>;
	planCanonicalV8Reset?(
		desiredShardPayloads?: ReadonlyMap<IndexV8ShardId, string>,
	): Promise<IndexV8CanonicalResetPlan>;
	applyCanonicalV8Reset?(plan: IndexV8CanonicalResetPlan): Promise<IndexV8CanonicalResetResult>;
}

export type IndexV8HealthState =
	| 'healthy'
	| 'recovery-required'
	| 'sync-settling'
	| 'incomplete'
	| 'invalid'
	| 'unsupported'
	| 'missing';

export interface IndexV8DiagnosticSnapshot {
	health: IndexV8HealthState;
	runtimePhase: IndexV8RuntimePhase;
	verifiedThisSession: boolean;
	taskCount: number;
	sourceCount: number;
	activeShardCount: number;
	activeBytes: number;
	maxShardBytes: number;
	averageShardBytes: number;
	recoveryMarkerPresent: boolean;
	manifestStatus: IndexV8LoadResult['status'];
	dirtySourceCount: number;
	codes: string[];
}

export interface IndexV8RecoveryScheduler {
	now(): number;
	delay?(delayMs: number): Promise<void>;
	schedule?(delayMs: number, run: () => Promise<void>): () => void;
}

interface IndexRecovery {
	started: number;
	attempt: number;
	wait?: { due: number; resume: () => void | Promise<void>; cancel?: () => void };
	scannedIncomplete: boolean;
	readTimedOut?: boolean;
	uncertainClear?: boolean;
	scan?: { completed: number };
	sourceRevision?: number;
	waitingForMarkdown?: string;
	gap?: Extract<IndexV8LoadResult, { status: 'incomplete' }>;
}

type RecoveryBase = Extract<IndexV8LoadResult, { status: 'loaded' | 'incomplete' }>;

export interface AggregateFieldPatch {
	operonId: string;
	payload: Record<string, string>;
}

export interface AggregateFieldPatchOptions {
	perfContext?: IndexPerfContext;
}

function normalizePlainCheckboxProgress(
	progress: PlainCheckboxProgress | null | undefined,
): PlainCheckboxProgress | undefined {
	if (!progress) return undefined;
	const total = Number(progress.total);
	const completed = Number(progress.completed);
	if (!Number.isInteger(total) || total <= 0) return undefined;
	if (!Number.isInteger(completed) || completed < 0) return undefined;
	return {
		total,
		completed: Math.min(completed, total),
	};
}

function compareDuplicateInstances(left: IndexedTaskInstance, right: IndexedTaskInstance): number {
	const timeCompare = (right.datetimeModified ?? '').localeCompare(left.datetimeModified ?? '');
	return timeCompare !== 0 ? timeCompare : left.instanceKey.localeCompare(right.instanceKey);
}

interface PersistIndexOptions {
	deferPersistWhile?: () => boolean;
	immediate?: boolean;
	unchangedSources?: boolean;
	coherenceBasis?: IndexV8CoherenceBasis;
	dirtySourcePaths?: Iterable<string>;
	affectedOperonIds?: Iterable<string>;
	forceFull?: boolean;
	perfContext?: IndexPerfContext;
}

export interface IndexV8DirtyBatch {
	sequence: number;
	dirtySourcePaths: ReadonlySet<string>;
	affectedOperonIds: ReadonlySet<string>;
	forceFull: boolean;
}

interface PendingIndexChanges {
	deferPersistWhile?: () => boolean;
	startupStats?: ReadonlyMap<string, IndexV8SourceStat>;
	indexedAtMs: number;
	dirtySourcePaths: Set<string>;
	affectedOperonIds: Set<string>;
	forceFull: boolean;
	retry: boolean;
	requestCount: number;
	perfContext: IndexPerfContext;
}

interface IndexState {
 nativeSources: Map<string, NativePropertySource>;
 nativeSettings?: Pick<OperonSettings, 'keyMappings' | 'inlinePropertyDefinitions'>;
	tasks: Map<string, IndexedTask>;
	taskInstances: Map<string, IndexedTaskInstance>;
	operonIdInstances: Map<string, Set<string>>;
	duplicateConflicts: Map<string, DuplicateOperonConflict>;
	fileMtimes: Map<string, number>;
	fileSizes: Map<string, number>;
	sourceInstanceKeys: Map<string, Set<string>>;
	sourcePathsByShard: Map<IndexV8ShardId, Set<string>>;
	secondary: SecondaryIndexes;
}

interface SourceRename {
	from: string;
	to: string;
	instances: IndexedTaskInstance[];
	stamp: string;
}

interface FullIndexBuild {
	state: IndexState;
	workflowStatusSemanticsSignature: string;
	indexV8SemanticsSignature: string;
	fileCount: number;
	setupMs: number;
	enumerateMs: number;
	scanMs: number;
}

export class OperonIndexer {
	private app: App;
	private storage: OperonStorage;

	/** Primary index: operonId → IndexedTask */
	private tasks: Map<string, IndexedTask> = new Map();

	/** Source-level instances keyed by exact location. */
	private taskInstances: Map<string, IndexedTaskInstance> = new Map();

	/** All known instance keys per operonId. */
	private operonIdInstances: Map<string, Set<string>> = new Map();

	/** Duplicate operonId conflicts derived from taskInstances. */
	private duplicateConflicts: Map<string, DuplicateOperonConflict> = new Map();

	/** Instance keys that may temporarily share an operonId during an atomic format transition. */
	private expectedDuplicateTransitionInstances: Map<string, Map<string, number>> = new Map();

	/** File mtime cache for incremental detection */
	private fileMtimes: Map<string, number> = new Map();
	private fileSizes: Map<string, number> = new Map();
 private nativePublicationPaths = new Set<string>();
	/** Rebuildable persistence indexes; values reference taskInstances rather than copying tasks. */
	private sourceInstanceKeys: Map<string, Set<string>> = new Map();
	private sourcePathsByShard: Map<IndexV8ShardId, Set<string>> = new Map();

	/** Secondary indexes for fast queries */
	secondary: SecondaryIndexes;

	/** Debounce timer for coalescing rapid file events */
	private reindexTimer: WindowTimeoutHandle | null = null;
	private pendingFiles: Set<string> = new Set();
	private readonly inFlightReindexPaths = new Set<string>();
	private readonly reindexPathWaiters = new Map<string, Set<() => void>>();
	private debounceMs: number;


	/** Report whether views may need to rebuild task content after an index update. */
	onIndexUpdated: ((mayHaveTaskChanges: boolean) => void) | null = null;
	private readonly indexUpdatedListeners = new Set<() => void>();
	onIndexV8Persisted: (() => void) | null = null;
	onIndexRecoveryNotice: ((kind: 'source' | 'manual') => void) | null = null;
	onTasksRemoved: ((removedTasks: IndexedTask[], evidence?: { kind: 'source-scan' | 'file-delete'; filePaths?: readonly string[] }) => void) | null = null;
	onTasksChanged: ((changes: IndexedTaskDelta[]) => void) | null = null;
	private readonly reconciliationListeners = new Set<(event: IndexReconciliationEvent) => void>();

	/** Millisecond watermark of the last verified snapshot. */
	private lastSavedAt: number = 0;

	/** Monotonic token for caches that depend on indexed task state */
	private generation = 0;
	private pendingPersistData: PendingIndexChanges | null = null;
	private persistTimer: WindowTimeoutHandle | null = null;
	private persistRetryScheduled = false;
	private readonly persistDebounceMs = 350;
	private readonly writeGraceMs = 1_000;
	private autoWriteWindow?: { flushDue: boolean };
	private indexOperationTail: Promise<void> = Promise.resolve();
	private startupScan?: {
		paths: Set<string>;
		patches: Map<IndexedTaskInstance, Record<string, string>>;
		transitions: Set<string>;
	};
	private coherentWorkflowStatusSemanticsSignature: string | null = null;
	private coherentIndexV8SemanticsSignature: string | null = null;
	private persistenceSequence = 0;
	private lastDurableCommittedAt = '';
	private durableRevisionState: IndexDurableRevisionState;
	private durableV8SnapshotId: string | null = null;
	private pendingRamOperationCount = 0;
	private activeRamOperationRelease: (() => void) | null = null;
	private readonly ramSettlementWaiters = new Set<
		(snapshot: Readonly<IndexRamSettlementSnapshot>) => void
	>();
	private lastFullScanAt = '';
	// A failed incremental scan keeps its last graph for display, not for fresh automation totals.
	private readonly failedScans = new Set<string>();
	private coherenceBasis: IndexV8RuntimeCoherenceBasis = 'unverified';
	private startupV8SourceStats: Map<string, IndexV8SourceStat> | null = null;
 private startupScheduledReindex: Set<string> | null = null;
	private startupV8CommittedAtMs = 0;
	private startupMarkerRequired = false;
	private markedStartup?: {
		manifestPayload?: string;
		scan?: { built: FullIndexBuild; input: IndexV8PersistenceInput; revision: number; generation: number };
	};
	private shuttingDown = false;
	private recoveryRequired = false;
	private recoveryStopped = false;
	private recovery: IndexRecovery | null = null;
	private sourceNoticeShown = false;
	private recoveryNeedsReview = false;
	private lastMarkdownEventAt = 0;
	private sourceRevision = 0;
	private syncRecovery: Promise<void> | null = null;

	constructor(
		app: App,
		storage: OperonStorage,
		private readonly indexV8PersistenceCoordinator: IndexV8PersistenceCoordinator | null = null,
		private readonly indexV8Store: IndexV8ReadStore | null = null,
		private readonly indexV8RecoveryScheduler: IndexV8RecoveryScheduler = {
			now: () => Date.now(),
			schedule: (ms, run) => {
				const win = getOwnerWindow(app.workspace?.containerEl);
				const timer = win.setTimeout(() => { void run(); }, ms);
				return () => win.clearTimeout(timer);
			},
		},
	) {
		this.app = app;
		this.storage = storage;
  getNativePropertyIndex(app).bindSourceRefresh(path => this.reindexFilePath(path));
		this.secondary = new SecondaryIndexes();
		this.debounceMs = storage.getSettings().indexEventDebounceMs;
		this.durableRevisionState = indexV8PersistenceCoordinator || indexV8Store
			? 'missing'
			: 'unavailable';
	}

	/**
	 * Adds a transient index-update listener without taking ownership of the
	 * legacy single callback used by the plugin lifecycle.
	 */
	subscribeIndexUpdates(listener: () => void): () => void {
		this.indexUpdatedListeners.add(listener);
		return () => {
			this.indexUpdatedListeners.delete(listener);
		};
	}

	private notifyIndexUpdated(mayHaveTaskChanges = true): void {
		this.onIndexUpdated?.(mayHaveTaskChanges);
		for (const listener of [...this.indexUpdatedListeners]) {
			try {
				listener();
			} catch (error) {
				console.error('Operon: index update listener failed', error);
			}
		}
	}

	// --- Full Reindex ---

	/**
	 * Full vault reindex. Scans all .md files and builds complete index.
	 * Architecture doc Section 4.1: Target < 3s for 5000 tasks across 1000 files.
	 */
	async fullReindex(): Promise<void> {
		if (this.shuttingDown) return;
		await this.enqueueIndexOperation(() => this.consumeStartupScheduledReindex(() => this.doFullReindex()));
	}

	/** Optional verification keeps serving the coherent startup index until publication. */
	async verifyStartupIndex(): Promise<boolean> {
		if (this.startupScan || this.recoveryStopped || this.recovery || this.recoveryRequired
			|| this.coherenceBasis !== 'verified-full-scan') return false;
		const scan = {
			paths: new Set<string>(),
			patches: new Map<IndexedTaskInstance, Record<string, string>>(),
			transitions: new Set<string>(),
		};
		this.startupScan = scan;
		try {
			const start = enginePerfNow();
			const built = await this.buildFullIndexState(undefined, scan.paths);
			if (this.pendingFiles.size) await this.awaitRamSettlement();
			if (scan !== this.startupScan) return false;
			return await this.enqueueIndexOperation(async () => {
				if (scan !== this.startupScan || this.recovery || this.recoveryRequired
					|| built.indexV8SemanticsSignature !== this.coherentIndexV8SemanticsSignature) return false;

				const staged = built.state;
				// Full source edits already published their native properties. Keep those live.
				for (const path of scan.paths) {
					this.removeTasksByFile(path, staged);
					staged.fileMtimes.delete(path);
					staged.fileSizes.delete(path);
					const mtime = this.fileMtimes.get(path);
					if (mtime === undefined) continue;
					staged.fileMtimes.set(path, mtime);
					staged.fileSizes.set(path, this.fileSizes.get(path)!);
					for (const task of this.instancesForFile(path)) this.insertTaskInstance(task, staged);
				}
				// Aggregate patches cover fields only. Keep other tasks discovered in the same note.
				for (const [instance, payload] of scan.patches) {
					const path = instance.primary.filePath;
					if (scan.paths.has(path)) continue;
					const target = staged.taskInstances.get(instance.instanceKey);
					if (target?.operonId !== instance.operonId) continue;
					this.applyAggregateFieldPatch(target, payload);
					this.reconcileOperonId(target.operonId, staged);
					staged.fileMtimes.set(path, this.fileMtimes.get(path)!);
					staged.fileSizes.set(path, this.fileSizes.get(path)!);
				}
				for (const id of scan.transitions) this.reconcileOperonId(id, staged);
				await this.publishFullIndex(built, start);
				return true;
			});
		} finally {
			if (this.startupScan === scan) this.startupScan = undefined;
		}
	}

	getIndexV8RuntimePhase(): IndexV8RuntimePhase {
		return this.indexV8PersistenceCoordinator?.getRuntimePhase?.() ?? (this.recoveryRequired ? 'recovery-required' : 'idle');
	}

	/** Stat-gated monitor entry point. A changed stat is validated before recovery starts. */
	async observeIndexV8ManifestChange(): Promise<void> {
		if (this.recoveryRequired) return this.retryIndexV8Recovery();
		const store = this.indexV8Store;
		const writer = this.indexV8PersistenceCoordinator;
		if (!store || !writer || this.shuttingDown) return;
		// Read after any queued write has finished postflight and adopted its baseline.
		const loaded = await this.enqueueIndexOperation(async () => {
			if (this.shuttingDown || this.recoveryRequired) return;
			const current = await store.load(writer.verifiedBaseline?.manifestPayload);
			if (current?.status !== 'loaded') return current;
			if (store.manifestPayloadMatches && !await store.manifestPayloadMatches(current.manifestPayload)) return current;
			if (writer.isVerifiedBaseline(current.manifestPayload)) return;
			if (this.getIndexV8RuntimePhase() === 'idle' && this.isRamSettled()
				&& !this.pendingPersistData && !this.startupScheduledReindex
				&& this.coherenceBasis === 'verified-full-scan'
				&& this.coherentIndexV8SemanticsSignature === current.manifest.indexSemanticsSignature
				&& writer.adoptEquivalentBaseline(current)) {
				this.markDurableRevisionAvailable(current.manifest.snapshotId, current.manifest.committedAt);
				return;
			}
			return current;
		}, { affectsRam: false });
		// Recovery enqueues its own work, so it must run outside the operation above.
		if (!loaded || this.shuttingDown || this.recoveryRequired) return;
		if (loaded.status === 'invalid' || loaded.status === 'unsupported') {
			await this.enterCurrentStateRecoveryRequired(loaded.code);
			return;
		}
		await this.requestIndexV8SyncRecovery(`manifest-${loaded.status}`, loaded.status === 'incomplete' ? loaded : undefined);
	}

	recoverStartupV8IfNeeded(reason?: IndexV8FallbackReason): void {
		if (this.durableRevisionState === 'available') return;
		if (reason === 'incomplete' || reason === 'io-error') {
			void this.requestIndexV8SyncRecovery(`startup-${reason}`);
		}
	}

	private async doFullReindex(): Promise<void> {
		const startTime = enginePerfNow();
		const startup = this.recovery ? undefined : this.markedStartup;
		const revision = this.sourceRevision;
		const built = await this.buildFullIndexState();
		if (startup && startup === this.markedStartup && !this.recovery) {
			// Seal native values before publication moves them out of the staged state.
			startup.scan = { built, input: this.prepareRecoveryInput(built), revision, generation: this.generation + 1 };
		}
		await this.publishFullIndex(built, startTime);
	}

	private async publishFullIndex(built: FullIndexBuild, startTime: number): Promise<void> {
		const {
			state: staged,
			workflowStatusSemanticsSignature,
			indexV8SemanticsSignature,
			fileCount,
			setupMs,
			enumerateMs,
			scanMs,
		} = built;
		const secondaryStart = enginePerfNow();
		if (this.markedStartup?.scan?.built !== built) staged.secondary.rebuild(staged.tasks);
		const secondaryMs = enginePerfNow() - secondaryStart;
		enginePerfLog('secondary.rebuild.full', `${Math.round(secondaryMs)}ms`, `tasks=${staged.tasks.size}`);
		const commitStartedAt = enginePerfNow();
		this.commitIndexState(staged);
		this.coherentWorkflowStatusSemanticsSignature = workflowStatusSemanticsSignature;
		this.coherentIndexV8SemanticsSignature = indexV8SemanticsSignature;
		this.lastFullScanAt = new Date().toISOString();
		this.coherenceBasis = 'verified-full-scan';
		this.generation += 1;
		// The live index and generation are coherent at this point. A full scan's
		// immediate V8 commit is deliberately outside the RAM settlement barrier.
		this.settleActiveRamOperation();
		const commitMs = enginePerfNow() - commitStartedAt;

		const elapsed = enginePerfNow() - startTime;
		console.debug(`Operon: Full reindex completed — ${this.tasks.size} tasks from ${fileCount} files in ${elapsed.toFixed(0)}ms`);

		const persistStartedAt = enginePerfNow();
		await this.persistIndex({
			immediate: true,
			forceFull: true,
			perfContext: { source: 'full-reindex' },
		});
		const persistMs = enginePerfNow() - persistStartedAt;
		enginePerfLog(
			'index.reindex.full',
			`files=${fileCount}`,
			`tasks=${this.tasks.size}`,
			`instances=${this.taskInstances.size}`,
			`setupMs=${Math.round(setupMs)}`,
			`enumerateMs=${Math.round(enumerateMs)}`,
			`scanMs=${Math.round(scanMs)}`,
			`secondaryMs=${Math.round(secondaryMs)}`,
			`commitMs=${Math.round(commitMs)}`,
			`persistMs=${Math.round(persistMs)}`,
			`totalMs=${Math.round(enginePerfNow() - startTime)}`,
		);
		this.emitIndexReconciliation({ kind: 'full', generation: this.generation });
		this.notifyIndexUpdated();
	}

	private async buildFullIndexState(recovery?: IndexRecovery, edits?: Set<string>): Promise<FullIndexBuild> {
		const setupStartedAt = enginePerfNow();
		const staged = this.createEmptyIndexState();
		const settingsSnapshot = structuredClone(this.storage.getSettings({ committedMappings: true }));
		staged.nativeSettings = settingsSnapshot;
		const pipelineSnapshot = settingsSnapshot.pipelines.map(pipeline => clonePipeline(pipeline));
		const workflowStatusSemanticsSignature = buildWorkflowStatusSemanticsSignature(pipelineSnapshot);
		const indexV8SemanticsSignature = buildIndexV8SemanticsSignature(settingsSnapshot);
		const workflowStatusIdentityIndex = buildWorkflowStatusIdentityIndex(pipelineSnapshot);
		const setupMs = enginePerfNow() - setupStartedAt;

		const enumerateStartedAt = enginePerfNow();
		const files = this.app.vault.getMarkdownFiles()
			.filter(file => !isOperonExcludedPath(file.path, settingsSnapshot));
		const enumerateMs = enginePerfNow() - enumerateStartedAt;

		const scanStartedAt = enginePerfNow();
		const progress = recovery?.scan;
		for (const file of files) {
			if (edits && edits !== this.startupScan?.paths) break;
			const path = file.path;
			if (edits?.has(path)) continue;
			// A recovery scan must not pair old text with a newer source watermark.
			const before = (recovery || this.markedStartup) && { path: file.path, mtime: file.stat.mtime, size: file.stat.size };
			try {
				await this.indexFile(file, staged, pipelineSnapshot, workflowStatusIdentityIndex, settingsSnapshot.keyMappings, settingsSnapshot);
			} catch (error) {
				if (edits?.has(path)) continue;
				if (!recovery) throw error;
				throw new IndexV8StorageError('SOURCE_SCAN_FAILED', 'Could not finish scanning Markdown during recovery');
			}
			if (before && ((recovery && (this.recovery !== recovery || recovery.scan !== progress)) || before.path !== file.path
				|| before.mtime !== file.stat.mtime || before.size !== file.stat.size)) {
				if (recovery) throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'Source changed during recovery');
				// Let startup finish and hand the invalidated scan to the protected rebase.
				this.noteMarkdownEvent();
			}
			if (progress) progress.completed++;
		}
		const scanMs = enginePerfNow() - scanStartedAt;

		return {
			state: staged,
			workflowStatusSemanticsSignature,
			indexV8SemanticsSignature,
			fileCount: files.length,
			setupMs,
			enumerateMs,
			scanMs,
		};
	}

	/**
	 * Load cached index from disk, then verify in background.
	 * Architecture doc Section 4.5: Load cached first (< 100ms), background verify.
	 */
	async loadCachedIndex(): Promise<CachedIndexLoadResult> {
		let fallbackReason: IndexV8FallbackReason | undefined;
		const markerStatus = await this.inspectDurableV8RecoveryMarker();
		if (markerStatus !== 'missing') {
			this.markDurableRevisionState('recovery-required');
			if (markerStatus === 'required') {
				this.startupMarkerRequired = true;
				this.markedStartup = {};
				const loaded = await this.waitForRecovery(null, this.validateIndexV8Now());
				if (!loaded) {
					await this.enterRecoveryRequired(new IndexV8StorageError('SOURCE_SCAN_FAILED', 'Marked startup read timed out'),
						{ source: 'v8-startup' }, 1);
					return { status: 'missing', fallbackReason: 'recovery-required' };
				}
				this.indexV8PersistenceCoordinator?.rememberStartupBase?.(loaded);
				if (loaded.status === 'loaded' && hasValidIndexV8Provenance(loaded.manifest)) {
					this.markedStartup = { manifestPayload: loaded.manifestPayload };
				}
			} else {
				this.disableIndexWrites('UNUSABLE_MARKER');
				this.notifyManualRecovery();
			}
			enginePerfLog('index.load.cached', 'status=recovery-required', 'source=marker', `marker=${markerStatus}`);
			return { status: 'missing', fallbackReason: 'recovery-required' };
		}
		if (this.indexV8Store) {
			const collectTimings = isOperonEnginePerfDebugEnabled();
			const startedAt = collectTimings ? enginePerfNow() : 0;
			const loadStartedAt = collectTimings ? enginePerfNow() : 0;
			const loaded = await this.indexV8Store.load();
			const loadMs = collectTimings ? enginePerfNow() - loadStartedAt : 0;
			const expectedSignature = buildIndexV8SemanticsSignature(this.storage.getSettings({ committedMappings: true }));
			const decision = prepareIndexV8Startup(loaded, expectedSignature);
			if (decision.status !== 'eligible') {
				this.indexV8PersistenceCoordinator?.rememberStartupBase?.(loaded, decision.status === 'incompatible');
			}
			if (decision.status === 'incompatible') {
				this.markDurableRevisionState('missing');
				enginePerfLog(
					'index.load.cached',
					'source=v8',
					'status=incompatible-index-semantics',
					`loadMs=${Math.round(loadMs)}`,
					`totalMs=${Math.round(collectTimings ? enginePerfNow() - startedAt : 0)}`,
				);
				return {
					status: 'incompatible',
					reason: 'index-semantics',
					expectedSignature: decision.expectedSignature,
					cachedSignature: decision.cachedSignature,
				};
			}
			if (decision.status === 'eligible') {
				try {
					const native = getNativePropertyIndex(this.app);
					native.configure(this.storage.getSettings({ committedMappings: true }));
					await native.ensure([]);
					const currentSignature = buildIndexV8SemanticsSignature(this.storage.getSettings({ committedMappings: true }));
					if (currentSignature !== expectedSignature) {
						return { status: 'incompatible', reason: 'index-semantics',
							expectedSignature: currentSignature, cachedSignature: decision.manifest.indexSemanticsSignature };
					}
					const stagingStartedAt = collectTimings ? enginePerfNow() : 0;
					const staged = this.createEmptyIndexState();
					const settings = this.storage.getSettings({ committedMappings: true });
					const cachedInlineSources = new Map<string, readonly NativePropertyInline[]>();
					if (loaded.status === 'loaded') for (const shard of loaded.validatedSnapshot.shards) for (const source of shard.sources) {
						let restored = restoreNativePropertySource(source.native);
						if (!restored && settings.keyMappings.some(mapping => mapping.isSystem === false && mapping.type === 'text')) {
							const file = this.app.vault.getAbstractFileByPath(source.path);
							if (!(file instanceof TFile) || file.stat.mtime !== source.mtimeMs || file.stat.size !== source.sizeBytes) {
								return { status: 'incompatible', reason: 'index-semantics', expectedSignature, cachedSignature: decision.manifest.indexSemanticsSignature };
							}
							restored = (await scanFileWithMappings(this.app, file, settings.keyMappings)).nativeProperties;
							if (file.stat.mtime !== source.mtimeMs || file.stat.size !== source.sizeBytes) {
								return { status: 'incompatible', reason: 'index-semantics', expectedSignature, cachedSignature: decision.manifest.indexSemanticsSignature };
							}
						}
						if (restored) cachedInlineSources.set(source.path, restored.inline);
					}
					if (buildIndexV8SemanticsSignature(this.storage.getSettings({ committedMappings: true })) !== expectedSignature) {
						return { status: 'incompatible', reason: 'index-semantics', expectedSignature, cachedSignature: decision.manifest.indexSemanticsSignature };
					}
					const hydrateText = (task: IndexedTask): void => {
						if (task.primary.format !== 'inline') return;
						const parsed = cachedInlineSources.get(task.primary.filePath)?.find(item =>
							item.operonId === task.operonId && item.lineNumber === task.primary.lineNumber);
						if (parsed) applyNativeTextProjection(task.fieldValues, parsed, settings.keyMappings, settings.inlinePropertyDefinitions);
					};
					for (const [operonId, task] of decision.tasks) {
						hydrateText(task);
						staged.tasks.set(operonId, task);
					}
					for (const [instanceKey, task] of decision.taskInstances) {
						hydrateText(task);
						staged.taskInstances.set(instanceKey, task);
					}
					for (const [operonId, instanceKeys] of decision.operonIdInstances) {
						staged.operonIdInstances.set(operonId, instanceKeys);
					}
					for (const [filePath, stat] of decision.sourceStats) {
						staged.fileMtimes.set(filePath, stat.mtimeMs);
						staged.fileSizes.set(filePath, stat.sizeBytes);
					}
					const conflictTime = new Date().toISOString();
					for (const operonId of decision.duplicateOperonIds) {
						const task = staged.tasks.get(operonId);
						const instanceKeys = staged.operonIdInstances.get(operonId);
						if (!task || !instanceKeys) continue;
						const instances = Array.from(instanceKeys)
							.map(instanceKey => staged.taskInstances.get(instanceKey))
							.filter((instance): instance is IndexedTaskInstance => !!instance)
							.sort(compareDuplicateInstances);
						staged.duplicateConflicts.set(operonId, {
							operonId,
							instances,
							detectedAt: conflictTime,
							updatedAt: conflictTime,
							canonicalInstanceKey: this.buildInstanceKey(task.primary),
						});
					}
					const stagingMs = collectTimings ? enginePerfNow() - stagingStartedAt : 0;
					const secondaryStartedAt = collectTimings ? enginePerfNow() : 0;
					staged.secondary.rebuild(staged.tasks);
					const secondaryMs = collectTimings ? enginePerfNow() - secondaryStartedAt : 0;
					if (collectTimings && loaded.status === 'loaded') loaded.metrics.secondaryRebuildMs = secondaryMs;
					const workflowStatusSemanticsSignature = buildWorkflowStatusSemanticsSignature(
						this.storage.getSettings({ committedMappings: true }).pipelines,
					);
					const startupSourceStats = new Map(decision.sourceStats);
					this.rebuildSourcePersistenceIndexes(staged);
					this.commitIndexState(staged);
					if (loaded.status === 'loaded') {
						const native = getNativePropertyIndex(this.app);
						for (const shard of loaded.validatedSnapshot.shards) for (const source of shard.sources) {
							native.restore(source.path, source.native, `${source.mtimeMs}:${source.sizeBytes}`);
						}
					}
					this.markDurableRevisionAvailable(
						decision.manifest.snapshotId,
						decision.manifest.committedAt,
					);
					this.lastFullScanAt = decision.manifest.lastFullScanAt;
					this.coherenceBasis = 'verified-full-scan';
					this.coherentWorkflowStatusSemanticsSignature = workflowStatusSemanticsSignature;
					this.coherentIndexV8SemanticsSignature = decision.manifest.indexSemanticsSignature;
					if (loaded.status === 'loaded') {
						this.indexV8PersistenceCoordinator?.adoptVerifiedBaseline?.(loaded.manifestPayload, {
							workflowStatusSemanticsSignature,
							lastFullReindex: decision.manifest.lastFullScanAt,
							tasks: Object.fromEntries(staged.tasks),
							taskInstances: Object.fromEntries(staged.taskInstances),
						}, loaded.manifest);
					}
					this.startupV8SourceStats = startupSourceStats;
					this.startupV8CommittedAtMs = this.lastSavedAt;
					this.generation += 1;
					enginePerfLog(
						'index.load.cached',
						'source=v8',
						'status=loaded',
						`tasks=${this.tasks.size}`,
						`instances=${this.taskInstances.size}`,
						`sources=${decision.sourceStats.size}`,
						`bytes=${loaded.status === 'loaded' ? loaded.metrics.manifestBytes + loaded.metrics.shardBytes : 0}`,
						`loadMs=${Math.round(loadMs)}`,
						`hydrationMs=${Math.round(decision.hydrationMs)}`,
						`stagingMs=${Math.round(stagingMs)}`,
						`secondaryMs=${Math.round(secondaryMs)}`,
						`totalMs=${Math.round(collectTimings ? enginePerfNow() - startedAt : 0)}`,
					);
					this.emitIndexReconciliation({ kind: 'full', generation: this.generation });
					return { status: 'loaded', source: 'v8', requiresFullReindex: false };
				} catch {
					fallbackReason = 'hydration-failed';
					this.markDurableRevisionState('missing');
					enginePerfLog(
						'index.load.cached',
						'source=v8',
						'status=fallback',
						'code=hydration-failed',
						`loadMs=${Math.round(loadMs)}`,
						`totalMs=${Math.round(collectTimings ? enginePerfNow() - startedAt : 0)}`,
					);
				}
			} else {
				fallbackReason = decision.reason;
				this.markDurableRevisionState(
					decision.reason === 'invalid' || decision.reason === 'unsupported'
						? 'recovery-required'
						: 'missing',
				);
				enginePerfLog(
					'index.load.cached',
					'source=v8',
					'status=fallback',
					`code=${decision.code ?? decision.reason}`,
					`loadMs=${Math.round(loadMs)}`,
					`totalMs=${Math.round(collectTimings ? enginePerfNow() - startedAt : 0)}`,
				);
			}
		}
		return { status: 'missing', ...(fallbackReason ? { fallbackReason } : {}) };
	}

	private async inspectDurableV8RecoveryMarker(): Promise<IndexV8RecoveryMarkerStatus> {
		const storage = this.storage as OperonStorage & {
			inspectIndexV8RecoveryRequired?: () => Promise<IndexV8RecoveryMarkerStatus>;
			hasIndexV8RecoveryRequired?: () => Promise<boolean>;
		};
		if (storage.inspectIndexV8RecoveryRequired) return await storage.inspectIndexV8RecoveryRequired();
		return await storage.hasIndexV8RecoveryRequired?.() ? 'required' : 'missing';
	}

	/**
	 * Scan only files modified since the cache was last saved.
	 * Fast on normal restarts (few or no changed files); catches agent-written tasks.
	 */
	async diffReindex(): Promise<void> {
		if (this.shuttingDown) return;
		await this.enqueueIndexOperation(async () => {
			if (this.lastSavedAt === 0) return; // no timestamp — skip
			const startTime = performance.now();
			const files = this.app.vault.getMarkdownFiles()
				.filter(file => !isOperonExcludedPath(file.path, this.storage.getSettings({ committedMappings: true })));
			const changed = files.filter(f => f.stat.mtime > this.lastSavedAt);

			if (changed.length === 0) return;

			await this.doReindexFilesBatch(changed.map(file => file.path));
			const elapsed = performance.now() - startTime;
			console.debug(`Operon: Diff reindex completed — ${changed.length} changed files in ${elapsed.toFixed(0)}ms`);
		});
	}

	/** The same conservative candidate policy drives startup events and index reconciliation. */
 getStartupSourceCandidates(): Set<string> {
  const settings = this.storage.getSettings({ committedMappings: true });
  const files = this.app.vault.getMarkdownFiles();
  const stats = this.startupV8SourceStats;
  if (!stats) return new Set(files.filter(file => !isOperonExcludedPath(file.path, settings)).map(file => file.path));
  const current = new Map(files.map(file => [file.path, file]));
  const candidates = new Set<string>();
  const removed: IndexV8SourceStat[] = [];
  for (const [path, cached] of stats) {
   const file = current.get(path);
   if (!file || isOperonExcludedPath(path, settings)) { candidates.add(path); removed.push(cached); }
   else if (file.stat.mtime !== cached.mtimeMs || file.stat.size !== cached.sizeBytes) candidates.add(path);
  }
  for (const file of files) {
   if (stats.has(file.path) || isOperonExcludedPath(file.path, settings)) continue;
   if (file.stat.mtime > this.startupV8CommittedAtMs || file.stat.ctime > this.startupV8CommittedAtMs
    || removed.some(stat => stat.mtimeMs === file.stat.mtime && stat.sizeBytes === file.stat.size)
    || this.mightContainTaskFromMetadata(file, settings)) candidates.add(file.path);
  }
  return candidates;
 }

 /** Hold per-file scheduling until the startup scan can absorb it in one operation. */
 beginStartupFileEvents(): void { this.startupScheduledReindex ??= new Set(); }
 endStartupFileEvents(): void {
  const pending = this.startupScheduledReindex;
  this.startupScheduledReindex = null;
  for (const path of pending ?? []) this.scheduleReindex(path);
 }
 async flushStartupFileEvents(): Promise<void> {
  await this.enqueueIndexOperation(() => this.consumeStartupScheduledReindex(async paths => {
   if (paths.length) await this.doReindexFilesBatch([...paths], { notify: false }, true);
  }));
 }
 private async consumeStartupScheduledReindex(operation: (paths: readonly string[]) => Promise<void>): Promise<void> {
  const pending = this.startupScheduledReindex;
  if (pending) this.startupScheduledReindex = new Set();
  try { await operation([...(pending ?? [])]); }
  catch (error) {
   if (this.startupScheduledReindex) for (const path of pending ?? []) this.startupScheduledReindex.add(path);
   throw error;
  }
 }

 /** Reconcile the verified snapshot and real startup edits in one index operation. */
 async reconcileV8StartupSources(): Promise<void> {
  if (this.shuttingDown || !this.startupV8SourceStats) return;
  await this.enqueueIndexOperation(() => this.consumeStartupScheduledReindex(async pending => {
   const startedAt = enginePerfNow();
   const cachedSources = this.startupV8SourceStats?.size ?? 0;
   const candidates = this.getStartupSourceCandidates();
   for (const path of pending) candidates.add(path);
   if (candidates.size) await this.doReindexFilesBatch([...candidates], {
    notify: false, perfContext: { source: 'v8-startup-reconcile' },
   }, true);
   this.startupV8SourceStats = null;
   this.startupV8CommittedAtMs = 0;
   enginePerfLog('index.v8.startup.reconcile', `cachedSources=${cachedSources}`,
    `candidates=${candidates.size}`, `totalMs=${Math.round(enginePerfNow() - startedAt)}`);
  }));
 }

	private mightContainTaskFromMetadata(file: TFile, settings: OperonSettings): boolean {
		const cache = this.app.metadataCache?.getFileCache(file);
		// Metadata can still be settling during Sync startup. Failing open prevents a missed task.
		if (!cache) return true;
		if (cache.listItems === undefined && cache.frontmatter === undefined) return true;
		if (cache.listItems?.some(item => item.task !== undefined)) return true;
		const frontmatter = cache.frontmatter;
		if (!frontmatter) return false;
		return getManagedYamlAliases('operonId', settings.keyMappings).some(key => (
			Object.prototype.hasOwnProperty.call(frontmatter, key)
		));
	}

	// --- Incremental Reindex ---

	/**
	 * Schedule an incremental reindex for a file.
	 * Debounces rapid events (Spec Section 9.4, Architecture doc Section 4.2).
	 */
	scheduleReindex(filePath: string): void {
		if (this.shuttingDown || this.shouldSkipExcludedPath(filePath)) return;
  this.noteMarkdownEvent();
  if (this.startupScheduledReindex) { this.startupScheduledReindex.add(filePath); return; }
		this.pendingFiles.add(filePath);
  getNativePropertyIndex(this.app).markPending(filePath);

		if (this.reindexTimer) {
			clearWindowTimeout(this.reindexTimer);
		}

		this.reindexTimer = setWindowTimeout(() => {
			const files = [...this.pendingFiles];
			this.pendingFiles.clear();
			this.reindexTimer = null;

			void (async () => {
				if (files.length === 1) {
					await this.reindexFilePath(files[0]);
					return;
				}

				// Batch reindex: process all files, then notify once
				await this.reindexFilesBatch(files);
			})();
		}, this.debounceMs);
	}

	/**
	 * Reindex a single file by path.
	 * Architecture doc Section 4.2: Target < 50ms for single file.
	 */
	async reindexFilePath(filePath: string, options: ReindexOptions = {}): Promise<void> {
		if (this.shuttingDown) return;
		if (this.inFlightReindexPaths.has(filePath)) {
			await this.awaitTrackedReindexPath(filePath);
			return;
		}
		// During exact shard restoration this queued refresh already holds RAM settlement.
		// A buffered edit still invalidates the scan via notePendingSourceChange.
		const restoring = this.recovery?.gap && this.recovery.scannedIncomplete;
		if (!restoring) this.noteMarkdownEvent();
		this.inFlightReindexPaths.add(filePath);
  getNativePropertyIndex(this.app).markPending(filePath);
		try {
			await this.enqueueIndexOperation(() => {
				const scan = this.doReindexFilePath(filePath, options);
				if (!restoring) return scan;
				return scan.then(async () => {
					if (!this.recoveryRequired && !this.isAutomationSourceCurrent(filePath)) {
						await this.enterRecoveryRequired(new IndexV8StorageError('SOURCE_SCAN_FAILED', 'Queued recovery refresh failed'),
							{ source: 'v8-sync-recovery' }, 1);
					}
				});
			});
		} finally {
			this.finishTrackedReindexPath(filePath);
		}
	}

	/** Clear stale stamps and report whether removing this source needs publication. */
	private retireSourceMetadata(path: string, taskCount: number): boolean {
		this.fileMtimes.delete(path);
		this.fileSizes.delete(path);
		if (taskCount || this.failedScans.has(path)) return true;
		// The background scan may have discovered a task not yet present in RAM.
		this.startupScan?.paths.add(path);
		return false;
	}

	private async doReindexFilePath(
		filePath: string,
		options: ReindexOptions = {},
		knownFile?: TFile,
		knownContent?: string,
	): Promise<void> {
		const startedAt = enginePerfNow();
		if (!this.isPathIndexable(filePath)) {
			const beforeById = this.snapshotCanonicalTasksByInstanceFile(filePath);
			if (!this.retireSourceMetadata(filePath, beforeById.size)) return;
			const removedTasks = this.removeTasksByFile(filePath);
			const deltas = this.applySecondaryDeltas(beforeById);
			this.generation += 1;
			await this.persistIndex({
				dirtySourcePaths: [filePath],
				affectedOperonIds: beforeById.keys(),
				perfContext: this.resolveIndexPerfContext(options.perfContext, 'reindex-file-excluded'),
			});
			this.emitIncrementalReconciliation(beforeById.keys(), deltas, filePath);
			this.notifyTaskChanges(deltas, options);
			if (options.notify !== false && removedTasks.length > 0) {
				this.onTasksRemoved?.(removedTasks);
			}
			if (options.notify !== false) {
				this.notifyIndexUpdated(beforeById.size > 0);
			}
			enginePerfLog(
				'index.reindex.incremental',
				'files=1',
				'excluded=true',
				`totalMs=${Math.round(enginePerfNow() - startedAt)}`,
			);
			return;
		}

		const file = knownFile?.path === filePath
			? knownFile
			: this.app.vault.getAbstractFileByPath(filePath);
		if (!(file instanceof TFile) || file.extension !== 'md') return;

		const staged = this.createEmptyIndexState();
		const scanStartedAt = enginePerfNow();
		let scannedIds: Set<string>;
		try {
			scannedIds = await this.indexFile(
				file,
				staged,
				undefined,
				undefined,
				undefined,
				undefined,
				knownContent,
			);
		} catch (error) {
			this.startupScan = undefined;
			this.failedScans.add(filePath);
			getNativePropertyIndex(this.app).fail(filePath);
   console.warn(`Operon: failed to reindex ${filePath}; keeping previous index state`, error);
			return;
		}
		const scanMs = enginePerfNow() - scanStartedAt;

		const reconcileStartedAt = enginePerfNow();
		const beforeById = this.snapshotCanonicalTasksByInstanceFile(filePath);

		const { removed: removedCandidates, unchanged } = this.replaceFileScan(filePath, staged);
		const reconcileMs = enginePerfNow() - reconcileStartedAt;

		// Update secondary indexes for affected task ids only
		const secondaryStartedAt = enginePerfNow();
		const deltas = this.applySecondaryDeltas(beforeById, scannedIds);
		const secondaryMs = enginePerfNow() - secondaryStartedAt;
		this.generation += 1;

		// Persist (debounced via write queue)
		const persistStartedAt = enginePerfNow();
		const affectedOperonIds = new Set([...beforeById.keys(), ...scannedIds]);
		await this.persistIndex({
			unchangedSources: unchanged,
			dirtySourcePaths: [filePath],
			affectedOperonIds,
			perfContext: this.resolveIndexPerfContext(options.perfContext, 'reindex-file'),
		});
		const persistScheduleMs = enginePerfNow() - persistStartedAt;
		const removedTasks = this.collectActuallyRemovedTasks(removedCandidates);
		this.emitIncrementalReconciliation(affectedOperonIds, deltas, filePath);
		this.notifyTaskChanges(deltas, options);
		if (options.notify !== false && removedTasks.length > 0) {
			this.onTasksRemoved?.(removedTasks, { kind: 'source-scan' });
		}

		// Notify listeners that the index has changed (e.g. refresh views)
		if (options.notify !== false) {
			this.notifyIndexUpdated(affectedOperonIds.size > 0);
		}
		enginePerfLog(
			'index.reindex.incremental',
			'files=1',
			`scanMs=${Math.round(scanMs)}`,
			`replaceAndReconcileMs=${Math.round(reconcileMs)}`,
			`secondaryMs=${Math.round(secondaryMs)}`,
			`persistScheduleMs=${Math.round(persistScheduleMs)}`,
			`totalMs=${Math.round(enginePerfNow() - startedAt)}`,
		);
	}

	/**
	 * Batch reindex multiple files, then notify once at the end.
	 * Avoids firing onIndexUpdated per-file when many files are pending.
	 */
	async reindexFilesBatch(filePaths: string[], options: ReindexOptions = {}): Promise<void> {
		if (this.shuttingDown) return;
		const uniquePaths = Array.from(new Set(filePaths));
		const existingFlights = uniquePaths
			.filter(filePath => this.inFlightReindexPaths.has(filePath))
			.map(filePath => this.awaitTrackedReindexPath(filePath));
		const newPaths = uniquePaths.filter(filePath => !this.inFlightReindexPaths.has(filePath));
		if (newPaths.length === 0) {
			await Promise.all(existingFlights);
			return;
		}
		this.noteMarkdownEvent();
		for (const filePath of newPaths) { this.inFlightReindexPaths.add(filePath); getNativePropertyIndex(this.app).markPending(filePath); }
		try {
			await this.enqueueIndexOperation(() => this.doReindexFilesBatch(newPaths, options));
		} finally {
			for (const filePath of newPaths) this.finishTrackedReindexPath(filePath);
		}
		await Promise.all(existingFlights);
	}

	/**
	 * Mutation postflight barrier for exact affected sources. It consumes any
	 * matching debounced request, joins an already-running scan, and returns the
	 * RAM generations observed around the coalesced reindex.
	 */
	async reindexAffectedSources(
		filePaths: readonly string[],
		options: ReindexOptions = {},
	): Promise<Readonly<{ beforeGeneration: number; afterGeneration: number }>> {
		const paths = Array.from(new Set(filePaths.map(path => path.trim()).filter(Boolean))).sort();
		const beforeGeneration = this.generation;
		if (paths.length === 0 || this.shuttingDown) {
			return Object.freeze({ beforeGeneration, afterGeneration: this.generation });
		}
		for (const filePath of paths) this.pendingFiles.delete(filePath);
		if (this.pendingFiles.size === 0 && this.reindexTimer) {
			clearWindowTimeout(this.reindexTimer);
			this.reindexTimer = null;
		}
		if (paths.length === 1) {
			await this.reindexFilePath(paths[0], options);
		} else {
			await this.reindexFilesBatch(paths, options);
		}
		return Object.freeze({ beforeGeneration, afterGeneration: this.generation });
	}

	/**
	 * Committed mutation barrier for exact task sources. A vault-event scan may
	 * have captured pre-write content before the durable mutation began; joining
	 * that scan is therefore insufficient. Settle it first, then publish one
	 * fresh scan for every committed source before semantic postflight.
	 */
	async reindexCommittedMutationSources(
		filePaths: readonly string[],
		options: CommittedMutationReindexOptions = {},
	): Promise<void> {
		const paths = Array.from(new Set(filePaths.map(path => path.trim()).filter(Boolean))).sort();
		if (!paths.length) return;
		while (!this.shuttingDown) {
			const existingFlights = paths
				.filter(filePath => this.inFlightReindexPaths.has(filePath))
				.map(filePath => this.awaitTrackedReindexPath(filePath));
			if (existingFlights.length === 0) break;
			await Promise.all(existingFlights);
		}
		if (this.shuttingDown) {
			if (options.requireAllSources) throw new Error('Index shut down before committed sources were refreshed');
			return;
		}
		for (const filePath of paths) this.pendingFiles.delete(filePath);
		if (this.pendingFiles.size === 0 && this.reindexTimer) {
			clearWindowTimeout(this.reindexTimer);
			this.reindexTimer = null;
		}
		this.noteMarkdownEvent();
		for (const filePath of paths) { this.inFlightReindexPaths.add(filePath); getNativePropertyIndex(this.app).markPending(filePath); }
		try {
			await this.enqueueIndexOperation(() => this.doReindexFilesBatch(paths, options));
		} finally {
			for (const filePath of paths) this.finishTrackedReindexPath(filePath);
		}
	}

	/**
	 * Exact post-write retry used only after a joined vault-event scan failed
	 * to publish the task expected by a committed source mutation.
	 */
	async forceReindexFilePathAfterMutation(
		filePath: string,
		options: ReindexOptions = {},
	): Promise<void> {
		if (this.shuttingDown) return;
		if (this.inFlightReindexPaths.has(filePath)) {
			await this.awaitTrackedReindexPath(filePath);
		}
		if (this.shuttingDown) return;
		this.pendingFiles.delete(filePath);
		if (this.pendingFiles.size === 0 && this.reindexTimer) {
			clearWindowTimeout(this.reindexTimer);
			this.reindexTimer = null;
		}
		this.noteMarkdownEvent();
		this.inFlightReindexPaths.add(filePath);
  getNativePropertyIndex(this.app).markPending(filePath);
		try {
			await this.enqueueIndexOperation(() => this.doReindexFilePath(filePath, options));
		} finally {
			this.finishTrackedReindexPath(filePath);
		}
	}

	/** Exact post-trash settlement that removes stale tasks before graph continuation. */
	async forceRemoveFilePathAfterMutation(
		filePath: string,
		options: ReindexOptions = {},
	): Promise<void> {
		if (this.shuttingDown) return;
		if (this.inFlightReindexPaths.has(filePath)) {
			await this.awaitTrackedReindexPath(filePath);
		}
		this.pendingFiles.delete(filePath);
		if (this.pendingFiles.size === 0 && this.reindexTimer) {
			clearWindowTimeout(this.reindexTimer);
			this.reindexTimer = null;
		}
		this.noteMarkdownEvent();
		this.inFlightReindexPaths.add(filePath);
  getNativePropertyIndex(this.app).markPending(filePath);
		try {
			await this.enqueueIndexOperation(() => this.doHandleFileDelete(filePath, options));
		} finally {
			this.finishTrackedReindexPath(filePath);
		}
	}

	/**
	 * Immediate exact-source reindex for a TFile returned by TaskWriter.
	 * Newly created files can precede Vault path registration briefly.
	 */
	async forceReindexKnownFileAfterMutation(
		file: TFile,
		options: ReindexOptions = {},
		knownContent?: string,
	): Promise<void> {
		if (this.shuttingDown || file.extension !== 'md') return;
		if (this.inFlightReindexPaths.has(file.path)) {
			await this.awaitTrackedReindexPath(file.path);
		}
		this.pendingFiles.delete(file.path);
		if (this.pendingFiles.size === 0 && this.reindexTimer) {
			clearWindowTimeout(this.reindexTimer);
			this.reindexTimer = null;
		}
		this.noteMarkdownEvent();
		this.inFlightReindexPaths.add(file.path);
  getNativePropertyIndex(this.app).markPending(file.path);
		try {
			await this.enqueueIndexOperation(
				() => this.doReindexFilePath(file.path, options, file, knownContent),
			);
		} finally {
			this.finishTrackedReindexPath(file.path);
		}
	}

	/**
	 * Exact post-write barrier that resolves the expected task from the same
	 * index-operation turn as the known-content scan. A queued vault event
	 * cannot overwrite the freshly scanned RAM state between reindex and
	 * resolution.
	 */
	async forceReindexKnownFileAndResolveTaskAfterMutation(
		file: TFile,
		operonId: string,
		options: ReindexOptions = {},
		knownContent?: string,
	): Promise<IndexedTask | undefined> {
		if (this.shuttingDown || file.extension !== 'md') return undefined;
		if (this.inFlightReindexPaths.has(file.path)) {
			await this.awaitTrackedReindexPath(file.path);
		}
		this.pendingFiles.delete(file.path);
		if (this.pendingFiles.size === 0 && this.reindexTimer) {
			clearWindowTimeout(this.reindexTimer);
			this.reindexTimer = null;
		}
		this.noteMarkdownEvent();
		this.inFlightReindexPaths.add(file.path);
  getNativePropertyIndex(this.app).markPending(file.path);
		try {
			return await this.enqueueIndexOperation(async () => {
				await this.doReindexFilePath(file.path, options, file, knownContent);
				return this.tasks.get(operonId);
			});
		} finally {
			this.finishTrackedReindexPath(file.path);
		}
	}

	/**
	 * Update aggregate-maintained fields in the live index without re-scanning
	 * parent files. This is intentionally limited to fields that do not affect
	 * secondary indexes.
	 */
	async commitAggregateFieldPatches(
		patches: AggregateFieldPatch[],
		options: AggregateFieldPatchOptions = {},
	): Promise<boolean> {
		if (this.shuttingDown) return false;
		return await this.enqueueIndexOperation(() => this.doCommitAggregateFieldPatches(patches, options));
	}

	private async doCommitAggregateFieldPatches(
		patches: AggregateFieldPatch[],
		options: AggregateFieldPatchOptions = {},
	): Promise<boolean> {
		if (patches.length === 0) return true;
		for (const patch of patches) {
			for (const key of Object.keys(patch.payload)) {
				if (!AGGREGATE_FIELD_PATCH_KEYS.has(key)) return false;
			}
		}

		const prepared: Array<{
			task: IndexedTask;
			instance: IndexedTaskInstance;
			payload: Record<string, string>;
			file: TFile;
		}> = [];
		for (const patch of patches) {
			const task = this.tasks.get(patch.operonId);
			if (!task) return false;
			const instance = this.taskInstances.get(this.buildInstanceKey(task.primary));
			if (!instance) return false;
			const file = this.app.vault.getAbstractFileByPath(task.primary.filePath);
			if (!(file instanceof TFile)) return false;
			prepared.push({ task, instance, payload: patch.payload, file });
		}

		for (const { task, instance, payload, file } of prepared) {
			this.applyAggregateFieldPatch(task, payload);
			this.applyAggregateFieldPatch(instance, payload);
			const patches = this.startupScan?.patches;
			if (patches) patches.set(instance, { ...patches.get(instance), ...payload });
			this.fileMtimes.set(file.path, file.stat.mtime);
			this.fileSizes.set(file.path, file.stat.size);
		}
		this.generation += 1;
		await this.persistIndex({
			dirtySourcePaths: new Set(prepared.map(({ file }) => file.path)),
			affectedOperonIds: new Set(prepared.map(({ task }) => task.operonId)),
			perfContext: this.resolveIndexPerfContext(options.perfContext, 'aggregate-index-patch'),
		});
		this.emitIncrementalReconciliation(prepared.map(({ task }) => task.operonId));
		return true;
	}

	private applyAggregateFieldPatch(
		task: IndexedTask | IndexedTaskInstance,
		payload: Record<string, string>,
	): void {
		for (const [key, value] of Object.entries(payload)) {
			if (value) {
				task.fieldValues[key] = value;
			} else {
				delete task.fieldValues[key];
			}
			if (key === 'datetimeModified') {
				task.datetimeModified = value;
			}
		}
	}

	private async doReindexFilesBatch(
		filePaths: string[], options: CommittedMutationReindexOptions = {}, requireAllSources = options.requireAllSources,
	): Promise<void> {
		const { renamedFrom } = options;
		const failedPaths: string[] = [];
		const startedAt = enginePerfNow();
		const scanAndHydrationStartedAt = enginePerfNow();
		const pipelines = this.storage.getSettings({ committedMappings: true }).pipelines;
		const workflowStatusIdentityIndex = buildWorkflowStatusIdentityIndex(pipelines);
		const removedTasks: IndexedTask[] = [];
		const scannedPaths = new Set<string>();
		const beforeById = new Map<string, IndexedTask | undefined>();
		const scannedIds = new Set<string>();
		let mutated = false;
		let unchangedSources = true;
		const renameSources = new Set(renamedFrom?.values());
		const scans = options.onCommittedScan ? new Map<TFile, FileScanResult>() : undefined;
		const forgetPath = (path: string) => {
			const existing = this.snapshotCanonicalTasksByInstanceFile(path);
			if (!this.retireSourceMetadata(path, existing.size)) return;
			unchangedSources = false;
			for (const [id, task] of existing) {
				if (!beforeById.has(id)) beforeById.set(id, task);
			}
			removedTasks.push(...this.removeTasksByFile(path));
			mutated = true;
		};
		const retireRenameSource = (destination: string) => {
			const previous = renamedFrom?.get(destination);
			if (previous && !this.app.vault.getAbstractFileByPath(previous)) forgetPath(previous);
		};
		for (const fp of filePaths) {
			const file = this.app.vault.getAbstractFileByPath(fp);
			// Retire a moved task's old identity only when its destination has been read.
			if (renameSources.has(fp) && !file) continue;
			if (!this.isPathIndexable(fp)) {
				forgetPath(fp);
				retireRenameSource(fp);
				continue;
			}
			if (!(file instanceof TFile) || file.extension !== 'md') {
				if (options.requireAllSources) failedPaths.push(fp);
				forgetPath(fp);
				continue;
			}
			const staged = this.createEmptyIndexState();
			let fileScannedIds: Set<string>;
			try {
				fileScannedIds = await this.indexFile(file, staged, pipelines, workflowStatusIdentityIndex, undefined, undefined, undefined, scans);
			} catch (error) {
				this.startupScan = undefined;
				this.failedScans.add(fp);
				getNativePropertyIndex(this.app).fail(fp);
				console.warn(`Operon: failed to reindex ${fp}; keeping previous index state`, error);
				failedPaths.push(fp);
				continue;
			}
			retireRenameSource(fp);
			for (const [operonId, task] of this.snapshotCanonicalTasksByInstanceFile(fp)) {
				if (!beforeById.has(operonId)) beforeById.set(operonId, task);
			}
			const { removed, unchanged } = this.replaceFileScan(fp, staged);
			removedTasks.push(...removed);
			unchangedSources &&= unchanged;
			scannedPaths.add(fp);
			for (const operonId of fileScannedIds) {
				scannedIds.add(operonId);
			}
			mutated = true;
		}
		const failure = requireAllSources && failedPaths.length
			? new Error(options.requireAllSources ? 'Committed source reconciliation failed' : 'Startup source reconciliation failed')
			: null;
		if (!mutated) {
			if (failure) throw failure;
			enginePerfLog('index.reindex.incremental', `files=${filePaths.length}`, 'mutated=false', `totalMs=${Math.round(enginePerfNow() - startedAt)}`);
			return;
		}
		const scanAndHydrationMs = enginePerfNow() - scanAndHydrationStartedAt;
		const secondaryStartedAt = enginePerfNow();
		const deltas = this.applySecondaryDeltas(beforeById, scannedIds);
		const secondaryMs = enginePerfNow() - secondaryStartedAt;
		this.generation += 1;
		const persistStartedAt = enginePerfNow();
		const affectedOperonIds = new Set([...beforeById.keys(), ...scannedIds]);
		await this.persistIndex({
			unchangedSources,
			dirtySourcePaths: filePaths,
			affectedOperonIds,
			deferPersistWhile: options.deferPersistWhile,
			perfContext: this.resolveIndexPerfContext(options.perfContext, 'reindex-batch'),
		});
		const persistScheduleMs = enginePerfNow() - persistStartedAt;
		const actuallyRemovedTasks = this.collectActuallyRemovedTasks(removedTasks);
		this.emitIncrementalReconciliation(affectedOperonIds, deltas, filePaths);
		this.notifyTaskChanges(deltas, options);
		if (options.notify !== false && actuallyRemovedTasks.length > 0) {
			this.onTasksRemoved?.(actuallyRemovedTasks, { kind: 'source-scan', filePaths: [...scannedPaths] });
		}
		if (options.notify !== false) {
			this.notifyIndexUpdated(affectedOperonIds.size > 0);
		}
		enginePerfLog(
			'index.reindex.incremental',
			`files=${filePaths.length}`,
			`scanAndHydrationMs=${Math.round(scanAndHydrationMs)}`,
			`secondaryMs=${Math.round(secondaryMs)}`,
			`persistScheduleMs=${Math.round(persistScheduleMs)}`,
			`totalMs=${Math.round(enginePerfNow() - startedAt)}`,
		);
		if (failure) throw failure;
		if (scans && options.onCommittedScan) {
			let notify = false;
			for (const [file, scan] of scans) {
				if (options.onCommittedScan(file, scan) !== false) notify = true;
			}
			if (notify && options.notify === false) this.notifyIndexUpdated();
		}
	}

	/**
	 * Handle file deletion: remove all tasks from that file.
	 */
	async handleFileDelete(filePath: string): Promise<void> {
		if (this.shuttingDown || (!this.pendingRamOperationCount && this.shouldSkipExcludedPath(filePath))) return;
		this.noteMarkdownEvent();
		await this.enqueueIndexOperation(() => this.doHandleFileDelete(filePath));
	}

	private async doHandleFileDelete(filePath: string, options: ReindexOptions = {}): Promise<void> {
		const beforeById = this.snapshotCanonicalTasksByInstanceFile(filePath);
		if (!this.retireSourceMetadata(filePath, beforeById.size) && !this.isPathIndexable(filePath)) return;
		const removedTasks = this.removeTasksByFile(filePath);
		const deltas = this.applySecondaryDeltas(beforeById);
		this.generation += 1;
		await this.persistIndex({
			dirtySourcePaths: [filePath],
			affectedOperonIds: beforeById.keys(),
			perfContext: this.resolveIndexPerfContext(options.perfContext, 'file-delete'),
		});
		this.emitIncrementalReconciliation(beforeById.keys(), deltas, filePath);
		this.notifyTaskChanges(deltas, options);
		if (options.notify !== false && removedTasks.length > 0) {
			this.onTasksRemoved?.(removedTasks, { kind: 'file-delete' });
		}
	}

	/**
	 * Handle file rename: update all task locations and ensure pending reindex
	 * targets the new path. Also schedules a fresh reindex so file content
	 * (which may have changed before the move) is re-read at the new location.
	 */
	handleFileRename(oldPath: string, newPath: string): void {
		if (this.shuttingDown) return;
		if (!this.pendingRamOperationCount && this.shouldSkipExcludedPath(oldPath) && this.shouldSkipExcludedPath(newPath)) return;
		this.noteMarkdownEvent();
		void this.enqueueIndexOperation(() => this.doHandleFileRename(oldPath, newPath));
	}

	private async doHandleFileRename(oldPath: string, newPath: string): Promise<void> {
		const native = getNativePropertyIndex(this.app);
		native.remove(oldPath);
		const state = this.getLiveIndexState();
		// Freeze the source before changing instance keys, including same-bucket renames.
		const instances = [...this.instancesForFile(oldPath, state)];
		const beforeById = this.snapshotCanonicalTasksByInstanceFile(oldPath, instances);
		if (!this.isPathIndexable(newPath)) {
			this.fileMtimes.delete(newPath);
			this.fileSizes.delete(newPath);
			if (!this.retireSourceMetadata(oldPath, instances.length)) return;
			const removedTasks = this.removeTasksByFile(oldPath, state, instances);
			const deltas = this.applySecondaryDeltas(beforeById);
			this.generation += 1;
			await this.persistIndex({
				dirtySourcePaths: [oldPath, newPath],
				affectedOperonIds: beforeById.keys(),
				perfContext: { source: 'file-rename-excluded' },
			});
			this.emitIncrementalReconciliation(beforeById.keys(), deltas, oldPath);
			this.notifyTaskChanges(deltas);
			if (removedTasks.length > 0) this.onTasksRemoved?.(removedTasks);
			this.notifyIndexUpdated();
			return;
		}
		native.markPending(newPath);
		const moved: IndexedTaskInstance[] = [];
		for (const task of instances) {
			const oldKey = task.instanceKey;
			const nextPrimary = {
				...task.primary,
				filePath: newPath,
			};
			const newKey = this.buildInstanceKey(nextPrimary);
			this.taskInstances.delete(oldKey);
			this.removeSourceInstanceKey(oldPath, oldKey, state);
			const next = { ...task, instanceKey: newKey, primary: nextPrimary };
			this.taskInstances.set(newKey, next);
			this.addSourceInstanceKey(newPath, newKey, state);
			moved.push(next);
			const instanceKeys = this.operonIdInstances.get(task.operonId);
			if (instanceKeys) {
				instanceKeys.delete(oldKey);
				instanceKeys.add(newKey);
			}
		}

		if (this.failedScans.delete(oldPath)) this.failedScans.add(newPath);
		// Migrate any pending reindex from old path → new path
		if (this.pendingFiles.has(oldPath)) {
			this.pendingFiles.delete(oldPath);
			this.pendingFiles.add(newPath);
		}

		this.fileMtimes.delete(oldPath);
		this.fileMtimes.delete(newPath);
		this.fileSizes.delete(oldPath);
		this.fileSizes.delete(newPath);
		const renamedFile = this.app.vault.getAbstractFileByPath(newPath);
		if (renamedFile instanceof TFile) {
			this.fileMtimes.set(newPath, renamedFile.stat.mtime);
			this.fileSizes.set(newPath, renamedFile.stat.size);
		} else {
			this.invalidateV8Coherence();
		}

		for (const operonId of beforeById.keys()) this.reconcileOperonId(operonId, state);
		const deltas = this.applySecondaryDeltas(beforeById);
		this.generation += 1;
		await this.persistIndex({
			dirtySourcePaths: [oldPath, newPath],
			affectedOperonIds: beforeById.keys(),
			perfContext: { source: 'file-rename' },
		});
		// A duplicate (including an expected transition) may switch the representative in another file.
		const rename = renamedFile instanceof TFile && moved.length
			&& moved.every(task => this.operonIdInstances.get(task.operonId)?.size === 1)
			? { from: oldPath, to: newPath, instances: moved, stamp: `${this.fileMtimes.get(newPath)}:${this.fileSizes.get(newPath)}` }
			: undefined;
		this.emitIncrementalReconciliation(beforeById.keys(), deltas, [oldPath, newPath], rename);
		this.notifyTaskChanges(deltas);

		// Notify views immediately so filter/editor show updated path
		this.notifyIndexUpdated();

		// Schedule a reindex of the new path so fresh content is re-read
		// (the file may have been modified before the move — e.g., status change
		// triggered the rename via FileTransport)
		this.scheduleReindex(newPath);
	}

	// --- Internal Indexing ---

	/**
	 * Index a single file: scan for tasks and merge into primary index.
	 */
	private async indexFile(
		file: TFile,
		state: IndexState = this.getLiveIndexState(),
		pipelines: Pipeline[] = this.storage.getSettings({ committedMappings: true }).pipelines,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex = buildWorkflowStatusIdentityIndex(pipelines),
		keyMappings: KeyMapping[] = this.storage.getSettings({ committedMappings: true }).keyMappings,
		exclusionSettings: OperonSettings = this.storage.getSettings({ committedMappings: true }),
		knownContent?: string,
		scans?: Map<TFile, FileScanResult>,
	): Promise<Set<string>> {
  state.nativeSettings ??= structuredClone({ keyMappings, inlinePropertyDefinitions: exclusionSettings.inlinePropertyDefinitions });
		const scannedIds = new Set<string>();
		if (isOperonExcludedPath(file.path, exclusionSettings)) {
			state.fileMtimes.delete(file.path);
			state.fileSizes.delete(file.path);
			return scannedIds;
		}

		const result = await scanFileWithMappings(this.app, file, keyMappings, knownContent);
		scans?.set(file, result);
		state.fileMtimes.set(file.path, result.mtime);
  if (result.inlineTasks.length || result.yamlTask) state.nativeSources.set(file.path, result.nativeProperties);
		state.fileSizes.set(file.path, result.sizeBytes);

		// Process inline tasks
		for (const parsed of result.inlineTasks) {
			if (!parsed.operonId) continue;
			scannedIds.add(parsed.operonId);

			const location = inlineLocation(parsed.filePath, parsed.lineNumber);
			const { fieldValues, tags } = projectInlineTaskFields(parsed, keyMappings, exclusionSettings.inlinePropertyDefinitions);
			const workflowState = resolveWorkflowStatus(pipelines, fieldValues['status'], workflowStatusIdentityIndex);
			let checkbox = parsed.checkbox;
			if (workflowState) {
				checkbox = workflowState.checkbox;
			} else if (fieldValues['dateCancelled']) {
				checkbox = 'cancelled';
			} else if (fieldValues['dateCompleted']) {
				checkbox = 'done';
			}

			this.mergeTaskInstance(parsed.operonId, {
				description: parsed.description,
				checkbox,
				fieldValues,
				tags,
				location,
				datetimeModified: fieldValues['datetimeModified'] ?? '',
				plainCheckboxProgress: normalizePlainCheckboxProgress(result.plainCheckboxProgress.byInlineTaskId[parsed.operonId]),
				legacyPlainCheckboxProgress: result.plainCheckboxProgress.legacyByInlineTaskId[parsed.operonId] ?? { total: 0, completed: 0 },
			}, state);
		}

		// Process YAML task
		if (result.yamlTask) {
			scannedIds.add(result.yamlTask.operonId);
			const location = yamlLocation(result.yamlTask.filePath);
			const fv = { ...result.yamlTask.fieldValues };
			const effectiveTimestamps = resolveYamlTaskEffectiveTimestamps({
				storedCreated: fv['datetimeCreated'] ?? '',
				storedModified: fv['datetimeModified'] ?? '',
				mtime: file.stat.mtime,
				ctime: file.stat.ctime,
			});
			if (effectiveTimestamps.datetimeCreated) {
				fv['datetimeCreated'] = effectiveTimestamps.datetimeCreated;
			}
			if (effectiveTimestamps.datetimeModified) {
				fv['datetimeModified'] = effectiveTimestamps.datetimeModified;
			}

			// If workflow status resolves, it is the semantic source of truth.
			const workflowState = resolveWorkflowStatus(pipelines, fv['status'], workflowStatusIdentityIndex);
			let checkbox: CheckboxState = 'open';
			if (workflowState) {
				checkbox = workflowState.checkbox;
			} else if (fv['dateCancelled']) {
				checkbox = 'cancelled';
			} else if (fv['dateCompleted']) {
				checkbox = 'done';
			}

			this.mergeTaskInstance(result.yamlTask.operonId, {
				description: result.yamlTask.description,
				checkbox,
				fieldValues: fv,
				tags: result.yamlTask.tags,
				location,
				datetimeModified: effectiveTimestamps.datetimeModified,
				plainCheckboxProgress: normalizePlainCheckboxProgress(result.plainCheckboxProgress.file),
			}, state);
			}
			return scannedIds;
		}

	/**
	 * Add or update a task in the primary index.
	 * If task already exists (same operonId from another scan pass), update with latest data.
	 */
	private mergeTaskInstance(operonId: string, data: {
		description: string;
		checkbox: CheckboxState;
		fieldValues: Record<string, string>;
		tags: string[];
		location: TaskLocation;
		datetimeModified: string;
		plainCheckboxProgress?: PlainCheckboxProgress;
		legacyPlainCheckboxProgress?: PlainCheckboxProgress;
	}, state: IndexState = this.getLiveIndexState()): void {
		const instanceKey = this.buildInstanceKey(data.location);
		const sanitizedFieldValues = { ...data.fieldValues };
		delete sanitizedFieldValues['pinned'];
		state.taskInstances.set(instanceKey, {
			instanceKey,
			operonId,
			description: data.description,
			checkbox: data.checkbox,
			fieldValues: sanitizedFieldValues,
			tags: data.tags,
			primary: data.location,
			datetimeModified: data.datetimeModified,
			tier: computeIndexTier(data.checkbox, sanitizedFieldValues),
			plainCheckboxProgress: data.plainCheckboxProgress,
			legacyPlainCheckboxProgress: data.legacyPlainCheckboxProgress,
		});
		const instanceKeys = state.operonIdInstances.get(operonId) ?? new Set<string>();
		instanceKeys.add(instanceKey);
		state.operonIdInstances.set(operonId, instanceKeys);
		this.addSourceInstanceKey(data.location.filePath, instanceKey, state);
		this.reconcileOperonId(operonId, state);
	}

	/**
	 * Remove all tasks from a specific file.
	 */
	private removeTasksByFile(filePath: string, state: IndexState = this.getLiveIndexState(),
		instances: Iterable<IndexedTaskInstance> = this.instancesForFile(filePath, state)): IndexedTask[] {
		const removedTasks: IndexedTask[] = [];
		this.failedScans.delete(filePath);
		state.nativeSources.delete(filePath);
		if (state.taskInstances === this.taskInstances) this.nativePublicationPaths.add(filePath);
		const affectedOperonIds = new Set<string>();
		for (const task of instances) {
			const { instanceKey } = task;
			removedTasks.push(this.stripInstance(task));
			state.taskInstances.delete(instanceKey);
			this.removeSourceInstanceKey(task.primary.filePath, instanceKey, state);
			const instanceKeys = state.operonIdInstances.get(task.operonId);
			if (instanceKeys) {
				instanceKeys.delete(instanceKey);
				if (instanceKeys.size === 0) {
					state.operonIdInstances.delete(task.operonId);
				}
			}
			affectedOperonIds.add(task.operonId);
		}
		for (const operonId of affectedOperonIds) {
			this.reconcileOperonId(operonId, state);
		}
		return removedTasks;
	}

	private collectActuallyRemovedTasks(candidates: IndexedTask[]): IndexedTask[] {
		const removedTasks: IndexedTask[] = [];
		const seen = new Set<string>();
		for (const task of candidates) {
			if (this.tasks.has(task.operonId)) continue;
			if (seen.has(task.operonId)) continue;
			seen.add(task.operonId);
			removedTasks.push(task);
		}
		return removedTasks;
	}

	private createEmptyIndexState(): IndexState {
		return {
			tasks: new Map(),
			taskInstances: new Map(),
			operonIdInstances: new Map(),
			duplicateConflicts: new Map(),
			fileMtimes: new Map(),
			fileSizes: new Map(),
   nativeSources: new Map(),
			sourceInstanceKeys: new Map(),
			sourcePathsByShard: new Map(),
			secondary: new SecondaryIndexes(),
		};
	}

	private getLiveIndexState(): IndexState {
		return {
			tasks: this.tasks,
			taskInstances: this.taskInstances,
			operonIdInstances: this.operonIdInstances,
			duplicateConflicts: this.duplicateConflicts,
			fileMtimes: this.fileMtimes,
			fileSizes: this.fileSizes,
   nativeSources: new Map(),
			sourceInstanceKeys: this.sourceInstanceKeys,
			sourcePathsByShard: this.sourcePathsByShard,
			secondary: this.secondary,
		};
	}

	private commitIndexState(state: IndexState): void {
		this.startupScan = undefined;
		this.failedScans.clear();
		this.tasks = state.tasks;
		this.taskInstances = state.taskInstances;
		this.operonIdInstances = state.operonIdInstances;
		this.duplicateConflicts = state.duplicateConflicts;
		this.fileMtimes = state.fileMtimes;
		this.fileSizes = state.fileSizes;
		this.commitNativeSources(state);
		this.sourceInstanceKeys = state.sourceInstanceKeys;
		this.sourcePathsByShard = state.sourcePathsByShard;
		this.secondary = state.secondary;
	}

	private commitNativeSources(state: IndexState): void {
		const native = getNativePropertyIndex(this.app);
		native.configure(state.nativeSettings ?? this.storage.getSettings({ committedMappings: true }));
		for (const [path, source] of state.nativeSources) {
			native.accept(path, source, false, `${state.fileMtimes.get(path)}:${state.fileSizes.get(path)}`);
			this.nativePublicationPaths.add(path);
		}
		state.nativeSources.clear();
	}

	private replaceFileScan(path: string, state: IndexState) {
		// A silent reread advances the RAM generation even if the source is unchanged.
		// Only compare that one file while waiting for the peer's Markdown.
		const sameTasks = this.recovery?.waitingForMarkdown
			&& this.fileMtimes.get(path) === state.fileMtimes.get(path)
			&& this.fileSizes.get(path) === state.fileSizes.get(path)
			&& sameSourceValue([...this.instancesForFile(path)], [...state.taskInstances.values()]);
		const previous = sameTasks ? getNativePropertyIndex(this.app).getRevision() : undefined;
		const removed = this.removeTasksByFile(path);
		this.commitNativeSources(state);
		for (const task of state.taskInstances.values()) {
			this.insertTaskInstance(task);
		}
		for (const [filePath, mtime] of state.fileMtimes) {
			this.fileMtimes.set(filePath, mtime);
		}
		for (const [filePath, size] of state.fileSizes) {
			this.fileSizes.set(filePath, size);
		}
		return { removed, unchanged: previous !== undefined && previous === getNativePropertyIndex(this.app).getRevision() };
	}

	private insertTaskInstance(task: IndexedTaskInstance, state: IndexState = this.getLiveIndexState()): void {
		const previous = state.taskInstances.get(task.instanceKey);
		// Map.set retains the position of a replaced instance. Keep the per-file Set in the same order.
		if (previous && previous.primary.filePath !== task.primary.filePath) {
			this.removeSourceInstanceKey(previous.primary.filePath, task.instanceKey, state);
		}
		state.taskInstances.set(task.instanceKey, {
			...task,
			fieldValues: { ...task.fieldValues },
			tags: [...task.tags],
			primary: { ...task.primary },
			plainCheckboxProgress: normalizePlainCheckboxProgress(task.plainCheckboxProgress),
			...(task.legacyPlainCheckboxProgress ? { legacyPlainCheckboxProgress: { ...task.legacyPlainCheckboxProgress } } : {}),
		});
		const instanceKeys = state.operonIdInstances.get(task.operonId) ?? new Set<string>();
		instanceKeys.add(task.instanceKey);
		state.operonIdInstances.set(task.operonId, instanceKeys);
		this.addSourceInstanceKey(task.primary.filePath, task.instanceKey, state);
		this.reconcileOperonId(task.operonId, state);
	}

	private addSourceInstanceKey(filePath: string, instanceKey: string, state: IndexState): void {
		const normalizedPath = normalizeIndexV8SourcePath(filePath);
		const instanceKeys = state.sourceInstanceKeys.get(normalizedPath) ?? new Set<string>();
		instanceKeys.add(instanceKey);
		state.sourceInstanceKeys.set(normalizedPath, instanceKeys);
		const shardId = getIndexV8ShardId(normalizedPath);
		const sourcePaths = state.sourcePathsByShard.get(shardId) ?? new Set<string>();
		sourcePaths.add(normalizedPath);
		state.sourcePathsByShard.set(shardId, sourcePaths);
	}

	private removeSourceInstanceKey(filePath: string, instanceKey: string, state: IndexState): void {
		const normalizedPath = normalizeIndexV8SourcePath(filePath);
		const instanceKeys = state.sourceInstanceKeys.get(normalizedPath);
		if (!instanceKeys) return;
		instanceKeys.delete(instanceKey);
		if (instanceKeys.size > 0) return;
		state.sourceInstanceKeys.delete(normalizedPath);
		const shardId = getIndexV8ShardId(normalizedPath);
		const sourcePaths = state.sourcePathsByShard.get(shardId);
		if (!sourcePaths) return;
		sourcePaths.delete(normalizedPath);
		if (sourcePaths.size === 0) state.sourcePathsByShard.delete(shardId);
	}

	private rebuildSourcePersistenceIndexes(state: IndexState = this.getLiveIndexState()): void {
		state.sourceInstanceKeys.clear();
		state.sourcePathsByShard.clear();
		for (const [instanceKey, task] of state.taskInstances) {
			this.addSourceInstanceKey(task.primary.filePath, instanceKey, state);
		}
	}

	// --- Persistence ---

	/**
	 * Persist current index through the storage runtime index contract.
	 * Uses atomic write via storage write queue.
	 */
	private async persistIndex(options: PersistIndexOptions = {}): Promise<void> {
		if (this.coherentWorkflowStatusSemanticsSignature === null) {
			console.warn('Operon: skipped index persistence before a coherent cache or full scan was available');
			return;
		}
		const coherenceBasis = options.coherenceBasis ?? this.coherenceBasis;
		if (coherenceBasis !== 'verified-full-scan') {
			console.warn('Operon: skipped index persistence until a verified full scan is available');
			return;
		}
		const paths = new Set<string>();
		for (const path of options.dirtySourcePaths ?? []) paths.add(normalizeIndexV8SourcePath(path));
		this.queuePersistChanges({
			indexedAtMs: Date.now(),
			startupStats: options.perfContext?.source === 'v8-startup-reconcile' ? this.startupV8SourceStats ?? undefined : undefined,
			dirtySourcePaths: paths,
			deferPersistWhile: options.deferPersistWhile,
			affectedOperonIds: new Set(options.affectedOperonIds),
			forceFull: options.forceFull === true,
			retry: false,
			requestCount: 1,
			perfContext: this.resolveIndexPerfContext(options.perfContext, 'index-update'),
		});
		if (this.recovery) {
			// A real edit (including a silent post-write refresh) may complete a late sync.
			if (!options.unchangedSources) this.recovery.waitingForMarkdown = undefined;
			void this.retryIndexV8Recovery();
			return;
		}
		if (options.immediate) {
			await this.flushQueuedIndexChanges();
			return;
		}
		if (this.getIndexV8RuntimePhase() !== 'idle') return;
		if (this.persistTimer && !this.persistRetryScheduled) return;
		if (this.persistTimer) clearWindowTimeout(this.persistTimer);
		this.persistRetryScheduled = false;
		this.persistTimer = setWindowTimeout(() => {
			// Give an active receipt the same bounded grace as Auto. Never defer the second timer.
			const pending = this.pendingPersistData;
			if (this.autoWriteWindow || (pending && !pending.forceFull && !pending.retry && pending.deferPersistWhile?.())) {
				if (this.autoWriteWindow) this.autoWriteWindow.flushDue = true;
				this.persistTimer = setWindowTimeout(() => this.flushScheduledPersist(), this.writeGraceMs);
			} else {
				this.flushScheduledPersist();
			}
		}, this.persistDebounceMs);
	}

	/** Share an already scheduled incremental commit with a planned Auto write to the same source. */
	deferPendingPersistForAuto(overlaps: (isPending: (path: string) => boolean) => boolean): (() => void) | undefined {
		const pending = this.pendingPersistData;
		if (!pending || !this.persistTimer || this.persistRetryScheduled || this.autoWriteWindow
			|| pending.forceFull || pending.retry || this.shuttingDown || this.getIndexV8RuntimePhase() !== 'idle'
			|| !overlaps(path => pending.dirtySourcePaths.has(normalizeIndexV8SourcePath(path)))) return;
		const hold = { flushDue: false };
		this.autoWriteWindow = hold;
		return () => {
			if (this.autoWriteWindow !== hold) return;
			this.autoWriteWindow = undefined;
			if (hold.flushDue) this.flushScheduledPersist();
		};
	}

	private flushScheduledPersist(): void {
		clearWindowTimeout(this.persistTimer);
		this.persistTimer = null;
		this.autoWriteWindow = undefined;
		void this.flushPendingPersist();
	}

	private queuePersistChanges(changes: PendingIndexChanges): void {
		const pending = this.pendingPersistData;
		if (!pending) {
			this.pendingPersistData = changes;
			return;
		}
		// Native hydration can queue a refresh just before startup reconciliation.
		pending.startupStats = changes.startupStats;
		for (const path of changes.dirtySourcePaths) pending.dirtySourcePaths.add(path);
		for (const id of changes.affectedOperonIds) pending.affectedOperonIds.add(id);
		pending.indexedAtMs = Math.max(pending.indexedAtMs, changes.indexedAtMs);
		pending.forceFull ||= changes.forceFull;
		pending.retry &&= changes.retry;
		pending.deferPersistWhile ??= changes.deferPersistWhile;
		pending.requestCount += changes.requestCount;
		pending.perfContext = this.mergeIndexPerfContexts(pending.perfContext, changes.perfContext);
	}

	/** Reuse membership only when every source in each replacement shard still has exactly its original IDs. */
	private selectContentEdit(changes: PendingIndexChanges, signature: string) {
		const base = this.indexV8PersistenceCoordinator?.verifiedBaseline;
		if (!base || changes.forceFull || !changes.dirtySourcePaths.size) return;
		const { manifest, membership } = base;
		if (manifest.coherenceBasis !== 'verified-full-scan' || manifest.indexSemanticsSignature !== signature
			|| Date.parse(manifest.lastFullScanAt) > changes.indexedAtMs
			|| manifest.totals.sourceCount !== this.sourceInstanceKeys.size
			|| manifest.totals.taskInstanceCount !== this.taskInstances.size
			|| membership.sourcePathsByOperonId.size !== this.taskInstances.size
			|| this.tasks.size !== this.taskInstances.size) return;

		const shards = new Set<IndexV8ShardId>();
		for (const path of changes.dirtySourcePaths) {
			if (!this.sourceInstanceKeys.has(path)) return;
			shards.add(getIndexV8ShardId(path));
		}
		for (const id of changes.affectedOperonIds) {
			const path = membership.sourcePathsByOperonId.get(id);
			if (typeof path !== 'string') return;
			shards.add(getIndexV8ShardId(path));
		}
		const tasks = new Map<string, IndexedTask>();
		const taskInstances = new Map<string, IndexedTaskInstance>();
		const sourceInstanceKeys = new Map<string, Set<string>>();
		const sourcePathsByShard = new Map<IndexV8ShardId, Set<string>>();
		for (const shard of shards) {
			const paths = this.sourcePathsByShard.get(shard);
			const descriptor = manifest.shards[parseInt(shard, 16)];
			if (!paths || paths.size !== descriptor.sourceCount) return;
			sourcePathsByShard.set(shard, new Set(paths));
			for (const path of paths) {
				const keys = this.sourceInstanceKeys.get(path);
				if (!keys || keys.size !== membership.sourceOperonIds.get(path)?.length || getIndexV8ShardId(path) !== shard) return;
				sourceInstanceKeys.set(path, new Set(keys));
				for (const key of keys) {
					const instance = this.taskInstances.get(key);
					if (!instance || membership.sourcePathsByOperonId.get(instance.operonId) !== path
						|| tasks.has(instance.operonId) || instance.primary.filePath !== path) return;
					const task = this.tasks.get(instance.operonId);
					if (!task || this.buildInstanceKey(task.primary) !== key || this.buildInstanceKey(instance.primary) !== key) return;
					tasks.set(instance.operonId, task);
					taskInstances.set(key, instance);
				}
			}
		}
		return { base, indexes: { sourceInstanceKeys, sourcePathsByShard }, tasks, taskInstances };
	}

	private buildPersistenceInput(sequence: number, workflowSignature: string, changes: PendingIndexChanges): IndexV8PrimaryInput {
		// Startup reconciles newer Markdown against this watermark, including edits during the debounce.
		const committedAt = new Date(changes.indexedAtMs).toISOString();
		const indexSemanticsSignature = this.coherentIndexV8SemanticsSignature
			?? buildIndexV8SemanticsSignature(this.storage.getSettings({ committedMappings: true }));
		const edit = this.selectContentEdit(changes, indexSemanticsSignature);
		const state = this.getLiveIndexState();
		if (edit) {
			state.tasks = edit.tasks;
			state.taskInstances = edit.taskInstances;
		}
		const sourceStats = this.buildSourceStatsFromState(state);
		return {
			sequence,
			contentEdit: edit && { base: edit.base, indexes: edit.indexes },
			indexData: this.sealIndexStateData(state, workflowSignature, committedAt),
			sourceStats,
			nativeSources: getNativePropertyIndex(this.app).snapshot(sourceStats),
			committedAt,
			lastFullScanAt: this.lastFullScanAt || committedAt,
			indexSemanticsSignature,
			coherenceBasis: 'verified-full-scan',
			incrementalParityProjection: changes.forceFull ? undefined : projectIndexV8IncrementalParity(state.tasks, this.secondary, !!edit),
		};
	}

	private discardPendingPersist(): void {
		this.autoWriteWindow = undefined;
		if (this.persistTimer) {
			clearWindowTimeout(this.persistTimer);
			this.persistTimer = null;
		}
		this.persistRetryScheduled = false;
		this.pendingPersistData = null;
	}

	async flushPendingPersist(): Promise<void> {
		await this.enqueueIndexOperation(() => this.flushQueuedIndexChanges(), { affectsRam: false });
	}

	private async flushQueuedIndexChanges(): Promise<void> {
		const changes = this.pendingPersistData;
		if (!changes) return;
		if (this.getIndexV8RuntimePhase() !== 'idle') return;
		// Never seal live RAM after its semantics were invalidated. A verified full scan
		// will consume the pending dirty paths together with its immediate write.
		const signature = this.coherentWorkflowStatusSemanticsSignature;
		if (signature === null || this.coherenceBasis !== 'verified-full-scan') return;
		this.discardPendingPersist();
		const { requestCount, perfContext } = changes;
		if (!this.indexV8PersistenceCoordinator || this.recoveryRequired) {
			if (!this.recoveryRequired) {
				await this.enterRecoveryRequired(
					new IndexV8StorageError('INVALID_SNAPSHOT', 'V8 primary persistence is unavailable'),
					perfContext,
					requestCount,
				);
			}
			return;
		}

		const startedAt = enginePerfNow();
		let primaryResult;
		let input: IndexV8PrimaryInput;
		let snapshotBuildMs: number;
		const scan = this.markedStartup?.scan;
		const sequence = scan?.input.sequence ?? ++this.persistenceSequence;
		try {
			if (scan && (scan.revision !== this.sourceRevision || scan.generation !== this.generation)) {
				throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'Startup sources changed during the scan');
			}
			input = scan?.input ?? this.buildPersistenceInput(sequence, signature, changes);
			snapshotBuildMs = enginePerfNow() - startedAt;
			primaryResult = await this.indexV8PersistenceCoordinator.persistPrimary(
				input,
				{
					sequence,
					dirtySourcePaths: changes.dirtySourcePaths,
					affectedOperonIds: changes.affectedOperonIds,
					forceFull: changes.forceFull,
					startupStats: changes.startupStats,
				},
				{
					sourceInstanceKeys: this.sourceInstanceKeys,
					sourcePathsByShard: this.sourcePathsByShard,
				},
			);
		} catch (error) {
			if (this.isSyncRecoveryV8Error(error)) {
				if (this.shuttingDown) {
					await this.enterRecoveryRequired(error, perfContext, requestCount);
					return;
				}
				this.queuePersistChanges(changes);
				void this.requestIndexV8SyncRecovery('primary-cas');
				return;
			}
			if (!changes.retry && this.isRetryableV8PrimaryError(error)) {
				this.scheduleV8PrimaryRetry(changes, sequence, error);
				return;
			}
			await this.enterRecoveryRequired(error, perfContext, requestCount);
			return;
		}

		if (this.startupMarkerRequired) {
			try {
				await this.clearVerifiedRecoveryMarker(null, input.indexSemanticsSignature);
			} catch (error) {
				await this.enterRecoveryRequired(error, perfContext, requestCount);
				return;
			}
		}
		this.markDurableRevisionAvailable(primaryResult.snapshotId, primaryResult.committedAt);
		const totalMs = Math.round(enginePerfNow() - startedAt);
		const slow = totalMs >= 100;
		enginePerfLog(
			'persistIndex',
			`${totalMs}ms`,
			'authority=v8',
			`source=${perfContext.source}`,
			`requestCount=${requestCount}`,
			`snapshotBuildMs=${Math.round(snapshotBuildMs)}`,
			...formatEnginePerfTraceMetadata(perfContext.trace),
			`tasks=${this.tasks.size}`,
			`taskInstances=${this.taskInstances.size}`,
			`dirtySources=${changes.dirtySourcePaths.size}`,
			`affectedIds=${changes.affectedOperonIds.size}`,
			`dirtyShards=${primaryResult.dirtyShardCount}`,
			`shardsWritten=${primaryResult.shardsWritten}`,
			`shardsReused=${primaryResult.shardsReused}`,
			`bytesWritten=${primaryResult.bytesWritten}`,
			`totalMs=${totalMs}`,
			`slow=${String(slow)}`,
		);
		if (primaryResult.status === 'committed') this.onIndexV8Persisted?.();
	}

	private scheduleV8PrimaryRetry(changes: PendingIndexChanges, sequence: number, error: unknown): void {
		changes.retry = true;
		this.queuePersistChanges(changes);
		if (this.persistTimer) clearWindowTimeout(this.persistTimer);
		this.persistRetryScheduled = true;
		this.persistTimer = setWindowTimeout(() => {
			this.persistTimer = null;
			this.persistRetryScheduled = false;
			void this.flushPendingPersist();
		}, 5_000);
		enginePerfLog(
			'index.v8.primary.retry',
			'status=scheduled',
			`sequence=${sequence}`,
			`code=${error instanceof Error ? error.name : 'unknown'}`,
		);
	}

	private async persistRecoveryRequiredMarker(
		perfContext: IndexPerfContext,
		requestCount: number,
		reason: string,
	): Promise<void> {
		const storage = this.storage as OperonStorage & { markIndexV8RecoveryRequired?: () => Promise<void> };
		if (!storage.markIndexV8RecoveryRequired) {
			throw new Error('RECOVERY_MARKER_UNAVAILABLE');
		}
		await storage.markIndexV8RecoveryRequired();
		enginePerfLog(
			'persistIndex',
			'authority=recovery-marker',
			`reason=${reason}`,
			`source=${perfContext.source}`,
			`requestCount=${requestCount}`,
		);
	}

	private isRetryableV8PrimaryError(error: unknown): boolean {
		if (error instanceof IndexV8CodecError
			|| error instanceof IndexV8ParityError
			|| error instanceof IndexV8IncrementalCompileError) return false;
		if (!(error instanceof IndexV8StorageError)) return true;
		return error.code === 'SHARD_POSTFLIGHT_FAILED'
			|| error.code === 'MANIFEST_POSTFLIGHT_FAILED'
			|| error.code === 'SNAPSHOT_POSTFLIGHT_FAILED';
	}

	private isSyncRecoveryV8Error(error: unknown): boolean {
		if (!(error instanceof IndexV8StorageError)) return false;
		return error.code === 'BASE_SNAPSHOT_CHANGED'
			|| error.code === 'SOURCE_SCAN_FAILED'
			|| error.code === 'RECOVERY_CONTENT_MISMATCH'
			|| error.code === 'SHARD_POSTFLIGHT_FAILED'
			|| error.code === 'MANIFEST_POSTFLIGHT_FAILED'
			|| error.code === 'SNAPSHOT_POSTFLIGHT_FAILED';
	}

	/** A buffered or deferred edit can precede its index operation by several seconds. */
	notePendingSourceChange(): void {
		if (this.startupMarkerRequired || this.recovery) this.noteMarkdownEvent();
	}

	private noteMarkdownEvent(): void {
		this.sourceRevision++;
		this.lastMarkdownEventAt = this.indexV8RecoveryScheduler.now();
	}

	private requestIndexV8SyncRecovery(reason: string, gap?: IndexRecovery['gap']): Promise<void> {
		if (this.syncRecovery) return this.syncRecovery;
		if (this.recoveryStopped || this.recoveryRequired || !this.indexV8PersistenceCoordinator) return Promise.resolve();
		const recovery: IndexRecovery = { started: 0, attempt: 0, scannedIncomplete: false, gap };
		this.recovery = recovery;
		this.syncRecovery = this.runIndexV8SyncRecovery(reason, recovery)
			.catch(async error => {
				if (this.recovery === recovery) await this.enterCurrentStateRecoveryRequired(error);
			})
			.finally(() => {
				this.syncRecovery = null;
				if (!this.recoveryRequired) {
					this.stopRecovery();
					this.sourceNoticeShown = false;
				}
			});
		return this.syncRecovery;
	}

	private async runIndexV8SyncRecovery(reason: string, recovery: IndexRecovery): Promise<void> {
		const writer = this.indexV8PersistenceCoordinator;
		if (!writer || !this.indexV8Store) return;
		enginePerfLog('index.v8.sync.recovery', 'status=started', `reason=${reason}`);
		for (let attempt = 0; attempt < 2; attempt++) {
			writer.setRuntimePhase('sync-settling');
			const stable = await this.settleIndexV8Manifest(recovery);
			if (this.recovery !== recovery) return;
			if (!stable) throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'V8 manifest did not settle');
			try {
				await this.reconcileRecoveryBase(stable, recovery);
				return;
			} catch (error) {
				if (attempt || this.recovery !== recovery || !this.isSyncRecoveryV8Error(error)
					|| recovery.waitingForMarkdown) throw error;
			}
		}
	}

	/** Only a delay or a read can be abandoned. Never race a rebase, a write or marker clearance. */
	private async waitForRecovery<T>(recovery: IndexRecovery | null, operation: Promise<T> | number): Promise<T | undefined> {
		const scheduler = this.indexV8RecoveryScheduler;
		const delay = typeof operation === 'number';
		const ms = delay ? operation : INDEX_V8_RETRY_AT_MS[INDEX_V8_RETRY_AT_MS.length - 1];
		let cancel: (() => void) | undefined;
		let resume!: () => void;
		const interrupted = new Promise<undefined>(resolve => { resume = () => resolve(undefined); });
		if (recovery) recovery.wait = { due: scheduler.now() + ms, resume };
		try {
			if (!delay || !scheduler.delay) cancel = scheduler.schedule?.(ms, async () => resume());
			if (!delay) {
				const result = await Promise.race([operation, interrupted]);
				if (recovery && result === undefined) recovery.readTimedOut = true;
				return result;
			}
			if (scheduler.delay) await Promise.race([scheduler.delay(ms), interrupted]);
			else await interrupted;
			return undefined;
		} finally {
			cancel?.();
			if (recovery) recovery.wait = undefined;
		}
	}

	/** Bound reads only. A timeout must not be interpreted as a missing marker or a CAS mismatch. */
	private async readForRecovery<T>(recovery: IndexRecovery | null, read: Promise<T>): Promise<T> {
		const value = await this.waitForRecovery(recovery, read);
		if (value === undefined) throw new IndexV8StorageError('SOURCE_SCAN_FAILED', 'Recovery read interrupted');
		return value;
	}

	/** One watchdog per scan, never per file. A large vault may need several intervals. */
	private async scanForRecovery(recovery: IndexRecovery): Promise<FullIndexBuild> {
		const progress = { completed: 0 };
		recovery.scan = progress;
		const scan = this.buildFullIndexState(recovery);
		try {
			for (;;) {
				const completed = progress.completed;
				const built = await this.waitForRecovery(recovery, scan);
				if (built) return built;
				if (this.recovery !== recovery || completed === progress.completed) {
					throw new IndexV8StorageError('SOURCE_SCAN_FAILED', 'Recovery scan interrupted');
				}
				recovery.readTimedOut = false;
			}
		} finally {
			recovery.scan = undefined;
		}
	}

	/** Reuse the visible manifest monitor even if the manifest fingerprint has not changed. */
	resumeIndexV8Wait(): void {
		const wait = this.recovery?.wait;
		if (wait && this.indexV8RecoveryScheduler.now() >= wait.due) void wait.resume();
	}

	private async settleIndexV8Manifest(recovery: IndexRecovery): Promise<Extract<IndexV8LoadResult, { status: 'loaded' }> | null> {
		if (!this.indexV8Store) return null;
		let previousPayload: string | null = null;
		let startup = this.markedStartup;
		for (const delayMs of INDEX_V8_SETTLE_DELAYS_MS) {
			await this.waitForRecovery(recovery, delayMs);
			if (this.recovery !== recovery || this.recoveryRequired) return null;
			// A full load already validated this marked base. Sample its manifest at the
			// first delay and still require a complete, quiet load at the next one.
			if (startup?.manifestPayload && !recovery.gap && this.indexV8Store.manifestPayloadMatches) {
				const payload = startup.manifestPayload;
				startup = undefined;
				const same = await this.waitForRecovery(recovery, this.indexV8Store.manifestPayloadMatches(payload));
				if (this.recovery !== recovery) return null;
				if (same) { previousPayload = payload; continue; }
				this.markedStartup = undefined;
			}
			if (recovery.gap && this.indexV8Store.stillMissingShard) {
				const missing = await this.waitForRecovery(recovery, this.indexV8Store.stillMissingShard(recovery.gap));
				if (this.recovery !== recovery) return null;
				if (missing !== false) continue;
			}
			const loaded = await this.waitForRecovery(recovery, this.indexV8Store.load());
			if (this.recovery !== recovery) return null;
			if (!loaded) { previousPayload = null; continue; }
			if (this.markedStartup && (loaded.status !== 'loaded' || loaded.manifestPayload !== this.markedStartup.manifestPayload)) {
				this.markedStartup = undefined;
			}
			recovery.gap = loaded.status === 'incomplete' ? loaded : undefined;
			if (loaded.status === 'invalid' || loaded.status === 'unsupported') {
				throw new IndexV8StorageError('INVALID_SNAPSHOT', `V8 recovery refused ${loaded.status} manifest`);
			}
			if (loaded.status !== 'loaded') {
				previousPayload = null;
				continue;
			}
			if (!hasValidIndexV8Provenance(loaded.manifest)) {
				throw new IndexV8StorageError('INVALID_SNAPSHOT', 'V8 full scan is newer than its commit');
			}
			const quiet = this.indexV8RecoveryScheduler.now() - this.lastMarkdownEventAt >= INDEX_V8_MARKDOWN_QUIET_MS;
			if (quiet && loaded.manifestPayload === previousPayload) return loaded;
			previousPayload = loaded.manifestPayload;
		}
		return null;
	}

	private async enterCurrentStateRecoveryRequired(error: unknown): Promise<void> {
		if (this.shuttingDown || this.recoveryRequired) return;
		if (!this.coherentWorkflowStatusSemanticsSignature && this.getIndexV8RuntimePhase() !== 'rebasing') {
			this.indexV8PersistenceCoordinator?.setRuntimePhase?.('idle');
			return;
		}
		await this.enqueueIndexOperation(async () => {
			if (this.recoveryRequired || this.recoveryStopped) return;
			await this.enterRecoveryRequired(
				error,
				{ source: 'v8-sync-recovery' },
				1,
			);
		}, { affectsRam: false });
	}

	private disableIndexWrites(code: string): void {
		this.recoveryRequired = true;
		this.markDurableRevisionState('recovery-required', true);
		this.indexV8PersistenceCoordinator?.setRuntimePhase?.('recovery-required');
		this.indexV8PersistenceCoordinator?.disable(code);
	}

	private async enterRecoveryRequired(
		error: unknown,
		perfContext: IndexPerfContext,
		requestCount: number,
	): Promise<void> {
		if (this.markedStartup) this.markedStartup.scan = undefined;
		const code = error instanceof IndexV8StorageError
			? error.code
			: error instanceof Error ? error.name : 'unknown';
		let markerStatus: 'written' | 'failed' = 'written';
		let markerErrorCode = '';
		try {
			const marker = await this.readForRecovery(this.recovery, this.inspectDurableV8RecoveryMarker());
			if (marker === 'invalid' || marker === 'io-error') throw new Error('Unusable recovery marker');
			if (marker === 'missing') await this.persistRecoveryRequiredMarker(perfContext, requestCount, code);
		} catch (markerError) {
			markerStatus = 'failed';
			markerErrorCode = markerError instanceof Error ? markerError.name : 'unknown';
		} finally {
			this.disableIndexWrites(`PRIMARY_${code}`);
		}
		if (!this.recoveryStopped && markerStatus === 'written' && this.isSyncRecoveryV8Error(error)) {
			this.recovery ??= { started: 0, attempt: 0, scannedIncomplete: false };
			this.recovery.started = this.indexV8RecoveryScheduler.now();
			this.scheduleRecovery(this.recovery);
		} else {
			this.stopRecovery();
			this.notifyManualRecovery();
		}
		enginePerfLog(
			'index.v8.primary',
			'mode=recovery-required',
			`code=${code}`,
			`marker=${markerStatus}`,
			...(markerErrorCode ? [`markerCode=${markerErrorCode}`] : []),
		);
	}

	/** Do not queue a foreground open behind the scan that is restoring trust. */
	useSourceDuringRecovery(filePath?: string): boolean {
		if (!this.startupMarkerRequired && !this.recoveryRequired && !this.syncRecovery) return false;
		if (!this.recoveryNeedsReview && !this.sourceNoticeShown && !this.shuttingDown) {
			this.sourceNoticeShown = true;
			this.onIndexRecoveryNotice?.('source');
		}
		// A late note can arrive without a successful modify event. Its silent
		// refresh already wakes recovery and coalesces concurrent opens.
		if (filePath && this.recovery?.waitingForMarkdown && this.isPathIndexable(filePath)) {
			runAsyncAction('recovery source refresh failed', () => this.reindexFilePath(filePath, { notify: false }));
		} else {
			void this.retryIndexV8Recovery();
		}
		return true;
	}

	private notifyManualRecovery(): void {
		if (this.recoveryNeedsReview || this.recoveryStopped) return;
		this.recoveryNeedsReview = true;
		this.onIndexRecoveryNotice?.('manual');
	}

	private stopRecovery(): void {
		if (this.markedStartup) this.markedStartup.scan = undefined;
		const wait = this.recovery?.wait;
		this.recovery = null;
		if (wait?.cancel) wait.cancel();
		else void wait?.resume();
	}

	/** Cancel before the editor and Runtime finish draining their last writes. */
	stopIndexRecoveryOnUnload(): void {
		this.startupScan = undefined;
		this.recoveryStopped = true;
		this.stopRecovery();
		this.onIndexRecoveryNotice = null;
	}

	private scheduleRecovery(recovery: IndexRecovery): void {
		const scheduler = this.indexV8RecoveryScheduler;
		const due = INDEX_V8_RETRY_AT_MS[recovery.attempt];
		if (due === undefined || !scheduler.schedule) return;
		const resume = async () => {
			if (this.recovery !== recovery || recovery.wait?.resume !== resume) return;
			recovery.wait.cancel?.();
			recovery.wait = undefined;
			recovery.attempt++;
			await this.retryIndexV8Recovery();
			if (this.recovery === recovery) this.scheduleRecovery(recovery);
		};
		const deadline = recovery.started + due;
		recovery.wait = { due: deadline, resume, cancel: scheduler.schedule(Math.max(0, deadline - scheduler.now()), resume) };
	}

	/** Focus and real operations can reveal a late shard even with an unchanged manifest. */
	async retryIndexV8Recovery(): Promise<void> {
		const recovery = this.recovery;
		if (recovery?.wait) this.resumeIndexV8Wait();
		if (!recovery || !this.recoveryRequired || recovery.wait?.cancel) return;
		if (this.syncRecovery) return this.syncRecovery;
		const last = recovery.attempt >= INDEX_V8_RETRY_AT_MS.length;
		const generation = this.generation;
		const probe = () => this.probeRecovery(recovery, last).catch(error => {
			if (this.recovery !== recovery || this.isSyncRecoveryV8Error(error)) return;
			this.stopRecovery();
			this.notifyManualRecovery();
		});
		this.syncRecovery = probe().then(() => {
			// A queued edit can invalidate the scan and join this last attempt. Consume it once.
			if (last && this.recovery === recovery && generation !== this.generation
				&& recovery.sourceRevision !== undefined && recovery.sourceRevision !== this.sourceRevision) {
				return probe();
			}
		}).finally(() => {
			this.syncRecovery = null;
			// Success and cancellation detach this recovery. Leave it active for late sync events.
			if (last && this.recovery === recovery) this.notifyManualRecovery();
		});
		return this.syncRecovery;
	}

	private async probeRecovery(recovery: IndexRecovery, last: boolean): Promise<void> {
		recovery.readTimedOut = false;
		recovery.sourceRevision = undefined;
		// Once a gap or a divergent peer is known, never hash the entire index
		// just to learn that the same input is still missing.
		const waiting = recovery.waitingForMarkdown;
		if (waiting && this.indexV8Store?.manifestPayloadMatches) {
			const matches = await this.waitForRecovery(recovery, this.indexV8Store.manifestPayloadMatches(waiting));
			if (this.recovery !== recovery) return;
			// A real edit can clear the wait while this read is stalled. Its retry joined this probe.
			if (matches !== false && recovery.waitingForMarkdown === waiting) return;
		}
		if (recovery.gap && (!last || recovery.scannedIncomplete) && this.indexV8Store?.stillMissingShard) {
			const missing = await this.waitForRecovery(recovery, this.indexV8Store.stillMissingShard(recovery.gap));
			if (this.recovery !== recovery || missing !== false) return;
		}
		const base = await this.waitForRecovery(recovery, this.validateIndexV8Now());
		if (this.recovery !== recovery || !base) return;
		if (base.status === 'missing' || base.status === 'io-error') return;
		if (base.status !== 'loaded' && base.status !== 'incomplete'
			|| !hasValidIndexV8Provenance(base.manifest)) {
			throw new IndexV8StorageError('INVALID_SNAPSHOT', 'Unsafe V8 recovery base');
		}
		recovery.gap = base.status === 'incomplete' ? base : undefined;
		if (base.status === 'incomplete' && (!last || recovery.scannedIncomplete)) return;
		await this.reconcileRecoveryBase(base, recovery);
	}

	/** Initial rebase and later retries must prove the same projection before adopting a peer. */
	private async reconcileRecoveryBase(base: RecoveryBase, recovery: IndexRecovery): Promise<void> {
		await this.enqueueIndexOperation(async () => {
			if (this.recovery !== recovery) return;
			if (this.recoveryRequired || this.markedStartup) {
				const marker = await this.readForRecovery(recovery, this.inspectDurableV8RecoveryMarker());
				if (this.recovery !== recovery) return;
				if (marker === 'missing' && recovery.uncertainClear) {
					await this.storage.markIndexV8RecoveryRequired();
				} else if (marker !== 'required') {
					throw new IndexV8StorageError('INVALID_SNAPSHOT', 'Recovery marker unavailable');
				}
				recovery.uncertainClear = false;
			}
			if (!this.recoveryRequired) this.indexV8PersistenceCoordinator!.setRuntimePhase('rebasing');
			if (this.recovery !== recovery) return;
			if (base.status === 'incomplete') recovery.scannedIncomplete = true;
			const startup = this.markedStartup;
			const scan = startup?.scan;
			if (startup) startup.scan = undefined;
			recovery.sourceRevision = this.sourceRevision;
			const reusable = scan && startup && scan.revision === this.sourceRevision && scan.generation === this.generation
				&& base.status === 'loaded' && base.manifestPayload === startup.manifestPayload
				&& this.coherenceBasis === 'verified-full-scan' && !this.startupScheduledReindex?.size
				&& !this.pendingFiles.size && this.pendingRamOperationCount === 1;
			const built = reusable ? scan.built : await this.scanForRecovery(recovery);
			this.assertRecoveryCurrent(recovery, built.indexV8SemanticsSignature);
			try {
				await this.persistRecoveredIndex(built, reusable ? scan.input : this.prepareRecoveryInput(built), base);
			} catch (error) {
				if (error instanceof IndexV8StorageError && error.code === 'RECOVERY_CONTENT_MISMATCH' && base.status === 'loaded') {
					recovery.waitingForMarkdown = base.manifestPayload;
				}
				throw error;
			}
		});
	}

	private resolveIndexPerfContext(
		perfContext: IndexPerfContext | null | undefined,
		fallbackSource: string,
	): IndexPerfContext {
		if (!perfContext) return { source: fallbackSource };
		return {
			source: perfContext.source || fallbackSource,
			trace: perfContext.trace ?? null,
		};
	}

	private mergeIndexPerfContexts(
		current: IndexPerfContext | null,
		next: IndexPerfContext,
	): IndexPerfContext {
		if (!current) return next;
		return {
			source: current.source === next.source ? current.source : 'mixed',
			trace: next.trace ?? current.trace ?? null,
		};
	}

	/** Downgrade V8 provenance immediately when settings can change scan semantics. */
	invalidateV8Coherence(): void {
		this.startupScan = undefined;
		this.coherenceBasis = 'unverified';
		this.coherentIndexV8SemanticsSignature = buildIndexV8SemanticsSignature(this.storage.getSettings({ committedMappings: true }));
	}

	async drainV8Persistence(): Promise<void> {
		await this.indexV8PersistenceCoordinator?.drain();
	}

	async runIndexV8CleanupMaintenance(): Promise<IndexV8MaintenanceRunResult> {
		if (!this.indexV8Store?.planCleanup || !this.indexV8Store.applyCleanup
			|| !this.indexV8PersistenceCoordinator || this.shuttingDown || this.recoveryRequired) return 'complete';
		if (this.getIndexV8RuntimePhase() !== 'idle') return 'complete';
		await this.flushPendingPersist();
		await this.indexV8PersistenceCoordinator.drain();
		const ready = await this.enqueueIndexOperation(async () => (
			this.getIndexV8RuntimePhase() === 'idle' && !this.pendingPersistData && !this.shuttingDown
		), { affectsRam: false });
		if (!ready) return 'complete';
		const plan = await this.indexV8Store.planCleanup();
		if (plan.suppressedReasons.length > 0 || this.getIndexV8RuntimePhase() !== 'idle') return 'complete';
		const result = await this.indexV8Store.applyCleanup(plan, () => !this.shuttingDown);
		enginePerfLog(
			'index.v8.cleanup',
			`status=${result.status}`,
			`candidates=${plan.candidates.length}`,
			`deleted=${result.deletedCount}`,
			`bytes=${result.deletedBytes}`,
			`suppressed=${plan.suppressedReasons.length}`,
		);
		if (result.status === 'stale') return 'restart-quiet';
		return result.backlogRemaining || result.status === 'partial' ? 'backlog' : 'complete';
	}

	async getIndexV8Diagnostics(): Promise<IndexV8DiagnosticSnapshot> {
		if (!this.indexV8Store?.diagnoseMaintenance) {
			return this.unavailableIndexV8Diagnostics();
		}
		const diagnostics = await this.indexV8Store.diagnoseMaintenance();
		const activeEntries = diagnostics.inspection.entries.filter(entry => entry.kind === 'active-shard');
		const activeBytes = activeEntries.reduce((sum, entry) => sum + entry.sizeBytes, 0);
		const maxShardBytes = activeEntries.reduce((max, entry) => Math.max(max, entry.sizeBytes), 0);
		const runtimePhase = this.getIndexV8RuntimePhase();
		const markerPresent = diagnostics.recoveryMarker.status === 'required';
		const manifestStatus = diagnostics.inspection.manifestStatus;
		const health = this.resolveIndexV8Health(manifestStatus, runtimePhase, markerPresent);
		const codes: string[] = [];
		if (diagnostics.manifestCode) codes.push(diagnostics.manifestCode);
		if (markerPresent) codes.push('RECOVERY_MARKER_PRESENT');
		const recovery = this.recovery;
		if (recovery?.readTimedOut) codes.push('RECOVERY_READ_TIMEOUT');
		else if (manifestStatus === 'loaded' && recovery?.waitingForMarkdown
			&& recovery.waitingForMarkdown === diagnostics.inspection.activeManifestPayload) {
			codes.push('RECOVERY_CONTENT_MISMATCH');
		}
		if (maxShardBytes >= 1_000_000 || (activeEntries.length > 0 && maxShardBytes / (activeBytes / activeEntries.length) > 3)) {
			codes.push('LAYOUT_REVIEW');
		}
		return {
			health,
			runtimePhase,
			verifiedThisSession: diagnostics.verifiedSnapshot,
			taskCount: this.tasks.size,
			sourceCount: this.sourceInstanceKeys.size,
			activeShardCount: activeEntries.length,
			activeBytes,
			maxShardBytes,
			averageShardBytes: activeEntries.length > 0 ? activeBytes / activeEntries.length : 0,
			recoveryMarkerPresent: markerPresent,
			manifestStatus,
			dirtySourceCount: this.pendingPersistData?.dirtySourcePaths.size ?? 0,
			codes: [...new Set(codes)].sort(),
		};
	}

	async validateIndexV8Now(): Promise<IndexV8LoadResult> {
		return this.indexV8Store?.load() ?? {
			status: 'io-error', retryable: true, code: 'STORE_UNAVAILABLE',
			metrics: { manifestBytes: 0, shardBytes: 0, shardsRead: 0, totalMs: 0 },
		};
	}

	async repairIndexV8FromMarkdown(): Promise<{
		status: 'applied' | 'suppressed' | 'failed';
		shardsWritten: number;
		bytesWritten: number;
		codes: string[];
	}> {
		if (!this.indexV8Store?.planCanonicalV8Reset || !this.indexV8Store.applyCanonicalV8Reset
			|| !this.indexV8PersistenceCoordinator || this.shuttingDown) {
			return { status: 'suppressed', shardsWritten: 0, bytesWritten: 0, codes: ['STORE_UNAVAILABLE'] };
		}
		this.stopRecovery();
		return await this.enqueueIndexOperation(async () => {
			await this.flushQueuedIndexChanges();
			await this.indexV8PersistenceCoordinator?.drain();
			this.discardPendingPersist();
			await this.storage.markIndexV8RecoveryRequired?.();
			const built = await this.buildFullIndexState();
			const input = this.prepareRecoveryInput(built);
			const candidate = await buildIndexV8Snapshot({
				...input,
				sources: projectIndexDataToV8Sources(input.indexData, input.sourceStats, input.nativeSources),
				canonicalInstanceKeys: getIndexV8CanonicalInstanceKeys(input.indexData),
			});
			const resetPlan = await this.indexV8Store!.planCanonicalV8Reset!(candidate.shardPayloads);
			const reset = await this.indexV8Store!.applyCanonicalV8Reset!(resetPlan);
			if (reset.status !== 'applied') {
				return { status: 'suppressed', shardsWritten: 0, bytesWritten: 0, codes: reset.errorCodes };
			}
			this.indexV8PersistenceCoordinator!.beginSealedRepair();
			try {
				const result = await this.persistRecoveredIndex(built, input);
				return {
					status: 'applied' as const,
					shardsWritten: result.shardsWritten,
					bytesWritten: result.bytesWritten,
					codes: [],
				};
			} catch (error) {
				this.markDurableRevisionState('recovery-required', true);
				this.indexV8PersistenceCoordinator!.setRuntimePhase('recovery-required');
				this.indexV8PersistenceCoordinator!.disable('REPAIR_FAILED');
				return {
					status: 'failed' as const,
					shardsWritten: 0,
					bytesWritten: 0,
					codes: [error instanceof Error ? error.name : 'REPAIR_FAILED'],
				};
			}
		});
	}

	private prepareRecoveryInput(built: FullIndexBuild): IndexV8PersistenceInput {
		built.state.secondary.rebuild(built.state.tasks);
		const { state, workflowStatusSemanticsSignature, indexV8SemanticsSignature } = built;
		const committedAt = new Date().toISOString();
		const native = getNativePropertyIndex(this.app);
		native.configure(state.nativeSettings ?? this.storage.getSettings({ committedMappings: true }));
		return {
			sequence: ++this.persistenceSequence,
			indexData: this.sealIndexStateData(state, workflowStatusSemanticsSignature, committedAt),
			sourceStats: this.buildSourceStatsFromState(state),
			nativeSources: new Map([...state.nativeSources].map(([path, source]) => [path, native.persistSource(source)])),
			committedAt,
			lastFullScanAt: committedAt,
			indexSemanticsSignature: indexV8SemanticsSignature,
			coherenceBasis: 'verified-full-scan',
		};
	}

	private assertRecoveryCurrent(recovery: IndexRecovery | null, signature: string): void {
		const revision = recovery ? recovery.sourceRevision : this.markedStartup?.scan?.revision;
		if (this.recoveryStopped || this.recovery !== recovery
			|| (revision !== undefined && revision !== this.sourceRevision)
			|| signature !== buildIndexV8SemanticsSignature(this.storage.getSettings({ committedMappings: true }))) {
			throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'Recovery cancelled or settings changed');
		}
	}

	private async clearVerifiedRecoveryMarker(recovery: IndexRecovery | null, signature: string, candidate?: string): Promise<void> {
		const writer = this.indexV8PersistenceCoordinator!;
		const expected = candidate ?? writer.verifiedBaseline?.manifestPayload;
		const read = <T>(operation: Promise<T>) => this.readForRecovery(recovery, operation);
		if (await read(this.inspectDurableV8RecoveryMarker()) !== 'required') {
			throw new IndexV8StorageError('INVALID_SNAPSHOT', 'Recovery marker changed');
		}
		if (!expected || !await read(writer.baselineIsCurrent(expected))) {
			throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'Recovery base changed before marker clearance');
		}
		this.assertRecoveryCurrent(recovery, signature);
		try {
			if (recovery) recovery.uncertainClear = true;
			await this.storage.clearIndexV8RecoveryRequired?.();
			this.assertRecoveryCurrent(recovery, signature);
			const active = await read(this.validateIndexV8Now());
			if (await read(this.inspectDurableV8RecoveryMarker()) !== 'missing') {
				throw new IndexV8StorageError('INVALID_SNAPSHOT', 'Recovery marker was not cleared');
			}
			if (active.status !== 'loaded' || active.manifestPayload !== expected
				|| !await read(writer.baselineIsCurrent(expected))) {
				throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'Recovery snapshot changed after verification');
			}
			this.assertRecoveryCurrent(recovery, signature);
		} catch (error) {
			// A failed removal may have already deleted the marker.
			if (await read(this.inspectDurableV8RecoveryMarker()) === 'missing'
				&& (this.recoveryStopped || this.recovery === recovery)) {
				await this.storage.markIndexV8RecoveryRequired();
				if (recovery) recovery.uncertainClear = false;
			}
			throw error;
		}
	}

	/** The scanned state stays private until both persistence and marker clearance succeed. */
	private async persistRecoveredIndex(built: FullIndexBuild, input: IndexV8PersistenceInput, base?: RecoveryBase) {
		const writer = this.indexV8PersistenceCoordinator!;
		const retry = base && this.recoveryRequired;
		const recovery = this.recovery;
		const assertCurrent = () => this.assertRecoveryCurrent(recovery, built.indexV8SemanticsSignature);
		const result = await writer.persistPrimary(input, {
			sequence: input.sequence,
			dirtySourcePaths: this.pendingPersistData?.dirtySourcePaths ?? new Set<string>(),
			affectedOperonIds: this.pendingPersistData?.affectedOperonIds ?? new Set<string>(),
			forceFull: true,
		}, built.state, base && {
			base, assertCurrent, markedStartup: base.manifestPayload === this.markedStartup?.manifestPayload,
			read: operation => this.readForRecovery(recovery, operation),
			verify: retry || this.startupMarkerRequired ? payload => {
				if (recovery) recovery.gap = undefined;
				return this.clearVerifiedRecoveryMarker(recovery, input.indexSemanticsSignature, payload);
			} : undefined,
		});
		if (!base) await this.storage.clearIndexV8RecoveryRequired?.();
		if (base) assertCurrent();
		this.discardPendingPersist();
		const published = this.tasks === built.state.tasks;
		if (!published) this.commitIndexState(built.state);
		this.coherentWorkflowStatusSemanticsSignature = built.workflowStatusSemanticsSignature;
		this.coherentIndexV8SemanticsSignature = built.indexV8SemanticsSignature;
		this.lastFullScanAt = input.committedAt;
		this.markDurableRevisionAvailable(result.snapshotId, result.committedAt);
		this.coherenceBasis = 'verified-full-scan';
		if (!published) this.generation++;
		if (retry) writer.finishVerifiedRecovery();
		else writer.setRuntimePhase('idle');
		this.stopRecovery();
		this.recoveryRequired = false;
		if (!published) this.emitIndexReconciliation({ kind: 'full', generation: this.generation });
		this.notifyIndexUpdated();
		return result;
	}

	private sealIndexStateData(state: IndexState, workflowSignature: string, committedAt: string): IndexData {
		return sealIndexData({
			workflowStatusSemanticsSignature: workflowSignature,
			lastFullReindex: committedAt,
			tasks: Object.fromEntries(state.tasks),
			taskInstances: Object.fromEntries(state.taskInstances),
		});
	}

	private buildSourceStatsFromState(state: IndexState): Map<string, IndexV8SourceStat> {
		const stats = new Map<string, IndexV8SourceStat>();
		for (const task of state.taskInstances.values()) {
			const path = task.primary.filePath;
			if (stats.has(path)) continue;
			const mtime = state.fileMtimes.get(path);
			const size = state.fileSizes.get(path);
			// A staged recovery must only use the stats captured with its own Markdown.
			const file = state.fileMtimes === this.fileMtimes && (mtime === undefined || size === undefined)
				? this.app.vault.getAbstractFileByPath(path) : null;
			stats.set(path, {
				mtimeMs: mtime ?? (file instanceof TFile ? file.stat.mtime : 0),
				sizeBytes: size ?? (file instanceof TFile ? file.stat.size : 0),
			});
		}
		return stats;
	}

	private resolveIndexV8Health(
		manifestStatus: IndexV8LoadResult['status'],
		phase: IndexV8RuntimePhase,
		markerPresent: boolean,
	): IndexV8HealthState {
		if (markerPresent || phase === 'recovery-required') return 'recovery-required';
		if (phase === 'sync-settling' || phase === 'rebasing') return 'sync-settling';
		if (manifestStatus === 'loaded') return 'healthy';
		if (manifestStatus === 'io-error') return 'incomplete';
		return manifestStatus;
	}

	private unavailableIndexV8Diagnostics(): IndexV8DiagnosticSnapshot {
		return {
			health: 'missing', runtimePhase: this.getIndexV8RuntimePhase(), verifiedThisSession: false,
			taskCount: this.tasks.size, sourceCount: this.sourceInstanceKeys.size, activeShardCount: 0,
			activeBytes: 0, maxShardBytes: 0, averageShardBytes: 0,
			recoveryMarkerPresent: this.recoveryRequired,
			manifestStatus: 'missing', dirtySourceCount: this.pendingPersistData?.dirtySourcePaths.size ?? 0,
			codes: ['STORE_UNAVAILABLE'],
		};
	}

	async prepareForUnload(): Promise<void> {
		// Let an already bounded settle/rebase reach a deterministic V8 or emergency
		// boundary before shutdown starts suppressing new index work.
		this.beginUnload();
		const hadPendingFiles = this.pendingFiles.size > 0;
		if (this.syncRecovery) await this.syncRecovery;
		this.pendingFiles.clear();
		for (const filePath of [...this.inFlightReindexPaths]) {
			this.finishTrackedReindexPath(filePath);
		}
		this.notifyRamSettlementIfReady();
		await this.indexOperationTail;
		const phase = this.getIndexV8RuntimePhase();
		if ((this.pendingPersistData || hadPendingFiles) && (phase === 'sync-settling' || phase === 'rebasing')) {
			// A normal flush cannot safely replace a peer that we never verified.
			await this.enterRecoveryRequired(new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'Interrupted sync'),
				this.pendingPersistData?.perfContext ?? { source: 'v8-unload' }, this.pendingPersistData?.requestCount ?? 1);
			this.discardPendingPersist();
		}
		// An invalidated cache is rebuilt or reconciled from Markdown at startup.
		// Keep its last verified manifest and watermark intact across shutdown.
		if (this.coherenceBasis !== 'verified-full-scan') this.discardPendingPersist();
		await this.flushPendingPersist();
		// Unload cannot leave a delayed primary retry behind; the second attempt
		// either commits V8 or durably marks the session as recovery-required.
		if (this.pendingPersistData) await this.flushPendingPersist();
		await this.indexOperationTail;
		try {
			await this.drainV8Persistence();
		} catch (error) {
			enginePerfLog(
				'index.v8.persistence.unload',
				'status=failed',
				`code=${error instanceof Error ? error.name : 'unknown'}`,
			);
		}
	}

	beginUnload(): void {
		this.startupScheduledReindex = null;
		this.shuttingDown = true;
		this.stopIndexRecoveryOnUnload();
		if (this.reindexTimer) {
			clearWindowTimeout(this.reindexTimer);
			this.reindexTimer = null;
		}
	}

	// --- Query API ---

	/** Whether a source path can contribute tasks to this index. */
	isPathIndexable(filePath: string): boolean {
		return !isOperonExcludedPath(filePath, this.storage.getSettings());
	}

	/** Excluded events still need cleanup if the source was previously indexed. */
	shouldSkipExcludedPath(filePath: string): boolean {
		return !this.isPathIndexable(filePath) && !this.failedScans.has(filePath)
			&& !this.fileMtimes.has(filePath) && !this.fileSizes.has(filePath)
			&& this.instancesForFile(filePath).next().done === true;
	}

	/** Get task by operonId. O(1) lookup. */
	getTask(operonId: string): IndexedTask | undefined {
		return this.tasks.get(operonId);
	}

	/**
	 * Get an immutable task snapshot for read-only consumers.
	 * All mutable nested values are cloned before the snapshot is frozen.
	 */
	getTaskSnapshot(operonId: string): IndexedTaskSnapshot | undefined {
		const task = this.tasks.get(operonId);
		return task ? this.freezeTaskSnapshot(task) : undefined;
	}

	/**
	 * Immutable RAM corpus projection for bounded text search and planning.
	 * The primary Map and every nested task value remain private.
	 */
	getAllTaskSnapshots(): readonly IndexedTaskSnapshot[] {
		return Object.freeze(
			[...this.tasks.values()]
				.map(task => this.freezeTaskSnapshot(task))
				.sort((left, right) => left.operonId.localeCompare(right.operonId)),
		);
	}

	/** Search physical rows, including non-canonical copies, without allocating a vault-wide snapshot. */
	findTaskInstance(matches: (task: IndexedTaskInstance) => boolean): IndexedTaskInstance | undefined {
		for (const task of this.taskInstances.values()) if (matches(task)) return task;
		return undefined;
	}

	getTaskInstance(instanceKey: string): IndexedTaskInstance | undefined {
		return this.taskInstances.get(instanceKey);
	}

	/**
	 * Return every instance participating in a duplicate-ID conflict without
	 * exposing the mutable conflict registry or IndexedTaskInstance objects.
	 */
	getDuplicateInstanceSnapshots(operonId: string): readonly IndexedTaskInstanceSnapshot[] {
		const conflict = this.duplicateConflicts.get(operonId);
		if (!conflict) return Object.freeze([]);
		return Object.freeze(conflict.instances.map(instance => this.freezeTaskInstanceSnapshot(instance)));
	}

	/** Immutable projection of all instances currently involved in duplicate-ID conflicts. */
	getAllDuplicateInstanceSnapshots(): readonly IndexedTaskInstanceSnapshot[] {
		return Object.freeze(
			[...this.duplicateConflicts.values()]
				.flatMap(conflict => conflict.instances.map(instance => this.freezeTaskInstanceSnapshot(instance)))
				.sort((left, right) => (
					left.primary.filePath.localeCompare(right.primary.filePath)
					|| left.primary.lineNumber - right.primary.lineNumber
					|| left.operonId.localeCompare(right.operonId)
				)),
		);
	}

	/** Immutable task-ID projection for a source file. */
	getTaskIdsInFileSnapshot(filePath: string): readonly string[] {
		return this.secondary.getTaskIdsInFileSnapshot(filePath);
	}

	/** Immutable direct-child projection. */
	getChildIdsSnapshot(parentOperonId: string): readonly string[] {
		return this.secondary.getChildIdsSnapshot(parentOperonId);
	}

	/** Immutable workflow-status projection. */
	getTaskIdsByWorkflowStatusSnapshot(statusValue: string): readonly string[] {
		return this.secondary.getTaskIdsByWorkflowStatusSnapshot(statusValue);
	}

	/** Immutable priority projection. */
	getTaskIdsByPrioritySnapshot(priorityValue: string): readonly string[] {
		return this.secondary.getTaskIdsByPrioritySnapshot(priorityValue);
	}

	/** Immutable due-range projection. */
	getTaskIdsDueInRangeSnapshot(startDate: string, endDate: string): readonly string[] {
		return this.secondary.getTaskIdsDueInRangeSnapshot(startDate, endDate);
	}

	/** Immutable open-task projection. */
	getOpenTaskIdsSnapshot(): readonly string[] {
		return this.secondary.getOpenTaskIdsSnapshot();
	}

	/** Get the YAML/file task whose primary file path matches the given path. */
	getFileTaskByPath(filePath: string): IndexedTask | undefined {
		const candidates = this.secondary.getTasksInFile(filePath);
		for (const operonId of candidates) {
			const task = this.tasks.get(operonId);
			if (!task) continue;
			if (task.primary.format === 'yaml' && task.primary.filePath === filePath) {
				return task;
			}
		}
		return undefined;
	}

	/** Return null for a normal note and undefined when this file's task identity is unsafe to open. */
	resolveFileTaskIdForOpening(filePath: string): string | null | undefined {
		const instance = this.getTaskInstance(this.buildInstanceKey(yamlLocation(filePath)));
		if (!instance) return null;
		const id = instance.operonId;
		if (this.hasDuplicateOperonIdConflict(id) || this.isTaskSourceTransitionActive(id)) return undefined;
		const task = this.getTask(id);
		return task?.primary.format === 'yaml' && task.primary.filePath === filePath ? id : undefined;
	}

	getDescendantTaskSummary(operonId: string): DescendantTaskSummary {
		const parentTask = this.tasks.get(operonId);
		const stats = parentTask ? parseTaskStatsReadModel(parentTask.fieldValues) : null;
		if (stats) {
			const total = stats.tree.effective;
			const done = stats.tree.done;
			return {
				total,
				done,
				cancelled: stats.tree.cancelled,
				hasDescendants: total > 0,
				allDone: total > 0 && done === total,
			};
		}

		let total = 0;
		let done = 0;
		let cancelled = 0;

		for (const descendantId of this.secondary.getAllDescendantIds(operonId)) {
			const task = this.tasks.get(descendantId);
			if (!task) continue;

			if (task.checkbox === 'cancelled') {
				cancelled += 1;
				continue;
			}

			total += 1;
			if (task.checkbox === 'done') {
				done += 1;
			}
		}

		return {
			total,
			done,
			cancelled,
			hasDescendants: total > 0,
			allDone: total > 0 && done === total,
		};
	}

	/** Get all tasks as an array. */
	getAllTasks(): IndexedTask[] {
		return Array.from(this.tasks.values());
	}

	getDuplicateRegistry(): DuplicateRegistrySnapshot {
		const conflicts = Array.from(this.duplicateConflicts.values())
			.map(conflict => ({
				...conflict,
				instances: conflict.instances.map(instance => ({ ...instance })),
			}))
			.sort((left, right) => left.operonId.localeCompare(right.operonId));
		return {
			conflicts,
			revision: this.generation,
			totalConflictCount: conflicts.length,
		};
	}

	getDuplicateConflict(operonId: string): DuplicateOperonConflict | null {
		const conflict = this.duplicateConflicts.get(operonId);
		return conflict
			? {
				...conflict,
				instances: conflict.instances.map(instance => ({ ...instance })),
			}
			: null;
	}

	hasDuplicateOperonIdConflict(operonId: string): boolean {
		return this.duplicateConflicts.has(operonId);
	}

	*getUnavailableTaskIds(): IterableIterator<string> {
		yield* this.duplicateConflicts.keys();
		yield* this.expectedDuplicateTransitionInstances.keys();
	}

	isTaskSourceTransitionActive(operonId: string): boolean {
		return this.expectedDuplicateTransitionInstances.has(operonId);
	}

	beginExpectedDuplicateOperonIdTransition(operonId: string, locations: TaskLocation[]): () => void {
		const normalizedOperonId = operonId.trim();
		if (!normalizedOperonId || locations.length === 0) return () => {};

		const instanceKeys = locations.map(location => this.buildInstanceKey(location));
		const counts = this.expectedDuplicateTransitionInstances.get(normalizedOperonId) ?? new Map<string, number>();
		for (const instanceKey of instanceKeys) {
			counts.set(instanceKey, (counts.get(instanceKey) ?? 0) + 1);
		}
		this.expectedDuplicateTransitionInstances.set(normalizedOperonId, counts);
		this.reconcileExpectedDuplicateTransition(normalizedOperonId);

		let released = false;
		return () => {
			if (released) return;
			released = true;
			const activeCounts = this.expectedDuplicateTransitionInstances.get(normalizedOperonId);
			if (!activeCounts) return;
			for (const instanceKey of instanceKeys) {
				const nextCount = (activeCounts.get(instanceKey) ?? 0) - 1;
				if (nextCount > 0) {
					activeCounts.set(instanceKey, nextCount);
				} else {
					activeCounts.delete(instanceKey);
				}
			}
			if (activeCounts.size === 0) {
				this.expectedDuplicateTransitionInstances.delete(normalizedOperonId);
			}
			this.reconcileExpectedDuplicateTransition(normalizedOperonId, activeCounts.size === 0);
		};
	}

	private reconcileExpectedDuplicateTransition(operonId: string, transitionEnded = false): void {
		this.startupScan?.transitions.add(operonId);
		const hadConflict = this.duplicateConflicts.has(operonId);
		this.reconcileOperonId(operonId);
		if (hadConflict === this.duplicateConflicts.has(operonId) && !transitionEnded) return;
		this.generation += 1;
		this.emitIncrementalReconciliation([operonId]);
	}

	/** Project a known automation write using the same scanner and property interpretation as a later reindex. */
	async projectAutomationSource(file: TFile, content: string) {
		const state = this.createEmptyIndexState();
		await this.indexFile(file, state, undefined, undefined, undefined, undefined, content);
		const native = new NativePropertyIndex(this.app);
		const live = getNativePropertyIndex(this.app);
		native.configure(this.storage.getSettings({ committedMappings: true }));
		native.setTypes(live.typesAvailable() ? { ...live.getTypes() } : null);
		const raw = state.nativeSources.get(file.path);
		if (raw) native.accept(file.path, raw, false);
		return { tasks: state.tasks.values(), native };
	}

	/** Automation uses the settled local graph. Durable authority remains a separate Runtime decision. */
	isAutomationIndexReady(inputs?: readonly IndexedTask[]): boolean {
		return !this.shuttingDown && this.coherenceBasis === 'verified-full-scan' && !this.isAutomationIndexPending(inputs);
	}

	isAutomationIndexPending(inputs?: readonly IndexedTask[]): boolean {
		return !this.isRamSettled() || this.failedScans.size > 0
			&& (!inputs || inputs.some(task => this.failedScans.has(task.primary.filePath)));
	}

	isAutomationSourceCurrent(path: string): boolean {
		if (this.failedScans.has(path)) return false;
		const file = this.app.vault.getAbstractFileByPath(path);
		return file instanceof TFile ? this.isIndexedSourceCurrent(file) : !this.fileMtimes.has(path);
	}

	/** Only needed when the short pre-write retries expire. No disk reads or retained task data. */
	pendingAutomationSources(inputs?: readonly IndexedTask[]): Set<string> {
		const paths = new Set(inputs ? [] : this.failedScans);
		for (const task of inputs ?? this.tasks.values()) paths.add(task.primary.filePath);
		for (const path of paths) if (this.isAutomationSourceCurrent(path)) paths.delete(path);
		return paths;
	}

	/** Match the physical source to the revision that supplied the task graph. */
	isIndexedSourceCurrent(file: TFile): boolean {
		return this.fileMtimes.get(file.path) === file.stat.mtime && this.fileSizes.get(file.path) === file.stat.size;
	}

	getGeneration(): number {
		return this.generation;
	}

	/**
	 * Primitive, immutable revision source for agent-runtime freshness checks.
	 * This deliberately exposes no index, store, or writer reference.
	 */
	getIndexRevisionSource(): Readonly<IndexRevisionSourceSnapshot> {
		return Object.freeze({
			ramGeneration: this.generation,
			durable: this.captureDurableRevisionSnapshot(),
		});
	}

	/** A final failed probe stays attached for late sync events even after review is needed. */
	getIndexRecoveryStatus(phase = this.getIndexV8RuntimePhase()): IndexRecoveryStatus | undefined {
		if (this.recoveryRequired || phase === 'recovery-required') {
			return this.recovery && !this.recoveryNeedsReview ? 'recovering' : 'review-required';
		}
		return this.startupMarkerRequired ? 'recovering' : undefined;
	}

	/**
	 * Primitive, frozen admission snapshot for the live Context provider.
	 * Verified authority requires settled RAM derived from a verified full scan
	 * (directly or through a validated V8 snapshot).
	 */
	getLiveReadAuthoritySnapshot(): Readonly<IndexLiveReadAuthoritySnapshot> {
		const settled = this.isRamSettled();
		const recoveryStatus = this.shuttingDown ? undefined : this.getIndexRecoveryStatus(this.getIndexV8RuntimePhase());
		let state: IndexLiveReadAuthorityState;
		if (this.shuttingDown) {
			state = 'unloading';
		} else if (recoveryStatus) {
			state = 'recovery-required';
		} else if (!settled) {
			state = 'settling';
		} else if (this.coherenceBasis === 'verified-full-scan') {
			state = 'verified';
		} else {
			state = 'unverified';
		}
		return Object.freeze({
			state,
			recoveryStatus,
			ramGeneration: this.generation,
			settled,
			coherenceBasis: this.coherenceBasis,
			lastFullScanAt: this.lastFullScanAt || null,
			durable: this.captureDurableRevisionSnapshot(),
		});
	}

	/**
	 * Wait only for already-scheduled RAM indexing work. Persistence-only queue
	 * entries and V8 idle/drain state are intentionally outside this barrier.
	 */
	async awaitRamSettlement(): Promise<Readonly<IndexRamSettlementSnapshot>> {
		if (this.shuttingDown || this.isRamSettled()) {
			return this.captureRamSettlementSnapshot();
		}
		return await new Promise(resolve => {
			this.ramSettlementWaiters.add(resolve);
			this.notifyRamSettlementIfReady();
		});
	}

	/**
	 * Mutation-owned maintenance may arrive while a vault event is waiting on
	 * the normal debounce timer. Consume that work immediately instead of
	 * waiting for the timer, while still performing the real reindex. Follow-up
	 * events raised during the flush are drained in bounded passes; any work
	 * remaining after the bound is left for the normal settlement barrier.
	 */
	async flushPendingRamReindexNow(): Promise<number> {
		if (this.shuttingDown) return 0;
		let flushedPathCount = 0;
		const maxPasses = 4;
		for (let pass = 0; pass < maxPasses; pass++) {
			const paths = [...this.pendingFiles];
			if (this.reindexTimer) {
				clearWindowTimeout(this.reindexTimer);
				this.reindexTimer = null;
			}
			if (paths.length === 0) {
				this.notifyRamSettlementIfReady();
				return flushedPathCount;
			}
			this.pendingFiles.clear();
			flushedPathCount += paths.length;
			for (const filePath of paths) {
				await this.forceReindexFilePathAfterMutation(filePath);
			}
		}
		this.notifyRamSettlementIfReady();
		return flushedPathCount;
	}

	subscribeIndexReconciliation(listener: (event: IndexReconciliationEvent) => void): () => void {
		this.reconciliationListeners.add(listener);
		return () => this.reconciliationListeners.delete(listener);
	}

	/** Get all hot-tier tasks (open/in-progress). */
	getHotTasks(): IndexedTask[] {
		return this.getAllTasks().filter(t => t.tier === 'hot');
	}

	/** Get hot + warm tasks (open + recently completed). */
	getActiveAndRecentTasks(): IndexedTask[] {
		return this.getAllTasks().filter(t => t.tier !== 'cold');
	}

	/** Get total task count. */
	get taskCount(): number {
		return this.tasks.size;
	}

	/** Get set of all known operonIds (for ID collision checks). */
	getAllOperonIds(): Set<string> {
		return new Set(this.tasks.keys());
	}

	// --- Cleanup ---

	destroy(): void {
		this.beginUnload();
		this.autoWriteWindow = undefined;
		getNativePropertyIndex(this.app).dispose();
		if (this.persistTimer) {
			clearWindowTimeout(this.persistTimer);
			this.persistTimer = null;
		}
		this.pendingFiles.clear();
		this.notifyRamSettlementIfReady();
		this.indexUpdatedListeners.clear();
		this.reconciliationListeners.clear();
		this.indexV8PersistenceCoordinator?.destroy();
	}

	private snapshotTasksByFile(filePath: string): Map<string, IndexedTask | undefined> {
		const snapshot = new Map<string, IndexedTask | undefined>();
		for (const operonId of this.secondary.getTasksInFile(filePath)) {
			snapshot.set(operonId, this.tasks.get(operonId));
		}
		return snapshot;
	}

	/** Normalized source buckets may contain distinct raw paths and noncanonical copies. */
	private *instancesForFile(filePath: string, state?: IndexState): IterableIterator<IndexedTaskInstance> {
		const instances = state?.taskInstances ?? this.taskInstances;
		let keys: ReadonlySet<string> | undefined;
		try {
			keys = (state?.sourceInstanceKeys ?? this.sourceInstanceKeys).get(normalizeIndexV8SourcePath(filePath));
		} catch {
			// Retain the exact-path fallback for paths outside the V8 partition contract.
			for (const task of instances.values()) if (task.primary.filePath === filePath) yield task;
			return;
		}
		if (!keys) return;
		for (const key of keys) {
			const task = instances.get(key);
			if (task?.primary.filePath === filePath) yield task;
		}
	}

	private snapshotCanonicalTasksByInstanceFile(filePath: string,
		instances: Iterable<IndexedTaskInstance> = this.instancesForFile(filePath)): Map<string, IndexedTask | undefined> {
		const snapshot = new Map<string, IndexedTask | undefined>();
		for (const { operonId } of instances) {
			if (!snapshot.has(operonId)) snapshot.set(operonId, this.tasks.get(operonId));
		}
		return snapshot;
	}

	private applySecondaryDeltas(
		beforeById: Map<string, IndexedTask | undefined>,
		additionalAffectedIds: Iterable<string> = [],
	): IndexedTaskDelta[] {
		const affectedIds = new Set<string>(beforeById.keys());
		for (const operonId of additionalAffectedIds) {
			affectedIds.add(operonId);
		}

		const deltas: IndexedTaskDelta[] = [];
		for (const operonId of affectedIds) {
			const before = beforeById.get(operonId) ?? null;
			const after = this.tasks.get(operonId) ?? null;
			if (before === after) continue;
			deltas.push({ before, after });
		}

		const startedAt = enginePerfNow();
		this.secondary.applyTaskDeltas(deltas.map(delta => ({
			before: delta.before ?? undefined,
			after: delta.after ?? undefined,
		})));
		enginePerfLog(
			'secondary.applyDeltas',
			`${Math.round(enginePerfNow() - startedAt)}ms`,
			`deltas=${deltas.length}`,
		);
		return deltas;
	}

	private notifyTaskChanges(deltas: IndexedTaskDelta[], options: ReindexOptions = {}): void {
		if (options.notify === false || !this.onTasksChanged) return;
		const changes = deltas.filter(delta => !!delta.after);
		if (changes.length === 0) return;
		this.onTasksChanged(changes);
	}

	private emitIncrementalReconciliation(affectedOperonIds: Iterable<string>, changes: readonly IndexedTaskDelta[] = [],
		sourcePaths?: string | readonly string[], rename?: SourceRename): void {
		if (this.startupScan && sourcePaths) {
			if (typeof sourcePaths === 'string') this.startupScan.paths.add(sourcePaths);
			else for (const path of sourcePaths) this.startupScan.paths.add(path);
		}
		this.emitIndexReconciliation({
			kind: 'incremental',
			generation: this.generation,
			affectedOperonIds: [...new Set(affectedOperonIds)],
			changes, sourcePaths,
		}, rename);
	}

	private emitIndexReconciliation(event: IndexReconciliationEvent, rename?: SourceRename): void {
		const native = getNativePropertyIndex(this.app);
		native.configure(this.storage.getSettings({ committedMappings: true }));
		const renamed = rename && !this.nativePublicationPaths.size
			&& native.reconcileRename(rename.from, rename.to, rename.instances, rename.stamp);
		const edited = event.kind === 'incremental' && !rename && !this.duplicateConflicts.size
			&& this.nativePublicationPaths.size > 0 && [...this.nativePublicationPaths].every(path =>
				native.reconcileEdit(path, [...this.instancesForFile(path)], `${this.fileMtimes.get(path)}:${this.fileSizes.get(path) ?? 0}`));
		if (edited) this.nativePublicationPaths.clear();
		const tasks = renamed || edited ? undefined : [...this.taskInstances.values()];
		if (tasks) {
			native.reconcile(tasks, new Set(this.duplicateConflicts.keys()), new Map([...this.fileMtimes].map(([path, mtime]) => [path, `${mtime}:${this.fileSizes.get(path) ?? 0}`])));
			for (const path of this.nativePublicationPaths) native.finishPending(path);
			this.nativePublicationPaths.clear();
			native.prepare(tasks);
		}
		native.publish();
		// Valid layout-2 fragments are already ready; only exceptional or changed sources need I/O.
		if (event.kind === 'full' && tasks) void native.ensure(tasks, false);
		for (const listener of this.reconciliationListeners) {
			try {
				listener(event);
			} catch (error) {
				console.warn('Operon: Index reconciliation listener failed', error);
			}
		}
	}

	private buildInstanceKey(location: TaskLocation): string {
		return `${location.format}:${location.filePath}:${location.lineNumber}`;
	}

	private stripInstance(task: IndexedTaskInstance): IndexedTask {
		const indexedTask: IndexedTask = { ...task };
		delete (indexedTask as { instanceKey?: string }).instanceKey;
		return indexedTask;
	}

	private freezeTaskSnapshot(task: IndexedTask): IndexedTaskSnapshot {
		const plainCheckboxProgress = task.plainCheckboxProgress
			? Object.freeze({ ...task.plainCheckboxProgress })
			: undefined;
		return Object.freeze({
			operonId: task.operonId,
			description: task.description,
			checkbox: task.checkbox,
			fieldValues: Object.freeze({ ...task.fieldValues }),
			tags: Object.freeze([...task.tags]),
			primary: Object.freeze({ ...task.primary }),
			datetimeModified: task.datetimeModified,
			tier: task.tier,
			...(plainCheckboxProgress ? { plainCheckboxProgress } : {}),
			...(task.legacyPlainCheckboxProgress ? { legacyPlainCheckboxProgress: Object.freeze({ ...task.legacyPlainCheckboxProgress }) } : {}),
		});
	}

	private freezeTaskInstanceSnapshot(task: IndexedTaskInstance): IndexedTaskInstanceSnapshot {
		return Object.freeze({
			...this.freezeTaskSnapshot(task),
			instanceKey: task.instanceKey,
		});
	}

	private async enqueueIndexOperation<T>(
		operation: () => Promise<T>,
		options: { affectsRam?: boolean } = {},
	): Promise<T> {
		const affectsRam = options.affectsRam !== false;
		if (affectsRam) this.pendingRamOperationCount += 1;
		const previous = this.indexOperationTail;
		let result: T;
		const next = previous.then(async () => {
			if (!affectsRam) {
				result = await operation();
				return;
			}
			let released = false;
			const release = () => {
				if (released) return;
				released = true;
				this.pendingRamOperationCount = Math.max(0, this.pendingRamOperationCount - 1);
				this.notifyRamSettlementIfReady();
			};
			this.activeRamOperationRelease = release;
			try {
				result = await operation();
			} finally {
				release();
				if (this.activeRamOperationRelease === release) {
					this.activeRamOperationRelease = null;
				}
			}
		});
		this.indexOperationTail = next.catch(() => {});
		await next;
		return result!;
	}

	private async awaitTrackedReindexPath(filePath: string): Promise<void> {
		if (!this.inFlightReindexPaths.has(filePath)) return;
		await new Promise<void>(resolve => {
			const waiters = this.reindexPathWaiters.get(filePath) ?? new Set<() => void>();
			waiters.add(resolve);
			this.reindexPathWaiters.set(filePath, waiters);
			if (!this.inFlightReindexPaths.has(filePath)) {
				waiters.delete(resolve);
				if (waiters.size === 0) this.reindexPathWaiters.delete(filePath);
				resolve();
			}
		});
	}

	private finishTrackedReindexPath(filePath: string): void {
  getNativePropertyIndex(this.app).finishPending(filePath);
		this.inFlightReindexPaths.delete(filePath);
		const waiters = this.reindexPathWaiters.get(filePath);
		if (!waiters) return;
		this.reindexPathWaiters.delete(filePath);
		for (const resolve of waiters) resolve();
	}

	private markDurableRevisionAvailable(snapshotId: string, persistedAt: string): void {
		this.startupMarkerRequired = false;
		this.markedStartup = undefined;
		this.sourceNoticeShown = this.recoveryNeedsReview = false;
		this.durableRevisionState = 'available';
		this.durableV8SnapshotId = snapshotId;
		this.lastDurableCommittedAt = persistedAt;
		this.lastSavedAt = Date.parse(persistedAt);
	}

	private markDurableRevisionState(state: Exclude<IndexDurableRevisionState, 'available'>, preserveBasis = false): void {
		this.durableRevisionState = state;
		if (preserveBasis) return;
		this.durableV8SnapshotId = null;
		this.lastDurableCommittedAt = '';
		this.lastSavedAt = 0;
	}

	private captureDurableRevisionSnapshot(): Readonly<IndexDurableRevisionSnapshot> {
		if (this.durableRevisionState === 'available') {
			return Object.freeze({
				status: 'available',
				snapshotId: this.durableV8SnapshotId!,
				committedAt: this.lastDurableCommittedAt,
			});
		}
		return Object.freeze({ status: this.durableRevisionState });
	}

	private isRamSettled(): boolean {
		return this.pendingRamOperationCount === 0
			&& this.reindexTimer === null
			&& this.pendingFiles.size === 0;
	}

	private settleActiveRamOperation(): void {
		this.activeRamOperationRelease?.();
	}

	private captureRamSettlementSnapshot(): Readonly<IndexRamSettlementSnapshot> {
		return Object.freeze({
			state: this.shuttingDown ? 'unloading' : 'settled',
			ramGeneration: this.generation,
		});
	}

	private notifyRamSettlementIfReady(): void {
		if (!this.shuttingDown && !this.isRamSettled()) return;
		if (this.ramSettlementWaiters.size === 0) return;
		const snapshot = this.captureRamSettlementSnapshot();
		const waiters = [...this.ramSettlementWaiters];
		this.ramSettlementWaiters.clear();
		for (const resolve of waiters) resolve(snapshot);
	}

	private reconcileOperonId(operonId: string, state: IndexState = this.getLiveIndexState()): void {
		const instanceKeys = state.operonIdInstances.get(operonId);
		if (!instanceKeys || instanceKeys.size === 0) {
			state.tasks.delete(operonId);
			state.duplicateConflicts.delete(operonId);
			return;
		}

		const instances = Array.from(instanceKeys)
			.map(instanceKey => state.taskInstances.get(instanceKey))
			.filter((task): task is IndexedTaskInstance => !!task);
		if (instances.length === 0) {
			state.tasks.delete(operonId);
			state.duplicateConflicts.delete(operonId);
			state.operonIdInstances.delete(operonId);
			return;
		}

		const previousCanonicalKey = state.duplicateConflicts.get(operonId)?.canonicalInstanceKey
			?? this.buildInstanceKey(state.tasks.get(operonId)?.primary ?? instances[0].primary);
		const canonical = instances.find(task => task.instanceKey === previousCanonicalKey)
			?? [...instances].sort((left, right) => left.instanceKey.localeCompare(right.instanceKey))[0];
		state.tasks.set(operonId, this.stripInstance(canonical));

		if (instances.length <= 1) {
			state.duplicateConflicts.delete(operonId);
			return;
		}

		if (this.isExpectedDuplicateTransitionConflict(operonId, instances)) {
			state.duplicateConflicts.delete(operonId);
			return;
		}

		const existingConflict = state.duplicateConflicts.get(operonId);
		const now = new Date().toISOString();
		const sortedInstances = [...instances].sort((left, right) => {
			const timeCompare = (right.datetimeModified ?? '').localeCompare(left.datetimeModified ?? '');
			if (timeCompare !== 0) return timeCompare;
			return left.instanceKey.localeCompare(right.instanceKey);
		});
		console.warn(
			`[Operon] Duplicate operonId "${operonId}" detected in ${sortedInstances.length} copies:\n` +
			sortedInstances
				.map(instance => `  - ${instance.primary.filePath}:${instance.primary.lineNumber}`)
				.join('\n')
		);
		state.duplicateConflicts.set(operonId, {
			operonId,
			instances: sortedInstances,
			detectedAt: existingConflict?.detectedAt ?? now,
			updatedAt: now,
			canonicalInstanceKey: canonical.instanceKey,
		});
	}

	private isExpectedDuplicateTransitionConflict(
		operonId: string,
		instances: IndexedTaskInstance[],
	): boolean {
		const expectedInstanceCounts = this.expectedDuplicateTransitionInstances.get(operonId);
		if (!expectedInstanceCounts) return false;
		return instances.every(instance => (expectedInstanceCounts.get(instance.instanceKey) ?? 0) > 0);
	}
}
