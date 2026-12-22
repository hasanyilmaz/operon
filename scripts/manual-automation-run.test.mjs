import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const tmp = await mkdtemp(path.join(tmpdir(), 'operon-manual-rule-'));
after(() => rm(tmp, { recursive: true, force: true }));
const out = path.join(tmp, 'helpers.mjs');
const settingsSource = ts.createSourceFile('settings-tab.ts', await readFile(path.join(root, 'src/ui/settings-tab.ts'), 'utf8'), ts.ScriptTarget.Latest, true);
const settingsTab = settingsSource.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === 'OperonSettingsTab');
const editorSource = ['automationEditorSource','buildSettingsSearchControl','getControlValue','setControlValue'].map(name =>
	settingsTab.members.find(member => member.name?.getText(settingsSource) === name).getText(settingsSource)).join('\n');
await build({ stdin: { resolveDir: root, loader: 'ts', contents: `
	export { Modal, TFile, TFolder, Notice, parseYaml } from 'obsidian';
	export { countNoteScans } from './scripts/test-support/automation-markdown-scan-probe.mjs';
	export { withSettingsFixture } from './scripts/test-support/settings-preservation-harness';
	export { createAutomationRule, readAutomationRules } from './src/core/automation-rules';
	export { AutomationRuleMembership } from './src/systems/automation-rule-membership';
	export { deactivateAutomationRules, AutomationRunner, selectAutomationInputs } from './src/systems/manual-automation-run';
	export { filterUsesLocalDay } from './src/core/filter-evaluator';
	export { localToday } from './src/core/local-time';
	export { registerWorkspaceDayRefresh } from './src/core/filter-day-refresh';
	export { AutomationFileMoves } from './src/systems/automation-file-moves';
	export { FileTaskArchiver } from './src/systems/file-task-archiver';
	export { FileTaskPipelineMover } from './src/systems/file-task-pipeline-mover';
	export { AutoAutomationEvents, automationTaskImage, createAutomationSourceObserver } from './src/systems/auto-automation-events';
	import { getNativePropertyIndex } from './src/indexer/native-property-index';
	import { projectIndexedNativeProperties } from './src/ui/table/table-native-property';
	export { NativePropertyIndex } from './src/indexer/native-property-index';
	export { getNativePropertyIndex, projectIndexedNativeProperties };
	import { DEFAULT_MOVE_CONFIRMATION, MOVE_CONFIRMATIONS, AUTOMATION_CONFIRMATIONS, isAutomationRulesSettings, readAutomationRules } from './src/core/automation-rules';
	import { automationOptionKey, automationConfirmationOptions } from './src/ui/settings/automation-rules';
	export class AutomationEditorHost { ${editorSource} }
	export { OperonIndexer } from './src/indexer/indexer';
	export { classifyPeriodicFileTask } from './src/core/periodic-note-parent-realignment';
	export { captureAutomationReadState } from './src/systems/automation-read-state';
	export { prepareAutomationWork } from './src/systems/automation-task-writes';
	export { automationApprovalModal, showAutomationResult } from './src/ui/manual-automation-feedback';
	export { requestFloatingPanelCloseForRoot } from './src/ui/field-pickers/common';
	export { expandListAction, validAction } from './src/ui/automation-action-editor';
	export { collectNativeFieldValueCandidates } from './src/ui/custom-field-surfaces';
	export { AutomationRuleModal, savedAutomationRunError, shouldRunSavedRule } from './src/ui/automation-rule-modal';
	export { exportOperonSettingsBackupJsonV1 } from './src/core/settings-backup-export';
	export { preflightOperonSettingsBackupRestoreV1 } from './src/core/settings-backup-preflight';
	export { createOperonSettingsBackupApplyAcknowledgementV1 } from './src/core/settings-backup-apply';
	export { mountAutomationRules, openAutomationEditor } from './src/ui/settings/automation-rules';
	export { OperonCommandLinks } from './src/systems/operon-command-links';
	export { statusDockDocument } from './scripts/test-support/status-dock-dom';
	export { t } from './src/core/i18n';
	export { WriteQueue } from './src/storage/write-queue';
	export { RepeatSeriesStore } from './src/storage/repeat-series-store';
	export { RecurrenceService } from './src/systems/recurrence-service';
	export { buildProjectedRecurringCalendarItems } from './src/systems/recurrence-projection';
	export { TaskWriter } from './src/core/task-writer';
	export { PinnedCache } from './src/storage/pinned-cache';
	export { fileTaskMoveMatches, prepareAutomationTriggers, planAutomationChanges } from './src/core/automation-change-plan';
	export { AggregateCoordinator } from './src/systems/aggregate-coordinator';
	export { DEFAULT_SETTINGS } from './src/types/settings';
	export { scanFileWithMappings } from './src/indexer/file-scanner';
` }, outfile: out, banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" }, bundle: true, format: 'esm', platform: 'node',
	plugins: [{ name: 'fixture', setup(builder) {
		builder.onResolve({ filter: /\/markdown-fenced-lines$/ }, () => ({ path: path.join(root, 'scripts/test-support/automation-markdown-scan-probe.mjs') }));
		builder.onResolve({ filter: /^obsidian$/ }, () => ({ path: 'obsidian', namespace: 'fixture' }));
		builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ resolveDir: root,
			contents: "export * from './scripts/test-support/obsidian'; export { parse as parseYaml, stringify as stringifyYaml } from 'yaml';" }));
	} }] });
const { Modal, TFile, TFolder, Notice, parseYaml, countNoteScans, withSettingsFixture, createAutomationRule, readAutomationRules, deactivateAutomationRules, AutomationRunner, selectAutomationInputs, AutomationRuleMembership, classifyPeriodicFileTask, captureAutomationReadState, prepareAutomationWork, automationApprovalModal, showAutomationResult, AutomationRuleModal, savedAutomationRunError, shouldRunSavedRule, mountAutomationRules, openAutomationEditor, OperonCommandLinks, statusDockDocument, t,
	exportOperonSettingsBackupJsonV1, preflightOperonSettingsBackupRestoreV1, createOperonSettingsBackupApplyAcknowledgementV1, requestFloatingPanelCloseForRoot, expandListAction, validAction, collectNativeFieldValueCandidates,
	WriteQueue, RepeatSeriesStore, RecurrenceService, buildProjectedRecurringCalendarItems, TaskWriter, PinnedCache, fileTaskMoveMatches, prepareAutomationTriggers, planAutomationChanges, AggregateCoordinator, DEFAULT_SETTINGS, scanFileWithMappings,
	AutomationFileMoves, FileTaskArchiver, FileTaskPipelineMover, AutoAutomationEvents, automationTaskImage, createAutomationSourceObserver, NativePropertyIndex, getNativePropertyIndex, projectIndexedNativeProperties, OperonIndexer, filterUsesLocalDay, registerWorkspaceDayRefresh, localToday, AutomationEditorHost } = await import(pathToFileURL(out).href);
const asOf = '2026-11-20T12:45:00';
const ruleId = 'rule-a';
const all = { id: 'root', logic: 'all', children: [] };
const action = (field, value, operation = 'add') => ({ id: field + operation, field, value, operation });
const inline = (id, tail = '') => '- [ ] ' + id + ' {{operonId:: ' + id + '}}' + tail + '\n';
const id = n => 'task' + String(n).padStart(3, '0');
const filesFor = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [id(i) + '.md', inline(id(i))]));
const rootGroup = (field, fieldType, operator, value) => ({ ...all, children: [{ id: field, field, fieldType, operator, value }] });

async function fixture(files, opts = {}) {
	const dir = await mkdtemp(path.join(tmp, 'vault-'));
	const rule = { id: ruleId, name: 'Follow up', mode: 'manual', active: true, actions: [action('tags', 'follow')], scope: all, target: all, ...opts.rule };
	const config = { version: 1, rules: [rule], confirmation: opts.policy ?? 'always' };
	const settings = { ...structuredClone(DEFAULT_SETTINGS), ...opts.settings };
	let permit, pinData = { version: 1, itemsById: {} };
	const records = new Map(), tasks = new Map(), frontmatter = new Map(), listeners = new Map();
	const f = { writes: [], renames: [], prompts: [], config, rule, tasks, frontmatter, refreshes: 0, known: true,
		editFile: (name, content) => writeFile(path.join(dir, name), content) };
	const duplicates = new Map();
	const indexTask = task => {
		const key = task.operonId;
		if (tasks.has(key)) {
			const copies = duplicates.get(key) ?? [tasks.get(key)];
			copies.push(task);
			duplicates.set(key, copies);
		}
		tasks.set(key, task);
	};
	const vault = {
		configDir: '.obsidian',
		getAbstractFileByPath: name => records.get(name),
		getMarkdownFiles: () => [...records.values()].filter(file => file instanceof TFile && file.extension === 'md'),
		createFolder: async name => {
			await mkdir(path.join(dir, name));
			const folder = new TFolder(name);
			records.set(name, folder);
			return folder;
		},
		read: file => readFile(path.join(dir, file.path), 'utf8'),
		on: (event, cb) => { const set = listeners.get(event) ?? new Set(); listeners.set(event, set); set.add(cb); return [set, cb]; },
		offref: ([set, cb]) => set.delete(cb),
		process: async (file, update) => {
			await f.beforeProcess?.(file);
			const next = update(await vault.read(file));
			if (f.reject === file.path) throw Error('simulated failed write');
			await writeFile(path.join(dir, file.path), next);
			f.writes.push(file.path);
			for (const notify of listeners.get('modify') ?? []) notify(file);
			if (f.loseAck === file.path) throw Error('simulated lost acknowledgement');
			if (f.unknown === file.path) { await writeFile(path.join(dir, file.path), next + 'another edit'); throw Error('indeterminate'); }
			return next;
		},
	};
	const app = { vault, metadataCache: { resolvedLinks: {}, getFileCache: () => null }, fileManager: { renameFile: async (file, name) => {
		const previous = file.path;
		await rename(path.join(dir, previous), path.join(dir, name));
		records.delete(previous);
		Object.assign(file, new TFile(name));
		records.set(name, file);
		f.renames.push([previous, name]);
		for (const notify of listeners.get('rename') ?? []) notify(file, previous);
		await f.onRename?.(file, previous);
	} } };
	const propertyIndex = getNativePropertyIndex(app);
	propertyIndex.configure(settings);
	for (const [name, value] of Object.entries(files)) {
		const file = new TFile(name); file.stat = { mtime: 0, ctime: 0, size: Buffer.byteLength(value) }; records.set(name, file);
		if (name.includes('/')) {
			await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
			for (let folder = path.dirname(name); folder !== '.'; folder = path.dirname(folder)) records.set(folder, new TFolder(folder));
		}
		await writeFile(path.join(dir, name), value);
		if (file.extension !== 'md') continue;
		const scan = await scanFileWithMappings(app, file, settings.keyMappings);
		propertyIndex.accept(name, scan.nativeProperties, false);
		for (const task of scan.inlineTasks) indexTask({ ...task, tier: 'hot', datetimeModified: '',
			fieldValues: Object.fromEntries(task.fields.map(field => [field.key, field.value])),
			primary: { filePath: name, format: 'inline', lineNumber: task.lineNumber } });
		if (scan.yamlTask) {
			const task = scan.yamlTask;
			indexTask({ ...task, tier: 'hot', checkbox: 'open', datetimeModified: task.fieldValues.datetimeModified ?? '',
				primary: { filePath: name, format: 'yaml', lineNumber: 0 } });
			frontmatter.set(task.operonId, parseYaml(value.split('---')[1]));
		}
	}
	const pins = new PinnedCache(null, null);
	pins.setPackagePersistence({ canPersist: () => !f.pinStateUnknown, getPackage: () => structuredClone(pinData),
		updatePackage: async (apply, guard) => { if (guard && !guard()) throw Error('expired'); const next = apply(pinData);
			await writeFile(path.join(dir, 'pins.json'), JSON.stringify(next));
			if (f.losePinAuthority) { f.pinStateUnknown = true; throw Error('Unreadable pin acknowledgement'); }
			pinData = next; return structuredClone(next); } });
	await pins.load();
	const indexedStats = new Map([...records].map(([name, file]) => [name, { ...file.stat }]));
	const idx = { getGeneration: () => 1, getLiveReadAuthoritySnapshot: () => ({ settled: true }),
		secondary: { get byFile() { return new Map([...tasks.values()].map(task=>[task.primary.filePath,true])); } },
		getTaskIdsInFileSnapshot: name => [...tasks.values()].filter(task => task.primary.filePath === name).map(task => task.operonId),
		isIndexedSourceCurrent: file => indexedStats.get(file.path)?.mtime === file.stat.mtime && indexedStats.get(file.path)?.size === file.stat.size,
		getAllDuplicateInstanceSnapshots: () => [...duplicates.values()].flat(),
		subscribeIndexReconciliation: listener => { f.reconciled = listener; return () => { f.reconciled = undefined; }; }, getTask: key => tasks.get(key) };
	const writer = new TaskWriter(app, idx, settings.keyMappings, { getInlinePropertyDefinitions: () => settings.inlinePropertyDefinitions });
	const aggregates = new AggregateCoordinator({}, {});
	const ports = { vault,
		waitForSavedRun: () => f.waitForSavedRun?.() ?? Promise.resolve('ready'),
		validateSavedRule: saved => savedAutomationRunError(saved, {
			getSettings: () => settings, getTasks: () => [...tasks.values()], getNativeSnapshot: () => f.native ?? null,
		}, app),
		available: () => true, now: () => f.now ?? asOf, settings: opts.readRules ?? (() => structuredClone(config)),
		plan: (saved, policy, clock, triggers, getFrontmatter = t => frontmatter.get(t.operonId), actionReferenceDay, moveOptions, includePreviewTaskIds = false) => planAutomationChanges({ moveVault: vault, actionReferenceDay, includePreviewTaskIds, tasks: [...tasks.values()], settings, asOf: clock, ready: f.planReady?.() ?? f.known,
			conditionFields: new Map([['checkbox', 'checkbox'], ['__taskDataType', 'text'], ['taskIcon', 'text'], ['taskType', 'text'], ['description', 'text'], ['pinned', 'pinned'], ['dateDue', 'date'], ['tags', 'tags'], ['projectSerialScope', 'projectSerialScope'], ['blockedBy','list'], ['status','text']]), pins: new Set(pins.getPinnedIds()), activeTimerId: null,
			unavailableIds: new Set(duplicates.keys()), getDuplicateInstances: idx.getAllDuplicateInstanceSnapshots,
			getInlineList: (task, name) => propertyIndex.readMappedInlineList(task, name), getFrontmatter, getRepeatSkipDates: () => [], native: f.native,
			fileRenameState: (_, dest) => records.has(dest) ? 'occupied' : 'available',
			projectAggregates: (graph, ids) => aggregates.projectAutomationAggregateFields(graph, ids, true),
		}, saved, policy, triggers, moveOptions),
		moveProtection: opts.moveProtection,
		moveRevision: () => String(pins.getGeneration()),
		prepare: async (plan, yamlSources, seriesIds, asOf) => {
			const inputs = (!plan.changes.length || f.localMoveInputs) && plan.fileMoves
				? plan.fileMoves.map(move=>tasks.get(move.taskId)).filter(Boolean) : [...tasks.values()];
			const work = await prepareAutomationWork(plan, { app, writer, settings, pins, yamlSources, repeatStore, recurrence, seriesIds, asOf, native: f.native, getTask: idx.getTask, allTasks: inputs,
				readState: captureAutomationReadState(vault, idx, pins, inputs, plan.changes, () => JSON.stringify(settings.projectSerialScopes), f.events?.watching), indexed: file => !f.staleIndex || !!f.stalePath && f.stalePath !== file.path,
				validPath: async () => true, buffersMatch: name => name !== f.dirty, sync: () => { if (f.syncThrows) throw Error('lost editor acknowledgement'); return true; }, permit: () => permit,
				withSources: (_, allowed, operation) => operation(allowed),
				moving: f.moving, observeSource: f.observeSource, observePin: f.observePin,
				refresh: async (paths, renamedFrom) => {
					f.refreshes++;
					if (f.refreshFails) throw Error('refresh failed');
					await f.refresh?.(paths, renamedFrom);
				} });
			await f.onPrepare?.();
			return work;
		},
		confirm: async (plan, rules) => { f.prompts.push([plan, rules]); return f.confirm ? await f.confirm() : 'apply'; },
		refreshBatch: batch => f.events?.refreshBatch(batch),
		indexSettling: () => !f.known,
		deferIndexRetry: (batch, shown) => f.events?.deferIndexRetry(batch, shown, () => new Set(f.staleIndex ? [f.stalePath ?? 'Task.md'] : [])) ?? false,
		deferConfirmation: (batch, shown) => f.events?.deferConfirmation(batch, shown) ?? false,
		deactivate: saved => deactivateAutomationRules({
			getSettings: () => ({ automationRules: config }), saveAutomationRules: async (prior, next) => {
				assert.equal(prior, config); if (f.saveFails) throw Error('save failed');
				config.rules = next.rules;
			} }, saved),
		exclusive: operation => writer.runExclusiveTaskMutation(async owned => { permit = owned; try { return await operation(); } finally { permit = undefined; } }),
	};
	vault.adapter = {
		stat: async name => ({ type: 'file', mtime: 0, size: (await stat(path.join(dir, name))).size }),
		exists: name => stat(path.join(dir, name)).then(() => true, () => false),
		write: (name, value) => writeFile(path.join(dir, name), value),
	};
	const repeatStore = new RepeatSeriesStore(app, new WriteQueue(), 'series.json');
	const recurrence = new RecurrenceService(app, idx, writer, { repeatSeries: repeatStore }, () => settings);
	const runner = new AutomationRunner();
	return Object.assign(f, { app, ports, pins, repeatStore,
		resumeManual: move => runner.run(move.request,{ ...ports,resume:move }), reindexYaml: async key => {
		const task = tasks.get(key);
		const file = records.get(task.primary.filePath);
		const scan = await scanFileWithMappings(app, file, settings.keyMappings);
		Object.assign(task, scan.yamlTask);
		frontmatter.set(key, parseYaml((await vault.read(file)).split('---')[1]));
		indexedStats.set(file.path, { ...file.stat });
	}, preview: (draft, options) => ports.plan([draft], config.confirmation, asOf, undefined, undefined, undefined, { confirmation: config.moveConfirmation, ...options }, true), reindexInline: async (key, copyPath) => {
		const task = copyPath ? duplicates.get(key).find(copy => copy.primary.filePath === copyPath) : tasks.get(key);
		const file = records.get(task.primary.filePath);
		const scan = await scanFileWithMappings(app, file, settings.keyMappings);
		const current = scan.inlineTasks.find(item => item.operonId === key);
		Object.assign(task, current, { fieldValues: Object.fromEntries(current.fields.map(field => [field.key,field.value])) });
		indexedStats.set(file.path, { ...file.stat });
	}, auto: ids => runner.runAuto(async () => ({rules:ids, confirmAgain:false}), ports), runBatch: take => runner.runAuto(take, ports), read: name => readFile(path.join(dir, name), 'utf8'), run: (id = ruleId) => runner.run(id, ports) });
}


test('Auto proves empty work after refreshing the queue, bypassing full planning, sources and the writer', async t => {
	const f = await fixture({ 'tasks.md': inline(id(0), ' #follow') }, {rule: {mode:'auto'}});
	const tracker = new AutomationRuleMembership({
		all: () => f.tasks.values(), verified: () => true, generation: () => 1, unavailable: () => false, unavailableIds: () => [],
	});
	tracker.configure(f.config.rules);
	const triggers = new Map([[ruleId, new Set(['outside'])]]);
	f.ports.refreshBatch = batch => { batch.rules.set(ruleId, new Set([id(0)])); };
	f.ports.planAutoIfNoChanges = (rules, current) => tracker.planIfNoChanges(rules, current, DEFAULT_SETTINGS.keyMappings);
	const expected = f.ports.plan([f.rule], 'always', asOf, new Map([[ruleId,new Set([id(0)])]]));
	const full = t.mock.method(f.ports, 'plan'), reads = t.mock.method(f.app.vault, 'read');
	const prepare = t.mock.method(f.ports, 'prepare'), exclusive = t.mock.method(f.ports, 'exclusive');
	const proof = t.mock.method(f.ports, 'planAutoIfNoChanges');
	const out = await f.auto(triggers);
	assert.deepEqual(out, {status: 'finished', plan: expected, applied: 0, uncertain: 0});
	assert.equal(out.plan.rules.length, 1);
	assert.deepEqual([proof, full, reads, prepare, exclusive].map(fn => fn.mock.callCount()), [1, 0, 0, 0, 0]);
	assert.deepEqual([f.writes.length, f.prompts.length, f.refreshes], [0, 0, 0]);
	for (const extra of [{confirmAgain: true}, {retryUntil: Date.now() + 1000}]) {
		assert.equal((await f.runBatch(async () => ({rules: triggers, confirmAgain: false, ...extra}))).status, 'finished');
	}
	f.rule.mode = 'manual';
	for (const entry of [ruleId, {savedRuleId: ruleId}, f.rule]) assert.equal((await f.run(entry)).status, 'finished');
	assert.equal(proof.mock.callCount(), 1);
	assert.equal(full.mock.callCount(), 5);
});

test('one pending Auto target restores full planning for all rules, including approval and the locked recheck', async t => {
	const f = await fixture({ 'tasks.md': inline(id(0), ' #follow') + inline(id(1)) }, {rule: {mode:'auto'}});
	const noop = {...f.rule, id: 'noop', actions: [action('tags', 'old', 'remove')]};
	f.config.rules.push(noop);
	const tracker = new AutomationRuleMembership({all: () => f.tasks.values(), verified: () => true, generation: () => 1, unavailable: () => false, unavailableIds: () => []});
	tracker.configure(f.config.rules);
	f.ports.planAutoIfNoChanges = (rules, triggers) => tracker.planIfNoChanges(rules, triggers, DEFAULT_SETTINGS.keyMappings);
	const proof = t.mock.method(f.ports, 'planAutoIfNoChanges'), full = t.mock.method(f.ports, 'plan');
	const exclusive = t.mock.method(f.ports, 'exclusive');
	const triggers = new Map(f.config.rules.map(rule => [rule.id, new Set([id(0),id(1)])]));
	const out = await f.auto(triggers);
	assert.equal(out.status,'finished');
	assert.deepEqual(out.plan.rules.map(row=>row.directTaskIds), [[id(1)], []]);
	assert.deepEqual([proof.mock.callCount(), full.mock.callCount(), exclusive.mock.callCount()], [1, 2, 1]);
	for (const call of full.mock.calls) assert.deepEqual(call.arguments[0].map(rule => rule.id), [ruleId, 'noop']);
	assert.equal(f.prompts[0][0].changedTaskCount, 1);
	assert.deepEqual([f.prompts.length, f.writes.length, f.refreshes], [1, 1, 1]);
});

test('opening a saved ID edits the existing rule and writes only on Save', async testContext => {
	const opened = [];
	testContext.mock.method(Modal.prototype, 'open', function () { opened.push(this); });
	await withSettingsFixture({table: false}, async disk => {
		const storage = disk.createStorage();
		await storage.initialize();
		const rule = createAutomationRule('Inbox');
		const original = {...readAutomationRules(undefined), rules: [rule]};
		await storage.saveAutomationRules(undefined, original);
		const source = {getSettings: () => storage.getSettings(), getTasks: () => []};
		openAutomationEditor({}, storage, source, rule.id);
		assert.equal(opened.length, 1);
		assert.ok(opened[0] instanceof AutomationRuleModal);
		assert.equal(opened[0].draft.id, rule.id);
		opened[0].draft.name = 'Edited';
		assert.deepEqual(storage.getSettings().automationRules.rules, [rule]);
		assert.equal(await opened[0].persist(opened[0].draft), true);
		assert.deepEqual(storage.getSettings().automationRules.rules, [{...rule, name:'Edited'}]);
		openAutomationEditor({}, storage, source, 'ar_missing');
		assert.equal(opened.length, 1);
	});
});

test('palette and URI editors save different rules concurrently in the current order and policy', async ctx => {
	const opened = [];
	ctx.mock.method(Modal.prototype, 'open', function () { opened.push(this); });
	await withSettingsFixture({ table: false }, async disk => {
		const storage = disk.createStorage();
		await storage.initialize();
		const a = createAutomationRule('First'), b = createAutomationRule('Second');
		const initial = { ...readAutomationRules(undefined), rules: [a, b] };
		await storage.saveAutomationRules(undefined, initial);
		const source = { getSettings: () => storage.getSettings(), getTasks: () => [] };
		const commands = new Map();
		const links = new OperonCommandLinks({
			vaultName: () => 'Example', rules: () => storage.getSettings().automationRules.rules,
			viewSources: () => ({ presets: { table: [], calendar: [], kanban: [], filter: [] }, fileTableIds: new Set() }),
			register: command => { commands.set(command.id, command); return command; }, unavailable: assert.fail,
			openRule: id => openAutomationEditor({}, storage, source, id),
		});
		links.refresh();
		await commands.get('automation-open-' + a.id).callback();
		await links.handleProtocol({ action: 'operon', view: 'automation', rule: b.id });
		const extra = createAutomationRule('Third');
		await storage.saveAutomationRules(initial, { ...initial, confirmation: 25, rules: [b, extra, a] });
		const [first, second] = opened;
		first.draft.name = 'Edited first';
		second.draft.name = 'Edited second';
		await Promise.all([second.persist(second.draft), first.persist(first.draft)]);
		const expected = { ...initial, confirmation: 25, rules: [second.draft, extra, first.draft] };
		assert.deepEqual(storage.getSettings().automationRules, expected);
		assert.deepEqual(disk.package().automation.ruleSettings, expected);
	});
});

test('an editor keeps its draft after a conflicting edit, deletion or failed write and runs Auto only after commit', async ctx => {
	let editor;
	ctx.mock.method(Modal.prototype, 'open', function () { editor = this; });
	await withSettingsFixture({ table: false }, async disk => {
		const storage = disk.createStorage();
		await storage.initialize();
		const a = createAutomationRule('First');
		const initial = { ...readAutomationRules(undefined), rules: [a] };
		await storage.saveAutomationRules(undefined, initial);
		const runs = [];
		const open = () => {
			openAutomationEditor({}, storage, {
				getSettings: () => storage.getSettings(), getTasks: () => [],
				runSaved: saved => runs.push(saved),
			}, a.id);
			Object.assign(editor.draft, { active: true, mode: 'auto', actions: [action('tags', 'follow')] });
			editor.canSave = () => true;
			editor.refresh = () => {};
			editor.close = () => { editor.closed = true; };
		};
		open();
		disk.writeFault = 'throw-before';
		await editor.submit();
		assert.equal(editor.closed, false);
		assert.deepEqual(runs, []);
		assert.deepEqual(disk.package().automation.ruleSettings, initial);
		await editor.submit();
		assert.equal(editor.closed, true);
		assert.deepEqual(runs, [editor.draft]);
		for (const rules of [[{ ...a, name: 'Other edit' }], []]) {
			open();
			editor.draft.name = 'My draft';
			const current = storage.getSettings().automationRules;
			await storage.saveAutomationRules(current, { ...current, rules });
			const writes = disk.canonicalAttempts;
			await editor.submit();
			assert.equal(editor.closed, false);
			assert.equal(editor.draft.name, 'My draft');
			assert.equal(disk.canonicalAttempts, writes);
			assert.deepEqual(disk.package().automation.ruleSettings.rules, rules);
			assert.equal(runs.length, 1);
		}
	});
});

