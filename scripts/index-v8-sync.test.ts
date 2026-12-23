import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TFile, type App } from 'obsidian';
import type { IndexData } from '../src/types/fields';
import { DEFAULT_SETTINGS } from '../src/types/settings';
import { OperonIndexer } from '../src/indexer/indexer';
import { getNativePropertyIndex } from '../src/indexer/native-property-index';
import { buildIndexV8SemanticsSignature } from '../src/indexer/persistence/index-v8-semantics';
import { buildWorkflowStatusSemanticsSignature } from '../src/core/workflow-status-semantics';
import { startIndexV8CleanupMaintenance } from '../src/indexer/persistence/index-v8-maintenance-scheduler';
import { setOperonEnginePerfDebug } from '../src/core/engine-perf';
import {
	buildIndexV8Manifest,
	buildIndexV8Snapshot,
	decodeIndexV8Manifest,
	differsOnlyInSourceStats,
	encodeIndexV8Shard,
	stableCompactStringify,
	getIndexV8CanonicalInstanceKeys,
	projectIndexDataToV8Sources,
	validateIndexV8Snapshot,
	type IndexV8SourceStat,
} from '../src/indexer/persistence/index-v8-codec';
import { getIndexV8ShardId } from '../src/indexer/persistence/index-v8-partition';
import {
	IndexV8StorageError,
	IndexV8Store,
} from '../src/indexer/persistence/index-v8-store';
import { IndexV8PersistenceCoordinator } from '../src/indexer/persistence/index-v8-persistence-coordinator';
import { buildOperonStoragePaths } from '../src/storage/operon-storage-paths';
import { createSyntheticIndexData } from './index-v8-fixtures';
import { IndexV8MemoryAdapter } from './index-v8-memory-adapter';

const BASE_TIME = '2026-01-02T03:04:05.000Z';
const DEVICE_A_TIME = '2026-01-02T03:05:05.000Z';
const DEVICE_B_TIME = '2026-01-02T03:06:05.000Z';
const SEMANTICS = 'sync-test-v1';
const paths = buildOperonStoragePaths('.obsidian', 'operon-sync-test').runtime.indexV8;
let assertions = 0;

function check(condition: unknown, message?: string): asserts condition {
	assert.ok(condition, message);
	assertions++;
}

function equal(actual: unknown, expected: unknown, message?: string): void {
	if (message === undefined) assert.equal(actual, expected);
	else assert.equal(actual, expected, message);
	assertions++;
}

function deepEqual(actual: unknown, expected: unknown, message?: string): void {
	if (message === undefined) assert.deepEqual(actual, expected);
	else assert.deepEqual(actual, expected, message);
	assertions++;
}

async function rejectsBaseChange(action: () => Promise<unknown>): Promise<void> {
	await assert.rejects(action, error => (
		error instanceof IndexV8StorageError && error.code === 'BASE_SNAPSHOT_CHANGED'
	));
	assertions++;
}

function sourceStats(data: Readonly<IndexData>): Map<string, IndexV8SourceStat> {
	return new Map(Object.values(data.taskInstances ?? {}).map(instance => [instance.primary.filePath, {
		mtimeMs: Date.parse(BASE_TIME),
		sizeBytes: Math.max(1, instance.primary.filePath.length * 32),
	}]));
}

async function snapshot(data: Readonly<IndexData>, committedAt: string) {
	return await buildIndexV8Snapshot({
		committedAt,
		lastFullScanAt: BASE_TIME,
		coherenceBasis: 'verified-full-scan',
		indexSemanticsSignature: SEMANTICS,
		sources: projectIndexDataToV8Sources(data, sourceStats(data)),
		canonicalInstanceKeys: getIndexV8CanonicalInstanceKeys(data),
	});
}

function mutateSource(data: IndexData, path: string, marker: string): void {
	for (const instance of Object.values(data.taskInstances ?? {})) {
		if (instance.primary.filePath !== path) continue;
		instance.description += marker;
		const canonical = data.tasks[instance.operonId];
		if (canonical) canonical.description = instance.description;
	}
}

function changedShardPayloads(
	base: Awaited<ReturnType<typeof snapshot>>,
	candidate: Awaited<ReturnType<typeof snapshot>>,
): Map<string, string> {
	const changed = new Map<string, string>();
	for (let index = 0; index < candidate.manifest.shards.length; index++) {
		const descriptor = candidate.manifest.shards[index];
		if (descriptor.sha256 === base.manifest.shards[index].sha256) continue;
		changed.set(descriptor.shardId, candidate.shardPayloads.get(descriptor.shardId)!);
	}
	return changed;
}

function findSourcePair(data: Readonly<IndexData>, sameShard: boolean): [string, string] {
	const paths = [...new Set(Object.values(data.taskInstances ?? {}).map(instance => instance.primary.filePath))];
	for (let left = 0; left < paths.length; left++) {
		for (let right = left + 1; right < paths.length; right++) {
			if ((getIndexV8ShardId(paths[left]) === getIndexV8ShardId(paths[right])) === sameShard) {
				return [paths[left], paths[right]];
			}
		}
	}
	throw new Error(`Synthetic fixture lacks a ${sameShard ? 'same' : 'cross'}-shard source pair`);
}

async function testTwoDevicesConvergeThroughCanonicalCas(sameShard: boolean): Promise<void> {
	const original = createSyntheticIndexData(1_024);
	const [deviceAPath, deviceBPath] = findSourcePair(original, sameShard);
	const base = await snapshot(structuredClone(original), BASE_TIME);
	const deviceAData = structuredClone(original);
	const deviceBData = structuredClone(original);
	mutateSource(deviceAData, deviceAPath, ' device-a');
	mutateSource(deviceBData, deviceBPath, ' device-b');
	const deviceA = await snapshot(deviceAData, DEVICE_A_TIME);
	const deviceB = await snapshot(deviceBData, DEVICE_B_TIME);
	const adapter = new IndexV8MemoryAdapter();
	const firstStore = new IndexV8Store(adapter.asDataAdapter(), paths);
	const secondStore = new IndexV8Store(adapter.asDataAdapter(), paths);
	await firstStore.commit({ ...base, expectedBaseMissing: true });
	const winner = await firstStore.commit({
		...deviceA,
		expectedBaseSnapshotId: base.manifest.snapshotId,
		expectedBaseManifestPayload: base.manifestPayload,
	});
	equal(winner.snapshotId, deviceA.manifest.snapshotId);
	await rejectsBaseChange(() => secondStore.commit({
		...deviceB,
		expectedBaseSnapshotId: base.manifest.snapshotId,
		expectedBaseManifestPayload: base.manifestPayload,
	}));
	const loaded = await secondStore.load();
	check(loaded.status === 'loaded');
	if (loaded.status === 'loaded') equal(loaded.manifest.snapshotId, deviceA.manifest.snapshotId);
}

async function testManifestActivationRacePreservesRemoteWinner(): Promise<void> {
	const data = createSyntheticIndexData(256);
	const base = await snapshot(structuredClone(data), BASE_TIME);
	const localData = structuredClone(data);
	const remoteData = structuredClone(data);
	const [localPath, remotePath] = findSourcePair(data, false);
	mutateSource(localData, localPath, ' local');
	mutateSource(remoteData, remotePath, ' remote');
	const local = await snapshot(localData, DEVICE_A_TIME);
	const remote = await snapshot(remoteData, DEVICE_B_TIME);
	const adapter = new IndexV8MemoryAdapter();
	const store = new IndexV8Store(adapter.asDataAdapter(), paths);
	await store.commit({ ...base, expectedBaseMissing: true });
	let raced = false;
	adapter.beforeProcess = path => {
		if (raced || path !== paths.manifestPath) return;
		raced = true;
		for (const descriptor of remote.manifest.shards) {
			adapter.setFile(
				`${paths.shardsPath}/${descriptor.shardId}-${descriptor.sha256}.json`,
				remote.shardPayloads.get(descriptor.shardId)!,
			);
		}
		adapter.setFile(paths.manifestPath, remote.manifestPayload);
	};
	await rejectsBaseChange(() => store.commit({
		...local,
		expectedBaseSnapshotId: base.manifest.snapshotId,
		expectedBaseManifestPayload: base.manifestPayload,
	}));
	adapter.beforeProcess = null;
	equal(adapter.files.get(paths.manifestPath), remote.manifestPayload);
	const loaded = await store.load();
	check(loaded.status === 'loaded');
	if (loaded.status === 'loaded') equal(loaded.manifest.snapshotId, remote.manifest.snapshotId);
}

async function testIncompleteSnapshotProgression(): Promise<void> {
	const built = await snapshot(createSyntheticIndexData(128), BASE_TIME);
	const adapter = new IndexV8MemoryAdapter();
	adapter.folders.add(paths.rootPath);
	adapter.folders.add(paths.shardsPath);
	adapter.setFile(paths.manifestPath, built.manifestPayload);
	const install = (count: number): void => {
		for (const descriptor of built.manifest.shards.slice(0, count)) {
			adapter.setFile(
				`${paths.shardsPath}/${descriptor.shardId}-${descriptor.sha256}.json`,
				built.shardPayloads.get(descriptor.shardId)!,
			);
		}
	};
	const store = new IndexV8Store(adapter.asDataAdapter(), paths);
	install(1);
	const one = await store.load();
	check(one.status === 'incomplete');
	if (one.status === 'incomplete') equal(one.missingShardIds.length, 31);
	install(31);
	const thirtyOne = await store.load();
	check(thirtyOne.status === 'incomplete');
	if (thirtyOne.status === 'incomplete') equal(thirtyOne.missingShardIds.length, 1);
	install(32);
	const complete = await store.load();
	check(complete.status === 'loaded');
	if (complete.status === 'loaded') equal(complete.manifest.snapshotId, built.manifest.snapshotId);
}

async function testConflictCopyNeverBecomesAuthority(): Promise<void> {
	const canonical = await snapshot(createSyntheticIndexData(64), BASE_TIME);
	const conflict = await snapshot(createSyntheticIndexData(65), DEVICE_B_TIME);
	const adapter = new IndexV8MemoryAdapter();
	const store = new IndexV8Store(adapter.asDataAdapter(), paths);
	await store.commit({ ...canonical, expectedBaseMissing: true });
	adapter.setFile(`${paths.rootPath}/manifest (conflict copy).json`, conflict.manifestPayload);
	const loaded = await store.load();
	check(loaded.status === 'loaded');
	if (loaded.status === 'loaded') equal(loaded.manifest.snapshotId, canonical.manifest.snapshotId);
	equal(adapter.files.get(paths.manifestPath), canonical.manifestPayload);
}

async function testTelemetryDoesNotExposeTaskContent(): Promise<void> {
	const data = createSyntheticIndexData(32);
	const first = Object.values(data.taskInstances ?? {})[0];
	check(first);
	first.description = 'SYNC-SECRET-DESCRIPTION';
	const built = await snapshot(data, BASE_TIME);
	const adapter = new IndexV8MemoryAdapter();
	const store = new IndexV8Store(adapter.asDataAdapter(), paths);
	const lines: string[] = [];
	const originalDebug = console.debug;
	console.debug = (...args: unknown[]) => { lines.push(args.join(' ')); };
	try {
		setOperonEnginePerfDebug(true);
		await store.commit({ ...built, expectedBaseMissing: true });
	} finally {
		setOperonEnginePerfDebug(false);
		console.debug = originalDebug;
	}
	check(lines.some(line => line.includes('index.v8.storage.commit')));
	check(lines.every(line => !line.includes(first.operonId)));
	check(lines.every(line => !line.includes(first.description)));
	check(lines.every(line => !line.includes(first.primary.filePath)));
}

async function testMetadataInventoryAndCleanupSafety(): Promise<void> {
	const now = Date.now();
	const day = 24 * 60 * 60 * 1_000;
	const active = await snapshot(createSyntheticIndexData(96), BASE_TIME);
	const alternate = await snapshot(createSyntheticIndexData(97), DEVICE_B_TIME);
	const adapter = new IndexV8MemoryAdapter();
	const store = new IndexV8Store(adapter.asDataAdapter(), paths);
	await store.commit({ ...active, expectedBaseMissing: true });
	const protectedDescriptor = alternate.manifest.shards.find(descriptor => (
		!active.manifest.shards.some(activeDescriptor => activeDescriptor.sha256 === descriptor.sha256)
	));
	check(protectedDescriptor);
	const protectedName = `${protectedDescriptor.shardId}-${protectedDescriptor.sha256}.json`;
	adapter.setFile(
		`${paths.shardsPath}/${protectedName}`,
		alternate.shardPayloads.get(protectedDescriptor.shardId)!,
		now - 40 * day,
	);
	adapter.setFile(`${paths.rootPath}/manifest (conflict copy).json`, alternate.manifestPayload, now);
	const oldOrphanName = `00-${'a'.repeat(64)}.json`;
	const youngOrphanName = `01-${'b'.repeat(64)}.json`;
	const oldTempName = `manifest.json.tmp-${now - 25 * 60 * 60 * 1_000}-abcdef`;
	const rootShardTempName = `00-${'c'.repeat(64)}.json.tmp-${now - 25 * 60 * 60 * 1_000}-abcdef`;
	const shardManifestTempName = `manifest.json.tmp-${now - 25 * 60 * 60 * 1_000}-ghijkl`;
	adapter.setFile(`${paths.shardsPath}/${oldOrphanName}`, '{}', now - 31 * day);
	adapter.setFile(`${paths.shardsPath}/${youngOrphanName}`, '{}', now - 29 * day);
	adapter.setFile(`${paths.rootPath}/${oldTempName}`, 'temporary', now - 25 * 60 * 60 * 1_000);
	adapter.setFile(`${paths.rootPath}/${rootShardTempName}`, 'wrong-directory', now - 25 * 60 * 60 * 1_000);
	adapter.setFile(`${paths.shardsPath}/${shardManifestTempName}`, 'wrong-directory', now - 25 * 60 * 60 * 1_000);
	adapter.setFile(`${paths.rootPath}/manifest.json.tmp-user-copy`, 'foreign', now - 40 * day);
	adapter.setFile(`${paths.rootPath}/manifest-notes.json`, 'foreign', now - 40 * day);
	const operationStart = adapter.operations.length;
	const inspection = await store.inspect();
	const inventoryOperations = adapter.operations.slice(operationStart);
	equal(inspection.manifestStatus, 'loaded');
	check(!inspection.protectedShardNames.includes(protectedName));
	equal(inspection.entries.find(entry => entry.name === oldOrphanName)?.kind, 'orphan-shard');
	equal(inspection.entries.find(entry => entry.name === oldTempName)?.kind, 'owned-temp');
	equal(inspection.entries.find(entry => entry.path.endsWith(rootShardTempName))?.kind, 'foreign');
	equal(inspection.entries.find(entry => entry.path.endsWith(shardManifestTempName))?.kind, 'foreign');
	equal(inspection.entries.find(entry => entry.name === 'manifest.json.tmp-user-copy')?.kind, 'foreign');
	equal(inspection.entries.find(entry => entry.name === 'manifest-notes.json')?.kind, 'foreign');
	check(inventoryOperations.every(operation => !operation.startsWith('readBinary:')), 'inventory must not read shard payloads');
	check(inventoryOperations.every(operation => (
		!operation.startsWith(`read:${paths.shardsPath}/`)
	)), 'inventory must remain metadata-only for shards');

	const plan = await store.planCleanup({ nowMs: now });
	equal(plan.suppressedReasons.length, 0);
	equal(plan.candidates.length, 1);
	equal(plan.candidates[0].kind, 'alternate-manifest');
	const result = await store.applyCleanup(plan);
	equal(result.status, 'applied');
	equal(result.deletedCount, 1);
	equal(result.backlogRemaining, true);
	const orphanPlan = await store.planCleanup({ nowMs: now });
	check(orphanPlan.candidates.some(candidate => candidate.name === oldOrphanName));
	check(orphanPlan.candidates.some(candidate => candidate.name === oldTempName));
	check(orphanPlan.candidates.some(candidate => candidate.name === youngOrphanName));
	check(orphanPlan.candidates.some(candidate => candidate.name === protectedName));
	const orphanResult = await store.applyCleanup(orphanPlan);
	equal(orphanResult.status, 'applied');
	equal(orphanResult.deletedCount, 4);
	check(!adapter.files.has(`${paths.shardsPath}/${youngOrphanName}`));
	check(!adapter.files.has(`${paths.shardsPath}/${protectedName}`));
	check(adapter.files.has(`${paths.rootPath}/manifest.json.tmp-user-copy`));
	check(adapter.files.has(`${paths.rootPath}/manifest-notes.json`));
	check(adapter.files.has(`${paths.rootPath}/${rootShardTempName}`));
	check(adapter.files.has(`${paths.shardsPath}/${shardManifestTempName}`));
}

