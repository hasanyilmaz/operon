// Run from the plugin root: node scripts/compare-index-v8-recovery.mjs
// Default: historical comparison of two local tags. --worktree builds the current
// sources directly, without Git, and reports deterministic I/O and retry counts.
// These are characterization tests. A pass includes reproducing the known failures.
// Only synthetic notes and in-memory storage are used.
// stdout is JSON. The temporary source archives never become Git worktrees.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { build } from 'esbuild';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const versions = ['4.11.1', '4.11.2'];
const worktree = process.argv[2] === '--worktree';
if (process.argv.length !== (worktree ? 3 : 2)) throw new Error('Expected no arguments or --worktree');
const entry = `
	export { compareIndexV8Parity } from './src/indexer/persistence/index-v8-parity';
	export { TFile } from 'obsidian';
	export { OperonIndexer } from './src/indexer/indexer';
	export { getNativePropertyIndex } from './src/indexer/native-property-index';
	export { IndexV8PersistenceCoordinator } from './src/indexer/persistence/index-v8-persistence-coordinator';
	export { IndexV8Store } from './src/indexer/persistence/index-v8-store';
	export { IndexV8MemoryAdapter } from './scripts/index-v8-memory-adapter';
	export { OperonStorage } from './src/storage/operon-storage';
	export { buildOperonStoragePaths } from './src/storage/operon-storage-paths';
	export { DEFAULT_SETTINGS } from './src/types/settings';
	export { buildLivePropertyCatalogV1 } from './src/agent-runtime/runtime/catalog-builder';
	export { RuntimeLifecycleCoordinatorV1 } from './src/agent-runtime/runtime/lifecycle';
	export { RuntimeCoherentReadCoordinatorV1 } from './src/agent-runtime/runtime/coherent-read';
	export { LiveIndexContextProviderV1 } from './src/agent-runtime/runtime/context-provider';
	export { RuntimeSourceHydratorV1 } from './src/agent-runtime/runtime/context-source';
	export { RuntimeContextCursorCodecV1 } from './src/agent-runtime/runtime/context-cursor';
	export { ContextBridgeV1 } from './src/agent-runtime/runtime/context-bridge';
	export { createOperonAgentRuntimeFacadeV1 } from './src/agent-runtime/runtime/facade';
	export { decodeContextPackV1, decodeRuntimeHealthV1, decodeRuntimeDiagnosticsV1 } from './src/agent-runtime/contracts/v1/decode';
`;

async function loadRelease(temp, version) {
	const dir = path.join(temp, version);
	await mkdir(dir);
	const commit = execFileSync('git', ['rev-parse', '--verify', `refs/tags/${version}^{commit}`], { cwd: root, encoding: 'utf8' }).trim();
	const archive = execFileSync('git', ['archive', '--format=tar', commit,
		'src', 'i18n', 'manifest.json', 'package.json', 'package-lock.json',
		'scripts/test-support', 'scripts/index-v8-memory-adapter.ts'], { cwd: root, maxBuffer: 128 * 1024 * 1024 });
	execFileSync('tar', ['-xf', '-', '-C', dir], { input: archive });
	const json = async name => JSON.parse(await readFile(path.join(dir, name), 'utf8'));
	assert.equal((await json('manifest.json')).version, version);
	const lock = await json('package-lock.json');
	delete lock.version;
	delete lock.packages[''].version;
	return { version, commit, lock, api: await bundle(dir, path.join(dir, 'comparison.mjs')) };
}

async function bundle(dir, outfile) {
	await build({
		absWorkingDir: dir, stdin: { contents: entry, resolveDir: dir }, outfile,
		alias: { obsidian: path.join(dir, 'scripts/test-support/obsidian.ts') },
		nodePaths: [path.join(root, 'node_modules')], platform: 'node', format: 'esm',
		bundle: true, target: 'node18', define: { OPERON_AGENT_RUNTIME_PROBE_ENABLED: 'false' },
		banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" },
	});
	return import(pathToFileURL(outfile).href);
}

// The startup settle delays are immediate in virtual time. The three subsequent
// scheduled attempts and any read timeouts use an explicit clock, including ties.
function clock() {
	let now = 100_000;
	const queue = new Map();
	const scheduler = {
		now: () => now,
		delay: async ms => { now += ms; },
		schedule(ms, run) {
			const key = Symbol();
			queue.set(key, { due: now + ms, run });
			return () => queue.delete(key);
		},
	};
	async function advance(ms) {
		const target = now + ms;
		while (queue.size) {
			const [key, event] = [...queue].sort((a, b) => a[1].due - b[1].due)[0];
			if (event.due > target) break;
			queue.delete(key);
			now = event.due;
			await event.run();
		}
		now = Math.max(now, target);
	}
	return { scheduler, advance, queue };
}

