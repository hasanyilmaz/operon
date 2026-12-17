import { remainingScheduledEdit, type ScheduledEdit } from '../core/editor-scheduled';
import { rawYamlPropertyValuesEqual, type RawYamlPropertyExpectation } from '../core/raw-yaml-property';
import type { TFile } from 'obsidian';
import type { EditorMappedProperty, FileTaskPropertyChange } from '../core/file-task-property-draft';
import type { InlinePropertyChange } from '../core/inline-property-source';
import type { EditorFileProperty } from './editor-property-fields';
import type { TaskEditorSaveCommit, TaskEditorSaveRequest } from './task-editor-content';
import { mergeTaskEditorSource, taskEditorChangedKeys, type EditorConflict, type TaskEditorSourceState } from './task-editor-source-sync';

export interface EditorDraft {
	baseline: TaskEditorSourceState;
	draft: TaskEditorSourceState;
	keys: string[];
	removed: Map<string, FileTaskPropertyChange>;
	removedInline: Map<string, InlinePropertyChange>;
	properties: Map<string, EditorFileProperty>;
	mapped: Record<string, EditorMappedProperty>;
	mode: TaskEditorSaveRequest['inlineCompletionMode'];
	scheduledWorkflow: boolean;
	scheduledEdit?: ScheduledEdit;
	originalMode: TaskEditorSaveRequest['inlineCompletionMode'];
	conflicts: EditorConflict[];
	source?: TaskEditorSourceState;
}

// Held edits retain the value (or absence) seen before the save or refresh.
export function mergeEditorMappings(current: EditorDraft['mapped'], previous: EditorDraft['mapped'], held: readonly string[]) {
	const next = { ...current };
	for (const field of held) {
		const key = field === '_tags' ? 'tags' : field;
		if (previous[key]) next[key] = previous[key];
		else delete next[key];
	}
	return next;
}

// Receipts can omit held properties or include values already saved elsewhere.
// Preserve the first match, just as a lookup by name would.
function propertyLookup<T>(items: readonly T[] | undefined, changes: number, name: (item: T) => string) {
	let index: Map<string, T> | undefined;
	return (key: string) => {
		if (!items?.length) return;
		if (changes === 1) return items.find(item => name(item) === key);
		if (!index) {
			index = new Map();
			for (const item of items) {
				const id = name(item);
				if (!index.has(id)) index.set(id, item);
			}
		}
		return index.get(key);
	};
}

export function acknowledgeEditorProperties(
	target: Pick<EditorDraft, 'properties' | 'removed' | 'removedInline' | 'mapped'>,
	files: FileTaskPropertyChange[], inline: InlinePropertyChange[], commit: TaskEditorSaveCommit | undefined,
	held: string[], parked = false,
): void {
	const { properties, removed, removedInline, mapped } = target;
	if (!files.length && !inline.length) return;
	const pending = commit?.pending;
	const names = pending?.length ? new Set(pending.map(group => group.property?.name)) : undefined;
	const waits = (key: string | undefined, name: string) => key ? held.includes(key === 'tags' ? '_tags' : key) : names?.has(name);

	const acknowledge = (name: string, entry: EditorFileProperty, saved: RawYamlPropertyExpectation, same: boolean) => {
		entry.baseline = saved;
		if (!same) return;
		if (!saved.present) properties.delete(name);
		else entry.value = Array.isArray(saved.value) ? [...saved.value] : saved.value;
	};

	const snapshot = propertyLookup(commit?.filePropertySnapshots, files.length, item => item.propertyName);
	const fallback = propertyLookup(commit?.fileProperties, files.length, item => item.propertyName);
	for (const change of files) {
		const { propertyName: name, mappedKey: key, value } = change;
		if (waits(key, name)) continue;
		if (key) {
			if (removed.get(key) === change) {
				removed.delete(key);
				if (!parked) delete mapped[key];
			}
			continue;
		}
		const entry = properties.get(name);
		if (!entry) continue;
		const same = !!entry.remove === !!change.remove && (parked && change.remove || rawYamlPropertyValuesEqual(entry.value, value));
		if (parked && same) { properties.delete(name); continue; }
		const receipt = snapshot(name);
		const result = !parked && !receipt ? fallback(name) : undefined;
		const saved = receipt?.expectation ?? { present: !change.remove, value: parked && change.remove ? undefined : result ? result.value : value };
		acknowledge(name, entry, saved, same);
	}

	if (!inline.length) return;
	const lookup = (name: string) => parked ? name : name.toLowerCase();
	const bySource = propertyLookup(commit?.inlineProperties, inline.length, item => lookup(item.sourceName));
	for (const change of inline) {
		const { sourceName: name, mappedKey: key, mutation } = change;
		if (waits(key, name)) continue;
		if (key) {
			if (removedInline.get(key) === change) removedInline.delete(key);
			continue;
		}
		const entry = properties.get(name);
		if (!entry) continue;
		const same = mutation.kind === 'remove' ? entry.remove : !entry.remove && rawYamlPropertyValuesEqual(entry.value, mutation.value);
		if (parked && same) { properties.delete(name); continue; }
		const saved = bySource(lookup(name));
		if (!saved) continue;
		const value = parked || saved.state === 'valid' ? saved.value : saved.rawValue ?? null;
		entry.inline = saved;
		if (!parked) entry.readonly = saved.state !== 'valid' && saved.state !== 'missing';
		acknowledge(name, entry, { present: saved.present, value }, !!same);
	}
}

