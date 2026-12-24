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
		'prepareRuntimeTaskCreationV1',
		'buildIdentityPlaceholderCreateEffectsV1',
		'sealPeriodicNoteCreatePreviewResultV1',
		'resolveRuntimeIdentityGraphSourceBeforeContentV1',
		'resolvePeriodicNoteCreateRouteV1',
		'localToday',
		'localNow',
		'generateOperonId',
		'generateRepeatSeriesId',
		'CreationAdapterError',
		'computeReceiptTargetDigestV1',
		'buildIdentityPlaceholderJournalV1',
		'identityPlaceholderJournalsEqualV1',
		'identityPlaceholderJournalByteLengthV1',
		'GRAPH_TRANSACTION_JOURNAL_MAX_BYTES_V1',
		'resolveRuntimeIdentityGraphFreshCommitSettlementV1',
		'settleRuntimeIdentityGraphPostflightV1',
		'buildRuntimeIdentityGraphGroupResultsV1',
		'matchesRuntimeCreationJournalV1',
		'verifyRuntimeIdentityCreationEffectAfterStateV1',
		'resolveAutomationWorkflowStatus',
		'normalizeInlineTaskHeadingKeyword',
		'parseOperonTaskLineCandidate',
		'iterateMarkdownLinesOutsideFences',
		'scanYamlTask',
		'resolveWorkflowStatus',
		'buildReverseMapping',
		'TASK_STATS_CANONICAL_KEYS',
		'parseFrontmatterDocument',
		'sameTaskSourceLocatorV1',
		'guardRuntimeExactDeleteV1',
		'prepareRuntimeTaskRelationshipMutationV1',
		'matchesRuntimeRelationshipTimeV1',
		'verifyRuntimeTaskRelationshipPostflightV1',
		'verifyRuntimeSourceTransitionPostflightV1',
		'buildRuntimeConversionAncestorPredictedEffectsV1',
		'verifyRuntimeConversionAncestorSourceRevisionsV1',
		'pinnedEntryRevisionV1',
		'parseDependencyIdList',
		'isValidOperonId',
		'compareResourceKeysCanonicalV1',
		'withRuntimeVaultMutationLockV1',
		'TimeTracker',
		'RuntimeSettlementBarrierV1',
		'RuntimeLifecycleCoordinatorV1',
		'RuntimeSourceHydratorV1',
		'prepareRuntimeTimerSessionMutationV1',
		'verifyRuntimeTimerSessionPostflightV1',
		'enginePerfNow',
		'enginePerfLog',
		'clearWindowTimeout',
		'setWindowTimeout',
		'TFile',
		'TFolder',
		'splitFrontmatterDocument',
		'prepareMappedInlineProperties',
		'boundRuntimeTransactionIdV1',
		'buildLivePropertyCatalogV1',
		'buildFileTaskTemplateOptions',
		'buildWorkflowStatusIdentityIndex',
		'shouldAutoUnpinTerminalTask',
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
		'batchesHierarchySourcesV1',
		'IndexedDbMutationReceiptStoreV1',
		'executeRuntimeGraphTransactionCommitV1',
		'executeRuntimeGraphTransactionRecoveryV1',
		'reindexCommittedRuntimeTaskSourceWriteV1',
		'structuredErrorV1',
		'indexRecoveryErrorV1',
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
		'previewAgentRuntimeTaskWorkflowExecution',
		'prepareAgentRuntimeWorkflowPreview',
		'previewAgentRuntimePeriodicCreation',
		'prepareAgentRuntimePeriodicCreation',
		'resolveAgentRuntimePeriodicPlacement',
		'requireAgentRuntimeCatalogProjection',
		'prepareAgentRuntimeIdentityGraphSteps',
		'buildAgentRuntimePeriodicPlanCandidate',
		'applyAgentRuntimeIdentityCreation',
		'ensureAgentRuntimePeriodicRegistry',
		'computeTaskWorkflowPlanHash',
		'agentRuntimeIdentityJournalMatchesPlan',
		'taskWorkflowIdentityReceiptReplay',
		'agentRuntimeIdentityOutcomeUnknown',
		'agentRuntimeTaskWorkflowApplyFailure',
		'agentRuntimeTaskWorkflowPreviewFailure',
		'agentRuntimeIdentityGraphState',
		'agentRuntimeIdentityGraphStatesMatch',
		'readAgentRuntimeIdentityGraphState',
		'applyAgentRuntimeIdentityGraphStep',
		'verifyAgentRuntimeIdentityGraphSteps',
		'verifyAgentRuntimeIdentityPlanAfterState',
		'agentRuntimeReferenceTest',
		'guardAgentRuntimeDelete',
		'deleteAffectsOtherTask',
		'agentRuntimeSourceFields',
		'matchesRuntimeHierarchySource',
		'verifyAgentRuntimeDeleteAncestors',
		'committedRelationshipLocator',
		'prepareAgentRuntimeSourceTransition',
		'applyAgentRuntimeMutation',
		'planAgentRuntimeTaskFieldAggregatePatches',
		'readAgentRuntimeTaskSourceResources',
		'readVerifiedAgentRuntimeMutationTaskSource',
		'awaitAgentRuntimeSettlement',
		'flushAgentRuntimeIndexSideEffectsNow',
		'runScheduledIndexSideEffects',
		'scheduleIndexSideEffects',
		'noteIndexMaintenance',
		'autoUnpinFinishedTasks',
		'getAgentRuntimeCatalogBuild',
		'getAgentRuntimeFileTaskTemplateCandidates',
		'getFileTaskTemplateOptions',
		'invalidateAgentRuntimeTemplateCache',
		'scheduleProjectSerialIndexReconcile',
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
		"export { RepeatSeriesStore } from './src/storage/repeat-series-store';",
		"export { WriteQueue } from './src/storage/write-queue';",
		'export {withRuntimeVaultMutationLockV1,TimeTracker,RuntimeSettlementBarrierV1,RuntimeLifecycleCoordinatorV1,RuntimeSourceHydratorV1,TFile,TFolder,OperonIndexer,TaskWriter,AggregateCoordinator,FakeIndexedDbFactory,IndexedDbMutationReceiptStoreV1,sha256HexV1,canonicalJsonV1,toJsonValueV1,computeReceiptTargetDigestV1,buildLivePropertyCatalogV1};',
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
	RepeatSeriesStore,
	WriteQueue,
	withRuntimeVaultMutationLockV1,
	TimeTracker,
	RuntimeSettlementBarrierV1,
	RuntimeLifecycleCoordinatorV1,
	RuntimeSourceHydratorV1,
	TFile,
	TFolder,
	OperonIndexer,
	TaskWriter,
	AggregateCoordinator,
	FakeIndexedDbFactory,
	IndexedDbMutationReceiptStoreV1,
	sha256HexV1,
	canonicalJsonV1,
	toJsonValueV1,
	computeReceiptTargetDigestV1,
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
		index: { sessionId: 'fixture', ramGeneration: indexer.getGeneration(), durable: { status: 'missing' } },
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
		timeTracker: {
			getActiveOperonId: () => null,
			isTimerRunning: () => false,
			flushPendingTransitions: async () => {},
		},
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
	const apply = (plan, confirmed = false) =>
		probe.applyAgentRuntimeMutation({
			contractVersion: 1,
			requestId: 'apply',
			kind: 'mutation-apply',
			plan,
			idempotencyKey: request.idempotencyKey,
			authorization: confirmed ? { basis: 'user-explicit-confirmation' } : authorization,
			acknowledgements: confirmed
				? plan.requiredAcknowledgements.map((code) => ({
						code,
						planHash: plan.planHash,
						targetDigest: plan.targets[0].targetDigest,
						acknowledgedAt: new Date().toISOString(),
					}))
				: [],
		});
	const get = (id) => indexer.getTask(id)?.fieldValues;
	return { probe, contents, handles, indexer, stats, preview, apply, get, gateway, store, request };
}
async function hierarchy(files, targets, mappings = {}) {
	const f = await fixture(single, files, false, mappings);
	const deleting = targets === undefined;
	f.probe.app.fileManager = {
		trashFile: async (file) => {
			f.stats.writes++;
			f.handles.delete(file.path);
			f.contents.delete(file.path);
		},
	};
	const read = f.probe.readAgentRuntimeMutationSource;
	f.probe.readAgentRuntimeMutationSource = (p) => f.handles.has(p) ? read(p) : { filePath: p, content: null };
	f.indexer.getAllTasks = () => {
		f.stats.all++;
		return OperonIndexer.prototype.getAllTasks.call(f.indexer);
	};
	Object.assign(f.probe.storage, {
		activeTrackers: { getAll: () => [], getGeneration: () => 0 },
		repeatSeries: { getAllEntries: () => [], getRevision: () => 0 },
	});
	f.request.capability = deleting ? 'tasks.delete.preview' : 'tasks.relationship.preview';
	f.request.mutationKind = deleting ? 'task.delete' : 'task.relationship';
	f.request.spec = deleting
		? { operation: 'delete', mode: 'delete-exact-task', cascade: false }
		: { operation: 'replace-relationships', changes: [{ field: 'parentTask', targetOperonIds: targets }] };
	return f;
}

const periodPath = 'Weekly/2026-W52.md';
const firstParent = '---\noperonId: paren01\nestimate: 300\n---\n## Tasks\n';