async function testCleanupPlanSealingAndBudgets(): Promise<void> {
	const now = Date.now();
	const active = await snapshot(createSyntheticIndexData(80), BASE_TIME);
	const remote = await snapshot(createSyntheticIndexData(81), DEVICE_B_TIME);
	const adapter = new IndexV8MemoryAdapter();
	const store = new IndexV8Store(adapter.asDataAdapter(), paths);
	await store.commit({ ...active, expectedBaseMissing: true });
	for (let index = 0; index < 40; index++) {
		const shardId = (index % 32).toString(16).padStart(2, '0');
		adapter.setFile(
			`${paths.shardsPath}/${shardId}-${index.toString(16).padStart(64, '0')}.json`,
			'x'.repeat(1_000_000),
			now - 40 * 24 * 60 * 60 * 1_000 - index,
		);
	}
	const bounded = await store.planCleanup({ nowMs: now });
	check(bounded.candidates.length <= 32);
	check(bounded.candidates.reduce((total, candidate) => total + candidate.sizeBytes, 0) <= 16_000_000);
	const sealedCandidateNames = bounded.candidates.map(candidate => candidate.name);
	bounded.candidates.push({
		name: `00-${'f'.repeat(64)}.json`,
		kind: 'orphan-shard',
		path: `${paths.shardsPath}/00-${'f'.repeat(64)}.json`,
		sizeBytes: 1,
		mtimeMs: 0,
	});
	for (const descriptor of remote.manifest.shards) {
		adapter.setFile(
			`${paths.shardsPath}/${descriptor.shardId}-${descriptor.sha256}.json`,
			remote.shardPayloads.get(descriptor.shardId)!,
		);
	}
	adapter.setFile(paths.manifestPath, remote.manifestPayload);
	const stale = await store.applyCleanup(bounded);
	equal(stale.status, 'stale');
	equal(stale.deletedCount, 0);
	check(sealedCandidateNames.every(name => adapter.files.has(`${paths.shardsPath}/${name}`)));

	const oversizedAdapter = new IndexV8MemoryAdapter();
	const oversizedStore = new IndexV8Store(oversizedAdapter.asDataAdapter(), paths);
	await oversizedStore.commit({ ...active, expectedBaseMissing: true });
	oversizedAdapter.setFile(`${paths.rootPath}/manifest (conflict oversized).json`, 'x'.repeat(16_000_001), 0);
	const progressName = `00-${'c'.repeat(64)}.json`;
	oversizedAdapter.setFile(`${paths.shardsPath}/${progressName}`, '{}', 0);
	const oversizedPlan = await oversizedStore.planCleanup({ nowMs: now });
	equal(oversizedPlan.candidates.length, 1);
	equal(oversizedPlan.candidates[0].name, 'manifest (conflict oversized).json');
	equal(oversizedPlan.hasMoreCandidates, true);
	equal((await oversizedStore.applyCleanup(oversizedPlan)).status, 'applied');
	const postOversizedPlan = await oversizedStore.planCleanup({ nowMs: now });
	equal(postOversizedPlan.candidates[0]?.name, progressName, 'oversized alternate removal must advance to owned files');
}

async function testCleanupSuppressionAndPartialStop(): Promise<void> {
	const now = Date.now();
	const active = await snapshot(createSyntheticIndexData(72), BASE_TIME);
	const remote = await snapshot(createSyntheticIndexData(73), DEVICE_B_TIME);
	const suppressedAdapter = new IndexV8MemoryAdapter();
	const suppressedStore = new IndexV8Store(suppressedAdapter.asDataAdapter(), paths);
	await suppressedStore.commit({ ...active, expectedBaseMissing: true });
	suppressedAdapter.setFile(`${paths.shardsPath}/00-${'d'.repeat(64)}.json`, '{}', 0);
	suppressedAdapter.setFile(`${paths.rootPath}/manifest (conflict invalid).json`, '{invalid', 0);
	const suppressedPlan = await suppressedStore.planCleanup({ nowMs: now });
	equal(suppressedPlan.suppressedReasons.length, 0);
	equal(suppressedPlan.candidates.length, 1);
	equal(suppressedPlan.candidates[0].kind, 'alternate-manifest');
	const suppressedResult = await suppressedStore.applyCleanup(suppressedPlan);
	equal(suppressedResult.status, 'applied');
	check(suppressedAdapter.files.has(`${paths.shardsPath}/00-${'d'.repeat(64)}.json`));

	const partialAdapter = new IndexV8MemoryAdapter();
	const partialStore = new IndexV8Store(partialAdapter.asDataAdapter(), paths);
	await partialStore.commit({ ...active, expectedBaseMissing: true });
	const activeShardNames = new Set(active.manifest.shards.map(descriptor => descriptor.path.slice('shards/'.length)));
	const remoteOnlyDescriptor = remote.manifest.shards.find(descriptor => !activeShardNames.has(descriptor.path.slice('shards/'.length)));
	check(remoteOnlyDescriptor);
	const remoteOnlyPath = `${paths.rootPath}/${remoteOnlyDescriptor.path}`;
	partialAdapter.setFile(remoteOnlyPath, remote.shardPayloads.get(remoteOnlyDescriptor.shardId)!, 0);
	const partialPlan = await partialStore.planCleanup({ nowMs: now });
	equal(partialPlan.candidates.length, 1);
	let manifestChanged = false;
	partialAdapter.failOperation = (operation, path) => {
		if (!manifestChanged && operation === 'remove' && path.includes('.cleanup-')) {
			manifestChanged = true;
			partialAdapter.setFile(paths.manifestPath, remote.manifestPayload);
		}
		return false;
	};
	const partialResult = await partialStore.applyCleanup(partialPlan);
	partialAdapter.failOperation = null;
	equal(partialResult.status, 'stale');
	equal(partialResult.deletedCount, 0);
	equal(partialResult.skippedCount, 1);
	check(partialAdapter.files.has(remoteOnlyPath), 'a shard activated during removal must be restored');

	const backupRaceAdapter = new IndexV8MemoryAdapter();
	const backupRaceStore = new IndexV8Store(backupRaceAdapter.asDataAdapter(), paths);
	await backupRaceStore.commit({ ...active, expectedBaseMissing: true });
	backupRaceAdapter.setFile(remoteOnlyPath, remote.shardPayloads.get(remoteOnlyDescriptor.shardId)!, 0);
	const backupRacePlan = await backupRaceStore.planCleanup({ nowMs: now });
	let changedDuringBackupDelete = false;
	backupRaceAdapter.failOperation = (operation, path) => {
		if (!changedDuringBackupDelete && operation === 'remove' && path.includes('.json.tmp-')) {
			changedDuringBackupDelete = true;
			backupRaceAdapter.setFile(paths.manifestPath, remote.manifestPayload);
		}
		return false;
	};
	const backupRaceResult = await backupRaceStore.applyCleanup(backupRacePlan);
	backupRaceAdapter.failOperation = null;
	equal(backupRaceResult.status, 'stale');
	equal(backupRaceResult.deletedCount, 0);
	check(backupRaceAdapter.files.has(remoteOnlyPath), 'a shard activated during backup deletion must be restored from memory');

	const unloadRaceAdapter = new IndexV8MemoryAdapter();
	const unloadRaceStore = new IndexV8Store(unloadRaceAdapter.asDataAdapter(), paths);
	await unloadRaceStore.commit({ ...active, expectedBaseMissing: true });
	const unloadRaceName = `00-${'6'.repeat(64)}.json`;
	const unloadRacePath = `${paths.shardsPath}/${unloadRaceName}`;
	unloadRaceAdapter.setFile(unloadRacePath, '{}', 0);
	const unloadRacePlan = await unloadRaceStore.planCleanup({ nowMs: now });
	let cleanupActive = true;
	unloadRaceAdapter.afterRead = path => {
		if (path === paths.manifestPath) cleanupActive = false;
	};
	const unloadRaceResult = await unloadRaceStore.applyCleanup(unloadRacePlan, () => cleanupActive);
	unloadRaceAdapter.afterRead = null;
	equal(unloadRaceResult.status, 'stale');
	check(unloadRaceAdapter.files.has(unloadRacePath), 'unload during authority validation must prevent a new claim');

	const preRemoveRaceAdapter = new IndexV8MemoryAdapter();
	const preRemoveRaceStore = new IndexV8Store(preRemoveRaceAdapter.asDataAdapter(), paths);
	await preRemoveRaceStore.commit({ ...active, expectedBaseMissing: true });
	const raceName = `00-${'9'.repeat(64)}.json`;
	const racePath = `${paths.shardsPath}/${raceName}`;
	preRemoveRaceAdapter.setFile(racePath, '{}', 0);
	const racePlan = await preRemoveRaceStore.planCleanup({ nowMs: now });
	let changedBeforeRemove = false;
	preRemoveRaceAdapter.failOperation = (operation, path) => {
		if (!changedBeforeRemove && operation === 'stat' && path === racePath) {
			changedBeforeRemove = true;
			preRemoveRaceAdapter.setFile(paths.manifestPath, remote.manifestPayload);
		}
		return false;
	};
	const raceResult = await preRemoveRaceStore.applyCleanup(racePlan);
	preRemoveRaceAdapter.failOperation = null;
	equal(raceResult.status, 'stale');
	equal(raceResult.deletedCount, 0);
	check(preRemoveRaceAdapter.files.has(racePath), 'a shard activated during validation must not be removed');

	const validationFailureAdapter = new IndexV8MemoryAdapter();
	const validationFailureStore = new IndexV8Store(validationFailureAdapter.asDataAdapter(), paths);
	await validationFailureStore.commit({ ...active, expectedBaseMissing: true });
	const failureNames = ['7', '8'].map(suffix => `00-${suffix.repeat(64)}.json`);
	for (const name of failureNames) validationFailureAdapter.setFile(`${paths.shardsPath}/${name}`, '{}', 0);
	const validationFailurePlan = await validationFailureStore.planCleanup({ nowMs: now });
	validationFailureAdapter.failOperation = (operation, path) => (
		operation === 'stat' && path.endsWith(failureNames[1])
	);
	const validationFailureResult = await validationFailureStore.applyCleanup(validationFailurePlan);
	validationFailureAdapter.failOperation = null;
	equal(validationFailureResult.status, 'partial');
	equal(validationFailureResult.deletedCount, 1);
	equal(validationFailureResult.skippedCount, 1);
	check(validationFailureResult.errorCodes.includes('CLEANUP_IO_FAILED'));
}

async function testReusedShardFingerprintCache(): Promise<void> {
	const original = createSyntheticIndexData(512);
	const [changedPath] = findSourcePair(original, false);
	const base = await snapshot(structuredClone(original), BASE_TIME);
	const firstData = structuredClone(original);
	mutateSource(firstData, changedPath, ' first');
	const first = await snapshot(firstData, DEVICE_A_TIME);
	const adapter = new IndexV8MemoryAdapter();
	const store = new IndexV8Store(adapter.asDataAdapter(), paths);
	await store.commit({ ...base, expectedBaseMissing: true });
	const operationStart = adapter.operations.length;
	await store.commitIncremental({
		expectedBaseSnapshotId: base.manifest.snapshotId,
		expectedBaseManifestPayload: base.manifestPayload,
		manifestPayload: first.manifestPayload,
		changedShardPayloads: changedShardPayloads(base, first),
	});
	const normalReuseOperations = adapter.operations.slice(operationStart);
	const firstChanged = first.manifest.shards.find(shard => shard.shardId === getIndexV8ShardId(changedPath))!;
	deepEqual(normalReuseOperations.filter(op => op.startsWith('readBinary:')), ['readBinary:' + paths.rootPath + '/' + firstChanged.path]);

	const secondData = structuredClone(firstData);
	mutateSource(secondData, changedPath, ' second');
	const second = await snapshot(secondData, DEVICE_B_TIME);
	const secondChanges = changedShardPayloads(first, second);
	const reused = first.manifest.shards.find(descriptor => !secondChanges.has(descriptor.shardId));
	check(reused);
	const reusedPath = `${paths.shardsPath}/${reused.shardId}-${reused.sha256}.json`;
	const payload = adapter.files.get(reusedPath);
	check(payload);
	const corrupted = `${payload.slice(0, -1)}${payload.endsWith('}') ? ']' : '}'}`;
	equal(corrupted.length, payload.length);
	adapter.setFile(reusedPath, corrupted, (adapter.mtimes.get(reusedPath) ?? 0) + 1);
	const fingerprintOperationStart = adapter.operations.length;
	await rejectsBaseChange(() => store.commitIncremental({
		expectedBaseSnapshotId: first.manifest.snapshotId,
		expectedBaseManifestPayload: first.manifestPayload,
		manifestPayload: second.manifestPayload,
		changedShardPayloads: secondChanges,
	}));
	check(adapter.operations.slice(fingerprintOperationStart).some(operation => operation === `readBinary:${reusedPath}`));
	equal(adapter.files.get(paths.manifestPath), first.manifestPayload);
}

