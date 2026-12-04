import { showTextFieldPopover } from './text-field-popover';
import { createEmptyQueryRanker } from './field-pickers/empty-query-ranking';
import { App, Notice } from 'obsidian';
import { IndexedTask } from '../types/fields';
import { OperonSettings } from '../types/settings';
import { DEFAULT_PRIORITIES } from '../types/priority';
import { t } from '../core/i18n';
import { splitTaskListValue } from '../core/task-field-patch';
import {
	parseTaskMediaReferenceList,
	serializeTaskMediaReferenceList,
} from '../core/task-media-reference';
import { getAvailableReminderRuleAnchors } from '../core/reminder-rules';
import { showStatusPicker } from './field-pickers/status-picker';
import { showPriorityPicker } from './field-pickers/priority-picker';
import { type ManualDatePickerOptions, showDatePicker } from './field-pickers/date-picker';
import { showDatetimePicker } from './field-pickers/datetime-picker';
import { showTagPicker } from './field-pickers/tag-picker';
import { showContextsPicker } from './field-pickers/contexts-picker';
import { showLinksPicker } from './field-pickers/links-picker';
import { showAssigneesPicker } from './field-pickers/assignees-picker';
import { showRelatedPicker } from './field-pickers/related-picker';
import { showColorPicker } from './field-pickers/color-picker';
import { showIconPicker } from './field-pickers/icon-picker';
import { showRepeatPicker } from './field-pickers/repeat-picker';
import { showEstimatePicker } from './field-pickers/estimate-picker';
import { showParentTaskPicker } from './field-pickers/parent-task-picker';
import { showLocationPicker } from './field-pickers/location-picker';
import { showDependencyTaskPicker } from './field-pickers/dependency-task-picker';
import {
	showReminderDatetimePicker,
	showReminderRulesPicker,
	type ReminderPickerOperation,
} from './field-pickers/reminder-picker';
import { showCustomDateFieldPicker, showCustomDatetimeFieldPicker, showCustomListFieldPicker, showCustomNumberFieldPicker, showCustomTextFieldPicker } from './field-pickers/custom';
import {
	collectCustomFieldValueCandidates,
	getCustomFieldLabel,
	getCustomFieldMapping,
	isProjectedCustomFieldType,
	normalizeCustomFieldRawValue,
} from './custom-field-surfaces';
import type { InlineRepeatCompletionMode } from '../storage/repeat-series-store';
import {
	collectManagedTaskDataFieldValueCandidates,
	getManagedTaskDataFieldPicker,
} from './task-data-field-picker';

export interface TaskFieldPickerDispatchOptions {
	app: App;
	settings: Pick<OperonSettings,
		| 'pipelines'
		| 'priorities'
		| 'timeFormat'
		| 'dateDisplayFormat'
		| 'keyMappings'
		| 'calendarWeekStart'
		| 'weeklyNoteFormat'
		| 'calendarSidebarShowWeekNumbers'
		| 'colorPalette'
		| 'locationMapsAlwaysLightMode'
		| 'locationPlaceIconPropertyName'
		| 'locationPlaceColorPropertyName'
		| 'locationPickerMapDefaultCenter'
		| 'locationPickerMapDefaultZoom'
	>;
	allTasks: IndexedTask[];
	canonicalKey: string;
	anchor: HTMLElement | DOMRect;
	currentFieldValues: Record<string, string>;
	getCurrentFieldValues?: () => Readonly<Record<string, string | undefined>>;
	currentTags: string[];
	/** Optional lossless list boundary for embedded rule editors. */
	currentListValues?: readonly string[];
	onCommitListValues?: (key: string, values: string[]) => void;
	currentTaskId?: string;
	excludedTaskIds?: string[];
	sourcePath?: string;
	closeListPickerOnSelect?: boolean;
	singleListValue?: boolean;
	retainInputFocus?: boolean;
	manualDatePicker?: ManualDatePickerOptions;
	taskFormat?: 'inline' | 'yaml';
	repeatInlineCompletionMode?: InlineRepeatCompletionMode;
	reminderOperation?: ReminderPickerOperation;
	onCommit: (payload: Record<string, string | string[]>) => void;
	onRepeatInlineCompletionModeChange?: (mode: InlineRepeatCompletionMode) => void | Promise<void>;
	onOpenNote?: () => void;
	multilineEditorOwner?: Node;
	onEditMultilineText?: (value: string) => () => void;
	onCancel?: () => void;
	onClose?: () => void;
}

