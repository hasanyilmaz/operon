import type { DayPickerWeekOptions } from './field-pickers/day-picker';
import { inferVaultPropertyEditorTypes, editorPropertyCandidateNames } from '../core/property-editor-fields';
import { editorMappedProperties, type EditorMappedProperty } from '../core/file-task-property-draft';
import { isWideEditorSourceViewport } from './editor-source-layout';
import type { FileTaskRenameSuggestion } from '../core/filename-rule';
import { type InlinePropertyType } from '../core/inline-property-definitions';
import { type InlinePropertyChange, type InlinePropertySnapshot } from '../core/inline-property-source';
import { resolveEditorNativeProperty } from '../core/task-editor-native-properties';
import type { TaskEditorMarkdownSource } from './task-editor-markdown-source';
import { type VaultPropertyValue } from '../core/vault-property-codec';
import { getNativePropertyIndex } from '../indexer/native-property-index';
import { normalizeTaskCardSettings } from '../types/task-card';
import type { TaskEditorSectionId } from '../types/task-editor-sections';
import { resolveTaskEditorLayout, type TaskEditorLayout } from '../core/task-editor-layout';
import { bindDescendantFocusVisible } from './descendant-focus-visible';
import { bindEditorInteractionState } from './editor-interaction-state';
import type { EditorFileProperty } from "./editor-property-fields";
import { DESKTOP_CORE_FIELDS, EditorPropertyFields } from './editor-property-fields';
import { areStringArraysEqual, formatTaskEditorDatetime, normalizeListValues } from './editor-property-format';
import { renderFileTaskRenameControls } from './file-task-rename-callout';
import type { LightboxOpeningTrace } from './lightbox-opening-perf';
import { createCompactEditorWorkflow, createEditorPropertyGroup, createEditorSectionHosts, createEditorTextSection, createEditorTitle, editorSectionLabel } from './editor-sections-layout';
import { inspectScheduledSource, remainingScheduledEdit, scheduledNeedsConsent, type ScheduledEdit } from '../core/editor-scheduled';
import type { EditorDraft, TaskEditorDrafts } from './task-editor-recovery';
import { editorFieldValue, mergeTaskEditorSource, TASK_EDITOR_AUTOSAVE_DELAY_MS, taskEditorChangedKeys, type EditorConflict, type TaskEditorSourceIntent, type TaskEditorSourceSnapshot, type TaskEditorSourceState } from './task-editor-source-sync';
import { buildTaskWikilinkOverlayLink } from './task-wikilink-overlay-insertion';
export { scheduleTaskEditorReminderFocus } from './editor-property-format';
/**
 * TaskEditorContent — shared render/state logic for the task editor.
 * Mounted into any HTMLElement container (Modal, ItemView, etc.).
 *
 * Spec Section 4.2.
 */

import { App, getIcon, Notice, Platform, setIcon, Setting, TFile } from 'obsidian';
import { type FileTaskPropertyChange } from '../core/file-task-property-draft';
import { isEmptyFilePropertyValue, isSupportedRawYamlPropertyValue, rawYamlPropertyExpectationsEqual, type RawYamlPropertyExpectation, type RawYamlPropertyValue } from '../core/raw-yaml-property';
import { OperonIndexer } from '../indexer/indexer';
import { PinnedCache } from '../storage/pinned-cache';
import { showSearchableFieldPicker } from './field-pickers/searchable-field-picker';
import { type TableFilePropertyField } from './table/table-file-property';

import { asyncHandler, runAsyncAction } from '../core/async-action';
import {
resolveBlockedByAggregateVisualState,
resolveBlockedByVisualStateColor,
resolveBlockedByVisualStateForId,
} from '../core/blocked-by-visual-state';
import {
projectCompactTaskTextForEditing,
projectCompactTaskTextSingleLineBreakInsertion,
} from '../core/compact-task-text';
import {
clearWindowTimeout,
delayWithActiveWindow,
getActiveWindow,
getOwnerWindow,
setWindowTimeout,
WindowTimeoutHandle,
} from '../core/dom-compat';
import { splitFrontmatterDocument } from '../core/file-task-template-merge';
import { t } from '../core/i18n';
import { generateOperonId, generateRepeatSeriesId, isValidOperonId } from '../core/id-generator';
import { getConfiguredKeyMappingIcon } from '../core/key-mapping-icons';
import { bindPropertyIcon } from './property-icon-presentation';
import { localNow, localToday } from '../core/local-time';
import {
getManagedTaskFieldType,
isManagedTaskFieldCanonicalKey,
} from '../core/managed-task-fields';
import type { ProjectSerialDisplay } from '../core/project-serials';
import { REMINDER_RULE_ANCHORS } from '../core/reminder-rules';
import { parseRepeatRule } from '../core/repeat-rule';
import { serializeTask } from '../core/serializer';
import { resolveSubtaskActionIconForKind, resolveSubtaskActionLabelKeyForKind } from '../core/subtask-action';
import { splitTaskListValue } from '../core/task-field-patch';
import { formatTaskNotice } from '../core/task-notice';
import { resolveTaskEditorProgressFromStats } from '../core/task-stats-read-model';
import { formatUiDate } from '../core/ui-date-format';
import { formatUiTime } from '../core/ui-time-format';
import {
DEFAULT_INLINE_REPEAT_COMPLETION_MODE,
InlineRepeatCompletionMode,
normalizeInlineCompletionMode,
} from '../storage/repeat-series-store';
import {
buildManualEstimateReallocationProposal,
EstimateReallocationPreviewRow,
ManualEstimateReallocationProposal,
} from '../systems/estimate-reallocation';
import { TimeTracker, type TimeTrackerEvent } from '../systems/time-tracker';
import {
formatDurationHuman,
parseLocalDatetime,
} from '../systems/tracker-utils';
import { IndexedTask, OperonField, ParsedTask } from '../types/fields';
import { CANONICAL_KEY_MAP } from '../types/keys';
import {
resolveAutomationWorkflowStatus,
resolveReverseWorkflowFromTerminalDate,
resolveWorkflowStatus,
shouldTriggerOneShotAutomation,
} from '../types/pipeline';
import { getFallbackStateIcon, normalizeTaskEditorWorkflowPickers, OperonSettings, TaskEditorWorkflowPickerItem, type KeyMapping } from '../types/settings';
import { TrackerSession } from '../types/tracker';
import { setAccessibleLabelWithoutTooltip } from './accessibility-label';
export { TASK_EDITOR_ESCAPE_INTENT_EVENT } from './compact-editor-key-intent';
import {
createCompactMarkdownEditorSurface,
type CompactMarkdownEditorSurface,
} from './compact-markdown-editor-surface';
import { createInlineTaskCompactChipElement } from './compact-task-layout';
import {
ConfirmActionComparisonRow,
ConfirmActionComparisonTable,
ConfirmActionModal,
} from './confirm-action-modal';
import {
getCustomFieldIcon,
getCustomFieldLabel,
getCustomFieldMapping,
isProjectedCustomFieldType,
normalizeCustomFieldRawValue
} from './custom-field-surfaces';
import { showColorPicker } from './field-pickers/color-picker';
import {
closeFloatingPanelsForRoot,
positionFloatingElement,
resolveSurfaceFloatingHostOptions,
TASK_EDITOR_MOBILE_PICKER_CLOSE_EVENT,
TASK_EDITOR_MOBILE_PICKER_OPEN_EVENT,
} from './field-pickers/common';
import { showDatePicker } from './field-pickers/date-picker';
import { showDatetimePicker } from './field-pickers/datetime-picker';
import { showDependencyTaskPicker } from './field-pickers/dependency-task-picker';
import { showEstimatePicker } from './field-pickers/estimate-picker';
import { showIconPicker } from './field-pickers/icon-picker';
import { showParentTaskPicker } from './field-pickers/parent-task-picker';
import { showPriorityPicker } from './field-pickers/priority-picker';
import { showRepeatPicker } from './field-pickers/repeat-picker';
import { showStatusPicker } from './field-pickers/status-picker';
import { showSubtasksPicker } from './field-pickers/subtasks-picker';
import { cleanupOperonHoverTooltips } from './operon-hover-tooltip';
import { showPlainCheckboxPopover } from './plain-checkbox-popover';
import { getManagedTaskDataFieldPicker } from './task-data-field-picker';
import { openTaskFieldPicker } from './task-field-picker-dispatch';
import {
buildTrackerSessionEditContext,
TrackerSessionEditModal,
type TrackerSessionTaskNoteOptions,
} from './tracker-session-edit-modal';
import { formatTrackerDayHeader } from './tracker-time-labels';

/** Callback to persist editor state. Returning false/null aborts the save; a commit returns authoritative saved state. */
export interface TaskEditorSaveRequest {
	fileTaskDisplayTitleChange?: string;
 sourceSync?: TaskEditorSourceIntent;
 markdownSource?: TaskEditorMarkdownSource;
 inlineProperties?: InlinePropertyChange[];
 inlineSourceFields?: readonly OperonField[];
 fileProperties?: FileTaskPropertyChange[];
	taskLine: string;
	isNew: boolean;
	/** Distinguishes a deliberate clear from an omitted serialized field. */
	parentTaskIntent?: 'unchanged' | 'explicitly-set' | 'explicitly-cleared';
	/** Distinguishes a deliberate scheduled-date clear from an omitted field. */
	dateScheduledIntent?: 'unchanged' | 'explicitly-set' | 'explicitly-cleared';
	inlineCompletionMode: InlineRepeatCompletionMode;
	fileBody: {
		filePath: string;
		content: string;
		expectedContent?: string;
		dirty: boolean;
		format: 'yaml' | 'inline';
		targetLine: number | null;
	} | null;
}

export interface TaskEditorCanonicalState {
	/** Fresh source fields, separate from the managed index projection. */
	sourceFields?: readonly OperonField[];
 mappedProperties?: Record<string, EditorMappedProperty>;
	description: string;
	checkbox: ParsedTask['checkbox'];
	tags: string[];
	fieldValues: Record<string, string>;
}

/** Rebuilds editor fields using the same managed-field admission as the parser. */
export function buildTaskEditorOperonField(
	key: string,
	value: string,
	keyMappings: readonly KeyMapping[],
	existingField?: Pick<OperonField, 'sourceKey' | 'sourceValue' | 'sourceToken'>,
): OperonField {
	return {
		sourceKey: existingField?.sourceKey || key,
		sourceValue: existingField?.sourceValue,
		sourceToken: existingField?.sourceToken,
		key,
		value,
		rawValue: value,
		type: getManagedTaskFieldType(key, keyMappings) ?? 'text',
		isCanonical: isManagedTaskFieldCanonicalKey(key, keyMappings),
		containerRange: { from: 0, to: 0 },
		valueRange: { from: 0, to: 0 },
	};
}

export interface TaskEditorSaveCommit {
	pending?: EditorConflict[];
	partial?: boolean;
 inlineProperties?: readonly InlinePropertySnapshot[];
 fileProperties?: FileTaskPropertyChange[];
 filePropertySnapshots?: { propertyName: string; expectation: RawYamlPropertyExpectation }[];
	fileBody?: TaskEditorFileBodyContext;
	canonicalState: TaskEditorCanonicalState;
}

export type TaskEditorSaveCallbackResult = boolean | null | void | TaskEditorSaveCommit;

export type OnSaveCallback = (
	request: TaskEditorSaveRequest,
) => TaskEditorSaveCallbackResult | Promise<TaskEditorSaveCallbackResult>;

export const TASK_EDITOR_CLOSE_REQUEST_EVENT = 'operon-editor-close';

export type TaskEditorSaveFailureReason =
	| 'description-required'
	| 'terminal-conflict'
	| 'workflow-resolution-failed'
	| 'write-rejected'
	| 'write-threw'
	| 'edit-raced';

export type TaskEditorSaveOutcome =
	| {
		ok: true;
		status: 'saved' | 'no-change';
		clean: boolean;
	}
	| {
		ok: false;
		reason: TaskEditorSaveFailureReason;
	};

export interface TaskEditorCloseRequestDetail {
	mode?: 'save' | 'force-after-delete';
}

export interface TaskEditorSubtaskRequest {
 acceptFile?: (file: import('obsidian').TFile) => boolean;
	requestedKind?: 'inline';
	canCommit?: () => boolean;
	parentOperonId: string;
	parentDescription: string;
	parentFieldValues: Record<string, string>;
	parentTags: string[];
	onBeforeCreate?: () => boolean | Promise<boolean>;
	onCreated?: (createdOperonId: string) => void | Promise<void>;
}

export interface TaskEditorContentOptions {
 recovery?: { file: TFile; drafts: TaskEditorDrafts };
 openingTrace?: LightboxOpeningTrace;
 readSource?: (operonId: string) => Promise<TaskEditorSourceSnapshot>;
	onSetHideScrollbars?: (hidden: boolean) => Promise<void>;
	focusDescriptionOnMount?: boolean;
 canFocusInitialDescription?: () => boolean;
	selectDescriptionOnMount?: boolean;
	subtaskActionKind?: 'inline' | 'file';
	onRequestSubtask?: (context: TaskEditorSubtaskRequest) => void | Promise<void>;
	onRequestDelete?: (task: ParsedTask, expectedDirectChildCount: number) => void | Promise<boolean | void>;
	getDeleteDirectChildCount?: (task: ParsedTask) => number;
	onOpenSubtasksStats?: (operonId: string, anchor: HTMLElement) => (() => void) | null;
	onUpdateExistingSubtaskParent?: (childId: string, parentId: string | null) => void | Promise<void>;
	getRepeatSkipDates?: (repeatSeriesId: string) => string[];
	onUpdateRepeatSkips?: (request: TaskEditorRepeatSkipUpdateRequest) => Promise<TaskEditorRepeatSkipUpdateResult> | TaskEditorRepeatSkipUpdateResult;
	getRepeatSeriesInlineCompletionMode?: (repeatSeriesId: string) => InlineRepeatCompletionMode;
	onApplyEstimateReallocation?: (
		request: TaskEditorEstimateReallocationRequest,
	) => Promise<TaskEditorEstimateReallocationApplyResult>;
	pinnedCache?: PinnedCache;
	fileBody?: TaskEditorFileBodyContext | null;
	getProjectSerialDisplay?: (operonId: string) => ProjectSerialDisplay | null;
	onFileTaskTitleChanged?: (title: string) => Promise<FileTaskRenameSuggestion | null>;
	onRenameFileTask?: (filename: string) => Promise<void>;
}

export interface TaskEditorFileBodyContext {
	filePath: string;
	initialContent: string;
	format: 'yaml' | 'inline';
	targetLine: number | null;
	cursorOffset: number | null;
	lineNumberOffset: number;
}

export interface TaskEditorEstimateReallocationRequest {
	childOperonId: string;
	deltaSeconds: number;
	childEstimateBeforeSeconds: number;
	childEstimateAfterSeconds: number;
	appliedSeconds: number;
	uncoveredSeconds: number;
	steps: Array<{
		operonId: string;
		subtractSeconds: number;
		estimateBeforeSeconds: number;
		estimateAfterSeconds: number;
	}>;
}

export interface TaskEditorEstimateReallocationApplyResult {
	complete: boolean;
	committedSubtractSeconds: number;
}

export interface TaskEditorRepeatSkipUpdateRequest {
	operonId: string;
	repeatSeriesId: string;
	skipDates: string[];
}

export interface TaskEditorRepeatSkipUpdateResult {
	skipDates: string[];
	datetimeRepeatEnd?: string;
}

type PersistReason = 'autosave' | 'explicit-save' | 'estimate-reallocation' | 'close-save';
type TaskEditorWorkflowSyncResult =
	| { ok: true }
	| { ok: false; reason: 'terminal-conflict' | 'workflow-resolution-failed' };

const TASK_EDITOR_DAY_PICKER_DATE_KEYS = new Set<string>([
	'dateStarted',
	'dateScheduled',
	'dateDue',
	'dateCompleted',
	'dateCancelled',
]);

type EditorProgressSectionState = {
	hasSubtasks: boolean;
	done: number;
	total: number;
	progressPct: number;
	hasPlainCheckboxes: boolean;
	checkboxDone: number;
	checkboxTotal: number;
	checkboxProgressPct: number;
	ownDuration: number;
	subtaskDuration: number;
	trackedSubtaskCount: number;
	totalDuration: number;
	ownEstimate: number;
	subtaskEstimate: number;
	estimatedSubtaskCount: number;
	totalEstimate: number;
	hasAnyTimeData: boolean;
};

interface TaskEditorSemanticSnapshot {
	description: string;
	checkbox: 'open' | 'done' | 'cancelled';
	tags: string[];
	fieldValues: Record<string, string>;
	inlineCompletionMode: InlineRepeatCompletionMode;
}

function hasMatchingRecordEntry(
	left: Record<string, string>,
	right: Record<string, string>,
	key: string,
): boolean {
	const leftHasKey = left[key] !== undefined;
	const rightHasKey = right[key] !== undefined;
	return leftHasKey === rightHasKey && (!leftHasKey || left[key] === right[key]);
}

function mergeCanonicalFieldValuesIntoDraft(
	current: Record<string, string>,
	submitted: Record<string, string>,
	canonical: Record<string, string>,
): Record<string, string> {
	const merged = { ...current };
	const committedKeys = new Set([...Object.keys(submitted), ...Object.keys(canonical)]);
	for (const key of committedKeys) {
		if (!hasMatchingRecordEntry(current, submitted, key)) continue;
		if (Object.prototype.hasOwnProperty.call(canonical, key)) {
			merged[key] = canonical[key];
		} else {
			delete merged[key];
		}
	}
	return merged;
}

function isTaskEditorSaveCommit(value: TaskEditorSaveCallbackResult): value is TaskEditorSaveCommit {
	if (!value || typeof value !== 'object') return false;
	const state = value.canonicalState;
	return !!state
		&& typeof state === 'object'
		&& typeof state.description === 'string'
		&& (state.checkbox === 'open' || state.checkbox === 'done' || state.checkbox === 'cancelled')
		&& Array.isArray(state.tags)
		&& state.tags.every(tag => typeof tag === 'string')
		&& !!state.fieldValues
		&& typeof state.fieldValues === 'object'
		&& !Array.isArray(state.fieldValues)
		&& Object.values(state.fieldValues).every(fieldValue => typeof fieldValue === 'string');
}

export class TaskEditorContent extends EditorPropertyFields {
 protected prepareRepeatIdentityPatch(patch: Record<string, string | string[]>): void {
  if (typeof patch.repeat === 'string' && parseRepeatRule(patch.repeat) && !this.fieldValues['repeatSeriesId']) {
   patch.repeatSeriesId = generateRepeatSeriesId();
  }
 }
 protected ensureRepeatSeriesIdentity(): void {
  if (parseRepeatRule(this.fieldValues['repeat']) && !this.fieldValues['repeatSeriesId']) {
   this.fieldValues['repeatSeriesId'] = generateRepeatSeriesId();
  }
 }

 private readonly openingTrace?: LightboxOpeningTrace;

	protected app: App;
	protected indexer: OperonIndexer;

	protected settings: OperonSettings;
	private onSave: OnSaveCallback;
	private timeTracker: TimeTracker;

	/** The task being edited (null for new task) */
	existingTask: ParsedTask | null;
	private isNewTask: boolean;

	/** Draft field values */
	private description = '';
	private persistedDescription = '';
	private readonly onFileTaskTitleChanged?: TaskEditorContentOptions['onFileTaskTitleChanged'];
	private readonly onRenameFileTask?: TaskEditorContentOptions['onRenameFileTask'];
	private fileTaskNameRow: Setting | null = null;
	private fileRowLabel: HTMLElement | null = null;
	private fileRowFile: TFile | null = null;
	private fileTaskRenameVisible = false;
	private fileTaskTitleRevision = 0;
	protected checkbox: 'open' | 'done' | 'cancelled' = 'open';
	private persistedCheckbox: 'open' | 'done' | 'cancelled' = 'open';
	fieldValues: Record<string, string> = {};
	protected persistedFieldValues: Record<string, string> = {};
	protected inlineCompletionMode: InlineRepeatCompletionMode = DEFAULT_INLINE_REPEAT_COMPLETION_MODE;
	private persistedInlineCompletionMode: InlineRepeatCompletionMode = DEFAULT_INLINE_REPEAT_COMPLETION_MODE;
	private estimateReallocationBaseSeconds = 0;
	protected tags: string[] = [];
	private persistedTags: string[] = [];

	/** Auto-save debounce */
	private saveTimer: WindowTimeoutHandle | null = null;
	private autoSaveSuspended = false;
	private quickFinishInProgress = false;
	private refreshQuickFinishControl: (() => void) | null = null;
	protected disposed = false;
	private destroyCloseSaveInFlight = false;
	private deleteInProgress = false;
	private hasBeenEdited = false;
	private focusDescriptionOnMount = true;
 private canFocusInitialDescription?: () => boolean;
	private subtaskActionKind: 'inline' | 'file' = 'inline';
	private onRequestSubtask: ((context: TaskEditorSubtaskRequest) => void | Promise<void>) | null = null;
	private onRequestDelete: ((task: ParsedTask, expectedDirectChildCount: number) => void | Promise<boolean | void>) | null = null;
	private getDeleteDirectChildCount: ((task: ParsedTask) => number) | null = null;
	private refreshStatsCounters: (() => void) | null = null;
	private closeStatsSubtasks: (() => void) | null = null;
	private onOpenSubtasksStats: TaskEditorContentOptions['onOpenSubtasksStats'] = undefined;
	private onUpdateExistingSubtaskParent: ((childId: string, parentId: string | null) => void | Promise<void>) | null = null;
	protected getRepeatSkipDates: ((repeatSeriesId: string) => string[]) | null = null;
	protected onUpdateRepeatSkips: ((request: TaskEditorRepeatSkipUpdateRequest) => Promise<TaskEditorRepeatSkipUpdateResult> | TaskEditorRepeatSkipUpdateResult) | null = null;
	protected onApplyEstimateReallocation: ((
		request: TaskEditorEstimateReallocationRequest,
	) => Promise<TaskEditorEstimateReallocationApplyResult>) | null = null;
	private pinnedCache: PinnedCache | null = null;
	private getProjectSerialDisplay: ((operonId: string) => ProjectSerialDisplay | null) | null = null;
	protected taskOperonId: string | null = null;
	protected readSource: TaskEditorContentOptions['readSource'];
	private sourceRefreshGeneration = 0;
	private sourceComposing = false;
	private readonly sourceCompositionStart = (): void => { this.sourceComposing = true; };
	protected readonly sourceCompositionEnd = (): void => {
		this.sourceComposing = false;
		this.sourceInteractionEnd();
	};
	private readonly sourceInteractionEnd = (): void => {
		queueMicrotask(() => { if (this.readSource) void this.refreshTaskSource(); });
	};
	private pinnedCacheUnsubscribe: (() => void) | null = null;
	private trackerUnsubscribe: (() => void) | null = null;
	private indexUpdatesUnsubscribe: (() => void) | null = null;
	private refreshCorePinControl: (() => void) | null = null;
	private onSetHideScrollbars: TaskEditorContentOptions['onSetHideScrollbars'];
	private scrollbarsSavePending = false;
	private scrollbarsObserver: MutationObserver | null = null;
	private bodyDropdowns: HTMLElement[] = [];
	private refreshCoreTrackerControl: (() => void) | null = null;
	private refreshTrackingSessionsSection: (() => void) | null = null;
	protected refreshEstimateReallocationControl: (() => void) | null = null;
	private schedulingDraftRefreshers = new Set<() => void>();
	private workflowExpanded = false;
	private workflowActionsEl: HTMLElement | null = null;
	protected workflowRowsEl: HTMLElement | null = null;
	protected desktopPropertyRows: Map<string, { row: HTMLElement; value: HTMLElement; core: boolean; signature: string }> = new Map();
	private desktopSubtasksExpanded = false;
	private desktopSessionsExpanded = false;
 private draftPropertiesCleanup?: () => void;
 protected fileProperties: Map<string, EditorFileProperty> = new Map();
 private editorPropertySamples: Readonly<Record<string, string>> | undefined;
 protected filePropertyRows: Map<string, { row: HTMLElement; value: HTMLElement; action: HTMLButtonElement }> = new Map();
 private filePropertyRoot: HTMLElement | null = null;
 private desktopLayout: TaskEditorLayout | null = null;
 private desktopPropertyGroups = new Map<TaskEditorSectionId, { group: HTMLElement; actions: HTMLElement }>();
 protected additionalPropertyAdd: HTMLButtonElement | null = null;
 private additionalPropertyKeys: readonly string[] = [];
 private filePropertyGeneration = 0;
 protected filePropertyUnavailable: boolean = false;
 private filePropertyCleanup: (() => void) | null = null;
 protected closeFilePropertyPicker: (() => void) | null = null;
 private closeFilePropertyAddPicker: (() => void) | null = null;
 protected filePropertyPickerName: string | null = null;
 protected filePropertyPickerValue: string | null = null;
 protected propertyInteractionEpoch = 0;
 private submittedFileProperties = new Set<string>();
	private desktopSubtaskLayoutCleanup: (() => void) | null = null;
	private desktopSubtaskToggleNeedsFocus = false;
	protected workflowActionButtons = new Map<string, HTMLButtonElement>();
	protected workflowActionPickerClose: (() => void) | null = null;
	private workflowDraftSubtaskParentId: string | null = null;
	private workflowDraftSubtaskIds: string[] | null = null;
	private persistInFlight: Promise<TaskEditorSaveOutcome> | null = null;
	private editVersion = 0;
	private selectDescriptionOnMount = false;
	private descriptionInputEl: HTMLTextAreaElement | null = null;
	private noteInputEl: HTMLTextAreaElement | null = null;
	private descriptionCompactEditor: CompactMarkdownEditorSurface | null = null;
	protected noteCompactEditor: CompactMarkdownEditorSurface | null = null;
	protected descriptionCompactHostEl: HTMLElement | null = null;
	private compactTextResizeObserver: ResizeObserver | null = null;
	protected noteCompactHostEl: HTMLElement | null = null;
	private initialDescriptionFocusTimers: WindowTimeoutHandle[] = [];
	protected rootEl: HTMLElement | null = null;
	private initialSourceRefresh: Promise<void> = Promise.resolve();
	private initialFileProperties: Promise<void> = Promise.resolve();
	private cleanupInteractionState: (() => void) | null = null;
	protected shellEl: HTMLElement | null = null;
	protected mainPanelEl: HTMLElement | null = null;
	private mobileNoteWrapEl: HTMLElement | null = null;
	private mobileNoteOpen = false;
	readonly isPhone = Platform.isPhone;
	readonly isTablet = Platform.isTablet;
	readonly usesTouchDesktopLayout: boolean;
	readonly usesMobileLayout: boolean;
	private mobilePickerOpenDepth = 0;
	private mobileCoreToolbarEl: HTMLElement | null = null;
	private mobileCoreToolsEl: HTMLElement | null = null;
	private mobileCoreOverflowFrame: number | null = null;
 private mobileCoreFrameWindow: Window | null = null;
 private mobilePickerFrameWindow: Window | null = null;
 private layoutWindow: Window | null = null;
 private stopLayoutMigration: (() => void) | null = null;
	private mobilePickerCloseFrame: number | null = null;
	private mobileCoreButtonRefreshers = new Set<() => void>();
	protected fileBodyContext: TaskEditorFileBodyContext | null = null;
	// Source snapshots support checkbox refresh and save acknowledgements; no body editor writes them.
	private fileBodyDraft = '';
	private persistedFileBodyDraft = '';
	private readonly checkboxSaveListenerController = new AbortController();
	private checkboxBodyRevision = 0;
	private sourceContextWide: boolean | null = null;
	private sourceContextResizeWindow: Window | null = null;
	private sourceContextResizeObserver: ResizeObserver | null = null;
	private sourceContextResizeHandler: (() => void) | null = null;
	private readonly mobileCoreScrollHandler = () => this.scheduleMobileCoreToolbarOverflowState();
	private readonly mobileResizeHandler = () => {
		if (this.mobilePickerOpenDepth > 0) return;
		this.autoSizeMobileTextareas();
		this.scheduleMobileCoreToolbarOverflowState();
	};
	private readonly mobilePickerOpenHandler = () => {
		this.mobilePickerOpenDepth += 1;
		this.clearMobilePickerCloseFrame();
		this.clearInitialDescriptionFocusTimers();
	};
	private readonly mobilePickerCloseHandler = () => {
		this.mobilePickerOpenDepth = Math.max(0, this.mobilePickerOpenDepth - 1);
		if (this.mobilePickerOpenDepth > 0) return;
		this.clearMobilePickerCloseFrame();
		this.mobilePickerFrameWindow = getOwnerWindow(this.rootEl);
		this.mobilePickerCloseFrame = this.mobilePickerFrameWindow.requestAnimationFrame(() => {
			this.mobilePickerCloseFrame = null;
			if (this.mobilePickerOpenDepth > 0) return;
			this.autoSizeMobileTextareas();
			this.scheduleMobileCoreToolbarOverflowState();
			this.scheduleMobileDescriptionRefocus();
		});
	};

	constructor(
		app: App,
		indexer: OperonIndexer,
		settings: OperonSettings,
		existingTask: ParsedTask | null,
		onSave: OnSaveCallback,
		timeTracker: TimeTracker,
		options: TaskEditorContentOptions = {},
	) {
		super();
		this.app = app;
		this.indexer = indexer;
		this.settings = settings;
		this.usesMobileLayout = this.isPhone && settings.taskEditorUseMobileLayout === true;
		this.usesTouchDesktopLayout = !this.usesMobileLayout && (this.isPhone || this.isTablet);
		this.existingTask = existingTask;
		this.isNewTask = !existingTask;
		this.openingTrace = options.openingTrace;
		this.readSource = existingTask ? options.readSource : undefined;
		this.recovery = this.readSource ? options.recovery : undefined;
		this.onSave = onSave;
		this.timeTracker = timeTracker;
		this.focusDescriptionOnMount = options.focusDescriptionOnMount ?? true;
  this.canFocusInitialDescription = options.canFocusInitialDescription;
		this.selectDescriptionOnMount = options.selectDescriptionOnMount ?? this.isNewTask;
		this.subtaskActionKind = options.subtaskActionKind ?? 'inline';
		this.onRequestSubtask = options.onRequestSubtask ?? null;
		this.onRequestDelete = options.onRequestDelete ?? null;
		this.getDeleteDirectChildCount = options.getDeleteDirectChildCount ?? null;
		this.onOpenSubtasksStats = options.onOpenSubtasksStats;
		this.onSetHideScrollbars = options.onSetHideScrollbars;
		this.onUpdateExistingSubtaskParent = options.onUpdateExistingSubtaskParent ?? null;
		this.getRepeatSkipDates = options.getRepeatSkipDates ?? null;
		this.onUpdateRepeatSkips = options.onUpdateRepeatSkips ?? null;
		this.onApplyEstimateReallocation = options.onApplyEstimateReallocation ?? null;
		this.pinnedCache = options.pinnedCache ?? null;
		this.getProjectSerialDisplay = options.getProjectSerialDisplay ?? null;
		this.fileBodyContext = options.fileBody ?? null;
		this.fileBodyDraft = options.fileBody?.initialContent ?? '';
		this.persistedFileBodyDraft = this.fileBodyDraft;
		this.taskOperonId = existingTask?.operonId ?? null;
		this.onFileTaskTitleChanged = options.onFileTaskTitleChanged;
		this.onRenameFileTask = options.onRenameFileTask;

		// Load existing values
		if (existingTask) {
			this.description = existingTask.description;
			this.persistedDescription = existingTask.description;
			this.checkbox = existingTask.checkbox;
			this.persistedCheckbox = existingTask.checkbox;
			this.tags = [...existingTask.tags];
			this.persistedTags = [...existingTask.tags];
			for (const f of existingTask.fields) {
				if (f.key === 'pinned') continue;
				this.fieldValues[f.key] = f.value;
				this.persistedFieldValues[f.key] = f.value;
			}
			this.estimateReallocationBaseSeconds = Math.max(0, parseInt(this.persistedFieldValues['estimate'] ?? '0', 10) || 0);
		} else if (settings.defaultPriority) {
			// Pre-populate priority for new tasks
			this.fieldValues['priority'] = settings.defaultPriority;
		}

		const repeatSeriesId = (this.fieldValues['repeatSeriesId'] ?? '').trim();
		this.inlineCompletionMode = normalizeInlineCompletionMode(
			repeatSeriesId ? options.getRepeatSeriesInlineCompletionMode?.(repeatSeriesId) : null,
		);
		this.persistedInlineCompletionMode = this.inlineCompletionMode;
	}

	private hasFileBodyContext(): boolean {
		return this.fileBodyContext != null;
	}

	private isWideSourceContextViewport(): boolean {
		return isWideEditorSourceViewport(this.rootEl);
	}

