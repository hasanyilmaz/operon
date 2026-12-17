import type { App, MarkdownView, TFile } from 'obsidian';
import { MarkdownSourceBusy, type TaskMarkdownSource } from '../core/task-markdown-source';
import { markdownBodyStartLine } from '../core/markdown-body';
import { getOwnerWindow } from '../core/dom-compat';

export async function readTaskEditorMarkdown(
	app: App, file: TFile, views: readonly MarkdownView[],
): Promise<string> {
	if (app.vault.getAbstractFileByPath(file.path) !== file) throw new Error('Task source is unavailable');
	const contents = new Set(views.map(view => {
		if (view.file !== file) throw new Error('Task source view changed');
		return view.editor.getValue();
	}));
	if (contents.size > 1) throw new Error('Task source views disagree');
	return contents.size ? [...contents][0] : app.vault.read(file);
}

function markdownChange(before: string, after: string) {
	let start = 0, end = before.length, nextEnd = after.length;
	while (start < end && start < nextEnd && before[start] === after[start]) start++;
	while (end > start && nextEnd > start && before[end - 1] === after[nextEnd - 1]) { end--; nextEnd--; }
	return { start, end, insert: after.slice(start, nextEnd) };
}

/** Patch the native buffer without replacing its editor or selecting the task. */
export function updateTaskEditorMarkdownView(view: MarkdownView, before: string, after: string, trustedFrontmatter = false): void {
	if (before === after) return;
	const { start, end, insert } = markdownChange(before, after);
	const from = view.editor.offsetToPos(start);
	const bodyLine = markdownBodyStartLine(before.split(/\r?\n/u), true) ?? 0;
	// Obsidian's Properties guard compares the mapped caret with the old YAML
	// boundary. Mark trusted YAML patches as native document updates so shrinking
	// frontmatter is accepted; retain normal filtering for body-only patches.
	view.editor.transaction({ changes: [{ from, to: view.editor.offsetToPos(end), text: insert }] }, trustedFrontmatter || from.line < bodyLine ? 'set' : undefined);
}

type NativeSaveView = MarkdownView & { lastSavedData?: string | null; saving?: boolean };

export class PropertyEditorSourceConflict extends Error {}

const normalizedLines = (text: string): string => text.replace(/\r\n/gu, '\n');

async function waitForNativeSave(getViews: () => readonly MarkdownView[], stillOwnsFile: () => boolean, task: boolean): Promise<void> {
 const deadline = Date.now() + (task ? 1500 : 5000);
 for (let savingView = getViews().find((view: NativeSaveView) => view.saving); savingView;
  savingView = getViews().find((view: NativeSaveView) => view.saving)) {
  if (task && Date.now() >= deadline) throw new MarkdownSourceBusy();
  if (!stillOwnsFile() || Date.now() >= deadline) throw new PropertyEditorSourceConflict('Native save is still pending');
  await new Promise(resolve => getOwnerWindow(savingView.containerEl).setTimeout(resolve, 25));
 }
}

async function captureMarkdownSnapshot(app: App, file: TFile, getViews: () => readonly MarkdownView[], task = false) {
 const path = file.path;
 const stillOwnsFile = (): boolean => file.path === path && app.vault.getAbstractFileByPath(path) === file;
 if (!task) await waitForNativeSave(getViews, stillOwnsFile, false);
 else if (getViews().some((view: NativeSaveView) => view.saving)) throw new MarkdownSourceBusy();
 const views = getViews().map((view: NativeSaveView) => {
  const host = task ? nativeBaseline(view) : view.lastSavedData === undefined ? view.data : view.lastSavedData;
  const prior = task ? verifiedViews.get(view) : undefined;
  const baseline = prior?.file === file && prior.host === host ? prior.saved : host;
  return { view, text: view.editor.getValue(), baseline, host };
 });
 const stillOwnsViews = (): boolean => {
  const current = getViews();
  return current.length === views.length && views.every(({ view, text, host }) =>
   current.includes(view) && view.file === file && !view.saving && (!task || nativeBaseline(view) === host) && view.editor.getValue() === text);
 };
 if (task && !stillOwnsFile()) throw new PropertyEditorSourceConflict('Task source moved');
 const stored = await app.vault.read(file);
 if (!stillOwnsFile() || !stillOwnsViews()) throw new PropertyEditorSourceConflict('Markdown source changed during capture');
 const disk = normalizedLines(stored);
 const dirty = new Set<string>();
 for (const { text, baseline } of views) {
  const buffer = normalizedLines(text);
  const saved = typeof baseline === 'string' ? normalizedLines(baseline) : null;
  if (buffer === disk || buffer === saved) continue;
  if (saved !== disk) throw new PropertyEditorSourceConflict('A native draft is based on an older file');
  dirty.add(buffer);
 }
 if (dirty.size > 1) throw new PropertyEditorSourceConflict('Native drafts disagree');
 const [draft] = dirty;
 const crlf = stored.includes('\r\n');
 if (draft !== undefined && crlf && stored.replace(/\r\n/gu, '').includes('\n')) throw new PropertyEditorSourceConflict('Native draft uses mixed line endings');
 const expected = draft === undefined ? stored : crlf ? draft.replace(/\n/gu, '\r\n') : draft;
 const current = (): boolean => stillOwnsFile() && stillOwnsViews();
 return { file, stored, expected, views, current, stillOwnsFile, getViews };
}