function syncDevice(adapter: IndexV8MemoryAdapter) {
	const file = new (TFile as unknown as new (path: string) => TFile)('Weekly/Week.md');
	const note = { text: '---\noperonId: week051\n---\n' };
	file.stat = { ctime: 1_700_000_000_000, mtime: 1_700_000_000_000, size: note.text.length };
	const counts = { scans: 0, reads: 0, waits: 0 };
	const app = {
		vault: {
			getMarkdownFiles: () => { counts.scans++; return [file]; },
			getAbstractFileByPath: (path: string) => path === file.path ? file : null,
			read: async () => { counts.reads++; return note.text; },
		},
		metadataCache: { getFileCache: () => null },
	} as unknown as App;
	getNativePropertyIndex(app).configure(DEFAULT_SETTINGS);
	const store = new IndexV8Store(adapter.asDataAdapter(), paths);
	const writer = new IndexV8PersistenceCoordinator(store);
	let now = Date.now();
	const marker = { status: 'missing', writes: 0 };
	const storage = {
		getSettings: () => DEFAULT_SETTINGS,
		inspectIndexV8RecoveryRequired: async () => marker.status,
		markIndexV8RecoveryRequired: async () => { marker.status = 'required'; marker.writes++; },
		clearIndexV8RecoveryRequired: async () => { marker.status = 'missing'; },
	};
	const timers = new Map<number, () => Promise<void>>();
	const indexer = new OperonIndexer(app, storage as never, writer, store, {
		now: () => now,
		delay: async ms => { now += ms; counts.waits++; },
		schedule(ms: number, callback: () => Promise<void>) {
			const due = now + ms;
			timers.set(due, callback);
			return () => { timers.delete(due); };
		},
	});
	const advance = async (ms: number) => {
		const target = now + ms;
		while (timers.size) {
			const next = Math.min(...timers.keys());
			if (next > target) break;
			const callback = timers.get(next)!;
			timers.delete(next);
			now = next;
			await callback();
		}
		now = Math.max(now, target);
	};
	const edit = (body: string, yaml = 'operonId: week051') => {
		note.text = '---\n' + yaml + '\n---\n' + body;
		file.stat.mtime += 5_000;
		file.stat.size = note.text.length;
	};
	return { indexer, store, writer, counts, file, edit, marker, storage, timers, advance, app };
}

function indexWrites(adapter: IndexV8MemoryAdapter): string[] {
	return adapter.operations.filter(operation => /^(?:write|process|rename|remove|copy|mkdir):/.test(operation));
}

async function publishSameContent(adapter: IndexV8MemoryAdapter, committedAt: string, lastFullScanAt = committedAt) {
	const active = decodeIndexV8Manifest(adapter.files.get(paths.manifestPath)!);
	const published = await buildIndexV8Manifest({
		...active, committedAt, lastFullScanAt, descriptors: active.shards,
	});
	adapter.setFile(paths.manifestPath, published.manifestPayload);
	return published;
}

async function testEquivalentPublicationsConverge(): Promise<void> {
	const adapter = new IndexV8MemoryAdapter();
	const a = syncDevice(adapter);
	await a.indexer.fullReindex();
	equal(a.indexer.taskCount, 1);
	const b = syncDevice(adapter);
	equal((await b.indexer.loadCachedIndex()).status, 'loaded');
	adapter.operations.length = 0;
	for (let turn = 0; turn < 6; turn++) {
		const device = turn % 2 ? a : b;
		const time = new Date(Date.parse(BASE_TIME) + turn * 1_000).toISOString();
		const { manifest, manifestPayload } = await publishSameContent(adapter, time);
		await device.indexer.observeIndexV8ManifestChange();
		check(device.writer.isVerifiedBaseline(manifestPayload), 'adopt the verified external version without republishing');
		deepEqual(device.indexer.getIndexRevisionSource().durable, {
			status: 'available', snapshotId: manifest.snapshotId, committedAt: time,
		});
	}
	deepEqual(a.counts, { scans: 1, reads: 1, waits: 0 });
	deepEqual(b.counts, { scans: 0, reads: 0, waits: 0 });
	deepEqual(indexWrites(adapter), [], 'equivalent publications must not bounce between clients');

	const before = a.indexer.getIndexRevisionSource().durable;
	const generation = a.indexer.getGeneration();
	await a.indexer.fullReindex();
	equal(a.counts.scans, 2, 'the explicit rebuild must still scan');
	equal(a.indexer.getGeneration(), generation + 1);
	deepEqual(indexWrites(adapter), []);
	deepEqual(a.indexer.getIndexRevisionSource().durable, before);
	a.edit('- [ ] Edited {{operonId:: child01}}');
	await a.indexer.reindexFilePath(a.file.path);
	await a.indexer.flushPendingPersist();
	equal(a.indexer.getIndexV8RuntimePhase(), 'idle');
	const active = decodeIndexV8Manifest(adapter.files.get(paths.manifestPath)!);
	equal(active.lastFullScanAt, new Date(Date.parse(BASE_TIME) + 5_000).toISOString(),
		'the next edit must use the persisted full scan provenance');
	equal(active.totals.taskInstanceCount, 2);
	equal(a.counts.scans, 2);
	equal(a.counts.waits, 0);
	b.edit('- [ ] Edited {{operonId:: child01}}');
	adapter.operations.length = 0;
	await b.indexer.observeIndexV8ManifestChange();
	equal(b.counts.scans, 1, 'real changes must reconcile Markdown');
	equal(b.indexer.taskCount, 2);
	deepEqual(indexWrites(adapter), [], 'a matching rebase must not republish');
}

async function testRebuildVerifiesCurrentSnapshot(): Promise<void> {
	const adapter = new IndexV8MemoryAdapter();
	const { indexer, store, edit } = syncDevice(adapter);
	await indexer.fullReindex();
	const original = adapter.files.get(paths.manifestPath)!;
	const descriptor = decodeIndexV8Manifest(original).shards.find(shard => shard.sourceCount > 0)!;
	const path = paths.rootPath + '/' + descriptor.path;
	adapter.deleteFile(path);
	await indexer.fullReindex();
	equal((await store.load()).status, 'loaded', 'a rebuild still restores a missing shard');
	equal(indexer.getIndexV8RuntimePhase(), 'idle');
	equal(adapter.files.get(paths.manifestPath), original);

	// A second client wins while the unchanged rebuild is comparing its projection.
	const load = store.load.bind(store);
	const peer = syncDevice(adapter);
	equal((await peer.indexer.loadCachedIndex()).status, 'loaded');
	const body = '- [ ] Synced {{operonId:: child03}}';
	peer.edit(body);
	store.load = async () => {
		store.load = load;
		const previous = await load();
		await peer.indexer.fullReindex();
		edit(body);
		return previous;
	};
	await indexer.fullReindex();
	check(indexer.getIndexV8RuntimePhase() !== 'idle', 'an obsolete verification must trigger reconciliation');
	const winner = adapter.files.get(paths.manifestPath);
	check(winner !== original);
	await indexer.observeIndexV8ManifestChange();
	equal(adapter.files.get(paths.manifestPath), winner);
	equal(indexer.getIndexV8RuntimePhase(), 'idle');
	equal(indexer.getTask('child03')?.primary.filePath, 'Weekly/Week.md');
}

async function testEquivalentPublicationGuards(): Promise<void> {
	const adapter = new IndexV8MemoryAdapter();
	const { indexer, edit, file } = syncDevice(adapter);
	await indexer.fullReindex();
	edit('- [ ] Local {{operonId:: child04}}');
	await indexer.reindexFilePath(file.path);
	await publishSameContent(adapter, DEVICE_A_TIME);
	await indexer.observeIndexV8ManifestChange();
	equal(indexer.getIndexV8RuntimePhase(), 'idle');
	const reopened = syncDevice(adapter);
	equal((await reopened.indexer.loadCachedIndex()).status, 'loaded');
	equal(reopened.indexer.getTask('child04')?.primary.filePath, file.path);

	const invalid = await publishSameContent(adapter, BASE_TIME, DEVICE_B_TIME);
	adapter.operations.length = 0;
	await indexer.observeIndexV8ManifestChange();
	equal(indexer.getIndexV8RuntimePhase(), 'recovery-required');
	equal(adapter.files.get(paths.manifestPath), invalid.manifestPayload);
	deepEqual(indexWrites(adapter), [], 'invalid scan provenance must not be adopted or overwritten');
}

async function testBackgroundStartupScan(): Promise<void> {
	for (const scenario of ['edit', 'delete', 'settings', 'unload', 'rebuild', 'aggregate', 'rename', 'failed']) {
		const adapter = new IndexV8MemoryAdapter();
		await syncDevice(adapter).indexer.fullReindex();
		const { indexer, app, file, edit, counts } = syncDevice(adapter);
		equal((await indexer.loadCachedIndex()).status, 'loaded');
		const generation = indexer.getGeneration();
		if (scenario === 'aggregate') edit('- [ ] Sibling {{operonId:: child31}}');
		const read = app.vault.read;
		let release!: () => void;
		const paused = new Promise<void>(resolve => { release = resolve; });
		let started!: () => void;
		const reading = new Promise<void>(resolve => { started = resolve; });
		app.vault.read = async source => {
			const text = await read(source);
			app.vault.read = read;
			started();
			await paused;
			if (scenario === 'delete') throw Error('deleted during read');
			return text;
		};
		const scan = indexer.verifyStartupIndex();
		await reading;
		equal(indexer.getLiveReadAuthoritySnapshot().state, 'verified', 'optional scan leaves the verified index available');
		await indexer.awaitRamSettlement();
		if (scenario === 'edit') {
			edit('- [ ] Latest {{operonId:: child29}}');
			await indexer.reindexFilePath(file.path);
			await indexer.flushPendingPersist();
			check(indexer.getTask('child29'), 'edit committed before the scan finished');
		} else if (scenario === 'delete') {
			await indexer.handleFileDelete(file.path);
		} else if (scenario === 'rename') {
			const old = file.path;
			file.path = 'Weekly/Moved.md';
			indexer.handleFileRename(old, file.path);
			await indexer.awaitRamSettlement();
			edit('- [ ] Moved {{operonId:: child32}}');
			await indexer.forceReindexKnownFileAndResolveTaskAfterMutation(file, 'child32', {}, await read(file));
		} else if (scenario === 'failed') {
			app.vault.read = async () => { throw Error('source unavailable'); };
			await indexer.reindexFilePath(file.path);
		} else if (scenario === 'settings') {
			indexer.invalidateV8Coherence();
		} else if (scenario === 'unload') {
			indexer.stopIndexRecoveryOnUnload();
		} else if (scenario === 'aggregate') {
			check(await indexer.commitAggregateFieldPatches([{ operonId: 'week051', payload: { totalEstimate: '1200' } }]));
		} else {
			edit('- [ ] Manual {{operonId:: child30}}');
			await indexer.fullReindex();
		}
		release();
		equal(await scan, ['edit', 'delete', 'aggregate', 'rename'].includes(scenario), scenario);
		if (scenario === 'rename') {
			equal(indexer.getTask('week051')?.primary.filePath, file.path);
			equal(indexer.getTask('child32')?.description, 'Moved');
			equal(indexer.getDuplicateRegistry().conflicts.length, 0);
		} else if (scenario === 'aggregate') {
			equal(indexer.getTask('week051')?.fieldValues.totalEstimate, '1200');
			check(indexer.getTask('child31'), 'partial patches must retain newly discovered siblings');
			equal(counts.reads, 1);
		} else if (scenario === 'edit' || scenario === 'delete') {
			equal(indexer.getGeneration(), generation + 2, 'publish the merged scan once');
			const reopened = syncDevice(adapter);
			equal((await reopened.indexer.loadCachedIndex()).status, 'loaded');
			for (const view of [indexer, reopened.indexer]) {
				if (scenario === 'edit') equal(view.getTask('child29')?.description, 'Latest');
				else equal(view.taskCount, 0, 'a stale read cannot restore a deleted source');
			}
			equal(counts.scans, 1);
			equal(counts.reads, scenario === 'edit' ? 2 : 1, 'reuse committed sources without another disk read');
		} else if (scenario === 'rebuild') {
			equal(indexer.getGeneration(), generation + 1);
			check(indexer.getTask('child30'));
		} else {
			equal(indexer.getGeneration(), generation, 'discard an obsolete startup result');
		}
	}
}

async function testLocalManifestEcho(): Promise<void> {
	for (const scenario of ['local', 'peer', 'missing', 'corrupt', 'race', 'touched']) {
		const adapter = new IndexV8MemoryAdapter();
		const { indexer, file, edit, counts, writer } = syncDevice(adapter);
		await indexer.fullReindex();
		edit('- [ ] Edited {{operonId:: child19}}');
		await indexer.reindexFilePath(file.path);
		await indexer.flushPendingPersist();
		const local = adapter.files.get(paths.manifestPath)!;
		const manifest = decodeIndexV8Manifest(local);
		const path = paths.rootPath + '/' + manifest.shards.find(shard => shard.sourceCount > 0)!.path;
		if (scenario === 'missing') adapter.deleteFile(path);
		if (scenario === 'touched') adapter.setFile(path, adapter.files.get(path)!, adapter.mtimes.get(path)! + 1);
		if (scenario === 'corrupt') {
			const payload = adapter.files.get(path)!;
			adapter.setFile(path, '!' + payload.slice(1), adapter.mtimes.get(path)! + 1);
		}
		if (scenario === 'peer') await publishSameContent(adapter, DEVICE_A_TIME);
		if (scenario === 'race') {
			adapter.afterRead = key => {
				if (key !== paths.manifestPath) return;
				adapter.afterRead = null;
				adapter.setFile(key, 'invalid');
			};
		}
		adapter.operations.length = 0;
		await indexer.observeIndexV8ManifestChange();
		const reads = () => adapter.operations.filter(op => op.startsWith('readBinary:') || op.startsWith('read:' + paths.shardsPath)).length;
		deepEqual(indexWrites(adapter), [], scenario);
		if (scenario === 'local') {
			equal(reads(), 0, 'a verified local edit must not reload the shards');
			equal(counts.scans, 1);
			equal(counts.waits, 0);
			equal(indexer.getIndexV8RuntimePhase(), 'idle');
			await indexer.observeIndexV8ManifestChange();
			equal(reads(), manifest.shards.length, 'only the first observation can reuse local postflight');
		} else if (scenario === 'touched') {
			equal(reads(), 1, 'revalidate only the shard that changed since postflight');
			equal(indexer.getIndexV8RuntimePhase(), 'idle');
		} else if (scenario === 'peer') {
			equal(reads(), manifest.shards.length, 'validate a peer publication in full');
			check(writer.isVerifiedBaseline(adapter.files.get(paths.manifestPath)!));
		} else {
			equal(indexer.getIndexV8RuntimePhase(), 'recovery-required', scenario);
		}
	}
}