// Per plugin instance. A rename retains the file object; a copy or replacement does not.
// Each closing editor hands off a distinct record, even for the same task.
export class TaskEditorDrafts {
	private readonly files = new WeakMap<TFile, Map<string, Set<EditorDraft>>>();

	park(file: TFile, id: string, record: EditorDraft): void {
		const tasks = this.files.get(file) ?? new Map<string, Set<EditorDraft>>();
		this.files.set(file, tasks);
		const sessions = tasks.get(id) ?? new Set<EditorDraft>();
		tasks.set(id, sessions);
		sessions.add(record);
	}

	take(file: TFile, id: string): EditorDraft | undefined {
		const sessions = this.files.get(file)?.get(id);
		const [record] = sessions ?? [];
		if (record) this.release(file, id, record);
		return record;
	}

	release(file: TFile, id: string, record: EditorDraft): boolean {
		const tasks = this.files.get(file);
		const sessions = tasks?.get(id);
		if (!sessions?.delete(record)) return false;
		if (!sessions.size) tasks?.delete(id);
		return true;
	}

	/** An old response can only settle its own unclaimed draft. */
	settle(file: TFile, id: string, record: EditorDraft, submitted: TaskEditorSourceState,
		saveResult: TaskEditorSaveCommit, savedFileProperties: FileTaskPropertyChange[], savedInlineProperties: InlinePropertyChange[],
		savedInlineCompletionMode: EditorDraft['mode'], held: string[],
		submittedScheduledEdit?: EditorDraft['scheduledEdit'], later = taskEditorChangedKeys(submitted, record.draft)): void {
		if (!this.files.get(file)?.get(id)?.has(record)) return;
		const pending = saveResult.pending ?? [];
		if (record.scheduledEdit && record.scheduledEdit !== submittedScheduledEdit) later.push('dateScheduled');
		record.keys = [...new Set([...held, ...later])];
		record.baseline = mergeTaskEditorSource(saveResult.canonicalState, record.baseline, held);
		record.source = saveResult.canonicalState;
		if (record.source.mappedProperties) {
			record.mapped = mergeEditorMappings(record.source.mappedProperties, record.mapped, held);
		}
		record.conflicts = pending;
		if (!held.includes('dateScheduled')) record.scheduledEdit = remainingScheduledEdit(record.scheduledEdit, submittedScheduledEdit);
		acknowledgeEditorProperties(record, savedFileProperties, savedInlineProperties, saveResult, held, true);
		if (!held.includes('repeat') && !held.includes('repeatSeriesId')) record.originalMode = savedInlineCompletionMode;
		if (!record.keys.length && !record.removed.size && !record.removedInline.size && !record.properties.size && record.mode === record.originalMode)
			this.release(file, id, record);
	}
}
