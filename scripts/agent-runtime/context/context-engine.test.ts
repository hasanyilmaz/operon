import { testSemanticCheckboxChannels } from './semantic-checkbox-channels';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { TFile, type App } from 'obsidian';
import { OperonIndexer } from '../../../src/indexer/indexer';
import { RuntimeCoherentReadCoordinatorV1 } from '../../../src/agent-runtime/runtime/coherent-read';
import { RuntimeLifecycleCoordinatorV1 } from '../../../src/agent-runtime/runtime/lifecycle';
import {
	decodeContextRequestV1,
	decodeContextPackV1,
	decodeEntityResolveRequestV1,
	decodeEntityResolutionResultV1,
	decodeRelationshipRequestV1,
	decodeRelationshipResultV1,
	decodeTaskGetRequestV1,
	decodeTaskGetResultV1,
	decodeTaskQueryRequestV1,
	decodeTaskQueryResultV1,
} from '../../../src/agent-runtime/contracts/v1/decode';
import { decodeTaskFilterQueryResultExtensionV1 as decodeTaskFilterQueryResultV1 } from '../../../src/agent-runtime/extensions/task-workflows-v1';
import { structuredErrorV1 } from '../../../src/agent-runtime/contracts/v1/primitives';
import type { ContextRevisionV1 } from '../../../src/agent-runtime/contracts/v1/identity';
import type {
	ContextRequestV1,
	TaskQueryRequestV1,
} from '../../../src/agent-runtime/contracts/v1/context';
import { buildLivePropertyCatalogV1 } from '../../../src/agent-runtime/runtime/catalog-builder';
import { ContextBridgeV1 } from '../../../src/agent-runtime/runtime/context-bridge';
import { RuntimeContextCursorCodecV1 } from '../../../src/agent-runtime/runtime/context-cursor';
import {
	validateContextRequestV1,
	validateEntityResolveRequestV1,
	validateRelationshipRequestV1,
	validateTaskGetRequestV1,
	validateTaskQueryRequestV1,
} from '../../../src/agent-runtime/runtime/context-request-validator';
import {
	LiveIndexContextProviderV1,
	type IndexContextReadPortV1,
} from '../../../src/agent-runtime/runtime/context-provider';
import { RuntimeSourceHydratorV1 } from '../../../src/agent-runtime/runtime/context-source';
import { readLosslessYamlListField } from '../../../src/core/yaml-fields';
import type { IndexedTask, IndexedTaskInstance } from '../../../src/types/fields';
import { DEFAULT_SETTINGS, type OperonSettings } from '../../../src/types/settings';

declare global {
	var __operonAgentRuntimeContextTestRun: Promise<void> | undefined;
}

globalThis.__operonAgentRuntimeContextTestRun = Promise.resolve().then(run);

async function run(): Promise<void> {
	await testRecoveryReads();
	await testSemanticCheckboxQuery();
	testProductionRequestValidatorParity();
	const fixture = createFixture();
	await testEntityTaskAndRelationships(fixture);
	await testLegacyMinuteDatetimeRead(createFixture());
	await testReminderItemHydration(createFixture());
	await testReminderItemHydrationBounds();
	await testWritableFieldHydration(createFixture());
	await testFileTaskWritableFieldHydration(createFixture());
	await testWritableFieldBulkRefusal(createFixture());
	await testQueryCursorAndTamper(fixture);
	await testSavedFilterQuery(fixture);
	await testQueryBuildsCatalogOnce();
	await testFinderProjectRootAmbiguity();
	testRelatedReferencesRejectDuplicateIds();
	await testPaginationBeyondFiveHundred();
	await testContextProjections(fixture);
	await testExactMultiTaskMutationReadiness(fixture);
	await testPlacementCandidates(fixture);
	await testSourceDrift(fixture);
	await testDerivedIndexFieldsDoNotCauseSourceDrift();
	testLosslessTrackerHydration();
	await testRelationshipContractAtHardLimit();
	console.log('Agent Runtime Context Engine tests passed');
}

async function testRecoveryReads(): Promise<void> {
	const { index, bridge, execution, readCounts } = createFixture();
	const selector = { kind: 'operon-id', operonId: 'root001' } as const;
	for (const recoveryStatus of ['recovering', 'review-required'] as const) {
		Object.assign(index, { getLiveReadAuthoritySnapshot: () => ({
			state: 'recovery-required', recoveryStatus, ramGeneration: 3,
		}) });
		for (const consistency of ['live-verified', 'best-effort'] as const) {
			const base = () => ({ contractVersion: 1 as const, requestId: webcrypto.randomUUID(), consistency });
			const results = await Promise.all([
				bridge.buildContext({ ...base(), kind: 'context', purpose: 'creation', projection: 'creation-context' }, execution),
				bridge.resolveEntity({ ...base(), kind: 'entity-resolve', selector }, execution),
				bridge.getTask({ ...base(), kind: 'task-get', selector }, execution),
				bridge.queryTasks({ ...base(), kind: 'task-query' }, execution),
				bridge.filterQueryTasks({ ...base(), kind: 'task-filter-query', filterSetId: 'saved' }, execution),
				bridge.findTasks({ ...base(), kind: 'task-finder' }, execution),
				bridge.getRelationships({ ...base(), kind: 'relationship', selector }, execution),
			]);
			for (const result of results) {
				assert.ok(!result.ok);
				assert.equal(result.error.code, `index-${recoveryStatus}`);
				assert.equal(result.error.action, 'do-not-retry');
				assert.equal(result.error.retryable, false);
				if ('freshness' in result) {
					assert.equal(result.freshness.coherence, 'unverified');
					assert.equal(result.freshness.settled, false);
				}
			}
			assert.equal(readCounts.size, 0);
		}
	}
}