async function testMonitorDuringCommit(): Promise<void> {
	const adapter = new IndexV8MemoryAdapter();
	const device = syncDevice(adapter);
	const { indexer, file, counts } = device;
	await indexer.fullReindex();
	device.edit('First edit');
	const before = adapter.files.get(paths.manifestPath);
	let observation: Promise<void> | undefined;
	let pendingEdit: Promise<void> | undefined;
	adapter.afterRead = (path, text) => {
		if (path !== paths.manifestPath || text === before) return;
		adapter.afterRead = null;
		observation = indexer.observeIndexV8ManifestChange();
		device.edit('- [ ] In flight {{operonId:: child02}}');
		pendingEdit = indexer.reindexFilePath(file.path);
	};
	await indexer.fullReindex();
	check(observation && pendingEdit, 'monitor should fire before postflight finishes');
	await Promise.all([observation, pendingEdit]);
	await indexer.flushPendingPersist();
	equal(counts.scans, 2);
	equal(counts.waits, 0, 'local writes must not start sync recovery');
	equal(indexer.getIndexV8RuntimePhase(), 'idle');
	const reopened = syncDevice(adapter);
	equal((await reopened.indexer.loadCachedIndex()).status, 'loaded');
	equal(reopened.indexer.getTask('week051')?.primary.filePath, file.path);
	equal(reopened.indexer.getTask('child02')?.primary.filePath, file.path);
}

async function stalledDevice() {
	const adapter = new IndexV8MemoryAdapter();
	const device = syncDevice(adapter);
	await device.indexer.fullReindex();
	const original = adapter.files.get(paths.manifestPath)!;
	const shards = decodeIndexV8Manifest(original).shards;
	const path = paths.rootPath + '/' + shards.find(shard => shard.sourceCount > 0)!.path;
	const payload = adapter.files.get(path)!;
	adapter.deleteFile(path);
	await device.indexer.observeIndexV8ManifestChange();
	equal(device.indexer.getLiveReadAuthoritySnapshot().state, 'recovery-required');
	equal(device.marker.status, 'required');
	adapter.operations.length = 0;
	return { ...device, adapter, original, path, payload, shards };
}

async function testRecoverInSession(): Promise<void> {
	const d = await stalledDevice();
	d.adapter.setFile(d.path, d.payload);
	await d.advance(10_000);
	equal(d.indexer.getIndexV8RuntimePhase(), 'idle', 'late shard must recover without restarting Obsidian');
	equal(d.marker.status, 'missing');
	equal(d.timers.size, 0);
	equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'verified');
	equal(d.indexer.resolveFileTaskIdForOpening(d.file.path), 'week051');
	deepEqual(indexWrites(d.adapter), []);
	d.edit('- [ ] After recovery {{operonId:: child07}}');
	await d.indexer.reindexFilePath(d.file.path);
	await d.indexer.flushPendingPersist();
	const reopened = syncDevice(d.adapter);
	equal((await reopened.indexer.loadCachedIndex()).status, 'loaded');
	equal(reopened.indexer.getTask('child07')?.primary.filePath, d.file.path);
}

async function testBoundedShardRestoration(): Promise<void> {
	const d = await stalledDevice();
	const other = paths.rootPath + '/' + d.shards.find(s => !s.sourceCount)!.path;
	d.adapter.deleteFile(other);
	const notices: string[] = [];
	d.indexer.onIndexRecoveryNotice = kind => notices.push(kind);
	const reads = () => d.adapter.operations.filter(op => op === 'read:' + paths.manifestPath).length;
	for (const [ms, expected] of [[9_999, 0], [1, 1], [19_999, 1], [1, 2], [29_999, 2]]) {
		await d.advance(ms);
		equal(reads(), expected);
		check(d.indexer.useSourceDuringRecovery());
		equal(d.counts.scans, 1);
		equal(d.timers.size, 1);
		deepEqual(indexWrites(d.adapter), []);
	}
	await d.advance(1);
	equal(d.indexer.getIndexV8RuntimePhase(), 'idle');
	equal(d.counts.scans, 2);
	equal(d.timers.size, 0);
	equal(d.marker.writes, 1);
	equal(d.marker.status, 'missing');
	deepEqual(notices, ['source']);
	equal(d.indexer.useSourceDuringRecovery(), false);
	equal(d.adapter.files.get(paths.manifestPath), d.original);
	equal(d.adapter.files.get(d.path), d.payload);
	check(d.adapter.files.has(other));
	equal(indexWrites(d.adapter).filter(op => op.startsWith('rename:')).length, 2);
	check(indexWrites(d.adapter).every(op => op.includes(d.path) || op.includes(other)));
	await d.advance(120_000);
	equal(d.counts.scans, 2);
}

async function testRecoveryTriggersAndEdits(): Promise<void> {
	for (const event of ['focus', 'manifest', 'editor', 'reindex', 'forced']) {
		const d = await stalledDevice();
		const notices: string[] = [];
		d.indexer.onIndexRecoveryNotice = kind => notices.push(kind);
		d.edit('- [ ] Local change {{operonId:: child08}}');
		await d.indexer.reindexFilePath(d.file.path, { notify: false });
		check(d.indexer.useSourceDuringRecovery());
		await d.advance(60_000);
		equal(d.counts.scans, 2);
		deepEqual(indexWrites(d.adapter), [], 'never fill a hole from different Markdown');
		equal(d.marker.status, 'required');
		equal(d.writer.getStatus().enabled, false);
		d.adapter.operations.length = 0;
		check(d.indexer.useSourceDuringRecovery());
		await Promise.all([d.indexer.retryIndexV8Recovery(), d.indexer.observeIndexV8ManifestChange()]);
		equal(d.adapter.operations.filter(op => op.startsWith('readBinary:')).length, 0,
			'an unchanged gap should not reload any healthy shard');
		equal(d.counts.scans, 2);
		deepEqual(notices, ['source', 'manual']);
		d.adapter.setFile(d.path, d.payload);
		if (event === 'manifest') {
			await publishSameContent(d.adapter, DEVICE_A_TIME);
			await d.indexer.observeIndexV8ManifestChange();
		} else if (event === 'focus') {
			await Promise.all(Array.from({ length: 10 }, () => d.indexer.retryIndexV8Recovery()));
		} else {
			if (event === 'editor') check(d.indexer.useSourceDuringRecovery());
			else if (event === 'forced') await d.indexer.forceReindexFilePathAfterMutation(d.file.path);
			else await d.indexer.reindexFilePath(d.file.path, { notify: false });
			const running = (d.indexer as unknown as { syncRecovery: Promise<void> | null }).syncRecovery;
			check(running, 'foreground operation must start a background check');
			await running;
		}
		equal(d.counts.scans, 3, 'one reconciliation for the completed snapshot');
		equal(d.indexer.getIndexV8RuntimePhase(), 'idle');
		equal(d.marker.status, 'missing');
		const reopened = syncDevice(d.adapter);
		equal((await reopened.indexer.loadCachedIndex()).status, 'loaded');
		equal(reopened.indexer.getTask('child08')?.primary.filePath, d.file.path);
		d.adapter.deleteFile(paths.rootPath + '/' + decodeIndexV8Manifest(d.adapter.files.get(paths.manifestPath)!)
			.shards.find(s => s.sourceCount > 0)!.path);
		await d.indexer.observeIndexV8ManifestChange();
		check(d.indexer.useSourceDuringRecovery());
		deepEqual(notices, ['source', 'manual', 'source']);
		d.indexer.destroy();
		equal(d.timers.size, 0);
	}
}

async function testRecoveryBoundaries(): Promise<void> {
	for (const failure of [
		'invalid-marker', 'marker-clear', 'marker-no-op', 'uncertain-clear', 'write', 'bad-shard', 'unsupported', 'unload', 'repair',
	]) {
		const d = await stalledDevice();
		const notices: string[] = [];
		d.indexer.onIndexRecoveryNotice = kind => notices.push(kind);
		if (failure === 'unload') {
			await d.indexer.prepareForUnload();
			await d.advance(90_000);
			equal(d.timers.size, 0);
			equal(d.counts.scans, 1);
			deepEqual(indexWrites(d.adapter), []);
			deepEqual(notices, []);
			continue;
		}
		if (failure === 'repair') {
			equal((await d.indexer.repairIndexV8FromMarkdown()).status, 'applied');
			await d.advance(90_000);
			equal(d.timers.size, 0);
			equal(d.counts.scans, 2);
			equal(d.indexer.getIndexV8RuntimePhase(), 'idle');
			continue;
		}
		d.adapter.setFile(d.path, failure === 'bad-shard' ? '{}' : d.payload);
		if (failure === 'invalid-marker') d.marker.status = 'invalid';
		if (failure === 'marker-clear') d.storage.clearIndexV8RecoveryRequired = async () => { throw new Error('IO'); };
		if (failure === 'marker-no-op') d.storage.clearIndexV8RecoveryRequired = async () => {};
		if (failure === 'uncertain-clear') d.storage.clearIndexV8RecoveryRequired = async () => {
			d.marker.status = 'missing';
			throw new Error('IO after removal');
		};
		if (failure === 'write') {
			d.adapter.deleteFile(d.path);
			d.adapter.failOperation = (op, path) => op === 'write' && path.startsWith(d.path);
		}
		if (failure === 'unsupported') d.adapter.setFile(paths.manifestPath, JSON.stringify({
			...decodeIndexV8Manifest(d.original), schemaVersion: 999,
		}));
		await d.advance(60_000);
		equal(d.timers.size, 0);
		equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'recovery-required');
		equal(d.writer.getStatus().enabled, false);
		equal(d.indexer.getLiveReadAuthoritySnapshot().recoveryStatus, 'review-required', failure);
		equal(d.marker.status, failure === 'invalid-marker' ? 'invalid' : 'required', failure);
		if (failure === 'write') {
			equal(d.adapter.files.has(d.path), false);
			equal(d.adapter.files.get(paths.manifestPath), d.original);
		} else deepEqual(indexWrites(d.adapter), []);
		deepEqual(notices, ['manual']);
	}
}

async function testRepairRaceAndEdit(): Promise<void> {
	for (const when of ['before', 'during', 'malformed', 'shutdown']) {
		const d = await stalledDevice();
		const winner = when === 'malformed' ? '{partial' : (await publishSameContent(d.adapter, DEVICE_A_TIME)).manifestPayload;
		d.adapter.setFile(paths.manifestPath, d.original);
		if (when === 'before' || when === 'shutdown') {
			const commit = d.store.commit.bind(d.store);
			d.store.commit = (...args) => {
				if (when === 'shutdown') d.indexer.stopIndexRecoveryOnUnload();
				else d.adapter.setFile(paths.manifestPath, winner);
				return commit(...args);
			};
		} else if (when === 'malformed') {
			d.adapter.afterRead = path => {
				if (path !== paths.manifestPath || !d.adapter.files.has(d.path)) return;
				d.adapter.afterRead = null;
				d.adapter.setFile(path, winner);
			};
		} else {
			d.adapter.corruptAfterRename = (path, data) => {
				if (path === d.path) d.adapter.setFile(paths.manifestPath, winner);
				return data;
			};
		}
		await d.advance(60_000);
		if (when === 'before' || when === 'shutdown') deepEqual(indexWrites(d.adapter), []);
		equal(d.adapter.files.get(paths.manifestPath), when === 'shutdown' ? d.original : winner);
		equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'recovery-required');
		equal(d.marker.status, 'required');
	}
	const d = await stalledDevice();
	let queued: Promise<void> | undefined;
	d.adapter.corruptAfterRename = (path, data) => {
		if (path === d.path) {
			d.edit('- [ ] During restore {{operonId:: child09}}');
			queued = d.indexer.reindexFilePath(d.file.path);
		}
		return data;
	};
	await d.advance(60_000);
	check(queued);
	await queued;
	await d.indexer.flushPendingPersist();
	const reopened = syncDevice(d.adapter);
	equal((await reopened.indexer.loadCachedIndex()).status, 'loaded');
	equal(reopened.indexer.getTask('child09')?.primary.filePath, d.file.path);
	equal(d.counts.scans, 2);

	const interrupted = await stalledDevice();
	const read = interrupted.app.vault.read.bind(interrupted.app.vault);
	interrupted.adapter.corruptAfterRename = (path, data) => {
		if (path === interrupted.path) {
			interrupted.edit('- [ ] Read interrupted {{operonId:: child09}}');
			interrupted.app.vault.read = async () => { throw new Error('Queued refresh failed'); };
			queued = interrupted.indexer.reindexFilePath(interrupted.file.path);
		}
		return data;
	};
	await interrupted.advance(60_000);
	await queued;
	equal(interrupted.marker.status, 'required');
	equal(interrupted.indexer.getLiveReadAuthoritySnapshot().state, 'recovery-required');
	interrupted.app.vault.read = read;
	await interrupted.advance(10_000);
	equal(interrupted.indexer.getLiveReadAuthoritySnapshot().state, 'verified');
	check(interrupted.indexer.getTask('child09'));
}

async function testRecoveryDrift(): Promise<void> {
	for (const change of ['source', 'settings', 'missing-base', 'late-loss', 'shutdown']) {
		const d = await stalledDevice();
		d.adapter.setFile(d.path, d.payload);
		const read = d.app.vault.read.bind(d.app.vault);
		if (change === 'missing-base') {
			d.edit('- [ ] Pending {{operonId:: child10}}');
			await d.indexer.reindexFilePath(d.file.path);
		}
		d.app.vault.read = async file => {
			const previous = await read(file);
			d.app.vault.read = read;
			if (change === 'source') d.edit('- [ ] During scan {{operonId:: child11}}');
			if (change === 'settings') {
				d.storage.getSettings = () => ({ ...DEFAULT_SETTINGS, excludedFolders: ['Weekly'] });
				d.indexer.invalidateV8Coherence();
			}
			if (change === 'missing-base') d.adapter.deleteFile(d.path);
			return previous;
		};
		const clear = d.storage.clearIndexV8RecoveryRequired;
		d.storage.clearIndexV8RecoveryRequired = async () => {
			await clear();
			if (change === 'shutdown') d.indexer.beginUnload();
			if (change === 'late-loss') d.adapter.deleteFile(d.path);
		};
		await d.advance(10_000);
		equal(d.indexer.getLiveReadAuthoritySnapshot().state, change === 'shutdown' ? 'unloading' : 'recovery-required', change);
		equal(d.writer.getStatus().enabled, false);
		if (change !== 'shutdown') equal(d.marker.status, 'required');
		deepEqual(indexWrites(d.adapter), []);
		if (change === 'source') {
			await d.advance(20_000);
			equal(d.indexer.getIndexV8RuntimePhase(), 'idle');
			const reopened = syncDevice(d.adapter);
			equal((await reopened.indexer.loadCachedIndex()).status, 'loaded');
			equal(reopened.indexer.getTask('child11')?.primary.filePath, d.file.path);
		}
	}
}