async function periodicCreation(note = firstParent, extraFiles = {}, configure, mappings = {}) {
	const f = await fixture([], { [periodPath]: note, ...extraFiles }, false, mappings);
	const { probe, indexer } = f;
	indexer.getAllOperonIds = () => OperonIndexer.prototype.getAllOperonIds.call(indexer);
	indexer.getAllTasks = () => OperonIndexer.prototype.getAllTasks.call(indexer);
	const persisted = new Map();
	probe.app.vault.adapter = {
		exists: async path => persisted.has(path),
		read: async path => persisted.get(path),
		write: async (path, value) => persisted.set(path, value),
		remove: async path => persisted.delete(path),
	};
	const seriesStore = new RepeatSeriesStore(probe.app, new WriteQueue(), 'series.json');
	probe.storage.repeatSeries = seriesStore;
	probe.storage.periodicNoteContainers = {
		isHealthy: () => true,
		lookup: () => ({ kind: 'periodic', periodicKind: 'weekly', anchorDateKey: '2026-12-21' }),
	};
	probe.resolveEffectivePeriodicNoteConfig = async () => ({
		available: true,
		config: { kind: 'weekly', source: 'operon', format: 'GGGG-[W]WW', folder: 'Weekly', template: '', createAsOperonTask: true },
	});
	probe.resolveWeeklyNoteDailyDateHeading = async () => '## Tasks';
	probe.getPeriodicNoteService = () => ({ prepareAt: async () => ({ status: 'existing', result: { path: periodPath } }) });
	const request = {
		contractVersion: 1, requestId: crypto.randomUUID(), kind: 'mutation-preview', clientInstanceId: 'periodic-test',
		idempotencyKey: 'periodic-first-child', capability: 'tasks.create.periodic-note.preview', mutationKind: 'task.create',
		authorization: { basis: 'user-explicit-request' },
		spec: { operation: 'create', items: [{
			itemRef: 'item', description: 'Evening reminder',
			target: { representation: 'inline', mode: 'periodic-note', periodicKind: 'weekly' },
			fields: [
				{ kind: 'date', field: 'dateScheduled', value: '2026-12-23' },
				{ kind: 'datetime', field: 'datetimeStart', value: '2026-12-23T19:00:00' },
				{ kind: 'datetime', field: 'datetimeEnd', value: '2026-12-23T19:15:00' },
				{ kind: 'number', field: 'estimate', value: 900 },
			],
		}] },
	};
	configure?.(probe, request);
	const preview = await probe.previewAgentRuntimeTaskWorkflowExecution(request);
	assert.ok(preview.ok, preview.error?.reason);
	const { plan } = preview;
	const apply = (recoveryOnly = false) => probe.applyAgentRuntimeIdentityCreation({
		contractVersion: 1, requestId: crypto.randomUUID(), kind: 'mutation-apply', plan,
		idempotencyKey: request.idempotencyKey, authorization: request.authorization, acknowledgements: [],
	}, { recoveryOnly, dispatch: async () => {} });
	return { ...f, plan, apply, seriesStore, preview: () => probe.previewAgentRuntimeTaskWorkflowExecution(request) };
}

test('index recovery aligns task preview and apply without blocking completed receipts', async () => {
	for (const review of [false, true]) {
		for (const kind of ['update', 'move', 'delete', 'periodic']) {
			const f = kind === 'update' ? await fixture() : kind === 'periodic' ? await periodicCreation()
				: await hierarchy({ 'Test.md': [a, b, c].join('\n') }, kind === 'delete' ? undefined : []);
			const { plan } = await f.preview();
			assert.ok(plan);
			const run = () => kind === 'periodic' ? f.apply() : f.apply(plan, kind !== 'update');
			const { indexer } = f;
			const recover = () => {
				indexer.recoveryRequired = true;
				indexer.recovery = { attempt: 1 };
				indexer.recoveryNeedsReview = review;
			};
			recover();
			const expected = review ? 'index-review-required' : 'index-recovering';
			assert.equal(indexer.getLiveReadAuthoritySnapshot().recoveryStatus, expected.slice(6));
			const before = { ...f.stats };
			const denied = await f.preview();
			assert.equal(denied.error?.code, expected, kind);
			assert.equal(denied.error.retryable, false);
			assert.equal(denied.plan, undefined);
			const pending = await run();
			assert.equal(pending.error?.code, expected, kind);
			assert.equal(pending.mutationMayHaveApplied, false);
			assert.equal(pending.retryAllowed, false);
			assert.deepEqual(f.stats, before);
			indexer.recoveryRequired = indexer.recoveryNeedsReview = false;
			indexer.recovery = null;
			const applied = await run();
			assert.equal(applied.status, 'applied', applied.error?.reason);
			recover();
			const committed = { ...f.stats };
			assert.equal((await run()).status, 'already-applied');
			assert.deepEqual(f.stats, committed);
		}
	}
});

test('recovery during final preview or journal readback cannot produce a plan or start a write', async () => {
	for (const kind of ['update', 'move', 'delete', 'periodic']) {
		const f = kind === 'update' ? await fixture() : kind === 'periodic' ? await periodicCreation()
			: await hierarchy({ 'Test.md': [a, b, c].join('\n') }, kind === 'delete' ? undefined : []);
		const { plan } = await f.preview();
		const run = () => kind === 'periodic' ? f.apply() : f.apply(plan, kind !== 'update');
		const interrupt = (owner, key) => {
			const original = owner[key];
			owner[key] = async (...args) => {
				const result = await original.call(owner, ...args);
				owner[key] = original;
				f.indexer.recoveryRequired = true;
				return result;
			};
		};
		if (kind === 'periodic') interrupt(f.probe, 'prepareAgentRuntimeIdentityGraphSteps');
		else interrupt(f.gateway.ports, 'prepareMutation');
		assert.equal((await f.preview()).error?.code, 'index-review-required', kind);
		f.indexer.recoveryRequired = false;
		if (kind === 'update') interrupt(f.gateway.ports, 'prepareMutation');
		else interrupt(f.store, 'lookupJournal');
		const stopped = await run();
		assert.equal(stopped.error?.code, 'index-review-required', kind);
		assert.equal(stopped.mutationMayHaveApplied, false);
		assert.equal(f.stats.writes, 0);
		f.indexer.recoveryRequired = false;
		assert.equal((await run()).status, 'applied', kind);
	}
});

test('periodic first child seals the final line and rendered digest after File Task header expansion', async () => {
	const f = await periodicCreation();
	const result = await f.apply();
	const effect = f.plan.createEffects[0];
	const task = f.indexer.getTask(effect.operonId);
	assert.equal(effect.locator.lineNumber, task?.primary.lineNumber, result.error?.reason);
	assert.deepEqual(f.plan.targets[0].locator, effect.locator);
	assert.equal(effect.renderedTaskDigest, sha256HexV1(f.contents.get(periodPath).split('\n')[effect.locator.lineNumber]));
	assert.equal(result.status, 'applied', result.error?.reason);
	assert.equal(result.postflight.status, 'verified');
	assert.equal((await f.apply(true)).status, 'already-applied');
	assert.equal(f.stats.writes, 1);
});

test('periodic creation updates a mapped parent timestamp once and preserves its YAML quoting', async () => {
	for (const quote of ['', '"', "'"]) {
		const stamp = '2026-12-01T10:00:00';
		const note = firstParent.replace('estimate:', 'Updated: ' + quote + stamp + quote + '\nestimate:');
		const f = await periodicCreation(note, {}, undefined, { datetimeModified: 'Updated' });
		assert.equal(f.stats.writes, 0);
		const result = await f.apply();
		assert.equal(result.status, 'applied', result.error?.reason);
		assert.equal(result.postflight.status, 'verified');
		const updated = f.get(parent).datetimeModified;
		assert.ok(updated && updated !== stamp);
		assert.ok(f.contents.get(periodPath).includes('\nUpdated: ' + quote + updated + quote + '\n'));
		assert.equal(f.get(f.plan.createEffects[0].operonId).parentTask, parent);
		assert.equal(f.get(parent).totalEstimate, '1200');
		assert.equal((await f.apply(true)).status, 'already-applied');
		assert.equal(f.stats.writes, 1);
	}
});

test('periodic creation includes external ancestors in preview, group revisions and receipt recovery', async () => {
	const f = await periodicCreation(firstParent.replace('estimate:', 'parentTask: root001\nestimate:'), { 'Parent.md': a });
	const keys = (rows) => rows.map((r) => r.resourceKey).sort();
	const expected = ['Parent.md', periodPath];
	assert.deepEqual(keys(f.plan.affectedResources), expected);
	assert.deepEqual(keys(f.plan.atomicGroups[0].resources), expected);
	assert.deepEqual(keys(f.plan.predictedEffects), expected);
	assert.equal(f.plan.affectedResources.find(r => r.resourceKey === 'Parent.md').revision, sha256HexV1(a));
	assert.equal(f.plan.predictedEffects.find(r => r.resourceKey === 'Parent.md').action, 'update');
	const result = await f.apply();
	assert.equal(result.status, 'applied', result.error?.reason);
	assert.equal(f.stats.scans, 2);
	assert.deepEqual(keys(result.groupResults[0].resourceRevisions), expected);
	for (const r of result.groupResults[0].resourceRevisions) assert.equal(r.revision, sha256HexV1(f.contents.get(r.resourceKey)));
	assert.equal(f.get(parent).totalEstimate, '1200');
	assert.equal(f.get(root).totalEstimate, '1800');
	assert.equal((await f.apply(true)).status, 'already-applied');
	assert.equal(f.stats.writes, 2);
});

test('periodic creation resumes a written ancestor or an unreceipted child exactly once', async () => {
	for (const stop of ['ancestor', 'receipt']) {
		const f = await periodicCreation(firstParent.replace('estimate:', 'parentTask: root001\nestimate:'), { 'Parent.md': a });
		const checkpoint = f.store.persistJournal.bind(f.store);
		const finalize = f.store.finalizeReceiptAfterApplyAdmission.bind(f.store);
		if (stop === 'ancestor') {
			f.store.persistJournal = (journal, ...args) => {
				if (journal.completedStepCount === 1) throw Error('Interrupted after the first write');
				return checkpoint(journal, ...args);
			};
		} else {
			f.store.finalizeReceiptAfterApplyAdmission = async () => { throw Error('No receipt yet'); };
		}
		assert.equal((await f.apply()).status, 'outcome-unknown', stop);
		assert.equal(f.stats.writes, stop === 'ancestor' ? 1 : 2);
		f.store.persistJournal = checkpoint;
		f.store.finalizeReceiptAfterApplyAdmission = finalize;
		if (stop === 'ancestor') {
			const claim = f.store.claimJournal.bind(f.store);
			f.store.claimJournal = async (...args) => {
				const owned = await claim(...args);
				f.indexer.recoveryRequired = true;
				return owned;
			};
			const blocked = await f.apply(true);
			assert.equal(blocked.status, 'outcome-unknown');
			assert.equal(blocked.retryAllowed, false);
			assert.equal(f.stats.writes, 1);
			f.store.claimJournal = claim;
			f.indexer.recoveryRequired = false;
		}
		const recovered = await f.apply(true);
		assert.equal(recovered.status, 'applied', recovered.error?.reason);
		assert.equal(recovered.groupResults[0].resourceRevisions.length, 2);
		const replay = await f.apply(true);
		assert.equal(replay.status, 'already-applied');
		assert.equal(replay.receipt.targetDigest, f.plan.receiptTargetDigest);
		assert.equal(f.stats.writes, 2);
		assert.equal(f.get(f.plan.createEffects[0].operonId).parentTask, parent);
		assert.equal(f.contents.get(periodPath).match(/Evening reminder/g)?.length, 1);
	}
});

