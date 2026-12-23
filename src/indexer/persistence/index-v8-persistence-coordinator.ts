import type { IndexData } from '../../types/fields';
import type { PersistedNativePropertySource } from '../native-property-persistence';
import { enginePerfLog, enginePerfNow } from '../../core/engine-perf';
import { getActiveWindow } from '../../core/dom-compat';
import {
	buildIndexV8Snapshot,
	decodeIndexV8Manifest,
	differsOnlyInSourceStats,
	getIndexV8CanonicalInstanceKeys,
	hasValidIndexV8Provenance,
	IndexV8CodecError,
	projectIndexDataToV8Sources,
	sameIndexV8Content,
	type IndexV8SourceStat,
} from './index-v8-codec';
import type { IndexManifestV8, IndexV8CoherenceBasis } from './index-v8-contract';
import {
	assertIndexV8IncrementalParity,
	assertIndexV8Parity,
	IndexV8ParityError,
	type IndexV8IncrementalParityProjection,
} from './index-v8-parity';
import {
	IndexV8StorageError,
	type IndexV8CommitResult,
	type IndexV8IncrementalCommit,
	type IndexV8LoadResult,
	type IndexV8SnapshotPayloads,
} from './index-v8-store';
import {
	buildIndexV8BaselineMembership,
	compileIndexV8DirtyShards,
	compileIndexV8Incremental,
	type IndexV8BaselineMembership,
	type IndexV8DirtyBatch,
	type IndexV8RamSourceIndexes,
} from './index-v8-incremental-compiler';

const DEFAULT_DEBOUNCE_MS = 2_000;
const DEFAULT_MAX_DELAY_MS = 10_000;
const DEFAULT_RETRY_DELAY_MS = 5_000;

interface VerifiedBaseline {
	/** An optional startup verification must not echo an already reconciled device clock. */
	peerClock?: boolean;
	manifest: IndexManifestV8;
	manifestPayload: string;
	membership: IndexV8BaselineMembership;
}

// The legacy queue builds full snapshots and cannot accept a partial authority.
export type IndexV8PersistenceInput = IndexV8PrimaryInput & { contentEdit?: never };

export interface IndexV8PrimaryInput {
	/** A complete replacement of selected shards, valid only against this verified base. */
	contentEdit?: { base: VerifiedBaseline; indexes: IndexV8RamSourceIndexes };
	sequence: number;
	indexData: Readonly<IndexData>;
	sourceStats: ReadonlyMap<string, IndexV8SourceStat>;
	nativeSources?: ReadonlyMap<string, PersistedNativePropertySource>;
	committedAt: string;
	lastFullScanAt: string;
	indexSemanticsSignature: string;
	coherenceBasis: IndexV8CoherenceBasis;
	incrementalParityProjection?: IndexV8IncrementalParityProjection;
}

export interface IndexV8PersistenceStatus {
	enabled: boolean;
	phase: 'idle' | 'scheduled' | 'running' | 'retrying' | 'disabled';
	attempted: number;
	succeeded: number;
	failed: number;
	coalesced: number;
	pendingDepth: 0 | 1;
	lastSuccessfulSnapshotId?: string;
	lastErrorCode?: string;
	coherenceBasis?: IndexV8CoherenceBasis;
}

export type IndexV8RuntimePhase = 'idle' | 'sync-settling' | 'rebasing' | 'recovery-required';

export interface IndexV8PersistenceStore {
	load?(): Promise<IndexV8LoadResult>;
	manifestPayloadMatches?(expectedPayload: string): Promise<boolean>;
	commit(snapshot: IndexV8SnapshotPayloads, assertCurrent?: () => void): Promise<IndexV8CommitResult>;
	commitIncremental?(input: IndexV8IncrementalCommit): Promise<IndexV8CommitResult>;
}

