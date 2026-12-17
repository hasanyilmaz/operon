import { remainingScheduledEdit, type ScheduledEdit } from '../core/editor-scheduled';
import { rawYamlPropertyValuesEqual } from '../core/raw-yaml-property';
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
		savedInlineCompletionMode: EditorDraft['mode'], waits: (key?: string, name?: string) => boolean,
		submittedScheduledEdit?: EditorDraft['scheduledEdit']): void {
		if (!this.files.get(file)?.get(id)?.has(record)) return;
		const pending = saveResult.pending ?? [];
		const held = pending.flatMap(group => group.keys);
		const later = taskEditorChangedKeys(submitted, record.draft);
		if (record.scheduledEdit && record.scheduledEdit !== submittedScheduledEdit) later.push('dateScheduled');
		record.keys = [...new Set([...held, ...later])];
		record.baseline = mergeTaskEditorSource(saveResult.canonicalState, record.baseline, held);
		record.source = saveResult.canonicalState;
		if (record.source.mappedProperties) {
			const mapped = { ...record.source.mappedProperties };
			for (const key of held) if (record.mapped[key]) mapped[key] = record.mapped[key];
			record.mapped = mapped;
		}
		record.conflicts = pending;
		if (!held.includes('dateScheduled')) record.scheduledEdit = remainingScheduledEdit(record.scheduledEdit, submittedScheduledEdit);
		for (const change of savedFileProperties) {
			if (change.mappedKey && !waits(change.mappedKey) && record.removed.get(change.mappedKey) === change) record.removed.delete(change.mappedKey);
		}
		for (const change of savedInlineProperties) {
			if (change.mappedKey && !waits(change.mappedKey) && record.removedInline.get(change.mappedKey) === change) record.removedInline.delete(change.mappedKey);
		}
		for (const [name, entry] of record.properties) {
			if (waits(undefined, name)) continue;
			const yaml = savedFileProperties.find(item => !item.mappedKey && item.propertyName === name);
			const inline = savedInlineProperties.find(item => !item.mappedKey && item.sourceName === name);
			if (!yaml && !inline) continue;
			const removed = yaml?.remove || inline?.mutation.kind === 'remove';
			const value = inline?.mutation.kind === 'set' ? inline.mutation.value : yaml?.value;
			if (!!removed === !!entry.remove && (removed || rawYamlPropertyValuesEqual(entry.value, value))) {
				record.properties.delete(name);
			} else if (yaml) {
				entry.baseline = saveResult.filePropertySnapshots?.find(item => item.propertyName === name)?.expectation
					?? { present: !removed, value: removed ? undefined : value };
			} else {
				const updated = saveResult.inlineProperties?.find(item => item.sourceName === name);
				if (updated) {
					entry.inline = updated;
					entry.baseline = { present: updated.present, value: updated.value };
				}
			}
		}
		if (!held.includes('repeat') && !held.includes('repeatSeriesId')) record.originalMode = savedInlineCompletionMode;
		if (!record.keys.length && !record.removed.size && !record.removedInline.size && !record.properties.size && record.mode === record.originalMode)
			this.release(file, id, record);
	}
}
