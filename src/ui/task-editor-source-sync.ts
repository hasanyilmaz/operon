import { inspectEditorDate, matchesScheduledEdit, matchesScheduledResult, dateNeedsConsent, type ScheduledEdit } from '../core/editor-scheduled';
import type { TFile } from 'obsidian';
import type { KeyMapping } from '../types/settings';
import type { InlinePropertyDefinitions } from '../core/inline-property-definitions';
import { readParsedInlinePropertyProjection, type InlinePropertySnapshot } from '../core/inline-property-source';
import { rawYamlPropertyExpectationsEqual, readRawYamlPropertyExpectation, type RawYamlPropertyExpectation } from '../core/raw-yaml-property';
import type { TaskEditorSaveRequest } from './task-editor-content';
import { readFileTaskPropertyDocument, type EditorMappedProperty } from '../core/file-task-property-draft';
import type { OperonField, ParsedTask } from '../types/fields';

export interface TaskEditorSourceState {
	description: string;
	checkbox: ParsedTask['checkbox'];
	tags: string[];
	fieldValues: Record<string, string>;
	sourceFields?: readonly OperonField[];
	mappedProperties?: Record<string, EditorMappedProperty>;
}

export interface TaskEditorSourceSnapshot {
	file?: TFile;
	sourceText?: string;
	state: TaskEditorSourceState;
	/** The displayed state includes native edits that have not reached disk yet. */
	unsaved?: boolean;
	filePath: string;
	lineNumber: number;
	format: 'inline' | 'yaml';
}

/** Internal edit intent, never a Runtime DTO or stored setting. */
export interface TaskEditorSourceIntent {
	operonId: string;
	baseline: TaskEditorSourceState;
	changedKeys: readonly string[];
	file?: TFile;
	scheduledWorkflow?: boolean;
	scheduledEdit?: ScheduledEdit;
	modeChanged?: boolean;
	awaiting?: readonly EditorConflict[];
}

const ignoredFields = new Set(['operonId', 'pinned', 'datetimeModified', 'trackers', 'duration', 'activeTracker', 'totalEstimate', 'totalDuration']);
const equalTags = (left: readonly string[], right: readonly string[]): boolean =>
	left.length === right.length && left.every((value, index) => value === right[index]);

export function taskEditorChangedKeys(before: TaskEditorSourceState, after: TaskEditorSourceState): string[] {
	const keys: string[] = [];
	if (before.description.trim() !== after.description.trim()) keys.push('_description');
	if (before.checkbox !== after.checkbox) keys.push('_checkbox');
	if (!equalTags(before.tags, after.tags)) keys.push('_tags');
	for (const key of new Set([...Object.keys(before.fieldValues), ...Object.keys(after.fieldValues)])) {
		if (!ignoredFields.has(key) && before.fieldValues[key] !== after.fieldValues[key]) keys.push(key);
	}
	return keys;
}

/** Overlay selected fields only. The save boundary selects safe edits first. */
export function mergeTaskEditorSource(
	latest: TaskEditorSourceState, draft: TaskEditorSourceState, changedKeys: readonly string[],
): TaskEditorSourceState {
	const changed = new Set(changedKeys);
	const fields = { ...latest.fieldValues };
	for (const key of changed) {
		if (['_description', '_tags', '_checkbox'].includes(key) || ignoredFields.has(key)) continue;
		if (Object.prototype.hasOwnProperty.call(draft.fieldValues, key)) fields[key] = draft.fieldValues[key];
		else delete fields[key];
	}
	return {
		description: changed.has('_description') ? draft.description : latest.description,
		checkbox: changed.has('_checkbox') ? draft.checkbox : latest.checkbox,
		tags: [...(changed.has('_tags') ? draft.tags : latest.tags)],
		fieldValues: fields,
		sourceFields: latest.sourceFields,
		mappedProperties: latest.mappedProperties,
	};
}
export const TASK_EDITOR_AUTOSAVE_DELAY_MS = 2_000;