export interface IndexV8PersistResult {
	status: 'committed' | 'unchanged';
	mode: 'full' | 'incremental';
	sequence: number;
	snapshotId: string;
	committedAt: string;
	dirtyShardCount: number;
	shardsWritten: number;
	shardsReused: number;
	bytesWritten: number;
}

export interface IndexV8PersistenceScheduler {
	now(): number;
	setTimeout(callback: () => void, delayMs: number): unknown;
	clearTimeout(handle: unknown): void;
	delay(delayMs: number): Promise<void>;
}

interface PendingPersistenceInput {
	input: IndexV8PersistenceInput;
	immediate: boolean;
	retryCount: number;
}

export class IndexV8PersistenceCoordinator {
	private readonly scheduler: IndexV8PersistenceScheduler;
	private readonly debounceMs: number;
	private readonly maxDelayMs: number;
	private readonly retryDelayMs: number;
	private timer: unknown = null;
	private pending: PendingPersistenceInput | null = null;
	private pendingSinceMs = 0;
	private retryNotBeforeMs = 0;
	private active: Promise<void> | null = null;
	private permanentlyDisabled = false;
	private lastCommittedSequence = 0;
	private highestAcceptedSequence = 0;
	private baseline: VerifiedBaseline | null = null;
	private startupBase: { manifestPayload: string; canReplace: boolean } | null = null;
	private runtimePhase: IndexV8RuntimePhase = 'idle';
	private status: IndexV8PersistenceStatus;

	constructor(
		private readonly store: IndexV8PersistenceStore,
		options: {
			debounceMs?: number;
			maxDelayMs?: number;
			retryDelayMs?: number;
			scheduler?: IndexV8PersistenceScheduler;
		} = {},
	) {
		this.debounceMs = options.debounceMs ?? DEFAULT_DEBOUNCE_MS;
		this.maxDelayMs = options.maxDelayMs ?? DEFAULT_MAX_DELAY_MS;
		this.retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
		this.scheduler = options.scheduler ?? createDefaultScheduler();
		this.status = {
			enabled: true,
			phase: 'idle',
			attempted: 0,
			succeeded: 0,
			failed: 0,
			coalesced: 0,
			pendingDepth: 0,
		};
	}

	getStatus(): IndexV8PersistenceStatus {
		const enabled = this.isEnabled();
		return {
			...this.status,
			enabled,
			phase: enabled ? this.status.phase : 'disabled',
			pendingDepth: this.pending ? 1 : 0,
		};
	}

	getRuntimePhase(): IndexV8RuntimePhase {
		return this.runtimePhase;
	}

	setRuntimePhase(phase: IndexV8RuntimePhase): void {
		if (this.runtimePhase === 'recovery-required' && phase !== 'recovery-required') return;
		this.runtimePhase = phase;
	}

	get verifiedBaseline(): VerifiedBaseline | null {
		return this.baseline;
	}

	isVerifiedBaseline(manifestPayload: string): boolean {
		return this.baseline?.manifestPayload === manifestPayload;
	}

	async baselineIsCurrent(payload: string): Promise<boolean> {
		return !!await this.store.manifestPayloadMatches?.(payload);
	}

	/** Equal shards preserve duplicate membership. CAS must follow the exact new payload. */
	adoptEquivalentBaseline(loaded: Extract<IndexV8LoadResult, { status: 'loaded' }>): boolean {
		if (!this.baseline || !sameIndexV8Content(this.baseline.manifest, loaded.manifest)) return false;
		this.baseline = { ...this.baseline, manifestPayload: loaded.manifestPayload, manifest: loaded.manifest };
		return true;
	}

	/** A rejected cache can constrain a rebuild without becoming the verified RAM baseline. */
	rememberStartupBase(loaded: IndexV8LoadResult, settingsChanged = false): void {
		if ((loaded.status === 'loaded' || loaded.status === 'incomplete') && hasValidIndexV8Provenance(loaded.manifest)) {
			this.startupBase = { manifestPayload: loaded.manifestPayload, canReplace: settingsChanged && loaded.status === 'loaded' };
		}
	}