/** Take a verified snapshot before writing a note through the shared Markdown mutation queue. */
export async function capturePropertyEditorMarkdown(
 app: App, file: TFile, getViews: () => readonly MarkdownView[],
 rebaseLateView?: (text: string) => string | null, canSynchronize?: () => boolean,
 onValidatedWrite?: (stored: string, next: string) => ((committed: boolean) => void) | undefined,
): Promise<TaskMarkdownSource & { stored: string; readonly nativeConflict: boolean }> {
 const { stored, expected, current, stillOwnsFile, views } = await captureMarkdownSnapshot(app, file, getViews);
 let nativeConflict = false;
 return {
  file, stored,
  get nativeConflict() { return nativeConflict; },
  async read() {
   if (!current()) throw new PropertyEditorSourceConflict('Markdown source changed during save');
   return expected;
  },
  async write(before, next, canCommit) {
   // TaskWriter may recover a disk commit after an exception. Native sync must
   // also finish before this editor can acknowledge the draft.
   nativeConflict = true;
   if (before !== expected || !current()) throw new PropertyEditorSourceConflict('Markdown source changed during save');
   let settleWrite: ((committed: boolean) => void) | undefined;
   try {
    // Persist first. A rejected write cannot leave uncommitted properties in native buffers.
    if (next !== stored) await app.vault.process(file, onDisk => {
     if (onDisk !== stored || !current() || canCommit?.() === false) throw new PropertyEditorSourceConflict('Markdown source changed during save');
     settleWrite = onValidatedWrite?.(onDisk, next);
     return next;
    });
    else if (!current() || canCommit?.() === false) throw new PropertyEditorSourceConflict('Markdown source changed during save');
   } catch (error) {
    const actual = await app.vault.read(file).catch(() => null);
    // Unknown acknowledgement retains the exact pending receipt until reconciliation.
    if (actual !== null) settleWrite?.(actual === next);
    if (next === stored || !stillOwnsFile() || actual !== next) throw error;
   }
   settleWrite?.(true);
   const verified = await app.vault.read(file);
   if (!stillOwnsFile() || verified !== next || canSynchronize?.() === false) throw new PropertyEditorSourceConflict('The saved source could not be verified');
   let synchronizationConflict = false;
   const remaining = getViews();
   for (const { view, text } of views) {
    if (view.file !== file || !remaining.includes(view)) continue;
    const live = view.editor.getValue();
    if (normalizedLines(live) === normalizedLines(next)) continue;
    const synced = live === text ? next
     : normalizedLines(text) === normalizedLines(expected) ? rebaseLateView?.(live) : null;
    if (!synced || view.saving) { synchronizationConflict = true; continue; }
    const buffer = live.includes('\r\n') ? synced : normalizedLines(synced);
    try {
     updateTaskEditorMarkdownView(view, live, buffer, true);
     if (view.editor.getValue() !== buffer) synchronizationConflict = true;
    } catch { synchronizationConflict = true; }
   }
   // A newly opened view was not part of the captured source. Keep any draft
   // it owns and require review if it does not already contain the saved text.
   if (getViews().some(view => !views.some(snapshot => snapshot.view === view)
    && (view.file !== file || normalizedLines(view.editor.getValue()) !== normalizedLines(next)))) synchronizationConflict = true;
   nativeConflict = synchronizationConflict || !stillOwnsFile() || canSynchronize?.() === false;
   return next;
  },
 };
}

