import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { build } from 'esbuild';

// Exercise the plugin's real V1 gateway, source writer, RAM index and receipt recovery without a desktop host.
async function loadUpdateRuntime() {
	const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
	const read = (p) => readFileSync(path.join(root, p), 'utf8');
	const src = read('main.ts');
	const ast = ts.createSourceFile('main.ts', src, ts.ScriptTarget.Latest, true);
	const plugin = ast.statements.find((n) => ts.isClassDeclaration(n) && n.name?.text === 'OperonPlugin');
	const names = new Set([
		'TFile',
		'TFolder',
		'splitFrontmatterDocument',
		'prepareMappedInlineProperties',
		'boundRuntimeTransactionIdV1',
		'buildLivePropertyCatalogV1',
		'prepareRuntimeTaskFieldMutationV1',
		'prepareRuntimeTaskUpdateBatchV1',
		'buildRuntimeTaskUpdateBatchEffectsV1',
		'sourceRevisionForTaskCreationV1',
		'compareResourceReferencesCanonicalV1',
		'toLocalDatetime',
		'isRuntimePinnedStateMutationPreparationV1',
		'verifyRuntimeTaskFieldMutationPrimaryPostflightV1',
		'verifyRuntimeTaskUpdateBatchPrimaryPostflightV1',
		'resolveRuntimeTaskFieldMutationPostflightEvidenceV1',
		'resolveRuntimeInlineTaskUpdateSettlementEvidenceV1',
		'getRuntimeTaskFieldMutationPostflightRequirementsV1',
		'getExternalModifiedTimeFrontmatterPropertyNames',
		'runtimeInlineTaskUpdateSettlementEvidenceSourceV1',
		'refreshRuntimeInlineTaskUpdateSettlementEvidenceV1',
		'TaskWriter',
		'OperonIndexer',
		'AggregateCoordinator',
		'parseTaskLine',
		'sha256HexV1',
		'canonicalJsonV1',
		'toJsonValueV1',
		'RuntimeMutationGatewayV1',
		'IndexedDbMutationReceiptStoreV1',
		'executeRuntimeGraphTransactionCommitV1',
		'executeRuntimeGraphTransactionRecoveryV1',
		'reindexCommittedRuntimeTaskSourceWriteV1',
		'structuredErrorV1',
	]);
	const imports = ast.statements
		.filter(ts.isImportDeclaration)
		.map((node) => {
			const ids = node.importClause?.namedBindings?.elements
				?.filter((x) => names.has(x.name.text))
				.map((x) => x.getText(ast));
			return ids?.length ? 'import {' + ids.join(',') + '} from ' + node.moduleSpecifier.getText(ast) + ';' : '';
		})
		.join('\n');
	const methods = [
		'getFrontmatterLineCount',
		'preserveFileTaskTitleJournalEchoes',
		'prepareAgentRuntimeTaskMutation',
		'agentRuntimeTaskLocator',
		'commitAgentRuntimeTaskMutation',
		'verifyAgentRuntimeTaskMutation',
		'reindexAgentRuntimeTaskSourceWrite',
		'applyAgentRuntimeTaskFieldValues',
		'reindexAgentRuntimeGraphCommittedPrefix',
		'parseInlineTaskLine',
		'buildParsedTaskFieldValues',
		'prepareAgentRuntimeUpdateSources',
		'agentRuntimePostWritePreparation',
		'verifyAgentRuntimeUpdateAggregates',
	]
		.map((name) => {
			const method = plugin.members.find((n) => n.name?.getText(ast) === name);
			assert.ok(method, name);
			return method.getText(ast);
		})
		.join('\n');
	const start = src.indexOf('const graphResourceState =');
	const end = src.indexOf('this.agentRuntimeTaskWorkflowGateway = new TaskWorkflowGatewayV1', start);
	assert.ok(start >= 0 && end > start);
	const functions = ast.statements
		.filter((n) =>
			[
				'runtimeAggregateChanges',
				'runtimeTaskSourceUpdate',
				'orderRuntimeMutationGroupResults',
				'runtimeUnavailableError',
			].includes(n.name?.text),
		)
		.map((n) => n.getText(ast))
		.join('\n');
	// The receipt tests provide a deterministic in-memory IndexedDB implementation.
	const receiptAst = ts.createSourceFile(
		'receipt.ts',
		read('scripts/agent-runtime/receipts/indexeddb-receipt-store.test.ts'),
		ts.ScriptTarget.Latest,
		true,
	);
	const classes = receiptAst.statements
		.filter((n) => ts.isClassDeclaration(n) && n.name?.text.startsWith('Fake'))
		.map((n) => n.getText(receiptAst))
		.join('\n');
	const contents = [
		imports,
		functions,
		classes,
		'const getActiveWindow=()=>globalThis;',
		'export class Probe {',
		methods,
		'bind(){',
		src.slice(start, end),
		'}}',
		"export { DEFAULT_SETTINGS } from './src/types/settings';",
		'export {TFile,OperonIndexer,TaskWriter,AggregateCoordinator,FakeIndexedDbFactory,IndexedDbMutationReceiptStoreV1,sha256HexV1,buildLivePropertyCatalogV1};',
	].join('\n');
	const dir = mkdtempSync(path.join(tmpdir(), 'operon-task-update-'));
	try {
		const outfile = path.join(dir, 'runtime.cjs');
		await build({
			stdin: { contents, loader: 'ts', resolveDir: root },
			bundle: true,
			format: 'cjs',
			platform: 'node',
			target: 'node22',
			logLevel: 'silent',
			alias: { obsidian: path.join(root, 'scripts/test-support/obsidian-native-yaml.ts') },
			define: { OPERON_AGENT_RUNTIME_PROBE_ENABLED: 'false', window: 'globalThis' },
			outfile,
		});
		return createRequire(import.meta.url)(outfile);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

const {
	Probe,
	TFile,
	OperonIndexer,
	TaskWriter,
	AggregateCoordinator,
	FakeIndexedDbFactory,
	IndexedDbMutationReceiptStoreV1,
	sha256HexV1,
	buildLivePropertyCatalogV1,
	DEFAULT_SETTINGS,
} = await loadUpdateRuntime();

const root = 'root001',
	parent = 'paren01',
	child = 'child01',
	sib = 'sibli01';
const range = ' {{dateStarted:: 2026-12-21}} {{dateDue:: 2026-12-24}}';
const a = '- [ ] Root {{operonId:: root001}} {{estimate:: 600}} {{totalEstimate:: 1800}}' + range;
const b =
	'- [ ] Parent {{operonId:: paren01}} {{parentTask:: root001}} {{estimate:: 300}} {{totalEstimate:: 1200}}' + range;
const c =
	'- [ ] Child {{operonId:: child01}} {{parentTask:: paren01}} {{estimate:: 900}} {{dateScheduled:: 2026-12-22}} {{datetimeStart:: 2026-12-22T09:00:00}} {{datetimeEnd:: 2026-12-22T09:15:00}}';
const d = '- [ ] Sibling {{operonId:: sibli01}} {{parentTask:: paren01}} {{estimate:: 600}}';
const yaml =
	'---\noperonId: paren01\ndatetimeModified: 2026-12-01T10:00:00\nestimate: 300\ntotalEstimate: 1200\ndateStarted: 2026-12-21\ndateDue: 2026-12-24\n---';
const single = [
	[
		child,
		{
			estimate: 1500,
			datetimeStart: '2026-12-22T09:00:00',
			datetimeEnd: '2026-12-22T09:25:00',
			dateStarted: '2026-12-19',
			dateDue: '2026-12-28',
		},
	],
];
const batch = [
	[parent, { estimate: 600 }],
	[child, { estimate: 1800, datetimeEnd: '2026-12-22T09:30:00', dateDue: '2026-12-30' }],
];
async function fixture(rows = single, files = { 'Test.md': [a, b, c].join('\n') }, expand = true, mappings = {}) {
	const stats = { reads: 0, writes: 0, scans: 0, all: 0 };
	const contents = new Map(Object.entries(files)),
		handles = new Map();
	for (const [p, v] of contents) {
		const f = new TFile(p);
		f.stat = { mtime: 1600000000000, ctime: 1600000000000, size: v.length };
		handles.set(p, f);
	}
	const read = async (f) => {
		stats.reads++;
		return contents.get(f.path);
	};
	const app = {
		vault: {
			getAbstractFileByPath: (p) => handles.get(p) ?? null,
			read,
			cachedRead: read,
			modify: async (f, v) => {
				stats.writes++;
				contents.set(f.path, v);
				f.stat.size = v.length;
				f.stat.mtime++;
			},
		},
	};
	const settings = {
		...DEFAULT_SETTINGS,
		keyMappings: DEFAULT_SETTINGS.keyMappings.map((m) => ({
			...m,
			visiblePropertyName: mappings[m.canonicalKey] ?? m.visiblePropertyName,
		})),
		autoExpandParentTaskDateRange: expand,
	};
	const storage = { getSettings: () => settings, getCommittedInlinePropertyDefinitions: () => ({ entries: [] }) };
	const indexer = new OperonIndexer(app, storage),
		writer = new TaskWriter(app, indexer, settings.keyMappings);
	for (const [p, f] of handles)
		await indexer.forceReindexKnownFileAfterMutation(f, { notify: false }, contents.get(p));
	const catalog = buildLivePropertyCatalogV1(settings);
	assert(catalog.ok);
	const probe = new Probe(),
		store = new IndexedDbMutationReceiptStoreV1({ indexedDBFactory: new FakeIndexedDbFactory() });
	const revision = {
		index: { sessionId: 'fixture', ramGeneration: 1, durable: { status: 'missing' } },
		settingsFingerprint: sha256HexV1('settings'),
		pinnedGeneration: 0,
		activeTrackerGeneration: 0,
		repeatSeriesRevision: 0,
		projectSerialGeneration: 0,
		projectSerialSignature: sha256HexV1('serial'),
	};
	Object.assign(probe, {
		app,
		settings,
		storage,
		indexer,
		writer,
		aggregateCoordinator: new AggregateCoordinator(indexer, writer, () => expand),
		agentRuntimeLifecycle: { getPhase: () => 'ready' },
		agentRuntimeVaultIdentityHash: sha256HexV1('fixture'),
		agentRuntimeReceiptStore: store,
		sampleAgentRuntimeRevision: () => ({ contextRevision: revision }),
		getAgentRuntimeCatalogBuild: () => catalog,
		timeTracker: { isTimerRunning: () => false, flushPendingTransitions: async () => {} },
		readAgentRuntimeMutationSource: async (p) => ({ filePath: p, content: await read(handles.get(p)) }),
		agentRuntimeRequestRequiresPeriodicUpdateCapability: async () => false,
		awaitAgentRuntimeSettlement: async () => {},
		beginAgentRuntimeConversionIdentityTransition: async () => () => {},
	});
	probe.bind();
	const gateway = probe.agentRuntimeMutationGateway;
	delete gateway.ports.securityAuditStore;
	delete gateway.ports.createSecurityAuditEvent;
	for (const fn of ['getAllTasks', 'getAllTaskSnapshots', 'getAllOperonIds'])
		indexer[fn] = () => {
			stats.all++;
			throw Error('Whole vault scan');
		};
	const scan = indexer.indexFile.bind(indexer);
	indexer.indexFile = async (...args) => {
		stats.scans++;
		return scan(...args);
	};
	const items = rows.map(([id, fields], i) => ({
		itemRef: 'row' + i,
		target: { operonId: id, locator: probe.agentRuntimeTaskLocator(indexer.getTask(id)) },
		changes: Object.entries(fields).map(([field, value]) => ({
			field,
			valueType: catalog.value.fields.find((f) => f.canonicalKey === field)?.valueType,
			...(value === null ? { operation: 'clear' } : { value }),
		})),
	}));
	const authorization = { basis: 'user-explicit-request' },
		idempotencyKey = 'estimate-update-test';
	const request = {
		contractVersion: 1,
		requestId: 'preview',
		kind: 'mutation-preview',
		clientInstanceId: 'aggregate-test',
		idempotencyKey,
		capability: 'tasks.update.preview',
		mutationKind: 'task.update',
		...(items.length === 1
			? { target: items[0].target, spec: { operation: 'update', changes: items[0].changes } }
			: { spec: { operation: 'update-batch', items } }),
		authorization,
	};
	stats.reads = 0;
	const preview = () => gateway.preview(request);
	const apply = (plan) =>
		gateway.apply({
			contractVersion: 1,
			requestId: 'apply',
			kind: 'mutation-apply',
			plan,
			idempotencyKey,
			authorization,
			acknowledgements: [],
		});
	const get = (id) => indexer.getTask(id)?.fieldValues;
	return { probe, contents, handles, indexer, stats, preview, apply, get, gateway, store, request };
}
async function run(f) {
	const pr = await f.preview();
	assert.equal(pr.ok, true, JSON.stringify(pr.error));
	assert.equal(f.stats.writes, 0);
	const result = await f.apply(pr.plan);
	assert.equal(result.status, 'applied', JSON.stringify(result));
	assert.equal(result.postflight.status, 'verified');
	assert.equal(f.stats.all, 0);
	const writes = f.stats.writes;
	assert.equal((await f.apply(pr.plan)).status, 'already-applied');
	assert.equal(f.stats.writes, writes);
	return pr.plan;
}

for (const [kind, rows, expected] of [
	['single', single, ['1800', '2400', '2026-12-28']],
	['batch', batch, ['2400', '3000', '2026-12-30']],
])
	test('recompute parent estimates and dates for ' + kind, async () => {
		const f = await fixture(rows);
		await run(f);
		assert.equal(f.stats.writes, 1);
		assert.equal(f.stats.scans, 1);
		assert(f.stats.reads <= (kind === 'single' ? 7 : 8));
		assert.deepEqual([f.get(parent).totalEstimate, f.get(root).totalEstimate, f.get(root).dateDue], expected);
		if (kind === 'single') assert.equal(f.get(parent).dateStarted, '2026-12-19');
		assert.ok(f.get(root).datetimeModified);
		assert.equal(f.get(root).datetimeModified, f.get(parent).datetimeModified);
		assert.ok(f.contents.get('Test.md').includes('totalEstimate:: ' + expected[1]));
	});

test('inline edit updates its YAML parent in the same source', async () => {
	const f = await fixture(single, { 'Test.md': yaml + '\n' + c });
	await run(f);
	assert.equal(f.get(parent).totalEstimate, '1800');
	assert.equal(f.get(parent).dateStarted, '2026-12-19');
});

test('YAML inserts missing keys', async () => {
	const f = await fixture(single, {
		'Test.md': yaml.replace(/datetimeModified: .*\n|totalEstimate: .*\n/g, '') + '\n' + c,
	});
	await run(f);
	assert.equal(f.get(parent).totalEstimate, '1800');
	assert.equal(f.get(parent).dateStarted, '2026-12-19');
});

test('single updates seal all ancestor sources in distinct groups', async () => {
	const f = await fixture(single, { 'A.md': a, 'B.md': b, 'C.md': c });
	const plan = await run(f);
	assert.equal(plan.atomicGroups.length, 3);
	assert.equal(plan.affectedResources.length, 3);
	assert.equal(plan.predictedEffects.length, 3);
	assert.equal(f.stats.scans, 3);
	assert.equal(f.stats.writes, 3);
	assert.equal(f.get(root).totalEstimate, '2400');
});

test('combine clear and set on siblings before calculating shared totals', async () => {
	const f = await fixture(
		[
			[child, { estimate: null }],
			[sib, { estimate: 1200 }],
		],
		{ 'Test.md': [a, b, c, d].join('\n') },
	);
	await run(f);
	assert.equal(f.get(parent).totalEstimate, '1500');
	assert.equal(f.get(root).totalEstimate, '2100');
	assert.equal(f.stats.writes, 1);
});

test('clear total when the last estimate disappears', async () => {
	const f = await fixture([[child, { estimate: null }]], {
		'Test.md': [a, b.replace(' {{estimate:: 300}}', ''), c].join('\n'),
	});
	await run(f);
	assert.equal(f.get(parent).totalEstimate ?? '', '');
	assert.equal(f.get(root).totalEstimate, '600');
});

test('disable expansion', async () => {
	const f = await fixture(single, undefined, false);
	await run(f);
	assert.equal(f.get(parent).dateStarted, '2026-12-21');
	assert.equal(f.get(root).dateDue, '2026-12-24');
});

test('a source edit invalidates preview before any write', async () => {
	const f = await fixture();
	const pr = await f.preview();
	f.contents.set('Test.md', f.contents.get('Test.md') + '!');
	assert.notEqual((await f.apply(pr.plan)).status, 'applied');
	assert.equal(f.stats.writes, 0);
});

test('missing ancestors, cycles and duplicate identities prevent preview', async () => {
	for (const rootLine of ['', a + ' {{parentTask:: child01}}', a + '\n' + a]) {
		const f = await fixture(single, { 'Test.md': [rootLine, b, c].join('\n') });
		assert.equal((await f.preview()).ok, false, rootLine);
		assert.equal(f.stats.writes, 0);
	}
});

test('batch preview blocks an induced write outside its exact source', async () => {
	const f = await fixture(
		[
			[child, { estimate: 1200 }],
			[sib, { estimate: 1200 }],
		],
		{ 'Test.md': [b, c, d].join('\n'), 'A.md': a },
	);
	assert.equal((await f.preview()).ok, false);
	assert.equal(f.stats.writes, 0);
});

async function interruptAfterBatchWrite(f) {
	const persist = f.store.persistJournal.bind(f.store);
	let once = true;
	f.store.persistJournal = async (...args) => {
		await persist(...args);
		if (once && args[0].completedStepCount === 1) {
			once = false;
			throw Error('interrupt');
		}
	};
	const p = await f.preview();
	const first = await f.apply(p.plan);
	assert.equal(first.status, 'outcome-unknown', JSON.stringify(first));
	return p.plan;
}

test('recovery cannot validate stale ancestor totals', async () => {
	const f = await fixture(batch);
	const plan = await interruptAfterBatchWrite(f);
	f.gateway.ports.settleAfterMutation = async () => {
		f.get(root).totalEstimate = '1';
	};
	assert.notEqual((await f.apply(plan)).status, 'applied');
	assert.equal(f.stats.writes, 1);
});

test('batch recovery verifies a persisted step without a second write', async () => {
	const f = await fixture(batch);
	const plan = await interruptAfterBatchWrite(f);
	const recovered = await f.apply(plan);
	assert.equal(recovered.status, 'applied', JSON.stringify(recovered));
	assert.equal(f.stats.writes, 1);
	assert.equal(f.get(root).totalEstimate, '3000');
});

test('mapped YAML keys', async () => {
	const names = {
		datetimeModified: 'Updated',
		dateStarted: 'Started',
		dateDue: 'Deadline',
		totalEstimate: 'TotalEstimate',
	};
	const header = yaml.replace(/\b(\w+): /g, (_, key) => (names[key] ?? key) + ': ');
	const f = await fixture(single, { 'Test.md': header + '\n' + c }, true, names);
	await run(f);
	assert.equal(f.get(parent).totalEstimate, '1800');
	assert.equal(f.get(parent).dateStarted, '2026-12-19');
	assert.match(f.contents.get('Test.md'), /TotalEstimate: 1800/);
	assert.match(f.contents.get('Test.md'), /Deadline: .?2026-12-28/);
});

test('include all estimates and ignore cancelled dates', async () => {
	const done = d.replace('[ ]', '[x]') + ' {{dateCompleted:: 2026-12-30}} {{totalEstimate:: 7777}}';
	const cancelled =
		d.replace('[ ]', '[-]').replace(sib, 'cancel1') + ' {{dateStarted:: 2026-11-11}} {{dateDue:: 2027-01-01}}';
	const f = await fixture(single, { 'Test.md': [a, b, c, done, cancelled, '- [ ] Plain'].join('\n') });
	await run(f);
	assert.equal(f.get(parent).totalEstimate, '3000');
	assert.equal(f.get(root).totalEstimate, '3600');
	assert.equal(f.get(root).dateStarted, '2026-12-19');
	assert.equal(f.get(root).dateDue, '2026-12-30');
});

test('do not fill or shrink date bounds', async () => {
	const f = await fixture(single, {
		'Test.md': [a.replace('2026-12-24', '2026-12-31'), b.replace(range, ''), c].join('\n'),
	});
	await run(f);
	assert.equal(f.get(parent).dateStarted ?? '', '');
	assert.equal(f.get(parent).dateDue ?? '', '');
	assert.equal(f.get(root).dateDue, '2026-12-31');
});

test('dateScheduled alone expands either end', async () => {
	for (const [date, key] of [
		['2026-12-16', 'dateStarted'],
		['2026-12-31', 'dateDue'],
	]) {
		const f = await fixture([[child, { dateScheduled: date }]]);
		await run(f);
		assert.equal(f.get(parent)[key], date);
		assert.equal(f.get(root)[key], date);
	}
});

test('unchanged requests do not rewrite or reorder fields', async () => {
	for (const rows of [
		[[child, { estimate: 900 }]],
		[
			[child, { estimate: 900 }],
			[parent, { estimate: 300 }],
		],
	]) {
		const f = await fixture(rows);
		const pr = await f.preview();
		assert(pr.ok);
		const result = await f.apply(pr.plan);
		assert.equal(result.status, 'applied', JSON.stringify(result));
		assert.equal(f.stats.writes, 0);
	}
});

test('unrelated edit skips family', async () => {
	const f = await fixture([[child, { description: 'New label' }]]);
	f.probe.aggregateCoordinator.projectTaskUpdateFields = () => assert.fail('unrelated edit');
	await run(f);
	assert(!f.get(root).datetimeModified);
	assert(f.get(parent).datetimeModified);
});

test('an unindexed sibling edit invalidates the plan', async () => {
	const f = await fixture(single, { 'Test.md': [a, b, c].join('\n'), 'Sibling.md': d });
	const pr = await f.preview();
	assert(pr.ok);
	f.handles.get('Sibling.md').stat.mtime++;
	assert.notEqual((await f.apply(pr.plan)).status, 'applied');
	assert.equal(f.stats.writes, 0);
});

test('postflight rejects stale index', async () => {
	for (const rows of [single, batch]) {
		const f = await fixture(rows);
		f.gateway.ports.settleAfterMutation = async () => {
			f.get(root).totalEstimate = '1';
		};
		const pr = await f.preview();
		assert(pr.ok);
		const result = await f.apply(pr.plan);
		assert.equal(result.status, 'outcome-unknown');
		assert.notEqual(result.postflight?.status, 'verified');
	}
});

for (const fields of [{ estimate: 600, dateDue: '2026-12-24' }, { dateDue: '2026-12-24' }]) {
	test('protect an explicitly unchanged parent bound with ' + Object.keys(fields).join(', '), async () => {
		const f = await fixture([
			[parent, fields],
			[child, { estimate: 1800, dateDue: '2026-12-30' }],
		]);
		await run(f);
		assert.equal(f.get(parent).dateDue, '2026-12-24');
		assert.equal(f.get(root).dateDue, '2026-12-30');
	});
}

test('parent and child keep direct fields', async () => {
	const f = await fixture([
		[parent, { estimate: 600, dateDue: '2026-12-29', description: 'Revised' }],
		[child, { estimate: 1800, dateDue: '2026-12-30' }],
	]);
	await run(f);
	assert.equal(f.get(parent).estimate, '600');
	assert.equal(f.get(parent).totalEstimate, '2400');
	assert.equal(f.get(parent).dateDue, '2026-12-29');
	assert.equal(f.get(root).dateDue, '2026-12-30');
	assert.equal(f.indexer.getTask(parent).description, 'Revised');
});

test('a large unrelated branch stays outside the projection', async () => {
	const others = Array.from(
		{ length: 1000 },
		(_, i) => '- [ ] Other {{operonId:: oth' + (1000 + i) + '}} {{estimate:: 900}}',
	).join('\n');
	const f = await fixture(single, { 'Test.md': [a, b, c].join('\n'), 'Other.md': others });
	const get = f.indexer.getTask.bind(f.indexer);
	f.indexer.getTask = (id) => {
		assert(!id.startsWith('oth'));
		return get(id);
	};
	await run(f);
	assert.equal(f.stats.writes, 1);
	assert.equal(f.stats.scans, 1);
	assert.equal(f.contents.get('Other.md'), others);
});

test('existing creation and completion projection', async () => {
	const f = await fixture();
	await run(f);
	const tasks = [root, parent, child].map((id) => f.indexer.getTask(id));
	const coordinator = new AggregateCoordinator({ getAllTasks: () => tasks }, f.probe.writer, () => true);
	for (const checkbox of ['open', 'done']) {
		const projected = coordinator.planCreationAggregatePatches(
			[
				{
					operonId: sib,
					checkbox,
					fieldValues: { estimate: '600', dateStarted: '2026-12-18', dateDue: '2026-12-29', parentTask: parent },
					filePath: 'Test.md',
					format: 'inline',
					lineNumber: 3,
				},
			],
			'2026-12-22T11:00:00',
		);
		const byId = (id) => projected.find((row) => row.operonId === id).fieldValues;
		for (const [id, total, progress] of [
			[parent, '2400', '50'],
			[root, '3000', '33'],
		]) {
			const values = byId(id);
			assert.equal(values.totalEstimate, total);
			assert.equal(values.dateStarted, '2026-12-18');
			assert.equal(values.dateDue, '2026-12-29');
			if (checkbox === 'done') assert.equal(values.progress, progress);
		}
		assert.equal(byId(parent).directSubtaskCount, '2');
		assert.equal(byId(root).treeDescendantCount, '3');
	}
});

test('two parents share a separate source', async () => {
	const f = await fixture(single, { 'AB.md': [a, b].join('\n'), 'C.md': c });
	await run(f);
	assert.equal(f.stats.writes, 2);
	assert.equal(f.get(root).totalEstimate, '2400');
});

test('when the child and root share a source', async () => {
	const f = await fixture(single, { 'AC.md': [a, c].join('\n'), 'B.md': b });
	await run(f);
	assert.equal(f.stats.writes, 2);
	assert.equal(f.get(root).totalEstimate, '2400');
});

test('explicit unchanged root also counts as an indirect change', async () => {
	const f = await fixture([
		[root, { estimate: 600 }],
		[child, { estimate: 1800 }],
	]);
	const plan = await run(f);
	assert.equal(f.get(root).totalEstimate, '2700');
	assert.equal(plan.updateBatchEffects[0].action, 'update');
	assert.equal(plan.updateBatchEffects[0].directChange, false);
});

test('stale sibling in duplicate locations', async () => {
	const f = await fixture(single, { 'T.md': [a, b, c, d].join('\n'), 'D.md': d });
	assert.equal((await f.preview()).ok, false);
});

test('stale changed parent on separate note after preview', async () => {
	const f = await fixture(single, { 'AB.md': [a, b].join('\n'), 'C.md': c });
	const pr = await f.preview();
	f.contents.set('AB.md', f.contents.get('AB.md') + '!');
	assert.notEqual((await f.apply(pr.plan)).status, 'applied');
	assert.equal(f.stats.writes, 0);
});

test('batch recovery stays unresolved while a sibling source is stale', async () => {
	const f = await fixture(batch, { 'Test.md': [a, b, c].join('\n'), 'Sibling.md': d });
	const plan = await interruptAfterBatchWrite(f);
	f.handles.get('Sibling.md').stat.mtime++;
	const result = await f.apply(plan);
	assert.equal(result.status, 'outcome-unknown');
	assert.equal(f.stats.writes, 1);
});

test('a noncanonical duplicate cannot silently omit a sibling from its family', async () => {
	const other = d.replace(' {{parentTask:: paren01}}', '');
	const f = await fixture(single, { 'A.md': other, 'Test.md': [a, b, c, d].join('\n') });
	assert.equal(f.get(sib).parentTask ?? '', '');
	assert.equal((await f.preview()).ok, false);
	assert.equal(f.stats.writes, 0);
});

test('an unrelated duplicate does not block the updated family', async () => {
	const other = d.replace(' {{parentTask:: paren01}}', '');
	const f = await fixture(single, { 'Test.md': [a, b, c, other, other].join('\n') });
	await run(f);
	assert.equal(f.get(root).totalEstimate, '2400');
});

test('clearing an estimate also clears a stale leaf total', async () => {
	const f = await fixture([[child, { estimate: null }]], {
		'Test.md': [a, b, c + ' {{totalEstimate:: 900}}'].join('\n'),
	});
	await run(f);
	assert.equal(f.get(child).totalEstimate ?? '', '');
	assert.equal(f.get(root).totalEstimate, '900');
});

test('after YAML growth, allowed modified-time drift uses the committed child line', async () => {
	const header = yaml.replace('totalEstimate: 1200', 'externalTime: 2026-12-01T10:00:00');
	const f = await fixture(single, { 'Test.md': header + '\n' + c });
	f.gateway.ports.nowEpochMs = () => new Date(2026, 11, 22, 10).getTime();
	f.probe.app.plugins = {
		getPlugin: (id) => (id === 'update-time' ? { settings: { updatedPropertyName: 'externalTime' } } : null),
	};
	f.gateway.ports.settleAfterMutation = async () => {
		const text = f.contents
			.get('Test.md')
			.replace('externalTime: 2026-12-01T10:00:00', 'externalTime: 2026-12-22T10:00:00');
		assert.match(text, /externalTime: 2026-12-22T10:00:00/);
		f.contents.set('Test.md', text);
		await f.indexer.forceReindexKnownFileAfterMutation(f.handles.get('Test.md'), { notify: false }, text);
	};
	await run(f);
	assert.equal(f.get(parent).totalEstimate, '1800');
});