async function testSemanticCheckboxQuery(): Promise<void> {
	const fixture = createFixture();
	const { settings } = fixture;
	const pipeline = settings.pipelines[0];
	const open = pipeline.statuses.find(status => !status.isFinished && !status.isCancelled);
	const cancelled = pipeline.statuses.find(status => status.isCancelled);
	const done = pipeline.statuses.find(status => status.isFinished);
	assert.ok(open && cancelled && done);
	const file = Object.assign(Object.create(TFile.prototype) as TFile, {
		path: 'Semantic.md', name: 'Semantic.md', basename: 'Semantic', extension: 'md',
		stat: { mtime: 1, ctime: 1, size: 1_000 },
	});
	const prefix = Array.from({ length: 16 }, (_, index) => (
		taskLine(`Task ${index}`, `s${String(index).padStart(6, '0')}`, `${pipeline.name}.${open.label}`, '', '')
	));
	let content = '';
	let pendingRead: Promise<void> | undefined;
	const app = {
		vault: {
			getAbstractFileByPath: () => file,
			read: async () => { await pendingRead; return content; },
		},
	} as unknown as App;
	const indexer = new OperonIndexer(app, { getSettings: () => settings } as never);
	// Keep this in-memory fixture out of the persistence queue; scans and revisions are real.
	Object.assign(indexer, { coherenceBasis: 'verified-full-scan', persistIndex: async () => undefined });
	let mismatches = 0;
	let sourceReads = 0;
	let changeAgainAfterMismatch = false;
	const source = new RuntimeSourceHydratorV1({
		read: async () => {
			sourceReads += 1;
			return { content, mtimeMs: 1, sizeBytes: 1_000, stable: true };
		},
		onMismatch: async filePath => {
			mismatches += 1;
			await indexer.reindexFilePath(filePath, { notify: false });
			if (changeAgainAfterMismatch) content = content.replace('Changed task', 'Changed task again');
		},
	});
	const catalog = buildLivePropertyCatalogV1(settings);
	assert.ok(catalog.ok);
	const provider = new LiveIndexContextProviderV1(
		indexer,
		{ isPinned: () => false, getActiveTrackerTaskId: () => null },
		source,
		() => settings,
		() => catalog.value,
	);
	const bridge = new ContextBridgeV1(provider, () => catalog.value,
		new RuntimeContextCursorCodecV1(webcrypto as unknown as Crypto, new Uint8Array(32).fill(7)));
	const lifecycle = new RuntimeLifecycleCoordinatorV1();
	const releaseStartup = lifecycle.beginSettling();
	lifecycle.markReady();
	releaseStartup();
	const coordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
		now: () => Date.now(),
		setTimer: (callback, delay) => setTimeout(callback, delay),
		clearTimer: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
		refreshSettings: async () => undefined,
		settle: async () => { await indexer.awaitRamSettlement(); },
		sampleRevision: () => ({
			contextRevision: {
				...fixture.execution.revision,
				index: { ...fixture.execution.revision.index, ramGeneration: indexer.getGeneration() },
			},
			packageRevision: 'test',
		}),
	});
	const query = (limit: number, consistency: 'live-verified' | 'best-effort' = 'live-verified', cursor?: string, filePath?: string) => coordinator.execute({
		minimumConsistency: consistency,
		readInterruption: () => bridge.readInterruption(),
		read: revision => bridge.queryTasks({
			contractVersion: 1, requestId: 'semantic-checkbox', kind: 'task-query',
			consistency, limit, ...(cursor ? { cursor } : {}), ...(filePath ? { filters: { filePath } } : {}),
		}, {
			...fixture.execution, revision: revision.contextRevision,
			freshness: { ...fixture.execution.freshness, coherence: consistency === 'live-verified' ? 'verified' : 'settling', settled: consistency === 'live-verified' },
		}),
	});
	const getById = (operonId: string) => coordinator.execute({
		minimumConsistency: 'live-verified',
		readInterruption: () => bridge.readInterruption(),
		read: revision => bridge.getTask({
			contractVersion: 1, requestId: webcrypto.randomUUID(), kind: 'task-get', consistency: 'live-verified',
			selector: { kind: 'operon-id', operonId },
			include: ['source-markdown', 'writable-fields'],
		}, { ...fixture.execution, revision: revision.contextRevision }),
	});

	// Real YAML scalars, including a mapped key, must round-trip through both source paths.
	const mappings = settings.keyMappings;
	settings.keyMappings = mappings.map(mapping => mapping.canonicalKey === 'operonId'
		? { ...mapping, visiblePropertyName: 'Task: ID' } : mapping);
	const locateFile = () => source.resolveTaskAtLocator({
		locator: { representation: 'file', filePath: file.path }, keyMappings: settings.keyMappings, resolveCheckbox: () => 'open',
	});
	for (const [line, id] of [
		['operonId: 1234567', '1234567'],
		['operonId:\n  1234567', '1234567'],
		['"Task: ID": # header\n\n  # comment\n  7654321 # task', '7654321'],
		['{operonId: 1234567}', '1234567'],
		['{operonId: # task # one\n  # comment\n  1234567, note: "literal :# text"}', '1234567'],
		['# header\n{extra: {operonId: 1111111}, "Task: ID": 7654321, tags: [one, two]}', '7654321'],
		["{note: 'operonId: 9999999', 'Task: ID':\n  1000000}", '1000000'],
		['"Task: ID": 9999999 # task', '9999999'],
		["'Task: ID': 1000000", '1000000'],
		['operonId: 1234567\n"Task: ID": "1234567"', '1234567'],
		['operonId: abc1234\n"Task: ID": " "', 'abc1234'],
		['operonId: "1234567"', '1234567'],
		["operonId: '0123456'", '0123456'],
		['operonId: "12345e2"', '12345e2'],
	] as const) {
		const header = line.includes('{') ? line : line + '\ntags: [one, two]';
		content = ['---', ...header.split('\n'), '---', 'Body'].join('\r\n');
		await indexer.reindexFilePath(file.path, { notify: false });
		const generation = indexer.getGeneration();
		assert.equal(indexer.getTaskSnapshot(id)?.fieldValues.operonId, id, line);
		const before = sourceReads;
		const page = await query(1);
		assert.ok(page.ok && page.value.ok, JSON.stringify({ line, attempts: page.attempts, mismatches }));
		assert.deepEqual(page.value.tasks.map(task => task.identity.operonId), [id]);
		assert.equal(page.attempts, 1);
		assert.equal(sourceReads - before, 1);
		source.invalidatePath(file.path);
		const exact = await getById(id);
		assert.ok(exact.ok && exact.value.ok, line);
		assert.equal(exact.attempts, 1);
		assert.equal(exact.value.task.sourceMarkdown, content);
		assert.equal(sourceReads - before, 2);
		assert.equal((await locateFile())?.operonId, id);
		assert.equal(indexer.getGeneration(), generation);
		assert.equal(mismatches, 0);
	}
	const unsafe = ['[1234567]', 'true', '0123456', '001234567', '12345e2', '1e6', '0x12d687', '+1234567', '1234567.0'];
	for (const header of [
		...unsafe.map(value => 'operonId: ' + value),
		...unsafe.map(value => 'operonId:\n  ' + value),
		...unsafe.map(value => '{operonId: ' + value + ', extra: {operonId: 1234567}}'),
		'{note: "operonId: 1000000", operonId: 1e6, nested: {operonId: 1000000}}',
		'{operonId: 1234567, "Task: ID": 7654321}',
		'{operonId: 1234567, operonId: 1234567}',
		'{other: &ref\n  1234567, operonId: *ref}',
		'operonId:\n  1e6 # 1000000',
		'\u00a0operonId:\n  1234567\noperonId: 001234567',
		'? operonId\n: 1e6\nx: "a\noperonId:\n  1000000\n  b"',
		'operonId: 1e6\n# comment\u2028operonId: 1000000',
		'operonId: 1234567\n"Task: ID": [7654321]',
		'"Task: ID": 1234567\noperonId: 0123456',
		'operonId: 7654321\n"Task: ID": 1234567',
	]) {
		const decoy = header.startsWith('{') ? '' : '\nextra:\n  operonId: 1234567';
		content = '---\n' + header + decoy + '\n---\noperonId: 1234567';
		await indexer.reindexFilePath(file.path, { notify: false });
		assert.equal(await locateFile(), null, header);
		const result = await query(1);
		assert.ok(result.ok && result.value.ok && !result.value.tasks.length, header);
	}
	assert.equal(mismatches, 0);
	settings.keyMappings = mappings.map(mapping => mapping.canonicalKey === 'operonId'
		? { ...mapping, visiblePropertyName: 'Task: 1234567 ID' } : mapping);
	content = '---\n{"Task: 1234567 ID": 7654321}\n---';
	assert.equal((await locateFile())?.operonId, '7654321');
	settings.keyMappings = mappings.map(mapping => mapping.canonicalKey === 'operonId'
		? { ...mapping, visiblePropertyName: 'estimate' } : mapping);
	content = '---\nestimate: 1234567\n---';
	assert.equal(await locateFile(), null, 'A canonical field cannot become a task ID through a display name');
	settings.keyMappings = mappings;
	console.log('Numeric YAML identity passed: query, exact read, mapped property, raw scalar and locator');

	// A duplicate on the first task outside the page used to force both reads to reindex.
	const tagRows = [
		'- [ ] Agent #agent #pojem #agent #pojem #LLM #llm {{operonId:: z000029}}',
		'- [ ] Hub #a/b #a/b {{tags:: #hub, a/b; #vízia}} {{tags:: hub; last}} {{operonId:: z000030}}',
	];
	content = [...Array.from({ length: 28 }, (_, i) => `- [ ] Task {{operonId:: s${String(i).padStart(6, '0')}}}`), ...tagRows].join('\n');
	await indexer.reindexFilePath(file.path, { notify: false });
	const tagGeneration = indexer.getGeneration();
	for (const limit of [28, 29, 30]) {
		const before = sourceReads;
		const page = await query(limit, 'live-verified', undefined, file.path);
		assert.ok(page.ok && page.value.ok, JSON.stringify({ limit, attempts: page.attempts, mismatches }));
		assert.equal(page.value.tasks.length, limit);
		assert.equal(page.attempts, 1);
		assert.equal(sourceReads - before, 1);
	}
	for (const [i, tags] of [['agent', 'pojem', 'LLM', 'llm'], ['a/b', 'hub', 'vízia', 'last']].entries()) {
		source.invalidatePath(file.path);
		const result = await getById(i === 0 ? 'z000029' : 'z000030');
		assert.ok(result.ok && result.value.ok);
		assert.equal(result.attempts, 1);
		assert.equal(result.value.task.sourceMarkdown, tagRows[i]);
		assert.deepEqual(result.value.task.writableFields?.find(field => field.canonicalKey === 'tags')?.value, tags);
		const located = await source.resolveTaskAtLocator({
			locator: result.value.task.locator, keyMappings: settings.keyMappings, resolveCheckbox: () => 'open',
		});
		assert.deepEqual(located?.tags, tags);
		assert.equal(located?.fieldValues.tags, undefined);
	}
	assert.equal(indexer.getGeneration(), tagGeneration);
	assert.equal(mismatches, 0);

	const previousDefinitions = settings.inlinePropertyDefinitions;
	settings.keyMappings.push({ canonicalKey: 'customText', visiblePropertyName: 'Custom Text', type: 'text', sync: 'yes', enabled: true, isSystem: false });
	settings.inlinePropertyDefinitions = { version: 1, entries: [{ sourceName: 'Custom Text', type: 'text', encoding: 'vault-v1' }] };
	for (const extra of ['{{tags:: only; #only}}', '{{pinned:: true}}', '{{other:: unmanaged}}', '{{custom text:: A\\u000AB}}']) {
		content = `- [ ] Item {{operonId:: z000017}} ${extra}`;
		await indexer.reindexFilePath(file.path, { notify: false });
		const generation = indexer.getGeneration();
		const result = await query(1);
		assert.ok(result.ok && result.value.ok, extra);
		assert.equal(result.attempts, 1);
		assert.equal(indexer.getGeneration(), generation);
	}
	assert.equal(mismatches, 0);
	assert.equal(indexer.getTaskSnapshot('z000017')?.fieldValues.customText, 'A\nB');
	content = content.replace('A\\u000AB', 'A\\u000AC');
	const editedText = await query(1);
	assert.ok(editedText.ok && editedText.value.ok);
	assert.equal(editedText.attempts, 2);
	assert.equal(mismatches, 1);
	assert.equal(indexer.getTaskSnapshot('z000017')?.fieldValues.customText, 'A\nC');
	mismatches = 0;
	settings.keyMappings.pop();
	settings.inlinePropertyDefinitions = previousDefinitions;
	console.log('Inline source projection passed: repeated tags, mixed fields, exact reads and page boundaries');

	for (const [fields, marker, expected] of [
		[`{{status:: ${pipeline.name}.${cancelled.label}}}`, ' ', 'cancelled'],
		[`{{status:: ${pipeline.name}.${done.label}}}`, ' ', 'done'],
		[`{{status:: ${pipeline.name}.${open.label}}} {{dateCancelled:: 2026-01-01}}`, 'x', 'open'],
		['{{dateCancelled:: 2026-01-01}} {{dateCompleted:: 2026-01-01}}', ' ', 'cancelled'],
		['{{dateCompleted:: 2026-01-01}}', ' ', 'done'],
		['', 'x', 'done'],
	] as const) {
		content = [...prefix, `- [${marker}] Terminal task {{operonId:: z000017}} ${fields}`].join('\n');
		await indexer.reindexFilePath(file.path, { notify: false });
		assert.equal(indexer.getTaskSnapshot('z000017')?.checkbox, expected);
		const generation = indexer.getGeneration();
		const small = await query(16);
		assert.ok(small.ok && small.value.ok, JSON.stringify(small));
		assert.equal(indexer.getGeneration(), generation);
		const large = await query(17);
		assert.equal(large.ok, true, JSON.stringify({
			error: !large.ok && large.error.code, attempts: large.attempts,
			generationDelta: indexer.getGeneration() - generation,
		}));
		if (!large.ok) return;
		assert.equal(large.value.ok, true);
		assert.equal(large.value.ok && large.value.tasks.length, 17);
		assert.equal(large.attempts, 1);
		assert.equal(indexer.getGeneration(), generation);
		assert.equal(mismatches, 0);
	}
	// A real source change must still reindex and retry, not be accepted as stable.
	content = content.replace('Terminal task', 'Changed task');
	const generation = indexer.getGeneration();
	const changed = await query(17);
	assert.ok(changed.ok && changed.value.ok);
	assert.equal(changed.attempts, 2);
	assert.equal(indexer.getGeneration(), generation + 1);
	assert.equal(mismatches, 1);
	assert.ok(changed.value.tasks.some(task => task.description === 'Changed task'));

	// Pagination and both read consistencies must verify the affected final task.
	content = ['---', 'operonId: 1234567', '---', ...prefix.slice(1), `- [ ] Terminal task #one #one {{tags:: one; two}} {{operonId:: z000017}} {{status:: ${pipeline.name}.${cancelled.label}}}`].join('\n');
	await indexer.reindexFilePath(file.path, { notify: false });
	mismatches = 0;
	for (const consistency of ['live-verified', 'best-effort'] as const) {
		const generation = indexer.getGeneration();
		const ids: string[] = [];
		let cursor: string | undefined;
		do {
			const page = await query(1, consistency, cursor);
			assert.ok(page.ok && page.value.ok, JSON.stringify(page));
			assert.equal(page.attempts, 1);
			ids.push(...page.value.tasks.map(task => task.identity.operonId));
			cursor = page.value.page.nextCursor;
			assert.ok(ids.length <= 17, 'Cursor must advance without duplicates');
		} while (cursor);
		assert.equal(new Set(ids).size, 17);
		assert.ok(ids.includes('z000017'));
		assert.equal(indexer.getGeneration(), generation);
		assert.equal(mismatches, 0);
	}

	const channelGeneration = indexer.getGeneration();
	await testSemanticCheckboxChannels(async request => {
		source.invalidatePath(file.path);
		assert.ok(request.consistency === 'live-verified' || request.consistency === 'best-effort');
		const result = await query(request.limit ?? 17, request.consistency, request.cursor);
		assert.ok(result.ok);
		assert.equal(result.attempts, 1);
		return result.value;
	});
	assert.equal(indexer.getGeneration(), channelGeneration);
	assert.equal(mismatches, 0);

	// Both adapters must recover while a real RAM scan is awaiting its source read.
	await testSemanticCheckboxChannels(async request => {
		let releaseRead!: () => void;
		pendingRead = new Promise<void>(resolve => { releaseRead = resolve; });
		const indexing = indexer.reindexFilePath(file.path, { notify: false });
		assert.equal(indexer.getLiveReadAuthoritySnapshot().state, 'settling');
		const timer = setTimeout(releaseRead, 0);
		try {
			assert.ok(request.consistency === 'live-verified' || request.consistency === 'best-effort');
			const result = await query(request.limit ?? 17, request.consistency, request.cursor);
			assert.ok(result.ok && result.value.ok, JSON.stringify(result));
			assert.equal(result.attempts, request.consistency === 'best-effort' ? 2 : 1);
			assert.equal(result.value.freshness.coherence, request.consistency === 'live-verified' ? 'verified' : 'settling');
			return result.value;
		} finally {
			clearTimeout(timer);
			releaseRead();
			await indexing;
			pendingRead = undefined;
		}
	}, true);
	assert.equal(mismatches, 0);
	for (const state of ['unverified', 'unloading'] as const) {
		const guarded = createFixture();
		Object.assign(guarded.index, { getLiveReadAuthoritySnapshot: () => ({ state, ramGeneration: 3 }) });
		assert.equal(guarded.bridge.readInterruption(), undefined);
		for (const consistency of ['live-verified', 'best-effort'] as const) {
			const result = await guarded.bridge.queryTasks({
				contractVersion: 1, requestId: 'guarded', kind: 'task-query', consistency,
			}, guarded.execution);
			assert.ok(!result.ok);
			assert.equal(result.error.code, 'live-settling');
			assert.equal(guarded.readCounts.size, 0, 'Invalid authority never reaches source hydration');
		}
	}
	console.log('Transient RAM authority regressions passed: 4 channel reads, 4 terminal guards, 28 recovery cases');

	// A one-task vault with mapped status/date names has no hidden result-count boundary.
	const originalMappings = settings.keyMappings;
	const aliases: Record<string, string> = { status: 'State', dateCancelled: 'Cancelled', dateCompleted: 'Completed' };
	settings.keyMappings = originalMappings.map(mapping => aliases[mapping.canonicalKey]
		? { ...mapping, visiblePropertyName: aliases[mapping.canonicalKey] }
		: mapping);
	for (const [fields, expected] of [
		[`{{State:: ${pipeline.name}.${cancelled.label}}}`, 'cancelled'],
		[`{{State:: ${pipeline.name}.${done.label}}}`, 'done'],
		['{{State:: Unknown.Missing}} {{Cancelled:: 2026-01-01}}', 'cancelled'],
		['{{State:: Unknown.Missing}} {{Completed:: 2026-01-01}}', 'done'],
		['{{State:: Unknown.Missing}}', 'open'],
	] as const) {
		content = `- [ ] Terminal task {{operonId:: z000017}} ${fields}`;
		await indexer.reindexFilePath(file.path, { notify: false });
		const generation = indexer.getGeneration();
		for (const consistency of ['live-verified', 'best-effort'] as const) {
			source.invalidatePath(file.path);
			const result = await query(1, consistency);
			assert.ok(result.ok && result.value.ok, JSON.stringify({ fields, result }));
			assert.equal(result.value.tasks.length, 1);
			assert.equal(result.value.tasks[0].checkbox, expected);
			assert.equal(result.attempts, 1);
			assert.equal(indexer.getGeneration(), generation);
			assert.equal(mismatches, 0);
		}
	}
	settings.keyMappings = originalMappings;

	// Exercise the same direct hydration call used before a Runtime mutation.
	const original = `- [ ] Terminal task {{operonId:: z000017}} {{status:: ${pipeline.name}.${cancelled.label}}} {{dateCancelled:: 2026-01-01}} #before`;
	for (const [label, before, after] of [
		['description', original, original.replace('Terminal task', 'Edited task')],
		['checkbox', '- [ ] Terminal task {{operonId:: z000017}}', '- [x] Terminal task {{operonId:: z000017}}'],
		['status', original, original.replace(cancelled.label, done.label)],
		['date', original, original.replace('2026-01-01', '2026-01-02')],
		['tags', original, original.replace('#before', '#after')],
		['tag order', original + ' #after #before', original.replace('#before', '#after #before')],
		['tag field', original + ' {{tags:: a; b}}', original + ' {{tags:: a; c}}'],
		['numeric File Task identity', '---\noperonId: 1234567\n---', '---\noperonId: 1234568\n---'],
		['identity', original, original.replace('z000017', 'z000018')],
	] as const) {
		content = before;
		await indexer.reindexFilePath(file.path, { notify: false });
		mismatches = 0;
		const task = indexer.getTaskSnapshot(before.startsWith('---') ? '1234567' : 'z000017');
		assert.ok(task);
		const generation = indexer.getGeneration();
		const hydrate = () => source.hydrate({ task, keyMappings: settings.keyMappings,
			pipelines: settings.pipelines, ramGeneration: generation, includeSourceMarkdown: false });
		assert.equal((await hydrate()).ok, true, label);
		content = after;
		const stale = await hydrate();
		assert.deepEqual(stale, { ok: false, reason: 'source-invalid' }, label);
		assert.equal(mismatches, 1, label);
		assert.equal(indexer.getGeneration(), generation + 1, label);
		const recovered = await query(1);
		assert.ok(recovered.ok && recovered.value.ok, label);
		assert.equal(recovered.attempts, 1, label);
		assert.equal(mismatches, 1, label);
		assert.equal(content, after, 'Source verification must never write Markdown');
	}

	// Both failed attempts must remain bounded when an external writer keeps changing the source.
	content = original;
	await indexer.reindexFilePath(file.path, { notify: false });
	mismatches = 0;
	content = original.replace('Terminal task', 'Changed task');
	changeAgainAfterMismatch = true;
	const driftingGeneration = indexer.getGeneration();
	const drifting = await query(1);
	changeAgainAfterMismatch = false;
	assert.equal(drifting.ok, false);
	assert.equal(!drifting.ok && drifting.error.code, 'live-settling');
	assert.equal(drifting.attempts, 2);
	assert.equal(mismatches, 2);
	assert.equal(indexer.getGeneration(), driftingGeneration + 2);
	console.log('Semantic checkbox regressions passed: precedence, aliases, single task, cursor, both consistencies, nine source edits, bounded drift');

}