	/** Adopt a manifest that has already passed the store's full startup validation. */
	adoptVerifiedBaseline(manifestPayload: string, authority: Readonly<IndexData>, manifest = decodeIndexV8Manifest(manifestPayload)): void {
		this.startupBase = null;
		this.baseline = { manifestPayload, manifest, membership: buildIndexV8BaselineMembership(authority) };
	}

	clearPrimaryBaseline(): void {
		this.startupBase = null;
		this.baseline = null;
	}

	/** Re-arm V8 only for an explicitly confirmed, sealed Markdown repair. */
	beginSealedRepair(): void {
		this.clearPrimaryBaseline();
		this.resumePersistence('rebasing');
	}

	/** Normal writes stay disabled until recovery has verified disk and cleared the marker. */
	finishVerifiedRecovery(): void {
		if (this.runtimePhase !== 'recovery-required' || !this.baseline) {
			throw new IndexV8StorageError('INVALID_SNAPSHOT', 'No verified recovery baseline');
		}
		this.resumePersistence('idle');
	}

	private resumePersistence(phase: 'idle' | 'rebasing'): void {
		this.clearTimer();
		this.pending = null;
		this.pendingSinceMs = 0;
		this.retryNotBeforeMs = 0;
		this.permanentlyDisabled = false;
		this.runtimePhase = phase;
		this.status.enabled = true;
		this.status.phase = 'idle';
		this.status.pendingDepth = 0;
		this.status.lastErrorCode = undefined;
	}