test('a concurrent external parent edit invalidates periodic creation before its first write', async () => {
	const f = await periodicCreation(firstParent.replace('estimate:', 'parentTask: root001\nestimate:'), { 'Parent.md': a });
	const edit = a + '\nPreserved user text';
	f.contents.set('Parent.md', edit);
	const result = await f.apply();
	assert.equal(result.status, 'failed');
	assert.equal(result.error.code, 'stale-source');
	assert.equal(f.stats.writes, 0);
	assert.equal(f.contents.get('Parent.md'), edit);
});

test('periodic creation without a container remains one note with no parent', async () => {
	const f = await periodicCreation('## Tasks\n');
	assert.deepEqual(f.plan.affectedResources.map(r => r.resourceKey), [periodPath]);
	assert.equal(f.plan.createEffects[0].resolvedParentOperonId, undefined);
	const result = await f.apply();
	assert.equal(result.status, 'applied', result.error?.reason);
	assert.equal((await f.apply(true)).status, 'already-applied');
	assert.equal(f.stats.writes, 1);
});

test('periodic creation reuses committed scans and retries a missed scan without another write', async () => {
	for (const miss of [false, true]) {
		const f = await periodicCreation();
		if (miss) {
			const scan = f.indexer.indexFile;
			f.indexer.indexFile = async () => {
				f.indexer.indexFile = scan;
				throw Error('Interrupted first scan');
			};
		}
		const result = await f.apply();
		assert.equal(result.status, 'applied', result.error?.reason);
		assert.equal(f.stats.scans, 1);
		const after = { ...f.stats };
		assert.equal((await f.apply(true)).status, 'already-applied');
		assert.deepEqual(f.stats, after);
		assert.equal(f.stats.writes, 1);
	}
});

test('periodic creation preserves a same-size concurrent edit in Markdown and RAM', async () => {
	for (const failRead of [false, true]) {
		const f = await periodicCreation();
		const { vault } = f.probe.app;
		const modify = vault.modify;
		vault.modify = async (file, content) => {
			await modify(file, content);
			f.contents.set(file.path, content.replace('Evening reminder', 'Morning reminder'));
			file.stat.mtime += 511;
		};
		if (failRead) {
			const read = f.probe.readAgentRuntimeIdentityGraphState;
			f.probe.readAgentRuntimeIdentityGraphState = async () => {
				f.probe.readAgentRuntimeIdentityGraphState = read;
				throw Error('Interrupted verification read');
			};
		}
		const result = await f.apply();
		assert.equal(result.status, 'outcome-unknown');
		assert.match(f.contents.get(periodPath), /Morning reminder/);
		assert.equal(f.indexer.getTask(f.plan.createEffects[0].operonId).description, 'Morning reminder');
		assert.equal(f.stats.writes, 1);
	}
});

test('periodic creation rejects an ambiguous shifted row without committing a source', async () => {
	const render = Probe.prototype.prepareAgentRuntimeIdentityGraphSteps;
	const f = await periodicCreation();
	f.probe.prepareAgentRuntimeIdentityGraphSteps = async function (...args) {
		const graph = await render.apply(this, args);
		const step = graph.steps[0];
		const row = step.after.content.split('\n').find(line => line.includes('Evening reminder'));
		step.after = this.agentRuntimeIdentityGraphState(step.after.content + '\n' + row);
		return graph;
	};
	const result = await f.apply();
	assert.equal(result.status, 'failed');
	assert.equal(result.error.code, 'stale-source');
	assert.equal(f.stats.writes, 0);
});

test('periodic recurrence preserves the sealed series across interruption and receipt replay', async () => {
	for (const stop of ['none', 'after-note', 'occupied', 'race', 'stale-index']) {
		const f = await periodicCreation(firstParent, {}, (probe, request) => {
			request.spec.items[0].fields.push({ kind: 'recurrence', rule: 'mode=schedule|freq=day|interval=1' });
		});
		const effect = f.plan.createEffects[0];
		const series = effect.repeatSeriesId;
		assert.ok(series);
		assert.deepEqual(f.plan.affectedResources.map(r => r.resourceKey), [periodPath, series]);
		assert.equal(f.plan.predictedEffects[1].action, 'state-change');
		assert.equal(f.plan.atomicGroups[0].resources[1].resourceKind, 'repeat-series');
		const occupy = () => f.seriesStore.ensureSeries({
			seriesId: series, sourceTaskId: 'other01', sourceFormat: 'inline', baseTitle: null, now: '2026-12-23T12:00:00',
		});
		if (stop === 'occupied') {
			await occupy();
			const result = await f.apply();
			assert.equal(result.error.code, 'stale-source');
			assert.equal(f.stats.writes, 0);
			assert.equal(f.seriesStore.getEntry(series).sourceTaskId, 'other01');
			continue;
		}
		if (stop === 'race') {
			const { vault } = f.probe.app;
			const modify = vault.modify;
			vault.modify = async (...args) => { await modify(...args); await occupy(); };
			assert.equal((await f.apply()).status, 'outcome-unknown');
			assert.equal((await f.apply(true)).status, 'outcome-unknown');
			assert.equal(f.seriesStore.getEntry(series).sourceTaskId, 'other01');
			assert.equal(f.stats.writes, 1);
			continue;
		}
		if (stop === 'stale-index') {
			f.probe.awaitAgentRuntimeSettlement = async () => { f.get(effect.operonId).repeatSeriesId = 'rswrong'; };
			assert.equal((await f.apply()).status, 'outcome-unknown');
			assert.equal((await f.apply(true)).status, 'outcome-unknown');
			assert.equal(f.stats.writes, 1);
			f.probe.awaitAgentRuntimeSettlement = async () => {};
		}
		if (stop === 'after-note') {
			const checkpoint = f.store.persistJournal.bind(f.store);
			f.store.persistJournal = async () => { throw Error('Interrupted before series'); };
			assert.equal((await f.apply()).status, 'outcome-unknown');
			assert.equal(f.stats.writes, 1);
			assert.equal(f.seriesStore.getAllSeriesIds().size, 0);
			f.store.persistJournal = checkpoint;
		}
		const result = await f.apply(stop !== 'none');
		assert.equal(result.status, 'applied', result.error?.reason);
		assert.equal(result.groupResults[0].resourceRevisions[1].resourceKey, series);
		assert.equal(f.seriesStore.getEntry(series).sourceTaskId, effect.operonId);
		assert.equal(f.get(effect.operonId).repeatSeriesId, series);
		assert.equal((await f.apply(true)).status, 'already-applied');
		assert.equal(f.stats.writes, 1);
		assert.equal(f.seriesStore.getAllSeriesIds().size, 1);
		assert.equal(f.seriesStore.getRevision(), 1);
	}
});

test('legacy journal with a misplaced child or missing parent resource cannot resume or compensate', async () => {
	for (const misplaced of [true, false]) {
		const files = misplaced ? {} : { 'Parent.md': a };
		const note = misplaced ? firstParent : firstParent.replace('estimate:', 'parentTask: root001\nestimate:');
		const f = await periodicCreation(note, files, (probe) => {
			// Reproduce the old builder, including its original digests and approval.
			const build = probe.buildAgentRuntimePeriodicPlanCandidate.bind(probe);
			probe.buildAgentRuntimePeriodicPlanCandidate = (...args) => {
				const result = build(...args);
				const { plan } = result;
				if (misplaced) {
					const effect = plan.createEffects[0];
					effect.locator = args[1].createEffects[0].locator;
					effect.renderedTaskDigest = sha256HexV1(args.at(-1)[0].after.content.split('\n')[effect.locator.lineNumber]);
					plan.targets[0].locator = effect.locator;
					plan.targets[0].targetDigest = sha256HexV1(canonicalJsonV1(toJsonValueV1(effect)));
					plan.receiptTargetDigest = computeReceiptTargetDigestV1(plan.targets);
				} else {
					plan.affectedResources.shift();
					plan.predictedEffects.shift();
					plan.atomicGroups[0].resources.shift();
				}
				return result;
			};
		});
		// Interrupt immediately after the first physical note write.
		f.store.persistJournal = async () => { throw Error('Legacy client exited'); };
		assert.equal((await f.apply()).status, 'outcome-unknown');
		assert.equal(f.stats.writes, 1);
		delete f.probe.buildAgentRuntimePeriodicPlanCandidate;
		delete f.store.persistJournal;
		const before = new Map(f.contents);
		let claimed = false;
		const claim = f.store.claimJournal.bind(f.store);
		f.store.claimJournal = (...args) => { claimed = true; return claim(...args); };
		const result = await f.apply(true);
		assert.equal(result.status, 'outcome-unknown');
		assert.equal(result.retryAllowed, false);
		assert.equal(result.receipt, undefined);
		assert.equal(claimed, false);
		assert.equal(f.stats.writes, 1);
		assert.deepEqual(f.contents, before);
	}
});