function notes(sources, tasks) {
	let id = 0;
	return Array.from({ length: sources }, (_, i) => {
		const count = Math.floor(tasks / sources) + Number(i < tasks % sources);
		const body = Array.from({ length: count }, () =>
			`- [ ] Synthetic task {{operonId:: t${String(++id).padStart(6, '0')}}}`).join('\n') + '\n';
		return { path: i ? `Notes/Source-${i}.md` : 'Weekly/Week.md', body, mtime: 1_700_000_000_000 };
	});
}

const markerPayload = '{"version":1,"required":true}';
const appendedText = 'Edited after snapshot.\n';

function device(api, seed, { marked = false, changes = 0, mtimeOnly = false, taskEdit = false } = {}) {
	const adapter = new api.IndexV8MemoryAdapter();
	for (const [file, text] of seed.files) adapter.setFile(file, text, seed.mtimes.get(file));
	for (const folder of seed.folders) adapter.folders.add(folder);
	const paths = api.buildOperonStoragePaths('.obsidian', 'operon').runtime;
	const marker = paths.indexV8RecoveryRequiredPath;
	if (marked) adapter.setFile(marker, markerPayload, seed.after);
	const sources = new Map();
	const files = seed.notes.map(({ path, body, mtime }, i) => {
		const file = new api.TFile(path);
		let text = body;
		if (i < changes && !mtimeOnly) text = taskEdit ? body.replace('Synthetic', 'Divergent') : body + appendedText;
		file.stat = { ctime: mtime, mtime: i < changes ? seed.after + 1 : mtime, size: Buffer.byteLength(text) };
		sources.set(path, text);
		return file;
	});
	const counts = { enumerations: 0, markdownReads: 0 };
	const app = {
		vault: {
			configDir: '.obsidian', adapter,
			getMarkdownFiles: () => { counts.enumerations++; return files; },
			getAbstractFileByPath: name => files.find(file => file.path === name) ?? null,
			read: async file => { counts.markdownReads++; return sources.get(file.path); },
		},
		metadataCache: { getFileCache: () => null },
	};
	const storage = new api.OperonStorage(app);
	const settings = structuredClone(api.DEFAULT_SETTINGS);
	storage.getSettings = () => settings;
	api.getNativePropertyIndex(app).configure(settings);
	const store = new api.IndexV8Store(adapter.asDataAdapter(), paths.indexV8);
	const writer = new api.IndexV8PersistenceCoordinator(store);
	const time = clock();
	const indexer = new api.OperonIndexer(app, storage, writer, store, time.scheduler);
	const failures = [], notices = [];
	// File enumeration also occurs on a clean cache hit. Count full builds and
	// actual probes separately from enumeration and scheduled/cancelled timeouts.
	if (worktree) {
		for (const [method, key] of [['buildFullIndexState', 'fullScans'], ['probeRecovery', 'probes']]) {
			const run = indexer[method].bind(indexer);
			counts[key] = 0;
			indexer[method] = (...args) => { counts[key]++; return run(...args); };
		}
	}
	indexer.onIndexRecoveryNotice = kind => notices.push(kind);
	const persist = writer.persistPrimary.bind(writer);
	let projection;
	if (worktree) {
		const commit = store.commit.bind(store);
		store.commit = async (...args) => {
			const start = adapter.operations.length;
			counts.beforeCommitShardReads = shardReads(adapter.operations, paths.indexV8.shardsPath);
			const result = await commit(...args);
			counts.commitShardReads = shardReads(adapter.operations.slice(start), paths.indexV8.shardsPath);
			return result;
		};
	}
	writer.persistPrimary = async (...args) => {
		if (worktree && args[3]?.base.status === 'loaded') {
			projection = { input: args[0], base: args[3].base.validatedSnapshot };
		}
		try { return await persist(...args); }
		catch (error) {
			failures.push(error.code ?? error.name);
			throw error;
		}
	};
	return { adapter, paths, marker, sources, files, counts, storage, settings, store, writer,
		time, indexer, failures, notices, projection: () => projection };
}

