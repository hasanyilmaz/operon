import {readFile, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
import {build} from 'esbuild';

/** Drive the real reindex, metadata watcher and refresh timers without an Obsidian window. */
export async function runReadingModeBackgroundRefreshTests(root) {
 const source = await readFile(path.join(root, 'main.ts'), 'utf8');
 const ast = ts.createSourceFile('main.ts', source, ts.ScriptTarget.Latest, true);
 const plugin = ast.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === 'OperonPlugin');
 const names = [
  'registerYamlPropertyVisibilityWatchers', 'scheduleTableFilePropertyRefresh', 'scheduleLocationPlaceTableRefresh',
  'refreshLocationPlaceTableSurfaces', 'scheduleYamlPropertyVisibilityRefresh', 'scheduleIndexSideEffects',
  'noteIndexMaintenance', 'runScheduledIndexSideEffects', 'refreshViews', 'renderViews', 'getDynamicFileTaskFilterMarkdownViews',
  'refreshMarkdownTaskSurfaces', 'isUnrelatedReadingTaskView', 'refreshRetainedReadingSections', 'refreshTimerStateSurfaces',
  'refreshViewsFrame', 'refreshViewsPendingMarkdownScope', 'refreshViewsPendingReadingViewFallbackScope',
  'deferredReadingViewFallbackScope', 'indexSideEffectsPendingReadingViewFallback',
 ];
 const members = names.map(name => plugin.members.find(node => node.name?.text === name)?.getText(ast)).filter(Boolean);
 let bindIndexUpdate, subscribeToTimer;
 const findBindings = node => {
  if (ts.isExpressionStatement(node) && node.expression.left?.getText(ast) === 'this.indexer.onIndexUpdated') {
   bindIndexUpdate = node.getText(ast);
  }
  if (ts.isCallExpression(node) && node.expression.getText(ast) === 'this.timeTracker.subscribe'
   && node.arguments[0]?.getText(ast).includes('this.refreshTimerStateSurfaces')) subscribeToTimer = node.getText(ast);
  ts.forEachChild(node, findBindings);
 };
 findBindings(plugin);
 const dir = await mkdtemp(path.join(tmpdir(), 'operon-reading-background-refresh-'));
 try {
  const outfile = path.join(dir, 'test.mjs');
  await build({
   stdin: {resolveDir: root, loader: 'ts', contents: `
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {TFile} from 'obsidian';
import {setWindowTimeout, clearWindowTimeout} from './src/core/dom-compat';
import {createGlobalMarkdownRefreshScope, createScopedMarkdownRefreshScope, mergeMarkdownRefreshScopes} from './src/core/markdown-refresh-scope';
import {OperonIndexer} from './src/indexer/indexer';
import {TimeTracker} from './src/systems/time-tracker';
import {DEFAULT_SETTINGS} from './src/types/settings';

const noop = () => {};
const enginePerfLog = noop, perfLog = noop, enginePerfNow = () => 0, perfNow = () => 0;
const invalidateCustomFieldValueCandidateCache = noop, invalidateLocationPlaceIndex = noop;
const refreshFilterSetModals = noop, refreshFilterPreviewModals = noop;
const refreshEmbedTables = deps => deps.refresh();
const refreshEmbedFilters = deps => deps.refresh();
const MINI_CALENDAR_VIEW_TYPE = 'mini', PINNED_TASKS_SIDEBAR_VIEW_TYPE = 'pinned', FILTER_VIEW_TYPE = 'filter', FLOW_TIME_VIEW_TYPE = 'flow';
const CALENDAR_VIEW_TYPE = 'calendar', KANBAN_VIEW_TYPE = 'kanban';
const DYNAMIC_FILE_TASK_FILTER_HOST_CLASS = 'operon-dynamic-file-task-filter-host';
const getNativeLightboxLeaves = app => app.lightboxes;
const operonIndexRefreshEffect = {of: () => 'index'}, operonEditorCloseRefreshEffect = {of: () => 'close'};
const getEditorViewFromEditor = editor => editor;
const refreshEmbeddedMarkdownSourceEditors = () => ({refreshedEditors: 0, skippedEditors: 0});
class MiniCalendarView {}
class EditorView {
 updates = [];
 dispatch({effects}) { this.updates.push(...effects); }
}

class FixtureClock {
 now = 0;
 id = 0;
 timers = new Map();
 setTimeout = (run, delay = 0) => {
  const id = ++this.id;
  this.timers.set(id, {at: this.now + delay, run});
  return id;
 };
 clearTimeout = id => this.timers.delete(id);
 requestAnimationFrame = run => this.setTimeout(run, 16 - this.now % 16);
 async drain() {
  for (let count = 0; this.timers.size; count++) {
   assert.ok(count < 100, 'refresh timers should settle');
   const [id, timer] = [...this.timers].sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
   this.timers.delete(id);
   this.now = timer.at;
   timer.run();
   await new Promise(resolve => setImmediate(resolve));
  }
 }
}

class MarkdownView {
 calls = [];
 table = {};
 mount = null;
 editor = new EditorView();
 mode = 'preview';
 constructor(file, read) {
  this.file = file;
  this.getViewData = () => read(file);
  this.root = {isConnected: true, querySelector: selector => {
   if (selector.includes('data-operon-reading-task-id') && this.mount?.hasTask) return this.mount;
   if (this.dynamicFilter && selector === '.' + DYNAMIC_FILE_TASK_FILTER_HOST_CLASS) return {};
   return selector.includes('internal-link') && this.getViewData().includes('[[') ? {} : null;
  }};
  this.contentEl = {
   querySelector: selector => selector === '.markdown-preview-sizer' ? this.root : this.root.querySelector(selector),
   contains: element => element === this.mount || this.additionalMounts?.has(element) === true,
  };
  this.previewMode = {rerender: full => {
   this.calls.push(full);
   if (full) this.table = {};
  }};
 }
 getMode() { return this.mode; }
}

class Harness {
 taskCardIndexState = 'ready';
 startupReady = true;
 refreshViewsCallCount = 0;
 readingInlineMounts = new Map();
 indexSideEffectSettlement = {ensure: noop, settleIfIdle: noop, recordFailure: error => { throw error; }};
 recurrenceService = {reconcileStoredSeries: async () => {}};
 settings = {...DEFAULT_SETTINGS, pinnedDockAutoUnpinFinished: false};
 registerEvent = noop;
 reconcileAdditiveDependencyLinksWhenSafe = async () => 0;
 reconcileFileTaskArchiveAfterTimerStateChange = noop;
 pruneDisconnectedDynamicFileTaskFilterReadingHosts = noop;
 scheduleProjectSerialIndexReconcile = noop;
 logRefreshViewsPerfRequest = noop;
 recordRefreshViewsPerfStage = noop;
 getMarkdownRefreshScopePerfMetadata = () => [];
 shouldFreezeCalendarRefresh = () => false;
 shouldFreezeKanbanRefresh = () => false;
 refreshUpcomingTasksSidebar = noop;
 refreshTimeSessionHistoryLeaves = noop;
 refreshKanbanLeaves = noop;
 refreshCalendarLeaves = noop;
 syncDuplicateConflictUi = noop;
 scheduleLivePreviewAuthoringCursorRestoreAfterRefresh = noop;
 refreshTableFilePropertyTypes = noop;
 attach() {
  this.indexer.subscribeIndexReconciliation(event => this.noteIndexMaintenance(event));
  ${bindIndexUpdate}
  ${subscribeToTimer};
  this.registerYamlPropertyVisibilityWatchers();
 }
 ${members.join('\n')}
}

const lf = String.fromCharCode(10);
const plainText = ['---', 'status: low', '---', '| Key | Value |', '| --- | --- |',
 '| Status | INPUT[inlineSelect(option(low), option(high)):status] |'].join(lf);
const taskText = ['---', 'operonId: task001', 'status: task.todo', '---', 'Task body'].join(lf);

async function fixture() {
 const clock = new FixtureClock();
 globalThis.activeWindow = globalThis.window = clock;
 const files = new Map(), contents = new Map(), caches = new Map(), views = [];
 const read = file => contents.get(file.path);
 const edit = (file, text, status) => {
  contents.set(file.path, text);
  file.stat = {ctime: 1000, mtime: 1000 + clock.now, size: Buffer.byteLength(text)};
  caches.set(file.path, {frontmatter: {status}, links: text.includes('[[') ? [{link: 'Ordinary'}] : []});
 };
 const view = (name, text) => {
  const file = new TFile(name);
  files.set(name, file);
  edit(file, text, 'low');
  const result = new MarkdownView(file, read);
  views.push(result);
  return result;
 };
 const plain = view('Plain.md', plainText);
 const linked = view('Linked.md', plainText + lf + '[[Ordinary]]');
 const live = view('Live.md', plainText);
 live.mode = 'source';
 const task = view('Task.md', taskText);
 task.dynamicFilter = true;
 const mounted = view('TaskLink.md', '[[Task]]');
 const embed = {};
 const hostLink = {closest: () => null};
 const foreignLink = {closest: () => embed};
 const staleId = {closest: () => null, dataset: {operonReadingTaskId: 'stale'}};
 const embeddedId = {closest: () => embed, dataset: {operonReadingTaskId: 'embedded-stale'}};
 const rows = '[data-operon-reading-task-id]';
 const section = (owner, links, taskRows = []) => ({
  isConnected: true, closest: () => owner,
  querySelectorAll: selector => selector === rows ? taskRows : [...taskRows, ...links],
 });
 const staleRow = {...section(null, [], [staleId]), hasTask: true};
 const failedMount = section(null, [hostLink]);
 const foreignOnly = section(null, [foreignLink]);
 const mixedSection = section(null, [hostLink, foreignLink], [embeddedId]);
 const embeddedLink = section(embed, [foreignLink]);
 mounted.mount = staleRow;
 mounted.additionalMounts = new Set([failedMount, foreignOnly, mixedSection, embeddedLink]);
 const workspace = Object.assign(new EventEmitter(), {getLeavesOfType: type => type === 'markdown' ? views.map(view => ({view})) : []});
 const metadataCache = Object.assign(new EventEmitter(), {getFileCache: file => caches.get(file.path)});
 const app = {
  workspace, metadataCache, lightboxes: [],
  vault: {getAbstractFileByPath: filePath => files.get(filePath) ?? null, read: async file => read(file)},
 };
 const h = new Harness();
 h.app = app;
 h.indexer = new OperonIndexer(app, {getSettings: () => h.settings});
 h.indexer.persistIndex = async () => {};
 h.indexer.coherenceBasis = 'verified-full-scan';
 for (const file of files.values()) await h.indexer.reindexFilePath(file.path, {notify: false});
 h.timeTracker = new TimeTracker(app, h.indexer, {}, {getActiveForUser: () => null},
  () => h.settings, undefined, async () => {});
 let processedLinkStatus;
 const calls = {tables: [], embeds: [], filters: 0, properties: 0, invalidations: [], dynamicFilters: [], timerRefreshes: 0,
  staleRows: 0, foreignOnly: 0, failedMounts: 0, hostLinkScopes: [], embeddedLinkScopes: []};
 const notePath = mounted.file.path;
 h.readingInlineMounts.set(staleRow, {sourcePath: notePath, refresh: () => calls.staleRows++});
 h.readingInlineMounts.set(failedMount, {sourcePath: notePath, refresh: () => {
  calls.failedMounts++;
  throw Error('A failed section cannot block other mounted sections');
 }});
 h.readingInlineMounts.set(foreignOnly, {sourcePath: notePath, refresh: () => calls.foreignOnly++});
 h.readingInlineMounts.set(mixedSection, {sourcePath: notePath, refresh: owns => {
  calls.hostLinkScopes.push([owns(hostLink), owns(foreignLink)]);
 }});
 h.readingInlineMounts.set(embeddedLink, {sourcePath: 'Embedded.md', refresh: owns => {
  calls.embeddedLinkScopes.push([owns(hostLink), owns(foreignLink)]);
  processedLinkStatus = h.indexer.getFileTaskByPath(task.file.path)?.fieldValues.status;
 }});
 const captureStatus = list => list.push(metadataCache.getFileCache(plain.file).frontmatter.status);
 h.refreshTableLeaves = () => captureStatus(calls.tables);
 h.embedTableDeps = {refresh: () => captureStatus(calls.embeds)};
 h.embedFilterDeps = {refresh: () => calls.filters++};
 h.refreshOpenYamlPropertyViews = () => calls.properties++;
 h.scheduleDynamicFileTaskFilterReadingMount = filePath => calls.dynamicFilters.push(filePath);
 h.tableFilePropertyIndex = {invalidateFile: filePath => calls.invalidations.push(filePath)};
 h.timeTracker.subscribe(event => { if (event === 'state') calls.timerRefreshes++; });
 h.attach();
 return {h, clock, metadataCache, edit, plain, linked, live, task, mounted, calls, getProcessedLinkStatus: () => processedLinkStatus};
}

for (const channels of ['metadata', 'index', 'both']) {
 const {h, clock, edit, metadataCache, plain, linked, live, task, mounted, calls, getProcessedLinkStatus} = await fixture();
 const tables = [plain.table, linked.table];
 edit(plain.file, plainText.replace('status: low', 'status: high'), 'high');
 if (channels !== 'metadata') h.indexer.scheduleReindex(plain.file.path);
 if (channels !== 'index') clock.setTimeout(() => metadataCache.emit('changed', plain.file), 24);
 await clock.drain();
 assert.deepEqual([plain.calls, linked.calls, task.calls, mounted.calls], [[], [], [], []], channels);
 assert.equal(plain.table, tables[0]);
 assert.equal(linked.table, tables[1]);
 assert.equal(getProcessedLinkStatus(), 'task.todo', 'The embedded mount still updates past an earlier stale row');
 assert.equal(calls.staleRows, 0);
 assert.equal(calls.foreignOnly, 0);
 assert.ok(calls.failedMounts > 0);
 assert.ok(calls.hostLinkScopes.length > 0 && calls.hostLinkScopes.every(([host, embedded]) => host && !embedded));
 assert.ok(calls.embeddedLinkScopes.length > 0 && calls.embeddedLinkScopes.every(([host, embedded]) => !host && embedded));
 assert.deepEqual(calls.invalidations, channels === 'index' ? [] : ['Plain.md']);
 assert.ok(calls.tables.includes('high') && calls.embeds.includes('high') && calls.filters > 0 && calls.properties > 0);
 assert.ok(calls.dynamicFilters.includes(task.file.path), 'The dynamic File Task filter refreshes without a preview rebuild');
 assert.equal(calls.timerRefreshes, 0, 'An idle timer must not trigger a second render for plain metadata');
 assert.ok(live.editor.updates.includes('index'));
 h.timeTracker.destroy();
 h.indexer.destroy();
}

{
 const {h, clock, edit, task, calls} = await fixture();
 edit(task.file, taskText.replace('status: task.todo', 'status: task.todo' + lf + 'trackers: 2026-12-22T09:00:00/2026-12-22T09:12:00'));
 await h.indexer.reindexFilePath(task.file.path);
 await clock.drain();
 assert.equal(calls.timerRefreshes, 1, 'A history change still refreshes the timer surfaces');
 h.timeTracker.destroy();
 h.indexer.destroy();
}

{
 const {h, clock, edit, task} = await fixture();
 task.mount = {hasTask: true, isConnected: true, closest: () => null,
  querySelectorAll: () => [{closest: () => null, dataset: {operonReadingTaskId: 'task001'}}]};
 h.readingInlineMounts.set(task.mount, {sourcePath: task.file.path, refresh: noop});
 edit(task.file, 'The task was removed.');
 await h.indexer.reindexFilePath(task.file.path);
 await clock.drain();
 assert.equal(h.indexer.getFileTaskByPath(task.file.path), undefined);
 assert.deepEqual(task.calls, [true, true], 'A removed task keeps the fallback for its stale preview');
 h.readingInlineMounts.delete(task.mount);
 task.mount = null;
 task.calls.length = 0;
 edit(task.file, taskText);
 await h.indexer.reindexFilePath(task.file.path);
 await clock.drain();
 assert.equal(h.indexer.getFileTaskByPath(task.file.path)?.operonId, 'task001');
 assert.deepEqual(task.calls, [true, true], 'A new task can still materialize in an unresolved preview');
 h.timeTracker.destroy();
 h.indexer.destroy();
}

for (const metadataDelay of [0, 40]) {
 const {h, clock, linked, task} = await fixture();
 h.refreshViews({markdownScope: createScopedMarkdownRefreshScope([task.file.path], 'task-update')});
 clock.setTimeout(() => h.refreshViews({reason: 'file-properties', readingViewFallbackScope: null}), metadataDelay);
 await clock.drain();
 assert.deepEqual(task.calls, [true, true], 'Coalescing must preserve the original task fallback and its follow-up');
 assert.deepEqual(linked.calls, [], 'A global background update cannot broaden a scoped preview rebuild');
 h.timeTracker.destroy();
 h.indexer.destroy();
}

{
 const {h, clock, live, task} = await fixture();
 const taskEditor = new MarkdownView(task.file, task.getViewData);
 taskEditor.mode = 'source';
 h.app.lightboxes = [{view: taskEditor}];
 h.refreshViews({markdownScope: createScopedMarkdownRefreshScope([task.file.path], 'task-update')});
 clock.setTimeout(() => h.refreshViews({
  markdownScope: createScopedMarkdownRefreshScope([live.file.path], 'retained-refresh'),
  readingViewFallbackScope: null,
 }), 40);
 await clock.drain();
 assert.deepEqual(task.calls, [true, true], 'The pending Reading fallback still reaches the original file');
 assert.deepEqual(taskEditor.editor.updates, ['index'], 'Reading fallback must not expand the embedded editor scope');
 h.timeTracker.destroy();
 h.indexer.destroy();
}

{
 const {h, clock, plain, task} = await fixture();
 h.reconcileAdditiveDependencyLinksWhenSafe = async () => 1;
 await h.indexer.reindexFilePath(plain.file.path);
 await clock.drain();
 assert.deepEqual(task.calls, [true, true], 'Quiet dependency repair can still require a real task refresh');
 h.timeTracker.destroy();
 h.indexer.destroy();
}

console.log('Reading background refresh: metadata and reindex edits preserve previews, real task fallback and scoped follow-up passed');
`},
   outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent',
   alias: {obsidian: path.join(root, 'scripts/test-support/obsidian.ts')},
  });
  await import(pathToFileURL(outfile).href);
 } finally {
  await rm(dir, {recursive: true, force: true});
 }
}
