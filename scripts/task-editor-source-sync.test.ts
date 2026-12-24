import { inferVaultPropertyEditorTypes } from '../src/core/property-editor-fields';
import { nativeEditorPropertyTypes, resolveEditorNativeProperty } from '../src/core/task-editor-native-properties';
import { encodeVaultPropertyValue } from '../src/core/vault-property-codec';
import { isEmptyFilePropertyValue, readRawYamlPropertyExpectation } from '../src/core/raw-yaml-property';
import { inspectEditorDate, remainingScheduledEdit, dateNeedsConsent, type ScheduledEdit } from '../src/core/editor-scheduled';
import { acknowledgeEditorProperties, mergeEditorMappings, TaskEditorDrafts, type EditorDraft } from '../src/ui/task-editor-recovery';
import { isPluginUiMutationCommitted } from '../src/systems/plugin-ui-mutation-feedback';
import { findInlinePropertyTask, mergeInlineEditorSource } from '../src/core/inline-property-source';
import { resolvePeriodicParentRealignment } from '../src/core/periodic-note-parent-realignment';
import { applyFieldRules } from '../src/core/field-rules';
import { normalizeRepeatIdentityPayload } from '../src/core/repeat-identity';
import { parseRepeatRule } from '../src/core/repeat-rule';
import { normalizeTableTaskFieldKey, isEditableTableTaskFieldKey } from '../src/ui/table/table-field-catalog';
import { writeTableNativeProperty } from '../src/ui/table/table-native-property';
import { getTaskRepeatOccurrenceDate } from '../src/systems/recurrence-domain';
import { buildFollowingOverride, buildRepeatTemporalSnapshotFromFieldValues, hasRepeatTemporalChange, reanchorRepeatTemporalSnapshotToScheduledDate } from '../src/systems/recurrence-edit-scope';
import { buildDueDateMovePayload } from '../src/ui/calendar/all-day-drag';
import { TaskWriter } from '../src/core/task-writer';
import { tryPatchAggregateYamlFrontmatter } from '../src/core/task-writer-yaml';
import { editorMappedProperties, type FileTaskPropertyChange } from '../src/core/file-task-property-draft';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { editorFieldValue, editorPropertyReceipts, planTaskEditorSave, mergeTaskEditorSource, taskEditorChangedKeys, type TaskEditorSourceState } from '../src/ui/task-editor-source-sync';
import { MarkdownSourceBusy } from '../src/core/task-markdown-source';
import { capturePropertyEditorMarkdown, createTaskEditorMarkdownSource, PropertyEditorSourceConflict } from '../src/ui/task-editor-markdown-source';
import { TFile, type App, type EditorPosition, type MarkdownView } from 'obsidian';
import { scanFileWithMappings } from '../src/indexer/file-scanner';
import { parseTaskLine } from '../src/core/parser';
import { serializeTask } from '../src/core/serializer';
import { materializeInlineOccurrenceLines } from '../src/systems/recurrence-service';
import { readFileTaskPropertyDocument, fileTaskPropertyIdentityMatches } from '../src/core/file-task-property-draft';
import { isManagedYamlCanonicalKey } from '../src/core/yaml-fields';
import { resolveWorkflowStatus } from '../src/types/pipeline';
import { readTaskEditorMarkdown, readTaskEditorSnapshot } from '../src/ui/task-editor-markdown-source';
import { EditorState } from '@codemirror/state';
import { editorInfoField } from 'obsidian';
import { NativeLightboxLifecycle } from '../src/ui/native-lightbox-lifecycle';
import { lightboxBodyStart, nativeLightboxBodyExtension } from '../src/ui/native-lightbox-body';
import { DEFAULT_SETTINGS } from '../src/types/settings';
import { filenameSuggestionAfterTitleEdit } from '../src/core/filename-rule';
import { t } from '../src/core/i18n';

Object.defineProperty(globalThis, 'window', { configurable: true, value: globalThis });

const state = (fields: Record<string, string> = {}): TaskEditorSourceState => ({ description: 'before', checkbox: 'open', tags: ['one'], fieldValues: { operonId: 'task1', priority: 'A', note: 'old note', ...fields } });
const baseline = state();
for (const key of ['priority', 'note', 'status', 'dateScheduled', 'parentTask', 'contexts', 'estimate']) {
 test(`source refresh preserves local ${key} and accepts unrelated source changes`, () => {
  const draft = state({ [key]: 'local' }), latest = { ...state({ [key]: 'remote', unknown: 'retain' }), description: 'Markdown edit' };
  const merged = mergeTaskEditorSource(latest, draft, taskEditorChangedKeys(baseline, draft));
  assert.equal(merged.description, 'Markdown edit'); assert.equal(merged.fieldValues[key], 'local'); assert.equal(merged.fieldValues.unknown, 'retain');
  assert.equal(latest.fieldValues[key], 'remote');
 });
}
for (const clear of ['', undefined]) test(`explicit field clear ${String(clear)} survives remote update`, () => {
 const draft = state(); if (clear === undefined) delete draft.fieldValues.note; else draft.fieldValues.note = clear;
 const result = mergeTaskEditorSource(state({ note: 'remote' }), draft, taskEditorChangedKeys(baseline, draft));
 assert.equal(result.fieldValues.note, clear);
});
test('description, checkbox and empty tag list are independent edit intents', () => {
 const draft = { ...state(), description: 'local', checkbox: 'done' as const, tags: [] };
 assert.deepEqual(taskEditorChangedKeys(baseline, draft), ['_description', '_checkbox', '_tags']);
 const merged = mergeTaskEditorSource({ ...state({ priority: 'B' }), description: 'remote' }, draft, taskEditorChangedKeys(baseline, draft));
 assert.equal(merged.description, 'local'); assert.equal(merged.checkbox, 'done'); assert.deepEqual(merged.tags, []); assert.equal(merged.fieldValues.priority, 'B');
});
test('source-only and timestamp changes do not become user edits', () => {
 assert.deepEqual(taskEditorChangedKeys(baseline, state({ datetimeModified: 'now', pinned: 'true' })), []);
 assert.deepEqual(taskEditorChangedKeys(baseline, structuredClone(baseline)), []);
});

function nativeFixture(initial = '---\nid: task1\n---\nbody') {
 const file = Object.assign(Object.create(TFile.prototype) as TFile, { path: 'task.md', name: 'task.md', basename: 'task', extension: 'md', stat: { mtime: 1, size: initial.length } });
 let disk = initial, writes = 0, transactions = 0, saves = 0;
 const views: MarkdownView[] = [];
 const app = { workspace: { containerEl: { ownerDocument: { defaultView: globalThis } } }, vault: { getAbstractFileByPath: (path: string) => path === file.path ? file : null,
  read: async () => disk, process: async (_file: TFile, callback: (value: string) => string) => { disk = callback(disk); writes++; },
 } } as unknown as App;
 function addView(value = initial) {
  let text = value;
  const view = { file, lastSavedData: initial, editor: { getValue: () => text, offsetToPos: (offset: number) => {
   const prefix = text.slice(0, offset).split('\n'); return { line: prefix.length - 1, ch: prefix.at(-1)!.length };
  },
   transaction: (spec: { changes: { from: EditorPosition; to: EditorPosition; text: string }[]; selection?: unknown }) => {
    assert.equal(spec.selection, undefined, 'selection is mapped by the native editor');
    const offset = (pos: EditorPosition) => text.split('\n').slice(0, pos.line).reduce((sum, line) => sum + line.length + 1, 0) + pos.ch;
    for (const change of spec.changes) text = text.slice(0, offset(change.from)) + change.text + text.slice(change.to ? offset(change.to) : offset(change.from));
    transactions++;
   },
  }, save: async () => { disk = text; saves++; } } as unknown as MarkdownView;
  views.push(view); return { view, edit: (value: string) => { text = value; } };
 }
 return { app, file, views, addView, source: async () => { const source = createTaskEditorMarkdownSource(app, file, () => views); await source.read(); return source; }, disk: () => disk, changeDisk: (value: string) => { disk = value; }, counts: () => ({ writes, transactions, saves }) };
}

// Reproduce the native Properties guard observed in Obsidian: a selection
// mapped into the old frontmatter extent rejects an unmarked YAML edit.
function propertiesSourceFixture() {
 const initial = '---\noperonId: task1\nUp:\n  - "[[One]]"\nTier: A\nStatus: Planned\nScheduled: 2026-10-22\nEstimate: 1\nCustom: old\nNotes: ""\n---\nunsaved body';
 const f = nativeFixture(initial);
 f.addView();
 const editor = {} as MarkdownView['editor'];
 const view = { file: f.file, editor, getViewType: () => 'markdown', save: async () => {} } as unknown as MarkdownView;
 const lifecycle = new NativeLightboxLifecycle(f.app, { view } as never);
 let rejected = 0;
 let cm = EditorState.create({ doc: initial, extensions: [
  editorInfoField.init(() => ({ app: f.app, file: f.file, editor, hoverPopover: null })),
  nativeLightboxBodyExtension(f.app),
  EditorState.transactionFilter.of(transaction => {
   if (!transaction.docChanged || transaction.isUserEvent('set')) return transaction;
   const oldEnd = lightboxBodyStart(transaction.startState.doc) - 1;
   let yamlChange = false;
   transaction.changes.iterChangedRanges((from, to) => { if (from >= 3 && to < oldEnd) yamlChange = true; });
   if (yamlChange && transaction.newSelection.ranges.some(range => range.from <= oldEnd)) { rejected++; return []; }
   return transaction;
  }),
 ] });
 cm = cm.update({ selection: { anchor: lightboxBodyStart(cm.doc) } }).state;
 const origins: (string | undefined)[] = [];
 editor.getValue = () => cm.doc.toString();
 editor.offsetToPos = offset => { const line = cm.doc.lineAt(offset); return { line: line.number - 1, ch: offset - line.from }; };
 editor.transaction = (spec, origin) => {
  origins.push(origin);
  cm = cm.update({ changes: spec.changes?.map(change => ({
   from: cm.doc.line(change.from.line + 1).from + change.from.ch,
   to: change.to ? cm.doc.line(change.to.line + 1).from + change.to.ch : cm.doc.line(change.from.line + 1).from + change.from.ch,
   insert: change.text,
  })), userEvent: origin }).state;
 };
 f.views.push(view);
 return { ...f, initial, lifecycle, origins, state: () => cm, rejected: () => rejected };
}

for (const [field, before, after] of [
 ['contexts', '  - "[[One]]"', '  - "[[One]]"\n  - "[[Two]]"'],
 ['priority', 'Tier: A', 'Tier: B'], ['status', 'Status: Planned', 'Status: Finished'],
 ['scheduled', 'Scheduled: 2026-10-22', 'Scheduled: 2026-10-23'],
 ['estimate', 'Estimate: 1', 'Estimate: 2'], ['additional', 'Custom: old', 'Custom: new'],
] as const) test(`native Properties permits ${field} save followed by shrinking empty-field normalization`, async () => {
 const f = propertiesSourceFixture();
 try {
  const port = await f.source();
  const changed = f.initial.replace(before, after);
  await port.write(f.initial, changed);
  const normalized = changed.replace('Notes: ""', 'Notes:');
  await port.write(changed, normalized);
  assert.equal(f.rejected(), 0);
  assert.deepEqual(f.origins, ['set', 'set']);
  assert.equal(await port.read(), normalized);
  assert.equal(f.disk(), normalized);
  assert.ok(f.views.every(view => view.editor.getValue() === normalized));
  assert.ok(f.state().selection.main.from >= lightboxBodyStart(f.state().doc));
  assert.ok(normalized.endsWith('unsaved body'));
  for (const userEvent of ['input.type', 'input.paste', 'delete.cut', 'input.replace.all']) {
   const blocked = f.state().update({ changes: { from: 4, to: 14, insert: 'lost' }, userEvent });
   assert.equal(blocked.newDoc.toString(), normalized, `${userEvent} must still protect YAML`);
  }
 } finally { f.lifecycle.dispose(); }
});

test('body-only source patches keep their existing native origin and preserve frontmatter', async () => {
 const f = propertiesSourceFixture();
 try {
  const port = await f.source();
  const next = f.initial.replace('unsaved body', 'inline task change');
  await port.write(f.initial, next);
  assert.deepEqual(f.origins, [undefined]);
  assert.equal(await port.read(), next);
 } finally { f.lifecycle.dispose(); }
});

test('trusted YAML origin cannot overwrite a newer body edit shared by both native views', async () => {
 const f = propertiesSourceFixture();
 try {
  const port = await f.source();
  for (const view of f.views) view.editor.transaction({ changes: [{ from: view.editor.offsetToPos(f.initial.length), text: ' newer' }] }, 'input.type');
  await assert.rejects(port.write(f.initial, f.initial.replace('Tier: A', 'Tier: B')), /changed during save/);
  assert.ok(f.views.every(view => view.editor.getValue() === f.initial + ' newer'));
  assert.deepEqual(f.origins, ['input.type']);
  assert.equal(f.counts().saves, 0);
  assert.equal(f.disk(), f.initial);
 } finally { f.lifecycle.dispose(); }
});