async function testLegacyMinuteDatetimeRead(fixture: Fixture): Promise<void> {
	const legacyDatetime = '2026-07-31T22:00';
	const root = fixture.index.getTaskSnapshot('root001');
	assert.ok(root);
	root.fieldValues['datetimeStart'] = legacyDatetime;
	const lines = fixture.sources.get('Tasks.md')?.split('\n');
	assert.ok(lines);
	lines[0] += ` {{datetimeStart:: ${legacyDatetime}}}`;
	fixture.sources.set('Tasks.md', lines.join('\n'));

	const result = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-legacy-minute-datetime',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
		include: ['source-markdown', 'writable-fields'],
	}, fixture.execution);
	assert.equal(result.ok, true);
	if (!result.ok) return;
	assert.equal(result.task.datetimes.start, legacyDatetime);
	assert.match(result.task.sourceMarkdown ?? '', /\{\{datetimeStart:: 2026-07-31T22:00\}\}/u);
	assert.equal(
		result.task.writableFields?.find(field => field.canonicalKey === 'datetimeStart')?.value,
		legacyDatetime,
		'Legacy minute-precision storage must remain readable without an implicit repair write.',
	);
	assert.equal(decodeTaskGetResultV1(result).ok, true);
}

function testLosslessTrackerHydration(): void {
	const mappings = structuredClone(DEFAULT_SETTINGS.keyMappings);
	assert.deepEqual(readLosslessYamlListField({ trackers: null }, 'trackers', mappings), {
		ok: true,
		value: '',
	});
	assert.deepEqual(readLosslessYamlListField({
		trackers: [
			'2026-07-27T09:00:00/2026-07-27T10:00:00',
			'2026-07-27T10:00:00/2026-07-27T11:00:00',
		],
	}, 'trackers', mappings), {
		ok: true,
		value: [
			'2026-07-27T09:00:00/2026-07-27T10:00:00',
			'2026-07-27T10:00:00/2026-07-27T11:00:00',
		].join('; '),
	});
	assert.deepEqual(readLosslessYamlListField({
		trackers: ['2026-07-27T09:00:00/2026-07-27T10:00:00', { truncated: true }],
	}, 'trackers', mappings), { ok: false });
	const aliasMappings = mappings.map(mapping => mapping.canonicalKey === 'trackers'
		? { ...mapping, visiblePropertyName: 'Trackers' }
		: mapping);
	assert.deepEqual(readLosslessYamlListField({
		trackers: '2026-07-27T09:00:00/2026-07-27T10:00:00',
		Trackers: '2026-07-27T10:00:00/2026-07-27T11:00:00',
	}, 'trackers', aliasMappings), { ok: false });
}