export interface EditorConflict {
	/** Values in this operation must be accepted or dropped together. */
	keys: string[];
	reviewScheduled?: boolean;
	property?: { name: string; expected?: RawYamlPropertyExpectation; inline?: InlinePropertySnapshot };
}

export function editorFieldValue(state: TaskEditorSourceState, key: string): string {
	if (key === '_description') return state.description.trim();
	if (key === '_checkbox') return state.checkbox;
	if (key === '_tags') return JSON.stringify(state.tags);
	return state.fieldValues[key] ?? '';
}

function coupledEdits(keys: readonly string[], intent: TaskEditorSourceIntent) {
	const pending = new Set(keys);
	const groups: string[][] = [];
	const schedule = ['dateScheduled', 'datetimeStart', 'datetimeEnd'];
	if (keys.includes('datetimeEnd') || keys.includes('datetimeStart')) schedule.push('estimate');
	const workflow = ['status', '_checkbox', 'dateCompleted', 'dateCancelled'];
	const repeat = ['repeat', 'datetimeRepeatEnd', 'repeatOccurrenceDate', 'repeatSeriesId'];
	if (intent.scheduledWorkflow) schedule.push(...workflow);
	if (keys.some(key => repeat.includes(key))) {
		if (keys.includes('repeatOccurrenceDate') || keys.includes('datetimeRepeatEnd')) schedule.push(...repeat, 'dateDue');
		if (keys.includes('_checkbox')) workflow.push(...repeat);
	}
	for (const key of keys) {
		if (!pending.delete(key)) continue;
		const group = [key];
		for (const member of group) {
			for (const family of [schedule, workflow, repeat, ...(intent.awaiting ?? []).map(item => item.keys)]) {
				if (family.includes(member)) for (const other of family) if (pending.delete(other)) group.push(other);
			}
		}
		groups.push(group);
	}
	return groups;
}