// Real release lifecycle, coherence barrier, authority check, context projection
// and facade. Only the host ports for an idle synthetic vault are supplied here.
function runtime(api, d) {
	const { indexer, settings } = d;
	const catalog = api.buildLivePropertyCatalogV1(settings);
	assert.ok(catalog.ok);
	const source = new api.RuntimeSourceHydratorV1({
		read: async () => assert.fail('Unexpected source read in creation context'),
		onMismatch: async () => assert.fail('Unexpected source mismatch'),
	});
	const provider = new api.LiveIndexContextProviderV1(indexer,
		{ isPinned: () => false, getActiveTrackerTaskId: () => null }, source, () => settings, () => catalog.value);
	const bridge = new api.ContextBridgeV1(provider, () => catalog.value,
		new api.RuntimeContextCursorCodecV1(globalThis.crypto, new Uint8Array(32).fill(7)));
	const lifecycle = new api.RuntimeLifecycleCoordinatorV1();
	const releaseStartup = lifecycle.beginSettling();
	lifecycle.markReady();
	releaseStartup();
	const sessionId = randomUUID();
	const revision = () => ({
		contextRevision: {
			index: { sessionId, ...indexer.getIndexRevisionSource() },
			settingsFingerprint: 'a'.repeat(64), pinnedGeneration: 1, activeTrackerGeneration: 1,
			repeatSeriesRevision: 1, projectSerialGeneration: 1, projectSerialSignature: 'b'.repeat(64),
		},
		packageRevision: 'comparison',
	});
	const reads = new api.RuntimeCoherentReadCoordinatorV1(lifecycle, {
		now: Date.now, setTimer: setTimeout, clearTimer: clearTimeout, sampleRevision: revision,
		refreshSettings: async () => {}, settle: async () => { await indexer.awaitRamSettlement(); },
	});
	return api.createOperonAgentRuntimeFacadeV1(lifecycle, {
		revision, persistencePhase: () => indexer.getIndexV8RuntimePhase(),
		indexRecoveryStatus: phase => indexer.getIndexRecoveryStatus(phase),
		capabilityAvailability: id => id === 'context.build' ? { availability: 'available' } : undefined,
		buildContext: async request => {
			const result = await reads.execute({
				requestId: request.requestId, minimumConsistency: request.consistency,
				...(worktree ? { readInterruption: () => bridge.readInterruption() }
					: { isReadSettling: () => bridge.isReadSettling() }),
				read: current => bridge.buildContext(request, {
					revision: current.contextRevision,
					freshness: { source: 'live-runtime', observedAt: new Date().toISOString(), coherence: 'verified', settled: true },
				}),
			});
			if (worktree && !result.ok) {
				assert.equal(result.attempts, 0, 'No projection or retry on known index recovery');
				return { contractVersion: 1, requestId: request.requestId, kind: 'context-pack', ok: false,
					purpose: request.purpose, projection: request.projection, error: result.error, warnings: result.warnings };
			}
			assert.ok(result.ok, 'The outer coherence barrier must not produce the context error');
			assert.equal(result.attempts, 1, 'No transient RAM settlement expected here');
			return { ...result.value, warnings: [...result.warnings, ...result.value.warnings] };
		},
	});
}

function valid(result) {
	assert.ok(result.ok, JSON.stringify(result.issues?.slice(0, 3)));
}

async function observe(api, d, core) {
	const authority = d.indexer.getLiveReadAuthoritySnapshot();
	const before = { ...d.counts, operations: d.adapter.operations.length };
	const health = await core.system.health();
	const diagnostics = await core.system.diagnostics();
	const context = await core.context.build({
		contractVersion: 1, requestId: randomUUID(), kind: 'context', purpose: 'creation',
		projection: 'creation-context', consistency: 'live-verified',
	});
	valid(api.decodeRuntimeHealthV1(health));
	valid(api.decodeRuntimeDiagnosticsV1(diagnostics));
	valid(api.decodeContextPackV1(context));
	assert.deepEqual({ ...d.counts, operations: d.adapter.operations.length }, before, 'Runtime reads must not start index work');
	assert.equal(diagnostics.health.v8PersistencePhase, health.v8PersistencePhase);
	assert.deepEqual(diagnostics.health.warnings, health.warnings);
	assert.equal(diagnostics.health.freshness.coherence, health.freshness.coherence);
	assert.equal(diagnostics.health.freshness.settled, health.freshness.settled);
	assert.equal(diagnostics.health.contextRevision.index.durable.status, authority.durable.status);
	assert.equal(health.contextRevision.index.durable.status, authority.durable.status);
	assert.ok(health.ok && health.admission.reads && health.admission.writes);
	assert.equal(health.lifecyclePhase, 'ready');
	const recovery = worktree && authority.state === 'recovery-required';
	assert.equal(health.freshness.coherence, recovery ? 'unverified' : 'verified');
	assert.equal(health.freshness.settled, !recovery);
	assert.deepEqual(diagnostics.warnings, health.warnings);
	assert.equal(health.warnings.length, recovery ? 1 : 0);
	if (recovery) {
		assert.equal(health.warnings[0].code, context.error.code);
		assert.equal(health.warnings[0].message, context.error.reason);
	}
	assert.equal(authority.settled, true);
	assert.ok(!('plan' in context));
	return {
		authority: authority.state, durable: authority.durable.status, phase: health.v8PersistencePhase,
		health: health.lifecyclePhase, freshness: health.freshness.coherence,
		warnings: health.warnings.length, context: context.ok ? 'ok' : context.error.code,
		...(!context.ok ? { action: context.error.action, retryable: context.error.retryable, reason: context.error.reason } : {}),
	};
}

async function manualRepair(api, seed) {
	const d = await start(api, seed, {});
	const clear = d.storage.clearIndexV8RecoveryRequired.bind(d.storage);
	d.storage.clearIndexV8RecoveryRequired = async () => { throw new Error('test marker failure'); };
	assert.equal((await d.indexer.repairIndexV8FromMarkdown()).status, 'failed');
	const failed = await observe(api, d, d.core);
	assert.equal(failed.context, 'index-review-required');
	assert.equal(d.writer.getStatus().enabled, false);
	assert.ok(d.adapter.files.has(d.marker));
	assert.equal(d.time.queue.size, 0);
	d.storage.clearIndexV8RecoveryRequired = clear;
	assert.equal((await d.indexer.repairIndexV8FromMarkdown()).status, 'applied');
	assertAvailable(await observe(api, d, d.core), d);
	d.indexer.stopIndexRecoveryOnUnload();
	return { failed: failed.context, afterRepair: 'verified' };
}