async function testFinderProjectRootAmbiguity(): Promise<void> {
	const fixture = createFixture();
	fixture.index.markDuplicate('root001');
	const result = await fixture.bridge.findTasks({
		contractVersion: 1,
		requestId: 'finder-duplicate-project-root',
		kind: 'task-finder',
		consistency: 'live-verified',
		project: { mode: 'tree', rootOperonId: 'root001' },
	}, fixture.execution);
	assert.equal(result.ok, false);
	assert.equal(!result.ok && result.error.code, 'ambiguous-selector');
}

function testRelatedReferencesRejectDuplicateIds(): void {
	const fixture = createFixture();
	const root = fixture.index.getTaskSnapshot('root001');
	assert.ok(root);
	root.fieldValues['related'] = 'child01';
	assert.deepEqual(
		fixture.provider.buildRelationships(root, { kinds: ['related'], depth: 0 })
			.explicit.map(relation => relation.targetOperonId),
		['child01'],
	);
	fixture.index.markDuplicate('child01');
	assert.deepEqual(
		fixture.provider.buildRelationships(root, { kinds: ['related'], depth: 0 }).explicit,
		[],
		'exact operonId references must fail closed when the ID is duplicated',
	);

	for (const [operonId, filePath, reference] of [
		['path001', 'References/Exact path.md', 'References/Exact path.md'],
		['name001', 'References/Exact name.md', 'Exact name'],
	] as const) {
		fixture.index.addTask({
			...task(operonId, reference, 0, '', '', ''),
			primary: { format: 'inline', filePath, lineNumber: 0 },
		});
		fixture.index.markDuplicate(operonId);
		root.fieldValues['related'] = reference;
		assert.deepEqual(
			fixture.provider.buildRelationships(root, { kinds: ['related'], depth: 0 }).explicit,
			[],
			`${reference} must fail closed when its candidate ID is duplicated`,
		);
	}
}

function testProductionRequestValidatorParity(): void {
	const base = {
		contractVersion: 1,
		requestId: 'validator-parity',
		consistency: 'live-verified',
	};
	const matrices: Array<{
		portable: (value: unknown) => { ok: boolean };
		runtime: (value: unknown) => { ok: boolean };
		values: unknown[];
	}> = [
		{
			portable: decodeEntityResolveRequestV1,
			runtime: validateEntityResolveRequestV1,
			values: [
				{ ...base, kind: 'entity-resolve', selector: { kind: 'operon-id', operonId: 'root001' } },
				{ ...base, requestId: 'invalid request', kind: 'entity-resolve', selector: { kind: 'operon-id', operonId: 'root001' } },
				{ ...base, kind: 'entity-resolve', selector: { kind: 'operon-id', operonId: 'INVALID' } },
				{ ...base, kind: 'entity-resolve', selector: { kind: 'search', query: 'task', limit: 501 } },
			],
		},
		{
			portable: decodeTaskGetRequestV1,
			runtime: validateTaskGetRequestV1,
			values: [
				{ ...base, kind: 'task-get', selector: { kind: 'exact-path', filePath: 'Tasks.md' }, include: ['notes'] },
				{ ...base, kind: 'task-get', selector: { kind: 'operon-id', operonId: 'root001' }, include: ['writable-fields'] },
				{ ...base, kind: 'task-get', selector: { kind: 'exact-path', filePath: '../Tasks.md' } },
				{ ...base, kind: 'task-get', selector: { kind: 'operon-id', operonId: 'root001' }, include: ['notes', 'notes'] },
			],
		},
		{
			portable: decodeTaskQueryRequestV1,
			runtime: validateTaskQueryRequestV1,
			values: [
				{ ...base, kind: 'task-query', filters: { due: { from: '2026-07-23' } }, limit: 250 },
				{ ...base, kind: 'task-query', include: ['writable-fields'] },
				{ ...base, kind: 'task-query', filters: { due: { from: '2026-02-30' } } },
				{ ...base, kind: 'task-query', cursor: 'too-short' },
			],
		},
		{
			portable: decodeRelationshipRequestV1,
			runtime: validateRelationshipRequestV1,
			values: [
				{ ...base, kind: 'relationship', selector: { kind: 'operon-id', operonId: 'root001' }, kinds: ['child'], depth: 6 },
				{ ...base, kind: 'relationship', selector: { kind: 'operon-id', operonId: 'root001' }, kinds: ['child', 'child'] },
				{ ...base, kind: 'relationship', selector: { kind: 'operon-id', operonId: 'root001' }, depth: 7 },
			],
		},
		{
			portable: decodeContextRequestV1,
			runtime: validateContextRequestV1,
			values: [
				{
					...base,
					kind: 'context',
					purpose: 'analysis',
					projection: 'task-neighborhood',
					selector: { kind: 'operon-id', operonId: 'root001' },
				},
				{ ...base, kind: 'context', purpose: 'analysis', projection: 'task-neighborhood' },
				{
					...base,
					kind: 'context',
					purpose: 'mutation-readiness',
					projection: 'mutation-preview',
					selector: { kind: 'operon-id', operonId: 'root001' },
				},
				{
					...base,
					kind: 'context',
					purpose: 'mutation-readiness',
					projection: 'mutation-preview',
					mutationKind: 'task.update',
					operonIds: ['root001', 'child01'],
				},
				{
					...base,
					kind: 'context',
					purpose: 'mutation-readiness',
					projection: 'mutation-preview',
					mutationKind: 'task.update',
					selector: { kind: 'operon-id', operonId: 'root001' },
					operonIds: ['root001', 'child01'],
				},
				{
					...base,
					kind: 'context',
					purpose: 'mutation-readiness',
					projection: 'placement-candidates',
					placement: { mode: 'files', query: 'daily' },
				},
				{
					...base,
					kind: 'context',
					purpose: 'mutation-readiness',
					projection: 'placement-candidates',
					placement: { mode: 'lines', filePath: 'Daily/2026-07-25.md' },
				},
				{
					...base,
					kind: 'context',
					purpose: 'mutation-readiness',
					projection: 'placement-candidates',
					placement: { mode: 'lines', filePath: '../Daily.md' },
				},
				{
					...base,
					kind: 'context',
					purpose: 'analysis',
					projection: 'placement-candidates',
					placement: { mode: 'files' },
				},
				{ ...base, kind: 'context', purpose: 'planning', projection: 'planning-workload', unexpected: true },
				{ ...base, kind: 'context', purpose: 'planning', projection: 'planning-workload', include: ['writable-fields'] },
			],
		},
	];
	for (const matrix of matrices) {
		for (const value of matrix.values) {
			assert.equal(
				matrix.runtime(value).ok,
				matrix.portable(value).ok,
				`Runtime validator parity failed for ${JSON.stringify(value)}`,
			);
		}
	}
}