export function openTaskFieldPicker(options: TaskFieldPickerDispatchOptions): (() => void) | null {
	const { canonicalKey, currentFieldValues } = options;
	const customReminderMapping = canonicalKey === 'reminderDatetimes' || canonicalKey === 'reminderRules'
		? getCustomFieldMapping(options.settings.keyMappings, canonicalKey)
		: null;
	if (!customReminderMapping && (canonicalKey === 'reminderDatetimes' || canonicalKey === 'reminderRules')) {
		const operation = options.reminderOperation ?? { kind: 'add' as const };
		const getFieldValues = () => options.getCurrentFieldValues?.() ?? currentFieldValues;
		if (
			canonicalKey === 'reminderRules'
			&& operation.kind === 'add'
			&& getAvailableReminderRuleAnchors(getFieldValues()).length === 0
		) {
			new Notice(t('reminders', 'noAvailableAnchors'));
			options.onCancel?.();
			return null;
		}
		const showPicker = canonicalKey === 'reminderDatetimes'
			? showReminderDatetimePicker
			: showReminderRulesPicker;
		return showPicker(options.anchor, {
			app: options.app,
			settings: options.settings,
			fieldValues: currentFieldValues,
			getFieldValues: options.getCurrentFieldValues,
			operation,
			retainInputFocus: options.retainInputFocus,
			onCommit: fieldValue => options.onCommit({ [canonicalKey]: fieldValue }),
			onCancel: options.onCancel,
			onClose: options.onClose,
		});
	}

	switch (canonicalKey) {
		case 'taskType':
		case 'taskImage':
		case 'taskGallery':
			return openManagedTaskDataFieldPicker(options);
		case 'status':
			return showStatusPicker(options.anchor, {
				pipelines: options.settings.pipelines,
				value: currentFieldValues['status'],
				retainInputFocus: options.retainInputFocus,
				onSelect: value => options.onCommit({ status: value }),
				onClear: () => options.onCommit({ status: '' }),
				onClose: options.onClose,
			});
		case 'priority':
			return showPriorityPicker(options.anchor, {
				priorities: options.settings.priorities ?? DEFAULT_PRIORITIES,
				value: currentFieldValues['priority'],
				retainInputFocus: options.retainInputFocus,
				onSelect: value => options.onCommit({ priority: value }),
				onClear: () => options.onCommit({ priority: '' }),
				onClose: options.onClose,
			});
		case 'estimate':
			return showEstimatePicker(options.anchor, {
				value: currentFieldValues['estimate'],
				onSelect: value => options.onCommit({ estimate: value }),
				canRemove: !!currentFieldValues['estimate'],
				onRemove: () => options.onCommit({ estimate: '' }),
				onCancel: options.onCancel,
				onClose: options.onClose,
			});
		case 'dateDue':
		case 'dateScheduled':
		case 'dateStarted':
		case 'dateCompleted':
		case 'dateCancelled':
			return showDatePicker(options.anchor, {
				app: options.app,
				fieldKey: canonicalKey,
				value: currentFieldValues[canonicalKey],
				dateDisplayFormat: options.settings.dateDisplayFormat,
				manualDatePicker: options.manualDatePicker,
				retainInputFocus: options.retainInputFocus,
				onSelect: value => options.onCommit({ [canonicalKey]: value }),
				canRemove: !!currentFieldValues[canonicalKey],
				onRemove: () => options.onCommit({ [canonicalKey]: '' }),
				onCancel: options.onCancel,
				onClose: options.onClose,
			});
		case 'datetimeCreated':
		case 'datetimeStart':
		case 'datetimeEnd':
		case 'datetimeRepeatEnd':
			if (canonicalKey === 'datetimeEnd' && !(currentFieldValues['datetimeStart'] ?? '').trim()) {
				new Notice(t('taskEditor', 'datetimeEndRequiresStart'));
				options.onCancel?.();
				return null;
			}
			return showDatetimePicker(options.anchor, {
				app: options.app,
				settings: {
					timeFormat: options.settings.timeFormat,
					calendarWeekStart: options.settings.calendarWeekStart,
					calendarSidebarShowWeekNumbers: options.settings.calendarSidebarShowWeekNumbers,
				},
				dateDisplayFormat: options.settings.dateDisplayFormat,
				fieldKey: canonicalKey,
				value: currentFieldValues[canonicalKey],
				retainInputFocus: options.retainInputFocus,
				onSelect: value => options.onCommit({ [canonicalKey]: value }),
				canRemove: !!currentFieldValues[canonicalKey],
				onRemove: () => options.onCommit({ [canonicalKey]: '' }),
				onCancel: options.onCancel,
				onClose: options.onClose,
			});
		case 'repeat':
			return showRepeatPicker(options.anchor, {
				value: currentFieldValues['repeat'],
				repeatEnd: currentFieldValues['datetimeRepeatEnd'],
				repeatSeriesId: currentFieldValues['repeatSeriesId'],
				taskColor: currentFieldValues['taskColor'],
				repeatOccurrenceDate: currentFieldValues['repeatOccurrenceDate'],
				dateScheduled: currentFieldValues['dateScheduled'],
				dateDue: currentFieldValues['dateDue'],
				dateStarted: currentFieldValues['dateStarted'],
				datetimeStart: currentFieldValues['datetimeStart'],
				datetimeEnd: currentFieldValues['datetimeEnd'],
				taskFormat: options.taskFormat,
				inlineCompletionMode: options.repeatInlineCompletionMode,
				dayPickerPopover: {
					weekStart: options.settings.calendarWeekStart,
					showWeekNumbers: options.settings.calendarSidebarShowWeekNumbers,
					weeklyNoteFormat: options.settings.weeklyNoteFormat,
				},
				onSave: payload => {
					void options.onRepeatInlineCompletionModeChange?.(payload.inlineCompletionMode);
					options.onCommit({
						repeat: payload.repeat,
						datetimeRepeatEnd: payload.datetimeRepeatEnd,
						...(payload.repeatOccurrenceDate ? { repeatOccurrenceDate: payload.repeatOccurrenceDate } : {}),
					});
				},
				onClear: () => {
					void options.onRepeatInlineCompletionModeChange?.('keep-completed');
					options.onCommit({
						repeat: '',
						datetimeRepeatEnd: '',
						repeatSeriesId: '',
						repeatOccurrenceDate: '',
					});
				},
				onCancel: options.onCancel,
				onClose: options.onClose,
			});
		case 'taskIcon':
			return showIconPicker(options.anchor, {
				value: currentFieldValues['taskIcon'],
				retainInputFocus: options.retainInputFocus,
				onSelect: value => options.onCommit({ taskIcon: value }),
				onClear: () => options.onCommit({ taskIcon: '' }),
				onClose: options.onClose,
			});
		case 'taskColor':
			return showColorPicker(options.anchor, {
				value: currentFieldValues['taskColor'],
				palette: options.settings.colorPalette,
				onSelect: value => options.onCommit({ taskColor: value }),
				onClear: () => options.onCommit({ taskColor: '' }),
				onClose: options.onClose,
			});
		case 'parentTask': {
			const excludedParentIds = new Set(options.excludedTaskIds ?? []);
			return showParentTaskPicker(options.anchor, {
				rankingTasks: options.allTasks,
				value: currentFieldValues['parentTask'],
				allTasks: excludedParentIds.size > 0
					? options.allTasks.filter(task => !excludedParentIds.has(task.operonId))
					: options.allTasks,
				retainInputFocus: options.retainInputFocus,
				onSelect: operonId => options.onCommit({ parentTask: operonId }),
				onClear: () => options.onCommit({ parentTask: '' }),
				onClose: options.onClose,
			});
		}
		case 'blocking':
		case 'blockedBy':
			return showDependencyTaskPicker(options.anchor, {
				fieldKey: canonicalKey,
				value: currentFieldValues[canonicalKey],
				oppositeValue: currentFieldValues[canonicalKey === 'blocking' ? 'blockedBy' : 'blocking'] ?? '',
				allTasks: options.allTasks,
				pipelines: options.settings.pipelines,
				keyMappings: options.settings.keyMappings,
				excludedIds: options.currentTaskId ? [options.currentTaskId] : undefined,
				onSave: payload => options.onCommit(payload),
				onClose: options.onClose,
			});
		case 'location':
			return showLocationPicker(options.anchor, {
				app: options.app,
				settings: options.settings,
				value: currentFieldValues['location'],
				onSelect: value => options.onCommit({ location: value }),
				onClear: () => options.onCommit({ location: '' }),
				onClose: options.onClose,
			});
		case 'tags':
			return showTagPicker(options.anchor, {
				app: options.app,
				allTasks: options.allTasks,
				value: options.currentTags,
				closeOnSelect: options.closeListPickerOnSelect,
				retainInputFocus: options.retainInputFocus,
				onSave: values => options.onCommitListValues ? options.onCommitListValues('tags', values) : options.onCommit({ tags: values }),
				onClose: options.onClose,
			});
		case 'contexts':
			return showContextsPicker(options.anchor, {
				app: options.app,
				settingsKeyMappings: options.settings.keyMappings,
				allTasks: options.allTasks,
				value: options.currentListValues ? [...options.currentListValues] : splitTaskListValue(currentFieldValues['contexts']),
				closeOnSelect: options.closeListPickerOnSelect,
				retainInputFocus: options.retainInputFocus,
				onSave: values => options.onCommitListValues ? options.onCommitListValues('contexts', values) : options.onCommit({ contexts: values.join('; ') }),
				onClose: options.onClose,
			});
		case 'links':
			return showLinksPicker(options.anchor, {
				app: options.app,
				settingsKeyMappings: options.settings.keyMappings,
				allTasks: options.allTasks,
				value: options.currentListValues ? [...options.currentListValues] : splitTaskListValue(currentFieldValues['links']),
				closeOnSelect: options.closeListPickerOnSelect,
				retainInputFocus: options.retainInputFocus,
				onSave: values => options.onCommitListValues ? options.onCommitListValues('links', values) : options.onCommit({ links: values.join('; ') }),
				onClose: options.onClose,
			});
		case 'assignees':
			return showAssigneesPicker(options.anchor, {
				app: options.app,
				settingsKeyMappings: options.settings.keyMappings,
				allTasks: options.allTasks,
				value: options.currentListValues ? [...options.currentListValues] : splitTaskListValue(currentFieldValues['assignees']),
				closeOnSelect: options.closeListPickerOnSelect,
				retainInputFocus: options.retainInputFocus,
				onSave: values => options.onCommitListValues ? options.onCommitListValues('assignees', values) : options.onCommit({ assignees: values.join('; ') }),
				onClose: options.onClose,
			});
		case 'related':
			return showRelatedPicker(options.anchor, {
				app: options.app,
				allTasks: options.allTasks,
				value: splitTaskListValue(currentFieldValues['related']),
				retainInputFocus: options.retainInputFocus,
				onSave: values => options.onCommit({ related: values.join('; ') }),
				onClose: options.onClose,
			});
		case 'note':
			options.onOpenNote?.();
			return null;
		default:
			return openCustomTaskFieldPicker(options);
	}
}