// A native tab may not have received Obsidian's new lastSavedData yet. Keep
// evidence only for the same view, file and unchanged host baseline.
const verifiedViews = new WeakMap<MarkdownView, { file: TFile; host: string | null; saved: string }>();
// Keep only uncertain writes. Weak view keys avoid retaining closed tabs.
const unconfirmed = new WeakMap<TFile, {
 path: string; stored: string; next: string; submission?: string;
 views: WeakMap<MarkdownView, { text: string; host: string | null }>;
}>();

function nativeBaseline(view: NativeSaveView): string | null {
 return view.lastSavedData ?? null;
}

export async function readTaskEditorSnapshot(app: App, file: TFile, getViews: () => readonly MarkdownView[]): Promise<{ text: string; unsaved: boolean }> {
 const { stored, expected } = await captureMarkdownSnapshot(app, file, getViews, true);
 return { text: expected, unsaved: stored !== expected };
}

export interface TaskEditorMarkdownSource extends TaskMarkdownSource {
 waitForNativeSave(): Promise<void>;
 reconcile(): Promise<string | undefined>;
 readonly stored?: string;
 readonly verifiedText?: string;
 readonly outcome?: 'source-changed' | 'source-busy' | 'failed-before-commit' | 'outcome-unknown' | 'committed' | 'committed-repair-scheduled';
}

// Apply just the changed span when subsequent typing is strictly outside it.
// Ambiguous overlap always stays in the user's buffer for review.
function rebaseNativeEdit(before: string, next: string, live: string): string | null {
 if (before === next) return live;
 const { start, end, insert } = markdownChange(before, next);
 // A host may already have applied this insertion before the user typed.
 if (start === end && (live.startsWith(next.slice(0, start + insert.length + 1))
  || live.endsWith(next.slice(Math.max(start - 1, 0))))) return live;
 // Include a character of unchanged context at the insertion boundary. An
 // empty prefix/suffix must never match an unrelated, newly typed document.
 if (end < before.length && live.startsWith(before.slice(0, end + 1))) return live.slice(0, start) + insert + live.slice(end);
 if (start > 0 && live.endsWith(before.slice(start - 1))) {
  const offset = live.length - before.length;
  return live.slice(0, start + offset) + insert + live.slice(end + offset);
 }
 return null;
}

type MarkdownSnapshot = Awaited<ReturnType<typeof captureMarkdownSnapshot>>;

function synchronizeTaskViews(snapshot: Pick<MarkdownSnapshot, 'file' | 'views' | 'getViews' | 'stillOwnsFile'>, next: string, patched: Set<MarkdownView['editor']>): boolean {
 const { file, views, getViews, stillOwnsFile } = snapshot;
 const saved = normalizedLines(next);
 let ready = true;
 for (const { view, text, host } of views) {
  if (!stillOwnsFile()) return false;
  if (view.file !== file || !getViews().includes(view)) continue;
  const live = view.editor.getValue();
  const baseline = nativeBaseline(view);
  if (normalizedLines(live) !== saved && !patched.has(view.editor)) {
   if (view.saving || baseline !== host && (baseline === null || normalizedLines(baseline) !== saved)) { ready = false; continue; }
   const merged = live === text ? saved : rebaseNativeEdit(normalizedLines(text), saved, normalizedLines(live));
   if (merged === null) { ready = false; continue; }
   const buffer = live.includes('\r\n') ? merged.replace(/\n/gu, '\r\n') : merged;
   try {
    updateTaskEditorMarkdownView(view, live, buffer);
    if (view.editor.getValue() !== buffer) { ready = false; continue; }
   } catch { ready = false; continue; }
   patched.add(view.editor);
  }
  verifiedViews.set(view, { file, host: baseline, saved });
 }
 return ready && stillOwnsFile() && getViews().every(view => views.some(entry => entry.view === view)
  || view.file === file && normalizedLines(view.editor.getValue()) === saved);
}