async function seedFrom(api, sources, tasks) {
	const records = notes(sources, tasks);
	const d = device(api, { notes: records, files: [], folders: [] });
	await d.indexer.fullReindex();
	const base = await d.store.load();
	assert.equal(base.status, 'loaded');
	assert.equal(base.manifest.shards.length, 32);
	assert.equal(base.manifest.totals.taskInstanceCount, tasks);
	assert.equal(base.manifest.totals.sourceCount, sources);
	const seed = {
		notes: records, files: new Map(d.adapter.files), folders: new Set(d.adapter.folders),
		mtimes: new Map(d.adapter.mtimes), after: Date.parse(base.manifest.committedAt) + 1,
	};
	const core = runtime(api, d);
	assert.equal((await observe(api, d, core)).context, 'ok');
	// A marker appears on disk without the warm session entering recovery itself.
	d.adapter.setFile(d.marker, markerPayload, seed.after);
	// No file events have reached the warm session yet. Model the same four
	// edits as the restart case without telling the RAM index to refresh.
	for (const file of d.files.slice(0, 4)) {
		d.sources.set(file.path, d.sources.get(file.path) + appendedText);
		file.stat.mtime = seed.after + 1;
		file.stat.size = Buffer.byteLength(d.sources.get(file.path));
	}
	seed.warmBeforeEvents = await observe(api, d, core);
	assert.equal(seed.warmBeforeEvents.context, 'ok');
	d.indexer.stopIndexRecoveryOnUnload();
	return seed;
}

async function start(api, seed, options) {
	return boot(api, device(api, seed, options));
}

async function boot(api, d) {
	const marked = d.adapter.files.has(d.marker);
	const cached = await d.indexer.loadCachedIndex();
	assert.equal(cached.status, marked ? 'missing' : 'loaded');
	if (marked) assert.equal(cached.fallbackReason, 'recovery-required');
	if (marked && worktree) assert.equal(d.indexer.getLiveReadAuthoritySnapshot().recoveryStatus, 'recovering');
	if (cached.status === 'loaded' && !cached.requiresFullReindex) await d.indexer.reconcileV8StartupSources();
	else await d.indexer.fullReindex();
	d.indexer.recoverStartupV8IfNeeded(cached.fallbackReason);
	// Same synchronization seam as testMarkedRestart. No fabricated index state.
	await d.indexer.syncRecovery;
	await d.indexer.flushPendingPersist();
	return { ...d, core: runtime(api, d) };
}

const writeOperation = /^(write|process|rename|remove|copy|mkdir):/;
const writes = d => d.adapter.operations.filter(op => writeOperation.test(op));

function assertRecovery(observation, d) {
	assert.equal(observation.authority, 'recovery-required');
	assert.equal(observation.phase, 'recovery-required');
	assert.equal(observation.durable, 'recovery-required');
	if (worktree) {
		assert.equal(observation.context, d.notices.includes('manual') ? 'index-review-required' : 'index-recovering');
	} else {
		assert.equal(observation.context, 'live-settling');
		assert.equal(observation.reason, 'The live RAM index is not a verified read authority yet.');
	}
	assert.equal(observation.retryable, !worktree);
	assert.equal(observation.action, worktree ? 'do-not-retry' : 'wait-and-retry');
	assert.equal(d.writer.getStatus().enabled, false);
	assert.ok(d.adapter.files.has(d.marker));
}

function assertBlocked(observation, d, seed) {
	assertRecovery(observation, d);
	assert.deepEqual(d.failures, ['BASE_SNAPSHOT_CHANGED', 'RECOVERY_CONTENT_MISMATCH']);
	assert.deepEqual(writes(d), []);
	assert.deepEqual(d.adapter.files, new Map(seed.files).set(d.marker, seed.files.get(d.marker) ?? markerPayload));
}

function assertAvailable(observation, d) {
	assert.equal(observation.authority, 'verified');
	assert.equal(observation.durable, 'available');
	assert.equal(observation.phase, 'idle');
	assert.equal(observation.context, 'ok');
	assert.equal(d.adapter.files.has(d.marker), false);
	assert.equal(d.writer.getStatus().enabled, true);
	const active = d.adapter.files.get(d.paths.indexV8.manifestPath);
	assert.ok(active && d.writer.isVerifiedBaseline(active));
	assert.equal(d.indexer.getIndexRevisionSource().durable.snapshotId, JSON.parse(active).snapshotId);
}

// Counts exclude seed creation and test-only parity inspection. A shard
// publication is a rename, while adapter writes include staging and cleanup.
function shardReads(operations, path) {
	return operations.filter(op => op.startsWith('readBinary:' + path + '/') || op.startsWith('read:' + path + '/')).length;
}