test('cancelled YAML source save never reaches the native Properties update', async () => {
 const f = propertiesSourceFixture();
 try {
  const port = await f.source();
  await assert.rejects(port.write(f.initial, f.initial.replace('Tier: A', 'Tier: B'), () => false), /changed during save/);
  assert.deepEqual(f.origins, []);
  assert.equal(f.counts().transactions, 0);
  assert.equal(f.disk(), f.initial);
 } finally { f.lifecycle.dispose(); }
});
test('native unsaved body is the source and YAML writes preserve it in all owned views', async () => {
 const f = nativeFixture(); f.addView('---\nid: task1\n---\nunsaved'); f.addView('---\nid: task1\n---\nunsaved');
 const source = await f.source(), before = await source.read();
 await source.write(before, before.replace('id:', 'operonId:'));
 assert.match(f.disk(), /unsaved$/); assert.equal(f.views[0].editor.getValue(), f.views[1].editor.getValue());
 assert.deepEqual(f.counts(), { transactions: 2, writes: 1, saves: 0 });
});
test('normal and native views sharing one live buffer receive a single patch', async () => {
 const f = nativeFixture(); const primary = f.addView();
 f.views.push({ ...primary.view } as MarkdownView);
 const port = await f.source(), before = await port.read(), next = before + '!';
 await port.write(before, next);
 assert.equal(primary.view.editor.getValue(), next);
 assert.equal(f.disk(), next);
 assert.deepEqual(f.counts(), { transactions: 1, writes: 1, saves: 0 });
});
test('synchronous native propagation cannot overwrite a newer secondary buffer', async () => {
 const f = nativeFixture(), primary = f.addView(), secondary = f.addView();
 const transaction = primary.view.editor.transaction.bind(primary.view.editor);
 primary.view.editor.transaction = (...args) => { transaction(...args); secondary.edit('newer native edit'); };
 const port = await f.source(), before = await port.read();
 await port.write(before, before + '!');
 assert.equal(port.outcome, 'committed-repair-scheduled'); assert.equal(f.disk(), before + '!');
 assert.equal(secondary.view.editor.getValue(), 'newer native edit');
 assert.equal(f.counts().saves, 0);
});
test('no-op source open/read/write does not save or transact', async () => {
 const f = nativeFixture(); f.addView(); const port = await f.source(); const text = await port.read(); await port.write(text, text);
 assert.deepEqual(f.counts(), { transactions: 0, writes: 0, saves: 0 });
});
test('divergent normal and lightbox buffers fail without selecting a random source', async () => {
 const f = nativeFixture(); f.addView('one'); f.addView('two'); await assert.rejects(f.source(), /disagree/); assert.equal(f.counts().saves, 0);
});
test('edit during an operation rejects the write and keeps the newer native text', async () => {
 const f = nativeFixture(); const view = f.addView(); const port = await f.source(), text = await port.read(); view.edit('new user text');
 await assert.rejects(port.write(text, 'old write'), /changed/); assert.equal(view.view.editor.getValue(), 'new user text'); assert.equal(f.counts().saves, 0);
});
for (const action of ['close', 'navigate']) test(`${action} of an owning native view rejects late writes`, async () => {
 const f = nativeFixture(); const { view } = f.addView(); const port = await f.source(), text = await port.read();
 if (action === 'close') f.views.length = 0; else view.file = {} as TFile;
 await assert.rejects(port.write(text, 'late')); assert.equal(f.counts().transactions, 0);
});
test('disk-only source uses compare and swap and rejects an external disk edit', async () => {
 const f = nativeFixture(); const port = await f.source(), text = await port.read(); f.changeDisk('new disk');
 await assert.rejects(port.write(text, 'old disk')); assert.equal(f.disk(), 'new disk');
});
test('a rename requires a new capture before writing at the new location', async () => {
 const f = nativeFixture(); f.addView(); const port = await f.source(); const before = await port.read(); f.file.path = 'renamed.md';
 await assert.rejects(port.write(before, before + '!')); assert.equal(f.disk(), before);
 const fresh = await f.source(); await fresh.write(before, before + '!'); assert.equal(f.disk(), before + '!');
});
test('cancelled commit does not modify native or disk source', async () => {
 const f = nativeFixture(); f.addView(); const port = await f.source(); await assert.rejects(port.write(await port.read(), 'new', () => false)); assert.equal(f.counts().transactions, 0);
});
test('failed disk save propagates failure without updating the native buffer', async () => {
 const f = nativeFixture(); const { view } = f.addView(); f.app.vault.process = async () => { throw new Error('save failed'); };
 const port = await f.source(); await assert.rejects(port.write(await port.read(), 'next'), /save failed/);
 assert.equal(view.editor.getValue(), f.disk()); assert.equal(port.outcome, 'failed-before-commit');
});