async function testRetrySourceChange(): Promise<void> {
	for (const complete of [true, false]) {
		const d = await stalledDevice();
		if (complete) d.adapter.setFile(d.path, d.payload);
		const clear = d.storage.clearIndexV8RecoveryRequired;
		d.storage.clearIndexV8RecoveryRequired = async () => {
			await clear();
			d.storage.clearIndexV8RecoveryRequired = clear;
			d.edit('- [ ] Edited during clearance {{operonId:: child30}}');
			d.indexer.notePendingSourceChange();
		};
		await d.advance(complete ? 10_000 : 60_000);
		equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'recovery-required', 'do not verify the pre-edit scan');
		equal(d.marker.status, 'required');
		equal(d.writer.getStatus().enabled, false);
		equal(d.adapter.files.get(paths.manifestPath), d.original);
		await d.indexer.reindexFilePath(d.file.path);
		await d.advance(20_000);
		await d.indexer.retryIndexV8Recovery();
		equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'verified');
		check(d.indexer.getTask('child30'));
		equal(d.marker.status, 'missing');
		equal(d.timers.size, 0);
	}
}

async function testFinalRetryQueuedEdit(): Promise<void> {
	for (const complete of [true, false]) {
		const d = await stalledDevice();
		await d.advance(30_000);
		if (complete) d.adapter.setFile(d.path, d.payload);
		const notices: string[] = [];
		d.indexer.onIndexRecoveryNotice = kind => notices.push(kind);
		const clear = d.storage.clearIndexV8RecoveryRequired;
		let queued: Promise<void> | undefined;
		d.storage.clearIndexV8RecoveryRequired = async () => {
			await clear();
			d.storage.clearIndexV8RecoveryRequired = clear;
			d.edit('- [ ] Edited during clearance {{operonId:: child30}}');
			d.indexer.notePendingSourceChange();
			queued = d.indexer.reindexFilePath(d.file.path);
		};
		await d.advance(30_000);
		check(queued);
		await queued;
		await d.indexer.awaitRamSettlement();
		equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'verified');
		check(d.indexer.getTask('child30'));
		equal(d.marker.status, 'missing');
		deepEqual(notices, []);
		equal(d.counts.scans, 3);
		equal(d.timers.size, 0);
	}
}

async function testLatePeerClock(): Promise<void> {
	for (const different of ['none', 'size', 'task', 'native', 'date', 'interrupted']) {
		const adapter = new IndexV8MemoryAdapter();
		const local = syncDevice(adapter);
		await local.indexer.fullReindex();
		const peer = syncDevice(adapter);
		equal((await peer.indexer.loadCachedIndex()).status, 'loaded');
		const text = '- [ ] Peer {{operonId:: child31}}';
		const yaml = 'operonId: week051\nVaultLabel: red' + (different === 'date' ? '' : '\ndatetimeModified: 2034-01-01T10:00:00');
		peer.edit(text, yaml);
		await peer.indexer.fullReindex();
		const winner = adapter.files.get(paths.manifestPath)!;
		adapter.operations.length = 0;
		await local.indexer.observeIndexV8ManifestChange();
		await local.advance(60_000);
		equal(local.counts.scans, 2);
		equal(local.marker.status, 'required');
		local.edit(different === 'task' ? text.replace('Peer', 'Edit') : text + (different === 'size' ? '\nMore' : ''),
			different === 'native' ? yaml.replace('red', 'sky') : yaml);
		local.file.stat.mtime += 5_000;
		if (different === 'interrupted') {
			const clear = local.storage.clearIndexV8RecoveryRequired;
			local.storage.clearIndexV8RecoveryRequired = async () => {
				await clear();
				local.storage.clearIndexV8RecoveryRequired = clear;
				local.edit('', yaml);
				local.indexer.notePendingSourceChange();
			};
		}
		await local.indexer.reindexFilePath(local.file.path);
		await local.indexer.retryIndexV8Recovery();
		const safe = different === 'none';
		equal(local.indexer.getLiveReadAuthoritySnapshot().state, safe ? 'verified' : 'recovery-required', different);
		equal(local.marker.status, safe ? 'missing' : 'required');
		equal(local.counts.scans, 3);
		equal(local.timers.size, 0);
		if (different === 'interrupted') {
			check(!local.writer.isVerifiedBaseline(winner), 'an interrupted adoption does not own the peer snapshot');
			await local.indexer.retryIndexV8Recovery();
			equal(adapter.files.get(paths.manifestPath), winner);
			equal(local.marker.status, 'required');
			local.edit(text, yaml);
			await local.indexer.reindexFilePath(local.file.path);
			await local.indexer.retryIndexV8Recovery();
			equal(local.indexer.getLiveReadAuthoritySnapshot().state, 'verified');
		}
		if (safe) {
			check(local.writer.isVerifiedBaseline(winner));
			check(local.indexer.getTask('child31'));
			await local.indexer.fullReindex();
		}
		equal(adapter.files.get(paths.manifestPath), winner);
		deepEqual(indexWrites(adapter), [], different);
	}
}

async function testRecoveryVerificationTimeouts(): Promise<void> {
	const initial = new IndexV8MemoryAdapter();
	await syncDevice(initial).indexer.fullReindex();
	const restart = syncDevice(initial);
	restart.marker.status = 'required';
	const loadCold = restart.store.load.bind(restart.store);
	let resume!: () => void;
	const paused = new Promise<void>(resolve => { resume = resolve; });
	restart.store.load = async () => {
		restart.store.load = loadCold;
		await paused;
		return loadCold();
	};
	const pendingLoad = restart.indexer.loadCachedIndex();
	await new Promise<void>(resolve => setImmediate(resolve));
	await restart.advance(60_000);
	equal((await pendingLoad).status, 'missing');
	equal(restart.indexer.getLiveReadAuthoritySnapshot().recoveryStatus, 'recovering');
	await restart.indexer.fullReindex();
	await restart.advance(10_000);
	equal(restart.indexer.getLiveReadAuthoritySnapshot().state, 'verified');
	equal(restart.marker.status, 'missing');
	resume();
	await new Promise<void>(resolve => setImmediate(resolve));
	equal(restart.timers.size, 0);

	for (const stage of ['marker', 'scan', 'manifest', 'pre-clear', 'post-clear', 'post-marker', 'twice']) {
		const d = await stalledDevice();
		await d.advance(30_000);
		d.adapter.setFile(d.path, d.payload);
		const notices: string[] = [];
		d.indexer.onIndexRecoveryNotice = kind => notices.push(kind);
		let release!: () => void;
		const stalled = new Promise<void>(resolve => { release = resolve; });
		let started!: () => void;
		const entered = new Promise<void>(resolve => { started = resolve; });
		const pause = () => { started(); return stalled; };
		const inspect = d.storage.inspectIndexV8RecoveryRequired;
		const read = d.app.vault.read.bind(d.app.vault);
		const load = d.store.load.bind(d.store);
		const matches = d.store.manifestPayloadMatches.bind(d.store);
		const current = d.writer.baselineIsCurrent.bind(d.writer);
		let attempts = 0;
		d.storage.inspectIndexV8RecoveryRequired = async () => {
			if (stage === 'twice' && d.marker.status === 'missing' && attempts++ < 2) await pause();
			if (stage === 'marker' || (stage === 'post-marker' && d.marker.status === 'missing')) {
				d.storage.inspectIndexV8RecoveryRequired = inspect;
				await pause();
			}
			return inspect();
		};
		if (stage === 'scan') d.app.vault.read = async file => { d.app.vault.read = read; await pause(); return read(file); };
		if (stage === 'manifest') d.store.manifestPayloadMatches = async payload => {
			d.store.manifestPayloadMatches = matches;
			await pause();
			return matches(payload);
		};
		if (stage === 'pre-clear') d.writer.baselineIsCurrent = async payload => {
			d.writer.baselineIsCurrent = current;
			await pause();
			return current(payload);
		};
		if (stage === 'post-clear') d.store.load = async () => {
			if (d.marker.status === 'missing') {
				d.store.load = load;
				await pause();
			}
			return load();
		};
		const pending = d.advance(30_000);
		await entered;
		await d.advance(60_000);
		await new Promise<void>(resolve => setImmediate(resolve));
		if (stage === 'twice') {
			await d.advance(60_000);
			await new Promise<void>(resolve => setImmediate(resolve));
		}
		deepEqual(notices, ['manual'], stage);
		await pending;
		equal(d.marker.status, stage === 'twice' ? 'missing' : 'required');
		equal(d.indexer.getLiveReadAuthoritySnapshot().recoveryStatus, 'review-required');
		check((await d.indexer.getIndexV8Diagnostics()).codes.includes('RECOVERY_READ_TIMEOUT'));
		equal(d.timers.size, 0);
		await d.indexer.retryIndexV8Recovery();
		equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'verified');
		if (stage === 'twice') equal(d.marker.writes, 2, 'restore only after confirming the interrupted removal');
		release();
		await new Promise<void>(resolve => setImmediate(resolve));
		equal(d.marker.status, 'missing');
		deepEqual(notices, ['manual']);
		deepEqual(indexWrites(d.adapter), []);
	}
}

async function testPeerBeforeMarkdown(trigger: 'mutation' | 'editor'): Promise<void> {
	const d = await stalledDevice();
	d.adapter.setFile(d.path, d.payload);
	const peer = syncDevice(d.adapter);
	equal((await peer.indexer.loadCachedIndex()).status, 'loaded');
	const text = '- [ ] Synced {{operonId:: child12}}';
	peer.edit(text);
	await peer.indexer.fullReindex();
	d.adapter.operations.length = 0;
	await d.advance(60_000);
	deepEqual(indexWrites(d.adapter), []);
	equal(d.marker.status, 'required');
	equal(d.counts.scans, 2, 'do not rescan the same divergent peer while waiting for Markdown');
	d.adapter.operations.length = 0;
	for (let i = 0; i < 3; i++) {
		await d.indexer.reindexFilePath(d.file.path, { notify: false });
		await d.indexer.retryIndexV8Recovery();
	}
	equal(d.counts.scans, 2, 'silent rereads are not new Markdown');
	equal(d.adapter.operations.filter(op => op.startsWith('readBinary:')).length, 0);
	const reads = d.counts.reads;
	for (let i = 0; i < 5; i++) check(d.indexer.useSourceDuringRecovery(d.file.path));
	await d.indexer.awaitRamSettlement();
	await d.indexer.retryIndexV8Recovery();
	equal(d.counts.reads, reads + 1, 'coalesce repeated editor requests for the same source');
	equal(d.counts.scans, 2, 'unchanged Markdown must not restart the full scan');
	equal(d.adapter.operations.filter(op => op.startsWith('readBinary:')).length, 0);
	// The peer note can arrive without a successful modify event.
	d.edit(text);
	if (trigger === 'editor') {
		check(d.indexer.useSourceDuringRecovery(d.file.path));
		await d.indexer.awaitRamSettlement();
	} else await d.indexer.forceReindexFilePathAfterMutation(d.file.path);
	await d.indexer.retryIndexV8Recovery();
	equal(d.indexer.getIndexV8RuntimePhase(), 'idle');
	equal(d.indexer.getTask('child12')?.primary.filePath, d.file.path);
	deepEqual(indexWrites(d.adapter), []);
}

async function testPeerWhileHealthy(): Promise<void> {
	for (const source of ['monitor', 'pending', 'cas']) {
		const adapter = new IndexV8MemoryAdapter();
		const d = syncDevice(adapter);
		await d.indexer.fullReindex();
		const peer = syncDevice(adapter);
		equal((await peer.indexer.loadCachedIndex()).status, 'loaded');
		if (source !== 'monitor') {
			d.edit('- [ ] Local {{operonId:: child16}}');
			await d.indexer.reindexFilePath(d.file.path);
		}
		const text = '- [ ] Rival {{operonId:: child17}}';
		peer.edit(text);
		await peer.indexer.fullReindex();
		const winner = adapter.files.get(paths.manifestPath);
		adapter.operations.length = 0;
		if (source === 'cas') await d.indexer.flushPendingPersist();
		await d.indexer.observeIndexV8ManifestChange();
		await d.advance(60_000);
		equal(adapter.files.get(paths.manifestPath), winner, source);
		equal(d.indexer.getIndexV8RuntimePhase(), 'recovery-required');
		equal(d.marker.writes, 1);
		equal(d.counts.scans, 2, 'settle and retries share the same divergent projection');
		check(!d.writer.isVerifiedBaseline(winner!));
		if (source !== 'monitor') check(d.indexer.getTask('child16'), 'preserve pending local RAM');
		if (source === 'monitor') d.edit(text);
		else {
			// Sync can replace a note without changing its size or timestamps.
			d.app.vault.read = peer.app.vault.read;
			equal(d.file.stat.size, peer.file.stat.size);
		}
		await d.indexer.reindexFilePath(d.file.path);
		await d.indexer.retryIndexV8Recovery();
		equal(d.indexer.getIndexV8RuntimePhase(), 'idle');
		equal(d.indexer.getTask('child17')?.primary.filePath, d.file.path);
		equal(d.marker.status, 'missing');
		equal(adapter.files.get(paths.manifestPath), winner);
	}
}

async function testRecoveryWaitLifetime(): Promise<void> {
	// Use the production scheduler with a workspace window distinct from the active popout.
	{
		const adapter = new IndexV8MemoryAdapter();
		const d = syncDevice(adapter);
		let timer: (() => void) | undefined;
		const owner = {
			setTimeout(run: () => void, ms: number) { equal(ms, 1_000); timer = run; return 42; },
			clearTimeout(id: number) { equal(id, 42); timer = undefined; },
		};
		Object.assign(d.app, { workspace: { containerEl: { ownerDocument: { defaultView: owner } } } });
		const index = new OperonIndexer(d.app, d.storage as never, d.writer, d.store);
		await index.fullReindex();
		const active = (index as unknown as { requestIndexV8SyncRecovery(reason: string): Promise<void> }).requestIndexV8SyncRecovery('primary-cas');
		check(!!timer, 'settle timer must belong to the workspace window');
		await index.prepareForUnload();
		await active;
		equal(timer, undefined);
	}
	{
		const d = await stalledDevice();
		const late = [...d.timers.values()][0];
		d.timers.clear();
		d.adapter.setFile(d.path, d.payload);
		await d.advance(10_000);
		await d.indexer.retryIndexV8Recovery();
		await late();
		equal(d.indexer.getIndexV8RuntimePhase(), 'idle');
		equal(d.counts.scans, 2, 'late retry callback must not re-enter a recovered index');
		deepEqual(indexWrites(d.adapter), []);
	}
	for (const scenario of ['lost-delay', 'slow-read', 'stalled-read', 'close-delay', 'close-read']) {
		const adapter = new IndexV8MemoryAdapter();
		const d = syncDevice(adapter);
		await d.indexer.fullReindex();
		const { manifestPayload } = await publishSameContent(adapter, DEVICE_A_TIME);
		const scheduler = (d.indexer as unknown as { indexV8RecoveryScheduler: { delay(ms: number): Promise<void> } }).indexV8RecoveryScheduler;
		const delay = scheduler.delay;
		const load = d.store.load.bind(d.store);
		let release!: () => void;
		const blocked = new Promise<void>(resolve => { release = resolve; });
		let reached!: () => void;
		const started = new Promise<void>(resolve => { reached = resolve; });
		let reads = 0;
		const pauseRead = scenario.endsWith('read');
		d.store.load = async () => {
			if (++reads === 1 && pauseRead) { reached(); await blocked; }
			return load();
		};
		if (!pauseRead) scheduler.delay = () => { scheduler.delay = delay; reached(); return blocked; };
		const sync = (d.indexer as unknown as { requestIndexV8SyncRecovery(reason: string): Promise<void> }).requestIndexV8SyncRecovery('primary-cas');
		const closes = scenario.startsWith('close');
		let timer!: ReturnType<typeof setTimeout>;
		const timeout = new Promise<void>((_, reject) => {
			timer = setTimeout(() => reject(new Error('recovery stuck: ' + scenario)), 1000);
		});
		try {
			await Promise.race([started, timeout]);
			if (closes) {
				await Promise.race([d.indexer.prepareForUnload(), timeout]);
			} else {
				await d.advance(999);
				await d.indexer.retryIndexV8Recovery();
				equal(reads, pauseRead ? 1 : 0, 'a focus event must not skip the settle delay');
				await d.advance(1);
				await d.indexer.retryIndexV8Recovery();
				if (scenario === 'stalled-read') {
					await d.advance(59_000); // No focus, visibility or manifest signal.
				} else if (pauseRead) release();
			}
			await Promise.race([sync, timeout]);
			equal(d.indexer.getLiveReadAuthoritySnapshot().state, closes ? 'unloading' : 'verified');
			if (!closes) equal(d.indexer.getIndexV8RuntimePhase(), 'idle');
		} finally { clearTimeout(timer); release(); }
		await new Promise(resolve => setImmediate(resolve));
		equal(adapter.files.get(paths.manifestPath), manifestPayload);
		equal(d.timers.size, 0);
		equal(d.counts.scans, closes ? 1 : 2);
	}
}