function costs(d) {
	const { manifestPath, shardsPath } = d.paths.indexV8;
	const operations = d.adapter.operations;
	return {
		...d.counts,
		manifestReads: operations.filter(op => op === 'read:' + manifestPath).length,
		shardReads: shardReads(operations, shardsPath),
		shardPublications: operations.filter(op => op.startsWith('rename:') && op.includes('->' + shardsPath + '/')).length,
		manifestWrites: operations.filter(op => op === 'process:' + manifestPath || op === 'write:' + manifestPath).length,
		markerRemovals: operations.filter(op => op === 'remove:' + d.marker).length,
		writeOperations: writes(d).length,
	};
}

// Assess the submitted projection against the old verified base. Do this
// after recovery so the oracle cannot change its timing or trigger a disk read.
async function differences(api, d) {
	const { input, base } = d.projection();
	const result = await api.compareIndexV8Parity(input.indexData, base, Date.parse(input.committedAt),
		input.sourceStats, input.nativeSources);
	return result.mismatches.map(item => item.dimension);
}

async function verifyRestart(api, d, seed) {
	const active = await d.store.load();
	assert.equal(active.status, 'loaded');
	assert.equal(await d.storage.inspectIndexV8RecoveryRequired(), 'missing');
	const sourceStats = new Map(d.files.map(f => [f.path, f.stat]));
	for (const source of active.shards.flatMap(shard => shard.sources)) {
		const stat = sourceStats.get(source.path);
		assert.equal(source.sizeBytes, stat.size);
		assert.equal(source.mtimeMs, stat.mtime);
	}
	const notes = d.files.map(file => ({ path: file.path, body: d.sources.get(file.path), mtime: file.stat.mtime }));
	const reopened = await start(api, { ...seed, notes, files: d.adapter.files, folders: d.adapter.folders, mtimes: d.adapter.mtimes }, {});
	assertAvailable(await observe(api, reopened, reopened.core), reopened);
	assert.deepEqual(writes(reopened), []);
	assert.equal(reopened.counts.markdownReads, 0);
	reopened.indexer.stopIndexRecoveryOnUnload();
}

async function restartCase(api, seed, options) {
	const d = await start(api, seed, options);
	const initial = await observe(api, d, d.core);
	const blocked = options.marked && options.changes > 0 && (!worktree || options.taskEdit);
	if (blocked) {
		assertBlocked(initial, d, seed);
		assert.equal(d.indexer.recovery?.waitingForMarkdown, seed.files.get(d.paths.indexV8.manifestPath));
	} else {
		assertAvailable(initial, d);
		if (!worktree || !options.marked || !options.changes) assert.deepEqual(d.failures, []);
		if (!options.changes) assert.deepEqual(writes(d), options.marked ? ['remove:' + d.marker] : []);
	}
	const startup = costs(d);
	for (const [ms, expected] of [[9999, 0], [1, 1], [20000, 2], [29999, 2], [1, 3]]) {
		await d.time.advance(ms);
		if (blocked) {
			assert.equal(d.indexer.recovery?.attempt, expected);
			assert.deepEqual(d.notices, expected === 3 ? ['manual'] : []);
		}
	}
	const final = await observe(api, d, d.core);
	if (worktree && blocked) {
		assert.equal(initial.context, 'index-recovering');
		assert.equal(final.context, 'index-review-required');
	} else assert.deepEqual(final, initial);
	if (blocked) assertBlocked(final, d, seed);
	const total = costs(d);
	assert.equal(total.enumerations, startup.enumerations);
	assert.equal(total.markdownReads, startup.markdownReads);
	assert.equal(total.shardReads, startup.shardReads);
	const measurement = {};
	if (worktree) {
		assert.equal(total.fullScans, startup.fullScans);
		assert.equal(total.probes, blocked ? 3 : 0);
		if (options.marked && options.changes) {
			measurement.mismatches = await differences(api, d);
			if (blocked) assert.ok(measurement.mismatches.includes('task-instances'));
			else {
				assert.deepEqual(measurement.mismatches, ['source-metadata']);
				assert.equal(total.fullScans, 1);
				assert.equal(total.markdownReads, seed.notes.length);
				assert.equal(total.markerRemovals, 1);
				assert.equal(total.manifestWrites, 1);
				assert.equal(total.beforeCommitShardReads, 64);
				assert.equal(total.shardReads - total.beforeCommitShardReads - total.commitShardReads, 32);
				assert.deepEqual(d.notices, []);
				await verifyRestart(api, d, seed);
			}
		} else if (!options.marked && !options.changes) {
			assert.equal(total.fullScans, 0);
			assert.equal(total.markdownReads, 0);
			assert.equal(total.shardReads, 32);
		}
		measurement.startup = startup;
		measurement.total = total;
	}
	assert.equal(d.time.queue.size, 0);
	d.indexer.stopIndexRecoveryOnUnload();
	return { ...final, failures: d.failures, notices: d.notices, writes: writes(d).length, ...measurement };
}