	async persistPrimary(
		input: IndexV8PrimaryInput,
		dirtyBatch: IndexV8DirtyBatch,
		sourceIndexes: IndexV8RamSourceIndexes,
		autoRecovery?: {
			base: Extract<IndexV8LoadResult, { status: 'loaded' | 'incomplete' }>;
			assertCurrent: () => void;
			read: <T>(operation: Promise<T>) => Promise<T>;
			verify?: (manifestPayload: string) => Promise<void>;
			markedStartup?: boolean;
		},
	): Promise<IndexV8PersistResult> {
		const recovery = autoRecovery?.base;
		const canRecover = dirtyBatch.forceFull && (this.runtimePhase === 'recovery-required'
			|| (this.runtimePhase === 'rebasing' && this.isEnabled()));
		if (recovery ? !canRecover : !this.isEnabled()) {
			throw new IndexV8StorageError('INVALID_SNAPSHOT', 'V8 primary persistence is disabled for this session');
		}
		if (!hasValidIndexV8Provenance(input)) {
			// A scan from a faster clock cannot be the basis for this local edit.
			throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'V8 full scan is newer than the pending edit');
		}
		const compileStartedAt = enginePerfNow();
		const startup = !recovery && dirtyBatch.forceFull && !this.baseline ? this.startupBase : null;
		const edit = input.contentEdit;
		const compileInput = {
			baseManifestPayload: recovery?.manifestPayload ?? this.baseline?.manifestPayload ?? startup?.manifestPayload,
			indexData: input.indexData,
			sourceStats: input.sourceStats,
			nativeSources: input.nativeSources,
			sourceIndexes,
			baseMembership: this.baseline?.membership,
			dirtyBatch,
			committedAt: input.committedAt,
			lastFullScanAt: input.lastFullScanAt,
			indexSemanticsSignature: input.indexSemanticsSignature,
			coherenceBasis: input.coherenceBasis,
		};
		// A partial authority must never enter a full rebuild or advance a different base.
		if (edit && (!this.isVerifiedBaseline(edit.base.manifestPayload) || dirtyBatch.forceFull)) {
			throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'V8 edit belongs to a different baseline');
		}
		const compiled = edit
			? await compileIndexV8DirtyShards(compileInput, edit.base.manifest, edit.indexes, edit.base.membership)
			: await compileIndexV8Incremental(compileInput);
		const compileMs = enginePerfNow() - compileStartedAt;
		if (startup && compiled.status === 'changed') {
			const active = startup.canReplace && await this.store.load?.();
			if (!active || active.status !== 'loaded' || active.manifestPayload !== startup.manifestPayload) {
				throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'Startup index is not safe to replace');
			}
		}
		let adoptPeerClock = false;
		// Local changes may advance our own complete base. Never replace an unfamiliar
		// peer's snapshot while its Markdown is still arriving, or rewrite a partial one.
		if (recovery && compiled.status === 'changed' && (recovery.status === 'incomplete'
			|| !this.baseline
			|| !sameIndexV8Content(this.baseline.manifest, recovery.manifest))) {
			const marked = autoRecovery?.markedStartup && this.startupBase?.manifestPayload === recovery.manifestPayload;
			// A late arrival has the same proof as a live peer. Only its clock may differ.
			adoptPeerClock = !marked && !!this.baseline;
			if ((!marked && !adoptPeerClock) || recovery.status !== 'loaded' || compiled.mode !== 'full'
				|| !differsOnlyInSourceStats(recovery.validatedSnapshot, {
					manifest: compiled.manifest, shardPayloads: compiled.changedShardPayloads,
				}, input.sourceStats, adoptPeerClock)) {
				throw new IndexV8StorageError('RECOVERY_CONTENT_MISMATCH', 'Markdown does not reproduce the recovery base');
			}
		}
		let committed: IndexV8CommitResult | null = null;
		let { manifest, manifestPayload } = compiled;
		if (compiled.mode === 'full') {
			// A retry already validated this complete snapshot and verifies disk again after marker clearance.
			const verifyClock = !recovery && this.baseline?.peerClock && compiled.status === 'changed';
			const active = compiled.status !== 'unchanged' && !adoptPeerClock && !verifyClock ? null
				: recovery?.status === 'loaded' && this.runtimePhase === 'recovery-required' ? recovery
				: autoRecovery && this.store.load ? await autoRecovery.read(this.store.load()) : await this.store.load?.();
			if (recovery && active && (active.status !== 'loaded' && active.status !== 'incomplete'
				|| active.manifestPayload !== recovery.manifestPayload)) {
				throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'V8 recovery base changed during compilation');
			}
			const snapshot = {
				manifest, manifestPayload, shards: [], shardPayloads: compiled.changedShardPayloads,
			};
			if (verifyClock) {
				if (active?.status !== 'loaded' || active.manifestPayload !== this.baseline?.manifestPayload) {
					throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'Peer index changed before verification');
				}
				adoptPeerClock = differsOnlyInSourceStats(active.validatedSnapshot, snapshot, input.sourceStats, true);
			}
			if (adoptPeerClock && active?.status !== 'loaded') {
				throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'Peer index is no longer complete');
			}
			if (active?.status === 'loaded' && (adoptPeerClock || sameIndexV8Content(manifest, active.manifest))) {
				await assertIndexV8Parity(input.indexData, adoptPeerClock ? snapshot : active.validatedSnapshot,
					Date.now(), input.sourceStats, input.nativeSources);
				const matches = this.store.manifestPayloadMatches?.(active.manifestPayload);
				if (!await (matches && autoRecovery ? autoRecovery.read(matches) : matches)) {
					throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'Active V8 snapshot changed during verification');
				}
				manifest = active.manifest;
				manifestPayload = active.manifestPayload;
			} else {
				// Only the exact original manifest may reuse a full scan to restore missing shards.
				if (compiled.status === 'unchanged' && !(active?.status === 'incomplete' && active.manifestPayload === manifestPayload)) {
					throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'Active V8 snapshot changed during the full scan');
				}
				await assertIndexV8Parity(input.indexData, snapshot, Date.now(), input.sourceStats, input.nativeSources);
				committed = await this.store.commit({
					manifestPayload, shardPayloads: snapshot.shardPayloads,
					...(compiled.expectedBaseSnapshotId && compiled.expectedBaseManifestPayload ? {
						expectedBaseSnapshotId: compiled.expectedBaseSnapshotId,
						expectedBaseManifestPayload: compiled.expectedBaseManifestPayload,
					} : { expectedBaseMissing: true }),
				}, autoRecovery?.assertCurrent);
			}
		} else if (compiled.status === 'changed') {
			if (!this.store.commitIncremental || !compiled.expectedBaseSnapshotId || !compiled.expectedBaseManifestPayload) {
				throw new IndexV8StorageError('INVALID_SNAPSHOT', 'Incremental V8 store contract is unavailable');
			}
			if (!input.incrementalParityProjection) {
				throw new IndexV8StorageError('INVALID_SNAPSHOT', 'Incremental V8 parity projection is unavailable');
			}
			await assertIndexV8IncrementalParity(input.indexData, input.incrementalParityProjection);
			committed = await this.store.commitIncremental({
				expectedBaseSnapshotId: compiled.expectedBaseSnapshotId,
				expectedBaseManifestPayload: compiled.expectedBaseManifestPayload,
				manifestPayload,
				changedShardPayloads: compiled.changedShardPayloads,
			});
		}
		// A failed marker postflight must never let a later retry overwrite an unfamiliar peer.
		if (autoRecovery?.verify) await autoRecovery.verify(manifestPayload);
		autoRecovery?.assertCurrent();
		this.startupBase = null;
		const peerClock = adoptPeerClock || (compiled.status === 'unchanged' && !!(dirtyBatch.startupStats || this.baseline?.peerClock));
		this.baseline = { manifestPayload, manifest, membership: compiled.baselineMembership, peerClock };
		const result: IndexV8PersistResult = {
			status: committed?.status ?? 'unchanged',
			mode: compiled.mode,
			sequence: input.sequence,
			snapshotId: manifest.snapshotId,
			committedAt: manifest.committedAt,
			dirtyShardCount: compiled.dirtyShardIds.length,
			shardsWritten: committed?.shardsWritten ?? 0,
			shardsReused: committed?.shardsReused ?? compiled.shardsReused,
			bytesWritten: committed?.bytesWritten ?? 0,
		};
		enginePerfLog(
			'index.v8.primary.persist',
			`status=${result.status}`,
			`mode=${result.mode}`,
			`sequence=${result.sequence}`,
			`dirtyShards=${result.dirtyShardCount}`,
			`shardsWritten=${result.shardsWritten}`,
			`shardsReused=${result.shardsReused}`,
			`bytesWritten=${result.bytesWritten}`,
			`compileMs=${Math.round(compileMs)}`,
		);
		return result;
	}

	enqueue(input: IndexV8PersistenceInput, options: { immediate?: boolean } = {}): void {
		if (!this.isEnabled()) return;
		const sealed = sealIndexV8PersistenceInput(input);
		if (sealed.sequence <= this.highestAcceptedSequence) {
			this.status.coalesced += 1;
			return;
		}
		this.highestAcceptedSequence = sealed.sequence;
		if (this.pending) this.status.coalesced += 1;
		else this.pendingSinceMs = this.scheduler.now();
		this.pending = {
			input: sealed,
			immediate: options.immediate === true,
			retryCount: 0,
		};
		this.retryNotBeforeMs = 0;
		this.status.pendingDepth = 1;
		if (this.active) return;
		this.schedulePending();
	}

	async drain(): Promise<void> {
		this.clearTimer();
		while (this.active || this.pending) {
			if (!this.active && this.pending) this.startPending();
			const active = this.active;
			if (active) await active;
		}
	}

	disable(code: string): void {
		this.permanentlyDisabled = true;
		this.clearTimer();
		this.pending = null;
		this.status.enabled = false;
		this.status.pendingDepth = 0;
		this.status.phase = 'disabled';
		this.status.lastErrorCode = code;
	}

	destroy(): void {
		this.disable('PERSISTENCE_DESTROYED');
	}

	private schedulePending(): void {
		if (!this.pending || this.active || !this.isEnabled()) return;
		this.clearTimer();
		const elapsed = Math.max(0, this.scheduler.now() - this.pendingSinceMs);
		const normalDelayMs = this.pending.immediate
			? 0
			: Math.max(0, Math.min(this.debounceMs, this.maxDelayMs - elapsed));
		const delayMs = Math.max(normalDelayMs, this.retryNotBeforeMs - this.scheduler.now());
		this.status.phase = this.pending.retryCount > 0 ? 'retrying' : 'scheduled';
		if (delayMs === 0) {
			this.startPending();
			return;
		}
		this.timer = this.scheduler.setTimeout(() => {
			this.timer = null;
			this.startPending();
		}, delayMs);
	}

	private startPending(): void {
		if (!this.pending || this.active || !this.isEnabled()) return;
		this.clearTimer();
		const job = this.pending;
		this.pending = null;
		this.retryNotBeforeMs = 0;
		this.status.pendingDepth = 0;
		this.active = this.runJob(job).finally(() => {
			this.active = null;
			if (this.pending) this.schedulePending();
			else if (this.isEnabled() && this.status.phase !== 'retrying') this.status.phase = 'idle';
		});
	}

	private async runJob(job: PendingPersistenceInput): Promise<void> {
		const startedAt = enginePerfNow();
		this.status.phase = 'running';
		this.status.attempted += 1;
		try {
			const sources = projectIndexDataToV8Sources(job.input.indexData, job.input.sourceStats, job.input.nativeSources);
			if (job.input.coherenceBasis === 'verified-full-scan'
				&& sources.some(source => source.mtimeMs <= 0 || source.sizeBytes <= 0)) {
				throw new IndexV8CodecError('Verified full-scan source metadata is incomplete');
			}
			const snapshot = await buildIndexV8Snapshot({
				committedAt: job.input.committedAt,
				lastFullScanAt: job.input.lastFullScanAt,
				coherenceBasis: job.input.coherenceBasis,
				indexSemanticsSignature: job.input.indexSemanticsSignature,
				sources,
				canonicalInstanceKeys: getIndexV8CanonicalInstanceKeys(job.input.indexData),
			});
			await assertIndexV8Parity(
				job.input.indexData,
				snapshot,
				Date.parse(job.input.committedAt),
				job.input.sourceStats,
				job.input.nativeSources,
			);
			const result = await this.store.commit(snapshot);
			this.lastCommittedSequence = job.input.sequence;
			this.status.succeeded += 1;
			this.status.lastSuccessfulSnapshotId = result.snapshotId;
			this.status.coherenceBasis = job.input.coherenceBasis;
			this.status.lastErrorCode = undefined;
			enginePerfLog(
				'index.v8.persistence',
				`sequence=${job.input.sequence}`,
				`status=${result.status}`,
				`snapshotId=${result.snapshotId}`,
				`shardsWritten=${result.shardsWritten}`,
				`shardsReused=${result.shardsReused}`,
				`bytesWritten=${result.bytesWritten}`,
				`totalMs=${Math.round(enginePerfNow() - startedAt)}`,
			);
		} catch (error) {
			this.status.failed += 1;
			const code = getPersistenceErrorCode(error);
			this.status.lastErrorCode = code;
			enginePerfLog(
				'index.v8.persistence',
				`sequence=${job.input.sequence}`,
				'status=failed',
				`code=${code}`,
				`totalMs=${Math.round(enginePerfNow() - startedAt)}`,
			);
			if (mustDisablePersistence(error)) {
				this.disable(code);
				return;
			}
			if (job.retryCount === 0 && isRetryablePersistenceError(error) && !this.hasNewerPending(job.input.sequence)) {
				this.pending = { ...job, immediate: false, retryCount: 1 };
				this.pendingSinceMs = this.scheduler.now();
				this.retryNotBeforeMs = this.scheduler.now() + this.retryDelayMs;
				this.status.pendingDepth = 1;
				this.status.phase = 'retrying';
			}
		}
	}

	private hasNewerPending(sequence: number): boolean {
		return (this.pending?.input.sequence ?? 0) > sequence;
	}

	private isEnabled(): boolean {
		return !this.permanentlyDisabled;
	}

	private clearTimer(): void {
		if (this.timer === null) return;
		this.scheduler.clearTimeout(this.timer);
		this.timer = null;
	}
}