test('a direct command run uses the saved version once in each mode and state', async () => {
	for (const mode of ['manual', 'auto']) for (const active of [false, true]) {
		const f = await fixture(filesFor(1), {rule: {mode, active}});
		const result = await f.run({savedRuleId: f.rule.id});
		assert.equal(result.applied, 1);
		assert.equal(f.prompts.length, 1);
		assert.match(await f.read(id(0) + '.md'), /#follow/u);
		assert.deepEqual([f.rule.mode, f.rule.active], [mode, active]);
	}
});

test('additional imported draft fields cannot redirect an editor Run to a saved rule', async () => {
	const f = await fixture(filesFor(1), {policy:'none'});
	const draft = {...f.rule, id:'draft', savedRuleId:f.rule.id, actions:[action('tags','draft-only')]};
	assert.equal((await f.run(draft)).applied, 1);
	const text = await f.read(id(0) + '.md');
	assert.match(text, /#draft-only/u);
	assert.doesNotMatch(text, /#follow/u);
});

test('startup Run waits before reading the saved rule or confirmation limit', async () => {
	for (const readyState of ['ready', 'dismissed', 'index-unavailable']) {
		const entered = Promise.withResolvers(), startup = Promise.withResolvers();
		let reads = 0;
		const f = await fixture(filesFor(1), { policy: 'none', readRules: () => {
			reads++;
			return structuredClone(f.config);
		} });
		f.waitForSavedRun = () => { entered.resolve(); return startup.promise; };
		const running = f.run({ savedRuleId: f.rule.id });
		await entered.promise;
		assert.equal(reads, 0);
		assert.deepEqual(f.writes, []);
		f.config.confirmation = 'always';
		f.rule.actions = [action('tags', 'after-startup')];
		startup.resolve(readyState);
		const result = await running;
		if (readyState === 'ready') {
			assert.equal(result.applied, 1);
			assert.equal(f.prompts.length, 1);
			assert.deepEqual(f.writes, [id(0) + '.md']);
			assert.match(await f.read(id(0) + '.md'), /#after-startup/u);
		} else {
			assert.equal(result.status, readyState);
			assert.equal(reads, 0);
			assert.deepEqual(f.prompts, []);
			assert.deepEqual(f.writes, []);
		}
	}
});

test('saved Run requests wait in FIFO order through approval and read the current rule and policy', async () => {
	for (const decision of ['apply', 'dismiss']) {
		const entered = Promise.withResolvers(), approval = Promise.withResolvers();
		const f = await fixture(filesFor(2), { rule: { target: rootGroup('description', 'text', 'is', id(0)) } });
		const second = { ...f.rule, id: 'second', mode: 'auto', active: false,
			target: rootGroup('description', 'text', 'is', id(1)), actions: [action('tags', 'stale')] };
		const removed = { ...second, id: 'removed' };
		f.config.rules.push(removed, second);
		f.confirm = () => { entered.resolve(); return approval.promise; };
		const first = f.run({ savedRuleId: f.rule.id });
		await entered.promise;
		const deleted = f.run({ savedRuleId: removed.id });
		const next = f.run({ savedRuleId: second.id });
		assert.equal(f.prompts.length, 1);
		assert.deepEqual(f.writes, []);
		f.config.rules = [f.rule, { ...second, actions: [action('tags', 'current')] }];
		f.config.confirmation = 'none';
		approval.resolve(decision);
		assert.equal((await first).status, decision === 'apply' ? 'finished' : 'dismissed');
		assert.equal((await deleted).status, 'rule-missing');
		assert.equal((await next).applied, 1);
		assert.equal(f.prompts.filter(([, rules]) => rules.some(rule => rule.id === second.id)).length, 0);
		assert.deepEqual(f.writes, (decision === 'apply' ? [id(0), id(1)] : [id(1)]).map(key => key + '.md'));
		const source = await f.read(id(1) + '.md');
		assert.match(source, /#current/u);
		assert.doesNotMatch(source, /#stale/u);
	}
});

test('a second explicit Run of the same saved rule sees the first result', async () => {
	const f = await fixture(filesFor(1), { rule: { actions: [action('pinned', 'true')] } });
	const entered = Promise.withResolvers(), approval = Promise.withResolvers();
	f.confirm = () => { entered.resolve(); return approval.promise; };
	const first = f.run({ savedRuleId: f.rule.id });
	await entered.promise;
	const second = f.run({ savedRuleId: f.rule.id });
	approval.resolve('apply');
	assert.equal((await first).applied, 1);
	assert.equal((await second).applied, 0);
	assert.equal(f.prompts.length, 1);
});

test('direct run respects distinct task limits, zero changes and an explicit cancellation', async () => {
	for (const [count, policy, prompts] of [[5,5,0], [6,5,1], [1,'always',1], [1,'none',0], [0,'always',0]]) {
		const f = await fixture(filesFor(count), {policy, rule: {actions: [action('tags','follow'),{...action('tags','review'),id:'second-tag'}]}});
		f.confirm = () => 'dismiss';
		const result = await f.run({savedRuleId: f.rule.id});
		assert.equal(result.status, prompts ? 'dismissed' : 'finished');
		assert.equal(f.writes.length, prompts ? 0 : count);
		assert.equal(f.prompts.length, prompts);
		assert.equal(f.rule.active, true);
	}
});

test('direct run rejects an incomplete saved rule without applying a valid sibling action', async () => {
	for (const [reason, changes] of [
		['action', {actions: []}],
		['action', {actions: [action('tags','valid'), {...action('tags',''),id:'incomplete-tag'}]}],
		['condition', {target: rootGroup('description', 'text', 'is', '')}],
		['condition', {scope: rootGroup('missing-field', 'text', 'is', 'anything')}],
	]) {
		const f = await fixture(filesFor(1), {rule: {active: false, ...changes}, policy: 'none'});
		assert.deepEqual(await f.run({savedRuleId: f.rule.id}), {status:'invalid-rule', reason});
		assert.deepEqual(f.writes, []);
		assert.deepEqual(f.prompts, []);
	}
});

test('direct run replans a changed saved rule, and never follows a deleted rule to a same-name copy', async () => {
	for (const change of ['edited','deleted','incomplete']) {
		const f = await fixture(filesFor(1));
		f.confirm = () => {
			if (f.prompts.length === 1) {
				if (change === 'deleted') f.config.rules = [{...f.rule, id: 'another'}];
				else f.rule.actions = [action('tags', change === 'edited' ? 'revised' : '')];
			}
			return 'apply';
		};
		const result = await f.run({savedRuleId: f.rule.id});
		if (change === 'edited') {
			assert.equal(f.prompts.length, 2);
			assert.equal(result.applied, 1);
			const source = await f.read(id(0) + '.md');
			assert.match(source, /#revised/u);
			assert.doesNotMatch(source, /#follow/u);
		} else {
			assert.equal(result.status, change === 'deleted' ? 'rule-missing' : 'invalid-rule');
			assert.deepEqual(f.writes, []);
		}
	}
});

test('a saved inactive rule survives storage reload and applies both tag actions to the selected tasks', async () => {
	await withSettingsFixture({ table: false }, async disk => {
		const settings = disk.createStorage();
		await settings.initialize();
		const draft = createAutomationRule('Review the queue');
		assert.equal(draft.active, false);
		draft.scope = rootGroup('tags', 'tags', 'anyContains', 'project');
		const queue = rootGroup('tags', 'tags', 'anyContains', 'queue');
		draft.target.children.push(queue);
		draft.actions = [action('tags', ['review']), action('tags', ['queue'], 'remove')];
		const initial = settings.getSettings().automationRules;
		await settings.saveAutomationRules(initial, { ...readAutomationRules(initial), rules: [draft] });

		const reopened = disk.createStorage();
		await reopened.initialize();
		const saved = reopened.getSettings().automationRules;
		assert.deepEqual(saved.rules, [draft]);
		assert.equal(saved.confirmation, 'always');
		const sibling = inline(id(2), ' #project');
		const outside = inline(id(3), ' #queue');
		const files = {
			'Inline.md': inline(id(0), ' #project #queue') + sibling,
			'File.md': '---\noperonId: task001\ntags: [project, queue]\n---\nKeep this body.\n',
			'Outside.md': outside,
			'Ordinary.md': '---\ntags: [project, queue]\n---\nOrdinary note.\n',
		};
		const f = await fixture(files, { readRules: () => reopened.getSettings().automationRules });
		assert.equal((await f.run(draft.id)).status, 'rule-changed');
		await reopened.saveAutomationRules(saved, { ...saved, rules: [{ ...draft, active: true }] });
		assert.deepEqual(f.writes, []);
		assert.deepEqual(f.prompts, []);
		const result = await f.run(draft.id);
		assert.equal(result.status, 'finished');
		assert.equal(result.applied, 2);
		assert.equal(f.prompts.length, 1);
		const [plan, listed] = f.prompts[0];
		assert.equal(plan.changedTaskCount, 2);
		assert.deepEqual(plan.rules.map(r => ({ ...r, directTaskIds: r.directTaskIds.toSorted() })),
			[{ ruleId: draft.id, scope: 3, target: 2, changed: 2, directTaskIds: [id(0), id(1)] }]);
		assert.deepEqual(listed.map(rule => rule.id), [draft.id]);
		assert.deepEqual(f.writes.toSorted(), ['File.md', 'Inline.md']);
		const inlineSource = await f.read('Inline.md');
		assert.match(inlineSource, /#review\b/u);
		assert.doesNotMatch(inlineSource, /#queue\b/u);
		assert.ok(inlineSource.endsWith(sibling));
		const fileSource = await f.read('File.md');
		assert.deepEqual(parseYaml(fileSource.split('---')[1]).tags, ['project', 'review']);
		assert.ok(fileSource.endsWith('Keep this body.\n'));
		assert.equal(await f.read('Outside.md'), outside);
		assert.equal(await f.read('Ordinary.md'), files['Ordinary.md']);
	});
});

for (const [n, policy, asks] of [[0,'always',0], [1,'always',1], [5,5,0], [6,5,1], [6,'none',0]]) {
	test('Run ' + n + ' tasks, confirmation ' + policy, async () => {
		const f = await fixture(filesFor(n), { policy });
		const result = await f.run();
		assert.equal(result.applied, n); assert.equal(f.prompts.length, asks); assert.equal(f.writes.length, n);
		for (const name of f.writes) assert.match(await f.read(name), /#follow/u);
	});
}
for (const [count, policy, asks] of [[0, 'always', 0], [1, 'always', 1], [5, 5, 0], [6, 5, 1], [6, 'none', 0]]) {
	test(`unnamed draft respects ${policy} for ${count} distinct tasks without creating a rule`, async () => {
		const f = await fixture(filesFor(count), { policy });
		const draft = { ...f.rule, name: '', active: false, mode: 'auto' };
		f.config.rules = [];
		const result = await f.run(draft);
		assert.equal(result.applied, count);
		assert.equal(f.prompts.length, asks);
		assert.deepEqual(f.config.rules, []);
	});
}
for (const mode of ['manual', 'auto']) for (const active of [true, false]) {
	test(`draft Run takes the clicked ${mode}/${active} snapshot and preserves the saved version`, async () => {
		const f = await fixture(filesFor(1));
		const saved = structuredClone(f.config);
		const draft = { ...f.rule, mode, active, actions: [action('tags', 'draft-only')] };
		const pending = f.run(draft);
		draft.actions[0].value = 'later-edit';
		assert.equal((await pending).applied, 1);
		assert.match(await f.read(id(0) + '.md'), /#draft-only/u);
		assert.doesNotMatch(await f.read(id(0) + '.md'), /#(?:later-edit|follow)/u);
		assert.deepEqual(f.config, saved);
	});
}
test('draft cancellation cannot deactivate the stored rule or write tasks', async () => {
	const f = await fixture(filesFor(1));
	const saved = structuredClone(f.config);
	for (const decision of ['dismiss', 'deactivate']) {
		f.confirm = () => decision;
		assert.equal((await f.run(structuredClone(f.rule))).status, 'dismissed');
	}
	assert.deepEqual(f.config, saved);
	assert.deepEqual(f.writes, []);
});
test('draft approval is renewed when a target leaves while the prompt is open', async () => {
	const f = await fixture(filesFor(2));
	f.confirm = () => {
		if (f.prompts.length === 1) f.tasks.delete(id(1));
		return 'apply';
	};
	assert.equal((await f.run(structuredClone(f.rule))).applied, 1);
	assert.deepEqual(f.prompts.map(([plan]) => plan.changedTaskCount), [2, 1]);
	assert.deepEqual(f.writes, [id(0) + '.md']);
});
test('unknown count, hidden modes, cancelled modal and deactivation failure never write', async () => {
	const f = await fixture(filesFor(1)); f.known = false;
	assert.equal((await f.run()).status, 'unavailable'); f.known = true;
	f.rule.mode = 'auto'; assert.equal((await f.run()).status, 'rule-changed'); f.rule.mode = 'manual';
	f.confirm = () => 'dismiss'; assert.equal((await f.run()).status, 'dismissed'); assert.ok(f.rule.active);
	f.confirm = () => 'deactivate'; f.saveFails = true; assert.equal((await f.run()).status, 'save-failed'); assert.ok(f.rule.active);
	f.saveFails = false; assert.equal((await f.run()).status, 'deactivated'); assert.equal(f.config.rules[0].active, false);
	assert.equal((await f.run()).status, 'rule-changed'); assert.deepEqual(f.writes, []);
});
test('same count with different targets requires another confirmation; a second Run is ignored', async () => {
	const f = await fixture(filesFor(2), { rule: { target: rootGroup('description', 'text', 'is', id(0)) } });
	f.confirm = async () => {
		assert.equal((await f.run()).status, 'busy');
		if (f.prompts.length === 1) f.rule.target = rootGroup('description', 'text', 'is', id(1));
		return 'apply';
	};
	assert.equal((await f.run()).applied, 1); assert.equal(f.prompts.length, 2); assert.deepEqual(f.writes, [id(1) + '.md']);
});
test('global confirmation changes during asynchronous preparation', async () => {
	const f = await fixture(filesFor(1), { policy: 'none' });
	let count = 0; f.onPrepare = () => { if (++count === 2) f.config.confirmation = 'always'; };
	assert.equal((await f.run()).applied, 1); assert.equal(f.prompts.length, 1);
});
test('deactivation during confirmation and stale buffers cause zero writes', async () => {
	const f = await fixture(filesFor(1)); f.confirm = () => { f.rule.active = false; return 'apply'; };
	assert.equal((await f.run()).status, 'rule-changed'); f.rule.active = true; f.dirty = id(0) + '.md';
	assert.equal((await f.run()).status, 'unavailable'); assert.deepEqual(f.writes, []);
});
test('one source write changes two inline tasks, multiple actions and related pin storage', async () => {
	const files = { 'Notes.md': '# Keep\r\n' + inline(id(0), ' {{priority:: Low}}').replace(/\n/gu, '\r\n') + inline(id(1)) };
	const f = await fixture(files, { rule: { actions: [action('priority', 'Low', 'remove'), action('tags', ['a','b']), action('pinned', 'true')] } });
	assert.equal((await f.run()).applied, 2); assert.deepEqual(f.writes, ['Notes.md']); assert.equal(f.pins.getPinnedIds().length, 2);
	const content = await f.read('Notes.md'); assert.ok(content.startsWith('# Keep\r\n')); assert.doesNotMatch(content, /Low/u); assert.equal(content.match(/#a #b/gu).length, 2);
});
test('one target changes both ends of a relationship; failed second write restores first', async () => {
	const opts = { rule: { target: rootGroup('description', 'text', 'is', id(0)), actions: [action('blocking', id(1))] } };
	const f = await fixture(filesFor(2), opts);
	assert.equal((await f.run()).applied, 2); assert.equal(f.prompts[0][0].rules[0].target, 1);
	assert.match(await f.read(id(0) + '.md'), /blocking:: task001/u); assert.match(await f.read(id(1) + '.md'), /blockedBy:: task000/u);
	const fail = await fixture(filesFor(2), opts); fail.reject = id(1) + '.md';
	const result = await fail.run(); assert.deepEqual([result.applied,result.uncertain], [0,0]); assert.equal(await fail.read(id(0) + '.md'), inline(id(0)));
});
test('stop at the first independent failure and classify a lost acknowledgement once', async () => {
	for (const [fault, applied, uncertain] of [['reject',1,0], ['unknown',1,1], ['loseAck',3,0]]) {
		const f = await fixture(filesFor(3)); f[fault] = id(1) + '.md';
		const result = await f.run(); assert.deepEqual([result.applied,result.uncertain],[applied,uncertain]);
		assert.equal(f.writes.filter(name => name === id(1) + '.md').length, fault === 'reject' ? 0 : 1);
	}
});
test('loss of pin storage authority keeps the group uncertain without replay or unsafe rollback', async () => {
	const f = await fixture(filesFor(1), { rule: { actions: [action('tags','follow'), action('pinned','true')] } });
	f.losePinAuthority = true;
	const result = await f.run(); assert.deepEqual([result.applied, result.uncertain], [0,1]);
	assert.equal(f.writes.length,1); assert.match(await f.read('pins.json'), /"pinned":true/u);
});
test('read dependencies remain current until the physical mutation', async () => {
	const f = await fixture(filesFor(1), { rule: { scope: rootGroup('pinned', 'pinned', 'isPinned') } });
	await f.pins.toggle(id(0));
	f.beforeProcess = async () => { await f.pins.toggle(id(0)); };
	assert.equal((await f.run()).applied, 0); assert.deepEqual(f.writes, []);
});
test('physical Markdown cannot reinterpret a description as an extra tag', async () => {
	const f = await fixture(filesFor(1), { rule: { actions: [action('description', 'Review #urgent')] } });
	assert.equal((await f.run()).status, 'unavailable'); assert.deepEqual(f.writes, []);
});
test('refresh failure preserves committed counts', async () => {
	const f = await fixture(filesFor(1)); f.refreshFails = true;
	const result = await f.run(); assert.equal(result.applied, 1); assert.equal(result.refreshPending, true);
});
test('one refresh covers all changed Markdown files and a no-op run skips refresh', async () => {
	const f = await fixture({ 'Mixed.md': inline(id(0)) + inline(id(1)), 'Other.md': inline(id(2)) });
	const refreshes = [];
	f.refresh = (paths, renamedFrom) => refreshes.push({ paths: [...paths].sort(), renames: [...renamedFrom] });
	assert.equal((await f.run()).applied, 3);
	assert.deepEqual(refreshes, [{ paths: ['Mixed.md', 'Other.md'], renames: [] }]);
	assert.deepEqual(f.writes.toSorted(), ['Mixed.md', 'Other.md']);
	for (const key of f.tasks.keys()) await f.reindexInline(key);
	assert.equal((await f.run()).applied, 0);
	assert.equal(f.refreshes, 1);
	assert.equal(f.writes.length, 2);
});
test('Automation keeps verified counts during V8 recovery and invalidates a failed source until its next scan', async t => {
	const rows = Array.from({ length: 618 }, (_, i) => inline(id(i), i ? '' : ' {{taskType:: Football}} #follow'));
	const f = await fixture({ 'Today.md': rows.slice(0, 617).join(''), 'Other.md': rows[617] },
		{ rule: { target: rootGroup('taskType', 'text', 'is', 'Football') } });
	const indexer = new OperonIndexer(f.app, { getSettings: () => DEFAULT_SETTINGS });
	t.after(() => indexer.destroy());
	f.planReady = () => indexer.isAutomationIndexReady();
	const counts = () => {
		const { scope, target, changed } = f.preview(f.rule).rules[0];
		return [scope, target, changed];
	};
	assert.equal(f.planReady(), false);
	await indexer.fullReindex();
	assert.equal(indexer.getAllTasks().length, 618);
	assert.deepEqual(counts(), [618, 1, 0]);
	indexer.startupMarkerRequired = true;
	const reader = t.mock.method(f.app.vault, 'read');
	assert.equal(indexer.getLiveReadAuthoritySnapshot().state, 'recovery-required');
	assert.deepEqual(counts(), [618, 1, 0]);
	assert.equal(reader.mock.callCount(), 0);
	reader.mock.mockImplementationOnce(async () => { throw Error('unreadable'); });
	await indexer.reindexFilePath('Other.md');
	assert.deepEqual(counts(), [null, null, null]);
	assert.deepEqual([...indexer.pendingAutomationSources()], ['Other.md']);
	assert.equal(indexer.isAutomationIndexReady([indexer.getTask(id(0))]), true);
	assert.equal(indexer.isAutomationIndexPending([indexer.getTask(id(0))]), false);
	assert.equal(indexer.isAutomationIndexPending([indexer.getTask(id(617))]), true);
	assert.equal(indexer.isAutomationIndexReady([indexer.getTask(id(617))]), false);
	await indexer.reindexFilesBatch(['Other.md']);
	assert.deepEqual(counts(), [618, 1, 0]);
	indexer.invalidateV8Coherence();
	assert.deepEqual(counts(), [null, null, null]);
});

for (const mode of ['manual', 'auto']) test(mode + ' verifies all targets before writing during disk recovery', async t => {
	const f = await fixture(filesFor(3), { rule: { mode } });
	const indexer = new OperonIndexer(f.app, { getSettings: () => DEFAULT_SETTINGS });
	t.after(() => indexer.destroy());
	await indexer.fullReindex();
	indexer.startupMarkerRequired = true;
	f.planReady = () => indexer.isAutomationIndexReady();
	const run = () => mode === 'manual' ? f.run() : f.auto(new Map([[ruleId, new Set([id(0), id(1), id(2)])]]));
	f.stalePath = id(2) + '.md';
	f.staleIndex = true;
	assert.equal((await run()).reason, 'index-pending');
	assert.deepEqual(f.writes, []);
	assert.equal(f.prompts.length, 0);
	f.staleIndex = false;
	assert.equal((await run()).applied, 3);
	assert.equal(f.prompts.length, 1);
	assert.deepEqual(f.writes.toSorted(), Object.keys(filesFor(3)));
	assert.equal(indexer.getLiveReadAuthoritySnapshot().state, 'recovery-required');
});

test('Auto checks unresolved duplicate IDs and active source transitions without scanning healthy tasks', async () => {
	const f = await fixture({ 'Mixed.md': inline(id(0)) + inline(id(1)), 'Copy.md': inline(id(0)) });
	const index = new OperonIndexer(f.app, { getSettings: () => DEFAULT_SETTINGS });
	try {
		await index.reindexCommittedMutationSources(['Mixed.md', 'Copy.md']);
		assert.equal(index.hasDuplicateOperonIdConflict(id(0)), true);
		assert.deepEqual([...index.getUnavailableTaskIds()], [id(0)]);
		const release = index.beginExpectedDuplicateOperonIdTransition(id(1), [index.getTask(id(1)).primary]);
		try {
			assert.equal(index.isTaskSourceTransitionActive(id(1)), true);
			assert.deepEqual([...new Set(index.getUnavailableTaskIds())].sort(), [id(0), id(1)]);
		} finally { release(); }
		assert.deepEqual([...index.getUnavailableTaskIds()], [id(0)]);
	} finally { index.destroy(); }
});
test('a source disappearing after commit reports refresh pending and still publishes the remaining source', async () => {
	const f = await fixture(filesFor(2));
	const vault = f.app.vault;
	const index = new OperonIndexer(f.app, { getSettings: () => DEFAULT_SETTINGS });
	try {
		await index.reindexCommittedMutationSources([id(0) + '.md', id(1) + '.md']);
		f.refresh = async paths => {
			const lookup = vault.getAbstractFileByPath;
			vault.getAbstractFileByPath = path => path === id(0) + '.md' ? null : lookup(path);
			try { await index.reindexCommittedMutationSources([...paths], { notify: false, requireAllSources: true }); }
			finally { vault.getAbstractFileByPath = lookup; }
		};
		const result = await f.run();
		assert.deepEqual([result.applied, result.uncertain, result.refreshPending], [2, 0, true]);
		assert.equal(f.refreshes, 1);
		assert.equal(index.getTask(id(0)), undefined);
		assert.ok(index.getTask(id(1)).tags.includes('follow'));
		assert.deepEqual(f.writes.toSorted(), [id(0) + '.md', id(1) + '.md']);
	} finally { index.destroy(); }
});
test('a partial refresh after a rename publishes readable siblings and retains the task until its destination is readable', async () => {
	const f = await fixture({ 'Before.md': '---\noperonId: task001\n---\nBody\n', 'Other.md': inline(id(2)) },
		{ rule: { actions: [action('description', 'Renamed'), action('tags', 'follow')] } });
	const vault = f.app.vault;
	const index = new OperonIndexer(f.app, { getSettings: () => DEFAULT_SETTINGS });
	try {
		await index.reindexCommittedMutationSources(['Before.md', 'Other.md']);
		const events = [];
		index.subscribeIndexReconciliation(event => events.push(event));
		const read = vault.read;
		let reads = [];
		let refresh;
		f.refresh = async (paths, renamedFrom) => {
			assert.deepEqual([...paths].sort(), ['Before.md', 'Other.md', 'Renamed.md']);
			assert.deepEqual([...renamedFrom], [['Renamed.md', 'Before.md']]);
			refresh = () => index.reindexCommittedMutationSources([...paths], { notify: false, requireAllSources: true, renamedFrom });
			vault.read = file => {
				reads.push(file.path);
				if (file.path === 'Renamed.md') throw Error('simulated read failure');
				return read(file);
			};
			try { await refresh(); } finally { vault.read = read; }
		};
		const result = await f.run();
		assert.deepEqual([result.applied, result.uncertain, result.refreshPending], [2, 0, true]);
		assert.equal(f.refreshes, 1);
		assert.deepEqual(f.writes.toSorted(), ['Other.md', 'Renamed.md']);
		assert.deepEqual(reads.sort(), ['Other.md', 'Renamed.md']);
		assert.deepEqual(events.map(event => event.affectedOperonIds), [[id(2)]]);
		assert.ok(index.getTask(id(2)).tags.includes('follow'));
		assert.equal(index.getTask(id(1)).primary.filePath, 'Before.md');

		reads = [];
		vault.read = file => { reads.push(file.path); return read(file); };
		await refresh();
		assert.deepEqual(reads.sort(), ['Other.md', 'Renamed.md']);
		assert.equal(events.length, 2);
		const moved = events[1].changes.find(delta => delta.after?.operonId === id(1));
		assert.equal(moved.before.primary.filePath, 'Before.md');
		assert.equal(moved.after.primary.filePath, 'Renamed.md');
		assert.ok(index.getTask(id(1)).tags.includes('follow'));
		assert.equal(index.secondary.getTasksInFile('Before.md').size, 0);
		assert.deepEqual([...index.secondary.getTasksInFile('Renamed.md')], [id(1)]);
		assert.equal(f.writes.length, 2);
	} finally { index.destroy(); }
});
test('native inline and YAML values, multiline YAML comments, and user-owned content survive', async () => {
	const key = 'file.property:Team';
	const f = await fixture({ 'File.md': '---\noperonId: task001\n# keep this comment\nOther: "exact spelling"\n---\nBody\n', 'Inline.md': inline(id(0)) },
		{ rule: { actions: [action(key, 'Alpha'), action('tags','follow')] } });
	f.native = { fields: [{ key, type: 'text', propertyName: 'Team' }], getCell: () => ({
		present: false, sourceName: 'Team', nativeState: 'ready', normalizedValue: '', inlineExpected: { present: false } }) };
	const result = await f.run(); assert.equal(result.applied, 2);
	const file = await f.read('File.md'); assert.match(file, /Team: Alpha/u); assert.match(file, /# keep this comment\nOther: "exact spelling"/u); assert.ok(file.endsWith('Body\n'));
	assert.match(await f.read('Inline.md'), /Team:: Alpha/u);
});
test('file task rename and managed values commit together', async () => {
	const f = await fixture({ 'Original.md': '---\noperonId: task001\n---\nBody\n' }, { rule: { actions: [action('description','Renamed'), action('priority','High')] } });
	assert.equal((await f.run()).applied,1); assert.match(await f.read('Renamed.md'), /priority: High/u); await assert.rejects(f.read('Original.md'), { code: 'ENOENT' });
});
test('five changed children stay within a limit of five while the writer also updates their parent', async () => {
	for (const policy of [5, 'always']) {
		const children = Array.from({ length: 5 }, (_, i) => id(i));
		const files = Object.fromEntries(children.map(key => [key + '.md', inline(key, ' #target {{parentTask:: task005}}')]));
		files['Parent.md'] = inline(id(5));
		const f = await fixture(files, { policy, rule: { target: rootGroup('tags','tags','anyContains','target'),
			actions: [action('tags','child'), action('note','a note')] } });
		assert.deepEqual(f.preview(f.rule).rules[0].taskIds.changed.toSorted(), children);
		const result = await f.run();
		assert.equal(result.applied, 6);
		assert.equal(f.prompts.length, Number(policy === 'always'));
		if (f.prompts.length) {
			assert.equal(f.prompts[0][0].changedTaskCount, 5);
			assert.equal(f.prompts[0][0].rules[0].changed, 5);
		}
		const parent = await f.read('Parent.md');
		assert.match(parent, /datetimeModified::/u);
		assert.doesNotMatch(parent, /#child|a note/u);
	}
});
test('a reciprocal repair keeps its write and Always ask policy with zero direct changes', async () => {
	for (const policy of [5, 'always']) {
		const f = await fixture({ 'Source.md': inline(id(0), ' {{blocking:: task001}}'), 'Peer.md': inline(id(1)) },
			{ policy, rule: { target: rootGroup('description','text','is',id(0)), actions: [action('blocking', id(1))] } });
		assert.deepEqual(f.preview(f.rule).rules[0].taskIds.changed, []);
		const result = await f.run();
		assert.equal(result.applied, 1);
		assert.equal(f.prompts.length, Number(policy === 'always'));
		if (f.prompts.length) {
			const [plan, listed] = f.prompts[0];
			assert.equal(plan.changedTaskCount, 0);
			assert.deepEqual(listed.map(rule => rule.id), [f.rule.id]);
		}
		assert.match(await f.read('Peer.md'), /blockedBy:: task000/u);
	}
});
test('a blocked transition can still tag the target; transitions relying on another write roll back together', async () => {
	const files = { 'A.md': inline(id(0), ' {{blockedBy:: task001}}'), 'B.md': inline(id(1), ' {{blocking:: task000}}') };
	const f = await fixture(files, { rule: { target: rootGroup('description','text','is',id(0)), actions: [action('checkbox','done'), action('tags','ok')] } });
	const result = await f.run(); assert.equal(result.applied, 1); assert.ok(result.plan.issues.some(i => i.reason === 'blocked'));
	assert.match(await f.read('A.md'), /^- \[ \].*#ok/u);
	const allTasks = await fixture(files, { rule: { actions: [action('checkbox','done')] } });
	allTasks.reject = 'B.md'; const failed = await allTasks.run();
	assert.equal(failed.applied, 0); assert.equal(await allTasks.read('A.md'), files['A.md']);
});
for (const relation of ['blockedBy', 'blocking']) {
	for (const last of ['open', 'done']) {
		test(`duplicate blocker protects closure and permits tagging with ${relation} and ${last} indexed last`, async () => {
			const open = ['Open.md', inline(id(1), relation === 'blocking' ? ' {{blocking:: task000}}' : '')];
			const done = ['Done.md', inline(id(1), ' {{status:: Project.Finished}}').replace('- [ ]', '- [x]')];
			const files = Object.fromEntries([
				['Dependent.md', inline(id(0), relation === 'blockedBy' ? ' {{blockedBy:: task001}}' : '')],
				...(last === 'open' ? [done, open] : [open, done]),
			]);
			const f = await fixture(files, { rule: { target: rootGroup('description', 'text', 'is', id(0)),
				actions: [action('status', 'Project.Finished'), action('tags', 'follow')] } });
			assert.equal(f.tasks.get(id(1)).checkbox, last);
			const result = await f.run();
			assert.ok(result.plan.issues.some(issue => issue.taskId === id(0) && issue.reason === 'blocked'));
			assert.equal(result.applied, 1);
			const dependent = await f.read('Dependent.md');
			assert.match(dependent, /^- \[ \].*#follow/u);
			assert.doesNotMatch(dependent, /Project\.Finished|dateCompleted::/u);
			assert.deepEqual(f.writes, ['Dependent.md']);
			assert.equal(await f.read(open[0]), open[1]);
			assert.equal(await f.read(done[0]), done[1]);
		});
	}
}
for (const representative of ['Open.md', 'Done.md']) {
	for (const boundary of ['approval', 'write']) {
		test(`pending Auto closure rechecks a duplicate blocker at ${boundary} with ${representative} indexed last`, async () => {
			const open = ['Open.md', inline(id(1))];
			const done = ['Done.md', inline(id(1), ' {{status:: Project.Finished}}').replace('- [ ]', '- [x]')];
			const dependent = inline(id(0));
			const files = Object.fromEntries([['Dependent.md', dependent], ...(representative === open[0] ? [done, open] : [open, done])]);
			const f = await fixture(files, { rule: { mode: 'auto', target: rootGroup('description', 'text', 'is', id(0)),
				actions: [action('status', 'Project.Finished'), action('tags', 'follow')] } });
			assert.equal(f.tasks.get(id(1)).primary.filePath, representative);
			const changed = inline(id(1), ' {{blocking:: ' + id(0) + '}}');
			const changeBlocker = async () => {
				await f.editFile('Open.md', changed);
				const file = f.app.vault.getAbstractFileByPath('Open.md');
				file.stat.mtime++;
				file.stat.size = Buffer.byteLength(changed);
			};
			if (boundary === 'approval') f.confirm = async () => { await changeBlocker(); return 'apply'; };
			else f.beforeProcess = changeBlocker;
			const trigger = new Map([[ruleId, new Set([id(0)])]]);
			const interrupted = await f.auto(trigger);
			if (boundary === 'approval') assert.equal(interrupted.status, 'unavailable');
			else assert.equal(interrupted.applied, 0);
			assert.deepEqual(f.writes, []);
			assert.equal(await f.read('Dependent.md'), dependent);
			await f.reindexInline(id(1), 'Open.md');
			f.confirm = () => 'apply';
			f.beforeProcess = undefined;
			const result = await f.auto(trigger);
			assert.equal(result.applied, 1);
			assert.ok(result.plan.issues.some(issue => issue.reason === 'blocked'));
			assert.match(await f.read('Dependent.md'), /^- \[ \].*#follow/u);
			assert.deepEqual(f.writes, ['Dependent.md']);
			assert.equal(await f.read('Open.md'), changed);
		});
	}
}

test('pending Auto closure accepts its own confirmed write in a file shared with a duplicate', async () => {
	const f = await fixture({ 'First.md': inline(id(0)) + inline('shared'), 'Copy.md': inline('shared'), 'Second.md': inline(id(1)) }, {
		rule: { mode: 'auto', target: rootGroup('description', 'text', 'startsWith', 'task'), actions: [action('checkbox', 'done')] },
	});
	f.app.vault.on('modify', file => { file.stat.mtime++; });
	const result = await f.auto(new Map([[ruleId, new Set([id(0), id(1)])]]));
	assert.equal(result.applied, 2);
	assert.match(await f.read('First.md'), /^- \[x\].*\n- \[ \] shared/u);
	assert.match(await f.read('Second.md'), /^- \[x\]/u);
	assert.deepEqual(f.writes, ['First.md', 'Second.md']);
});

test('opposed writes skip the entire conflicting task', async () => {
	const f = await fixture(filesFor(1), { rule: { actions: [action('tags','same'), action('tags','same','remove'), action('note','skip')] } });
	const result = await f.run(); assert.equal(result.applied,0); assert.ok(result.plan.issues.some(i => i.reason === 'conflict')); assert.deepEqual(f.writes, []);
});
test('deactivation updates only named rule versions and retains independent edits', async () => {
	const f = await fixture(filesFor(1));
	f.config.rules.push({ ...f.rule, id: 'second', name: 'Other' });
	f.confirm = () => { f.config.rules[1].name = 'New name'; return 'deactivate'; };
	assert.equal((await f.run()).status, 'deactivated'); assert.ok(f.config.rules[1].active); assert.equal(f.config.rules[1].name, 'New name');
});
const membersSource = value => '---\noperonId: task001\n' + value + '\nKeep: unchanged\n---\nKeep this body.\n';
async function membersFixture(source, cached, operation, value, mode = 'manual') {
	const mapping = { canonicalKey: 'participants', visiblePropertyName: 'Members', type: 'list', isSystem: false };
	const f = await fixture({ 'Members.md': membersSource(source) }, {
		settings: { keyMappings: [...DEFAULT_SETTINGS.keyMappings, mapping] },
		rule: { mode, actions: [action('participants', value, operation)] },
	});
	f.frontmatter.get(id(1)).Members = cached;
	return f;
}

for (const [operation, value, expected] of [['add', 'Lee', ['Ana', 'Bob', 'Lee']], ['remove', 'Ana', ['Bob']]]) {
	test('managed YAML list preserves unobserved members on ' + operation, async () => {
		const f = await membersFixture('Members: [Ana, Bob]', ['Ana'], operation, value);
		const result = await f.run();
		assert.equal(result.status, 'finished');
		assert.equal(result.applied, 1);
		const content = await f.read('Members.md');
		const yaml = parseYaml(content.split('---')[1]);
		assert.deepEqual(yaml.Members, expected);
		assert.equal(yaml.Keep, 'unchanged');
		assert.ok(content.endsWith('Keep this body.\n'));
		const change = f.prompts[0][0].changes.find(item => item.field === 'participants');
		assert.deepEqual(change.before, ['Ana', 'Bob']);
		assert.deepEqual(change.after, expected);
	});
}

test('managed YAML list rechecks the actual source before treating an automatic run as a no-op', async () => {
	const f = await membersFixture('Members: [Ana, Bob]', ['Ana', 'Lee'], 'add', 'Lee', 'auto');
	const trigger = new Map([[ruleId, new Set([id(1)])]]);
	assert.equal((await f.auto(trigger)).applied, 1);
	assert.deepEqual(parseYaml((await f.read('Members.md')).split('---')[1]).Members, ['Ana', 'Bob', 'Lee']);
	assert.equal((await f.auto(trigger)).applied, 0);
	assert.equal(f.prompts.length, 1);
	assert.deepEqual(f.writes, ['Members.md']);
});

test('managed YAML list reopens confirmation on a member edit and preserves the new member', async () => {
	const f = await membersFixture('Members: [Ana]', ['Ana'], 'add', 'Lee');
	f.confirm = async () => {
		assert.deepEqual(f.writes, []);
		if (f.prompts.length === 1) await f.editFile('Members.md', membersSource('Members: [Ana, Bob]'));
		return 'apply';
	};
	assert.equal((await f.run()).applied, 1);
	assert.deepEqual(f.prompts.map(([plan]) => plan.changes.find(c => c.field === 'participants').before), [['Ana'], ['Ana', 'Bob']]);
	assert.deepEqual(f.writes, ['Members.md']);
	assert.deepEqual(parseYaml((await f.read('Members.md')).split('---')[1]).Members, ['Ana', 'Bob', 'Lee']);
});

test('managed YAML list leaves unsupported member types and ambiguous aliases intact', async () => {
	for (const source of ['Members: [Ana, 7]', 'Members: ["Ana; Bob"]', 'Members: [Ana]\nparticipants: [Bob]']) {
		const f = await membersFixture(source, ['Ana'], 'add', 'Lee');
		assert.equal((await f.run()).status, 'unavailable');
		assert.deepEqual(f.writes, []);
		assert.equal(await f.read('Members.md'), membersSource(source));
	}
});

test('managed YAML list reads scalar, missing and null fields from the current document', async () => {
	for (const [source, expected] of [['Members: Bob', ['Bob', 'Lee']], ['', ['Lee']], ['Members:', ['Lee']]]) {
		const f = await membersFixture('Members: [Ana]', ['Ana'], 'add', 'Lee');
		await f.editFile('Members.md', membersSource(source));
		assert.equal((await f.run()).applied, 1);
		assert.deepEqual(parseYaml((await f.read('Members.md')).split('---')[1]).Members, expected);
	}
});

test('managed YAML list preserves a member edit at the final write boundary', async () => {
	const f = await membersFixture('Members: [Ana]', ['Ana'], 'add', 'Lee');
	const edited = membersSource('Members: [Ana, Bob]');
	f.beforeProcess = () => f.editFile('Members.md', edited);
	assert.equal((await f.run()).applied, 0);
	assert.equal(await f.read('Members.md'), edited);
});

test('managed YAML list keeps a gallery member containing a semicolon intact', async () => {
	const f = await fixture({ 'Gallery.md': membersSource('taskGallery: ["old.png"]') }, {
		rule: { actions: [action('taskGallery', 'new.png')] },
	});
	await f.editFile('Gallery.md', membersSource('taskGallery: ["old.png", "album; cover.png"]'));
	assert.equal((await f.run()).applied, 1);
	assert.deepEqual(parseYaml((await f.read('Gallery.md')).split('---')[1]).taskGallery, ['old.png', 'album; cover.png', 'new.png']);
});

test('custom list and numeric actions use task mappings in both source formats', async () => {
	const mappings = [{ canonicalKey:'participants', visiblePropertyName:'Members', type:'list', isSystem:false },
		{ canonicalKey:'points', visiblePropertyName:'Points', type:'number', isSystem:false }];
	const f = await fixture({ 'A.md': inline(id(0), ' {{Members:: Ana}}'),
		'B.md': '---\noperonId: task001\nMembers:\n  - Ana\n---\n' }, { settings: { keyMappings: [...DEFAULT_SETTINGS.keyMappings, ...mappings] },
		rule: { actions: [action('participants',['Lee']), action('points','3')] } });
	assert.equal((await f.run()).applied,2);
	assert.match(await f.read('A.md'),/Ana; Lee/u);
	const data = parseYaml((await f.read('B.md')).split('---')[1]); assert.deepEqual(data.Members, ['Ana','Lee']); assert.equal(data.Points,3);
});
const listMapping = { canonicalKey: 'participants', visiblePropertyName: 'Members', type: 'list', isSystem: false };
const typedMembers = { keyMappings: [...DEFAULT_SETTINGS.keyMappings, listMapping], inlinePropertyDefinitions: {
	version: 1, entries: [{ sourceName: 'Members', type: 'list', encoding: 'vault-v1' }],
} };

for (const [operation, literal, expected, legacy = Array.isArray(literal)] of [
	['add', 'Lee', '2; "2"; "A; B"; Lee'],
	['remove', '2', '"2"; "A; B"'],
	['remove', '"2"', '2; "A; B"'],
	['remove', '"A; B"', '2; "2"'],
	['remove', ['2'], '2; "A; B"'],
	['remove', ['A; B'], '2; "2"'],
	['remove', '2', '2; "A; B"', true],
]) {
	test(`typed inline list ${operation} ${JSON.stringify(literal)} (${legacy ? 'legacy' : 'typed'}) preserves member identities on disk`, async () => {
		const f = await fixture({ 'Mixed.md': inline(id(0), ' {{Members:: 2; "2"; "A; B"}}'),
			'Simple.md': inline(id(1), ' {{Members:: Ana}}') }, {
			settings: typedMembers, rule: { actions: [{ ...action('participants', literal, operation), ...(legacy ? {} : { valueEncoding: 'vault-v1' }) }] },
		});
		assert.equal((await f.run()).applied, operation === 'add' ? 2 : 1);
		assert.ok((await f.read('Mixed.md')).includes('{{Members:: ' + expected + '}}'));
		assert.ok((await f.read('Simple.md')).includes(operation === 'add' ? '{{Members:: Ana; Lee}}' : '{{Members:: Ana}}'));
	});
}

test('batched inline custom fields scan each note once per preparation regardless of task count', async t => {
	const bodyPrefix = 'Batch of inline tasks\r\n';
	const prefix = '---\r\nKeep: original\r\n---\r\n' + bodyPrefix;
	const marker = ' {{Members:: 2; "2"; "A; B"}}';
	const untouched = inline('outside', marker) + '~~~md\n' + inline(id(0), marker) + '~~~\nEnd';
	let firstScanCount;
	for (const count of [16, 64, 128]) {
		const rows = Array.from({ length: count }, (_, i) => inline(id(i), marker)).join('');
		const note = prefix + (rows + untouched).replaceAll('\n', '\r\n');
		const f = await fixture({ 'Batch.md': note }, { settings: typedMembers, rule: {
			target: rootGroup('description', 'text', 'startsWith', 'task'),
			actions: [action('participants', ['follow'])],
		} });
		let preparations = 0;
		f.onPrepare = () => { preparations++; };
		const start = performance.now();
		const { result, scans } = await countNoteScans(bodyPrefix, () => f.run());
		t.diagnostic(`${count} tasks, ${scans} note scans, ${preparations} preparations, ${(performance.now() - start).toFixed(1)} ms`);
		assert.equal(result.applied, count);
		assert.deepEqual(f.writes, ['Batch.md']);
		const updated = await f.read('Batch.md');
		assert.ok(updated.startsWith(prefix));
		assert.ok(updated.endsWith(untouched.replaceAll('\n', '\r\n')));
		const changed = updated.slice(prefix.length).split('\r\n').slice(0, count);
		for (const [i, line] of changed.entries()) {
			assert.ok(line.includes('{{operonId:: ' + id(i) + '}}'));
			assert.ok(line.includes('{{Members:: 2; "2"; "A; B"; follow}}'));
		}
		assert.ok(preparations > 0);
		assert.equal(scans, preparations);
		firstScanCount ??= scans;
		assert.equal(scans, firstScanCount);
	}
});

test('batched inline custom fields prepare File Task and inline updates in the same note', async () => {
	const source = '---\noperonId: task900\nMembers: [root]\nKeep: original\n---\nBody\n'
		+ inline(id(0), ' {{Members:: 2; "2"}}') + inline(id(1), ' {{Members:: "A; B"}}');
	const f = await fixture({ 'Shared.md': source }, { settings: typedMembers, rule: { actions: [action('participants', ['follow'])] } });
	assert.equal((await f.run()).applied, 3);
	assert.deepEqual(f.writes, ['Shared.md']);
	const updated = await f.read('Shared.md');
	const data = parseYaml(updated.split('---')[1]);
	assert.deepEqual(data.Members, ['root', 'follow']);
	assert.equal(data.Keep, 'original');
	assert.ok(updated.includes('---\nBody\n'));
	assert.ok(updated.includes('{{Members:: 2; "2"; follow}}'));
	assert.ok(updated.includes('{{Members:: "A; B"; follow}}'));
});

test('batched inline custom fields reject missing or ambiguous source identities before writing any row', async () => {
	const first = inline(id(0), ' {{Members:: Ana}}');
	const last = inline(id(1), ' {{Members:: Lee}}');
	for (const changed of [first, first + last + last, first + inline(id(1), ' {{operonId:: task001}} {{Members:: Lee}}')]) {
		const f = await fixture({ 'Batch.md': first + last }, { settings: typedMembers, rule: { actions: [action('participants', ['follow'])] } });
		await f.editFile('Batch.md', changed);
		assert.equal((await f.run()).status, 'unavailable');
		assert.deepEqual(f.writes, []);
		assert.equal(await f.read('Batch.md'), changed);
	}
});

for (const sourceName of ['Members', 'members', 'PARTICIPANTS']) {
	test('mapped aliases survive a mixed YAML and typed inline batch using ' + sourceName, async () => {
		const settings = {
			keyMappings: typedMembers.keyMappings.map(mapping => {
				if (mapping.canonicalKey === 'taskColor') return { ...mapping, visiblePropertyName: 'Color' };
				if (mapping.canonicalKey === 'taskIcon') return { ...mapping, visiblePropertyName: 'Icon' };
				return mapping;
			}),
			inlinePropertyDefinitions: { version: 1, entries: ['Members', 'participants'].map(name =>
				({ sourceName: name, type: 'list', encoding: 'vault-v1' })) },
		};
		const source = '---\noperonId: task900\nparticipants: [Ana, Bob] # members\ntaskColor: "#112233"\ntaskIcon: lucide-bell\nKeep: original\n---\n'
			+ inline(id(0), ' {{' + sourceName + ':: 2; "2"; "A; B"}}');
		const f = await fixture({ 'Batch.md': source }, { settings, rule: {
			actions: [action('participants', ['Lee']), action('taskColor', '#445566'), action('taskIcon', 'lucide-star')],
		} });
		f.frontmatter.get('task900').participants = ['Ana'];
		const result = await f.run();
		assert.equal(result.applied, 2);
		const updated = await f.read('Batch.md');
		const yaml = parseYaml(updated.split('---')[1]);
		assert.deepEqual(yaml.participants, ['Ana', 'Bob', 'Lee']);
		assert.equal(yaml.taskColor, '#445566');
		assert.equal(yaml.taskIcon, 'star');
		for (const alias of ['Members', 'Color', 'Icon']) assert.ok(!Object.hasOwn(yaml, alias));
		assert.ok(updated.includes('# members'));
		assert.equal(yaml.Keep, 'original');
		assert.ok(updated.includes('{{' + sourceName + ':: 2; "2"; "A; B"; Lee}}'));
		assert.deepEqual(f.writes, ['Batch.md']);
	});
}

test('stale typed inline tokens stop the whole note before writing a sibling task', async () => {
	const sibling = inline(id(0), ' {{Members:: Ana}}');
	const row = inline(id(1), ' {{Members:: 2; "2"; "A; B"}}');
	for (const token of [' {{Members:: 2; "unfinished}}', ' {{Members:: 2}} {{Members:: 3}}']) {
		const f = await fixture({ 'Batch.md': sibling + row }, { settings: typedMembers, rule: { actions: [action('participants', ['Lee'])] } });
		const edited = sibling + inline(id(1), token);
		f.confirm = async () => { await f.editFile('Batch.md', edited); return 'apply'; };
		assert.equal((await f.run()).status, 'unavailable');
		assert.deepEqual(f.writes, []);
		assert.equal(await f.read('Batch.md'), edited);
	}
});

test('native aliases cannot shadow a managed YAML list while an independent native action still applies', async () => {
	const overlap = action('file.property:members', 'Zoe');
	const independent = action('file.property:Team', '"New; member"');
	const f = await fixture({ 'Task.md': membersSource('participants: [Ana, Bob]\nTeam: [2, "2"]') }, {
		settings: typedMembers, rule: { actions: [action('participants', ['Lee']), overlap, independent] },
	});
	getNativePropertyIndex(f.app).setTypes({ members: 'multitext', Team: 'multitext' });
	f.native = projectIndexedNativeProperties(f.app, { fields: [] }, [...f.tasks.values()], typedMembers);
	const ctx = { settings: () => typedMembers, nativeType: key => f.native.fields.find(field => field.key === key)?.type };
	const result = await f.run();
	assert.equal(result.applied, 1);
	assert.ok(result.plan.issues.some(issue => issue.field === overlap.field && issue.reason === 'read-only'));
	assert.equal(validAction(overlap, ctx), false);
	assert.equal(validAction(independent, ctx), true);
	const yaml = parseYaml((await f.read('Task.md')).split('---')[1]);
	assert.deepEqual(yaml.participants, ['Ana', 'Bob', 'Lee']);
	assert.deepEqual(yaml.Team, [2, '2', 'New; member']);
	assert.ok(!Object.hasOwn(yaml, 'members') && !Object.hasOwn(yaml, 'Members'));
	assert.deepEqual(f.writes, ['Task.md']);
});

test('typed inline list selections survive settings reload alongside unmarked legacy actions', async () => {
	await withSettingsFixture({ table: false }, async disk => {
		const storage = disk.createStorage();
		await storage.initialize();
		const initial = storage.getSettings().automationRules;
		const rule = createAutomationRule('List members');
		rule.active = true;
		rule.actions = [
			{ ...action('participants', '2'), id: 'act_12345678' },
			{ ...action('participants', '2'), id: 'act_23456789', valueEncoding: 'vault-v1' },
			{ ...action('participants', '"A; B"'), id: 'act_34567890', valueEncoding: 'vault-v1' },
		];
		await storage.saveAutomationRules(initial, { ...readAutomationRules(initial), rules: [rule] });
		const reopened = disk.createStorage();
		await reopened.initialize();
		const [saved] = reopened.getSettings().automationRules.rules;
		assert.deepEqual(saved, rule);
		const f = await fixture({ 'Task.md': inline(id(0)) }, { settings: typedMembers, rule: saved });
		assert.equal((await f.run(rule.id)).applied, 1);
		assert.ok((await f.read('Task.md')).includes('{{Members:: "2"; 2; "A; B"}}'));
	});
});

test('typed inline list picker keeps encoded suggestions and saved row boundaries', async () => {
	const f = await fixture({ 'Mixed.md': inline(id(0), ' {{Members:: 2; "2"; "A; B"}}') }, { settings: typedMembers });
	const candidates = collectNativeFieldValueCandidates(f.app, [...f.tasks.values()], typedMembers.keyMappings, 'Members', 'list', true);
	assert.deepEqual(new Set(candidates), new Set(['2', '"2"', '"A; B"']));
	const ctx = { settings: () => typedMembers };
	for (const [literal, expected] of [
		['2; text', [['2'], ['text']]],
		[['2', 'A; B'], [['2'], ['A; B']]],
	]) {
		const original = action('participants', literal, 'remove');
		const rows = expandListAction(original, ctx, new Set([original.id]));
		assert.deepEqual(rows.map(row => row.value), expected);
		assert.equal(rows[0].id, original.id);
		assert.ok(rows.every(row => validAction(row, ctx) && expandListAction(row, ctx, new Set()).length === 1));
	}
});

test('typed inline list preserves escaped members from the raw source and rejects a stale removal', async () => {
	const raw = String.raw` {{Members:: "C:\\tmp"; 2; "2"}}`;
	const source = inline(id(0), raw);
	const f = await fixture({ 'Task.md': source }, { settings: typedMembers, rule: { actions: [{ ...action('participants', '2', 'remove'), valueEncoding: 'vault-v1' }] } });
	assert.equal((await f.run()).applied, 1);
	assert.ok((await f.read('Task.md')).includes(raw.replace('; 2;', ';')));
	const stale = await fixture({ 'Task.md': source }, { settings: typedMembers, rule: { actions: [{ ...action('participants', '2', 'remove'), valueEncoding: 'vault-v1' }] } });
	const changed = source.replace(raw, '');
	await stale.editFile('Task.md', changed);
	assert.equal((await stale.run()).status, 'unavailable');
	assert.deepEqual(stale.writes, []);
	assert.equal(await stale.read('Task.md'), changed);
});

for (const [operation, color, icon] of [['add', '#445566', 'lucide-star'], ['remove', '#112233', 'lucide-bell']]) {
	test(`managed YAML color and icon ${operation} matches prefixed source values`, async () => {
		const f = await fixture({ 'Task.md': '---\noperonId: task001\ntaskColor: "#112233"\ntaskIcon: lucide-bell\nKeep: untouched\n---\nBody\n' },
			{ rule: { actions: [action('taskColor', color, operation), action('taskIcon', icon, operation)] } });
		assert.equal((await f.run()).applied, 1);
		const content = await f.read('Task.md');
		const data = parseYaml(content.split('---')[1]);
		assert.equal(data.taskColor, operation === 'add' ? '#445566' : null);
		assert.equal(data.taskIcon, operation === 'add' ? 'star' : null);
		assert.equal(data.Keep, 'untouched');
		assert.ok(content.endsWith('---\nBody\n'));
	});
}
test('managed YAML color and icon guard newer source values', async () => {
	const original = '---\noperonId: task001\ntaskColor: "#112233"\ntaskIcon: lucide-bell\n---\nBody\n';
	for (const [field, from, to, value] of [
		['taskColor', '#112233', '#abcdef', '#445566'], ['taskIcon', 'lucide-bell', 'lucide-house', 'star'],
	]) {
		const f = await fixture({ 'Task.md': original }, { rule: { actions: [action(field, value)] } });
		await f.editFile('Task.md', original.replace(from, to));
		assert.equal((await f.run()).status, 'unavailable');
		assert.deepEqual(f.writes, []);
		assert.equal(await f.read('Task.md'), original.replace(from, to));
	}
});
test('modal distinguishes explicit deactivation, dismissal and repeated Apply clicks', t => {
	const originalObserver = Object.getOwnPropertyDescriptor(globalThis, 'MutationObserver');
	t.after(() => {
		if (originalObserver) Object.defineProperty(globalThis, 'MutationObserver', originalObserver);
		else delete globalThis.MutationObserver;
	});
	const observed = new Set();
	globalThis.MutationObserver = class {
		observe(root) { observed.add(root); this.root = root; }
		takeRecords() { return []; }
		disconnect() { observed.delete(this.root); }
	};
	for (const [button, expected, draftRun] of [[0,'deactivate',false],[1,'apply',false],[null,'dismiss',false],[0,'dismiss',true],[null,'dismiss',true],[1,'apply',true]]) {
		const outcomes = [];
		const modal = automationApprovalModal({}, { changedTaskCount: 1, rules: [{ ruleId, changed: 1, directTaskIds: ['a'] }] },
			[{ id: ruleId, name: draftRun ? '' : 'Follow up' }], d => outcomes.push(d), draftRun, { indexer: { getTask: () => undefined } });
		const { doc } = statusDockDocument();
		modal.modalEl = doc.body.createDiv(); modal.titleEl = modal.modalEl.createDiv(); modal.contentEl = modal.modalEl.createDiv();
		modal.open();
		if (draftRun) {
			assert.equal(modal.contentEl.querySelector('.operon-approval-rule-name').textContent, 'Unsaved rule');
			assert.equal(modal.options.cancelText, 'Cancel run');
		}
		assert.ok(observed.has(modal.modalEl));
		if (button === null) modal.close();
		else {
			const el = modal.contentEl.querySelector('.operon-confirm-action-buttons').children[button];
			el.click(); el.click();
		}
		assert.deepEqual(outcomes,[expected]);
		assert.equal(observed.size, 0);
	}
});

test('approval pages keep the full union, exact per-rule membership and a read-only nested preview', t => {
	const { doc } = statusDockDocument();
	const opened = [];
	Object.defineProperty(doc.defaultView.HTMLElement.prototype, 'outerHTML', { configurable: true, get() { return '<' + this.tagName + '>'; } });
	t.mock.method(Modal.prototype, 'open', function () {
		this.modalEl = doc.body.createDiv(); this.titleEl = this.modalEl.createDiv(); this.contentEl = this.modalEl.createDiv();
		opened.push(this); this.onOpen();
	});
	const original = Object.getOwnPropertyDescriptor(globalThis, 'MutationObserver');
	t.after(() => { if (original) Object.defineProperty(globalThis, 'MutationObserver', original); else delete globalThis.MutationObserver; });
	globalThis.MutationObserver = class { observe() {} takeRecords() { return []; } disconnect() {} };
	const memberships = [['a','b'], ['b'], ['c'], [], ['d','a']];
	const tasks = new Map(['a','b','c','d'].map(key => [key, { operonId: key, description: key, tags: [], checkbox: 'open', primary: { filePath: key+'.md', format: 'inline', lineNumber: 1 },
		datetimeModified: key === 'b' ? '2026-11-20' : '2026-11-21', fieldValues: { priority: key === 'd' ? 'High' : 'Low' } }]));
	for (const size of [1,4,5]) {
		const rules = memberships.slice(0,size).map((ids,i) => ({ id: 'r'+i, name: 'Rule '+i, directTaskIds: ids }));
		const plan = { rules: rules.map(r => ({ ruleId:r.id, changed:r.directTaskIds.length, directTaskIds:r.directTaskIds })) };
		const outcomes = [];
		const modal = automationApprovalModal({}, plan, rules, d => outcomes.push(d), false, {
			indexer: { getTask: id => tasks.get(id), getAllTasks: () => [...tasks.values()], getGeneration: () => 1 },
			getSettings: () => DEFAULT_SETTINGS, getPipelines: () => [], getPriorities: () => [{label:'High'},{label:'Low'}],
		});
		modal.open();
		const rows = () => modal.contentEl.querySelectorAll('.operon-approval-row');
		assert.equal(rows().length, Math.min(4,size));
		const pages = modal.contentEl.querySelector('.operon-approval-pages');
		assert.equal(!!pages, size > 4);
		const openPreview = button => {
			button.click();
			const child = opened.at(-1);
			assert.notEqual(child,modal);
			assert.equal(child.contentEl.querySelectorAll('*').filter(el => ['BUTTON','A','INPUT','SELECT','TEXTAREA'].includes(el.tagName)).length,0);
			assert.ok(child.modalEl.classList.contains('operon-filter-preview-modal-shell'));
			return child;
		};
		if (size >= 4) {
			const zero = openPreview(rows()[3].children[2]);
			assert.equal(zero.contentEl.querySelectorAll('.operon-reading-task-description').length,0);
			assert.equal(zero.contentEl.querySelector('.operon-embed-count').textContent,'0 tasks');
			zero.close();
		}
		if (pages) {
			assert.ok(pages.children[1].disabled);
			pages.children[2].click();
			assert.ok(pages.children[2].disabled);
			assert.equal(rows()[0].children[1].textContent, 'Rule 4');
			const child = openPreview(rows()[0].children[2]);
			assert.equal(child.contentEl.querySelector('.operon-embed-name').textContent,'Rule 4: Actions');
			assert.deepEqual(child.contentEl.querySelectorAll('.operon-reading-task-description').map(el=>el.textContent),['d','a']);
			child.close();
			assert.equal(doc.activeElement, rows()[0].children[2]);
			assert.equal(rows()[0].children[1].textContent, 'Rule 4');
			pages.children[1].click();
			assert.equal(rows().length,4);
		}
		const total = openPreview(modal.titleEl.querySelector('.operon-approval-total'));
		const actual = total.contentEl.querySelectorAll('.operon-reading-task-description').map(el=>el.textContent);
		assert.deepEqual(actual.toSorted(), [...new Set(rules.flatMap(r=>r.directTaskIds))].sort());
		const [cancel, apply] = modal.contentEl.querySelector('.operon-confirm-action-buttons').children;
		cancel.focus();
		modal.update({ rules:[{ruleId:'r0',directTaskIds:['c']}], fileMoves:[{status:'ready', destination:'New/c.md'}] }, [rules[0]]);
		assert.deepEqual(total.contentEl.querySelectorAll('.operon-reading-task-description').map(el=>el.textContent),['c']);
		assert.equal(doc.activeElement,modal.contentEl.querySelector('.operon-confirm-action-buttons').children[0]);
		apply.click();
		assert.deepEqual(outcomes, []);
		modal.close();
		assert.equal(total.contentEl.children.length,0);
		assert.deepEqual(outcomes,['dismiss']);
	}
});

const asAuto = (rule, key = rule.id, overrides = {}) => ({ ...rule, id: key, name: key, mode: 'auto', ...overrides });

const serialGroup = { id: 'ps_abc', prefix: 'ABC', parentOperonId: id(0), createdAt: asOf, updatedAt: asOf };
const outsideSerialGroup = { ...all, children: [{ id: 'nested', logic: 'all', children: [
	{ id: 'serial-condition', field: 'projectSerialScope', fieldType: 'projectSerialScope', operator: 'isNoneOf', values: [serialGroup.id] },
] }] };
async function serialFixture(section, mode = 'manual', policy = 'always') {
	const files = filesFor(3);
	files[id(1) + '.md'] = inline(id(1), ' {{parentTask:: ' + id(0) + '}}');
	const scopes = [{ ...serialGroup }];
	const f = await fixture(files, { rule: { mode, [section]: outsideSerialGroup }, settings: { projectSerialScopes: scopes }, policy });
	const execute = () => mode === 'manual' ? f.run() : f.auto(new Map([[ruleId, new Set([id(2)])]]));
	return { f, scopes, execute };
}

for (const mode of ['manual', 'auto']) for (const section of ['scope', 'target']) {
	test('Project Serial reference deletion stops ' + mode + ' writes from ' + section, async () => {
		const { f, scopes, execute } = await serialFixture(section, mode, 'none');
		const valid = await execute();
		assert.equal(valid.applied, 1);
		assert.deepEqual(f.writes, [id(2) + '.md']);
		await f.reindexInline(id(2));
		// A new group can reuse the prefix and parent. A saved selection still names the original ID.
		scopes[0] = { ...serialGroup, id: 'ps_replacement' };
		const result = await execute();
		assert.deepEqual(f.writes, [id(2) + '.md']);
		assert.equal(result.status, 'unavailable');
		assert.equal(result.plan.changedTaskCount, null);
		assert.deepEqual(result.plan.changes, []);
		const issue = result.plan.issues.find(item => item.ruleId === ruleId && item.field === section);
		assert.equal(issue?.conditionId, 'serial-condition');
		assert.equal(issue.projectSerialGroupId, serialGroup.id);
		assert.equal(f.prompts.length, 0);
		assert.equal(f.config.rules[0].active, true);
		assert.deepEqual(f.config.rules[0][section], outsideSerialGroup);
		const repaired = structuredClone(f.rule[section]);
		repaired.children[0].children[0].values = [scopes[0].id];
		f.rule[section] = repaired;
		const resumed = await execute();
		assert.equal(resumed.status, 'finished');
		assert.equal(resumed.plan.rules[0].target, 1);
		assert.deepEqual(resumed.plan.issues, []);
	});
}

test('Project Serial reference deletion during confirmation discards the approved write', async () => {
	const { f, scopes, execute } = await serialFixture('target');
	f.confirm = () => { scopes.length = 0; return 'apply'; };
	const result = await execute();
	assert.equal(result.status, 'unavailable');
	assert.deepEqual(f.prompts.map(([p]) => p.changedTaskCount), [1]);
	assert.deepEqual(f.writes, []);
	const notices = [];
	Notice.onNotice = message => notices.push(message);
	try { showAutomationResult(result, false, new Map([[ruleId, f.rule.name]])); }
	finally { Notice.onNotice = null; }
	assert.equal(notices.length, 1);
	for (const text of [f.rule.name, 'Triggers', 'Project Serial Group', serialGroup.id]) assert.ok(notices[0].includes(text), text);
});

test('Project Serial reference deletion at the final write boundary leaves Markdown intact', async () => {
	const { f, scopes, execute } = await serialFixture('scope', 'manual', 'none');
	const before = await f.read(id(2) + '.md');
	f.beforeProcess = () => { scopes.length = 0; };
	assert.equal((await execute()).applied, 0);
	assert.equal(await f.read(id(2) + '.md'), before);
});

test('a missing Project Serial group stops an Auto YAML list write even after renewed approval', async () => {
	const scopes = [{ ...serialGroup }];
	const f = await fixture({ 'Task.md': membersSource('participants: [Ana]') }, {
		settings: { ...typedMembers, projectSerialScopes: scopes },
		rule: { mode: 'auto', target: outsideSerialGroup, actions: [action('participants', ['Lee'])] },
	});
	const edited = membersSource('participants: [Ana, Bob] # user edit');
	f.confirm = async () => {
		if (f.prompts.length === 1) await f.editFile('Task.md', edited);
		else scopes.length = 0;
		return 'apply';
	};
	const trigger = new Map([[ruleId, new Set([id(1)])]]);
	const stopped = await f.auto(trigger);
	assert.equal(stopped.status, 'unavailable');
	assert.ok(stopped.plan.issues.some(issue => issue.projectSerialGroupId === serialGroup.id));
	assert.equal(f.prompts.length, 2);
	assert.deepEqual(f.writes, []);
	assert.equal(await f.read('Task.md'), edited);
	scopes.push(serialGroup);
	f.confirm = () => 'apply';
	assert.equal((await f.auto(trigger)).applied, 1);
	const updated = await f.read('Task.md');
	assert.ok(updated.includes('# user edit'));
	assert.deepEqual(parseYaml(updated.split('---')[1]).participants, ['Ana', 'Bob', 'Lee']);
	assert.equal((await f.auto(trigger)).applied, 0);
	assert.deepEqual(f.writes, ['Task.md']);
});

test('Project Serial references respect Auto event scope and stop a daily batch with an unresolved count', async () => {
	const { f, scopes } = await serialFixture('scope', 'auto', 'none');
	scopes.length = 0;
	const broken = { ...f.rule, scope: { ...all, children: [
		...rootGroup('description', 'text', 'is', id(0)).children, ...outsideSerialGroup.children,
	] } };
	const good = asAuto(f.rule, 'good', { scope: all, target: rootGroup('description', 'text', 'is', id(2)) });
	f.config.rules = [broken, good];
	const outside = await f.auto(new Map([[broken.id, new Set([id(2)])], [good.id, new Set([id(2)])]]));
	assert.equal(outside.applied, 1);
	assert.deepEqual(outside.plan.rules.map(item => item.ruleId), ['good']);
	await f.reindexInline(id(2));
	good.target = rootGroup('description', 'text', 'is', id(0));
	const daily = await f.auto(new Map([[broken.id, 'all'], [good.id, 'all']]));
	assert.equal(daily.status, 'unavailable');
	assert.equal(daily.plan.rules.find(item => item.ruleId === broken.id).changed, null);
	assert.deepEqual(f.writes, [id(2) + '.md']);
	assert.deepEqual(f.prompts, []);
});

function mountCounterFixtures(editor) {
	const controls = Object.fromEntries(['scope', 'target', 'changed'].map(section => {
		const control = { disabled: false, text: '' };
		editor.counters.set(section, { button: control, label: { setText: text => { control.text = text; } } });
		return [section, control];
	}));
	editor.previewDeps = {};
	return controls;
}

async function automationPreviewEditorFixture(t) {
	const f = await fixture(filesFor(2));
	const ui = statusDockDocument();
	const storage = { getSettings: () => DEFAULT_SETTINGS };
	const indexer = new OperonIndexer(f.app, storage);
	for (const [id, task] of f.tasks) indexer.tasks.set(id, task);
	f.planReady = () => indexer.getLiveReadAuthoritySnapshot().settled;
	const host = Object.assign(new AutomationEditorHost(), {
		app: f.app, indexer, storage, getFilterFilePropertySnapshot: () => null,
		automationEditorSourceListeners: new Set(), planAutomationRule: f.preview,
		runAutomationDraft: async () => assert.fail('preview must not run a rule'),
	});
	const source = host.automationEditorSource();
	const editor = new AutomationRuleModal(f.app, source, f.rule, async () => assert.fail('preview must not save a rule'));
	editor.contentEl = ui.doc.body;
	editor.run = ui.doc.createElement('button');
	editor.loadFields();
	editor.editors.push({ unmount() {} }, { unmount() {} });
	const counters = mountCounterFixtures(editor);
	editor.unsubscribe = source.subscribe(() => {
		editor.fieldsDirty = true;
		editor.schedule();
	});
	t.after(() => { editor.unsubscribe(); indexer.destroy(); });
	editor.updateCounts();
	return { editor, ui, indexer, counters };
}

test('rule preview retries the latest draft after an index operation finishes without a source update', async t => {
	const { editor, ui, indexer, counters } = await automationPreviewEditorFixture(t);
	const waitForIndex = t.mock.method(indexer, 'awaitRamSettlement');
	assert.equal(editor.previewTaskIds.scope.length, 2);

	const reindex = indexer.reindexFilePath('missing.md');
	editor.draft.scope.children = rootGroup('description', 'text', 'is', id(0)).children;
	editor.changed();
	ui.flush();
	assert.equal(counters.scope.text, 'Could not calculate');
	assert.equal(counters.target.text, 'Could not calculate');
	assert.equal(counters.changed.text, 'Could not calculate');
	assert.equal(editor.run.disabled, true);

	editor.draft.scope.children[0].value = id(1);
	editor.changed();
	ui.flush();
	await reindex;
	await new Promise(resolve => setImmediate(resolve));
	ui.flush();

	assert.deepEqual(editor.previewTaskIds, { scope: [id(1)], target: [id(1)], changed: [id(1)] });
	assert.equal(editor.run.disabled, false);
	assert.equal(waitForIndex.mock.callCount(), 1);
});

test('rule preview discards a pending index refresh when the editor closes', async t => {
	const { editor, ui, indexer } = await automationPreviewEditorFixture(t);
	const waitForIndex = t.mock.method(indexer, 'awaitRamSettlement');
	const reindex = indexer.reindexFilePath('missing.md');
	editor.updateCounts();
	assert.equal(editor.previewTaskIds.scope, null);
	assert.equal(waitForIndex.mock.callCount(), 1);

	editor.onClose();
	await reindex;
	await new Promise(resolve => setImmediate(resolve));
	assert.equal(ui.timers.size, 0);
});

test('rule edits keep the last counts and Run state until the next result, including immediate clicks', async () => {
	const f = await fixture(filesFor(2));
	const ui = statusDockDocument();
	let plans = 0;
	const editor = new AutomationRuleModal({}, {
		getSettings: () => DEFAULT_SETTINGS, getTasks: () => [...f.tasks.values()], getNativeSnapshot: () => null,
		plan: rule => { plans++; return f.preview(rule); }, runDraft: () => assert.fail('ran a stale plan'),
	}, f.rule, async () => assert.fail('unexpected save'));
	editor.contentEl = ui.doc.body;
	editor.run = ui.doc.createElement('button');
	editor.loadFields();
	editor.editors.push({}, {});
	editor.previewDeps = {};
	for (const section of ['scope', 'target', 'changed']) editor.createCounter(section);
	const labels = () => [...editor.counters.values()].map(({ label }) => label.textContent);
	const previewUpdates = [];
	editor.preview = { refresh: () => previewUpdates.push(editor.previewTaskIds) };
	editor.updateCounts();
	const initial = labels();
	assert.equal(editor.run.disabled, false);

	editor.draft.actions[0].operation = 'remove';
	editor.changed();
	editor.changed();
	assert.deepEqual(labels(), initial);
	assert.equal(editor.run.disabled, false);
	assert.ok([...editor.counters.values()].every(({ button }) => !button.disabled));
	assert.equal(previewUpdates.length, 1);
	assert.equal(ui.timers.size, 1);
	ui.flush();
	assert.equal(plans, 2);
	assert.deepEqual(labels().slice(0, 2), initial.slice(0, 2));
	assert.notEqual(labels()[2], initial[2]);
	assert.deepEqual(previewUpdates.at(-1).changed, []);
	assert.equal(editor.run.disabled, true);

	editor.draft.actions[0].operation = 'add';
	editor.changed();
	ui.flush();
	assert.equal(editor.run.disabled, false);
	editor.draft.actions[0].operation = 'remove';
	editor.changed();
	await editor.submit(true);
	assert.equal(editor.run.disabled, true);
	assert.equal(ui.timers.size, 0);

	editor.draft.target = rootGroup('description', 'text', 'is', '');
	editor.changed();
	editor.counters.get('target').button.click();
	assert.equal(editor.previewTaskIds.target, null);
	assert.equal(editor.counters.get('target').button.disabled, true);
	assert.equal(editor.counters.get('scope').button.disabled, false);
	assert.equal(ui.timers.size, 0);
});

test('an unfinished target keeps only the scope preview available in the rule editor', async () => {
	const f = await fixture(filesFor(2), { rule: { target: rootGroup('description', 'text', 'is', '') } });
	const editor = new AutomationRuleModal({}, { getSettings: () => DEFAULT_SETTINGS, getTasks: () => [...f.tasks.values()],
		getNativeSnapshot: () => null, plan: f.preview }, f.rule, async () => assert.fail('unexpected save'));
	editor.loadFields();
	editor.editors.push({}, {});
	const counters = mountCounterFixtures(editor);
	editor.updateCounts();
	assert.deepEqual(editor.previewTaskIds, { scope: [id(0), id(1)], target: null, changed: null });
	assert.equal(counters.scope.disabled, false);
	assert.equal(counters.target.disabled, true);
	assert.equal(counters.changed.disabled, true);
	editor.draft.target = rootGroup('description', 'text', 'is', 'missing');
	editor.updateCounts();
	assert.deepEqual(editor.previewTaskIds.target, []);
	assert.equal(counters.target.disabled, false);
	assert.equal(counters.changed.disabled, false);
	assert.deepEqual(f.writes, []);
});

test('Project Serial reference deletion identifies the editor section and allows an inactive draft to be repaired', async () => {
	const { f, scopes } = await serialFixture('scope');
	const editor = new AutomationRuleModal({}, { getSettings: () => ({ ...DEFAULT_SETTINGS, projectSerialScopes: scopes }),
		getTasks: () => [...f.tasks.values()], getNativeSnapshot: () => null, plan: f.preview }, f.rule, async () => assert.fail('invalid active rule saved'));
	editor.loadFields();
	editor.editors.push({}, {});
	const counters = mountCounterFixtures(editor);
	editor.save = { disabled: false };
	editor.updateCounts();
	assert.equal(editor.save.disabled, false);
	scopes.length = 0;
	editor.updateCounts();
	assert.equal(editor.save.disabled, true);
	for (const text of ['Scope', 'Project Serial Group', serialGroup.id]) assert.ok(counters.changed.text.includes(text), text);
	await editor.submit();
	editor.draft.active = false;
	assert.equal(editor.canSave(), true);
	editor.draft.active = true;
	scopes.push({ ...serialGroup, prefix: 'NEW' });
	editor.updateCounts();
	assert.equal(editor.save.disabled, false);
	assert.equal(counters.changed.text.includes(serialGroup.id), false);
});

test('background Auto calculation notices stay silent without hiding actionable results', () => {
	const notices = [];
	const names = new Map([[ruleId, 'Test rule']]);
	const plan = { rules: [{ ruleId }], affectedTaskCount: null, issues: [{ reason: 'index-unavailable' }] };
	const unavailable = { status: 'unavailable', plan };
	const withIssues = (...issues) => ({ ...unavailable, plan: { ...plan, issues } });
	Notice.onNotice = text => notices.push(text);
	try {
		for (const result of [
			unavailable, { ...unavailable, reason: 'index-pending' },
			{ status: 'index-unavailable' }, { status: 'rule-changed' },
			withIssues({ reason: 'condition-unavailable' }), withIssues({ reason: 'dependent-effect-unavailable' }),
		]) {
			showAutomationResult(result, true, names);
			assert.deepEqual(notices, []);
			showAutomationResult(result, false, names);
			assert.equal(notices.length, 1);
			notices.length = 0;
			showAutomationResult(result, true, names, true);
			assert.equal(notices.length, 1);
			notices.length = 0;
		}
		for (const result of [
			{ ...unavailable, reason: 'source-conflict' }, { status: 'save-failed' },
			withIssues({ reason: 'condition-unavailable', projectSerialGroupId: 'missing', ruleId, field: 'scope' }),
			withIssues(...plan.issues, { reason: 'conflict' }),
			{ status: 'finished', plan: { ...plan, affectedTaskCount: 1, issues: [] }, applied: 0, uncertain: 1 },
		]) {
			showAutomationResult(result, true, names);
			assert.equal(notices.length, 1);
			notices.length = 0;
		}
	} finally { Notice.onNotice = null; }
});

test('Auto limits each rule to its admitted tasks, counting shared effects only once', async () => {
	const f = await fixture(filesFor(3), { policy: 5 });
	const a = asAuto(f.rule);
	const b = asAuto(a, 'other', { target: rootGroup('description', 'text', 'is', id(0)), actions: [action('priority','High')] });
	const outside = asAuto(a, 'outside', { scope: rootGroup('description','text','is',id(2)), actions: [action('note','wrong')] });
	f.config.rules = [a, b, outside];
	const triggers = new Map(f.config.rules.map(rule => [rule.id, new Set([id(0)])]));
	const result = await f.auto(triggers);
	assert.equal(result.applied, 1); assert.equal(f.prompts.length, 0);
	assert.deepEqual(result.plan.rules.map(r => [r.ruleId, r.changed]), [[a.id,1],[b.id,1]]);
	assert.deepEqual(f.writes, [id(0) + '.md']);
	for (const file of f.writes) assert.doesNotMatch(await f.read(file), /wrong/u);
});

test('only rules listed in the multi-rule confirmation can be deactivated', async () => {
	const f = await fixture(filesFor(2));
	const a = asAuto(f.rule), b = asAuto(a, 'second'), noEffect = asAuto(a, 'no-effect', { actions: [] });
	f.config.rules = [a, b, noEffect]; f.confirm = () => 'deactivate';
	const result = await f.auto(new Map(f.config.rules.map(rule => [rule.id, new Set([id(0), id(1)])])));
	assert.equal(f.prompts.length, 1); assert.equal(f.prompts[0][0].changedTaskCount, 2);
	assert.deepEqual(f.prompts[0][1].map(rule => rule.id), [a.id,b.id]);
	assert.deepEqual(result.names, [a.id,b.id]); assert.deepEqual(f.config.rules.map(rule => rule.active), [false,false,true]);
	assert.deepEqual(f.writes, []);
});

test('two Auto rules that oppose each other leave the conflicting task untouched', async () => {
	const f = await fixture(filesFor(2)); const a = asAuto(f.rule);
	const b = asAuto(a, 'opposed', {target: rootGroup('description','text','is', id(1)), actions: [action('tags','follow','remove')]});
	f.config.rules = [a,b];
	const result = await f.auto(new Map([[a.id,new Set([id(0), id(1)])],[b.id,new Set([id(1)])]]));
	assert.equal(result.applied,1); assert.ok(result.plan.issues.some(issue => issue.reason === 'conflict'));
	assert.deepEqual(f.writes, [id(0)+'.md']);
});

test('Auto waits behind an open Manual confirmation and checks its current scope', async () => {
	const f = await fixture(filesFor(2)); const a = asAuto(f.rule, 'auto');
	f.config.rules.push(a);
	const entered = Promise.withResolvers(), release = Promise.withResolvers();
	f.confirm = () => { entered.resolve(); return release.promise; };
	const manual = f.run(); await entered.promise;
	const automatic = f.auto(new Map([[a.id, new Set([id(0)])]]));
	assert.equal(f.prompts.length, 1);
	a.scope = rootGroup('description','text','is',id(1)); release.resolve('dismiss');
	assert.equal((await manual).status, 'dismissed'); assert.equal((await automatic).applied, 0);
	assert.deepEqual(f.writes, []); assert.equal(f.prompts.length, 1);
});

test('writer registers an owned source after a lost acknowledgement is recovered by exact readback', async () => {
	const f = await fixture(filesFor(1)); f.syncThrows = true;
	const seen = new Set();
	f.observeSource = async (ids, file, destination, content) => {
		assert.equal(destination, file.path); assert.match(content, /#follow/u);
		return () => { for (const key of ids) seen.add(key); };
	};
	assert.equal((await f.run()).applied, 1); assert.deepEqual([...seen], [id(0)]);
});

function eventFixture(overrides = {}) {
	const tasks = new Map([['a', {core:'a'}], ['b', {core:'b'}]]);
	const pins = new Map(), batches = [], runs = [];
	const image = key => {
		const row = tasks.get(key);
		if (!row) return;
		return {core:row.core, native:row.native && JSON.stringify([['Flag', row.native, null]]),
			task:{operonId:key, description:row.core, tags:[], checkbox:row.core,
				primary:{filePath:key,format:'yaml'},fieldValues:{parentTask:row.core}}};
	};
	const events = new AutoAutomationEvents({
		taskIds: () => tasks.keys(), image,
		triggers: (_, ids, day) => rule => ({
			matches: overrides.moveMatches?.(rule, ids, day) ?? new Map([...(ids ?? events.ports.taskIds())]
				.map(key => [key, !['a','b'].includes(events.ports.image(key)?.core)])),
			previous: task => !['a','b'].includes(task.description),
		}),
		pins: () => [...pins].filter(([,p]) => p.pinned).map(([key]) => key), pin: key => pins.get(key) ?? null,
		today: () => asOf.slice(0,10), foreground: () => true,
		settled: () => true, currentPath: key => key, settle: async () => {}, run: take => { runs.push(take); return new Promise(resolve => queueMicrotask(resolve)).then(async () => {
			const { rules } = await take(); if (rules.size) batches.push([...rules].map(([key,ids]) => [key,ids === 'all' ? ids : [...ids]]));
		}); }, error: error => { throw error; }, ...overrides,
	});
	const rule = { id:'r', mode:'auto', active:true, scope:all, target:rootGroup('description','text','hasAnyValue'), actions:[] }, settle = () => new Promise(resolve => setImmediate(resolve));
	return { tasks, pins, batches, runs, events, rule, settle };
}

test('rule changes reach Auto and open Settings through Restore, Undo, deactivation and Copy', async () => {
	await withSettingsFixture({ table: false }, async disk => {
		const storage = disk.createStorage();
		await storage.initialize();
		const { events, tasks, batches, settle } = eventFixture();
		const rules = () => readAutomationRules(storage.getSettings().automationRules).rules;
		const palette = new Map();
		const links = new OperonCommandLinks({
			viewSources: () => ({presets:{table:[], calendar:[], kanban:[], filter:[]}, desktop: false, fileTableIds: new Set(), defaultTableId:null}),
			rules, register: command => { palette.set(command.id, command); return command; }, remove: id => palette.delete(id),
		});
		const stopLinks = storage.subscribeAutomationRules(() => links.refresh());
		const commandLabels = () => links.entries.filter(entry => entry.target.kind === 'automation').map(entry => {
			assert.equal(palette.get(entry.id)?.name, entry.name);
			return entry.name;
		});
		const stopWatching = storage.subscribeAutomationRules(() => events.configure(rules()));
		const { doc, emitWindow, windowListeners } = statusDockDocument();
		const host = doc.body.createDiv();
		const closeList = mountAutomationRules({}, host, storage, {});
		const cards = () => host.querySelectorAll('.operon-filter-set-card');
		const status = card => card.querySelectorAll('.operon-settings-list-card-chip-label').at(-1).textContent;
		const draft = { ...createAutomationRule('Watch queue'), active: true, mode: 'auto' };
		draft.target.children = structuredClone(outsideSerialGroup.children);
		draft.actions = [
			{ ...action('participants', '2'), id: 'act_12345678' },
			{ ...action('participants', '2'), id: 'act_23456789', valueEncoding: 'vault-v1' },
			{ ...action('participants', '"A; B"'), id: 'act_34567890', valueEncoding: 'vault-v1' },
		];
		await storage.saveAutomationRules(undefined, { ...readAutomationRules(undefined), rules: [draft] });
		assert.equal(status(cards()[0]), t('settings', 'automationActive'));
		tasks.set('a', { core: 'first edit' });
		events.reconcile(['a']);
		await settle();
		assert.deepEqual(batches, [[[draft.id, ['a']]]]);

		const imported = { ...createAutomationRule('Restored queue'), active: true, mode: 'auto' };
		imported.actions = [{ ...action('participants', '"A; B"', 'remove'), id: 'act_abcdef12', valueEncoding: 'vault-v1' }];
		const backup = exportOperonSettingsBackupJsonV1({
			settings: { ...storage.getSettings(), automationRules: { ...readAutomationRules(undefined), rules: [imported] } },
			source: { pluginVersion: '4.8.0', obsidianVersion: '1.13.0', dataPackageSchemaVersion: 2 },
			createdAt: '2026-11-20T12:00:00.000Z',
		});
		assert.equal(backup.ok, true);
		const { restorePlan } = preflightOperonSettingsBackupRestoreV1({
			sourceJson: backup.json, targetSnapshot: await storage.captureCommittedSettingsBackupSnapshot(), selectedGroups: ['automations'],
		});
		assert.ok(restorePlan);
		const restored = await storage.applySettingsBackupRestorePlanV1({
			sourceJson: backup.json, restorePlan, acknowledgement: createOperonSettingsBackupApplyAcknowledgementV1(restorePlan),
			appliedAt: '2026-11-20T13:00:00.000Z', refreshedVaultReferenceChecks: restorePlan.vaultReferenceChecks,
		});
		assert.equal(restored.status, 'success');
		const title = () => cards()[0].querySelector('.operon-settings-list-card-title').textContent;
		assert.equal(title(), imported.name);
		assert.deepEqual(commandLabels(), ['Open automation › Restored queue', 'Run automation › Restored queue']);
		assert.ok(!palette.has('automation-run-' + draft.id));
		assert.deepEqual(rules()[0].actions, imported.actions);
		assert.equal(status(cards()[0]), t('settings', 'automationInactive'));
		tasks.set('a', { core: 'while restored rules are inactive' });
		events.reconcile(['a']);
		await settle();
		assert.equal(batches.length, 1);
		const receipt = restored.receipt;
		const undo = await storage.undoSettingsBackupRestoreV1(receipt.recovery.undoTokenId, receipt.receiptId);
		assert.equal(undo.status, 'success');
		assert.equal(title(), draft.name);
		assert.deepEqual(commandLabels(), ['Open automation › Watch queue', 'Run automation › Watch queue']);
		assert.ok(!palette.has('automation-open-' + imported.id));
		assert.deepEqual(rules()[0], draft);
		assert.equal(status(cards()[0]), t('settings', 'automationActive'));
		await settle();
		assert.equal(batches.length, 1, 'Undo only establishes a baseline');
		tasks.set('b', { core: 'after Undo' });
		events.reconcile(['b']);
		await settle();
		assert.deepEqual(batches[1], [[draft.id, ['b']]]);

		assert.equal(await deactivateAutomationRules(storage, [draft]), true);
		assert.equal(status(cards()[0]), t('settings', 'automationInactive'));
		tasks.set('a', { core: 'after deactivation' });
		events.reconcile(['a']);
		await settle();
		assert.equal(batches.length, 2);

		const copyLabel = t('table', 'duplicatePreset') + ' · ' + draft.name;
		const copy = cards()[0].querySelectorAll('.operon-settings-list-card-action')
			.find(button => button.querySelector(':scope > [data-operon-accessible-label="true"]').textContent === copyLabel);
		assert.ok(copy, 'the inactive card still offers Copy');
		const copied = new Promise(resolve => {
			const unsubscribe = storage.subscribeAutomationRules(() => { unsubscribe(); resolve(); });
		});
		copy.click();
		await copied;
		const [original, duplicate] = rules();
		assert.equal(original.id, draft.id);
		assert.notEqual(duplicate.id, original.id);
		assert.equal(duplicate.active, false);
		assert.deepEqual(duplicate.target.children, original.target.children);
		assert.deepEqual(duplicate.actions, original.actions);
		assert.equal(cards().length, 2);
		emitWindow('pagehide', {});
		assert.equal(windowListeners.get('pagehide').size, 0);
		await storage.saveAutomationRules(storage.getSettings().automationRules, readAutomationRules(undefined));
		assert.equal(cards().length, 2, 'closing the window removes the subscription even if the host skips cleanup');
		assert.deepEqual(commandLabels(), []);
		stopLinks();
		closeList();
		stopWatching();
		events.dispose();
	});
});

test('startup, activation and a full rebuild are silent; real indexed changes coalesce per task', async () => {
	const { tasks, batches, events, rule, settle } = eventFixture();
	events.configure([]); tasks.set('c',{core:'created'}); events.reconcile(['c']);
	events.configure([rule]); tasks.set('admitted',{core:'from previously excluded folder'}); events.rebase();
	events.reconcile(['a','b','c','admitted']); await settle(); assert.deepEqual(batches, []);
	tasks.set('a',{core:'typed in Markdown'}); events.reconcile(['a','b']); events.reconcile(['a']);
	tasks.set('d',{core:'new'}); events.reconcile(['d']); tasks.delete('d'); events.reconcile(['d']);
	tasks.set('e',{core:'new'}); events.reconcile(['e'], false, 'e', [{before:null, after:events.ports.image('e').task}]); await settle();
	assert.deepEqual(batches, [[['r',['a','e']]]]);
});

test('own delayed index/pin/parent writes coalesce, while a newer edit to the same task runs', async () => {
	const { tasks, pins, batches, events, rule, settle } = eventFixture({
		moveMatches: (current, ids) => new Map([...(ids ?? ['a','b'])].map(key => [key, current.id === 'unpin'
			? !pins.get(key)?.pinned : tasks.get(key)?.core !== key])),
	});
	events.configure([rule, {...rule, id:'unpin', target:{...rootGroup('pinned','pinned','isPinned'), logic:'none'}}]);
	const since = events.beginSource();
	for (const key of ['a','b']) {
		const after = {core:'automatic '+key}; events.ownSource(key, after, since);
		tasks.set(key, after); events.reconcile([key]);
	}
	events.ownPin('a', true, 'auto'); pins.set('a', {pinned:true,updatedAt:'auto'}); events.pinsChanged();
	tasks.set('b',{core:'a genuine concurrent edit'}); events.reconcile(['b']);
	await settle(); assert.deepEqual(batches, [[['r',['b']]]]);
	events.reconcile(['a','b']); events.pinsChanged(); await settle(); assert.equal(batches.length,1);
	pins.set('a',{pinned:false,updatedAt:'user'}); events.pinsChanged(); await settle();
	assert.deepEqual(batches[1], [['unpin',['a']]]);
});

test('rule edits, disabling and unloading discard stale queued observations', async () => {
	const { tasks, batches, events, rule, settle } = eventFixture();
	events.configure([rule]); tasks.set('a',{core:'updated'}); events.reconcile(['a']);
	events.configure([{...rule,name:'edited'}]); await settle(); assert.deepEqual(batches, []);
	tasks.set('b',{core:'edited'}); events.reconcile(['b']); events.configure([]); events.configure([rule]); await settle();
	assert.deepEqual(batches, []);
	tasks.set('a',{core:'last'}); events.reconcile(['a']); events.dispose(); await settle(); assert.deepEqual(batches, []);
});

test('activation ignores already queued edits but preserves new edits while the index settles', async () => {
	const waiting = Promise.withResolvers();
	const {tasks,batches,events,rule,settle} = eventFixture({settled:()=>false,settle:()=>waiting.promise});
	events.configure([rule]);
	tasks.set('a',{core:'old edit indexed after activation'}); events.reconcile(['a']);
	events.fileChanged('b'); tasks.set('b',{core:'new edit'}); events.reconcile(['b']);
	waiting.resolve(); await settle(); assert.deepEqual(batches, [[['r',['b']]]]);
});

test('closing an invalidated multi-rule modal rechecks the surviving Auto rule', async () => {
	const f = await fixture(filesFor(2)); const a = asAuto(f.rule), b = asAuto(a,'second');
	f.config.rules = [a,b]; f.confirm = () => {
		if (f.prompts.length === 1) { b.active = false; return 'replan'; }
		return 'apply';
	};
	const result = await f.auto(new Map([[a.id,new Set([id(0), id(1)])],[b.id,new Set([id(0), id(1)])]]));
	assert.equal(result.applied,2);
	assert.deepEqual(f.prompts.map(([,rules]) => rules.map(rule => rule.id)), [[a.id,b.id],[a.id]]);
});

test('real rescans distinguish a sibling Sync edit from the automation write to the same Markdown file', async () => {
	const file = new TFile('Source.md'); file.stat = {mtime:1,ctime:1,size:1};
	const app = {vault:{getAbstractFileByPath:()=>file,read:async()=>content}, metadataCache:{getFileCache:()=>({})}};
	let content = inline(id(0),' {{Team:: Alpha}}') + inline(id(1),' {{Team:: Alpha}}');
	const native = getNativePropertyIndex(app); native.configure(DEFAULT_SETTINGS); native.setTypes({team:'text'});
	const index = new OperonIndexer(app,{getSettings:()=>DEFAULT_SETTINGS});
	try {
		await index.reindexFilePath(file.path);
		const {events,rule,batches,settle} = eventFixture({
			taskIds:()=>index.getAllTasks().map(task=>task.operonId),
			image:key=>{const task=index.getTask(key); return task && automationTaskImage(task,native);},
			settle:()=>index.awaitRamSettlement(),
			moveMatches:()=>new Map(index.getAllTasks().map(task => [task.operonId, automationTaskImage(task,native).native?.includes('Gamma')])),
		});
		rule.target = rootGroup('file.property:team','text','is','Gamma');
		events.configure([rule]);
		const off = index.subscribeIndexReconciliation(event => events.reconcile(event.affectedOperonIds));
		const since = events.beginSource(); const after = content.replace('Alpha','Beta');
		const projected = await index.projectAutomationSource(file,after);
		for (const task of projected.tasks) if (task.operonId === id(0)) events.ownSource(task.operonId,automationTaskImage(task,projected.native),since);
		projected.native.dispose();
		content = after.replace('Alpha','Gamma'); file.stat.mtime++;
		await index.reindexFilePath(file.path); await settle(); off();
		assert.deepEqual(batches, [[['r',[id(1)]]]]);
	} finally {index.destroy();}
});

test('native properties are isolated per inline task; startup hydration of a file task retains real stored dates', () => {
	const file = new TFile('Tasks.md'); file.stat = {mtime:1,size:1,ctime:1};
	const frontmatter = {operonId:id(1),datetimeModified:'2026-01-01T12:00:00'};
	const app = {vault:{getAbstractFileByPath: () => file},metadataCache:{getFileCache: () => ({frontmatter})}};
	const native = new NativePropertyIndex(app); native.configure(DEFAULT_SETTINGS); native.setTypes({team:'text'});
	const a = {operonId:id(0),fieldValues:{},tags:[],description:'a',checkbox:'open',primary:{format:'inline',filePath:file.path,lineNumber:0}};
	const b = {...a,operonId:id(1),description:'b',primary:{...a.primary,lineNumber:1}};
	const yaml = {...a,operonId:id(1),primary:{...a.primary,format:'yaml'}};
	const fields = (task, team) => ({operonId:task.operonId,lineNumber:task.primary.lineNumber,fields:
		[['operonId',task.operonId],['Team',team]].map(([key,value])=>({sourceKey:key,key,value,rawValue:value}))});
	const raw = {frontmatter,order:Object.keys(frontmatter),inline:[fields(a,'X'),fields(b,'Y')]};
	native.restore(file.path, native.persistSource(raw), '1:1');
	const before = automationTaskImage(yaml,native);
	native.accept(file.path,raw,false);
	assert.deepEqual(automationTaskImage(yaml,native), before);
	const imageA = automationTaskImage(a,native), imageB = automationTaskImage(b,native);
	native.accept(file.path,{...raw,frontmatter:{...frontmatter,datetimeModified:'2026-02-02T12:00:00'},inline:[fields(a,'Z'),fields(b,'Y')]},false);
	assert.notEqual(automationTaskImage(a,native).native,imageA.native); assert.deepEqual(automationTaskImage(b,native),imageB);
	assert.notEqual(automationTaskImage(yaml,native).dates,before.dates);
});

const dueToday = rootGroup('dateDue','date','isToday');
const calendarRule = (rule, overrides = {}) => asAuto(rule, 'daily', {target:dueToday, ...overrides});
const dueFiles = (...days) => Object.fromEntries(days.map((day, i) => [id(i)+'.md',inline(id(i),' {{dateDue:: '+day+'}}')]));

function watchCalendar(f) {
	let visible = true, current;
	const results = [];
	const { events } = eventFixture({
		configDir: f.app.vault.configDir,
		triggers: (rules, ids, day, restore=[]) => prepareAutomationTriggers({
			tasks: ids ? [...ids].map(key => f.tasks.get(key)).filter(Boolean) : [...f.tasks.values(), ...restore],
			asOf: day, settings: DEFAULT_SETTINGS, unavailableIds: new Set(), native: f.native,
			conditionFields: new Map([['tags','tags'], ['status','text'], ['dateDue','date'], ['blockedBy','list'],
				['taskType','text'], ['taskIcon','text'], ['checkbox','checkbox'], ['description','text'], ['pinned','pinned']]),
			pins: new Set(f.pins.getPinnedIds()), getRepeatSkipDates: () => [],
		}),
		sourceCurrent: path => !f.staleIndex || path !== (f.stalePath ?? 'Task.md'),
		today: () => f.now.slice(0,10), foreground: () => visible, currentPath: key => f.tasks.get(key)?.primary.filePath,
		moveMatches: (rule, ids, day, restore=[]) => fileTaskMoveMatches({
			tasks: [...f.tasks.values(),...restore], asOf: day, settings: DEFAULT_SETTINGS, unavailableIds: new Set(),
			conditionFields: new Map([['tags','tags'], ['status','text'], ['dateDue','date'], ['blockedBy','list']]),
			pins: new Set(f.pins.getPinnedIds()), getRepeatSkipDates: () => [],
		}, rule, ids),
		pins: () => f.pins.getPinnedIds(), pin: key => f.pins.getCanonicalEntry(key),
		taskIds: () => f.tasks.keys(), image: key => {
			const task = f.tasks.get(key); return task && {core:JSON.stringify(task), task:structuredClone(task)};
		},
		run: take => { current = f.runBatch(take).then(result => { results.push(result); }); return current; },
	});
	f.events = events; events.configure(f.config.rules);
	return { events, results, visible: value => { visible=value; events.wake(); },
		idle: async () => {
			let observed;
			do { observed=current; await observed; await new Promise(resolve=>setImmediate(resolve)); } while (observed !== current);
		} };
}

test('only creation, activation and changes to the effective Auto rule request an initial run', () => {
	const ctx = { settings: () => ({ ...DEFAULT_SETTINGS, ...typedMembers }), nativeType: () => 'list' };
	const rule = { ...createAutomationRule('Review'), active: true, mode: 'auto',
		scope: rootGroup('tags', 'tags', 'anyContains', 'project'), actions: [action('tags', ['review', 'next'])] };
	const changed = (previous, next) => shouldRunSavedRule(previous, next, ctx);
	assert.ok(changed(undefined, rule));
	for (const off of [{ ...rule, active: false }, { ...rule, mode: 'manual' }]) {
		assert.ok(changed(off, rule));
		assert.equal(changed(rule, off), false);
		assert.equal(changed(undefined, off), false);
	}
	const equivalent = structuredClone(rule);
	equivalent.name = 'Renamed';
	equivalent.scope.id = 'new-root';
	equivalent.scope.children[0].id = 'new-condition';
	equivalent.actions = ['review', 'next'].map((tag, i) => ({ ...action('tags', [tag]), id: 'new-' + i }));
	assert.equal(changed(rule, rule), false);
	assert.equal(changed(rule, equivalent), false);
	for (const key of ['scope', 'target']) assert.ok(changed(rule, { ...rule, [key]: rootGroup('tags', 'tags', 'anyContains', 'updated') }));
	assert.ok(changed(rule, { ...equivalent, actions: [action('tags', 'new')] }));
	assert.ok(changed(rule, { ...rule, actions: [action('tags', ['review', 'next'], 'remove')] }));
	const set = (value, encoded) => ({ ...rule, actions: [{ ...action('participants', value), ...(encoded && { valueEncoding: 'vault-v1' }) }] });
	assert.ok(changed(set('2'), set('2', true)), 'numeric member differs from legacy text');
	assert.equal(changed(set('2'), set('"2"', true)), false);
	const native = action('file.property:members', '2; "A; B"');
	const before = { ...rule, actions: [native] };
	assert.equal(changed(before, { ...rule, actions: expandListAction(native, ctx, new Set([native.id])) }), false);
});

test('a saved Auto rule evaluates every current target under its existing confirmation policy', async t => {
	for (const choice of ['apply', 'deactivate']) await t.test(choice, async () => {
		const f = await fixture(filesFor(2), { rule: { mode: 'auto' } });
		f.now = asOf;
		f.config.rules.push(asAuto(f.rule, 'other', { actions: [action('tags', 'unrelated')] }));
		const watcher = watchCalendar(f);
		f.confirm = () => choice;
		try {
			watcher.events.requestSavedRule(f.rule);
			await watcher.idle();
			assert.equal(f.prompts.length, 1);
			assert.deepEqual(f.prompts[0][1].map(rule => rule.id), [ruleId]);
			assert.equal(f.prompts[0][0].changedTaskCount, 2);
			assert.equal(f.writes.length, choice === 'apply' ? 2 : 0);
			assert.deepEqual(f.config.rules.map(rule => rule.active), [choice === 'apply', true]);
		} finally { watcher.events.dispose(); }
	});
});

test('Run followed by Save evaluates fresh task state and only asks for outstanding changes', async t => {
	for (const newMatch of [false, true]) await t.test(newMatch ? 'another target now matches' : 'all changes applied', async () => {
		const f = await fixture(filesFor(2), { rule: { active: false, mode: 'auto',
			target: rootGroup('tags', 'tags', 'anyContains', 'queue') } });
		f.now = asOf;
		const addQueue = async n => {
			await f.editFile(id(n) + '.md', inline(id(n), ' #queue'));
			await f.reindexInline(id(n));
		};
		await addQueue(0);
		assert.equal((await f.run(structuredClone(f.rule))).applied, 1);
		await f.reindexInline(id(0));
		if (newMatch) await addQueue(1);
		f.rule.active = true;
		const watcher = watchCalendar(f);
		try {
			watcher.events.requestSavedRule(f.rule);
			await watcher.idle();
			assert.equal(watcher.results.at(-1).plan.changedTaskCount, Number(newMatch));
			assert.deepEqual(f.writes, (newMatch ? [0, 1] : [0]).map(n => id(n) + '.md'));
			assert.equal(f.prompts.length, newMatch ? 2 : 1);
		} finally { watcher.events.dispose(); }
	});
});

test('saved rule requests coalesce and cannot survive deactivation, replacement or deletion', async () => {
	const { events, rule, batches, settle } = eventFixture();
	try {
		for (const replacements of [[], [{ ...rule, active: false }], [{ ...rule, name: 'different version' }]]) {
			events.configure([rule]);
			events.requestSavedRule(rule);
			events.configure(replacements);
			events.requestSavedRule(rule);
			await settle();
			assert.deepEqual(batches, []);
		}
		events.configure([rule]);
		events.requestSavedRule(rule);
		events.requestSavedRule(rule);
		await settle();
		assert.deepEqual(batches, [[[rule.id, 'all']]]);
	} finally { events.dispose(); }
});

const carRule = { mode: 'auto', target: rootGroup('taskIcon', 'text', 'endsWith', 'car'),
	actions: [action('tags', 'formula1'), action('dateScheduled', '2026-11-21')] };
async function pendingCarRule(settlesDuringPlan) {
	const f = await fixture({ 'Task.md': inline(id(0)) }, { rule: carRule });
	f.now = asOf;
	const watcher = watchCalendar(f);
	await f.editFile('Task.md', inline(id(0), ' {{taskIcon:: car}}'));
	await f.reindexInline(id(0));
	if (settlesDuringPlan) {
		f.known = false;
		f.planReady = () => {
			queueMicrotask(() => { f.known = true; });
			return f.known;
		};
	} else f.staleIndex = true;
	watcher.events.reconcile([id(0)]);
	await watcher.idle();
	assert.deepEqual(watcher.results.map(result => result.status), ['deferred']);
	assert.equal(f.prompts.length, 0);
	assert.deepEqual(f.writes, []);
	return { f, watcher };
}

for (const outcome of ['ready', 'settled during planning', 'icon removed', 'inactive', 'deleted', 'edited', 'dismissed', 'expired']) {
	test('Auto retains one car icon trigger during index lag: ' + outcome, async t => {
		t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date(asOf) });
		t.mock.method(globalThis.activeWindow, 'setTimeout', globalThis.setTimeout);
		t.mock.method(globalThis.activeWindow, 'clearTimeout', globalThis.clearTimeout);
		const { f, watcher } = await pendingCarRule(outcome === 'settled during planning');
		t.after(() => watcher.events.dispose());
		if (outcome === 'icon removed') {
			await f.editFile('Task.md', inline(id(0)));
			await f.reindexInline(id(0));
		}
		if (outcome === 'inactive' || outcome === 'deleted' || outcome === 'edited') {
			if (outcome === 'inactive') f.rule.active = false;
			if (outcome === 'deleted') f.config.rules = [];
			if (outcome === 'edited') f.rule.name = 'Edited rule';
			watcher.events.configure(f.config.rules);
		}
		f.confirm = () => {
			assert.deepEqual(f.writes, []);
			return outcome === 'dismissed' ? 'dismiss' : 'apply';
		};
		f.staleIndex = outcome === 'expired';
		watcher.events.reconcile([id(0)]);
		watcher.events.reconcile([id(0)]);
		t.mock.timers.tick(outcome === 'expired' ? 5001 : 400);
		await watcher.idle();
		const run = watcher.results.at(-1);
		if (outcome === 'ready' || outcome === 'settled during planning') {
			assert.equal(run.applied, 1);
			assert.equal(f.prompts.length, 1);
			assert.deepEqual(f.writes, ['Task.md']);
			const note = await f.read('Task.md');
			assert.match(note, /#formula1/u);
			assert.match(note, /dateScheduled:: 2026-11-21/u);
		} else {
			assert.deepEqual(f.writes, []);
			assert.equal(f.prompts.length, outcome === 'dismissed' ? 1 : 0);
			if (outcome === 'expired') {
				assert.equal(run.status, 'deferred');
			}
		}
		const count = watcher.results.length;
		t.mock.timers.tick(10000);
		await watcher.idle();
		assert.equal(watcher.results.length, count);
	});
}

for (const scenario of ['unchanged', 'empty source', 'full', 'early', 'during registration', 'same trigger', 'edited', 'inactive', 'deleted', 'disposed', 'still stale', 'conflict']) {
	test('Auto after the retry window: ' + scenario, async t => {
		t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date(asOf) });
		t.mock.method(globalThis.activeWindow, 'setTimeout', globalThis.setTimeout);
		t.mock.method(globalThis.activeWindow, 'clearTimeout', globalThis.clearTimeout);
		const { f, watcher } = await pendingCarRule(false);
		const { events, results, idle } = watcher;
		t.after(() => events.dispose());
		if (scenario === 'during registration') f.onPrepare = () => {
			f.staleIndex = false;
			events.reconcile([id(0)]);
		};
		t.mock.timers.tick(5001);
		await idle();
		if (scenario !== 'during registration') {
			assert.deepEqual(f.writes, []);
			assert.equal(results.length, 2);
			events.reconcile([id(1)]);
			await idle();
			assert.equal(results.length, 2);
		}
		t.mock.timers.tick(2999);
		if (scenario === 'inactive') f.rule.active = false;
		if (scenario === 'deleted') f.config.rules = [];
		if (scenario === 'edited') f.rule.name = 'Edited';
		if (scenario === 'disposed') events.dispose();
		if (scenario === 'conflict') f.dirty = 'Task.md';
		events.configure(f.config.rules);
		if (scenario === 'same trigger') f.tasks.get(id(0)).description += '!';
		let release;
		if (scenario === 'early') {
			const barrier = new Promise(resolve => { release = resolve; });
			events.ports.settled = () => !release;
			events.ports.settle = () => barrier;
		}
		f.staleIndex = scenario === 'still stale';
		if (scenario === 'unchanged') {
			events.reconcile([id(1)]);
			await idle();
			assert.equal(results.length, 2, 'an unrelated source must not consume the wait');
		}
		if (scenario === 'full') events.rebase();
		else if (scenario === 'empty source') events.reconcile([], false, ['Task.md']);
		else {
			events.reconcile([id(0)]);
			events.reconcile([id(0)]);
		}
		if (release) {
			await idle();
			assert.equal(results.length, 2);
			release();
			release = undefined;
		}
		await idle();
		const expected = ['unchanged', 'empty source', 'full', 'early', 'during registration', 'same trigger'].includes(scenario);
		assert.deepEqual(f.writes, expected ? ['Task.md'] : []);
		assert.equal(f.prompts.length, expected ? 1 : 0);
		assert.equal(results.length, expected || scenario === 'conflict' ? 3 : 2);
		f.staleIndex = false;
		f.dirty = undefined;
		if (scenario !== 'still stale') events.reconcile([id(0)]);
		t.mock.timers.tick(120000);
		await idle();
		assert.equal(results.length, expected || scenario === 'conflict' ? 3 : 2);
	});
}

test('A late Auto wait neither requeues itself nor consumes a different rule’s pending retry', async t => {
	t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date(asOf) });
	t.mock.method(globalThis.activeWindow, 'setTimeout', globalThis.setTimeout);
	t.mock.method(globalThis.activeWindow, 'clearTimeout', globalThis.clearTimeout);
	const calls = [], current = new Set();
	const { events, rule, settle } = eventFixture({
		sourceCurrent: path => current.has(path),
		run: async take => {
			const batch = await take();
			const names = [...batch.rules.keys()];
			calls.push(names);
			if (batch.recheck) {
				assert.equal(events.deferIndexRetry(batch, false, () => new Set(['a'])), false);
			} else if (!current.has(names[0])) {
				assert.equal(events.deferIndexRetry(batch, false, () => new Set(names)), true);
			}
		},
	});
	const a = { ...rule, id: 'a' }, b = { ...rule, id: 'b' };
	t.after(() => events.dispose());
	events.configure([a, b]);
	events.requestSavedRule(a);
	await settle();
	t.mock.timers.tick(5000);
	await settle();
	events.requestSavedRule(b);
	await settle();
	current.add('a');
	events.reconcile(['a']);
	await settle();
	assert.deepEqual(calls, [['a'], ['a'], ['b'], ['a']]);
	current.add('b');
	t.mock.timers.tick(350);
	await settle();
	events.reconcile(['a', 'b']);
	t.mock.timers.tick(60000);
	await settle();
	assert.deepEqual(calls, [['a'], ['a'], ['b'], ['a'], ['b']]);
});

for (const invalidated of [true, false]) test('Auto retries only its original entrant, never a previously matching peer: ' + invalidated, async t => {
	t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date(asOf) });
	t.mock.method(globalThis.activeWindow, 'setTimeout', globalThis.setTimeout);
	t.mock.method(globalThis.activeWindow, 'clearTimeout', globalThis.clearTimeout);
	const car = ' {{taskIcon:: car}}';
	const f = await fixture({ 'Task.md': inline(id(0)), 'Two.md': inline(id(1), car), 'Three.md': inline(id(2), car) }, { rule: carRule });
	f.now = asOf;
	const watcher = watchCalendar(f);
	t.after(() => watcher.events.dispose());
	await f.editFile('Task.md', inline(id(0), car));
	await f.reindexInline(id(0));
	f.staleIndex = true;
	f.stalePath = 'Task.md';
	watcher.events.reconcile([id(0)]);
	await watcher.idle();
	t.mock.timers.tick(5000);
	await watcher.idle();
	assert.equal(watcher.results.length, 2);
	assert.deepEqual(f.writes, []);
	t.mock.timers.tick(3000);
	if (invalidated) {
		await f.editFile('Task.md', inline(id(0)));
		await f.reindexInline(id(0));
	}
	f.staleIndex = false;
	watcher.events.reconcile([id(0)]);
	await watcher.idle();
	assert.equal(watcher.results.length, 3);
	assert.equal(f.prompts.length, invalidated ? 0 : 1);
	assert.deepEqual(f.writes.toSorted(), invalidated ? [] : ['Task.md']);
});

test('local-day eligibility comes from filter operators on nested scope or target fields', () => {
	for (const [field,type,operator,wanted] of [
		['dateDue','date','afterToday',true],['custom','datetime','exactlyDaysAgo',true],
		['file.property:Trip','date','nextWeek',true],['happensOn','date','lastMonth',true],
		['trackedOn','date','inLastDays',true],['trackedOn','date','between',false],
		['dateDue','date','dateIs',false],['dateDue','date','dayOfWeekIs',false],
		['dateDue','date','weekIs',false],['dateDue','date','weekNot',false],['dateDue','date','monthIs',false],['file.property:Trip','date','propPresent',false],
		['description','text','isToday',false],['custom','date','inLastDays',false],
	]) assert.equal(filterUsesLocalDay({...all, logic:'none', children:[{...all,logic:'any',children:[rootGroup(field,type,operator,'3')]}]}),wanted,operator);
});

test('startup and wake use only the current day; settings observation alone does not trigger newly activated rules', async () => {
	let day = '2026-12-31';
	const f = eventFixture({today:()=>day, moveMatches:()=>new Map([['a', day === '2027-01-04']])});
	const initial = calendarRule(f.rule);
	f.events.configure([initial, {...initial,id:'manual',mode:'manual'}, {...initial,id:'scope-only',scope:dueToday,target:all},
		{...initial,id:'inactive',active:false}]);
	f.events.wake(); f.events.wake(); await f.settle(); assert.deepEqual(f.batches,[[['daily','all']]]);
	const later = {...initial,id:'added'}; f.events.configure([initial,later]); f.events.wake();
	await f.settle(); assert.equal(f.batches.length,1);
	day='2027-01-04'; f.events.wake(); f.events.wake(); await f.settle();
	assert.deepEqual(f.batches[1],[['daily',['a']],['added',['a']]]); assert.equal(f.batches.length,2);
	f.events.dispose(); day='2027-01-05'; f.events.wake(); await f.settle(); assert.equal(f.batches.length,2);
});

test('date and task events share one graph, one confirmation and one write per affected task', async () => {
	const f=await fixture(dueFiles('2026-12-31','2026-12-31','2027-01-01')); f.now='2026-12-31T10:00:00';
	const everyday=calendarRule(f.rule), edited=asAuto(f.rule,'on-edit',{target:rootGroup('pinned','pinned','isPinned'),actions:[action('priority','High')]});
	f.config.rules=[everyday,edited]; const watched=watchCalendar(f);
	await f.pins.pin(id(2)); watched.events.wake(); watched.events.pinsChanged();
	await watched.idle();
	assert.equal(f.prompts.length,1); assert.equal(f.prompts[0][0].changedTaskCount,3);
	assert.deepEqual(f.prompts[0][0].rules.map(r=>[r.ruleId,r.changed]),[['daily',2],['on-edit',1]]);
	assert.equal(f.writes.length,3); assert.match(await f.read(id(0)+'.md'),/#follow/u);
	assert.doesNotMatch(await f.read(id(2)+'.md'),/#follow/u);
});

test('an opening that needs approval releases the queue in the background and recomputes on return', async () => {
	const f=await fixture(dueFiles('2026-12-31','2027-01-01','2027-01-01')); f.now='2026-12-31T23:50:00';
	f.config.rules=[f.rule,calendarRule(f.rule)]; const watched=watchCalendar(f); watched.visible(false); await watched.idle();
	assert.equal(watched.results.at(-1).status,'deferred'); assert.equal(f.prompts.length,0);
	f.confirm=()=> 'dismiss'; assert.equal((await f.run()).status,'dismissed');
	assert.equal(f.prompts.length,1);
	f.now='2027-01-01T08:00:00'; watched.visible(true); await watched.idle();
	assert.equal(f.prompts.length,2); assert.equal(f.prompts[1][0].changedTaskCount,2);
	watched.visible(false); watched.visible(true); await watched.idle(); assert.equal(f.prompts.length,2);
	assert.deepEqual(f.writes,[]); watched.events.dispose();
	const reopened=watchCalendar(f); reopened.events.wake(); await reopened.idle();
	assert.equal(f.prompts.length,3); assert.equal(f.prompts[2][0].changedTaskCount,2);
});

test('background work below the threshold applies and a later day preserves the previous label', async () => {
	const f=await fixture(dueFiles('2027-01-31'),{policy:5}); f.now='2027-01-31T18:00:00';
	f.config.rules=[calendarRule(f.rule)]; const watched=watchCalendar(f); watched.visible(false); await watched.idle();
	assert.equal(f.prompts.length,0); assert.equal(f.writes.length,1);
	await f.reindexInline(id(0)); f.now='2027-02-01T00:00:00'; watched.events.wake(); await watched.idle();
	assert.match(await f.read(id(0)+'.md'),/#follow/u); assert.equal(f.writes.length,1);
	const remove=calendarRule(f.rule,{id:'remove-old',target:rootGroup('dateDue','date','exactlyDaysAgo','2'),actions:[action('tags','follow','remove')]});
	f.config.rules.push(remove); watched.events.configure(f.config.rules); await watched.idle(); assert.equal(f.writes.length,1);
	f.now='2027-02-02T00:00:00'; watched.events.wake(); await watched.idle();
	assert.doesNotMatch(await f.read(id(0)+'.md'),/#follow/u); assert.equal(f.writes.length,2);
});

test('midnight during an approval rechecks current targets even when their count is unchanged', async () => {
	const f=await fixture(dueFiles('2026-12-31','2027-01-01')); f.now='2026-12-31T23:59:58';
	f.config.rules=[calendarRule(f.rule)]; const watched=watchCalendar(f);
	f.confirm=()=>{if(f.prompts.length===1){ f.now='2027-01-01T00:00:01'; } return 'apply';};
	watched.events.wake(); await watched.idle(); assert.equal(f.prompts.length,2);
	assert.deepEqual(f.prompts.map(([p])=>p.changedTaskCount),[1,1]); assert.deepEqual(f.writes,[id(1)+'.md']);
});

test('deactivating or unloading discards a deferred approval without replaying it', async () => {
	for(const stop of ['disable','unload']){
		const f=await fixture(dueFiles('2027-01-01')); f.now='2027-01-01T02:00:00';
		const rule=calendarRule(f.rule); f.config.rules=[rule]; const watched=watchCalendar(f);
		watched.visible(false); await watched.idle(); assert.equal(watched.results.at(-1).status,'deferred');
		if(stop==='disable'){rule.active=false;watched.events.configure(f.config.rules);} else watched.events.dispose();
		watched.visible(true); await watched.idle(); assert.equal(f.prompts.length,0); assert.equal(f.writes.length,0);
	}
});

test('a task edit and a date change during approval resolve opposing actions together', async () => {
	const f = await fixture(dueFiles('2026-12-31','2027-01-01'));
	f.now = '2026-12-31T23:59:58';
	const daily = calendarRule(f.rule);
	const opposite = asAuto(f.rule,'remove-on-edit',{target:rootGroup('pinned','pinned','isPinned'), actions:[action('tags','follow','remove')]});
	f.config.rules = [daily, opposite];
	const watched = watchCalendar(f);
	f.confirm = async () => {
		f.now = '2027-01-01T00:00:01';
		await f.pins.pin(id(1));
		watched.events.pinsChanged();
		return 'apply';
	};
	watched.events.wake();
	await watched.idle();
	assert.equal(f.prompts.length,1);
	assert.deepEqual(f.writes,[]);
	assert.ok(watched.results.some(result => result.plan?.issues.some(issue => issue.reason === 'conflict')));
});

test('a visible calendar approval that loses focus requires confirmation again on return', async () => {
	const f = await fixture(dueFiles('2027-01-01'));
	f.now = '2027-01-01T01:00:00';
	f.config.rules = [calendarRule(f.rule)];
	const watched = watchCalendar(f);
	f.confirm = () => { watched.visible(false); return 'background'; };
	watched.events.wake();
	await watched.idle();
	assert.equal(watched.results.at(-1).status,'deferred');
	f.config.confirmation = 'none';
	f.confirm = () => 'apply';
	watched.visible(true); await watched.idle();
	assert.equal(f.prompts.length,2);
	assert.deepEqual(f.writes,[id(0)+'.md']);
});

test('one workspace clock follows local midnight, both DST transitions and popout wake after sleep', async t => {
	const originalZone = process.env.TZ;
	process.env.TZ = 'America/New_York';
	t.after(() => { if (originalZone === undefined) delete process.env.TZ; else process.env.TZ = originalZone; });
	t.mock.timers.enable({apis:['Date'], now: Date.parse('2027-03-14T04:59:00Z')});
	const setTime = iso => t.mock.timers.setTime(Date.parse(iso));
	const makeWindow = () => {
		const win = new EventTarget();
		win.document = new EventTarget();
		win.document.defaultView = win;
		return win;
	};
	const primary = makeWindow(), popout = makeWindow();
	const listeners = new Map(), cleanup = [];
	const app = { workspace: {
		containerEl: {ownerDocument:primary.document},
		on: (kind, fn) => { listeners.set(kind,fn); return kind; },
	} };
	const owner = { register: fn => cleanup.push(fn), registerEvent: key => cleanup.push(() => listeners.delete(key)) };
	let tick, timers = 0, wakeCount = 0;
	primary.setInterval = (fn, delay) => { assert.equal(delay,30_000); timers++; tick = fn; return 17; };
	primary.clearInterval = token => { assert.equal(token,17); timers--; };
	const f = eventFixture({today:localToday});
	f.events.configure([calendarRule(f.rule)]);
	registerWorkspaceDayRefresh(owner, app, () => { wakeCount++; f.events.wake(); });
	await f.settle();
	assert.equal(timers,1); assert.equal(f.runs.length,1);
	setTime('2027-03-14T05:00:01Z'); tick(); await f.settle();
	assert.equal(f.runs.length,2);
	setTime('2027-03-14T06:59:59Z'); tick();
	setTime('2027-03-14T07:00:01Z'); tick();
	listeners.get('window-open')(null,popout); await f.settle();
	assert.equal(f.runs.length,2);
	setTime('2027-11-07T05:59:59Z'); popout.dispatchEvent(new Event('pageshow'));
	tick(); await f.settle(); assert.equal(f.runs.length,3);
	setTime('2027-11-07T06:00:01Z'); popout.document.dispatchEvent(new Event('visibilitychange'));
	await f.settle(); assert.equal(f.runs.length,3);
	setTime('2028-01-01T10:00:00Z'); primary.dispatchEvent(new Event('focus'));
	popout.dispatchEvent(new Event('focus')); tick(); await f.settle(); assert.equal(f.runs.length,4);
	listeners.get('window-close')(null,popout); const afterClose = wakeCount;
	popout.dispatchEvent(new Event('focus')); assert.equal(wakeCount,afterClose);
	cleanup.reverse().forEach(fn=>fn()); f.events.dispose();
	primary.document.dispatchEvent(new Event('visibilitychange')); assert.equal(wakeCount,afterClose);
	assert.equal(timers,0); assert.equal(listeners.size,0);
});

test('relative and fixed actions round trip through saved settings and keep separate meanings', async () => {
	await withSettingsFixture({table: false}, async disk => {
		const storage = disk.createStorage();
		await storage.initialize();
		const rule = createAutomationRule('Relative dates');
		rule.actions = [
			{ ...action('dateDue', 'days:1'), valueEncoding: 'relative-day-v1' },
			action('dateScheduled', '2026-12-31'),
		];
		const config = {...readAutomationRules(undefined), rules:[rule]};
		await storage.saveAutomationRules(undefined, config);
		assert.deepEqual(readAutomationRules(disk.package().automation.ruleSettings), config);
		const restored = disk.createStorage();
		await restored.initialize();
		assert.deepEqual(restored.getSettings().automationRules, config);
	});
});

test('manual and automatic approvals across midnight write the original relative day', async () => {
	for (const mode of ['manual', 'auto']) {
		const f = await fixture(filesFor(2), {rule: {mode, actions: [{...action('dateDue','days:1'), valueEncoding:'relative-day-v1'}]}});
		f.now = '2026-12-31T23:59:59';
		f.confirm = () => { f.now = '2027-01-01T00:00:01'; return 'apply'; };
		const result = mode === 'manual' ? await f.run({savedRuleId:f.rule.id}) : await f.auto(new Map([[f.rule.id, 'all']]));
		assert.equal(result.applied, 2);
		for (const [plan] of f.prompts) {
			assert.deepEqual(plan.changes.filter(change => change.field === 'dateDue').map(change => change.after), ['2027-01-01','2027-01-01']);
		}
		for (const name of f.writes) assert.match(await f.read(name), /2027-01-01/u);
	}
});

test('relative Actions do not register midnight triggers and their saved identity is independent of today', async () => {
	const relative = {...action('dateDue','days:0'), valueEncoding:'relative-day-v1'};
	const f = await fixture(filesFor(1), {rule: {mode:'auto', actions:[relative]}});
	f.now = asOf;
	const watched = watchCalendar(f);
	await watched.idle();
	f.now = '2026-11-21T00:00:00';
	watched.events.wake();
	await watched.idle();
	assert.deepEqual(f.writes, []);
	assert.deepEqual(f.prompts, []);
	const ctx = {settings:() => DEFAULT_SETTINGS, nativeType:() => undefined};
	assert.equal(shouldRunSavedRule(f.rule, structuredClone(f.rule), ctx), false);
	assert.equal(shouldRunSavedRule(f.rule, {...f.rule, actions:[action('dateDue', localToday())]}, ctx), true);
});

test('ReminderRules actions add and remove one reminder on a task with no anchor date', async () => {
	const f = await fixture(filesFor(1), { rule: { actions: [action('reminderRules', ['datetimeStart.30m'])] } });
	const name = id(0) + '.md';
	assert.equal((await f.run()).applied, 1);
	assert.match(await f.read(name), /datetimeStart\.30m/u);
	await f.reindexInline(id(0));
	assert.equal((await f.run()).applied, 0);
	f.rule.actions = [action('reminderRules', ['datetimeStart.30m'], 'remove')];
	assert.equal((await f.run()).applied, 1);
	assert.doesNotMatch(await f.read(name), /datetimeStart\.30m/u);
});

test('ReminderDatetimes adds and removes a single resolved local time across run days', async () => {
	const name = id(0) + '.md';
	const relative = (day, op) => ({ ...action('reminderDatetimes', day + '@09:00', op), valueEncoding: 'relative-day-v1' });
	const other = '2026-11-21T09:00:31';
	const legacy = '2026-11-20T09:00';
	const f = await fixture({ [name]: inline(id(0), ' {{reminderDatetimes:: ' + legacy + '; ' + other + '}}') },
		{ rule: { actions: [relative('tomorrow', 'add')] } });
	const run = async (day, operand, count) => {
		f.now = day + 'T08:00:00';
		f.rule.actions = [operand];
		assert.equal((await f.run()).applied, count);
		await f.reindexInline(id(0));
		return f.read(name);
	};
	assert.match(await run('2026-11-19', relative('tomorrow', 'add'), 0), /2026-11-20T09:00\b/u);
	assert.match(await run('2026-11-20', relative('tomorrow', 'add'), 1), /2026-11-21T09:00:00/u);
	const after = await run('2026-11-21', relative('today', 'remove'), 1);
	assert.ok(after.includes(other) && after.includes(legacy));
	assert.ok(!after.includes('2026-11-21T09:00:00'));
	assert.ok(!(await run('2026-12-01', action('reminderDatetimes', ['2026-11-20T09:00:00'], 'remove'), 1)).includes(legacy));
	assert.ok((await run('2026-12-01', action('reminderDatetimes', ['2026-12-25T14:45:00']), 1)).includes('2026-12-25T14:45:00'));
});

test('a relative reminder changes only its matching YAML list member', async () => {
	const name = 'Reminder.md';
	const other = '2026-11-21T09:00:23';
	const f = await fixture({ [name]: '---\noperonId: task001\nReminderDatetimes: ["2026-11-21T09:00", "' + other + '"]\n---\nBody\n' },
		{ rule: { actions: [{ ...action('reminderDatetimes', 'tomorrow@09:00', 'remove'), valueEncoding: 'relative-day-v1' }] } });
	assert.equal((await f.run()).applied, 1);
	const text = await f.read(name);
	assert.deepEqual(parseYaml(text.split('---')[1]).ReminderDatetimes, [other]);
	assert.ok(text.endsWith('Body\n'));
});

test('gallery Actions add or remove only the selected media reference', async () => {
	const keep = 'keep.png';
	const selected = 'album; cover.png';
	for (const operation of ['add', 'remove']) {
		const before = operation === 'add' ? [keep] : [keep, selected];
		const expected = operation === 'add' ? [keep, selected] : [keep];
		const f = await fixture({ 'Gallery.md': membersSource('taskGallery: ' + JSON.stringify(before)) }, {
			rule: { actions: [action('taskGallery', [selected], operation)] },
		});
		assert.equal((await f.run()).applied, 1);
		assert.deepEqual(parseYaml((await f.read('Gallery.md')).split('---')[1]).taskGallery, expected);
	}
});

test('custom list suggestions rank by task count with distinct typed members', async () => {
	const rows = ['2; "2"; "A; B"', '"2"; "A; B"', '"A; B"'];
	const files = Object.fromEntries(rows.map((members, i) => [id(i) + '.md', inline(id(i), ' {{Members:: ' + members + '}}')]));
	const f = await fixture(files, {settings: typedMembers});
	const candidates = collectNativeFieldValueCandidates(f.app, [...f.tasks.values()], typedMembers.keyMappings, 'Members', 'list', true, 'usage');
	assert.deepEqual(candidates, ['"A; B"', '"2"', '2']);
});

test('Repeat Actions set or clear just the expression on inline and file tasks', async () => {
	const previous = 'mode=schedule|freq=day|interval=1';
	const selected = 'mode=count|freq=day|interval=2|count=3';
	for (const format of ['inline', 'yaml']) {
		for (const [operation, existing, hasSeries, changed] of [
			['add', previous, true, true],
			['remove', selected, true, true], ['remove', previous, true, false],
		]) {
			const metadata = hasSeries ? {repeatSeriesId: 'series01', repeatOccurrenceDate: '2026-11-01', datetimeRepeatEnd: '2027-02-01T23:59:59'} : {};
			const fields = Object.entries({...metadata, ...(existing ? {repeat: existing} : {})});
			const before = format === 'inline' ? inline(id(0), fields.map(([k,v]) => ' {{' + k + ':: ' + v + '}}').join(''))
				: membersSource(fields.map(([k,v]) => k + ': ' + JSON.stringify(v)).join('\n'));
			const f = await fixture({'Repeat.md': before}, {rule:{actions:[action('repeat', selected, operation)]}});
			assert.equal((await f.run()).applied, Number(changed), format + ' ' + operation + ' ' + existing);
			const after = await f.read('Repeat.md');
			if (!changed) assert.equal(after, before);
			const expected = changed ? operation === 'add' ? selected : '' : existing;
			if (format === 'yaml') {
				const data = parseYaml(after.split('---')[1]);
				assert.equal(data.repeat ?? '', expected);
				for (const key of ['repeatSeriesId', 'repeatOccurrenceDate', 'datetimeRepeatEnd']) assert.equal(data[key], metadata[key]);
			} else {
				assert.equal(/\{\{repeat:: ([^}]+)\}\}/u.exec(after)?.[1] ?? '', expected);
				for (const key of ['repeatSeriesId', 'repeatOccurrenceDate', 'datetimeRepeatEnd']) {
					assert.equal(after.includes('{{' + key + '::'), hasSeries);
					if (hasSeries) assert.ok(after.includes('{{' + key + ':: ' + metadata[key] + '}}'));
				}
			}
		}
	}
});


test('Repeat Actions create distinct calendar series and preserve their identity after removal and a later edit', async () => {
	const expression = 'mode=schedule|freq=day|interval=1';
	const files = {
		'Inline.md': inline(id(0), ' {{dateScheduled:: 2026-11-20}}'),
		'File.md': membersSource('dateScheduled: 2026-11-20'),
	};
	const start = { rule: { actions: [action('repeat', expression)] } };
	const created = await fixture(files, start);
	created.confirm = () => 'dismiss';
	assert.equal((await created.run()).status, 'dismissed');
	assert.equal(created.repeatStore.getAllEntries().length, 0);
	assert.deepEqual(created.writes, []);
	created.confirm = () => 'apply';
	assert.equal((await created.run()).applied, 2);
	const entries = created.repeatStore.getAllEntries();
	assert.equal(new Set(entries.map(entry => entry.seriesId)).size, 2);
	const reindex = async () => {
		await created.reindexInline(id(0));
		await created.reindexYaml('task001');
	};
	await reindex();
	assert.equal((await created.run()).applied, 0);
	const projected = buildProjectedRecurringCalendarItems({tasks: [...created.tasks.values()], entries,
		rangeStart: '2026-11-21', rangeEnd: '2026-11-21', todayKey: '2026-11-20'});
	assert.equal(projected.length, 2);
	created.rule.actions = [action('repeat', expression, 'remove')];
	assert.equal((await created.run()).applied, 2);
	await reindex();
	created.rule.actions = [action('tags', 'follow')];
	assert.equal((await created.run()).applied, 2);
	await reindex();
	assert.deepEqual(created.repeatStore.getAllEntries(), entries);
	for (const entry of entries) {
		const task = created.tasks.get(entry.sourceTaskId);
		assert.equal(task.fieldValues.repeatSeriesId, entry.seriesId);
		assert.equal(task.fieldValues.repeatOccurrenceDate, '2026-11-20');
		assert.ok(!task.fieldValues.repeat);
		assert.ok(task.tags.includes('follow'));
	}
});

test('a failed series creation restores the task source', async () => {
	const before = inline(id(0), ' {{dateScheduled:: 2026-11-20}}');
	const f = await fixture({'Task.md': before}, {rule:{actions:[action('repeat','mode=schedule|freq=day|interval=1')]}});
	f.app.vault.adapter.write = async () => { throw Error('write failed'); };
	const result = await f.run();
	assert.equal(result.applied, 0);
	assert.equal(result.uncertain, 0);
	assert.equal(await f.read('Task.md'), before);
	assert.equal(f.repeatStore.getAllEntries().length, 0);
});

for (const format of ['inline', 'yaml']) {
	const dailyCount = 'mode=count|freq=day|interval=1|count=3';
	const selected = 'mode=schedule|freq=week|interval=1|days=mo,fr';
	const repeatFixture = async (fields, actions) => {
		const source = format === 'inline'
			? inline(id(0), Object.entries(fields).map(([k,v]) => ' {{' + k + ':: ' + v + '}}').join(''))
			: membersSource(Object.entries(fields).map(([k,v]) => k + ': ' + JSON.stringify(v)).join('\n'));
		const f = await fixture({'Task.md': source}, {rule: {actions}});
		const taskId = format === 'inline' ? id(0) : 'task001';
		const readFields = async () => {
			if (format === 'inline') await f.reindexInline(taskId);
			else await f.reindexYaml(taskId);
			return f.tasks.get(taskId).fieldValues;
		};
		return {f, readFields};
	};

	test(format + ': minus Repeat matches reordered tokens and weekdays', async () => {
		const {f, readFields} = await repeatFixture({
			repeat: 'days=fr,mo|interval=1|freq=week|mode=schedule', repeatSeriesId: 'series01',
		}, [action('repeat', selected, 'remove')]);
		assert.equal((await f.run()).applied, 1);
		const fields = await readFields();
		assert.ok(!fields.repeat);
		assert.equal(fields.repeatSeriesId, 'series01');
		assert.equal((await f.run()).applied, 0);
	});

	test(format + ': nonmatching minus Repeat preserves normal count end calculation and its reference date', async () => {
		for (const reference of ['', '2026-11-01']) {
			const {f, readFields} = await repeatFixture({
				repeat: dailyCount, repeatSeriesId: 'series01', dateScheduled: '2026-11-01',
				datetimeRepeatEnd: '2026-11-03T23:59:59', ...(reference ? {repeatOccurrenceDate: reference} : {}),
			}, [action('repeat', 'mode=count|freq=day|interval=1|count=4', 'remove'), action('dateScheduled', '2026-12-01')]);
			assert.equal((await f.run()).applied, 1);
			const fields = await readFields();
			assert.equal(fields.dateScheduled, '2026-12-01');
			assert.equal(fields.repeat, dailyCount);
			assert.equal(fields.datetimeRepeatEnd, reference ? '2026-11-03T23:59:59' : '2026-12-03T23:59:59');
			assert.equal(fields.repeatSeriesId, 'series01');
		}
	});
}

test('mapped YAML Actions add and remove typed members without splitting or coercing their neighbours', async () => {
	for (const key of ['Members', 'participants']) {
		const f = await fixture({'Task.md': membersSource(key + ': [Keep, Tail] # existing list')}, {settings: typedMembers});
		const run = async (literal, operation, expected, legacy = false) => {
			f.rule.actions = [{...action('participants', literal, operation), ...(legacy ? {} : {valueEncoding: 'vault-v1'})}];
			assert.equal((await f.run()).applied, 1);
			const text = await f.read('Task.md');
			const yaml = parseYaml(text.split('---')[1]);
			assert.deepEqual(yaml[key], expected);
			assert.deepEqual(Object.keys(yaml).filter(k => ['Members', 'participants'].includes(k)), [key]);
			assert.ok(text.includes('# existing list') && text.endsWith('Keep this body.\n'));
			await f.reindexYaml('task001');
			assert.equal((await f.run()).applied, 0);
		};
		await run('2', 'add', ['Keep', 'Tail', 2]);
		await run('"2"', 'add', ['Keep', 'Tail', 2, '2']);
		await run('"A; B"', 'add', ['Keep', 'Tail', 2, '2', 'A; B']);
		await run('2', 'remove', ['Keep', 'Tail', '2', 'A; B']);
		await run('2', 'add', ['Keep', 'Tail', '2', 'A; B', 2]);
		await run('2', 'remove', ['Keep', 'Tail', 'A; B', 2], true);
		await run('"A; B"', 'remove', ['Keep', 'Tail', 2]);
	}
});

test('typed YAML list Actions reject mixed unsupported members and ambiguous aliases', async () => {
	for (const yaml of ['Members: [2, true]', 'Members: [null]', 'Members: [{x: 2}]', 'Members: [2]\nparticipants: ["2"]']) {
		const before = membersSource(yaml);
		const f = await fixture({'Task.md': before}, {settings: typedMembers, rule: {
			actions: [{...action('participants', '2', 'remove'), valueEncoding: 'vault-v1'}],
		}});
		assert.equal((await f.run()).status, 'unavailable');
		assert.equal(await f.read('Task.md'), before);
		assert.deepEqual(f.writes, []);
	}
});

test('typed YAML list rechecks member types after approval and preserves a concurrent edit', async () => {
	const f = await fixture({'Task.md': membersSource('Members: [2, "2"]')}, {settings: typedMembers, rule: {
		actions: [{...action('participants', '2', 'remove'), valueEncoding: 'vault-v1'}],
	}});
	f.confirm = async () => {
		if (f.prompts.length === 1) await f.editFile('Task.md', membersSource('Members: ["A; B", 2, "2"]'));
		return 'apply';
	};
	assert.equal((await f.run()).applied, 1);
	assert.equal(f.prompts.length, 2);
	assert.deepEqual(parseYaml((await f.read('Task.md')).split('---')[1]).Members, ['A; B', '2']);
});


const moveAction = (folder = 'Archive') => ({ ...action('fileTask', folder, 'move'), id: 'act_move0001' });
const fileNote = (n, fields = '') => '---\noperonId: ' + id(n) + '\n' + fields + '---\nBody\n';

const rootMove = () => ({ ...moveAction(''), valueEncoding: 'vault-root-v1' });

test('explicit root, named folder and empty draft stay distinct through save, copy and restore', async () => {
	const rules = [rootMove(), moveAction('Vault root'), moveAction('New/Folder'), moveAction('')].map((move, i) => ({
		...createAutomationRule('Target ' + i), active: i !== 3, actions: [move],
	}));
	const settings = { ...readAutomationRules(undefined), rules };
	const malformed = [
		{ ...rules[3], active: true },
		{ ...rules[3], actions: [moveAction('../Outside')] },
		{ ...rules[3], actions: [moveAction(''), rootMove()] },
		{ ...rules[3], actions: [{ ...rootMove(), value: 'Vault root' }] },
		{ ...rules[3], actions: [{ ...rootMove(), operation: 'add', field: 'tags' }] },
	];
	for (const bad of malformed) assert.throws(() => readAutomationRules({ ...settings, rules: [bad] }), /Unsupported/u);

	await withSettingsFixture({ table: false }, async disk => {
		const storage = disk.createStorage();
		await storage.initialize();
		await storage.saveAutomationRules(undefined, settings);
		const reopened = disk.createStorage();
		await reopened.initialize();
		const read = () => readAutomationRules(reopened.getSettings().automationRules);
		assert.deepEqual(read(), settings);
		const { doc } = statusDockDocument();
		const host = doc.body.createDiv();
		const dispose = mountAutomationRules({}, host, reopened, {});
		try {
			for (const rule of rules) {
				const label = t('table', 'duplicatePreset') + ' · ' + rule.name;
				const copy = host.querySelectorAll('.operon-settings-list-card-action')
					.find(button => button.querySelector(':scope > [data-operon-accessible-label="true"]')?.textContent === label);
				const copied = new Promise(resolve => {
					const off = reopened.subscribeAutomationRules(() => { off(); resolve(); });
				});
				copy.click();
				await copied;
				const saved = read().rules;
				const duplicate = saved[saved.findIndex(item => item.id === rule.id) + 1];
				assert.equal(duplicate.active, false);
				assert.deepEqual(duplicate.actions, rule.actions);
			}
		} finally { dispose(); }
		const expected = read();
		const backup = exportOperonSettingsBackupJsonV1({
			settings: reopened.getSettings(), createdAt: '2026-11-20T12:00:00.000Z',
			source: { pluginVersion: '4.8.0', obsidianVersion: '1.13.0', dataPackageSchemaVersion: 2 },
		});
		assert.equal(backup.ok, true);
		await reopened.saveAutomationRules(reopened.getSettings().automationRules, readAutomationRules(undefined));
		const { restorePlan } = preflightOperonSettingsBackupRestoreV1({
			sourceJson: backup.json, targetSnapshot: await reopened.captureCommittedSettingsBackupSnapshot(), selectedGroups: ['automations'],
		});
		assert.ok(restorePlan);
		const applied = await reopened.applySettingsBackupRestorePlanV1({
			sourceJson: backup.json, restorePlan, acknowledgement: createOperonSettingsBackupApplyAcknowledgementV1(restorePlan),
			appliedAt: '2026-11-20T13:00:00.000Z', refreshedVaultReferenceChecks: restorePlan.vaultReferenceChecks,
		});
		assert.equal(applied.status, 'success');
		assert.deepEqual(read().rules, expected.rules.map(rule => ({ ...rule, active: false })));
	});
});

test('root moves use a single final name, respect occupied paths and report rename failures accurately', async t => {
	for (const outcome of ['ok', 'occupied', 'failed', 'named']) {
		const named = outcome === 'named';
		const files = { 'In/Report.md': fileNote(1) };
		if (outcome === 'occupied') files['Done.md'] = 'untouched';
		const f = await fixture(files, { rule: { actions: [
			action('description', 'Done'), named ? moveAction('Vault root') : rootMove(), action('tags', 'ready'),
		] } });
		const mkdir = t.mock.method(f.app.vault, 'createFolder');
		if (outcome === 'failed') f.app.fileManager.renameFile = async () => { throw Error('rename failed'); };
		const destination = named ? 'Vault root/Done.md' : 'Done.md';
		assert.equal(f.preview(f.rule).fileMoves[0].destination, destination);
		const result = await f.run({ savedRuleId: ruleId });
		assert.equal(mkdir.mock.callCount(), named ? 1 : 0);
		if (outcome === 'ok' || named) {
			assert.deepEqual(f.renames, [['In/Report.md', destination]]);
			assert.deepEqual(f.writes, [destination]);
			assert.match(await f.read(destination), /ready/u);
		} else {
			assert.deepEqual([f.writes, f.renames], [[], []]);
			assert.equal(await f.read('In/Report.md'), fileNote(1));
			if (outcome === 'failed') {
				const notices = [];
				Notice.onNotice = message => notices.push(message);
				try { showAutomationResult(result, false, new Map()); } finally { Notice.onNotice = null; }
				assert.match(notices[0], /Move failed.*In\/Report.md → Done.md/u);
				assert.doesNotMatch(notices[0], /folder is unavailable/u);
			} else assert.equal(await f.read('Done.md'), 'untouched');
		}
	}
});

test('an unfinished move keeps File Task scope in preview and cannot run companion actions via draft or saved commands', async () => {
	const f = await fixture({ 'In/File.md': fileNote(1), 'Inline.md': inline(id(2)) }, { rule: {
		active: false, actions: [action('tags', 'ready'), moveAction('')],
	} });
	const preview = f.preview(f.rule);
	assert.deepEqual(preview.rules[0].taskIds, { scope: [id(1)], target: [id(1)], changed: [] });
	assert.deepEqual(preview.changes, []);
	assert.deepEqual(await f.run({ savedRuleId: ruleId }), { status: 'invalid-rule', reason: 'action' });
	await f.run(f.rule);
	assert.deepEqual([f.renames, f.writes, f.prompts], [[], [], []]);
	f.rule.actions[1] = rootMove();
	assert.equal((await f.run({ savedRuleId: ruleId })).applied, 1);
	assert.deepEqual(f.renames, [['In/File.md', 'File.md']]);
	assert.deepEqual(f.writes, ['File.md']);
});

async function moveEditor(t, actions, moveProtection) {
	const f = await fixture({ 'In/File.md': fileNote(1), 'Inline.md': inline(id(2)) }, { rule: { actions } });
	const ui = statusDockDocument();
	const proto = ui.doc.defaultView.HTMLElement.prototype;
	proto.replaceChildren = proto.empty;
	proto.insertAdjacentElement = function (_, el) { return this.parentElement.appendChild(el); };
	proto.select = () => {};
	const editor = new AutomationRuleModal(f.app, {
		getSettings: () => DEFAULT_SETTINGS, getNativeSnapshot: () => null, getTasks: () => [...f.tasks.values()],
		plan: f.preview, moveProtection, runDraft: () => assert.fail('unexpected run'),
	}, f.rule, async () => assert.fail('unexpected save'));
	editor.contentEl = ui.doc.body.createDiv();
	editor.section = editor.contentEl.createDiv();
	editor.run = ui.doc.createElement('button');
	editor.save = ui.doc.createElement('button');
	editor.activeOption = ui.doc.createElement('option');
	editor.loadFields();
	editor.editors.push({ unmount() {} }, { unmount() {} });
	for (const action of editor.draft.actions) editor.mountAction(action);
	editor.updateCounts();
	t.after(() => editor.onClose());
	return { editor, ui, f };
}

test('move targets reject the actual config folder in the editor, picker, preview and saved command', async t => {
	const { editor, ui, f } = await moveEditor(t, [moveAction('Normal'), action('tags', 'ready')]);
	const row = editor.rows.values().next().value;
	const input = row.valueHost.children[0];
	for (const config of ['.obsidian', 'Custom']) {
		f.app.vault.configDir = config;
		const forbidden = config.toUpperCase() + '/Data';
		f.app.vault.getAllFolders = () => [config, forbidden, config + '-notes', 'Parent/' + config].map(name => new TFolder(name));
		input.value = '';
		for (const emit of input.handlers.get('focus')) emit({});
		const options = ui.doc.body.querySelectorAll('.operon-searchable-option-picker-item').map(item => item.textContent);
		assert.deepEqual(options, ['/ · Vault root', config + '-notes', 'Parent/' + config]);
		for (const emit of input.handlers.get('keydown')) emit({ key: 'Tab', preventDefault() { } });
		for (const folder of [config, forbidden]) {
			editor.draft.actions[0] = moveAction(folder);
			editor.updateCounts();
			assert.ok(editor.activeOption.disabled && editor.run.disabled && editor.save.disabled, folder);
			assert.ok(row.message.textContent);
			assert.equal(editor.previewTaskIds.changed, null);
			editor.draft.active = false;
			assert.equal(editor.canSave(), false);
			editor.draft.active = true;
			f.rule.actions[0] = moveAction(folder);
			assert.ok(readAutomationRules(f.config).rules.length, 'stored settings stay readable');
			assert.deepEqual(await f.run({ savedRuleId: ruleId }), { status: 'invalid-rule', reason: 'action' });
			await f.run(f.rule);
			assert.deepEqual([f.prompts, f.renames, f.writes], [[], [], []]);
		}
		for (const move of [rootMove(), moveAction(config + '-notes/New'), moveAction('Parent/' + config)]) {
			editor.draft.actions[0] = move;
			editor.updateCounts();
			assert.ok(editor.canSave());
			assert.equal(editor.activeOption.disabled, false);
			assert.equal(editor.run.disabled, false);
		}
	}
});

test('config-folder rules cannot reserve an Auto move or write fields through a valid rule', async () => {
	for (const first of [false, true]) {
		const f = await fixture({ 'A.md': fileNote(1) }, { policy: 'none', rule: {
			mode: 'auto', actions: [moveAction('CUSTOM/Data'), action('tags', 'forbidden')],
		} });
		f.app.vault.configDir = 'Custom';
		f.now = asOf;
		const { events, idle } = watchCalendar(f);
		events.requestSavedRule(f.rule);
		assert.equal(events.pendingMove(id(1)), false);
		await idle();
		events.dispose();
		const allowed = asAuto(f.rule, 'allowed', { actions: [moveAction('Archive')] });
		f.config.rules = first ? [f.rule, allowed] : [allowed, f.rule];
		const result = await f.auto(new Map(f.config.rules.map(rule => [rule.id, 'all'])));
		assert.deepEqual(f.renames, [['A.md', 'Archive/A.md']]);
		assert.deepEqual(f.writes, []);
		assert.ok(result.plan.issues.some(issue => issue.ruleId === f.rule.id && issue.reason === 'invalid-value'));
	}
});

test('inline-only warning considers nested groups and negative operators, independent of current matches', async t => {
	const { editor } = await moveEditor(t, [moveAction()]);
	const type = (kind, operator = 'is') => rootGroup('__taskDataType', 'text', operator, kind).children[0];
	const other = rootGroup('description', 'text', 'is', 'no match').children[0];
	const none = (...children) => ({ ...all, logic: 'none', children });
	const any = (...children) => ({ ...all, logic: 'any', children });
	const row = editor.rows.values().next().value;
	for (const [scope, target, warned] of [
		[all, all, false], [all, any(other), false], [all, any(other, type('inline')), false],
		[all, none(type('file')), true], [any(type('file', 'isNot')), all, true],
		[all, none(any(type('file'), other)), true], [none({ ...all, children: [type('file'), other] }), all, false],
		[any(type('inline')), all, true], [all, any(type('inline', 'isNot')), false],
	]) {
		Object.assign(editor.draft, { scope, target });
		editor.updateCounts();
		assert.equal(row.message.textContent.includes('inline tasks'), warned, JSON.stringify([scope, target]));
		assert.ok(editor.canSave());
		if (warned) assert.ok(editor.run.disabled);
	}
});

test('preview waits for periodic protection once per editor and never runs protected tasks', async t => {
	const gate = Promise.withResolvers();
	const load = t.mock.fn(() => gate.promise);
	const { editor, ui } = await moveEditor(t, [rootMove(), action('tags', 'ready')], load);
	assert.equal(editor.previewTaskIds.changed, null);
	assert.ok(editor.run.disabled);
	editor.updateCounts();
	gate.resolve(task => task.primary.filePath === 'In/File.md');
	await new Promise(resolve => setImmediate(resolve));
	ui.flush();
	assert.deepEqual(editor.previewTaskIds, { scope: [], target: [], changed: [] });
	assert.ok(editor.run.disabled);
	editor.updateCounts();
	assert.equal(load.mock.callCount(), 1);
});

test('folder control distinguishes literal names, typed paths and explicit root without a full scan', async t => {
	const { editor, ui, f } = await moveEditor(t, [moveAction(''), action('tags', 'ready')]);
	let reads = 0;
	f.app.vault.getAllLoadedFiles = () => assert.fail('full scan');
	f.app.vault.getAllFolders = () => { reads++; return ['Vault root', 'Existing/Child'].map(path => new TFolder(path)); };
	const row = editor.rows.values().next().value;
	const input = row.valueHost.children[0];
	const emit = (el, event, data = {}) => {
		for (const fn of el.handlers.get(event) ?? []) fn({ preventDefault() {}, ...data });
	};
	const type = value => { input.value = value; emit(input, 'input'); };
	const key = key => emit(input, 'keydown', { key });
	const choices = () => ui.doc.body.querySelectorAll('.operon-searchable-option-picker-item');
	assert.equal(row.operation.hidden, true);
	assert.equal(editor.canSave(), false);
	assert.ok(editor.activeOption.disabled && editor.run.disabled);
	editor.draft.active = false;
	assert.ok(editor.canSave());
	emit(input, 'focus');
	assert.deepEqual(choices().map(item => item.textContent), ['/ · Vault root', 'Existing/Child', 'Vault root']);
	for (const button of [1, 2]) {
		const item = choices()[0];
		emit(item, 'pointerdown', { pointerType: 'mouse', button });
		emit(item, 'mousedown', { button });
		assert.deepEqual(editor.draft.actions[0], moveAction(''));
	}
	type('Existing');
	key('Enter');
	assert.equal(editor.draft.actions[0].value, 'Existing');
	type('Existing/');
	type('Existing/New');
	type('Existing/New/Nested');
	assert.equal(reads, 1);
	assert.ok(editor.canSave());
	assert.equal(editor.draft.actions[0].value, 'Existing/New/Nested');
	type('../Outside');
	assert.equal(editor.canSave(), false);
	type('');
	key('ArrowDown');
	key('Enter');
	assert.deepEqual(editor.draft.actions[0], rootMove());
	assert.equal(editor.activeOption.disabled, false);
	assert.equal(input.value, '/ · Vault root');
	type('');
	assert.deepEqual(editor.draft.actions[0], moveAction(''));
	assert.equal(editor.run.disabled, true);
	const named = choices().find(item => item.textContent === 'Vault root');
	emit(named, 'pointerdown', { pointerType: 'touch' });
	assert.equal(editor.draft.actions[0].value, '');
	named.click();
	assert.deepEqual(editor.draft.actions[0], moveAction('Vault root'));
	editor.refresh();
	assert.equal(editor.run.disabled, false);
	assert.deepEqual(editor.previewTaskIds.changed, [id(1)]);
	emit(input, 'focus');
	assert.ok(requestFloatingPanelCloseForRoot(editor.contentEl, 'escape', true));
	assert.equal(choices().length, 0);
	assert.ok(row.element.isConnected);
	assert.deepEqual([f.writes, f.renames, f.prompts], [[], [], []]);
});

test('the Actions picker allows one move, resets the operation on field replacement and releases it on removal', async t => {
	const { editor, ui } = await moveEditor(t, [action('tags', 'ready'), action('description', 'New')]);
	editor.options = editor.options.filter(item => ['description', 'tags'].includes(item.field))
		.map(item => ({ ...item, resolveIcon: undefined }));
	const [first, second] = editor.rows.values();
	const options = row => {
		row.field.button.click();
		return ui.doc.body.querySelectorAll('.operon-searchable-option-picker-item');
	};
	const move = buttons => buttons.find(btn => btn.title === 'Move file to (fileTask)');
	move(options(first)).click();
	assert.equal(first.operation.hidden, true);
	assert.equal(editor.draft.actions[0].operation, 'move');
	assert.equal(move(options(second)), undefined);
	second.closePicker();
	const description = options(first).find(btn => btn.textContent === 'Description' || btn.title?.endsWith('(description)'));
	description.click();
	assert.equal(first.operation.hidden, false);
	assert.equal(editor.draft.actions[0].operation, 'add');
	move(options(second)).click();
	second.element.children[0].children.at(-1).click();
	assert.equal(editor.draft.actions.length, 1);
	assert.ok(move(options(first)));
});

test('move rule settings validate one portable folder and round-trip with inactive backup restore', async () => {
	const rule = { ...createAutomationRule('Move'), active: true, mode: 'auto',
		actions: [moveAction('Inbox/Projects'), { ...action('tags','review'), id:'act_tags0001' }] };
	const settings = { ...readAutomationRules(undefined), moveConfirmation: 3, rules: [rule] };
	const move = rule.actions[0];
	for (const actions of [
		[move,{...move,id:'act_move0002'}], [{...move,field:'tags'}], [{...move,valueEncoding:'vault-v1'}],
		...['', '  ', 'a/../b', '/absolute', 'Bad\\Path', 'Bad//Folder', ['Folder']].map(value => [{...move,value}]),
	]) assert.throws(() => readAutomationRules({...settings, rules:[{...rule,actions}]}), /Unsupported/u);
	assert.ok(validAction(move, { app: { vault: { configDir: '.obsidian' } }, settings: () => DEFAULT_SETTINGS }));
	await withSettingsFixture({ table:false }, async disk => {
		const storage = disk.createStorage();
		await storage.initialize();
		await storage.saveAutomationRules(undefined, settings);
		const reopened = disk.createStorage();
		await reopened.initialize();
		assert.deepEqual(reopened.getSettings().automationRules, settings);
		const backup = exportOperonSettingsBackupJsonV1({
			settings: reopened.getSettings(),
			source: { pluginVersion:'4.8.0', obsidianVersion:'1.13.0', dataPackageSchemaVersion:2 },
			createdAt: '2026-11-20T12:00:00.000Z',
		});
		assert.equal(backup.ok,true);
		const { restorePlan } = preflightOperonSettingsBackupRestoreV1({
			sourceJson: backup.json, targetSnapshot: await reopened.captureCommittedSettingsBackupSnapshot(), selectedGroups: ['automations'],
		});
		assert.ok(restorePlan);
		const result = await reopened.applySettingsBackupRestorePlanV1({
			sourceJson: backup.json, restorePlan, acknowledgement: createOperonSettingsBackupApplyAcknowledgementV1(restorePlan),
			appliedAt: '2026-11-20T13:00:00.000Z', refreshedVaultReferenceChecks: restorePlan.vaultReferenceChecks,
		});
		assert.equal(result.status,'success');
		assert.deepEqual(reopened.getSettings().automationRules, { ...settings, rules: [{...rule,active:false}] });
	});
});

test('manual, saved and draft run the selected move once after a read-only preview, with no companion edits on inline tasks', async t => {
	const body = Array.from({length:15}, (_,i) => inline(id(i+2))).join('');
	const original = fileNote(1) + body;
	for (const request of ['manual','saved','draft']) {
		const f = await fixture({ 'Task.md':original, 'Ordinary.md': inline(id(18)), 'Other.md':'Plain note', 'Test.jpg':'image' }, {
			rule: { actions: [action('description','Renamed'), moveAction('Archive/Nested'), action('tags','review')] },
		});
		f.config.rules.unshift(asAuto(f.rule,'top',{actions:[moveAction('Other')]}));
		const prepare = t.mock.method(f.ports,'prepare'), exclusive = t.mock.method(f.ports,'exclusive');
		const read = t.mock.method(f.app.vault,'read'), create = t.mock.method(f.app.vault,'createFolder');
		const preview = f.preview(f.rule);
		assert.deepEqual(preview.rules[0].taskIds.changed, [id(1)]);
		assert.deepEqual([prepare,exclusive,read,create].map(m => m.mock.callCount()), [0,0,0,0]);
		assert.deepEqual([f.prompts,f.writes,f.renames], [[],[],[]]);
		const result = await f.run(request === 'manual' ? f.rule.id : request === 'saved' ? {savedRuleId:f.rule.id} : f.rule);
		assert.equal(result.status,'finished');
		assert.equal(result.applied,1);
		assert.equal(result.moves.moved,1);
		assert.deepEqual(f.renames,[['Task.md','Archive/Nested/Renamed.md']]);
		assert.deepEqual(f.writes,['Archive/Nested/Renamed.md']);
		assert.ok(result.plan.changes.every(c=>c.taskId===id(1)));
		const moved = await f.read(f.writes[0]);
		assert.ok(moved.endsWith(body));
		assert.deepEqual(parseYaml(moved.split('---')[1]),{operonId:id(1),tags:['review'],datetimeModified:asOf});
		assert.equal(await f.read('Ordinary.md'),inline(id(18)));
		assert.equal(await f.read('Other.md'),'Plain note');
		assert.equal(await f.read('Test.jpg'),'image');
	}
});

test('mixed Auto batches execute an approved move and ordinary rule in one plan', async () => {
	const f = await fixture({ 'File.md':fileNote(1), 'Legacy.md':inline(id(2)) }, { policy:'always', settings:typedMembers,
		rule:{mode:'auto',actions:[moveAction(),action('tags','review'),action('participants','Ana')]} });
	const other = asAuto(f.rule,'old',{actions:[action('tags','ordinary')],scope:rootGroup('description','text','is',id(2))});
	f.config.rules.push(other);
	const result = await f.auto(new Map([[ruleId,new Set([id(1)])],[other.id,new Set([id(2)])]]));
	assert.equal(result.status,'finished');
	assert.equal(result.applied,2);
	assert.deepEqual(result.plan.rules.map(r => r.ruleId),[ruleId,'old']);
	assert.deepEqual(result.plan.issues, []);
	assert.equal(result.plan.fileMoves[0].destination,'Archive/File.md');
	assert.ok(result.plan.changes.some(c => c.field === 'participants'));
	assert.deepEqual(f.writes.sort(),['Archive/File.md','Legacy.md']);
	assert.match(await f.read('Legacy.md'),/#ordinary/u);
	assert.match(await f.read('Archive/File.md'),/Ana/u);
	assert.equal(f.prompts.length,1);
});

test('move Auto entry applies to all companion actions once, even across recurring edits and re-entry', async () => {
	const f = await fixture({ 'One.md':fileNote(1), 'Two.md':fileNote(2,'tags: [project]\n') }, {rule:{
		mode:'auto',target:rootGroup('tags','tags','anyContains','project'), actions:[moveAction(),action('priority','High')],
	}});
	f.now = asOf;
	const {events,results,idle} = watchCalendar(f);
	const task = f.tasks.get(id(1));
	const edit = async tags => { task.tags = tags; events.reconcile([id(1)]); events.reconcile([id(1)]); await idle(); };
	events.wake(); events.rebase(); await idle();
	assert.equal(results.length,0);
	await edit(['project']);
	assert.equal(results.length,1);
	assert.equal(results[0].status,'finished');
	assert.deepEqual(results[0].plan.rules[0].directTaskIds,[id(1)]);
	assert.ok(results[0].plan.changes.some(c => c.field === 'priority' && c.taskId === id(1)));
	assert.deepEqual(f.renames,[['One.md','Archive/One.md']]);
	task.primary.filePath = 'Archive/One.md';
	await f.editFile(task.primary.filePath,fileNote(1,'priority: Medium\n'));
	await f.reindexYaml(id(1));
	await edit(['project','next']);
	await edit([]);
	assert.deepEqual(results.map(r => r.status), ['finished','dismissed','dismissed']);
	await edit(['project']);
	assert.equal(results.at(-1).status,'finished');
	assert.equal(results.filter(r => r.status === 'finished').length,2);
	assert.equal(f.renames.length,1);
	assert.deepEqual(f.writes,['Archive/One.md','Archive/One.md']);
	events.dispose();
});

test('a saved move target plans current matches, while name and order changes stay silent', async () => {
	const f = await fixture({ 'One.md':fileNote(1), 'Two.md':fileNote(2) }, {rule:{mode:'auto',actions:[moveAction()]}});
	f.now = asOf;
	const {events,results,idle} = watchCalendar(f);
	const ctx = { settings:()=>DEFAULT_SETTINGS, nativeType:()=>null };
	const rename = {...f.rule,name:'Updated'};
	assert.equal(shouldRunSavedRule(f.rule,rename,ctx),false);
	const next = {...rename,actions:[moveAction('New')]};
	assert.ok(shouldRunSavedRule(rename,next,ctx));
	assert.ok(shouldRunSavedRule({...next,active:false},next,ctx));
	const other = asAuto(next,'other',{actions:[moveAction('Other')]});
	f.config.rules = [other,rename]; events.configure(f.config.rules);
	f.config.rules.reverse(); events.configure(f.config.rules);
	await idle(); assert.equal(results.length,0);
	f.config.rules = [next,other]; events.configure(f.config.rules);
	events.requestSavedRule(next); await idle();
	assert.equal(results.length,1);
	assert.deepEqual(results[0].plan.fileMoves.map(m => m.destination),['New/One.md','New/Two.md']);
	assert.deepEqual(f.writes,[]);
	events.dispose();
});

test('a new local day admits only new file matches, not startup, reload, same-day wake or rebuild', async () => {
	const f = await fixture({ 'A.md':fileNote(1), 'B.md':fileNote(2) }, {rule:{mode:'auto',target:dueToday,actions:[moveAction()]}});
	f.tasks.get(id(1)).fieldValues.dateDue = '2026-11-20';
	f.tasks.get(id(2)).fieldValues.dateDue = '2026-11-21';
	f.now = asOf;
	const {events,results,idle} = watchCalendar(f);
	events.wake(); events.wake(); events.rebase(); await idle(); assert.equal(results.length,0);
	f.now = '2026-11-21T00:00:00';
	events.wake(); events.wake(); await idle();
	assert.equal(results.length,1);
	assert.deepEqual(results[0].plan.fileMoves.map(m => m.taskId),[id(2)]);
	events.dispose();
	const restarted = watchCalendar(f);
	restarted.events.wake(); await restarted.idle();
	assert.equal(restarted.results.length,0);
	restarted.events.dispose();
});


test('move events absorb hydration, echoes and temporary disappearance, then admit a real new entry', async () => {
	const f = eventFixture({ moveMatches: (_,ids) => new Map([...(ids ?? f.tasks.keys())].map(key => {
		const value = f.tasks.get(key)?.native;
		return [key, value === undefined ? undefined : value === 'yes'];
	})) });
	const {events,tasks,batches,settle} = f;
	events.configure([{...f.rule, target:rootGroup('file.property:Flag','text','is','yes'), actions:[moveAction()]}]);
	tasks.set('a',{core:'a',native:'no'}); events.reconcile(['a']); await settle();
	assert.deepEqual(batches,[]);
	tasks.set('a',{core:'a',native:'yes'}); events.reconcile(['a']); await settle();
	assert.deepEqual(batches,[[['r',['a']]]]);
	tasks.delete('a'); events.reconcile(['a']);
	tasks.set('a',{core:'other',native:'yes'}); events.reconcile(['a']); await settle();
	assert.equal(batches.length,1);
	tasks.set('a',{core:'other',native:'no'}); events.reconcile(['a']); await settle();
	const image = {core:'own',native:'yes'};
	events.ownSource('a',{...image,native:JSON.stringify([['Flag','yes',null]])},events.beginSource());
	tasks.set('a',image); events.reconcile(['a']); await settle();
	tasks.set('a',{...image,core:'another edit'}); events.reconcile(['a']); await settle();
	assert.equal(batches.length,1);
	tasks.delete('a'); events.reconcile(['a']); await settle();
	tasks.set('a',image); events.reconcile(['a']); await settle();
	assert.equal(batches.length,1, 'an identity-only restoration is not a new task');
	tasks.delete('a'); events.reconcile(['a']); await settle();
	tasks.set('a',image); events.reconcile(['a'], false, 'a', [{before:null, after:events.ports.image('a').task}]); await settle();
	assert.equal(batches.length,2);
	events.dispose();
});

test('activation during unsettled indexing seeds the saved matches before unrelated changes', async () => {
	const gate = Promise.withResolvers();
	let settled = false;
	const f = eventFixture({ settled:()=>settled, settle:()=>gate.promise,
		moveMatches: () => new Map([['a', f.tasks.get('a').core.startsWith('yes')]]) });
	const r = {...f.rule, actions:[moveAction()]};
	f.events.configure([r]); f.events.requestSavedRule(r);
	f.tasks.set('a',{core:'yes'}); f.events.reconcile(['a']);
	settled = true; gate.resolve(); await f.settle();
	f.tasks.set('a',{core:'yes, still'}); f.events.reconcile(['a']); await f.settle();
	assert.deepEqual(f.batches,[[['r','all']]]);
	f.events.dispose();
});

test('a same-batch pin reversal does not consume an entry caused by midnight', async () => {
	let day = '2026-11-20';
	const f = eventFixture({today:()=>day, moveMatches:()=>new Map([['a', day === '2026-11-21']])});
	f.events.configure([calendarRule(f.rule,{actions:[moveAction()]})]);
	f.events.wake(); await f.settle();
	f.pins.set('a',{pinned:true,updatedAt:asOf}); f.events.pinsChanged();
	f.pins.clear(); f.events.pinsChanged();
	day = '2026-11-21'; f.events.wake(); await f.settle();
	assert.deepEqual(f.batches,[[['daily',['a']]]]);
	f.events.dispose();
});

test('resolving another task can cause a new dependency match without changing the File Task itself', async () => {
	const f = await fixture({'A.md':fileNote(1), 'B.md':fileNote(2)}, {rule:{
		mode:'auto',target:rootGroup('blockedBy','list','hasNoActiveBlockers'), actions:[moveAction()],
	}});
	f.now = asOf;
	f.tasks.get(id(1)).fieldValues.blockedBy = id(2);
	const {events,results,idle} = watchCalendar(f);
	f.tasks.get(id(2)).checkbox = 'done';
	f.tasks.get(id(2)).fieldValues.status = 'Project.Finished';
	events.reconcile([id(2)]); await idle();
	assert.equal(results[0].status,'finished');
	assert.deepEqual(results[0].plan.fileMoves.map(m => m.taskId),[id(1)]);
	events.dispose();
});

test('dependency entry survives a simultaneous pin or source edit that returns to the original value', async () => {
	for (const kind of ['pin', 'source', 'own pin']) {
		const f = await fixture({ 'A.md': fileNote(1), 'B.md': fileNote(2) }, {policy: 'none', rule: {
			mode: 'auto', target: rootGroup('blockedBy', 'list', 'hasNoActiveBlockers'), actions: [moveAction()],
		}});
		f.now = asOf;
		const dependent = f.tasks.get(id(1)), blocker = f.tasks.get(id(2));
		dependent.fieldValues.blockedBy = id(2);
		const { events, idle } = watchCalendar(f);
		blocker.checkbox = 'done';
		blocker.fieldValues.status = 'Project.Finished';
		events.reconcile([id(2)]);
		if (kind === 'source') {
			dependent.tags = ['temporary']; events.reconcile([id(1)]);
			dependent.tags = []; events.reconcile([id(1)]);
		} else {
			let pinned = true;
			f.pins.getPinnedIds = () => pinned ? [id(1)] : [];
			if (kind === 'own pin') {
				f.pins.getCanonicalEntry = () => ({ pinned: true, updatedAt: 'auto' });
				events.ownPin(id(1), true, 'auto');
			}
			events.pinsChanged();
			if (kind === 'pin') { pinned = false; events.pinsChanged(); }
		}
		await idle();
		assert.deepEqual(f.renames, kind === 'own pin' ? [] : [['A.md', 'Archive/A.md']], kind);
		events.dispose();
	}
});

test('returning from inline to a File Task re-enters a graph move exactly once', async () => {
	const f = await fixture({ 'A.md': fileNote(1) }, {policy: 'none', rule: {
		mode: 'auto', target: rootGroup('blockedBy', 'list', 'hasNoActiveBlockers'), actions: [moveAction(), action('tags', 'ready')],
	}});
	f.now = asOf;
	const { events, idle } = watchCalendar(f);
	const task = f.tasks.get(id(1));
	task.primary.format = 'inline';
	events.reconcile([id(1)]); await idle();
	assert.deepEqual([f.renames, f.writes], [[], []]);
	task.primary.format = 'yaml';
	events.reconcile([id(1)]); await idle();
	events.reconcile([id(1)]); await idle();
	assert.deepEqual(f.renames, [['A.md', 'Archive/A.md']]);
	assert.deepEqual(f.writes, ['Archive/A.md']);
	events.dispose();
});

test('Router shares graph matches across one synchronous pass and expires them on input changes', async () => {
	let eligible = false, visits = 0;
	const f = eventFixture({ moveMatches: () => {
		visits += f.tasks.size;
		return new Map([...f.tasks.keys()].map(key => [key, eligible]));
	} });
	f.tasks.clear();
	for (let i = 0; i < 250; i++) f.tasks.set(id(i), { core: 'open' });
	const rule = { ...f.rule, target: rootGroup('blockedBy', 'list', 'hasNoActiveBlockers'), actions: [moveAction()] };
	f.events.configure([rule]);
	visits = 0;
	eligible = true;
	f.tasks.set(id(0), { core: 'closed' });
	f.events.reconcile([id(0)]);
	for (const key of f.tasks.keys()) assert.ok(f.events.pendingMove(key));
	assert.equal(visits, 250);
	eligible = false;
	f.tasks.set(id(0), { core: 'open' });
	f.events.reconcile([id(0)]);
	assert.equal(f.events.pendingMove(id(1)), false);
	eligible = true;
	f.pins.set(id(0), { pinned: true, updatedAt: asOf });
	f.events.pinsChanged();
	assert.ok(f.events.pendingMove(id(1)));
	await Promise.resolve();
	eligible = false;
	assert.equal(f.events.pendingMove(id(1)), false);
	assert.equal(visits, 1000);
	f.events.dispose();
});

test('the same Router pass refreshes date-sensitive graph rules across midnight', () => {
	let day = '2026-11-20';
	const f = eventFixture({ today: () => day, moveMatches: (_, ids, today) =>
		new Map([...(ids ?? f.tasks.keys())].map(key => [key, today === '2026-11-20'])) });
	const rule = { ...f.rule, scope: rootGroup('dateDue', 'date', 'today'),
		target: rootGroup('blockedBy', 'list', 'hasNoActiveBlockers'), actions: [moveAction()] };
	f.events.configure([rule]);
	f.events.requestSavedRule(rule);
	assert.ok(f.events.pendingMove('a'));
	day = '2026-11-21';
	assert.equal(f.events.pendingMove('b'), false);
	f.events.dispose();
});

test('native filter catalogs keep context outside a local move and companion action', () => {
	const rule = { id: ruleId, scope: all, target: rootGroup('file.property:Review', 'text', 'propMissing'),
		actions: [moveAction(), action('tags', 'ready')] };
	const inputs = selectAutomationInputs([rule], new Map([[ruleId, new Set([id(0)])]]),
		{ getTask: () => ({ fieldValues: {} }), secondary: { byParent: new Map() } });
	assert.equal(inputs, undefined);
});

test('isolated move inputs stay local for simple fields and preserve full projections for related tasks', () => {
	const task = { fieldValues: {} };
	const index = { getTask: () => task, secondary: { byParent: new Map() } };
	const triggers = new Map([[ruleId, new Set([id(0)])]]);
	const rule = { id: ruleId, scope: all, target: all, actions: [moveAction(), action('tags', 'ready')] };
	const select = (actions = rule.actions) => selectAutomationInputs([{ ...rule, actions }], triggers, index);
	assert.deepEqual([...select()], [id(0)]);
	for (const field of ['status', 'dateScheduled', 'blockedBy', 'blocking', 'parentTask', 'repeat', 'file.property:Count']) {
		assert.equal(select([moveAction(), action(field, 'value')]), undefined, field);
	}
	assert.deepEqual([...select([action('tags', 'ready')])], [id(0)]);
	task.fieldValues.parentTask = id(2);
	assert.equal(select(), undefined);
	delete task.fieldValues.parentTask;
	index.secondary.byParent.set(' ' + id(0) + ' ', new Set([id(2)]));
	assert.equal(select(), undefined, 'aggregate projection trims parent links');
	assert.deepEqual([...select([moveAction(), action('pinned', 'true')])], [id(0)]);
	assert.deepEqual([...select([moveAction()])], [id(0)]);
	triggers.set(ruleId, 'all');
	assert.equal(select(), undefined);
	assert.equal(selectAutomationInputs([rule], undefined, index), undefined);
});

test('an unrelated edit with 1000 baseline matches reads only the changed membership and plans no work', async () => {
	const calls = [];
	const f = eventFixture({ moveMatches: (_,ids) => {
		calls.push(ids ? [...ids] : 'baseline');
		return new Map([...(ids ?? f.tasks.keys())].map(key => [key,true]));
	}});
	for (let i=0; i<998; i++) f.tasks.set(id(i),{core:'unchanged'});
	f.events.configure([{...f.rule,actions:[moveAction()]}]);
	f.tasks.set('a',{core:'edited'}); f.events.reconcile(['a']); await f.settle();
	assert.deepEqual(calls,['baseline',['a']]);
	assert.deepEqual(f.batches,[]);
	f.events.dispose();
});


const notesFor = n => Object.fromEntries(Array.from({ length:n }, (_, i) => [id(i) + '.md', fileNote(i)]));
const moveFixture = (n, policy = 'none', actions = [moveAction()]) => fixture(notesFor(n), { policy, rule: { actions } });

test('the searchable move limit reads old settings without writing and offers only Always and 1 through 10', async () => {
	const host = new AutomationEditorHost();
	const key = 'automation.moveConfirmation';
	const initial = { version:1, rules:[], confirmation:'none' };
	host.settings = { automationRules: structuredClone(initial) };
	const writes = [];
	host.storage = { saveAutomationRules: async (before, next) => {
		assert.deepEqual(before, host.settings.automationRules);
		writes.push(next);
		host.settings.automationRules = next;
	} };
	host.updateNativeSettingsDefinitions = () => {};
	const control = host.buildSettingsSearchControl({id:key});
	assert.equal(control.defaultValue,'over-5');
	assert.deepEqual(Object.keys(control.options),['always',...Array.from({length:10},(_,i)=>'over-'+(i+1))]);
	assert.equal(host.getControlValue(key),'over-5');
	for (const value of ['over-5','none','over-11']) await host.setControlValue(key,value);
	assert.deepEqual(host.settings.automationRules,initial);
	assert.equal(writes.length,0);
	for (const choice of Object.keys(control.options)) {
		await host.setControlValue(key,choice);
		assert.equal(host.getControlValue(key),choice);
		assert.equal(readAutomationRules(writes.at(-1)).confirmation,'none');
	}
	for (const value of ['none',0,11,'1',1.5,null]) assert.throws(() => readAutomationRules({...initial,moveConfirmation:value}));
});

test('the move limit applies above 1, 5 and 10, defaults to 5, and Always asks only for actual moves', async () => {
	for (const limit of [undefined,1,5,10,'always']) {
		const boundary = limit === 'always' ? 0 : limit ?? 5;
		for (const count of [boundary,boundary+1]) {
			const f = await moveFixture(count, 'always');
			if (limit !== undefined) f.config.moveConfirmation = limit;
			const result = await f.run();
			assert.equal(result.status,'finished');
			assert.equal(f.prompts.length,Number(count>boundary));
			assert.equal(f.renames.length,count);
			assert.deepEqual(f.writes,[]);
		}
	}
});

test('independent thresholds share one prompt and same-folder changes count only towards field actions', async () => {
	for (const policy of ['always','none']) for (const limit of [1,2]) {
		const f = await moveFixture(2,policy,[moveAction(),action('tags','ready')]);
		f.config.moveConfirmation = limit;
		assert.equal((await f.run()).applied,2);
		assert.equal(f.prompts.length,Number(policy==='always'||limit===1));
	}
	for (const policy of ['always','none']) {
		const f = await fixture({'Archive/Here.md':fileNote(1)}, {policy,rule:{actions:[moveAction(),action('tags','ready')]}});
		f.config.moveConfirmation = 'always';
		assert.equal((await f.run()).applied,1);
		assert.equal(f.prompts.length,Number(policy==='always'));
		assert.deepEqual(f.renames,[]);
		assert.deepEqual(f.writes,['Archive/Here.md']);
	}
});

test('four of eight candidates are movable, collisions never fall through or count twice', async () => {
	const f = await fixture({...notesFor(4),'a/X.md':fileNote(4),'b/X.md':fileNote(5),'Y.md':fileNote(6),'Z.md':fileNote(7),
		'Archive/Y.md':'Existing Y','Archive/Z.md':'Existing Z'}, {policy:'none',rule:{mode:'auto',actions:[moveAction()]}});
	const lower = asAuto(f.rule,'fallback',{actions:[moveAction('Other')]});
	f.config.rules.push(lower);
	const result = await f.auto(new Map([[ruleId,'all'],[lower.id,'all']]));
	assert.equal(result.applied,4);
	assert.equal(result.moves.moved,4);
	assert.equal(f.prompts.length,0);
	assert.deepEqual(result.plan.fileMoves.filter(m=>m.status!=='ready').map(m=>m.status).sort(),['conflict','conflict','occupied','occupied']);
	assert.equal(await f.read('Archive/Y.md'),'Existing Y');
	assert.ok(f.renames.every(([,target])=>target.startsWith('Archive/')));
});

test('a rename and move to one final path are both skipped before either can write', async () => {
	const f = await fixture({'Out/Old.md':fileNote(0),'In/New.md':fileNote(1)}, {policy:'none',rule:{
		mode:'auto',target:rootGroup('description','text','is','Old'),actions:[action('description','New')]}});
	const move = asAuto(f.rule,'move',{target:all,actions:[moveAction('Out')]});
	f.config.rules.push(move);
	const result = await f.auto(new Map([[ruleId,'all'],[move.id,new Set([id(1)])]]));
	assert.equal(result.applied,0);
	assert.deepEqual(result.plan.issues.map(issue=>issue.taskId).sort(),[id(0),id(1)]);
	assert.deepEqual(f.renames,[]);
});

test('dismissal of a mixed move creates no folder and writes no fields', async t => {
	const f = await moveFixture(6,'none',[moveAction('Missing/Nested'),action('tags','ready')]);
	const mkdir = t.mock.method(f.app.vault,'createFolder');
	f.confirm = () => 'dismiss';
	assert.equal((await f.run()).status,'dismissed');
	assert.equal(mkdir.mock.callCount(),0);
	assert.deepEqual([f.writes,f.renames],[[],[]]);
});

test('a confirmed move survives a definite field failure and all nine independent updates finish', async () => {
	const f = await moveFixture(10,'none',[moveAction(),action('tags','ready')]);
	f.reject = 'Archive/task002.md';
	const result = await f.run();
	assert.deepEqual([result.applied,result.uncertain,result.moves.moved],[9,0,10]);
	assert.equal(result.moves.failures[0].path,f.reject);
	assert.equal(result.moves.failures[0].kind,'fields');
	assert.ok(result.moves.failures[0].fields.includes('tags'));
	assert.equal(f.renames.length,10);
	assert.equal(f.writes.length,9);
	assert.equal(await f.read(f.reject),fileNote(2));
	assert.ok(f.writes.every(path => path.startsWith('Archive/')));
	const notices = [];
	Notice.onNotice = message => notices.push(message);
	try { showAutomationResult(result,false,new Map()); } finally { Notice.onNotice = null; }
	assert.match(notices[0],/Files moved 10/u);
	assert.match(notices[0],/Field update failed.*Archive\/task002.md.*tags/u);
});

test('mixed write failure lists an inline description but not the successful File Task rename', async () => {
	const f = await fixture({ 'File.md': fileNote(1) + inline(id(2)) + inline(id(3)) }, {policy: 'none', rule: {
		mode: 'auto', actions: [moveAction(), action('description', 'Renamed')],
	}});
	const other = asAuto(f.rule, 'other', { scope: rootGroup('__taskDataType', 'text', 'is', 'inline'), actions: [action('description', 'new inline text')] });
	f.config.rules.push(other);
	f.reject = 'Archive/Renamed.md';
	const result = await f.auto(new Map([[ruleId, new Set([id(1)])], [other.id, new Set([id(2), id(3)])]]));
	assert.deepEqual(f.renames, [['File.md', f.reject]]);
	assert.equal(result.moves.moved, 1);
	assert.equal(result.moves.failures.length, 1);
	assert.deepEqual(result.plan.changes.filter(c => c.field === 'description' && c.taskId !== id(1)).map(c => c.taskId).sort(), [id(2), id(3)]);
	assert.deepEqual(result.moves.failures[0].fields.filter(key => key === 'description'), ['description']);
	assert.match(await f.read(f.reject), /task002/u);
	const notices = [];
	Notice.onNotice = text => notices.push(text);
	try { showAutomationResult(result, true, new Map()); } finally { Notice.onNotice = null; }
	assert.match(notices[0], /Field update failed.*Renamed\.md.*description/u);
});

test('a changed source, occupied disk target or failed mkdir suppresses the failed move and its fields', async () => {
	for (const failure of ['source','target','mkdir']) {
		const f = await moveFixture(2,'none',[moveAction(),action('tags','new')]);
		if (failure==='source') {
			const read = f.app.vault.adapter.stat;
			f.app.vault.adapter.stat = name => name==='task000.md' ? {type:'file',mtime:100,size:2} : read(name);
		} else if (failure==='target') f.app.vault.adapter.exists = async name=>name==='Archive/task000.md';
		else {
			const create = f.app.vault.createFolder;
			let first = true;
			f.app.vault.createFolder = name => { if (first) { first=false; throw Error('mkdir'); } return create(name); };
		}
		const result = await f.run();
		assert.equal(result.applied,1);
		const reason = failure==='source' ? 'stale' : failure==='target' ? 'occupied' : 'folder';
		assert.deepEqual(result.moves.failures,[{path:'task000.md',destination:'Archive/task000.md',kind:'move',reason}]);
		const notices = [];
		Notice.onNotice = message => notices.push(message);
		try { showAutomationResult(result,false,new Map()); } finally { Notice.onNotice = null; }
		assert.match(notices[0],failure==='source' ? /source task changed|source changed/iu : failure==='target' ? /already exists/iu : /target folder is unavailable/iu);
		assert.equal(await f.read('task000.md'),fileNote(0));
		assert.deepEqual(f.writes,['Archive/task001.md']);
	}
});

test('unknown field results and invalidated settings halt moves without replay', async () => {
	for (const reason of ['unknown','settings']) {
		const f = await moveFixture(3,'none',[moveAction(),action('tags','ready')]);
		if (reason==='unknown') f.unknown='Archive/task000.md';
		else f.onRename=()=>{ f.config.moveConfirmation=1; };
		const result = await f.run();
		assert.equal(result.uncertain,Number(reason==='unknown'));
		assert.equal(f.renames.length,1);
		assert.equal(f.writes.length,Number(reason==='unknown'));
		assert.equal(result.moves.failures[0].kind,reason==='unknown'?'unknown':'fields');
	}
});

test('protected daily/weekly containers and excluded sources stay put, excluded destinations retire only their own IDs', async () => {
	const configs = [
		{kind:'daily',folder:'Daily',format:'YYYY-MM-DD',createAsOperonTask:true},
		{kind:'weekly',folder:'Weekly',format:'GGGG-[W]WW',createAsOperonTask:true},
	];
	const f = await fixture({'Daily/2026-08-20.md':fileNote(0),'Weekly/2026-W34.md':fileNote(1),'Ignore/Skip.md':fileNote(2),'A.md':fileNote(3)+inline(id(5)),'B.md':fileNote(4)},
		{policy:'none',settings:{excludedFolders:['Ignore']},rule:{actions:[moveAction('Ignore'),action('tags','new')]},
			moveProtection:async()=>task=>classifyPeriodicFileTask(task,configs).kind!=='none'});
	f.onRename = (file,previous) => {
		const ids = [...f.tasks.values()].filter(task=>task.primary.filePath===previous).map(task=>task.operonId);
		for (const key of ids) f.tasks.delete(key);
		f.reconciled({kind:'incremental',affectedOperonIds:ids});
	};
	const result = await f.run();
	assert.equal(result.applied,2);
	assert.deepEqual(f.writes,['Ignore/A.md','Ignore/B.md']);
	assert.ok((await f.read('Ignore/A.md')).endsWith(inline(id(5))));
});


async function watchMoves(n) {
	const f = await fixture(notesFor(n), { policy:'none', rule:{
		mode:'auto', target:rootGroup('tags','tags','anyContains','eligible'), actions:[moveAction()],
	}});
	f.now = asOf;
	const watch = watchCalendar(f);
	const change = (start, end, enabled = true) => {
		const ids = [];
		for (let i=start;i<end;i++) {
			f.tasks.get(id(i)).tags = enabled ? ['eligible'] : [];
			ids.push(id(i));
		}
		watch.events.reconcile(ids);
	};
	return { f, ...watch, change };
}


function attachMoveTimers(f, activeId, settings = DEFAULT_SETTINGS) {
	const pending = [];
	const files = new AutomationFileMoves({
		task: key => f.tasks.get(key), file: path => f.app.vault.getAbstractFileByPath(path),
		settings: () => settings, activeId: () => activeId,
		resume: move => {
			if (move.request === undefined) f.events.resumeMove(move);
			else pending.push(f.resumeManual(move));
		},
	});
	f.ports.fileMoves = files;
	f.app.vault.on('rename', (file, from) => files.renamed(file, from));
	f.moving = (file, to) => files.moving(file, to, [...f.tasks.values()].filter(task =>
		task.primary.filePath === file.path).map(task => task.operonId));
	f.refresh = async (paths, renamed) => {
		for (const [to, from] of renamed) {
			for (const task of f.tasks.values()) if (task.primary.filePath === from) task.primary.filePath = to;
		}
		for (const task of f.tasks.values()) if (paths.has(task.primary.filePath) && task.primary.format === 'yaml') await f.reindexYaml(task.operonId);
	};
	return { files, async setTimer(next) {
		activeId = next;
		files.timerChanged();
		f.events?.timerChanged();
		return Promise.all(pending.splice(0));
	} };
}

test('timer on a File Task or one of its 15 inline tasks waits before both thresholds and resumes only that file', async () => {
	for (const active of [id(0),id(14)]) for (const target of ['Archive','Outside']) {
		const body = Array.from({length:15}, (_,i) => inline(id(i+10))).join('');
		const f = await fixture({...notesFor(6),'task000.md':fileNote(0)+body}, {
			policy:'none',settings:{excludedFolders:['Outside']},rule:{actions:[moveAction(target),action('tags','ready')]}});
		const {files,setTimer} = attachMoveTimers(f,active);
		const result = await f.run();
		assert.equal(result.applied,5);
		assert.equal(f.prompts.length,0);
		assert.ok(files.owns(f.tasks.get(id(0))));
		assert.equal(await f.read('task000.md'),fileNote(0)+body);
		assert.deepEqual(await setTimer(active),[],'a failed stop does not release the move');
		const range = '2026-11-20T12:15:00/2026-11-20T12:30:00';
		const logged = active===id(0) ? body : body.replace(inline(active),inline(active,' {{trackers:: '+range+'}}'));
		const fresh = fileNote(0,'duration: 15\n'+(active===id(0) ? 'trackers: '+range+'\n' : ''))+logged;
		await f.editFile('task000.md',fresh);
		f.app.vault.getAbstractFileByPath('task000.md').stat.size = Buffer.byteLength(fresh);
		await f.reindexYaml(id(0));
		f.config.moveConfirmation = 'always';
		const [resumed] = await setTimer(null);
		assert.equal(resumed.applied,1);
		assert.deepEqual(f.prompts.map(([plan])=>plan.affectedTaskCount),[1]);
		assert.equal(f.renames.length,6);
		assert.equal(f.writes.length,6);
		const final = target+'/task000.md';
		assert.match(await f.read(final), /duration: 15/u);
		assert.match(await f.read(final), /ready/u);
		assert.ok((await f.read(final)).endsWith(logged));
		assert.ok((await f.read(final)).includes(range));
		assert.deepEqual(await setTimer(null),[]);
	}
});

test('manual rename, shutdown, changed rule, or leaving the matching scope cancels all delayed actions', async () => {
	for (const reason of ['reopen','moved','disabled','changed','left']) {
		const f = await fixture(notesFor(1),{policy:'none',rule:{target:rootGroup('description','text','is','task000'),
			actions:[moveAction(),action('tags','ready')]}});
		const {files,setTimer} = attachMoveTimers(f,id(0));
		assert.equal((await f.run()).applied,0);
		assert.ok(files.owns(f.tasks.get(id(0))));
		if (reason==='reopen') files.close();
		if (reason==='moved') {
			await f.app.vault.createFolder('Mine');
			await f.app.fileManager.renameFile(f.app.vault.getAbstractFileByPath('task000.md'),'Mine/task000.md');
			f.tasks.get(id(0)).primary.filePath='Mine/task000.md';
		}
		if (reason==='disabled') f.rule.active=false;
		if (reason==='changed') f.rule.actions[0].value='Other';
		if (reason==='left') f.tasks.get(id(0)).description='Changed';
		await setTimer(null);
		assert.equal(f.renames.length, Number(reason==='moved'),reason);
		assert.equal(f.writes.length,0,reason);
	}
});

test('a rejected batch never arms the waiting file or falls back to Router', async () => {
	const f = await moveFixture(7);
	const {files,setTimer} = attachMoveTimers(f,id(0));
	f.confirm = () => 'dismiss';
	assert.equal((await f.run()).status,'dismissed');
	assert.ok(files.owns(f.tasks.get(id(0))) && files.owns(f.tasks.get(id(2))));
	assert.deepEqual(await setTimer(null),[]);
	assert.equal(f.renames.length,0);
});

test('a timer starting during approval removes only the newly blocked file before write', async () => {
	const f = await moveFixture(2);
	f.config.moveConfirmation='always';
	const {setTimer} = attachMoveTimers(f,null);
	f.confirm = async () => { if (f.prompts.length===1) await setTimer(id(0)); return 'apply'; };
	assert.equal((await f.run()).applied,1);
	assert.deepEqual(f.prompts.map(([plan])=>plan.affectedTaskCount),[2,1]);
	assert.deepEqual(f.renames,[['task001.md','Archive/task001.md']]);
	await setTimer(null);
	assert.equal(f.renames.length,2);
});

test('Auto timer resume preserves the matched rule identities, rechecks just the held task and never replays the baseline', async () => {
	const {f,events,change,idle} = await watchMoves(3);
	const {setTimer} = attachMoveTimers(f,id(1));
	change(0,2);
	assert.ok(events.pendingMove(id(1)));
	await idle();
	assert.deepEqual(f.renames,[['task000.md','Archive/task000.md']]);
	const other = asAuto(f.rule,'earlier',{target:all,actions:[moveAction('Other')]});
	f.config.rules.unshift(other);
	events.configure(f.config.rules);
	await setTimer(null);
	await idle();
	assert.deepEqual(f.renames.at(-1),['task001.md','Archive/task001.md']);
	assert.equal(f.renames.length,2);
	events.dispose();
});

test('timer release merges into one open Auto confirmation and observes the current threshold', async () => {
	const {f,events,change,idle} = await watchMoves(7);
	const {setTimer} = attachMoveTimers(f,id(0));
	const opened = Promise.withResolvers(), decision = Promise.withResolvers(), updated = Promise.withResolvers();
	f.confirm = () => { opened.resolve(); return decision.promise; };
	f.ports.updateApproval = plan => updated.resolve(plan?.affectedTaskCount);
	change(0,7); await opened.promise;
	assert.equal(f.prompts[0][0].affectedTaskCount,6);
	await setTimer(null);
	assert.equal(await updated.promise,7);
	decision.resolve('apply');
	await idle();
	assert.equal(f.prompts.length,1);
	assert.equal(f.renames.length,7);
	events.dispose();
});

test('a timer starting during rename holds only the remaining fields and resumes at the new path once', async () => {
	for (const active of [id(0),id(14)]) {
		const f = await fixture({...notesFor(2),'task000.md':fileNote(0)+inline(id(14))},
			{policy:'none',rule:{actions:[moveAction(),action('status','Project.Finished')]}});
		const {setTimer} = attachMoveTimers(f,null);
		f.onRename = async (file, from) => {
			file.stat = {mtime:0,ctime:0,size:Buffer.byteLength(await f.read(file.path))};
			if (from !== 'task000.md') return;
			if (active === id(14)) f.tasks.get(active).primary.filePath=file.path;
			await setTimer(active);
		};
		const first = await f.run();
		assert.equal(first.applied,1);
		assert.deepEqual(first.moves,{moved:2,failures:[]});
		assert.deepEqual(f.writes,['Archive/task001.md']);
		assert.doesNotMatch(await f.read('Archive/task000.md'),/Finished/u);
		const [resumed] = await setTimer(null);
		assert.equal(resumed.applied,1);
		assert.match(await f.read('Archive/task000.md'),/Project.Finished/u);
		assert.equal(f.renames.length,2);
		assert.deepEqual(await setTimer(null),[]);
	}
});

test('a late timer resumes the full dependent status group without replaying either rename', async () => {
	for (const mode of ['manual','auto']) for (const start of [1,2]) {
		const f = await fixture({'A.md':fileNote(0,'blockedBy: [task001]\n'),'B.md':fileNote(1,'blocking: [task000]\n')},
			{policy:'none',rule:{mode,actions:[moveAction(),action('status','Project.Finished')]}});
		f.now=asOf;
		const watch = mode==='auto' ? watchCalendar(f) : undefined;
		const {setTimer} = attachMoveTimers(f,null);
		f.onRename = async file => {
			file.stat={mtime:0,ctime:0,size:Buffer.byteLength(await f.read(file.path))};
			if (f.renames.length===start) await setTimer(id(1));
		};
		const first = watch ? await f.auto(new Map([[ruleId,'all']])) : await f.run();
		assert.deepEqual(first.moves,{moved:start,failures:[]});
		assert.deepEqual(f.writes,[]);
		await setTimer(null);
		await watch?.idle();
		assert.equal(f.renames.length,2);
		for (const path of ['Archive/A.md','Archive/B.md']) assert.match(await f.read(path),/Project.Finished/u,mode+' '+path);
		watch?.events.dispose();
	}
});

test('one committed move and its fields do not trigger another move when indexing runs between the writes', async t => {
	const f = await moveFixture(1,'none',[moveAction('Important'),action('tags','ready')]);
	f.config.rules.push(asAuto(f.rule,'follow',{target:rootGroup('tags','tags','anyContains','ready'),actions:[moveAction('Second')]}));
	f.now=asOf;
	const {events,idle} = watchCalendar(f);
	const {files} = attachMoveTimers(f,null);
	const index = new OperonIndexer(f.app,{getSettings:()=>DEFAULT_SETTINGS});
	t.after(()=>{events.dispose();index.destroy();});
	const native = getNativePropertyIndex(f.app);
	await index.reindexCommittedMutationSources(['task000.md']);
	f.observeSource = createAutomationSourceObserver(index,events,files,new Set([id(0)]));
	events.ports.image = key => {
		const task = index.getTask(key);
		return task && automationTaskImage(task,native);
	};
	events.rebase();
	const refresh = f.refresh;
	t.after(index.subscribeIndexReconciliation(event=>events.reconcile(event.affectedOperonIds)));
	const updateStat = async file => { file.stat={mtime:0,ctime:0,size:Buffer.byteLength(await f.read(file.path))}; };
	f.onRename = async (file,previous) => {
		await updateStat(file);
		index.handleFileRename(previous,file.path);
		await new Promise(resolve=>setImmediate(resolve));
	};
	f.refresh = async (paths,renamedFrom) => {
		for (const path of renamedFrom.keys()) await updateStat(f.app.vault.getAbstractFileByPath(path));
		await refresh(paths,renamedFrom);
		await index.reindexCommittedMutationSources([...paths],{notify:false,requireAllSources:true,renamedFrom});
	};
	const result = await f.run();
	await idle();
	assert.equal(result.applied,1);
	assert.ok(!result.refreshPending);
	assert.match(await f.read('Important/task000.md'),/ready/u);
	assert.deepEqual(f.renames,[['task000.md','Important/task000.md']]);
});

test('excluded moves silently rebase dependent rules while an external deletion still triggers them', async () => {
	for (const when of ['during','after','mixed','external']) {
		const f = await fixture({'A.md':fileNote(1,'blockedBy: [task002]\n'),'B.md':fileNote(2,'status: Project.Finished\n'),'C.md':fileNote(3)},
			{policy:'none',settings:{excludedFolders:['Ignore']},rule:{target:rootGroup('description','text','is','B'),
				actions:[moveAction('Ignore'),action('tags','ready')]}});
		f.now=asOf;
		f.tasks.get(id(2)).checkbox='done';
		f.config.rules.push(asAuto(f.rule,'follow',{target:rootGroup('blockedBy','list','hasActiveBlockers'),actions:[moveAction('Blocking')]}));
		const {events,idle} = watchCalendar(f);
		const {files} = attachMoveTimers(f,null);
		const index = { getTask: key=>f.tasks.get(key), getTaskIdsInFileSnapshot: path => [...f.tasks.values()].filter(task =>
			task.primary.filePath === path).map(task=>task.operonId) };
		const observe = createAutomationSourceObserver(index,events,files,new Set([id(2)]));
		f.observeSource = (...args) => args[4]==='exit' ? observe(...args) : Promise.resolve(()=>{});
		const remove = () => {
			f.tasks.delete(id(2));
			f.reconciled?.({kind:'incremental',affectedOperonIds:[id(2)]});
			events.reconcile([id(2)]);
			if (when === 'mixed') {
				f.tasks.get(id(3)).tags=['unrelated'];
				events.reconcile([id(3)]);
			}
		};
		if (when === 'external') remove();
		else {
			if (when === 'during') f.onRename=remove;
			else f.refresh=remove;
			assert.equal((await f.run()).applied,1);
			assert.match(await f.read('Ignore/B.md'),/ready/u);
		}
		await idle();
		assert.deepEqual(f.renames,when==='external' ? [['A.md','Blocking/A.md']] : [['B.md','Ignore/B.md']],when);
		events.dispose();
	}
});

test('a move plus rename uses FileManager once and distinguishes whole-file links from a relocated inline block', async t => {
	const f = await fixture({'Before.md':fileNote(1)+inline(id(2)),'Mention.md':'[[Before#-'+id(2)+']]'},
		{policy:'none',rule:{actions:[moveAction(),action('description','After'),action('tags','ready')]}});
	f.app.metadataCache.resolvedLinks['Mention.md']={'Before.md':1};
	f.onRename = async () => {
		const note = f.app.vault.getAbstractFileByPath('Mention.md');
		await f.app.vault.process(note, text => text.replace('Before','After'));
	};
	const {files} = attachMoveTimers(f,null);
	const list = t.mock.method(f.app.vault,'getMarkdownFiles');
	assert.equal((await f.run()).applied,1);
	assert.deepEqual(f.renames,[['Before.md','Archive/After.md']]);
	assert.equal(await f.read('Mention.md'), '[[After#-'+id(2)+']]');
	assert.match(await f.read('Archive/After.md'), /ready/u);
	assert.equal(files.movedTogether(id(9),'Before.md','Archive/After.md'),false);
	assert.ok(files.movedTogether(id(2),'Before.md','Archive/After.md'));
	assert.equal(files.movedTogether(id(2),'Before.md','Archive/After.md'),false);
	assert.equal(f.tasks.get(id(2)).primary.filePath,'Archive/After.md');
	assert.equal(list.mock.callCount(),0);
});


test('a duplicate backlink outside the representative index still protects a companion status write', async () => {
	const f = await fixture({ 'Old/A.md': fileNote(0), 'Copy.md': inline(id(1)) + '[[Old/A]]', 'Last.md': inline(id(1)) },
		{ policy: 'none', rule: { actions: [moveAction(), action('status', 'Project.Finished')] } });
	f.app.metadataCache.resolvedLinks['Copy.md'] = { 'Old/A.md': 1 };
	f.onRename = () => f.app.vault.process(f.app.vault.getAbstractFileByPath('Copy.md'), text => text.replace('Old/A', 'Archive/A'));
	const result = await f.run();
	assert.deepEqual(f.renames, [['Old/A.md', 'Archive/A.md']]);
	assert.match(await f.read('Copy.md'), /Archive\/A/u);
	assert.equal(result.applied, 1);
	assert.match(await f.read('Archive/A.md'), /Project\.Finished/u);
});

test('FileManager may rewrite links in another indexed note without hiding concurrent edits', async t => {
	const mention = 'Refs/Mention.md';
	const original = inline(id(3))+'![[Before#-task002|Alias]] and [see](../Before.md#part)\n';
	const expected = original.replace('Before#','After#').replace('../Before.md','../Archive/After.md');
	for (const [kind,rewrite] of [
		['links',expected], ['text',expected+'User edit'], ['anchor',expected.replace('#part','#other')],
		['alias',expected.replace('Alias','Changed')], ['target',expected.replace('After#','Wrong#')],
		['task',expected.replace('[ ]','[x]')], ['relative',expected.replace('../Archive/','../')], ['ambiguous',expected],
	]) {
		const f = await fixture({'Before.md':fileNote(1)+inline(id(2)),[mention]:original,'Unrelated.md':inline(id(4))},
			{policy:'none',rule:{actions:[moveAction(),action('description','After'),action('tags','ready')]}});
		f.app.metadataCache.resolvedLinks[mention]={'Before.md':2};
		f.app.metadataCache.getFirstLinkpathDest = name => name==='After' ? f.app.vault.getAbstractFileByPath(kind==='ambiguous'?'Unrelated.md':'Archive/After.md') : null;
		f.localMoveInputs = true;
		const read = t.mock.method(f.app.vault,'read');
		const list = t.mock.method(f.app.vault,'getMarkdownFiles');
		f.onRename = async () => {
			await f.app.vault.process(f.app.vault.getAbstractFileByPath(mention),()=>rewrite);
			f.reconciled({kind:'incremental',affectedOperonIds:[id(3)]});
		};
		attachMoveTimers(f,null);
		const result = await f.run();
		assert.equal(list.mock.callCount(),0);
		assert.ok(!read.mock.calls.some(call=>call.arguments[0].path==='Unrelated.md'));
		assert.deepEqual(f.renames,[['Before.md','Archive/After.md']]);
		assert.equal(result.applied,Number(kind==='links'),kind);
		assert.equal((await f.read('Archive/After.md')).includes('ready'),kind==='links',kind);
		assert.equal(await f.read(mention),rewrite);
	}
});

test('a short link to a different file is not accepted when the intended destination is the vault root', async () => {
	const f = await fixture({'Old/Before.md':fileNote(1),'Refs/Mention.md':inline(id(2))+'[[Old/Before]]','Refs/After.md':'Other'},
		{policy:'none',rule:{actions:[rootMove(),action('description','After'),action('tags','ready')]}});
	f.app.metadataCache.resolvedLinks['Refs/Mention.md']={'Old/Before.md':1};
	f.app.metadataCache.getFirstLinkpathDest = () => f.app.vault.getAbstractFileByPath('Refs/After.md');
	f.onRename = () => f.app.vault.process(f.app.vault.getAbstractFileByPath('Refs/Mention.md'),text=>text.replace('Old/Before','After'));
	const result = await f.run();
	assert.equal(result.moves.moved,1);
	assert.equal(result.applied,0);
	assert.doesNotMatch(await f.read('After.md'),/ready/u);
});

test('a move-only run continues after reindexing an inline backlink outside its narrow inputs', async () => {
	const f = await fixture({'Old/A.md':fileNote(1),'Old/B.md':fileNote(2),'Mention.md':inline(id(3))+'[[Old/A]]'},
		{policy:'none',rule:{actions:[moveAction()]}});
	f.app.metadataCache.resolvedLinks['Mention.md']={'Old/A.md':1};
	f.onRename = async (file,from) => {
		if (from!=='Old/A.md') return;
		await f.app.vault.process(f.app.vault.getAbstractFileByPath('Mention.md'),text=>text.replace('Old/A','Archive/A'));
		f.reconciled({kind:'incremental',affectedOperonIds:[id(3)]});
	};
	assert.deepEqual((await f.run()).moves,{moved:2,failures:[]});
});

for (const moveOnly of [true,false]) test('native backlinks update observed tasks without starting Auto, move only='+moveOnly, async t => {
	const note = 'Mention.md';
	const f = await fixture({'Before.md':fileNote(1),[note]:inline(id(2),' [[Before]]')},
		{policy:'none',rule:{actions:moveOnly ? [moveAction()] : [moveAction(),action('description','After'),action('tags','ready')]}});
	f.app.metadataCache.resolvedLinks[note]={'Before.md':1};
	f.app.metadataCache.getFirstLinkpathDest = name => f.app.vault.getAbstractFileByPath(name+'.md') ?? null;
	const {files} = attachMoveTimers(f,null);
	const index = new OperonIndexer(f.app,{getSettings:()=>DEFAULT_SETTINGS});
	t.after(()=>index.destroy());
	const native = getNativePropertyIndex(f.app);
	await index.reindexCommittedMutationSources([note]);
	const queue = [];
	const {events,rule} = eventFixture({taskIds:()=>[id(2)],run:take=>new Promise(resolve=>queue.push(async()=>{ const batch=await take();resolve();return batch; })),
		image: key=>automationTaskImage(index.getTask(key),native),
		triggers:()=>()=>({matches:new Map([[id(2),true]]), previous:()=>false})});
	t.after(()=>events.dispose());
	events.configure([rule]);
	f.events=events;
	f.observeSource = createAutomationSourceObserver(index,events,files,new Set([id(1)]));
	const update = async edit => {
		const file = f.app.vault.getAbstractFileByPath(note);
		const value = await f.app.vault.process(file,edit);
		file.stat={mtime:file.stat.mtime+1,ctime:0,size:Buffer.byteLength(value)};
		await index.reindexCommittedMutationSources([note]);
		events.reconcile([id(2)]);
	};
	const destination = moveOnly ? 'Archive/Before' : 'Archive/After';
	f.onRename = () => update(text=>text.replace('Before',destination));
	assert.equal((await f.run()).applied,1);
	assert.ok(events.known.get(id(2)).core.includes(destination));
	assert.equal((await queue.shift()()).rules.size,0);
	await update(text=>text.replace(destination,'User change'));
	assert.deepEqual([...(await queue.shift()()).rules.get(rule.id)],[id(2)]);
});

test('two File Tasks can move in either order when FileManager rewrites a link in the next source', async () => {
	for (const first of ['A','B']) {
		const A = fileNote(1), B = fileNote(2)+'[[Old/A#Section]]\n';
		const f = await fixture(first==='A' ? {'Old/A.md':A,'Old/B.md':B} : {'Old/B.md':B,'Old/A.md':A},
			{policy:'none',rule:{actions:[moveAction(),action('tags','ready')]}});
		f.app.metadataCache.resolvedLinks['Old/B.md']={'Old/A.md':1};
		const referrer = f.app.vault.getAbstractFileByPath('Old/B.md');
		f.onRename = async (file,from) => {
			if (from!=='Old/A.md') return;
			const text = await f.app.vault.process(referrer, value=>value.replace('Old/A','Archive/A'));
			referrer.stat={mtime:0,ctime:0,size:Buffer.byteLength(text)};
		};
		const result = await f.run();
		assert.deepEqual(result.moves,{moved:2,failures:[]},first);
		assert.equal(result.applied,2);
		assert.match(await f.read('Archive/B.md'),/\[\[Archive\/A#Section\]\]/u);
		assert.match(await f.read('Archive/B.md'),/ready/u);
	}
});

test('a concurrent edit to a monitored task is not mistaken for a native backlink update', async () => {
	const f = await fixture({'Before.md':fileNote(1),'Other.md':inline(id(2))+'[[Before]]'},
		{policy:'none',rule:{actions:[moveAction(),action('tags','ready')]}});
	f.app.metadataCache.resolvedLinks['Other.md']={'Before.md':1};
	f.onRename = () => f.app.vault.process(f.app.vault.getAbstractFileByPath('Other.md'), text => text+'User edit');
	await f.run();
	assert.doesNotMatch(await f.read('Archive/Before.md'), /ready/u);
	assert.match(await f.read('Other.md'), /User edit/u);
});

function routerFixture(t, f, terminal = false) {
	const pending = new Map();
	let serial = 0;
	t.mock.method(globalThis.activeWindow,'setTimeout',cb => { pending.set(++serial,cb); return serial; });
	t.mock.method(globalThis.activeWindow,'clearTimeout',key => pending.delete(key));
	const settings = { ...DEFAULT_SETTINGS, fileTaskArchiveFolder:'Finished',
		pipelines: ['First','Second'].map(name=>({ id:name,name,statuses:[{label:'Open'},{label:'Done'}] })),
		fileTaskPipelineLocations: ['First','Second'].map(pipelineId=>({ pipelineId,folder:'Inbox' })) };
	const task = f.tasks.get(id(0));
	task.fieldValues.status = 'First.'+(terminal ? 'Done' : 'Open');
	if (terminal) task.checkbox='done';
	const before = structuredClone(task);
	before.checkbox='open'; before.fieldValues.status='';
	const index = { getTask:key=>f.tasks.get(key), hasDuplicateOperonIdConflict:()=>false };
	const {files} = attachMoveTimers(f,null,settings);
	const options = {automationOwns: task=>files.owns(task)||f.events?.pendingMove(task.operonId),
		isPeriodicContainer:()=>false};
	const archive = new FileTaskArchiver(f.app,index,()=>settings,options);
	const pipeline = new FileTaskPipelineMover(f.app,index,()=>settings,options);
	t.after(()=>{ archive.destroy(); pipeline.destroy(); });
	const drain = async () => {
		for (const [key,cb] of pending) { pending.delete(key); cb(); }
		await Promise.all([...archive.serialByTaskId.values(), ...pipeline.serialByTaskId.values()]);
	};
	return {archive,pipeline,files,settings,task,before,drain,pending};
}

for (const same of [true,false]) test('Router retains the companion status after a move, same folder='+same, async t => {
	const f = await fixture({[same?'Important/task000.md':'task000.md']:fileNote(0)},
		{policy:'none',rule:{actions:[moveAction('Important'),action('status','Project.Finished')]}});
	const {archive,pipeline,files,task,drain} = routerFixture(t,f);
	task.fieldValues.status='';
	const before = structuredClone(task);
	const index = new OperonIndexer(f.app,{getSettings:()=>DEFAULT_SETTINGS});
	t.after(()=>index.destroy());
	f.observeSource = createAutomationSourceObserver(index,undefined,files,new Set([id(0)]));
	const refresh = f.refresh;
	f.refresh = async (paths,renamed) => {
		if (!same) {
			task.primary.filePath='Important/task000.md';
			pipeline.scheduleForIndexedChange(before,task);
		}
		await refresh(paths,renamed);
	};
	assert.equal((await f.run()).applied,1);
	assert.equal(task.fieldValues.status,'Project.Finished');
	assert.ok(files.owns(task));
	archive.scheduleForIndexedChange(before,task);
	await drain();
	assert.deepEqual(f.renames,same ? [] : [['task000.md','Important/task000.md']]);
	task.fieldValues.status='First.Open';
	task.checkbox='open';
	assert.equal(files.owns(task),false);
});

for (const terminal of [false,true]) test('Router respects an Automation dismissal in either scheduling order, terminal='+terminal, async t => {
	const f = await fixture({'task000.md':fileNote(0)}, {policy:'none',rule:{actions:[moveAction('Important')]}});
	const {archive,pipeline,files,task,before,drain,settings} = routerFixture(t,f,terminal);
	const router = terminal ? archive : pipeline;
	router.scheduleForIndexedChange(before,task);
	f.config.moveConfirmation='always';
	f.confirm=async () => { await drain(); assert.deepEqual(f.renames,[]); return 'dismiss'; };
	assert.equal((await f.run()).status,'dismissed');
	assert.ok(files.owns(task));
	const same = structuredClone(task);
	task.tags.push('edited');
	task.description='Minor edit';
	router.scheduleForIndexedChange(same,task);
	archive.scheduleAfterTimerFinalized(task.operonId);
	await drain();
	assert.deepEqual(f.renames,[]);
	if (terminal) {
		settings.fileTaskArchiveFolder='Updated';
		archive.scheduleForIndexedChange(null,task);
		await drain();
		assert.deepEqual(f.renames,[['task000.md','Updated/task000.md']]);
	} else {
		task.fieldValues.status='Second.Open';
		assert.equal((await pipeline.settleForIndexedChange(same,task,()=>true)).ok,true);
		assert.deepEqual(f.renames,[['task000.md','Inbox/task000.md']]);
	}
});

test('two new Auto entries outrank the Router in both event orders and share one move', async t => {
	const {f,events,change,idle} = await watchMoves(1);
	const {pipeline,task,before,drain} = routerFixture(t,f);
	const lower = asAuto(f.rule,'lower',{actions:[moveAction('Other'),action('tags','recorded')]});
	f.config.rules.push(lower);
	events.configure(f.config.rules);
	f.config.moveConfirmation = 'always';
	pipeline.scheduleForIndexedChange(before,task);
	const next = fileNote(0,'status: First.Open\ntags: [eligible]\n');
	await f.editFile('task000.md',next);
	f.app.vault.getAbstractFileByPath('task000.md').stat.size = Buffer.byteLength(next);
	await f.reindexYaml(id(0));
	change(0,1);
	f.confirm = async () => {
		await drain();
		assert.equal(f.renames.length,0);
		return 'apply';
	};
	await idle();
	pipeline.scheduleForIndexedChange(before,task);
	await drain();
	assert.equal(f.prompts.length,1);
	assert.deepEqual(f.renames,[['task000.md','Archive/task000.md']]);
	assert.match(await f.read('Archive/task000.md'),/recorded/u);
	events.dispose();
});

test('Router defers an immediate Pool transition to a not-yet-planned Auto entry, then sees the new cause only',async t=>{
	const {f,events,change,idle}=await watchMoves(1);
	const {pipeline,task,before,files}=routerFixture(t,f);
	const next=fileNote(0,'status: First.Open\ntags: [eligible]\n');
	await f.editFile('task000.md',next);
	f.app.vault.getAbstractFileByPath('task000.md').stat.size=Buffer.byteLength(next);
	await f.reindexYaml(id(0));
	assert.equal(task.fieldValues.status,'First.Open');
	change(0,1);
	assert.ok(events.pendingMove(id(0)));
	const result=await pipeline.settleForIndexedChange(before,task,()=>true);
	assert.deepEqual(result,{ok:true});
	await idle();
	assert.deepEqual(f.renames,[['task000.md','Archive/task000.md']]);
	assert.ok(files.owns(task));
	assert.ok(files.owns(before),'late stale notification does not supersede the latest decision');
	assert.ok(files.owns(task));
	events.dispose();
});

test('archive ignores path-only updates but still handles conversion to terminal YAML and cancellation during folder creation',async t=>{
	const f=await moveFixture(1);
	const {archive,files,task,drain,pending}=routerFixture(t,f,true);
	const previous=structuredClone(task);
	previous.primary.filePath='old.md';
	archive.scheduleForIndexedChange(previous,task);
	assert.equal(pending.size,0);
	previous.primary.format='inline';
	archive.scheduleForIndexedChange(previous,task);
	assert.equal(pending.size,1);
	const mkdir=f.app.vault.createFolder;
	f.app.vault.createFolder=async path=>{ files.claim(task); return mkdir(path); };
	await drain();
	assert.deepEqual(f.renames,[]);
});

test('archive accepts a concurrent folder on disk while the vault cache catches up', async t => {
	const f = await moveFixture(1);
	const { archive, task, before, drain } = routerFixture(t, f, true);
	const create = f.app.vault.createFolder;
	const lookup = f.app.vault.getAbstractFileByPath;
	f.app.vault.createFolder = async name => {
		await create(name);
		f.app.vault.getAbstractFileByPath = path => path === name ? null : lookup(path);
		throw Error('concurrent folder creation');
	};
	archive.scheduleForIndexedChange(before, task);
	await drain();
	assert.deepEqual(f.renames, [['task000.md', 'Finished/task000.md']]);
});

test('a concurrent pipeline move loses permission across an awaited folder creation',async t=>{
	const f=await moveFixture(1);
	const {pipeline,files,task,before,drain}=routerFixture(t,f);
	const mkdir=f.app.vault.createFolder;
	f.app.vault.createFolder=async path=>{ files.claim(task); return mkdir(path); };
	pipeline.scheduleForIndexedChange(before,task);
	await drain();
	assert.ok(files.owns(task));
	assert.deepEqual(f.renames,[]);
});

test('unchanged and occupied paths both keep Router out, until a new archive state',async t=>{
	const f=await fixture({'Archive/task000.md':fileNote(0),'task001.md':fileNote(1),'Archive/task001.md':'occupied'},
		{policy:'none',rule:{actions:[moveAction()]}});
	const {archive,task,files,drain}=routerFixture(t,f);
	const out=await f.run();
	assert.deepEqual(out.plan.fileMoves.map(move=>move.status),['unchanged','occupied']);
	assert.ok(files.owns(f.tasks.get(id(1))));
	assert.ok(files.owns(task));
	const before=structuredClone(task);
	task.checkbox='done';
	archive.scheduleForIndexedChange(before,task);
	await drain();
	assert.deepEqual(f.renames,[['Archive/task000.md','Finished/task000.md']]);
});

test('a timer starting mid-batch holds its file without dropping independent work or replaying committed moves',async()=>{
	const f=await moveFixture(3,'none',[moveAction(),action('tags','ready')]);
	const {setTimer}=attachMoveTimers(f,null);
	f.onRename=()=>{ if (f.renames.length===1) return setTimer(id(2)); };
	const result=await f.run();
	assert.equal(result.applied,2);
	assert.deepEqual(f.writes,['Archive/task000.md','Archive/task001.md']);
	assert.equal((await setTimer(null))[0].applied,1);
	assert.equal(f.renames.length,3);
});

test('changing the active file mid-batch resumes the first file while the second one waits', async () => {
	const f = await moveFixture(3);
	const {setTimer} = attachMoveTimers(f,id(0));
	f.onRename = () => { if (f.renames.length === 1) return setTimer(id(2)); };
	assert.equal((await f.run()).applied,1);
	await setTimer(id(2));
	assert.deepEqual(f.renames,[['task001.md','Archive/task001.md'],['task000.md','Archive/task000.md']]);
	await setTimer(null);
	assert.equal(f.renames.length,3);
});

test('a timed Auto move still respects a manual relocation during its resumed approval',async()=>{
	const {f,events,change,idle}=await watchMoves(1);
	const {setTimer}=attachMoveTimers(f,id(0));
	f.config.moveConfirmation='always';
	change(0,1); await idle();
	f.confirm=async()=>{
		assert.equal(f.prompts.length,1);
		await f.app.vault.createFolder('User');
		await f.app.fileManager.renameFile(f.app.vault.getAbstractFileByPath('task000.md'),'User/task000.md');
		f.tasks.get(id(0)).primary.filePath='User/task000.md';
		return 'apply';
	};
	await setTimer(null); await idle();
	assert.equal(f.prompts.length,1);
	assert.deepEqual(f.renames,[['task000.md','User/task000.md']]);
	events.dispose();
});

test('several pending Auto matches for one file retain compatible fields and share one destination',async()=>{
	const {f,events,change,idle}=await watchMoves(1);
	const {setTimer}=attachMoveTimers(f,id(0));
	const extra=asAuto(f.rule,'extra',{target:rootGroup('tags','tags','anyContains','second'),
		actions:[moveAction('Other'),action('tags','processed')]});
	f.config.rules.push(extra);
	events.configure(f.config.rules);
	change(0,1); await idle();
	f.tasks.get(id(0)).tags.push('second');
	events.reconcile([id(0)]); await idle();
	assert.equal(f.writes.length,0);
	f.tasks.get(id(0)).tags=[];
	const updated=fileNote(0,'tags: [eligible, second]\n');
	await f.editFile('task000.md',updated);
	f.app.vault.getAbstractFileByPath('task000.md').stat.size=Buffer.byteLength(updated);
	await f.reindexYaml(id(0));
	await setTimer(null); await idle();
	assert.deepEqual(f.renames,[['task000.md','Archive/task000.md']]);
	assert.match(await f.read('Archive/task000.md'),/processed/u);
	events.dispose();
});

test('move preview reuses six unchanged sources for unrelated events and reads again under lock', async t => {
	const { f, events, change, idle } = await watchMoves(7);
	const opened = Promise.withResolvers(), decision = Promise.withResolvers();
	const reads = t.mock.method(f.app.vault, 'read');
	f.confirm = () => { opened.resolve(); return decision.promise; };
	const updates = t.mock.fn();
	f.ports.updateApproval = updates;
	change(0, 6);
	await opened.promise;
	assert.equal(reads.mock.callCount(), 6);
	for (let i = 0; i < 3; i++) {
		f.tasks.get(id(6)).description = 'unrelated ' + i;
		events.reconcile([id(6)]);
		await new Promise(resolve => setImmediate(resolve));
	}
	assert.equal(reads.mock.callCount(), 6);
	assert.equal(updates.mock.callCount(), 0);
	decision.resolve('apply');
	await idle();
	assert.ok(reads.mock.callCount() >= 12);
	assert.equal(f.renames.length, 6);
	events.dispose();
});

test('move preview checks the current source identity and occupancy before reusing a displayed plan', async () => {
	for (const reason of ['source', 'occupied']) {
		const { f, events, change, idle } = await watchMoves(7);
		const opened = Promise.withResolvers(), decision = Promise.withResolvers();
		f.confirm = () => { opened.resolve(); return decision.promise; };
		const updates = [];
		f.ports.updateApproval = plan => { updates.push(plan?.affectedTaskCount); decision.resolve('dismiss'); };
		change(0, 6);
		await opened.promise;
		const vault = f.app.vault;
		if (reason === 'source') {
			const file = vault.getAbstractFileByPath('task000.md');
			file.stat.mtime++;
			await f.reindexYaml(id(0));
			f.tasks.get(id(0)).tags = ['eligible'];
		} else {
			const get = vault.getAbstractFileByPath;
			vault.getAbstractFileByPath = path => path === 'Archive/task000.md' ? new TFile(path) : get(path);
		}
		f.tasks.get(id(6)).description = 'unrelated';
		events.reconcile([id(6)]);
		await idle();
		assert.deepEqual(updates, [reason === 'source' ? 6 : 5], reason);
		assert.deepEqual(f.renames, []);
		events.dispose();
	}
});

test('move settings validation stays bounded as the batch grows, including companion fields', async t => {
	for (const actions of [[moveAction()], [moveAction(), action('tags', 'ready')]]) {
		const f = await moveFixture(100, 'none', actions);
		f.ports.settingsRevision = () => f.config;
		const reads = t.mock.method(f.ports, 'settings');
		const result = await f.run();
		assert.equal(result.moves.moved, 100);
		assert.equal(f.writes.length, actions.length > 1 ? 100 : 0);
		assert.equal(reads.mock.callCount(), 3);
	}
});

test('locked move guards respect withdrawn triggers and changes to rule priority', async () => {
	for (const reason of ['withdrawn', 'priority']) {
		const f = await moveFixture(3, 'none', [moveAction(), action('tags', 'ready')]);
		f.rule.mode = 'auto';
		const lower = asAuto(f.rule, 'second', { actions: [moveAction('Other')] });
		f.config.rules.push(lower);
		let saved = f.config;
		f.ports.settings = () => readAutomationRules(saved);
		f.ports.settingsRevision = () => saved;
		const triggers = new Map([[ruleId, 'all'], [lower.id, 'all']]);
		f.onRename = () => {
			if (f.renames.length !== 1) return;
			if (reason === 'withdrawn') triggers.delete(ruleId);
			else saved = { ...saved, rules: [lower, f.rule] };
		};
		await f.auto(triggers);
		assert.equal(f.renames.length, 1, reason);
		assert.equal(f.writes.length, 0, reason);
	}
});

test('locked move guards revalidate replacement settings and lifecycle during a batch', async () => {
	for (const reason of ['name', 'limit', 'change', 'midnight', 'unload']) {
		const f = await moveFixture(3, 'none', [moveAction(), action('tags', 'ready')]);
		let saved = f.config;
		f.ports.settings = () => readAutomationRules(saved);
		f.ports.settingsRevision = () => saved;
		f.onRename = () => {
			if (f.renames.length !== 1) return;
			if (reason === 'midnight') f.now = '2026-11-21T00:00:00';
			else if (reason === 'unload') f.ports.available = () => false;
			else {
				saved = structuredClone(saved);
				if (reason === 'name') saved.rules[0].name = 'Renamed';
				if (reason === 'limit') saved.moveConfirmation = 1;
				if (reason === 'change') saved.rules[0].actions[0] = moveAction('Elsewhere');
			}
		};
		await f.run();
		assert.equal(f.renames.length, reason === 'name' ? 3 : 1, reason);
		assert.equal(f.writes.length, reason === 'name' ? 3 : 0, reason);
	}
});

test('live approval merges new entries, stays required after shrinking and closes only at zero', async () => {
	for (const final of [8,4,0]) {
		const {f,events,change,idle} = await watchMoves(8);
		const opened = Promise.withResolvers(), decision = Promise.withResolvers();
		let updated = Promise.withResolvers();
		f.confirm = () => { opened.resolve(); return decision.promise; };
		f.ports.updateApproval = plan => {
			updated.resolve(plan?.affectedTaskCount ?? 0);
			if (!plan) decision.resolve('dismiss');
		};
		const update = async (from,to,on,expected) => {
			change(from,to,on);
			assert.equal(await updated.promise,expected);
			assert.equal(f.renames.length,0);
			updated = Promise.withResolvers();
		};
		change(0,6); await opened.promise;
		assert.equal(f.prompts[0][0].affectedTaskCount,6);
		await update(6,8,true,8);
		if (final<8) await update(4,8,false,4);
		if (!final) await update(0,4,false,0);
		else decision.resolve('apply');
		await idle();
		assert.equal(f.prompts.length,1);
		assert.equal(f.renames.length,final);
		events.dispose();
	}
});

test('same count with changed members, target or source identity requires fresh consent', async () => {
	for (const reason of ['membership','target','file']) {
		const f = await moveFixture(2);
		f.config.moveConfirmation = 'always';
		f.rule.target = rootGroup('tags','tags','anyContains','eligible');
		f.tasks.get(id(0)).tags = ['eligible'];
		f.confirm = () => {
			if (f.prompts.length===2) return 'dismiss';
			if (reason==='membership') {
				f.tasks.get(id(0)).tags=[];
				f.tasks.get(id(1)).tags=['eligible'];
			} else if (reason==='target') f.rule.actions=[moveAction('New')];
			else {
				const vault=f.app.vault, get=vault.getAbstractFileByPath;
				const replacement = Object.assign(new TFile('task000.md'),{stat:{...get('task000.md').stat}});
				vault.getAbstractFileByPath=name=>name===replacement.path ? replacement : get(name);
			}
			return 'apply';
		};
		assert.equal((await f.run()).status,'dismissed');
		assert.deepEqual(f.prompts.map(([plan])=>plan.affectedTaskCount),[1,1]);
		assert.deepEqual(f.renames,[]);
	}
});

test('renaming a move rule retains the queued batch and its consent threshold without adding baseline matches', async () => {
	for (const edit of ['name', 'target', 'disable', 'delete']) {
		const { f, events, change, idle, visible, results } = await watchMoves(7);
		visible(false); change(0, 6); await idle();
		assert.equal(results.at(-1).status, 'deferred');
		const next = { ...f.rule, name: 'Updated' };
		if (edit === 'target') next.actions = [moveAction('Other')];
		if (edit === 'disable') next.active = false;
		f.config.rules = edit === 'delete' ? [] : [next];
		events.configure(f.config.rules);
		change(4, 6, false); await idle();
		assert.equal(f.renames.length, 0);
		visible(true); await idle();
		assert.deepEqual(f.prompts.map(([plan, rules]) => [plan.affectedTaskCount, rules[0].name]), edit === 'name' ? [[4, 'Updated']] : [], edit);
		assert.equal(f.renames.length, edit === 'name' ? 4 : 0, edit);
		events.dispose();
	}
});

test('renaming a move rule while confirming or writing preserves one approval and rechecks the rule body', async () => {
	for (const timing of ['opening', 'writing', 'changed', 'deactivate']) {
		const { f, events, change, idle, results } = await watchMoves(6);
		const edit = () => {
			f.config.rules = [{ ...f.rule, name: 'New title', actions: timing === 'changed' ? [moveAction('Other')] : f.rule.actions }];
			events.configure(f.config.rules);
		};
		f.confirm = () => {
			if (f.prompts.length > 1) return 'dismiss';
			if (timing !== 'writing') edit();
			return timing === 'deactivate' ? 'deactivate' : 'apply';
		};
		f.onRename = () => { if (timing === 'writing' && f.renames.length === 1) edit(); };
		change(0, 6); await idle();
		assert.equal(f.prompts.length, 1, timing);
		assert.equal(f.renames.length, ['opening', 'writing'].includes(timing) ? 6 : 0, timing);
		if (timing === 'deactivate') {
			assert.equal(f.config.rules[0].active, false);
			assert.deepEqual(results.at(-1).names, ['New title']);
		}
		events.dispose();
	}
});

test('an in-flight approval refresh uses the latest move rule name for the expanded batch', async () => {
	const { f, events, change, idle } = await watchMoves(7);
	const opened = Promise.withResolvers(), decision = Promise.withResolvers();
	f.confirm = () => { opened.resolve(); return decision.promise; };
	const updates = [];
	f.ports.updateApproval = (plan, rules) => {
		updates.push([plan?.affectedTaskCount, rules[0]?.name]);
		decision.resolve('apply');
	};
	change(0, 6);
	await opened.promise;
	f.onPrepare = () => {
		f.onPrepare = undefined;
		f.config.rules = [{ ...f.rule, name: 'Updated during refresh' }];
		events.configure(f.config.rules);
	};
	change(6, 7);
	await idle();
	assert.deepEqual(updates, [[7, 'Updated during refresh']]);
	assert.equal(f.prompts.length, 1);
	assert.equal(f.renames.length, 7);
	events.dispose();
});

test('renaming a move rule preserves pending events, explicit save requests and index retries', async t => {
	t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: new Date(asOf) });
	t.mock.method(globalThis.activeWindow, 'setTimeout', globalThis.setTimeout);
	t.mock.method(globalThis.activeWindow, 'clearTimeout', globalThis.clearTimeout);
	for (const phase of ['pending', 'saved', 'retry']) {
		const { f, events, change, idle, results } = await watchMoves(2);
		if (phase === 'retry') f.staleIndex = true;
		change(0, 1);
		if (phase === 'saved') {
			f.tasks.get(id(1)).tags = ['eligible'];
			events.requestSavedRule(f.rule);
		}
		if (phase === 'retry') {
			await idle(); assert.equal(results.at(-1).status, 'deferred');
			f.staleIndex = false;
		}
		f.config.rules = [{ ...f.rule, name: 'New title' }];
		events.configure(f.config.rules);
		if (phase === 'retry') t.mock.timers.tick(400);
		await idle();
		assert.deepEqual(f.renames.map(([from]) => from), phase === 'saved' ? ['task000.md', 'task001.md'] : ['task000.md'], phase);
		events.dispose();
	}
});

test('five background moves proceed, six wait for focus and remain pending after shrink', async () => {
	for (const count of [5,6]) {
		const {f,events,change,idle,visible,results} = await watchMoves(count);
		visible(false); change(0,count); await idle();
		assert.equal(f.prompts.length,0);
		assert.equal(f.renames.length,count===5?5:0);
		if (count===6) {
			assert.equal(results[0].status,'deferred');
			change(4,6,false); await idle();
			assert.equal(f.renames.length,0);
			visible(true); await idle();
			assert.equal(f.prompts.length,1);
			assert.equal(f.renames.length,4);
		}
		events.dispose();
	}
});

test('backgrounding an open prompt retains consent requirements, disabling and disposal discard it', async () => {
	for (const mode of ['return','disable','dispose']) {
		const {f,events,change,idle,visible} = await watchMoves(6);
		f.confirm = () => { visible(false); return 'background'; };
		change(0,6); await idle();
		assert.equal(f.renames.length,0);
		if (mode==='disable') { f.rule.active=false; events.configure(f.config.rules); }
		if (mode==='dispose') events.dispose();
		change(4,6,false); await idle();
		f.confirm = () => 'dismiss';
		visible(true); await idle();
		assert.deepEqual(f.prompts.map(([plan])=>plan.affectedTaskCount),mode==='return'?[6,4]:[6]);
		visible(true); await idle();
		assert.equal(f.renames.length,0);
		assert.equal(f.prompts.length,mode==='return'?2:1);
		events.dispose();
	}
});

test('new entries before a write take the whole run over the limit, no first five escape', async () => {
	for (const arrival of [1,2]) {
		const {f,events,change,idle} = await watchMoves(6);
		let pass = 0;
		f.onPrepare=()=>{ if (++pass===arrival) change(5,6); };
		f.confirm=()=> 'dismiss';
		change(0,5); await idle();
		assert.deepEqual(f.prompts.map(([plan])=>plan.affectedTaskCount),[6]);
		assert.equal(f.renames.length,0);
		events.wake(); await idle();
		assert.equal(f.prompts.length,1);
		events.dispose();
	}
});

test('index settlement during live approval retains the pending identities and the consent requirement', async () => {
	const {f,events,change,idle} = await watchMoves(7);
	const opened = Promise.withResolvers(), decision = Promise.withResolvers();
	f.confirm = () => { opened.resolve(); return decision.promise; };
	f.ports.updateApproval = plan => { if (!plan) decision.resolve('dismiss'); };
	let retry;
	f.ports.deferIndexRetry = (batch,shown) => { retry = {ids:[...batch.rules.get(ruleId)],shown}; return true; };
	change(0,6); await opened.promise;
	f.known=false;
	change(6,7); await idle();
	assert.deepEqual(retry,{ids:Array.from({length:7},(_,i)=>id(i)),shown:true});
	assert.equal(f.renames.length,0);
	events.dispose();
});

test('reordering two triggered move rules during the last disk check cannot apply the previous winner', async () => {
	const f = await moveFixture(1);
	f.rule.mode='auto';
	const lower = asAuto(f.rule,'second',{actions:[moveAction('Other')]});
	f.config.rules.push(lower);
	const read = f.app.vault.adapter.stat;
	let changed=false;
	f.app.vault.adapter.stat=async name => {
		if (!changed) { changed=true; f.config.rules.reverse(); }
		return read(name);
	};
	const result = await f.auto(new Map([[ruleId,'all'],[lower.id,'all']]));
	assert.equal(result.applied,0);
	assert.deepEqual(f.renames,[]);
});

test('a pin change during locked preparation invalidates a move even when the file is unchanged', async () => {
	const f = await moveFixture(1);
	f.rule.scope = rootGroup('pinned','pinned','isPinned');
	await f.pins.toggle(id(0));
	let calls=0;
	f.onPrepare = async () => { if (++calls===2) await f.pins.toggle(id(0)); };
	const result = await f.run();
	assert.equal(result.reason,'index-pending');
	assert.equal(f.renames.length,0);
});

test('a moving relationship group retains the moves and rolls back dependent fields on failure', async () => {
	const files = {'A.md':fileNote(0,'blockedBy: [task001]\n'),'B.md':fileNote(1,'blocking: [task000]\n')};
	const f = await fixture(files,{policy:'none',rule:{actions:[moveAction(),action('status','Project.Finished')]}});
	f.reject='Archive/B.md';
	const result = await f.run();
	assert.equal(result.moves.moved,2);
	assert.equal(result.applied,0);
	assert.equal(result.uncertain,0);
	for (const [file,original] of Object.entries(files)) assert.equal(await f.read('Archive/'+file),original);
	assert.deepEqual(result.moves.failures.map(failure=>failure.path).sort(),['Archive/A.md','Archive/B.md']);
});

for (const format of ['inline', 'yaml']) test('trigger pool: only a new Football task enters the action plan for ' + format, async t => {
	const note = (i, type, scheduled) => format === 'inline'
		? inline(id(i), ' {{taskType:: ' + type + '}} {{dateScheduled:: ' + scheduled + '}}')
		: fileNote(i, 'taskType: ' + type + '\ndateScheduled: ' + scheduled + '\n');
	const files = Object.fromEntries(Array.from({ length: 101 }, (_, i) =>
		[id(i) + '.md', note(i, i ? 'Football' : 'Music', '2026-11-20')]));
	const f = await fixture(files, { policy: 'none', rule: {
		mode: 'auto', scope: rootGroup('checkbox', 'checkbox', 'isOpen'),
		target: rootGroup('taskType', 'text', 'is', 'Football'),
		actions: [action('taskIcon', 'lucide-star'), action('taskColor', '#445566'),
			action('status', 'Project.Planned'), action('priority', 'High')],
	} });
	f.now = asOf;
	const { events, results, idle } = watchCalendar(f);
	t.after(() => events.dispose());
	const change = async (i, type) => {
		const before = structuredClone(f.tasks.get(id(i)));
		await f.editFile(id(i) + '.md', note(i, type, '2026-11-21'));
		await (format === 'inline' ? f.reindexInline : f.reindexYaml)(id(i));
		events.reconcile([id(i)], false, id(i) + '.md', [{ before, after: f.tasks.get(id(i)) }]);
		await idle();
	};
	await change(1, 'Football');
	assert.equal(results.length, 0, 'a date-only edit must not queue Auto');
	assert.deepEqual(f.writes, []);
	await change(0, 'Football');
	assert.equal(results.length, 1);
	assert.deepEqual(results[0].plan.rules[0].directTaskIds, [id(0)]);
	assert.deepEqual(f.writes, [id(0) + '.md']);
	const saved = await f.read(id(0) + '.md');
	for (const expected of [/taskIcon::? star/u, /taskColor::? ["#]*445566/u, /status::? Project\.Planned/u, /priority::? High/u]) assert.match(saved, expected);
	assert.equal(await f.read(id(2) + '.md'), files[id(2) + '.md']);
});

function triggerFixture(today = () => asOf.slice(0, 10)) {
	const data = new Map(), reads = [];
	const task = (key, type = 'Music', tags = []) => ({ operonId: key, description: key, checkbox:'open', tags,
		primary: { filePath: key + '.md', format: 'inline' }, fieldValues: { taskType: type } });
	data.set('a', task('a'));
	const f = eventFixture({
		taskIds: () => data.keys(), today,
		image: id => data.has(id) ? {core: JSON.stringify(data.get(id)), task: structuredClone(data.get(id))} : undefined,
		triggers: (rules, ids, day) => {
			reads.push([rules.map(r => r.id), ids && [...ids]]);
			return prepareAutomationTriggers({
				tasks: ids ? [...ids].map(key => data.get(key)).filter(Boolean) : [...data.values()],
				asOf: day, settings: DEFAULT_SETTINGS, unavailableIds: new Set(), pins: new Set(),
				conditionFields: new Map([['taskType','text'],['description','text'],['tags','tags'],['dateDue','date'],['blockedBy','list'],['checkbox','checkbox']]),
			});
		},
	});
	const edit = (key, draft) => {
		const before = data.get(key);
		if (draft) data.set(key, draft);
		else data.delete(key);
		f.events.reconcile([key], false, key + '.md', [{ before: before ?? null, after: draft ?? null }]);
	};
	const football = { ...f.rule, scope:rootGroup('checkbox','checkbox','isOpen'), target:rootGroup('taskType','text','is','Football') };
	return {...f, football, data, reads, task, edit};
}

test('the trigger pool ignores Scope, manual, inactive and empty rules and drops the last subscriber', async t => {
	const {events, runs, batches, football, reads, data, task, edit, settle} = triggerFixture();
	t.after(() => events.dispose());
	const users = Array.from({length:100}, (_,i) => ({...football,id:String(i)}));
	const ignored = [{...football, mode:'manual',id:'manual'}, {...football, active:false,id:'inactive'}, {...football, target:all,id:'empty'}];
	events.configure([...users, ...ignored]);
	edit('a', {...task('a'), checkbox:'done', fieldValues:{taskType:'Music',dateScheduled:'2026-11-20'}});
	edit('a', task('a'));
	await settle();
	assert.deepEqual([reads.length, runs.length, batches.length], [0,0,0]);
	const last = users.at(-1);
	events.configure([users[0],last,...ignored]);
	edit('a', task('a','Football'));
	events.configure([last,...ignored]);
	await settle();
	assert.deepEqual(batches,[[[last.id,['a']]]]);
	edit('a', {...data.get('a'), checkbox:'done'});
	edit('a', task('a','Football'));
	events.configure(ignored);
	edit('a', task('a'));
	edit('b', task('b','Football'));
	await settle();
	assert.deepEqual([reads.length,runs.length,batches.length], [1,1,1]);
	assert.equal(events.byField.size, 0);
	events.requestSavedRule(ignored[2]); await settle();
	assert.deepEqual(batches[1], [['empty','all']]);
});

test('twenty independent rule IDs share a condition inside different groups for both task states', () => {
	const counts = {Music:0,Football:0};
	const row = type => ({operonId:'a',tags:[],description:'a',checkbox:'open',primary:{filePath:'a.md'},
		fieldValues:{ get taskType() { counts[type]++; return type; } }});
	const before = row('Music'), after = row('Football');
	const read = prepareAutomationTriggers({tasks:[after], asOf, settings:DEFAULT_SETTINGS, unavailableIds:new Set(),
		conditionFields:new Map([['taskType','text'], ['description','text']]), pins:new Set()});
	for (let i=0;i<20;i++) {
		const type = rootGroup('taskType','text','is','Football');
		type.children[0].id = 'leaf' + i;
		const target = i%2 ? {...all,logic:'any',children:[type,rootGroup('description','text','is','other'+i)]} : type;
		const result = read({id:String(i),target});
		assert.equal(result.matches.get('a'), true);
		assert.equal(result.previous(before), false);
	}
	assert.deepEqual(counts, {Music:1,Football:1});
	assert.equal(read({target:rootGroup('taskType','text','is','Music')}).matches.get('a'), false);
	assert.equal(counts.Football, 2);
});

test('nested All, Any and None enter only on a full edge, including new tasks and reversed edits', async t => {
	const {events, football, batches, task, edit, settle} = triggerFixture();
	t.after(() => events.dispose());
	const has = tag => rootGroup('tags','tags','anyContains',tag);
	const target = {...all,children:[{...all,logic:'any',children:[football.target,has('match')]},{...has('skip'),logic:'none'}]};
	events.configure([{...football,target}]);
	edit('a', task('a','Football'));
	edit('a', task('a'));
	await settle();
	assert.deepEqual(batches,[]);
	edit('a', task('a','Football'));
	edit('b', task('b','Music',['match']));
	edit('c', task('c','Football',['skip']));
	await settle();
	assert.deepEqual(batches,[[['r',['a','b']]]]);
	edit('a', task('a','Football',['match']));
	edit('b', undefined); edit('b',task('b','Music',['match']));
	events.reconcile(['a','b']);
	await settle();
	assert.equal(batches.length,1);
	edit('a',task('a','Music',['match','skip']));
	await settle();
	edit('a',task('a','Music',['match']));
	await settle();
	assert.deepEqual(batches[1],[['r',['a']]]);
});

test('ordinary Auto checks only new indirect dependency matches and ignores unrelated fields', async t => {
	const {events, football, data, reads, batches, task, edit, settle} = triggerFixture();
	t.after(() => events.dispose());
	data.set('b',task('b')); data.set('c',task('c'));
	data.get('a').fieldValues.blockedBy = 'b; c';
	const target = rootGroup('blockedBy','list','hasNoActiveBlockers');
	events.configure([{...football,target}]);
	reads.length=0;
	edit('c',task('c','Football')); await settle();
	assert.equal(reads.length,0);
	edit('b',{...task('b'),checkbox:'done'}); await settle();
	assert.deepEqual(batches,[]);
	edit('c',{...task('c'),checkbox:'done'}); await settle();
	assert.deepEqual(batches,[[['r',['a']]]]);
	edit('b',task('b')); await settle();
	edit('a',task('a')); await settle();
	assert.deepEqual(batches[1],[['r',['a']]]);
});

test('midnight and wake select only entrants and coalesce an overlapping field edit', async t => {
	let day = '2026-11-20';
	const {events, football, data, batches, task, edit, settle} = triggerFixture(()=>day);
	t.after(() => events.dispose());
	data.get('a').fieldValues.dateDue='2026-11-18';
	data.set('b',task('b')); data.get('b').fieldValues.dateDue='2026-11-20';
	const target = {...all, logic:'any', children:[football.target,rootGroup('dateDue','date','beforeToday')]};
	events.configure([{...football,target}]);
	events.wake(); events.wake(); await settle();
	day='2026-11-21';
	edit('b',task('b','Football')); events.wake(); await settle();
	day='2026-12-03'; events.wake(); await settle();
	assert.deepEqual(batches,[[['r','all']],[['r',['b']]]]);
});

test('an in-place aggregate patch with only an ID compares the previous observed fields', async t => {
	const task = {operonId:'a',description:'Aggregate',checkbox:'open',primary:{format:'inline',filePath:'A.md'},
		fieldValues:{totalDuration:'10'},tags:[]};
	const native = {getTask:()=>({properties:new Map(),available:true})};
	const {events, batches, settle, rule} = eventFixture({
		taskIds:()=>['a'], image:()=>automationTaskImage(task,native),
		triggers:()=>prepareAutomationTriggers({tasks:[task], asOf, settings:DEFAULT_SETTINGS, unavailableIds:new Set(),
			conditionFields:new Map([['totalDuration','number']]), pins:new Set()}),
	});
	t.after(()=>events.dispose());
	events.configure([{...rule,target:rootGroup('totalDuration','number','eq','20')}]);
	task.fieldValues.totalDuration='20'; events.reconcile(['a']); await settle();
	assert.deepEqual(batches,[[['r',['a']]]]);
	events.reconcile(['a']); await settle();
	assert.equal(batches.length,1);
});

test('local candidates stay separate when the same event also requires the dependency graph', async t => {
	const {events, data, batches, football, edit, task, settle} = triggerFixture();
	t.after(()=>events.dispose());
	data.set('b',task('b')); data.set('c',task('c'));
	data.get('a').fieldValues.blockedBy = 'b';
	const graph = {...football, id:'graph', target:rootGroup('blockedBy','list','hasNoActiveBlockers')};
	events.configure([football,graph]);
	edit('b',{...task('b'),checkbox:'done'});
	edit('c',task('c','Football'));
	await settle();
	assert.deepEqual(new Map(batches[0]), new Map([['graph',['a']],['r',['c']]]));
	const fresh = task('new','Football');
	data.set('new', fresh); events.reconcile(['new'], false, 'new.md', []); await settle();
	assert.equal(batches.length,1);
});

test('a late source rechecks the full initial group before the first write and omits unrelated matches', async t => {
	t.mock.timers.enable({ apis:['setTimeout','Date'], now:new Date(asOf) });
	t.mock.method(globalThis.activeWindow,'setTimeout',globalThis.setTimeout);
	t.mock.method(globalThis.activeWindow,'clearTimeout',globalThis.clearTimeout);
	const car = ' {{taskIcon:: car}}';
	const f = await fixture({...filesFor(3),'Other.md':inline(id(3),car)}, {rule:carRule});
	f.now=asOf;
	const {events, idle} = watchCalendar(f);
	t.after(()=>events.dispose());
	const keys=[id(0),id(1),id(2)];
	for (const key of keys) {
		await f.editFile(key+'.md',inline(key,car));
		await f.reindexInline(key);
	}
	f.stalePath=id(2)+'.md'; f.staleIndex=true;
	events.reconcile(keys); events.reconcile(keys); await idle();
	t.mock.timers.tick(5000); await idle();
	assert.deepEqual(f.writes,[]);
	assert.equal(f.prompts.length,0);
	f.staleIndex=false;
	events.reconcile([],false,f.stalePath); await idle();
	assert.deepEqual(f.writes.toSorted(),keys.map(key=>key+'.md'));
	assert.equal(f.prompts.length,1);
	events.reconcile([],false,f.stalePath); await idle();
	assert.equal(f.writes.length,3);
});

test('unavailable native data becoming empty establishes a baseline for a later property addition', async t => {
	const key = 'file.property:Team';
	const task = {operonId:'a',description:'a',primary:{filePath:'a.md',format:'inline'},tags:[],checkbox:'open',fieldValues:{}};
	let value;
	const {events,batches,rule,settle} = eventFixture({
		taskIds: () => ['a'],
		image: () => ({task, core:'a', native:value === undefined ? undefined : JSON.stringify(value ? [['team',value,null]] : [])}),
		triggers: () => prepareAutomationTriggers({
			settings:DEFAULT_SETTINGS,conditionFields:new Map(),tasks:[task],pins:new Set(),unavailableIds:new Set(),asOf,
			native:{ fields:[{key,propertyName:'Team',type:'text'}], getCell:() => ({
				present:!!value, sourceName:'Team', nativeState:'ready', normalizedValue:value ?? '',
				readOnlyReason:value === undefined ? 'unavailable' : undefined,
			}) },
		}),
	});
	t.after(() => events.dispose());
	events.configure([{...rule, target:rootGroup(key,'text','propPresent')}]);
	value = ''; events.reconcile(['a']); await settle();
	assert.deepEqual(batches,[]);
	value = 'Football'; events.reconcile(['a']); await settle();
	assert.deepEqual(batches,[[['r',['a']]]]);
});