async function testRecoveryReadTimeouts(): Promise<void> {
	for (const scenario of ['early', 'final', 'unload', 'repair', 'late-gap']) {
		const d = await stalledDevice();
		const notices: string[] = [];
		d.indexer.onIndexRecoveryNotice = kind => notices.push(kind);
		equal(d.indexer.getLiveReadAuthoritySnapshot().recoveryStatus, 'recovering');
		const gap = scenario === 'late-gap';
		if (gap) {
			// Only a previously scanned gap can take the shortcut after the final retry.
			d.edit('- [ ] Local change {{operonId:: child08}}');
			await d.indexer.reindexFilePath(d.file.path, { notify: false });
			await d.advance(60_000);
		} else if (scenario !== 'early') await d.advance(30_000);
		deepEqual(notices, gap ? ['manual'] : []);
		const load = d.store.load.bind(d.store);
		const missing = d.store.stillMissingShard.bind(d.store);
		let release!: () => void;
		const stalled = new Promise<void>(resolve => { release = resolve; });
		let entered = false;
		if (gap || scenario === 'early') {
			d.store.stillMissingShard = async () => {
				entered = true;
				d.store.stillMissingShard = missing;
				await stalled;
				return true;
			};
		} else {
			d.store.load = async () => {
				entered = true;
				d.store.load = load;
				await stalled;
				return load();
			};
		}
		const pending = gap ? d.indexer.retryIndexV8Recovery() : d.advance(scenario === 'early' ? 10_000 : 30_000);
		check(entered, scenario);
		const before = d.adapter.operations.length;
		await d.advance(59_999);
		deepEqual(notices, gap ? ['manual'] : []);
		if (scenario === 'unload') d.indexer.stopIndexRecoveryOnUnload();
		else if (scenario === 'repair') equal((await d.indexer.repairIndexV8FromMarkdown()).status, 'applied');
		else await d.advance(1);
		await pending;
		const warned = gap || scenario === 'final';
		if (scenario !== 'unload') equal(d.indexer.getLiveReadAuthoritySnapshot().recoveryStatus,
			warned ? 'review-required' : scenario === 'repair' ? undefined : 'recovering', scenario);
		deepEqual(notices, warned ? ['manual'] : [], scenario);
		if (scenario !== 'repair') {
			equal(d.adapter.operations.length, before, 'a timeout or cancellation starts no I/O');
			equal(d.marker.status, 'required');
			equal(d.writer.getStatus().enabled, false);
			deepEqual(indexWrites(d.adapter), []);
		}
		equal(d.timers.size, scenario === 'early' ? 1 : 0);
		if (warned) {
			const details = await d.indexer.getIndexV8Diagnostics();
			check(details.codes.includes('RECOVERY_READ_TIMEOUT'));
			equal(details.health, 'recovery-required');
		}
		release();
		await new Promise<void>(resolve => setImmediate(resolve));
		deepEqual(notices, warned ? ['manual'] : [], 'late answer is inert');
		if (scenario === 'unload') continue;
		if (scenario !== 'repair') {
			d.adapter.setFile(d.path, d.payload);
			await Promise.all([d.indexer.retryIndexV8Recovery(), d.indexer.observeIndexV8ManifestChange()]);
		}
		equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'verified', scenario);
		equal(d.indexer.getIndexV8RuntimePhase(), 'idle');
		equal(d.marker.status, 'missing');
		equal(d.timers.size, 0);
		check(!(await d.indexer.getIndexV8Diagnostics()).codes.includes('RECOVERY_READ_TIMEOUT'));
		deepEqual(notices, warned ? ['manual'] : []);
	}
}

async function testRecoveryReadAndShutdown(): Promise<void> {
	const d = await stalledDevice();
	d.adapter.setFile(d.path, d.payload);
	const read = d.app.vault.read;
	d.app.vault.read = async () => {
		d.app.vault.read = read;
		throw new Error('brief read failure');
	};
	await d.advance(10_000);
	equal(d.marker.status, 'required');
	await d.advance(20_000);
	equal(d.indexer.getIndexV8RuntimePhase(), 'idle');
	deepEqual(indexWrites(d.adapter), []);

	for (const pending of ['indexed', 'debounced']) {
		const adapter = new IndexV8MemoryAdapter();
		const closing = syncDevice(adapter);
		await closing.indexer.fullReindex();
		closing.edit('- [ ] Pending {{operonId:: child18}}');
		if (pending === 'indexed') await closing.indexer.reindexFilePath(closing.file.path);
		else closing.indexer.scheduleReindex(closing.file.path);
		const other = await publishSameContent(adapter, DEVICE_A_TIME);
		const scheduler = (closing.indexer as unknown as { indexV8RecoveryScheduler: { delay: () => Promise<void> } }).indexV8RecoveryScheduler;
		scheduler.delay = async () => { closing.indexer.beginUnload(); };
		await closing.indexer.observeIndexV8ManifestChange();
		await closing.indexer.prepareForUnload();
		equal(closing.marker.writes, 1, 'interrupted dirty recovery needs a durable marker');
		equal(closing.timers.size, 0);
		equal(adapter.files.get(paths.manifestPath), other.manifestPayload);
	}
}

async function testStartupRebuild(): Promise<void> {
	for (const reason of ['required', 'invalid', 'settings', 'settings-gap', 'gap']) {
		const adapter = new IndexV8MemoryAdapter();
		await syncDevice(adapter).indexer.fullReindex();
		const d = syncDevice(adapter);
		const original = adapter.files.get(paths.manifestPath)!;
		const changedSettings = reason.startsWith('settings');
		const shard = paths.rootPath + '/' + decodeIndexV8Manifest(original).shards.find(s => s.sourceCount)!.path;
		if (changedSettings) d.storage.getSettings = () => ({ ...DEFAULT_SETTINGS, excludedFolders: ['Other'] });
		else if (reason === 'gap') adapter.deleteFile(shard);
		else d.marker.status = reason;
		adapter.operations.length = 0;
		const cached = await d.indexer.loadCachedIndex();
		equal(cached.status, changedSettings ? 'incompatible' : 'missing');
		if (reason === 'settings-gap') adapter.deleteFile(shard);
		if (reason === 'required') check(d.indexer.useSourceDuringRecovery(), 'do not block the editor on a marked startup');
		await d.indexer.fullReindex();
		if (cached.status === 'missing') d.indexer.recoverStartupV8IfNeeded(cached.fallbackReason);
		await (d.indexer as unknown as { syncRecovery: Promise<void> | null }).syncRecovery;
		equal(d.counts.scans, 1, reason);
		if (reason === 'invalid' || reason === 'settings-gap') {
			equal(d.marker.status, reason === 'invalid' ? 'invalid' : 'required');
			equal(d.indexer.getIndexV8RuntimePhase(), 'recovery-required');
			deepEqual(indexWrites(adapter), []);
		} else {
			equal(d.marker.status, 'missing');
			equal(d.indexer.useSourceDuringRecovery(), false);
			equal(d.indexer.getIndexV8RuntimePhase(), 'idle');
			equal((await d.store.load()).status, 'loaded');
			check(d.writer.isVerifiedBaseline(adapter.files.get(paths.manifestPath)!));
		}
		if (reason === 'settings') check(adapter.files.get(paths.manifestPath) !== original);
		else equal(adapter.files.get(paths.manifestPath), original);
	}
}

// A cold session has no verified local base. Neither matching file stats nor
// identical task counts prove that the local Markdown belongs to the active index.
async function testMarkedContentDifferences(): Promise<void> {
	const adapter = new IndexV8MemoryAdapter();
	const peer = syncDevice(adapter);
	const first = '- [ ] First {{operonId:: child21}} {{dateDue:: 2026-01-02}}';
	const second = '- [ ] Other {{operonId:: child22}}';
	const body = first + '\n' + second;
	const yaml = 'operonId: week051\nVaultLabel: red';
	peer.edit(body, yaml);
	await peer.indexer.fullReindex();
	const original = new Map(adapter.files);
	check(peer.indexer.getTask('child21') && peer.indexer.getTask('child22') && peer.indexer.getTask('week051'));
	const cases = {
		identical: body,
		add: body + '\n- [ ] Extra {{operonId:: child23}}',
		delete: first,
		move: body,
		reorder: second + '\n' + first,
		status: body.replace('[ ]', '[x]'),
		field: body.replace('2026-01-02', '2026-01-03'),
		native: body,
		duplicate: body + '\n' + first,
		progress: body + '\n    - [x] Plain child',
		'file-task-mtime': body,
	};
	for (const [change, text] of Object.entries(cases)) {
		const d = syncDevice(adapter);
		d.edit(text, change === 'native' ? yaml.replace('red', 'sky') : yaml);
		if (change === 'move') d.file.path = 'Moved/Week.md';
		// A file task can derive its effective modification timestamp from the
		// filesystem. This is different from the inline-only mtime benchmark.
		if (change === 'file-task-mtime') d.file.stat.mtime += 5_000;
		if (['identical', 'status', 'field', 'native', 'move', 'reorder'].includes(change)) {
			deepEqual(d.file.stat, peer.file.stat, change);
		}
		adapter.operations.length = 0;
		d.marker.status = 'required';
		equal((await d.indexer.loadCachedIndex()).status, 'missing', change);
		await d.indexer.fullReindex();
		await (d.indexer as unknown as { syncRecovery: Promise<void> | null }).syncRecovery;
		if (change === 'identical') {
			equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'verified');
			equal(d.marker.status, 'missing');
			deepEqual(indexWrites(adapter), []);
			deepEqual(adapter.files, original);
			d.indexer.stopIndexRecoveryOnUnload();
			continue;
		}
		const task = d.indexer.getTask('child21');
		check(task, change);
		switch (change) {
			case 'add': check(d.indexer.getTask('child23')); break;
			case 'delete': equal(d.indexer.getTask('child22'), undefined); break;
			case 'move': equal(task.primary.filePath, d.file.path); break;
			case 'reorder': equal(task.primary.lineNumber, peer.indexer.getTask('child22')?.primary.lineNumber); break;
			case 'status': equal(task.checkbox, 'done'); break;
			case 'field': equal(task.fieldValues.dateDue, '2026-01-03'); break;
			case 'duplicate':
				equal(d.indexer.getDuplicateInstanceSnapshots('child21').length, 2);
				equal(d.indexer.taskCount, peer.indexer.taskCount);
				break;
			case 'progress': equal(d.indexer.getTask('child22')?.plainCheckboxProgress?.completed, 1); break;
			case 'file-task-mtime': {
				const modified = d.indexer.getTask('week051')?.datetimeModified;
				check(modified && modified !== peer.indexer.getTask('week051')?.datetimeModified);
				break;
			}
			case 'native': {
				deepEqual(d.indexer.getAllTaskSnapshots(), peer.indexer.getAllTaskSnapshots());
				const stats = new Map([[d.file.path, { mtimeMs: d.file.stat.mtime, sizeBytes: d.file.stat.size }]]);
				const native = getNativePropertyIndex(d.app).snapshot(stats).get(d.file.path);
				check(native && 'file' in native && native.file?.some(([key, value]) => key === 'VaultLabel' && value === 'sky'));
				break;
			}
		}
		equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'recovery-required', change);
		await d.advance(60_000);
		equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'recovery-required', change);
		equal(d.marker.status, 'required', change);
		equal(d.writer.getStatus().enabled, false, change);
		deepEqual(indexWrites(adapter), [], change);
		deepEqual(adapter.files, original, change);
		d.indexer.stopIndexRecoveryOnUnload();
	}
}

async function testMarkedSourceStats(): Promise<void> {
	for (const scenario of ['same-second', 'explicit', 'created', 'changed-date', 'changed-native', 'duplicate', 'moved-line', 'settings']) {
		const adapter = new IndexV8MemoryAdapter();
		const a = syncDevice(adapter);
		const b = syncDevice(adapter);
		const yaml = 'operonId: week051\nVaultLabel: red' + (scenario === 'same-second' ? '' : '\ndatetimeModified: 2034-01-01T10:00:00');
		const task = '- [ ] Keep {{operonId:: child24}}';
		const body = scenario === 'duplicate' ? task + '\n' + task : task;
		a.edit(body, yaml);
		await a.indexer.fullReindex();
		const original = adapter.files.get(paths.manifestPath)!;
		b.edit((scenario === 'moved-line' ? '\n' : '') + body + '\nPlain paragraph.',
			scenario === 'changed-native' ? yaml.replace('red', 'sky')
				: scenario === 'changed-date' ? yaml.replace('2034', '2035') : yaml);
		b.file.stat.mtime += scenario === 'same-second' ? 100 : 5_000;
		if (scenario === 'created') b.file.stat.ctime += 5_000;
		if (scenario === 'settings') b.storage.getSettings = () => ({ ...DEFAULT_SETTINGS, excludedFolders: ['Other'] });
		b.marker.status = 'required';
		adapter.operations.length = 0;
		equal((await b.indexer.loadCachedIndex()).status, 'missing');
		await b.indexer.fullReindex();
		await (b.indexer as unknown as { syncRecovery: Promise<void> | null }).syncRecovery;
		const safe = ['same-second', 'explicit', 'duplicate'].includes(scenario);
		equal(b.indexer.getLiveReadAuthoritySnapshot().state, safe ? 'verified' : 'recovery-required', scenario);
		equal(b.marker.status, safe ? 'missing' : 'required', scenario);
		if (safe) {
			equal(b.counts.reads, 1, scenario);
			equal(b.timers.size, 0);
			equal(b.indexer.getTask('week051')?.datetimeModified, a.indexer.getTask('week051')?.datetimeModified);
			check(b.writer.isVerifiedBaseline(adapter.files.get(paths.manifestPath)!));
			equal(indexWrites(adapter).filter(op => op === 'process:' + paths.manifestPath).length, 1);
			if (scenario === 'duplicate') deepEqual(b.indexer.getDuplicateInstanceSnapshots('child24'), a.indexer.getDuplicateInstanceSnapshots('child24'));
		} else {
			equal(adapter.files.get(paths.manifestPath), original);
			deepEqual(indexWrites(adapter), [], scenario);
		}
		a.indexer.stopIndexRecoveryOnUnload();
		b.indexer.stopIndexRecoveryOnUnload();
	}
}