test('journal recovery verifies the written time across timezone changes without rewriting', async () => {
	const originalZone = process.env.TZ;
	try {
		for (const [targets, note, zone] of [
			[undefined, [a, b, c], 'Europe/Berlin'],
			[[], [a, b, c], 'America/New_York'],
			[undefined, [yaml, c, d], 'Europe/Berlin'],
			[[], [yaml, c, d], 'Europe/Berlin'],
		]) {
			process.env.TZ = 'UTC';
			const f = await hierarchy({ 'Test.md': note.join('\n') }, targets);
			const { plan } = await f.preview();
			const settle = f.gateway.ports.settleAfterMutation;
			f.gateway.ports.settleAfterMutation = async () => { f.get(parent).totalEstimate = '1'; };
			assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
			f.gateway.ports.settleAfterMutation = settle;
			process.env.TZ = zone;
			const result = await f.apply(plan, true);
			assert.equal(result.status, 'applied', result.error?.reason);
			assert.equal((await f.apply(plan, true)).status, 'already-applied');
			assert.equal(f.stats.writes, 1);
		}
	} finally {
		if (originalZone === undefined) delete process.env.TZ;
		else process.env.TZ = originalZone;
	}
});

test('detach from a File Task verifies the shifted inline line on first apply', async () => {
	const header = yaml.replace('datetimeModified:', 'Updated:').replace('totalEstimate:', 'TotalEstimate:');
	const f = await hierarchy({ 'Test.md': [header, c, d].join('\n') }, [], {
		datetimeModified: 'Updated',
		totalEstimate: 'TotalEstimate',
	});
	const pr = await f.preview();
	assert.ok(pr.ok, pr.error?.reason);
	const result = await f.apply(pr.plan, true);
	assert.equal(result.status, 'applied', result.error?.reason);
	assert.ok(f.indexer.getTask(child).primary.lineNumber > f.request.target.locator.lineNumber);
	assert.equal(f.get(child).parentTask ?? '', '');
	assert.equal(f.get(sib).parentTask, parent);
	assert.equal(f.get(parent).totalEstimate, '900');
	assert.equal(f.get(parent).datetimeModified, f.get(child).datetimeModified);
	assert.equal(f.stats.writes, 1);
	assert.equal(f.stats.scans, 1);
	assert.equal((await f.apply(pr.plan, true)).status, 'already-applied');
	assert.equal(f.stats.writes, 1);
});

test('exact child deletion updates the surviving File Task and siblings in one write', async () => {
	const f = await hierarchy({ 'Test.md': [yaml, c, d].join('\n') });
	const pr = await f.preview();
	assert.ok(pr.ok, pr.error?.reason);
	assert.equal(pr.plan.targets.length, 1);
	assert.equal(pr.plan.spec.cascade, false);
	assert.ok(pr.plan.requiredAcknowledgements.length > 0);
	assert.notEqual((await f.apply(pr.plan)).status, 'applied');
	assert.equal(f.stats.writes, 0);
	const result = await f.apply(pr.plan, true);
	assert.equal(result.status, 'applied', result.error?.reason);
	assert.ok(!f.get(child));
	assert.equal(f.get(sib).parentTask, parent);
	assert.ok(f.contents.get('Test.md').includes(d));
	assert.equal(f.get(parent).totalEstimate, '900');
	assert.notEqual(f.get(parent).datetimeModified, '2026-12-01T10:00:00');
	assert.equal(f.stats.writes, 1);
	assert.equal(f.stats.scans, 1);
	assert.equal((await f.apply(pr.plan, true)).status, 'already-applied');
	assert.equal(f.stats.writes, 1);
});

const fileChild = '---\noperonId: child01\nparentTask: paren01\nestimate: 900\n---\nBody';
const unlinked = c.replace(' {{parentTask:: paren01}}', '');

test('a later file mtime verifies a same-line detach or delete on the first attempt', async () => {
	for (const targets of [[], undefined]) {
		const f = await hierarchy({ 'Test.md': [yaml, c].join('\n') }, targets);
		const pr = await f.preview();
		assert.ok(pr.ok, pr.error?.reason);
		const modify = f.probe.app.vault.modify;
		f.probe.app.vault.modify = async (file, value) => {
			await modify(file, value);
			file.stat.mtime = Date.parse(pr.plan.createdAt) + 6000;
		};
		const result = await f.apply(pr.plan, true);
		assert.equal(result.status, 'applied', result.error?.reason);
		assert.equal(f.get(parent).totalEstimate ?? '', '');
		assert.ok(!f.contents.get('Test.md').includes('parentTask::'));
		if (targets) {
			assert.equal(f.indexer.getTask(child).primary.lineNumber, f.request.target.locator.lineNumber);
			assert.ok(f.get(parent).datetimeModified > f.get(child).datetimeModified);
		} else assert.ok(!f.get(child));
		assert.deepEqual([f.stats.scans, f.stats.writes], [1, 1]);
	}
});

test('attach and move update both chains once, including a common root', async () => {
	const next = '- [ ] New {{operonId:: paren02}} {{estimate:: 120}} {{parentTask:: root001}}';
	for (const row of [unlinked, c]) {
		const f = await hierarchy({ 'A.md': [a, b, d].join('\n'), 'P.md': next, 'T.md': row }, ['paren02']);
		const pr = await f.preview();
		assert.ok(pr.ok, pr.error?.reason);
		const result = await f.apply(pr.plan, true);
		assert.equal(result.status, 'applied', result.error?.reason);
		assert.equal(f.get(child).parentTask, 'paren02');
		assert.equal(f.get('paren02').totalEstimate, '1020');
		assert.equal(f.get(root).totalEstimate, '2520');
		assert.equal(f.get(root).treeDescendantCount, '4');
		for (const id of [root, 'paren02', ...(row === c ? [parent] : [])]) {
			assert.equal(f.get(id).datetimeModified, f.get(child).datetimeModified);
		}
		if (row === c) assert.equal(f.get(parent).totalEstimate, '900');
		assert.deepEqual([f.stats.scans, f.stats.writes, f.stats.all], [3, 3, 2]);
	}
});

test('exact file deletion seals the parent source and recovers without trashing twice', async () => {
	const f = await hierarchy({ 'Parent.md': [a, b, d].join('\n'), 'Child.md': fileChild });
	const pr = await f.preview();
	assert.ok(pr.ok, pr.error?.reason);
	assert.deepEqual(pr.plan.predictedEffects.map((e) => [e.resourceKey, e.action]), [
		['Parent.md', 'update'], ['Child.md', 'trash'],
	]);
	const verify = f.gateway.ports.verifyMutation;
	f.gateway.ports.verifyMutation = async () => false;
	assert.equal((await f.apply(pr.plan, true)).status, 'outcome-unknown');
	f.gateway.ports.verifyMutation = verify;
	assert.equal((await f.apply(pr.plan, true)).status, 'applied');
	assert.equal((await f.apply(pr.plan, true)).status, 'already-applied');
	assert.equal(f.contents.has('Child.md'), false);
	assert.ok(!f.get(child));
	assert.equal(f.get(parent).totalEstimate, '900');
	assert.equal(f.get(root).totalEstimate, '1500');
	assert.equal(f.get(parent).directSubtaskCount, '1');
	assert.equal(f.get(root).treeDescendantCount, '2');
	assert.deepEqual([f.stats.writes, f.stats.scans, f.stats.all], [2, 2, 0]);
});

test('exact deletion preserves every other task and refuses unsafe links', async () => {
	for (const [source, extra, configure] of [
		[c + ' {{blockedBy:: other01}}'],
		[c + ' {{related:: other01}}'],
		[c + ' {{repeat:: daily}}'],
		[c, { 'Other.md': d + ' {{blocking:: child01}}' }],
		[c, { 'Other.md': d.replace(parent, child) }],
		[c, { 'A.md': d, 'Z.md': d.replace(parent, child) }],
		[c, { 'Duplicate.md': yaml }],
		[c.replace(parent, 'missing')],
		[c, {}, (f) => (f.probe.timeTracker.isTimerRunning = () => true)],
		[c, {}, (f) => (f.probe.storage.activeTrackers.getAll = () => [{ taskId: child }])],
		[c, {}, (f) => (f.probe.storage.repeatSeries.getAllEntries = () => [{ sourceTaskId: child }])],
		[fileChild + '\n' + d, { 'A.md': d }],
		[fileChild, {}, (f) => f.contents.set('Test.md', fileChild + '\n' + d)],
		[c, {}, (f) => f.contents.set('Parent.md', yaml.replace('---\n', '---\nrelated: child01\n'))],
		[c, {}, (f) => f.contents.set('Parent.md', yaml + '\n' + d.replace(parent, child))],
		[fileChild.replace('---\n', '---\nblocking: child02\n')],
		[c, {}, (f) => f.contents.set('Test.md', c + ' {{blocking:: other01}}')],
		[c, {}, (f) => f.contents.set('Test.md', c + '\n' + d.replace(parent, child))],
	]) {
		const f = await hierarchy({ 'Parent.md': yaml, 'Test.md': source, ...extra });
		configure?.(f);
		assert.equal((await f.preview()).ok, false, source);
		assert.equal(f.stats.writes, 0);
	}
});

test('stale parent identity or a changed source cannot silently redirect a plan', async () => {
	for (const targets of [undefined, []]) {
		const f = await hierarchy({ 'A.md': yaml, 'B.md': c }, targets);
		const pr = await f.preview();
		assert.ok(pr.ok, pr.error?.reason);
		f.contents.set('A.md', yaml + '\nUser edit');
		assert.equal((await f.apply(pr.plan, true)).status, 'failed');
		f.contents.set('B.md', c.replace(parent, root));
		assert.equal((await f.preview()).ok, false);
		assert.equal(f.stats.writes, 0);
	}
});

test('stale ancestor edges and estimates fail before deletion, detach or move writes', async () => {
	for (const targets of [undefined, [], ['paren02']]) {
		for (const stale of [b.replace(root, 'paren02'), b.replace('300', '420')]) {
			const f = await hierarchy({
				'A.md': a, 'B.md': b, 'C.md': c, 'D.md': '- [ ] New {{operonId:: paren02}}',
			}, targets);
			f.contents.set('B.md', stale);
			const result = await f.preview();
			assert.equal(result.error?.code, 'stale-source');
			assert.equal(f.stats.writes, 0);
		}
	}
});