async function testExactMultiTaskMutationReadiness(fixture: Fixture): Promise<void> {
	const request: ContextRequestV1 = {
		contractVersion: 1,
		requestId: 'context-batch-readiness',
		kind: 'context',
		consistency: 'live-verified',
		purpose: 'mutation-readiness',
		projection: 'mutation-preview',
		mutationKind: 'task.update',
		operonIds: ['child01', 'root001'],
	};
	assert.equal(decodeContextRequestV1(request).ok, true);
	assert.equal(validateContextRequestV1(request).ok, true);
	const result = await fixture.bridge.buildContext(request, fixture.execution);
	assert.equal(result.ok, true);
	if (!result.ok) return;
	assert.deepEqual(result.entities.map(entity => entity.identity.operonId), ['child01', 'root001']);
	assert.ok(result.entities.every(entity => entity.writableFields !== undefined));
	assert.equal(new Set(result.entities.map(entity => entity.sourceRevision.contentDigest)).size, 1);

	const missing = await fixture.bridge.buildContext({
		...request,
		requestId: 'context-batch-readiness-missing',
		operonIds: ['child01', 'miss001'],
	}, fixture.execution);
	assert.equal(missing.ok, false);
	assert.equal(!missing.ok && missing.error.code, 'entity-not-found');
}

async function testEntityTaskAndRelationships(fixture: Fixture): Promise<void> {
	const resolved = await fixture.bridge.resolveEntity({
		contractVersion: 1,
		requestId: 'resolve-1',
		kind: 'entity-resolve',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
	}, fixture.execution);
	assert.equal(resolved.ok, true);
	assert.equal(resolved.ok && resolved.resolution, 'resolved');
	assert.equal(decodeEntityResolutionResultV1(resolved).ok, true);

	const task = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-1',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'exact-path', filePath: 'Tasks.md', expectedOperonId: 'root001' },
		include: ['notes', 'source-markdown'],
	}, fixture.execution);
	assert.equal(task.ok, true);
	assert.equal(task.ok && task.task.sourceMarkdown?.startsWith('- [ ] Root task'), true);
	assert.equal(task.ok && task.task.reminderItems, undefined);
	assert.equal(decodeTaskGetResultV1(task).ok, true);

	const searchedTask = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-search-1',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'search', query: 'Root task', limit: 1 },
	}, fixture.execution);
	assert.equal(searchedTask.ok, true);
	assert.equal(searchedTask.ok && searchedTask.task.identity.operonId, 'root001');

	const relationships = await fixture.bridge.getRelationships({
		contractVersion: 1,
		requestId: 'relations-1',
		kind: 'relationship',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
		kinds: ['child'],
		depth: 1,
	}, fixture.execution);
	assert.equal(relationships.ok, true);
	assert.deepEqual(
		relationships.ok ? relationships.relationships.derived.map(edge => edge.targetOperonId) : [],
		['child01'],
	);
	assert.equal(decodeRelationshipResultV1(relationships).ok, true);
}

async function testWritableFieldHydration(fixture: Fixture): Promise<void> {
	const withoutHydration = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-writable-default',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
	}, fixture.execution);
	assert.equal(withoutHydration.ok, true);
	assert.equal(withoutHydration.ok && withoutHydration.task.writableFields, undefined);

	const result = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-writable-explicit',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
		include: ['writable-fields'],
	}, fixture.execution);
	assert.equal(result.ok, true);
	if (!result.ok) return;
	const byKey = new Map(result.task.writableFields?.map(field => [field.canonicalKey, field]));
	assert.deepEqual(byKey.get('description'), {
		canonicalKey: 'description',
		valueType: 'text',
		present: true,
		value: 'Root task',
		canClear: false,
	});
	assert.equal(byKey.get('priority')?.value, fixture.settings.priorities[0].id);
	assert.equal(byKey.get('note')?.value, 'memo');
	assert.equal(byKey.get('dateDue')?.present, false);
	assert.equal(byKey.has('status'), false);
	assert.equal(byKey.has('reminderRules'), false);
	assert.deepEqual(byKey.get('taskType'), {
		canonicalKey: 'taskType',
		valueType: 'text',
		present: true,
		value: 'Reference',
		canClear: true,
	});
	assert.deepEqual(byKey.get('taskImage'), {
		canonicalKey: 'taskImage',
		valueType: 'text',
		present: true,
		value: '![[Assets/cover.png]]',
		canClear: true,
	});
	assert.deepEqual(byKey.get('taskGallery'), {
		canonicalKey: 'taskGallery',
		valueType: 'list',
		present: true,
		value: ['Assets/one;detail.png', 'https://example.test/two.png'],
		canClear: true,
	});
	assert.equal(decodeTaskGetResultV1(result).ok, true);

	const invalid = structuredClone(result);
	if (invalid.ok && invalid.task.writableFields) {
		const description = invalid.task.writableFields.find(field => field.canonicalKey === 'description');
		if (description) description.canClear = true;
	}
	assert.equal(decodeTaskGetResultV1(invalid).ok, false);
}

async function testWritableFieldBulkRefusal(fixture: Fixture): Promise<void> {
	const query = await fixture.bridge.queryTasks({
		contractVersion: 1,
		requestId: 'task-writable-query-refusal',
		kind: 'task-query',
		consistency: 'live-verified',
		include: ['writable-fields'],
	} as unknown as TaskQueryRequestV1, fixture.execution);
	assert.equal(query.ok, false);
	assert.equal(!query.ok && query.error.code, 'invalid-request');

	const context = await fixture.bridge.buildContext({
		contractVersion: 1,
		requestId: 'task-writable-context-refusal',
		kind: 'context',
		purpose: 'planning',
		projection: 'planning-workload',
		consistency: 'live-verified',
		include: ['writable-fields'],
	} as unknown as ContextRequestV1, fixture.execution);
	assert.equal(context.ok, false);
	assert.equal(!context.ok && context.error.code, 'invalid-request');
}

async function testFileTaskWritableFieldHydration(fixture: Fixture): Promise<void> {
	const filePath = 'Tasks/File runtime task.md';
	const status = `${fixture.settings.pipelines[0]!.name}.${fixture.settings.pipelines[0]!.statuses[0]!.label}`;
	fixture.index.addTask({
		...task('file001', 'File runtime task', 0, status, fixture.settings.priorities[0]!.label, ''),
		primary: { format: 'yaml', filePath, lineNumber: 0 },
		fieldValues: {
			operonId: 'file001',
			status,
			priority: fixture.settings.priorities[0]!.label,
			taskType: 'File reference',
			taskImage: 'https://example.test/cover.png',
			taskGallery: 'Assets/one\\;detail.png; https://example.test/two.png',
		},
	});
	fixture.sources.set(filePath, [
		'---',
		'operonId: file001',
		`status: ${status}`,
		`priority: ${fixture.settings.priorities[0]!.label}`,
		'taskType: File reference',
		'taskImage: https://example.test/cover.png',
		'taskGallery:',
		'  - Assets/one;detail.png',
		'  - https://example.test/two.png',
		'  - Assets/one;detail.png',
		'---',
		'',
	].join('\n'));

	const preflight = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'file-task-writable-fields-preflight',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'file001' },
		include: ['writable-fields'],
	}, fixture.execution);
	assert.equal(preflight.ok, true);

	const indexed = fixture.index.getTaskSnapshot('file001');
	assert.ok(indexed);
	indexed.fieldValues['taskGallery'] = [
		'Assets/one;detail.png',
		'https://example.test/two.png',
		'Assets/one;detail.png',
	] as unknown as string;

	const result = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'file-task-writable-fields-array',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'file001' },
		include: ['writable-fields'],
	}, fixture.execution);
	assert.equal(result.ok, true);
	if (!result.ok) return;
	const byKey = new Map(result.task.writableFields?.map(field => [field.canonicalKey, field]));
	assert.equal(byKey.get('taskType')?.value, 'File reference');
	assert.equal(byKey.get('taskImage')?.value, 'https://example.test/cover.png');
	assert.deepEqual(byKey.get('taskGallery')?.value, [
		'Assets/one;detail.png',
		'https://example.test/two.png',
	]);
	assert.equal(decodeTaskGetResultV1(result).ok, true);
}