	private registerSourceContextViewportListener(): void {
		if (this.isPhone) return;
		if (!this.hasFileBodyContext()) return;
		this.unregisterSourceContextViewportListener();
		const modal = this.rootEl?.closest<HTMLElement>('.operon-task-editor-modal');
		this.sourceContextResizeWindow = this.rootEl?.ownerDocument.defaultView ?? getActiveWindow();
		this.sourceContextResizeHandler = () => {
			const wide = this.isWideSourceContextViewport();
			this.sourceContextWide = wide;
			this.updateSourceContextLayout();
		};
		this.sourceContextResizeWindow.addEventListener('resize', this.sourceContextResizeHandler);
		const Resize = (this.sourceContextResizeWindow as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
		if (modal?.parentElement && typeof Resize !== 'undefined') {
			this.sourceContextResizeObserver = new Resize(this.sourceContextResizeHandler);
			this.sourceContextResizeObserver.observe(modal.parentElement);
		}
		this.sourceContextResizeHandler();
	}

	private unregisterSourceContextViewportListener(): void {
		if (this.sourceContextResizeHandler) this.sourceContextResizeWindow?.removeEventListener('resize', this.sourceContextResizeHandler);
		this.sourceContextResizeObserver?.disconnect();
		this.sourceContextResizeObserver = null;
		this.sourceContextResizeWindow = null;
		this.sourceContextResizeHandler = null;
	}

	private updateSourceContextLayout(): void {
		if (this.isPhone || !this.shellEl) return;
		const isWide = this.sourceContextWide ?? this.isWideSourceContextViewport();
		const modal = this.rootEl?.closest('.operon-task-editor-modal');
		this.shellEl.classList.toggle('has-source-context', this.hasFileBodyContext());
		modal?.classList.toggle('operon-task-editor-modal-source-wide', isWide);
		modal?.classList.toggle('operon-task-editor-modal-has-source-context', this.hasFileBodyContext());
	}

	private getFrontmatterLineCountFromContent(content: string): number {
		const { frontmatter } = splitFrontmatterDocument(content);
		if (frontmatter == null) return 0;
		return frontmatter.split(/\r?\n/).length + 2;
	}

	private getBodyCursorOffset(body: string, targetLine: number | null): number {
		if (targetLine == null || targetLine <= 0) return 0;
		const lines = body.split('\n');
		const safeLine = Math.min(targetLine, Math.max(lines.length - 1, 0));
		let cursorOffset = 0;
		for (let index = 0; index < safeLine; index += 1) {
			cursorOffset += (lines[index] ?? '').length + 1;
		}
		return cursorOffset;
	}

	private async refreshFileBodyDraftFromSource(): Promise<void> {
		if (!this.fileBodyContext) return;
		const file = this.app.vault.getAbstractFileByPath(this.fileBodyContext.filePath);
		if (!(file instanceof TFile)) return;

		const content = await this.app.vault.cachedRead(file);
		const { body } = splitFrontmatterDocument(content);
		const lineNumberOffset = this.getFrontmatterLineCountFromContent(content);

		this.fileBodyDraft = body;
		this.persistedFileBodyDraft = body;
		this.fileBodyContext.lineNumberOffset = lineNumberOffset;

		if (this.fileBodyContext.format === 'inline') {
			const indexed = this.getCurrentIndexedTask();
			if (indexed?.primary.filePath === this.fileBodyContext.filePath) {
				const targetLine = Math.max(0, indexed.primary.lineNumber - lineNumberOffset);
				this.fileBodyContext.targetLine = targetLine;
				this.fileBodyContext.cursorOffset = this.getBodyCursorOffset(body, targetLine);
			}
		}
	}

	private clearInitialDescriptionFocusTimers(): void {
		for (const timer of this.initialDescriptionFocusTimers) {
			clearWindowTimeout(timer);
		}
		this.initialDescriptionFocusTimers = [];
	}

	private focusDescriptionField(selectAll = this.selectDescriptionOnMount): boolean {
		if (this.isPhone && this.mobilePickerOpenDepth > 0) return false;
		if (this.descriptionCompactEditor) {
			if (selectAll) {
				this.descriptionCompactEditor.selectAll();
			} else {
				this.descriptionCompactEditor.focusEnd();
			}
			return true;
		}
		const input = this.descriptionInputEl;
		const root = this.rootEl;
		if (!input || !root) return false;
		if (!input.isConnected || !root.isConnected) return false;
		if (this.isPhone && root.ownerDocument.querySelector('.operon-task-editor-mobile-picker-surface')) return false;

		input.focus();
		if (input.ownerDocument.activeElement !== input) return false;
		if (selectAll) {
			input.select();
			return true;
		}

		const end = input.value.length;
		input.setSelectionRange(end, end);
		return true;
	}

	private scheduleMobileDescriptionRefocus(): void {
		if (!this.usesMobileLayout) return;
		const ownerWindow = getActiveWindow();
		ownerWindow.requestAnimationFrame(() => {
			const root = this.rootEl;
			if (!root?.isConnected) return;
			if (root.ownerDocument.querySelector('.operon-task-editor-mobile-picker-surface')) return;
			this.focusDescriptionField();
		});
	}

	public applyInitialDescriptionFocus(canFocus = this.canFocusInitialDescription): void {
		if (!(this.isNewTask || this.focusDescriptionOnMount)) return;
		this.clearInitialDescriptionFocusTimers();
  if (canFocus?.() === false) return;
		for (const delay of [0, 80, 180, 320, 520, 820]) {
			const timer = setWindowTimeout(() => {
				const timerIndex = this.initialDescriptionFocusTimers.indexOf(timer);
				if (timerIndex !== -1) this.initialDescriptionFocusTimers.splice(timerIndex, 1);
				if (canFocus?.() === false) { this.clearInitialDescriptionFocusTimers(); return; }
				if (this.focusDescriptionField()) this.clearInitialDescriptionFocusTimers();
			}, delay);
			this.initialDescriptionFocusTimers.push(timer);
		}
	}

	public focusDescription(selectAll = this.selectDescriptionOnMount): void {
		this.focusDescriptionField(selectAll);
	}

	protected getCompactTextSourcePath(): string {
		return this.fileBodyContext?.filePath?.trim()
			|| this.existingTask?.filePath?.trim()
			|| '';
	}

	private destroyCompactTextEditors(): void {
		this.compactTextResizeObserver?.disconnect();
		this.compactTextResizeObserver = null;
		this.descriptionCompactEditor?.destroy();
		this.noteCompactEditor?.destroy();
		this.descriptionCompactEditor = null;
		this.noteCompactEditor = null;
		this.descriptionCompactHostEl = null;
		this.noteCompactHostEl = null;
	}

	protected autoSizeCompactTextarea(textarea: HTMLTextAreaElement): void {
		const owner = textarea.ownerDocument.defaultView;
		if (!owner) return;
		const style = owner.getComputedStyle(textarea);
		const borders = (Number.parseFloat(style.borderTopWidth) || 0)
			+ (Number.parseFloat(style.borderBottomWidth) || 0);
		textarea.setCssProps({ height: '0px' });
		textarea.style.height = `${Math.ceil(textarea.scrollHeight + borders)}px`;
	}

	private observeCompactTextEditorWidths(): void {
		this.compactTextResizeObserver?.disconnect();
		const owner = this.descriptionCompactHostEl?.ownerDocument.defaultView;
		const Observer = (owner as (Window & { ResizeObserver?: typeof ResizeObserver }) | null)?.ResizeObserver;
		if (!Observer) return;
		const widths = new WeakMap<Element, number>();
		this.compactTextResizeObserver = new Observer(entries => {
			if (this.disposed) return;
			let changed = false;
			for (const entry of entries) {
				if (widths.get(entry.target) === entry.contentRect.width) continue;
				widths.set(entry.target, entry.contentRect.width);
				changed = true;
			}
			if (changed) this.refreshCompactTextEditorLayouts();
		});
		for (const host of [this.descriptionCompactHostEl, this.noteCompactHostEl]) {
			if (host) this.compactTextResizeObserver.observe(host);
		}
	}

	private refreshCompactTextEditorLayouts(): void {
		this.descriptionCompactEditor?.refreshLayout();
		this.noteCompactEditor?.refreshLayout();
		getActiveWindow().requestAnimationFrame(() => {
			if (this.disposed) return;
			this.descriptionCompactEditor?.refreshLayout();
			this.noteCompactEditor?.refreshLayout();
		});
	}

	protected async persistExplicitEditorChanges(): Promise<void> {
		await this.persistEditorState('explicit-save');
	}

	private openFileBodySource(): void {
		const filePath = this.fileBodyContext?.filePath?.trim();
		if (!filePath) return;
		const file = this.app.vault.getAbstractFileByPath(filePath);
		if (file instanceof TFile) {
			void this.app.workspace.getLeaf(false).openFile(file);
			this.requestEditorClose('save');
			return;
		}
		runAsyncAction('task editor source open failed', () => this.app.workspace.openLinkText(filePath, '', false));
		this.requestEditorClose('save');
	}

	private requestEditorClose(mode: TaskEditorCloseRequestDetail['mode'] = 'save'): void {
		this.rootEl?.dispatchEvent(new CustomEvent<TaskEditorCloseRequestDetail>(TASK_EDITOR_CLOSE_REQUEST_EVENT, {
			bubbles: true,
			detail: { mode },
		}));
	}

	private async copyCurrentTaskCardEmbed(anchor: HTMLElement): Promise<void> {
		const operonId = this.getCurrentOperonId();
		if (!operonId || !isValidOperonId(operonId) || this.indexer.hasDuplicateOperonIdConflict(operonId) || !this.indexer.getTask(operonId)) {
			new Notice(t('notifications', 'taskCardCopyUnavailable'));
			return;
		}
		try {
			const options = normalizeTaskCardSettings(this.settings);
			// Code keys and comments deliberately stay English in every UI language.
			const code = [
				'```operon', 'view: card', `taskId: ${operonId}`, `width: ${options.taskCardWidth}`,
				`align: ${options.taskCardAlign}     # left, center, right`,
				`wrap: ${options.taskCardWrap}     # true, false; false with center`,
				`image: ${options.taskCardImageSource !== 'none'}     # true, false`,
				`chips: ${options.taskCardShowChips}     # true, false`,
				`progress: ${options.taskCardShowTaskProgress || options.taskCardShowCheckboxProgress}  # true, false`,
				'```',
			].join('\n');
			await getOwnerWindow(anchor).navigator.clipboard.writeText(code);
			new Notice(t('notifications', 'taskCardEmbedCopied'));
		} catch {
			new Notice(t('notifications', 'clipboardWriteFailed'));
		}
	}

	private async copyCurrentTaskWikilink(anchor: HTMLElement): Promise<void> {
		const task = this.getCurrentIndexedTask();
		if (!task) return;
		const file = this.app.vault.getAbstractFileByPath(task.primary.filePath);
		if (!(file instanceof TFile)) return;
		const link = buildTaskWikilinkOverlayLink(task, file.basename, target => target
			.replace(/%/gu, '%25').replace(/\[/gu, '%5B').replace(/\]/gu, '%5D')
			.replace(/#/gu, '%23').replace(/\^/gu, '%5E'));
		if (!link) return;
		try {
			await getOwnerWindow(anchor).navigator.clipboard.writeText(link);
			new Notice(t('notifications', 'linkCopied'));
		} catch {
			new Notice(t('notifications', 'clipboardWriteFailed'));
		}
	}

	private async copyCurrentOperonId(): Promise<void> {
		const operonId = this.getCurrentOperonId();
		if (!operonId) return;
		try {
			await navigator.clipboard.writeText(operonId);
			new Notice(t('notifications', 'operonIdCopied'));
		} catch (error) {
			console.error('Operon: Clipboard write failed', error);
			new Notice(t('notifications', 'clipboardWriteFailed'));
		}
	}

	private desktopSectionLabel(id: TaskEditorSectionId): string {
		return editorSectionLabel(this.desktopLayout?.sections ?? this.settings.taskEditorSections, id);
	}

	private renderTaskEditorBody(container: HTMLElement): void {
		const progressState = this.getProgressSectionState();
		createEditorTitle(container, this.isNewTask ? t('modals', 'newTask') : t('modals', 'editTask'));
		this.desktopLayout = resolveTaskEditorLayout(this.settings.taskEditorSections, this.settings.keyMappings);
		const { root, host } = createEditorSectionHosts(container, this.desktopLayout.sections);
		this.workflowRowsEl = root;
		// Initialize dependent controls after creating their hosts in display and tab order.
		for (const id of ['description', 'notes'] as const) {
			host(id).addClass('operon-task-editor-primary-fields');
			this.renderDescriptionNoteSection(host(id), id);
		}
		this.observeCompactTextEditorWidths();
		host('stats').addClass('operon-task-editor-primary-fields');
		this.renderTimeSummarySection(host('stats'), progressState);
		this.renderDesktopPropertyGroups(host, this.desktopLayout);
		this.renderDetailsSection(host('sessions'));

		// Actions bar
		this.renderActions(container);
	}

	private renderProjectSerialControl(container: HTMLElement): void {
		const operonId = this.taskOperonId?.trim();
		if (!operonId) return;
		const display = this.getProjectSerialDisplay?.(operonId) ?? null;
		if (!display) return;
		const serial = container.createSpan('operon-task-editor-workflow-action-button operon-editor-project-serial');
		const icon = serial.createSpan({ attr: { 'aria-hidden': 'true' } });
		setIcon(icon, getConfiguredKeyMappingIcon('operonId', this.settings.keyMappings) || 'fingerprint');
		serial.createSpan({ cls: 'operon-editor-project-serial-label', text: display.label });
		this.bindTaskEditorTooltip(serial, display.label);
	}

	private renderMobileTaskEditorBody(container: HTMLElement): void {
		const body = container.createDiv('operon-task-editor-mobile-body');
		const primary = body.createDiv('operon-task-editor-mobile-primary');
		this.renderMobileDescription(primary);
		this.renderMobileNote(primary);
		this.renderMobileCoreToolbar(body);

		const workflow = body.createDiv('operon-task-editor-mobile-workflow');
		this.renderWorkflowSurface(workflow);
	}

	private renderMobileDescription(container: HTMLElement): void {
		const textarea = container.createEl('textarea', {
			cls: 'operon-editor-description-textarea operon-task-editor-mobile-description',
			attr: {
				placeholder: t('taskEditor', 'descriptionPlaceholder'),
				rows: '1',
			},
		});
		setAccessibleLabelWithoutTooltip(textarea, t('taskEditor', 'description'));
		textarea.value = this.editableName;
		this.descriptionInputEl = textarea;
		const resize = () => this.autoSizeMobileTextarea(textarea, 44);
		resize();
		textarea.addEventListener('input', () => {
			this.setEditableName(textarea.value);
			resize();
			this.markEdited();
			this.refreshCoreTrackerControl?.();
			this.refreshTrackingSessionsSection?.();
			this.refreshMobileCoreButtons();
		});
		this.renderFileTaskNameControls(container);
	}

	private renderMobileNote(container: HTMLElement): void {
		const wrap = container.createDiv('operon-task-editor-mobile-note-wrap');
		this.mobileNoteWrapEl = wrap;
		const textarea = wrap.createEl('textarea', {
			cls: 'operon-editor-note-textarea operon-task-editor-mobile-note',
			attr: {
				placeholder: t('taskEditor', 'notesPlaceholder'),
				rows: '1',
			},
		});
		setAccessibleLabelWithoutTooltip(textarea, t('taskEditor', 'notes'));
		textarea.value = this.fieldValues['note'] ?? '';
		this.noteInputEl = textarea;
		const resize = () => this.autoSizeMobileTextarea(textarea, 44);
		const applyInput = () => {
			const normalized = projectCompactTaskTextForEditing(textarea.value, 'task-note');
			if (normalized !== textarea.value) {
				textarea.value = normalized;
			}
			if (normalized.trim()) {
				this.fieldValues['note'] = normalized;
			} else {
				delete this.fieldValues['note'];
			}
			resize();
			this.markEdited();
			this.refreshMobileCoreButtons();
		};
		resize();
		textarea.addEventListener('input', applyInput);
		textarea.addEventListener('keydown', event => {
			const legacyKeyCode = (event as unknown as { keyCode?: number }).keyCode;
			if (event.isComposing || legacyKeyCode === 229) return;
			if (event.key !== 'Enter' || event.shiftKey) return;
			event.preventDefault();
			const start = textarea.selectionStart ?? textarea.value.length;
			const end = textarea.selectionEnd ?? start;
			const projected = projectCompactTaskTextSingleLineBreakInsertion(
				textarea.value,
				start,
				end,
			);
			textarea.value = projected.displayValue;
			textarea.setSelectionRange(projected.selectionOffset, projected.selectionOffset);
			applyInput();
		});
		this.updateMobileNoteVisibility();
	}

	private renderMobileCoreToolbar(container: HTMLElement): void {
		const toolbar = container.createDiv('operon-task-editor-mobile-core-toolbar');
		const tools = toolbar.createDiv('operon-task-editor-mobile-core-tools');
		this.mobileCoreToolbarEl = toolbar;
		this.mobileCoreToolsEl = tools;
		tools.addEventListener('scroll', this.mobileCoreScrollHandler, { passive: true });

		let checkboxButtonRendered = false;
		const renderCheckboxButton = () => {
			if (checkboxButtonRendered) return;
			checkboxButtonRendered = true;
			this.renderMobileCheckboxPopoverButton(tools);
		};

		for (const item of this.settings.taskEditorMobileCoreTools) {
			const renderAfterItem = item.key === 'play';
			if (!item.visible) {
				if (renderAfterItem) renderCheckboxButton();
				continue;
			}
			const customMapping = getCustomFieldMapping(this.settings.keyMappings, item.key);
			if (customMapping && isProjectedCustomFieldType(customMapping)) {
				this.renderMobileCustomFieldButton(tools, customMapping);
				if (renderAfterItem) renderCheckboxButton();
				continue;
			}
			this.renderMobileCoreTool(tools, item.key);
			if (renderAfterItem) renderCheckboxButton();
		}
		renderCheckboxButton();
	}

	private renderMobileCoreTool(container: HTMLElement, key: string): void {
		switch (key) {
			case 'goToSource':
				if (this.hasFileBodyContext()) this.renderMobileGoToSourceButton(container);
				break;
			case 'play':
				this.renderMobileTrackerButton(container);
				break;
			case 'note':
				this.renderMobileNoteButton(container);
				break;
			case 'taskIcon':
				this.renderMobileIconButton(container);
				break;
			case 'taskColor':
				this.renderMobileColorButton(container);
				break;
			case 'priority':
				this.renderMobilePriorityButton(container);
				break;
			case 'status':
				this.renderMobileStatusButton(container);
				break;
			case 'blocking':
				this.renderMobileDependencyButton(container, 'blocking');
				break;
			case 'blockedBy':
				this.renderMobileDependencyButton(container, 'blockedBy');
				break;
			case 'dateStarted':
				this.renderMobileDateButton(container, 'dateStarted', t('taskEditor', 'started'), t('taskEditor', 'startDatePlaceholder'));
				break;
			case 'dateScheduled':
				this.renderMobileDateButton(container, 'dateScheduled', t('taskEditor', 'scheduled'), t('taskEditor', 'scheduledDatePlaceholder'));
				break;
			case 'dateDue':
				this.renderMobileDateButton(container, 'dateDue', t('taskEditor', 'dueDate'), t('taskEditor', 'dueDatePlaceholder'));
				break;
			case 'datetimeStart':
				this.renderMobileDatetimeButton(container, 'datetimeStart', t('taskEditor', 'datetimeStart'));
				break;
			case 'estimate':
				this.renderMobileEstimateButton(container);
				break;
			case 'datetimeEnd':
				this.renderMobileDatetimeButton(container, 'datetimeEnd', t('taskEditor', 'datetimeEnd'));
				break;
			case 'repeat':
				this.renderMobileRepeatButton(container);
				break;
			case 'dateCompleted':
				this.renderMobileDateButton(container, 'dateCompleted', t('taskEditor', 'finished'), t('taskEditor', 'finishedDatePlaceholder'));
				break;
			case 'dateCancelled':
				this.renderMobileDateButton(container, 'dateCancelled', t('taskEditor', 'cancelled'), t('taskEditor', 'cancelledDatePlaceholder'));
				break;
			case 'remove':
				this.renderMobileRemoveButton(container);
				break;
		}
	}

	private renderMobileGoToSourceButton(container: HTMLElement): void {
		const label = t('taskEditor', 'goToSource');
		const button = this.createMobileCoreButton(container, label, 'goToSource', () => this.openFileBodySource());
		this.setMobileCoreButtonIcon(button, 'external-link');
	}

	private renderMobileTrackerButton(container: HTMLElement): void {
		const button = this.createMobileCoreButton(container, t('taskEditor', 'trackerStartButton'), 'play', () => {
			runAsyncAction('task editor tracker toggle failed', async () => {
				const currentId = this.getCurrentOperonId();
				if (currentId && this.timeTracker.isTimerRunning(currentId)) {
					await this.timeTracker.stop('manual');
					this.syncTrackingFieldsFromIndex();
					this.refreshMobileCoreButtons();
					return;
				}

				const operonId = await this.ensureTaskReadyForTracking();
				if (!operonId) return;
				const started = await this.timeTracker.start(operonId, 'editor');
				if (!started) return;
				this.syncWorkflowFieldsFromIndex();
				this.syncTrackingFieldsFromIndex();
				this.refreshMobileCoreButtons();
			});
		});

		const refresh = () => {
			const operonId = this.getCurrentOperonId();
			const isRunning = !!operonId && this.timeTracker.isTimerRunning(operonId);
			const canStart = !!this.description.trim();
			const label = isRunning ? t('taskEditor', 'trackerStopButton') : t('taskEditor', 'trackerStartButton');
			this.setMobileCoreButtonIcon(button, isRunning ? 'square' : 'play');
			this.setMobileCoreButtonState(button, isRunning, isRunning ? 'var(--color-red)' : null);
			button.disabled = !isRunning && !canStart;
			button.classList.toggle('is-running', isRunning);
			this.setMobileCoreButtonLabel(button, label);
		};
		this.refreshCoreTrackerControl = refresh;
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	private renderMobileNoteButton(container: HTMLElement): void {
		const button = this.createMobileCoreButton(container, t('taskEditor', 'notes'), 'note', () => {
			this.setMobileNoteOpen(true, true);
			this.refreshMobileCoreButtons();
		});
		const refresh = () => {
			this.setMobileCoreButtonIcon(button, this.getCoreFieldIcon('note'));
			this.setMobileCoreButtonState(button, this.mobileNoteOpen || !!(this.fieldValues['note'] ?? '').trim());
		};
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	private renderMobileIconButton(container: HTMLElement): void {
		const button = this.createMobileCoreButton(container, t('taskEditor', 'taskIcon'), 'taskIcon', () => {
			button.addClass('is-picker-open');
			showIconPicker(button, {
				value: this.fieldValues['taskIcon'],
				query: '',
				onSelect: iconId => {
					this.fieldValues['taskIcon'] = iconId;
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onClear: () => {
					delete this.fieldValues['taskIcon'];
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onClose: () => {
					button.removeClass('is-picker-open');
				},
			});
		});
		const refresh = () => {
			const value = (this.fieldValues['taskIcon'] ?? '').trim();
			this.setMobileCoreButtonIcon(button, value || this.getCoreFieldIcon('taskIcon'));
			this.setMobileCoreButtonState(button, !!value);
		};
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	private renderMobileColorButton(container: HTMLElement): void {
		const button = this.createMobileCoreButton(container, t('taskEditor', 'taskColor'), 'taskColor', () => {
			button.addClass('is-picker-open');
			showColorPicker(button, {
				value: this.fieldValues['taskColor'],
				palette: this.settings.colorPalette,
				onSelect: value => {
					button.removeClass('is-picker-open');
					this.fieldValues['taskColor'] = value;
					this.applyThemeColor();
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onClear: () => {
					button.removeClass('is-picker-open');
					delete this.fieldValues['taskColor'];
					this.applyThemeColor();
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onClose: () => {
					button.removeClass('is-picker-open');
				},
			});
		});

		const refresh = () => {
			const hex = this.getTaskColorHex();
			button.empty();
			if (hex) {
				const dot = button.createSpan('operon-task-editor-mobile-color-dot');
				dot.style.background = hex;
			} else {
				this.setMobileCoreButtonIcon(button, this.getCoreFieldIcon('taskColor'));
			}
			this.setMobileCoreButtonState(button, !!hex, hex || null);
		};
		button.addEventListener('contextmenu', event => {
			event.preventDefault();
			delete this.fieldValues['taskColor'];
			this.applyThemeColor();
			this.markEdited();
			this.refreshMobileCoreButtons();
		});
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	private renderMobilePriorityButton(container: HTMLElement): void {
		const button = this.createMobileCoreButton(container, t('taskEditor', 'priority'), 'priority', () => {
			button.addClass('is-picker-open');
			showPriorityPicker(button, {
				priorities: this.settings.priorities,
				value: this.fieldValues['priority'],
				onSelect: value => {
					if (value) this.fieldValues['priority'] = value;
					else delete this.fieldValues['priority'];
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onClear: () => {
					delete this.fieldValues['priority'];
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onClose: () => {
					button.removeClass('is-picker-open');
				},
			});
		});
		const refresh = () => {
			const value = (this.fieldValues['priority'] ?? '').trim();
			this.setMobileCoreButtonIcon(button, this.getCoreFieldIcon('priority'));
			this.setMobileCoreButtonState(button, !!value, this.getPriorityColor(value));
			this.setMobileCoreButtonLabel(button, value ? `${t('taskEditor', 'priority')}: ${value}` : t('taskEditor', 'priority'));
		};
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	private renderMobileStatusButton(container: HTMLElement): void {
		const button = this.createMobileCoreButton(container, t('taskEditor', 'status'), 'status', () => {
			const resetPickerState = () => {
				button.removeClass('is-picker-open');
			};
			button.addClass('is-picker-open');
			showStatusPicker(button, {
				pipelines: this.settings.pipelines,
				value: this.fieldValues['status'],
				onSelect: value => {
					if (!this.applyStatusDraftChange(value)) return;
					resetPickerState();
					this.markEdited();
				},
				onClear: () => {
					delete this.fieldValues['status'];
					resetPickerState();
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onClose: resetPickerState,
			});
		});
		const refresh = () => {
			const value = (this.fieldValues['status'] ?? '').trim();
			this.setMobileCoreButtonIcon(button, this.getCoreFieldIcon('status'));
			this.setMobileCoreButtonState(button, !!value, this.getStatusColor(value));
			this.setMobileCoreButtonLabel(button, value ? `${t('taskEditor', 'status')}: ${value}` : t('taskEditor', 'status'));
		};
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	private renderMobileDependencyButton(container: HTMLElement, fieldKey: 'blocking' | 'blockedBy'): void {
		const label = t('taskEditor', fieldKey);
		const button = this.createMobileCoreButton(container, label, fieldKey, () => {
			const currentTaskId = this.fieldValues['operonId'] ?? this.existingTask?.operonId ?? '';
			const oppositeFieldKey = fieldKey === 'blocking' ? 'blockedBy' : 'blocking';
			let selectedIds = normalizeListValues(
				splitTaskListValue(this.fieldValues[fieldKey]).filter(id => id !== currentTaskId),
			);
			button.addClass('is-picker-open');
			showDependencyTaskPicker(button, {
				fieldKey,
				value: selectedIds.join('; '),
				oppositeValue: this.fieldValues[oppositeFieldKey] ?? '',
				allTasks: this.indexer.getAllTasks(),
				getAllTasks: () => this.indexer.getAllTasks(),
				subscribeIndexUpdates: listener => this.indexer.subscribeIndexUpdates(listener),
				pipelines: this.settings.pipelines,
				keyMappings: this.settings.keyMappings,
				excludedIds: currentTaskId ? [currentTaskId] : [],
				closeOnSelect: this.shouldCloseWorkflowPickerOnSelect(),
				onSave: (payload) => {
					const nextIds = normalizeListValues(splitTaskListValue(payload[fieldKey]).filter(id => id !== currentTaskId));
					const nextValue = (payload[fieldKey] ?? '').trim();
					const nextOppositeValue = (payload[oppositeFieldKey] ?? '').trim();
					if (areStringArraysEqual(selectedIds, nextIds)
						&& nextValue === (this.fieldValues[fieldKey] ?? '').trim()
						&& nextOppositeValue === (this.fieldValues[oppositeFieldKey] ?? '').trim()) {
						return;
					}
					selectedIds = nextIds;
					this.setDelimitedFieldValue(fieldKey, nextIds);
					if (nextOppositeValue) this.fieldValues[oppositeFieldKey] = nextOppositeValue;
					else delete this.fieldValues[oppositeFieldKey];
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onClose: () => {
					button.removeClass('is-picker-open');
				},
			});
		});
		const refresh = () => {
			const currentTaskId = this.fieldValues['operonId'] ?? this.existingTask?.operonId ?? '';
			const selectedIds = normalizeListValues(
				splitTaskListValue(this.fieldValues[fieldKey]).filter(id => id !== currentTaskId),
			);
			this.setMobileCoreButtonIcon(button, this.resolveTaskSelectionIcon(fieldKey));
			const state = fieldKey === 'blockedBy'
				? resolveBlockedByAggregateVisualState(selectedIds, id => this.indexer.getTask(id), this.settings.pipelines)
				: null;
			this.setMobileCoreButtonState(
				button,
				selectedIds.length > 0,
				fieldKey === 'blockedBy' ? resolveBlockedByVisualStateColor(state) : null,
			);
			this.setMobileCoreButtonLabel(button, selectedIds.length > 0 ? `${label}: ${selectedIds.length}` : label);
		};
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	protected async openScheduledEditor(button: HTMLButtonElement, clear: boolean): Promise<void> {
		const id = this.taskOperonId, read = this.readSource;
		if (!id || !read || this.disposed) return;
		this.closeActiveWorkflowActionPicker();
		const displayed = this.fieldValues.dateScheduled ?? '';
		const epoch = ++this.propertyInteractionEpoch;
		const active = () => !this.disposed && id === this.taskOperonId && epoch === this.propertyInteractionEpoch;
		const inspect = async () => {
			try {
				const snapshot = await read(id);
				if (snapshot.sourceText === undefined || this.recovery && this.recovery.file !== snapshot.file) return 'unsafe' as const;
				return inspectScheduledSource(snapshot.format, snapshot.sourceText, snapshot.state.sourceFields ?? [], this.settings.keyMappings);
			} catch { return 'unsafe' as const; }
		};
		const title = this.getWorkflowPickerLabel('dateScheduled');
		const source = await inspect();
		if (!active()) return;
		if (typeof source === 'string') {
			await this.promptConfirmAction({ title, message: t('taskEditor', source === 'mapping' ? 'scheduledMapping' : 'scheduledUnsafe'),
				readOnly: true, dismissText: t('buttons', 'close') });
			return;
		}

		const [first, second] = source.entries;
		if (clear && !first && !this.scheduledEdit && displayed) {
			void this.refreshTaskSource();
			return;
		}
		const changedBeforeClear = clear && (first?.value ?? '') !== displayed
			&& JSON.stringify(source) !== JSON.stringify(this.scheduledEdit?.source);
		const needsConsent = scheduledNeedsConsent(source) || changedBeforeClear;
		const confirm = { title, confirmText: t('buttons', 'apply'), cancelText: t('buttons', 'cancel'), initialFocus: 'cancel' as const, danger: true };
		const text = (value: string | null) => value === null ? 'null' : JSON.stringify(value);
		const submit = async (edit: ScheduledEdit) => {
			if (!active()) return;
			if (!needsConsent && !this.scheduledEdit && (first?.value ?? '') === edit.value
				&& !this.conflicts.some(group => group.keys.includes('dateScheduled')) && displayed === edit.value) return;
			if (needsConsent) {
				const latest = await inspect();
				if (!active()) return;
				if (JSON.stringify(source) !== JSON.stringify(latest)) {
					await this.promptConfirmAction({ title, message: t('taskEditor', 'scheduledChanged'), readOnly: true, dismissText: t('buttons', 'close') });
					void this.refreshTaskSource();
					return;
				}
			}
			this.removedMappedProperties.delete('dateScheduled');
			this.removedInlineProperties.delete('dateScheduled');
			this.conflicts = this.conflicts.filter(group => !group.keys.includes('dateScheduled'));
			this.scheduledEdit = edit;
			if (edit.keep) {
				// Choosing a name only removes its sibling. Do not shift start/end or clear a time.
				this.fieldValues.dateScheduled = edit.value;
				this.refreshSchedulingDraftControls();
				this.refreshMobileCoreButtons();
			} else {
				if (!edit.value) this.focusClearedProperty('dateScheduled');
				this.applyDateDraftChange('dateScheduled', edit.value);
			}
			this.markEdited();
		};
		if (second) {
			let selected = first;
			const ok = await this.promptConfirmAction({
				...confirm, message: '', renderDetails: root => {
					root.createEl('p', { text: t('taskEditor', 'scheduledAliases') });
					const choices = root.createDiv();
					const preview = root.createEl('p', { cls: 'operon-confirm-action-table-value', attr: { 'aria-live': 'polite' } });
					for (const entry of source.entries) {
						const label = choices.createDiv('operon-confirm-action-table-value').createEl('label');
						const radio = label.createEl('input', { attr: { type: 'radio', name: 'operon-scheduled-name' } });
						label.createSpan({ text: entry.name + ' · ' + text(entry.value) });
						const choose = () => {
							selected = entry;
							preview.setText(t('taskEditor', 'scheduledKeep', {
								keep: entry.name, remove: entry === first ? second.name : first.name,
							}));
						};
						radio.addEventListener('change', choose);
						if (entry === first) { radio.checked = true; choose(); }
					}
				},
			});
			if (ok) await submit({ source, keep: selected.name, value: selected.value ?? '' });
			return;
		}

		const select = async (value: string) => {
			if (!active()) return;
			if (needsConsent && !await this.promptConfirmAction({
				...confirm, message: t('taskEditor', changedBeforeClear ? 'fieldConflict' : 'scheduledReplace'),
				detailsTable: [{ label: first?.name ?? source.mapped, before: text(first?.value ?? null), after: value || t('buttons', 'clear') }],
			})) return;
			await submit({ source, value });
		};
		if (clear) return select('');
		if (!button.isConnected) return;
		button.addClass('is-picker-open');
		const value = this.scheduledEdit && JSON.stringify(source) === JSON.stringify(this.scheduledEdit.source) ? displayed : first?.value ?? '';
		const close = showDatePicker(button, {
			app: this.app, fieldKey: 'dateScheduled', value, canRemove: !!value,
			dateDisplayFormat: this.settings.dateDisplayFormat, manualDatePicker: this.getManualDatePickerOptions('dateScheduled'),
			onSelect: day => { void select(day); }, onRemove: () => { void select(''); },
			onClose: () => {
				button.removeClass('is-picker-open');
				if (this.workflowActionPickerClose === close) {
					this.workflowActionPickerClose = null;
					void this.refreshTaskSource();
				}
			},
		});
		this.workflowActionPickerClose = close;
	}

	private renderMobileDateButton(container: HTMLElement, key: string, label: string, placeholderText = label): void {
		const button = this.createMobileCoreButton(container, label, key, () => {
			if (this.handleScheduledAction(key, button)) return;
			button.addClass('is-picker-open');
			showDatePicker(button, {
				app: this.app,
				fieldKey: key,
				value: this.fieldValues[key],
				dateDisplayFormat: this.settings.dateDisplayFormat,
				manualDatePicker: this.getManualDatePickerOptions(key),
				canRemove: !!this.fieldValues[key],
				onSelect: value => {
					if (!this.applyDateDraftChange(key, value)) return;
					this.markEdited();
				},
				onRemove: () => {
					if (!this.applyDateDraftChange(key, '')) return;
					this.markEdited();
				},
				onClose: () => {
					button.removeClass('is-picker-open');
				},
			});
		});
		const refresh = () => {
			const value = (this.fieldValues[key] ?? '').trim();
			this.setMobileCoreButtonIcon(button, this.getCoreFieldIcon(key));
			this.setMobileCoreButtonState(button, !!value || (key === 'dateCompleted' && this.checkbox === 'done') || (key === 'dateCancelled' && this.checkbox === 'cancelled'), this.getMobileDateTone(key, value));
			this.setMobileCoreButtonLabel(button, value ? `${label}: ${formatUiDate(value, this.settings)}` : placeholderText);
		};
		this.registerSchedulingDraftRefresher(refresh);
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	private renderMobileDatetimeButton(container: HTMLElement, key: 'datetimeStart' | 'datetimeEnd', label: string): void {
		const button = this.createMobileCoreButton(container, label, key, () => {
			if (key === 'datetimeEnd' && !(this.fieldValues['datetimeStart'] ?? '').trim()) {
				new Notice(t('taskEditor', 'datetimeEndRequiresStart'));
				return;
			}
			button.addClass('is-picker-open');
			showDatetimePicker(button, {
				app: this.app,
				settings: {
					timeFormat: this.settings.timeFormat,
					calendarWeekStart: this.settings.calendarWeekStart,
					calendarSidebarShowWeekNumbers: this.settings.calendarSidebarShowWeekNumbers,
				},
				dateDisplayFormat: this.settings.dateDisplayFormat,
				fieldKey: key,
				value: this.fieldValues[key],
				initialDate: key === 'datetimeStart' ? this.fieldValues['dateScheduled'] : undefined,
				canRemove: !!this.fieldValues[key],
				onSelect: value => {
					this.applyDraftFieldRules({ [key]: value }, [key]);
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onRemove: () => {
					this.applyDraftFieldRules({ [key]: '' }, [key]);
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onClose: () => {
					button.removeClass('is-picker-open');
				},
			});
		});
		const refresh = () => {
			const value = (this.fieldValues[key] ?? '').trim();
			const hasStart = !!(this.fieldValues['datetimeStart'] ?? '').trim();
			button.disabled = key === 'datetimeEnd' && !hasStart;
			this.setMobileCoreButtonIcon(button, this.getCoreFieldIcon(key));
			this.setMobileCoreButtonState(button, !!value);
			this.setMobileCoreButtonLabel(button, value ? `${label}: ${formatTaskEditorDatetime(this.app, this.settings, value)}` : label);
		};
		this.registerSchedulingDraftRefresher(refresh);
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	private renderMobileEstimateButton(container: HTMLElement): void {
		const button = this.createMobileCoreButton(container, t('taskEditor', 'estimateMinutesShort'), 'estimate', () => {
			button.addClass('is-picker-open');
			showEstimatePicker(button, {
				value: this.fieldValues['estimate'],
				canRemove: !!(this.fieldValues['estimate'] ?? '').trim(),
				onSelect: value => {
					this.applyDraftFieldRules({ estimate: value }, ['estimate'], { refreshEstimateReallocation: true });
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onRemove: () => {
					this.applyDraftFieldRules({ estimate: '' }, ['estimate'], { refreshEstimateReallocation: true });
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onClose: () => {
					button.removeClass('is-picker-open');
				},
			});
		});
		const refresh = () => {
			const seconds = Number.parseInt(this.fieldValues['estimate'] ?? '0', 10);
			const hasValue = Number.isFinite(seconds) && seconds > 0;
			this.setMobileCoreButtonIcon(button, this.getCoreFieldIcon('estimate'));
			this.setMobileCoreButtonState(button, hasValue);
			this.setMobileCoreButtonLabel(button, hasValue ? t('taskEditor', 'estimateChip', { duration: formatDurationHuman(seconds) }) : t('taskEditor', 'estimateMinutesShort'));
		};
		this.registerSchedulingDraftRefresher(refresh);
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	private renderMobileRepeatButton(container: HTMLElement): void {
		const button = this.createMobileCoreButton(container, t('taskEditor', 'repeat'), 'repeat', event => {
			event.preventDefault();
			event.stopPropagation();
			button.addClass('is-picker-open');
			showRepeatPicker(button, {
				value: this.fieldValues['repeat'],
				repeatEnd: this.fieldValues['datetimeRepeatEnd'],
				repeatSeriesId: this.fieldValues['repeatSeriesId'],
				taskColor: this.fieldValues['taskColor'],
				repeatOccurrenceDate: this.fieldValues['repeatOccurrenceDate'],
				dateScheduled: this.fieldValues['dateScheduled'],
				dateDue: this.fieldValues['dateDue'],
				dateStarted: this.fieldValues['dateStarted'],
				datetimeStart: this.fieldValues['datetimeStart'],
				datetimeEnd: this.fieldValues['datetimeEnd'],
				taskFormat: this.fileBodyContext?.format ?? 'inline',
				inlineCompletionMode: this.inlineCompletionMode,
				dayPickerPopover: this.getRepeatDayPickerPopoverOptions(),
				onSave: ({ repeat, datetimeRepeatEnd, repeatOccurrenceDate, inlineCompletionMode }) => {
					this.fieldValues['repeat'] = repeat;
					if (datetimeRepeatEnd) this.fieldValues['datetimeRepeatEnd'] = datetimeRepeatEnd;
					else delete this.fieldValues['datetimeRepeatEnd'];
					if (repeatOccurrenceDate) {
						this.fieldValues['repeatOccurrenceDate'] = repeatOccurrenceDate;
					}
					if (parseRepeatRule(repeat) && !this.fieldValues['repeatSeriesId']) {
						this.fieldValues['repeatSeriesId'] = generateRepeatSeriesId();
					}
					this.inlineCompletionMode = inlineCompletionMode;
					this.syncDerivedRepeatFieldsFromDraft();
					this.markEdited();
					this.refreshMobileCoreButtons();
					this.refreshSchedulingDraftControls();
				},
				onClear: () => {
					delete this.fieldValues['repeat'];
					delete this.fieldValues['datetimeRepeatEnd'];
					delete this.fieldValues['repeatSeriesId'];
					delete this.fieldValues['repeatOccurrenceDate'];
					this.inlineCompletionMode = DEFAULT_INLINE_REPEAT_COMPLETION_MODE;
					this.markEdited();
					this.refreshMobileCoreButtons();
					this.refreshSchedulingDraftControls();
				},
				onClose: () => {
					button.removeClass('is-picker-open');
				},
			});
		});
		const refresh = () => {
			const value = (this.fieldValues['repeat'] ?? '').trim();
			this.setMobileCoreButtonIcon(button, this.getCoreFieldIcon('repeat'));
			this.setMobileCoreButtonState(button, !!value);
			this.setMobileCoreButtonLabel(button, value ? `${t('taskEditor', 'repeat')}: ${value}` : t('taskEditor', 'repeat'));
		};
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	private renderMobileRemoveButton(container: HTMLElement): void {
		if (!this.existingTask || !this.onRequestDelete) return;
		const button = this.createMobileCoreButton(container, t('buttons', 'remove'), 'remove', () => {
			void this.handleRemoveTaskClick();
		});
		button.addClass('is-danger');
		this.setMobileCoreButtonIcon(button, 'trash-2');
		this.setMobileCoreButtonState(button, true, 'var(--color-red)');
	}

	private renderMobileCustomFieldButton(container: HTMLElement, mapping: KeyMapping): void {
		const label = getCustomFieldLabel(mapping);
		const button = this.createMobileCoreButton(container, label, mapping.canonicalKey, () => {
			button.addClass('is-picker-open');
			const close = openTaskFieldPicker({
				app: this.app,
				settings: this.settings,
				allTasks: this.indexer.getAllTasks(),
				canonicalKey: mapping.canonicalKey,
				anchor: button,
				currentFieldValues: { ...this.fieldValues },
				currentTags: [...this.tags],
				sourcePath: this.existingTask?.filePath ?? this.fileBodyContext?.filePath ?? '',
				closeListPickerOnSelect: this.shouldCloseWorkflowPickerOnSelect(),
				taskFormat: this.fileBodyContext?.format ?? 'inline',
				repeatInlineCompletionMode: this.inlineCompletionMode,
				onCommit: payload => {
					this.applyTaskFieldPickerPayload(payload);
					this.markEdited();
					this.refreshMobileCoreButtons();
				},
				onRepeatInlineCompletionModeChange: mode => {
					this.inlineCompletionMode = normalizeInlineCompletionMode(mode);
				},
				onClose: () => {
					button.removeClass('is-picker-open');
				},
				onCancel: () => {
					button.removeClass('is-picker-open');
				},
			});
			if (!close) button.removeClass('is-picker-open');
		});
		const refresh = () => {
			const value = normalizeCustomFieldRawValue((this.fieldValues as Record<string, unknown>)[mapping.canonicalKey]);
			this.setMobileCoreButtonIcon(button, getCustomFieldIcon(mapping));
			this.setMobileCoreButtonState(button, !!value);
			this.setMobileCoreButtonLabel(button, value ? `${label}: ${this.formatCustomFieldDisplayValue(mapping, value)}` : label);
		};
		this.mobileCoreButtonRefreshers.add(refresh);
		refresh();
	}

	private renderMobileCheckboxPopoverButton(container: HTMLElement): void {
		const label = t('taskEditor', 'showCheckboxes');
		const button = this.createMobileCoreButton(container, label, 'plainCheckboxes', event => {
			const anchor = event.currentTarget as HTMLElement;
			runAsyncAction('task editor checkbox popover open failed', async () => {
				await this.openTaskEditorCheckboxPopover(anchor);
			});
		});
		this.setMobileCoreButtonIcon(button, 'layout-list');
	}

	private createMobileCoreButton(
		container: HTMLElement,
		label: string,
		key: string,
		onClick: (event: MouseEvent) => void,
	): HTMLButtonElement {
		const button = container.createEl('button', {
			cls: 'operon-task-editor-mobile-core-button',
			attr: {
				type: 'button',
				'data-core-key': key,
			},
		});
		this.setMobileCoreButtonLabel(button, label);
		button.addEventListener('click', event => {
			event.preventDefault();
			onClick(event);
		});
		return button;
	}

	private setMobileCoreButtonLabel(button: HTMLButtonElement, label: string): void {
		setAccessibleLabelWithoutTooltip(button, label, button.parentElement ?? undefined);
	}

	private setMobileCoreButtonIcon(button: HTMLButtonElement, iconId: string): void {
		button.empty();
		if (iconId) {
			setIcon(button, iconId);
			return;
		}
		button.createSpan('operon-task-editor-mobile-core-icon-placeholder');
	}

	private setMobileCoreButtonState(button: HTMLButtonElement, active: boolean, color: string | null = null): void {
		button.classList.toggle('is-active', active);
		button.setAttr('aria-pressed', String(active));
		if (color) {
			button.style.setProperty('--operon-task-editor-mobile-tool-color', color);
		} else {
			button.style.removeProperty('--operon-task-editor-mobile-tool-color');
		}
	}

	private getTaskColorHex(): string | null {
		const value = (this.fieldValues['taskColor'] ?? '').trim().replace(/^#/, '');
		if (!/^([0-9a-fA-F]{6})$/.test(value)) return null;
		return `#${value}`;
	}

	private getPriorityColor(value: string): string | null {
		if (!value) return null;
		return this.settings.priorities.find(priority => priority.label === value)?.color ?? null;
	}

	private getStatusColor(value: string): string | null {
		if (!value) return null;
		return resolveWorkflowStatus(this.settings.pipelines, value)?.definition.color ?? null;
	}

	private getMobileDateTone(key: string, value: string): string | null {
		if (key === 'dateCompleted') return value || this.checkbox === 'done' ? 'var(--color-green)' : null;
		if (key === 'dateCancelled') return value || this.checkbox === 'cancelled' ? 'var(--color-red)' : null;
		if (key !== 'dateDue' && key !== 'dateScheduled') return null;
		if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
		const today = localToday();
		if (value < today) return 'var(--color-red)';
		if (value === today) return 'var(--color-blue)';
		return null;
	}

	private autoSizeMobileTextarea(textarea: HTMLTextAreaElement, minHeightPx: number): void {
		const style = getOwnerWindow(textarea).getComputedStyle(textarea);
		const fontSize = Number.parseFloat(style.fontSize) || 15;
		const lineHeight = Number.parseFloat(style.lineHeight) || fontSize * 1.35;
		const verticalChrome = [
			style.paddingTop,
			style.paddingBottom,
			style.borderTopWidth,
			style.borderBottomWidth,
		].reduce((total, value) => total + (Number.parseFloat(value) || 0), 0);
		const maxHeight = Math.ceil(verticalChrome + (lineHeight * 4));
		const minHeight = Math.min(maxHeight, Math.max(minHeightPx, Math.ceil(verticalChrome + lineHeight)));
		textarea.setCssProps({ height: '0px' });
		const nextHeight = Math.min(Math.max(textarea.scrollHeight, minHeight), maxHeight);
		textarea.style.height = `${Math.ceil(nextHeight)}px`;
	}

	private autoSizeMobileTextareas(): void {
		if (!this.isPhone) return;
		if (!this.usesMobileLayout) {
			this.refreshCompactTextEditorLayouts();
			return;
		}
		if (this.descriptionInputEl) {
			this.autoSizeMobileTextarea(this.descriptionInputEl, 44);
		}
		if (this.noteInputEl) {
			this.autoSizeMobileTextarea(this.noteInputEl, 44);
		}
	}

	private updateMobileNoteVisibility(): void {
		const wrap = this.mobileNoteWrapEl;
		if (!wrap) return;
		const hasNote = !!(this.fieldValues['note'] ?? '').trim();
		wrap.toggleClass('is-hidden', !this.mobileNoteOpen && !hasNote && !this.hasSourceProperty('note'));
  this.updateMappedPropertyRemoval('note', wrap);
	}

	private setMobileNoteOpen(open: boolean, focus = false): void {
		this.mobileNoteOpen = open;
		this.updateMobileNoteVisibility();
		if (!open) return;
		if (this.noteInputEl) {
			this.autoSizeMobileTextarea(this.noteInputEl, 44);
		}
		if (!focus) return;
		getActiveWindow().requestAnimationFrame(() => {
			const input = this.noteInputEl;
			if (!input || !input.isConnected) return;
			input.focus();
			const end = input.value.length;
			input.setSelectionRange(end, end);
		});
	}

	protected refreshMobileCoreButtons(): void {
		this.refreshQuickFinishControl?.();
		for (const refresh of this.mobileCoreButtonRefreshers) {
			refresh();
		}
	}

	private scheduleMobileCoreToolbarOverflowState(): void {
		if (!this.isPhone || !this.mobileCoreToolbarEl || !this.mobileCoreToolsEl) return;
		if (this.mobileCoreOverflowFrame != null) return;
		this.mobileCoreFrameWindow = getOwnerWindow(this.rootEl);
		this.mobileCoreOverflowFrame = this.mobileCoreFrameWindow.requestAnimationFrame(() => {
			this.mobileCoreOverflowFrame = null;
			this.updateMobileCoreToolbarOverflowState();
		});
	}

	private updateMobileCoreToolbarOverflowState(): void {
		const toolbar = this.mobileCoreToolbarEl;
		const tools = this.mobileCoreToolsEl;
		if (!toolbar || !tools || !toolbar.isConnected || !tools.isConnected) return;
		const maxScrollLeft = Math.max(0, tools.scrollWidth - tools.clientWidth);
		const scrollLeft = Math.max(0, tools.scrollLeft);
		const isScrollable = maxScrollLeft > 1;
		toolbar.toggleClass('is-scrollable-left', isScrollable && scrollLeft > 1);
		toolbar.toggleClass('is-scrollable-right', isScrollable && scrollLeft < maxScrollLeft - 1);
	}

	private clearMobileCoreToolbarState(): void {
		this.mobileCoreToolsEl?.removeEventListener('scroll', this.mobileCoreScrollHandler);
		if (this.mobileCoreOverflowFrame != null) {
			this.mobileCoreFrameWindow?.cancelAnimationFrame(this.mobileCoreOverflowFrame);
			this.mobileCoreOverflowFrame = null;
		}
		this.mobileCoreToolbarEl = null;
		this.mobileCoreToolsEl = null;
	}

	private clearMobilePickerCloseFrame(): void {
		if (this.mobilePickerCloseFrame == null) return;
		this.mobilePickerFrameWindow?.cancelAnimationFrame(this.mobilePickerCloseFrame);
		this.mobilePickerCloseFrame = null;
	}

	private handleTimeTrackerEvent(event: TimeTrackerEvent): void {
		if (event === 'tick') return;

		const indexed = this.getCurrentIndexedTask();
		if (indexed && this.timeTracker.isTimerRunning(indexed.operonId) && indexed.checkbox !== this.checkbox) {
			this.syncWorkflowFieldsFromIndex();
		}
		this.syncTrackingFieldsFromIndex();
		this.refreshCoreTrackerControl?.();
		this.refreshMobileCoreButtons();
		this.refreshTrackingSessionsSection?.();
	}

	/**
	 * Mount the editor UI into the given container element.
	 * Clears the container first, then renders all sections.
	 */
	mountInto(container: HTMLElement): void {
  if (this.recovery && !this.rootEl) this.restoreEditorDraft();
  this.draftPropertiesCleanup?.();
  this.draftPropertiesCleanup = getNativePropertyIndex(this.app).observeDraftProperties(() => [
   ...Object.keys(this.fieldValues), ...this.fileProperties.keys(),
  ]);
  const endMount = this.openingTrace?.span('editor-mount');
		this.cleanupInteractionState?.();
		this.closeStatsSubtasks?.();
		this.closeStatsSubtasks = null;
		this.refreshStatsCounters = null;
		if (this.rootEl && this.rootEl !== container) cleanupOperonHoverTooltips(this.rootEl);
		cleanupOperonHoverTooltips(container);
		this.destroyCompactTextEditors();
		container.empty();
		this.initialFileProperties = Promise.resolve();
		container.addClass('operon-task-editor');
		container.toggleClass('operon-task-editor-mobile', this.usesMobileLayout);
		container.toggleClass('operon-task-editor-phone-desktop', this.isPhone && !this.usesMobileLayout);
		container.toggleClass('operon-task-editor-touch-desktop', this.usesTouchDesktopLayout);
		this.rootEl?.removeEventListener(TASK_EDITOR_MOBILE_PICKER_OPEN_EVENT, this.mobilePickerOpenHandler);
		this.rootEl?.removeEventListener(TASK_EDITOR_MOBILE_PICKER_CLOSE_EVENT, this.mobilePickerCloseHandler);
		this.rootEl?.removeEventListener('compositionstart', this.sourceCompositionStart, true);
		this.rootEl?.removeEventListener('compositionend', this.sourceCompositionEnd);
		this.rootEl?.removeEventListener('focusout', this.sourceInteractionEnd);
		this.rootEl?.removeEventListener(TASK_EDITOR_MOBILE_PICKER_CLOSE_EVENT, this.sourceInteractionEnd);
		this.rootEl = container;
		if (this.readSource) {
			container.addEventListener('compositionstart', this.sourceCompositionStart, true);
			container.addEventListener('compositionend', this.sourceCompositionEnd);
			container.addEventListener('focusout', this.sourceInteractionEnd);
			container.addEventListener(TASK_EDITOR_MOBILE_PICKER_CLOSE_EVENT, this.sourceInteractionEnd);
		}
		this.cleanupInteractionState = bindEditorInteractionState(container, this.usesTouchDesktopLayout);
		container.addEventListener(TASK_EDITOR_MOBILE_PICKER_OPEN_EVENT, this.mobilePickerOpenHandler);
		container.addEventListener(TASK_EDITOR_MOBILE_PICKER_CLOSE_EVENT, this.mobilePickerCloseHandler);
		this.schedulingDraftRefreshers.clear();
		this.mobileCoreButtonRefreshers.clear();
		this.refreshCorePinControl = null;
		this.scrollbarsObserver?.disconnect();
		this.scrollbarsObserver = null;
		this.clearMobileCoreToolbarState();
		this.clearInitialDescriptionFocusTimers();
  this.stopLayoutMigration?.();
  this.layoutWindow?.removeEventListener('resize', this.mobileResizeHandler);
  this.layoutWindow = getOwnerWindow(container);
  if (this.isPhone) this.layoutWindow.addEventListener('resize', this.mobileResizeHandler);
  this.stopLayoutMigration = container.onWindowMigrated?.(() => {
   const next = getOwnerWindow(container);
   if (next === this.layoutWindow) return;
   const toolbarPending = this.mobileCoreOverflowFrame !== null;
   const pickerPending = this.mobilePickerCloseFrame !== null;
   this.layoutWindow?.removeEventListener('resize', this.mobileResizeHandler);
   if (this.mobileCoreOverflowFrame !== null) this.mobileCoreFrameWindow?.cancelAnimationFrame(this.mobileCoreOverflowFrame);
   this.mobileCoreOverflowFrame = null; this.clearMobilePickerCloseFrame();
   this.unregisterSourceContextViewportListener();
   this.layoutWindow = next;
   if (this.isPhone) next.addEventListener('resize', this.mobileResizeHandler);
   this.registerSourceContextViewportListener();
   if (toolbarPending) this.scheduleMobileCoreToolbarOverflowState();
   if (pickerPending) { this.autoSizeMobileTextareas(); this.scheduleMobileCoreToolbarOverflowState(); }
  }) ?? null;
		this.trackerUnsubscribe?.();
		this.trackerUnsubscribe = this.timeTracker.subscribe(event => this.handleTimeTrackerEvent(event));
		this.indexUpdatesUnsubscribe?.();
		this.indexUpdatesUnsubscribe = this.indexer.subscribeIndexUpdates(() => {
			if (this.readSource) void this.refreshTaskSource();
			this.refreshFileTaskName();
			this.refreshMobileCoreButtons();
			this.refreshRenderedBlockedBySelectionStates();
			this.refreshStatsCounters?.();
   void this.refreshDesktopFileProperties();
		});
		this.pinnedCacheUnsubscribe?.();
		this.pinnedCacheUnsubscribe = this.pinnedCache?.subscribe(() => {
			this.refreshCorePinControl?.();
		}) ?? null;

		this.shellEl = container.createDiv('operon-task-editor-shell');
		if (!this.isPhone && this.hasFileBodyContext()) {
			this.registerSourceContextViewportListener();
		}

		this.mainPanelEl = this.shellEl.createDiv('operon-task-editor-main-panel');
		if (this.usesMobileLayout) {
			this.mobileNoteOpen = !!(this.fieldValues['note'] ?? '').trim();
			this.renderMobileTaskEditorBody(this.mainPanelEl);
		} else {
			this.renderTaskEditorBody(this.mainPanelEl);
		}
		if (this.recovery) this.renderPendingEdits();
		this.applyThemeColor();
		if (!this.isPhone) this.updateSourceContextLayout();
		if (!this.usesMobileLayout) this.refreshCompactTextEditorLayouts();
		this.scheduleMobileCoreToolbarOverflowState();
		this.initialSourceRefresh = this.readSource ? this.refreshTaskSource() : Promise.resolve();
  endMount?.();
	}

	/** Reuse the initial reads; a native host can reveal the complete editor together. */
	async whenInitialRenderReady(): Promise<void> {
		await this.initialSourceRefresh;
		let properties: Promise<void>;
		do {
			properties = this.initialFileProperties;
			await properties;
		} while (!this.disposed && properties !== this.initialFileProperties);
	}

	private readonly recovery: TaskEditorContentOptions['recovery'];
	private parked?: EditorDraft;
	private conflicts: EditorConflict[] = [];
	private pendingSource?: TaskEditorSourceState;
	private partial = false;
	private restored = false;
	private pendingPanel?: HTMLElement;
	private pendingSignature = '';
	private submittedKeys: string[] = [];
	private restoredKeys: string[] = [];
	private scheduledWorkflow = false;
	private scheduledEdit?: ScheduledEdit;

	get canRetainDraft(): boolean {
		return !!(this.recovery && this.taskOperonId && this.hasBeenEdited && !this.deleteInProgress);
	}

	private parkEditorDraft(): void {
		if (!this.recovery || !this.taskOperonId) return;
		const baseline = this.taskSourceState(true), draft = this.taskSourceState();
		const names = new Set([...this.submittedFileProperties, ...this.getFilePropertyChanges().map(change => change.propertyName),
			...this.getInlinePropertyChanges().map(change => change.sourceName)]);
		const keys = [...new Set([...this.editorChangedKeys(baseline, draft), ...this.submittedKeys])];
		if (!keys.length && !names.size && this.inlineCompletionMode === this.persistedInlineCompletionMode) return;
		this.parked = {
			baseline, draft, keys, scheduledEdit: this.scheduledEdit, scheduledWorkflow: this.scheduledWorkflow, mode: this.inlineCompletionMode, originalMode: this.persistedInlineCompletionMode,
			removed: new Map(this.removedMappedProperties), removedInline: new Map(this.removedInlineProperties),
			mapped: { ...this.mappedPropertyBaselines },
			properties: new Map([...this.fileProperties].filter(([name]) => names.has(name))),
			conflicts: this.conflicts, source: this.pendingSource,
		};
		this.recovery.drafts.park(this.recovery.file, this.taskOperonId, this.parked);
		if (!this.restored) new Notice(t('taskEditor', 'sessionDraft'));
	}

	private restoreEditorDraft(): void {
		if (!this.recovery || !this.taskOperonId || this.indexer.hasDuplicateOperonIdConflict(this.taskOperonId)) return;
		const record = this.recovery.drafts.take(this.recovery.file, this.taskOperonId);
		if (!record) return;
		this.overlayEditorFields(record.baseline, record.draft, record.keys);
		this.restoredKeys = record.keys;
		this.scheduledWorkflow = record.scheduledWorkflow;
		this.scheduledEdit = record.scheduledEdit;
		this.inlineCompletionMode = record.mode;
		this.persistedInlineCompletionMode = record.originalMode;
		this.mappedPropertyBaselines = record.mapped;
		for (const [key, change] of record.removed) this.removedMappedProperties.set(key, change);
		for (const [key, change] of record.removedInline) this.removedInlineProperties.set(key, change);
		this.fileProperties = record.properties;
		this.conflicts = record.conflicts;
		this.pendingSource = record.source;
		this.restored = this.hasBeenEdited = true;
	}

	private overlayEditorFields(base: TaskEditorSourceState, draft: TaskEditorSourceState, keys: string[]): void {
		const next = mergeTaskEditorSource(this.taskSourceState(), draft, keys);
		const persisted = mergeTaskEditorSource(this.taskSourceState(true), base, keys);
		this.description = next.description;
		this.checkbox = next.checkbox;
		this.tags = next.tags;
		this.fieldValues = next.fieldValues;
		this.persistedDescription = persisted.description;
		this.persistedCheckbox = persisted.checkbox;
		this.persistedTags = persisted.tags;
		this.persistedFieldValues = persisted.fieldValues;
	}

	private pendingSourceValue(source: TaskEditorSourceState, key: string): string {
		const fields = source.sourceFields?.filter(field => field.key === key);
		if (fields && fields.length > 1) return fields.map(field => field.sourceToken ?? field.value).join(' · ');
		const value = source.mappedProperties?.[key]?.expected.value;
		return Array.isArray(value) ? JSON.stringify(value) : editorFieldValue(source, key);
	}

	private renderPendingEdits(): void {
		const root = this.mainPanelEl, source = this.pendingSource;
		if (!root || this.disposed) return;
		if (!this.restored && !this.conflicts.length) {
			this.pendingPanel?.remove();
			this.pendingPanel = undefined;
			return;
		}
		const draft = this.taskSourceState();
		const rows = this.conflicts.map(group => {
			const property = group.property;
			const entry = property && this.fileProperties.get(property.name);
			const fields = property ? [[property.name, JSON.stringify(property.expected?.value), entry?.remove ? t('buttons', 'remove') : JSON.stringify(entry?.value)]]
				: group.keys.map(key => [
					key === '_description' ? t('taskEditor', 'description') : this.getWorkflowPickerLabel(key === '_checkbox' ? 'status' : key === '_tags' ? 'tags' : key),
					source && this.pendingSourceValue(source, key), this.removedMappedProperties.has(key) || this.removedInlineProperties.has(key)
						? t('buttons', 'remove') : editorFieldValue(draft, key),
				]);
			return { group, fields };
		});
		const signature = JSON.stringify([rows, this.restored, this.partial]);
		if (this.pendingPanel?.parentElement === root && this.pendingSignature === signature) return;
		this.pendingPanel?.remove();
		this.pendingSignature = signature;
		const panel = this.pendingPanel = root.createDiv('operon-editor-conflicts');
		root.insertBefore(panel, root.firstChild);
		panel.createDiv({ text: this.partial ? t('taskEditor', 'partialSave') : this.restored ? t('taskEditor', 'sessionDraft') : t('taskEditor', 'fieldConflict'), attr: { role: 'status' } });
		const button = (parent: HTMLElement, label: string, action: () => void) => {
			const el = parent.createEl('button', { text: label, attr: { type: 'button' } });
			el.addEventListener('click', () => {
				if (!this.disposed && !this.persistInFlight && this.pendingPanel === panel) action();
			});
		};
		if (this.restored) {
			const controls = panel.createDiv('operon-editor-conflict-actions');
			button(controls, t('buttons', 'save'), () => this.save());
			button(controls, t('buttons', 'discard'), () => { void this.discardRestoredDraft(); });
		}
		for (const { group, fields } of rows) {
			const row = panel.createDiv();
			for (const [label, remote, local] of fields) {
				row.createEl('strong', { text: label });
				row.createDiv({ text: t('taskEditor', 'sourceValue') + ' · ' + (remote || '—') });
				row.createDiv({ text: t('taskEditor', 'draftValue') + ' · ' + (local || '—') });
			}
			const actions = row.createDiv('operon-editor-conflict-actions');
			button(actions, t('taskEditor', 'useSource'), () => this.resolvePending(group, false));
			const ambiguous = group.keys.some(key => (source?.sourceFields?.filter(field => field.key === key).length ?? 0) > 1);
			if (group.reviewScheduled) {
				const review = actions.createEl('button', { text: t('taskEditor', 'scheduled'), attr: { type: 'button' } });
				review.addEventListener('click', () => { void this.openScheduledEditor(review, false); });
			} else if (!ambiguous && (!group.property || group.property.expected)) button(actions, t('taskEditor', 'useDraft'), () => this.resolvePending(group, true));
		}
	}

	private async discardRestoredDraft(): Promise<void> {
		const version = this.editVersion;
		if (!this.readSource || !this.taskOperonId || !await this.promptConfirmAction({
			title: t('modals', 'taskCreatorDiscardTitle'), message: t('modals', 'taskCreatorDiscardMessage'),
			confirmText: t('buttons', 'discard'), cancelText: t('buttons', 'cancel'), danger: true,
		})) return;
		const snapshot = await this.readSource(this.taskOperonId).catch(() => null);
		if (this.disposed || !this.restored || this.persistInFlight || this.editVersion !== version) return;
		if (!snapshot || snapshot.file !== this.recovery?.file) {
			new Notice(t('notifications', 'taskSourceUnavailable'));
			return;
		}
		this.editVersion++;
		this.sourceRefreshGeneration++;
		this.removedMappedProperties.clear();
		this.removedInlineProperties.clear();
		this.fileProperties.clear();
		this.conflicts = [];
		this.hasBeenEdited = this.restored = this.scheduledWorkflow = false;
		this.scheduledEdit = undefined;
		this.restoredKeys = [];
		this.inlineCompletionMode = this.persistedInlineCompletionMode;
		this.applyCanonicalSaveCommit(snapshot.state, this.taskSourceState());
		this.descriptionCompactEditor?.acceptCommittedValue(this.editableName, this.getCompactTextSourcePath());
		this.noteCompactEditor?.acceptCommittedValue(this.fieldValues.note ?? '', this.getCompactTextSourcePath());
		this.renderPendingEdits();
		void this.refreshDesktopFileProperties();
		void this.refreshTaskSource();
	}

	private resolvePending(group: EditorConflict, local: boolean): void {
		const source = this.pendingSource;
		if (!source || !this.conflicts.includes(group)) return;
		const property = group.property;
		if (property) {
			const entry = this.fileProperties.get(property.name);
			if (local && entry && property.expected) {
				entry.baseline = property.expected;
				entry.inline = property.inline;
			} else {
				this.fileProperties.delete(property.name);
				void this.refreshDesktopFileProperties();
			}
		} else {
			this.overlayEditorFields(source, local ? this.taskSourceState() : source, group.keys);
			if (!local) {
				if (this.descriptionInputEl && group.keys.some(key => key === '_description' || key === 'fileTaskDisplayTitle')) this.descriptionInputEl.value = this.editableName;
				if (this.noteInputEl && group.keys.includes('note')) this.noteInputEl.value = this.fieldValues.note ?? '';
			}
			for (const key of group.keys) {
				const mapped = source.mappedProperties?.[key];
				if (mapped) this.mappedPropertyBaselines[key] = mapped;
				else delete this.mappedPropertyBaselines[key];
				const removal = this.removedMappedProperties.get(key);
				if (local && removal && mapped) this.removedMappedProperties.set(key, { ...removal, propertyName: mapped.name, expected: mapped.expected });
				if (local && this.removedInlineProperties.has(key)) {
					const field = source.sourceFields?.find(item => item.key === key);
					if (field) this.removedInlineProperties.get(key)!.expected = { present: true, rawValue: field.rawValue };
				}
				if (!local) {
					this.removedMappedProperties.delete(key);
					this.removedInlineProperties.delete(key);
					if (key === 'note') this.noteCompactEditor?.acceptCommittedValue(this.fieldValues.note ?? '', this.getCompactTextSourcePath());
					if (key === '_description' || key === 'fileTaskDisplayTitle') this.descriptionCompactEditor?.acceptCommittedValue(this.editableName, this.getCompactTextSourcePath());
					if (key === 'repeat') this.inlineCompletionMode = this.persistedInlineCompletionMode;
				}
			}
		}
		this.conflicts = this.conflicts.filter(item => item !== group);
		this.restoredKeys = this.restoredKeys.filter(key => !group.keys.includes(key));
		if (!local && group.keys.includes('dateScheduled')) {
			this.scheduledWorkflow = false;
			this.scheduledEdit = undefined;
		}
		this.editVersion++;
		this.hasBeenEdited = this.hasSemanticDraftChanges() || !!this.conflicts.length;
		if (!this.hasBeenEdited && this.saveTimer) {
			clearWindowTimeout(this.saveTimer);
			this.saveTimer = null;
		}
		this.restored = this.restored && this.hasBeenEdited && !local;
		this.renderPendingEdits();
		if (local) this.save();
		else void this.refreshTaskSource();
	}

	// A native buffer can look identical after a rejected write. Only drop fields
	// when the actual saved source has caught up with this draft.
	private acknowledgeMatchingDraft(snapshot: TaskEditorSourceSnapshot, draft: TaskEditorSourceState, changed: string[]): string[] {
		if (snapshot.unsaved !== false || !this.hasBeenEdited || (!this.restored && !this.conflicts.length)) return changed;
		const matched = new Set(changed.filter(key => {
			const mapped = key === '_tags' ? 'tags' : key;
			if (mapped === 'dateScheduled' && (this.scheduledEdit || this.conflicts.some(group => group.reviewScheduled))) return false;
			if (this.removedMappedProperties.has(mapped) || this.removedInlineProperties.has(mapped)) return false;
			const fields = snapshot.state.sourceFields?.filter(field => field.key === mapped);
			if (fields && fields.length > 1) return false;
			return editorFieldValue(snapshot.state, key) === editorFieldValue(draft, key);
		}));
		if (!matched.size) return changed;
		const remaining = changed.filter(key => !matched.has(key));
		this.restoredKeys = this.restoredKeys.filter(key => !matched.has(key));
		this.conflicts = this.conflicts.flatMap(group => {
			if (!group.keys.some(key => matched.has(key))) return [group];
			const keys = group.keys.filter(key => !matched.has(key));
			return keys.length ? [{ ...group, keys }] : [];
		});
		if (matched.has('dateScheduled')) this.scheduledWorkflow = false;
		if (matched.has('note')) this.noteCompactEditor?.acceptCommittedValue(draft.fieldValues.note ?? '', this.getCompactTextSourcePath());
		if (matched.has(this.editsFileTaskTitle ? 'fileTaskDisplayTitle' : '_description'))
			this.descriptionCompactEditor?.acceptCommittedValue(this.editableName, this.getCompactTextSourcePath());
		if (!remaining.length && !this.conflicts.length && !this.getFilePropertyChanges().some(change => !change.mappedKey)
			&& !this.getInlinePropertyChanges().some(change => !change.mappedKey) && this.inlineCompletionMode === this.persistedInlineCompletionMode) {
			this.hasBeenEdited = this.restored = false;
			if (this.saveTimer) clearWindowTimeout(this.saveTimer);
			this.saveTimer = null;
		}
		return remaining;
	}

	private taskSourceState(persisted = false): TaskEditorSourceState {
		return {
			description: persisted ? this.persistedDescription : this.description,
			checkbox: persisted ? this.persistedCheckbox : this.checkbox,
			tags: [...(persisted ? this.persistedTags : this.tags)],
			fieldValues: { ...(persisted ? this.persistedFieldValues : this.fieldValues) },
		};
	}

	protected async refreshTaskSource(): Promise<void> {
		const id = this.taskOperonId;
		if (!this.readSource || !id || this.disposed || this.persistInFlight || this.sourceComposing) return;
		const generation = ++this.sourceRefreshGeneration;
		try {
			const snapshot = await this.readSource(id);
			if (snapshot.file && this.recovery && this.recovery.file !== snapshot.file) return;
			if (this.disposed || this.persistInFlight || this.sourceComposing || generation !== this.sourceRefreshGeneration || id !== this.taskOperonId) return;
			// Picker callbacks still own their input. Re-evaluate on interaction end.
			if (this.workflowActionPickerClose || this.closeFilePropertyPicker || this.closeFilePropertyAddPicker || this.mobilePickerOpenDepth) return;
			const baseline = this.taskSourceState(true), draft = this.taskSourceState();
			const changed = this.editorChangedKeys(baseline, draft);
			const next = mergeTaskEditorSource(snapshot.state, draft, changed);
			const path = this.getCompactTextSourcePath();
			// A compact surface may be composing even before its draft callback fires.
			const nameKey = this.editsFileTaskTitle ? 'fileTaskDisplayTitle' : '_description';
			const nextName = this.editsFileTaskTitle ? next.fieldValues['fileTaskDisplayTitle'] ?? next.description : next.description;
			if (!changed.includes(nameKey) && this.descriptionCompactEditor?.setSourceValue(nextName, path) === 'conflict') return;
			if (!changed.includes('note') && this.noteCompactEditor?.setSourceValue(next.fieldValues['note'] ?? '', path) === 'conflict') return;
			this.description = next.description;
			this.checkbox = next.checkbox;
			this.tags = next.tags;
			this.fieldValues = next.fieldValues;
			if (this.descriptionInputEl && !changed.includes(nameKey)) this.descriptionInputEl.value = this.editableName;
			this.refreshFileTaskName();
			// A matching native draft is not a save acknowledgement for local edits.
			const pendingKeys = this.recovery ? this.acknowledgeMatchingDraft(snapshot, draft, changed) : changed;
			const persisted = mergeTaskEditorSource(snapshot.state, baseline, pendingKeys);
			this.persistedDescription = persisted.description;
			this.persistedCheckbox = persisted.checkbox;
			this.persistedTags = [...persisted.tags];
			this.persistedFieldValues = { ...persisted.fieldValues };
			const previousSourcePath = this.existingTask?.filePath ?? this.fileBodyContext?.filePath;
			this.syncExistingTaskCanonicalState(persisted);
			if (this.existingTask) {
				this.existingTask.filePath = snapshot.filePath;
				this.existingTask.lineNumber = snapshot.lineNumber;
			}
			if (this.fileBodyContext) {
				this.fileBodyContext.filePath = snapshot.filePath;
				this.fileBodyContext.targetLine = Math.max(0, snapshot.lineNumber - this.fileBodyContext.lineNumberOffset);
			}
			this.refreshWorkflowPickerSurfaceValues();
   this.updateMobileNoteVisibility();
			this.refreshSchedulingDraftControls();
			this.refreshMobileCoreButtons();
			this.refreshStatsCounters?.();
   if (this.recovery) {
				this.pendingSource = snapshot.state;
				this.renderPendingEdits();
			}
			if (previousSourcePath !== snapshot.filePath) this.rootEl?.dispatchEvent(new CustomEvent('operon-editor-source-location', { bubbles: true, detail: { operonId: this.taskOperonId, filePath: snapshot.filePath } }));
		} catch {
			// Keep the draft. The existing save path reports missing/ambiguous sources.
		}
	}

	async refreshAfterExternalSubtaskCreated(): Promise<void> {
		await this.refreshAfterExternalTaskMutation(true);
	}

	private async refreshAfterExternalTaskMutation(flushBeforeRefresh: boolean): Promise<void> {
		if (!this.mainPanelEl) return;

		if (flushBeforeRefresh) {
			const saved = await this.flushPendingEdits();
			if (!saved) return;
		}

		this.destroyCompactTextEditors();
		await this.refreshFileBodyDraftFromSource();
		this.destroyCompactTextEditors();
		this.syncTrackingFieldsFromIndex();
		this.schedulingDraftRefreshers.clear();
		this.refreshCorePinControl = null;
		this.scrollbarsObserver?.disconnect();
		this.scrollbarsObserver = null;
		this.refreshCoreTrackerControl = null;
		this.refreshEstimateReallocationControl = null;
		this.refreshTrackingSessionsSection = null;
		this.workflowActionsEl = null;
		this.workflowRowsEl = null;
		this.clearDesktopSubtaskLayout();
		this.closeFilePropertyPicker?.();
  this.closeFilePropertyAddPicker?.();
  this.filePropertyRows.clear();
  this.desktopPropertyRows.clear();
		this.workflowActionButtons.clear();
		this.closeActiveWorkflowActionPicker();
		this.workflowDraftSubtaskParentId = null;
		this.workflowDraftSubtaskIds = null;
		this.mobileCoreButtonRefreshers.clear();
		this.descriptionInputEl = null;
		this.noteInputEl = null;
		for (const el of this.bodyDropdowns) el.remove();
		this.bodyDropdowns = [];
		this.clearMobileCoreToolbarState();
		this.clearInitialDescriptionFocusTimers();

		this.closeStatsSubtasks?.();
		this.closeStatsSubtasks = null;
		this.refreshStatsCounters = null;
		cleanupOperonHoverTooltips(this.mainPanelEl);
		this.mainPanelEl.empty();
		if (this.usesMobileLayout) {
			this.renderMobileTaskEditorBody(this.mainPanelEl);
		} else {
			this.renderTaskEditorBody(this.mainPanelEl);
		}
		if (this.recovery) this.renderPendingEdits();
		this.applyThemeColor();
		if (!this.isPhone) this.updateSourceContextLayout();
		if (!this.usesMobileLayout) this.refreshCompactTextEditorLayouts();
		this.scheduleMobileCoreToolbarOverflowState();
	}

	beginCloseSave(): Promise<TaskEditorSaveOutcome> {
		if (this.saveTimer) {
			clearWindowTimeout(this.saveTimer);
			this.saveTimer = null;
		}
		if (!this.description.trim()) {
			return Promise.resolve({ ok: false, reason: 'description-required' });
		}
		if (!this.hasBeenEdited && !this.persistInFlight) {
			return Promise.resolve({ ok: true, status: 'no-change', clean: true });
		}
		return this.flushPendingEditsOutcome('close-save');
	}

	async prepareCloseSave(): Promise<TaskEditorSaveOutcome> {
		if (this.isNewTask && !this.hasBeenEdited && !this.description.trim()) {
			return { ok: true, status: 'no-change', clean: true };
		}
		if (this.restored && !this.persistInFlight) return { ok: false, reason: 'write-rejected' };
		const outcome = await this.beginCloseSave();
		if (!this.canRetainDraft && !outcome.ok && outcome.reason === 'description-required') {
			new Notice(t('notifications', 'taskDescriptionRequired'));
			this.focusDescriptionField();
		}
		return outcome;
	}

	/**
	 * Cleanup: clear timers. Call when the container is being torn down.
	 */
	destroy(options: { skipCloseSave?: boolean } = {}): void {
		if (this.canRetainDraft && !this.disposed) this.parkEditorDraft();
		this.sourceRefreshGeneration++;
		this.rootEl?.removeEventListener('compositionstart', this.sourceCompositionStart, true);
		this.rootEl?.removeEventListener('compositionend', this.sourceCompositionEnd);
		this.rootEl?.removeEventListener('focusout', this.sourceInteractionEnd);
		this.rootEl?.removeEventListener(TASK_EDITOR_MOBILE_PICKER_CLOSE_EVENT, this.sourceInteractionEnd);
		this.cleanupInteractionState?.();
		this.cleanupInteractionState = null;
		let closeSave: Promise<TaskEditorSaveOutcome> | null = null;
		if (!options.skipCloseSave && !this.restored && this.hasBeenEdited && this.description.trim()) {
			this.destroyCloseSaveInFlight = true;
			closeSave = this.beginCloseSave().finally(() => {
				this.destroyCloseSaveInFlight = false;
			});
		}
		this.closeStatsSubtasks?.();
		this.closeStatsSubtasks = null;
		this.refreshStatsCounters = null;
		if (this.rootEl) {
			closeFloatingPanelsForRoot(this.rootEl);
			cleanupOperonHoverTooltips(this.rootEl);
		}
		this.closeFilePropertyPicker?.();
  this.closeFilePropertyAddPicker?.();
  this.filePropertyCleanup?.();
  this.filePropertyCleanup = null;
  this.filePropertyRoot = null;
  this.desktopLayout = null;
  this.desktopPropertyGroups.clear();
  this.additionalPropertyAdd = null;
  this.additionalPropertyKeys = [];
  this.filePropertyGeneration++;
  this.disposed = true;
  this.refreshQuickFinishControl = null;
		this.checkboxSaveListenerController.abort();
		this.stopLayoutMigration?.(); this.stopLayoutMigration = null;
  this.layoutWindow?.removeEventListener('resize', this.mobileResizeHandler);
		this.pinnedCacheUnsubscribe?.();
		this.pinnedCacheUnsubscribe = null;
		this.trackerUnsubscribe?.();
		this.trackerUnsubscribe = null;
		this.indexUpdatesUnsubscribe?.();
		this.indexUpdatesUnsubscribe = null;
		this.unregisterSourceContextViewportListener();
		this.schedulingDraftRefreshers.clear();
		this.mobileCoreButtonRefreshers.clear();
		this.refreshCorePinControl = null;
		this.scrollbarsObserver?.disconnect();
		this.scrollbarsObserver = null;
		this.refreshCoreTrackerControl = null;
		this.refreshEstimateReallocationControl = null;
		this.workflowActionsEl = null;
		this.workflowRowsEl = null;
		this.clearDesktopSubtaskLayout();
		this.closeFilePropertyPicker?.();
  this.closeFilePropertyAddPicker?.();
  this.filePropertyRows.clear();
  this.desktopPropertyRows.clear();
		this.workflowActionButtons.clear();
		this.closeActiveWorkflowActionPicker();
		this.workflowDraftSubtaskParentId = null;
		this.workflowDraftSubtaskIds = null;
		for (const el of this.bodyDropdowns) el.remove();
		this.bodyDropdowns = [];
		this.refreshTrackingSessionsSection = null;
		this.destroyCompactTextEditors();
		this.mobileNoteWrapEl = null;
		this.mobilePickerOpenDepth = 0;
		this.clearMobilePickerCloseFrame();
		this.clearMobileCoreToolbarState();
		this.mainPanelEl = null;
		this.shellEl = null;
		this.rootEl?.removeEventListener(TASK_EDITOR_MOBILE_PICKER_OPEN_EVENT, this.mobilePickerOpenHandler);
		this.rootEl?.removeEventListener(TASK_EDITOR_MOBILE_PICKER_CLOSE_EVENT, this.mobilePickerCloseHandler);
		this.rootEl = null;
		this.descriptionInputEl = null;
		this.noteInputEl = null;
		this.clearInitialDescriptionFocusTimers();

  const cleanupDraft = this.draftPropertiesCleanup; this.draftPropertiesCleanup = undefined;
  if (closeSave) void closeSave.then(cleanupDraft, cleanupDraft);
  else cleanupDraft?.();

		if (this.saveTimer) {
			clearWindowTimeout(this.saveTimer);
			this.saveTimer = null;
		}
	}

	private prepareBodyDropdown(dropdown: HTMLElement): void {
		dropdown.addClass('operon-task-editor-body-dropdown');
		dropdown.ownerDocument.body.appendChild(dropdown);
		this.bodyDropdowns.push(dropdown);
	}

	private positionBodyDropdown(dropdown: HTMLElement, anchor: HTMLElement, gap = 4): void {
		const rect = anchor.getBoundingClientRect();
		positionFloatingElement(dropdown, rect, {
			gap,
			matchWidth: rect.width,
		});
	}

	protected registerSchedulingDraftRefresher(refresh: () => void): void {
		this.schedulingDraftRefreshers.add(refresh);
	}

	protected refreshSchedulingDraftControls(): void {
		for (const refresh of this.schedulingDraftRefreshers) {
			refresh();
		}
	}

	// --- Renderers ---

	private getProgressDescendantTasks(operonId: string): IndexedTask[] {
		const descendants: IndexedTask[] = [];
		for (const descendantId of this.indexer.secondary.getAllDescendantIds(operonId)) {
			if (descendantId === operonId) continue;
			const task = this.indexer.getTask(descendantId);
			if (task) descendants.push(task);
		}
		return descendants;
	}

	private renderDescriptionNoteSection(container: HTMLElement, id: 'description' | 'notes'): void {
		const { group, header } = createEditorTextSection(container, id, this.desktopSectionLabel(id));
		if (id === 'description') {
			const actions = header.createDiv('operon-task-editor-workflow-actions operon-editor-description-actions');
			this.renderQuickFinishButton(actions);
			this.renderProjectSerialControl(actions);
			this.renderCopyOperonIdButton(actions);
			this.renderDescription(group, false);
		} else { this.renderNote(group, false); this.notePropertyGroup = group; }
	}

	private renderDescription(container: HTMLElement, showLabel = true): void {
		const setting = new Setting(container);
		if (showLabel) setting.setName(t('taskEditor', 'description'));
		const host = setting.controlEl.createDiv(
			'operon-task-editor-compact-text-host is-description',
		);
		this.descriptionCompactHostEl = host;
		this.descriptionCompactEditor?.destroy();
		this.descriptionCompactEditor = createCompactMarkdownEditorSurface(host, {
			onCompositionSettled: this.sourceCompositionEnd,
			app: this.app,
			sourceValue: this.editableName,
			sourcePath: this.getCompactTextSourcePath(),
			placeholder: t('taskEditor', 'descriptionPlaceholder'),
			ariaLabel: t('taskEditor', 'description'),
			onTextareaLayout: textarea => this.autoSizeCompactTextarea(textarea),
			onUserChange: draft => {
				const value = draft.persistableValue;
				if (value === this.editableName) return;
				this.setEditableName(value);
				this.markEdited();
				this.refreshCoreTrackerControl?.();
				this.refreshTrackingSessionsSection?.();
			},
			onIntent: intent => this.handleCompactTextEditorIntent('description', intent),
		});
		setting.settingEl.addClass('operon-description-setting');
		if (!showLabel) setting.settingEl.addClass('operon-editor-text-field-setting');
		this.renderFileTaskNameControls(container);
	}

	private get editsFileTaskTitle(): boolean {
		return this.settings.fileTaskDisplayTitleEnabled && !!this.onRenameFileTask;
	}

	private get editableName(): string {
		return this.editsFileTaskTitle ? this.fieldValues['fileTaskDisplayTitle'] ?? this.description : this.description;
	}

	private setEditableName(value: string): void {
		if (this.editsFileTaskTitle) {
			if (value !== this.fieldValues['fileTaskDisplayTitle']) {
				this.fileTaskTitleRevision++;
				this.renderFileTaskNameRow();
			}
			this.fieldValues['fileTaskDisplayTitle'] = value;
		}
		else this.description = value;
	}

	private renderFileTaskNameControls(container: HTMLElement): void {
		if (!this.editsFileTaskTitle) return;
		this.fileTaskNameRow = new Setting(container);
		this.fileTaskNameRow.settingEl.addClass('operon-file-task-name-row');
		this.fileRowLabel = this.fileTaskNameRow.descEl;
		this.refreshFileTaskName();
		this.renderFileTaskNameRow();
	}

	private renderFileTaskNameRow(): void {
		const row = this.fileTaskNameRow;
		if (!row) return;
		this.fileTaskRenameVisible = false;
		row.settingEl.removeClass('is-renaming');
		row.settingEl.style.removeProperty('--operon-file-task-name-value-height');
		row.setName(t('taskEditor', 'fileTaskFile'));
		row.setDesc(this.fileRowFile?.name ?? '');
		row.controlEl.empty();
	}

	private renderFileTaskRenameRow(
		suggestion: FileTaskRenameSuggestion,
		canCommit: () => boolean,
	): void {
		const row = this.fileTaskNameRow;
		if (!row || !canCommit()) return;
		const valueHeight = row.descEl.getBoundingClientRect().height;
		if (valueHeight > 0) {
			row.settingEl.style.setProperty('--operon-file-task-name-value-height', `${valueHeight}px`);
		}
		this.fileTaskRenameVisible = true;
		row.settingEl.addClass('is-renaming');
		row.setName(t('taskEditor', 'fileTaskFile'));
		row.descEl.empty();
		row.controlEl.empty();
		renderFileTaskRenameControls(row.descEl, suggestion, {
			variant: 'editor-row',
			currentFilename: this.fileRowFile?.name ?? '',
			rename: filename => this.renameFileTask(filename, canCommit),
			dismiss: () => {
				if (canCommit()) this.renderFileTaskNameRow();
			},
		});
	}

	private refreshFileTaskName(): void {
		const path = this.getCurrentIndexedTask()?.primary.filePath ?? this.existingTask?.filePath;
		const file = path ? this.app.vault.getAbstractFileByPath(path) : null;
		if (file instanceof TFile) this.fileRowFile = file;
		if (!this.fileTaskRenameVisible) this.fileRowLabel?.setText(this.fileRowFile?.name ?? '');
	}

	private async renameFileTask(filename: string, canCommit?: () => boolean): Promise<void> {
		if (canCommit && !canCommit()) throw new Error(t('taskEditor', 'fileTaskRenameFailed'));
		await this.onRenameFileTask?.(filename);
		const current = this.getCurrentIndexedTask();
		if (!current) return;
		this.description = current.description;
		this.persistedDescription = current.description;
		if (this.existingTask) {
			this.existingTask.description = current.description;
			this.existingTask.filePath = current.primary.filePath;
		}
		if (this.fileBodyContext) this.fileBodyContext.filePath = current.primary.filePath;
		this.refreshFileTaskName();
		this.descriptionCompactEditor?.setSourceValue(this.editableName, current.primary.filePath);
		if (this.descriptionInputEl) this.descriptionInputEl.value = this.editableName;
	}

	private resolveTaskSelectionIcon(fieldKey: 'parentTask' | 'subtasks' | 'blocking' | 'blockedBy'): string {
		const configured = getConfiguredKeyMappingIcon(fieldKey, this.settings.keyMappings);
		if (configured) return configured;
		switch (fieldKey) {
			case 'parentTask':
			case 'blocking':
			case 'blockedBy':
				return this.resolveCompactChipIcon(fieldKey);
			case 'subtasks':
				return 'list-tree';
		}
	}

	private createTaskSelectionChip(
		label: string,
		icon: string,
		removeLabel: string,
		onRemove: () => void,
	): HTMLElement {
		const chip = createInlineTaskCompactChipElement({
			key: 'contexts',
			label,
			icon,
			iconOnly: false,
			interactive: false,
			colorRole: 'default',
			linkTarget: null,
		}, 'operon-editor-compact-selection-chip', { forceFull: true });
		this.bindTruncatedTextTooltip(chip.querySelector<HTMLElement>('.operon-inline-compact-chip-label'));
		const removeButton = chip.ownerDocument.win.createEl('button');
		removeButton.type = 'button';
		removeButton.className = 'operon-editor-compact-selection-chip-remove';
		setIcon(removeButton, 'x');
		setAccessibleLabelWithoutTooltip(removeButton, removeLabel);
		removeButton.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); this.focusClearedProperty(chip); onRemove(); });
		chip.appendChild(removeButton);
		return chip;
	}

	private renderTaskSelectionChips(
		container: HTMLElement,
		fieldKey: 'parentTask' | 'subtasks' | 'blocking' | 'blockedBy',
		operonIds: string[],
		onRemove: (operonId: string) => void,
	): void {
		container.replaceChildren();
		container.classList.toggle('is-empty', operonIds.length === 0);
		const icon = this.resolveTaskSelectionIcon(fieldKey);
		for (const operonId of operonIds) {
			const task = this.indexer.getTask(operonId);
			const label = task?.description?.trim() || operonId;
			const chip = this.createTaskSelectionChip(
				label,
				icon,
				t('taskEditor', 'removeValue', { value: label }),
				() => onRemove(operonId),
			);
			if (fieldKey === 'blockedBy') {
				chip.dataset.blockedById = operonId;
				this.applyBlockedBySelectionState(chip, operonId);
			}
			container.appendChild(chip);
		}
	}

	private applyBlockedBySelectionState(chip: HTMLElement, operonId: string): void {
		const state = resolveBlockedByVisualStateForId(
			operonId,
			id => this.indexer.getTask(id),
			this.settings.pipelines,
		);
		const color = resolveBlockedByVisualStateColor(state);
		chip.dataset.blockedByState = state;
		if (color) chip.style.setProperty('--operon-blocked-by-state-color', color);
	}

	private refreshRenderedBlockedBySelectionStates(): void {
		for (const chip of Array.from(this.rootEl?.querySelectorAll<HTMLElement>('[data-blocked-by-id]') ?? [])) {
			const operonId = chip.dataset.blockedById?.trim();
			if (operonId) this.applyBlockedBySelectionState(chip, operonId);
		}
	}

	private collectAncestorIds(operonId: string): string[] {
		const ancestorIds: string[] = [];
		let currentId = operonId.trim();
		let depth = 0;
		while (currentId && depth < 20) {
			const task = this.indexer.getTask(currentId);
			const parentId = task?.fieldValues['parentTask']?.trim() ?? '';
			if (!parentId) break;
			ancestorIds.push(parentId);
			currentId = parentId;
			depth += 1;
		}
		return ancestorIds;
	}

	private getProgressSectionState(): EditorProgressSectionState | null {
		const operonId = this.existingTask?.operonId;
		if (!operonId) return null;

		const indexedTask = this.indexer.getTask(operonId);
		const statsProgress = indexedTask ? resolveTaskEditorProgressFromStats(indexedTask.fieldValues) : null;
		const hasDirectChildren = !statsProgress && this.indexer.secondary.getChildIds(operonId).size > 0;
		const allDesc = statsProgress || !hasDirectChildren ? [] : this.getProgressDescendantTasks(operonId);
		const hasSubtasks = statsProgress?.hasSubtasks ?? allDesc.length > 0;
		const total = statsProgress?.total ?? allDesc.length;
		const done = statsProgress?.done ?? allDesc.filter(c => c.checkbox === 'done').length;
		const progressPct = statsProgress?.progressPct ?? (total > 0 ? Math.round((done / total) * 100) : 0);
		const checkboxTotal = Math.max(0, indexedTask?.plainCheckboxProgress?.total ?? 0);
		const checkboxDone = Math.min(Math.max(0, indexedTask?.plainCheckboxProgress?.completed ?? 0), checkboxTotal);
		const checkboxProgressPct = checkboxTotal > 0 ? Math.round((checkboxDone / checkboxTotal) * 100) : 0;
		const hasPlainCheckboxes = checkboxTotal > 0;

		const ownDuration = Math.max(0, parseInt(indexedTask?.fieldValues['duration'] ?? this.fieldValues['duration'] ?? '0', 10) || 0);
		const indexedTotalDuration = Math.max(0, parseInt(indexedTask?.fieldValues['totalDuration'] ?? '0', 10) || 0);
		const subtaskDuration = hasSubtasks ? Math.max(0, indexedTotalDuration - ownDuration) : 0;
		const totalDuration = Math.max(indexedTotalDuration, ownDuration + subtaskDuration, ownDuration);
		const ownEstimate = Math.max(0, parseInt(indexedTask?.fieldValues['estimate'] ?? this.fieldValues['estimate'] ?? '0', 10) || 0);
		const indexedTotalEstimate = Math.max(0, parseInt(indexedTask?.fieldValues['totalEstimate'] ?? '0', 10) || 0);
		const subtaskEstimate = hasSubtasks ? Math.max(0, indexedTotalEstimate - ownEstimate) : 0;
		const totalEstimate = Math.max(indexedTotalEstimate, ownEstimate + subtaskEstimate, ownEstimate);
		const hasAnyTimeData = [
			ownDuration,
			subtaskDuration,
			totalDuration,
			ownEstimate,
			subtaskEstimate,
			totalEstimate,
		].some(value => value > 0);

		// Count each descendant's own contribution, never its rolled-up child totals.
		const timeDescendants = hasSubtasks && hasAnyTimeData
			? (statsProgress ? this.getProgressDescendantTasks(operonId) : allDesc)
			: [];
		let trackedSubtaskCount = 0;
		let estimatedSubtaskCount = 0;
		for (const descendant of timeDescendants) {
			if (parseInt(descendant.fieldValues['duration'] ?? '0', 10) > 0) trackedSubtaskCount++;
			if (parseInt(descendant.fieldValues['estimate'] ?? '0', 10) > 0) estimatedSubtaskCount++;
		}

		if (!hasSubtasks && !hasAnyTimeData && !hasPlainCheckboxes) return null;

		return {
			hasSubtasks,
			done,
			total,
			progressPct,
			hasPlainCheckboxes,
			checkboxDone,
			checkboxTotal,
			checkboxProgressPct,
			ownDuration,
			subtaskDuration,
			trackedSubtaskCount,
			totalDuration,
			ownEstimate,
			subtaskEstimate,
			estimatedSubtaskCount,
			totalEstimate,
			hasAnyTimeData,
		};
	}

	private renderTimeSummarySection(container: HTMLElement, state: EditorProgressSectionState | null): void {
		const summary = container.createDiv('operon-editor-time-summary');
		this.renderStatsHeader(summary, state);
	}

	private renderTimeSummaryCards(summary: HTMLElement, state: EditorProgressSectionState | null): void {
		summary.querySelector('.operon-editor-time-summary-cards')?.remove();
		if (!state) return;
		const cards = summary.createDiv('operon-editor-time-summary-cards');
		for (const [kind, label, own, subtasks, total, contributorCount] of [
			['duration', t('filterSets', 'fieldTrackedOn'), state.ownDuration, state.subtaskDuration, state.totalDuration, state.trackedSubtaskCount],
			['estimate', t('settings', 'chipEstimate'), state.ownEstimate, state.subtaskEstimate, state.totalEstimate, state.estimatedSubtaskCount],
		] as const) {
			if (total <= 0) continue;
			const card = cards.createDiv(`operon-editor-time-card is-${kind}`);
			const heading = card.createDiv('operon-editor-time-card-heading');
			heading.createSpan({ cls: 'operon-editor-time-card-label', text: label });
			heading.createSpan({ cls: 'operon-editor-time-card-total', text: formatDurationHuman(total, 'minutes') });
			const breakdown = card.createDiv('operon-editor-time-card-breakdown');
			for (const [scope, name, seconds] of [
				['own', t('taskEditor', 'timeOwn'), own],
				['subtasks', t('taskEditor', 'progressSubtasksCount', { count: String(contributorCount) }), subtasks],
			] as const) {
				const item = breakdown.createSpan(`operon-editor-time-card-scope is-${scope}`);
				item.createSpan({ text: name });
				item.createSpan({ cls: 'operon-editor-time-card-value', text: kind === 'estimate' && seconds === 0 ? '—' : formatDurationHuman(seconds, 'minutes') });
			}
			// Each bar shows its own composition, never a remaining-estimate segment.
			const bar = card.createDiv({ cls: 'operon-editor-time-card-bar', attr: { 'aria-hidden': 'true' } });
			const sum = own + subtasks;
			const ownPercent = sum > 0 ? Math.max(0, Math.min(100, own / sum * 100)) : 0;
			bar.setCssProps({ '--operon-stats-own-share': `${ownPercent}%` });
			bar.createSpan('operon-editor-time-card-bar-own');
			bar.createSpan('operon-editor-time-card-bar-subtasks');
			bar.hidden = sum === 0;
		}
		if (!cards.childElementCount) cards.remove();
	}

	private renderStatsHeader(summary: HTMLElement, state: EditorProgressSectionState | null): void {
		const header = summary.createDiv('operon-editor-desktop-group-header operon-editor-stats-header');
		const title = header.createEl('h6', { text: this.desktopSectionLabel('stats'), cls: 'operon-editor-core-title-badge operon-editor-desktop-group-title', attr: { tabindex: '0' } });
		const actions = header.createDiv('operon-editor-stats-actions');
		const makeCounter = (kind: 'subtasks' | 'checkboxes', name: string, label: string, open: (anchor: HTMLElement) => void) => {
			const button = actions.createEl('button', { cls: `operon-editor-stats-counter is-${kind}`, attr: { type: 'button' } });
			const ring = button.createSpan({ cls: 'operon-editor-stats-counter-ring', attr: { 'aria-hidden': 'true' } });
			const text = button.createSpan('operon-editor-stats-counter-value');
			button.addEventListener('click', () => { if (!this.disposed) open(button); });
			return { button, ring, text, name, label, tooltip: '' };
		};
		const subtasks = makeCounter('subtasks', t('taskEditor', 'subtasks'), t('filterSets', 'dynamicSubtasksFilterTitle'), anchor => {
			runAsyncAction('task editor stats subtasks open failed', async () => {
				const id = this.getCurrentOperonId();
				if (!id) return;
				this.closeStatsSubtasks?.();
				this.closeStatsSubtasks = this.onOpenSubtasksStats?.(id, anchor) ?? null;
			});
		});
		const checkboxes = makeCounter('checkboxes', t('settings', 'contextualMenuActionCheckboxes'), t('taskEditor', 'showCheckboxes'), anchor => {
			runAsyncAction('task editor stats checkboxes open failed', () => this.openTaskEditorCheckboxPopover(anchor));
		});
		let timeSignature: string | null = null;
		const render = (next: EditorProgressSectionState | null) => {
			const focused = summary.ownerDocument.activeElement;
			summary.hidden = !next || !(next.hasSubtasks || next.hasPlainCheckboxes || next.totalDuration > 0 || next.totalEstimate > 0);
			if (summary.parentElement?.hasClass('operon-task-editor-section-host')) summary.parentElement.hidden = summary.hidden;
			const nextTimeSignature = JSON.stringify(next && [next.trackedSubtaskCount, next.estimatedSubtaskCount, next.ownDuration, next.subtaskDuration, next.totalDuration, next.ownEstimate, next.subtaskEstimate, next.totalEstimate]);
			if (timeSignature !== nextTimeSignature) {
				timeSignature = nextTimeSignature;
				this.renderTimeSummaryCards(summary, next);
			}
			for (const [control, available, done, total, percent, labelKey] of [
				[subtasks, next?.hasSubtasks, next?.done ?? 0, next?.total ?? 0, next?.progressPct ?? 0, 'progressSubtasksCount'],
				[checkboxes, next?.hasPlainCheckboxes, next?.checkboxDone ?? 0, next?.checkboxTotal ?? 0, next?.checkboxProgressPct ?? 0, 'progressCheckboxesCount'],
			] as const) {
				control.button.hidden = !available;
				control.text.setText(`${percent}% ${control.name}`);
				control.ring.setCssProps({ '--operon-stats-progress': `${Math.max(0, Math.min(100, percent))}%` });
				const counts = `${t('taskEditor', 'progressDoneCount', { count: String(done) })} / ${t('taskEditor', labelKey, { count: String(total) })}`;
				const tooltip = `${control.label}\n${counts}`;
				if (control.tooltip !== tooltip) {
					this.bindTaskEditorTooltip(control.button, tooltip);
					control.tooltip = tooltip;
				}
				setAccessibleLabelWithoutTooltip(control.button, `${counts} · ${percent}%`);
			}
			subtasks.button.disabled = !this.onOpenSubtasksStats;
			if (!next?.hasSubtasks) {
				this.closeStatsSubtasks?.();
				this.closeStatsSubtasks = null;
			}
			if ((summary.hidden && focused && summary.contains(focused)) || [subtasks.button, checkboxes.button].some(button => button === focused && button.hidden)) {
				const target = [subtasks.button, checkboxes.button].find(button => !button.hidden && !button.disabled);
				if (target) target.focus({ preventScroll: true });
				else if (!summary.hidden) title.focus({ preventScroll: true });
				else this.focusDescriptionField(false);
			}
		};
		render(state);
		this.refreshStatsCounters = () => { if (!this.disposed && summary.isConnected) render(this.getProgressSectionState()); };
	}

	private renderDesktopPropertyGroups(host: (id: TaskEditorSectionId) => HTMLElement, layout: TaskEditorLayout): void {
		this.desktopPropertyGroups.clear();
		const container = host('commands');
		const commands = container.createDiv('operon-editor-group operon-editor-desktop-commands');
		const header = commands.createDiv('operon-editor-desktop-group-header');
		header.createDiv({ text: this.desktopSectionLabel('commands'), cls: 'operon-editor-core-title-badge operon-editor-desktop-group-title' });
		const actions = header.createDiv('operon-editor-core-actions operon-task-editor-workflow-actions');
		this.renderCoreActionButtons(actions);
		this.renderRemoveControl(actions);

		const commandsById = new Map(Array.from(actions.children, node => [(node as HTMLElement).dataset.editorCommand, node]));
		for (const id of layout.commandOrder) {
			const node = commandsById.get(id);
			if (node) actions.appendChild(node);
		}

		const items = this.getRenderableWorkflowPickerItems().filter(item => !this.isNativeCustomProperty(item.key));
		const keys = new Set([...items.map(item => item.key), ...DESKTOP_CORE_FIELDS]);
		const placed = new Map<TaskEditorSectionId, Array<{ key: string; rank: number }>>();
		for (const key of keys) {
			const { section, rank } = layout.position({ kind: 'mapped', key });
			const group = placed.get(section) ?? [];
			group.push({ key, rank });
			placed.set(section, group);
		}
		for (const { id } of layout.groups) {
			const root = host(id);
			root.addClass('operon-editor-desktop-properties', 'operon-task-editor-workflow-values');
			const fields = placed.get(id) ?? [];
			fields.sort((left, right) => left.rank - right.rank);
			this.desktopPropertyGroups.set(id, this.renderDesktopPropertyGroup(root, id, fields));
			if (id === 'additional') this.additionalPropertyKeys = fields.map(field => field.key);
		}
		this.mountDesktopFileProperties(this.desktopPropertyGroups.get('additional')!.group);
		this.refreshDesktopPropertyRows();
	}

 private notePropertyGroup: HTMLElement | null = null;
 private editorChangedKeys(before: TaskEditorSourceState, after: TaskEditorSourceState): string[] {
  return [...new Set([...taskEditorChangedKeys(before, after), ...(this.scheduledEdit ? ['dateScheduled'] : []), ...(this.restoredKeys ?? []), ...this.removedMappedProperties.keys(), ...this.removedInlineProperties.keys(), ...(this.conflicts ?? []).flatMap(group => group.keys)])];
 }

 private mappedPropertyBaselines: Record<string, EditorMappedProperty> = {};
 private readonly removedMappedProperties = new Map<string, FileTaskPropertyChange>();
 private readonly removedInlineProperties = new Map<string, InlinePropertyChange>();
 private hasSourceProperty(key: string): boolean {
  if (this.removedMappedProperties.has(key) || this.removedInlineProperties.has(key)) return false;
  return !!this.mappedPropertyBaselines[key] || !!this.existingTask?.fields.some(field => field.key === key);
 }
 private canRemoveMappedProperty(key: string): boolean {
  // A clear and a property deletion are separate actions with separate expected values.
  if (key === 'dateScheduled' && this.scheduledEdit) return false;
  if (this.hasWorkflowPickerValue(key) || !this.hasSourceProperty(key)) return false;
  const changed = key === 'tags' ? this.persistedTags.length > 0 : !!this.persistedFieldValues[key]?.trim();
  const property = this.mappedPropertyBaselines[key];
  if (property) return changed || isEmptyFilePropertyValue(property.expected.value);
  const field = this.existingTask?.fields.find(item => item.key === key);
  return this.fileBodyContext?.format === 'inline' && !!field && (changed || !field.value.trim()) && !!editorMappedProperties({ [field.sourceKey]: null }, this.settings.keyMappings, {}, this.settings.inlinePropertyDefinitions)[key];
 }
 private removeMappedProperty(key: string): void {
  if (!this.canRemoveMappedProperty(key)) return;
  const property = this.mappedPropertyBaselines[key];
  if (property) {
   this.removedMappedProperties.set(key, { propertyName: property.name, mappedKey: key, expected: property.expected, value: null, remove: true });
  } else if (this.fileBodyContext?.format === 'inline') {
   const field = this.existingTask?.fields.find(item => item.key === key);
   const eligible = field && editorMappedProperties({ [field.sourceKey]: null }, this.settings.keyMappings, {}, this.settings.inlinePropertyDefinitions)[key];
   if (!field || !eligible) return;
   this.removedInlineProperties.set(key, { sourceName: field.sourceKey, mappedKey: key, type: eligible.type, expected: { present: true, rawValue: field.rawValue }, mutation: { kind: 'remove' } });
  } else return;
  this.markEdited(); this.refreshWorkflowPickerSurfaceValues(); this.updateMobileNoteVisibility();
  const target = this.workflowActionButtons.get(key) ?? this.additionalPropertyAdd;
  if (target?.isConnected) target.focus({ preventScroll: true });
  else this.focusDescriptionField(false);
 }
 private updateMappedPropertyRemoval(key: string, row: HTMLElement): void {
  this.updateEmptyPropertyRemoval(row, this.getWorkflowPickerLabel(key), this.canRemoveMappedProperty(key), () => this.removeMappedProperty(key));
 }

 private getInlinePropertyChanges(): InlinePropertyChange[] {
  for (const key of this.removedInlineProperties.keys()) if (this.hasWorkflowPickerValue(key)) this.removedInlineProperties.delete(key);
  return [...this.removedInlineProperties.values(), ...Array.from(this.fileProperties, ([sourceName, entry]): InlinePropertyChange | null => {
   if (!entry.inline || entry.pending || !entry.baseline || !isSupportedRawYamlPropertyValue(entry.value)
    || !entry.remove && rawYamlPropertyExpectationsEqual(entry.baseline, { present: true, value: entry.value })) return null;
   return { sourceName, type: entry.inline.type, expected: { present: entry.inline.present, rawValue: entry.inline.rawValue },
    ...(entry.inline.type === 'datetime' && entry.inline.rawValue?.trim()[10] === ' ' ? { allowSpaceDatetime: true } : {}),
    mutation: entry.remove ? { kind: 'remove' } : { kind: 'set', value: (Array.isArray(entry.value) ? [...entry.value] : entry.value) as VaultPropertyValue } };
  }).filter((change): change is InlinePropertyChange => change !== null)];
 }

 private getFilePropertyChanges(preserveEmpty = false): FileTaskPropertyChange[] {
  const mapped: FileTaskPropertyChange[] = [];
  for (const [key, property] of Object.entries(this.mappedPropertyBaselines)) {
   if (this.hasWorkflowPickerValue(key)) { this.removedMappedProperties.delete(key); continue; }
   const removed = this.removedMappedProperties.get(key);
   if (removed) mapped.push(removed);
   else if (preserveEmpty && isEmptyFilePropertyValue(property.expected.value) || (this.fieldValues[key] ?? '') !== (this.persistedFieldValues[key] ?? '') || key === 'tags' && this.tags.join() !== this.persistedTags.join()) {
    mapped.push({ propertyName: property.name, mappedKey: key, expected: property.expected, value: isEmptyFilePropertyValue(property.expected.value) ? property.expected.value ?? null : null });
   }
  }
  return [...mapped, ...Array.from(this.fileProperties, ([propertyName, entry]): FileTaskPropertyChange | null => {
   if (entry.inline || entry.pending || !entry.baseline || !isSupportedRawYamlPropertyValue(entry.value) || !entry.remove && rawYamlPropertyExpectationsEqual(entry.baseline, { present: true, value: entry.value })) return null;
   return { propertyName, preserveSource: true, ...(entry.remove ? { remove: true } : {}), expected: { ...entry.baseline, value: Array.isArray(entry.baseline.value) ? [...entry.baseline.value] : entry.baseline.value }, value: Array.isArray(entry.value) ? [...entry.value] : entry.value, nativeType: entry.field.type as InlinePropertyType };
  }).filter((change): change is FileTaskPropertyChange => change !== null)];
 }

 private mountDesktopFileProperties(root: HTMLElement): void {
  if (this.isNewTask || !this.fileBodyContext) return;
  this.filePropertyRoot = root.createDiv('operon-editor-desktop-file-properties');
  if (!this.filePropertyCleanup) {
   this.filePropertyCleanup = getNativePropertyIndex(this.app).subscribe(() => {
    if (!this.disposed) void this.refreshDesktopFileProperties();
   });
  }
  void this.refreshDesktopFileProperties();
 }

 protected refreshDesktopFileProperties(): Promise<void> {
  const endProperties = this.openingTrace?.span('properties');
  this.initialFileProperties = this.loadDesktopFileProperties();
  if (endProperties) void this.initialFileProperties.then(endProperties, endProperties);
  return this.initialFileProperties;
 }

 private async loadDesktopFileProperties(): Promise<void> {
  const root = this.filePropertyRoot;
  if (!root || this.disposed) return;
  const generation = ++this.filePropertyGeneration;
  const task = this.getCurrentIndexedTask();
  try {
   if (!task || this.indexer.hasDuplicateOperonIdConflict(task.operonId)) throw new Error('invalid-file-task');
   const index = getNativePropertyIndex(this.app);
   index.configure(this.settings);
   root.setAttribute('aria-busy', String(!index.isReady([task])));
   if (!index.isReady([task]) && !root.children.length) root.createDiv({ text: t('errors', 'taskCard_loading'), cls: 'operon-editor-desktop-file-loading' });
   await index.ensure([task]);
   if (generation !== this.filePropertyGeneration || this.disposed || root !== this.filePropertyRoot) return;
   root.removeAttribute('aria-busy');
   const snapshot = index.getTask(task, this.editorPropertySamples ??= inferVaultPropertyEditorTypes(this.app));
   if (!snapshot.available) throw new Error('unverified-task-properties');
   root.querySelector('.operon-editor-desktop-file-loading')?.remove();
   const next = new Map<string, EditorFileProperty>();
   for (const property of snapshot.properties.values()) {
    const name = property.sourceName;
    const type = property.type ?? 'text';
    next.set(name, { field: this.nativePropertyField(name, type),
     ...(property.inline ? { inline: property.inline } : {}),
     baseline: isSupportedRawYamlPropertyValue(property.value) ? { present: property.present, value: property.value } : null, value: property.value,
     readonly: !!property.reason, readOnlyReason: property.reason });
   }
   // Preserve dirty baselines, active input, and submitted versions across source refreshes.
   for (const [name, previous] of this.fileProperties) {
    if (previous.pending && previous.headerSelected && !next.has(name)) {
     const { type, reason } = this.resolveNativeEditorCandidate(name, previous.value);
     next.set(name, { ...previous, readonly: !!reason, readOnlyReason: reason,
      field: this.nativePropertyField(name, type), ...(previous.inline ? { inline: { ...previous.inline, type } } : {}) });
     continue;
    }
    const dirty = previous.remove || previous.pending || this.filePropertyPickerName === name || this.submittedFileProperties.has(name)
     || previous.baseline && isSupportedRawYamlPropertyValue(previous.value)
      && !rawYamlPropertyExpectationsEqual(previous.baseline, { present: true, value: previous.value });
    if (dirty) next.set(name, { ...previous, ...(next.has(name) ? { readonly: next.get(name)!.readonly, readOnlyReason: next.get(name)!.readOnlyReason, field: next.get(name)!.field } : {}) });
   }
   if (!this.usesMobileLayout && this.desktopLayout) for (const name of this.desktopLayout.assignedPropertyNames) {
    const reference = this.desktopLayout.referenceForName(name);
    const key = reference.kind === 'mapped' ? reference.key : name;
    if (this.workflowActionButtons.has(key) || reference.kind === 'mapped' && !this.isNativeCustomProperty(key)) continue;
    if ([...next.keys()].some(existing => this.desktopLayout!.identify(this.desktopLayout!.referenceForName(existing)) === this.desktopLayout!.identify(reference))) continue;
    const { type, reason } = this.resolveNativeEditorCandidate(name);
    next.set(name, { field: this.nativePropertyField(name, type), value: null, baseline: { present: false, value: undefined },
     pending: true, headerSelected: true, readonly: !!reason, readOnlyReason: reason,
     ...(this.fileBodyContext?.format === 'inline' ? { inline: { sourceName: name, type, present: false, state: 'missing' as const } } : {}) });
   }
   const same = !this.filePropertyUnavailable && next.size === this.fileProperties.size && Array.from(next).every(([name, entry], index) => {
    const previous = this.fileProperties.get(name);
    return name === Array.from(this.fileProperties.keys())[index] && previous !== undefined
     && JSON.stringify(entry.field) === JSON.stringify(previous.field)
     && entry.readonly === previous.readonly && entry.readOnlyReason === previous.readOnlyReason && JSON.stringify(entry.inline) === JSON.stringify(previous.inline)
     && (entry.baseline === previous.baseline || (!!entry.baseline && !!previous.baseline && rawYamlPropertyExpectationsEqual(entry.baseline, previous.baseline)))
     && (Object.is(entry.value, previous.value) || (isSupportedRawYamlPropertyValue(entry.value) && isSupportedRawYamlPropertyValue(previous.value)
      && rawYamlPropertyExpectationsEqual({ present: true, value: entry.value }, { present: true, value: previous.value })));
   });
   this.fileProperties = next;
   this.filePropertyUnavailable = false;
   if (this.fileBodyContext) this.fileBodyContext.filePath = task.primary.filePath;
   if (!same || JSON.stringify([...this.filePropertyRows.keys()]) !== JSON.stringify([...next.keys()])) {
    if (this.closeFilePropertyAddPicker || (this.filePropertyPickerName && next.has(this.filePropertyPickerName))) {
     // Keep the active picker and its uncommitted input. Structural changes wait for close.
     for (const [name, surface] of this.filePropertyRows) {
      if (name === this.filePropertyPickerName) continue;
      if (next.has(name)) this.refreshFilePropertyValue(name);
      else { surface.row.hidden = true; surface.action.disabled = true; }
     }
    } else this.renderDesktopFileProperties(root);
   }
  } catch {
   if (generation !== this.filePropertyGeneration || this.disposed || root !== this.filePropertyRoot) return;
   root.removeAttribute('aria-busy');
   this.filePropertyUnavailable = true;
   this.renderDesktopFileProperties(root);
  }
  this.refreshDesktopPropertyGroupState(root);
 }

 private resolveNativeEditorCandidate(name: string, value?: unknown) {
  const index = getNativePropertyIndex(this.app);
  return resolveEditorNativeProperty(name, value, index.getTypes(), this.settings.keyMappings, index.getNativeTypes(),
   this.settings.inlinePropertyDefinitions, this.editorPropertySamples ??= inferVaultPropertyEditorTypes(this.app));
 }

 protected removeFileProperty(name: string): void {
  const entry = this.fileProperties.get(name);
  if (!entry || !entry.baseline?.present || !this.canEditFileProperty(entry) || !isEmptyFilePropertyValue(entry.value)) return;
  entry.remove = true;
  const action = this.filePropertyRows.get(name)?.action;
  this.refreshFilePropertyValue(name); this.markEdited(); action?.focus({ preventScroll: true });
 }

 protected syncFilePropertyRowVisibility(entry: EditorFileProperty, surface: { row: HTMLElement; action: HTMLButtonElement }, populated: boolean): void {
  surface.row.hidden = !!entry.remove || !populated && !entry.baseline?.present && !entry.inline?.present;
  this.refreshDesktopPropertyGroupState(surface.row);
  surface.action.hidden = !populated && !entry.baseline?.present && !entry.inline?.present && !entry.headerSelected;
 }

 private placeDesktopPropertyElement(host: HTMLElement, element: HTMLElement, rank: number, headerCount: number, tail: Element | null = null): void {
  element.dataset.editorPropertyRank = String(rank);
  const before = Array.from(host.children).slice(headerCount).find(sibling => sibling !== element
   && (sibling === tail || Number((sibling as HTMLElement).dataset.editorPropertyRank ?? Infinity) > rank));
  if (before) host.insertBefore(element, before);
 }

 private renderDesktopFileProperties(root: HTMLElement): void {
  const activeElement = root.ownerDocument.activeElement;

  const focusedEntry = Array.from(this.filePropertyRows).find(([, entry]) => entry.row.contains(activeElement) || entry.action === activeElement);
  const focusedName = focusedEntry?.[0];
  const focusedValue = focusedEntry?.[1].value.contains(activeElement) ?? false;
  const focusedLabel = focusedEntry?.[1].row.querySelector('.operon-editor-desktop-property-label') === activeElement;
  this.closeFilePropertyPicker?.();
  this.closeFilePropertyAddPicker?.();
  for (const { row, action } of this.filePropertyRows.values()) {
   cleanupOperonHoverTooltips(row); row.remove();
   cleanupOperonHoverTooltips(action); action.remove();
  }
  cleanupOperonHoverTooltips(root); root.empty();
  this.filePropertyRows.clear();
  const layout = this.desktopLayout;
  if (!layout) return;
  if (this.filePropertyUnavailable) root.createDiv({ text: t('taskEditor', 'filePropertiesUnavailable'), cls: 'operon-editor-desktop-file-warning' });
  for (const [name, entry] of this.fileProperties) {
   const { section, rank } = this.usesMobileLayout ? { section: 'additional' as const, rank: Infinity } : layout.position(layout.referenceForName(name));
   const target = this.desktopPropertyGroups.get(section) ?? this.desktopPropertyGroups.get('additional')!;
   const group = rank === Infinity ? root : target.group;
   const { actions } = target;
   const action = actions.createEl('button', { cls: 'operon-task-editor-workflow-action-button', attr: { type: 'button' } });
   this.placeDesktopPropertyElement(actions, action, rank, 0, section === 'additional' ? this.additionalPropertyAdd : null);
   setAccessibleLabelWithoutTooltip(action, name);
   action.disabled = !this.canEditFileProperty(entry);
   this.bindEditorHoverTooltip(action, { content: name, taskColor: () => this.getThemeColor() });
   action.addEventListener('click', () => this.openFilePropertyPicker(name));
   const { row, label, value } = this.createPropertyRow(group, entry.field.key, name, () => this.resolveNativePropertyIcon(name, entry.field.type), entry.field.type === 'list');
   if (group !== root) this.placeDesktopPropertyElement(group, row, rank, 1);
   value.addClass('operon-editor-picker-selected', 'operon-editor-custom-field-selection-row');
   this.filePropertyRows.set(name, { row, value, action });
   this.bindDesktopPropertyInteraction(row, label, value, () => this.openFilePropertyPicker(name, undefined, 'picker', label), () => this.openFilePropertyPicker(name, undefined, 'popover', value), () => { const current = this.fileProperties.get(name); return !!current && this.canEditFileProperty(current); });
   this.refreshFilePropertyValue(name);
  }
  for (const { group } of this.desktopPropertyGroups.values()) this.refreshDesktopPropertyGroupState(group);
  if (focusedName) {
   const restored = this.filePropertyRows.get(focusedName);
   const valueTarget = restored?.row.hidden ? null : restored?.value.querySelector<HTMLElement>('[tabindex="0"]') ?? restored?.value;
   const target = (focusedLabel && !restored?.row.hidden ? restored?.row.querySelector<HTMLButtonElement>('.operon-editor-desktop-property-label:not(:disabled)') : null) ?? (focusedValue ? valueTarget : null) ?? (restored && !restored.action.disabled && !restored.action.hidden ? restored.action : valueTarget)
    ?? Array.from(this.filePropertyRows.values()).map(surface => !surface.action.disabled && !surface.action.hidden ? surface.action : surface.row.hidden ? null : surface.value.querySelector<HTMLElement>('[tabindex="0"]') ?? surface.value).find(surface => surface !== null) ?? this.additionalPropertyAdd;
   target?.focus({ preventScroll: true });
  }
 }

 protected setFilePropertyValue(name: string, value: RawYamlPropertyValue): void {
  const entry = this.fileProperties.get(name);
  if (!entry || !this.canEditFileProperty(entry) || !isSupportedRawYamlPropertyValue(entry.value) || !entry.pending && !entry.remove && rawYamlPropertyExpectationsEqual({ present: true, value: entry.value }, { present: true, value })) return;
  entry.pending = false;
  entry.remove = false;
  entry.value = Array.isArray(value) ? [...value] : value;
  this.refreshFilePropertyValue(name); this.markEdited();
 }

 private getVaultFilePropertyFields(): TableFilePropertyField[] {
  const index = getNativePropertyIndex(this.app);
  if (!index.typesAvailable()) return [];
  const samples = this.editorPropertySamples ??= inferVaultPropertyEditorTypes(this.app);
  const names = editorPropertyCandidateNames(this.settings.keyMappings, index.getTypes(),
   [...Object.keys(samples), ...index.usedPropertyNames()], [...this.fileProperties.keys()]);
  return names.flatMap(name => {
   if (name.toLowerCase() === 'tags') return [];
   const mapping = this.settings.keyMappings.find(item => [item.canonicalKey, item.visiblePropertyName].some(alias => alias.toLowerCase() === name.toLowerCase()));
   if (mapping && !this.isNativeCustomProperty(mapping.canonicalKey)) return [];
   const { type, reason } = this.resolveNativeEditorCandidate(name);
   return reason ? [] : [this.nativePropertyField(name, type)];
  });
 }

 private addFileProperty(name: string): boolean {
  if (this.disposed || this.filePropertyUnavailable || !this.filePropertyRoot || this.fileProperties.has(name)) return false;
  const field = this.getVaultFilePropertyFields().find(candidate => candidate.propertyName === name);
  if (!field) return false;
  const value = field.type === 'checkbox' ? false : field.type === 'list' ? [] : field.type === 'text' ? '' : null;
  this.closeFilePropertyAddPicker?.();
  this.fileProperties.set(name, { field, baseline: { present: false, value: undefined }, value, pending: true,
   ...(this.fileBodyContext?.format === 'inline' ? { inline: { sourceName: name, type: field.type as InlinePropertyType, present: false, state: 'missing' as const } } : {}) });
  this.renderDesktopFileProperties(this.filePropertyRoot);
  return true;
 }

 private openFilePropertyAddPicker(anchor: HTMLButtonElement): void {
  if (this.disposed || this.closeFilePropertyAddPicker) return;
  this.closeActiveWorkflowActionPicker();
  this.closeFilePropertyPicker?.();
  const epoch = ++this.propertyInteractionEpoch;
  this.editorPropertySamples = inferVaultPropertyEditorTypes(this.app);
  const fields = editorPropertyCandidateNames(this.settings.keyMappings, {}, [], [])
   .map(name => this.settings.keyMappings.find(mapping => [mapping.visiblePropertyName, mapping.canonicalKey].some(alias => alias.toLowerCase() === name.toLowerCase()))?.canonicalKey ?? name)
   .filter(key => (DESKTOP_CORE_FIELDS.has(key) || this.canRenderWorkflowPickerKey(key)) && !this.isNativeCustomProperty(key) && !this.workflowFieldReadOnlyReason(key) && !this.hasWorkflowPickerValue(key)
    && !this.isPropertyAvailableOutsideAdditional(this.workflowActionButtons.get(key)))
   .map(key => ({ field: key, label: this.getWorkflowPickerLabel(key), icon: this.resolveWorkflowPickerIcon(key), source: 'workflow' as const }));
  const fileFields = this.filePropertyRoot && !this.filePropertyUnavailable
   ? this.getVaultFilePropertyFields()
    .filter(field => !this.isPropertyAvailableOutsideAdditional(this.filePropertyRows.get(field.propertyName)?.action))
    .filter(field => !Array.from(this.fileProperties).some(([name, entry]) => name.toLowerCase() === field.propertyName.toLowerCase() && !isEmptyFilePropertyValue(entry.value)))
    .map(field => ({ field: field.propertyName, label: field.propertyName, icon: field.icon, source: 'file' as const })) : [];
  // Include empty task-local properties even if the vault pool has no candidate for them.
  if (this.filePropertyRoot && !this.filePropertyUnavailable) for (const [name, entry] of this.fileProperties) {
   if (isEmptyFilePropertyValue(entry.value) && this.canEditFileProperty(entry) && !fileFields.some(field => field.field === name)
    && !this.isPropertyAvailableOutsideAdditional(this.filePropertyRows.get(name)?.action)) {
    fileFields.push({ field: name, label: name, icon: entry.field.icon, source: 'file' });
   }
  }
  let selected: { field: string; source: 'workflow' | 'file' } | null = null;
  anchor.addClass('is-picker-open');
  this.closeFilePropertyAddPicker = showSearchableFieldPicker(anchor, {
   ...resolveSurfaceFloatingHostOptions(anchor), value: null, fields: [...fields, ...fileFields],
   placeholder: t('taskEditor', 'searchFileProperties'), ariaLabel: t('taskEditor', 'addFileProperty'),
   noMatchesText: t('taskEditor', 'noAvailableFileProperties'),
   onSelect: option => { selected = option; },
   onClose: () => {
    this.closeFilePropertyAddPicker = null; anchor.removeClass('is-picker-open');
    getOwnerWindow(anchor).requestAnimationFrame(() => {
     if (this.disposed || !anchor.isConnected || this.propertyInteractionEpoch !== epoch) return;
     if (selected?.source === 'workflow') this.openWorkflowPickerFromAction(selected.field, anchor);
     else if (selected?.source === 'file') {
      if (this.fileProperties.has(selected.field) || this.addFileProperty(selected.field)) this.openFilePropertyPicker(selected.field, undefined, 'picker', anchor);
     } else { anchor.focus({ preventScroll: true }); void this.refreshDesktopFileProperties(); }
    });
   },
  });
 }

	private renderDesktopPropertyGroup(root: HTMLElement, key: TaskEditorSectionId, fields: readonly { key: string; rank: number }[]) {
		const { group, actions } = createEditorPropertyGroup(root, key, this.desktopSectionLabel(key));
		this.renderWorkflowPickerActions(actions, fields.map(field => ({ key: field.key, visible: true })), false);
		for (const field of fields) {
			const action = this.workflowActionButtons.get(field.key);
			if (action) action.dataset.editorPropertyRank = String(field.rank);
		}
		if (key === 'additional') {
			const add = actions.createEl('button', { cls: 'operon-task-editor-workflow-action-button operon-editor-file-property-add', attr: { type: 'button' } });
			setIcon(add, 'plus');
			setAccessibleLabelWithoutTooltip(add, t('taskEditor', 'addFileProperty'));
			this.bindTaskEditorTooltip(add, t('taskEditor', 'addFileProperty'));
			this.additionalPropertyAdd = add;
			add.addEventListener('click', () => this.openFilePropertyAddPicker(add));
		}

		for (const { key: field, rank } of fields) {
			const { row, label, value } = this.createPropertyRow(group, field, this.getWorkflowPickerLabel(field), () => this.resolveWorkflowPickerIcon(field), this.isListProperty(field));
			row.dataset.editorPropertyRank = String(rank);
			const core = DESKTOP_CORE_FIELDS.has(field);
			this.desktopPropertyRows.set(field, { row, value, core, signature: '' });
			this.bindDesktopPropertyInteraction(row, label, value, () => this.openWorkflowPickerFromAction(field, label), () => this.openDesktopPropertyValue(field, value, label), () => !this.workflowActionDisabled(field));
			if (core) {
				row.addClass('operon-editor-desktop-core-property');
				this.renderDesktopCoreProperty(value, field);
				this.addDesktopCoreClear(value, field);
				for (const input of Array.from(value.querySelectorAll('input'))) setAccessibleLabelWithoutTooltip(input, this.getWorkflowPickerLabel(field));
				row.addEventListener('focusout', () => {
					getOwnerWindow(row).requestAnimationFrame(() => {
						if (row.isConnected && !this.disposed) this.refreshDesktopPropertyRows();
					});
				});
			}
		}
		this.refreshDesktopPropertyGroupState(group);
		return { group, actions };
	}

	protected refreshDesktopPropertyGroupState(container: HTMLElement): void {
		const group = container.closest<HTMLElement>('.operon-editor-desktop-property-group');
		if (!group) return;
		group.toggleClass('is-empty-property-group', Array.from(group.querySelectorAll<HTMLElement>('.operon-editor-desktop-property-row')).every(row => row.hidden));
	}

	private refreshDesktopPropertyRows(): void {
  if (this.notePropertyGroup) this.updateMappedPropertyRemoval('note', this.notePropertyGroup);
		const groups = new Set<HTMLElement>();
		for (const [key, entry] of this.desktopPropertyRows) {
			if (entry.row.parentElement) groups.add(entry.row.parentElement);
			const hasValue = this.hasWorkflowPickerValue(key);
			this.refreshDesktopPropertyIcon(key, entry.row, hasValue);
   this.updateMappedPropertyRemoval(key, entry.row);
			entry.row.hidden = !hasValue && !this.hasSourceProperty(key) && !(entry.core && entry.row.contains(entry.row.ownerDocument.activeElement));
			const label = entry.row.querySelector<HTMLButtonElement>('.operon-editor-desktop-property-label');
			if (label) label.disabled = this.workflowActionDisabled(key) || (key === 'subtasks' && !this.getCurrentOperonId());
			entry.value.toggleClass('is-readonly', label?.disabled ?? false);
			entry.value.inert = !!this.workflowFieldReadOnlyReason(key);
			const clear = entry.value.querySelector<HTMLButtonElement>('.operon-editor-value-clear');
			if (clear) {
				clear.hidden = !hasValue;
				clear.parentElement?.toggleClass('has-visible-clear', hasValue);
			}
			if (entry.core || this.readSource && entry.value.contains(entry.value.ownerDocument.activeElement)) continue;
			const signature = JSON.stringify([
				key === 'subtasks' ? this.getWorkflowSubtaskIds() : key === 'tags' ? this.tags : this.fieldValues[key],
				this.isSystemReminderWorkflowKey(key) ? REMINDER_RULE_ANCHORS.map(anchor => this.fieldValues[anchor]) : null,
			]);
			if (entry.signature === signature) continue;
			entry.signature = signature;
			if (key === 'subtasks') {
				this.desktopSubtaskToggleNeedsFocus = entry.value.querySelector('.operon-editor-subtasks-more') === entry.value.ownerDocument.activeElement;
				this.clearDesktopSubtaskLayout();
			}
			cleanupOperonHoverTooltips(entry.value);
			entry.value.empty();
			if (!hasValue) {
				if (key === 'subtasks' && this.desktopSubtaskToggleNeedsFocus) {
					this.desktopSubtaskToggleNeedsFocus = false;
					this.workflowActionButtons.get(key)?.focus();
				}
				continue;
			}
			const managed = getManagedTaskDataFieldPicker(key, this.settings.keyMappings);
			const custom = getCustomFieldMapping(this.settings.keyMappings, key);
			if (managed) this.renderManagedTaskDataWorkflowPicker(entry.value, managed);
			else if (custom && isProjectedCustomFieldType(custom)) this.renderCustomWorkflowPicker(entry.value, custom);
			else this.renderWorkflowPicker(entry.value, key);
		}
		for (const group of groups) this.refreshDesktopPropertyGroupState(group);
		this.refreshWorkflowActionButtonStates();
	}

	private clearDesktopSubtaskLayout(): void {
		this.desktopSubtaskLayoutCleanup?.();
		this.desktopSubtaskLayoutCleanup = null;
	}

	private setupDesktopSubtaskLayout(selectedWrap: HTMLElement): void {
		this.clearDesktopSubtaskLayout();
		const owner = getOwnerWindow(selectedWrap);
		const button = selectedWrap.parentElement!.createEl('button', {
			cls: 'operon-editor-subtasks-more',
			attr: { type: 'button', 'aria-expanded': String(this.desktopSubtasksExpanded) },
		});
		const buttonLabel = button.createSpan();
		const buttonIcon = button.createSpan('operon-editor-subtasks-more-icon');
		button.hidden = true;
		let frame: number | null = null;
		let stopped = false;
		const layout = () => {
			frame = null;
			if (stopped || !selectedWrap.isConnected || this.disposed) return;
			const chips = Array.from(selectedWrap.children) as HTMLElement[];
			const focusedChip = chips.findIndex(chip => chip.contains(selectedWrap.ownerDocument.activeElement));
			for (const chip of chips) chip.hidden = false;
			const tops: number[] = [];
			let visibleCount = chips.length;
			for (let index = 0; index < chips.length; index += 1) {
				const top = chips[index].getBoundingClientRect().top;
				if (!tops.some(rowTop => Math.abs(rowTop - top) < 1)) tops.push(top);
				if (tops.length > 3) { visibleCount = index; break; }
			}
			const hiddenCount = chips.length - visibleCount;
			for (let index = visibleCount; index < chips.length; index += 1) chips[index].hidden = !this.desktopSubtasksExpanded;
			button.hidden = hiddenCount === 0;
			buttonLabel.setText(this.desktopSubtasksExpanded ? t('taskEditor', 'showLess') : t('taskEditor', 'moreValues', { count: String(hiddenCount) }));
			setIcon(buttonIcon, this.desktopSubtasksExpanded ? 'chevron-up' : 'chevron-down');
			button.setAttr('aria-expanded', String(this.desktopSubtasksExpanded));
			setAccessibleLabelWithoutTooltip(button, this.desktopSubtasksExpanded ? t('taskEditor', 'showLess') : t('taskEditor', hiddenCount === 1 ? 'showMoreSubtasksOne' : 'showMoreSubtasksMany', { count: String(hiddenCount) }));
			if (this.desktopSubtaskToggleNeedsFocus || (button.hidden && button.ownerDocument.activeElement === button) || (!this.desktopSubtasksExpanded && focusedChip >= visibleCount)) {
				this.desktopSubtaskToggleNeedsFocus = false;
				if (button.hidden) this.workflowActionButtons.get('subtasks')?.focus();
				else button.focus();
			}
		};
		const schedule = () => {
			if (!stopped && frame === null) frame = owner.requestAnimationFrame(layout);
		};
		button.addEventListener('click', () => {
			this.desktopSubtasksExpanded = !this.desktopSubtasksExpanded;
			schedule();
		});
		const Observer = (owner as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
		const observer = Observer ? new Observer(schedule) : null;
		observer?.observe(selectedWrap);
		for (const chip of Array.from(selectedWrap.children)) observer?.observe(chip);
		owner.addEventListener('resize', schedule);
		selectedWrap.ownerDocument.fonts?.addEventListener('loadingdone', schedule);
		void selectedWrap.ownerDocument.fonts?.ready.then(schedule);
		this.desktopSubtaskLayoutCleanup = () => {
			stopped = true;
			if (frame !== null) owner.cancelAnimationFrame(frame);
			observer?.disconnect();
			owner.removeEventListener('resize', schedule);
			selectedWrap.ownerDocument.fonts?.removeEventListener('loadingdone', schedule);
			button.remove();
		};
		schedule();
	}

	private renderQuickFinishButton(container: HTMLElement): void {
		if (this.isNewTask) return;
		const button = container.createEl('button', {
			cls: 'operon-task-editor-workflow-action-button operon-editor-quick-finish',
			attr: { type: 'button' },
		});
		this.refreshQuickFinishControl = () => {
			const status = resolveWorkflowStatus(this.settings.pipelines, this.fieldValues['status']);
			const done = this.isTaskFinished();
			const label = t('taskEditor', done ? 'finished' : 'clickToFinish');
			const configuredIcon = status?.definition.pipelineStatusIcon?.trim();
			button.empty();
			setIcon(button, configuredIcon && getIcon(configuredIcon) ? configuredIcon : getFallbackStateIcon(this.settings, done ? 'done' : this.checkbox) || 'square');
			button.setAttribute('aria-disabled', String(done || this.quickFinishInProgress));
			setAccessibleLabelWithoutTooltip(button, label);
			this.bindTaskEditorTooltip(button, label);
		};
		button.addEventListener('click', () => { runAsyncAction('task editor quick finish failed', () => this.finishFromHeader()); });
		this.refreshQuickFinishControl();
	}

	private isTaskFinished(): boolean {
		return this.checkbox === 'done' || resolveWorkflowStatus(this.settings.pipelines, this.fieldValues['status'])?.checkbox === 'done';
	}

	private async finishFromHeader(): Promise<void> {
		if (this.isNewTask || this.disposed || this.deleteInProgress || this.quickFinishInProgress || this.isTaskFinished()) return;
		this.quickFinishInProgress = true;
		this.refreshQuickFinishControl?.();
		try {
			if (this.persistInFlight) await this.persistInFlight;
			if (this.disposed || this.deleteInProgress || this.isTaskFinished()) return;
			const previous = { status: this.fieldValues['status'], dateCompleted: this.fieldValues['dateCompleted'], dateCancelled: this.fieldValues['dateCancelled'] };
			const previousCheckbox = this.checkbox;
			const wasEdited = this.hasBeenEdited;
			if (!this.applyTerminalDateDraftChange('dateCompleted', localToday())) return;
			this.refreshWorkflowPickerSurfaceValues();
			this.markEdited();
			const version = this.editVersion;
			const outcome = await this.persistEditorState('explicit-save');
			if (!outcome.ok && !this.recovery && this.editVersion === version) {
				for (const [key, value] of Object.entries(previous)) {
					if (value === undefined) delete this.fieldValues[key]; else this.fieldValues[key] = value;
				}
				this.checkbox = previousCheckbox;
				this.hasBeenEdited = wasEdited;
				this.refreshWorkflowPickerSurfaceValues();
				this.refreshSchedulingDraftControls();
				this.refreshMobileCoreButtons();
			}
		} finally {
			this.quickFinishInProgress = false;
			this.refreshQuickFinishControl?.();
		}
	}

	private renderCopyOperonIdButton(container: HTMLElement): void {
		const currentOperonId = this.getCurrentOperonId();
		if (!currentOperonId) return;

		const copyLinkButton = container.createEl('button', {
			cls: 'operon-task-editor-title-copy-id operon-task-editor-workflow-action-button',
			attr: { type: 'button' },
		});
		setIcon(copyLinkButton, 'file-box');
		const copyLinkLabel = 'Copy task wikilink';
		setAccessibleLabelWithoutTooltip(copyLinkButton, copyLinkLabel);
		this.bindTaskEditorTooltip(copyLinkButton, copyLinkLabel);
		copyLinkButton.addEventListener('click', () => { void this.copyCurrentTaskWikilink(copyLinkButton); });

		const copyCardButton = container.createEl('button', {
			cls: 'operon-task-editor-title-copy-id operon-task-editor-workflow-action-button operon-task-editor-copy-card',
			attr: { type: 'button' },
		});
		setIcon(copyCardButton, 'id-card');
		const copyCardLabel = t('taskEditor', 'copyTaskCardEmbed');
		setAccessibleLabelWithoutTooltip(copyCardButton, copyCardLabel);
		this.bindTaskEditorTooltip(copyCardButton, copyCardLabel);
		copyCardButton.addEventListener('click', () => { void this.copyCurrentTaskCardEmbed(copyCardButton); });

		const copyOperonIdButton = container.createEl('button', {
			cls: 'operon-task-editor-title-copy-id operon-task-editor-workflow-action-button',
			attr: {
				type: 'button',
			},
		});
		setAccessibleLabelWithoutTooltip(copyOperonIdButton, t('contextMenu', 'copyOperonId'));
		const copyIcon = getIcon('fingerprint-pattern') ?? getIcon('fingerprint');
		if (copyIcon) {
			copyOperonIdButton.appendChild(copyIcon);
		}
		copyOperonIdButton.addEventListener('click', () => {
			void this.copyCurrentOperonId();
		});
		this.bindTaskEditorTooltip(copyOperonIdButton, `${t('contextMenu', 'copyOperonId')}\n${currentOperonId}`);
	}

	private renderCoreActionButtons(container: HTMLElement): void {
		const getIsPinned = () => this.pinnedCache && this.taskOperonId
			? this.pinnedCache.isPinned(this.taskOperonId)
			: false;

		this.renderCoreTrackerActionButton(container);

		if (!this.isPhone && this.onSetHideScrollbars) {
			const button = container.createEl('button', {
				cls: 'operon-editor-core-action-btn operon-editor-core-scrollbars-action',
				attr: { type: 'button' },
			});
			button.dataset.editorCommand = 'scrollbars';
			setIcon(button, 'mouse');
			let tooltip = '';
			const refresh = () => {
				if (this.disposed) return;
				const hidden = this.settings.workspaceTweaksHideScrollbars;
				button.classList.toggle('is-active', hidden);
				button.setAttr('aria-pressed', String(hidden));
				button.setAttr('aria-disabled', String(this.scrollbarsSavePending));
				const label = hidden ? t('settings', 'workspaceTweaksShowScrollbars') : t('settings', 'workspaceTweaksHideScrollbars');
				setAccessibleLabelWithoutTooltip(button, label);
				if (tooltip !== label) {
					tooltip = label;
					this.bindTaskEditorTooltip(button, label);
				}
			};
			button.addEventListener('focus', refresh);
			button.addEventListener('mouseenter', refresh);
			button.addEventListener('click', () => {
				runAsyncAction('task editor scrollbars setting save failed', async () => {
					if (this.disposed || this.scrollbarsSavePending || !this.onSetHideScrollbars) return;
					this.scrollbarsSavePending = true;
					refresh();
					try {
						await this.onSetHideScrollbars(!this.settings.workspaceTweaksHideScrollbars);
					} catch (error) {
						new Notice(t('settings', 'settingsWriteProtected'));
						throw error;
					} finally {
						this.scrollbarsSavePending = false;
						refresh();
					}
				});
			});
			// Tweaks applies its shared setting to the document body, including external changes.
			const Observer = button.ownerDocument.defaultView?.MutationObserver;
			this.scrollbarsObserver?.disconnect();
			if (Observer) {
				this.scrollbarsObserver = new Observer(refresh);
				this.scrollbarsObserver.observe(button.ownerDocument.body, { attributes: true, attributeFilter: ['class'] });
			}
			refresh();
		}

		const pinBtn = container.createEl('button', {
			cls: 'operon-editor-core-action-btn',
			attr: { type: 'button' },
		});

		pinBtn.dataset.editorCommand = 'pin';
		const renderPin = () => {
			pinBtn.empty();
			const icon = getIcon('pin');
			if (icon) pinBtn.appendChild(icon);
			else pinBtn.setText('📌');
			const isPinned = getIsPinned();
			const isAvailable = !!this.pinnedCache && !!this.taskOperonId;
			const label = isPinned ? t('buttons', 'unpin') : t('buttons', 'pin');
			setAccessibleLabelWithoutTooltip(pinBtn, label);
			this.bindTaskEditorTooltip(pinBtn, label);
			pinBtn.classList.toggle('is-active', isPinned);
			pinBtn.disabled = !isAvailable;
			pinBtn.setAttr('aria-pressed', String(isPinned));
		};

		pinBtn.addEventListener('click', () => {
			if (!this.pinnedCache || !this.taskOperonId) return;
			void this.pinnedCache.toggle(this.taskOperonId).then(() => renderPin());
		});
		this.refreshCorePinControl = renderPin;
		renderPin();

		const checkboxLabel = t('taskEditor', 'showCheckboxes');
		const checkboxBtn = container.createEl('button', {
			cls: 'operon-editor-core-action-btn operon-editor-core-checkbox-popover-action',
			attr: { type: 'button' },
		});
		checkboxBtn.dataset.editorCommand = 'checkboxes';
		setIcon(checkboxBtn, 'layout-list');
		setAccessibleLabelWithoutTooltip(checkboxBtn, checkboxLabel);
		this.bindTaskEditorTooltip(checkboxBtn, checkboxLabel);
		checkboxBtn.addEventListener('click', () => {
			runAsyncAction('task editor checkbox popover open failed', async () => {
				await this.openTaskEditorCheckboxPopover(checkboxBtn);
			});
		});

		const subtaskLabel = t('buttons', resolveSubtaskActionLabelKeyForKind(this.subtaskActionKind));
		const subtaskBtn = container.createEl('button', {
			cls: 'operon-editor-core-action-btn operon-editor-core-subtask-action',
			attr: {
				type: 'button',
			},
		});
		subtaskBtn.dataset.editorCommand = 'subtask';
		const subtaskIcon = getIcon(resolveSubtaskActionIconForKind(this.subtaskActionKind)) ?? getIcon('plus');
		if (subtaskIcon) subtaskBtn.appendChild(subtaskIcon);
		else subtaskBtn.setText('+');
		setAccessibleLabelWithoutTooltip(subtaskBtn, subtaskLabel);
		this.bindTaskEditorTooltip(subtaskBtn, subtaskLabel);
		subtaskBtn.addEventListener('click', () => {
			void this.requestSubtask();
		});

		if (!this.usesMobileLayout && !this.isNewTask && this.fileBodyContext?.format === 'yaml') {
			const inlineLabel = t('buttons', 'addInlineSubtask');
			const inlineButton = container.createEl('button', {
				cls: 'operon-editor-core-action-btn operon-editor-core-inline-subtask-action',
				attr: { type: 'button' },
			});
			inlineButton.dataset.editorCommand = 'inlineSubtask';
			setIcon(inlineButton, resolveSubtaskActionIconForKind('inline'));
			setAccessibleLabelWithoutTooltip(inlineButton, inlineLabel);
			this.bindTaskEditorTooltip(inlineButton, inlineLabel);
			inlineButton.addEventListener('click', () => { void this.requestSubtask('inline'); });
		}
	}

	private readonly handleCheckboxSourceSaved = (filePath: string, content: string): void => {
		if (this.disposed || this.fileBodyContext?.filePath !== filePath) return;
		const { body } = splitFrontmatterDocument(content);
		if (body === this.persistedFileBodyDraft) {
			return;
		}
		this.checkboxBodyRevision++;
		this.fileBodyDraft = body;
		this.persistedFileBodyDraft = body;
		this.fileBodyContext.lineNumberOffset = this.getFrontmatterLineCountFromContent(content);
	};

	private async openTaskEditorCheckboxPopover(anchor: HTMLElement): Promise<void> {
		if (!this.description.trim()) {
			new Notice(t('notifications', 'taskSaveFailed'));
			return;
		}
		if (!this.fieldValues['operonId']) {
			this.fieldValues['operonId'] = generateOperonId();
		}
		const operonId = this.fieldValues['operonId'];
		if (!operonId) return;

		const saved = await this.flushPendingEdits();
		if (!saved) return;

		const indexed = await this.waitForIndexedTask(operonId);
		if (!indexed) {
			new Notice(t('notifications', 'taskNotInIndex'));
			return;
		}

		await showPlainCheckboxPopover(anchor, {
			app: this.app,
			task: indexed,
			keyMappings: this.settings.keyMappings,
			taskColor: this.getThemeColor(),
			seedEmptyDraft: (indexed.plainCheckboxProgress?.total ?? 0) <= 0,
			onSaved: this.handleCheckboxSourceSaved,
			saveListenerSignal: this.checkboxSaveListenerController.signal,
		});
	}

	private renderWorkflowSection(container: HTMLElement): void {
		this.renderCollapsibleSection(
			container,
			t('taskEditor', 'workflow'),
			this.workflowExpanded,
			next => { this.workflowExpanded = next; },
			body => this.renderWorkflowFields(body),
		);
	}

	private renderWorkflowSurface(container: HTMLElement): void {
		const items = this.getRenderableWorkflowPickerItems().filter(item => !this.isNativeCustomProperty(item.key));
		if (items.length === 0 && !this.fileBodyContext) return;

		const { actions, rows } = createCompactEditorWorkflow(container, t('settings', 'taskEditorWorkflowPickers'));
		this.workflowActionsEl = actions;
		this.workflowRowsEl = rows;
		this.renderWorkflowPickerActions(this.workflowActionsEl, items);
		this.renderFilledWorkflowPickers(this.workflowRowsEl, items);
  this.desktopLayout = resolveTaskEditorLayout(this.settings.taskEditorSections, this.settings.keyMappings);
  this.desktopPropertyGroups.set('additional', { group: container, actions });
  this.mountDesktopFileProperties(container);
	}

	private getRenderableWorkflowPickerItems(): TaskEditorWorkflowPickerItem[] {
		const items = this.usesMobileLayout
			? this.settings.taskEditorWorkflowPickers
			: normalizeTaskEditorWorkflowPickers(undefined, undefined, this.settings.keyMappings);
		return items
			.filter(item => item.visible)
			.filter(item => this.canRenderWorkflowPickerKey(item.key));
	}


	private renderWorkflowPickerActions(container: HTMLElement, items = this.getRenderableWorkflowPickerItems(), reset = true): void {
		cleanupOperonHoverTooltips(container);
		container.empty();
		if (reset) this.workflowActionButtons.clear();
		for (const item of items) {
			const label = this.getWorkflowPickerLabel(item.key);
			const button = container.createEl('button', {
				cls: 'operon-task-editor-workflow-action-button',
				attr: {
					type: 'button',
				},
			});
			button.dataset.workflowPickerKey = item.key;
			this.setWorkflowActionButtonIcon(button, item.key);
			setAccessibleLabelWithoutTooltip(button, label);
			button.title = label;
			this.bindTaskEditorTooltip(button, label);
			this.workflowActionButtons.set(item.key, button);
			this.syncWorkflowActionButtonState(item.key, button);
			button.addEventListener('click', event => {
				event.preventDefault();
				this.openWorkflowPickerFromAction(item.key, button);
			});
		}
	}

	private renderFilledWorkflowPickers(container: HTMLElement, items = this.getRenderableWorkflowPickerItems().filter(item => !this.isNativeCustomProperty(item.key))): void {
		cleanupOperonHoverTooltips(container);
		container.empty();
		let renderedCount = 0;
		for (const item of items) {
			if (!this.hasWorkflowPickerValue(item.key)) {
    if (!this.hasSourceProperty(item.key)) continue;
    const { row, label, value } = this.createPropertyRow(container, item.key, this.getWorkflowPickerLabel(item.key), () => this.resolveWorkflowPickerIcon(item.key), this.isListProperty(item.key));
    this.bindDesktopPropertyInteraction(row, label, value, () => this.openWorkflowPickerFromAction(item.key, label), () => this.openWorkflowPickerFromAction(item.key, label), () => true);
    this.updateMappedPropertyRemoval(item.key, row);
    renderedCount++; continue;
   }
			const managedTaskDataField = getManagedTaskDataFieldPicker(item.key, this.settings.keyMappings);
			const customMapping = getCustomFieldMapping(this.settings.keyMappings, item.key);
			if (managedTaskDataField) {
				this.renderManagedTaskDataWorkflowPicker(container, managedTaskDataField);
			} else if (customMapping && isProjectedCustomFieldType(customMapping)) {
				this.renderCustomWorkflowPicker(container, customMapping);
			} else {
				this.renderWorkflowPicker(container, item.key);
			}
			renderedCount += 1;
		}
		container.toggleClass('is-empty', renderedCount === 0);
	}

	protected refreshWorkflowPickerSurfaceValues(): void {
		this.refreshWorkflowActionButtonStates();
		if (this.workflowRowsEl?.hasClass('operon-task-editor-section-layout')) {
			this.refreshDesktopPropertyRows();
			return;
		}
		if (!this.workflowRowsEl) return;
		this.renderFilledWorkflowPickers(this.workflowRowsEl);
	}

	protected refreshWorkflowActionButtonStates(): void {
		for (const [key, button] of this.workflowActionButtons) {
			this.syncWorkflowActionButtonState(key, button);
		}
	}

	private setWorkflowActionButtonIcon(button: HTMLButtonElement, key: string): void {
		button.empty();
		const iconWrap = button.createSpan('operon-task-editor-workflow-action-icon');
		bindPropertyIcon(iconWrap, () => this.resolveWorkflowPickerIcon(key));
	}

	protected getWorkflowActionFocusTarget(key: string): HTMLButtonElement | null | undefined {
		const button = this.workflowActionButtons.get(key);
		return button?.hidden
			? button.closest('.operon-editor-desktop-property-group')?.querySelector<HTMLButtonElement>('.operon-editor-file-property-add')
			: button;
	}

	private syncWorkflowActionButtonState(key: string, button: HTMLButtonElement): void {
		const active = this.hasWorkflowPickerValue(key);
		const additionalGroup = button.closest<HTMLElement>('.operon-editor-desktop-property-group')?.dataset.propertyGroup === 'additional';
		button.hidden = additionalGroup && !active && !this.desktopLayout?.assignment({ kind: 'mapped', key });
		this.syncPropertyActionState(button, active, this.workflowActionDisabled(key), key === 'subtasks' && !this.getCurrentOperonId());
	}

	protected getWorkflowSubtaskIds(parentId = this.getCurrentOperonId()): string[] {
		const normalizedParentId = parentId?.trim() ?? '';
		if (!normalizedParentId) return [];
		if (this.workflowDraftSubtaskParentId === normalizedParentId && this.workflowDraftSubtaskIds) {
			return [...this.workflowDraftSubtaskIds];
		}
		return normalizeListValues(Array.from(this.indexer.secondary.getChildIds(normalizedParentId)));
	}

	protected openParentTaskWorkflowAction(anchor: HTMLElement, onClose: () => void): (() => void) | null {
		const currentTaskId = this.fieldValues['operonId'] ?? this.existingTask?.operonId ?? '';
		const excludedParentIds = new Set<string>();
		if (currentTaskId) {
			excludedParentIds.add(currentTaskId);
			for (const descendantId of this.indexer.secondary.getAllDescendantIds(currentTaskId)) {
				excludedParentIds.add(descendantId);
			}
		}
		return showParentTaskPicker(anchor, {
			rankingTasks: this.indexer.getAllTasks(),
			value: this.fieldValues['parentTask'] ?? '',
			allTasks: this.indexer.getAllTasks().filter(task => !excludedParentIds.has(task.operonId)),
			onSelect: operonId => this.commitWorkflowActionPayload({ parentTask: operonId }),
			onClear: () => this.commitWorkflowActionPayload({ parentTask: '' }),
			onClose,
		});
	}

	protected openDependencyWorkflowAction(anchor: HTMLElement, fieldKey: 'blocking' | 'blockedBy', onClose: () => void): (() => void) | null {
		const currentTaskId = this.fieldValues['operonId'] ?? this.existingTask?.operonId ?? '';
		const oppositeFieldKey = fieldKey === 'blocking' ? 'blockedBy' : 'blocking';
		return showDependencyTaskPicker(anchor, {
			fieldKey,
			value: normalizeListValues(splitTaskListValue(this.fieldValues[fieldKey]).filter(id => id !== currentTaskId)).join('; '),
			oppositeValue: this.fieldValues[oppositeFieldKey] ?? '',
			allTasks: this.indexer.getAllTasks(),
			getAllTasks: () => this.indexer.getAllTasks(),
			subscribeIndexUpdates: listener => this.indexer.subscribeIndexUpdates(listener),
			pipelines: this.settings.pipelines,
			keyMappings: this.settings.keyMappings,
			excludedIds: currentTaskId ? [currentTaskId] : [],
			closeOnSelect: this.shouldCloseWorkflowPickerOnSelect(),
			onSave: payload => this.commitWorkflowActionPayload(payload),
			onClose,
		});
	}

	protected openSubtasksWorkflowAction(anchor: HTMLElement, onClose: () => void): (() => void) | null {
		const currentTaskId = this.fieldValues['operonId'] ?? this.existingTask?.operonId ?? '';
		if (!currentTaskId) {
			new Notice(t('taskEditor', 'subtasksSaveFirst'));
			return null;
		}

		const excludedIds = new Set<string>([currentTaskId, ...this.collectAncestorIds(currentTaskId)]);
		let selectedIds = this.getWorkflowSubtaskIds(currentTaskId);
		const syncParentLinks = (nextIds: string[]) => {
			const previousIds = selectedIds;
			const normalizedNext = normalizeListValues(nextIds.filter(id => !excludedIds.has(id)));
			if (areStringArraysEqual(previousIds, normalizedNext)) return;
			selectedIds = normalizedNext;
			this.workflowDraftSubtaskParentId = currentTaskId;
			this.workflowDraftSubtaskIds = [...selectedIds];
			const removedIds = previousIds.filter(id => !normalizedNext.includes(id));
			const addedIds = normalizedNext.filter(id => !previousIds.includes(id));
			for (const removedId of removedIds) {
				this.updateExistingSubtaskParent(removedId, null);
			}
			for (const addedId of addedIds) {
				this.updateExistingSubtaskParent(addedId, currentTaskId);
			}
			this.refreshWorkflowPickerSurfaceValues();
		};

		return showSubtasksPicker(anchor, {
			value: selectedIds,
			allTasks: this.indexer.getAllTasks(),
			excludedIds: Array.from(excludedIds),
			closeOnSelect: this.shouldCloseWorkflowPickerOnSelect(),
			onChange: operonIds => syncParentLinks(operonIds),
			onClose,
		});
	}

	private renderDetailsSection(container: HTMLElement): void {
		this.renderTrackingSessionsSection(container);
	}

	private renderRepeatRow(container: HTMLElement): void {
		const row = container.createDiv('operon-editor-repeat-row');
		this.renderRepeatControl(row);
	}

	private renderCollapsibleSection(
		container: HTMLElement,
		title: string,
		expanded: boolean,
		onToggle: (next: boolean) => void,
		renderBody: (body: HTMLElement) => void,
	): void {
		const group = container.createDiv('operon-editor-group operon-editor-collapsible');
		const header = group.createEl('button', {
			cls: 'operon-editor-collapsible-header',
			attr: { type: 'button', 'aria-expanded': String(expanded) },
		});
		header.createSpan({ text: title, cls: 'operon-editor-collapsible-title' });
		const chevron = header.createSpan('operon-editor-collapsible-chevron');
		const body = group.createDiv('operon-editor-collapsible-body');
		renderBody(body);

		const refresh = (isExpanded: boolean) => {
			group.classList.toggle('is-expanded', isExpanded);
			group.classList.toggle('is-collapsed', !isExpanded);
			header.setAttr('aria-expanded', String(isExpanded));
			chevron.empty();
			const icon = getIcon(isExpanded ? 'chevron-down' : 'chevron-right');
			if (icon) chevron.appendChild(icon);
			else chevron.setText(isExpanded ? '▾' : '▸');
		};

		header.addEventListener('click', () => {
			const next = !group.classList.contains('is-expanded');
			onToggle(next);
			refresh(next);
		});

		refresh(expanded);
	}

	protected getManualDatePickerOptions(key: string): DayPickerWeekOptions | undefined {
		if (!TASK_EDITOR_DAY_PICKER_DATE_KEYS.has(key)) return undefined;
		return {
			weekStart: this.settings.calendarWeekStart,
			showWeekNumbers: this.settings.calendarSidebarShowWeekNumbers,
			weeklyNoteFormat: this.settings.weeklyNoteFormat,
		};
	}

	protected getRepeatDayPickerPopoverOptions(): DayPickerWeekOptions {
		return {
			weekStart: this.settings.calendarWeekStart,
			showWeekNumbers: this.settings.calendarSidebarShowWeekNumbers,
			weeklyNoteFormat: this.settings.weeklyNoteFormat,
		};
	}

	private getDraftEstimateSeconds(): number {
		return Math.max(0, parseInt(this.fieldValues['estimate'] ?? '0', 10) || 0);
	}

	private getPersistedEstimateSeconds(): number {
		return this.estimateReallocationBaseSeconds;
	}

	private getDirectParentOperonId(): string {
		return (this.fieldValues['parentTask'] ?? '').trim();
	}

	private getDirectParentTask(): IndexedTask | null {
		const parentOperonId = this.getDirectParentOperonId();
		return parentOperonId ? this.indexer.getTask(parentOperonId) ?? null : null;
	}

	protected getEstimateReallocationProposal(): ManualEstimateReallocationProposal | null {
		return buildManualEstimateReallocationProposal({
			childOperonId: this.fieldValues['operonId'] ?? '',
			childLabel: this.description.trim(),
			persistedChildEstimateSeconds: this.getPersistedEstimateSeconds(),
			draftChildEstimateSeconds: this.getDraftEstimateSeconds(),
			directParentOperonId: this.getDirectParentOperonId(),
			getTaskById: (operonId: string) => this.indexer.getTask(operonId) ?? null,
			getChildIds: (operonId: string) => this.indexer.secondary.getChildIds(operonId),
		});
	}

	protected getEstimateReallocationTooltip(): string {
		const parentOperonId = this.getDirectParentOperonId();
		if (!parentOperonId) return t('taskEditor', 'estimateReallocationNoParent');
		const proposal = this.getEstimateReallocationProposal();
		if (proposal) {
			return proposal.coverage === 'full'
				? t('taskEditor', 'estimateReallocationTooltip')
				: t('taskEditor', 'estimateReallocationPartialTooltip');
		}
		if (this.getDraftEstimateSeconds() <= this.getPersistedEstimateSeconds()) {
			return t('taskEditor', 'estimateReallocationNeedsIncrease');
		}
		if (!this.getDirectParentTask()) return t('taskEditor', 'estimateReallocationNoParent');
		return t('taskEditor', 'estimateReallocationNoBudget');
	}

	private async promptConfirmAction(options: ConstructorParameters<typeof ConfirmActionModal>[1]): Promise<boolean> {
		return await new Promise<boolean>(resolve => {
			new ConfirmActionModal(this.app, options, resolve).open();
		});
	}

	protected async handleEstimateReallocationClick(): Promise<void> {
		const proposal = this.getEstimateReallocationProposal();
		if (!proposal || !this.onApplyEstimateReallocation) return;

		const comparisonTable = this.buildEstimateReallocationComparisonTable(proposal);
		const isPartial = proposal.coverage === 'partial';
		this.suspendAutoSave();
		try {
			const confirmed = await this.promptConfirmAction({
				title: t('modals', 'reallocateEstimate'),
				message: isPartial
					? t('taskEditor', 'estimateReallocationPartialConfirmMessage')
					: t('taskEditor', 'estimateReallocationConfirmMessage'),
				confirmText: isPartial
					? t('buttons', 'partiallySubtract')
					: t('buttons', 'subtractFromParents'),
				cancelText: t('buttons', 'keepAsIs'),
				comparisonTable,
			});
			if (!confirmed) return;

			if (!this.fieldValues['operonId']) {
				this.fieldValues['operonId'] = generateOperonId();
			}
			const childOperonId = this.fieldValues['operonId'];
			if (!childOperonId) return;

			const saved = await this.persistEditorState('estimate-reallocation');
			if (!saved.ok || !saved.clean) return;

			const applyResult = await this.onApplyEstimateReallocation({
				childOperonId,
				deltaSeconds: proposal.deltaSeconds,
				childEstimateBeforeSeconds: proposal.childEstimateBeforeSeconds,
				childEstimateAfterSeconds: proposal.childEstimateAfterSeconds,
				appliedSeconds: proposal.appliedSeconds,
				uncoveredSeconds: proposal.uncoveredSeconds,
				steps: proposal.steps.map(step => ({
					operonId: step.operonId,
					subtractSeconds: step.subtractSeconds,
					estimateBeforeSeconds: step.estimateBeforeSeconds,
					estimateAfterSeconds: step.estimateAfterSeconds,
				})),
			});
			if (applyResult.complete) {
				this.commitEstimateReallocationBaseline(proposal.childEstimateAfterSeconds);
			} else if (applyResult.committedSubtractSeconds > 0) {
				this.commitEstimateReallocationBaseline(Math.min(
					proposal.childEstimateAfterSeconds,
					proposal.childEstimateBeforeSeconds + applyResult.committedSubtractSeconds,
				));
			}

			this.syncTrackingFieldsFromIndex();
			this.refreshEstimateReallocationControl?.();
			if (!applyResult.complete) {
				new Notice(t('taskEditor', 'estimateReallocationUnavailable'));
				return;
			}
		} finally {
			this.resumeAutoSave();
		}
	}

	private buildEstimateReallocationComparisonTable(
		proposal: ManualEstimateReallocationProposal,
	): ConfirmActionComparisonTable {
		const rows: ConfirmActionComparisonRow[] = proposal.previewRows.map(row =>
			this.buildEstimateReallocationComparisonRow(row));
		return {
			requestedDeltaLabel: t('taskEditor', 'estimateReallocationRequestedDeltaLabel'),
			requestedDeltaValue: formatDurationHuman(proposal.deltaSeconds),
			headers: {
				label: t('taskEditor', 'estimateReallocationTableTask'),
				currentValue: t('taskEditor', 'estimateReallocationTableCurrentEstimate'),
				newValue: t('taskEditor', 'estimateReallocationTableNewEstimate'),
				currentTotal: t('taskEditor', 'estimateReallocationTableCurrentTotal'),
				newTotal: t('taskEditor', 'estimateReallocationTableNewTotal'),
			},
			rows,
		};
	}

	private buildEstimateReallocationComparisonRow(
		row: EstimateReallocationPreviewRow,
	): ConfirmActionComparisonRow {
		return {
			label: row.label,
			currentValue: formatDurationHuman(row.currentEstimateSeconds),
			newValue: formatDurationHuman(row.newEstimateSeconds),
			currentTotal: row.currentTotalEstimateSeconds == null
				? ''
				: formatDurationHuman(row.currentTotalEstimateSeconds),
			newTotal: row.newTotalEstimateSeconds == null
				? ''
				: formatDurationHuman(row.newTotalEstimateSeconds),
		};
	}

	private renderCoreTrackerActionButton(container: HTMLElement): void {
		const button = container.createEl('button', {
			cls: 'operon-editor-core-action-btn operon-editor-core-tracker-action',
			attr: { type: 'button' },
		});

		button.dataset.editorCommand = 'tracker';
		const refresh = () => {
			const operonId = this.getCurrentOperonId();
			const isRunning = !!operonId && this.timeTracker.isTimerRunning(operonId);
			const canStart = !!this.description.trim();
			const label = isRunning ? t('taskEditor', 'trackerStopButton') : t('taskEditor', 'trackerStartButton');
			button.disabled = !isRunning && !canStart;
			button.empty();
			const icon = getIcon(isRunning ? 'square' : 'play');
			if (icon) button.appendChild(icon);
			setAccessibleLabelWithoutTooltip(button, label);
			this.bindTaskEditorTooltip(button, label);
			button.classList.toggle('is-running', isRunning);
		};

		this.refreshCoreTrackerControl = refresh;
		refresh();

		button.addEventListener('click', asyncHandler('task editor tracker toggle failed', async () => {
			const currentId = this.getCurrentOperonId();
			if (currentId && this.timeTracker.isTimerRunning(currentId)) {
				await this.timeTracker.stop('manual');
				this.syncTrackingFieldsFromIndex();
				refresh();
				return;
			}

			const operonId = await this.ensureTaskReadyForTracking();
			if (!operonId) return;
			const started = await this.timeTracker.start(operonId, 'editor');
			if (!started) return;
			this.syncWorkflowFieldsFromIndex();
			this.syncTrackingFieldsFromIndex();
			refresh();
			this.refreshTrackingSessionsSection?.();
		}));
	}

	private renderTrackingSessionsSection(container: HTMLElement): void {
		const section = container.createDiv('operon-editor-tracking-sessions');
		const header = section.createDiv('operon-editor-tracking-sessions-header');
		const title = header.createEl('h6', { cls: 'operon-editor-core-title-badge operon-editor-tracking-sessions-title' });
		if (this.usesMobileLayout) this.appendCanonicalIcon(title, 'trackers', 'operon-editor-tracking-sessions-title-icon');
		title.createSpan({ text: this.usesMobileLayout ? t('taskEditor', 'trackingSessions') : this.desktopSectionLabel('sessions') });
		const addButton = header.createEl('button', {
			cls: 'operon-editor-core-action-btn operon-editor-tracking-sessions-add',
			attr: { type: 'button' },
		});
		const addSessionLabel = t('taskEditor', 'addSession');
		if (this.usesMobileLayout) {
			setIcon(addButton, 'plus');
			addButton.createSpan({ text: addSessionLabel });
		} else {
			setIcon(addButton, 'clock-plus');
			setAccessibleLabelWithoutTooltip(addButton, addSessionLabel);
			this.bindTaskEditorTooltip(addButton, addSessionLabel);
		}

		const list = section.createDiv('operon-editor-tracking-sessions-list');
		const more = this.usesMobileLayout ? null : section.createEl('button', {
			cls: 'operon-editor-tracking-sessions-more',
			attr: { type: 'button', 'aria-expanded': 'false' },
		});
		const moreLabel = more?.createSpan();
		const moreIcon = more?.createSpan();

		const openAddModal = async () => {
			const operonId = await this.ensureTaskReadyForTracking();
			if (!operonId) return;
			new TrackerSessionEditModal(this.app, {
				title: t('taskEditor', 'addSession'),
				contextTitle: this.description,
				taskNote: this.buildTrackerSessionTaskNoteOptions(operonId),
				onSave: async (start, end) => {
					const added = await this.timeTracker.addSession(operonId, start, end);
					if (!added) {
						new Notice(t('notifications', 'taskSaveFailed'));
						return false;
					}
					this.syncTrackingFieldsFromIndex();
					this.refreshCoreTrackerControl?.();
					this.refreshTrackingSessionsSection?.();
				},
			}).open();
		};

		addButton.addEventListener('click', () => {
			runAsyncAction('task editor add tracker session failed', openAddModal);
		});

		const refresh = () => {
			addButton.disabled = !this.description.trim();
			cleanupOperonHoverTooltips(list);
			list.empty();

			const sessions = this.getCurrentTaskSessions();
			if (sessions.length <= 3) this.desktopSessionsExpanded = false;
			if (more) {
				const hadFocus = more.ownerDocument.activeElement === more;
				more.hidden = sessions.length <= 3;
				const label = this.desktopSessionsExpanded ? t('taskEditor', 'showLess') : t('taskEditor', 'moreValues', { count: String(Math.max(0, sessions.length - 3)) });
				moreLabel?.setText(label);
				if (moreIcon) setIcon(moreIcon, this.desktopSessionsExpanded ? 'chevron-up' : 'chevron-down');
				more.setAttr('aria-expanded', String(this.desktopSessionsExpanded));
				setAccessibleLabelWithoutTooltip(more, `${t('taskEditor', 'trackingSessions')}: ${label}`);
				if (hadFocus && more.hidden) {
					if (addButton.disabled) this.focusDescriptionField(false);
					else addButton.focus({ preventScroll: true });
				}
			}
			list.hidden = !this.usesMobileLayout && sessions.length === 0;
			if (sessions.length === 0) {
				if (!this.usesMobileLayout) return;
				list.createDiv({
					cls: 'operon-editor-tracking-sessions-empty',
					text: t('taskEditor', 'noTrackingSessions'),
				});
				return;
			}

			for (const session of !more || this.desktopSessionsExpanded ? sessions : sessions.slice(0, 3)) {
				this.renderTrackingSessionRow(list, session);
			}
		};

		more?.addEventListener('click', () => {
			if (this.disposed) return;
			this.desktopSessionsExpanded = !this.desktopSessionsExpanded;
			refresh();
		});
		this.refreshTrackingSessionsSection = refresh;
		refresh();
	}

	private renderTrackingSessionRow(container: HTMLElement, session: TrackerSession): void {
		const desktop = !this.usesMobileLayout;
		const row = container.createDiv('operon-editor-tracking-session-row');
		bindDescendantFocusVisible(row);
		if (desktop) row.addClass('operon-editor-desktop-property-row');
		const duration = desktop ? row.createDiv('operon-editor-desktop-property-label operon-editor-session-duration') : null;
		if (duration) {
			this.appendCanonicalIcon(duration, 'duration', 'operon-editor-desktop-property-icon has-value');
			duration.createSpan({ cls: 'operon-editor-session-duration-text', text: formatDurationHuman(session.durationSeconds) });
			duration.setAttribute('role', 'button');
			duration.setAttribute('tabindex', '0');
			setAccessibleLabelWithoutTooltip(duration, t('taskEditor', 'editSession'));
			this.bindTaskEditorTooltip(duration, t('taskEditor', 'editSession'));
		}
		const body = row.createDiv('operon-editor-tracking-session-body');
		const range = body.createDiv({
			cls: 'operon-editor-tracking-session-range',
			text: `${this.formatSessionTimestamp(session.start)} - ${this.formatSessionEnd(session.start, session.end)}`,
		});
		this.appendWeekdayHint(range, session.start);
		if (!desktop) body.createDiv({
			cls: 'operon-editor-tracking-session-duration',
			text: formatDurationHuman(session.durationSeconds),
		});

		const actions = (desktop ? body : row).createDiv('operon-editor-tracking-session-actions');
		const edit = this.createSessionActionButton(actions, 'pencil', t('taskEditor', 'editSession'));
		const openSession = () => {
			new TrackerSessionEditModal(this.app, {
				title: t('taskEditor', 'editSession'),
				taskNote: this.buildTrackerSessionTaskNoteOptions(session.operonId),
				...buildTrackerSessionEditContext({
					taskLabel: session.task.description || this.description || session.operonId,
					start: session.start,
					end: session.end,
				}),
				initialStart: session.start,
				initialEnd: session.end,
				onSave: async (start, end) => {
					const updated = await this.timeTracker.updateSessionByRange(
						session.operonId,
						session.start,
						session.end,
						start,
						end,
						session.sessionIndex,
					);
					if (!updated) {
						new Notice(t('notifications', 'taskSaveFailed'));
						return false;
					}
					this.syncTrackingFieldsFromIndex();
					this.refreshCoreTrackerControl?.();
					this.refreshTrackingSessionsSection?.();
					new Notice(formatTaskNotice('time-session-edited', {
						description: this.description,
						indexedDescription: session.task.description,
						operonId: session.operonId,
					}));
				},
				onDelete: async () => {
					const deleted = await this.timeTracker.deleteSessionByRange(
						session.operonId,
						session.start,
						session.end,
						session.sessionIndex,
					);
					if (!deleted) {
						new Notice(t('notifications', 'taskSaveFailed'));
						return false;
					}
					this.syncTrackingFieldsFromIndex();
					this.refreshCoreTrackerControl?.();
					this.refreshTrackingSessionsSection?.();
				},
			}).open();
		};
		edit.addEventListener('click', openSession);
		duration?.addEventListener('click', openSession);
		duration?.addEventListener('keydown', event => {
			if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openSession(); }
		});

		if (desktop) return;

		const del = this.createSessionActionButton(actions, 'trash-2', t('taskEditor', 'removeSession'));
		del.addClass('is-danger');
		del.addEventListener('click', () => {
			new ConfirmActionModal(this.app, {
				title: t('taskEditor', 'deleteSessionTitle'),
				message: t('taskEditor', 'deleteSessionMessage', {
					range: `${this.formatSessionTimestamp(session.start)} - ${this.formatSessionEnd(session.start, session.end)}`,
				}),
				confirmText: t('taskEditor', 'deleteSessionConfirm'),
				cancelText: t('buttons', 'cancel'),
			}, asyncHandler('task editor tracker session delete failed', async confirmed => {
				if (!confirmed) return;
				const deleted = await this.timeTracker.deleteSessionByRange(
					session.operonId,
					session.start,
					session.end,
					session.sessionIndex,
				);
				if (!deleted) {
					new Notice(t('notifications', 'taskSaveFailed'));
					return;
				}
				this.syncTrackingFieldsFromIndex();
				this.refreshCoreTrackerControl?.();
				this.refreshTrackingSessionsSection?.();
			})).open();
		});
	}

	private buildTrackerSessionTaskNoteOptions(operonId: string): TrackerSessionTaskNoteOptions {
		return {
			operonId,
			sourcePath: this.getCompactTextSourcePath(),
			initialValue: this.fieldValues['note'] ?? '',
			taskDescription: this.description,
			taskColor: this.fieldValues['taskColor'] ?? null,
			icon: getConfiguredKeyMappingIcon('note', this.settings.keyMappings) || 'notebook-pen',
			onCommit: async value => {
				const previous = this.fieldValues['note'] ?? '';
				if (value !== previous) {
					if (value.trim()) {
						this.fieldValues['note'] = value;
					} else {
						delete this.fieldValues['note'];
					}
					this.noteCompactEditor?.setSourceValue(value, this.getCompactTextSourcePath());
					if (this.noteInputEl) {
						this.noteInputEl.value = value;
						this.autoSizeMobileTextarea(this.noteInputEl, 44);
					}
					this.updateMobileNoteVisibility();
					this.refreshMobileCoreButtons();
					this.markEdited();
				}
				const outcome = await this.flushPendingEditsOutcome('explicit-save');
				return outcome.ok && outcome.clean;
			},
		};
	}

	private renderRemoveControl(container: HTMLElement): void {
		if (!this.existingTask || !this.onRequestDelete) return;

		const control = this.createInlineField(container, '');
		const removeRow = control.parentElement;
		removeRow?.addClass('operon-editor-remove-field');
		if (removeRow) removeRow.dataset.editorCommand = 'remove';

		const button = control.createEl('button', {
			cls: 'operon-editor-core-action-btn operon-editor-core-danger-btn operon-editor-picker-button',
			attr: {
				type: 'button',
			},
		});
		const icon = getIcon('trash-2') ?? getIcon('trash');
		if (icon) button.appendChild(icon);
		setAccessibleLabelWithoutTooltip(button, t('buttons', 'remove'));
		this.bindTaskEditorTooltip(button, t('buttons', 'remove'));

		button.addEventListener('click', () => {
			void this.handleRemoveTaskClick();
		});
	}

	private async handleRemoveTaskClick(): Promise<void> {
		if (!this.existingTask || !this.onRequestDelete || this.deleteInProgress) return;
		this.deleteInProgress = true;
		this.suspendAutoSave();
		let deleted = false;
		try {
			const isYamlTask = this.fileBodyContext?.format === 'yaml';
			const expectedDirectChildCount = Math.max(
				0,
				this.getDeleteDirectChildCount?.(this.existingTask) ?? 0,
			);
			const baseMessage = isYamlTask
				? t('taskEditor', 'removeFileTaskMessage')
				: t('taskEditor', 'removeInlineTaskMessage');
			const childMessage = expectedDirectChildCount > 0
				? `\n\n${t('taskEditor', 'convertToPlainBlockerChildren', {
					count: String(expectedDirectChildCount),
				})}: ${t('taskEditor', 'clearParentTask')}.`
				: '';
			const confirmed = await this.promptConfirmAction({
				title: t('taskEditor', 'removeTaskTitle'),
				message: `${baseMessage}${childMessage}`,
				confirmText: t('buttons', 'confirm'),
				cancelText: t('buttons', 'cancel'),
			});
			if (!confirmed) return;
			const inFlight = this.persistInFlight;
			if (inFlight) {
				try {
					await inFlight;
				} catch (error) {
					console.error('Operon: task editor save failed before delete', error);
				}
			}
			let result: boolean | void;
			try {
				result = await this.onRequestDelete(
					this.existingTask,
					expectedDirectChildCount,
				);
			} catch (error) {
				console.error('Operon: task editor delete failed', error);
				new Notice(t('notifications', 'taskSaveFailed'));
				return;
			}
			if (result === false) return;
			deleted = true;
			this.disposed = true;
			this.refreshQuickFinishControl = null;
			this.checkboxSaveListenerController.abort();
			this.requestEditorClose('force-after-delete');
		} finally {
			if (!deleted) {
				this.deleteInProgress = false;
				this.resumeAutoSave();
			}
		}
	}

	private renderWorkflowFields(container: HTMLElement): void {
		this.renderWorkflowSurface(container);
	}

	protected renderTaskListPicker(group: HTMLElement, fieldKey: 'blocking' | 'blockedBy', label: string): void {
		const setting = new Setting(group);
		setting.settingEl.addClass('operon-dependency-setting', 'operon-editor-inline-picker-setting');
		const stack = setting.controlEl.createDiv('operon-editor-picker-stack');
		const anchor = this.createPickerAnchor(stack, label, {
			leadingIcon: () => this.resolveTaskSelectionIcon(fieldKey),
		});
		const selectedWrap = stack.createDiv('operon-editor-picker-selected operon-editor-task-selection-row');
		const currentTaskId = this.fieldValues['operonId'] ?? this.existingTask?.operonId ?? '';
		const oppositeFieldKey = fieldKey === 'blocking' ? 'blockedBy' : 'blocking';

		let selectedIds = normalizeListValues(
			splitTaskListValue(this.fieldValues[fieldKey]).filter(id => id !== currentTaskId),
		);
		let closePicker: (() => void) | null = null;

		const closeActivePicker = () => {
			if (!closePicker) return;
			const current = closePicker;
			closePicker = null;
			anchor.removeClass('is-picker-open');
			current();
		};

		const render = () => {
			this.renderTaskSelectionChips(selectedWrap, fieldKey, selectedIds, (operonId) => {
				closeActivePicker();
				selectedIds = selectedIds.filter(existing => existing !== operonId);
				this.setDelimitedFieldValue(fieldKey, selectedIds);
				render();
				this.markEdited();
				this.refreshWorkflowPickerSurfaceValues();
			});
		};

		const openPicker = () => {
			if (closePicker) return;
			closePicker = showDependencyTaskPicker(anchor, {
				fieldKey,
				value: selectedIds.join('; '),
				oppositeValue: this.fieldValues[oppositeFieldKey] ?? '',
				allTasks: this.indexer.getAllTasks(),
				getAllTasks: () => this.indexer.getAllTasks(),
				subscribeIndexUpdates: listener => this.indexer.subscribeIndexUpdates(listener),
				pipelines: this.settings.pipelines,
				keyMappings: this.settings.keyMappings,
				excludedIds: currentTaskId ? [currentTaskId] : [],
				closeOnSelect: this.shouldCloseWorkflowPickerOnSelect(),
				onSave: (payload) => {
					const nextIds = normalizeListValues(splitTaskListValue(payload[fieldKey]).filter(id => id !== currentTaskId));
					const nextValue = (payload[fieldKey] ?? '').trim();
					const nextOppositeValue = (payload[oppositeFieldKey] ?? '').trim();
					if (areStringArraysEqual(selectedIds, nextIds)
						&& nextValue === (this.fieldValues[fieldKey] ?? '').trim()
						&& nextOppositeValue === (this.fieldValues[oppositeFieldKey] ?? '').trim()) {
						return;
					}
					selectedIds = nextIds;
					this.setDelimitedFieldValue(fieldKey, nextIds);
					if (nextOppositeValue) this.fieldValues[oppositeFieldKey] = nextOppositeValue;
					else delete this.fieldValues[oppositeFieldKey];
					render();
					this.markEdited();
					if (selectedIds.length > 0) {
						this.refreshWorkflowActionButtonStates();
					} else {
						closeActivePicker();
						this.refreshWorkflowPickerSurfaceValues();
					}
				},
				onClose: () => {
					closePicker = null;
					anchor.removeClass('is-picker-open');
				},
			});
			anchor.addClass('is-picker-open');
		};

		anchor.addEventListener('click', (event) => {
			event.preventDefault();
			openPicker();
		});
		anchor.addEventListener('keydown', (event) => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			openPicker();
		});

		this.setDelimitedFieldValue(fieldKey, selectedIds);
		render();
	}

	protected renderSubtaskPicker(group: HTMLElement): void {
		const currentTaskId = this.fieldValues['operonId'] ?? this.existingTask?.operonId ?? '';

		const setting = new Setting(group);
		setting.settingEl.addClass('operon-dependency-setting', 'operon-editor-inline-picker-setting');
		const stack = setting.controlEl.createDiv('operon-editor-picker-stack');
		const anchor = this.createPickerAnchor(stack, t('taskEditor', 'subtasks'), {
			leadingIcon: () => this.resolveTaskSelectionIcon('subtasks'),
		});
		const selectedWrap = stack.createDiv('operon-editor-picker-selected operon-editor-task-selection-row');

		let closePicker: (() => void) | null = null;

		const closeActivePicker = () => {
			if (!closePicker) return;
			const current = closePicker;
			closePicker = null;
			anchor.removeClass('is-picker-open');
			current();
		};

		// If no operonId yet, keep the same surface but block interaction.
		if (!currentTaskId) {
			anchor.addClass('is-locked');
			this.bindEditorHoverTooltip(anchor, {
				content: t('taskEditor', 'subtasksSaveFirst'),
				taskColor: () => this.getThemeColor(),
			});
			anchor.addEventListener('click', event => {
				event.preventDefault();
			});
			anchor.addEventListener('keydown', event => {
				if (event.key !== 'Enter' && event.key !== ' ') return;
				event.preventDefault();
			});
			return;
		}

		const excludedIds = new Set<string>([currentTaskId, ...this.collectAncestorIds(currentTaskId)]);

		let selectedIds: string[] = this.getWorkflowSubtaskIds(currentTaskId);

		const render = () => {
			this.renderTaskSelectionChips(selectedWrap, 'subtasks', selectedIds, (operonId) => {
				closeActivePicker();
				selectedIds = selectedIds.filter(existing => existing !== operonId);
				this.workflowDraftSubtaskParentId = currentTaskId;
				this.workflowDraftSubtaskIds = [...selectedIds];
				render();
				this.updateExistingSubtaskParent(operonId, null);
				this.refreshWorkflowPickerSurfaceValues();
			});
			if (group.hasClass('operon-editor-desktop-property-value')) this.setupDesktopSubtaskLayout(selectedWrap);
		};

		const syncParentLinks = (nextIds: string[]) => {
			const previousIds = selectedIds;
			const normalizedNext = normalizeListValues(nextIds.filter(id => !excludedIds.has(id)));
			if (areStringArraysEqual(previousIds, normalizedNext)) return;
			selectedIds = normalizedNext;
			this.workflowDraftSubtaskParentId = currentTaskId;
			this.workflowDraftSubtaskIds = [...selectedIds];
			render();
			const removedIds = previousIds.filter(id => !normalizedNext.includes(id));
			const addedIds = normalizedNext.filter(id => !previousIds.includes(id));
			for (const removedId of removedIds) {
				this.updateExistingSubtaskParent(removedId, null);
			}
			for (const addedId of addedIds) {
				this.updateExistingSubtaskParent(addedId, currentTaskId);
			}
			this.refreshWorkflowPickerSurfaceValues();
		};

		const openPicker = () => {
			if (closePicker) return;
			closePicker = showSubtasksPicker(anchor, {
				value: selectedIds,
				allTasks: this.indexer.getAllTasks(),
				excludedIds: Array.from(excludedIds),
				closeOnSelect: this.shouldCloseWorkflowPickerOnSelect(),
				onChange: (operonIds) => syncParentLinks(operonIds),
				onClose: () => {
					closePicker = null;
					anchor.removeClass('is-picker-open');
				},
			});
			anchor.addClass('is-picker-open');
		};

		anchor.addEventListener('click', (event) => {
			event.preventDefault();
			openPicker();
		});
		anchor.addEventListener('keydown', (event) => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			openPicker();
		});

		render();
	}

	protected renderParentTaskPicker(group: HTMLElement): void {
		const setting = new Setting(group);
		setting.settingEl.addClass('operon-editor-parent-setting', 'operon-editor-inline-picker-setting');
		const parentStack = setting.controlEl.createDiv('operon-editor-picker-stack operon-editor-picker-stack--single');
		const parentAnchor = this.createPickerAnchor(parentStack, t('taskEditor', 'parentTask'), {
			leadingIcon: () => this.resolveTaskSelectionIcon('parentTask'),
		});
		const parentSelectedWrap = parentStack.createDiv('operon-editor-picker-selected operon-editor-task-selection-row');
		const currentTaskId = this.fieldValues['operonId'] ?? this.existingTask?.operonId ?? '';
		const excludedParentIds = new Set<string>();
		if (currentTaskId) {
			excludedParentIds.add(currentTaskId);
			for (const descendantId of this.indexer.secondary.getAllDescendantIds(currentTaskId)) {
				excludedParentIds.add(descendantId);
			}
		}
		let selectedParentId = (this.fieldValues['parentTask'] ?? '').trim();
		let closePicker: (() => void) | null = null;

		const closeActivePicker = () => {
			if (!closePicker) return;
			const current = closePicker;
			closePicker = null;
			parentAnchor.removeClass('is-picker-open');
			current();
		};

		const render = () => {
			parentSelectedWrap.replaceChildren();
			parentSelectedWrap.classList.toggle('is-empty', !selectedParentId);
			parentAnchor.classList.toggle('is-locked', !!selectedParentId);
			this.bindEditorHoverTooltip(parentAnchor, {
				content: selectedParentId ? t('taskEditor', 'parentTaskClearFirst') : '',
				taskColor: () => this.getThemeColor(),
			});
			if (!selectedParentId) return;
			const task = this.indexer.getTask(selectedParentId);
			const label = task?.description?.trim() || selectedParentId;
			parentSelectedWrap.appendChild(this.createTaskSelectionChip(
				label,
				this.resolveTaskSelectionIcon('parentTask'),
				t('taskEditor', 'parentTaskClearCurrent'),
				() => {
					closeActivePicker();
					selectedParentId = '';
					delete this.fieldValues['parentTask'];
					render();
					this.markEdited();
					this.refreshEstimateReallocationControl?.();
					this.refreshWorkflowPickerSurfaceValues();
					window.requestAnimationFrame(() => parentAnchor.focus());
				},
			));
		};

		const openPicker = () => {
			if (closePicker || selectedParentId) return;
			const filteredTasks = this.indexer
				.getAllTasks()
				.filter(task => !excludedParentIds.has(task.operonId));
			closePicker = showParentTaskPicker(parentAnchor, {
				rankingTasks: this.indexer.getAllTasks(),
				value: selectedParentId,
				allTasks: filteredTasks,
				onSelect: (operonId) => {
					selectedParentId = operonId.trim();
					if (selectedParentId) this.fieldValues['parentTask'] = selectedParentId;
					else delete this.fieldValues['parentTask'];
					render();
					this.markEdited();
					this.refreshEstimateReallocationControl?.();
					this.refreshWorkflowActionButtonStates();
				},
				onClose: () => {
					closePicker = null;
					parentAnchor.removeClass('is-picker-open');
				},
			});
			parentAnchor.addClass('is-picker-open');
		};

		parentAnchor.addEventListener('click', (event) => {
			event.preventDefault();
			if (selectedParentId) return;
			openPicker();
		});
		parentAnchor.addEventListener('keydown', (event) => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			if (selectedParentId) return;
			openPicker();
		});

		render();
	}

	private renderActions(_container: HTMLElement): void {
		return;
	}

	private async requestSubtask(requestedKind?: 'inline'): Promise<void> {
		if (!this.description.trim()) {
			new Notice(t('notifications', 'taskSaveFailed'));
			return;
		}

		if (!this.fieldValues['operonId']) {
			this.fieldValues['operonId'] = generateOperonId();
		}
		const saved = await this.flushPendingEdits();

		if (!saved || !this.onRequestSubtask || !this.fieldValues['operonId']) {
			new Notice(t('notifications', 'taskSaveFailed'));
			return;
		}

		try {
			await this.onRequestSubtask({
				requestedKind,
				parentOperonId: this.fieldValues['operonId'],
				parentDescription: this.description,
				parentFieldValues: { ...this.fieldValues },
				parentTags: [...this.tags],
				onBeforeCreate: () => this.flushPendingEdits(),
				onCreated: () => this.refreshAfterExternalSubtaskCreated(),
			});
		} catch {
			new Notice(t('notifications', 'taskSaveFailed'));
		}
	}

	private getCurrentOperonId(): string | null {
		return this.fieldValues['operonId'] ?? this.existingTask?.operonId ?? null;
	}

	private getCurrentIndexedTask(): IndexedTask | null {
		const operonId = this.getCurrentOperonId();
		return operonId ? this.indexer.getTask(operonId) ?? null : null;
	}

	private getCurrentTaskSessions(): TrackerSession[] {
		const operonId = this.getCurrentOperonId();
		return operonId ? this.timeTracker.getTaskSessions(operonId) : [];
	}

	private syncTrackingFieldsFromIndex(): void {
		const indexed = this.getCurrentIndexedTask();
		if (!indexed) return;

		for (const key of ['trackers', 'duration', 'activeTracker', 'totalEstimate', 'totalDuration', 'datetimeModified']) {
			const value = indexed.fieldValues[key] ?? (key === 'datetimeModified' ? indexed.datetimeModified : '');
			if (value) this.fieldValues[key] = value;
			else delete this.fieldValues[key];
			this.syncExistingTaskFieldSnapshot(key, value);
		}
		this.refreshMobileCoreButtons();
	}

	private syncWorkflowFieldsFromIndex(): void {
		const indexed = this.getCurrentIndexedTask();
		if (!indexed) return;

		this.checkbox = indexed.checkbox;
		this.persistedCheckbox = indexed.checkbox;
		for (const key of ['status', 'dateCompleted', 'dateCancelled']) {
			const value = indexed.fieldValues[key] ?? '';
			if (value) {
				this.fieldValues[key] = value;
				this.persistedFieldValues[key] = value;
			} else {
				delete this.fieldValues[key];
				delete this.persistedFieldValues[key];
			}
			this.syncExistingTaskFieldSnapshot(key, value);
		}
		if (this.existingTask) {
			this.existingTask.checkbox = indexed.checkbox;
		}
		this.refreshMobileCoreButtons();
	}

	private syncExistingTaskFieldSnapshot(key: string, value: string): void {
		if (!this.existingTask) return;

		const existingField = this.existingTask.fields.find(field => field.key === key);
		if (!value) {
			if (!existingField) return;
			this.existingTask.fields = this.existingTask.fields.filter(field => field.key !== key);
			return;
		}

		if (existingField) {
			existingField.value = value;
			existingField.rawValue = value;
			return;
		}

		this.existingTask.fields.push(buildTaskEditorOperonField(key, value, this.settings.keyMappings));
	}

	private syncExistingTaskCanonicalState(state: TaskEditorCanonicalState): void {
  if (state.mappedProperties) {
   const next = { ...state.mappedProperties };
   for (const [key, property] of Object.entries(this.mappedPropertyBaselines)) if (this.removedMappedProperties.has(key) || (this.fieldValues[key] ?? '') !== (this.persistedFieldValues[key] ?? '')) next[key] = property;
   this.mappedPropertyBaselines = next;
  }
		if (!this.existingTask) return;

		this.existingTask.description = state.description;
		this.existingTask.checkbox = state.checkbox;
		this.existingTask.tags = [...state.tags];
		if (state.sourceFields) this.existingTask.fields = state.sourceFields.map(field => ({ ...field }));
		const existingKeys = new Set(this.existingTask.fields.map(field => field.key));
		for (const key of existingKeys) {
			if (isManagedTaskFieldCanonicalKey(key, this.settings.keyMappings)
				&& !state.sourceFields?.some(field => field.key === key)
				&& !Object.prototype.hasOwnProperty.call(state.fieldValues, key)) {
				this.syncExistingTaskFieldSnapshot(key, '');
			}
		}
		for (const [key, value] of Object.entries(state.fieldValues)) {
            if (state.sourceFields?.some(field => field.key === key) && (!value || !CANONICAL_KEY_MAP.has(key))) continue;
			this.syncExistingTaskFieldSnapshot(key, value);
		}
		this.existingTask.operonId = state.fieldValues['operonId'] ?? this.existingTask.operonId;
	}

	private applyCanonicalSaveCommit(
		state: TaskEditorCanonicalState,
		submitted: {
			description: string;
			checkbox: ParsedTask['checkbox'];
			tags: string[];
			fieldValues: Record<string, string>;
		},
	): void {
		if (this.description === submitted.description) {
			this.description = state.description;
		}
		if (this.checkbox === submitted.checkbox) {
			this.checkbox = state.checkbox;
		}
		if (areStringArraysEqual(this.tags, submitted.tags)) {
			this.tags = [...state.tags];
		}
		this.fieldValues = mergeCanonicalFieldValuesIntoDraft(
			this.fieldValues,
			submitted.fieldValues,
			{ ...Object.fromEntries((state.sourceFields ?? []).map(field => [field.key, field.value])), ...state.fieldValues },
		);

		this.persistedDescription = state.description;
		this.persistedCheckbox = state.checkbox;
		this.persistedTags = [...state.tags];
		this.persistedFieldValues = { ...Object.fromEntries((state.sourceFields ?? []).map(field => [field.key, field.value])), ...state.fieldValues };
		this.syncExistingTaskCanonicalState(state);
	}

	private async ensureTaskReadyForTracking(): Promise<string | null> {
		if (!this.description.trim()) return null;

		if (!this.fieldValues['operonId']) {
			this.fieldValues['operonId'] = generateOperonId();
		}

		const operonId = this.fieldValues['operonId'];
		if (!operonId) return null;

		if (this.hasBeenEdited || this.persistInFlight || !this.getCurrentIndexedTask()) {
			const saved = await this.flushPendingEdits();
			if (!saved) return null;
		}

		const indexed = await this.waitForIndexedTask(operonId);
		if (!indexed) {
			new Notice(t('notifications', 'taskNotInIndex'));
			return null;
		}
		return operonId;
	}

	private async waitForIndexedTask(operonId: string, attempts = 24, delayMs = 60): Promise<IndexedTask | null> {
		for (let attempt = 0; attempt < attempts; attempt++) {
			const task = this.indexer.getTask(operonId);
			if (task) return task;
			await delayWithActiveWindow(delayMs);
		}
		return null;
	}

	private async flushPendingEdits(): Promise<boolean> {
		const outcome = await this.flushPendingEditsOutcome('explicit-save');
		return outcome.ok && outcome.clean;
	}

	private async flushPendingEditsOutcome(reason: PersistReason): Promise<TaskEditorSaveOutcome> {
		for (let attempt = 0; attempt < 2; attempt += 1) {
			const outcome = await this.persistEditorState(reason);
			if (!outcome.ok || this.readSource && this.disposed || this.conflicts?.length) return outcome;
			if (!this.hasBeenEdited) {
				return { ...outcome, clean: true };
			}
			if (!this.description.trim()) {
				return { ok: false, reason: 'description-required' };
			}
		}
		return { ok: false, reason: 'edit-raced' };
	}

	private createSessionActionButton(container: HTMLElement, iconName: string, label: string): HTMLButtonElement {
		const button = container.createEl('button', {
			cls: 'operon-editor-core-action-btn operon-editor-tracking-session-action',
			attr: { type: 'button' },
		});
		setIcon(button, iconName);
		setAccessibleLabelWithoutTooltip(button, label);
		this.bindTaskEditorTooltip(button, label);
		return button;
	}

	private formatSessionTimestamp(value: string): string {
		const date = parseLocalDatetime(value);
		if (!date) return value;
		const dateKey = value.substring(0, 10);
		const dateLabel = this.usesMobileLayout ? formatTrackerDayHeader(this.app, dateKey) : formatUiDate(dateKey, this.settings);
		return `${dateLabel}, ${formatUiTime(this.app, this.settings, value)}`;
	}

	private formatSessionEnd(start: string, end: string): string {
		const startDate = parseLocalDatetime(start);
		const endDate = parseLocalDatetime(end);
		if (!startDate || !endDate) return end;

		const sameDay = startDate.getFullYear() === endDate.getFullYear()
			&& startDate.getMonth() === endDate.getMonth()
			&& startDate.getDate() === endDate.getDate();
		if (!sameDay) return this.formatSessionTimestamp(end);

		return formatUiTime(this.app, this.settings, end);
	}

	// --- Child Task Writer ---

	private updateExistingSubtaskParent(childId: string, parentId: string | null): void {
		const update = this.onUpdateExistingSubtaskParent;
		if (!update) return;
		runAsyncAction('task editor subtask parent update failed', async () => {
			await update(childId, parentId);
		});
	}

	// --- Save Logic ---

	markEdited(): void {
		if (this.disposed) return;
		// Moving Starts at can shift the draft day. A lossy conversion still needs its own approval.
		const edit = this.scheduledEdit, day = this.fieldValues.dateScheduled ?? '';
		if (edit && day !== edit.value && !scheduledNeedsConsent(edit.source)) this.scheduledEdit = { ...edit, value: day };
		this.refreshQuickFinishControl?.();
		this.hasBeenEdited = true;
		this.restored = false;
		if (this.recovery) this.renderPendingEdits();
		this.editVersion += 1;
		if ((this.desktopPropertyRows?.size ?? 0) > 0) this.refreshDesktopPropertyRows();
		this.notifyPropertyContentChanged();
		this.scheduleSave();
	}

	/** Whether the user has made unsaved changes. */
	get isEdited(): boolean {
		return this.hasBeenEdited;
	}

	private scheduleSave(): void {
		if (this.disposed) return;
		if (this.saveTimer) clearWindowTimeout(this.saveTimer);
		if (this.autoSaveSuspended) return;
		this.saveTimer = setWindowTimeout(
			() => { void this.persistEditorState('autosave'); },
			TASK_EDITOR_AUTOSAVE_DELAY_MS,
		);
	}

	private suspendAutoSave(): void {
		this.autoSaveSuspended = true;
		if (this.saveTimer) {
			clearWindowTimeout(this.saveTimer);
			this.saveTimer = null;
		}
	}

	private resumeAutoSave(): void {
		if (this.disposed) return;
		this.autoSaveSuspended = false;
		if (this.hasBeenEdited && !this.restored) {
			this.scheduleSave();
		}
	}

	private normalizeSemanticFieldValues(values: Record<string, string>): Record<string, string> {
		const normalized: Record<string, string> = {};
		for (const [key, value] of Object.entries(values)) {
			if (key === 'pinned' || key === 'datetimeModified') continue;
			const normalizedValue = String(value ?? '').trim();
			if (!normalizedValue) continue;
			normalized[key] = normalizedValue;
		}
		return normalized;
	}

	private getSemanticDraftSnapshot(): TaskEditorSemanticSnapshot {
		return {
			description: this.description.trim(),
			checkbox: this.checkbox,
			tags: normalizeListValues(this.tags.map(tag => tag.replace(/^#/, ''))),
			fieldValues: this.normalizeSemanticFieldValues(this.fieldValues),
			inlineCompletionMode: this.inlineCompletionMode,
		};
	}

	private getSemanticPersistedSnapshot(): TaskEditorSemanticSnapshot {
		return {
			description: this.persistedDescription.trim(),
			checkbox: this.persistedCheckbox,
			tags: normalizeListValues(this.persistedTags.map(tag => tag.replace(/^#/, ''))),
			fieldValues: this.normalizeSemanticFieldValues(this.persistedFieldValues),
			inlineCompletionMode: this.persistedInlineCompletionMode,
		};
	}

	private hasSemanticDraftChanges(): boolean {
		if (this.scheduledEdit || this.isNewTask || this.getFilePropertyChanges().length > 0 || this.getInlinePropertyChanges().length > 0) return true;
		const draft = this.getSemanticDraftSnapshot();
		const persisted = this.getSemanticPersistedSnapshot();
		if (draft.description !== persisted.description) return true;
		if (draft.checkbox !== persisted.checkbox) return true;
		if (!areStringArraysEqual(draft.tags, persisted.tags)) return true;
		if (draft.inlineCompletionMode !== persisted.inlineCompletionMode) return true;

		const draftEntries = Object.entries(draft.fieldValues).sort(([left], [right]) => left.localeCompare(right));
		const persistedEntries = Object.entries(persisted.fieldValues).sort(([left], [right]) => left.localeCompare(right));
		if (draftEntries.length !== persistedEntries.length) return true;
		for (let index = 0; index < draftEntries.length; index += 1) {
			const [draftKey, draftValue] = draftEntries[index];
			const [persistedKey, persistedValue] = persistedEntries[index];
			if (draftKey !== persistedKey || draftValue !== persistedValue) return true;
		}

		return false;
	}

	private hasCompactTextCommitIntent(): boolean {
		return (
			this.descriptionCompactEditor?.getCommit().shouldCommit === true
			|| this.noteCompactEditor?.getCommit().shouldCommit === true
		);
	}

	private commitNoOpSaveBaseline(): void {
		this.persistedDescription = this.description;
		this.persistedCheckbox = this.checkbox;
		this.persistedTags = [...this.tags];
		this.persistedFieldValues = { ...this.fieldValues };
		this.persistedFileBodyDraft = this.fileBodyDraft;
		this.persistedInlineCompletionMode = this.inlineCompletionMode;
		this.hasBeenEdited = false;
		this.conflicts = [];
		this.scheduledWorkflow = false;
		this.restored = false;
		if (this.recovery) this.renderPendingEdits();
	}

	private commitEstimateReallocationBaseline(seconds: number): void {
		this.estimateReallocationBaseSeconds = Math.max(0, seconds);
	}

	private syncCheckboxWithWorkflowStatus(): TaskEditorWorkflowSyncResult {
		const currentCompleted = (this.fieldValues['dateCompleted'] ?? '').trim();
		const currentCancelled = (this.fieldValues['dateCancelled'] ?? '').trim();
		const previousCompleted = (this.persistedFieldValues['dateCompleted'] ?? '').trim();
		const previousCancelled = (this.persistedFieldValues['dateCancelled'] ?? '').trim();
		const completedChanged = currentCompleted !== previousCompleted;
		const cancelledChanged = currentCancelled !== previousCancelled;

		if (currentCompleted && currentCancelled) {
			new Notice(t('taskEditor', 'terminalDateConflict'));
			return { ok: false, reason: 'terminal-conflict' };
		}

		let reverseKey: 'dateCompleted' | 'dateCancelled' | null = null;
		let reverseValue = '';
		if (completedChanged && currentCompleted) {
			reverseKey = 'dateCompleted';
			reverseValue = currentCompleted;
		} else if (cancelledChanged && currentCancelled) {
			reverseKey = 'dateCancelled';
			reverseValue = currentCancelled;
		} else if (cancelledChanged) {
			reverseKey = 'dateCancelled';
		} else if (completedChanged) {
			reverseKey = 'dateCompleted';
		}

		if (reverseKey) {
			const resolution = resolveReverseWorkflowFromTerminalDate(
				this.settings.pipelines,
				this.fieldValues['status'],
				this.settings.defaultPipelineName,
				reverseKey,
				reverseValue,
			);
			if (!resolution.isValid || !resolution.workflow) {
				new Notice(resolution.errorMessage ?? t('taskEditor', 'terminalDateWorkflowResolveFailed'));
				return { ok: false, reason: 'workflow-resolution-failed' };
			}

			this.fieldValues['status'] = resolution.workflow.value;
			this.checkbox = resolution.checkbox;
			if (reverseKey === 'dateCompleted' && reverseValue) {
				this.fieldValues['dateCompleted'] = reverseValue;
				delete this.fieldValues['dateCancelled'];
			} else if (reverseKey === 'dateCancelled' && reverseValue) {
				this.fieldValues['dateCancelled'] = reverseValue;
				delete this.fieldValues['dateCompleted'];
			} else {
				delete this.fieldValues['dateCompleted'];
				delete this.fieldValues['dateCancelled'];
			}
			return { ok: true };
		}

		const resolved = resolveWorkflowStatus(this.settings.pipelines, this.fieldValues['status']);
		if (!resolved) return { ok: true };

		const today = localNow().substring(0, 10);
		this.checkbox = resolved.checkbox;

		if (resolved.terminalDateKey === 'dateCompleted') {
			if (!this.fieldValues['dateCompleted']) {
				this.fieldValues['dateCompleted'] = today;
			}
			delete this.fieldValues['dateCancelled'];
		} else if (resolved.terminalDateKey === 'dateCancelled') {
			if (!this.fieldValues['dateCancelled']) {
				this.fieldValues['dateCancelled'] = today;
			}
			delete this.fieldValues['dateCompleted'];
		} else {
			delete this.fieldValues['dateCompleted'];
			delete this.fieldValues['dateCancelled'];
		}
		return { ok: true };
	}

	private async persistEditorState(reason: PersistReason = 'autosave'): Promise<TaskEditorSaveOutcome> {
		const allowedDestroyCloseSave = reason === 'close-save' && this.destroyCloseSaveInFlight;
		if ((this.disposed && !allowedDestroyCloseSave) || this.deleteInProgress) {
			return { ok: false, reason: 'write-rejected' };
		}
		if (this.persistInFlight) return this.persistInFlight;

		const run: Promise<TaskEditorSaveOutcome> = (async (): Promise<TaskEditorSaveOutcome> => {
			this.sourceRefreshGeneration++;
			const versionAtStart = this.editVersion;
			if (this.saveTimer) {
				clearWindowTimeout(this.saveTimer);
				this.saveTimer = null;
			}
			if (!this.description.trim()) return { ok: false, reason: 'description-required' };

			if (!this.fieldValues['operonId']) {
				this.fieldValues['operonId'] = generateOperonId();
			}
			if (parseRepeatRule(this.fieldValues['repeat']) && !this.fieldValues['repeatSeriesId']) {
				this.fieldValues['repeatSeriesId'] = generateRepeatSeriesId();
			}
			this.syncDerivedRepeatFieldsFromDraft();

			const statusBeforeAutomation = this.fieldValues.status;
			this.maybeApplyScheduledAutomationToEditorState();
			this.scheduledWorkflow ||= statusBeforeAutomation !== this.fieldValues.status;

			const workflowSync = this.syncCheckboxWithWorkflowStatus();
			if (!workflowSync.ok) {
				return workflowSync;
			}

			if (!this.restoredKeys?.length && !this.conflicts?.length && !this.hasSemanticDraftChanges() && !this.hasCompactTextCommitIntent()) {
				this.commitNoOpSaveBaseline();
				this.refreshEstimateReallocationControl?.();
				return { ok: true, status: 'no-change', clean: true };
			}

			this.syncTrackingFieldsFromIndex();

			const now = localNow();
			this.fieldValues['datetimeModified'] = now;

			for (const field of this.existingTask?.fields ?? []) if (!Object.prototype.hasOwnProperty.call(this.fieldValues, field.key) && this.hasSourceProperty(field.key) && (this.mappedPropertyBaselines[field.key] || this.fileBodyContext?.format === 'inline' && editorMappedProperties({ [field.sourceKey]: null }, this.settings.keyMappings, {}, this.settings.inlinePropertyDefinitions)[field.key])) this.fieldValues[field.key] = '';
   const fields = Object.entries(this.fieldValues)
				.filter(([key, value]) => key !== 'pinned' && (!!value || !isManagedTaskFieldCanonicalKey(key, this.settings.keyMappings) || this.existingTask?.fields.some(field => field.key === key)))
				.map(([key, value]) => buildTaskEditorOperonField(
					key,
					value,
					this.settings.keyMappings,
					this.existingTask?.fields.find(field => field.key === key),
				));

			const task: ParsedTask = {
				lineNumber: this.existingTask?.lineNumber ?? 0,
				filePath: this.existingTask?.filePath ?? '',
				checkbox: this.checkbox,
				checkboxRange: this.existingTask?.checkboxRange ?? { from: 0, to: 0 },
				timePrefix: this.existingTask?.timePrefix ?? null,
				timePrefixRange: this.existingTask?.timePrefixRange ?? null,
				description: this.description,
				descriptionRange: this.existingTask?.descriptionRange ?? { from: 0, to: 0 },
				fields,
				tags: this.tags,
				tagTokens: this.existingTask?.tagTokens ?? [],
				metadataTailRange: this.existingTask?.metadataTailRange ?? null,
				operonId: this.fieldValues['operonId'],
				rawLine: this.existingTask?.rawLine ?? '',
			};

			const taskLine = serializeTask(task, this.settings.keyMappings);
			const existingParentTaskId = (
				this.existingTask?.fields.find(field => field.key === 'parentTask')?.value ?? ''
			).trim();
			const nextParentTaskId = (this.fieldValues['parentTask'] ?? '').trim();
			const existingScheduledDate = (
				this.existingTask?.fields.find(field => field.key === 'dateScheduled')?.value ?? ''
			).trim();
			const nextScheduledDate = (this.fieldValues['dateScheduled'] ?? '').trim();
			const resolveIntent = (before: string, after: string): 'unchanged' | 'explicitly-set' | 'explicitly-cleared' => {
				if (before === after) return 'unchanged';
				return after ? 'explicitly-set' : 'explicitly-cleared';
			};
			const savedFileProperties = this.getFilePropertyChanges(true);
   const savedInlineProperties = this.getInlinePropertyChanges();
   if (savedInlineProperties.some(change => !change.mappedKey && !this.canEditFileProperty(this.fileProperties.get(change.sourceName)!))) return { ok: false, reason: 'write-rejected' };
   if (savedFileProperties.length && (savedFileProperties.some(change => !change.mappedKey && !this.canEditFileProperty(this.fileProperties.get(change.propertyName)!)))) return { ok: false, reason: 'write-rejected' };
			const savedDescription = this.description;
			const savedTitleChange = this.editsFileTaskTitle
				&& (this.fieldValues['fileTaskDisplayTitle'] ?? '') !== (this.persistedFieldValues['fileTaskDisplayTitle'] ?? '')
				? this.fieldValues['fileTaskDisplayTitle'] ?? '' : undefined;
			if (savedTitleChange !== undefined) {
				this.fileTaskTitleRevision++;
				this.renderFileTaskNameRow();
			}
			const savedTitleRevision = this.fileTaskTitleRevision;
			const isCurrentTitle = (): boolean =>
				(!this.disposed || allowedDestroyCloseSave)
				&& savedTitleRevision === this.fileTaskTitleRevision
				&& savedTitleChange?.trim() === (this.fieldValues['fileTaskDisplayTitle'] ?? '').trim();
			const savedCheckbox = this.checkbox;
			const savedTags = [...this.tags];
			const savedFieldValues = { ...this.fieldValues };
			const savedCheckboxBodyRevision = this.checkboxBodyRevision;
			const savedFileBodyDraft = this.fileBodyDraft;
			const savedInlineCompletionMode = this.inlineCompletionMode;
			const descriptionSurface = this.descriptionCompactEditor;
			const noteSurface = this.noteCompactEditor;
			const savedDescriptionSurfaceDraft = descriptionSurface?.getDraft() ?? null;
			const savedNoteSurfaceDraft = noteSurface?.getDraft() ?? null;
			const descriptionSurfaceShouldCommit =
				descriptionSurface?.getCommit().shouldCommit ?? false;
			const noteSurfaceShouldCommit =
				noteSurface?.getCommit().shouldCommit ?? false;
			const scheduledEdit = this.scheduledEdit;
			let saveResult: TaskEditorSaveCallbackResult;
   if (this.recovery) this.submittedKeys = this.editorChangedKeys(this.taskSourceState(true), this.taskSourceState());
   this.submittedFileProperties = new Set([...savedFileProperties.map(change => change.propertyName), ...savedInlineProperties.map(change => change.sourceName)]);
			try {
				saveResult = await this.onSave({
					...(savedTitleChange !== undefined ? { fileTaskDisplayTitleChange: savedTitleChange } : {}),
					taskLine,
					...(this.readSource && this.taskOperonId ? { sourceSync: {
						operonId: this.taskOperonId,
						baseline: { ...this.taskSourceState(true), mappedProperties: this.mappedPropertyBaselines },
						file: this.recovery?.file,
						scheduledWorkflow: this.scheduledWorkflow, scheduledEdit,
						awaiting: this.conflicts,
						modeChanged: savedInlineCompletionMode !== this.persistedInlineCompletionMode,
						changedKeys: this.editorChangedKeys(this.taskSourceState(true), this.taskSourceState()),
					} } : {}),
                    inlineSourceFields: this.existingTask?.fields.map(field => ({ ...field })),
					isNew: this.isNewTask,
     ...(savedFileProperties.length ? { fileProperties: savedFileProperties } : {}),
     ...(savedInlineProperties.length ? { inlineProperties: savedInlineProperties } : {}),
					parentTaskIntent: resolveIntent(existingParentTaskId, nextParentTaskId),
					dateScheduledIntent: resolveIntent(existingScheduledDate, nextScheduledDate),
					inlineCompletionMode: savedInlineCompletionMode,
					fileBody: this.fileBodyContext
						? {
							filePath: this.fileBodyContext.filePath,
							content: savedFileBodyDraft,
							expectedContent: this.persistedFileBodyDraft,
							dirty: false,
							format: this.fileBodyContext.format,
							targetLine: this.fileBodyContext.targetLine,
						}
						: null,
				});
			} catch (error) {
				console.error('Operon: task editor save failed', error);
				new Notice(t('notifications', 'taskSaveFailed'));
				return { ok: false, reason: 'write-threw' };
			} finally { this.submittedFileProperties.clear(); this.submittedKeys = []; }
			const pending = isTaskEditorSaveCommit(saveResult) ? saveResult.pending ?? [] : [];
			const held = pending.flatMap(group => group.keys);
			const waits = (key?: string, name?: string) => key ? held.includes(key === 'tags' ? '_tags' : key)
				: pending.some(group => group.property?.name === name);
			if (this.readSource && this.disposed && this.parked && this.recovery && this.taskOperonId
				&& isTaskEditorSaveCommit(saveResult)) {
				this.recovery.drafts.settle(this.recovery.file, this.taskOperonId, this.parked, {
					description: savedDescription, checkbox: savedCheckbox, tags: savedTags, fieldValues: savedFieldValues,
				}, saveResult, savedFileProperties, savedInlineProperties, savedInlineCompletionMode, waits, scheduledEdit);
			}
			if (this.readSource && this.disposed) return saveResult === false || saveResult === null
				? { ok: false, reason: 'write-rejected' }
				: { ok: true, status: 'saved', clean: versionAtStart === this.editVersion };
			if (saveResult === false || saveResult === null) {
				return { ok: false, reason: 'write-rejected' };
			}
   for (const change of savedFileProperties) {
    if (waits(change.mappedKey, change.propertyName)) continue;
    if (change.mappedKey) {
     if (this.removedMappedProperties.get(change.mappedKey) === change) { this.removedMappedProperties.delete(change.mappedKey); delete this.mappedPropertyBaselines[change.mappedKey]; }
     continue;
    }
    const entry = this.fileProperties.get(change.propertyName);
    const result = isTaskEditorSaveCommit(saveResult) ? saveResult.fileProperties?.find(item => item.propertyName === change.propertyName) : undefined;
    const snapshot = isTaskEditorSaveCommit(saveResult) ? saveResult.filePropertySnapshots?.find(item => item.propertyName === change.propertyName)?.expectation : undefined;
    const committed = snapshot ?? { present: !change.remove, value: result ? result.value : change.value };
    if (entry) {
     if (!!entry.remove === !!change.remove && rawYamlPropertyExpectationsEqual({ present: true, value: entry.value as RawYamlPropertyValue }, { present: true, value: change.value })) {
      if (!committed.present) this.fileProperties.delete(change.propertyName);
      else entry.value = Array.isArray(committed.value) ? [...committed.value] : committed.value;
     }
     entry.baseline = committed;
    }
   }
   for (const change of savedInlineProperties) {
    if (waits(change.mappedKey, change.sourceName)) continue;
    if (change.mappedKey) { if (this.removedInlineProperties.get(change.mappedKey) === change) this.removedInlineProperties.delete(change.mappedKey); continue; }
    const entry = this.fileProperties.get(change.sourceName);
    const committed = isTaskEditorSaveCommit(saveResult) ? saveResult.inlineProperties?.find(item => item.sourceName.toLowerCase() === change.sourceName.toLowerCase()) : undefined;
    if (!entry || !committed) continue;
    const acknowledged = committed.state === 'valid' ? committed.value : committed.rawValue ?? null;
    if (change.mutation.kind === 'remove' && entry.remove || change.mutation.kind === 'set' && !entry.remove && rawYamlPropertyExpectationsEqual({ present: true, value: entry.value as RawYamlPropertyValue }, { present: true, value: change.mutation.value })) {
     if (!committed.present) this.fileProperties.delete(change.sourceName);
     else entry.value = Array.isArray(acknowledged) ? [...acknowledged] : acknowledged;
    }
    entry.inline = committed; entry.baseline = { present: committed.present, value: acknowledged };
    entry.readonly = committed.state !== 'valid' && committed.state !== 'missing';
   }
   if (savedFileProperties.length || savedInlineProperties.length) {
    // A source read captured before this commit cannot replace its acknowledged baseline.
    this.filePropertyGeneration++;
    void this.refreshDesktopFileProperties();
   }

			const descriptionUnchangedSinceSubmit = this.description === savedDescription;
			const noteUnchangedSinceSubmit =
				(this.fieldValues['note'] ?? '') === (savedFieldValues['note'] ?? '');
			const descriptionSurfaceUnchangedSinceSubmit =
				this.descriptionCompactEditor === descriptionSurface
				&& descriptionSurface?.getDraft() === savedDescriptionSurfaceDraft;
			const noteSurfaceUnchangedSinceSubmit =
				this.noteCompactEditor === noteSurface
				&& noteSurface?.getDraft() === savedNoteSurfaceDraft;
			if (isTaskEditorSaveCommit(saveResult)) {
				const before = held.length ? { baseline: this.taskSourceState(true), draft: this.taskSourceState(), mapped: this.mappedPropertyBaselines } : null;
				this.applyCanonicalSaveCommit(saveResult.canonicalState, {
					description: savedDescription,
					checkbox: savedCheckbox,
					tags: savedTags,
					fieldValues: savedFieldValues,
				});
				if (before) {
					this.overlayEditorFields(before.baseline, before.draft, held);
					for (const key of held) if (before.mapped[key]) this.mappedPropertyBaselines[key] = before.mapped[key];
				}
				this.pendingSource = saveResult.canonicalState;
				this.restoredKeys = [];
				if (!held.includes('dateScheduled')) {
					this.scheduledWorkflow = false;
					if (this.scheduledEdit) this.scheduledEdit = remainingScheduledEdit(this.scheduledEdit, scheduledEdit);
				}
				this.conflicts = pending;
				this.pendingSignature = '';
				this.partial = !!saveResult.partial;
				this.restored = false;
				if (this.recovery) this.renderPendingEdits();
			} else {
				if (saveResult && typeof saveResult === 'object') {
					console.warn('Operon: task editor save returned an invalid canonical state; using submitted state');
				}
				this.persistedDescription = savedDescription;
				this.persistedCheckbox = savedCheckbox;
				this.persistedTags = savedTags;
				this.persistedFieldValues = savedFieldValues;
			}
			this.refreshFileTaskName();
			if (this.checkboxBodyRevision === savedCheckboxBodyRevision && this.fileBodyDraft === savedFileBodyDraft
				&& isTaskEditorSaveCommit(saveResult) && saveResult.fileBody) {
				const previousSourcePath = this.existingTask?.filePath ?? this.fileBodyContext?.filePath;
				this.fileBodyContext = saveResult.fileBody;
				this.fileBodyDraft = saveResult.fileBody.initialContent;
				this.persistedFileBodyDraft = this.fileBodyDraft;
				if (this.existingTask) {
					this.existingTask.filePath = saveResult.fileBody.filePath;
					this.existingTask.lineNumber = (saveResult.fileBody.targetLine ?? 0) + (saveResult.fileBody.lineNumberOffset ?? 0);
				}
				this.updateSourceContextLayout();
    if (previousSourcePath !== saveResult.fileBody.filePath) this.rootEl?.dispatchEvent(new CustomEvent('operon-editor-source-location', { bubbles: true, detail: { operonId: this.taskOperonId, filePath: saveResult.fileBody.filePath } }));
			} else if (this.checkboxBodyRevision === savedCheckboxBodyRevision) this.persistedFileBodyDraft = savedFileBodyDraft;
			if (!held.includes('repeat') && !held.includes('repeatSeriesId')) this.persistedInlineCompletionMode = savedInlineCompletionMode;
			const compactTextSourcePath = this.getCompactTextSourcePath();
			if (
				descriptionSurfaceShouldCommit && !held.includes('_description') && !held.includes('fileTaskDisplayTitle')
				&& descriptionUnchangedSinceSubmit
				&& descriptionSurfaceUnchangedSinceSubmit
			) {
				this.descriptionCompactEditor?.acceptCommittedValue(
					this.editsFileTaskTitle ? this.persistedFieldValues['fileTaskDisplayTitle'] ?? this.persistedDescription : this.persistedDescription,
					compactTextSourcePath,
				);
			} else if (!descriptionSurfaceShouldCommit && descriptionSurfaceUnchangedSinceSubmit) {
				this.descriptionCompactEditor?.setSourceValue(
					this.editableName,
					compactTextSourcePath,
				);
			}
			if (
				noteSurfaceShouldCommit && !held.includes('note')
				&& noteUnchangedSinceSubmit
				&& noteSurfaceUnchangedSinceSubmit
			) {
				this.noteCompactEditor?.acceptCommittedValue(
					this.persistedFieldValues['note'] ?? '',
					compactTextSourcePath,
				);
			} else if (!noteSurfaceShouldCommit && noteSurfaceUnchangedSinceSubmit) {
				this.noteCompactEditor?.setSourceValue(
					this.fieldValues['note'] ?? '',
					compactTextSourcePath,
				);
			}
			if (!held.includes('estimate') && (reason === 'explicit-save' || reason === 'close-save')) {
				this.commitEstimateReallocationBaseline(this.getDraftEstimateSeconds());
			}
			this.refreshEstimateReallocationControl?.();
			if (!held.includes('fileTaskDisplayTitle') && savedTitleChange !== undefined && this.onFileTaskTitleChanged && isCurrentTitle()) {
				const suggestion = await this.onFileTaskTitleChanged(savedTitleChange.trim());
				if (this.fileTaskNameRow && isCurrentTitle()) {
					if (suggestion) this.renderFileTaskRenameRow(suggestion, isCurrentTitle);
					else this.renderFileTaskNameRow();
				}
			}

			this.isNewTask = false;
			if (versionAtStart === this.editVersion) {
				this.hasBeenEdited = !!pending.length;
			} else {
				this.hasBeenEdited = true;
				this.scheduleSave();
			}
			return { ok: true, status: 'saved', clean: !this.hasBeenEdited };
		})();

		this.persistInFlight = run;
		try {
			return await run;
		} finally {
			if (this.persistInFlight === run) {
				this.persistInFlight = null;
				if (this.readSource) void this.refreshTaskSource();
			}
		}
	}

	save(): void {
		void this.persistEditorState('explicit-save');
	}

	private maybeApplyScheduledAutomationToEditorState(): void {
		if (!shouldTriggerOneShotAutomation(this.persistedFieldValues['dateScheduled'], this.fieldValues['dateScheduled'])) {
			return;
		}
		if (this.checkbox !== 'open') return;

		const workflow = resolveAutomationWorkflowStatus(
			this.settings.pipelines,
			this.fieldValues['status'],
			this.settings.defaultPipelineName,
			'scheduled',
		);
		if (!workflow) return;

		this.fieldValues['status'] = workflow.value;
	}
}