async function supplyOriginal(d, seed) {
	const original = seed.notes[0];
	d.sources.set(original.path, original.body);
	d.files[0].stat.mtime = original.mtime;
	d.files[0].stat.size = Buffer.byteLength(original.body);
	await d.indexer.reindexFilePath(original.path, { notify: false });
}

// Drop the scheduled callback, then fire the same retry hook used on window focus.
async function lostCallback({ api, version }, seed, taskEdit = false) {
	const d = await start(api, seed, { marked: true, changes: 1, taskEdit });
	assert.equal(d.time.queue.size, 1);
	d.time.queue.clear();
	await supplyOriginal(d, seed);
	await d.time.advance(10_000);
	await d.indexer.retryIndexV8Recovery();
	await d.indexer.syncRecovery;
	const observation = await observe(api, d, d.core);
	if (version === '4.11.1') assertBlocked(observation, d, seed);
	else assertAvailable(observation, d);
	d.indexer.stopIndexRecoveryOnUnload();
	return observation;
}

async function lateMarkdown(api, seed, taskEdit = false) {
	const d = await start(api, seed, { marked: true, changes: 1, taskEdit });
	await d.time.advance(60_000);
	assertBlocked(await observe(api, d, d.core), d, seed);
	await supplyOriginal(d, seed);
	await d.indexer.retryIndexV8Recovery();
	const observation = await observe(api, d, d.core);
	assertAvailable(observation, d);
	assert.deepEqual(d.adapter.files, seed.files);
	assert.deepEqual(writes(d), ['remove:' + d.marker]);
	d.indexer.stopIndexRecoveryOnUnload();
	return observation;
}

// Hold only the last manifest comparison, never a write. Let the scheduled
// read exceed 60 s, then deliver its real answer, then simulate a focus event.
async function delayedLastRead({ version, api }, seed, markdownDuringRead = false) {
	const d = await start(api, seed, { marked: true, changes: markdownDuringRead ? 1 : 4, taskEdit: worktree });
	await d.time.advance(30_000);
	assert.equal(d.indexer.recovery.attempt, 2);
	const matches = d.store.manifestPayloadMatches.bind(d.store);
	let release;
	const pending = new Promise(resolve => { release = resolve; });
	let entered = false;
	d.store.manifestPayloadMatches = async payload => {
		d.store.manifestPayloadMatches = matches;
		entered = true;
		await pending;
		return matches(payload);
	};
	let completed = false;
	const finalAttempt = d.time.advance(30_000).then(() => { completed = true; });
	await nextTurn();
	assert.ok(entered, 'The third retry must check the unchanged manifest');
	if (markdownDuringRead) await supplyOriginal(d, seed);
	const beforeTimeout = costs(d);
	await d.time.advance(60_001);
	await nextTurn();
	if (markdownDuringRead) {
		await finalAttempt;
		assertAvailable(await observe(api, d, d.core), d);
		release();
		await nextTurn();
		assert.deepEqual(d.notices, []);
		assert.deepEqual(writes(d), ['remove:' + d.marker]);
		assert.equal(d.time.queue.size, 0);
		d.indexer.stopIndexRecoveryOnUnload();
		return { recovered: true, notices: d.notices };
	}
	assert.deepEqual(costs(d), beforeTimeout, 'timing out must not trigger more index work');
	const timedOut = completed;
	const atDeadline = [...d.notices];
	assert.deepEqual(atDeadline, worktree ? ['manual'] : [], 'notify on final timeout without a focus event');
	release();
	await finalAttempt;
	await nextTurn();
	const afterReply = [...d.notices];
	assert.equal(timedOut, version !== '4.11.1');
	assert.deepEqual(afterReply, timedOut ? atDeadline : ['manual']);
	assertBlocked(await observe(api, d, d.core), d, seed);
	if (worktree) {
		const details = await d.indexer.getIndexV8Diagnostics();
		assert.ok(details.codes.includes('RECOVERY_READ_TIMEOUT'));
		assert.ok(!details.codes.includes('RECOVERY_CONTENT_MISMATCH'));
		assert.equal(d.time.queue.size, 0);
	}
	await d.indexer.retryIndexV8Recovery();
	assert.deepEqual(d.notices, ['manual']);
	assertBlocked(await observe(api, d, d.core), d, seed);
	if (worktree) {
		const details = await d.indexer.getIndexV8Diagnostics();
		assert.ok(details.codes.includes('RECOVERY_CONTENT_MISMATCH'));
		assert.ok(!details.codes.includes('RECOVERY_READ_TIMEOUT'));
		// The same manifest can outlive a shard. Never present an obsolete mismatch as the current cause.
		const shard = JSON.parse(d.adapter.files.get(d.paths.indexV8.manifestPath)).shards[0];
		d.adapter.deleteFile(d.paths.indexV8.rootPath + '/' + shard.path);
		const incomplete = await d.indexer.getIndexV8Diagnostics();
		assert.equal(incomplete.manifestStatus, 'incomplete');
		assert.ok(!incomplete.codes.includes('RECOVERY_CONTENT_MISMATCH'));
		assert.equal(costs(d).shardReads, beforeTimeout.shardReads, 'diagnostics and focus must not reload shards');
	}
	d.indexer.stopIndexRecoveryOnUnload();
	return { timedOut, atDeadline, afterReply, afterFocus: [...d.notices] };
}