/** Classify against the verified note inside the file queue, including explicit property removals. */
export function planTaskEditorSave(
	request: TaskEditorSaveRequest, intent: TaskEditorSourceIntent, current: TaskEditorSourceSnapshot & { parsed: ParsedTask; sourceText: string },
	draft: TaskEditorSourceState, mappings: KeyMapping[], definitions?: InlinePropertyDefinitions, recovered = false,
) {
	const pending: EditorConflict[] = [];
	const changed = new Set(intent.changedKeys.map(key => key === 'tags' ? '_tags' : key));
	const awaiting = new Set(intent.awaiting?.flatMap(group => group.keys));
	const awaitingProperty = (name: string) => intent.awaiting?.some(group => group.property?.name === name);
	const matchedInline: InlinePropertySnapshot[] = [];
	const conflicts = new Set<string>();
	const latest = current.state;
	const baseline = intent.baseline;
	let reviewScheduled = false;
	for (const key of changed) {
		if (key === 'dateScheduled' || key === 'dateDue') {
			const source = inspectEditorDate(current.format, current.sourceText, current.parsed.fields, mappings, key);
			const edit = key === 'dateScheduled' ? intent.scheduledEdit : undefined;
			if (edit && typeof source !== 'string' && (recovered || !dateNeedsConsent(edit.source)
				&& edit.value === editorFieldValue(draft, key)) && matchesScheduledResult(source, edit)) {
				changed.delete(key);
				continue;
			}
			if (edit || typeof source === 'string' || dateNeedsConsent(source)) {
				// A projected equal date cannot acknowledge a decision about two raw names.
				if (!edit || awaiting.has(key) || !matchesScheduledEdit(source, edit, editorFieldValue(draft, key))) {
					if (key === 'dateScheduled') reviewScheduled = true;
					conflicts.add(key);
				} else if (typeof source !== 'string' && !edit.keep && source.entries.length && source.entries[0].value === edit.value) {
					changed.delete(key);
				}
				continue;
			}
		}
		const remote = editorFieldValue(latest, key);
		if (current.format === 'inline' && current.parsed.fields.filter(field => field.key === key).length > 1) {
			conflicts.add(key);
			continue;
		}
		if (remote === editorFieldValue(draft, key)
			|| key === 'repeatSeriesId' && !baseline.fieldValues.repeatSeriesId && remote && latest.fieldValues.repeat) {
			changed.delete(key);
		} else {
			const mapped = key === '_tags' ? 'tags' : key;
			const before = baseline.mappedProperties?.[mapped], now = latest.mappedProperties?.[mapped];
			if (awaiting.has(key) || remote !== editorFieldValue(baseline, key)
				|| before && (!now || before.name !== now.name || before.type !== now.type
					|| !rawYamlPropertyExpectationsEqual(before.expected, now.expected))) conflicts.add(key);
		}
	}

	const frontmatter = request.fileProperties?.length ? readFileTaskPropertyDocument(current.sourceText)?.frontmatter : undefined;
	const fileProperties = request.fileProperties?.filter(change => {
		const name = change.propertyName;
		const expected = frontmatter && readRawYamlPropertyExpectation(frontmatter, name);
		const key = change.mappedKey === 'tags' ? '_tags' : change.mappedKey;
		if (key === 'dateScheduled' && (intent.scheduledEdit || reviewScheduled)) return false;
		if (key && !change.remove && !changed.has(key)) return false;
		if (expected && (change.remove ? !expected.present : rawYamlPropertyExpectationsEqual(expected, { present: true, value: change.value }))) {
			if (key) changed.delete(key);
			return false;
		}
		if (key) changed.add(key);
		if (!awaitingProperty(name) && expected && rawYamlPropertyExpectationsEqual(expected, change.expected)) return true;
		if (key) conflicts.add(key);
		else pending.push({ keys: [], property: { name, expected: expected ?? undefined } });
		return false;
	});
	const inlineProperties = request.inlineProperties?.filter(change => {
		const name = change.sourceName;
		const key = change.mappedKey;
		const [inline] = readParsedInlinePropertyProjection(current.parsed, { [name]: change.type }, mappings, definitions).properties;
		if (change.mutation.kind === 'remove' ? !inline.present : inline.state === 'valid'
			&& rawYamlPropertyExpectationsEqual({ present: true, value: inline.value }, { present: true, value: change.mutation.value })) {
			matchedInline.push(inline);
			if (key) changed.delete(key);
			return false;
		}
		if (key) changed.add(key);
		if (!awaitingProperty(name) && inline.present === change.expected.present && inline.rawValue === change.expected.rawValue) return true;
		if (key) conflicts.add(key);
		else pending.push({ keys: [], property: { name, inline, expected: inline.state === 'valid' || inline.state === 'missing'
			? { present: inline.present, value: inline.value } : undefined } });
		return false;
	});

	for (const keys of coupledEdits([...changed], intent)) {
		if (!keys.some(key => conflicts.has(key))) continue;
		pending.push({ keys, ...(reviewScheduled && keys.includes('dateScheduled') ? { reviewScheduled: true } : {}) });
		for (const key of keys) changed.delete(key);
	}
	const allowed = (key?: string) => !key || changed.has(key === 'tags' ? '_tags' : key);
	const changedKeys = [...changed];
	return {
		pending, changedKeys, matchedInline,
		request: {
			...request, sourceSync: { ...intent, changedKeys, awaiting: pending, scheduledEdit: changed.has('dateScheduled') ? intent.scheduledEdit : undefined },
			fileProperties: fileProperties?.filter(item => allowed(item.mappedKey)),
			inlineProperties: inlineProperties?.filter(item => allowed(item.mappedKey)),
			parentTaskIntent: changed.has('parentTask') ? request.parentTaskIntent : 'unchanged',
			dateScheduledIntent: changed.has('dateScheduled') ? request.dateScheduledIntent : 'unchanged',
			fileTaskDisplayTitleChange: changed.has('fileTaskDisplayTitle') ? request.fileTaskDisplayTitleChange : undefined,
		} satisfies TaskEditorSaveRequest,
	};
}