function openManagedTaskDataFieldPicker(options: TaskFieldPickerDispatchOptions): (() => void) | null {
	const field = getManagedTaskDataFieldPicker(options.canonicalKey, options.settings.keyMappings);
	if (!field) {
		options.onCancel?.();
		return null;
	}
	const rawValue = options.currentFieldValues[field.canonicalKey];
	const value = field.canonicalKey === 'taskType' && typeof rawValue === 'string' ? rawValue : normalizeCustomFieldRawValue(rawValue);
	const candidates = collectManagedTaskDataFieldValueCandidates(
		options.app,
		options.allTasks,
		field,
	);
	if (field.type === 'text') {
		return showCustomTextFieldPicker(options.anchor, {
			canonicalKey: field.canonicalKey,
			type: 'text',
			separateCurrentValue: field.canonicalKey === 'taskType',
			editMultilineValue: onClose => openCurrentTextValueEditor(options, field.label, value, onClose),
			label: field.label,
			value,
			candidates,
			rankEmptyCandidates: field.canonicalKey === 'taskType'
				? createEmptyQueryRanker<string>(options.allTasks, task => [normalizeCustomFieldRawValue(task.fieldValues['taskType']).trim().toLocaleLowerCase()], candidate => candidate.toLocaleLowerCase())
				: undefined,
			placeholder: field.label,
			mediaReference: field.mediaReference,
			retainInputFocus: options.retainInputFocus,
			onCommit: (key, nextValue) => options.onCommit({ [key]: nextValue }),
			canRemove: !!value,
			onRemove: key => options.onCommit({ [key]: '' }),
			onCancel: options.onCancel,
			onClose: options.onClose,
		});
	}
	return showCustomListFieldPicker(options.anchor, {
		app: options.app,
		sourcePath: options.sourcePath,
		canonicalKey: field.canonicalKey,
		type: 'list',
		label: field.label,
		singleValue: options.singleListValue,
		value: options.currentListValues ? [...options.currentListValues] : parseTaskMediaReferenceList(value),
		candidates,
		placeholder: field.label,
		mediaReference: field.mediaReference,
		retainInputFocus: options.retainInputFocus,
		onCommit: (key, nextValue) => options.onCommit({
			[key]: serializeTaskMediaReferenceList(parseTaskMediaReferenceList(nextValue)),
		}),
		onCommitValues: (key, values) => options.onCommitListValues ? options.onCommitListValues(key, values) : options.onCommit({ [key]: serializeTaskMediaReferenceList(values) }),
		onRemove: key => options.onCommit({ [key]: '' }),
		canRemove: !!value,
		onCancel: options.onCancel,
		onClose: options.onClose,
	});
}