// Publish another complete snapshot between removing the marker and verifying
// the active base. Interruption must preserve the winner and the restored marker.
async function peerDuringClear(api, seed) {
	const peer = device(api, { ...seed, files: [] }, { changes: 1, taskEdit: true });
	await peer.indexer.fullReindex();
	const d = device(api, seed, { marked: true });
	const manifest = d.paths.indexV8.manifestPath;
	const winner = peer.adapter.files.get(manifest);
	assert.ok(winner && winner !== seed.files.get(manifest));
	const clear = d.storage.clearIndexV8RecoveryRequired.bind(d.storage);
	d.storage.clearIndexV8RecoveryRequired = async () => {
		await clear();
		for (const [file, text] of peer.adapter.files) d.adapter.setFile(file, text, peer.adapter.mtimes.get(file));
	};
	const { core } = await boot(api, d);
	assertRecovery(await observe(api, d, core), d);
	assert.equal(d.adapter.files.get(manifest), winner);
	assert.equal(await d.storage.inspectIndexV8RecoveryRequired(), 'required');
	assert.equal(costs(d).markerRemovals, 1);
	assert.ok(writes(d).every(op => op.includes(d.marker)), 'Local recovery may only touch the marker');
	assert.equal(d.time.queue.size, 1);
	await d.indexer.prepareForUnload();
	assert.equal(d.time.queue.size, 0);
	assert.deepEqual(d.notices, []);
	const { files, mtimes, folders } = d.adapter;
	assert.equal(files.get(manifest), winner);
	assert.ok(files.has(d.marker));
	const disk = { ...seed, files, mtimes, folders };
	// No synthetic marker injection or retained in-memory baseline on restart.
	const reopened = await start(api, disk, {});
	assertBlocked(await observe(api, reopened, reopened.core), reopened, disk);
	assert.ok((await differences(api, reopened)).includes('task-instances'));
	const note = seed.notes[0];
	reopened.sources.set(note.path, peer.sources.get(note.path));
	reopened.files[0].stat = { ...peer.files[0].stat };
	await reopened.indexer.reindexFilePath(note.path, { notify: false });
	await reopened.time.advance(10_000);
	assertAvailable(await observe(api, reopened, reopened.core), reopened);
	assert.equal(reopened.adapter.files.get(manifest), winner);
	assert.deepEqual(reopened.indexer.getTaskSnapshot('t000001'), peer.indexer.getTaskSnapshot('t000001'));
	assert.deepEqual(writes(reopened), ['remove:' + reopened.marker]);
	assert.equal(reopened.time.queue.size, 0);
	peer.indexer.stopIndexRecoveryOnUnload();
	reopened.indexer.stopIndexRecoveryOnUnload();
	return { winnerPreserved: true, markerRestored: true, afterLateMarkdown: 'verified' };
}

// The marker is local to each device. Replay real manifest events, focus and
// cold starts with independent file clocks. The winner must not bounce back.
async function alternatingClocks(api, seed) {
	let a = await start(api, seed, {});
	let b = await start(api, seed, { marked: true, changes: 1, mtimeOnly: true });
	assert.equal(costs(b).manifestWrites, 1);
	const manifest = b.paths.indexV8.manifestPath;
	const winner = b.adapter.files.get(manifest);
	for (let turn = 0; turn < 4; turn++) {
		for (const [file, text] of b.adapter.files) {
			if (file !== b.marker) a.adapter.setFile(file, text, b.adapter.mtimes.get(file));
		}
		a.adapter.operations.length = 0;
		await a.indexer.observeIndexV8ManifestChange();
		await a.indexer.retryIndexV8Recovery();
		await a.indexer.flushPendingPersist();
		assertAvailable(await observe(api, a, a.core), a);
		assert.deepEqual(writes(a), []);
		const { files, mtimes, folders } = a.adapter;
		a.indexer.stopIndexRecoveryOnUnload();
		const local = turn % 2 ? { changes: 1, mtimeOnly: true } : {};
		const reopened = await start(api, { ...seed, files, mtimes, folders }, local);
		assertAvailable(await observe(api, reopened, reopened.core), reopened);
		assert.deepEqual(writes(reopened), []);
		assert.equal(reopened.adapter.files.get(manifest), winner);
		assert.ok(reopened.indexer.isIndexedSourceCurrent(reopened.files[0]));
		assert.ok(await reopened.indexer.verifyStartupIndex());
		await reopened.indexer.flushPendingPersist();
		assert.deepEqual(writes(reopened), [], 'optional startup verification must not echo a device clock');
		a = b;
		b = reopened;
	}
	// A same-size edit must not be hidden by clock reconciliation.
	const edited = device(api, { ...seed, files: b.adapter.files, folders: b.adapter.folders, mtimes: b.adapter.mtimes });
	const file = edited.files[0];
	const text = edited.sources.get(file.path).replace('Synthetic', 'Different');
	assert.equal(Buffer.byteLength(text), file.stat.size);
	edited.sources.set(file.path, text);
	file.stat.mtime += 1000;
	await boot(api, edited);
	assert.equal(costs(edited).manifestWrites, 1);
	assert.ok(edited.indexer.getTask('t000001').description.includes('Different'));
	for (const d of [a, b, edited]) d.indexer.stopIndexRecoveryOnUnload();
	return { restarts: 4, counterWrites: 0, sameSizeTaskEditSaved: true };
}