async function testMarkedScanRaces(): Promise<void> {
	const cold = syncDevice(new IndexV8MemoryAdapter());
	cold.marker.status = 'required';
	cold.edit('- [ ] Old {{operonId:: child77}}');
	await cold.indexer.loadCachedIndex();
	const clear = cold.storage.clearIndexV8RecoveryRequired;
	cold.storage.clearIndexV8RecoveryRequired = async () => {
		await clear();
		cold.storage.clearIndexV8RecoveryRequired = clear;
		cold.edit('- [ ] New {{operonId:: child77}}');
		cold.file.stat.mtime -= 5_000;
		cold.indexer.notePendingSourceChange();
	};
	await cold.indexer.fullReindex();
	equal(cold.indexer.getLiveReadAuthoritySnapshot().state, 'recovery-required');
	equal(cold.marker.status, 'required');
	await cold.advance(10_000);
	equal(cold.indexer.getTask('child77')?.description, 'New');
	equal(cold.marker.status, 'missing');
	for (const when of ['first-read', 'buffered-edit', 'at-activation', 'before-clear', 'unload', 'peer', 'lost-shard', 'settings']) {
		const adapter = new IndexV8MemoryAdapter();
		const a = syncDevice(adapter);
		const b = syncDevice(adapter);
		const yaml = 'operonId: week051\ndatetimeModified: 2034-01-01T10:00:00';
		const task = '- [ ] Keep {{operonId:: child25}}';
		a.edit(task, yaml);
		b.edit(task + '\nExtra text', yaml);
		await a.indexer.fullReindex();
		const original = adapter.files.get(paths.manifestPath)!;
		const peer = (await publishSameContent(adapter, DEVICE_A_TIME)).manifestPayload;
		adapter.setFile(paths.manifestPath, original);
		b.marker.status = 'required';
		await b.indexer.loadCachedIndex();
		adapter.operations.length = 0;
		const edit = () => {
			b.edit(task.replace('Keep', 'Edit') + '\nExtra text', yaml);
			// A buffered watcher has not scheduled its reindex yet.
			b.indexer.notePendingSourceChange();
		};
		if (when === 'first-read') {
			const read = b.app.vault.read.bind(b.app.vault);
			b.app.vault.read = async file => {
				const text = await read(file);
				b.app.vault.read = read;
				b.edit(task.replace('Keep', 'Edit'), yaml);
				return text;
			};
		} else if (when === 'at-activation' || when === 'peer') {
			adapter.beforeProcess = path => {
				adapter.beforeProcess = null;
				if (when === 'peer') adapter.setFile(path, peer);
				else edit();
			};
		} else if (when === 'before-clear' || when === 'unload') {
			b.storage.clearIndexV8RecoveryRequired = async () => {
				b.marker.status = 'missing';
				if (when === 'unload') b.indexer.beginUnload();
				else edit();
			};
		} else {
			const match = b.store.manifestPayloadMatches.bind(b.store);
			b.store.manifestPayloadMatches = async payload => {
				b.store.manifestPayloadMatches = match;
				if (when === 'buffered-edit') edit();
				if (when === 'lost-shard') adapter.deleteFile(paths.rootPath + '/' + decodeIndexV8Manifest(original).shards[0].path);
				if (when === 'settings') {
					b.storage.getSettings = () => ({ ...DEFAULT_SETTINGS, excludedFolders: ['Other'] });
					b.indexer.invalidateV8Coherence();
				}
				return match(payload);
			};
		}
		await b.indexer.fullReindex();
		await (b.indexer as unknown as { syncRecovery: Promise<void> | null }).syncRecovery;
		check(b.indexer.getLiveReadAuthoritySnapshot().state !== 'verified', when);
		equal(b.marker.status, 'required', when);
		if (when !== 'before-clear' && when !== 'unload') {
			equal(adapter.files.get(paths.manifestPath), when === 'peer' ? peer : original, when);
		}
		if (when === 'first-read' || when === 'buffered-edit') check(b.counts.reads >= 2, when);
		a.indexer.stopIndexRecoveryOnUnload();
		b.indexer.stopIndexRecoveryOnUnload();
	}
}

async function testUntrustedSourceStats(): Promise<void> {
	const d = syncDevice(new IndexV8MemoryAdapter());
	await d.indexer.fullReindex();
	const active = await d.store.load();
	check(active.status === 'loaded');
	for (const invalid of ['zero-time', 'zero-size', 'rescan']) {
		const shard = active.shards.find(item => item.sources.length)!;
		const source = shard.sources[0];
		const stats = { mtimeMs: source.mtimeMs + 100, sizeBytes: source.sizeBytes };
		const candidate = await encodeIndexV8Shard(shard.shardId, [{ ...source, ...stats }]);
		const bad = await encodeIndexV8Shard(shard.shardId, [{
			...source,
			...(invalid === 'zero-time' ? { mtimeMs: 0 } : invalid === 'zero-size' ? { sizeBytes: 0 } : { native: { rescan: true as const } }),
		}]);
		const replace = (encoded: typeof bad) => buildIndexV8Manifest({
			...active.manifest, descriptors: active.manifest.shards.map(s => s.shardId === shard.shardId ? encoded.descriptor : s),
		});
		const payloads = new Map(active.shards.map(s => [s.shardId, stableCompactStringify(s)]));
		payloads.set(shard.shardId, bad.payload);
		const base = await validateIndexV8Snapshot((await replace(bad)).manifestPayload, payloads);
		const next = { manifest: (await replace(candidate)).manifest, shardPayloads: new Map([[shard.shardId, candidate.payload]]) };
		equal(differsOnlyInSourceStats(base, next, new Map([[source.path, stats]]), false), false, invalid);
	}
}

async function testMarkedRestart(): Promise<void> {
	for (const failure of ['unchanged-marker', 'failed-clear', 'invalid', 'late-loss', 'peer']) {
		const adapter = new IndexV8MemoryAdapter();
		const peer = syncDevice(adapter);
		const text = '- [ ] Synced {{operonId:: child19}}';
		if (failure === 'peer') peer.edit(text);
		await peer.indexer.fullReindex();
		const winner = adapter.files.get(paths.manifestPath)!;
		const d = syncDevice(adapter);
		d.marker.status = 'required';
		equal((await d.indexer.loadCachedIndex()).status, 'missing');
		adapter.operations.length = 0;
		if (failure === 'invalid') d.marker.status = 'invalid';
		if (failure === 'unchanged-marker') d.storage.clearIndexV8RecoveryRequired = async () => {};
		if (failure === 'failed-clear') d.storage.clearIndexV8RecoveryRequired = async () => { throw new Error('IO'); };
		if (failure === 'late-loss') d.storage.clearIndexV8RecoveryRequired = async () => {
			d.marker.status = 'missing';
			adapter.deleteFile(paths.rootPath + '/' + decodeIndexV8Manifest(winner).shards[0].path);
		};
		await d.indexer.fullReindex();
		await (d.indexer as unknown as { syncRecovery: Promise<void> | null }).syncRecovery;
		equal(d.indexer.getLiveReadAuthoritySnapshot().state, 'recovery-required', failure);
		equal(d.marker.status, failure === 'invalid' ? 'invalid' : 'required');
		equal(d.writer.getStatus().enabled, false);
		deepEqual(indexWrites(adapter), []);
		if (failure !== 'peer') continue;
		await d.advance(60_000);
		const matches = d.store.manifestPayloadMatches.bind(d.store);
		d.store.manifestPayloadMatches = async payload => {
			d.store.manifestPayloadMatches = matches;
			d.edit(text);
			await d.indexer.reindexFilePath(d.file.path);
			return matches(payload);
		};
		await d.indexer.retryIndexV8Recovery();
		equal(d.indexer.getIndexV8RuntimePhase(), 'idle', 'an edit during a focus check must wake recovery');
		check(d.indexer.getTask('child19'));
		equal(d.marker.status, 'missing');
		equal(adapter.files.get(paths.manifestPath), winner);
	}
}

function testCoordinatorRuntimePhases(): void {
	const coordinator = new IndexV8PersistenceCoordinator({
		commit: async () => { throw new Error('not used'); },
	}, {
		scheduler: {
			now: () => 0,
			setTimeout: () => 0,
			clearTimeout: () => {},
			delay: async () => {},
		},
	});
	equal(coordinator.getRuntimePhase(), 'idle');
	coordinator.setRuntimePhase('sync-settling');
	equal(coordinator.getRuntimePhase(), 'sync-settling');
	coordinator.setRuntimePhase('rebasing');
	equal(coordinator.getRuntimePhase(), 'rebasing');
	coordinator.setRuntimePhase('recovery-required');
	equal(coordinator.getRuntimePhase(), 'recovery-required');
	coordinator.setRuntimePhase('idle');
	equal(coordinator.getRuntimePhase(), 'recovery-required', 'recovery-required mode must be terminal for the session');
}

async function testBoundedSettleAndVerifiedPersistence(): Promise<void> {
	const stable = await snapshot(createSyntheticIndexData(8), BASE_TIME);
	const loaded = {
		status: 'loaded' as const,
		manifest: stable.manifest,
		manifestPayload: stable.manifestPayload,
		shards: stable.shards,
		validatedSnapshot: await validateIndexV8Snapshot(stable.manifestPayload, stable.shardPayloads),
		metrics: { manifestBytes: 1, shardBytes: 1, shardsRead: 32, totalMs: 1 },
	};
	const results = [
		{ status: 'incomplete' as const, retryable: true as const, snapshotId: stable.manifest.snapshotId, manifest: stable.manifest, manifestPayload: stable.manifestPayload, missingShardIds: ['00' as const], metrics: loaded.metrics },
		{ status: 'incomplete' as const, retryable: true as const, snapshotId: stable.manifest.snapshotId, manifest: stable.manifest, manifestPayload: stable.manifestPayload, missingShardIds: ['00' as const], metrics: loaded.metrics },
		{ status: 'incomplete' as const, retryable: true as const, snapshotId: stable.manifest.snapshotId, manifest: stable.manifest, manifestPayload: stable.manifestPayload, missingShardIds: ['00' as const], metrics: loaded.metrics },
		loaded,
		loaded,
	];
	let loadIndex = 0;
	const store = { load: async () => results[Math.min(loadIndex++, results.length - 1)] };
	let phase: 'idle' | 'sync-settling' | 'rebasing' | 'recovery-required' = 'idle';
	let primaryPersists = 0;
	const persistence = {
		getRuntimePhase: () => phase,
		setRuntimePhase: (next: typeof phase) => { phase = next; },
		isVerifiedBaseline: () => false,
		adoptVerifiedBaseline: () => {},
		persistPrimary: async (input: { sequence: number; committedAt: string }) => {
			primaryPersists += 1;
			return {
				status: 'committed' as const,
				mode: 'full' as const,
				sequence: input.sequence,
				snapshotId: `rebase-${input.sequence}`,
				committedAt: input.committedAt,
				dirtyShardCount: 32,
				shardsWritten: 32,
				shardsReused: 0,
				bytesWritten: 1,
			};
		},
		drain: async () => {},
		disable: () => {},
	};
	const storage = {
		getSettings: () => DEFAULT_SETTINGS,
	};
	const app = {
		vault: { getMarkdownFiles: () => [], getAbstractFileByPath: () => null },
		metadataCache: { getFileCache: () => null },
	} as unknown as App;
	let now = 10_000;
	const delays: number[] = [];
	let indexer!: OperonIndexer;
	const recoveryDirtyBatches: Array<{ paths: string[]; ids: string[] }> = [];
	persistence.persistPrimary = async (input: { sequence: number; committedAt: string }, dirty?: { dirtySourcePaths: ReadonlySet<string>; affectedOperonIds: ReadonlySet<string> }) => {
		primaryPersists += 1;
		if (dirty) recoveryDirtyBatches.push({ paths: [...dirty.dirtySourcePaths].sort(), ids: [...dirty.affectedOperonIds].sort() });
		return {
			status: 'committed' as const, mode: 'full' as const, sequence: input.sequence,
			snapshotId: `rebase-${input.sequence}`, committedAt: input.committedAt,
			dirtyShardCount: 32, shardsWritten: 32, shardsReused: 0, bytesWritten: 1,
		};
	};
	indexer = new OperonIndexer(
		app,
		storage as never,
		persistence as never,
		store as never,
		{
			now: () => now,
			delay: async delayMs => {
				delays.push(delayMs);
				now += delayMs;
				if (delays.length <= 2) {
					await (indexer as unknown as { persistIndex(options: object): Promise<void> }).persistIndex({
						dirtySourcePaths: [`Recovery-${delays.length}.md`],
						affectedOperonIds: [`recovery-${delays.length}`],
					});
				}
			},
		},
	);
	const recoveryMutable = indexer as unknown as {
		coherentWorkflowStatusSemanticsSignature: string;
		coherentIndexV8SemanticsSignature: string;
		coherenceBasis: 'unverified' | 'verified-full-scan';
		lastFullScanAt: string;
	};
	recoveryMutable.coherentWorkflowStatusSemanticsSignature = createSyntheticIndexData(1).workflowStatusSemanticsSignature;
	recoveryMutable.coherentIndexV8SemanticsSignature = buildIndexV8SemanticsSignature(DEFAULT_SETTINGS);
	recoveryMutable.coherenceBasis = 'verified-full-scan';
	recoveryMutable.lastFullScanAt = BASE_TIME;
	await indexer.observeIndexV8ManifestChange();
	deepEqual(delays, [1_000, 3_000, 7_000, 3_000]);
	equal(indexer.getIndexV8RuntimePhase(), 'idle');
	check(primaryPersists >= 1, 'stable settle must rebase current Markdown authority');
	check(recoveryDirtyBatches.some(batch => (
		batch.paths.includes('Recovery-1.md')
		&& batch.paths.includes('Recovery-2.md')
		&& batch.ids.includes('recovery-1')
		&& batch.ids.includes('recovery-2')
	)), 'recovery rebase must union changes received while settling');
}