test('a stale checkbox, sibling or new child in a sealed source fails before writing', async () => {
	for (const targets of [undefined, [], ['paren02']]) {
		for (const [file, replacement] of [
			['B.md', b.replace('[ ]', '[x]')],
			['B.md', b + ' {{dateCancelled:: 2026-12-01}}'],
			['B.md', b + '\n' + d.replace(sib, 'added01')],
			['C.md', c + '\n' + d.replace('600', '1800')],
			['C.md', c + '\n' + d.replace(parent, root)],
			['C.md', c + '\n' + d.replace('[ ]', '[x]')],
			['C.md', c],
		]) {
			const f = await hierarchy({
				'A.md': a, 'B.md': b, 'C.md': c + '\n' + d, 'D.md': '- [ ] New {{operonId:: paren02}}',
			}, targets);
			f.contents.set(file, replacement);
			assert.equal((await f.preview()).error?.code, 'stale-source', replacement);
			assert.equal(f.stats.writes, 0);
		}
	}
});

test('only meaningful changes to a parent or sibling affect the operation', async () => {
	const note = [yaml, c, d].join('\n');
	for (const [content, ok] of [
		[note.replace('2026-12-24', '2026-12-23'), true],
		[note.replace('Sibling', 'Edited note'), true],
		[note.replace('---\n', '---\ndateCancelled: 2026-12-01\n'), false],
		[note.replace('600', '1800'), false],
		[note + '\n- [ ] Other {{operonId:: extra01}}', true],
	]) {
		const f = await hierarchy({ 'Test.md': note });
		f.contents.set('Test.md', content);
		const pr = await f.preview();
		assert.equal(pr.ok, ok, content);
		if (ok) assert.equal((await f.apply(pr.plan, true)).status, 'applied');
		else assert.equal(f.stats.writes, 0);
	}
});

test('sibling checks respect mapped fields and the effective workflow checkbox', async () => {
	const note = [yaml, c, d.replace('estimate::', 'Cost::') + ' {{status:: Project.Finished}}'].join('\n');
	const f = await hierarchy({ 'Test.md': note }, undefined, { estimate: 'Cost' });
	assert.equal(f.indexer.getTask(sib).checkbox, 'done');
	f.contents.set('Test.md', note.replace('Cost:: 600', 'Cost:: 800'));
	assert.equal((await f.preview()).error?.code, 'stale-source');
	f.contents.set('Test.md', note.replace('[ ] Sibling', '[x] Sibling'));
	const result = await f.preview();
	assert.ok(result.ok);
	assert.equal((await f.apply(result.plan, true)).status, 'applied');
	assert.equal(f.get(parent).totalEstimate, '900');
});

async function changeSibling(f, content) {
	const file = f.handles.get('C.md');
	await f.probe.app.vault.modify(file, content);
	await f.indexer.forceReindexKnownFileAfterMutation(file, { notify: false }, content);
}

test('the final writer guard prevents an unsafe delete and restores only the sealed prefix', async () => {
	for (const source of [c, fileChild]) {
		for (const change of ['timer', 'tracker', 'series', 'child', 'dependency', 'estimate']) {
			const f = await hierarchy({ 'A.md': yaml, 'B.md': source, 'C.md': d });
			const { plan } = await f.preview();
			const read = f.probe.app.vault.read;
			let reads = 0;
			f.probe.app.vault.read = async (file) => {
				const value = await read(file);
				if (file.path === 'B.md' && f.stats.writes === 1 && ++reads === 2) {
					if (change === 'timer') f.probe.timeTracker.isTimerRunning = () => true;
					else if (change === 'tracker') f.probe.storage.activeTrackers = {
						getGeneration: () => 1, getAll: () => [{ taskId: child }],
					};
					else if (change === 'series') f.probe.storage.repeatSeries = {
						getRevision: () => 1, getAllEntries: () => [{ sourceTaskId: child }],
					};
					else await changeSibling(f, change === 'child' ? d.replace(parent, child)
						: change === 'estimate' ? d.replace('600', '1800') : d + ' {{blockedBy:: child01}}');
				}
				return value;
			};
			const result = await f.apply(plan, true);
			assert.equal(result.status, 'failed', change);
			assert.equal(result.mutationMayHaveApplied, false);
			assert.equal(f.contents.get('B.md'), source);
			assert.equal(f.contents.get('A.md'), yaml);
			assert.equal(f.get(child).parentTask, parent);
		}
	}
});

test('a concurrent edit to the parent survives a blocked delete', async () => {
	const f = await hierarchy({ 'A.md': yaml, 'B.md': c, 'C.md': d });
	const { plan } = await f.preview();
	const write = f.probe.writer.applyTaskSourceMutation.bind(f.probe.writer);
	f.probe.writer.applyTaskSourceMutation = async (step, ...args) => {
		if (step.filePath === 'B.md') {
			f.contents.set('A.md', yaml + '\nKeep this edit');
			f.probe.timeTracker.isTimerRunning = () => true;
		}
		return write(step, ...args);
	};
	assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
	assert.equal(f.contents.get('A.md'), yaml + '\nKeep this edit');
	assert.equal(f.contents.get('B.md'), c);
});

test('recovery cannot finish deleting or detaching against stale sibling totals', async () => {
	for (const targets of [undefined, []]) {
		const f = await hierarchy({ 'A.md': yaml, 'B.md': c, 'C.md': d }, targets);
		const { plan } = await f.preview();
		const write = f.probe.writer.applyTaskSourceMutation.bind(f.probe.writer);
		f.probe.writer.applyTaskSourceMutation = (step, ...args) =>
			step.filePath === 'B.md' ? { outcome: 'conflict' } : write(step, ...args);
		assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
		f.probe.writer.applyTaskSourceMutation = write;
		await changeSibling(f, d.replace('600', '1800'));
		assert.equal((await f.apply(plan, true)).status, 'failed');
		assert.equal(f.contents.get('B.md'), c);
		assert.equal(f.contents.get('A.md'), yaml);
		assert.equal(f.get(sib).estimate, '1800');
	}
});

test('unrelated changes can finish, stable deletion does not search for inbound references again', async () => {
	for (const change of [false, true]) {
		const f = await hierarchy({ 'A.md': yaml, 'B.md': c, 'C.md': d });
		const { plan } = await f.preview();
		let searches = 0;
		const find = f.indexer.findTaskInstance.bind(f.indexer);
		f.indexer.findTaskInstance = (test) => { searches++; return find(test); };
		const write = f.probe.writer.applyTaskSourceMutation.bind(f.probe.writer);
		f.probe.writer.applyTaskSourceMutation = async (step, ...args) => {
			if (change && step.filePath === 'B.md') await changeSibling(f, d.replace('Sibling', 'Renamed'));
			return write(step, ...args);
		};
		const result = await f.apply(plan, true);
		assert.equal(result.status, 'applied', result.error?.reason);
		assert.equal((await f.apply(plan, true)).status, 'already-applied');
		assert.equal(f.get(parent).totalEstimate, '900');
		if (!change) {
			assert.equal(searches, 1);
			assert.deepEqual([f.stats.writes, f.stats.scans, f.stats.all], [2, 2, 0]);
		}
	}
});

test('a late dependency or timer after the write cannot produce a verified receipt on apply or replay', async () => {
	for (const change of ['timer', 'dependency']) {
		const f = await hierarchy({ 'A.md': yaml, 'B.md': c, 'C.md': d });
		const { plan } = await f.preview();
		const settle = f.gateway.ports.settleAfterMutation;
		f.gateway.ports.settleAfterMutation = async () => {
			if (change === 'timer') f.probe.timeTracker.isTimerRunning = () => true;
			else await changeSibling(f, d + ' {{blockedBy:: child01}}');
		};
		const result = await f.apply(plan, true);
		assert.equal(result.status, 'outcome-unknown');
		assert.equal(f.contents.get('B.md'), '');
		f.gateway.ports.settleAfterMutation = settle;
		const writes = f.stats.writes;
		assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
		assert.equal(f.stats.writes, writes);
	}
});

test('a dependency introduced during the final journal read prevents a success receipt', async () => {
	const f = await hierarchy({ 'A.md': yaml, 'B.md': c, 'C.md': d });
	const { plan } = await f.preview();
	const verify = f.gateway.ports.verifyMutationTransactionState;
	f.gateway.ports.verifyMutationTransactionState = async (...args) => {
		await changeSibling(f, d + ' {{blockedBy:: child01}}');
		return verify(...args);
	};
	assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
});

test('an indexed edit to a written parent survives and prevents the pending deletion', async () => {
	const f = await hierarchy({ 'A.md': yaml, 'B.md': c, 'C.md': d });
	const { plan } = await f.preview();
	const write = f.probe.writer.applyTaskSourceMutation.bind(f.probe.writer);
	f.probe.writer.applyTaskSourceMutation = async (step, ...args) => {
		if (step.filePath === 'B.md') {
			const file = f.handles.get('A.md');
			const content = f.contents.get('A.md').replace('900', '777');
			await f.probe.app.vault.modify(file, content);
			await f.indexer.forceReindexKnownFileAfterMutation(file, { notify: false }, content);
		}
		return write(step, ...args);
	};
	assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
	assert.match(f.contents.get('A.md'), /777/);
	assert.equal(f.contents.get('B.md'), c);
});

test('an example in a code fence cannot block recovery of an inline ancestor', async () => {
	const note = b.replace(' {{parentTask:: root001}}', '') + '\n~~~md\n' + b + '\n~~~';
	const f = await hierarchy({ 'A.md': note, 'B.md': c, 'C.md': d });
	const { plan } = await f.preview();
	const write = f.probe.writer.applyTaskSourceMutation.bind(f.probe.writer);
	f.probe.writer.applyTaskSourceMutation = (step, ...args) =>
		step.filePath === 'B.md' ? { outcome: 'conflict' } : write(step, ...args);
	assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
	f.probe.writer.applyTaskSourceMutation = write;
	assert.equal((await f.apply(plan, true)).status, 'applied');
	assert.ok(f.contents.get('A.md').includes('\n' + b + '\n'));
});