async function editDuringClockAdoption(api, seed) {
	const a = await start(api, seed, {});
	const b = await start(api, seed, { marked: true, changes: 1, mtimeOnly: true });
	for (const [file, text] of b.adapter.files) a.adapter.setFile(file, text, b.adapter.mtimes.get(file));
	const winner = b.adapter.files.get(b.paths.indexV8.manifestPath);
	const matches = a.store.manifestPayloadMatches.bind(a.store);
	let edited = false;
	a.store.manifestPayloadMatches = async payload => {
		const result = await matches(payload);
		if (!edited && a.indexer.getIndexV8RuntimePhase() === 'rebasing') {
			edited = true;
			const path = a.files[0].path;
			a.sources.set(path, a.sources.get(path).replace('Synthetic', 'Different'));
			a.indexer.notePendingSourceChange();
		}
		return result;
	};
	a.adapter.operations.length = 0;
	await a.indexer.observeIndexV8ManifestChange();
	assert.ok(edited);
	assertRecovery(await observe(api, a, a.core), a);
	assert.equal(a.adapter.files.get(a.paths.indexV8.manifestPath), winner);
	assert.equal(costs(a).manifestWrites, 0);
	assert.ok(!a.writer.isVerifiedBaseline(winner));
	a.indexer.stopIndexRecoveryOnUnload();
	b.indexer.stopIndexRecoveryOnUnload();
	return { winnerPreserved: true };
}

async function compare(releases) {
	const [previous, current] = releases;
	const large = await seedFrom(previous.api, 782, 7418);
	const small = await seedFrom(previous.api, 4, 8);
	const cases = [
		['clean', large, {}],
		['marker only', large, { marked: true }],
		['four changed notes only', large, { changes: 4 }],
		['marker and four changed notes', large, { marked: true, changes: 4 }],
		['marker and one mtime change only', small, { marked: true, changes: 1, mtimeOnly: true }],
	];
	if (worktree) cases.push(['marker and changed task', small, { marked: true, changes: 1, taskEdit: true }]);
	const results = [];
	for (const [scenario, seed, options] of cases) {
		const baseline = await restartCase(previous.api, seed, options);
		const result = { scenario, sources: seed.notes.length, [previous.version]: baseline };
		if (current) {
			result[current.version] = await restartCase(current.api, seed, options);
			assert.deepEqual(result[current.version], baseline, scenario);
		}
		results.push(result);
	}
	const late = {}, delayed = {}, lost = {};
	for (const release of releases) {
		late[release.version] = await lateMarkdown(release.api, small, worktree);
		delayed[release.version] = await delayedLastRead(release, small);
		lost[release.version] = await lostCallback(release, small, worktree);
	}
	if (current) assert.deepEqual(late[current.version], late[previous.version]);
	// The original release scenarios remain unchanged. Current timing tests use a real task edit.
	const extra = worktree ? {
		manualRepair: await manualRepair(previous.api, small),
		markdownDuringFinalRead: await delayedLastRead(previous, small, true),
		peerDuringClear: await peerDuringClear(previous.api, small),
		alternatingClocks: await alternatingClocks(previous.api, small),
		editDuringClockAdoption: await editDuringClockAdoption(previous.api, small),
	} : {};
	console.log(JSON.stringify({
		releases: releases.map(({ version, commit }) => ({ version, commit })),
		seedVersion: previous.version, sources: large.notes.length, tasks: 7418, shards: 32,
		warmBeforeEvents: large.warmBeforeEvents,
		restarts: results, lateMarkdown: late, delayedFinalRead: delayed, lostCallback: lost,
		...extra,
	}, null, 2));
}

const tmp = await mkdtemp(path.join(tmpdir(), 'operon-index-comparison-'));
const debug = console.debug;
try {
	console.debug = console.error;
	if (worktree) {
		await compare([{ version: 'worktree', api: await bundle(root, path.join(tmp, 'current.mjs')) }]);
	} else {
		const releases = [];
		for (const version of versions) releases.push(await loadRelease(tmp, version));
		assert.deepEqual(releases[0].lock, releases[1].lock);
		await compare(releases);
	}
} finally {
	console.debug = debug;
	await rm(tmp, { recursive: true, force: true });
}