async function testSecondCasLossWritesOneRecoveryMarker(): Promise<void> {
	const stable = await snapshot(createSyntheticIndexData(8), BASE_TIME);
	const loaded = {
		status: 'loaded' as const,
		manifest: stable.manifest,
		manifestPayload: stable.manifestPayload,
		shards: stable.shards,
		validatedSnapshot: await validateIndexV8Snapshot(stable.manifestPayload, stable.shardPayloads),
		metrics: { manifestBytes: 1, shardBytes: 1, shardsRead: 32, totalMs: 1 },
	};
	let phase: 'idle' | 'sync-settling' | 'rebasing' | 'recovery-required' = 'idle';
	let casLosses = 0;
	const persistence = {
		getRuntimePhase: () => phase,
		setRuntimePhase: (next: typeof phase) => { phase = next; },
		isVerifiedBaseline: () => false,
		adoptVerifiedBaseline: () => {},
		persistPrimary: async () => {
			casLosses += 1;
			throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'fixture second CAS loss');
		},
		disable: () => {},
	};
	const emergencyWrites: IndexData[] = [];
	let recoveryMarkerWrites = 0;
	const storage = {
		getSettings: () => DEFAULT_SETTINGS,
		loadIndex: async () => null,
		saveIndex: async (data: IndexData) => {
			emergencyWrites.push(structuredClone(data));
			return { jsonBytes: 1, stringifyMs: 0, writeMs: 0, queueWaitMs: 0, totalMs: 0 };
		},
		markIndexV8RecoveryRequired: async () => { recoveryMarkerWrites += 1; },
	};
	const app = {
		vault: { getMarkdownFiles: () => [], getAbstractFileByPath: () => null },
		metadataCache: { getFileCache: () => null },
	} as unknown as App;
	let now = 10_000;
	const indexer = new OperonIndexer(
		app,
		storage as never,
		persistence as never,
		{ load: async () => loaded } as never,
		{ now: () => now, delay: async delayMs => { now += delayMs; } },
	);
	await indexer.observeIndexV8ManifestChange();
	equal(casLosses, 2, 'recovery must stop after the second CAS loss');
	equal(indexer.getIndexV8RuntimePhase(), 'recovery-required');
	equal(emergencyWrites.length, 0, 'second CAS loss must not write an emergency cache snapshot');
	equal(recoveryMarkerWrites, 1, 'second CAS loss must seal one durable recovery marker');
}

async function testPreCoherentRecoveryAndUnloadCasAreFailSafe(): Promise<void> {
	let phase: 'idle' | 'sync-settling' | 'rebasing' | 'recovery-required' = 'idle';
	let loadCount = 0;
	const metrics = { manifestBytes: 0, shardBytes: 0, shardsRead: 0, totalMs: 0 };
	const store = {
		load: async () => loadCount++ === 0
			? { status: 'incomplete' as const, retryable: true as const, snapshotId: 'fixture', manifest: null, manifestPayload: '', missingShardIds: ['00' as const], metrics }
			: { status: 'invalid' as const, retryable: false as const, code: 'INVALID_SNAPSHOT' as const, metrics },
	};
	const persistence = {
		getRuntimePhase: () => phase,
		setRuntimePhase: (next: typeof phase) => { phase = next; },
		disable: () => {},
		drain: async () => {},
	};
	const storage = { getSettings: () => DEFAULT_SETTINGS };
	const app = {
		vault: { getMarkdownFiles: () => [], getAbstractFileByPath: () => null },
		metadataCache: { getFileCache: () => null },
	} as unknown as App;
	const preCoherent = new OperonIndexer(
		app,
		storage as never,
		persistence as never,
		store as never,
		{ now: () => 0, delay: async () => {} },
	);
	await preCoherent.observeIndexV8ManifestChange();
	equal(preCoherent.getIndexV8RuntimePhase(), 'idle', 'pre-coherent recovery failure must release sync-settling');

	phase = 'idle';
	let markerWrites = 0;
	const unloadPersistence = {
		...persistence,
		persistPrimary: async () => { throw new IndexV8StorageError('BASE_SNAPSHOT_CHANGED', 'unload CAS fixture'); },
	};
	const unloadStorage = {
		getSettings: () => DEFAULT_SETTINGS,
		markIndexV8RecoveryRequired: async () => {
			markerWrites += 1;
			throw new Error('fixture marker write failure');
		},
	};
	const unloadIndexer = new OperonIndexer(app, unloadStorage as never, unloadPersistence as never, store as never);
	const unloadMutable = unloadIndexer as unknown as {
		coherentWorkflowStatusSemanticsSignature: string;
		coherentIndexV8SemanticsSignature: string;
		coherenceBasis: 'unverified' | 'verified-full-scan';
		lastFullScanAt: string;
		persistIndex(options?: object): Promise<void>;
		pendingPersistData: unknown;
	};
	unloadMutable.coherentWorkflowStatusSemanticsSignature = buildWorkflowStatusSemanticsSignature(DEFAULT_SETTINGS.pipelines);
	unloadMutable.coherentIndexV8SemanticsSignature = buildIndexV8SemanticsSignature(DEFAULT_SETTINGS);
	unloadMutable.coherenceBasis = 'verified-full-scan';
	unloadMutable.lastFullScanAt = BASE_TIME;
	await unloadMutable.persistIndex({ dirtySourcePaths: ['Unload.md'] });
	await unloadIndexer.prepareForUnload();
	equal(markerWrites, 1);
	equal(unloadIndexer.getIndexV8RuntimePhase(), 'recovery-required', 'marker I/O failure must still seal the session terminal');
	equal(unloadMutable.pendingPersistData, null, 'unload must consume the pending snapshot');
}

async function testProductionCleanupIsBackgroundAndUnloadSafe(): Promise<void> {
	const callbacks = new Map<number, () => void>();
	const delays: number[] = [];
	const cleared: number[] = [];
	let nextHandle = 1;
	let runs = 0;
	const maintenance = startIndexV8CleanupMaintenance({
		run: async () => ++runs > 1 ? 'complete' : 'backlog',
		isActive: () => true,
		setTimeout: (callback, delayMs) => {
			const handle = nextHandle++;
			callbacks.set(handle, callback);
			delays.push(delayMs);
			return handle;
		},
		clearTimeout: handle => {
			cleared.push(handle);
			callbacks.delete(handle);
		},
		onError: error => { throw error; },
	});
	deepEqual(delays, [30_000]);
	callbacks.get(1)?.();
	await Promise.resolve();
	await Promise.resolve();
	deepEqual(delays, [30_000, 250]);
	callbacks.get(2)?.();
	await Promise.resolve();
	await Promise.resolve();
	equal(runs, 2);
	equal(callbacks.size, 2, 'executed timer records remain test-owned but no third timer is scheduled');
	maintenance.cancel();
	await maintenance.drain();

	const activityCallbacks = new Map<number, () => void>();
	const activityDelays: number[] = [];
	let activityHandle = 200;
	let activityRuns = 0;
	let activityMaintenance!: ReturnType<typeof startIndexV8CleanupMaintenance<number>>;
	activityMaintenance = startIndexV8CleanupMaintenance({
		run: async () => {
			activityRuns += 1;
			activityMaintenance.request();
			return 'backlog';
		},
		isActive: () => true,
		setTimeout: (callback, delayMs) => {
			const handle = activityHandle++;
			activityCallbacks.set(handle, callback);
			activityDelays.push(delayMs);
			return handle;
		},
		clearTimeout: handle => { activityCallbacks.delete(handle); },
		onError: error => { throw error; },
	});
	activityCallbacks.get(200)?.();
	await Promise.resolve();
	await Promise.resolve();
	deepEqual(activityDelays, [30_000, 30_000], 'activity during cleanup must restart quiet time before another batch');
	equal(activityRuns, 1);
	activityMaintenance.cancel();
	await activityMaintenance.drain();

	const cancelCallbacks = new Map<number, () => void>();
	const cancelBeforeRun = startIndexV8CleanupMaintenance({
		run: async () => 'complete',
		isActive: () => true,
		setTimeout: callback => {
			cancelCallbacks.set(99, callback);
			return 99;
		},
		clearTimeout: handle => {
			cleared.push(handle);
			cancelCallbacks.delete(handle);
		},
		onError: error => { throw error; },
	});
	cancelBeforeRun.cancel();
	await cancelBeforeRun.drain();
	check(cleared.includes(99));
	equal(cancelCallbacks.size, 0);

	let resolveActive!: () => void;
	const activeCallbacks = new Map<number, () => void>();
	const activeMaintenance = startIndexV8CleanupMaintenance({
		run: async () => {
			await new Promise<void>(resolve => { resolveActive = resolve; });
			return 'complete';
		},
		isActive: () => true,
		setTimeout: callback => {
			activeCallbacks.set(101, callback);
			return 101;
		},
		clearTimeout: handle => { activeCallbacks.delete(handle); },
		onError: error => { throw error; },
	});
	activeCallbacks.get(101)?.();
	activeMaintenance.cancel();
	let drained = false;
	const draining = activeMaintenance.drain().then(() => { drained = true; });
	await Promise.resolve();
	equal(drained, false, 'unload drain must wait for an in-flight cleanup');
	resolveActive();
	await draining;
	equal(drained, true);

	const mainSource = await readFile('main.ts', 'utf8');
	check(mainSource.includes('startIndexV8CleanupMaintenance({'));
	check(mainSource.includes('run: () => this.indexer.runIndexV8CleanupMaintenance()'));
	const indexerSource = await readFile('src/indexer/indexer.ts', 'utf8');
	check(indexerSource.includes("'index.v8.cleanup'"));
	check(mainSource.includes('await this.indexV8CleanupMaintenance?.drain();'));
	check(mainSource.includes('this.indexer.onIndexV8Persisted = () =>'));
	check(mainSource.indexOf('this.indexV8CleanupMaintenance?.cancel();')
		< mainSource.indexOf('await this.externalCalendarService?.destroy();'));
	const schedulerSource = await readFile('src/indexer/persistence/index-v8-maintenance-scheduler.ts', 'utf8');
	check(schedulerSource.includes('const MAX_BATCHES_PER_ACTIVATION = 8;'));
	check(schedulerSource.includes("result === 'restart-quiet'"));
	check(schedulerSource.includes('schedule(BACKLOG_CONTINUATION_MS)'));
}

async function run(): Promise<void> {
	await testTwoDevicesConvergeThroughCanonicalCas(true);
	await testTwoDevicesConvergeThroughCanonicalCas(false);
	await testManifestActivationRacePreservesRemoteWinner();
	await testIncompleteSnapshotProgression();
	await testConflictCopyNeverBecomesAuthority();
	await testTelemetryDoesNotExposeTaskContent();
	await testMetadataInventoryAndCleanupSafety();
	await testCleanupPlanSealingAndBudgets();
	await testCleanupSuppressionAndPartialStop();
	await testReusedShardFingerprintCache();
	await testEquivalentPublicationsConverge();
	await testRebuildVerifiesCurrentSnapshot();
	await testEquivalentPublicationGuards();
	await testBackgroundStartupScan();
	await testLocalManifestEcho();
	await testMonitorDuringCommit();
	await testRecoverInSession();
	await testPeerWhileHealthy();
	await testRecoveryWaitLifetime();
	await testRecoveryReadTimeouts();
	await testRecoveryReadAndShutdown();
	await testStartupRebuild();
	await testMarkedSourceStats();
	await testMarkedScanRaces();
	await testUntrustedSourceStats();
	await testMarkedRestart();
	await testMarkedContentDifferences();
	await testBoundedShardRestoration();
	await testRecoveryTriggersAndEdits();
	await testRecoveryBoundaries();
	await testRepairRaceAndEdit();
	await testRecoveryDrift();
	await testRetrySourceChange();
	await testFinalRetryQueuedEdit();
	await testLatePeerClock();
	await testRecoveryVerificationTimeouts();
	await testPeerBeforeMarkdown('mutation');
	await testPeerBeforeMarkdown('editor');
	testCoordinatorRuntimePhases();
	await testBoundedSettleAndVerifiedPersistence();
	await testSecondCasLossWritesOneRecoveryMarker();
	await testPreCoherentRecoveryAndUnloadCasAreFailSafe();
	await testProductionCleanupIsBackgroundAndUnloadSafe();
	console.log(JSON.stringify({
		ok: true,
		assertions,
		coverage: [
			'same-shard-cas-race',
			'cross-shard-cas-race',
			'manifest-activation-race',
			'incomplete-1-31-32-progression',
			'conflict-copy-not-authority',
			'telemetry-content-redaction',
			'metadata-only-inventory',
			'active-snapshot-only-alternate-cleanup',
			'sealed-cleanup-and-budgets',
			'invalid-manifest-cleanup-suppression',
			'cleanup-partial-stop-on-manifest-change',
			'mtime-gated-reused-shard-fingerprint',
			'equivalent-publications-and-incremental-follow-up',
			'full-rebuild-disk-integrity-and-late-winner',
			'pending-local-edit-and-invalid-provenance',
			'nonblocking-startup-scan-and-concurrent-writes',
			'local-manifest-echo-and-peer-revalidation',
			'monitor-and-edit-during-commit',
			'late-shard-recovery-without-restart',
			'peer-before-markdown-on-monitor-and-cas',
			'recovery-timeouts-late-events-and-cancellation',
			'edit-during-marker-clear-on-complete-and-incomplete-retries',
			'late-peer-clock-adoption-without-changing-remote-content',
			'recovery-verification-read-timeouts-and-late-results',
			'temporary-source-read-and-dirty-shutdown',
			'startup-rebuild-without-duplicate-scan',
			'marked-restart-content-native-duplicate-and-file-task-drift',
			'marked-restart-safe-file-and-inline-source-stat-recovery',
			'marked-restart-scan-edit-activation-clear-unload-and-peer-races',
			'marked-restart-invalid-stats-and-native-rescan',
			'bounded-missing-shard-restoration',
			'event-recovery-markdown-edits-and-notices',
			'marker-manual-repair-and-unload-boundaries',
			'preflight-winner-and-in-flight-edits',
			'verified-source-settings-and-marker-after-recovery',
			'peer-snapshot-before-local-markdown',
			'runtime-phase-terminal-emergency',
			'bounded-settle-and-markdown-rebase',
			'verified-persistence-only',
			'dirty-journal-union-during-recovery',
			'second-cas-loss-single-recovery-marker',
			'pre-coherent-and-unload-fail-safe',
			'background-cleanup-production-wiring',
		],
	}, null, 2));
}

declare global {
	var __operonIndexV8SyncTestRun: Promise<void> | undefined;
}

globalThis.__operonIndexV8SyncTestRun = run();