export function sealIndexData(data: IndexData): IndexData {
	return {
		...data,
		tasks: Object.fromEntries(Object.entries(data.tasks).map(([key, task]) => [key, cloneTask(task)])),
		...(data.taskInstances ? {
			taskInstances: Object.fromEntries(Object.entries(data.taskInstances).map(([key, task]) => [key, {
				...cloneTask(task),
				instanceKey: task.instanceKey,
			}])),
		} : {}),
	};
}

export function sealIndexV8PersistenceInput(input: IndexV8PersistenceInput): IndexV8PersistenceInput {
	return {
		...input,
		indexData: sealIndexData(input.indexData),
		sourceStats: new Map(Array.from(input.sourceStats, ([path, stat]) => [path, { ...stat }])),
		...(input.nativeSources ? { nativeSources: new Map(input.nativeSources) } : {}),
		...(input.incrementalParityProjection ? {
			incrementalParityProjection: structuredClone(input.incrementalParityProjection),
		} : {}),
	};
}

function cloneTask<T extends IndexData['tasks'][string]>(task: T): T {
	return {
		...task,
		fieldValues: { ...task.fieldValues },
		tags: [...task.tags],
		primary: { ...task.primary },
		...(task.plainCheckboxProgress ? {
			plainCheckboxProgress: { ...task.plainCheckboxProgress },
		} : {}),
		...(task.legacyPlainCheckboxProgress ? {
			legacyPlainCheckboxProgress: { ...task.legacyPlainCheckboxProgress },
		} : {}),
	};
}