async function testReminderItemHydration(fixture: Fixture): Promise<void> {
	setRootReminderFields(fixture, {
		reminderDatetimes: '2026-07-25T09:00; broken legacy datetime',
		reminderRules: 'dateDue.30m; invalid-legacy-token',
	});
	const result = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-reminders-1',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
		include: ['reminder-items'],
	}, fixture.execution);
	assert.equal(result.ok, true);
	if (!result.ok) return;
	assert.deepEqual(
		result.task.reminderItems?.map(item => [item.collection, item.expectedValue]),
		[
			['reminderDatetimes', '2026-07-25T09:00'],
			['reminderDatetimes', ' broken legacy datetime'],
			['reminderRules', 'dateDue.30m'],
			['reminderRules', ' invalid-legacy-token'],
		],
		'Reminder hydration preserves deterministic collection/source order and invalid legacy tokens.',
	);
	assert.equal(result.task.reminderItems?.every(item => /^item-\d+-[a-f0-9]{64}$/u.test(item.itemId)), true);
	assert.equal(decodeTaskGetResultV1(result).ok, true);

	setRootReminderFields(fixture, {
		reminderDatetimes: ' 2026-07-25T09:00 ;  legacy whitespace token  ',
	});
	const rawResult = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-reminders-raw-source',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
		include: ['reminder-items'],
	}, fixture.execution);
	assert.equal(rawResult.ok, true);
	assert.deepEqual(
		rawResult.ok ? rawResult.task.reminderItems?.map(item => item.expectedValue) : [],
		[
			' 2026-07-25T09:00 ',
			'  legacy whitespace token  ',
			'dateDue.30m',
			' invalid-legacy-token',
		],
		'Reminder hydration returns meaningful source tokens without trimming them.',
	);
	assert.equal(decodeTaskGetResultV1(rawResult).ok, true);

	const invalid = structuredClone(result);
	if (invalid.ok && invalid.task.reminderItems) {
		invalid.task.reminderItems[0].expectedValue = 'x'.repeat(4_097);
	}
	assert.equal(decodeTaskGetResultV1(invalid).ok, false, 'Reminder item value caps are decoder-enforced.');
}

async function testReminderItemHydrationBounds(): Promise<void> {
	const countFixture = createFixture();
	setRootReminderFields(countFixture, {
		reminderRules: Array.from({ length: 300 }, (_, index) => `legacy-${index}`).join('; '),
	});
	const countResult = await countFixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-reminders-count',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
		include: ['reminder-items'],
	}, countFixture.execution);
	assert.equal(countResult.ok, true);
	assert.equal(countResult.ok && countResult.task.reminderItems?.length, 256);
	assert.equal(countResult.ok && countResult.truncations.some(item => item.path.endsWith('.reminderItems')), true);

	const byteFixture = createFixture();
	setRootReminderFields(byteFixture, {
		reminderRules: Array.from({ length: 30 }, (_, index) => `${index}-${'x'.repeat(2_990)}`).join('; '),
	});
	const byteResult = await byteFixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-reminders-bytes',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
		include: ['reminder-items'],
	}, byteFixture.execution);
	assert.equal(byteResult.ok, true);
	if (!byteResult.ok) return;
	assert.ok((byteResult.task.reminderItems?.length ?? 0) < 30);
	assert.ok(Buffer.byteLength(JSON.stringify(byteResult.task.reminderItems), 'utf8') <= 64 * 1024);
	assert.equal(byteResult.truncations.some(item => item.path.endsWith('.reminderItems')), true);
	assert.equal(decodeTaskGetResultV1(byteResult).ok, true);

	const itemFixture = createFixture();
	setRootReminderFields(itemFixture, {
		reminderRules: `${'x'.repeat(4_097)}; invalid-token-after-oversized`,
	});
	const itemResult = await itemFixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-reminders-item-bytes',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
		include: ['reminder-items'],
	}, itemFixture.execution);
	assert.equal(itemResult.ok, true);
	assert.deepEqual(
		itemResult.ok ? itemResult.task.reminderItems?.map(item => item.expectedValue) : [],
		[' invalid-token-after-oversized'],
	);
	assert.equal(
		itemResult.ok && itemResult.truncations.some(item => item.path.includes('.reminderItems.0')),
		true,
	);
}

async function testQueryCursorAndTamper(fixture: Fixture): Promise<void> {
	const first = await fixture.bridge.queryTasks({
		contractVersion: 1,
		requestId: 'query-1',
		kind: 'task-query',
		consistency: 'live-verified',
		limit: 1,
	}, fixture.execution);
	assert.equal(first.ok, true);
	assert.equal(first.ok && first.tasks.length, 1);
	assert.equal(first.ok && !!first.page.nextCursor, true);
	assert.equal(decodeTaskQueryResultV1(first).ok, true);
	if (!first.ok || !first.page.nextCursor) return;

	const second = await fixture.bridge.queryTasks({
		contractVersion: 1,
		requestId: 'query-2',
		kind: 'task-query',
		consistency: 'live-verified',
		limit: 1,
		cursor: first.page.nextCursor,
	}, fixture.execution);
	assert.equal(second.ok, true);
	assert.notEqual(
		second.ok ? second.tasks[0]?.identity.operonId : '',
		first.tasks[0]?.identity.operonId,
	);

	const tampered = await fixture.bridge.queryTasks({
		contractVersion: 1,
		requestId: 'query-3',
		kind: 'task-query',
		consistency: 'live-verified',
		limit: 1,
		cursor: `${first.page.nextCursor[0] === 'A' ? 'B' : 'A'}${first.page.nextCursor.slice(1)}`,
	}, fixture.execution);
	assert.equal(tampered.ok, false);
	assert.equal(!tampered.ok && tampered.error.code, 'stale-cursor');
}

async function testSavedFilterQuery(fixture: Fixture): Promise<void> {
	const catalog = buildLivePropertyCatalogV1(fixture.settings);
	if (!catalog.ok) throw new Error(catalog.error.reason);
	let definitionDigest = 'a'.repeat(64);
	const bridge = new ContextBridgeV1(
		fixture.provider,
		() => catalog.value,
		new RuntimeContextCursorCodecV1(webcrypto as unknown as Crypto, new Uint8Array(32).fill(9)),
		request => {
			if (request.filterSetId !== 'saved-filter') {
				return { ok: false, error: structuredErrorV1('entity-not-found', 'Saved filter does not exist.') };
			}
			const scoped = fixture.index.getAllTaskSnapshots().filter(taskValue => {
				if (!request.scope) return true;
				if (request.scope.kind === 'exact-file') return taskValue.primary.filePath === request.scope.path;
				return taskValue.primary.filePath === request.scope.path
					|| taskValue.primary.filePath.startsWith(`${request.scope.path}/`);
			});
			return {
				ok: true,
				tasks: [scoped[1], scoped[0], scoped[1]].filter((taskValue): taskValue is IndexedTask => !!taskValue),
				queryDigest: definitionDigest,
			};
		},
	);
	const first = await bridge.filterQueryTasks({
		contractVersion: 1,
		requestId: 'saved-filter-first',
		kind: 'task-filter-query',
		consistency: 'live-verified',
		filterSetId: 'saved-filter',
		scope: { kind: 'exact-file', path: 'Tasks.md' },
		limit: 1,
	}, fixture.execution);
	assert.equal(first.ok, true);
	assert.equal(first.ok && first.tasks[0]?.identity.operonId, 'child01', 'native evaluator order must be retained');
	assert.equal(first.ok && first.page.actualCount, 2, 'duplicate evaluator rows must be unique by operonId');
	assert.equal(decodeTaskFilterQueryResultV1(first).ok, true);
	if (!first.ok || !first.page.nextCursor) return;
	const second = await bridge.filterQueryTasks({
		contractVersion: 1,
		requestId: 'saved-filter-second',
		kind: 'task-filter-query',
		consistency: 'live-verified',
		filterSetId: 'saved-filter',
		scope: { kind: 'exact-file', path: 'Tasks.md' },
		limit: 1,
		cursor: first.page.nextCursor,
	}, fixture.execution);
	assert.equal(second.ok, true);
	assert.equal(second.ok && second.tasks[0]?.identity.operonId, 'root001');
	definitionDigest = 'b'.repeat(64);
	const stale = await bridge.filterQueryTasks({
		contractVersion: 1,
		requestId: 'saved-filter-stale',
		kind: 'task-filter-query',
		consistency: 'live-verified',
		filterSetId: 'saved-filter',
		scope: { kind: 'exact-file', path: 'Tasks.md' },
		limit: 1,
		cursor: first.page.nextCursor,
	}, fixture.execution);
	assert.equal(stale.ok, false);
	assert.equal(!stale.ok && stale.error.code, 'stale-cursor');
	assert.equal(!stale.ok && stale.error.retryable, false);
	assert.equal(!stale.ok && stale.error.action, 'refresh-state');
	const missing = await bridge.filterQueryTasks({
		contractVersion: 1,
		requestId: 'saved-filter-missing',
		kind: 'task-filter-query',
		consistency: 'live-verified',
		filterSetId: 'missing',
	}, fixture.execution);
	assert.equal(missing.ok, false);
	assert.equal(!missing.ok && missing.error.code, 'entity-not-found');
}

async function testQueryBuildsCatalogOnce(): Promise<void> {
	const fixture = createFixture(100);
	const catalog = buildLivePropertyCatalogV1(fixture.settings);
	if (!catalog.ok) throw new Error(catalog.error.reason);
	let catalogBuilds = 0;
	const provider = new LiveIndexContextProviderV1(
		fixture.index,
		{
			isPinned: () => false,
			getActiveTrackerTaskId: () => null,
		},
		fixture.sourceHydrator,
		() => fixture.settings,
		() => {
			catalogBuilds += 1;
			return catalog.value;
		},
	);
	const projection = provider.query({}, 25);
	assert.equal(projection.tasks.length, 25);
	assert.equal(catalogBuilds, 1);
}