// Execute the production methods, using bounded collaborators instead of loading the plugin UI.
function methods(file: string, names: string[], dependencies: Record<string, unknown> = {}) {
 const source = readFileSync(file, 'utf8'), ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
 const klass = ast.statements.find(node => ts.isClassDeclaration(node) && names.every(name => node.members.some(member => member.name?.getText(ast) === name))) as ts.ClassDeclaration;
 assert.ok(klass, `class containing ${names}`);
 const selected = names.map(name => klass.members.find(member => member.name?.getText(ast) === name)!.getText(ast)).join('\n');
 const code = ts.transpileModule(`class Fixture { ${selected} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
 return new Function(...Object.keys(dependencies), `${code}; return Fixture;`)(...Object.values(dependencies));
}
const Content = methods('src/ui/task-editor-content.ts', ['taskSourceState', 'setDraft', 'setBaseline', 'notifySourceMove', 'editorChangedKeys', 'refreshTaskSource', 'applyCanonicalSaveCommit'], {
 mergeTaskEditorSource, taskEditorChangedKeys,
 areStringArraysEqual: (a: string[], b: string[]) => JSON.stringify(a) === JSON.stringify(b),
 mergeCanonicalFieldValuesIntoDraft: (current: Record<string,string>, submitted: Record<string,string>, canonical: Record<string,string>) => mergeTaskEditorSource(state(canonical), state(current), taskEditorChangedKeys(state(submitted), state(current))).fieldValues,
});
function contentFixture() {
 const editor = new Content(); let refreshes = 0;
 Object.assign(editor, { removedMappedProperties: new Map(), removedInlineProperties: new Map(), taskOperonId: 'task1', sourceRefreshGeneration: 0, description: baseline.description, persistedDescription: baseline.description,
  checkbox: baseline.checkbox, persistedCheckbox: baseline.checkbox, tags: [...baseline.tags], persistedTags: [...baseline.tags],
  fieldValues: { ...baseline.fieldValues }, persistedFieldValues: { ...baseline.fieldValues }, existingTask: { filePath: 'old.md', lineNumber: 4 },
  readSource: async () => ({ state: { ...state({ priority: 'B', note: 'new note' }), description: 'remote' }, filePath: 'new.md', lineNumber: 17 }),
  getCompactTextSourcePath: () => 'old.md', syncExistingTaskCanonicalState() {}, updateMobileNoteVisibility() {}, refreshWorkflowPickerSurfaceValues: () => refreshes++, refreshSchedulingDraftControls() {}, refreshMobileCoreButtons() {}, refreshFileTaskName() {},
 });
 return { editor, refreshes: () => refreshes };
}
test('live content refresh follows identity location, retains local draft and does not mark dirty', async () => {
 const { editor } = contentFixture(); editor.fieldValues.priority = 'local'; editor.editVersion = 7; editor.hasBeenEdited = true;
 await editor.refreshTaskSource(); assert.equal(editor.description, 'remote'); assert.equal(editor.fieldValues.priority, 'local');
 assert.equal(editor.persistedFieldValues.priority, 'A'); assert.equal(editor.fieldValues.note, 'new note');
 assert.equal(editor.existingTask.filePath, 'new.md'); assert.equal(editor.existingTask.lineNumber, 17); assert.equal(editor.editVersion, 7);
});
for (const guard of ['disposed', 'persistInFlight', 'sourceComposing', 'workflowActionPickerClose', 'closeFilePropertyPicker', 'mobilePickerOpenDepth']) test(`${guard} protects active editor interaction`, async () => {
 const { editor, refreshes } = contentFixture(); editor[guard] = true; await editor.refreshTaskSource(); assert.equal(editor.description, 'before'); assert.equal(refreshes(), 0);
 editor[guard] = false; await editor.refreshTaskSource(); assert.equal(editor.description, 'remote');
});
test('late source response cannot update a closed editor or win over a newer response', async () => {
 const { editor } = contentFixture(); const resolves: ((value: unknown) => void)[] = [];
 editor.readSource = () => new Promise(resolve => resolves.push(resolve)); const first = editor.refreshTaskSource(), second = editor.refreshTaskSource();
 resolves[1]({ state: { ...state(), description: 'new' }, filePath: 'x.md', lineNumber: 2 }); await second;
 resolves[0]({ state: { ...state(), description: 'old' }, filePath: 'x.md', lineNumber: 1 }); await first; assert.equal(editor.description, 'new');
 const third = editor.refreshTaskSource(); editor.disposed = true; resolves[2]({ state: state(), filePath: 'x.md', lineNumber: 0 }); await third; assert.equal(editor.description, 'new');
});
test('compact IME conflict defers source refresh without replacing its surface', async () => {
 const { editor } = contentFixture(); const surface = { setSourceValue: () => 'conflict' }; editor.descriptionCompactEditor = surface;
 await editor.refreshTaskSource(); assert.equal(editor.description, 'before'); assert.equal(editor.descriptionCompactEditor, surface);
 surface.setSourceValue = () => 'applied'; await editor.refreshTaskSource(); assert.equal(editor.description, 'remote');
});
test('save acknowledgement keeps typing made after submission', () => {
 const { editor } = contentFixture(); const submitted = state(); editor.description = 'typed during save'; editor.fieldValues.priority = 'C';
 editor.applyCanonicalSaveCommit({ ...state({ priority: 'B' }), description: 'committed' }, submitted);
 assert.equal(editor.description, 'typed during save'); assert.equal(editor.fieldValues.priority, 'C'); assert.equal(editor.persistedDescription, 'committed');
});
test('missing source keeps the complete draft and baseline', async () => {
 const { editor } = contentFixture(); editor.readSource = async () => { throw new Error('missing'); }; await editor.refreshTaskSource(); assert.equal(editor.description, 'before'); assert.deepEqual(editor.fieldValues, baseline.fieldValues);
});

// Rebase integration runs the real source scanner, parser and serializer against an unsaved native buffer.

const Main = methods('main.ts', ['applyTaskEditorMutationWithFeedback', 'getTaskMutationFieldValue', 'readTaskEditorSource', 'saveSynchronizedTaskEditor', 'parsedTaskFromIndexed',
 'replaceInlineTaskById', 'replaceInlineTaskLineInContent', 'applyEditedTaskDirectFromView', 'setParsedTaskField', 'applyTaskEditorTimerPayloadToParsedTask', 'buildFieldPayload', 'applyTaskEditorSaveIntentToPayload',
 'getParentLinkExpectedFields', 'parentLinkReplacementPayload', 'inheritFieldsOnParentLink', 'persistTaskMutationWithFollowingOverride',
 'maybeApplyPeriodicNoteParentRealignmentToPayload', 'applyFieldRulesToTaskPayload', 'updateDirectTaskFieldsAndRefresh', 'updateTaskFieldsAndRefresh', 'updateTaskFieldAndRefresh', 'buildNormalizedTaskFieldUpdate',
 'commitTableTaskFieldsAndRefresh', 'normalizeTableTaskFieldsWritebackPayload', 'commitTableFilePropertyAndRefresh', 'ensureRepeatSeriesIdPayload',
 'applyDerivedRepeatFieldsToPayload', 'deriveCountModeRepeatEnd', 'handleCalendarDueMove', 'applyLatestMaterializedCalendarTemporalEdit', 'isPendingRepeatIdentityCommitted'], {
 resolvePeriodicParentRealignment, TABLE_REPEAT_AUXILIARY_WRITEBACK_KEYS: new Set(['repeatSeriesId', 'repeatOccurrenceDate']),
 applyFieldRules, normalizeRepeatIdentityPayload, parseRepeatRule, normalizeTableTaskFieldKey, isEditableTableTaskFieldKey, writeTableNativeProperty,
 getTaskRepeatOccurrenceDate, buildFollowingOverride, buildRepeatTemporalSnapshotFromFieldValues, hasRepeatTemporalChange, reanchorRepeatTemporalSnapshotToScheduledDate, buildDueDateMovePayload, t,
 TFile, findInlinePropertyTask, mergeInlineEditorSource, scanFileWithMappings, isPluginUiMutationCommitted, readTaskEditorMarkdown, readTaskEditorSnapshot, readFileTaskPropertyDocument, fileTaskPropertyIdentityMatches, editorMappedProperties, getNativePropertyIndex: () => ({getTypes: () => ({})}),
 isManagedYamlCanonicalKey, resolveWorkflowStatus, createTaskEditorMarkdownSource, MarkdownSourceBusy, PropertyEditorSourceConflict, editorFieldValue, editorPropertyReceipts, planTaskEditorSave, mergeTaskEditorSource, taskEditorChangedKeys, serializeTask,
 localNow: () => '2026-01-01T10:00:00', localToday: () => '2026-01-01',
 buildTaskEditorOperonField: (key: string, value: string) => ({ key, value, rawValue: value, sourceKey: key, type: 'text', isCanonical: true, containerRange: { from: 0, to: 0 }, valueRange: { from: 0, to: 0 } }),
});
function mainFixture(content: string, format: 'inline' | 'yaml' = 'inline') {
 const f = nativeFixture(content), native = f.addView(), main = new Main();
 let task: unknown = { operonId: 'task001', description: 'stale index description', checkbox: 'open', tags: [], fieldValues: { operonId: 'task001', priority: 'A' }, primary: { filePath: f.file.path, lineNumber: 0, format }, datetimeModified: '', tier: 'hot' };
 let duplicate = false;
 const notices: string[] = [];
 Object.assign(main, { app: f.app, settings: { keyMappings: [], pipelines: [] }, indexer: { getTask: () => task, hasDuplicateOperonIdConflict: () => duplicate, isPathIndexable: () => true },
  getMarkdownViewsForPath: () => f.views, parseInlineTaskLine: (line: string, row: number, path: string) => parseTaskLine(line, row, path, []),
  getInlineWriteKeyName: (key: string) => key, showTaskEditorMutationOutcome: (_request: unknown, notice: string) => notices.push(notice),
 });
 main.writer = new TaskWriter(f.app, main.indexer, []);
 return { ...f, native, main, notices, duplicate: () => { duplicate = true; }, remove: () => { task = null; } };
}

// Exercise the real synchronized save, domain payload and TaskWriter against native YAML.
function fileEditorFixture(content: string, names: Record<string, string> = {}) {
 const f = mainFixture(content, 'yaml'), m = f.main;
 f.file.stat.ctime = new Date(2026, 0, 10, 8).getTime();
 const aliases: Record<string, string> = { dateScheduled: 'scheduled', ...names };
 const mappings = DEFAULT_SETTINGS.keyMappings.map(mapping => aliases[mapping.canonicalKey]
  ? { ...mapping, visiblePropertyName: aliases[mapping.canonicalKey] } : mapping);
 m.settings.keyMappings = mappings;
 m.parseInlineTaskLine = (line: string, n: number, path: string) => parseTaskLine(line, n, path, mappings);
 m.writer = new TaskWriter(f.app, m.indexer, mappings);
 const timestamps: string[] = [];
 const noop = () => undefined;
 m.indexer.forceReindexFilePathAfterMutation = noop; m.indexer.scheduleReindex = noop;
 Object.assign(m, {
  maybeApplyScheduledAutomationToParsedTask: noop, preserveAuthoritativeRepeatOccurrenceDate: noop,
  validateDependencyPayloadChanges: () => true, guardTaskStatusChangeOrShow: () => true,
  maybeApplyPeriodicNoteParentRealignmentToPayload: noop, resolveEditorRepeatTemporalScope: () => ({ action: 'proceed' }),
  getRepeatSeriesInlineCompletionMode: () => 'keep-completed', sanitizeTaskFileName: (name: string) => name,
  syncDependencyPayloadChanges: noop, syncRepeatSeriesEntryIfNeeded: noop, applyInlineRepeatCompletionModeIfRequested: noop,
  maybeCreateRecurringOccurrence: noop, resolveAfterTaskForRecurrenceMaterialization: noop,
  refreshAggregateTotalsAfterTaskMutation: (_before: unknown, _after: unknown, options: { modifiedTimestamp: string }) => timestamps.push(options.modifiedTimestamp),
  scheduleProjectSerialIndexReconcile: noop, refreshViews: noop,
 });
 let confirmed = content;
 async function save(fields: string, changedKeys: string[], fileProperties?: FileTaskPropertyChange[], timerPayload: Record<string, string> = {}, scheduledEdit?: ScheduledEdit) {
  const baseline = (await m.readTaskEditorSource('task001', { file: f.file, read: async () => confirmed })).state;
  const receipt = await m.saveSynchronizedTaskEditor({
   taskLine: '- [ ] task {{operonId:: task001}} ' + fields, isNew: false, fileProperties,
   sourceSync: { operonId: 'task001', baseline, changedKeys, scheduledEdit },
  }, (request: unknown, current: unknown) => m.applyTaskEditorMutationWithFeedback(current, request,
   () => m.applyEditedTaskDirectFromView(current, request, timerPayload)));
  if (receipt && !receipt.pending) confirmed = f.disk();
  return receipt;
 }
 return { ...f, save, timestamps };
}

const dates = ['scheduled: 2026-12-05', 'dateScheduled: 2026-12-12'];
const yamlTask = (extra: string) => [
 '---', 'operonId: task001', 'priority: A # keep', 'datetimeCreated: 2026-01-01', 'datetimeModified: 2026-01-01T08:00:00',
 extra, '---', 'Markdown body', '',
].join('\n');
const modified = (text: string) => text.replace('2026-01-01T08:00:00', '2026-01-01T10:00:00');

for (const [label, source] of [
 ['mapped then canonical', dates.join('\n')], ['canonical then mapped', [...dates].reverse().join('\n')],
 ['equal dates', dates[0] + '\ndateScheduled: 2026-12-05'], ['empty alias', dates[0] + '\ndateScheduled:'],
 ['null and empty string', 'scheduled: null\ndateScheduled: ""'], ['only canonical', dates[1]], ['only mapped', dates[0]],
 ['typed fields', 'scheduled: 2026-12-05T13:00\n# private metadata\nFlag: false\nMixed: [0, "0", true]\nNested:\n  keep: "yes"\ntags: [foo, bar]'],
]) test('File Task priority preserves exact unrelated YAML and body — ' + label, async () => {
 const sourceText = yamlTask(source), f = fileEditorFixture(sourceText);
 assert.ok(await f.save('{{priority:: B}}', ['priority']));
 assert.equal(f.disk(), modified(sourceText).replace('priority: A', 'priority: B'));
 assert.equal(f.counts().writes, 1);
 assert.deepEqual(f.timestamps, ['2026-01-01T10:00:00']);
});

test('File Task Notes and Additional commit together without rewriting date aliases or CRLF', async () => {
 const content = yamlTask([...dates, 'note: before', 'Count: 0 # quantity'].join('\n')).replace(/\n/g, '\r\n');
 const f = fileEditorFixture(content);
 assert.ok(await f.save('{{note:: after}}', ['note'], [
  { propertyName: 'Count', expected: { present: true, value: 0 }, value: 3, nativeType: 'number', preserveSource: true },
 ]));
 assert.equal(f.disk(), modified(content).replace('note: before', 'note: after').replace('Count: 0', 'Count: 3'));
 assert.equal(f.counts().writes, 1);
});

test('Additional alone preserves both dates and refuses a stale expected value', async () => {
 const content = yamlTask([...dates, 'Author: old'].join('\n'));
 for (const value of ['stale', 'old']) {
  const f = fileEditorFixture(content);
  const result = await f.save('', [], [{ propertyName: 'Author', expected: { present: true, value }, value: 'new', nativeType: 'text' }]);
  assert.ok(result);
  assert.equal(result.pending?.[0].property.name, value === 'old' ? undefined : 'Author');
  assert.equal(f.disk(), value === 'old' ? modified(content).replace('Author: old', 'Author: new') : content);
  assert.equal(f.timestamps.length, Number(value === 'old'));
 }
});

test('File Task no-op does not backfill timestamps or trigger a parent refresh', async () => {
 const content = yamlTask(dates.join('\n')), f = fileEditorFixture(content);
 assert.ok(await f.save('', []));
 assert.equal(f.disk(), content);
 assert.deepEqual(f.counts(), { transactions: 0, writes: 0, saves: 0 });
 assert.deepEqual(f.timestamps, []);
});

test('File Task never merges two targeted date aliases or rewrites an anchored value', async () => {
 for (const source of [dates.join('\n'), 'scheduled: &day 2026-12-05\nMirror: *day']) {
  const content = yamlTask(source), f = fileEditorFixture(content);
  assert.deepEqual((await f.save('{{scheduled:: 2026-12-20}}', ['dateScheduled'])).pending, [{ keys: ['dateScheduled'], reviewScheduled: true }]);
  assert.equal(f.disk(), content);
  assert.equal(f.counts().saves, 0);
 }
});

test('File Task updates the sole existing alias in place, including an explicit clear', async () => {
 for (const day of ['2026-12-20', '']) {
  const content = yamlTask(dates[1]), f = fileEditorFixture(content);
  assert.ok(await f.save(day ? '{{scheduled:: ' + day + '}}' : '', ['dateScheduled']));
  const doc = readFileTaskPropertyDocument(f.disk())!;
  assert.equal(doc.frontmatter.dateScheduled, day || null);
  assert.ok(doc.order.includes('dateScheduled'));
  assert.ok(!doc.order.includes('scheduled'));
 }
});

test('Explicit empty property removal only touches the requested name and Modified', async () => {
 const content = yamlTask([...dates, 'Empty:', 'Keep: null'].join('\n')), f = fileEditorFixture(content);
 assert.ok(await f.save('', [], [{ propertyName: 'Empty', expected: { present: true, value: null }, value: null, remove: true, preserveSource: true }]));
 assert.equal(f.disk(), modified(content).replace('Empty:\n', ''));
});

test('Priority preserves explicit creation values and only backfills a missing creation key', async () => {
 for (const created of ['datetimeCreated:', 'dateCreated: null', 'datetimeCreated: ["2026-01-02", "2026-01-03"]', 'DateCreated: ""', '']) {
  const content = yamlTask(dates[0]).replace('datetimeCreated: 2026-01-01\n', created ? created + '\n' : '');
  const f = fileEditorFixture(content);
  assert.ok(await f.save('{{priority:: B}}', ['priority']));
  const expected = modified(content).replace('priority: A', 'priority: B');
  assert.equal(f.disk(), created ? expected : expected.replace('\n---\nMarkdown', '\ndatetimeCreated: 2026-01-10T08:00:00\n---\nMarkdown'));
 }
});

test('Priority does not replace a non-timestamp Modified property with a scalar', async () => {
 for (const modified of ['["first", "second"]', 'private text', 'false', '123', 'project 2027', '2026-02-31']) {
  const content = yamlTask(dates[0]).replace('2026-01-01T08:00:00', modified);
  const f = fileEditorFixture(content);
  assert.ok(await f.save('{{priority:: B}}', ['priority']));
  assert.equal(f.disk(), content.replace('priority: A', 'priority: B'));
 }
});

test('A mapping cannot transfer ownership of a reserved property to a managed edit', async () => {
 const content = yamlTask('tags: [trip, travel]').replace('datetimeModified: 2026-01-01T08:00:00\n', '');
 const f = fileEditorFixture(content, { datetimeModified: 'tags' });
 assert.equal(await f.save('{{priority:: B}}', ['priority']), false);
 assert.equal(f.disk(), content);
 assert.equal(f.counts().saves, 0);
});

test('A Priority already applied in the source is a no-op even if the draft was dirty', async () => {
 const content = yamlTask(dates[0]), f = fileEditorFixture(content);
 assert.ok(await f.save('{{priority:: A}}', ['priority']));
 assert.equal(f.disk(), content);
 assert.deepEqual(f.counts(), { transactions: 0, writes: 0, saves: 0 });
});

test('File Task saves still include changes issued by task rules and the active timer', async () => {
 const content = yamlTask([...dates, 'duration: 1', 'status: Open'].join('\n')), f = fileEditorFixture(content);
 f.main.maybeApplyScheduledAutomationToParsedTask = (task: { fields: { key: string; value: string }[] }) => {
  task.fields.find(field => field.key === 'status')!.value = 'Planned';
 };
 assert.ok(await f.save('{{priority:: B}}', ['priority'], [], { duration: '5' }));
 assert.equal(f.disk(), modified(content).replace('priority: A', 'priority: B').replace('status: Open', 'status: Planned').replace('duration: 1', 'duration: 5'));
});

test('Malformed frontmatter never falls back to a full Task Editor rewrite', async () => {
 const content = yamlTask('scheduled: 2026-12-05\nscheduled: 2026-12-12'), f = fileEditorFixture(content);
 await assert.rejects(f.save('{{priority:: B}}', ['priority']));
 assert.equal(f.disk(), content);
 assert.equal(f.counts().saves, 0);
});

// An open editor is evidence of a draft, never of a completed vault write.
test('a stale clean tab cannot replace an external sentence on disk', async () => {
 const content = yamlTask(dates.join('\n')), f = fileEditorFixture(content);
 f.changeDisk(content + 'External sentence\n');
 assert.ok(await f.save('{{priority:: B}}', ['priority']));
 assert.equal(f.disk(), modified(content).replace('priority: A', 'priority: B') + 'External sentence\n');
 assert.equal(f.native.view.editor.getValue(), f.disk());
});

for (const kind of ['stale', 'missing', 'changed id', 'double'] as const) test('unsafe open draft retains both versions — ' + kind, async () => {
 const content = yamlTask(dates.join('\n')), f = fileEditorFixture(content), draft = content + 'Local sentence\n';
 if (kind === 'stale') f.changeDisk(content + 'External sentence\n');
 if (kind === 'missing') Object.assign(f.native.view, { lastSavedData: null, data: draft });
 if (kind === 'changed id') {
  f.changeDisk(content.replace('task001', 'different'));
  Object.assign(f.native.view, { lastSavedData: f.disk() });
 }
 f.native.edit(draft);
 if (kind === 'double') f.addView(content + 'Other sentence\n');
 const disk = f.disk();
 assert.equal(await f.save('{{priority:: B}}', ['priority']), false);
 assert.equal(f.disk(), disk);
 assert.equal(f.native.view.editor.getValue(), draft);
 assert.deepEqual(f.counts(), { transactions: 0, writes: 0, saves: 0 });
});

test('one dirty native draft and one clean tab commit together without a native save', async () => {
 const content = yamlTask(dates.join('\n')), f = fileEditorFixture(content), draft = content + 'Hotel reservation\n';
 f.addView(draft);
 assert.ok(await f.save('{{priority:: B}}', ['priority']));
 assert.equal(f.disk(), modified(draft).replace('priority: A', 'priority: B'));
 assert.ok(f.views.every(view => view.editor.getValue() === f.disk()));
 assert.deepEqual(f.counts(), { transactions: 2, writes: 1, saves: 0 });
});

test('matching the requested priority only in an unsaved draft still requires disk verification', async () => {
 const content = yamlTask(dates.join('\n')), f = fileEditorFixture(content), draft = content.replace('priority: A', 'priority: B') + 'Hotel\n';
 f.native.edit(draft);
 assert.ok(await f.save('{{priority:: B}}', ['priority']));
 assert.equal(f.disk(), draft);
 assert.deepEqual(f.counts(), { transactions: 0, writes: 1, saves: 0 });
});

test('editor and disk line endings stay independent across two verified writes', async () => {
 const content = yamlTask(dates.join('\n')), f = fileEditorFixture(content.replace(/\n/g, '\r\n'));
 f.native.edit(content + 'First\n');
 assert.ok(await f.save('{{priority:: B}}', ['priority']));
 f.native.edit(f.native.view.editor.getValue() + 'Second\n');
 assert.ok(await f.save('{{priority:: C}}', ['priority']));
 const expected = modified(content).replace('priority: A', 'priority: C') + 'First\nSecond\n';
 assert.equal(f.disk(), expected.replace(/\n/g, '\r\n'));
 assert.equal(f.native.view.editor.getValue(), expected);
});

for (const when of ['before', 'after', 'noop', 'unknown', 'disk unavailable'] as const) test('only a disk receipt acknowledges a save — ' + when, async () => {
 const content = yamlTask(dates.join('\n')), f = fileEditorFixture(content);
 const draft = content + 'Draft\n', expected = modified(draft).replace('priority: A', 'priority: B');
 f.native.edit(draft);
 const vault = f.app.vault, process = vault.process.bind(vault), read = vault.read.bind(vault);
 let attempts = 0, offline = when === 'disk unavailable';
 vault.read = async file => { if (offline) throw new Error('unreadable'); return read(file); };
 vault.process = async (file, change) => {
  attempts++;
  if (when === 'before') { change(f.disk()); throw new Error('offline'); }
  if (when === 'noop') return change(f.disk());
  const result = await process(file, change);
  if (when === 'after') throw new Error('lost acknowledgement');
  if (when === 'unknown') offline = true;
  return result;
 };
 const result = await f.save('{{priority:: B}}', ['priority']);
 assert.equal(!!result, when === 'after');
 assert.equal(f.disk(), when === 'after' || when === 'unknown' ? expected : content);
 assert.equal(f.native.view.editor.getValue(), when === 'after' ? expected : draft);
 assert.equal(attempts, when === 'disk unavailable' ? 0 : 1);
 if (when === 'unknown') {
  assert.equal(await f.save('{{priority:: B}}', ['priority']), false);
  offline = false;
  assert.ok(await f.save('{{priority:: B}}', ['priority']));
  assert.equal(f.native.view.editor.getValue(), expected);
  assert.equal(attempts, 1, 'reconcile from disk without replay');
 }
});

for (const race of ['text', 'disk', 'file', 'identity', 'baseline', 'mapping'] as const) test('commit-time guard rejects a last-moment change — ' + race, async () => {
 const content = yamlTask(dates.join('\n')), f = fileEditorFixture(content), vault = f.app.vault;
 const process = vault.process.bind(vault);
 vault.process = (file, change) => {
  if (race === 'text') f.native.edit(content + 'Typed at the last moment');
  if (race === 'disk') f.changeDisk(content + 'New disk text');
  if (race === 'file') vault.getAbstractFileByPath = () => Object.assign(Object.create(TFile.prototype), file);
  if (race === 'identity') f.duplicate();
  if (race === 'baseline') Object.assign(f.native.view, { lastSavedData: 'different' });
  if (race === 'mapping') f.main.settings.keyMappings = [];
  return process(file, change);
 };
 assert.equal(await f.save('{{priority:: B}}', ['priority']), false);
 assert.equal(f.disk(), race === 'disk' ? content + 'New disk text' : content);
 assert.equal(f.native.view.editor.getValue(), race === 'text' ? content + 'Typed at the last moment' : content);
 assert.deepEqual(f.counts(), { transactions: 0, writes: 0, saves: 0 });
});

test('late body typing survives the exact acknowledgement and the next edit', async () => {
 const content = yamlTask(dates.join('\n')), f = fileEditorFixture(content);
 const process = f.app.vault.process.bind(f.app.vault), late = 'Still typing\n';
 f.app.vault.process = async (file, change) => {
  const result = await process(file, change); f.native.edit(content + late);
  return result;
 };
 assert.ok(await f.save('{{priority:: B}}', ['priority']));
 const saved = modified(content).replace('priority: A', 'priority: B');
 assert.equal(f.disk(), saved); assert.equal(f.native.view.editor.getValue(), saved + late);
 f.app.vault.process = process;
 assert.ok(await f.save('{{priority:: C}}', ['priority']));
 assert.equal(f.disk(), saved.replace('priority: B', 'priority: C') + late);
});

test('a rejected native refresh retries only the display after a verified save', async () => {
 const content = yamlTask(dates.join('\n')), f = fileEditorFixture(content), editor = f.native.view.editor;
 const transaction = editor.transaction.bind(editor); let attempts = 0;
 editor.transaction = (...args) => { if (++attempts === 1) throw new Error('view not ready'); transaction(...args); };
 assert.ok(await f.save('{{priority:: B}}', ['priority']));
 assert.equal(f.disk(), modified(content).replace('priority: A', 'priority: B'));
 assert.equal(editor.getValue(), f.disk()); assert.equal(attempts, 2);
 assert.equal(f.counts().writes, 1); assert.equal(f.timestamps.length, 1);
});

test('overlapping editor saves serialize and rebuild from the previous confirmed result', async () => {
 const content = yamlTask([...dates, 'note: old'].join('\n')), f = fileEditorFixture(content);
 const results = await Promise.all([f.save('{{priority:: B}}', ['priority']), f.save('{{note:: new}}', ['note'])]);
 assert.ok(results.every(Boolean));
 assert.equal(f.disk(), modified(content).replace('priority: A', 'priority: B').replace('note: old', 'note: new'));
 assert.equal(f.counts().writes, 2);
});

test('a different same-file operation cannot lend this editor its disk receipt', async () => {
 const content = yamlTask('Count: 0'), f = fileEditorFixture(content);
 const other = content + 'External\n';
 const result = await f.main.saveSynchronizedTaskEditor({
  taskLine: '- [ ] task {{operonId:: task001}} {{priority:: B}}', isNew: false,
  sourceSync: { operonId: 'task001', baseline: state(), changedKeys: ['priority'] },
 }, async (request: { markdownSource: { outcome?: string } }, task: unknown) =>
  f.main.applyTaskEditorMutationWithFeedback(task, request, async () => {
   const applied = await f.main.writer.applyExactMarkdownSourceMutation(f.file.path, content, other);
   assert.equal(applied.outcome, 'committed');
   return false;
  }));
 assert.equal(f.disk(), other);
 assert.equal(result, false);
 assert.deepEqual(f.notices, ['failed-before-commit']);
});

test('retry does not duplicate a YAML insertion in a view with late typing', async () => {
 const text = '---\noperonId: task001\n---\nbody', next = text.replace('001\n', '001\npriority: B\n');
 const f = nativeFixture(text), first = f.addView(), second = f.addView(), port = await f.source();
 const process = f.app.vault.process.bind(f.app.vault), transaction = second.view.editor.transaction.bind(second.view.editor);
 f.app.vault.process = async (file, change) => {
  const result = await process(file, change); first.edit(text.replace('operonId', 'Group: 1\noperonId')); return result;
 };
 let attempts = 0;
 second.view.editor.transaction = (...args) => { if (!attempts++) throw new Error('one missed refresh'); transaction(...args); };
 await port.write(text, next);
 assert.equal(first.view.editor.getValue(), next.replace('operonId', 'Group: 1\noperonId'));
 assert.equal(second.view.editor.getValue(), next);
 assert.deepEqual(f.counts(), { transactions: 2, writes: 1, saves: 0 });
});

test('completion-mode-only edits reach the existing inline series save', async () => {
 const content = '- [ ] task {{operonId:: task001}} {{repeat:: every day}} {{repeatSeriesId:: seriesA}}';
 const f = mainFixture(content);
 let calls = 0;
 await f.main.saveSynchronizedTaskEditor({ taskLine: content, isNew: false, inlineCompletionMode: 'keep-completed',
  sourceSync: { operonId: 'task001', baseline: (await f.main.readTaskEditorSource('task001')).state, changedKeys: [] },
 }, async () => { calls++; return false; });
 assert.equal(calls, 1);
});

test('a busy file times out without a deferred write and leaves independent files available', async () => {
 const f = fileEditorFixture(yamlTask('Count: 0')), writer = f.main.writer as TaskWriter;
 const other = nativeFixture(); other.file.path = 'other.md';
 const owned = await f.source();
 let late = 0;
 await writer.withMarkdownSource(owned, async () => {
  const blocked = writer.withQueuedMarkdownSource(await f.source(), async () => { late++; }, 15);
  assert.equal(await writer.withQueuedMarkdownSource(await other.source(), async () => 'ok'), 'ok');
  await assert.rejects(blocked, MarkdownSourceBusy);
 });
 await writer.waitForMarkdownSources([f.file.path]);
 assert.equal(late, 0); assert.equal(writer.hasMarkdownSource(f.file), false);
});

test('a user decision releases the file and cannot commit after an intervening save', async () => {
 const f = fileEditorFixture(yamlTask('Count: 0')), writer = f.main.writer as TaskWriter, source = await f.source();
 const text = await source.read();
 await assert.rejects(writer.withQueuedMarkdownSource(source, async () => {
  await writer.outsideMarkdownSource(source, async () => {
   assert.equal(writer.hasMarkdownSource(f.file), false);
   assert.ok(await f.save('{{priority:: B}}', ['priority']));
   return true;
  });
  await source.write(text, 'stale');
 }), /changed/);
 assert.equal(f.disk(), modified(text).replace('priority: A', 'priority: B'));
 assert.equal(f.counts().writes, 1);
});

test('view.data alone never proves that an unsaved sentence is stale', async () => {
 const content = yamlTask('Count: 0'), f = fileEditorFixture(content);
 f.native.edit(content + 'Unconfirmed draft');
 Object.assign(f.native.view, { lastSavedData: undefined, data: f.native.view.editor.getValue() });
 assert.equal(await f.save('{{priority:: B}}', ['priority']), false);
 assert.equal(f.disk(), content);
 assert.equal(f.native.view.editor.getValue(), content + 'Unconfirmed draft');
});

test('a same-path replacement before the final writer lookup never receives the submitted patch', async () => {
 const content = yamlTask('Count: 0'), f = fileEditorFixture(content);
 const replacement = Object.assign(Object.create(TFile.prototype), f.file);
 f.main.maybeApplyPeriodicNoteParentRealignmentToPayload = () => { f.app.vault.getAbstractFileByPath = () => replacement; };
 assert.equal(await f.save('{{priority:: B}}', ['priority']), false);
 assert.equal(f.counts().writes, 0); assert.equal(f.disk(), content);
});

test('a matching unpersisted buffer cannot erase a failed Task Editor edit during refresh', async () => {
 const content = yamlTask('Count: 0'), f = fileEditorFixture(content), { editor } = contentFixture();
 f.native.edit(content.replace('priority: A', 'priority: B'));
 f.app.vault.process = async () => { throw new Error('failed'); };
 assert.equal(await f.save('{{priority:: B}}', ['priority']), false);
 editor.fieldValues.priority = 'B';
 editor.persistedFieldValues.priority = 'A';
 editor.readSource = () => f.main.readTaskEditorSource('task001');
 await editor.refreshTaskSource();
 assert.equal(editor.persistedFieldValues.priority, 'A'); assert.equal(editor.fieldValues.priority, 'B');
 assert.equal(f.disk(), content);
});

test('a failed display repair never reverts a confirmed priority on refresh', async () => {
 const content = yamlTask('Count: 0'), f = fileEditorFixture(content), { editor } = contentFixture();
 f.native.view.editor.transaction = () => { throw new Error('cannot display'); };
 const result = await f.save('{{priority:: B}}', ['priority']);
 assert.deepEqual(f.notices, ['committed-repair-scheduled']);
 assert.equal(result.canonicalState.fieldValues.priority, 'B');
 editor.fieldValues.priority = editor.persistedFieldValues.priority = 'B';
 editor.readSource = () => f.main.readTaskEditorSource('task001');
 await editor.refreshTaskSource();
 assert.equal(editor.fieldValues.priority, 'B');
 assert.equal(editor.persistedFieldValues.priority, 'B'); assert.equal(f.counts().writes, 1);
});

test('Task and Property Editor waits survive a closing Markdown pop-out', async () => {
 const f = nativeFixture();
 const peer = { setTimeout: () => assert.fail('A closing pop-out cannot own the save timer') };
 Object.assign(f.addView().view, { saving: true, containerEl: { ownerDocument: { defaultView: peer } } });
 const views = () => f.views;
 const task = createTaskEditorMarkdownSource(f.app, f.file, views);
 const waiting = task.waitForNativeSave();
 const properties = capturePropertyEditorMarkdown(f.app, f.file, views);
 f.views.length = 0;
 f.changeDisk('last native save');
 const [, source] = await Promise.all([waiting, properties]);
 assert.equal(await task.read(), 'last native save');
 assert.equal(await source.read(), 'last native save');
 f.changeDisk('newer edit');
 for (const editor of [task, source]) {
  await assert.rejects(editor.write('last native save', 'stale edit'), PropertyEditorSourceConflict);
 }
 assert.equal(f.disk(), 'newer edit');
 assert.deepEqual(f.counts(), { writes: 0, transactions: 0, saves: 0 });
});

test('normal editor waiting on a native save snapshots the completed disk revision', async () => {
 const text = yamlTask('Count: 0'), f = fileEditorFixture(text);
 Object.assign(f.native.view, { saving: true, containerEl: { ownerDocument: { defaultView: globalThis } } });
 const save = f.save('{{priority:: B}}', ['priority']);
 await new Promise(resolve => setTimeout(resolve, 5));
 const saved = text + 'Just saved\n';
 f.changeDisk(saved); f.native.edit(saved);
 Object.assign(f.native.view, { saving: false, lastSavedData: saved });
 assert.ok(await save); assert.equal(f.disk(), modified(saved).replace('priority: A', 'priority: B'));
});

test('unknown Inline acknowledgement cannot trigger an extra recovery read inside TaskWriter', async () => {
 const f = mainFixture('- [ ] original {{operonId:: task001}}'), before = f.disk(), next = before.replace('original', 'changed');
 const writer = f.main.writer as TaskWriter, source = await f.source();
 const read = f.app.vault.read.bind(f.app.vault);
 let probes = 0;
 f.app.vault.read = async file => { if (!probes++) throw new Error('verification unavailable'); return read(file); };
 const attempt = await writer.withQueuedMarkdownSource(source, () => writer.applyExactMarkdownSourceMutation(
  f.file.path, before, next, undefined, undefined, 'plugin', source));
 assert.equal(attempt.outcome, 'failed'); assert.equal(source.outcome, 'outcome-unknown');
 assert.equal(probes, 1); assert.equal(f.disk(), next); assert.equal(f.native.view.editor.getValue(), before);
 assert.equal(f.counts().writes, 1);
});

test('a concurrent disk-only edit between capture and the exact Inline write is preserved', async () => {
 const f = mainFixture('- [ ] original {{operonId:: task001}}'), before = f.disk();
 f.views.length = 0;
 const source = await f.source();
 f.changeDisk(before + '\nLatest disk');
 const result = await f.main.writer.withQueuedMarkdownSource(source, () => f.main.writer.applyExactMarkdownSourceMutation(
  f.file.path, before, 'stale', undefined, undefined, 'plugin', source));
 assert.notEqual(result.outcome, 'committed'); assert.equal(f.disk(), before + '\nLatest disk');
 assert.equal(f.counts().writes, 0);
});

for (const kind of ['additional', 'later body', 'new intent'] as const) test('readback recovery checks the exact submission without replay — ' + kind, async () => {
 const content = yamlTask('Author: old'), f = fileEditorFixture(content);
 const draft = content + 'First\n';
 f.native.edit(draft);
 const vault = f.app.vault, process = vault.process.bind(vault), read = vault.read.bind(vault);
 let attempts = 0, offline = false;
 vault.read = async file => { if (offline) throw new Error('unreadable'); return read(file); };
 vault.process = async (file, change) => {
  attempts++;
  const result = await process(file, change);
  offline = attempts === 1;
  return result;
 };
 const submit = (value: string) => kind === 'additional'
  ? f.save('', [], [{propertyName:'Author',expected:{present:true,value:'old'},value:'new',nativeType:'text'}])
  : f.save('{{priority:: ' + value + '}}', ['priority']);
 assert.equal(await submit('B'), false);
 assert.deepEqual(f.notices, ['outcome-unknown']);
 offline = false;
 if (kind === 'later body') f.native.edit(draft + 'Second\n');
 const result = await submit(kind === 'new intent' ? 'C' : 'B');
 assert.ok(result);
 assert.equal(attempts, 1);
 if (kind === 'new intent') assert.deepEqual(result.pending[0].keys, ['priority']);
 const committed = kind === 'additional' ? modified(draft).replace('Author: old','Author: new')
  : modified(draft).replace('priority: A', 'priority: B');
 assert.equal(f.disk(), committed);
 assert.equal(f.native.view.editor.getValue(), committed + (kind === 'later body' ? 'Second\n' : ''));
 assert.deepEqual(f.notices, ['outcome-unknown']);
});

test('a recurrence decision still hands the confirmed editor source to its status mutation', async () => {
 const content = yamlTask('repeat: every day\nrepeatSeriesId: seriesA'), f = fileEditorFixture(content);
 f.main.resolveEditorRepeatTemporalScope = () => ({action:'skipAndCancel'});
 let owned = false;
 f.main.updatePluginUiTaskStatusAndRefresh = (_id:string,_patch: unknown, options:{ownedMarkdownSources?: ReturnType<typeof createTaskEditorMarkdownSource>[]}) => {
  const source = options.ownedMarkdownSources?.[0];
  owned = !!source && f.main.writer.isMarkdownSourceOwner(source);
  return 'cancelled';
 };
 await f.save('{{priority:: B}}', ['priority']);
 assert.ok(owned);
 assert.equal(f.disk(), content);
});

test('a guarded editor recurrence source can include one currently verified native sentence', async () => {
 const text = '- [ ] Repeat {{operonId:: task001}}\n', f = mainFixture(text);
 f.native.edit(text + 'Draft sentence\n');
 const source = await f.source(), before = await source.read(), after = before.replace('[ ]', '[-]');
 const writer = f.main.writer as TaskWriter;
 const result = await writer.withQueuedMarkdownSource(source, () => writer.runExclusiveTaskMutation(permit =>
  writer.applyTaskSourceMutation({ kind: 'modify', filePath: f.file.path, expectedContent: before, nextContent: after }, undefined, permit, 'plugin', source)));
 assert.equal(result.outcome, 'committed');
 assert.equal(source.verifiedText, after); assert.equal(f.disk(), after); assert.equal(f.native.view.editor.getValue(), after);
 assert.equal(f.counts().writes, 1);
});

for (const newline of ['\n', '\r\n']) for (const first of ['inline', 'yaml']) test(
 'one note keeps both edits and original line endings — ' + first + ' first, ' + (newline === '\n' ? 'LF' : 'CRLF'), async () => {
 const line = '- [ ] Walk {{operonId:: task002}} {{priority:: A}}';
 const content = (yamlTask(dates.join('\n')) + line + '\nEnd\n').replace(/\n/g, newline);
 const f = fileEditorFixture(content), main = f.main;
 const original = main.indexer.getTask('task001');
 const inlineTask = { ...original, operonId: 'task002', description: 'Walk', fieldValues: {operonId:'task002', priority:'A'},
  primary: {filePath:f.file.path, lineNumber:content.split(newline).indexOf(line), format:'inline'} };
 main.indexer.getTask = (id: string) => id === 'task001' ? original : id === 'task002' ? inlineTask : null;
 Object.assign(main, { needsDirectInlineParentPlacement: () => false, storage: { getCommittedInlinePropertyDefinitions: () => ({}) }, markInternalTaskWrite() {} });
 f.native.edit(content.replace(/\r\n/g, '\n') + 'Hotel\n');
 const saveYaml = () => f.save('{{priority:: B}}', ['priority']);
 const saveInline = () => main.saveSynchronizedTaskEditor({
  taskLine: line.replace('priority:: A', 'priority:: C'), isNew: false,
  sourceSync: { operonId: 'task002', baseline: { fieldValues: inlineTask.fieldValues }, changedKeys: ['priority'] },
 }, (request: unknown, task: unknown) => main.applyTaskEditorMutationWithFeedback(task, request,
  () => main.applyEditedTaskDirectFromView(task, request, {})));
 const results = await Promise.all(first === 'yaml' ? [saveYaml(), saveInline()] : [saveInline(), saveYaml()]);
 assert.ok(results.every(Boolean));
 const nextLine = line.replace('priority:: A','priority:: C') + ' {{datetimeModified:: 2026-01-01T10:00:00}}';
 assert.equal(f.disk(), modified(content).replace('priority: A','priority: B').replace(line, nextLine) + 'Hotel' + newline);
 assert.equal(f.native.view.editor.getValue(), f.disk().replace(/\r\n/g, '\n'));
 assert.equal(f.counts().writes, 2);
});

const inline = '- [ ] original {{operonId:: task001}} {{priority:: A}}';
for (const remoteFirst of [true, false]) test(`native description plus editor priority survive either refresh order (${remoteFirst})`, async () => {
 const f = mainFixture(inline), baseline = (await f.main.readTaskEditorSource('task001')).state;
 const draft = { ...baseline, fieldValues: { ...baseline.fieldValues, priority: 'B' } };
 if (remoteFirst) f.native.edit(inline.replace('original', 'native text') + '\nunsaved body');
 const changedKeys = taskEditorChangedKeys(baseline, draft);
 if (!remoteFirst) f.native.edit(inline.replace('original', 'native text') + '\nunsaved body');
 const result = await f.main.saveSynchronizedTaskEditor({ taskLine: inline.replace('priority:: A', 'priority:: B'), isNew: false, inlineCompletionMode: 'keep-completed', fileBody: null, sourceSync: { operonId: 'task001', baseline, changedKeys } }, async (request: { markdownSource: { read(): Promise<string>; write(before: string, next: string): Promise<string> }; taskLine: string }, fresh: { description: string }) => {
  assert.equal(fresh.description, 'native text'); const before = await request.markdownSource.read();
  await request.markdownSource.write(before, request.taskLine + '\nunsaved body'); return true;
 });
 assert.ok(result); assert.match(f.disk(), /native text/); assert.match(f.disk(), /priority:: B/); assert.match(f.disk(), /unsaved body/);
 assert.equal(result.canonicalState.description, 'native text');
});
test('source scanner follows shifted inline line and rejects deleted or duplicate identities', async () => {
 const f = mainFixture('heading\n\n' + inline); assert.equal((await f.main.readTaskEditorSource('task001')).lineNumber, 2);
 f.native.edit(inline + '\n' + inline); await assert.rejects(f.main.readTaskEditorSource('task001'), /identity/);
 f.native.edit('- [ ] replacement {{operonId:: other01}}'); await assert.rejects(f.main.readTaskEditorSource('task001'), /identity/);
 f.native.edit(inline); f.duplicate(); await assert.rejects(f.main.readTaskEditorSource('task001'), /identity/);
});
test('file task source reads native YAML and leaves its body intact', async () => {
 const f = mainFixture('---\noperonId: task001\npriority: B\ncustom: keep\n---\nunsaved body', 'yaml');
 const snapshot = await f.main.readTaskEditorSource('task001'); assert.equal(snapshot.state.fieldValues.priority, 'B'); assert.equal(snapshot.state.description, 'task');
 assert.equal(f.counts().saves, 0); assert.match(f.native.view.editor.getValue(), /custom: keep/);
});
test('source failure never calls the domain writer or recreates a removed task', async () => {
 const f = mainFixture(inline); f.remove(); let saves = 0;
 const result = await f.main.saveSynchronizedTaskEditor({ sourceSync: { operonId: 'task001', baseline: state(), changedKeys: ['priority'] }, taskLine: inline, isNew: false }, async () => { saves++; return true; });
 assert.equal(result, false); assert.equal(saves, 0); assert.equal(f.counts().saves, 0);
});

test('two editor sessions merge against the current source rather than their shared old baseline', async () => {
 const f = mainFixture(inline), baseline = (await f.main.readTaskEditorSource('task001')).state;
 const save = async (line: string, changedKeys: string[]) => f.main.saveSynchronizedTaskEditor({ taskLine: line, isNew: false, fileBody: null, sourceSync: { operonId: 'task001', baseline, changedKeys } }, async (request: { markdownSource: { read(): Promise<string>; write(before: string, next: string): Promise<string> }; taskLine: string }) => {
  await request.markdownSource.write(await request.markdownSource.read(), request.taskLine); return true;
 });
 await save(inline.replace('priority:: A', 'priority:: B'), ['priority']);
 await save(inline.replace('original', 'second editor'), ['_description']);
 assert.match(f.disk(), /second editor/); assert.match(f.disk(), /priority:: B/);
});
test('same-field conflict waits without writing either value', async () => {
 const f = mainFixture(inline), baseline = (await f.main.readTaskEditorSource('task001')).state;
 f.native.edit(inline.replace('original', 'remote'));
 let calls = 0;
 const receipt = await f.main.saveSynchronizedTaskEditor({ taskLine: inline.replace('original', 'local'), isNew: false, sourceSync: { operonId: 'task001', baseline, changedKeys: ['_description'] } }, async () => { calls++; return false; });
 assert.equal(calls, 0);
 assert.deepEqual(receipt.pending[0].keys, ['_description']);
 assert.match(f.native.view.editor.getValue(), /remote/); assert.equal(f.disk(), inline);
});
test('Priority commits while Scheduled waits and Due follows the source', async () => {
 const content = yamlTask('scheduled: 2026-12-05\ndateDue: 2026-12-15'), f = fileEditorFixture(content);
 const remote = content.replace('12-05','12-10').replace('12-15','12-20');
 f.native.edit(remote);
 const receipt = await f.save('{{dateScheduled:: 2026-12-08}} {{priority:: B}}', ['priority','dateScheduled']);
 assert.equal(f.disk(), modified(remote).replace('priority: A','priority: B'));
 assert.equal(receipt.canonicalState.fieldValues.dateDue, '2026-12-20');
 assert.deepEqual(receipt.pending[0].keys, ['dateScheduled']);
 assert.equal(f.timestamps.length, 1);
});
test('untouched mapped source fields use the new baseline while Additional expectations remain unchanged', async () => {
 const f = mainFixture(inline + ' {{custom:: old}}'), snapshot = await f.main.readTaskEditorSource('task001');
 f.native.edit(inline + ' {{custom:: new}}');
 const changes = [{ sourceName: 'Other', expected: { present: false }, mutation: { kind: 'set', value: 'typed' }, type: 'text' }];
 await f.main.saveSynchronizedTaskEditor({ taskLine: inline + ' {{custom:: old}}', isNew: false, inlineSourceFields: snapshot.parsed.fields, inlineProperties: changes, sourceSync: { operonId: 'task001', baseline: snapshot.state, changedKeys: ['priority'] } }, async (request: { inlineProperties: unknown; inlineSourceFields: { key: string; value: string }[] }) => {
  assert.deepEqual(request.inlineProperties, changes);
  assert.equal(request.inlineSourceFields.find(field => field.key === 'custom')?.value, 'new'); return false;
 });
});
const InlineWriter = methods('main.ts', ['replaceInlineTaskById'], {});
test('inline native saves retain the existing exclusive permit and writer queue', async () => {
 const host = new InlineWriter(), permit = {}, source = { read: async () => inline };
 let called = 0;
 Object.assign(host, { settings: { keyMappings: [] }, indexer: { hasDuplicateOperonIdConflict: () => false, getTask: () => ({ primary: { filePath: 'task.md' } }) },
  writer: { runExclusiveTaskMutation: async (operation: (token: object) => Promise<boolean>) => operation(permit),
   applyExactMarkdownSourceMutation: async (path: string, before: string, after: string, allowed: () => boolean, token: unknown, origin: string) => {
    assert.equal(path, 'task.md'); assert.equal(before, inline); assert.equal(after, 'next'); assert.equal(allowed(), true); assert.equal(token, permit); assert.equal(origin, 'plugin'); called++; return { outcome: 'committed' };
   } }, replaceInlineTaskLineInContent: () => 'next', markInternalTaskWrite() {},
 });
 assert.equal(await host.replaceInlineTaskById('task.md', 'task001', 'next', 0, { source, inlineProperties: [{}] }), true); assert.equal(called, 1);
});

const Recurrence = methods('src/systems/recurrence-service.ts', ['materializeInlineOccurrence'], { TFile, parseTaskLine, materializeInlineOccurrenceLines });
for (const bound of [true, false]) test(`recurrence keeps its existing domain path with native source binding=${bound}`, async () => {
 const file = Object.assign(Object.create(TFile.prototype) as TFile, { path: 'task.md', extension: 'md' });
 const host = new Recurrence(); let queued = 0, direct = 0, indexed = 0;
 Object.assign(host, { app: { vault: { getAbstractFileByPath: () => file, cachedRead: async () => inline,
  modify: async (_file: unknown, content: string) => { assert.match(content, /next001/); direct++; } } },
  writer: { hasMarkdownSource: () => bound, readTaskMarkdownSource: async () => inline + '\nunsaved body',
   applyExactMarkdownSourceMutation: async (_path: string, expected: string, next: string, _guard: unknown, _permit: unknown, origin: string) => {
    assert.match(expected, /unsaved body/); assert.match(next, /unsaved body/); assert.match(next, /next001/); assert.equal(origin, 'plugin'); queued++; return { outcome: 'committed' };
   } }, findTaskLine: () => 0, getSettings: () => ({ keyMappings: [], newOccurrencePosition: 'below' }),
  buildInlineTaskLine: () => inline.replace('task001', 'next001'), shouldReplaceCompletedInlineOccurrence: () => false,
  onBeforeCreatedTaskReindex() {}, indexer: { reindexFilePath: async () => { indexed++; } },
 });
 const result = await host.materializeInlineOccurrence({ sourceTask: { operonId: 'task001', primary: { filePath: file.path, lineNumber: 0 } }, fieldValues: { operonId: 'next001' } });
 assert.equal(result.taskId, 'next001'); assert.equal(indexed, 1); assert.equal(queued, bound ? 1 : 0); assert.equal(direct, bound ? 0 : 1);
});

test('a newly established source recurrence series is not replaced by a stale generated editor ID', async () => {
 const initial = inline + ' {{repeat:: every day}}', f = mainFixture(initial);
 const baseline = (await f.main.readTaskEditorSource('task001')).state;
 f.native.edit(initial + ' {{repeatSeriesId:: rssrc01}}');
 await f.main.saveSynchronizedTaskEditor({ taskLine: initial + ' {{repeatSeriesId:: rsdraft}}', isNew: false, sourceSync: { operonId: 'task001', baseline, changedKeys: ['repeatSeriesId'] } }, async (request: { taskLine: string }) => {
  assert.match(request.taskLine, /rssrc01/); assert.doesNotMatch(request.taskLine, /rsdraft/); return false;
 });
});

const InitialRender = methods('src/ui/task-editor-content.ts', ['whenInitialRenderReady', 'refreshDesktopFileProperties'], {});
test('initial presentation joins existing source and latest property work without new reads', async () => {
 const editor = new InitialRender();
 let sourceDone!: () => void, propertiesDone!: () => void, newerDone!: () => void, ready = false, reads = 0;
 editor.initialSourceRefresh = new Promise<void>(resolve => sourceDone = resolve);
 editor.loadDesktopFileProperties = () => { reads++; return new Promise<void>(resolve => propertiesDone = resolve); };
 editor.refreshDesktopFileProperties();
 const opening = editor.whenInitialRenderReady().then(() => { ready = true; });
 sourceDone(); await Promise.resolve(); assert.equal(ready, false);
 editor.loadDesktopFileProperties = () => { reads++; return new Promise<void>(resolve => newerDone = resolve); };
 editor.refreshDesktopFileProperties(); propertiesDone(); await Promise.resolve(); await Promise.resolve();
 assert.equal(ready, false); newerDone(); await opening; assert.equal(reads, 2);
});

const NameEditor = methods('src/ui/task-editor-content.ts', ['editsFileTaskTitle', 'editableName', 'setEditableName', 'renderFileTaskNameRow']);
const TitleIntent = methods('main.ts', ['applyTaskEditorSaveIntentToPayload']);
test('enabled editor name edits and clears the canonical mapped property, never the filename', () => {
 const editor = new NameEditor(), intent = new TitleIntent();
 Object.assign(editor, { settings: { fileTaskDisplayTitleEnabled: true }, onRenameFileTask() {}, description: 'slug', fieldValues: { fileTaskDisplayTitle: 'Before' } });
 for (const title of ['After', '']) {
  editor.setEditableName(title);
  assert.equal(editor.description, 'slug');
  assert.equal(editor.editableName, title);
  const payload: Record<string, string> = { operonId: 'task001' };
  intent.applyTaskEditorSaveIntentToPayload(payload, { fileTaskDisplayTitleChange: editor.fieldValues.fileTaskDisplayTitle });
  assert.deepEqual(payload, { operonId: 'task001', fileTaskDisplayTitle: title });
 }
});
test('disabled title setting and inline tasks retain description editing', () => {
 for (const file of [true, false]) {
  const editor = new NameEditor();
  Object.assign(editor, { settings: { fileTaskDisplayTitleEnabled: !file }, ...(file ? { onRenameFileTask() {} } : {}), description: 'slug', fieldValues: { fileTaskDisplayTitle: 'Before' } });
  editor.setEditableName('New filename');
  assert.equal(editor.description, 'New filename'); assert.equal(editor.fieldValues.fileTaskDisplayTitle, 'Before');
 }
});
test('external title refresh changes the field without invoking title-edit policy', async () => {
 const { editor } = contentFixture(); let suggestions = 0;
 editor.editsFileTaskTitle = true;
 editor.onFileTaskTitleChanged = () => { suggestions++; };
 editor.readSource = async () => ({ state: state({ fileTaskDisplayTitle: 'External title' }), filePath: 'old.md', lineNumber: 0 });
 await editor.refreshTaskSource();
 assert.equal(editor.fieldValues.fileTaskDisplayTitle, 'External title'); assert.equal(suggestions, 0);
});

const SavedTitleEditor = methods('src/ui/task-editor-content.ts', ['persistEditorState', 'setBaseline', 'notifySourceMove', 'taskSourceState', 'clearSaveTimer', 'editsFileTaskTitle', 'editableName', 'setEditableName', 'renameFileTask'], {
 t,
 localNow: () => '2026-10-25T02:00:00', parseRepeatRule: () => null,
 isManagedTaskFieldCanonicalKey: () => true,
 buildTaskEditorOperonField: (key: string, value: string) => ({ key, value, rawValue: value, sourceKey: key, type: 'text', isCanonical: true }),
 serializeTask, taskEditorChangedKeys, acknowledgeEditorProperties, mergeEditorMappings, isTaskEditorSaveCommit: (value: object) => !!value && typeof value === 'object' && 'canonicalState' in value,
});
function savedTitleEditor(preset: 'same' | 'kebab' | 'snake' = 'same') {
 const editor = new SavedTitleEditor(), events: string[] = [], policyTitles: string[] = [];
 const suggestion: { rendered: number; current: { filename: string; canCommit: () => boolean } | null } = { rendered: 0, current: null };
 const values = { operonId: 'task001', fileTaskDisplayTitle: 'Pre-existing drift' };
 Object.assign(editor, { settings: { ...DEFAULT_SETTINGS, fileTaskDisplayTitleEnabled: true, fileTaskFilenameRule: { preset } }, onRenameFileTask() {},
  description: 'slug', persistedDescription: 'slug', fieldValues: { ...values }, persistedFieldValues: { ...values },
  checkbox: 'open', tags: [], inlineCompletionMode: 'keep-completed', checkboxBodyRevision: 0, fileBodyDraft: '',
  existingTask: { filePath: 'slug.md', fields: [] }, submittedFileProperties: new Set(), editVersion: 1, fileTaskTitleRevision: 0,
  syncDerivedRepeatFieldsFromDraft() {}, maybeApplyScheduledAutomationToEditorState() {},
  syncCheckboxWithWorkflowStatus: () => ({ ok: true }), hasSemanticDraftChanges: () => true,
  syncTrackingFieldsFromIndex() {}, getPropertyChanges: () => ({ files: [], inline: [] }),
  applyCanonicalSaveCommit: (canonical: { fieldValues: Record<string, string> }) => { editor.persistedFieldValues = { ...canonical.fieldValues }; },
  onSave: async (request: { fileTaskDisplayTitleChange?: string }) => {
   events.push('saved');
   return { canonicalState: { fieldValues: { ...editor.fieldValues } } };
  },
  onFileTaskTitleChanged: async (title: string) => {
   policyTitles.push(title);
   assert.equal(events.at(-1), 'saved', 'title must be committed before asking or renaming');
   events.push('policy');
   return filenameSuggestionAfterTitleEdit(title, 'slug', 'ask', editor.settings.fileTaskFilenameRule);
  },
  getCurrentIndexedTask: () => ({ description: 'slug', primary: { filePath: 'slug.md' } }),
  getCompactTextSourcePath: () => 'slug.md',
  refreshFileTaskName() {},
  fileTaskNameRow: suggestion,
  renderFileTaskNameRow() { suggestion.current = null; },
  renderFileTaskRenameRow(value: { filename: string }, canCommit: () => boolean) { suggestion.rendered++; suggestion.current = { filename: value.filename, canCommit }; },
 });
 return { editor, events, policyTitles, suggestion };
}
test('a single property lookup does not enumerate the YAML document', () => {
 let scans = 0;
 const source = new Proxy(Object.defineProperty({ Amount: -0 }, 'hidden', { value: 1 }), {
  ownKeys(target) { scans++; return Reflect.ownKeys(target); },
 });
 assert.deepEqual(readRawYamlPropertyExpectation(source, 'Amount'), { present: true, value: -0 });
 for (const key of ['hidden', 'constructor', 'missing']) assert.equal(readRawYamlPropertyExpectation(source, key)?.present, false);
 assert.equal(scans, 0);
});

test('one synchronized save computes its changes once and preserves the submitted snapshot', async () => {
 const { editor } = savedTitleEditor();
 let comparisons = 0;
 Object.assign(editor, {
  recovery: { file: nativeFixture().file }, taskOperonId: 'task001', readSource: () => assert.fail('unexpected read'),
  persistedTags: [], persistedCheckbox: 'open', renderPendingEdits() {}, refreshTaskSource() {},
  editorChangedKeys(before: TaskEditorSourceState, after: TaskEditorSourceState) {
   comparisons++;
   return taskEditorChangedKeys(before, after);
  },
  applyCanonicalSaveCommit(canonical: TaskEditorSourceState, submitted: TaskEditorSourceState) {
   assert.equal(submitted.fieldValues.priority, 'B');
   assert.equal(canonical.fieldValues.priority, 'B');
  },
  onSave: async ({sourceSync}: {sourceSync: {changedKeys: string[]; baseline: TaskEditorSourceState}}) => {
   assert.deepEqual(sourceSync.changedKeys, ['priority']);
   assert.deepEqual(editor.submittedKeys, ['priority']);
   assert.equal(sourceSync.baseline.fieldValues.priority, undefined);
   editor.fieldValues.priority = 'C';
   return {canonicalState: state({priority: 'B'})};
  },
 });
 editor.fieldValues.priority = 'B';
 assert.equal((await editor.persistEditorState()).ok, true);
 assert.equal(editor.fieldValues.priority, 'C');
 assert.equal(comparisons, 1);
});

test('save bounds source field lookups and uses the first Scheduled alias for intent', async () => {
 const { editor } = savedTitleEditor();
 let accesses = 0;
 const fields = { ...editor.fieldValues, dateScheduled: '2026-12-05', ...Object.fromEntries(
  Array.from({ length: 64 }, (_, i) => ['extra' + i, String(i)]),
 ) };
 editor.fieldValues = fields;
 editor.existingTask.fields = [...Object.entries(fields), ['dateScheduled', '2026-12-12']].map(([key, value]) => ({
  get key() { accesses++; return key; }, value,
 }));
 let intent: string | undefined;
 editor.onSave = async (request: {dateScheduledIntent: string}) => {
  intent = request.dateScheduledIntent;
  return {canonicalState: state(fields)};
 };
 await editor.persistEditorState();
 assert.equal(intent, 'unchanged');
 assert.ok(accesses < 6 * editor.existingTask.fields.length, `source key reads: ${accesses}`);
});

test('suggestion follows a committed Operon edit, never pre-existing drift', async () => {
 const { editor, events, policyTitles, suggestion } = savedTitleEditor();
 await editor.persistEditorState();
 assert.equal(suggestion.rendered, 0); assert.deepEqual(events, ['saved']);
 editor.fieldValues.fileTaskDisplayTitle = 'Changed title';
 await editor.persistEditorState();
 assert.deepEqual(events, ['saved', 'saved', 'policy']); assert.equal(suggestion.rendered, 1);
 editor.fieldValues.fileTaskDisplayTitle = 'slug';
 await editor.persistEditorState();
 assert.equal(suggestion.rendered, 1, 'matching derived filename never creates a suggestion');
 editor.fieldValues.fileTaskDisplayTitle = '  Mobile saved title  ';
 await editor.persistEditorState();
 assert.equal(policyTitles.at(-1), 'Mobile saved title', 'mobile policy must receive the trimmed saved title');
 editor.settings.fileTaskDisplayTitleEnabled = false;
 editor.fieldValues.fileTaskDisplayTitle = 'Other title';
 await editor.persistEditorState();
 assert.equal(events.filter(event => event === 'policy').length, 3, 'disabled setting never runs title policy');
});

// These are the surviving UI revision guarantees, before rename dispatch.
test('a newer title invalidates an old Ask action and keeps the current derived or edited name', async () => {
 for (const [preset, expected] of [['same', 'Title B'], ['kebab', 'title-b'], ['snake', 'title_b']] as const) for (const filename of [expected, '02-custom-for-b']) {
  const { editor, suggestion } = savedTitleEditor(preset); const renamed: string[] = [];
  editor.onRenameFileTask = async (value: string) => { renamed.push(value); };
  editor.setEditableName('Title A'); await editor.persistEditorState();
  const old = suggestion.current!;
  editor.setEditableName('Title B');
  assert.equal(suggestion.current, null);
  await assert.rejects(editor.renameFileTask('title-a', old.canCommit), { message: t('taskEditor', 'fileTaskRenameFailed') });
  assert.deepEqual(renamed, []);
  await editor.persistEditorState();
  assert.equal(suggestion.current!.filename, expected);
  await editor.renameFileTask(filename, suggestion.current!.canCommit);
  assert.deepEqual(renamed, [filename]);
 }
});
test('delayed save or suggestion for A cannot restore a prompt after B is entered', async () => {
 for (const [preset, expected] of [['same', 'Title B'], ['kebab', 'title-b'], ['snake', 'title_b']] as const) for (const boundary of ['save', 'suggestion']) {
  const { editor, suggestion } = savedTitleEditor(preset);
  let release!: () => void, entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const ready = new Promise<void>(resolve => { entered = resolve; });
  const method = boundary === 'save' ? 'onSave' : 'onFileTaskTitleChanged';
  const original = editor[method]; let first = true;
  editor[method] = async (...args: unknown[]) => {
   const result = await original(...args);
   if (first) { first = false; entered(); await gate; }
   return result;
  };
  editor.setEditableName('Title A'); const saving = editor.persistEditorState();
  await ready; editor.setEditableName('Title B'); release(); await saving;
  assert.equal(suggestion.current, null);
  await editor.persistEditorState();
  assert.equal(suggestion.current!.filename, expected);
 }
});


test('a pending empty-field removal survives source refresh and retains conflict intent', async () => {
 const { editor } = contentFixture();
 editor.fieldValues.contexts = ''; editor.persistedFieldValues.contexts = '';
 editor.removedMappedProperties.set('contexts', { propertyName: 'Up', expected: { present: true, value: null }, remove: true });
 editor.readSource = async () => ({ state: state({ contexts: 'external' }), filePath: 'old.md', lineNumber: 4 });
 await editor.refreshTaskSource();
 assert.equal(editor.fieldValues.contexts, '');
 assert.equal(editor.removedMappedProperties.has('contexts'), true);
 assert.ok(editor.editorChangedKeys(editor.taskSourceState(true), editor.taskSourceState()).includes('contexts'));
});

test('a pending Inline date retains both source spellings when a different field commits', async () => {
 const initial = inline + ' {{scheduled:: 2026-12-05}}', f = mainFixture(initial);
 const mappings = DEFAULT_SETTINGS.keyMappings.map(m => m.canonicalKey === 'dateScheduled' ? { ...m, visiblePropertyName: 'scheduled' } : m);
 const m = f.main;
 m.settings.keyMappings = mappings;
 m.parseInlineTaskLine = (line: string, n: number, path: string) => parseTaskLine(line, n, path, mappings);
 const before = (await m.readTaskEditorSource('task001')).state;
 f.native.edit(initial + ' {{dateScheduled:: 2026-12-10}}');
 const result = await m.saveSynchronizedTaskEditor({
  taskLine: initial.replace('12-05', '12-08').replace('priority:: A', 'priority:: B'), isNew: false,
  sourceSync: { operonId: 'task001', baseline: before, changedKeys: ['dateScheduled','priority'] },
 }, async (request: any) => {
  const prior = await request.markdownSource.read();
  const next = mergeInlineEditorSource(prior, request.taskLine, request.inlineSourceFields, mappings);
  assert.ok(next); await request.markdownSource.write(prior, next); return true;
 });
 assert.equal(result.pending[0].keys[0], 'dateScheduled');
 assert.match(f.disk(), /priority:: B/);
 assert.match(f.disk(), /scheduled:: 2026-12-05/);
 assert.match(f.disk(), /dateScheduled:: 2026-12-10/);
});

test('a second save retains the pending schedule, derived time range and automatic workflow even after source reversion', async () => {
 const original = inline + ' {{status:: Open}}', f = mainFixture(original);
 const base = (await f.main.readTaskEditorSource('task001')).state;
 const line = inline.replace('priority:: A','priority:: B') + ' {{dateScheduled:: 2026-12-08}} {{datetimeStart:: 2026-12-08T10:00}} {{datetimeEnd:: 2026-12-08T11:00}} {{status:: Planned}}';
 const keys = ['dateScheduled','datetimeStart','datetimeEnd','status'];
 const remote = original + ' {{dateScheduled:: 2026-12-10}}';
 f.native.edit(remote);
 const sourceSync = { operonId:'task001',baseline:base,changedKeys:[...keys, 'priority'],scheduledWorkflow:true };
 let writes = 0;
 const save = async (request:any) => {
  writes++;
  assert.match(request.taskLine,/status:: Open/);
  assert.doesNotMatch(request.taskLine,/12-08/);
  await request.markdownSource.write(await request.markdownSource.read(), request.taskLine); return true;
 };
 const receipt = await f.main.saveSynchronizedTaskEditor({ taskLine:line, isNew:false, sourceSync }, save);
 assert.deepEqual(new Set(receipt.pending[0].keys), new Set(keys));
 for (const text of [f.disk(), original.replace('priority:: A','priority:: B')]) {
  f.native.edit(text);
  const retry = await f.main.saveSynchronizedTaskEditor({taskLine:line,isNew:false,sourceSync:{...sourceSync,scheduledWorkflow:false,changedKeys:keys,awaiting:receipt.pending}}, save);
  assert.deepEqual(new Set(retry.pending[0].keys), new Set(keys));
 }
 assert.equal(writes, 1);
});

test('a stale choice cannot overwrite a third date but a fresh choice can', async () => {
 const content = yamlTask('scheduled: 2026-12-05'), f = fileEditorFixture(content);
 f.native.edit(content.replace('12-05','12-10'));
 const first = await f.save('{{dateScheduled:: 2026-12-08}}', ['dateScheduled']);
 assert.equal(f.counts().writes,0);
 f.native.edit(content.replace('12-05','12-11'));
 const choose = (baseline: TaskEditorSourceState) => f.main.saveSynchronizedTaskEditor({
  taskLine:'- [ ] task {{operonId:: task001}} {{dateScheduled:: 2026-12-08}}', isNew:false,
  sourceSync:{operonId:'task001',changedKeys:['dateScheduled'],baseline},
 }, (request: unknown,current:unknown) => f.main.applyEditedTaskDirectFromView(current,request,{}));
 const second = await choose(first.canonicalState);
 assert.equal(second.pending[0].keys[0],'dateScheduled');
 assert.equal(f.counts().writes,0);
 const accepted = await choose(second.canonicalState);
 assert.equal(accepted.pending, undefined);
 assert.match(f.disk(),/scheduled: 2026-12-08/);
 assert.equal(f.counts().writes,1);
});

test('an unrelated edit cannot trigger parent realignment while the parent is contested', async () => {
 const text = yamlTask('parentTask: parent01'), f = fileEditorFixture(text);
 f.native.edit(text.replace('parent01','parent02'));
 let moved = 0;
 f.main.maybeApplyPeriodicNoteParentRealignmentToPayload = () => { moved++; };
 const result = await f.save('{{parentTask:: parent03}} {{priority:: B}}', ['parentTask', 'priority']);
 assert.deepEqual(result.pending[0].keys, ['parentTask']);
 assert.equal(moved, 0); assert.match(f.disk(),/parentTask: parent02/);
 assert.equal(f.timestamps.length,1);
});

test('already converged user changes do not touch ancestors or repeat writes', async () => {
 const content = yamlTask('scheduled: 2026-12-05'), f = fileEditorFixture(content);
 const latest = content.replace('12-05','12-08');
 f.changeDisk(latest);
 const result = await f.save('{{dateScheduled:: 2026-12-08}}', ['dateScheduled']);
 assert.equal(result.pending,undefined);
 assert.equal(f.counts().writes,0);
 assert.deepEqual(f.timestamps,[]);
});

test('a clear remains a pending intent alongside the committed notes', async () => {
 const content = yamlTask('scheduled: 2026-12-05\nnote: before'), f = fileEditorFixture(content);
 f.native.edit(content.replace('12-05','12-11'));
 const result = await f.save('{{note:: after}}', ['dateScheduled','note']);
 assert.deepEqual(result.pending[0].keys,['dateScheduled']);
 assert.match(f.disk(),/scheduled: 2026-12-11/);
 assert.match(f.disk(),/note: after/);
});

test('additional field conflict with a changed numeric type does not block Priority', async () => {
 const content = yamlTask('Count: 2'), f = fileEditorFixture(content);
 f.native.edit(content.replace('Count: 2','Count: "2"'));
 const result = await f.save('{{priority:: B}}', ['priority'], [{ propertyName:'Count',expected:{ present:true,value:2 },value:4,nativeType:'number',preserveSource:true }]);
 assert.equal(result.pending[0].property.expected.value,'2');
 assert.match(f.disk(),/Count: "2"/); assert.match(f.disk(),/priority: B/);
});

test('an explicit empty property removal never clears a newer value', async () => {
 const content = yamlTask('scheduled:'), f = fileEditorFixture(content);
 f.native.edit(content.replace('scheduled:', 'scheduled: 2026-12-15'));
 const receipt = await f.save('{{priority:: B}}',['priority','dateScheduled'],[{ propertyName:'scheduled',mappedKey:'dateScheduled',expected:{present:true,value:null},value:null,remove:true }]);
 assert.deepEqual(receipt.pending[0].keys,['dateScheduled']);
 assert.match(f.disk(),/scheduled: 2026-12-15/); assert.match(f.disk(),/priority: B/);
});

test('an external repeat edit withholds the derived occurrence but not Priority', async () => {
 const text = yamlTask('repeat: every day\nrepeatSeriesId: seriesA\nrepeatOccurrenceDate: 2026-12-01'), f = fileEditorFixture(text);
 f.native.edit(text.replace('every day','every month'));
 const result = await f.save('{{repeat:: every week}} {{repeatOccurrenceDate:: 2026-12-08}} {{priority:: B}}',['repeat','repeatOccurrenceDate','priority']);
 assert.deepEqual(result.pending[0].keys,['repeat','repeatOccurrenceDate']);
 assert.match(f.disk(),/repeat: every month/); assert.match(f.disk(),/priority: B/);
 assert.match(f.disk(),/repeatOccurrenceDate: 2026-12-01/);
});

test('equivalent inline Additional returns the verified raw value without another write', async () => {
 const text = inline + ' {{Author:: new}}', f = mainFixture(text);
 const snapshot = await f.main.readTaskEditorSource('task001');
 const result = await f.main.saveSynchronizedTaskEditor({
  isNew:false,taskLine:text,sourceSync:{operonId:'task001',changedKeys:[],baseline:snapshot.state},
  inlineProperties:[{sourceName:'Author',type:'text',expected:{present:true,rawValue:'old'},mutation:{kind:'set',value:'new'}}],
 },async()=>{ throw Error('unexpected write'); });
 assert.equal(result.inlineProperties[0].rawValue,'new');
 assert.equal(f.counts().writes,0);
});

test('replacement file cannot inherit a previously opened editor intent', async () => {
 const f = mainFixture(inline);
 const snapshot = await f.main.readTaskEditorSource('task001');
 let calls = 0;
 const result = await f.main.saveSynchronizedTaskEditor({
  taskLine:inline.replace('priority:: A','priority:: C'), isNew:false,
  sourceSync:{file:{...f.file},operonId:'task001',baseline:snapshot.state,changedKeys:['priority']},
 },async()=>{calls++;return true;});
 assert.equal(result,false); assert.equal(calls,0);
});

for (const parked of [false, true]) {
 test(`property acknowledgement keeps held and newer edits (parked=${parked})`, () => {
  const expected = { present: true, value: 1 };
  const properties = new Map();
  for (const name of ['Held', 'Amount', 'Count', 'Label']) properties.set(name, { value: -0, baseline: expected });
  const target = { properties, removed: new Map(), removedInline: new Map(), mapped: {} };
  acknowledgeEditorProperties(target,
   ['Held', 'Amount'].map(propertyName => ({ propertyName, expected, value: 0 })),
   ['Count', 'Label'].map(sourceName => ({ sourceName, type: 'number', expected: { present: true }, mutation: { kind: 'set', value: 0 } })),
   {
    canonicalState: state(), pending: [{ keys: [], property: { name: 'Held', expected } }],
    filePropertySnapshots: [2, 3].map(value => ({ propertyName: 'Amount', expectation: { present: true, value } })),
    inlineProperties: ['COUNT', 'Count', 'Count'].map((sourceName, value) => ({ sourceName, type: 'number', state: 'valid', present: true, value })),
   }, [], parked);
  assert.equal(properties.get('Held').baseline, expected);
  assert.equal(properties.get('Label').baseline, expected);
  assert.equal(properties.get('Amount').baseline.value, 2);
  assert.equal(properties.get('Count').baseline.value, parked ? 1 : 0);
  for (const entry of properties.values()) assert.equal(entry.value, -0);
 });
}

for (const inline of [false, true]) for (const list of [false, true]) {
 test(`late save retains a newer signed zero (inline=${inline}, list=${list})`, () => {
  const { file } = nativeFixture(), sessions = new TaskEditorDrafts();
  const value = list ? [0] : 0, later = list ? [-0] : -0;
  const type = list ? 'list' : 'number';
  const committed = state();
  const record = {
   baseline: committed, draft: committed, keys: [], removed: new Map(), removedInline: new Map(),
   mapped: {}, properties: new Map(), conflicts: [], scheduledWorkflow: false,
   mode: 'keep-completed', originalMode: 'keep-completed',
  } satisfies EditorDraft;
  for (const next of [later, value]) {
   record.properties.set('Amount', { value: next, baseline: { present: true, value: 1 } });
   sessions.park(file, 'task1', record);
   sessions.settle(file, 'task1', record, committed, {
    canonicalState: committed, inlineProperties: inline ? [{ sourceName: 'Amount', type, present: true, value, state: 'valid' }] : [],
   }, inline ? [] : [{ propertyName: 'Amount', expected: { present: true, value: 1 }, value }],
   inline ? [{ sourceName: 'Amount', type, expected: { present: true }, mutation: { kind: 'set', value } }] : [],
   record.mode, []);
   const draft = sessions.take(file, 'task1');
   if (Object.is(next, value)) assert.equal(draft, undefined);
   else {
    assert.deepEqual(draft?.properties.get('Amount')?.value, later);
    assert.deepEqual(draft?.properties.get('Amount')?.baseline?.value, value);
   }
  }
 });
}

test('two sessions of the same task never steal each other’s draft or accept an old acknowledgement', () => {
 const file = nativeFixture().file, sessions = new TaskEditorDrafts();
 const a = { draft:state({priority:'C'}) } as EditorDraft;
 const b = { draft:state({priority:'D'}) } as EditorDraft;
 sessions.park(file,'first',a); sessions.park(file,'first',b);
 assert.equal(new TaskEditorDrafts().take(file,'first'), undefined);
 assert.equal(sessions.take(nativeFixture().file,'first'), undefined);
 assert.equal(sessions.take(file,'other'), undefined);
 file.path = 'moved.md';
 assert.equal(sessions.take(file,'first'),a);
 assert.equal(sessions.release(file,'first',a),false);
 assert.equal(sessions.take(file,'first'),b);
 assert.equal(sessions.take(file,'first'),undefined);
});

for (const [key, name] of [['dateScheduled', 'scheduled'], ['dateDue', 'dateDue']]) test(`a late change from scalar to list invalidates the displayed ${key} choice`, async () => {
 const content = yamlTask(name + ': 2026-12-05'), f = fileEditorFixture(content);
 const latest = content.replace('2026-12-05','[2026-12-05]');
 f.native.edit(latest);
 const result = await f.save(`{{${key}:: 2026-12-08}} {{priority:: B}}`,[key,'priority']);
 assert.deepEqual(result.pending[0].keys,[key]);
 assert.equal(f.disk(),modified(latest).replace('priority: A','priority: B'));
});

function scheduledChoice(f: ReturnType<typeof fileEditorFixture>, keep?: string, value?: string): ScheduledEdit {
 const source = inspectEditorDate('yaml', f.disk(), [], f.main.settings.keyMappings);
 if (typeof source === 'string') throw new Error(source);
 return { source, keep, value: value ?? source.entries.find(entry => entry.name === keep)?.value ?? '' };
}
function scheduledLine(value: string) { return value ? '{{scheduled:: ' + value + '}}' : ''; }

for (const pair of [
 dates, [dates[0], 'dateScheduled: 2026-12-05'], ['dateScheduled:', 'scheduled: ""'],
 ['scheduled: "plan tomorrow"', 'dateScheduled: 2026-12-10T09:30:00'], ['scheduled:', dates[1]], ['scheduled: "  later  "', 'dateScheduled: "2026-12-05 13:15"'],
]) for (const keep of ['scheduled','dateScheduled']) {
 test('Confirmed Scheduled choice preserves ' + keep + ' in ' + pair.join(', '), async () => {
  const content = yamlTask(pair.join(' # preserve\n') + ' # preserve'), f = fileEditorFixture(content);
  const choice = scheduledChoice(f, keep);
  const result = await f.save(scheduledLine(choice.value), ['dateScheduled'], undefined, {}, choice);
  assert.ok(result && !result.pending);
  assert.equal(f.disk(), modified(content).replace(pair.find(line => !line.startsWith(keep + ':')) + ' # preserve', '# preserve'));
  assert.equal(f.counts().writes, 1);
  assert.equal(f.timestamps.length, 1);
 });
}
for (const raw of ['2026-12-05T13:00', 'later', '2026-02-29', '" 2026-12-05 "']) {
 test('Scheduled replaces ' + raw + ' only with explicit consent', async () => {
  for (const value of ['2026-12-07', '']) {
   const content = yamlTask('scheduled: ' + raw), f = fileEditorFixture(content);
   const edit = scheduledChoice(f, undefined, value);
   assert.equal(dateNeedsConsent(edit.source), true);
   const held = await f.save(scheduledLine(value), ['dateScheduled']);
   assert.equal(held.pending[0].reviewScheduled, true);
   assert.equal(f.disk(), content);
   assert.ok(await f.save(scheduledLine(value), ['dateScheduled'], undefined, {}, edit));
   assert.equal(readFileTaskPropertyDocument(f.disk())?.frontmatter.scheduled, value || null);
  }
 });
}
test('An obsolete alias choice waits while Priority saves against the current Markdown', async () => {
 for (const remote of [dates[0], dates.join('\n').replace('12-12','12-21'), dates.join('\n').replace('12-05','12-21'), 'scheduled: [2026-12-05]', 'scheduled: {day: later}']) {
  const f = fileEditorFixture(yamlTask(dates.join('\n'))), edit = scheduledChoice(f, 'scheduled');
  f.native.edit(yamlTask(remote));
  const result = await f.save(scheduledLine(edit.value)+' {{priority:: B}}', ['dateScheduled','priority'], undefined, {}, edit);
  assert.deepEqual(result.pending, [{ keys:['dateScheduled'], reviewScheduled:true }]);
  assert.equal(f.disk(), modified(yamlTask(remote)).replace('priority: A','priority: B'));
 }
});
test('A mapping change invalidates a date choice even with the same visible value', async () => {
 const content = yamlTask('dateScheduled: 2026-12-05'), f = fileEditorFixture(content);
 const edit = scheduledChoice(f, undefined, '2026-12-10');
 f.main.settings.keyMappings.find((item: { canonicalKey: string }) => item.canonicalKey === 'dateScheduled').visiblePropertyName = 'Plan';
 assert.ok((await f.save(scheduledLine(edit.value), ['dateScheduled'], undefined, {}, edit)).pending);
 assert.equal(f.disk(), content);
});
test('Scheduled rejects colliding mappings and ignores unrelated YAML on inline tasks', () => {
 const f = fileEditorFixture(yamlTask(dates[0]), {dateDue:'scheduled'});
 assert.equal(inspectEditorDate('yaml', f.disk(), [], f.main.settings.keyMappings), 'mapping');
 const inlineSource = inspectEditorDate('inline', yamlTask('scheduled: [A, B]'), [], DEFAULT_SETTINGS.keyMappings);
 assert.equal(typeof inlineSource, 'object');
});
test('A second day follows its own previous save but a later alias selection stays pending', () => {
 const f = fileEditorFixture(yamlTask(dates[0])), first = scheduledChoice(f, undefined, '2026-12-06');
 const second = scheduledChoice(f, undefined, '2026-12-07');
 assert.equal(remainingScheduledEdit(second, first), undefined);
 const pair = fileEditorFixture(yamlTask(dates.join('\n')));
 const choice = scheduledChoice(pair, 'dateScheduled');
 assert.equal(remainingScheduledEdit(choice, scheduledChoice(pair, 'scheduled')), choice);
});

test('A verified receipt settles the exact Scheduled decision without repeating the mutation', async () => {
 for (const keep of ['scheduled', undefined]) {
  const f = fileEditorFixture(yamlTask(keep ? dates.join('\n') : dates[0]));
  const edit = scheduledChoice(f, keep, keep ? undefined : '2026-12-10');
  const vault = f.app.vault, process = vault.process.bind(vault), read = vault.read.bind(vault);
  let offline = false;
  vault.read = async file => { if (offline) throw new Error('unreadable'); return read(file); };
  vault.process = async (file, change) => { const result = await process(file, change); offline = true; return result; };
  const submit = () => f.save(scheduledLine(edit.value), ['dateScheduled'], undefined, {}, edit);
  assert.equal(await submit(), false);
  offline = false;
  const receipt = await submit();
  assert.ok(receipt && !receipt.pending);
  assert.equal(f.counts().writes, 1);
 }
});

async function directFixture(content: string) {
 const f = fileEditorFixture(content), m = f.main;
 const task = (await m.readTaskEditorSource('task001')).task;
 const noop = () => undefined, skip = () => ({ outcome: 'not-applicable' });
 Object.assign(m.indexer, { getTask: () => task, reindexFilePath: noop, reindexCommittedMutationSources: noop });
 Object.assign(m, {
  redirectDuplicateOperonIdAction: () => false, commitInlineTerminalRecurrenceMutation: skip, commitFileTerminalRecurrenceMutation: skip,
  commitDirectInlineParentPlacement: () => null, maybeApplyScheduledAutomationToFieldPayload: noop, consumeTableMutationRefresh: noop,
  setStatusCyclePerfChangedKeys: noop, logStatusCyclePerfStage: noop, createStatusCycleIndexPerfContext: noop,
 });
 return f;
}

for (const route of ['priority', 'note', 'table', 'native', 'raw']) test(`${route} edits keep the original schedule, repeat identity and YAML`, async () => {
 const content = yamlTask('Author: old # keep\nscheduled: 2026-12-05\ndateScheduled:\ndatetimeStart: 2026-12-05T09:00\nnote: before\nrepeat: unrecognized\nrepeatSeriesId: seriesA').replace(/\n/g, '\r\n');
 const f = await directFixture(content), m = f.main;
 const property = route === 'native' || route === 'raw';
 if (property) {
  m.app.vault.adapter = { read: async () => JSON.stringify({ types: { Author: 'text' } }) };
  assert.equal(await m.commitTableFilePropertyAndRefresh('task001', { propertyName: 'Author', sourceFormat: 'yaml',
   nativeType: route === 'native' ? 'text' : undefined, expected: { present: true, value: 'old' }, mutation: { kind: 'set', value: 'new' } }), 'updated');
 } else {
  assert.ok(route === 'table' ? await m.commitTableTaskFieldsAndRefresh('task001', { priority: 'B' })
   : await m.updateTaskFieldAndRefresh('task001', route, route === 'priority' ? 'B' : 'after'));
  assert.deepEqual(f.timestamps, ['2026-01-01T10:00:00']);
 }
 const changed = property ? content.replace('Author: old', 'Author: new') : route === 'note' ? content.replace('note: before', 'note: after') : content.replace('priority: A', 'priority: B');
 assert.equal(f.disk(), modified(changed));
 assert.equal(f.counts().writes, 1);
});

test('a priority edit keeps a count-based end when Scheduled is missing', async () => {
 const content = yamlTask('repeat: mode=count|freq=day|interval=1|count=3\nrepeatSeriesId: seriesA\ndatetimeRepeatEnd: 2026-12-31T23:59:59');
 const f = await directFixture(content);
 assert.ok(await f.main.updateTaskFieldAndRefresh('task001','priority','B'));
 assert.equal(f.disk(),modified(content).replace('priority: A','priority: B'));
});

test('direct date changes reject ambiguous or stale values without side effects', async () => {
 const content = yamlTask(dates.join('\n') + '\ndateDue: 2026-12-15');
 const f = await directFixture(content);
 assert.equal(await f.main.updateTaskFieldAndRefresh('task001','dateScheduled',''), false);
 const task = f.main.indexer.getTask('task001');
 task.fieldValues.parentTask = 'parent01';
 let created = 0;
 delete f.main.maybeApplyPeriodicNoteParentRealignmentToPayload;
 Object.assign(f.main, { resolvePeriodicParentConfigs: () => ({}), getPeriodicParentBootstrapKind: () => null,
  classifyIndexedPeriodicFileTask: (item: unknown) => item === task ? {kind:'none'} : {kind:'periodic',periodicKind:'daily'},
  resolveOrCreatePeriodicNoteParentTaskId: () => { created++; return {parentTaskId:'parent01'}; } });
 f.main.indexer.getTask = (id: string) => id === 'task001' ? task : {operonId:'parent01'};
 assert.equal(await f.main.updateTaskFieldAndRefresh('task001','dateScheduled','2026-12-18'),false);
 assert.equal(created,0);
 const latest = content.replace('2026-12-15','2026-12-16');
 f.changeDisk(latest);
 assert.equal(await f.main.commitTableTaskFieldsAndRefresh('task001',{dateDue:'2026-12-18'}), false);
 assert.equal(f.disk(),latest);
 assert.equal(f.counts().writes,0);
 assert.deepEqual(f.timestamps,[]);
});

test('a rejected recurring Due move rolls back once even when the occurrence day already matches', async () => {
 const content = yamlTask('scheduled: 2026-12-05\ndateDue: 2026-12-08\nrepeat: mode=schedule|freq=day|interval=1\nrepeatSeriesId: seriesA\nrepeatOccurrenceDate: 2026-12-05');
 const f = await directFixture(content), m = f.main;
 const latest = content.replace('2026-12-08', '[2026-12-08]');
 f.changeDisk(latest);
 let attempts = 0, rollbacks = 0;
 Object.assign(m, { isLatestMaterializedRecurringTask: () => true, ensureSeriesBaseTemporalTemplate: () => {}, getRepeatRuleForSeries: () => null,
  promptRepeatScopeForTemporalChange: () => 'thisAndFollowingTasks', redirectDuplicateOperonIdAction: () => { attempts++; return false; },
  storage: { repeatSeries: { beginFollowingOverrideTransaction: () => ({}), rollbackFollowingOverrideTransaction: () => ++rollbacks } } });
 assert.equal(await m.handleCalendarDueMove('task001','2026-12-12'),false);
 assert.equal(attempts,1);
 assert.equal(rollbacks,1);
 assert.equal(f.disk(),latest);
 assert.deepEqual(f.timestamps,[]);
});

test('Additional edits use the verified write even if the file changes before the acknowledgement', async () => {
 const f = fileEditorFixture(yamlTask('Author: A')), m = f.main;
 f.views.length = 0;
 const source = await m.readTaskEditorSource('task001');
 const expected = { present: true, value: 'A' };
 const result = await m.saveSynchronizedTaskEditor({
  taskLine: '- [ ] task {{operonId:: task001}}', isNew: false,
  sourceSync: { operonId: 'task001', baseline: source.state, changedKeys: [] },
  fileProperties: [{ propertyName:'Author', expected, value:'B', nativeType:'text' }],
 }, async (request: unknown, current: unknown) => {
  const ok = await m.applyEditedTaskDirectFromView(current, request, {});
  assert.ok(ok);
  f.changeDisk(f.disk().replace('Author: B', 'Author: D'));
  return { canonicalState: source.state, filePropertySnapshots: [{ propertyName:'Author', expectation:{present:true,value:'D'} }] };
 });
 const baseline = result.filePropertySnapshots[0].expectation;
 assert.equal(baseline.value, 'B');
 const second = await f.save('', [], [{propertyName:'Author',expected:baseline,value:'C',nativeType:'text'}]);
 assert.equal(second.pending[0].property.name, 'Author');
 assert.match(f.disk(), /Author: D/);
 assert.equal(f.counts().writes, 1);
});

test('Moving Scheduled checks the source times before shifting them', async () => {
 const original = yamlTask('scheduled: 2026-12-05\ndatetimeStart: 2026-12-05T09:00:00\ndatetimeEnd: 2026-12-05T10:00:00');
 for (const later of [original, original.replace('T09:', 'T11:').replace('T10:', 'T12:'), original.replace('T10:', 'T11:')]) {
  const f = await directFixture(original);
  f.changeDisk(later);
  const ok = await f.main.commitTableTaskFieldsAndRefresh('task001', {dateScheduled:'2026-12-06'});
  assert.equal(ok, later === original);
  if (ok) assert.match(f.disk(), /datetimeStart: 2026-12-06T09:00:00/);
  else assert.equal(f.disk(), later);
  assert.equal(f.counts().writes, Number(ok));
 }
});

test('quoted parent timestamps cannot overwrite other properties or text that looks like a field', () => {
 for (const [name, header] of [
  ['Updated', 'Updated: "2026-03-10"\nupdated: other'],
  ['Updated', '\u00a0Updated: "2026-03-10"'],
  ['Updated', '? Updated\n: "2026-03-10"\n\u00a0Updated: "2026-03-10"'],
  ['Updated', '? Updated\n: "x2026-03-10"\n\u00a0Updated: "2026-03-10"'],
  ['Updated', '? Updated\n: "\\x782026-03-10"\n\u00a0Updated: "2026-03-10"'],
  ['Updated', 'Updated: \u00a0"2026-03-10"'],
  ['Updated', 'Meta: {\nUpdated: "2026-03-10"\n}'],
  ['Updated', 'Text: "first\nUpdated: \'2026-03-10\'\n  last"'],
  ['dateScheduled', 'dateScheduled: "2026-03-10"'],
  ['datetimeCreated', 'datetimeCreated: "2026-03-10"'],
 ]) {
  const mappings = DEFAULT_SETTINGS.keyMappings.map(m => m.canonicalKey === 'datetimeModified' ? { ...m, visiblePropertyName: name } : m);
  const content = '---\noperonId: task001\n' + header + '\n---\nBody';
  const patch = tryPatchAggregateYamlFrontmatter(content, 'task001', { datetimeModified: '2026-03-13T14:00:00' }, mappings);
  assert.equal(patch.ok, false, header);
  assert.equal(patch.content, content);
 }
});

test('A mixed ancestor batch preserves non-timestamps and comments in a single write', async () => {
 for (const property of [
  'datetimeModified: personal note', 'datetimeModified: 123', 'datetimeModified: project 2027',
  'datetimeModified: 2026-02-31', 'datetimeModified:\n  - item', 'datetimeModified: 2026-01-01T10:00:00 # retain',
  '"datetimeModified": personal note', "'datetimeModified': 2026-01-01T10:00:00",
 ]) {
  const header = '---\noperonId: task001\n' + property + '\n---\n';
  const f = fileEditorFixture(header + '- [ ] inline {{operonId:: task002}} {{parentTask:: task001}}\n');
  const yaml = f.main.indexer.getTask('task001');
  const inline = { operonId:'task002', primary:{filePath:f.file.path,lineNumber:header.split('\n').length-1,format:'inline'}, fieldValues:{parentTask:'task001'} };
  f.main.indexer.getTask = (id: string) => id === 'task001' ? yaml : inline;
  f.main.indexer.reindexFilesBatch = () => undefined;
  const child = { operonId:'child01',fieldValues:{parentTask:'task002'} };
  const time = '2026-02-02T09:00:00';
  await f.main.writer.touchTaskAncestorsModified(child, child, time);
  assert.ok(f.disk().startsWith(header.replace('2026-01-01T10:00:00',time)));
  assert.match(f.disk(), /\{\{datetimeModified:: 2026-02-02T09:00:00\}\}/);
  assert.equal(f.counts().writes, 1);
 }
});

test('Only schedule-dependent updates require the original estimate', async () => {
 const original = yamlTask('scheduled: 2026-12-05\ndatetimeStart: 2026-12-05T09:00:00\nestimate: 3600');
 const f = await directFixture(original);
 const latest = original.replace('3600', '7200');
 f.changeDisk(latest);
 assert.equal(await f.main.commitTableTaskFieldsAndRefresh('task001', {dateScheduled:'2026-12-06'}), false);
 assert.equal(f.disk(), latest);
 assert.equal(f.counts().writes, 0);
 assert.ok(await f.main.commitTableTaskFieldsAndRefresh('task001', {dateDue:'2026-12-08'}));
 assert.match(f.disk(), /estimate: 7200/);
 assert.equal(f.counts().writes, 1);
});

test('An unsupported Additional property cannot invalidate a verified partial save', async () => {
 const initial = yamlTask('Author: A');
 const f = fileEditorFixture(initial);
 f.changeDisk(initial.replace('Author: A', 'Author: {name: D}'));
 const result = await f.save('{{priority:: B}}', ['priority'], [{
  propertyName:'Author', expected:{present:true,value:'A'}, value:'C', nativeType:'text',
 }]);
 assert.equal(result.pending[0].property.name, 'Author');
 assert.equal(result.canonicalState.fieldValues.priority, 'B');
 assert.ok(!result.filePropertySnapshots?.length);
 assert.match(f.disk(), /Author: \{name: D\}/);
 assert.equal(f.counts().writes, 1);
});

test('Task Editor samples the vault only for native property changes, once per save', async () => {
 const Host = methods('main.ts', ['createTaskEditorContentFor'], {
  TFile, TaskEditorContent: class { constructor(...args: unknown[]) { Object.assign(this, { save: args[4] }); } },
  loadTableFilePropertyTypesFromConfig: async () => ({ Author: 'text', Pages: 'number' }),
  nativeEditorPropertyTypes, editorMappedProperties, inferVaultPropertyEditorTypes, isEmptyFilePropertyValue,
  resolveEditorNativeProperty, encodeVaultPropertyValue,
 });
 let scans = 0, accepted = 0;
 const host = Object.assign(new Host(), {
  app: { vault: { getMarkdownFiles: () => { scans++; return []; } } },
  settings: DEFAULT_SETTINGS, storage: { getCommittedInlinePropertyDefinitions: () => undefined },
  getTaskEditorSubtaskOptions: () => ({}), resolveTaskEditorFileBodyOption: async () => ({}),
 });
 const editor = await host.createTaskEditorContentFor(null, () => { accepted++; return false; });
 const mapped = { propertyName: 'priority', mappedKey: 'priority', value: null, remove: true };
 const author = { propertyName: 'Author', expected: { present: true, value: 'A' }, value: 'B', nativeType: 'text' };
 const pages = { propertyName: 'Pages', expected: { present: true, value: 1 }, value: 2, nativeType: 'number' };
 await editor.save({ fileProperties: [mapped] });
 assert.deepEqual([scans, accepted], [0, 1]);
 await editor.save({ fileProperties: [mapped, author, pages] });
 assert.deepEqual([scans, accepted], [1, 2]);
 await editor.save({ fileProperties: [{ ...author, nativeType: 'number' }] });
 assert.deepEqual([scans, accepted], [2, 2]);
});