function openCustomTaskFieldPicker(options: TaskFieldPickerDispatchOptions): (() => void) | null {
	const mapping = getCustomFieldMapping(options.settings.keyMappings, options.canonicalKey);
	if (!mapping || !isProjectedCustomFieldType(mapping)) {
		options.onCancel?.();
		return null;
	}

	const label = getCustomFieldLabel(mapping);
	const canonicalKey = mapping.canonicalKey;
	const rawValue = options.currentFieldValues[canonicalKey];
	const value = mapping.type === 'text' && typeof rawValue === 'string' ? rawValue : normalizeCustomFieldRawValue(rawValue);

	const rankEmptyCandidates = mapping.type === 'text' || mapping.type === 'list'
		? createEmptyQueryRanker<string>(options.allTasks, task => {
			const raw = normalizeCustomFieldRawValue(task.fieldValues[canonicalKey]);
			return mapping.type === 'list' ? splitTaskListValue(raw).map(value => value.trim()) : [raw.trim().toLocaleLowerCase()];
		}, candidate => mapping.type === 'list' ? candidate : candidate.toLocaleLowerCase())
		: undefined;

	switch (mapping.type) {
		case 'text':
			return showCustomTextFieldPicker(options.anchor, {
				canonicalKey,
				type: 'text',
				separateCurrentValue: true,
				editMultilineValue: onClose => openCurrentTextValueEditor(options, label, value, onClose),
				label,
				value,
				candidates: collectCustomFieldValueCandidates(options.app, options.allTasks, mapping),
				rankEmptyCandidates,
				placeholder: label,
				retainInputFocus: options.retainInputFocus,
				onCommit: (key, nextValue) => options.onCommit({ [key]: nextValue }),
				canRemove: !!value.trim(),
				onRemove: key => options.onCommit({ [key]: '' }),
				onCancel: options.onCancel,
				onClose: options.onClose,
			});
		case 'list':
			return showCustomListFieldPicker(options.anchor, {
				app: options.app,
				sourcePath: options.sourcePath,
				canonicalKey,
				type: 'list',
				label,
				value: options.currentListValues ? [...options.currentListValues] : splitTaskListValue(value),
				candidates: collectCustomFieldValueCandidates(options.app, options.allTasks, mapping),
				rankEmptyCandidates,
				placeholder: label,
				retainInputFocus: options.retainInputFocus,
				onCommit: (key, nextValue) => options.onCommit({ [key]: nextValue }),
				onCommitValues: options.onCommitListValues,
				onCancel: options.onCancel,
				onClose: options.onClose,
			});
		case 'number':
			return showCustomNumberFieldPicker(options.anchor, {
				canonicalKey,
				type: 'number',
				label,
				value,
				placeholder: label,
				onCommit: (key, nextValue) => options.onCommit({ [key]: nextValue }),
				canRemove: !!value.trim(),
				onRemove: key => options.onCommit({ [key]: '' }),
				onCancel: options.onCancel,
				onClose: options.onClose,
			});
		case 'date':
			return showCustomDateFieldPicker(options.anchor, {
				app: options.app,
				canonicalKey,
				type: 'date',
				label,
				value,
				dateDisplayFormat: options.settings.dateDisplayFormat,
				dayPicker: getCustomDateFieldManualDatePickerOptions(options),
				retainInputFocus: options.retainInputFocus,
				onCommit: (key, nextValue) => options.onCommit({ [key]: nextValue }),
				canRemove: !!value.trim(),
				onRemove: key => options.onCommit({ [key]: '' }),
				onCancel: options.onCancel,
				onClose: options.onClose,
			});
		case 'datetime':
			return showCustomDatetimeFieldPicker(options.anchor, {
				app: options.app,
				settings: {
					timeFormat: options.settings.timeFormat,
					calendarWeekStart: options.settings.calendarWeekStart,
					calendarSidebarShowWeekNumbers: options.settings.calendarSidebarShowWeekNumbers,
				},
				dateDisplayFormat: options.settings.dateDisplayFormat,
				canonicalKey,
				type: 'datetime',
				label,
				value,
				retainInputFocus: options.retainInputFocus,
				onCommit: (key, nextValue) => options.onCommit({ [key]: nextValue }),
				canRemove: !!value.trim(),
				onRemove: key => options.onCommit({ [key]: '' }),
				onCancel: options.onCancel,
				onClose: options.onClose,
			});
		case 'checkbox':
			options.onCancel?.();
			return null;
		default:
			options.onCancel?.();
			return null;
	}
}

function getCustomDateFieldManualDatePickerOptions(options: TaskFieldPickerDispatchOptions): ManualDatePickerOptions {
	return options.manualDatePicker ?? {
		weekStart: options.settings.calendarWeekStart,
		showWeekNumbers: options.settings.calendarSidebarShowWeekNumbers,
		weeklyNoteFormat: options.settings.weeklyNoteFormat,
	};
}

function openCurrentTextValueEditor(options: TaskFieldPickerDispatchOptions, label: string, value: string, onClose: () => void): () => void {
	if (options.onEditMultilineText) return options.onEditMultilineText(value);
	return showTextFieldPopover({
		app: options.app, anchor: options.anchor, title: label, initialValue: value,
		allowEmptyCommit: true,
		lifecycleOwner: options.multilineEditorOwner,
		editor: { kind: 'compact-markdown', sourcePath: options.sourcePath ?? '', textPolicy: 'task-note' },
		onCommit: nextValue => { options.onCommit({ [options.canonicalKey]: nextValue }); },
		onClose,
	});
}