async function testContextProjections(fixture: Fixture): Promise<void> {
	fixture.readCounts.set('Tasks.md', 0);
	const neighborhood = await fixture.bridge.buildContext({
		contractVersion: 1,
		requestId: 'context-1',
		kind: 'context',
		consistency: 'live-verified',
		purpose: 'analysis',
		projection: 'task-neighborhood',
		selector: { kind: 'operon-id', operonId: 'root001' },
	}, fixture.execution);
	assert.equal(neighborhood.ok, true);
	assert.equal(neighborhood.ok && neighborhood.entities.length, 2);
	assert.equal(fixture.readCounts.get('Tasks.md'), 1);
	assert.equal(decodeContextPackV1(neighborhood).ok, true);

	const readiness = await fixture.bridge.buildContext({
		contractVersion: 1,
		requestId: 'context-2',
		kind: 'context',
		consistency: 'live-verified',
		purpose: 'mutation-readiness',
		projection: 'mutation-preview',
		selector: { kind: 'operon-id', operonId: 'child01' },
		mutationKind: 'task.update',
		limit: 1,
	}, fixture.execution);
	assert.equal(readiness.ok, true);
	assert.equal(
		readiness.ok && readiness.resourceRevisions?.some(item => item.resourceKind === 'task-source'),
		true,
	);
	assert.equal(readiness.ok && !!readiness.catalog, true);
	assert.equal(
		readiness.ok && Array.isArray(readiness.entities[0]?.writableFields),
		true,
	);
	assert.equal(decodeContextPackV1(readiness).ok, true);

	const unboundedReadiness = await fixture.bridge.buildContext({
		contractVersion: 1,
		requestId: 'context-2-unbounded',
		kind: 'context',
		consistency: 'live-verified',
		purpose: 'mutation-readiness',
		projection: 'mutation-preview',
		selector: { kind: 'operon-id', operonId: 'child01' },
		mutationKind: 'task.update',
	}, fixture.execution);
	assert.equal(unboundedReadiness.ok, true);
	assert.equal(
		unboundedReadiness.ok && unboundedReadiness.entities[0]?.writableFields,
		undefined,
	);
}

async function testPlacementCandidates(fixture: Fixture): Promise<void> {
	const dailyPath = 'Daily/2026-07-25.md';
	fixture.readCounts.set(dailyPath, 0);
	const files = await fixture.bridge.buildContext({
		contractVersion: 1,
		requestId: 'placement-files',
		kind: 'context',
		consistency: 'live-verified',
		purpose: 'mutation-readiness',
		projection: 'placement-candidates',
		placement: { mode: 'files', query: '2026 07' },
	}, fixture.execution);
	assert.equal(files.ok, true);
	assert.deepEqual(
		files.ok && files.placement?.mode === 'files'
			? files.placement.files
			: [],
		[{ filePath: dailyPath, noteName: '2026-07-25' }],
	);
	assert.equal(files.ok && files.entities.length, 0);
	assert.equal(fixture.readCounts.get(dailyPath), 0);
	assert.equal(decodeContextPackV1(files).ok, true);

	const lines = await fixture.bridge.buildContext({
		contractVersion: 1,
		requestId: 'placement-lines',
		kind: 'context',
		consistency: 'live-verified',
		purpose: 'mutation-readiness',
		projection: 'placement-candidates',
		placement: { mode: 'lines', filePath: dailyPath },
		limit: 2,
	}, fixture.execution);
	assert.equal(lines.ok, true);
	assert.equal(fixture.readCounts.get(dailyPath), 1);
	if (!lines.ok || lines.placement?.mode !== 'lines') {
		throw new Error('Expected line placement candidates');
	}
	assert.match(lines.placement.sourceRevision.contentDigest, /^[a-f0-9]{64}$/u);
	assert.equal(lines.placement.actualCount, 2);
	assert.equal(lines.placement.returnedCount, 2);
	assert.equal(lines.placement.truncated, false);
	assert.deepEqual(lines.placement.lines, [
		{
			locator: {
				representation: 'inline',
				filePath: dailyPath,
				lineNumber: 4,
			},
			heading: 'Today',
			contextLabel: 'Under Today · blank line 5',
		},
		{
			locator: {
				representation: 'inline',
				filePath: dailyPath,
				lineNumber: 6,
			},
			heading: 'Today',
			contextLabel: 'Under Today · blank line 7',
		},
	]);
	assert.equal('sourceMarkdown' in lines.placement, false);
	assert.deepEqual(lines.truncations, []);
	assert.equal(decodeContextPackV1(lines).ok, true);

	for (const [caseId, filePath, content, expectedLines] of [
		['body', 'Trailing body.md', 'Body\n', []],
		['frontmatter', 'Trailing frontmatter.md', '---\nType: Note\n---\n', []],
		['internal', 'Internal blank.md', 'Body\n\nAfter\n', [1]],
	] as const) {
		fixture.sources.set(filePath, content);
		const trailing = await fixture.bridge.buildContext({
			contractVersion: 1,
			requestId: `placement-terminal-${caseId}`,
			kind: 'context',
			consistency: 'live-verified',
			purpose: 'mutation-readiness',
			projection: 'placement-candidates',
			placement: { mode: 'lines', filePath },
		}, fixture.execution);
		assert.equal(trailing.ok, true, filePath);
		assert.deepEqual(
			trailing.ok && trailing.placement?.mode === 'lines'
				? trailing.placement.lines.map(candidate => candidate.locator.lineNumber)
				: [],
			expectedLines,
			filePath,
		);
	}

	const previousExcludedFolders = [...fixture.settings.excludedFolders];
	fixture.settings.excludedFolders = ['Daily'];
	try {
		fixture.readCounts.set(dailyPath, 0);
		const excludedFiles = await fixture.bridge.buildContext({
			contractVersion: 1,
			requestId: 'placement-files-excluded',
			kind: 'context',
			consistency: 'live-verified',
			purpose: 'mutation-readiness',
			projection: 'placement-candidates',
			placement: { mode: 'files', query: '2026-07-25' },
		}, fixture.execution);
		assert.equal(excludedFiles.ok, true);
		assert.deepEqual(
			excludedFiles.ok && excludedFiles.placement?.mode === 'files'
				? excludedFiles.placement.files
				: [],
			[],
		);

		const excludedLines = await fixture.bridge.buildContext({
			contractVersion: 1,
			requestId: 'placement-lines-excluded',
			kind: 'context',
			consistency: 'live-verified',
			purpose: 'mutation-readiness',
			projection: 'placement-candidates',
			placement: { mode: 'lines', filePath: dailyPath },
		}, fixture.execution);
		assert.equal(excludedLines.ok, false);
		assert.equal(!excludedLines.ok && excludedLines.error.code, 'entity-not-found');
		assert.equal(fixture.readCounts.get(dailyPath), 0);
		assert.equal(decodeContextPackV1(excludedLines).ok, true);
	} finally {
		fixture.settings.excludedFolders = previousExcludedFolders;
	}
}

async function testPaginationBeyondFiveHundred(): Promise<void> {
	const fixture = createFixture(501);
	let cursor: string | undefined;
	const seen = new Set<string>();
	for (let page = 0; page < 3; page++) {
		const result = await fixture.bridge.queryTasks({
			contractVersion: 1,
			requestId: `query-large-${page}`,
			kind: 'task-query',
			consistency: 'live-verified',
			limit: 250,
			...(cursor ? { cursor } : {}),
		}, fixture.execution);
		assert.equal(result.ok, true);
		if (!result.ok) return;
		for (const taskValue of result.tasks) seen.add(taskValue.identity.operonId);
		cursor = result.page.nextCursor;
	}
	assert.equal(seen.size, 503);
	assert.equal(cursor, undefined);
}

async function testRelationshipContractAtHardLimit(): Promise<void> {
	const fixture = createFixture(505, true);
	const result = await fixture.bridge.getRelationships({
		contractVersion: 1,
		requestId: 'relations-hard-limit',
		kind: 'relationship',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
		limit: 500,
		depth: 1,
	}, fixture.execution);
	assert.equal(result.ok, true);
	assert.equal(result.ok && result.tasks.length <= 500, true);
	assert.equal(decodeRelationshipResultV1(result).ok, true);
}

async function testSourceDrift(fixture: Fixture): Promise<void> {
	const original = fixture.sources.get('Tasks.md');
	assert.ok(original);
	fixture.sources.set('Tasks.md', original.replace('Root task', 'Root tast'));
	const sameMetadataStale = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-stale',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
	}, fixture.execution);
	assert.equal(sameMetadataStale.ok, false);
	assert.equal(!sameMetadataStale.ok && sameMetadataStale.error.code, 'stale-source');
	fixture.sources.set('Tasks.md', original);
	const restored = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-restored',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
	}, fixture.execution);
	assert.equal(restored.ok, true);
	fixture.sources.set('Tasks.md', original.replace(' {{note:: memo}}', ''));
	const removedField = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-removed-field',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
		include: ['notes'],
	}, fixture.execution);
	assert.equal(removedField.ok, false);
	assert.equal(!removedField.ok && removedField.error.code, 'stale-source');
	assert.equal(fixture.reindexed.includes('Tasks.md'), true);
}