function mustDisablePersistence(error: unknown): boolean {
	return error instanceof IndexV8CodecError
		|| (error instanceof IndexV8StorageError
			&& (error.code === 'INVALID_SNAPSHOT' || error.code === 'CONTENT_ADDRESS_CONFLICT'))
		|| (error instanceof IndexV8ParityError && error.code === 'PARITY_NORMALIZATION_COLLISION');
}

function isRetryablePersistenceError(error: unknown): boolean {
	if (error instanceof IndexV8ParityError || error instanceof IndexV8CodecError) return false;
	if (error instanceof IndexV8StorageError) {
		return error.code === 'SHARD_POSTFLIGHT_FAILED'
			|| error.code === 'MANIFEST_POSTFLIGHT_FAILED'
			|| error.code === 'SNAPSHOT_POSTFLIGHT_FAILED';
	}
	return error instanceof Error && error.name === 'IndexV8TransientIoError';
}

function getPersistenceErrorCode(error: unknown): string {
	if (error instanceof IndexV8ParityError || error instanceof IndexV8StorageError) return error.code;
	if (error instanceof IndexV8CodecError) return 'CODEC_INVALID';
	return 'PERSISTENCE_IO';
}

function createDefaultScheduler(): IndexV8PersistenceScheduler {
	const win = getActiveWindow();
	return {
		now: () => Date.now(),
		setTimeout: (callback, delayMs) => win.setTimeout(callback, delayMs),
		clearTimeout: handle => win.clearTimeout(handle as ReturnType<Window['setTimeout']>),
		delay: delayMs => new Promise(resolve => win.setTimeout(resolve, delayMs)),
	};
}