test('moving an indexed child rechecks both affected families after a partial commit', async () => {
	for (const drift of [false, true]) {
		const f = await hierarchy({
			'A.md': c, 'B.md': yaml, 'C.md': d.replace(parent, 'paren02'),
			'D.md': '- [ ] New {{operonId:: paren02}} {{estimate:: 120}}',
		}, ['paren02']);
		const { plan } = await f.preview();
		const write = f.probe.writer.applyTaskSourceMutation.bind(f.probe.writer);
		f.probe.writer.applyTaskSourceMutation = (step, ...args) =>
			step.filePath === 'B.md' ? { outcome: 'conflict' } : write(step, ...args);
		assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
		assert.equal(f.get(child).parentTask, 'paren02');
		f.probe.writer.applyTaskSourceMutation = write;
		if (drift) await changeSibling(f, d.replace(parent, 'paren02').replace('600', '1800'));
		assert.equal((await f.apply(plan, true)).status, drift ? 'failed' : 'applied');
		assert.equal(f.get(child).parentTask, drift ? parent : 'paren02');
		if (!drift) assert.equal(f.get('paren02').totalEstimate, '1620');
	}
});

test('interrupted delete or detach publishes only committed sources and resumes the suffix', async () => {
	for (const targets of [undefined, []]) {
		const f = await hierarchy({ 'A.md': yaml, 'B.md': [c, d].join('\n') }, targets);
		const pr = await f.preview();
		assert.ok(pr.ok, pr.error?.reason);
		const write = f.probe.writer.applyTaskSourceMutation.bind(f.probe.writer);
		const persist = f.store.persistJournal.bind(f.store);
		if (targets) {
			f.store.persistJournal = async (journal, ...args) => {
				if (journal.completedStepCount === 1) throw Error('Interrupted checkpoint');
				return persist(journal, ...args);
			};
		} else {
			f.probe.writer.applyTaskSourceMutation = (step, ...args) =>
				step.filePath === 'B.md' ? { outcome: 'conflict' } : write(step, ...args);
		}
		assert.equal((await f.apply(pr.plan, true)).status, 'outcome-unknown');
		assert.equal(f.get(parent).totalEstimate, '900');
		assert.equal(f.get(child).parentTask, parent);
		assert.deepEqual([f.stats.scans, f.stats.writes], [1, 1]);
		f.store.persistJournal = persist;
		f.probe.writer.applyTaskSourceMutation = write;
		assert.equal((await f.apply(pr.plan, true)).status, 'applied');
		assert.equal(!!f.get(child), !!targets);
		assert.equal(f.get(child)?.parentTask ?? '', '');
		assert.deepEqual([f.stats.scans, f.stats.writes], [3, 2]);
	}
});

test('pending deletion respects links and timers started after interruption', async () => {
	for (const change of ['timer', 'child', 'dependency']) {
		const f = await hierarchy({ 'A.md': yaml, 'B.md': c, 'C.md': d });
		const { plan } = await f.preview();
		const write = f.probe.writer.applyTaskSourceMutation.bind(f.probe.writer);
		f.probe.writer.applyTaskSourceMutation = (step, ...args) =>
			step.filePath === 'B.md' ? { outcome: 'conflict' } : write(step, ...args);
		assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
		f.probe.writer.applyTaskSourceMutation = write;
		if (change === 'timer') f.probe.timeTracker.isTimerRunning = () => true;
		else {
			const file = f.handles.get('C.md');
			const content = change === 'child' ? d.replace(parent, child) : d + ' {{blockedBy:: child01}}';
			await f.probe.app.vault.modify(file, content);
			await f.indexer.forceReindexKnownFileAfterMutation(file, { notify: false }, content);
		}
		assert.equal((await f.apply(plan, true)).status, 'failed');
		assert.equal(f.contents.get('B.md'), c);
		assert.equal(f.contents.get('A.md'), yaml);
		assert.equal(f.get(child).parentTask, parent);
	}
});

test('postflight and recovery reject stale RAM and verify without replaying the write', async () => {
	for (const [targets, drift] of [
		[undefined, (f) => (f.get(parent).totalEstimate = '1')],
		[[], (f) => (f.indexer.getTask(child).primary.lineNumber += 1)],
		[[], (f) => (f.get(child).datetimeModified = '2099-01-01T10:00:00')],
		[[], (f) => (f.get(parent).datetimeModified = '2000-01-01T10:00:00')],
	]) {
		const f = await hierarchy({ 'Test.md': [yaml, c, d].join('\n') }, targets);
		const pr = await f.preview();
		assert.ok(pr.ok, pr.error?.reason);
		const settle = f.gateway.ports.settleAfterMutation;
		f.gateway.ports.settleAfterMutation = async () => drift(f);
		assert.equal((await f.apply(pr.plan, true)).status, 'outcome-unknown');
		assert.equal((await f.apply(pr.plan, true)).status, 'outcome-unknown');
		f.gateway.ports.settleAfterMutation = settle;
		assert.equal((await f.apply(pr.plan, true)).status, 'applied');
		assert.equal(f.stats.writes, 1);
	}
});

test('postflight never accepts a foreign edit to committed Markdown', async () => {
	const f = await hierarchy({ 'Test.md': [yaml, c, d].join('\n') }, []);
	const { plan } = await f.preview();
	f.gateway.ports.settleAfterMutation = async () => f.contents.set('Test.md', f.contents.get('Test.md') + '\nUser edit');
	assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
	assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
	assert.ok(f.contents.get('Test.md').endsWith('User edit'));
	assert.equal(f.stats.writes, 1);
});

test('unchanged links need no aggregate write, timestamp advance or retry', async () => {
	for (const interrupted of [false, true]) {
		const f = await hierarchy({ 'Test.md': [yaml, c].join('\n') }, [parent]);
		const { plan } = await f.preview();
		if (interrupted) {
			f.gateway.ports.verifyMutation = async () => false;
			assert.equal((await f.apply(plan, true)).status, 'outcome-unknown');
		}
		assert.equal((await f.apply(plan, true)).status, 'applied');
		assert.equal(f.stats.writes, 0);
		if (!interrupted) assert.equal(f.stats.scans, 0);
	}
});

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