async function testDerivedIndexFieldsDoNotCauseSourceDrift(): Promise<void> {
	const fixture = createFixture();
	const root = fixture.index.getTaskSnapshot('root001');
	assert.ok(root);
	root.fieldValues['progress'] = '50';
	root.fieldValues['totalEstimate'] = '900';
	root.fieldValues['totalDuration'] = '600';
	root.fieldValues['directSubtaskCount'] = '1';
	root.fieldValues['treeDescendantCount'] = '1';
	root.fieldValues['datetimeCreated'] = '2026-07-23T12:00:00';
	root.fieldValues['datetimeModified'] = '2026-07-23T12:30:00';
	fixture.sources.set(
		'Tasks.md',
		fixture.sources.get('Tasks.md')?.replace(
			' {{note:: memo}}',
			' {{note:: memo}} {{datetimeCreated:: 2026-01-01T09:00:00}} {{datetimeModified:: 2026-01-01T10:00:00}}',
		) ?? '',
	);
	const result = await fixture.bridge.getTask({
		contractVersion: 1,
		requestId: 'task-derived-index-fields',
		kind: 'task-get',
		consistency: 'live-verified',
		selector: { kind: 'operon-id', operonId: 'root001' },
	}, fixture.execution);
	assert.equal(result.ok, true);
	assert.equal(fixture.reindexed.length, 0);
}

interface Fixture {
	bridge: ContextBridgeV1;
	provider: LiveIndexContextProviderV1;
	index: FixtureIndex;
	settings: OperonSettings;
	sourceHydrator: RuntimeSourceHydratorV1;
	execution: {
		revision: ContextRevisionV1;
		freshness: {
			source: 'live-runtime';
			coherence: 'verified';
			observedAt: string;
			settled: true;
		};
	};
	sources: Map<string, string>;
	reindexed: string[];
	readCounts: Map<string, number>;
}

function setRootReminderFields(
	fixture: Fixture,
	fields: {
		reminderDatetimes?: string;
		reminderRules?: string;
	},
): void {
	const root = fixture.index.getTaskSnapshot('root001');
	assert.ok(root);
	const lines = fixture.sources.get('Tasks.md')?.split('\n');
	assert.ok(lines);
	for (const [key, value] of Object.entries(fields)) {
		if (!value) continue;
		root.fieldValues[key] = value;
		lines[0] += ` {{${key}:: ${value}}}`;
	}
	fixture.sources.set('Tasks.md', lines.join('\n'));
}

function createFixture(extraCount = 0, extraChildren = false): Fixture {
	const settings: OperonSettings = structuredClone(DEFAULT_SETTINGS);
	const pipeline = settings.pipelines[0];
	const status = pipeline.statuses[0];
	const statusValue = `${pipeline.name}.${status.label}`;
	const priorityValue = settings.priorities[0].label;
	const rootLine = `${taskLine('Root task', 'root001', statusValue, priorityValue, '')} {{note:: memo}} {{taskType:: Reference}} {{taskImage:: !\\[\\[Assets/cover.png\\]\\]}} {{taskGallery:: Assets/one\\;detail.png; https://example.test/two.png}}`;
	const childLine = taskLine('Child task', 'child01', statusValue, priorityValue, 'root001');
	const lines = [rootLine, childLine];
	const root = task('root001', 'Root task', 0, statusValue, priorityValue, '');
	root.fieldValues['note'] = 'memo';
	root.fieldValues['taskType'] = 'Reference';
	root.fieldValues['taskImage'] = '![[Assets/cover.png]]';
	root.fieldValues['taskGallery'] = 'Assets/one\\;detail.png; https://example.test/two.png';
	const child = task('child01', 'Child task', 1, statusValue, priorityValue, 'root001');
	const tasks = [root, child];
	for (let index = 0; index < extraCount; index++) {
		const operonId = `e${String(index).padStart(6, '0')}`;
		const description = `Extra task ${index}`;
		const parentTask = extraChildren ? 'root001' : '';
		lines.push(taskLine(description, operonId, statusValue, priorityValue, parentTask));
		tasks.push(task(operonId, description, index + 2, statusValue, priorityValue, parentTask));
	}
	const sources = new Map([
		['Tasks.md', lines.join('\n')],
		[
			'Daily/2026-07-25.md',
			[
				'---',
				'Type: Daily',
				'---',
				'# [[Today|Today]]',
				'',
				'Plan',
				'',
				'## Later <span>private</span>',
				'',
			].join('\n'),
		],
	]);
	const index = new FixtureIndex(tasks);
	const reindexed: string[] = [];
	const readCounts = new Map<string, number>();
	const source = new RuntimeSourceHydratorV1({
		read: async filePath => {
			readCounts.set(filePath, (readCounts.get(filePath) ?? 0) + 1);
			const content = sources.get(filePath);
			return content === undefined
				? null
				: {
					content,
					mtimeMs: 1,
					sizeBytes: 1_000_000,
					stable: true,
				};
		},
		onMismatch: async filePath => {
			reindexed.push(filePath);
		},
	});
	const catalog = buildLivePropertyCatalogV1(settings);
	if (!catalog.ok) throw new Error(catalog.error.reason);
	const provider = new LiveIndexContextProviderV1(
		index,
		{
			isPinned: operonId => operonId === 'root001',
			getActiveTrackerTaskId: () => 'child01',
		},
		source,
		() => settings,
		() => catalog.value,
		{
			listMarkdownFilePaths: () => [...sources.keys()],
		},
	);
	const bridge = new ContextBridgeV1(
		provider,
		() => catalog.value,
		new RuntimeContextCursorCodecV1(webcrypto as unknown as Crypto, new Uint8Array(32).fill(7)),
	);
	const revision: ContextRevisionV1 = {
		index: {
			sessionId: 'session-test',
			ramGeneration: 3,
			durable: { status: 'missing' },
		},
		settingsFingerprint: 'a'.repeat(64),
		pinnedGeneration: 1,
		activeTrackerGeneration: 1,
		repeatSeriesRevision: 1,
		projectSerialGeneration: 1,
		projectSerialSignature: 'b'.repeat(64),
	};
	return {
		bridge,
		provider,
		index,
		settings,
		sourceHydrator: source,
		execution: {
			revision,
			freshness: {
				source: 'live-runtime',
				coherence: 'verified',
				observedAt: '2026-01-15T10:20:30.000Z',
				settled: true,
			},
		},
		sources,
		reindexed,
		readCounts,
	};
}

class FixtureIndex implements IndexContextReadPortV1 {
	private readonly byId: Map<string, IndexedTask>;
	private readonly duplicateIds = new Set<string>();

	constructor(tasks: IndexedTask[]) {
		this.byId = new Map(tasks.map(taskValue => [taskValue.operonId, taskValue]));
	}

	getTaskSnapshot(operonId: string): IndexedTask | undefined {
		return this.byId.get(operonId);
	}

	markDuplicate(operonId: string): void {
		this.duplicateIds.add(operonId);
	}

	addTask(taskValue: IndexedTask): void {
		this.byId.set(taskValue.operonId, taskValue);
	}

	getAllTaskSnapshots(): readonly IndexedTask[] {
		return [...this.byId.values()];
	}

	getDuplicateInstanceSnapshots(operonId: string): readonly IndexedTaskInstance[] {
		const taskValue = this.byId.get(operonId);
		return this.duplicateIds.has(operonId) && taskValue ? [asInstance(taskValue)] : [];
	}

	getAllDuplicateInstanceSnapshots(): readonly IndexedTaskInstance[] {
		return [...this.duplicateIds]
			.map(operonId => this.byId.get(operonId))
			.filter((taskValue): taskValue is IndexedTask => !!taskValue)
			.map(asInstance);
	}

	getTaskIdsInFileSnapshot(filePath: string): readonly string[] {
		return [...this.byId.values()].filter(value => value.primary.filePath === filePath).map(value => value.operonId);
	}

	getChildIdsSnapshot(parentOperonId: string): readonly string[] {
		return [...this.byId.values()]
			.filter(value => value.fieldValues['parentTask'] === parentOperonId)
			.map(value => value.operonId);
	}

	getTaskIdsByWorkflowStatusSnapshot(statusValue: string): readonly string[] {
		return [...this.byId.values()].filter(value => value.fieldValues['status'] === statusValue).map(value => value.operonId);
	}

	getTaskIdsByPrioritySnapshot(priorityValue: string): readonly string[] {
		return [...this.byId.values()].filter(value => value.fieldValues['priority'] === priorityValue).map(value => value.operonId);
	}

	getTaskIdsDueInRangeSnapshot(_startDate: string, _endDate: string): readonly string[] {
		return [];
	}

	getOpenTaskIdsSnapshot(): readonly string[] {
		return [...this.byId.values()].filter(value => value.checkbox === 'open').map(value => value.operonId);
	}

	getLiveReadAuthoritySnapshot() {
		return { state: 'verified' as const, ramGeneration: 3 };
	}
}

function asInstance(taskValue: IndexedTask): IndexedTaskInstance {
	return {
		...taskValue,
		instanceKey: [
			taskValue.primary.filePath,
			taskValue.primary.lineNumber,
			taskValue.primary.format,
		].join('\u0000'),
	};
}

function task(
	operonId: string,
	description: string,
	lineNumber: number,
	status: string,
	priority: string,
	parentTask: string,
): IndexedTask {
	return {
		operonId,
		description,
		checkbox: 'open',
		fieldValues: {
			operonId,
			status,
			priority,
			...(parentTask ? { parentTask } : {}),
		},
		tags: [],
		primary: { format: 'inline', filePath: 'Tasks.md', lineNumber },
		datetimeModified: '',
		tier: 'hot',
	};
}

function taskLine(
	description: string,
	operonId: string,
	status: string,
	priority: string,
	parentTask: string,
): string {
	return `- [ ] ${description} {{operonId:: ${operonId}}} {{status:: ${status}}} {{priority:: ${priority}}}${parentTask ? ` {{parentTask:: ${parentTask}}}` : ''}`;
}