/** Snapshot lazily, after the previous writer releases this file. Never infer a disk commit from an editor. */
export function createTaskEditorMarkdownSource(
 app: App, file: TFile, getViews: () => readonly MarkdownView[], valid: () => boolean = () => true,
 submission?: () => string,
): TaskEditorMarkdownSource {
 let snapshot: MarkdownSnapshot | undefined;
 let verifiedText: string | undefined;
 let outcome: TaskEditorMarkdownSource['outcome'];
 const path = file.path;

 const capture = async (): Promise<MarkdownSnapshot> => {
  if (snapshot) return snapshot;
  if (path !== file.path || !valid()) throw new PropertyEditorSourceConflict('Task source changed during save');
  if (unconfirmed.has(file)) throw new PropertyEditorSourceConflict('Verify the previous write first');
  const captured = await captureMarkdownSnapshot(app, file, getViews, true);
  if (verifiedText !== undefined && (captured.stored !== verifiedText || captured.expected !== verifiedText))
   throw new PropertyEditorSourceConflict('Task source changed between writes');
  snapshot = captured;
  return captured;
 };
 return {
  file, verifiesWrites: true,
  waitForNativeSave: () => waitForNativeSave(getViews, () => file.path === path && app.vault.getAbstractFileByPath(path) === file, true),
  async reconcile() {
   const pending = unconfirmed.get(file);
   if (!pending) return undefined;
   outcome = 'outcome-unknown';
   const actual = await app.vault.read(file);
   const stillOwnsFile = () => path === pending.path && file.path === path && app.vault.getAbstractFileByPath(path) === file;
   if (!stillOwnsFile() || !valid()) throw new PropertyEditorSourceConflict();
   unconfirmed.delete(file);
   outcome = undefined;
   if (actual === pending.stored) return undefined;
   if (actual !== pending.next) throw new PropertyEditorSourceConflict('Unconfirmed source changed');
   const same = pending.submission !== undefined && pending.submission === submission?.();
   // Only the original views may be reconciled, preserving typing after submission.
   const views = getViews().flatMap(view => {
    const original = pending.views.get(view);
    return original ? [{ view, ...original, baseline: original.host }] : [];
   });
   const synced = synchronizeTaskViews({ file, views, getViews, stillOwnsFile }, actual, new Set());
   if (!same) return undefined;
   outcome = synced ? 'committed' : 'committed-repair-scheduled';
   verifiedText = actual;
   return actual;
  },
  get stored() { return snapshot?.stored; },
  get verifiedText() { return verifiedText; },
  get outcome() { return outcome; },
  async read() {
   const current = await capture();
   if (!current.current() || !valid()) throw new PropertyEditorSourceConflict('Task source changed during save');
   return current.expected;
  },
  async write(before, next, canCommit) {
   const captured = await capture();
   const { stored, expected, current, stillOwnsFile } = captured;
   const check = () => {
    if (before !== expected || !current() || !valid() || canCommit?.() === false) {
     outcome = 'source-changed';
     throw new PropertyEditorSourceConflict('Task source changed during save');
    }
   };
   let attempted = false;
   try {
    if (next !== stored) await app.vault.process(file, onDisk => {
     if (onDisk !== stored) throw new PropertyEditorSourceConflict('Task source changed during save');
     check();
     attempted = true;
     return next;
    });
    else check();
   } catch (error) {
    if (!attempted) {
     outcome = error instanceof PropertyEditorSourceConflict ? 'source-changed' : 'failed-before-commit';
     throw error;
    }
    // A transport can fail after commit. Classify it by the same exact readback.
   }
   const actual = await app.vault.read(file).catch(() => null);
   if (!stillOwnsFile() || actual !== next) {
    if (attempted && actual === null) unconfirmed.set(file, {
     path, stored, next, submission: submission?.(),
     views: new WeakMap(captured.views.map(({ view, text, host }) => [view, { text, host: host ?? null }])),
    });
    outcome = !stillOwnsFile() || actual === null ? 'outcome-unknown' : actual === stored ? 'failed-before-commit' : 'source-changed';
    throw new Error('Task source write could not be verified');
   }
   verifiedText = next;
   snapshot = undefined;
   outcome = 'committed-repair-scheduled';
   // Retry only the display, never the mutation. Do not repair against a newer file.
   try {
    const patched = new Set<MarkdownView['editor']>();
    if (synchronizeTaskViews(captured, next, patched)
     || await app.vault.read(file) === next && synchronizeTaskViews(captured, next, patched)) outcome = 'committed';
   } catch { /* the disk receipt remains authoritative */ }
   return next;
  },
 };
}