for (const [label, change, expected] of [
	['unrelated note', { note: 'updated' }, ['one', 'extra', 'two', 'last']],
	['tag replacement', { tags: ['new'] }, ['new']],
	['tag clear', { tags: null }, []],
]) test('inline tag fields survive only unrelated edits: ' + label, async () => {
	const fields = '{{tags:: extra; #two}} {{tags:: last, one}}';
	const line = c.replace('Child', 'Child #one #one') + ' ' + fields;
	const f = await fixture([[child, change]], { 'Test.md': [a, b, line].join('\n') });
	await run(f);
	assert.deepEqual(f.indexer.getTask(child).tags, expected);
	const saved = f.contents.get('Test.md');
	if ('note' in change) {
		assert.ok(saved.includes(fields));
		assert.ok(saved.includes('#one #one'));
		assert.equal(f.get(child).note, change.note);
	} else {
		assert.ok(!saved.includes('{{tags::'));
		assert.ok(!saved.includes('#one'));
	}
	assert.equal(f.stats.writes, 1);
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

async function interruptAfterSourceWrite(f) {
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
	const plan = await interruptAfterSourceWrite(f);
	f.gateway.ports.settleAfterMutation = async () => {
		f.get(root).totalEstimate = '1';
	};
	assert.notEqual((await f.apply(plan)).status, 'applied');
	assert.equal(f.stats.writes, 1);
});

test('batch recovery verifies a persisted step without a second write', async () => {
	const f = await fixture(batch);
	const plan = await interruptAfterSourceWrite(f);
	const recovered = await f.apply(plan);
	assert.equal(recovered.status, 'applied', JSON.stringify(recovered));
	assert.equal(f.stats.writes, 1);
	assert.equal(f.get(root).totalEstimate, '3000');
});

test('numeric File Task IDs survive preview, apply, verification and replay', async () => {
	for (const [line, id] of [
		['operonId: 1234567', '1234567'],
		['Task ID: 1234567', '1234567'],
		['operonId: "0123456"', '0123456'],
		['operonId:\n  1234567', '1234567'],
		['Task ID: # mapped\n  7654321', '7654321'],
		['{operonId: 1234567, estimate: 900}', '1234567'],
		['{"Task ID": 7654321, other: {operonId: 1234567}}', '7654321'],
	]) {
		const f = await fixture([[id, { note: 'updated' }]], {
			'Test.md': ['---', line, '---', 'Body'].join('\n'),
		}, true, line.includes('Task ID') ? { operonId: 'Task ID' } : {});
		await run(f);
		assert.equal(f.get(id).operonId, id);
		assert.equal(f.get(id).note, 'updated');
		assert.equal(f.stats.writes, 1);
		assert.equal(f.stats.scans, 1);
		assert.ok(f.contents.get('Test.md').endsWith('\nBody'));
	}
});

test('numeric File Task source changes cannot redirect or normalize a stale edit', async () => {
	const make = () => fixture([['1234567', { note: 'must not write' }]], { 'Test.md': '---\noperonId: 1234567\n---\nBody' });
	for (const value of [
		'operonId: 1234567.0', 'operonId: 001234567', 'operonId: +1234567', 'operonId: 1234568',
		'operonId:\n  001234567', '{other: {operonId: 1234567}, operonId: +1234567}',
	]) {
		const f = await make();
		const content = '---\n' + value + '\n---\nBody';
		f.contents.set('Test.md', content);
		const preview = await f.preview();
		const result = preview.ok ? await f.apply(preview.plan) : preview;
		assert.equal(result.error?.code, 'stale-source', value);
		assert.equal(f.stats.writes, 0);
		assert.equal(f.contents.get('Test.md'), content);
	}
	const f = await make();
	const preview = await f.preview();
	assert.ok(preview.ok);
	f.contents.set('Test.md', '---\noperonId: "1234567"\n---\nBody');
	assert.equal((await f.apply(preview.plan)).error?.code, 'stale-source');
	assert.equal(f.stats.writes, 0);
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
	const plan = await interruptAfterSourceWrite(f);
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

test('after YAML growth, allowed modified-time drift uses the committed child line', async (t) => {
	t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 22, 10) });
	const header = yaml.replace('totalEstimate: 1200', 'externalTime: 2026-12-01T10:00:00');
	const f = await fixture(single, { 'Test.md': header + '\n' + c });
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

async function sessionFixture(files, rows = single) {
	const f = await fixture(rows, files);
	const { probe, indexer, handles, stats } = f;
	const lifecycle = new RuntimeLifecycleCoordinatorV1();
	const startup = lifecycle.beginSettling();
	lifecycle.markReady();
	startup();
	stats.resumes = 0;
	stats.aggregateRefreshes = 0;
	const tracker = new TimeTracker(
		probe.app,
		indexer,
		probe.writer,
		{
			getActiveForUser: () => null,
			refreshFromDisk: async () => 'unchanged',
		},
		() => probe.settings,
		undefined,
		async (id, modifiedTimestamp) => {
			stats.aggregateRefreshes++;
			return probe.aggregateCoordinator.refreshDurationAfterTaskIds([id], { modifiedTimestamp });
		},
	);
	tracker.subscribe((_event, context) => {
		if (context?.fromIndexRefresh) stats.resumes++;
	});
	delete probe.awaitAgentRuntimeSettlement;
	probe.storage.projectSerials = { drain: async () => {} };
	Object.assign(probe, {
		timeTracker: tracker,
		agentRuntimeLifecycle: lifecycle,
		indexSideEffectSettlement: new RuntimeSettlementBarrierV1(
			lifecycle,
			'index-side-effects',
			'index refresh failed',
		),
		indexSideEffectsPendingReadingViewFallback: null,
		aggregateRuntimeSettlements: new Set(),
		awaitSettingsReindexSettlement: async () => {},
		recurrenceService: { reconcileStoredSeries: async () => {} },
		reconcileAdditiveDependencyLinksWhenSafe: async () => 0,
		refreshViews: () => {},
		syncDuplicateConflictUi: () => {},
		autoUnpinFinishedTasks: async () => {},
		isAgentRuntimeMutationPathContained: async () => true,
		agentRuntimeSourceHydrator: new RuntimeSourceHydratorV1({
			read: async (p) => {
				const file = handles.get(p);
				return {
					content: await probe.app.vault.read(file),
					mtimeMs: file.stat.mtime,
					sizeBytes: file.stat.size,
					stable: true,
				};
			},
		}),
	});
	Object.assign(f.request, {
		capability: 'timers.session.preview',
		mutationKind: 'timer.session',
		spec: { operation: 'add-session', start: '2026-12-22T09:00:00', end: '2026-12-22T09:12:00' },
	});
	return f;
}

test('ordinary edits skip idle timer, series and project work without losing coalesced changes', async () => {
	const { probe, stats } = await sessionFixture();
	let serial = 0, series = 0, renders = 0;
	probe.startupReady = true;
	probe.scheduleProjectSerialIndexReconcile = () => serial++;
	probe.recurrenceService.reconcileStoredSeries = async () => series++;
	probe.refreshViews = () => renders++;
	const edit = (fields) => {
		const before = { operonId: child, fieldValues: {} };
		probe.noteIndexMaintenance({ kind: 'incremental', changes: [{ before, after: { ...before, fieldValues: fields } }] });
		probe.scheduleIndexSideEffects();
	};
	const counts = () => [serial, series, stats.resumes, renders];
	edit({ note: 'only' });
	await probe.flushAgentRuntimeIndexSideEffectsNow();
	assert.deepEqual(counts(), [0, 0, 0, 1]);
	edit({ parentTask: parent });
	edit({ repeatSeriesId: 'series1' });
	edit({ trackers: '2026-12-22T09:00:00/2026-12-22T09:12:00' });
	edit({ note: 'last' });
	await probe.flushAgentRuntimeIndexSideEffectsNow();
	assert.deepEqual(counts(), [1, 1, 1, 2]);
	probe.noteIndexMaintenance({ kind: 'full' });
	probe.scheduleIndexSideEffects();
	await probe.flushAgentRuntimeIndexSideEffectsNow();
	assert.deepEqual(counts(), [2, 2, 2, 3]);

	probe.recurrenceService.reconcileStoredSeries = async () => {
		if (++series === 3) throw new Error('injected series failure');
	};
	edit({ repeatSeriesId: 'series2' });
	await probe.flushAgentRuntimeIndexSideEffectsNow();
	assert.ok(probe.agentRuntimeLifecycle.hasError('index-side-effects'));
	edit({ note: 'retry' });
	await probe.flushAgentRuntimeIndexSideEffectsNow();
	assert.deepEqual(counts(), [2, 4, 2, 5]);
	assert.equal(probe.agentRuntimeLifecycle.getPhase(), 'ready');
	assert.equal(stats.all, 0);
});

test('auto-unpin reads pinned tasks only and preserves missing and open IDs', async () => {
	const probe = new Probe();
	let pins = [], writes = 0;
	const reads = [];
	probe.settings = { pipelines: [] };
	probe.pinnedCache = {
		getPinnedIds: () => pins,
		removePinnedIds: (ids) => { pins = pins.filter(id => !ids.includes(id)); writes++; },
	};
	probe.indexer = { getTask(id) {
		reads.push(id);
		return id === 'missing' ? undefined : { checkbox: id, fieldValues: {} };
	} };
	await probe.autoUnpinFinishedTasks();
	pins = ['done', 'missing', 'open', 'cancelled'];
	await probe.autoUnpinFinishedTasks();
	assert.deepEqual(reads, ['done', 'missing', 'open', 'cancelled']);
	assert.deepEqual(pins, ['missing', 'open']);
	assert.equal(writes, 1);
});

test('template catalog reuses settings and refreshes on folder membership changes', () => {
	const probe = new Probe();
	const folder = new TFolder('Templates');
	const file = Object.assign(new TFile('Templates/One.md'), { parent: folder });
	folder.children.push(file);
	let reads = 0;
	probe.settings = { ...DEFAULT_SETTINGS, fileTaskTemplateFolder: folder.path };
	probe.app = { vault: { getAbstractFileByPath(path) {
		assert.equal(path, folder.path);
		reads++;
		return folder;
	} } };
	probe.getAgentRuntimeSettingsFingerprint = () => 'stable';
	const first = probe.getAgentRuntimeCatalogBuild();
	assert.ok(first.ok);
	assert.match(JSON.stringify(first), /Templates\/One.md/);
	probe.invalidateAgentRuntimeTemplateCache(new TFile('Unrelated.md'));
	assert.equal(probe.getAgentRuntimeCatalogBuild(), first);
	assert.equal(reads, 1);
	folder.children.pop();
	probe.invalidateAgentRuntimeTemplateCache(new TFile('Moved.md'), file.path);
	const empty = probe.getAgentRuntimeCatalogBuild();
	assert.doesNotMatch(JSON.stringify(empty), /Templates\/One.md/);
	folder.children.push(file);
	probe.invalidateAgentRuntimeTemplateCache(file);
	assert.deepEqual(probe.getAgentRuntimeCatalogBuild(), first);
	folder.children.pop();
	file.parent = null;
	probe.invalidateAgentRuntimeTemplateCache(file);
	assert.deepEqual(probe.getAgentRuntimeCatalogBuild(), empty);
	assert.equal(reads, 4);
});

function checkSession(f) {
	assert.equal(f.probe.agentRuntimeLifecycle.getPhase(), 'ready');
	assert.deepEqual(
		f.probe.timeTracker.getTaskSessions(child).map((s) => s.durationSeconds),
		[720],
	);
	assert.deepEqual(
		[f.get(child).duration, f.get(parent).totalDuration, f.get(root).totalDuration],
		['720', '720', '720'],
	);
	const bytes = [...f.contents.values()].join('\n');
	assert.equal(bytes.match(/2026-12-22T09:00:00\/2026-12-22T09:12:00/g)?.length, 1);
	assert.equal(bytes.match(/totalDuration:: 720/g)?.length, 2);
	assert.equal(f.stats.all, 0);
}

test('timer session settles a pending index refresh and admits a subsequent edit', { timeout: 3000 }, async () => {
	const f = await sessionFixture();
	const { probe, stats } = f;
	const created = [];
	probe.timeTracker.subscribeSessionCreated((s) => created.push(s.durationSeconds));
	const modify = probe.app.vault.modify;
	probe.app.vault.modify = async (...args) => {
		await modify(...args);
		probe.scheduleIndexSideEffects(false);
	};
	await run(f);
	checkSession(f);
	assert.deepEqual(created, [720]);
	assert.equal(stats.resumes, 1);
	assert.equal(stats.writes, 1);
	assert.equal(stats.scans, 1);
	f.request.idempotencyKey = 'subsequent-update';
	f.request.spec = { ...f.request.spec, operation: 'update-session', sessionNumber: 1, end: '2026-12-22T09:15:00' };
	const next = await f.preview();
	assert.ok(next.ok, JSON.stringify(next));
	assert.equal((await f.apply(next.plan)).status, 'applied');
	assert.equal(f.get(root).totalDuration, '900');
	assert.equal(stats.resumes, 2);
	assert.equal(stats.scans, 2);
	assert.deepEqual(created, [720]);
});

test(
	'timer session keeps multi-source writes together during an in-flight index refresh',
	{ timeout: 3000 },
	async () => {
		const f = await sessionFixture({ 'A.md': a, 'B.md': b, 'C.md': c });
		const { probe, stats } = f;
		const modify = probe.app.vault.modify;
		let queued;
		probe.app.vault.modify = async (...args) => {
			await modify(...args);
			if (stats.writes !== 1) return;
			probe.indexSideEffectSettlement.ensure();
			void probe.runScheduledIndexSideEffects();
			queued = probe.timeTracker.runWithTransitionLock(async () => [
				stats.writes,
				f.get(child).duration,
				f.get(root).totalDuration,
			]);
		};
		await run(f);
		assert.deepEqual(await queued, [3, '720', '720']);
		assert.equal(stats.resumes, 1);
		assert.equal(stats.scans, 3);
		checkSession(f);
	},
);

test('timer session recovers the same plan without duplicating a persisted session', { timeout: 3000 }, async () => {
	const f = await sessionFixture({ 'A.md': c, 'B.md': b, 'C.md': a });
	const plan = await interruptAfterSourceWrite(f);
	assert.equal(f.stats.writes, 1);
	assert.match(f.contents.get('A.md'), /duration:: 720/);
	assert.equal(f.get(child).duration, '720');
	assert.equal(f.stats.scans, 1);
	const modify = f.probe.app.vault.modify;
	f.probe.app.vault.modify = async (...args) => {
		await modify(...args);
		if (f.stats.writes === 2) f.probe.scheduleIndexSideEffects(false);
	};
	const result = await f.apply(plan);
	assert.equal(result.status, 'applied', JSON.stringify(result));
	assert.equal(result.postflight.status, 'verified');
	assert.equal((await f.apply(plan)).status, 'already-applied');
	assert.equal(f.stats.writes, 3);
	assert.equal(f.stats.resumes, 1);
	checkSession(f);
});

test('timer session on a numeric File Task verifies and replays without another write', async () => {
	const id = '1234567';
	const f = await sessionFixture({ 'Test.md': '---\noperonId: 1234567\n---\nBody' }, [[id, { note: 'unused' }]]);
	await run(f);
	assert.equal(f.get(id).duration, '720');
	assert.equal(f.probe.timeTracker.getTaskSessions(id).length, 1);
	assert.equal(f.stats.writes, 1);
	assert.equal(f.stats.scans, 1);
});

test('timer session preserves inline tag fields on both child and parent', async () => {
	const files = { 'Test.md': [a, b + ' {{tags:: parent}}', c + ' #one #one {{tags:: #one; two}}'].join('\n') };
	const f = await sessionFixture(files);
	await run(f);
	checkSession(f);
	assert.deepEqual(f.indexer.getTask(child).tags, ['one', 'two']);
	assert.deepEqual(f.indexer.getTask(parent).tags, ['parent']);
	assert.equal(f.stats.scans, 1);
	assert.equal(f.stats.writes, 1);
});

test('timer session without pending maintenance does not schedule an index refresh', async () => {
	const f = await sessionFixture();
	await run(f);
	checkSession(f);
	assert.equal(f.stats.resumes, 0);
	assert.equal(f.stats.aggregateRefreshes, 0);
	assert.equal(f.stats.scans, 1);
	assert.ok(f.stats.reads <= 7);
	assert.equal(f.stats.writes, 1);
});

test('timer session holds a queued local edit until the Runtime receipt is durable', { timeout: 3000 }, async () => {
	const f = await sessionFixture({ 'Test.md': c.replace(' {{parentTask:: paren01}}', '') });
	const { probe, stats } = f;
	const modify = probe.app.vault.modify;
	probe.app.vault.process = async (file, transform) => {
		const bytes = transform(f.contents.get(file.path));
		await probe.app.vault.modify(file, bytes);
		return bytes;
	};
	let local;
	probe.app.vault.modify = async (...args) => {
		await modify(...args);
		if (stats.writes === 1) {
			local = probe.timeTracker.addSession(child, '2026-12-22T10:00:00', '2026-12-22T10:03:00');
			probe.scheduleIndexSideEffects(false);
		}
	};
	const { plan } = await f.preview();
	const result = await f.apply(plan);
	assert.equal(result.status, 'applied', JSON.stringify(result));
	assert.equal(await local, true);
	assert.equal((await f.apply(plan)).status, 'already-applied');
	assert.equal(stats.writes, 2);
	assert.equal(stats.aggregateRefreshes, 1);
	assert.equal(f.get(child).duration, '900');
	assert.deepEqual(
		probe.timeTracker.getTaskSessions(child).map((s) => s.durationSeconds),
		[180, 720],
	);
});

test('timer session unchanged edit and confirmed last removal keep parent durations accurate', async () => {
	const f = await sessionFixture();
	await run(f);
	f.request.idempotencyKey = 'same-session-without-change';
	f.request.spec = { ...f.request.spec, operation: 'update-session', sessionNumber: 1 };
	const same = await f.preview();
	assert.ok(same.ok, JSON.stringify(same));
	const sameResult = await f.apply(same.plan);
	assert.equal(sameResult.status, 'applied', JSON.stringify(sameResult));
	assert.equal(f.stats.writes, 1);
	assert.equal(f.stats.scans, 1);
	checkSession(f);
	f.request.idempotencyKey = 'remove-session-last';
	f.request.spec = { operation: 'remove-session', sessionNumber: 1 };
	const removal = await f.preview();
	assert.ok(removal.ok, JSON.stringify(removal));
	assert.equal((await f.apply(removal.plan)).status, 'failed');
	assert.equal(f.stats.writes, 1);
	const removed = await f.apply(removal.plan, true);
	assert.equal(removed.status, 'applied', JSON.stringify(removed));
	assert.equal(f.stats.writes, 2);
	assert.equal(f.stats.scans, 2);
	assert.deepEqual(f.probe.timeTracker.getTaskSessions(child), []);
	assert.equal(f.get(parent).totalDuration ?? '', '');
	assert.equal(f.get(root).totalDuration ?? '', '');
	assert.equal(f.stats.all, 0);
});

test('timer session recovery must reject a stale ancestor in RAM', async () => {
	const f = await sessionFixture();
	const plan = await interruptAfterSourceWrite(f);
	f.gateway.ports.settleAfterMutation = async () => {
		f.get(root).totalDuration = '1';
	};
	assert.notEqual((await f.apply(plan)).status, 'applied');
	assert.equal(f.stats.writes, 1);
});

test('timer session cannot silently omit a broken parent link', async () => {
	const f = await sessionFixture();
	const get = f.indexer.secondary.getChildIds.bind(f.indexer.secondary);
	f.indexer.secondary.getChildIds = (id) => (id === parent ? new Set() : get(id));
	assert.equal((await f.preview()).ok, false);
	assert.equal(f.stats.writes, 0);
});

test('timer session waits for the vault before occupying the tracker queue', { timeout: 3000 }, async () => {
	const f = await sessionFixture();
	const { plan } = await f.preview();
	let pending;
	await withRuntimeVaultMutationLockV1(f.probe.agentRuntimeVaultIdentityHash, async () => {
		pending = f.apply(plan);
		await new Promise((resolve) => setImmediate(resolve));
		await f.probe.timeTracker.flushPendingTransitions();
		assert.equal(f.stats.writes, 0);
	});
	const result = await pending;
	assert.equal(result.status, 'applied', JSON.stringify(result));
	checkSession(f);
});

test(
	'timer session refresh waits for earlier transitions without waiting on the session itself',
	{ timeout: 3000 },
	async () => {
		const { probe, stats } = await sessionFixture();
		const tracker = probe.timeTracker;
		const previous = Promise.withResolvers();
		const committed = Promise.withResolvers();
		const first = tracker.runWithTransitionLock(() => previous.promise);
		const history = tracker.runSerializedSessionMutation(() => committed.promise);
		const refresh = tracker.resumeFromIndex();
		const following = tracker.runWithTransitionLock(async () => stats.resumes);
		await new Promise((resolve) => setImmediate(resolve));
		assert.equal(stats.resumes, 0);
		previous.resolve();
		await first;
		await refresh;
		assert.equal(stats.resumes, 1);
		committed.resolve();
		await history;
		assert.equal(await following, 1);
	},
);

test('timer session includes a YAML sibling whose parent id has padding', async () => {
	const extra = '---\noperonId: sibli01\nparentTask: " paren01 "\nduration: 60\n---\n';
	const f = await sessionFixture({ 'Test.md': [a, b, c].join('\n'), 'Sibling.md': extra });
	assert.ok(f.get(sib));
	await run(f);
	assert.equal(f.get(parent).totalDuration, '780');
	assert.equal(f.get(root).totalDuration, '780');
	assert.equal(f.contents.get('Sibling.md'), extra);
	const { secondary } = f.indexer;
	secondary.rebuild(new Map([root, parent, child, sib].map((id) => [id, f.indexer.getTask(id)])));
	assert.ok(secondary.getChildIds(parent).has(sib));
	secondary.applyTaskDeltas([{ before: f.indexer.getTask(sib) }]);
	assert.ok(!secondary.getChildIds(parent).has(sib));
});

test('timer session cannot verify a failed parent scan even when duration is unchanged', async () => {
	const f = await sessionFixture({ 'A.md': a, 'B.md': b, 'C.md': c });
	await run(f);
	f.gateway.ports.nowEpochMs = () => Date.now() + 2000;
	f.request.idempotencyKey = 'session-move-keeping-duration';
	f.request.spec = {
		operation: 'update-session',
		sessionNumber: 1,
		start: '2026-12-22T10:00:00',
		end: '2026-12-22T10:12:00',
	};
	const { plan } = await f.preview();
	const scan = f.indexer.indexFile.bind(f.indexer);
	let failed = false;
	f.indexer.indexFile = async (file, ...args) => {
		if (file.path === 'B.md' && !failed) {
			failed = true;
			throw Error('interrupted scan');
		}
		return scan(file, ...args);
	};
	const result = await f.apply(plan);
	assert.ok(failed);
	assert.equal(result.status, 'outcome-unknown', JSON.stringify(result));
	const writes = f.stats.writes;
	const recovered = await f.apply(plan);
	assert.equal(recovered.status, 'applied', JSON.stringify(recovered));
	assert.equal(f.stats.writes, writes);
	assert.equal(f.get(parent).totalDuration, '720');
});
