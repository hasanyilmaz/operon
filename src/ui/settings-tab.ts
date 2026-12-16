import { normalizeWeekStart } from '../core/calendar-row-week';
import type { ReadingTaskRowCallbacks } from './reading-task-row';
import { resolveCoreQuickSwitcherOpenBehavior, normalizeCoreQuickSwitcherOpenBehavior, DEFAULT_STATUS_DOCK_TIMER_DIAL_SIZE, STATUS_DOCK_TIMER_DIAL_SIZES, normalizeStatusDockTimerDialSize } from '../types/settings';
import { normalizeStatusDockSections, STATUS_DOCK_AVAILABLE_SECTION_IDS, type StatusDockSection, type StatusDockSectionId } from '../types/status-dock-sections';
import { kanbanAxisSummary } from './kanban/kanban-axis-labels';
import { cloneKanbanAxesPayload } from '../core/kanban-axis-model';
import { prepareCustomKeyTypeReuse } from './custom-key-type-reuse';
import { normalizeFilenameRule } from '../core/filename-rule';
import { hasFileTaskDisplayTitleMapping } from '../core/raw-yaml-property';
import { saveDesktopBackdropDimming } from './modal-backdrop';
import { BACKGROUND_DIMMING_OPTIONS, normalizeBackgroundDimming } from '../core/background-dimming';
import { TASK_INFO_CHIPS, isTaskInfoChipKey } from '../core/task-info-chips';
import { FileSuggest } from './file-suggest';
import { syncCustomPropertyType } from '../core/custom-property-type-sync';
import { getNativePropertyIndex } from '../indexer/native-property-index';
import { notifyPropertyTypeChanges } from './table/table-file-property';
import type { TasksConversionUiIntegration } from './tasks-conversion-controller';
import { normalizeTaskEditorSections, type TaskEditorSection } from '../types/task-editor-sections';
import { changeTaskEditorLayout } from '../core/task-editor-layout';
import { renderTaskEditorSectionsSettings } from './settings/task-editor-section-settings';
import { editorSectionLabel } from './editor-sections-layout';
import type { InterfaceIconRowSelection } from './settings/interface-editor-ui';
import { AUTOMATION_CONFIRMATIONS, DEFAULT_MOVE_CONFIRMATION, MOVE_CONFIRMATIONS, isAutomationRulesSettings, readAutomationRules, type AutomationRule, type AutomationConfirmation } from '../core/automation-rules';
import type { MovePlanOptions } from '../core/automation-change-plan';
import { savedAutomationRunError, type AutomationEditorSource } from './automation-rule-modal';
import { projectIndexedNativeProperties } from './table/table-native-property';
import { automationConfirmationOptions, automationOptionKey, mountAutomationRules, openAutomationEditor } from './settings/automation-rules';
import { scopeSettingsModal, scopeSettingsDefinitions, setSettingsScope } from './settings/settings-scope';
import { PropertyPoolValueSession } from './property-value-pool-values';
import { buildPropertyValuePoolSettings } from './settings/property-value-pool-settings';
import { readPropertyPoolPreferences, type PropertyPoolPreferences } from '../core/property-value-pool';
import { CANVAS_POOL_WIDTHS, CANVAS_POOL_ROWS, isTaskCardSetting, normalizeTaskCardSettings, TASK_CARD_WIDTHS, type TaskCardSettings } from '../types/task-card';
/**
 * Operon settings tab.
 * Provides UI for all plugin settings in Obsidian Settings panel.
 *
 * Spec Section 5.4.1 — Key Mapping Settings (UI):
 * - Full key mapping table with editable visiblePropertyName
 * - Type badge per key
 * - Validation (no duplicate visiblePropertyNames)
 *
 * Also covers: Timing, Index, Display, Pipelines sections.
 */

import * as Obsidian from 'obsidian';
import { AbstractInputSuggest, App, Notice, Platform, Plugin, PluginSettingTab, Setting, TFile, TFolder, ToggleComponent, getIcon, SettingPage, setIcon, setTooltip } from 'obsidian';
import type { SettingGroup, ButtonComponent, DropdownComponent, ExtraButtonComponent, SettingControl, SettingDefinition, SettingDefinitionGroup, SettingDefinitionItem, SettingDefinitionPage, TextComponent } from 'obsidian';
import { OperonSettings, DEFAULT_SETTINGS, DEFAULT_INLINE_TASK_TARGET_FILE, DEFAULT_INLINE_TASK_HEADING_KEYWORD, DEFAULT_INLINE_TASK_PARENT_FILE_HEADING_KEYWORD, KeyMapping, FilterSet, CALENDAR_TIME_GRID_SCALE_OPTIONS, CALENDAR_AUTO_SCROLL_POSITION_OPTIONS, CALENDAR_SIDEBAR_WIDTH_MIN, CALENDAR_SIDEBAR_WIDTH_MAX, CALENDAR_MOBILE_SLOT_MINUTES_OPTIONS, CALENDAR_MOBILE_AGENDA_PAST_DAYS_OPTIONS, CALENDAR_MOBILE_AGENDA_FUTURE_DAYS_OPTIONS, CALENDAR_MOBILE_ALL_DAY_VISIBLE_TASK_LIMIT_OPTIONS, DUPLICATE_ALERT_DELAY_SECONDS_OPTIONS, DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS, REMINDER_CATCH_UP_WINDOW_MINUTE_OPTIONS, CHILD_TASK_INHERITANCE_TAGS_KEY, CALENDAR_MOBILE_SOURCE_PRESET_SETTING_BY_VIEW_MODE, CALENDAR_MOBILE_VIEW_MODE_ENABLED_SETTING_BY_VIEW_MODE, createExternalCalendarSourceId, ExternalCalendarSource, TaskCreatorToolbarItem, TASK_CREATOR_TOOLBAR_FIELD_ORDER, TASK_CREATOR_FALLBACK_FIELD_ICONS, TASK_EDITOR_WORKFLOW_PICKER_ORDER, TASK_EDITOR_MOBILE_CORE_TOOL_ORDER, TASK_EDITOR_MOBILE_CORE_FALLBACK_ICONS, TaskEditorMobileCoreToolItem, TaskEditorWorkflowPickerItem, INLINE_TASK_COMPACT_CHIP_ORDER, INLINE_TASK_COMPACT_FALLBACK_ICONS, TASK_FINDER_DEFAULT_SCOPE_ORDER, TaskFinderDefaultScopeKey, normalizeTaskEditorMobileCoreTools, normalizeTaskFinderShortcutValue, normalizeTaskFinderResultBehavior, normalizeMiniCalendarClickAction, resolveMiniCalendarClickAction, normalizeTaskAfterCreateAction, FLOW_TIME_PAUSE_MINUTE_OPTIONS, FLOW_TIME_DEFAULT_SESSION_MINUTE_OPTIONS, cloneFilterSet, getNumericConstraint, isChildTaskInheritanceEligibleFieldKey, isNumericSettingKey, normalizeCalendarSidebarDefaultExpansionState, normalizeChildTaskInheritanceFields, normalizeChildTaskInheritanceStatusPipelineSource, normalizeFallbackTaskIconSource, normalizeTaskStatusIconColorSource, normalizeInlineTaskHeadingKeyword, normalizeSpecificFileHeading, normalizeInlineTaskParentFileHeadingKeyword, normalizeStoredFileTaskTemplateId, setNumericSetting, isSupportedLanguage, normalizeDateDisplayFormat, type CalendarDayTitleAction, type CalendarMobileAllDayVisibleTaskLimit, type CalendarMobileSourcePresetSettingKey, type CalendarMobileViewModeEnabledSettingKey, type CalendarSidebarDefaultStateKey, type ChildTaskInheritanceStatusPipelineSource, type FallbackTaskIconSource, type FileTaskPipelineLocationRule, type OperonLanguage, type WorkspaceTweaksPropertiesScope } from '../types/settings';
import type { ProjectSerialScope } from '../types/settings';
import {
	isNonEnglishSupportedLanguage,
	type NonEnglishOperonLanguage,
} from '../types/settings';
import { getMissingDefaultKeyMappingCollisions } from '../types/settings';
import {
	createProjectSerialScopeId,
	formatProjectSerialLabel,
	normalizeProjectSerialPrefix,
	previewProjectSerialScopeAdd,
	previewProjectSerialScopeDelete,
} from '../core/project-serials';
import { clonePipeline, composeStatusValue, createPipelineId, createStatusId, Pipeline, StatusDefinition } from '../types/pipeline';
import {
	buildWorkflowStatusIdentityIndex,
	resolveConfiguredStatusIdentity,
} from '../core/workflow-status-identity';
import { getConfiguredKeyMappingIcon } from '../core/key-mapping-icons';
import { validatePipelineTaxonomy } from '../core/pipeline-taxonomy-validation';
import { PriorityDefinition, DEFAULT_PRIORITIES, clonePriorityDefinition, createPriorityId } from '../types/priority';
import { CalendarPreset, createCalendarPresetId } from '../types/calendar';
import {
	TABLE_EMBED_DEFAULT_WIDTH_PERCENT_OPTIONS,
	TABLE_EMBED_VISIBLE_ROW_OPTIONS,
	TABLE_GANTT_SPLIT_OPTIONS,
	cloneTablePreset,
	normalizeTableEmbedDefaultWidthPercent,
	normalizeTableEmbedVisibleRows,
	type TableEmbedDefaultWidthPercent,
	type TableEmbedVisibleRows,
	type TablePreset,
	type TablePresetPatch,
} from '../types/table';
import { GANTT_SCALES, GANTT_UNIT_WIDTH_MULTIPLIERS } from '../types/gantt';
import { APPEARANCE_SCHEME_LIGHT_OPTIONS, APPEARANCE_SCHEME_DARK_OPTIONS, addAppearanceSchemeOptions } from './appearance-schemes';
import {
	CONFIGURABLE_CONTEXTUAL_MENU_ACTIONS,
	resolveContextualMenuActionOrder,
	CONFIGURABLE_CONTEXTUAL_MENU_SURFACE_GROUPS,
	CONTEXTUAL_MENU_SURFACE_LABEL_KEYS,
	getContextualMenuActionIcon,
	isContextualMenuActionSupportedOnSurface,
	type ContextualMenuActionHandler,
	type ContextualMenuActionId,
	type ContextualMenuSurface,
} from '../core/contextual-menu-engine';
import {
	KANBAN_SORT_FIELD_OPTIONS,
	KanbanPreset,
	KanbanSortDirection,
	KanbanSortEmptyPlacement,
	KanbanSortMode,
	KanbanSortRule,
	KanbanSwimlaneBy,
	createDefaultKanbanSortRules,
	createKanbanPresetId,
	isBuiltInKanbanSwimlaneBy,
	normalizeKanbanCustomFieldReference,

} from '../types/kanban';
import { OperonStorage } from '../storage/operon-storage';
import type { TablePresetFileConflictResolutionResult } from '../types/table-preset-file-conflict';
import { PinnedCache } from '../storage/pinned-cache';
import { getPinnedTasksForDisplay, type PinnedTaskSortMode } from '../core/pinned-task-query';
import type { OperonCommandLinks } from '../systems/operon-command-links';
import { renderUriBuilder } from './settings/uri-builder';
import { getCurrentLang, installI18nLocale, t } from '../core/i18n';
import { getDateDisplayFormatDropdownOptions } from '../core/ui-date-format';
import type { LocalePackManager } from '../core/locale-pack-manager';
import { buildLanguagePackDropdownOptions } from './language-pack-options';
import { buildCoreGeneralSettingsPlan } from './settings/core-general-settings-plan';
import { mountDeveloperApiDeclarativeSettingsEntryV1 } from './settings/developer-api-settings-route';
import { getReleaseNotesForManualView } from '../core/release-notes';
import { asHTMLElement } from '../core/dom-compat';
import { getAppLocale, isDailyNotesCoreAvailable } from '../core/obsidian-app';
import { resolveEffectiveInlineTaskSaveMode } from '../core/inline-task-save-mode';
import { isPeriodicNoteKindAvailable } from '../core/periodic-note-settings';
import {
	DEFAULT_DAILY_NOTE_FORMAT,
	DEFAULT_WEEKLY_NOTE_FORMAT,
	formatPeriodicNoteTitleFromDateKey,
	type PeriodicNoteKind,
} from '../core/periodic-note-path';
import { isSafeVaultRelativePath } from '../core/vault-path-safety';
import { localToday } from '../core/local-time';
import {
	cloneDefaultColorPalette,
	localizeColorPaletteNames,
	normalizeColorPalette,
	normalizeColorPaletteHex,
	normalizeColorPaletteName,
	type ColorPaletteEntry,
} from '../core/color-palette';
import { FilterSetModal, type FilterModalEvalDeps } from './filter-set-modal';
import { ExternalCalendarSourceEditModal } from './external-calendar-source-edit-modal';
import { CalendarPresetQuickSettingsModal } from './calendar/calendar-preset-quick-settings-modal';
import { TablePresetQuickSettingsModal } from './table/table-preset-quick-settings-modal';
import { getTableFilePropertyIndex } from './table/table-file-property';
import {
	resolveTableParentSearchVisibleTaskIds,
	resolveTableSearchScopedTasks,
} from './table/table-search-scope';
import { KanbanPresetQuickSettingsModal } from './kanban/kanban-preset-quick-settings-modal';
import { OperonIndexer } from '../indexer/indexer';
import { ConfirmActionModal } from './confirm-action-modal';
import { WorkflowPipelineRepairModal } from './workflow-pipeline-repair-modal';
import { FileTaskMigrationProgressModal } from './file-task-migration-progress-modal';
import { OperonReleaseNotesModal } from './release-notes-modal';
import { openOperonDocsTarget } from './operon-docs-link';
import { showFilterSetPicker } from './filter-set-picker';
import { buildCalendarHiddenTimeOptions } from './calendar/calendar-hidden-time-options';
import { closeFloatingPanelsForRoot } from './field-pickers/common';
import { bindOperonHoverTooltip, cleanupOperonHoverTooltips } from './operon-hover-tooltip';
import { setAccessibleLabelWithoutTooltip } from './accessibility-label';
import { createInlineTaskCompactChipElement } from './compact-task-layout';
import { openExternalUrl } from './external-link-actions';
import {
	getReminderSystemNotificationPermission,
	isSupportedReminderSoundFile,
	ReminderSoundPreviewController,
	requestReminderSystemNotificationPermission,
} from '../systems/reminder-delivery';
import { ReminderSoundPackManager } from '../core/reminder-sound-pack-manager';
import {
	buildPipelineRenamePlan,
	collectPipelineRenamePreview,
	PipelineRenamePreview,
	shouldConfirmPipelineRenameMigration,
} from '../core/pipeline-rename-migration';
import {
	workflowTaxonomySnapshotsEqual,
	type PrepareWorkflowFieldRenameInput,
} from '../systems/workflow-field-rename-coordinator';
import {
	applyPriorityRenamePlanToDefaultPriority,
	buildPriorityRenamePlan,
	collectPriorityRenamePreview,
	PriorityRenameExecutionResult,
	PriorityRenamePreview,
} from '../core/priority-rename-migration';
import {
	buildPipelineNameDraft,
	buildPipelineStatusLabelDraft,
	createUniqueTaxonomyLabel,
	hasDuplicatePriorityLabel,
	hasDuplicateStatusLabel,
	resolveDefaultPriorityAfterDelete,
} from '../core/settings-taxonomy-rules';
import {
	buildFileTaskTemplateOptions,
	getTopLevelMarkdownFilesInFolder,
} from '../core/file-task-templates';
import { getKeyMappingDescription } from './key-mapping-descriptions';
import { CustomKeyMappingModal } from './custom-key-mapping-modal';
import {
	buildCustomFieldUsageSummaries,
	getKanbanSwimlaneCustomFieldOptions,
	getManagedCustomFieldMappings,
	getManagedCustomFieldOptionMapping,
	getManagedCustomFieldOptions,
	moveCustomKeyMappingOrder,
	type CustomFieldUsageSummary,
} from '../core/managed-task-fields';
import { CANONICAL_KEY_ORDER } from '../types/keys';
import {
	type RepeatSeriesPropertyRemovalPickerOption,
} from './repeat-series-property-removal-picker-modal';
import {
	RepeatSeriesPropertyCleanupModal,
	type RepeatSeriesPropertyCleanupModalSavePayload,
} from './repeat-series-property-cleanup-modal';
import { buildRepeatSeriesContexts, deriveTemporalTemplateFromTask } from '../systems/recurrence-domain';
import { detectRepeatSeriesNamingConfig } from '../systems/recurring-file-naming';
import {
	CALENDAR_PRESET_TASK_COLOR_SOURCES,
	CALENDAR_TASK_COLOR_SOURCES,
	PINNED_DOCK_TASK_COLOR_SOURCES,
	TASK_STATUS_ICON_COLOR_SOURCES,
	addTaskColorSourceOptions,
	getTaskColorSourceLabel,
	normalizeTaskColorSource,
} from '../core/task-color-source';
import { normalizeTaskIconValue } from '../core/task-icon-value';
import {
	getNormalFilterSets,
	isDynamicFileTaskFilterSet,
	isDynamicSubtasksFilterSet,
	isSpecialDynamicFilterSet,
	isSpecialDynamicFilterSetId,
	normalizeDynamicFileTaskFilterSet,
	normalizeDynamicSubtasksFilterSet,
} from '../core/dynamic-file-task-filter';
import {
	isExcludedFolderConflictWithFileTasksFolder,
	normalizeSettingsFolderPath,
	sanitizeExcludedFoldersForFileTasksFolder,
} from '../core/settings-folder-rules';
import {
	applyFileTaskMigration,
	collectFileTaskMigrationPropertyKeyCandidates,
	collectFileTaskMigrationPropertyValueCandidates,
	collectFileTaskMigrationTagCandidates,
	FileTaskMigrationRule,
	FileTaskMigrationRuleType,
	FileTaskMigrationScanResult,
	normalizeFileTaskMigrationTag,
	scanFileTaskMigration,
	validateFileTaskMigrationScan,
} from '../core/file-task-migration';
import { renderCompactChipSettingsSection } from './settings/compact-chip-settings-renderer';
import { runSettingsAsync, settingsAsyncHandler } from './settings/async-settings-action';
import { bindKeyMappingPropertyInput } from './settings/key-mapping-property-input';
import { parsePresetNumber } from './settings/preset-control-helpers';
import { renderTaskColorSourceSelectButton, showTaskColorSourceSelectMenu } from './task-color-source-select';
import { shouldRenderRepeatSeriesYamlRemovalRow } from './settings/repeat-yaml-removal-visibility';
import {
	type DeveloperApiGrantApprovalBindingV1,
	type DeveloperApiGrantCapabilityV1,
} from '../agent-runtime/developer-api';
import {
	buildDeveloperApiGrantApprovalUiState,
	type DeveloperApiGrantApprovalUiInputV1,
} from './settings/developer-api-grant-ui-state';
import type { SecurityAuditEventV1 } from '../agent-runtime/runtime';
import {
	downloadSettingsBackupArtifact,
	openSettingsBackupRestorePicker,
	settingsBackupT,
	SettingsBackupRestoreModal,
	type SettingsBackupUiIntegration,
} from './settings-backup-ui';
export type {
	SettingsBackupUiIntegration,
	SettingsBackupApplyResult,
	SettingsBackupPreviewDecisions,
	SettingsBackupRestorePreview,
	SettingsBackupSelectedFile,
} from './settings-backup-ui';
import {

	removeKanbanManualOrderForPresetDelete,
} from '../systems/kanban-manual-order-runtime';
import { createSettingsCollapsibleCard } from './settings/collapsible-card';
import {
	createWorkflowActionButton,
	createWorkflowColorSwatch,
	createWorkflowGridHeader,
	createWorkflowInput,
	createWorkflowInlineAddRow,
} from './settings/workflow-editor-ui';
import {
	createInterfaceMatrixHeaderIcon,
	createInterfaceMatrixButton,
	renderInterfaceIconToggleSection,
} from './settings/interface-editor-ui';
import {
	createSettingsListCard,
	createSettingsListCardActionButton,
	createSettingsListCardChip,
} from './settings/settings-list-ui';
import { openSettingsIconPickerModal } from './settings/settings-icon-picker-modal';
import type { TaskEditorPropertyRef } from '../types/task-editor-sections';
import { bindPropertyIcon } from './property-icon-presentation';
import { openPropertyIconPicker } from './settings/property-icon-picker';
import { resolveEditorWorkflowPickerIcon } from './editor-property-fields';
import { openSettingsColorPickerModal } from './settings/settings-color-picker-modal';
import { renderSettingsIconPickerRow } from './settings/settings-icon-picker-ui';
import {
	OPERON_SETTINGS_SEARCH_REGISTRY,
	type OperonSettingsSearchEntry,
	type OperonSettingsSearchTextKey,
} from './settings/settings-search-registry';
import { getCustomFieldIcon, getCustomFieldLabel, getCustomFieldMapping } from './custom-field-surfaces';
import { buildTableGroupSortFieldCatalog } from './table/table-field-catalog';
import { createTablePresetFromSource } from './table/table-preset-model';
import {
	clonePresetFavorites,
	isPresetFavorite,
	togglePresetFavorite,
	type PresetFavoriteKind,
	type PresetFavorites,
} from '../core/preset-favorites';
import { getPresetFavoriteActionLabel } from './preset-favorite-button';
import {
	createSettingsCollapsibleSection,
	attachNativeSettingsDocsTooltip,
	attachDeclarativeSettingsPageTitleAction,
	createSettingsAddButton,
	renderDropdownSetting,
	renderNativeSettingsGroupedSection,
	renderNativeSettingsPageTitleAction,
	renderSettingsHeading,
	renderTextSetting,
	renderToggleSetting,
	type DropdownSettingOption,
	type NativeSettingsDocsActionOptions,
} from './settings/settings-ui';

type RepeatSeriesYamlRemovalRowModel = {
	rowId: string;
	seriesId: string;
	title: string;
	path: string | null;
	rawValue: string;
	isMissing: boolean;
};

type RepeatSeriesYamlRemovalSeriesOption = RepeatSeriesPropertyRemovalPickerOption & {
	latestTask: import('../types/fields').IndexedTask;
};

interface ChildTaskInheritanceFieldOption {
	key: string;
	label: string;
	icon: string;
	type: KeyMapping['type'];
	searchText: string;
}

type OperonSettingsPrimaryTabId = 'core' | 'tasks' | 'views' | 'interface' | 'mobile';

type OperonSettingsSecondaryTabId =
	| 'coreGeneral'
	| 'coreBackupRestore'
	| 'corePipelines'
	| 'corePriority'
	| 'coreKeymapping'
	| 'coreCustomKeys'
	| 'tasksInlineTasks'
	| 'tasksFileTasks'
	| 'tasksTaskRouter'
	| 'tasksAutomations'
	| 'tasksRelationships'
	| 'tasksRecurrence'
	| 'tasksReminders'
	| 'tasksUpcoming'
	| 'tasksTracker'
	| 'viewsCalendar'
	| 'viewsKanban'
	| 'viewsTaskCards'
	| 'viewsFilters'
	| 'viewsTables'
	| 'viewsGantt'
	| 'interfaceTaskChips'
	| 'interfaceStatusDock'
	| 'interfacePinnedDock'
	| 'interfaceTaskFinder'
	| 'interfaceContextMenu'
	| 'interfaceStateIcons'
	| 'interfaceTaskEditor'
	| 'interfaceLocationMap'
	| 'interfaceTweaks'
	| 'interfaceColorPalette'
	| 'mobileGeneral'
	| 'mobileTaskEditor'
	| 'mobileCalendar'
	| 'mobileKanban';

type OperonSettingsTabId = OperonSettingsPrimaryTabId | OperonSettingsSecondaryTabId;

type TaskChipsSettingsPageId =
	| 'taskCreatorToolbar'
	| 'inlineTaskChips'
	| 'taskFinderChips'
	| 'filterTaskChips'
	| 'kanbanTaskChips'
	| 'taskWikilinkOverlayChips'
	| 'taskCardChips'
	| 'generalChipSettings';

type TaskChipsSettingsPageMeta = {
	titleKey: string;
	descKey: string;
	entryIds: readonly string[];
	docsTarget: string;
};

type CustomSurfaceSettingsTarget = 'editor' | 'creator' | 'chips' | 'kanbanSwimlane';
type SurfaceSettingsListTarget = 'editorWorkflow' | 'editorMobile' | 'creator' | 'chips';

function capitalize(value: string): string {
	return value.length > 0 ? `${value[0]?.toUpperCase() ?? ''}${value.slice(1)}` : value;
}

const TASK_CREATOR_TOOLBAR_FIELD_KEY_SET = new Set<string>(TASK_CREATOR_TOOLBAR_FIELD_ORDER);
const TASK_EDITOR_WORKFLOW_PICKER_KEY_SET = new Set<string>(TASK_EDITOR_WORKFLOW_PICKER_ORDER);
const TASK_EDITOR_MOBILE_CORE_TOOL_KEY_SET = new Set<string>(TASK_EDITOR_MOBILE_CORE_TOOL_ORDER);
const INLINE_TASK_COMPACT_CHIP_KEY_SET = new Set<string>(INLINE_TASK_COMPACT_CHIP_ORDER);

const TASK_CHIPS_SETTINGS_PAGE_ORDER: readonly TaskChipsSettingsPageId[] = [
	'taskCreatorToolbar',
	'inlineTaskChips',
	'taskFinderChips',
	'filterTaskChips',
	'kanbanTaskChips',
	'taskWikilinkOverlayChips',
	'taskCardChips',
	'generalChipSettings',
];

const TASK_CHIPS_SETTINGS_PAGE_META: Record<TaskChipsSettingsPageId, TaskChipsSettingsPageMeta> = {
	generalChipSettings: {
		titleKey: 'generalChipSettings',
		descKey: 'generalChipSettingsDesc',
		entryIds: ['assigneeImageProperty'],
		docsTarget: 'DOCS-041 Task chips display and behavior',
	},
	taskCardChips: {
		titleKey: 'taskCardChips',
		descKey: 'taskCardChipsDesc',
		entryIds: ['taskCardChips', 'taskCardShowPlayAction', 'taskCardShowPinAction', 'taskCardShowNoteAction', 'taskCardShowSubtaskAction', 'taskCardShowPlainCheckboxAction', 'taskCardShowSourceAction'],
		docsTarget: 'DOCS-041 Task chips display and behavior',
	},
	taskCreatorToolbar: {
		titleKey: 'taskCreatorToolbarSection',
		descKey: 'taskCreatorToolbarSectionDesc',
		entryIds: ['taskCreatorToolbar'],
		docsTarget: 'DOCS-020 Task Creator',
	},
	inlineTaskChips: {
		titleKey: 'inlineTaskIconsSection',
		descKey: 'inlineTaskIconsSectionDesc',
		entryIds: ['inlineTaskChips', 'inlineTaskShowNoteAction', 'inlineTaskShowSourceAction'],
		docsTarget: 'DOCS-041 Task chips display and behavior',
	},
	taskFinderChips: {
		titleKey: 'taskFinderIconsSection',
		descKey: 'taskFinderIconsSectionDesc',
		entryIds: ['taskFinderChips'],
		docsTarget: 'DOCS-041 Task chips display and behavior',
	},
	filterTaskChips: {
		titleKey: 'filterTaskIconsSection',
		descKey: 'filterTaskIconsSectionDesc',
		entryIds: ['filterTaskChips', 'filterTaskShowNoteAction', 'filterTaskShowPlainCheckboxAction', 'filterTaskShowSourceAction'],
		docsTarget: 'DOCS-041 Task chips display and behavior',
	},
	kanbanTaskChips: {
		titleKey: 'kanbanTaskIconsSection',
		descKey: 'kanbanTaskIconsSectionDesc',
		entryIds: [
			'kanbanTaskChips',
			'kanbanTaskShowPlayAction',
			'kanbanTaskShowPinAction',
			'kanbanTaskShowNoteAction',
			'kanbanTaskShowSubtaskAction',
			'kanbanTaskShowPlainCheckboxAction',
			'kanbanTaskShowSourceAction',
		],
		docsTarget: 'DOCS-041 Task chips display and behavior',
	},
	taskWikilinkOverlayChips: {
		titleKey: 'taskWikilinkOverlayIconsSection',
		descKey: 'taskWikilinkOverlayIconsSectionDesc',
		entryIds: ['taskWikilinkOverlayChips', 'taskWikilinkOverlayShowPlainCheckboxAction', 'taskWikilinkOverlayShowSourceAction'],
		docsTarget: 'DOCS-103 Task Wikilink Overlay',
	},
};

type BooleanSettingKey = {
	[K in keyof OperonSettings]-?: OperonSettings[K] extends boolean ? K : never
}[keyof OperonSettings];

type TextSettingKey = {
	[K in keyof OperonSettings]-?: OperonSettings[K] extends string
		? string extends OperonSettings[K]
			? K
			: never
		: never
}[keyof OperonSettings];

type NumberSettingKey = {
	[K in keyof OperonSettings]-?: OperonSettings[K] extends number
		? number extends OperonSettings[K]
			? K
			: never
		: never
}[keyof OperonSettings];

type TablePresetSettingsMutationQueue = <T>(operation: () => Promise<T>) => Promise<T>;

export interface ParentTaskDateRangeReconcileResult {
	updatedParentCount: number;
	failedParentCount: number;
}

export type TablePresetSettingsSourceKind = 'file-backed' | 'missing' | 'conflict';

export interface TablePresetSettingsSourceMetadata {
	id: string;
	kind: TablePresetSettingsSourceKind;
	path: string | null;
	name: string;
	paths?: string[];
}

export interface TablePresetSettingsCreateContext {
	reason: 'create' | 'duplicate';
	sourcePresetId: string | null;
}

export type TablePresetSettingsCreateCallback = (
	preset: TablePreset,
	context: TablePresetSettingsCreateContext,
) => Promise<void>;

export type TablePresetSettingsPatchCallback = (
	patch: TablePresetPatch,
	source: TablePresetSettingsSourceMetadata,
) => Promise<void>;

export interface TablePresetSettingsFileIntegration {
	getRecoveryDetails?: () => {
		health: 'ready' | 'repaired' | 'degraded';
		code: string | null;
		detailCode: string | null;
		backupPath: string | null;
		affectedPaths: string[];
		fileDiagnostics: Array<{ code: string; path: string | null }>;
		repairBackupPath: string | null;
	};
	getSourceMetadata: (presetId: string) => TablePresetSettingsSourceMetadata | null;
	listAvailablePresets?: () => TablePreset[];
	listUnavailableSources?: () => TablePresetSettingsSourceMetadata[];
	createPreset?: TablePresetSettingsCreateCallback;
	patchPreset?: TablePresetSettingsPatchCallback;
	deletePreset?: (presetId: string) => Promise<void>;
	resolveIdConflict?: (presetId: string, originalPath: string) => Promise<TablePresetFileConflictResolutionResult>;
}

export type DeveloperApiSettingsGrantV1 = DeveloperApiGrantApprovalUiInputV1;

export interface DeveloperApiSettingsIntegration {
	listGrants(): readonly DeveloperApiSettingsGrantV1[];
	approve(binding: DeveloperApiGrantApprovalBindingV1, capabilities: readonly string[]): Promise<void>;
	deny(consumerId: string): Promise<void>;
	revoke(consumerId: string): Promise<void>;
	listAudit(): Promise<readonly SecurityAuditEventV1[]>;
	clearAudit(): Promise<void>;
}

function generateFilterSetId(): string {
	return 'fs_' + Math.random().toString(36).slice(2, 9);
}

let parentChildInheritanceSearchInstanceId = 0;

function getDynamicFileTaskFilterSubtaskAutoExpandLabel(limit: number): string {
	return limit === 0
		? t('settings', 'dynamicFileTaskFilterSubtaskAutoExpandNever')
		: t('settings', 'dynamicFileTaskFilterSubtaskAutoExpandOption', { count: String(limit) });
}

/**
 * Folder suggest dropdown — shows matching vault folders as user types.
 * Uses Obsidian's AbstractInputSuggest for native dropdown behavior.
 */
class FolderSuggest extends AbstractInputSuggest<TFolder> {
	private selectCallback: (folder: TFolder) => void;
	private textInputEl: HTMLInputElement;
	private filterFolder: (folder: TFolder) => boolean;

	constructor(
		app: App,
		inputEl: HTMLInputElement,
		selectCallback: (folder: TFolder) => void,
		options: { filter?: (folder: TFolder) => boolean } = {},
	) {
		super(app, inputEl);
		this.textInputEl = inputEl;
		this.selectCallback = selectCallback;
		this.filterFolder = options.filter ?? (() => true);
	}

	getSuggestions(query: string): TFolder[] {
		const lowerQuery = query.toLowerCase();
		const folders: TFolder[] = [];
		const allFiles = this.app.vault.getAllLoadedFiles();
		for (const f of allFiles) {
			if (f instanceof TFolder && f.path !== '/' && this.filterFolder(f)) {
				if (!lowerQuery || f.path.toLowerCase().includes(lowerQuery)) {
					folders.push(f);
				}
			}
		}
		folders.sort((a, b) => a.path.localeCompare(b.path));
		return folders.slice(0, 20);
	}

	renderSuggestion(folder: TFolder, el: HTMLElement): void {
		el.setText(folder.path);
	}

	selectSuggestion(folder: TFolder): void {
		this.textInputEl.value = folder.path;
		this.textInputEl.trigger('input');
		this.selectCallback(folder);
		this.close();
	}
}

function applyOperonTooltip(target: HTMLElement, content: string): void {
	bindOperonHoverTooltip(target, {
		content,
		taskColor: null,
	});
}

function applyOperonTooltipToExtraButton(button: { extraSettingsEl?: HTMLElement }, content: string): void {
	if (!button.extraSettingsEl) return;
	setAccessibleLabelWithoutTooltip(button.extraSettingsEl, content);
	applyOperonTooltip(button.extraSettingsEl, content);
}

class TextValueSuggest extends AbstractInputSuggest<string> {
	private textInputEl: HTMLInputElement;
	private valueProvider: () => string[];
	private formatValue: (value: string) => string;

	constructor(
		app: App,
		inputEl: HTMLInputElement,
		valueProvider: () => string[],
		options: { formatValue?: (value: string) => string } = {},
	) {
		super(app, inputEl);
		this.textInputEl = inputEl;
		this.valueProvider = valueProvider;
		this.formatValue = options.formatValue ?? (value => value);
	}

	getSuggestions(query: string): string[] {
		const lowerQuery = query.trim().toLowerCase().replace(/^#/, '');
		return this.valueProvider()
			.filter(value => {
				const displayValue = this.formatValue(value);
				const searchValue = `${value} ${displayValue}`.toLowerCase().replace(/^#/, '');
				return !lowerQuery || searchValue.includes(lowerQuery);
			})
			.slice(0, 20);
	}

	renderSuggestion(value: string, el: HTMLElement): void {
		el.setText(this.formatValue(value));
	}

	selectSuggestion(value: string): void {
		this.textInputEl.value = this.formatValue(value);
		this.textInputEl.trigger('input');
		this.close();
	}
}

interface SettingsTabDefinition<TTabId extends string> {
	id: TTabId;
	label: string;
	groupId?: TTabId;
	defaultTabId?: TTabId;
	icon?: string;
}

type OperonSettingSearchKey = keyof OperonSettings;

type ReminderSystemNotificationPermissionState = NotificationPermission | 'mobile' | 'unsupported';

class OperonNativeSettingsPage extends SettingPage {
	constructor(
		title: string,
		private readonly renderPage: (containerEl: HTMLElement) => void,
		private readonly hidePage: (containerEl: HTMLElement) => void,
		private readonly titleAction?: NativeSettingsDocsActionOptions,
	) {
		super();
		this.title = title;
	}

	display(): void {
		setSettingsScope(this.rootEl, true);
		if (this.titleAction) {
			renderNativeSettingsPageTitleAction(this.titlebarEl, this.titleAction);
		}
		this.renderPage(this.containerEl);
	}

	hide(): void {
		this.hidePage(this.containerEl);
		setSettingsScope(this.rootEl, false);
		super.hide();
	}
}

const SETTINGS_SEARCH_NATIVE_TAB_IDS = new Set<OperonSettingsTabId>([
	'tasksUpcoming',
	'coreGeneral',
	'tasksReminders',
	'mobileGeneral',
]);

const SETTINGS_SEARCH_IMPERATIVE_PAGE_TAB_IDS = new Set<OperonSettingsTabId>([
	'coreBackupRestore',
	'coreCustomKeys',
	'tasksFileTasks',
	'tasksInlineTasks',
	'tasksTaskRouter',
	'interfaceTaskFinder',
	'interfaceContextMenu',
	'interfaceTaskEditor',
	'interfaceTweaks',
	'interfaceColorPalette',
	'mobileTaskEditor',
]);

const SETTINGS_SEARCH_IMPERATIVE_PAGE_DOCS_TARGETS: Partial<Record<OperonSettingsTabId, string>> = {
	coreBackupRestore: 'DOCS-134 Backup and restore settings',
	corePipelines: 'DOCS-037 Pipelines and statuses',
	corePriority: 'DOCS-038 Task priorities',
	tasksInlineTasks: 'DOCS-011 Inline tasks',
	tasksFileTasks: 'DOCS-013 File tasks',
	tasksTaskRouter: 'DOCS-136 Task Router',
	interfaceTaskFinder: 'DOCS-027 Task Finder',
	interfaceContextMenu: 'DOCS-042 Contextual menu actions',
	interfaceStateIcons: 'DOCS-099 State Icons',
	interfaceTweaks: 'DOCS-098 Workspace Tweaks',
	interfaceColorPalette: 'DOCS-067 Color picker',
};

const SETTINGS_SEARCH_TAB_DESCRIPTION_KEYS: Partial<Record<OperonSettingsSecondaryTabId, OperonSettingsSearchTextKey>> = {
	coreGeneral: { namespace: 'settings', key: 'settingsPageCoreGeneralDesc' },
	corePipelines: { namespace: 'settings', key: 'pipelinesDesc' },
	corePriority: { namespace: 'settings', key: 'priorityDesc' },
	coreKeymapping: { namespace: 'settings', key: 'keyMappingsDesc' },
	coreCustomKeys: { namespace: 'settings', key: 'customKeysDesc' },
	tasksInlineTasks: { namespace: 'settings', key: 'settingsPageInlineTasksDesc' },
	tasksFileTasks: { namespace: 'settings', key: 'settingsPageFileTasksDesc' },
	tasksAutomations: { namespace: 'settings', key: 'automationRuleListDesc' },
	tasksTaskRouter: { namespace: 'settings', key: 'settingsPageTaskRouterDesc' },
	tasksRelationships: { namespace: 'settings', key: 'settingsPageRelationshipsDesc' },
	tasksRecurrence: { namespace: 'settings', key: 'settingsPageRecurrenceDesc' },
	tasksReminders: { namespace: 'settings', key: 'settingsPageRemindersDesc' },
	tasksUpcoming: { namespace: 'settings', key: 'settingsPageUpcomingDesc' },
	tasksTracker: { namespace: 'settings', key: 'settingsPageTrackerDesc' },
	viewsCalendar: { namespace: 'calendar', key: 'calendarSettingsDesc' },
	viewsKanban: { namespace: 'settings', key: 'kanbanSettingsDesc' },
	viewsTaskCards: { namespace: 'settings', key: 'taskCardsDesc' },
	viewsFilters: { namespace: 'filterSets', key: 'tabDesc' },
	viewsTables: { namespace: 'settings', key: 'tableSettingsDesc' },
	viewsGantt: { namespace: 'settings', key: 'ganttSettingsDesc' },
	interfaceTaskChips: { namespace: 'settings', key: 'settingsPageTaskChipsDesc' },
	interfaceStatusDock: { namespace: 'settings', key: 'settingsPageStatusDockDesc' },
	interfacePinnedDock: { namespace: 'settings', key: 'settingsPagePinnedDockDesc' },
	interfaceTaskFinder: { namespace: 'settings', key: 'settingsPageTaskFinderDesc' },
	interfaceContextMenu: { namespace: 'settings', key: 'settingsPageContextMenuDesc' },
	interfaceStateIcons: { namespace: 'settings', key: 'settingsPageStateIconsDesc' },
	interfaceTaskEditor: { namespace: 'settings', key: 'settingsPageTaskEditorDesc' },
	interfaceLocationMap: { namespace: 'settings', key: 'settingsPageLocationMapDesc' },
	interfaceTweaks: { namespace: 'settings', key: 'settingsPageTweaksDesc' },
	interfaceColorPalette: { namespace: 'settings', key: 'settingsPageColorPaletteDesc' },
	mobileGeneral: { namespace: 'settings', key: 'mobileInterfaceDesc' },
	mobileTaskEditor: { namespace: 'settings', key: 'settingsPageMobileTaskEditorDesc' },
	mobileCalendar: { namespace: 'settings', key: 'settingsPageMobileCalendarDesc' },
	mobileKanban: { namespace: 'settings', key: 'settingsPageMobileKanbanDesc' },
};

const CALENDAR_MOBILE_SOURCE_PRESET_SETTING_KEYS = new Set<OperonSettingSearchKey>(
	Object.values(CALENDAR_MOBILE_SOURCE_PRESET_SETTING_BY_VIEW_MODE),
);

function isCalendarMobileSourcePresetSettingKey(key: OperonSettingSearchKey): key is CalendarMobileSourcePresetSettingKey {
	return CALENDAR_MOBILE_SOURCE_PRESET_SETTING_KEYS.has(key);
}

const CALENDAR_MOBILE_VIEW_MODE_ENABLED_SETTING_KEYS = new Set<OperonSettingSearchKey>(
	Object.values(CALENDAR_MOBILE_VIEW_MODE_ENABLED_SETTING_BY_VIEW_MODE),
);

function isCalendarMobileViewModeEnabledSettingKey(key: OperonSettingSearchKey): key is CalendarMobileViewModeEnabledSettingKey {
	return CALENDAR_MOBILE_VIEW_MODE_ENABLED_SETTING_KEYS.has(key);
}

const SETTINGS_SEARCH_DOCK_KEYS = new Set<OperonSettingSearchKey>([
	'pinnedTasksDesktopSurface',
	'pinnedDockColorSource',
	'pinnedTaskSortMode',
	'pinnedDockAutoPin',
	'pinnedDockAutoUnpinFinished',
	'pinnedDockAutoCloseEnabled',
	'floatingAutoCloseSec',
	'pinnedTaskItemWidth',
	'pinnedDockDisableOnMobile',
	'pinnedDockLayout',
	'pinnedDockGridCols',
	'pinnedTasksSidebarSide',
]);

const SETTINGS_SEARCH_DOM_REFRESH_KEYS = new Set<OperonSettingSearchKey>([
	'timeFormat',
	'dateDisplayFormat',
	'manageDailyNotesWithOperon',
	'manageWeeklyNotesWithOperon',
	'fileRepeatDestination',
	'flowTimeUseLastSelectedDuration',
	'upcomingShowAllDayTasks',
	'upcomingShowStatusBar',
	'pinnedDockLayout',
	'mobileGlobalTaskFabEnabled',
	'calendarMobileEnabled',
	'calendarMobileAgendaEnabled',
	'calendarMobileDayEnabled',
	'calendarMobileTwoDayEnabled',
	'calendarMobileThreeDayEnabled',
	'calendarMobileAgendaSourcePresetId',
	'calendarMobileDaySourcePresetId',
	'calendarMobileTwoDaySourcePresetId',
	'calendarMobileThreeDaySourcePresetId',
	'calendarMobileShowAllDayItems',
]);

const SETTINGS_SEARCH_WORKSPACE_TWEAK_KEYS = new Set<OperonSettingSearchKey>([
	'workspaceTweaksHideScrollbars',
	'workspaceTweaksBackgroundDimming',
	'workspaceTweaksCollapseProperties',
	'workspaceTweaksPropertiesScope',
	'workspaceTweaksCompactSidebarTabIcons',
]);

const SETTINGS_SEARCH_FOLDER_KEYS = new Set<OperonSettingSearchKey>([
	'operonDocsFolder',
	'fileTasksFolder',
	'fileTaskTemplateFolder',
	'fileTaskArchiveFolder',
	'fileRepeatCustomFolder',
	'tableDefaultFolder',
	'dailyNoteFolder',
	'weeklyNoteFolder',
]);

const SETTINGS_SEARCH_OPTION_NUMBER_KEYS = new Set<OperonSettingSearchKey>([
	'upcomingDays',
	'duplicateAlertDelaySeconds',
	'taskFinderRecentModifiedDays',
	'taskFinderVisibleResultCount',
	'workspaceTweaksBackgroundDimming',
	'pinnedDockGridCols',
	'flowTimePauseMinutes',
	'flowTimeDefaultSessionMinutes',
	'calendarMobileSlotMinutes',
	'calendarMobileAgendaPastDays',
	'calendarMobileAgendaFutureDays',
	'tableEmbedDefaultWidthPercent',
	'tableGanttDefaultSplitPercent',
	'dynamicFileTaskFilterSubtaskAutoExpandLimit',
	'dynamicSubtasksFilterSubtaskAutoExpandLimit',
	'filterSubtaskAutoExpandLimit',
	'reminderCatchUpWindowMinutes',
	'reminderNoticeDurationSeconds',
]);

export class OperonSettingsTab extends PluginSettingTab {
	private settings: OperonSettings;
	private storage: OperonStorage;
	private pluginVersion: string;
	private commandLinks?: OperonCommandLinks;
	private uriBuilderInput?: HTMLDivElement;

	setCommandLinks(links: OperonCommandLinks): void { this.commandLinks = links; }

	openUriBuilder(): void {
		const settings = (this.app as App & { setting?: {
			open(): void;
			openTabById(id: string): void;
			openPagePath?(tabId: string, path: string[]): void;
		} }).setting;
		if (!settings) return;
		settings.open();
		const page = t('settings', 'tabGeneral');
		if (settings.openPagePath) settings.openPagePath('operon', [page]);
		else {
			settings.openTabById('operon');
			const row = Array.from(this.containerEl.querySelectorAll<HTMLElement>('.setting-item'))
				.find(item => item.querySelector('.setting-item-name')?.textContent === page);
			row?.click();
		}
		const focus = () => {
			this.uriBuilderInput?.scrollIntoView({ block: 'nearest' });
			this.uriBuilderInput?.focus();
		};
		this.containerEl.ownerDocument.defaultView?.requestAnimationFrame(focus);
	}

	private readonly onAutomationSaved?: AutomationEditorSource['runSaved'];
	private readonly runAutomationDraft?: AutomationEditorSource['runDraft'];
	private readonly planAutomationRule: AutomationEditorSource['plan'];
	private readonly automationMoveProtection?: AutomationEditorSource['moveProtection'];
	private onSettingsChanged: (change?: 'property-icons') => void;
	private onDockRefreshLayout: () => void;
	private hasPendingSettingsChange = false;
	private expandedPresetIds: Set<string> = new Set();
	private expandedCalendarPresetIds: Set<string> = new Set();
	private expandedSectionIds: Set<string> = new Set();
	private indexer: OperonIndexer | null = null;
	private openFilterInSidebar: (filterSetId: string) => Promise<void>;
	private pinnedCache: PinnedCache | null = null;
	private filterPreviewOpenEditor: FilterModalEvalDeps['openEditor'];
	private filterPreviewCycleStatus: (operonId: string) => void;
	private filterPreviewNavigateToTask: (task: import('../types/fields').IndexedTask) => void;
	private filterPreviewUpdateField: (operonId: string, key: string, value: string) => void;
	private filterPreviewOnContextualAction?: ContextualMenuActionHandler;
	private filterPreviewIsTaskTracking?: (taskId: string) => boolean;
	private filterPreviewToggleTimer?: (taskId: string) => void | Promise<void>;
	private filterPreviewTrackingSignature?: () => string;
	private filterPreviewUpdateFields?: (operonId: string, payload: Record<string, string>) => void;
	private filterPreviewUpdateSubtasks?: (operonId: string, subtaskIds: string[]) => void;
	private filterPreviewUpdateDependencyField?: (operonId: string, field: 'blocking' | 'blockedBy', value: string) => void;
	private applyPipelineRenameMigration: (preview: PipelineRenamePreview) => Promise<void>;
	private applyWorkflowRenameTransaction: (input: PrepareWorkflowFieldRenameInput) => Promise<void>;
	private retryPendingWorkflowRename: () => Promise<void>;
	private resolveWorkflowRenameConflict: () => Promise<void>;
	private applyPriorityRenameMigration: (preview: PriorityRenamePreview) => Promise<PriorityRenameExecutionResult>;
	private syncExternalCalendarSourceNow: (sourceId: string) => Promise<void>;
	private handleKanbanPresetSortingChange: (previous: KanbanPreset | null, updated: KanbanPreset) => Promise<void>;
	private copyKanbanManualOrder: (sourcePresetId: string, targetPresetId: string) => Promise<void>;
	private removeKanbanManualOrder: (presetId: string) => Promise<void>;
	private createBasicsWorkspace: () => Promise<void>;
	private syncOperonDocsNow: () => Promise<void>;
	private changeOperonDocsFolder: (folder: string) => Promise<boolean>;
	private enqueueTablePresetMutation: TablePresetSettingsMutationQueue;
	private tablePresetFileIntegration: TablePresetSettingsFileIntegration | null;
	private localePackManager: LocalePackManager | null;
	private languageSelectionPending: OperonLanguage | null = null;
	private languageSelectionError = '';
	private reminderSoundPreviewController: ReminderSoundPreviewController | null = null;
	private reminderSoundPreviewOwnerWindow: Window | null = null;
	private reminderSoundPreviewRequestId = 0;
	private reminderSoundPackManager: ReminderSoundPackManager;
	private previewReminderInOperon: () => void;
	private previewReminderSystemNotification: () => Promise<boolean>;
	private developerApiIntegration: DeveloperApiSettingsIntegration | null;
	private settingsBackupUiIntegration: SettingsBackupUiIntegration | null;
	private reconcileParentTaskDateRanges: () => Promise<ParentTaskDateRangeReconcileResult>;
	private committedWorkflowSettingsSnapshot!: {
		pipelines: Pipeline[];
		defaultPipelineName: string;
		kanbanPipelineIds: Map<string, string | null>;
	};
	private readonly statusDockVisibilityToggles = new Set<ToggleComponent>();
	private refreshTablesSettingsPage: (() => void) | null = null;
	private activeNativeSettingsPage: {
		tabId: OperonSettingsTabId;
		containerEl: HTMLElement;
		taskChipsPageId?: TaskChipsSettingsPageId;
		dispose?: () => void;
	} | null = null;

	constructor(
		app: App,
		plugin: Plugin & {
			runAutomationDraft?(draft: AutomationRule): Promise<void>;
			requestSavedAutomationRun?(rule: AutomationRule): void;
			automationMoveProtection?(preview: boolean): Promise<NonNullable<MovePlanOptions['protectedFile']>>;
			planAutomationRules?(rules: readonly AutomationRule[], confirmation: AutomationConfirmation, options: {
				includePreviewTaskIds: boolean;
				moveOptions?: MovePlanOptions;
			}): ReturnType<AutomationEditorSource['plan']>;
		},
		settings: OperonSettings,
		storage: OperonStorage,
		onSettingsChanged: (change?: 'property-icons') => void,
		indexer?: OperonIndexer,
		openFilterInSidebar?: (filterSetId: string) => Promise<void>,
		onDockRefreshLayout?: () => void,
		pinnedCache?: PinnedCache,
		filterPreviewOpenEditor?: FilterModalEvalDeps['openEditor'],
		filterPreviewCycleStatus?: (operonId: string) => void,
		filterPreviewNavigateToTask?: (task: import('../types/fields').IndexedTask) => void,
		filterPreviewUpdateField?: (operonId: string, key: string, value: string) => void,
		filterPreviewOnContextualAction?: ContextualMenuActionHandler,
		filterPreviewIsTaskTracking?: (taskId: string) => boolean,
		filterPreviewToggleTimer?: (taskId: string) => void | Promise<void>,
		filterPreviewTrackingSignature?: () => string,
		filterPreviewUpdateFields?: (operonId: string, payload: Record<string, string>) => void,
		filterPreviewUpdateSubtasks?: (operonId: string, subtaskIds: string[]) => void,
		filterPreviewUpdateDependencyField?: (operonId: string, field: 'blocking' | 'blockedBy', value: string) => void,
		applyPipelineRenameMigration?: (preview: PipelineRenamePreview) => Promise<void>,
		applyPriorityRenameMigration?: (preview: PriorityRenamePreview) => Promise<PriorityRenameExecutionResult>,
		syncExternalCalendarSourceNow?: (sourceId: string) => Promise<void>,
		handleKanbanPresetSortingChange?: (previous: KanbanPreset | null, updated: KanbanPreset) => Promise<void>,
		copyKanbanManualOrder?: (sourcePresetId: string, targetPresetId: string) => Promise<void>,
		removeKanbanManualOrder?: (presetId: string) => Promise<void>,
		createBasicsWorkspace?: () => Promise<void>,
		syncOperonDocsNow?: () => Promise<void>,
		changeOperonDocsFolder?: (folder: string) => Promise<boolean>,
		enqueueTablePresetMutation?: TablePresetSettingsMutationQueue,
		applyWorkflowRenameTransaction?: (input: PrepareWorkflowFieldRenameInput) => Promise<void>,
		retryPendingWorkflowRename?: () => Promise<void>,
		resolveWorkflowRenameConflict?: () => Promise<void>,
		tablePresetFileIntegration?: TablePresetSettingsFileIntegration,
		localePackManager?: LocalePackManager,
		previewReminderInOperon?: () => void,
		previewReminderSystemNotification?: () => Promise<boolean>,
		developerApiIntegration?: DeveloperApiSettingsIntegration,
		settingsBackupUiIntegration?: SettingsBackupUiIntegration,
		reconcileParentTaskDateRanges?: () => Promise<ParentTaskDateRangeReconcileResult>,
		private readonly tasksConversionUi?: TasksConversionUiIntegration,
		private readonly refreshStatusDock?: () => void,
		private readonly filterPreviewActivateDescription?: ReadingTaskRowCallbacks['activateDescription'],
	) {
		super(app, plugin);
		Reflect.set(this, 'icon', 'factory');
		this.settings = settings;
		this.reconcileParentTaskDateRanges = reconcileParentTaskDateRanges
			?? (async () => ({ updatedParentCount: 0, failedParentCount: 0 }));
		this.committedWorkflowSettingsSnapshot = this.captureWorkflowSettingsSnapshot();
		this.storage = storage;
		this.pluginVersion = plugin.manifest.version;
		if (plugin.requestSavedAutomationRun) this.onAutomationSaved = rule => plugin.requestSavedAutomationRun!(rule);
		if (plugin.runAutomationDraft) this.runAutomationDraft = draft => plugin.runAutomationDraft!(draft);
		if (plugin.automationMoveProtection) this.automationMoveProtection = () => plugin.automationMoveProtection!(true);
		this.planAutomationRule = (rule, moveOptions) => {
			const current = storage.getSettings().automationRules;
			return plugin.planAutomationRules?.([rule], isAutomationRulesSettings(current) ? current.confirmation : 'always', { includePreviewTaskIds: true, moveOptions });
		};
		this.onSettingsChanged = onSettingsChanged;
		this.onDockRefreshLayout = onDockRefreshLayout ?? (() => { });
		this.indexer = indexer ?? null;
		this.openFilterInSidebar = openFilterInSidebar ?? (async () => { });
		this.pinnedCache = pinnedCache ?? null;
		this.filterPreviewOpenEditor = filterPreviewOpenEditor ?? (() => { });
		this.filterPreviewCycleStatus = filterPreviewCycleStatus ?? (() => { });
		this.filterPreviewNavigateToTask = filterPreviewNavigateToTask ?? (() => { });
		this.filterPreviewUpdateField = filterPreviewUpdateField ?? (() => { });
		this.filterPreviewOnContextualAction = filterPreviewOnContextualAction;
		this.filterPreviewIsTaskTracking = filterPreviewIsTaskTracking;
		this.filterPreviewToggleTimer = filterPreviewToggleTimer;
		this.filterPreviewTrackingSignature = filterPreviewTrackingSignature;
		this.filterPreviewUpdateFields = filterPreviewUpdateFields;
		this.filterPreviewUpdateSubtasks = filterPreviewUpdateSubtasks;
		this.filterPreviewUpdateDependencyField = filterPreviewUpdateDependencyField;
		this.applyPipelineRenameMigration = applyPipelineRenameMigration
			?? (async () => { });
		this.applyPriorityRenameMigration = applyPriorityRenameMigration
			?? (async () => ({
				updatedFileTaskCount: 0,
				updatedInlineTaskCount: 0,
				failedFileTaskCount: 0,
				failedInlineTaskCount: 0,
				failedTaskIds: [],
				failedFiles: [],
				touchedFileCount: 0,
			}));
		this.syncExternalCalendarSourceNow = syncExternalCalendarSourceNow ?? (async () => { });
		this.handleKanbanPresetSortingChange = handleKanbanPresetSortingChange ?? (async () => { });
		this.copyKanbanManualOrder = copyKanbanManualOrder ?? (async () => { });
		this.removeKanbanManualOrder = removeKanbanManualOrder ?? (async () => { });
		this.createBasicsWorkspace = createBasicsWorkspace ?? (async () => { });
		this.syncOperonDocsNow = syncOperonDocsNow ?? (async () => { });
		this.changeOperonDocsFolder = changeOperonDocsFolder ?? (async () => false);
		this.enqueueTablePresetMutation = enqueueTablePresetMutation ?? (operation => operation());
		this.applyWorkflowRenameTransaction = applyWorkflowRenameTransaction ?? (async () => { });
		this.retryPendingWorkflowRename = retryPendingWorkflowRename ?? (async () => { });
		this.resolveWorkflowRenameConflict = resolveWorkflowRenameConflict ?? (async () => { });
		this.tablePresetFileIntegration = tablePresetFileIntegration ?? null;
		this.localePackManager = localePackManager ?? null;
		this.reminderSoundPackManager = new ReminderSoundPackManager({
			adapter: this.app.vault.adapter,
			createFolder: path => this.app.vault.createFolder(path),
			createBinary: (path, data) => this.app.vault.createBinary(path, data),
			deleteBinary: async path => {
				const file = this.app.vault.getAbstractFileByPath(path);
				if (file) await this.app.fileManager.trashFile(file);
			},
		});
		this.previewReminderInOperon = previewReminderInOperon ?? (() => { });
		this.previewReminderSystemNotification = previewReminderSystemNotification ?? (async () => false);
		this.developerApiIntegration = developerApiIntegration ?? null;
		this.settingsBackupUiIntegration = settingsBackupUiIntegration ?? null;
		if (this.localePackManager) {
			plugin.register(this.localePackManager.subscribe(() => {
				this.updateNativeSettingsDefinitions();
				this.refreshNativeSettingsDom();
			}));
		}
	}

	private miniCalendarCompactToggle?: ToggleComponent;
	private miniCalendarInfoBarToggle?: ToggleComponent;

	refreshMiniCalendarPreference(): void {
		this.miniCalendarCompactToggle?.setValue(this.settings.miniCalendarCompact === true);
		this.miniCalendarInfoBarToggle?.setValue(this.settings.miniCalendarInfoBar !== false);
		this.updateNativeSettingsDefinitions();
	}

	refreshTablePresetFileState(): void {
		this.refreshTablesSettingsPage?.();
	}

 refreshBackgroundDimmingState(): void {
  this.updateNativeSettingsDefinitions();
  const value = String(this.settings.workspaceTweaksBackgroundDimming);
  for (const container of [this.containerEl, this.activeNativeSettingsPage?.containerEl]) {
   for (const select of Array.from(container?.querySelectorAll<HTMLSelectElement>('[data-operon-settings-search-key="workspaceTweaksBackgroundDimming"] select') ?? [])) select.value = value;
  }
 }

	refreshLanguageState(): void {
		this.updateNativeSettingsDefinitions();
		this.refreshNativeSettingsDom();
	}

	private makeEvalDeps(): FilterModalEvalDeps | null {
		if (!this.indexer) return null;
		const indexer = this.indexer;
		const settings = this.settings;
		return {
			indexer,
			getFilePropertySnapshot: tasks => this.getFilterFilePropertySnapshot(tasks),
			getPipelines: () => settings.pipelines,
			getPriorities: () => settings.priorities ?? DEFAULT_PRIORITIES,
			openEditor: this.filterPreviewOpenEditor,
			cycleStatus: this.filterPreviewCycleStatus,
			getChildIds: (parentId: string) => [...indexer.secondary.getChildIds(parentId)],
			navigateToTask: this.filterPreviewNavigateToTask,
			activateDescription: this.filterPreviewActivateDescription,
			getSettings: () => settings,
			updateField: this.filterPreviewUpdateField,
			updateFields: this.filterPreviewUpdateFields,
			updateSubtasks: this.filterPreviewUpdateSubtasks,
			updateDependencyField: this.filterPreviewUpdateDependencyField,
			onContextualAction: this.filterPreviewOnContextualAction,
			pinnedCache: this.pinnedCache ?? undefined,
			isTaskTracking: this.filterPreviewIsTaskTracking,
			toggleTimer: this.filterPreviewToggleTimer,
			getTrackingSignature: this.filterPreviewTrackingSignature,
			getProjectSerialDisplay: (operonId: string) => this.storage.projectSerials.getDisplayForTask(operonId),
			getProjectSerialSignature: () => this.storage.projectSerials.getSignature(),
		};
	}

	private getFilterFilePropertySnapshot(tasks: readonly import('../types/fields').IndexedTask[]) {
		if (!this.indexer) return null;
		return getTableFilePropertyIndex(this.app).getSnapshot(
			tasks,
			this.indexer.getGeneration(),
			{ keyMappings: this.settings.keyMappings },
		);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		const secondaryTabs = this.getSecondarySettingsTabs();
		const entriesByTab = this.getSettingsSearchEntriesByTab();

		const groupedSettings: SettingDefinitionItem[] = this.getPrimarySettingsTabs().map(primaryTab => {
			const childTabs = secondaryTabs.filter(tab => tab.groupId === primaryTab.id);
			return {
				type: 'group',
				heading: primaryTab.label,
				items: childTabs.map(tab => this.buildSettingsSearchTabPage(tab, entriesByTab.get(tab.id) ?? [])),
			};
		});

		return scopeSettingsDefinitions([
			this.buildReleaseNotesOverviewDefinition(),
			this.buildSupportDevelopmentOverviewDefinition(),
			...groupedSettings,
		]);
	}

	private propertyPoolSettings = new Map<HTMLElement, () => void>();
	private propertyPoolFavoriteLabels = new Map<string, string>();
	private buildPropertyPoolSettingsItems(): SettingDefinitionGroup[] {
		let session: PropertyPoolValueSession | undefined;
		const items = buildPropertyValuePoolSettings(() => this.settings, async (preferences, expected) => {
			await this.storage.editPropertyValuePool({ kind: 'preferences', preferences }, expected);
			this.updateNativeSettingsDefinitions();
		}, favorite => {
			session ??= new PropertyPoolValueSession(this.app, this.settings, this.indexer?.getAllTasks() ?? []);
			return session.resolveFavorite(favorite);
		}, listener => {
			const invalidate = () => { session = undefined; listener(); };
			const offPreferences = this.storage.onPropertyValuePoolChange(() => {
				if (session && !session.matchesSettings(this.settings)) session = undefined;
				listener();
				this.updateNativeSettingsDefinitions();
			});
			const offIndex = this.indexer?.subscribeIndexReconciliation(invalidate);
			const metadata = this.app.metadataCache.on('changed', invalidate);
			const vaultEvents = [
				this.app.vault.on('create', invalidate),
				this.app.vault.on('delete', invalidate),
				this.app.vault.on('rename', invalidate),
			];
			return () => {
				session = undefined;
				offPreferences(); offIndex?.(); this.app.metadataCache.offref(metadata);
				for (const event of vaultEvents) this.app.vault.offref(event);
			};
		}, this.propertyPoolFavoriteLabels ??= new Map(), () => this.updateNativeSettingsDefinitions());
		return items.map(group => ({ ...group,
			extraButtons: group.heading ? [this.buildDeclarativeSettingsDocsButton(group.heading,
				'DOCS-145 Canvas and Excalidraw Property Value Pool',
				'operon-native-settings-declarative-docs-action--inline-heading')] : group.extraButtons,
			items: group.items?.map(item => {
			if (!('render' in item) || !item.render) return item;
			const render = item.render;
			return { ...item, render: (setting: Setting, group: SettingGroup) => {
				const container = setting.settingEl;
				for (const [host, dispose] of this.propertyPoolSettings) {
					if (host === container) { dispose(); this.propertyPoolSettings.delete(host); }
				}
				const dispose = render(setting, group);
				const cleanup = (): void => {
					dispose?.();
					if (this.propertyPoolSettings.get(container) === cleanup) this.propertyPoolSettings.delete(container);
				};
				this.propertyPoolSettings.set(container, cleanup);
				return cleanup;
			} };
		}) }));
	}

	getControlValue(key: string): unknown {
		if (key === 'automation.moveConfirmation') {
			const raw = this.settings.automationRules;
			return automationOptionKey(isAutomationRulesSettings(raw) ? raw.moveConfirmation ?? DEFAULT_MOVE_CONFIRMATION : DEFAULT_MOVE_CONFIRMATION);
		}
  if (key === 'statusDockSections') return normalizeStatusDockSections(this.settings.statusDockSections);
		if (key === 'taskEditorSections') return normalizeTaskEditorSections(this.settings.taskEditorSections);
		if (key.startsWith('calendarPresetRangeMode:')) return this.settings.calendarPresets.find(p => p.id === key.slice('calendarPresetRangeMode:'.length))?.rangeMode ?? 'rolling';
		if (key === 'propertyValuePool') return readPropertyPoolPreferences(this.settings.propertyValuePool).preferences;
		const entry = this.findSettingsSearchEntryByKey(key);
		if (!entry?.key) return undefined;

		const rawValue = this.getRawSettingsSearchValue(entry.key);
		if (entry.control === 'dropdown') {
			return this.getSettingsSearchDropdownValue(entry.key, rawValue);
		}
		return rawValue;
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		if (key === 'automationRules' || key === 'automation.moveConfirmation') {
			try {
				const expected = this.settings.automationRules;
				const rules = readAutomationRules(expected);
				if (key === 'automation.moveConfirmation') {
					const choice = MOVE_CONFIRMATIONS.find(option => automationOptionKey(option) === value);
					if (choice === undefined || choice === (rules.moveConfirmation ?? DEFAULT_MOVE_CONFIRMATION)) return;
					rules.moveConfirmation = choice;
				} else {
					const choice = AUTOMATION_CONFIRMATIONS.find(option => automationOptionKey(option) === value);
					if (choice === undefined || choice === rules.confirmation) return;
					rules.confirmation = choice;
				}
				await this.storage.saveAutomationRules(expected, rules);
			} catch (error) {
				console.error('Operon: Automation confirmation save failed', error);
				new Notice(t('settings', 'automationSaveFailed'));
			} finally {
				this.updateNativeSettingsDefinitions();
			}
			return;
		}
		if (key === 'trackerStopOnObsidianQuit') {
			try {
				await this.storage.updateSettings({ trackerStopOnObsidianQuit: value === true || value === 'true' });
				this.notifySettingsChanged();
			} finally {
				this.updateNativeSettingsDefinitions();
			}
			return;
		}
		if (key === 'fileTaskDisplayTitleEnabled' && (value === true || value === 'true')
			&& !hasFileTaskDisplayTitleMapping(this.settings.keyMappings)) {
			new Notice(t('settings', 'keyMappingsMappingCollision'));
			this.updateNativeSettingsDefinitions();
			return;
		}
  if (key === 'fileTaskAfterCreate' || key === 'inlineTaskAfterCreate') {
   await this.storage.updateSettings({ [key]: normalizeTaskAfterCreateAction(value) });
   this.notifySettingsChanged();
   this.updateNativeSettingsDefinitions();
   return;
  }
		if (key === 'statusDockVisible') {
			if (typeof value === 'boolean') await this.setStatusDockVisibility(value);
			return;
		}
		if (key === 'statusDockCreatorStartsTimer' || key === 'statusDockShowSeconds' || key === 'statusDockShowTimerDial' || key === 'statusDockTimerDialSize') {
			try {
				if (key === 'statusDockTimerDialSize') {
					const size = STATUS_DOCK_TIMER_DIAL_SIZES.find(size => `${size}x` === value);
					if (size === undefined) return;
					await this.storage.saveStatusDockTimerDialSize(size);
				} else {
					if (typeof value !== 'boolean') return;
					await this.storage.saveStatusDockTimerPreference(key, value);
				}
				this.refreshStatusDock?.();
			} catch (error) {
				console.error('Operon: Status Dock timer preference save failed', error);
				new Notice(t('settings', 'statusDockCreatorStartsTimerSaveFailed'));
			} finally {
				this.updateNativeSettingsDefinitions();
			}
			return;
		}
		if ((key === 'miniCalendarCompact' || key === 'miniCalendarInfoBar') && typeof value === 'boolean') {
			try {
				if (key === 'miniCalendarCompact') await this.storage.saveMiniCalendarCompact(value);
				else await this.storage.saveMiniCalendarInfoBar(value);
				this.notifySettingsChanged();
				this.applyPendingSettingsChange();
			} catch (error) {
				new Notice(t('calendar', 'miniCalendarSaveFailed'));
				throw error;
			} finally { this.refreshMiniCalendarPreference(); }
			return;
		}
		if (key === 'miniCalendarDailyClickAction' || key === 'miniCalendarWeeklyClickAction' || key === 'miniCalendarViewMode') {
			if (typeof value !== 'string') return;
			try {
				if (key === 'miniCalendarViewMode') await this.storage.saveMiniCalendarViewMode(value);
				else await this.storage.saveMiniCalendarClickAction(key, value);
				this.notifySettingsChanged();
			} finally { this.updateNativeSettingsDefinitions(); }
			return;
		}

		if (key === 'statusDockClickAction' && typeof value === 'string') {
			await this.storage.saveStatusDockPreference(key, value);
			this.notifySettingsChanged();
			this.updateNativeSettingsDefinitions();
			return;
		}
		if (key === 'statusDockSections') { await this.saveStatusDockSections(() => normalizeStatusDockSections(value)); return; }
		if (key === 'taskEditorSections') {
			if (Array.isArray(value)) await this.saveTaskEditorSections(() => normalizeTaskEditorSections(value));
			this.updateNativeSettingsDefinitions();
			return;
		}
		if (key.startsWith('calendarPresetRangeMode:')) {
			if (value !== 'rolling' && value !== 'calendarWeek') return;
			await this.updateCalendarPreset(key.slice('calendarPresetRangeMode:'.length), preset => { preset.rangeMode = value; });
			this.updateNativeSettingsDefinitions();
			return;
		}
		if (key === 'propertyValuePool') {
			if (value === undefined || !readPropertyPoolPreferences(value).writable) throw new Error('Invalid Property Value Pool settings');
			await this.storage.editPropertyValuePool({ kind: 'preferences', preferences: value as PropertyPoolPreferences }, this.settings.propertyValuePool);
			this.updateNativeSettingsDefinitions();
			return;
		}
		if (key === 'workspaceTweaksCoreQuickSwitcherOpenBehavior') {
			const behavior = normalizeCoreQuickSwitcherOpenBehavior(value);
			if (!Platform.isDesktopApp || behavior === undefined) return;
			try {
				await this.storage.updateSettings({ workspaceTweaksCoreQuickSwitcherOpenBehavior: behavior });
				this.applyPendingSettingsChange();
			} finally {
				this.updateNativeSettingsDefinitions();
			}
			return;
		}
		const entry = this.findSettingsSearchEntryByKey(key);
		if (!entry?.key) return;
		if (isTaskCardSetting(entry.key)) { await this.saveTaskCardSetting(entry.key, value); return; }
		if (entry.key === 'operonDocsFolder') {
			await this.changeOperonDocsFolder(this.normalizeSettingsSearchTextValue(entry.key, value));
			this.updateNativeSettingsDefinitions();
			return;
		}
		if (entry.key === 'language') {
			await this.selectLanguage(this.stringifySettingsSearchValue(value));
			return;
		}
		if (entry.key === 'reminderSystemNotificationsEnabled') {
			const enabled = value === true || value === 'true';
			this.settings.reminderSystemNotificationsEnabled = await this.resolveReminderSystemNotificationsValue(enabled);
			await this.saveSettings();
			this.updateNativeSettingsDefinitions();
			return;
		}
		const normalized = this.normalizeSettingsSearchControlValue(entry, value);
  if (entry.key === 'workspaceTweaksBackgroundDimming') {
   try { if (await saveDesktopBackdropDimming(normalizeBackgroundDimming(Number(value)))) return; }
   catch (error) { this.refreshBackgroundDimmingState(); throw error; }
   const previous = this.settings.workspaceTweaksBackgroundDimming;
   this.settings.workspaceTweaksBackgroundDimming = normalizeBackgroundDimming(Number(value));
   try { await this.saveSettings(); }
   catch (error) { this.settings.workspaceTweaksBackgroundDimming = previous; this.updateNativeSettingsDefinitions(); throw error; }
   this.applySettingsSearchAfterSaveEffects(entry.key);
   return;
  }
  if (entry.key.startsWith('contextualMenu')) {
   if (this.contextMenuSaving) return;
   await this.storage.updateSettings({ [entry.key]: normalized, contextualMenuActionOrder: resolveContextualMenuActionOrder(this.settings.contextualMenuActionOrder, this.settings.contextualMenuActionAllowlist) });
   this.notifySettingsChanged();
   if (entry.key === 'contextualMenuMobileEnabled') this.updateNativeSettingsDefinitions();
   return;
  }
		if (entry.key === 'locationPickerMapDefaultCenter' && typeof normalized === 'string') {
			await this.storage.saveLocationPickerDefault({ kind: 'center', value: normalized });
			this.notifySettingsChanged();
			this.updateNativeSettingsDefinitions();
			return;
		}
		if (entry.key === 'locationPickerMapDefaultZoom' && typeof normalized === 'number') {
			await this.storage.saveLocationPickerDefault({ kind: 'zoom', value: normalized });
			this.notifySettingsChanged();
			this.updateNativeSettingsDefinitions();
			return;
		}
		if (entry.key === 'keepInlineTasksWithParent') {
			const previous = this.settings.keepInlineTasksWithParent;
			this.settings.keepInlineTasksWithParent = normalized === true;
			try { await this.saveSettings(); }
			catch (error) { this.settings.keepInlineTasksWithParent = previous; throw error; }
			finally { this.updateNativeSettingsDefinitions(); }
			return;
		}
		if (entry.key === 'autoExpandParentTaskDateRange') {
			const previousValue = this.settings.autoExpandParentTaskDateRange;
			this.settings.autoExpandParentTaskDateRange = normalized === true;
			try {
				await this.saveSettings();
			} catch (error) {
				this.settings.autoExpandParentTaskDateRange = previousValue;
				this.updateNativeSettingsDefinitions();
				throw error;
			}
			if (!previousValue && this.settings.autoExpandParentTaskDateRange) {
				await this.runParentTaskDateRangeReconciliation();
			}
			this.updateNativeSettingsDefinitions();
			return;
		}
		if (entry.key === 'pinnedTaskSortMode') {
			const previousMode = this.settings.pinnedTaskSortMode;
			try {
				if (normalized === 'manual') await this.ensurePinnedManualOrder(previousMode);
				this.writeSettingsSearchValue(entry.key, normalized);
				this.applySettingsSearchBeforeSaveEffects(entry.key, normalized);
				await this.saveSettings();
				this.applySettingsSearchAfterSaveEffects(entry.key);
			} catch (error) {
				this.settings.pinnedTaskSortMode = previousMode;
				this.updateNativeSettingsDefinitions();
				this.onDockRefreshLayout();
				this.applyPendingSettingsChange();
				throw error;
			}
			return;
		}
		this.writeSettingsSearchValue(entry.key, normalized);
		this.applySettingsSearchBeforeSaveEffects(entry.key, normalized);
		await this.saveSettings();
		this.applySettingsSearchAfterSaveEffects(entry.key);
	}

	private getSettingsSearchEntriesByTab(): Map<OperonSettingsTabId, OperonSettingsSearchEntry[]> {
		const entriesByTab = new Map<OperonSettingsTabId, OperonSettingsSearchEntry[]>();
		for (const entry of OPERON_SETTINGS_SEARCH_REGISTRY) {
   if (Platform.isDesktopApp && entry.key === 'upcomingShowStatusBar') continue;
   if (!Platform.isDesktopApp && entry.key === 'workspaceTweaksCoreQuickSwitcherOpenBehavior') continue;
			if (!this.isSettingsTabId(entry.tabId)) continue;
			const tabEntries = entriesByTab.get(entry.tabId) ?? [];
			tabEntries.push(entry);
			entriesByTab.set(entry.tabId, tabEntries);
		}
		return entriesByTab;
	}

	private buildSettingsSearchTabPage(
		tab: SettingsTabDefinition<OperonSettingsTabId>,
		entries: OperonSettingsSearchEntry[],
	): SettingDefinitionPage {
		const pageName = this.getSettingsSearchTabPageName(tab);
		const desc = this.getSettingsSearchTabDescription(tab.id);
		if (tab.id === 'tasksAutomations') {
			const ruleList = entries.find(entry => entry.id === 'automation.ruleList');
			return { type: 'page', name: pageName, desc, items: this.compactSettingsSearchItems([
				this.buildSettingsSearchSettingDefinitionFromEntry(entries.find(entry => entry.key === 'automationRules')),
				this.buildSettingsSearchSettingDefinitionFromEntry(entries.find(entry => entry.id === 'automation.moveConfirmation')),
				ruleList ? {
					type: 'group',
					heading: this.getSettingsSearchText(ruleList.name),
					items: [this.buildTaskCaptureSearchSection(ruleList, el => this.renderAutomationList(el))],
				} : null,
			]) };
		}
		if (tab.id === 'tasksTaskRouter') {
			return { type: 'page', name: pageName, desc, items: this.buildTaskRouterSettingsItems(entries) };
		}
		if (tab.id === 'tasksFileTasks' || tab.id === 'tasksInlineTasks') {
			return { type: 'page', name: pageName, desc, items: this.buildTaskCaptureSearchSections(tab.id, entries) };
		}

		if (tab.id === 'interfaceContextMenu') {
			return { type: 'page', name: pageName, desc, items: this.buildContextMenuSettingsItems(entries) };
		}

		if (tab.id === 'interfaceColorPalette') {
			return { type: 'page', name: pageName, desc, items: this.buildColorPaletteSettingsItems() };
		}

		if (tab.id === 'interfaceStatusDock') {
			return { type: 'page', name: pageName, desc, items: this.buildStatusDockSettingsItems(entries) };
		}

		if (tab.id === 'interfaceTweaks') {
			return { type: 'page', name: pageName, desc, items: this.buildWorkspaceTweaksSettingsItems(entries) };
		}

		if (tab.id === 'interfaceTaskEditor') {
			return { type: 'page', name: pageName, desc, items: this.buildTaskEditorSettingsItems(entries) };
		}

		if (tab.id === 'interfaceTaskFinder') {
			return { type: 'page', name: pageName, desc, items: this.buildTaskFinderSettingsItems(entries) };
		}

		if (tab.id === 'interfaceTaskChips') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: [{ name: '', desc, searchable: false, render: setting => {
					return attachDeclarativeSettingsPageTitleAction(setting.settingEl, pageName, [this.buildNativeSettingsDocsAction(pageName, 'DOCS-041 Task chips display and behavior').action]);
				} }, ...this.buildTaskChipsSettingsPages(entries)],
			};
		}

		if (tab.id === 'interfaceLocationMap') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: this.buildLocationMapSettingsItems(entries),
			};
		}

		if (tab.id === 'viewsTaskCards') return { type: 'page', name: pageName, desc, items: this.buildTaskCardSettingsItems(entries) };

		if (tab.id === 'mobileTaskEditor') {
			return { type: 'page', name: pageName, desc, items: this.buildMobileTaskEditorSettingsItems(entries) };
		}

		if (tab.id === 'mobileGeneral') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: this.buildMobileGeneralSettingsItems(entries),
			};
		}

		if (tab.id === 'mobileCalendar') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: this.buildMobileCalendarSettingsItems(entries),
			};
		}

		if (tab.id === 'mobileKanban') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: this.buildMobileKanbanSettingsItems(entries),
			};
		}

		if (tab.id === 'tasksRelationships') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: this.buildRelationshipsSettingsItems(entries),
			};
		}

		if (tab.id === 'tasksRecurrence') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: this.buildRecurrenceSettingsItems(entries),
			};
		}

		if (tab.id === 'tasksReminders') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: this.buildReminderSettingsItems(entries),
			};
		}

		if (tab.id === 'tasksUpcoming') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: this.buildUpcomingSettingsItems(entries),
			};
		}

		if (tab.id === 'tasksTracker') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: this.buildTrackerSettingsItems(entries),
			};
		}

		if (tab.id === 'interfacePinnedDock') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: this.buildPinnedDockSettingsItems(entries),
			};
		}

		if (tab.id === 'coreGeneral') {
			return {
				type: 'page',
				name: pageName,
				desc,
				items: this.buildCoreGeneralSettingsItems(entries),
			};
		}

		if (tab.id === 'coreBackupRestore') {
			return { type: 'page', name: pageName, desc, items: this.buildBackupRestoreSettingsItems() };
		}

		if (tab.id === 'coreCustomKeys') {
			return { type: 'page', name: pageName, desc, items: this.buildCustomKeysSettingsItems() };
		}

		if (tab.id === 'coreKeymapping') {
			return { type: 'page', name: pageName, desc, items: this.buildKeyMappingsSettingsItems() };
		}

		if (tab.id === 'corePriority') {
			return { type: 'page', name: pageName, desc, items: this.buildPrioritySettingsItems() };
		}

		if (tab.id === 'corePipelines') {
			return { type: 'page', name: pageName, desc, items: this.buildPipelinesSettingsItems() };
		}

		if (tab.id === 'viewsCalendar') {
			return { type: 'page', name: pageName, desc, items: this.buildCalendarSettingsItems(entries) };
		}

		if (tab.id === 'viewsKanban') {
			return { type: 'page', name: pageName, desc, items: this.buildKanbanSettingsItems(entries) };
		}

		if (tab.id === 'viewsGantt') {
			return { type: 'page', name: pageName, desc, items: this.buildGanttSettingsItems(entries) };
		}

		if (tab.id === 'viewsTables') {
			return { type: 'page', name: pageName, desc, items: this.buildTablesSettingsItems(entries) };
		}

		if (tab.id === 'viewsFilters') {
			return { type: 'page', name: pageName, desc, items: this.buildFiltersSettingsItems(entries) };
		}

		if (tab.id === 'interfaceStateIcons') {
			return { type: 'page', name: pageName, desc, items: this.buildStateIconsSettingsItems(entries) };
		}

		if (SETTINGS_SEARCH_IMPERATIVE_PAGE_TAB_IDS.has(tab.id)) {
			const titleDocsTarget = SETTINGS_SEARCH_IMPERATIVE_PAGE_DOCS_TARGETS[tab.id];
			const titleAction = titleDocsTarget
				? this.buildNativeSettingsDocsAction(pageName, titleDocsTarget).action
				: undefined;
			return {
				type: 'page',
				name: pageName,
				desc,
				page: () => new OperonNativeSettingsPage(
					pageName,
					containerEl => this.renderNativeSettingsPage(tab.id, containerEl),
					containerEl => this.hideNativeSettingsPage(containerEl),
					titleAction,
				),
			};
		}

		if (!SETTINGS_SEARCH_NATIVE_TAB_IDS.has(tab.id)) {
			return {
				type: 'page',
				name: pageName,
				desc,
				page: () => new OperonNativeSettingsPage(
					pageName,
					containerEl => this.renderNativeSettingsPage(tab.id, containerEl),
					containerEl => this.hideNativeSettingsPage(containerEl),
				),
			};
		}

		return {
			type: 'page',
			name: pageName,
			desc,
			items: this.buildSettingsSearchTabItems(entries),
		};
	}

	private buildTaskCaptureSearchSections(tabId: string, entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		if (tabId === 'tasksInlineTasks') {
			return this.buildTaskSettingsGroups([
				['newInlineTaskCreationDefaults', ['inlineTaskAfterCreate', 'defaultInlineTaskTemplateId', 'inlineTaskUseLastTemplateAsDefault'], (el, key) => this.renderInlineCreationDefaultSettings(el, key), ['DOCS-150 Using inline task templates', 'DOCS-024 Task templates']],
				['dailyNoteInlineTaskDefaults', ['inlineTaskDailyNoteAddStartDate', 'inlineTaskDailyNoteAddScheduledDate'], (el, key) => this.renderInlineDailyNoteDefaultsSettings(el, key), 'DOCS-050 Daily Notes workflows'],
				['checkboxConversion', ['inlineTaskShowTasksEmojiConvertIcon', 'inlineTaskShowPlainCheckboxConvertIcon', 'inlineTaskOpenCreatorBeforeConversion'], (el, key) => this.renderInlineConversionSettings(el, key), ['DOCS-049 Obsidian Tasks migration', 'DOCS-020 Task Creator']],
				['tasksBulkTitle', ['tasksEmojiBulkConversion'], el => this.renderTasksBulkConversion(el), ['DOCS-149 Tasks bulk conversion', 'DOCS-049 Obsidian Tasks migration']],
			], entries, t('settings', 'subtabInlineTasks'), 'DOCS-011 Inline tasks');
		}
		if (tabId !== 'tasksFileTasks') return [];
		return this.buildTaskSettingsGroups([
			['newFileTaskCreationDefaults', ['taskCreatorDefaultToFileTask', 'fileTaskAfterCreate', 'taskCreatorDefaultFileTemplateId', 'fileTaskUseLastTemplateAsDefault'], (el, key) => this.renderFileCreationDefaultsSection(el, key), ['DOCS-024 Task templates', 'DOCS-020 Task Creator']],
			['fileTaskTemplates', ['fileTaskTemplateFolder'], el => this.renderFileTemplatesSection(el), 'DOCS-024 Task templates'],
			['display', ['fileTaskDisplayTitleEnabled', 'fileTaskDisplayTitleChangeMode', 'fileTaskFilenameRule'], (el, key) => this.renderFileTaskDisplaySettings(el, key), ['DOCS-013 File tasks', 'DOCS-039 Key mappings']],
			['periodicNotesAsFileTasks', ['createDailyNotesAsOperonTask', 'createWeeklyNotesAsOperonTask'], (el, key) => this.renderPeriodicFileTaskSettings(el, key), 'DOCS-137 Daily and Weekly Notes'],
			['fileTaskConversion', ['inlineToFileTaskMovePlainCheckboxes', 'inlineToFileTaskSourceDisposition'], (el, key) => this.renderFileConversionSection(el, key), 'DOCS-019 Converting inline and file tasks'],
			['excludedFolders', ['excludedFolders'], el => this.renderExcludedFolderSettings(el), 'DOCS-054 Missing tasks'],
			['fileTaskMigrationTitle', ['fileTaskMigration'], el => this.renderFileTaskMigrationSettings(el), ['DOCS-082 Bulk convert a folder into file tasks', 'DOCS-093 How to migrate from TaskNotes']],
		], entries, t('settings', 'subtabFileTasks'), 'DOCS-013 File tasks', undefined,
			key => !['fileTaskDisplayTitleChangeMode', 'fileTaskFilenameRule'].includes(key) || this.settings.fileTaskDisplayTitleEnabled);
	}

	private buildTaskCaptureSearchSection(
		entry: OperonSettingsSearchEntry,
		render: (containerEl: HTMLElement, key: string) => void | (() => void),
	): SettingDefinition {
		const key = entry.key ?? entry.id.split('.').pop() ?? '';
		return {
			name: this.getSettingsSearchText(entry.name),
			desc: this.getSettingsSearchText(entry.desc),
			aliases: this.getSettingsSearchAliases(entry),
			visible: () => this.isTaskSettingsEntryVisible(key),
			render: setting => {
				setting.settingEl.empty();
				setting.settingEl.removeClass('setting-item');
				setting.settingEl.addClass('operon-settings-tab-root', 'operon-settings-native-page-root');
				const cleanup = render(setting.settingEl, key);
				if (entry.tabId !== 'viewsFilters' && (entry.key || key === 'fileTaskPipelineLocations' || key === 'fileTaskArchivePipelineLocations')) {
					setting.settingEl.addClass('operon-settings-search-control');
					setting.settingEl.querySelector('.setting-item')?.addClass('operon-settings-search-control-row');
				}
				return cleanup;
			},
		};
	}

	private isTaskSettingsEntryVisible(key: string): boolean {
		if (key === 'inlineTaskTargetFile' || key === 'inlineTaskSpecificFileHeading' || key === 'inlineTaskHeading') {
			const available = isPeriodicNoteKindAvailable('daily', this.settings, isDailyNotesCoreAvailable(this.app));
			const mode = resolveEffectiveInlineTaskSaveMode(this.settings, available);
			return key !== 'inlineTaskHeading'
				? mode === 'specific-file'
				: mode === 'daily-notes' || mode === 'active-file' || mode === 'ask-every-time';
		}
		if (key === 'inlineTaskParentFileHeadingKeyword') {
			return this.settings.inlineTaskParentFileTargetMode === 'inside-parent-file' || this.settings.keepInlineTasksWithParent;
		}
		if (key === 'dailyNoteFormat' || key === 'dailyNoteTemplate' || key === 'dailyNoteFolder') return this.settings.manageDailyNotesWithOperon;
		if (key === 'weeklyNoteFormat' || key === 'weeklyNoteTemplate' || key === 'weeklyNoteFolder') return this.settings.manageWeeklyNotesWithOperon;
		return true;
	}

	private buildTaskRouterSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const sections: Array<[string, string[], (containerEl: HTMLElement, key: string) => void, string?]> = [
			['inlineTasksSection', ['inlineTaskSaveMode', 'inlineTaskTargetFile', 'inlineTaskSpecificFileHeading', 'inlineTaskHeading'], (el, key) => this.renderInlineTaskRoutingSettings(el, key), 'DOCS-137 Daily and Weekly Notes'],
			['periodicNotes', ['manageDailyNotesWithOperon', 'dailyNoteFormat', 'dailyNoteTemplate', 'dailyNoteFolder', 'manageWeeklyNotesWithOperon', 'weeklyNoteFormat', 'weeklyNoteTemplate', 'weeklyNoteFolder'], (el, key) => this.renderPeriodicRoutingSettings(el, key), 'DOCS-137 Daily and Weekly Notes'],
			['parentAwareInlineSaveLocation', ['inlineTaskParentInlineTargetMode', 'inlineTaskParentFileTargetMode', 'inlineTaskParentFileHeadingKeyword', 'keepInlineTasksWithParent'], (el, key) => this.renderInlineTaskParentRoutingSettings(el, key), 'DOCS-094 How to create a task with Task Creator'],
			['fileTasksSection', ['fileTasksFolder', 'fileTaskPipelineLocations', 'moveConvertedNotesToPipelineLocation'], (el, key) => this.renderFileTaskRoutingSettings(el, key), 'DOCS-013 File tasks'],
			['parentAwareFileTaskPlacement', ['fileTaskParentInlineTargetMode', 'fileTaskParentFileTargetMode'], (el, key) => this.renderFileTaskParentRoutingSettings(el, key)],
			['fileTaskArchive', ['fileTaskArchiveFolder', 'fileTaskArchivePipelineLocations'], (el, key) => this.renderFileTaskArchiveSettings(el, key), 'DOCS-052 Completed task review'],
		];
		return this.buildTaskSettingsGroups(sections, entries, t('settings', 'subtabTaskRouter'), 'DOCS-136 Task Router');
	}

	private buildCalendarSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const render = (containerEl: HTMLElement, key: string): void => {
			if (key === 'calendarPresets') this.renderCalendarPresetsSection(containerEl);
			else if (key === 'externalCalendars') this.renderExternalCalendarsSection(containerEl);
			else this.renderCalendarSetting(containerEl, key);
		};
		return this.buildTaskSettingsGroups([
			['calendarGeneralSettings', ['calendarShowWeekLabelOnFirstDay', 'calendarDayTitleAction'], render],
			['timeGridSettings', ['calendarTimeGridScale', 'calendarInitialScrollMode', 'calendarAutoScrollPastRatio', 'calendarDefaultScrollHour'], render, ['DOCS-029 Calendar presets and time grid']],
			['calendarLanesSettings', ['calendarShowAllDayLane', 'calendarShowDueMarkers', 'calendarShowHoverAddButton'], render],
			['touchControls', ['calendarTouchDragLongPressMs', 'calendarTouchDragCancelDistancePx', 'calendarTouchTimeGridTaskMoveEnabled'], render, ['DOCS-060 Calendar layout toolbar and sidebar']],
			['viewPresets', ['calendarDefaultPresetId', 'calendarPresets'], render, ['DOCS-029 Calendar presets and time grid', 'DOCS-060 Calendar layout toolbar and sidebar']],
			['calendarSidebarSettings', ['calendarSidebarWidthPx', 'calendarSidebarShowWeekNumbers', 'calendarSidebarCalendarsDefaultExpanded', 'calendarSidebarTaskPoolDefaultExpanded'], render, ['DOCS-060 Calendar layout toolbar and sidebar', 'DOCS-095 Calendar Task Pool']],
			['miniCalendarTitle', ['miniCalendarCompact', 'miniCalendarInfoBar', 'miniCalendarViewMode', 'miniCalendarDailyClickAction', 'miniCalendarWeeklyClickAction'], render],
			['externalCalendarsTitle', ['externalCalendars'], render, ['DOCS-048 External calendars']],
		], entries, t('settings', 'tabCalendar'), 'DOCS-028 Calendar overview',
			key => key === 'externalCalendarsTitle' ? t('settings', key) : t('calendar', key),
			key => key === 'calendarAutoScrollPastRatio'
				? this.settings.calendarInitialScrollMode === 'autoNow'
				: key !== 'calendarDefaultScrollHour' || this.settings.calendarInitialScrollMode === 'fixedHour');
	}

	private buildKanbanSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const render = (containerEl: HTMLElement, key: string): void => {
			if (key === 'kanbanPresets') this.renderKanbanPresetsSection(containerEl);
			else this.renderKanbanSetting(containerEl, key);
		};
		return this.buildTaskSettingsGroups([
			['kanbanBoardLayout', ['kanbanShowHoverAddButton'], render, ['DOCS-074 Kanban swimlanes']],
			['kanbanCardContent', ['kanbanTaskShowNotesPreview', 'kanbanTaskShowSubtaskProgress', 'kanbanTaskShowPlainCheckboxProgress'], render, ['DOCS-016 Parent and sub-tasks', 'DOCS-017 Plain checkbox lists']],
			['kanbanPresets', ['kanbanDefaultPresetId', 'kanbanPresets'], render, ['DOCS-031 Kanban manual order', 'DOCS-037 Pipelines and statuses']],
		], entries, t('settings', 'tabKanban'), 'DOCS-030 Kanban overview');
	}

	private buildTaskCardSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const render = (container: HTMLElement, key: string): void => {
			if (isTaskCardSetting(key)) this.configureTaskCardSetting(new Setting(container), key);
		};
		const groups = this.buildTaskSettingsGroups([
			['taskCardGeneralSettings', ['taskCardWidth', 'canvasTaskCardWidth', 'excalidrawTaskCardWidth', 'taskCardAlign', 'taskCardWrap', 'taskCardColorSource'], render],
			['taskCardImagesSection', ['taskCardImageSource', 'taskCardImageRatio'], render, 'DOCS-138 Task images and galleries'],
			['taskCardItemOrder', [], render],
			['visualTaskPool', ['canvasTaskPoolWidth', 'canvasTaskPoolRows'], render, 'DOCS-148 Canvas and Excalidraw Task Pool'],
			['visualPropertyPool', ['canvasPropertyPoolWidth', 'canvasPropertyPoolRows'], render, 'DOCS-145 Canvas and Excalidraw Property Value Pool'],
		], entries, t('settings', 'taskCards'), ['DOCS-141 Canvas Task Cards', 'DOCS-147 Excalidraw Task Cards', 'DOCS-142 Embedded Task Cards'], undefined, key => {
			if (key === 'taskCardWrap') return this.settings.taskCardAlign !== 'center';
			if (key === 'taskCardImageRatio') return this.settings.taskCardImageSource !== 'none';
			return true;
		});
		const orderGroup = groups[2];
		if ('items' in orderGroup) orderGroup.items = [
			{ name: '', desc: t('settings', 'taskCardItemOrderDesc'), searchable: false },
			...this.settings.taskCardItemOrder.map(section => {
				const key = ({ taskProgress: 'taskCardShowTaskProgress', chips: 'taskCardShowChips', checkboxProgress: 'taskCardShowCheckboxProgress' } as const)[section as 'taskProgress' | 'chips' | 'checkboxProgress'];
				const entry = entries.find(candidate => candidate.key === key);
				return {
					name: t('settings', ({ image: 'taskCardImageSection', header: 'taskCardHeaderSection', taskProgress: 'taskCardTaskProgress', chips: 'taskCardChips', checkboxProgress: 'taskCardCheckboxProgress' })[section]),
					desc: entry ? this.getSettingsSearchText(entry.desc) : undefined,
					aliases: [...(entry ? this.getSettingsSearchAliases(entry) : []), t('settings', 'taskCardItemOrder')],
					render: (setting: Setting) => this.configureTaskCardOrderRow(setting, section),
				};
			}),
		];
		groups.push(...this.buildPropertyPoolSettingsItems());
		return groups;
	}

	private buildGanttSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const render = (containerEl: HTMLElement, key: string): void => this.renderGanttSetting(containerEl, key);
		return this.buildTaskSettingsGroups([
			['ganttDefaults', ['tableGanttDefaultSplitPercent', 'tableGanttDefaultScale', 'tableGanttDefaultUnitWidthMultiplier'], render, 'DOCS-109 Table presets'],
			['ganttDateMarkersSection', ['tableGanttShowDateStartedMarkers', 'tableGanttShowDateScheduledMarkers', 'tableGanttShowDateDueMarkers'], render],
			['ganttInteractionSection', ['tableGanttFocusTodayOnOpen', 'tableGanttBarClickAction', 'tableGanttBarRightClickAction', 'tableGanttOneDayClickBehavior'], render, ['DOCS-042 Contextual menu actions', 'DOCS-021 Task Editor']],
			['ganttRelatedTasksSection', ['tableGanttMoveOpenDescendantsWithParent', 'tableGanttMoveOpenBlockedTasksWithBlocker'], render, ['DOCS-016 Parent and sub-tasks', 'DOCS-069 Task link and list pickers']],
		], entries, t('settings', 'tabGantt'), 'DOCS-139 Gantt view');
	}

	private buildTablesSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const render = (containerEl: HTMLElement, key: string): void | (() => void) => {
			if (key === 'tablePresets') return this.renderTablePresetsSection(containerEl);
			this.renderTableSetting(containerEl, key);
		};
		return this.buildTaskSettingsGroups([
			['tableFilesSection', ['tableDefaultFolder'], render, 'DOCS-114 Table files'],
			['tableEmbeddedSection', ['tableEmbedVisibleRows', 'tableEmbedDefaultWidthPercent'], render, 'DOCS-110 Embed a table in a note'],
			['tableHelperColumnsSection', ['tableShowLineNumbers', 'tableShowTaskIcon', 'tableShowTaskDataTypeIcon'], render, ['DOCS-106 Table columns', 'DOCS-112 Table cells display and behavior']],
			['tablePresets', ['tableDefaultPresetId', 'tablePresets'], render, 'DOCS-109 Table presets'],
		], entries, t('settings', 'tabTables'), 'DOCS-105 Table overview');
	}

	private buildFiltersSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const refresh = (): void => this.redisplayPreservingScroll();
		const render = (containerEl: HTMLElement, key: string): void => {
			if (key === 'filters') this.renderSavedFiltersSection(containerEl);
			else if (key === 'dynamicFileTaskFilter') this.renderDynamicFileTaskFilterSection(containerEl, refresh);
			else if (key === 'dynamicSubtasksFilter') this.renderDynamicSubtasksFilterSection(containerEl, refresh);
			else this.renderFilterSetting(containerEl, key);
		};
		return this.buildTaskSettingsGroups([
			['behaviorTitle', ['filterShowSubtasks', 'filterSubtaskAutoExpandLimit', 'filterShowOnlyOpenSubtasks'], render],
			['dynamicFileTaskFilterTitle', ['dynamicFileTaskFilterEnabled', 'dynamicFileTaskFilterPlacement', 'dynamicFileTaskFilterSubtaskAutoExpandLimit', 'dynamicFileTaskFilterShowOnlyOpenSubtasks', 'dynamicFileTaskFilter'], render, 'DOCS-026 Dynamic file task filter'],
			['dynamicSubtasksFilterTitle', ['dynamicSubtasksFilterSubtaskAutoExpandLimit', 'dynamicSubtasksFilterShowOnlyOpenSubtasks', 'dynamicSubtasksFilter'], render, 'DOCS-059 Dynamic Subtasks Filter'],
			['userFiltersTitle', ['filters'], render, ['DOCS-073 Filter conditions and operators', 'DOCS-083 Embed a filter in a note']],
		], entries, t('filterSets', 'tabLabel'), 'DOCS-025 Filter View', key => t('filterSets', key), key => {
			if (key === 'filterSubtaskAutoExpandLimit' || key === 'filterShowOnlyOpenSubtasks') return this.settings.filterShowSubtasks;
			if (key === 'dynamicFileTaskFilterPlacement' || key === 'dynamicFileTaskFilterSubtaskAutoExpandLimit' || key === 'dynamicFileTaskFilterShowOnlyOpenSubtasks') return this.settings.dynamicFileTaskFilterEnabled;
			return true;
		});
	}

	private buildTaskSettingsGroups(
		sections: Array<[string, string[], (containerEl: HTMLElement, key: string) => void | (() => void), (string | string[])?]>,
		entries: OperonSettingsSearchEntry[],
		pageTitle: string,
		pageDocsTarget: string | string[],
		getHeading?: (key: string) => string,
		isVisible?: (key: string) => boolean,
	): SettingDefinitionItem[] {
		return sections.map(([titleKey, keys, render, docsTarget], index) => {
			const items = keys.flatMap(key => {
				const entry = entries.find(candidate => (candidate.key ?? candidate.id.split('.').pop()) === key);
				if (!entry) return [];
				const definition = this.buildTaskCaptureSearchSection(entry, render);
				if (isVisible) definition.visible = () => isVisible(key);
				return [definition];
			});
			const item = items[0];
			if (index === 0 && item?.render) {
				const renderSection = item.render;
				item.render = (setting, group) => {
					const cleanupSection = renderSection(setting, group);
					const cleanupTitle = attachDeclarativeSettingsPageTitleAction(
						setting.settingEl,
						pageTitle,
						(Array.isArray(pageDocsTarget) ? pageDocsTarget : [pageDocsTarget]).map(target => this.buildNativeSettingsDocsAction(pageTitle, target).action),
					);
					return () => {
						cleanupTitle?.();
						cleanupSection?.();
					};
				};
			}
			const docsTargets = typeof docsTarget === 'string' ? [docsTarget] : docsTarget;
			const heading = getHeading?.(titleKey) ?? t('settings', titleKey === 'fileTaskMigrationTitle' ? 'fileTaskMigration' : titleKey);
			return {
				type: 'group',
				heading,
				extraButtons: docsTargets?.map(target => this.buildDeclarativeSettingsDocsButton(
					docsTargets.length > 1 ? `${heading} — ${target}` : heading,
					target,
					'operon-native-settings-declarative-docs-action--inline-heading',
				)),
				items,
			};
		});
	}

	private buildPipelinesSettingsItems(): SettingDefinitionItem[] {
		const refresh = () => this.redisplayPreservingScroll();
		const prepareHost = (setting: Setting): HTMLElement => {
			const host = setting.settingEl;
			host.empty();
			host.removeClass('setting-item');
			host.addClass('operon-settings-tab-root', 'operon-settings-native-page-root');
			return host;
		};
		return [
			{ name: '', searchable: false, render: setting => {
				const host = prepareHost(setting);
				this.committedWorkflowSettingsSnapshot = this.captureWorkflowSettingsSnapshot();
				this.renderPipelineRepairWarnings(host, refresh);
				const title = t('settings', 'tabPipelines');
				const target = SETTINGS_SEARCH_IMPERATIVE_PAGE_DOCS_TARGETS.corePipelines;
				return target ? attachDeclarativeSettingsPageTitleAction(host, title,
					this.buildNativeSettingsDocsAction(title, target).action) : undefined;
			} },
			...this.settings.pipelines.map((pipeline): SettingDefinition => ({
				name: pipeline.name,
				desc: pipeline.description ?? '',
				render: setting => {
					const host = prepareHost(setting);
					host.dataset.operonPipelineId = pipeline.id;
					const itemsHost = host.parentElement?.hasClass('setting-items') ? host.parentElement : null;
					itemsHost?.addClass('operon-pipelines-settings-items');
					const index = this.settings.pipelines.findIndex(candidate => candidate.id === pipeline.id);
					if (index >= 0) this.renderPipelineCard(host, this.settings.pipelines[index], index, refresh);
					return () => {
						cleanupOperonHoverTooltips(host);
						delete host.dataset.operonPipelineId;
						if (!Array.from(itemsHost?.children ?? []).some(child => (child as HTMLElement).dataset.operonPipelineId !== undefined)) {
							itemsHost?.removeClass('operon-pipelines-settings-items');
						}
					};
				},
			})),
			{ name: '', searchable: false, render: setting => {
				this.renderPipelineAddRow(prepareHost(setting), refresh);
			} },
		];
	}

	private buildCoreGeneralSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const entriesById = new Map(entries.map(entry => [entry.id, entry] as const));
		const items: SettingDefinitionItem[] = [];

		for (const planItem of buildCoreGeneralSettingsPlan(entries.map(entry => entry.id))) {
			if (planItem.type === 'entry') {
				const entry = entriesById.get(planItem.entryId);
				if (entry) items.push(...this.buildSettingsSearchTabItems([entry]));
				continue;
			}

			const titles = {
				languageFormats: t('settings', 'generalLanguageFormats'), updates: t('settings', 'generalUpdates'),
				demoWorkspace: t('settings', 'demoWorkspace'), operonDocs: t('settings', 'operonDocsSection'),
				taskIndexing: t('settings', 'generalTaskIndexing'), duplicateIdAlerts: t('settings', 'duplicateIdAlertsSection'),
				uriBuilder: t('settings', 'uriBuilder'), developerApi: t('settings', 'developerApiIntegrationsTitle'),
			};
			const title = titles[planItem.groupId];
			const targets: Partial<Record<typeof planItem.groupId, string[]>> = {
				updates: ['DOCS-007 Install and enable Operon'],
				demoWorkspace: ['DOCS-081 Your first 7 days with Operon'],
				operonDocs: ['DOCS-002 How to use these docs'],
				taskIndexing: ['DOCS-091 Rebuild full index'],
				duplicateIdAlerts: ['DOCS-055 Duplicate IDs', 'DOCS-015 Task identity and operonId'],
				developerApi: ['DOCS-130 Developer API identity and capability grants', 'DOCS-129 In-process Developer API overview'],
			};
			const groupEntries = planItem.entryIds
				.map(entryId => entriesById.get(entryId))
				.filter((entry): entry is OperonSettingsSearchEntry => !!entry);
			items.push({
				type: 'group',
				heading: title,
				cls: 'operon-core-general-settings-group',
				extraButtons: (targets[planItem.groupId] ?? []).map(target => this.buildDeclarativeSettingsDocsButton(
					(targets[planItem.groupId]?.length ?? 0) > 1 ? `${title} — ${target}` : title,
					target, 'operon-native-settings-declarative-docs-action--inline-heading',
				)),
				items: planItem.groupId === 'uriBuilder'
					? groupEntries.map(entry => this.buildTaskCaptureSearchSection(entry, el => {
						if (!this.commandLinks) return;
						const builder = renderUriBuilder(this.app, el, this.commandLinks);
						this.uriBuilderInput = builder.input;
						return () => {
							builder.dispose();
							if (this.uriBuilderInput === builder.input) this.uriBuilderInput = undefined;
						};
					}))
					: this.buildSettingsSearchTabItems(groupEntries),
			});
		}

		return items;
	}

	private buildTaskChipsSettingsPages(entries: OperonSettingsSearchEntry[]): SettingDefinitionPage[] {
		return TASK_CHIPS_SETTINGS_PAGE_ORDER.map(pageId => {
			const meta = TASK_CHIPS_SETTINGS_PAGE_META[pageId];
			const pageName = t('settings', meta.titleKey);
			const docs = this.getTaskChipsDocsTargets(pageId);
			let groups: SettingDefinitionGroup[];
			if (pageId === 'generalChipSettings') {
				const entry = entries.find(entry => entry.key === 'assigneeImageProperty');
				const heading = t('settings', 'assigneeImagesSection');
				groups = [{ type: 'group', heading,
					extraButtons: [this.buildDeclarativeSettingsDocsButton(heading, 'DOCS-143 How to show assignee images', 'operon-native-settings-declarative-docs-action--inline-heading')],
					items: entry ? [this.buildTaskCaptureSearchSection(entry, containerEl => this.renderTaskChipsSettingsPageContent(pageId, containerEl, { singleRow: { key: 'assigneeImageProperty' } }))] : [],
				}];
			} else {
				const surface = pageId === 'taskCreatorToolbar' ? 'creator' : 'chips';
				const settingsKey = ({ taskCreatorToolbar: 'taskCreatorToolbar', inlineTaskChips: 'inlineTaskCompactChips', taskFinderChips: 'taskFinderCompactChips', filterTaskChips: 'filterTaskCompactChips', kanbanTaskChips: 'kanbanTaskCompactChips', taskWikilinkOverlayChips: 'taskWikilinkOverlayCompactChips', taskCardChips: 'taskCardCompactChips' } as const)[pageId];
				const rows = this.getRenderableSurfaceItems(this.settings[settingsKey], surface);
				const definitions = rows.map(row => this.buildTaskChipCardDefinition(pageId,
					surface === 'creator' ? this.getTaskCreatorToolbarFieldLabel(row.key) : this.getInlineTaskCompactChipLabel(row.key),
					{ key: row.key }, [row.key]));
				const description: SettingDefinition = { name: '', desc: t('settings', meta.descKey), searchable: false, render: setting => {
					setting.settingEl.addClass('operon-task-chip-description');
				} };
				groups = [{ type: 'group', heading: '', cls: 'operon-task-chip-settings-group', items: [description, ...definitions] }];
				const prefix = ({ inlineTaskChips: 'inlineTask', filterTaskChips: 'filterTask', kanbanTaskChips: 'kanbanTask', taskWikilinkOverlayChips: 'taskWikilinkOverlay', taskCardChips: 'taskCard' } as const)[pageId as 'inlineTaskChips' | 'filterTaskChips' | 'kanbanTaskChips' | 'taskWikilinkOverlayChips' | 'taskCardChips'];
				if (prefix) {
					const actions = ['Play', 'Pin', 'Note', 'Subtask', ...(prefix === 'inlineTask' ? [] : ['PlainCheckbox']), 'Source'];
					groups.push({ type: 'group', heading: t('settings', `${prefix}ActionsSection`), cls: 'operon-task-chip-settings-group', items: actions.map((action, index) => {
						const titleKey = action === 'Source' ? 'taskSourceAction' : action === 'PlainCheckbox' ? (prefix === 'taskCard' ? 'kanbanTaskOpenCheckboxAction' : `${prefix}OpenCheckboxAction`) : `inlineTask${action}Action`;
						const entry = entries.find(entry => entry.key === `${prefix}Show${action}Action`);
						return this.buildTaskChipCardDefinition(pageId, t('settings', titleKey), { action: index }, entry ? this.getSettingsSearchAliases(entry) : []);
					}) });
				}
			}
			const first = groups[0]?.items?.[0];
			if (first && 'render' in first && first.render && docs.length) {
				const render = first.render;
				first.render = (setting, context) => {
					const cleanup = render(setting, context);
					const cleanupTitle = attachDeclarativeSettingsPageTitleAction(setting.settingEl, pageName, docs.map(target => this.buildNativeSettingsDocsAction(pageName, target).action));
					return () => { cleanupTitle?.(); cleanup?.(); };
				};
			}
			return { type: 'page', name: pageName, desc: t('settings', meta.descKey), items: groups };
		});
	}

	private buildTaskChipCardDefinition(pageId: TaskChipsSettingsPageId, name: string, singleRow: InterfaceIconRowSelection, aliases: string[]): SettingDefinition {
		const rowId = pageId === 'taskCreatorToolbar' ? undefined
			: `operon:task-chip:${pageId}:${'key' in singleRow ? `field:${singleRow.key}` : `action:${singleRow.action}`}`;
		// Obsidian 1.14+ uses explicit IDs to reconcile same-name settings.
		// Keep names and aliases unchanged for native search and older hosts.
		const definition: SettingDefinition & { id?: string } = {
			...(rowId ? { id: rowId } : {}),
			name,
			aliases,
			render: setting => {
				setting.settingEl.empty();
				setting.settingEl.removeClass('setting-item');
				setting.settingEl.addClass('operon-task-chip-setting');
				setting.settingEl.dataset.operonChipRow = `${pageId}:${'key' in singleRow ? singleRow.key : `action-${singleRow.action}`}`;
				this.renderTaskChipsSettingsPageContent(pageId, setting.settingEl, { singleRow });
			},
		};
		return definition;
	}

	private getTaskChipsDocsTargets(pageId: TaskChipsSettingsPageId): string[] {
		const extra: Partial<Record<TaskChipsSettingsPageId, string>> = {
			inlineTaskChips: 'DOCS-011 Inline tasks', taskFinderChips: 'DOCS-027 Task Finder',
			filterTaskChips: 'DOCS-025 Filter View', kanbanTaskChips: 'DOCS-030 Kanban overview',
			taskWikilinkOverlayChips: 'DOCS-041 Task chips display and behavior',
		};
		return pageId === 'generalChipSettings' ? [] : [TASK_CHIPS_SETTINGS_PAGE_META[pageId].docsTarget, ...(extra[pageId] ? [extra[pageId]] : [])];
	}

	private buildStateIconsSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const render = (containerEl: HTMLElement, key: string): void => this.renderTaskIconSetting(containerEl, key);
		return this.buildTaskSettingsGroups([
			['taskIconBehavior', ['taskIconClickAction'], render],
			['fallbackTaskStateIcons', ['fallbackTaskIconSource', 'taskStatusIconColorSource'], render, ['DOCS-037 Pipelines and statuses', 'DOCS-038 Task priorities']],
			['defaultStateIconsSection', ['fallbackOpenStateIcon', 'fallbackFinishedStateIcon', 'fallbackCancelledStateIcon'], render, 'DOCS-066 Icon picker'],
		], entries, t('settings', 'subtabStateIcons'), 'DOCS-099 State Icons');
	}

	private buildTaskFinderSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const resultCount = this.buildSettingsSearchSettingDefinition(entries, 'taskFinderVisibleResultCount');
		if (resultCount) {
			delete resultCount.control;
			resultCount.render = setting => {
				setting.addDropdown(dropdown => dropdown
					.addOptions(this.getSettingsSearchDropdownOptions('taskFinderVisibleResultCount'))
					.setValue(String(this.getControlValue('taskFinderVisibleResultCount')))
					.onChange(settingsAsyncHandler('settings task finder visible result count change failed', async value => {
						await this.setControlValue('taskFinderVisibleResultCount', value);
					})));
				const title = t('settings', 'subtabTaskFinder');
				return attachDeclarativeSettingsPageTitleAction(setting.settingEl, title,
					this.buildNativeSettingsDocsAction(title, SETTINGS_SEARCH_IMPERATIVE_PAGE_DOCS_TARGETS.interfaceTaskFinder!).action);
			};
		}
		return [{
			type: 'group',
			heading: t('settings', 'taskFinderBehaviorSection'),
			items: this.compactSettingsSearchDefinitions([
				resultCount,
				this.buildSettingsSearchSettingDefinition(entries, 'taskFinderRecentModifiedDays'),
				this.buildSettingsSearchSettingDefinition(entries, 'taskFinderRememberLastScopes'),
			]),
		}, {
			type: 'group',
			heading: t('settings', 'taskFinderResultBehaviorSection'),
			items: [
				{ name: '', desc: t('settings', 'taskFinderResultBehaviorDesc'), searchable: false },
				...this.compactSettingsSearchDefinitions([
					this.buildSettingsSearchSettingDefinition(entries, 'taskFinderFileResultBehavior'),
					this.buildSettingsSearchSettingDefinition(entries, 'taskFinderInlineResultBehavior'),
				]),
			],
		}, {
			type: 'group',
			heading: t('settings', 'taskFinderHotkeysSection'),
			cls: 'operon-task-finder-shortcuts-group',
			items: [{ name: t('settings', 'taskFinderHotkeysSection'), desc: t('settings', 'taskFinderShortcutsDesc'), render: setting => {
				setting.settingEl.empty();
				setting.settingEl.addClass('operon-task-finder-shortcuts-description');
				setting.settingEl.createDiv({ cls: 'setting-item-description', text: t('settings', 'taskFinderShortcutsDesc') });
			} },
				...TASK_FINDER_DEFAULT_SCOPE_ORDER.map(key => ({
					name: this.getTaskFinderScopeLabel(key),
					desc: t('settings', 'taskFinderShortcutInputDesc'),
					render: (setting: Setting) => {
						setting.settingEl.empty();
						setting.settingEl.removeClass('setting-item');
						setting.settingEl.addClass('operon-task-finder-shortcut-target');
						this.renderTaskFinderShortcutSetting(setting.settingEl, key);
					},
				})),
			],
		}];
	}

	private buildColorPaletteSettingsItems(): SettingDefinitionItem[] {
		const palette = localizeColorPaletteNames(this.settings.colorPalette);
		return [{ type: 'group', heading: t('settings', 'colorPaletteSection'), cls: 'operon-color-palette-settings-group', items: [
			{ name: '', desc: t('settings', 'colorPaletteSectionDesc'), searchable: false, render: setting => {
				const title = t('settings', 'subtabColorPalette');
				return attachDeclarativeSettingsPageTitleAction(setting.settingEl, title,
					this.buildNativeSettingsDocsAction(title, 'DOCS-067 Color picker').action);
			} },
			...palette.map(entry => ({ name: entry.name, desc: entry.hex, aliases: [entry.id, entry.hex.slice(1)], render: (setting: Setting) => {
				setting.settingEl.empty();
				setting.settingEl.removeClass('setting-item');
				setting.settingEl.addClass('operon-color-palette-search-row');
				this.renderColorPaletteRow(setting.settingEl, this.getColorPaletteEntry(entry.id) ?? entry);
			} })),
			{ name: t('settings', 'colorPaletteResetAll'), render: setting => {
				setting.settingEl.empty();
				setting.settingEl.removeClass('setting-item');
				setting.settingEl.addClass('operon-color-palette-reset-row');
				createSettingsListCardActionButton({ containerEl: setting.settingEl, label: t('settings', 'colorPaletteResetAll'),
					icon: 'rotate-ccw', danger: true, wide: true, errorContext: 'settings color palette reset failed',
					onClick: () => this.confirmColorPaletteReset() });
			} },
		] }];
	}

	private buildStatusDockSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		return [{
			type: 'group', heading: t('settings', 'statusDockGeneralSettings'),
			items: this.compactSettingsSearchDefinitions([
				this.buildStatusDockVisibilityDefinition(),
				this.buildSettingsSearchSettingDefinition(entries, 'statusDockClickAction'),
				this.buildSettingsSearchSettingDefinition(entries, 'statusDockCreatorStartsTimer'),
				this.buildSettingsSearchSettingDefinition(entries, 'statusDockShowSeconds'),
				this.buildSettingsSearchSettingDefinition(entries, 'statusDockShowTimerDial'),
				this.buildSettingsSearchSettingDefinition(entries, 'statusDockTimerDialSize'),
			]),
		}, {
			type: 'group', heading: t('settings', 'statusDockSections'),
			cls: 'operon-status-dock-sections-settings',
			items: [this.buildStatusDockSectionsDefinition()],
		}];
	}

	private buildWorkspaceTweaksSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const hideScrollbars = this.buildSettingsSearchSettingDefinition(entries, 'workspaceTweaksHideScrollbars');
		if (hideScrollbars) {
			delete hideScrollbars.control;
			hideScrollbars.render = setting => {
				setting.addToggle(toggle => toggle.setValue(this.settings.workspaceTweaksHideScrollbars)
					.onChange(value => this.setControlValue('workspaceTweaksHideScrollbars', value)));
				const title = t('settings', 'subtabTweaks');
				return attachDeclarativeSettingsPageTitleAction(setting.settingEl, title,
					['DOCS-098 Workspace Tweaks', 'DOCS-151 Lightbox']
						.map(target => this.buildNativeSettingsDocsAction(title, target).action));
			};
		}
		const groups: SettingDefinitionItem[] = [{
			type: 'group', cls: 'operon-workspace-tweaks-settings-group',
			heading: t('settings', 'workspaceTweaksWorkspaceSection'),
			items: this.compactSettingsSearchDefinitions([hideScrollbars,
				this.buildSettingsSearchSettingDefinition(entries, 'workspaceTweaksCompactSidebarTabIcons')]),
		}, {
			type: 'group', cls: 'operon-workspace-tweaks-settings-group',
			heading: t('settings', 'workspaceTweaksLightboxSection'),
			items: this.compactSettingsSearchDefinitions([
				this.buildSettingsSearchSettingDefinition(entries, 'workspaceTweaksBackgroundDimming'),
				...(Platform.isDesktopApp ? [this.buildSettingsSearchSettingDefinition(entries, 'workspaceTweaksCoreQuickSwitcherOpenBehavior')] : []),
			]),
		}, {
			type: 'group', cls: 'operon-workspace-tweaks-settings-group',
			heading: t('settings', 'workspaceTweaksPropertiesSection'),
			items: this.compactSettingsSearchDefinitions([
				this.buildSettingsSearchSettingDefinition(entries, 'workspaceTweaksCollapseProperties'),
				this.settings.workspaceTweaksCollapseProperties
					? this.buildSettingsSearchSettingDefinition(entries, 'workspaceTweaksPropertiesScope') : null,
			]),
		}];
		const folders = entries.find(entry => entry.id === 'ui.workspaceTweaksPropertiesExcludedFolders');
		if (this.settings.workspaceTweaksCollapseProperties && folders) {
			groups.push({ type: 'group', cls: 'operon-workspace-tweaks-settings-group',
				heading: t('settings', 'workspaceTweaksPropertiesExcludedFolders'),
				items: [this.buildTaskCaptureSearchSection(folders, container => this.renderWorkspaceTweaksExcludedFolderSettings(container, false))],
			});
		}
		return groups;
	}

	private buildTaskEditorSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const position = this.buildSettingsSearchSettingDefinition(entries, 'taskEditorPosition');
		if (position) {
			delete position.control;
			position.render = setting => {
				setting.addDropdown(dropdown => dropdown.addOptions(this.getSettingsSearchDropdownOptions('taskEditorPosition'))
					.setValue(this.settings.taskEditorPosition).onChange(value => this.setControlValue('taskEditorPosition', value)));
				const title = t('settings', 'subtabTaskEditor');
				return attachDeclarativeSettingsPageTitleAction(setting.settingEl, title,
					[this.buildNativeSettingsDocsAction(title, 'DOCS-021 Task Editor').action]);
			};
		}
		const groups: SettingDefinitionItem[] = [{ type: 'group', heading: t('settings', 'taskEditorLayoutSection'),
			items: this.compactSettingsSearchDefinitions([
				position,
				this.buildSettingsSearchSettingDefinition(entries, 'taskEditorFileShowSource'),
				this.buildSettingsSearchSettingDefinition(entries, 'taskEditorInlineShowSource'),
			]),
		}];
		const sections = entries.find(entry => entry.id === 'ui.taskEditorSections');
		if (sections) groups.push({ type: 'group', heading: t('settings', 'taskEditorSections'),
			cls: 'operon-task-editor-sections-group',
			extraButtons: [this.buildDeclarativeSettingsDocsButton(t('settings', 'taskEditorSections'), 'DOCS-021 Task Editor', 'operon-native-settings-declarative-docs-action--inline-heading')],
			items: [this.buildTaskCaptureSearchSection(sections, container => this.renderTaskEditorSectionCards(container))],
		});

		return groups;
	}

	private buildMobilePropertySettingsGroup(): SettingDefinitionItem {
		const heading = t('settings', 'taskEditorWorkflowPickers');
		return {
			type: 'group', heading, cls: 'operon-task-chip-settings-group operon-task-editor-properties-group',
			extraButtons: ['DOCS-062 Field pickers overview', 'DOCS-070 Custom field pickers'].map(target =>
				this.buildDeclarativeSettingsDocsButton(`${heading} — ${target}`, target, 'operon-native-settings-declarative-docs-action--inline-heading')),
			items: [{ name: heading, desc: t('settings', 'taskEditorWorkflowPickersDesc'), aliases: ['Workflow Pickers'], render: setting => {
				setting.settingEl.empty();
				setting.settingEl.addClass('operon-task-chip-description');
				setting.settingEl.createDiv({ cls: 'setting-item-description', text: t('settings', 'taskEditorWorkflowPickersDesc') });
			} }, ...this.getRenderableSurfaceItems(this.settings.taskEditorWorkflowPickers, 'editorWorkflow').map(row => ({
				name: this.getTaskEditorWorkflowPickerLabel(row.key),
				aliases: [row.key],
				render: (setting: Setting) => {
					setting.settingEl.empty();
					setting.settingEl.removeClass('setting-item');
					setting.settingEl.addClass('operon-task-chip-setting');
					setting.settingEl.dataset.operonChipRow = `taskEditor:${row.key}`;
					this.renderTaskEditorWorkflowPickerSettingsSection(setting.settingEl, { key: row.key });
				},
			}))],
		};
	}

	private buildMobileSettingsGroups(
		entries: OperonSettingsSearchEntry[],
		sections: Array<{ heading: string; keys: string[]; docs?: string }>,
		pageTitle: string,
		pageDocs: string,
	): SettingDefinitionItem[] {
		const groups = sections.filter(section => section.keys.length > 0).map(section => ({
			type: 'group' as const, heading: section.heading, cls: 'operon-mobile-settings-group',
			extraButtons: section.docs ? [this.buildDeclarativeSettingsDocsButton(section.heading, section.docs,
				'operon-native-settings-declarative-docs-action--inline-heading')] : undefined,
			items: this.buildSettingsSearchTabItems(section.keys.flatMap(key => {
				const entry = entries.find(candidate => candidate.key === key || candidate.id === key);
				return entry ? [entry] : [];
			})),
		}));
		const first = groups[0]?.items[0];
		const control = first?.control;
		if (first && control?.type === 'toggle') {
			delete first.control;
			first.render = setting => {
				setting.addToggle(toggle => toggle.setValue(this.getControlValue(control.key) === true)
					.onChange(value => this.setControlValue(control.key, value)));
				return attachDeclarativeSettingsPageTitleAction(setting.settingEl, `${t('settings', 'tabMobile')} ${pageTitle}`,
					this.buildNativeSettingsDocsAction(pageTitle, pageDocs).action);
			};
		}
		return groups;
	}

	private buildMobileCalendarSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const enabled = this.settings.calendarMobileEnabled;
		const agenda = enabled && this.settings.calendarMobileAgendaEnabled;
		const grid = enabled && (this.settings.calendarMobileDayEnabled || this.settings.calendarMobileTwoDayEnabled || this.settings.calendarMobileThreeDayEnabled);
		const presets = Object.entries(CALENDAR_MOBILE_SOURCE_PRESET_SETTING_BY_VIEW_MODE)
			.filter(([mode]) => enabled && this.settings[CALENDAR_MOBILE_VIEW_MODE_ENABLED_SETTING_BY_VIEW_MODE[mode as keyof typeof CALENDAR_MOBILE_VIEW_MODE_ENABLED_SETTING_BY_VIEW_MODE]])
			.map(([, key]) => key);
		return this.buildMobileSettingsGroups(entries, [
			{ heading: t('settings', 'mobileLayoutSection'), keys: ['calendarMobileEnabled', ...(enabled ? ['calendarMobileMaxWidthPx'] : [])] },
			{ heading: t('settings', 'calendarMobileViewCycle'), keys: enabled ? ['calendarMobileAgendaEnabled', 'calendarMobileDayEnabled', 'calendarMobileTwoDayEnabled', 'calendarMobileThreeDayEnabled', 'calendarMobileDefaultView'] : [] },
			{ heading: t('settings', 'calendarMobileViewPresets'), keys: presets, docs: 'DOCS-029 Calendar presets and time grid' },
			{ heading: t('settings', 'calendarMobileContentSection'), keys: enabled ? ['calendarMobileShowProjectedOccurrences', 'calendarMobileShowExternalCalendars', 'calendarMobileColorSource'] : [] },
			{ heading: t('settings', 'calendarMobileAgendaSection'), keys: agenda ? ['calendarMobileAgendaPastDays', 'calendarMobileAgendaFutureDays', 'calendarMobileAgendaShowCompletedItems'] : [] },
			{ heading: t('settings', 'calendarMobileGridSection'), keys: grid ? ['calendarMobileSlotMinutes', 'calendarMobileShowDueMarkers', 'calendarMobileShowAllDayItems', 'calendarMobileAllDayVisibleTaskLimit', 'calendarMobileShowCompletedItems'] : [] },
		], t('settings', 'mobileSubtabCalendar'), 'DOCS-096 Mobile Calendar');
	}

	private buildMobileGeneralSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		return this.buildMobileSettingsGroups(entries, [
			{ heading: t('settings', 'mobileQuickCreateSection'), keys: ['mobileGlobalTaskFabEnabled', ...(this.settings.mobileGlobalTaskFabEnabled ? ['mobileGlobalTaskFabHideInCalendar', 'mobileGlobalTaskFabHideInKanban', 'ui.mobileGlobalTaskFabReset'] : [])], docs: 'DOCS-020 Task Creator' },
			{ heading: t('settings', 'mobileTouchMenuSection'), keys: ['contextualMenuMobileAutoHideMs'], docs: 'DOCS-042 Contextual menu actions' },
		], t('settings', 'mobileSubtabGeneral'), 'DOCS-101 Mobile General');
	}

	private buildMobileKanbanSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const enabled = this.settings.kanbanMobileLayoutChromeEnabled;
		return this.buildMobileSettingsGroups(entries, [
			{ heading: t('settings', 'mobileLayoutSection'), keys: ['kanbanMobileLayoutChromeEnabled', ...(enabled ? ['kanbanMobileLayoutMaxWidthPx'] : [])] },
			{ heading: t('settings', 'kanbanMobileNavigationSection'), keys: enabled ? ['kanbanMobileHorizontalStatusSnapEnabled', 'kanbanMobileSwimlaneRailAlwaysVisible', 'kanbanMobileCompactSwimlaneWidthPx'] : [], docs: 'DOCS-074 Kanban swimlanes' },
		], t('settings', 'mobileSubtabKanban'), 'DOCS-100 Mobile Kanban');
	}

	private buildRelationshipsSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const relationshipsTitle = t('settings', 'subtabRelationships');
		const inheritanceTitle = t('settings', 'parentChildTaskInheritance');
		const projectSerialsTitle = t('settings', 'projectSerials');
		const inheritanceEntry = entries.find(entry => entry.id === 'automation.parentChildTaskInheritance');
		const inheritanceDefinition = this.buildSettingsSearchRenderDefinition(inheritanceEntry, containerEl => {
			this.renderParentChildTaskInheritanceSettings(containerEl);
		});
		const projectSerialsEntry = entries.find(entry => entry.id === 'automation.projectSerials');
		const projectSerialsDefinition = this.buildSettingsSearchRenderDefinition(projectSerialsEntry, containerEl => {
			this.renderProjectSerialSettings(containerEl);
		});
		return this.compactSettingsSearchItems([
			{
				type: 'group',
				heading: relationshipsTitle,
				extraButtons: [this.buildDeclarativeSettingsDocsButton(
					relationshipsTitle,
					'DOCS-016 Parent and sub-tasks',
					'operon-native-settings-declarative-docs-action--inline-heading',
				)],
				items: this.compactSettingsSearchDefinitions([
					this.buildSettingsSearchSettingDefinition(entries, 'autoParentFileTask'),
					this.buildSettingsSearchSettingDefinition(entries, 'autoParentLinkedFileSubtasks'),
					this.buildSettingsSearchSettingDefinition(entries, 'inheritPropertiesOnParentLink'),
					this.buildSettingsSearchSettingDefinition(entries, 'autoExpandParentTaskDateRange'),
				]),
			},
			inheritanceDefinition ? {
				type: 'group',
				heading: inheritanceTitle,
				extraButtons: [this.buildDeclarativeSettingsDocsButton(
					inheritanceTitle,
					'DOCS-058 Operon inheritance rules',
					'operon-native-settings-declarative-docs-action--inline-heading',
				)],
				items: this.compactSettingsSearchDefinitions([
					this.buildSettingsSearchSettingDefinition(entries, 'childTaskInheritanceStatusPipelineSource'),
					inheritanceDefinition,
				]),
			} : null,
			projectSerialsDefinition ? {
				type: 'group',
				heading: projectSerialsTitle,
				extraButtons: [this.buildDeclarativeSettingsDocsButton(
					projectSerialsTitle,
					'DOCS-097 Project serials',
					'operon-native-settings-declarative-docs-action--inline-heading',
				)],
				items: [projectSerialsDefinition],
			} : null,
		]);
	}

	private buildRecurrenceSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const recurringTasksTitle = t('settings', 'repeatingTasks');
		const cleanupEntry = entries.find(entry => entry.id === 'automation.repeatYamlCleanup');
		const cleanupDefinition = this.buildSettingsSearchRenderDefinition(cleanupEntry, containerEl => {
			this.renderRepeatSeriesYamlPropertyRemovalBody(containerEl);
		});
		if (cleanupDefinition?.render) {
			const renderCleanup = cleanupDefinition.render;
			cleanupDefinition.render = (setting, group) => {
				const cleanupSection = renderCleanup(setting, group);
				const pageTitle = t('settings', 'subtabRecurrence');
				const cleanupTitle = attachDeclarativeSettingsPageTitleAction(
					setting.settingEl,
					pageTitle,
					this.buildNativeSettingsDocsAction(pageTitle, 'DOCS-033 Recurring tasks').action,
				);
				return () => {
					cleanupTitle?.();
					cleanupSection?.();
				};
			};
		}
		return this.compactSettingsSearchItems([
			{
				type: 'group',
				heading: recurringTasksTitle,
				items: this.compactSettingsSearchDefinitions([
					this.buildSettingsSearchSettingDefinition(entries, 'newOccurrencePosition'),
					this.buildSettingsSearchSettingDefinition(entries, 'fileRepeatDestination'),
					this.buildFileRepeatCustomFolderSettingsDefinition(entries),
				]),
			},
			cleanupDefinition
				? {
					type: 'group',
					heading: t('settings', 'repeatYamlPropertyRemovalTitle'),
					items: [cleanupDefinition],
				}
				: null,
		]);
	}

	private buildFileRepeatCustomFolderSettingsDefinition(entries: OperonSettingsSearchEntry[]): SettingDefinition | null {
		const definition = this.buildSettingsSearchSettingDefinition(entries, 'fileRepeatCustomFolder');
		if (!definition) return null;
		return {
			...definition,
			visible: () => this.settings.fileRepeatDestination === 'custom-folder',
		};
	}

	private buildReminderSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const reminderSoundEntry = entries.find(entry => entry.key === 'reminderSoundFilePath');
		const remindersTitle = t('settings', 'subtabReminders');
		const soundDefinition = this.buildReminderSoundSettingsDefinition(reminderSoundEntry);
		if (soundDefinition?.render) {
			const renderSound = soundDefinition.render;
			soundDefinition.render = (setting, group) => {
				const cleanupSound = renderSound(setting, group);
				const cleanupTitle = attachDeclarativeSettingsPageTitleAction(
					setting.settingEl,
					remindersTitle,
					this.buildNativeSettingsDocsAction(remindersTitle, 'DOCS-116 Reminders').action,
				);
				return () => {
					cleanupTitle?.();
					cleanupSound?.();
				};
			};
		}
		return [{
			type: 'group',
			heading: t('settings', 'reminderDeliverySection'),
			items: this.compactSettingsSearchDefinitions([
				this.buildSettingsSearchSettingDefinition(entries, 'reminderCatchUpWindowMinutes'),
				this.buildSettingsSearchSettingDefinition(entries, 'reminderNoticeDurationSeconds'),
				this.buildSettingsSearchSettingDefinition(entries, 'reminderAutoPinDueTasks'),
				this.buildSettingsSearchSettingDefinition(entries, 'reminderSystemNotificationsEnabled'),
				soundDefinition,
			]),
		}, {
			type: 'group',
			heading: t('settings', 'reminderNotificationsTestSection'),
			items: this.buildReminderNotificationTestsDefinitions(),
		}];
	}

	private buildReminderNotificationTestsDefinitions(): SettingDefinition[] {
		return [{
			name: t('settings', 'reminderInAppPreview'),
			desc: t('settings', 'reminderInAppPreviewDesc'),
			render: setting => this.configureReminderInAppPreviewSetting(setting),
		}, {
			name: t('settings', 'reminderSystemNotificationTest'),
			desc: t('settings', 'reminderSystemNotificationTestDesc'),
			render: setting => this.configureReminderSystemNotificationTestSetting(setting),
		}];
	}

	private buildReminderSoundSettingsDefinition(entry: OperonSettingsSearchEntry | undefined): SettingDefinition | null {
		if (!entry) return null;
		return {
			name: this.getSettingsSearchText(entry.name),
			desc: this.getSettingsSearchText(entry.desc),
			aliases: this.getSettingsSearchAliases(entry),
			render: setting => this.configureReminderSoundSetting(setting),
		};
	}

	private buildUpcomingSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const generalTitle = t('settings', 'upcomingGeneralSection');
		const groupOrder = this.buildSettingsSearchSettingDefinition(entries, 'upcomingDailyGroupOrder');
		if (groupOrder) groupOrder.visible = () => this.settings.upcomingShowAllDayTasks;
		const clickAction = this.buildSettingsSearchSettingDefinition(entries, 'upcomingStatusBarClickAction');
		const expiryAction = this.buildSettingsSearchSettingDefinition(entries, 'upcomingStatusBarExpiryAction');
		for (const definition of [clickAction, expiryAction]) {
			if (definition) definition.visible = () => this.settings.upcomingShowStatusBar && !Platform.isDesktopApp;
		}
		return [{
			type: 'group',
			heading: generalTitle,
			extraButtons: [this.buildDeclarativeSettingsDocsButton(
				generalTitle,
				'DOCS-140 Upcoming Tasks',
				'operon-native-settings-declarative-docs-action--inline-heading',
			)],
			items: this.compactSettingsSearchDefinitions([
				this.buildSettingsSearchSettingDefinition(entries, 'upcomingDays'),
				Platform.isDesktopApp ? null : this.buildSettingsSearchSettingDefinition(entries, 'upcomingCountdownDisplay'),
			]),
		}, {
			type: 'group',
			heading: t('settings', 'upcomingSidebarSection'),
			items: this.compactSettingsSearchDefinitions([
				this.buildSettingsSearchSettingDefinition(entries, 'upcomingSidebarSide'),
				this.buildSettingsSearchSettingDefinition(entries, 'upcomingShowAllDayTasks'),
				groupOrder,
				this.buildSettingsSearchSettingDefinition(entries, 'upcomingTaskColorSource'),
			]),
		}, ...(Platform.isDesktopApp ? [] : [{
			type: 'group' as const,
			heading: t('settings', 'upcomingStatusBarSection'),
			items: this.compactSettingsSearchDefinitions([
				this.buildSettingsSearchSettingDefinition(entries, 'upcomingShowStatusBar'),
				clickAction,
				expiryAction,
			]),
		}])];
	}

	private buildTrackerSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const mainSettingsTitle = t('settings', 'trackerMainSettingsSection');
		const sessionHistoryTitle = t('settings', 'trackerSessionHistorySection');
		const flowTimeTitle = t('settings', 'trackerFlowTimeSection');
		const defaultDuration = this.buildSettingsSearchSettingDefinition(entries, 'flowTimeDefaultSessionMinutes');
		if (defaultDuration) {
			defaultDuration.visible = () => !this.settings.flowTimeUseLastSelectedDuration;
		}
		return [
			{
				type: 'group',
				heading: mainSettingsTitle,
				extraButtons: [this.buildDeclarativeSettingsDocsButton(
					mainSettingsTitle,
					'DOCS-034 Time tracking',
					'operon-native-settings-declarative-docs-action--inline-heading',
				)],
				items: this.compactSettingsSearchDefinitions([
					this.buildSettingsSearchSettingDefinition(entries, 'trackerSplitSessionsAtMidnight'),
					Platform.isDesktopApp ? this.buildSettingsSearchSettingDefinition(entries, 'trackerStopOnObsidianQuit') : null,
					Platform.isDesktopApp ? null : this.buildSettingsSearchSettingDefinition(entries, 'trackerShowStatusBarTimer'),
				]),
			},
			{
				type: 'group',
				heading: sessionHistoryTitle,
				extraButtons: [this.buildDeclarativeSettingsDocsButton(
					sessionHistoryTitle,
					'DOCS-053 Time session history',
					'operon-native-settings-declarative-docs-action--inline-heading',
				)],
				items: this.compactSettingsSearchDefinitions([
					this.buildSettingsSearchSettingDefinition(entries, 'trackerHistoryDays'),
					this.buildSettingsSearchSettingDefinition(entries, 'trackerTaskDescriptionClickAction'),
				]),
			},
			{
				type: 'group',
				heading: flowTimeTitle,
				extraButtons: [this.buildDeclarativeSettingsDocsButton(
					flowTimeTitle,
					'DOCS-035 FlowTime focus sessions',
					'operon-native-settings-declarative-docs-action--inline-heading',
				)],
				items: this.compactSettingsSearchDefinitions([
					this.buildSettingsSearchSettingDefinition(entries, 'flowTimePauseMinutes'),
					this.buildSettingsSearchSettingDefinition(entries, 'flowTimeUseLastSelectedDuration'),
					defaultDuration,
					this.buildSettingsSearchSettingDefinition(entries, 'flowTimeShowNumericTimer'),
					this.buildSettingsSearchSettingDefinition(entries, 'flowTimeNotifyOnTargetReached'),
					this.buildSettingsSearchSettingDefinition(entries, 'flowTimePlayReminderSoundOnTargetReached'),
				]),
			},
		];
	}

	private buildPinnedDockSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const pageTitle = this.getSettingsSearchTabPageName(this.getSecondarySettingsTabs().find(tab => tab.id === 'interfacePinnedDock')!);
		const delay = this.buildSettingsSearchSettingDefinition(entries, 'floatingAutoCloseSec');
		if (delay) delay.visible = () => this.settings.pinnedDockAutoCloseEnabled;
		const columns = this.buildSettingsSearchSettingDefinition(entries, 'pinnedDockGridCols');
		if (columns) columns.visible = () => this.settings.pinnedDockLayout === 'grid';
		const automationTitle = t('settings', 'pinnedTasksAutomationSection');
		const display = this.buildSettingsSearchSettingDefinition(entries, 'pinnedTasksDesktopSurface');
		if (display) {
			delete display.control;
			display.render = setting => {
				setting.addDropdown(dropdown => dropdown
					.addOptions(this.getSettingsSearchDropdownOptions('pinnedTasksDesktopSurface'))
					.setValue(String(this.getControlValue('pinnedTasksDesktopSurface')))
					.onChange(settingsAsyncHandler('settings pinned tasks display save failed', async value => {
						await this.setControlValue('pinnedTasksDesktopSurface', value);
					})));
				return attachDeclarativeSettingsPageTitleAction(
					setting.settingEl, pageTitle,
					this.buildNativeSettingsDocsAction(pageTitle, 'DOCS-032 Pinned Task Dock').action,
				);
			};
		}
		return [{
			type: 'group',
			heading: t('settings', 'pinnedTasksSection'),
			cls: 'operon-pinned-settings-group',
			items: this.compactSettingsSearchDefinitions([
				display,
			]),
		}, {
			type: 'group',
			heading: t('settings', 'pinnedTasksSharedSettings'),
			cls: 'operon-pinned-settings-group',
			items: this.compactSettingsSearchDefinitions([
				this.buildSettingsSearchSettingDefinition(entries, 'pinnedDockColorSource'),
				this.buildSettingsSearchSettingDefinition(entries, 'pinnedTaskSortMode'),
			]),
		}, {
			type: 'group',
			heading: automationTitle,
			cls: 'operon-pinned-settings-group',
			extraButtons: ['DOCS-034 Time tracking', 'DOCS-037 Pipelines and statuses'].map(target => this.buildDeclarativeSettingsDocsButton(
				`${automationTitle} — ${target}`, target,
				'operon-native-settings-declarative-docs-action--inline-heading',
			)),
			items: this.compactSettingsSearchDefinitions([
				this.buildSettingsSearchSettingDefinition(entries, 'pinnedDockAutoPin'),
				this.buildSettingsSearchSettingDefinition(entries, 'pinnedDockAutoUnpinFinished'),
			]),
		}, {
			type: 'group',
			heading: t('settings', 'pinnedTasksSidebarSection'),
			cls: 'operon-pinned-settings-group',
			items: this.compactSettingsSearchDefinitions([
				this.buildSettingsSearchSettingDefinition(entries, 'pinnedTasksSidebarSide'),
			]),
		}, {
			type: 'group',
			heading: t('settings', 'pinnedDockSection'),
			cls: 'operon-pinned-settings-group',
			items: this.compactSettingsSearchDefinitions([
				this.buildSettingsSearchSettingDefinition(entries, 'pinnedDockLayout'),
				columns,
				this.buildSettingsSearchSettingDefinition(entries, 'pinnedTaskItemWidth'),
				this.buildSettingsSearchSettingDefinition(entries, 'pinnedDockAutoCloseEnabled'),
				delay,
				this.buildSettingsSearchSettingDefinition(entries, 'pinnedDockDisableOnMobile'),
			]),
		}];
	}

 private contextMenuSaving = false;
 private contextMenuRefreshers = new Set<() => void>();

 private buildContextMenuSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
  const delay = this.buildSettingsSearchSettingDefinition(entries, 'contextualMenuOpenDelayMs')!;
  delete delay.control;
  delay.render = setting => {
   this.renderBoundClampedNumericSetting(setting.settingEl.parentElement!, '', '', 'contextualMenuOpenDelayMs', {
    min: 0, max: 2000, fallback: DEFAULT_SETTINGS.contextualMenuOpenDelayMs, setting,
    onCommit: value => this.setControlValue('contextualMenuOpenDelayMs', value),
   });
   const title = t('settings', 'subtabContextMenu');
   return attachDeclarativeSettingsPageTitleAction(setting.settingEl, title, this.buildNativeSettingsDocsAction(title, 'DOCS-042 Contextual menu actions').action);
  };
  const mobileKeys: OperonSettingSearchKey[] = ['contextualMenuMobileEnabled', 'contextualMenuMobileLongPressMs', 'contextualMenuMobileTransitionGraceMs', 'contextualMenuMobileAutoHideMs'];
  const mobile = mobileKeys.map((key, index) => {
   const item = this.buildSettingsSearchSettingDefinitionFromEntry(this.findSettingsSearchEntryByKey(key))!;
   if (index > 0) item.visible = () => this.settings.contextualMenuMobileEnabled;
   return item;
  });
  return [{ type: 'group', heading: t('settings', 'contextMenuDelaySection'), cls: 'operon-context-settings-group', items: [delay] },
   { type: 'group', heading: t('settings', 'contextualMenuMobile'), cls: 'operon-context-settings-group', extraButtons: ['DOCS-101 Mobile General', 'DOCS-099 State Icons'].map(target => this.buildDeclarativeSettingsDocsButton(t('settings', 'contextualMenuMobile'), target, 'operon-native-settings-declarative-docs-action--inline-heading')), items: mobile },
   { type: 'group', heading: t('settings', 'contextualMenuActions'), cls: 'operon-context-settings-group', items: [
    { name: t('settings', 'contextualMenuActions'), desc: t('settings', 'contextualMenuActionsDesc'), render: setting => {
     setting.settingEl.empty(); setting.settingEl.createDiv({ cls: 'setting-item-description', text: t('settings', 'contextualMenuActionsDesc') });
    } },
    ...this.getOrderedContextualMenuActions().map(action => ({ name: t('settings', action.labelKey), desc: t('settings', action.descriptionKey), render: (setting: Setting) => {
     setting.settingEl.classList.add('operon-context-action-target');
     this.decorateContextualMenuActionSetting(setting, getContextualMenuActionIcon(action, this.settings.keyMappings));
     const refresh = () => this.renderContextualMenuActionControls(setting, action.id);
     this.contextMenuRefreshers ??= new Set(); this.contextMenuRefreshers.add(refresh); refresh();
     return () => this.contextMenuRefreshers.delete(refresh);
    } })),
   ] },
   { type: 'group', heading: t('settings', 'contextualMenuMatrix'), cls: 'operon-context-settings-group', items: [{
    name: t('settings', 'contextualMenuMatrix'), desc: t('settings', 'contextualMenuMatrixDesc'), aliases: ['Contextual Menu Matrix', 'context menu matrix', 'Excalidraw'],
    render: setting => {
     setting.settingEl.empty(); setting.settingEl.addClass('operon-context-matrix-target');
     setting.settingEl.createDiv({ cls: 'setting-item-description', text: t('settings', 'contextualMenuMatrixDesc') });
     const host = setting.settingEl.createDiv();
     const refresh = () => {
      this.renderContextualMenuMatrix(host);
      const page = host.closest<HTMLElement>('.setting-page');
      for (const group of Array.from(page?.querySelectorAll<HTMLElement>('.operon-context-settings-group') ?? [])) {
       group.inert = this.contextMenuSaving === true;
       if (group.inert) group.setAttribute('aria-busy', 'true'); else group.removeAttribute('aria-busy');
      }
     };
     this.contextMenuRefreshers ??= new Set(); this.contextMenuRefreshers.add(refresh); refresh();
     return () => this.contextMenuRefreshers.delete(refresh);
    },
   }] }];
 }

 private renderContextualMenuActionControls(setting: Setting, actionId: ContextualMenuActionId): void {
  setting.controlEl.empty();
  const order = resolveContextualMenuActionOrder(this.settings.contextualMenuActionOrder, this.settings.contextualMenuActionAllowlist);
  const index = order.indexOf(actionId);
  setting.settingEl.dataset.contextAction = actionId;
  setting.addToggle(toggle => {
   toggle.setValue(this.settings.contextualMenuActionAllowlist.includes(actionId)).setDisabled(this.contextMenuSaving);
   toggle.toggleEl.dataset.contextFocus = actionId + ':toggle';
   toggle.onChange(settingsAsyncHandler('context menu toggle failed', async enabled => {
    const selected = new Set(this.settings.contextualMenuActionAllowlist);
    if (enabled) selected.add(actionId); else selected.delete(actionId);
    await this.commitContextMenuChange({ contextualMenuActionOrder: order, contextualMenuActionAllowlist: order.filter(id => selected.has(id)) }, setting.settingEl);
   }));
  });
  for (const direction of [-1, 1]) setting.addExtraButton(button => {
   button.setIcon(direction < 0 ? 'arrow-up' : 'arrow-down');
   applyOperonTooltipToExtraButton(button, t('settings', direction < 0 ? 'moveUp' : 'moveDown'));
   button.extraSettingsEl.dataset.contextFocus = actionId + ':' + direction;
   button.setDisabled(this.contextMenuSaving || index + direction < 0 || index + direction >= order.length);
   button.onClick(settingsAsyncHandler('context menu reorder failed', async () => {
    if (index + direction < 0 || index + direction >= order.length) return;
    const next = [...order]; [next[index], next[index + direction]] = [next[index + direction], next[index]];
    await this.commitContextMenuChange({ contextualMenuActionOrder: next, contextualMenuActionAllowlist: next.filter(id => this.settings.contextualMenuActionAllowlist.includes(id)) }, setting.settingEl, true);
   }));
  });
 }

 private async commitContextMenuChange(patch: Partial<OperonSettings>, origin: HTMLElement, reorder = false): Promise<void> {
  if (this.contextMenuSaving) return;
  const doc = origin.ownerDocument;
  const page = origin.closest<HTMLElement>('.setting-page') ?? origin.parentElement!;
  const focus = (doc.activeElement as HTMLElement | null)?.dataset.contextFocus;
  const ancestors: HTMLElement[] = [];
  for (let el: HTMLElement | null = page; el; el = el.parentElement) ancestors.push(el);
  const scrolls = ancestors.map(el => ({ el, top: el.scrollTop, left: el.scrollLeft }));
  const innerScrolls = ['.setting-page-content', '.vertical-tab-content', '.operon-settings-contextual-menu-matrix-scroll'].map(selector => {
   const el = page.querySelector<HTMLElement>(selector);
   return { selector, top: el?.scrollTop ?? 0, left: el?.scrollLeft ?? 0 };
  });
  const groups = Array.from(page.querySelectorAll<HTMLElement>('.operon-context-settings-group'));
  const inert = groups.map(el => el.inert);
  this.contextMenuSaving = true;
  groups.forEach(el => { el.inert = true; el.setAttribute('aria-busy', 'true'); });
  try {
   await this.storage.updateSettings(patch);
   this.notifySettingsChanged();
  } finally {
   this.contextMenuSaving = false;
   groups.forEach((el, i) => { el.inert = inert[i]; el.removeAttribute('aria-busy'); });
   const restoreOriginalPage = origin.isConnected;
   for (const refresh of this.contextMenuRefreshers ?? []) refresh();
   if (reorder) this.updateNativeSettingsDefinitions();
   if (restoreOriginalPage) {
    const nextPage = Array.from(doc.querySelectorAll<HTMLElement>('.operon-context-action-target')).find(el => el.isConnected)?.closest<HTMLElement>('.setting-page') ?? page;

    nextPage.scrollTop = scrolls[0].top; nextPage.scrollLeft = scrolls[0].left;
    if (focus) Array.from(nextPage.querySelectorAll<HTMLElement>('[data-context-focus]')).find(el => el.dataset.contextFocus === focus)?.focus({ preventScroll: true });
    for (const {el, top, left} of scrolls) if (el.isConnected) { el.scrollTop = top; el.scrollLeft = left; }
    for (const {selector, top, left} of innerScrolls) { const el = nextPage.querySelector<HTMLElement>(selector); if (el) { el.scrollTop = top; el.scrollLeft = left; } }
   }
  }
 }

	private buildMobileTaskEditorSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const heading = t('settings', 'taskEditorMobileCoreTools');
		const entry = entries.find(candidate => candidate.id === 'ui.taskEditorMobileCoreTools');
		return [...this.compactSettingsSearchDefinitions([this.buildSettingsSearchSettingDefinition(entries, 'taskEditorUseMobileLayout')]), { type: 'group', heading, cls: 'operon-task-chip-settings-group operon-mobile-settings-group', items: [
			{ name: heading, desc: t('settings', 'taskEditorMobileCoreToolsDesc'), aliases: entry ? this.getSettingsSearchAliases(entry) : [], render: setting => {
				setting.settingEl.empty();
				setting.settingEl.addClass('operon-task-chip-description');
				setting.settingEl.createDiv({ cls: 'setting-item-description', text: t('settings', 'taskEditorMobileCoreToolsDesc') });
				const title = `${t('settings', 'tabMobile')} ${t('settings', 'mobileSubtabTaskEditor')}`;
				return attachDeclarativeSettingsPageTitleAction(setting.settingEl, title,
					['DOCS-101 Mobile General', 'DOCS-021 Task Editor'].map(target => this.buildNativeSettingsDocsAction(title, target).action));
			} },
			...this.getRenderableSurfaceItems(this.settings.taskEditorMobileCoreTools, 'editorMobile').map(row => ({
				name: this.getTaskEditorMobileCoreToolLabel(row.key), aliases: [row.key, this.getTaskEditorMobileCoreToolCanonicalLabel(row.key)],
				render: (setting: Setting) => {
					setting.settingEl.empty();
					setting.settingEl.removeClass('setting-item');
					setting.settingEl.addClass('operon-task-chip-setting');
					setting.settingEl.dataset.operonChipRow = `mobileTaskEditor:${row.key}`;
					this.renderTaskEditorMobileCoreToolSettingsSection(setting.settingEl, { key: row.key });
				},
			})),
		] }, this.buildMobilePropertySettingsGroup()];
	}

	private buildSettingsSearchSettingDefinition(
		entries: OperonSettingsSearchEntry[],
		key: OperonSettingSearchKey,
		extraEntries: OperonSettingsSearchEntry[] = [],
	): SettingDefinition | null {
		const entry = entries.find(candidate => candidate.key === key);
		return this.buildSettingsSearchSettingDefinitionFromEntry(entry, extraEntries);
	}

	private buildSettingsSearchSettingDefinitionFromEntry(
		entry: OperonSettingsSearchEntry | null | undefined,
		extraEntries: OperonSettingsSearchEntry[] = [],
	): SettingDefinition | null {
		if (!entry) return null;
		return {
			name: this.getSettingsSearchText(entry.name),
			desc: this.getSettingsSearchText(entry.desc),
			aliases: this.getSettingsSearchAliasesForEntries([entry, ...extraEntries]),
			control: this.buildSettingsSearchControl(entry),
		};
	}

	private buildSettingsSearchRenderDefinition(
		entry: OperonSettingsSearchEntry | undefined,
		render: (containerEl: HTMLElement) => void,
	): SettingDefinition | null {
		if (!entry) return null;
		return {
			name: this.getSettingsSearchText(entry.name),
			desc: this.getSettingsSearchText(entry.desc),
			aliases: this.getSettingsSearchAliases(entry),
			render: setting => {
				setting.settingEl.empty();
				setting.settingEl.addClass('operon-settings-search-bounded-render');
				render(setting.settingEl);
			},
		};
	}


	private compactSettingsSearchItems(items: Array<SettingDefinitionItem | null>): SettingDefinitionItem[] {
		return items.filter((item): item is SettingDefinitionItem => item !== null);
	}

	private compactSettingsSearchDefinitions(items: Array<SettingDefinition | null>): SettingDefinition[] {
		return items.filter((item): item is SettingDefinition => item !== null);
	}

	private buildLocationMapSettingsItems(entries: OperonSettingsSearchEntry[]): SettingDefinitionItem[] {
		const pickerTitle = t('settings', 'locationPickerMapSection');
		const entry = (key: OperonSettingSearchKey): SettingDefinition | null =>
			this.buildLocationMapSettingDefinition(entries, key);
		const lightMaps = entry('locationMapsAlwaysLightMode');
		if (lightMaps) {
			delete lightMaps.control;
			lightMaps.render = setting => {
				setting.addToggle(toggle => toggle.setValue(this.settings.locationMapsAlwaysLightMode)
					.onChange(value => this.setControlValue('locationMapsAlwaysLightMode', value)));
				const title = t('settings', 'subtabLocationMap');
				return attachDeclarativeSettingsPageTitleAction(setting.settingEl, title,
					this.buildNativeSettingsDocsAction(title, 'DOCS-068 Location picker').action);
			};
		}
		return [
			{
				type: 'group', cls: 'operon-location-map-settings-group',
				heading: t('settings', 'locationMapAppearanceSection'),
				items: this.compactSettingsSearchDefinitions([lightMaps]),
			},
			{
				type: 'group', cls: 'operon-location-map-settings-group',
				heading: t('settings', 'locationPlaceVisualPropertiesSection'),
				extraButtons: [this.buildDeclarativeSettingsDocsButton(t('settings', 'locationPlaceVisualPropertiesSection'),
					'DOCS-039 Key mappings', 'operon-native-settings-declarative-docs-action--inline-heading')],
				items: this.compactSettingsSearchDefinitions([
					entry('locationPlaceIconPropertyName'), entry('locationPlaceColorPropertyName'),
				]),
			},
			{
				type: 'group', cls: 'operon-location-map-settings-group',
				heading: pickerTitle,
				items: this.compactSettingsSearchDefinitions([
					entry('locationPickerMapDefaultCenter'), entry('locationPickerMapDefaultZoom'),
				]),
			},
			{
				type: 'group', cls: 'operon-location-map-settings-group',
				heading: t('settings', 'locationPreviewSection'),
				extraButtons: [this.buildDeclarativeSettingsDocsButton(t('settings', 'locationPreviewSection'),
					'DOCS-041 Task chips display and behavior', 'operon-native-settings-declarative-docs-action--inline-heading')],
				items: this.compactSettingsSearchDefinitions([
					entry('locationPreviewWidth'), entry('locationPreviewHeight'), entry('locationPreviewDefaultZoom'),
					entry('locationPreviewMinZoom'), entry('locationPreviewMaxZoom'),
				]),
			},
		];
	}

	private buildLocationMapSettingDefinition(
		entries: OperonSettingsSearchEntry[],
		key: OperonSettingSearchKey,
	): SettingDefinition | null {
		const entry = entries.find(candidate => candidate.key === key);
		if (!entry) return null;
		return {
			name: this.getSettingsSearchText(entry.name),
			desc: this.getSettingsSearchText(entry.desc),
			aliases: this.getSettingsSearchAliasesForEntries([entry]),
			control: this.buildLocationMapSettingControl(entry),
		};
	}

	private buildLocationMapSettingControl(entry: OperonSettingsSearchEntry): SettingControl {
		const control = this.buildSettingsSearchControl(entry);
		if (entry.control !== 'text') return control;
		const textControl = control as Extract<SettingControl, { type: 'text' }>;
		if (entry.key === 'locationPlaceIconPropertyName') {
			return { ...textControl, placeholder: 'Icon' };
		}
		if (entry.key === 'locationPlaceColorPropertyName') {
			return { ...textControl, placeholder: 'Color' };
		}
		if (entry.key === 'locationPickerMapDefaultCenter') {
			return { ...textControl, placeholder: t('location', 'coordinatePlaceholder') };
		}
		return control;
	}

	private buildReleaseNotesOverviewDefinition(): SettingDefinition {
		return {
			name: t('settings', 'releaseNotesCardTitle', { version: this.pluginVersion }),
			desc: t('settings', 'releaseNotesCardDesc'),
			searchable: false,
			render: setting => {
				setting.settingEl.addClass('operon-release-notes-overview-setting');
				setting
					.setName(t('settings', 'releaseNotesCardTitle', { version: this.pluginVersion }))
					.setDesc(t('settings', 'releaseNotesCardDesc'))
					.addButton(button => {
						button
							.setButtonText(t('settings', 'releaseNotesViewRecent'))
							.onClick(() => {
							scopeSettingsModal(new OperonReleaseNotesModal(this.app, getReleaseNotesForManualView(), {
								docsFolder: this.settings.operonDocsFolder,
							}), true).open();
							});
						this.decorateSettingsActionButtonIcon(button.buttonEl, 'sparkles');
					});
			},
		};
	}

	private buildSupportDevelopmentOverviewDefinition(): SettingDefinition {
		return {
			name: t('settings', 'supportDevelopmentCardTitle'),
			desc: t('settings', 'supportDevelopmentCardDesc'),
			searchable: false,
			render: setting => {
				setting.settingEl.addClass('operon-support-development-overview-setting');
				this.configureSupportDevelopmentSetting(setting);
			},
		};
	}

	private buildSettingsSearchTargetDefinition(entry: OperonSettingsSearchEntry): SettingDefinition {
		return {
			name: this.getSettingsSearchText(entry.name),
			desc: this.getSettingsSearchText(entry.desc),
			aliases: this.getSettingsSearchAliases(entry),
			render: (setting, group) => {
				const pageRoot = this.resolveSettingsSearchRenderRoot(setting, group);
				if (!pageRoot?.hasClass('operon-settings-native-page-root')) {
					this.hideSettingsSearchMissingTarget(setting.settingEl);
					return;
				}
				const targetEl = this.findSettingsSearchTarget(pageRoot, entry, setting.settingEl);
				this.replaceSettingsSearchTarget(setting.settingEl, targetEl);
			},
		};
	}

	private resolveSettingsSearchRenderRoot(setting: Setting, group: unknown): HTMLElement | null {
		if (typeof group === 'object' && group !== null) {
			for (const key of ['listEl', 'containerEl', 'contentEl'] as const) {
				const candidate = asHTMLElement(Reflect.get(group, key), setting.settingEl);
				if (candidate && candidate !== setting.settingEl) return candidate;
			}
		}
		return setting.settingEl.parentElement;
	}

	private findSettingsSearchTarget(pageRoot: HTMLElement, entry: OperonSettingsSearchEntry, searchEl: HTMLElement): HTMLElement | null {
		if (entry.id) {
			for (const candidate of Array.from(pageRoot.querySelectorAll<HTMLElement>('[data-operon-settings-search-id]'))) {
				if (candidate === searchEl || candidate.contains(searchEl)) continue;
				if (candidate.dataset.operonSettingsSearchId === entry.id) return candidate;
			}
		}

		if (entry.key) {
			for (const candidate of Array.from(pageRoot.querySelectorAll<HTMLElement>('[data-operon-settings-search-key]'))) {
				if (candidate === searchEl || candidate.contains(searchEl)) continue;
				if (candidate.dataset.operonSettingsSearchKey === entry.key) return candidate;
			}
		}

		const name = this.normalizeSettingsSearchTargetText(this.getSettingsSearchText(entry.name));
		if (!name) return null;
		for (const item of Array.from(pageRoot.querySelectorAll<HTMLElement>('.setting-item'))) {
			if (item === searchEl || item.contains(searchEl)) continue;
			const itemName = item.querySelector<HTMLElement>('.setting-item-name');
			if (itemName && this.normalizeSettingsSearchTargetText(itemName.textContent ?? '') === name) return item;
		}
		for (const section of Array.from(pageRoot.querySelectorAll<HTMLElement>('.operon-native-settings-section'))) {
			if (section === searchEl || section.contains(searchEl)) continue;
			const title = section.querySelector<HTMLElement>('.operon-native-settings-section-title');
			if (title && this.normalizeSettingsSearchTargetText(title.textContent ?? '') === name) return section;
		}
		return null;
	}

	private replaceSettingsSearchTarget(searchEl: HTMLElement, targetEl: HTMLElement | null): void {
		if (!targetEl || targetEl === searchEl) {
			this.hideSettingsSearchMissingTarget(searchEl);
			return;
		}

		searchEl.empty();
		for (const attrName of Array.from(searchEl.getAttributeNames())) {
			searchEl.removeAttribute(attrName);
		}
		for (const attr of Array.from(targetEl.attributes)) {
			searchEl.setAttribute(attr.name, attr.value);
		}
		while (targetEl.firstChild) {
			searchEl.appendChild(targetEl.firstChild);
		}
		targetEl.replaceWith(searchEl);
	}

	private hideSettingsSearchMissingTarget(searchEl: HTMLElement): void {
		searchEl.empty();
		searchEl.addClass('operon-settings-search-missing-target');
	}

	private normalizeSettingsSearchTargetText(text: string): string {
		return text.replace(/\s+/g, ' ').trim().toLowerCase();
	}

	private markSettingsSearchTarget(setting: Setting, key: string): Setting {
		setting.settingEl.dataset.operonSettingsSearchKey = key;
		return setting;
	}

	private markSettingsSearchSectionTarget(sectionBodyEl: HTMLElement, id: string): HTMLElement {
		const sectionEl = sectionBodyEl.closest<HTMLElement>('.operon-native-settings-section') ?? sectionBodyEl;
		sectionEl.dataset.operonSettingsSearchId = id;
		return sectionEl;
	}

	private buildSettingsSearchTabItems(
		entries: OperonSettingsSearchEntry[],
	): SettingDefinition[] {
		const definitions: SettingDefinition[] = [];
		for (const entry of entries) {
			if (entry.control === 'render' || !entry.key) {
				definitions.push(this.buildCustomSettingsSearchDefinition(entry));
			} else {
				definitions.push(this.buildNativeSettingsSearchDefinition(entry));
			}
		}

		return definitions;
	}

	private renderNativeSettingsPage(tabId: OperonSettingsTabId, containerEl: HTMLElement): void {
		if (this.activeNativeSettingsPage?.containerEl !== containerEl) {
			this.clearActiveNativeSettingsPage(containerEl);
		}

		this.activeNativeSettingsPage?.dispose?.();
		this.activeNativeSettingsPage = { tabId, containerEl };
		this.clearTaskEditorSectionCards(containerEl);
		containerEl.empty();
		setSettingsScope(containerEl, true);
		containerEl.addClass('operon-settings-tab-root');
		containerEl.addClass('operon-settings-native-page-root');
		const cleanup = this.renderSettingsTab(tabId, containerEl);
		if (cleanup) this.activeNativeSettingsPage.dispose = cleanup;
	}

	private renderNativeTaskChipsSettingsPage(pageId: TaskChipsSettingsPageId, containerEl: HTMLElement): void {
		if (this.activeNativeSettingsPage?.containerEl !== containerEl) {
			this.clearActiveNativeSettingsPage(containerEl);
		}

		this.activeNativeSettingsPage?.dispose?.();
		this.activeNativeSettingsPage = { tabId: 'interfaceTaskChips', containerEl, taskChipsPageId: pageId };
		containerEl.empty();
		setSettingsScope(containerEl, true);
		containerEl.addClass('operon-settings-tab-root');
		containerEl.addClass('operon-settings-native-page-root');
		this.renderTaskChipsSettingsPageContent(pageId, containerEl, { omitNativeTitle: true });
	}

	private hideNativeSettingsPage(containerEl: HTMLElement): void {
		this.clearNativeSettingsPage(containerEl);
	}

	private clearActiveNativeSettingsPage(exceptContainerEl?: HTMLElement): void {
		for (const [host, dispose] of this.propertyPoolSettings) {
			if (host !== exceptContainerEl) { dispose(); this.propertyPoolSettings.delete(host); }
		}
		const activePage = this.activeNativeSettingsPage;
		if (!activePage || activePage.containerEl === exceptContainerEl) return;
		this.clearNativeSettingsPage(activePage.containerEl);
	}

	private clearNativeSettingsPage(containerEl: HTMLElement): void {
		if (this.activeNativeSettingsPage?.containerEl === containerEl) {
			this.activeNativeSettingsPage.dispose?.();
		}
		this.clearTaskEditorSectionCards(containerEl);
		for (const [host, dispose] of this.tasksConversionSettings) if (containerEl.contains(host)) dispose();
		this.disposeReminderSoundPreview();
		closeFloatingPanelsForRoot(containerEl);
		containerEl.empty();
		setSettingsScope(containerEl, false);
		containerEl.removeClass('operon-settings-tab-root');
		containerEl.removeClass('operon-settings-native-page-root');
		if (this.activeNativeSettingsPage?.containerEl === containerEl) {
			this.activeNativeSettingsPage = null;
		}
	}

	private getSettingsSearchTabDescription(tabId: OperonSettingsTabId): string {
		if (!this.isSecondarySettingsTabId(tabId)) return '';
		if (tabId === 'coreBackupRestore') return settingsBackupT('settingsBackupPageDesc');
		const descriptionKey = SETTINGS_SEARCH_TAB_DESCRIPTION_KEYS[tabId];
		return descriptionKey ? this.getSettingsSearchText(descriptionKey) : '';
	}

	private getSettingsSearchTabPageName(tab: SettingsTabDefinition<OperonSettingsTabId>): string {
		if (tab.groupId === 'mobile') {
			return `${t('settings', 'tabMobile')} ${tab.label}`;
		}
		return tab.label;
	}

	private buildNativeSettingsSearchDefinition(entry: OperonSettingsSearchEntry): SettingDefinition {
		if (!entry.key) return this.buildCustomSettingsSearchDefinition(entry);
		return {
			name: this.getSettingsSearchText(entry.name),
			desc: this.getSettingsSearchText(entry.desc),
			aliases: this.getSettingsSearchAliases(entry),
			control: this.buildSettingsSearchControl(entry),
		};
	}

	private buildCustomSettingsSearchDefinition(entry: OperonSettingsSearchEntry): SettingDefinition {
		return {
			name: this.getSettingsSearchText(entry.name),
			desc: this.getSettingsSearchText(entry.desc),
			aliases: this.getSettingsSearchAliases(entry),
			render: setting => {
				this.renderSettingsSearchCustomEntry(entry, setting);
			},
		};
	}

	private buildSettingsSearchControl(entry: OperonSettingsSearchEntry): SettingControl {
		if (entry.id === 'automation.moveConfirmation') {
			return {
				type: 'dropdown', key: entry.id, options: automationConfirmationOptions(MOVE_CONFIRMATIONS),
				defaultValue: automationOptionKey(DEFAULT_MOVE_CONFIRMATION),
				disabled: this.settings.automationRules !== undefined && !isAutomationRulesSettings(this.settings.automationRules),
			};
		}
		const key = entry.key;
		if (!key) {
			return {
				type: 'text',
				key: entry.id,
				defaultValue: '',
				disabled: true,
			};
		}

		if (entry.control === 'toggle') {
			return {
				type: 'toggle',
				key,
				defaultValue: Boolean(this.getDefaultSettingsSearchValue(key)),
			};
		}
		if (entry.control === 'dropdown') {
			const options = this.getSettingsSearchDropdownOptions(key);
			const fallbackValue = this.getSettingsSearchDropdownValue(key, this.getDefaultSettingsSearchValue(key));
			return {
				type: 'dropdown',
				key,
				defaultValue: Object.prototype.hasOwnProperty.call(options, fallbackValue)
					? fallbackValue
					: Object.keys(options)[0] ?? '',
				options,
				...(key === 'automationRules' && this.settings.automationRules !== undefined && !isAutomationRulesSettings(this.settings.automationRules) ? { disabled: true } : {}),
			};
		}
		if (entry.control === 'folder') {
			return {
				type: 'folder',
				key,
				defaultValue: this.stringifySettingsSearchValue(this.getDefaultSettingsSearchValue(key)),
				placeholder: this.getSettingsSearchFolderPlaceholder(key),
				includeRoot: key !== 'operonDocsFolder',
				disabled: this.getPeriodicNoteSearchControlDisabled(key),
			};
		}
		if (entry.control === 'file') {
			return {
				type: 'file',
				key,
				defaultValue: this.stringifySettingsSearchValue(this.getDefaultSettingsSearchValue(key)),
				placeholder: this.getSettingsSearchFilePlaceholder(key),
				filter: this.getSettingsSearchFileFilter(key),
				disabled: this.getPeriodicNoteSearchControlDisabled(key),
			};
		}
		if (entry.control === 'number') {
			const constraint = getNumericConstraint(key);
			return {
				type: 'number',
				key,
				defaultValue: this.normalizeSettingsSearchNumberValue(key, this.getDefaultSettingsSearchValue(key)),
				min: constraint?.min,
				max: constraint?.max,
				step: 1,
			};
		}
		return {
			type: 'text',
			key,
			defaultValue: this.stringifySettingsSearchValue(this.getDefaultSettingsSearchValue(key)),
			disabled: this.getPeriodicNoteSearchControlDisabled(key),
		};
	}

	private getPeriodicNoteSearchControlDisabled(key: OperonSettingSearchKey): (() => boolean) | undefined {
		if (key === 'dailyNoteFormat' || key === 'dailyNoteTemplate' || key === 'dailyNoteFolder') {
			return () => !this.settings.manageDailyNotesWithOperon;
		}
		if (key === 'weeklyNoteFormat' || key === 'weeklyNoteTemplate' || key === 'weeklyNoteFolder') {
			return () => !this.settings.manageWeeklyNotesWithOperon;
		}
		return undefined;
	}

	private renderSettingsSearchCustomEntry(entry: OperonSettingsSearchEntry, setting: Setting): void {
		setting.setName(this.getSettingsSearchText(entry.name));
		setting.setDesc(this.getSettingsSearchText(entry.desc));

		if (mountDeveloperApiDeclarativeSettingsEntryV1(
			entry.id,
			setting.settingEl,
			host => this.renderDeveloperApiIntegrations(host),
		)) return;

		if (entry.key === 'language') {
			this.configureLanguageDropdownSetting(setting);
			return;
		}

		if (entry.id === 'settings.demoWorkspace') {
			setting.addButton(button => {
				button
					.setButtonText(t('settings', 'demoWorkspaceCreate'))
					.setCta()
					.onClick(settingsAsyncHandler('settings create demo workspace failed', async () => {
						await this.createBasicsWorkspace();
					}));
			});
			return;
		}

		if (entry.id === 'settings.operonDocs') {
			this.renderOperonDocsDownloadSetting(setting);
			return;
		}

		if (entry.id === 'ui.mobileGlobalTaskFabReset') {
			setting.addButton(button => {
				button
					.setButtonText(t('settings', 'mobileGlobalTaskFabResetPositionButton'))
					.onClick(settingsAsyncHandler('settings mobile quick-create position reset failed', async () => {
						this.settings.mobileGlobalTaskFabPosition = null;
						await this.saveSettings();
						this.refreshNativeSettingsDom();
					}));
			});
		}
	}

	private getSettingsSearchAliases(entry: OperonSettingsSearchEntry): string[] {
		return this.getSettingsSearchAliasesForEntries([entry]);
	}

	private getSettingsSearchAliasesForEntries(entries: OperonSettingsSearchEntry[]): string[] {
		const aliases = new Set<string>();
		for (const entry of entries) {
			for (const alias of entry.aliases ?? []) {
				aliases.add(alias.trim());
			}
		}
		return [...aliases].filter(alias => alias.trim().length > 0);
	}

	private getTaskIconClickActionDescription(): string {
		return `${t('settings', 'taskIconClickActionDesc')} ${t('settings', this.settings.taskIconClickAction === 'state' ? 'taskIconCycleStateDesc' : 'taskIconFollowPipelineDesc')}`;
	}

	private getSettingsSearchText(ref: OperonSettingsSearchTextKey): string {
		if (Platform.isDesktopApp && ref.namespace === 'settings') {
			const dock: Record<string, string> = {
				settingsPageTrackerDesc: t('settings', 'settingsPageTrackerDescDock'),
				duplicateAlertDelayDesc: t('settings', 'duplicateAlertDelayDescDock'),
				trackerShowStatusBarTimer: t('settings', 'trackerShowStatusDockTimer'),
				trackerShowStatusBarTimerDesc: t('settings', 'trackerShowStatusDockTimerDesc'),
				upcomingShowStatusBar: t('settings', 'upcomingShowStatusDock'),
				upcomingShowStatusBarDesc: t('settings', 'upcomingShowStatusDockDesc'),
				upcomingDaysDesc: t('settings', 'upcomingDockDaysDesc'),
			};
			if (dock[ref.key]) return dock[ref.key];
		}
		if (ref.namespace === 'settings' && ref.key === 'taskIconClickActionDesc') return this.getTaskIconClickActionDescription();
		return t(ref.namespace as Parameters<typeof t>[0], ref.key);
	}

	private stringifySettingsSearchValue(value: unknown): string {
		if (typeof value === 'string') return value;
		if (typeof value === 'number' || typeof value === 'boolean') return String(value);
		return '';
	}

	private findSettingsSearchEntryByKey(key: string): OperonSettingsSearchEntry | null {
		return OPERON_SETTINGS_SEARCH_REGISTRY.find(entry => entry.key === key) ?? null;
	}

	private isSettingsTabId(tabId: string): tabId is OperonSettingsTabId {
		return this.getPrimarySettingsTabs().some(tab => tab.id === tabId)
			|| this.getSecondarySettingsTabs().some(tab => tab.id === tabId);
	}

	private isSecondarySettingsTabId(tabId: string): tabId is OperonSettingsSecondaryTabId {
		return this.getSecondarySettingsTabs().some(tab => tab.id === tabId);
	}

	private getRawSettingsSearchValue(key: OperonSettingSearchKey): unknown {
		if (key === 'miniCalendarDailyClickAction' || key === 'miniCalendarWeeklyClickAction') return resolveMiniCalendarClickAction(this.settings, key);
		if (isCalendarMobileSourcePresetSettingKey(key) || key === 'calendarMobileDefaultSourcePresetId') {
			return this.settings[key as keyof OperonSettings]
				?? this.settings.calendarMobileDefaultSourcePresetId
				?? this.settings.calendarDefaultPresetId
				?? this.settings.calendarPresets[0]?.id
				?? '';
		}
		const settingsRecord = this.settings as unknown as Record<string, unknown>;
		const value = settingsRecord[key];
		return value ?? this.getDefaultSettingsSearchValue(key);
	}

	private getDefaultSettingsSearchValue(key: OperonSettingSearchKey): unknown {
		if (key === 'miniCalendarInfoBar' || key === 'statusDockVisible' || key === 'statusDockCreatorStartsTimer') return true;
		if (key === 'miniCalendarCompact' || key === 'statusDockShowSeconds' || key === 'statusDockShowTimerDial') return false;
		if (key === 'statusDockTimerDialSize') return DEFAULT_STATUS_DOCK_TIMER_DIAL_SIZE;
		if (key === 'miniCalendarViewMode') return 'continuous';
		if (key === 'statusDockClickAction' || key === 'miniCalendarDailyClickAction' || key === 'miniCalendarWeeklyClickAction') return 'source-and-editor';
		return (DEFAULT_SETTINGS as unknown as Record<string, unknown>)[key];
	}

	private writeSettingsSearchValue(key: OperonSettingSearchKey, value: unknown): void {
		if (isNumericSettingKey(key) && typeof value === 'number') {
			setNumericSetting(this.settings, key, value);
			return;
		}
		(this.settings as unknown as Record<string, unknown>)[key] = value;
	}

	private normalizeSettingsSearchControlValue(entry: OperonSettingsSearchEntry, value: unknown): unknown {
		if (!entry.key) return value;
		if (entry.control === 'toggle') {
			return value === true || value === 'true';
		}
		if (entry.control === 'number') {
			return this.normalizeSettingsSearchNumberValue(entry.key, value);
		}
		if (entry.control === 'dropdown') {
			return this.normalizeSettingsSearchDropdownValue(entry.key, value);
		}
		return this.normalizeSettingsSearchTextValue(entry.key, value);
	}

	private normalizeSettingsSearchTextValue(key: OperonSettingSearchKey, value: unknown): string {
		const text = this.stringifySettingsSearchValue(value);
		if (SETTINGS_SEARCH_FOLDER_KEYS.has(key)) {
			return normalizeSettingsFolderPath(text);
		}
		if (key === 'inlineTaskSpecificFileHeading') return normalizeSpecificFileHeading(text);
		if (key === 'inlineTaskHeading') {
			return normalizeInlineTaskHeadingKeyword(text);
		}
		if (key === 'inlineTaskParentFileHeadingKeyword') {
			return normalizeInlineTaskParentFileHeadingKeyword(text);
		}
		if (key === 'reminderSoundFilePath') {
			return text.trim();
		}
		return text;
	}

	private normalizeSettingsSearchNumberValue(key: OperonSettingSearchKey, value: unknown): number {
		if (SETTINGS_SEARCH_OPTION_NUMBER_KEYS.has(key)) {
			return this.normalizeSettingsSearchNumberOption(key, value);
		}

		const fallback = this.getDefaultSettingsSearchValue(key);
		const fallbackNumber = typeof fallback === 'number' && Number.isFinite(fallback) ? fallback : 0;
		const parsed = typeof value === 'number'
			? value
			: Number.parseFloat(this.stringifySettingsSearchValue(value));
		const finite = Number.isFinite(parsed) ? parsed : fallbackNumber;
		const constraint = getNumericConstraint(key);
		if (!constraint) return Math.round(finite);
		const max = typeof constraint.max === 'number' ? constraint.max : finite;
		return Math.round(Math.min(Math.max(finite, constraint.min), max));
	}

	private normalizeSettingsSearchNumberOption(key: OperonSettingSearchKey, value: unknown): number {
		if (key === 'upcomingDays') {
			const days = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
			return Number.isInteger(days) && days >= 1 && days <= 7 ? days : DEFAULT_SETTINGS.upcomingDays;
		}
		const parsed = typeof value === 'number'
			? value
			: Number.parseInt(this.stringifySettingsSearchValue(value), 10);
		const allowed = this.getSettingsSearchNumberOptions(key);
		const fallback = this.getDefaultSettingsSearchValue(key);
		return allowed.includes(parsed)
			? parsed
			: typeof fallback === 'number'
				? fallback
				: allowed[0] ?? 0;
	}

	private getSettingsSearchNumberOptions(key: OperonSettingSearchKey): number[] {
		if (key === 'duplicateAlertDelaySeconds') return [...DUPLICATE_ALERT_DELAY_SECONDS_OPTIONS];
		if (key === 'upcomingDays') return [1, 2, 3, 4, 5, 6, 7];
		if (key === 'taskFinderRecentModifiedDays') return [1, 2, 3, 4, 5, 6, 7];
		if (key === 'workspaceTweaksBackgroundDimming') return [...BACKGROUND_DIMMING_OPTIONS];
		if (key === 'taskFinderVisibleResultCount') return [3, 4, 5, 6, 7, 8, 9];
		if (key === 'pinnedDockGridCols') return [2, 3, 4, 5];
		if (key === 'flowTimePauseMinutes') return [...FLOW_TIME_PAUSE_MINUTE_OPTIONS];
		if (key === 'flowTimeDefaultSessionMinutes') return [...FLOW_TIME_DEFAULT_SESSION_MINUTE_OPTIONS];
		if (key === 'reminderCatchUpWindowMinutes') return [...REMINDER_CATCH_UP_WINDOW_MINUTE_OPTIONS];
		if (key === 'reminderNoticeDurationSeconds') return [15, 30, 45, 60];
		if (key === 'calendarMobileSlotMinutes') return [...CALENDAR_MOBILE_SLOT_MINUTES_OPTIONS];
		if (key === 'calendarMobileAgendaPastDays') return [...CALENDAR_MOBILE_AGENDA_PAST_DAYS_OPTIONS];
		if (key === 'calendarMobileAgendaFutureDays') return [...CALENDAR_MOBILE_AGENDA_FUTURE_DAYS_OPTIONS];
		if (key === 'tableEmbedVisibleRows') return [...TABLE_EMBED_VISIBLE_ROW_OPTIONS];
		if (key === 'tableEmbedDefaultWidthPercent') return [...TABLE_EMBED_DEFAULT_WIDTH_PERCENT_OPTIONS];
		if (key === 'tableGanttDefaultSplitPercent') return [...TABLE_GANTT_SPLIT_OPTIONS];
		if (key === 'dynamicFileTaskFilterSubtaskAutoExpandLimit' || key === 'dynamicSubtasksFilterSubtaskAutoExpandLimit' || key === 'filterSubtaskAutoExpandLimit') {
			return [...DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS];
		}
		return [];
	}

	private isCalendarSidebarDefaultStateSettingKey(key: OperonSettingSearchKey): key is CalendarSidebarDefaultStateKey {
		return key === 'calendarSidebarCalendarsDefaultExpanded'
			|| key === 'calendarSidebarTaskPoolDefaultExpanded';
	}

	private normalizeSettingsSearchDropdownValue(key: OperonSettingSearchKey, value: unknown): unknown {
		if (key === 'miniCalendarViewMode') return value === 'month' ? 'month' : 'continuous';
		if (key === 'fileTaskFilenameRule') return normalizeFilenameRule({ preset: value });
		if (key === 'taskFinderFileResultBehavior' || key === 'taskFinderInlineResultBehavior') return normalizeTaskFinderResultBehavior(value, DEFAULT_SETTINGS[key]);
		if (key === 'miniCalendarDailyClickAction' || key === 'miniCalendarWeeklyClickAction') return normalizeMiniCalendarClickAction(value) ?? 'source-and-editor';
		if (key === 'statusDockClickAction') return normalizeTaskFinderResultBehavior(value, 'source-and-editor');
  if (key === 'taskEditorPosition') return value === 'left' ? 'left' : 'right';
		if (key === 'calendarAutoScrollPastRatio' || key === 'calendarTimeGridScale') {
			const options: readonly number[] = key === 'calendarAutoScrollPastRatio'
				? CALENDAR_AUTO_SCROLL_POSITION_OPTIONS : CALENDAR_TIME_GRID_SCALE_OPTIONS;
			const parsed = Number.parseFloat(this.stringifySettingsSearchValue(value));
			return options.includes(parsed) ? parsed : DEFAULT_SETTINGS[key];
		}
		if (key === 'tableGanttDefaultUnitWidthMultiplier') {
			const parsed = Number.parseFloat(this.stringifySettingsSearchValue(value));
			return GANTT_UNIT_WIDTH_MULTIPLIERS.includes(parsed as typeof this.settings.tableGanttDefaultUnitWidthMultiplier)
				? parsed
				: DEFAULT_SETTINGS.tableGanttDefaultUnitWidthMultiplier;
		}
		if (SETTINGS_SEARCH_OPTION_NUMBER_KEYS.has(key)) {
			return this.normalizeSettingsSearchNumberOption(key, value);
		}

		const text = this.stringifySettingsSearchValue(value);
		if (this.isCalendarSidebarDefaultStateSettingKey(key)) {
			return text !== 'collapsed';
		}
		if (key === 'language') {
			return isSupportedLanguage(text) ? text : DEFAULT_SETTINGS.language;
		}
		if (key === 'timeFormat') {
			return text === '12h' ? '12h' : '24h';
		}
		if (key === 'dateDisplayFormat') {
			return normalizeDateDisplayFormat(text);
		}
		if (key === 'inlineTaskSaveMode') {
			return text === 'weekly-notes' || text === 'active-file' || text === 'specific-file' || text === 'ask-every-time' ? text : 'daily-notes';
		}
		if (key === 'inlineToFileTaskSourceDisposition') {
			return text === 'remove-inline-task' ? 'remove-inline-task' : 'keep-link';
		}
		if (key === 'fileTaskDisplayTitleChangeMode') {
			return text === 'ask' || text === 'auto' ? text : 'keep';
		}
		if (key === 'inlineTaskParentInlineTargetMode') {
			return text === 'default' ? 'default' : 'below-parent';
		}
		if (key === 'inlineTaskParentFileTargetMode') {
			return text === 'default' ? 'default' : 'inside-parent-file';
		}
		if (key === 'fileTaskParentInlineTargetMode' || key === 'fileTaskParentFileTargetMode') {
			return text === 'default' ? 'default' : 'same-folder';
		}
		if (key === 'childTaskInheritanceStatusPipelineSource') {
			return normalizeChildTaskInheritanceStatusPipelineSource(text);
		}
		if (key === 'newOccurrencePosition') {
			return text === 'above' ? 'above' : 'below';
		}
		if (key === 'fileRepeatDestination') {
			return text === 'custom-folder' ? 'custom-folder' : 'same-folder';
		}
  if (key === 'fileTaskAfterCreate' || key === 'inlineTaskAfterCreate') return normalizeTaskAfterCreateAction(value);
		if (key === 'taskCreatorDefaultFileTemplateId' || key === 'defaultInlineTaskTemplateId') {
			return text || null;
		}
		if (key === 'dynamicFileTaskFilterPlacement') {
			return text === 'body-bottom' ? text : 'body-top';
		}
		if (key === 'trackerTaskDescriptionClickAction') {
			return text === 'jumpToSource' ? 'jumpToSource' : 'openTaskEditor';
		}
		if (key === 'pinnedTasksDesktopSurface') {
			return text === 'sidebar' ? 'sidebar' : 'floating';
		}
		if (key === 'pinnedTaskSortMode') {
			return text === 'lastModified' || text === 'manual' ? text : 'priority';
		}
		if (key === 'fallbackTaskIconSource') {
			return normalizeFallbackTaskIconSource(text);
		}
		if (key === 'taskStatusIconColorSource') {
			return normalizeTaskStatusIconColorSource(text);
		}
		if (key === 'workspaceTweaksPropertiesScope') {
			return text === 'all-notes' ? 'all-notes' : 'operon-file-tasks';
		}
		if (key === 'taskIconClickAction') return text === 'state' ? 'state' : 'pipeline';
		if (key === 'upcomingStatusBarExpiryAction') return text === 'next' ? 'next' : 'keep';
		if (key === 'upcomingStatusBarClickAction') return text === 'open-editor' || text === 'open-task' ? text : 'start-timer';
		if (key === 'upcomingCountdownDisplay') return text === 'minutes' ? text : 'seconds';
		if (key === 'upcomingDailyGroupOrder') return text === 'all-day-first' ? 'all-day-first' : 'timed-first';
		if (key === 'pinnedDockColorSource' || key === 'upcomingTaskColorSource') {
			return normalizeTaskColorSource(text, PINNED_DOCK_TASK_COLOR_SOURCES, DEFAULT_SETTINGS.pinnedDockColorSource);
		}
		if (key === 'pinnedDockLayout') {
			return text === 'vertical' || text === 'grid' ? text : 'horizontal';
		}
		if (key === 'pinnedTasksSidebarSide' || key === 'upcomingSidebarSide') {
			return text === 'right' ? 'right' : 'left';
		}
		if (key === 'calendarDefaultPresetId') {
			return this.settings.calendarPresets.some(preset => preset.id === text)
				? text
				: this.settings.calendarPresets[0]?.id ?? null;
		}
		if (isCalendarMobileSourcePresetSettingKey(key) || key === 'calendarMobileDefaultSourcePresetId') {
			return this.settings.calendarPresets.some(preset => preset.id === text)
				? text
				: this.settings.calendarDefaultPresetId ?? this.settings.calendarPresets[0]?.id ?? null;
		}
		if (key === 'calendarWeekStart') {
			return normalizeWeekStart(text);
		}
		if (key === 'calendarInitialScrollMode') {
			return text === 'fixedHour' ? 'fixedHour' : 'autoNow';
		}
		if (key === 'calendarDayTitleAction') {
			return text === 'nothing' ? 'nothing' : 'create-open-daily-note';
		}
		if (key === 'calendarMobileDefaultView') {
			return text === 'day' || text === 'twoDay' || text === 'threeDay' ? text : 'agenda';
		}
		if (key === 'calendarMobileColorSource') {
			return normalizeTaskColorSource(text, CALENDAR_TASK_COLOR_SOURCES, DEFAULT_SETTINGS.calendarMobileColorSource);
		}
		if (key === 'calendarMobileAllDayVisibleTaskLimit') {
			if (text === 'all') return 'all';
			const parsed = Number.parseInt(text, 10);
			return CALENDAR_MOBILE_ALL_DAY_VISIBLE_TASK_LIMIT_OPTIONS.includes(parsed as CalendarMobileAllDayVisibleTaskLimit)
				? parsed
				: DEFAULT_SETTINGS.calendarMobileAllDayVisibleTaskLimit;
		}
		if (key === 'kanbanDefaultPresetId') {
			return this.settings.kanbanPresets.some(preset => preset.id === text)
				? text
				: this.settings.kanbanPresets[0]?.id ?? null;
		}
		if (key === 'tableDefaultPresetId') {
			const tablePresets = this.getAvailableTablePresets();
			return tablePresets.some(preset => preset.id === text)
				? text
				: tablePresets[0]?.id ?? null;
		}
		if (key === 'tableEmbedVisibleRows') {
			return normalizeTableEmbedVisibleRows(text, DEFAULT_SETTINGS.tableEmbedVisibleRows);
		}
		if (key === 'tableEmbedDefaultWidthPercent') {
			return normalizeTableEmbedDefaultWidthPercent(text, DEFAULT_SETTINGS.tableEmbedDefaultWidthPercent);
		}
		if (key === 'tableGanttDefaultScale') return GANTT_SCALES.includes(text as typeof this.settings.tableGanttDefaultScale) ? text : DEFAULT_SETTINGS.tableGanttDefaultScale;
		if (key === 'tableGanttBarClickAction' || key === 'tableGanttBarRightClickAction') {
			return ['none', 'openTaskEditor', 'goToSource', 'contextMenu'].includes(text)
				? text
				: DEFAULT_SETTINGS[key];
		}
		if (key === 'tableGanttOneDayClickBehavior') return text === 'dateRange' ? 'dateRange' : 'scheduled';
		return text;
	}

	private getSettingsSearchDropdownValue(key: OperonSettingSearchKey, value: unknown): string {
		if (key === 'automationRules') return automationOptionKey(isAutomationRulesSettings(value) ? value.confirmation : 'always');
		if (key === 'workspaceTweaksCoreQuickSwitcherOpenBehavior') return resolveCoreQuickSwitcherOpenBehavior(value);
		if (key === 'statusDockTimerDialSize') return `${normalizeStatusDockTimerDialSize(value) ?? DEFAULT_STATUS_DOCK_TIMER_DIAL_SIZE}x`;
		if (key === 'fileTaskFilenameRule') return normalizeFilenameRule(value).preset;
		if (this.isCalendarSidebarDefaultStateSettingKey(key)) {
			return value === false ? 'collapsed' : 'expanded';
		}
		if (isCalendarMobileSourcePresetSettingKey(key) || key === 'calendarMobileDefaultSourcePresetId') {
			return this.stringifySettingsSearchValue(value ?? this.settings.calendarDefaultPresetId ?? this.settings.calendarPresets[0]?.id ?? '');
		}
		if (key === 'defaultInlineTaskTemplateId') return this.settings.defaultInlineTaskTemplateId ?? '';
		if (key === 'taskCreatorDefaultFileTemplateId') {
			return this.getEffectiveDefaultFileTaskTemplateId();
		}
		if (key === 'language') {
			const language = this.stringifySettingsSearchValue(value);
			return isSupportedLanguage(language) ? language : DEFAULT_SETTINGS.language;
		}
		if (value == null) return '';
		return this.stringifySettingsSearchValue(value);
	}

	private getSettingsSearchFolderPlaceholder(key: OperonSettingSearchKey): string {
		if (key === 'operonDocsFolder') return t('settings', 'operonDocsFolderPlaceholder');
		if (key === 'fileTasksFolder') return t('settings', 'fileTasksFolderPlaceholder');
		if (key === 'fileTaskTemplateFolder') return t('settings', 'fileTaskTemplateFolderPlaceholder');
	if (key === 'fileTaskArchiveFolder') return t('settings', 'fileTaskArchiveFolderPlaceholder');
	if (key === 'fileRepeatCustomFolder') return t('settings', 'fileRepeatCustomFolderPlaceholder');
	if (key === 'tableDefaultFolder') return t('settings', 'tableDefaultFolderPlaceholder');
	if (key === 'dailyNoteFolder') return t('settings', 'dailyNoteFolderPlaceholder');
	if (key === 'weeklyNoteFolder') return t('settings', 'weeklyNoteFolderPlaceholder');
		return '';
	}

	private getSettingsSearchFilePlaceholder(key: OperonSettingSearchKey): string {
		if (key === 'reminderSoundFilePath') return t('settings', 'reminderSoundPlaceholder');
		if (key === 'dailyNoteTemplate') return t('settings', 'dailyNoteTemplatePlaceholder');
		if (key === 'weeklyNoteTemplate') return t('settings', 'weeklyNoteTemplatePlaceholder');
		return t('settings', 'inlineTaskTargetFilePlaceholder');
	}

	private getSettingsSearchFileFilter(key: OperonSettingSearchKey): (file: TFile) => boolean {
		if (key === 'reminderSoundFilePath') return isSupportedReminderSoundFile;
		return file => file.extension === 'md';
	}


	async setStatusDockVisibility(visible?: boolean): Promise<void> {
		try {
			await this.storage.saveStatusDockVisibility(visible);
			this.refreshStatusDock?.();
		} catch (error) {
			console.error('Operon: status dock visibility save failed', error);
			new Notice(t('settings', 'statusDockVisibilitySaveFailed'));
		} finally {
			const current = this.settings.statusDockVisible !== false;
			for (const toggle of this.statusDockVisibilityToggles) {
				if (toggle.toggleEl.isConnected) toggle.setValue(current);
				else this.statusDockVisibilityToggles.delete(toggle);
			}
		}
	}

	private buildStatusDockVisibilityDefinition(): SettingDefinition {
		return {
			name: t('settings', 'statusDockVisible'),
			desc: t('settings', 'statusDockVisibleDesc'),
			aliases: ['Status Dock', 'Show dock', 'Hide dock'],
			render: setting => {
				const cleanupToggle = this.renderStatusDockVisibilityToggle(setting);
				const title = t('settings', 'statusDockSection');
				const cleanupDocs = attachDeclarativeSettingsPageTitleAction(setting.settingEl, title,
					this.buildNativeSettingsDocsAction(title, 'DOCS-152 Status Dock').action);
				return () => { cleanupToggle(); cleanupDocs?.(); };
			},
		};
	}

	private renderStatusDockVisibilityToggle(setting: Setting): () => void {
		let mounted: ToggleComponent | undefined;
		setting.addToggle(toggle => {
			mounted = toggle;
			this.statusDockVisibilityToggles.add(toggle);
			toggle.setValue(this.getControlValue('statusDockVisible') === true)
				.onChange(value => this.setControlValue('statusDockVisible', value));
		});
		return () => { if (mounted) this.statusDockVisibilityToggles.delete(mounted); };
	}

private statusDockSectionLabel(id: StatusDockSectionId): string {
  if (id === 'creator') return t('taskEditor', 'dockTaskCreatorTitle');
  return t('settings', 'statusDockSection_' + id);
 }

 private async saveStatusDockSections(change: (current: StatusDockSection[]) => StatusDockSection[]): Promise<void> {
  try {
   await this.storage.saveStatusDockSections(change);
   this.notifySettingsChanged();
   this.applyPendingSettingsChange();
  } catch (error) {
   new Notice(t('settings', 'statusDockSectionsSaveFailed'));
   throw error;
  } finally { this.updateNativeSettingsDefinitions(); }
 }

 private buildStatusDockSectionsDefinition(): SettingDefinition {
  return {
   aliases: ['Status Dock', 'Overdue', 'Happens Today', 'Time Tracker', 'Task Creator', 'Ongoing Tasks', 'Upcoming Tasks', 'Pinned Tasks', 'Modified Tasks', 'Session History'],
   name: t('settings', 'statusDockSections'),
   desc: t('settings', 'statusDockSectionsDesc'),
   render: (setting, group) => {
    setting.settingEl.empty();
    setting.settingEl.removeClass('setting-item');
    this.renderStatusDockSectionRows(setting.settingEl);
    const list = group.listEl;
    if (!list.parentElement?.classList.contains('operon-status-dock-sections-settings')) return;
    const description = list.win.createEl('p', {
     cls: 'setting-item-description operon-status-dock-sections-description',
     text: t('settings', 'statusDockSectionsDesc'),
    });
    list.before(description);
    return () => description.remove();
   },
  };
 }

 private renderStatusDockSectionRows(container: HTMLElement): void {
  const refresh = (): void => {
   container.empty();
   const sections = normalizeStatusDockSections(this.settings.statusDockSections)
    .filter(section => STATUS_DOCK_AVAILABLE_SECTION_IDS.includes(section.id));
   for (const [index, section] of sections.entries()) {
    const row = new Setting(container).setName(this.statusDockSectionLabel(section.id));
    row.addToggle(toggle => {
     toggle.setValue(section.enabled).onChange(async enabled => {
      try { await this.saveStatusDockSections(current => current.map(item => item.id === section.id ? { ...item, enabled } : item)); }
      catch { /* The persisted value is restored by refresh below. */ }
      finally { refresh(); }
     });
    });
    for (const delta of [-1, 1]) row.addExtraButton(button => {
     const disabled = index + delta < 0 || index + delta >= sections.length;
     button.setIcon(delta < 0 ? 'arrow-up' : 'arrow-down')
      .setTooltip(t('settings', delta < 0 ? 'taskCardMoveUp' : 'taskCardMoveDown')).setDisabled(disabled)
      .onClick(() => {
       if (disabled) return;
       void this.saveStatusDockSections(current => {
        const visible = current.filter(item => STATUS_DOCK_AVAILABLE_SECTION_IDS.includes(item.id));
        const from = visible.findIndex(item => item.id === section.id);
        const other = visible[from + delta];
        if (!other) return current;
        const a = current.findIndex(item => item.id === section.id), b = current.findIndex(item => item.id === other.id);
        [current[a], current[b]] = [current[b], current[a]];
        return current;
       }).catch(() => undefined).finally(refresh);
      });
    });
   }
  };
  refresh();
  this.markSettingsSearchSectionTarget(container, 'ui.statusDockSections');
 }

	private readonly taskEditorSectionHosts = new Map<HTMLElement, () => void>();

	private async saveTaskEditorSections(change: (current: TaskEditorSection[], mappings: readonly KeyMapping[]) => TaskEditorSection[]): Promise<void> {
		try {
			await this.storage.saveTaskEditorSections(change);
		} catch (error) {
			new Notice(t('settings', 'taskEditorSectionsSaveFailed'));
			throw error;
		}
	}

	private openPropertyIconPicker(
		anchor: HTMLButtonElement, ref: TaskEditorPropertyRef, label: string, fallback: string, onClose?: () => void,
	): (() => void) | null {
		return openPropertyIconPicker(this.app, {
			anchor, field: ref, label, fallback, onClose,
			settings: () => this.settings,
			save: (edit, icon) => this.storage.savePropertyIcon(edit, icon),
			onCommitted: () => this.onSettingsChanged('property-icons'),
		});
	}

	private renderTaskEditorSectionCards(container: HTMLElement): () => void {
		this.taskEditorSectionHosts.get(container)?.();
		const dispose = renderTaskEditorSectionsSettings(container, {
			app: this.app,
			settings: () => this.settings,
			change: change => this.saveTaskEditorSections((sections, mappings) => changeTaskEditorLayout(sections, mappings, change)),
			openIconPicker: (anchor, field, label, icon, onClose) => this.openPropertyIconPicker(anchor, field, label, icon, onClose),
			confirmRemove: name => this.promptSettingsConfirmation({
				title: t('settings', 'taskEditorRemoveSection'),
				message: t('settings', 'taskEditorRemoveSectionConfirm', { name, additional: editorSectionLabel(this.settings.taskEditorSections, 'additional') }),
				confirmText: t('buttons', 'remove'),
				cancelText: t('buttons', 'cancel'),
				danger: true,
				initialFocus: 'cancel',
			}),
		});
		const cleanup = (): void => {
			dispose();
			if (this.taskEditorSectionHosts.get(container) === cleanup) this.taskEditorSectionHosts.delete(container);
		};
		this.taskEditorSectionHosts.set(container, cleanup);
		return cleanup;
	}

	private clearTaskEditorSectionCards(container?: HTMLElement): void {
		for (const [root, dispose] of this.taskEditorSectionHosts) {
			if (!container || container.contains(root)) dispose();
		}
	}

 private taskCardSaveQueue: Promise<void> = Promise.resolve();
 private saveTaskCardSetting(key: keyof TaskCardSettings, value: unknown): Promise<void> {
  const run = this.taskCardSaveQueue.then(async () => {
   const raw = { ...this.settings, [key]: (key === 'taskCardWidth' || key === 'canvasTaskCardWidth' || key === 'excalidrawTaskCardWidth' || key === 'canvasTaskPoolWidth' || key === 'canvasTaskPoolRows' || key === 'canvasPropertyPoolWidth' || key === 'canvasPropertyPoolRows') ? Number(value) : value };
   if (raw.taskCardAlign === 'center' && raw.taskCardWrap === true) throw new Error(t('errors', 'taskCard_centerWrap'));
   if ((key === 'taskCardWidth' || key === 'canvasTaskCardWidth' || key === 'excalidrawTaskCardWidth') && !TASK_CARD_WIDTHS.includes(Number(raw[key]))) throw new Error(t('errors', 'taskCard_width'));
   const normalized = normalizeTaskCardSettings(raw);
   if (JSON.stringify(this.settings[key]) === JSON.stringify(normalized[key])) return;
   await this.storage.updateSettings({ [key]: normalized[key] });
   this.notifySettingsChanged();
   this.applyPendingSettingsChange();
  }).catch((error: unknown) => {
   this.notifySettingsChanged();
   this.applyPendingSettingsChange();
   new Notice(t('settings', 'taskCardSaveFailed') + (error instanceof Error ? ': ' + error.message : ''));
   throw error;
  }).finally(() => this.updateNativeSettingsDefinitions());
  this.taskCardSaveQueue = run.catch(() => undefined);
  return run;
 }
 private taskCardDropdownOptions(key: keyof TaskCardSettings): Record<string, string> {
  if (key === 'taskCardWidth' || key === 'canvasTaskCardWidth' || key === 'excalidrawTaskCardWidth') return Object.fromEntries(TASK_CARD_WIDTHS.map(value => [String(value), `${value} px`]));
  if (key === 'canvasTaskPoolWidth' || key === 'canvasPropertyPoolWidth') return Object.fromEntries(CANVAS_POOL_WIDTHS.map(value => [String(value), `${value} px`]));
  if (key === 'canvasTaskPoolRows' || key === 'canvasPropertyPoolRows') return Object.fromEntries(CANVAS_POOL_ROWS.map(value => [String(value), String(value)]));
  const choices: Partial<Record<keyof TaskCardSettings, Record<string, string>>> = {
   taskCardAlign: { left: 'taskCardLeft', center: 'taskCardCenter', right: 'taskCardRight' },
   taskCardColorSource: { noColor: 'taskColorSource_noColor', taskColor: 'taskColorSource_taskColor', statusColor: 'taskColorSource_statusColor', priorityColor: 'taskColorSource_priorityColor' },
   taskCardImageSource: { none: 'kanbanCardImageSource_none', taskImage: 'kanbanCardImageSource_taskImage', taskGalleryFirst: 'kanbanCardImageSource_taskGalleryFirst', taskGalleryLast: 'kanbanCardImageSource_taskGalleryLast' },
   taskCardImageRatio: { original: 'taskCardOriginal', landscape: 'taskCardLandscape', square: 'taskCardSquare', portrait: 'taskCardPortrait' },
  };
  return Object.fromEntries(Object.entries(choices[key] ?? {}).map(([value, label]) => [value, t('settings', label)]));
 }
 private configureTaskCardOrderRow(setting: Setting, section: TaskCardSettings['taskCardItemOrder'][number]): void {
 const visibilityKey = ({ taskProgress: 'taskCardShowTaskProgress', chips: 'taskCardShowChips', checkboxProgress: 'taskCardShowCheckboxProgress' } as const)[section as 'taskProgress' | 'chips' | 'checkboxProgress'];
 if (visibilityKey) setting.addToggle(toggle => toggle.setValue(this.settings[visibilityKey]).onChange(value => this.saveTaskCardSetting(visibilityKey, value)));
  const index = this.settings.taskCardItemOrder.indexOf(section);
  setting.setName(t('settings', ({ image: 'taskCardImageSection', header: 'taskCardHeaderSection', taskProgress: 'taskCardTaskProgress', chips: 'taskCardChips', checkboxProgress: 'taskCardCheckboxProgress' })[section]));
  for (const delta of [-1, 1]) setting.addExtraButton(button => button.setIcon(delta < 0 ? 'arrow-up' : 'arrow-down')
   .setTooltip(t('settings', delta < 0 ? 'taskCardMoveUp' : 'taskCardMoveDown'))
   .setDisabled(index + delta < 0 || index + delta >= this.settings.taskCardItemOrder.length)
   .onClick(async () => {
    const order = [...this.settings.taskCardItemOrder];
    const currentIndex = order.indexOf(section);
    const targetIndex = currentIndex + delta;
    if (currentIndex < 0 || targetIndex < 0 || targetIndex >= order.length) return;
    [order[currentIndex], order[targetIndex]] = [order[targetIndex], order[currentIndex]];
    try { await this.setControlValue('taskCardItemOrder', order); } catch { /* Shared setter reports failure. */ }
   }));
 }
 private configureTaskCardSetting(setting: Setting, key: keyof TaskCardSettings): void {
  setting.setName(t('settings', key)).setDesc(t('settings', key + 'Desc'));
  const save = async (value: unknown): Promise<void> => {
   try { await this.setControlValue(key, value); } catch { /* The shared setter displays the failure. */ }
   setting.controlEl.empty(); this.configureTaskCardSetting(setting, key);
  };
  if (key === 'taskCardShowTaskProgress' || key === 'taskCardShowChips' || key === 'taskCardShowCheckboxProgress') setting.addToggle(toggle => toggle.setValue(this.settings[key]).onChange(save));
  else if (key === 'taskCardWrap') setting.addToggle(toggle => toggle.setValue(this.settings.taskCardWrap).setDisabled(this.settings.taskCardAlign === 'center').onChange(save));
  else setting.addDropdown(dropdown => dropdown.addOptions(this.taskCardDropdownOptions(key)).setValue(String(this.settings[key])).onChange(save));
 }

	private getSettingsSearchDropdownOptions(key: OperonSettingSearchKey): Record<string, string> {
		if (key === 'automationRules') return automationConfirmationOptions();
		if (key === 'workspaceTweaksCoreQuickSwitcherOpenBehavior') return {
			default: t('settings', 'workspaceTweaksQuickSwitcherDefault'),
			source: t('settings', 'taskFinderResultSourceOnly'),
			'source-and-editor': t('settings', 'workspaceTweaksQuickSwitcherSourceAndEditor'),
			editor: t('settings', 'workspaceTweaksQuickSwitcherEditorOnly'),
		};
		if (key === 'fileTaskFilenameRule') return {
			same: t('settings', 'fileTaskFilenameRuleSame'),
			kebab: t('settings', 'fileTaskFilenameRuleKebab'),
			snake: t('settings', 'fileTaskFilenameRuleSnake'),
		};
		if (key === 'fileTaskDisplayTitleChangeMode') return {
			keep: t('settings', 'fileTaskDisplayTitleChangeModeKeep'),
			ask: t('settings', 'fileTaskDisplayTitleChangeModeAsk'),
			auto: t('settings', 'fileTaskDisplayTitleChangeModeAuto'),
		};
  if (key === 'taskEditorPosition') return { right: t('settings', 'taskEditorPositionRight'), left: t('settings', 'taskEditorPositionLeft') };
  if (key === 'workspaceTweaksBackgroundDimming') return Object.fromEntries(BACKGROUND_DIMMING_OPTIONS.map(value => [String(value), value === 50 ? t('settings', 'workspaceTweaksBackgroundDimmingDefault') : `${value}%`]));
		if (key === 'calendarTimeGridScale') {
			return Object.fromEntries(CALENDAR_TIME_GRID_SCALE_OPTIONS.map(scale => [String(scale), `${this.formatCalendarTimeGridScaleLabel(scale)}x`]));
		}
		if (key === 'calendarAutoScrollPastRatio') {
			return Object.fromEntries(CALENDAR_AUTO_SCROLL_POSITION_OPTIONS.map(ratio => [String(ratio), `${Math.round(ratio * 100)} / ${100 - Math.round(ratio * 100)}`]));
		}
  if (isTaskCardSetting(key)) return this.taskCardDropdownOptions(key);
		if (this.isCalendarSidebarDefaultStateSettingKey(key)) {
			return {
				expanded: t('settings', 'expanded'),
				collapsed: t('settings', 'collapsed'),
			};
		}
		if (key === 'language') {
			return Object.fromEntries(
				this.getLanguageDropdownOptions().map(option => [option.value, option.label]),
			);
		}
		if (key === 'timeFormat') {
			return {
				'24h': t('settings', 'timeFormat24h'),
				'12h': t('settings', 'timeFormat12h'),
			};
		}
		if (key === 'dateDisplayFormat') {
			return getDateDisplayFormatDropdownOptions();
		}
		if (key === 'reminderCatchUpWindowMinutes') {
			return {
				'0': t('settings', 'reminderCatchUpNever'),
				'30': t('settings', 'reminderCatchUp30Minutes'),
				'60': t('settings', 'reminderCatchUp1Hour'),
				'360': t('settings', 'reminderCatchUp6Hours'),
				'1440': t('settings', 'reminderCatchUp1Day'),
			};
		}
		if (key === 'reminderNoticeDurationSeconds') return {
			'15': t('settings', 'reminderNoticeDuration15Seconds'),
			'30': t('settings', 'reminderNoticeDuration30Seconds'),
			'45': t('settings', 'reminderNoticeDuration45Seconds'),
			'60': t('settings', 'reminderNoticeDuration60Seconds'),
		};
		if (key === 'inlineTaskSaveMode') {
			return {
				'daily-notes': t('settings', 'inlineTaskSavePathDailyNotes'),
				'weekly-notes': t('settings', 'inlineTaskSavePathWeeklyNotes'),
				'active-file': t('settings', 'inlineTaskSavePathActiveFile'),
				'specific-file': t('settings', 'inlineTaskSavePathSpecificFile'),
				'ask-every-time': t('settings', 'inlineTaskSavePathAskEveryTime'),
			};
		}
		if (key === 'inlineToFileTaskSourceDisposition') {
			return {
				'keep-link': t('settings', 'inlineToFileTaskSourceDispositionKeepLink'),
				'remove-inline-task': t('settings', 'inlineToFileTaskSourceDispositionRemoveTask'),
			};
		}
		if (key === 'inlineTaskParentInlineTargetMode') {
			return {
				'below-parent': t('settings', 'inlineParentTaskTargetBelowParent'),
				default: t('settings', 'inlineParentTaskTargetDefault'),
			};
		}
		if (key === 'inlineTaskParentFileTargetMode') {
			return {
				'inside-parent-file': t('settings', 'fileParentTaskTargetInsideParentFile'),
				default: t('settings', 'fileParentTaskTargetDefault'),
			};
		}
		if (key === 'fileTaskParentInlineTargetMode' || key === 'fileTaskParentFileTargetMode') {
			return {
				'same-folder': key === 'fileTaskParentInlineTargetMode'
					? t('settings', 'fileTaskInlineParentTargetSameFolder')
					: t('settings', 'fileTaskFileParentTargetSameFolder'),
				default: t('settings', 'fileTaskParentTargetDefault'),
			};
		}
		if (key === 'childTaskInheritanceStatusPipelineSource') {
			return Object.fromEntries(this.getChildTaskInheritanceStatusPipelineOptions().map(option => [option.value, option.label]));
		}
		if (key === 'newOccurrencePosition') {
			return {
				below: t('settings', 'repeatPlacementBelow'),
				above: t('settings', 'repeatPlacementAbove'),
			};
		}
		if (key === 'fileRepeatDestination') {
			return {
				'same-folder': t('settings', 'fileRepeatDestinationSameFolder'),
				'custom-folder': t('settings', 'fileRepeatDestinationCustomFolder'),
			};
		}
		if (key === 'dynamicFileTaskFilterPlacement') {
			return {
				'body-top': t('settings', 'dynamicFileTaskFilterPlacementBodyTop'),
				'body-bottom': t('settings', 'dynamicFileTaskFilterPlacementBodyBottom'),
			};
		}
		if (key === 'trackerTaskDescriptionClickAction') {
			return {
				jumpToSource: t('settings', 'trackerClickJumpToSource'),
				openTaskEditor: t('settings', 'trackerClickOpenTaskEditor'),
			};
		}
		if (key === 'pinnedTasksDesktopSurface') {
			return {
				floating: t('settings', 'pinnedTasksDesktopSurfaceFloating'),
				sidebar: t('settings', 'pinnedTasksDesktopSurfaceSidebar'),
			};
		}
		if (key === 'pinnedTaskSortMode') {
			return {
				priority: t('settings', 'pinnedTaskSortModePriority'),
				lastModified: t('settings', 'pinnedTaskSortModeLastModified'),
				manual: t('settings', 'pinnedTaskSortModeManual'),
			};
		}
		if (key === 'fallbackTaskIconSource') {
			return {
				pipelineStatusIcon: t('settings', 'fallbackTaskIconSourcePipelineStatus'),
				priorityIcon: t('settings', 'fallbackTaskIconSourcePriority'),
				stateIcon: t('settings', 'fallbackTaskIconSourceState'),
			};
		}
		if (key === 'taskStatusIconColorSource') {
			return Object.fromEntries(TASK_STATUS_ICON_COLOR_SOURCES.map(source => [source, getTaskColorSourceLabel(source)]));
		}
		if (key === 'workspaceTweaksPropertiesScope') {
			return {
				'operon-file-tasks': t('settings', 'workspaceTweaksPropertiesScopeOperonFileTasks'),
				'all-notes': t('settings', 'workspaceTweaksPropertiesScopeAllNotes'),
			};
		}
		if (key === 'taskIconClickAction') return { pipeline: t('settings', 'taskIconFollowPipeline'), state: t('settings', 'taskIconCycleState') };
		if (key === 'upcomingStatusBarExpiryAction') return { keep: t('settings', 'upcomingExpiryKeep'), next: t('settings', 'upcomingExpiryNext') };
		if (key === 'upcomingStatusBarClickAction') return { 'start-timer': t('tooltips', 'startTimer'), 'open-editor': t('tooltips', 'openTaskEditor'), 'open-task': t('reminders', 'openTask') };
		if (key === 'upcomingCountdownDisplay') return { minutes: 'HH:MM', seconds: 'HH:MM:SS' };
		if (key === 'upcomingDays') return Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(days => [String(days), String(days)]));
		if (key === 'upcomingDailyGroupOrder') return {
			'timed-first': t('settings', 'upcomingTimedFirst'),
			'all-day-first': t('settings', 'upcomingAllDayFirst'),
		};
		if (key === 'pinnedDockColorSource' || key === 'upcomingTaskColorSource') {
			return Object.fromEntries(PINNED_DOCK_TASK_COLOR_SOURCES.map(source => [source, getTaskColorSourceLabel(source)]));
		}
		if (key === 'pinnedDockLayout') {
			return {
				horizontal: t('settings', 'pinnedDockLayoutHorizontal'),
				vertical: t('settings', 'pinnedDockLayoutVertical'),
				grid: t('settings', 'pinnedDockLayoutGrid'),
			};
		}
		if (key === 'pinnedDockGridCols') {
			return { '2': '2', '3': '3', '4': '4', '5': '5' };
		}
		if (key === 'pinnedTasksSidebarSide' || key === 'upcomingSidebarSide') {
			return {
				left: t('settings', 'pinnedTasksSidebarSideLeft'),
				right: t('settings', 'pinnedTasksSidebarSideRight'),
			};
		}
  if (key === 'fileTaskAfterCreate' || key === 'inlineTaskAfterCreate') return {
   none: t('settings', 'fileTaskAfterCreateNone'),
   source: t('settings', 'fileTaskAfterCreateSource'),
   'source-and-editor': t('settings', 'fileTaskAfterCreateSourceAndEditor'),
   editor: t('settings', 'taskAfterCreateEditor'),
   'new-tab': t('settings', key === 'inlineTaskAfterCreate' ? 'inlineTaskAfterCreateFocusedTab' : 'fileTaskAfterCreateFocusedTab'),
   'background-tab': t('settings', key === 'inlineTaskAfterCreate' ? 'inlineTaskAfterCreateBackgroundTab' : 'fileTaskAfterCreateBackgroundTab'),
  };
		if (key === 'statusDockTimerDialSize') return Object.fromEntries(STATUS_DOCK_TIMER_DIAL_SIZES.map(size => [`${size}x`, `${size}×`]));
		if (key === 'miniCalendarViewMode') return { continuous: t('calendar', 'miniCalendarContinuous'), month: t('calendar', 'miniCalendarMonth') };
		if (key === 'miniCalendarDailyClickAction' || key === 'miniCalendarWeeklyClickAction') return {
			source: t('settings', 'taskFinderResultSourceOnly'),
			'source-and-editor': t('settings', 'workspaceTweaksQuickSwitcherSourceAndEditor'),
			editor: t('settings', 'workspaceTweaksQuickSwitcherEditorOnly'),
			'new-tab': t('calendar', 'miniCalendarSourceNewTab'),
		};

		if (key === 'statusDockClickAction' || key === 'taskFinderFileResultBehavior' || key === 'taskFinderInlineResultBehavior') return {
			source: t('settings', 'taskFinderResultSourceOnly'),
			'source-and-editor': t('settings', 'taskFinderResultSourceAndEditor'),
			editor: t('settings', 'taskFinderResultEditorOnly'),
		};
		if (key === 'taskFinderRecentModifiedDays') {
			return Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(days => [
				String(days),
				t('settings', days === 1 ? 'taskFinderRecentModifiedDaysOptionOne' : 'taskFinderRecentModifiedDaysOptionMany', {
					count: String(days),
				}),
			]));
		}
		if (key === 'taskFinderVisibleResultCount') {
			return Object.fromEntries([3, 4, 5, 6, 7, 8, 9].map(count => [
				String(count),
				t('settings', 'taskFinderVisibleResultCountOption', {
					count: String(count),
				}),
			]));
		}
		if (key === 'calendarDefaultPresetId' || key === 'calendarMobileDefaultSourcePresetId' || isCalendarMobileSourcePresetSettingKey(key)) {
			return this.settings.calendarPresets.length > 0
				? Object.fromEntries(this.settings.calendarPresets.map(preset => [preset.id, preset.name]))
				: { '': t('settings', 'default') };
		}
		if (key === 'taskCreatorDefaultFileTemplateId' || key === 'defaultInlineTaskTemplateId') {
			return Object.fromEntries(this.getDefaultFileTaskTemplateDropdownOptions(key === 'defaultInlineTaskTemplateId' ? this.settings.defaultInlineTaskTemplateId ?? '' : undefined).map(option => [option.value, option.label]));
		}
		if (key === 'calendarWeekStart') {
			return {
				monday: t('calendar', 'monday'),
				sunday: t('calendar', 'sunday'),
				saturday: t('taskEditor', 'repeatWeekdayLongSa'),
			};
		}
		if (key === 'calendarInitialScrollMode') {
			return {
				autoNow: t('calendar', 'initialScrollAutoNow'),
				fixedHour: t('calendar', 'initialScrollFixedHour'),
			};
		}
		if (key === 'calendarDayTitleAction') {
			return {
				'create-open-daily-note': t('calendar', 'dayTitleActionCreateOpenDailyNote'),
				nothing: t('calendar', 'dayTitleActionNothing'),
			};
		}
		if (key === 'calendarMobileDefaultView') {
			return {
				agenda: t('calendar', 'mobileViewAgenda'),
				day: t('calendar', 'mobileViewDay'),
				twoDay: t('calendar', 'mobileViewTwoDay'),
				threeDay: t('calendar', 'mobileViewThreeDay'),
			};
		}
		if (key === 'calendarMobileColorSource') {
			return Object.fromEntries(CALENDAR_TASK_COLOR_SOURCES.map(source => [source, getTaskColorSourceLabel(source)]));
		}
		if (key === 'calendarMobileAllDayVisibleTaskLimit') {
			return Object.fromEntries(CALENDAR_MOBILE_ALL_DAY_VISIBLE_TASK_LIMIT_OPTIONS.map(limit => [
				String(limit),
				limit === 'all'
					? t('settings', 'calendarMobileAllDayVisibleTaskLimitAll')
					: t('settings', 'calendarMobileAllDayVisibleTaskLimitOption', { count: String(limit) }),
			]));
		}
		if (key === 'calendarMobileSlotMinutes') {
			return Object.fromEntries(CALENDAR_MOBILE_SLOT_MINUTES_OPTIONS.map(minutes => [
				String(minutes),
				t('settings', 'calendarMobileSlotMinutesOption', { minutes: String(minutes) }),
			]));
		}
		if (key === 'calendarMobileAgendaPastDays' || key === 'calendarMobileAgendaFutureDays') {
			return Object.fromEntries(this.getSettingsSearchNumberOptions(key).map(days => [
				String(days),
				t('settings', 'calendarMobileAgendaDaysOption', { count: String(days) }),
			]));
		}
		if (key === 'flowTimePauseMinutes' || key === 'flowTimeDefaultSessionMinutes') {
			return Object.fromEntries(this.getSettingsSearchNumberOptions(key).map(minutes => [
				String(minutes),
				t('settings', 'flowTimeMinutesOption', { minutes: String(minutes) }),
			]));
		}
		if (key === 'duplicateAlertDelaySeconds') {
			return Object.fromEntries(DUPLICATE_ALERT_DELAY_SECONDS_OPTIONS.map(seconds => [
				String(seconds),
				t('settings', 'duplicateAlertDelayOption', { seconds: String(seconds) }),
			]));
		}
		if (key === 'dynamicFileTaskFilterSubtaskAutoExpandLimit' || key === 'dynamicSubtasksFilterSubtaskAutoExpandLimit' || key === 'filterSubtaskAutoExpandLimit') {
			return Object.fromEntries(DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS.map(limit => [
				String(limit),
				getDynamicFileTaskFilterSubtaskAutoExpandLabel(limit),
			]));
		}
		if (key === 'tableEmbedVisibleRows') {
			return Object.fromEntries(TABLE_EMBED_VISIBLE_ROW_OPTIONS.map(rows => [
				String(rows),
				t('settings', 'tableEmbedVisibleRowsOption', { rows: String(rows) }),
			]));
		}
		if (key === 'tableEmbedDefaultWidthPercent') {
			return Object.fromEntries(TABLE_EMBED_DEFAULT_WIDTH_PERCENT_OPTIONS.map(width => [
				String(width),
				`${String(width)}%`,
			]));
		}
		if (key === 'kanbanDefaultPresetId') {
			return this.settings.kanbanPresets.length > 0
				? Object.fromEntries(this.settings.kanbanPresets.map(preset => [preset.id, preset.name]))
				: { '': t('settings', 'default') };
		}
			if (key === 'tableDefaultPresetId') {
				const tablePresets = this.getAvailableTablePresets();
				const labels = this.getTablePresetOptionLabels(tablePresets);
				const options = Object.fromEntries(tablePresets.map(preset => [preset.id, labels.get(preset.id) ?? preset.name]));
				const defaultPresetId = this.settings.tableDefaultPresetId;
				if (defaultPresetId && !(defaultPresetId in options)) {
					const source = this.getTablePresetSourceMetadata(defaultPresetId);
					if (source?.kind === 'conflict' || source?.kind === 'missing') {
						options[defaultPresetId] = `${source.name} (${t('settings', source.kind === 'missing'
							? 'tablePresetMissingFile'
							: 'tablePresetConflict')})`;
					}
				}
				return Object.keys(options).length > 0 ? options : { '': t('settings', 'default') };
		}
		if (SETTINGS_SEARCH_OPTION_NUMBER_KEYS.has(key)) {
			return Object.fromEntries(this.getSettingsSearchNumberOptions(key).map(option => [String(option), String(option)]));
		}
		return { '': t('settings', 'default') };
	}

	private getLanguageDropdownOptions(): DropdownSettingOption<OperonLanguage>[] {
		const languageOptions: DropdownSettingOption<NonEnglishOperonLanguage>[] = [
			{ value: 'tr', label: t('settings', 'languageTurkish') },
			{ value: 'de', label: t('settings', 'languageGerman') },
			{ value: 'fr', label: t('settings', 'languageFrench') },
			{ value: 'es', label: t('settings', 'languageSpanish') },
			{ value: 'zh-CN', label: t('settings', 'languageChineseSimplified') },
			{ value: 'zh-TW', label: t('settings', 'languageChineseTraditional') },
			{ value: 'ja', label: t('settings', 'languageJapanese') },
			{ value: 'ru', label: t('settings', 'languageRussian') },
			{ value: 'it', label: t('settings', 'languageItalian') },
			{ value: 'pt-BR', label: t('settings', 'languagePortugueseBrazilian') },
			{ value: 'ko', label: '한국어' },
		];
		return buildLanguagePackDropdownOptions<OperonLanguage>({
			english: { value: 'en', label: t('settings', 'languageEnglish') },
			languages: languageOptions,
			locale: getCurrentLang(),
			getStatus: language => {
				if (isNonEnglishSupportedLanguage(language) && this.localePackManager) {
					const status = this.localePackManager.getStatus(language);
					if (this.languageSelectionPending === language && status.activity === 'idle') {
						return {
							...status,
							activity: status.installed ? 'updating' as const : 'downloading' as const,
						};
					}
					return status;
				}
				return {
					installed: false,
					updateAvailable: false,
					activity: 'idle',
				};
			},
			statusLabels: {
				download: t('settings', 'languagePackDownload'),
				downloading: t('settings', 'languagePackDownloading'),
				update: t('settings', 'languagePackUpdate'),
				updating: t('settings', 'languagePackUpdating'),
			},
		});
	}

	private applySettingsSearchBeforeSaveEffects(key: OperonSettingSearchKey, value: unknown): void {
		if (this.isCalendarSidebarDefaultStateSettingKey(key)) {
			this.normalizeCalendarSidebarDefaultState(key);
		}
		if (isCalendarMobileViewModeEnabledSettingKey(key) && value === false) {
			const hasAnyEnabledMode = Object.values(CALENDAR_MOBILE_VIEW_MODE_ENABLED_SETTING_BY_VIEW_MODE)
				.some(enabledKey => this.settings[enabledKey] === true);
			if (!hasAnyEnabledMode) {
				this.settings[key] = true;
			}
		}
		if (key === 'inlineTaskSaveMode') {
			this.settings.inlineTaskUseDailyNote = value === 'daily-notes';
		}
		if (key === 'pinnedDockAutoCloseEnabled' && value === false) {
			this.settings.pinnedDockCollapsed = false;
		}
		if (key === 'flowTimeUseLastSelectedDuration' && value === false) {
			this.settings.flowTimeSessionMinutes = this.settings.flowTimeDefaultSessionMinutes;
		}
		if (key === 'flowTimeDefaultSessionMinutes' && !this.settings.flowTimeUseLastSelectedDuration && typeof value === 'number') {
			this.settings.flowTimeSessionMinutes = value;
		}
		if (key === 'taskFinderRememberLastScopes' && value === false) {
			this.settings.taskFinderDefaultScope = TASK_FINDER_DEFAULT_SCOPE_ORDER.map((scopeKey: TaskFinderDefaultScopeKey) => ({
				key: scopeKey,
				visible: scopeKey === 'includeInline' || scopeKey === 'includeFile',
			}));
			this.settings.taskFinderSelectedProjectId = '';
		}
	}

	private async ensurePinnedManualOrder(sortMode: PinnedTaskSortMode): Promise<void> {
		if (!this.pinnedCache || !this.indexer || this.pinnedCache.hasManualOrder()) return;
		const taskIds = getPinnedTasksForDisplay(
			this.indexer,
			this.pinnedCache,
			this.settings.priorities,
			sortMode,
		).map(task => task.operonId);
		await this.pinnedCache.ensureManualOrder(taskIds);
	}

	private applySettingsSearchAfterSaveEffects(key: OperonSettingSearchKey): void {
		if (key === 'fileTaskDisplayTitleEnabled') this.updateNativeSettingsDefinitions();
		if (key === 'taskIconClickAction') {
			this.refreshNativeSettingsDom();
			this.applyPendingSettingsChange();
		}
		if (key === 'language') {
			return;
		}
		if (SETTINGS_SEARCH_DOCK_KEYS.has(key)) {
			this.onDockRefreshLayout();
		}
		if (key === 'pinnedTaskSortMode') {
			this.applyPendingSettingsChange();
		}
		if (key === 'mobileGlobalTaskFabEnabled' || key === 'calendarMobileEnabled' || key === 'kanbanMobileLayoutChromeEnabled' || isCalendarMobileViewModeEnabledSettingKey(key)) {
			this.updateNativeSettingsDefinitions();
		}
		if (SETTINGS_SEARCH_DOM_REFRESH_KEYS.has(key)) {
			this.refreshNativeSettingsDom();
		}
		if (SETTINGS_SEARCH_WORKSPACE_TWEAK_KEYS.has(key)) {
			this.applyPendingSettingsChange();
			if (key === 'workspaceTweaksCollapseProperties') this.updateNativeSettingsDefinitions();
		}
		if (key === 'calendarShowHoverAddButton' || key === 'kanbanShowHoverAddButton') {
			this.applyPendingSettingsChange();
		}
		if (key === 'kanbanTaskShowNotesPreview') {
			this.applyPendingSettingsChange();
		}
		if (key === 'dateDisplayFormat') {
			this.applyPendingSettingsChange();
		}
		if (key === 'calendarWeekStart') {
			this.applyPendingSettingsChange();
			this.notifyAutomationEditorSourcesChanged();
		}
		if (key === 'tableDefaultPresetId' || key === 'tableEmbedVisibleRows' || key === 'tableEmbedDefaultWidthPercent' || key === 'tableShowLineNumbers' || key === 'tableShowTaskIcon' || key === 'tableShowTaskDataTypeIcon' || key.startsWith('tableGantt')) {
			this.applyPendingSettingsChange();
		}
		if (key === 'timeFormat' || key === 'dateDisplayFormat' || key === 'reminderSoundFilePath') {
			this.updateNativeSettingsDefinitions();
		}
		if (key === 'operonDocsAutoUpdateEnabled' && this.settings.operonDocsAutoUpdateEnabled) {
			runSettingsAsync('settings operon docs sync failed', async () => {
				await this.syncOperonDocsNow();
			});
		}
	}

	private refreshNativeSettingsDom(): void {
		this.refreshDomState();
	}

	private updateNativeSettingsDefinitions(): void {
		this.update();
	}

	private redisplayPreservingScroll(): void {
		const activePage = this.activeNativeSettingsPage;
		if (!activePage?.containerEl.isConnected) {
			this.updateNativeSettingsDefinitions();
			return;
		}

		const scrollHost = this.resolveSettingsScrollHost();
		const scrollTop = scrollHost?.scrollTop ?? 0;
		const scrollLeft = scrollHost?.scrollLeft ?? 0;
		if (activePage.taskChipsPageId) {
			this.renderNativeTaskChipsSettingsPage(activePage.taskChipsPageId, activePage.containerEl);
		} else {
			this.renderNativeSettingsPage(activePage.tabId, activePage.containerEl);
		}
		if (!scrollHost) return;

		const restore = (): void => {
			const maxScrollTop = Math.max(0, scrollHost.scrollHeight - scrollHost.clientHeight);
			const maxScrollLeft = Math.max(0, scrollHost.scrollWidth - scrollHost.clientWidth);
			scrollHost.scrollTop = Math.min(scrollTop, maxScrollTop);
			scrollHost.scrollLeft = Math.min(scrollLeft, maxScrollLeft);
		};
		restore();
		scrollHost.ownerDocument.defaultView?.requestAnimationFrame(restore);
	}

	private resolveSettingsScrollHost(containerEl = this.activeNativeSettingsPage?.containerEl ?? this.containerEl): HTMLElement | null {
		const settingsScrollHost = containerEl.closest<HTMLElement>('.vertical-tab-content');
		if (settingsScrollHost) return settingsScrollHost;

		let current: HTMLElement | null = containerEl;
		while (current) {
			const style = current.ownerDocument.defaultView?.getComputedStyle(current) ?? getComputedStyle(current);
			if (current.scrollHeight > current.clientHeight && /auto|scroll|overlay/u.test(style.overflowY)) {
				return current;
			}
			current = current.parentElement;
		}
		return containerEl.parentElement;
	}

	private getPrimarySettingsTabs(): SettingsTabDefinition<OperonSettingsTabId>[] {
		return [
			{ id: 'core', label: t('settings', 'tabCore'), defaultTabId: 'coreGeneral', icon: 'settings' },
			{ id: 'tasks', label: t('settings', 'tabTasks'), defaultTabId: 'tasksInlineTasks', icon: 'check-square' },
			{ id: 'views', label: t('settings', 'tabViews'), defaultTabId: 'viewsCalendar', icon: 'calendar' },
			{ id: 'interface', label: t('settings', 'tabInterface'), defaultTabId: 'interfaceTaskChips', icon: 'palette' },
			{ id: 'mobile', label: t('settings', 'tabMobile'), defaultTabId: 'mobileGeneral', icon: 'smartphone' },
		];
	}

	private getSecondarySettingsTabs(): SettingsTabDefinition<OperonSettingsTabId>[] {
		return [
			{ id: 'coreGeneral', groupId: 'core', label: t('settings', 'tabGeneral') },
			{ id: 'corePipelines', groupId: 'core', label: t('settings', 'tabPipelines') },
			{ id: 'corePriority', groupId: 'core', label: t('settings', 'tabPriority') },
			{ id: 'coreKeymapping', groupId: 'core', label: t('settings', 'tabKeyMappings') },
			{ id: 'coreCustomKeys', groupId: 'core', label: t('settings', 'tabCustomKeys') },
			{ id: 'coreBackupRestore', groupId: 'core', label: settingsBackupT('settingsBackupPageTitle') },
			{ id: 'tasksInlineTasks', groupId: 'tasks', label: t('settings', 'subtabInlineTasks') },
			{ id: 'tasksFileTasks', groupId: 'tasks', label: t('settings', 'subtabFileTasks') },
			{ id: 'tasksTaskRouter', groupId: 'tasks', label: t('settings', 'subtabTaskRouter') },
			{ id: 'tasksAutomations', groupId: 'tasks', label: t('settings', 'automationsTitle') },
			{ id: 'tasksRelationships', groupId: 'tasks', label: t('settings', 'subtabRelationships') },
			{ id: 'tasksRecurrence', groupId: 'tasks', label: t('settings', 'subtabRecurrence') },
			{ id: 'tasksReminders', groupId: 'tasks', label: t('settings', 'subtabReminders') },
			{ id: 'tasksTracker', groupId: 'tasks', label: t('settings', 'tabTracker') },
			{ id: 'tasksUpcoming', groupId: 'tasks', label: t('settings', 'tabUpcoming') },
			{ id: 'viewsCalendar', groupId: 'views', label: t('settings', 'tabCalendar') },
			{ id: 'viewsKanban', groupId: 'views', label: t('settings', 'tabKanban') },
			{ id: 'viewsFilters', groupId: 'views', label: t('filterSets', 'tabLabel') },
			{ id: 'viewsTables', groupId: 'views', label: t('settings', 'tabTables') },
			{ id: 'viewsGantt', groupId: 'views', label: t('settings', 'tabGantt') },
			{ id: 'viewsTaskCards', groupId: 'views', label: t('settings', 'taskCards') },
			{ id: 'interfaceTaskChips', groupId: 'interface', label: t('settings', 'subtabTaskChips') },
			...(Platform.isDesktopApp ? [{ id: 'interfaceStatusDock', groupId: 'interface', label: t('settings', 'statusDockSection') } as const] : []),
			{ id: 'interfacePinnedDock', groupId: 'interface', label: t('settings', 'subtabPinnedDock') },
			{ id: 'interfaceTaskFinder', groupId: 'interface', label: t('settings', 'subtabTaskFinder') },
			{ id: 'interfaceContextMenu', groupId: 'interface', label: t('settings', 'subtabContextMenu') },
			{ id: 'interfaceStateIcons', groupId: 'interface', label: t('settings', 'subtabStateIcons') },
			{ id: 'interfaceTaskEditor', groupId: 'interface', label: t('settings', 'subtabTaskEditor') },
			{ id: 'interfaceLocationMap', groupId: 'interface', label: t('settings', 'subtabLocationMap') },
			{ id: 'interfaceTweaks', groupId: 'interface', label: t('settings', 'subtabTweaks') },
			{ id: 'interfaceColorPalette', groupId: 'interface', label: t('settings', 'subtabColorPalette') },
			{ id: 'mobileGeneral', groupId: 'mobile', label: t('settings', 'mobileSubtabGeneral') },
			{ id: 'mobileTaskEditor', groupId: 'mobile', label: t('settings', 'mobileSubtabTaskEditor') },
			{ id: 'mobileCalendar', groupId: 'mobile', label: t('settings', 'mobileSubtabCalendar') },
			{ id: 'mobileKanban', groupId: 'mobile', label: t('settings', 'mobileSubtabKanban') },
		];
	}

	private readonly automationEditorSourceListeners = new Set<() => void>();

	notifyAutomationEditorSourcesChanged(): void {
		for (const listener of this.automationEditorSourceListeners) listener();
	}

	private renderAutomationList(containerEl: HTMLElement): () => void {
		const disposeRules = mountAutomationRules(this.app, containerEl, this.storage, this.automationEditorSource());
		const title = t('settings', 'automationsTitle');
		const disposeTitle = attachDeclarativeSettingsPageTitleAction(containerEl, title,
			this.buildNativeSettingsDocsAction(title, 'DOCS-156 Automations').action);
		return () => {
			disposeTitle?.();
			disposeRules();
		};
	}

	openAutomationRule(id: string): void {
		openAutomationEditor(this.app, this.storage, this.automationEditorSource(), id);
	}

	validateAutomationRun(rule: AutomationRule) {
		return savedAutomationRunError(rule, this.automationEditorSource(), this.app);
	}

	private automationEditorSource(): AutomationEditorSource {
		const index = this.indexer;
		const settlementListeners = new Set<() => void>();
		let awaitingSettlement = false;
		const refreshAfterSettlement = () => {
			if (!index || awaitingSettlement || !settlementListeners.size || index.getLiveReadAuthoritySnapshot().settled) return;
			awaitingSettlement = true;
			void index.awaitRamSettlement().then(({ state }) => {
				awaitingSettlement = false;
				if (state === 'settled') for (const listener of settlementListeners) listener();
			});
		};
		return {
			getSettings: () => this.storage.getSettings(),
			getPreviewDeps: () => this.makeEvalDeps(),
			getTasks: () => index?.getAllTasks() ?? [],
			getNativeSnapshot: () => {
				const tasks = index?.getAllTasks() ?? [];
				const base = this.getFilterFilePropertySnapshot(tasks);
				return base ? projectIndexedNativeProperties(this.app, base, tasks, this.storage.getSettings()) : null;
			},
			subscribe: listener => {
				settlementListeners.add(listener);
				const update = () => {
					listener();
					refreshAfterSettlement();
				};
				const offUpdates = index?.subscribeIndexUpdates(update);
				const offNative = getNativePropertyIndex(this.app).subscribe(update);
				const offPins = this.pinnedCache?.subscribe(update);
				this.automationEditorSourceListeners.add(update);
				return () => {
					settlementListeners.delete(listener);
					offUpdates?.(); offNative(); offPins?.();
					this.automationEditorSourceListeners.delete(update);
				};
			},
			moveProtection: this.automationMoveProtection,
			plan: (rule, moveOptions) => {
				const plan = this.planAutomationRule(rule, moveOptions);
				if (plan?.issues.some(issue => issue.reason === 'index-unavailable')) refreshAfterSettlement();
				return plan;
			},
			runDraft: this.runAutomationDraft,
			runSaved: this.onAutomationSaved,
		};
	}

	private renderSettingsTab(tabId: OperonSettingsTabId, contentEl: HTMLElement): void | (() => void) {
		for (const dispose of this.tasksConversionSettings.values()) dispose();
		for (const dispose of this.propertyPoolSettings.values()) dispose();
		this.propertyPoolSettings.clear();
		if (tabId !== 'tasksReminders') this.disposeReminderSoundPreview();
		if (tabId === 'tasksAutomations') {
			for (const [key, label, description, choices] of [
				['automationRules', 'automationConfirmation', 'automationConfirmationDesc', AUTOMATION_CONFIRMATIONS],
				['automation.moveConfirmation', 'automationMoveConfirmation', 'automationMoveConfirmationDesc', MOVE_CONFIRMATIONS],
			] as const) {
				new Setting(contentEl).setName(t('settings', label)).setDesc(t('settings', description))
					.addDropdown(dropdown => dropdown.addOptions(automationConfirmationOptions(choices))
						.setDisabled(this.settings.automationRules !== undefined && !isAutomationRulesSettings(this.settings.automationRules))
						.setValue(String(this.getControlValue(key)))
						.onChange(async value => {
							await this.setControlValue(key, value);
							dropdown.setValue(String(this.getControlValue(key)));
						}));
			}
			renderSettingsHeading(contentEl, t('settings', 'automationRuleList'));
			const list = contentEl.createDiv();
			return this.renderAutomationList(list);
		} else if (tabId === 'corePipelines') {
			this.renderPipelinesTab(contentEl);

		} else if (tabId === 'interfaceTaskFinder') {
			this.renderInterfaceTaskFinderTab(contentEl);
		} else if (tabId === 'interfaceContextMenu') {
			this.renderInterfaceContextMenuTab(contentEl);

		} else if (tabId === 'interfaceTaskEditor') {
			this.renderInterfaceTaskEditorTab(contentEl);
		} else if (tabId === 'interfaceStatusDock') {
			this.renderStatusDockSettingsTab(contentEl);
		} else if (tabId === 'interfaceTweaks') {
			this.renderInterfaceTweaksTab(contentEl);
		} else if (tabId === 'interfaceColorPalette') {
			this.renderInterfaceColorPaletteTab(contentEl);
		} else if (tabId === 'mobileTaskEditor') {
			this.renderMobileTaskEditorTab(contentEl);
		}
	}

	hide(): void {
		this.clearTaskEditorSectionCards();
		this.statusDockVisibilityToggles.clear();
		for (const dispose of this.tasksConversionSettings.values()) dispose();
		this.disposeReminderSoundPreview();
		this.clearActiveNativeSettingsPage();
		if (this.hasPendingSettingsChange) {
			this.applyPendingSettingsChange();
		}
		super.hide();
	}

	private buildBackupRestoreSettingsItems(): SettingDefinitionItem[] {
		const title = settingsBackupT('settingsBackupPageTitle');
		const action = (key: 'export' | 'restore' | 'resume' | 'reset', nameKey: string, descKey: string): SettingDefinition => ({
			name: settingsBackupT(nameKey),
			desc: settingsBackupT(descKey),
			render: setting => {
				setting.settingEl.addClass('operon-backup-settings-row');
				this.renderBackupRestoreAction(setting, key);
				if (key === 'export') {
					return attachDeclarativeSettingsPageTitleAction(setting.settingEl, title,
						['DOCS-134 Backup and restore settings', 'DOCS-044 Where Operon stores data']
							.map(target => this.buildNativeSettingsDocsAction(title, target).action));
				}
			},
		});
		return [{
			type: 'group', heading: settingsBackupT('settingsBackupExportTitle'), cls: 'operon-backup-settings-group',
			items: [action('export', 'settingsBackupExportAction', 'settingsBackupExportActionDesc')],
		}, {
			type: 'group', heading: settingsBackupT('settingsBackupRestoreTitle'), cls: 'operon-backup-settings-group',
			items: [action('restore', 'settingsBackupChooseFile', 'settingsBackupChooseFileDesc'),
				action('resume', 'settingsBackupResumeRecovery', 'settingsBackupRecoveryUnavailable')],
		}, {
			type: 'group', heading: settingsBackupT('settingsBackupResetTitle'), cls: 'operon-backup-settings-group',
			items: [action('reset', 'settingsBackupResetAction', 'settingsBackupResetActionDesc')],
		}];
	}

	private renderBackupRestoreAction(setting: Setting, action: 'export' | 'restore' | 'resume' | 'reset'): void {
		const containerEl = setting.settingEl;
		const integration = this.settingsBackupUiIntegration;
		if (!integration) {
			setting.setDesc(settingsBackupT('settingsBackupUnavailable'));
			return;
		}
		if (action === 'export') {
			setting
				.setName(settingsBackupT('settingsBackupExportAction'))
				.setDesc(settingsBackupT('settingsBackupExportActionDesc'))
				.addButton(button => button
					.setButtonText(settingsBackupT('settingsBackupDownload'))
					.onClick(settingsAsyncHandler('settings backup export failed', async () => {
						button.setDisabled(true);
						try {
							try {
								const artifact = await integration.exportBackup();
								downloadSettingsBackupArtifact(containerEl.ownerDocument, artifact);
								new Notice(settingsBackupT('settingsBackupExportReady'));
							} catch (error) {
								console.debug('Operon: settings backup export failed', error);
								new Notice(settingsBackupT('settingsBackupOperationFailed'));
							}
						} finally {
							button.setDisabled(false);
						}
					})));
			return;
		}
		if (action === 'restore') {
			setting
				.setName(settingsBackupT('settingsBackupChooseFile'))
				.setDesc(settingsBackupT('settingsBackupChooseFileDesc'))
				.addButton(button => button
					.setButtonText(settingsBackupT('settingsBackupChooseFile'))
					.onClick(() => {
						void openSettingsBackupRestorePicker(this.app, containerEl.ownerDocument, integration, true);
					}));
			return;
		}
		if (action === 'resume') {
			const pending = integration.getPendingRecovery();
			setting
				.setName(settingsBackupT('settingsBackupResumeRecovery'))
				.setDesc(pending?.message ?? settingsBackupT('settingsBackupRecoveryUnavailable'))
				.addButton(button => {
					button.setButtonText(settingsBackupT('settingsBackupResumeRecovery'))
						.onClick(() => {
							// The row remains available while the page is open so a modal result
							// can be resumed without navigating away and back.
							scopeSettingsModal(new SettingsBackupRestoreModal(this.app, integration, null), true).open();
						});
					if (pending) button.buttonEl.addClass('mod-warning');
					});
			return;
		}
		let resetRunning = false;
		setting
			.setName(settingsBackupT('settingsBackupResetAction'))
			.setDesc(settingsBackupT('settingsBackupResetActionDesc'))
			.addButton(button => {
				button.setButtonText(settingsBackupT('settingsBackupResetAction'))
					.onClick(() => {
						if (resetRunning) return;
						resetRunning = true;
						button.setDisabled(true);
						scopeSettingsModal(new ConfirmActionModal(this.app, {
							title: settingsBackupT('settingsBackupResetConfirmTitle'),
							message: settingsBackupT('settingsBackupResetConfirmMessage'),
							confirmText: settingsBackupT('settingsBackupResetConfirm'),
							cancelText: t('buttons', 'cancel'),
							danger: true,
							initialFocus: 'cancel',
						}, confirmed => {
							if (!confirmed) {
								resetRunning = false;
								button.setDisabled(false);
								return;
							}
							void integration.resetSettings().then(result => {
								if (result.status === 'committed' && !result.recoveryRequired) {
									new Notice(settingsBackupT('settingsBackupResetSuccess'));
									this.redisplayPreservingScroll();
									return;
								}
								if (result.recoveryRequired || result.status === 'state-unknown'
									|| result.status === 'committed-after-error') {
									scopeSettingsModal(new SettingsBackupRestoreModal(this.app, integration, null), true).open();
									return;
								}
								new Notice(settingsBackupT('settingsBackupOperationFailed'));
							}).catch(error => {
								console.debug('Operon: settings reset failed', error);
								new Notice(settingsBackupT('settingsBackupOperationFailed'));
							}).finally(() => {
								resetRunning = false;
								button.setDisabled(false);
							});
						}), true).open();
					});
				button.buttonEl.addClass('mod-warning');
			});
	}

	private renderDeveloperApiIntegrations(containerEl: HTMLElement): void {
		const section = containerEl;
		const description = section.createEl('p', {
			text: t('settings', 'developerApiIntegrationsDesc'),
			cls: 'operon-settings-muted-block',
		});
		description.dataset.operonSettingsSearchId = 'integrations.developerApi';
		const integration = this.developerApiIntegration;
		if (!integration) {
			section.createEl('p', {
				text: t('settings', 'developerApiIntegrationsUnavailable'),
				cls: 'operon-settings-muted-block',
			});
			return;
		}
		const grants = integration.listGrants();
		if (grants.length === 0) {
			section.createEl('p', {
				text: t('settings', 'developerApiIntegrationsEmpty'),
				cls: 'operon-settings-muted-block',
			});
		}
		for (const grant of grants) {
			const approvalUiState = buildDeveloperApiGrantApprovalUiState(grant);
			const selected = new Set<DeveloperApiGrantCapabilityV1>(
				approvalUiState.initialSelectedCapabilities,
			);
			let approveButton: ButtonComponent | null = null;
			const updateApprovalButton = (): void => {
				approveButton?.setDisabled(!grant.approvalBinding || selected.size === 0);
			};
			const setting = new Setting(section)
				.setName(`${grant.consumerName} (${grant.consumerId})`)
				.setDesc([
					`${t('settings', 'developerApiGrantState')}: ${grant.state}`,
					`${t('settings', 'developerApiGrantVersion')}: ${grant.observedConsumerVersion ?? grant.consumerVersion}`,
					`${t('settings', 'developerApiGrantedCapabilities')}: ${grant.grantedCapabilities.join(', ') || '—'}`,
				].join(' · '));
			if (approvalUiState.showsApprovalControls) {
				const capabilityList = section.createDiv('operon-developer-api-capability-list');
				const renderCapabilities = (
					capabilities: readonly DeveloperApiGrantCapabilityV1[],
					groupLabel: string | null,
					checked: boolean,
				): void => {
					if (capabilities.length === 0) return;
					if (groupLabel) {
						capabilityList.createEl('p', { text: groupLabel, cls: 'operon-settings-muted-block' });
					}
					for (const capability of capabilities) {
						const label = capabilityList.createEl('label');
						const checkbox = label.createEl('input', { attr: { type: 'checkbox' } });
						checkbox.checked = checked;
						checkbox.addEventListener('change', () => {
							if (checkbox.checked) selected.add(capability);
							else selected.delete(capability);
							updateApprovalButton();
						});
						label.createSpan({ text: capability });
					}
				};
				if (grant.state === 'suspended') {
					renderCapabilities(
						approvalUiState.reactivationCapabilities,
						t('settings', 'developerApiGrantedCapabilities'),
						true,
					);
					renderCapabilities(
						approvalUiState.pendingApprovalCapabilities,
						t('settings', 'developerApiPendingCapabilities'),
						false,
					);
				} else {
					renderCapabilities(approvalUiState.pendingApprovalCapabilities, null, true);
				}
				setting.addButton(button => {
					approveButton = button;
					button
						.setButtonText(t('settings', 'developerApiApproveSelected'))
						.setCta()
						.onClick(settingsAsyncHandler('settings developer API grant approval failed', async () => {
							if (selected.size === 0 || !grant.approvalBinding) return;
							await integration.approve(grant.approvalBinding, [...selected]);
							this.redisplayPreservingScroll();
						}));
					updateApprovalButton();
				});
				if (approvalUiState.showsDeny) {
					setting.addButton(button => {
						button.setButtonText(t('settings', 'developerApiDeny'));
						button.buttonEl.addClass('mod-warning');
						button.onClick(settingsAsyncHandler('settings developer API grant denial failed', async () => {
							await integration.deny(grant.consumerId);
							this.redisplayPreservingScroll();
						}));
					});
				}
			}
			if (approvalUiState.showsRevoke) {
				setting.addButton(button => {
					button.setButtonText(t('settings', 'developerApiRevoke'));
					button.buttonEl.addClass('mod-warning');
					button.onClick(() => {
						scopeSettingsModal(new ConfirmActionModal(this.app, {
							title: t('settings', 'developerApiRevokeTitle'),
							message: t('settings', 'developerApiRevokeDesc', { name: grant.consumerName }),
							confirmText: t('settings', 'developerApiRevoke'),
							cancelText: t('buttons', 'cancel'),
							danger: true,
						}, confirmed => {
							if (!confirmed) return;
							runSettingsAsync('settings Developer API grant revocation failed', async () => {
								await integration.revoke(grant.consumerId);
								this.redisplayPreservingScroll();
							});
							}), true).open();
						});
				});
			}
		}
		const auditHost = section.createDiv('operon-developer-api-audit-list');
		auditHost.createEl('p', {
			text: t('settings', 'developerApiAuditLoading'),
			cls: 'operon-settings-muted-block',
		});
		runSettingsAsync('settings Developer API audit load failed', async () => {
			const events = await integration.listAudit();
			if (!auditHost.isConnected) return;
			auditHost.empty();
			auditHost.createDiv({
				text: t('settings', 'developerApiAuditTitle'),
				cls: 'setting-item-heading',
			});
			for (const event of events.slice(0, 20)) {
				auditHost.createEl('p', {
					text: `${event.occurredAt} · ${event.channel} · ${event.event} · ${event.capability ?? '—'} · ${event.outcome}`,
					cls: 'operon-settings-muted-block',
				});
			}
			if (events.length === 0) {
				auditHost.createEl('p', {
					text: t('settings', 'developerApiAuditEmpty'),
					cls: 'operon-settings-muted-block',
				});
			}
		});
		new Setting(section)
			.setName(t('settings', 'developerApiAuditClear'))
			.setDesc(t('settings', 'developerApiAuditClearDesc'))
			.addButton(button => {
				button.setButtonText(t('settings', 'developerApiAuditClear'));
				button.buttonEl.addClass('mod-warning');
				button.onClick(() => {
					scopeSettingsModal(new ConfirmActionModal(this.app, {
						title: t('settings', 'developerApiAuditClear'),
						message: t('settings', 'developerApiAuditClearConfirm'),
						confirmText: t('settings', 'developerApiAuditClear'),
						cancelText: t('buttons', 'cancel'),
						danger: true,
					}, confirmed => {
						if (!confirmed) return;
						runSettingsAsync('settings Developer API audit clear failed', async () => {
							await integration.clearAudit();
							this.redisplayPreservingScroll();
						});
					}), true).open();
				});
			});
	}

	private configureSupportDevelopmentSetting(setting: Setting): void {
		setting
			.setName(t('settings', 'supportDevelopmentCardTitle'))
			.setDesc(t('settings', 'supportDevelopmentCardDesc'))
			.addButton(button => {
				button
					.setButtonText(t('buttons', 'sponsor'))
					.onClick(() => {
						openExternalUrl('https://github.com/sponsors/hasanyilmaz');
					});
				this.decorateSettingsActionButtonIcon(button.buttonEl, 'heart');
			})
			.addButton(button => {
				button
					.setButtonText(t('buttons', 'fillOperonsCoffeeJar'))
					.onClick(() => {
						openExternalUrl('https://buymeacoffee.com/hasanyilmaz');
					});
				this.decorateSettingsActionButtonIcon(button.buttonEl, 'coffee');
			});
	}

	private decorateSettingsActionButtonIcon(buttonEl: HTMLElement, icon: string): void {
		buttonEl.addClass('operon-settings-action-button');
		for (const existingIcon of Array.from(buttonEl.querySelectorAll(':scope > .operon-settings-action-icon'))) {
			existingIcon.remove();
		}
		const iconEl = buttonEl.createSpan('operon-settings-action-icon');
		iconEl.addClass(`operon-settings-action-icon--${icon}`);
		setIcon(iconEl, icon);
		buttonEl.prepend(iconEl);
	}

	private renderOperonDocsDownloadSetting(setting: Setting): Setting {
		setting
			.setName(t('settings', 'operonDocsDownloadNow'))
			.setDesc(t('settings', 'operonDocsDownloadNowDesc'))
			.addButton(button => {
				button
					.setButtonText(t('settings', 'operonDocsDownloadButton'))
					.setCta()
					.onClick(settingsAsyncHandler('settings operon docs sync failed', async () => {
						await this.syncOperonDocsNow();
					}));
			});
		setting.settingEl.dataset.operonSettingsSearchId = 'settings.operonDocs';
		return setting;
	}

	private configureLanguageDropdownSetting(setting: Setting): Setting {
		this.renderLanguageSettingDescription(setting);
		setting.addDropdown(dropdown => {
			for (const option of this.getLanguageDropdownOptions()) {
				dropdown.addOption(option.value, option.label);
			}
			dropdown
				.setValue(this.settings.language)
				.setDisabled(this.languageSelectionPending !== null)
				.onChange(settingsAsyncHandler('settings language save failed', async value => {
					await this.selectLanguage(value, dropdown, setting);
				}));
		});
		const selectedLanguage = this.settings.language;
		if (isNonEnglishSupportedLanguage(selectedLanguage) && this.localePackManager) {
			const status = this.localePackManager.getStatus(selectedLanguage);
			if (!status.installed || status.updateAvailable) {
				setting.addExtraButton(button => {
					button
						.setIcon(status.installed ? 'refresh-cw' : 'download')
						.setTooltip(t('settings', status.installed ? 'languagePackUpdate' : 'languagePackDownload'))
						.setDisabled(this.languageSelectionPending !== null)
						.onClick(settingsAsyncHandler('settings language pack retry failed', async () => {
							await this.selectLanguage(selectedLanguage, undefined, setting);
						}));
				});
			}
		}
		return this.markSettingsSearchTarget(setting, 'language');
	}

	private renderLanguageSettingDescription(setting: Setting): void {
		setting.setDesc(t('settings', 'languageDesc'));
		if (!this.languageSelectionError) return;
		setting.descEl.createDiv({
			cls: 'operon-settings-inline-error',
			text: this.languageSelectionError,
		});
	}

	private async selectLanguage(
		rawValue: string,
		dropdown?: DropdownComponent,
		setting?: Setting,
	): Promise<void> {
		if (this.languageSelectionPending) {
			dropdown?.setValue(this.settings.language);
			return;
		}
		const language = isSupportedLanguage(rawValue) ? rawValue : DEFAULT_SETTINGS.language;
		if (language === this.settings.language && !isNonEnglishSupportedLanguage(language)) return;

		const previousLanguage = this.settings.language;
		const previousSubscriptions = [...this.settings.languagePackSubscriptions];
		this.languageSelectionPending = language;
		this.languageSelectionError = '';
		if (setting) this.renderLanguageSettingDescription(setting);
		dropdown?.setDisabled(true);
		this.updateNativeSettingsDefinitions();
		let committed = false;
		try {
			if (isNonEnglishSupportedLanguage(language)) {
				if (!this.localePackManager) throw new Error(t('settings', 'languagePackDownloadFailed'));
				const pack = await this.localePackManager.ensureLocale(language);
				installI18nLocale(language, pack.translations);
			}

			this.settings.language = language;
			if (isNonEnglishSupportedLanguage(language)) {
				this.settings.languagePackSubscriptions = this.addLanguagePackSubscription(
					this.settings.languagePackSubscriptions,
					language,
				);
			}
			await this.persistSettingsOnly();
			committed = true;
		} catch (error) {
			this.settings.language = previousLanguage;
			this.settings.languagePackSubscriptions = previousSubscriptions;
			this.languageSelectionError = t('settings', 'languagePackDownloadFailed');
			if (setting) this.renderLanguageSettingDescription(setting);
			dropdown?.setValue(previousLanguage);
			console.warn('Operon: language pack selection failed', error);
		} finally {
			this.languageSelectionPending = null;
			dropdown?.setDisabled(false);
			this.updateNativeSettingsDefinitions();
		}
		if (committed) {
			this.notifySettingsChanged();
			this.applyPendingSettingsChange();
			this.refreshLanguageState();
		}
	}

	private addLanguagePackSubscription(
		subscriptions: readonly NonEnglishOperonLanguage[],
		language: NonEnglishOperonLanguage,
	): NonEnglishOperonLanguage[] {
		return subscriptions.includes(language) ? [...subscriptions] : [...subscriptions, language];
	}

	private renderInterfaceContextMenuTab(containerEl: HTMLElement): void {
		this.renderContextualHoverMenuSettingsSection(containerEl);
	}

	private renderInterfaceTaskEditorTab(containerEl: HTMLElement): void {
		const layout = renderNativeSettingsGroupedSection(containerEl, t('settings', 'taskEditorLayoutSection'));
		this.markSettingsSearchTarget(renderDropdownSetting({
			containerEl: layout,
			name: t('settings', 'taskEditorPosition'), desc: t('settings', 'taskEditorPositionDesc'),
			value: this.settings.taskEditorPosition,
			options: Object.entries(this.getSettingsSearchDropdownOptions('taskEditorPosition')).map(([value, label]) => ({ value, label })),
			onChange: settingsAsyncHandler('task editor position change failed', value => this.setControlValue('taskEditorPosition', value)),
		}), 'taskEditorPosition');
		this.renderBoundToggleSetting(layout, t('settings', 'taskEditorFileShowSource'), t('settings', 'taskEditorFileShowSourceDesc'), 'taskEditorFileShowSource');
		this.renderBoundToggleSetting(layout, t('settings', 'taskEditorInlineShowSource'), t('settings', 'taskEditorInlineShowSourceDesc'), 'taskEditorInlineShowSource');
		const sections = renderNativeSettingsGroupedSection(containerEl, t('settings', 'taskEditorSections'), undefined,
			this.buildNativeSettingsDocsAction(t('settings', 'taskEditorSections'), 'DOCS-021 Task Editor'));
		this.renderTaskEditorSectionCards(sections);
		this.markSettingsSearchSectionTarget(sections, 'ui.taskEditorSections');

	}

	private renderStatusDockSettingsTab(containerEl: HTMLElement): void {
		const dock = renderNativeSettingsGroupedSection(containerEl, t('settings', 'statusDockGeneralSettings'));
		this.renderStatusDockVisibilityToggle(this.markSettingsSearchTarget(new Setting(dock)
			.setName(t('settings', 'statusDockVisible')).setDesc(t('settings', 'statusDockVisibleDesc')), 'statusDockVisible'));
		for (const key of ['statusDockClickAction'] as const) this.markSettingsSearchTarget(renderDropdownSetting({
			containerEl: dock, name: t('settings', key), desc: t('settings', key + 'Desc'),
			value: String(this.getControlValue(key)),
			options: Object.entries(this.getSettingsSearchDropdownOptions(key)).map(([value, label]) => ({ value, label })),
			onChange: settingsAsyncHandler('status dock preference save failed', value => this.setControlValue(key, value)),
		}), key);
		for (const key of ['statusDockCreatorStartsTimer', 'statusDockShowSeconds', 'statusDockShowTimerDial'] as const) {
			this.markSettingsSearchTarget(new Setting(dock)
				.setName(t('settings', key)).setDesc(t('settings', key + 'Desc'))
				.addToggle(toggle => toggle.setValue(this.getControlValue(key) === true).onChange(async value => {
					await this.setControlValue(key, value);
					toggle.setValue(this.getControlValue(key) === true);
				})), key);
		}
		const sizeKey = 'statusDockTimerDialSize';
		this.markSettingsSearchTarget(new Setting(dock)
			.setName(t('settings', sizeKey)).setDesc(t('settings', 'statusDockTimerDialSizeDesc'))
			.addDropdown(dropdown => dropdown.addOptions(this.getSettingsSearchDropdownOptions(sizeKey))
				.setValue(String(this.getControlValue(sizeKey))).onChange(async value => {
					await this.setControlValue(sizeKey, value);
					dropdown.setValue(String(this.getControlValue(sizeKey)));
				})), sizeKey);
		const sections = renderNativeSettingsGroupedSection(containerEl, t('settings', 'statusDockSections'), t('settings', 'statusDockSectionsDesc'));
		this.renderStatusDockSectionRows(sections);
	}

	private renderInterfaceTweaksTab(containerEl: HTMLElement): void {
		const workspaceSection = renderNativeSettingsGroupedSection(containerEl, t('settings', 'workspaceTweaksWorkspaceSection'));
		this.renderBoundToggleSetting(
			workspaceSection,
			t('settings', 'workspaceTweaksHideScrollbars'),
			t('settings', 'workspaceTweaksHideScrollbarsDesc'),
			'workspaceTweaksHideScrollbars',
			{
				onAfterChange: () => {
					this.applyPendingSettingsChange();
				},
			},
		);
		this.renderBoundToggleSetting(
			workspaceSection,
			t('settings', 'workspaceTweaksCompactSidebarTabIcons'),
			t('settings', 'workspaceTweaksCompactSidebarTabIconsDesc'),
			'workspaceTweaksCompactSidebarTabIcons',
			{
				onAfterChange: () => {
					this.applyPendingSettingsChange();
				},
			},
		);

  const lightboxSection = renderNativeSettingsGroupedSection(containerEl, t('settings', 'workspaceTweaksLightboxSection'));
  this.markSettingsSearchTarget(renderDropdownSetting({
   containerEl: lightboxSection,
   name: t('settings', 'workspaceTweaksBackgroundDimming'),
   desc: t('settings', 'workspaceTweaksBackgroundDimmingDesc'),
   value: String(this.settings.workspaceTweaksBackgroundDimming),
   options: Object.entries(this.getSettingsSearchDropdownOptions('workspaceTweaksBackgroundDimming')).map(([value, label]) => ({value, label})),
   onChange: settingsAsyncHandler('settings background dimming change failed', value => this.setControlValue('workspaceTweaksBackgroundDimming', value)),
  }), 'workspaceTweaksBackgroundDimming');

		if (Platform.isDesktopApp) {
			const key = 'workspaceTweaksCoreQuickSwitcherOpenBehavior';
			this.markSettingsSearchTarget(renderDropdownSetting({
				containerEl: lightboxSection,
				name: t('settings', key),
				desc: t('settings', 'workspaceTweaksCoreQuickSwitcherOpenBehaviorDesc'),
				value: this.getSettingsSearchDropdownValue(key, this.settings[key]),
				options: Object.entries(this.getSettingsSearchDropdownOptions(key)).map(([value, label]) => ({ value, label })),
				onChange: settingsAsyncHandler('settings quick switcher behavior save failed', value => this.setControlValue(key, value)),
			}), key);
		}

		const propertiesSection = renderNativeSettingsGroupedSection(
			containerEl,
			t('settings', 'workspaceTweaksPropertiesSection'),
		);
		this.renderBoundToggleSetting(
			propertiesSection,
			t('settings', 'workspaceTweaksCollapseProperties'),
			t('settings', 'workspaceTweaksCollapsePropertiesDesc'),
			'workspaceTweaksCollapseProperties',
			{
				onAfterChange: () => {
					this.applyPendingSettingsChange();
				},
			},
		);
		this.renderBoundDropdownSetting<'workspaceTweaksPropertiesScope', WorkspaceTweaksPropertiesScope>(
			propertiesSection,
			t('settings', 'workspaceTweaksPropertiesScope'),
			t('settings', 'workspaceTweaksPropertiesScopeDesc'),
			'workspaceTweaksPropertiesScope',
			{
				value: this.settings.workspaceTweaksPropertiesScope,
				dropdownOptions: [
					{
						value: 'operon-file-tasks',
						label: t('settings', 'workspaceTweaksPropertiesScopeOperonFileTasks'),
					},
					{
						value: 'all-notes',
						label: t('settings', 'workspaceTweaksPropertiesScopeAllNotes'),
					},
				],
				normalize: value => value === 'all-notes' ? 'all-notes' : 'operon-file-tasks',
				onAfterChange: () => {
					this.applyPendingSettingsChange();
				},
			},
		);
		this.renderWorkspaceTweaksExcludedFolderSettings(containerEl);
	}

	private renderInterfaceColorPaletteTab(containerEl: HTMLElement): void {
		const sectionEl = containerEl.createDiv('operon-native-settings-section-card');
		this.applyInterfaceIconListSectionStyle(sectionEl);
		sectionEl.addClass('operon-color-palette-settings-section');
		this.markSettingsSearchSectionTarget(sectionEl, 'ui.colorPalette');

		sectionEl.createDiv({
			cls: 'operon-settings-muted-block',
			text: t('settings', 'colorPaletteSectionDesc'),
		});
		const listEl = sectionEl.createDiv('operon-color-palette-settings-list');
		const displayPalette = localizeColorPaletteNames(this.settings.colorPalette);

		for (const entry of displayPalette) {
			this.renderColorPaletteRow(listEl, entry);
		}

		const resetRow = sectionEl.createDiv('operon-settings-add-row operon-color-palette-reset-row');
		const resetButton = createSettingsListCardActionButton({
			containerEl: resetRow,
			label: t('settings', 'colorPaletteResetAll'),
			icon: 'rotate-ccw',
			danger: true,
			wide: true,
			errorContext: 'settings color palette reset failed',
			onClick: () => this.confirmColorPaletteReset(),
		});
		resetButton.addClass('operon-color-palette-reset-button');
	}

	private renderColorPaletteRow(containerEl: HTMLElement, entry: ColorPaletteEntry): void {
		const rowEl = containerEl.createDiv('operon-settings-list-card operon-color-palette-row');
		rowEl.dataset.paletteColorId = entry.id;

		const swatchButton = rowEl.createEl('button', {
			cls: 'operon-color-palette-swatch',
			attr: { type: 'button' },
		});
		this.applyColorPaletteSwatch(swatchButton, entry.hex);
		setAccessibleLabelWithoutTooltip(
			swatchButton,
			t('settings', 'colorPaletteSwatchLabel', { name: entry.name }),
		);
		const openPicker = (): void => {
			const currentEntry = this.getColorPaletteEntry(entry.id) ?? entry;
			openSettingsColorPickerModal(this.app, {
				settingsScope: true,
				title: currentEntry.name,
				value: currentEntry.hex,
				palette: this.settings.colorPalette,
				onSelect: value => {
					const normalized = normalizeColorPaletteHex(value);
					if (!normalized) return;
					this.updateColorPaletteEntry(entry.id, { hex: normalized });
					hexInput.value = normalized;
					this.applyColorPaletteSwatch(swatchButton, normalized);
					setInvalid(false, 'hex');
					scheduleSave();
				},
			});
		};
		swatchButton.addEventListener('pointerdown', event => {
			event.preventDefault();
			event.stopPropagation();
			openPicker();
		});
		swatchButton.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			if (event.detail !== 0) return;
			openPicker();
		});

		const controlsEl = rowEl.createDiv('operon-color-palette-row-controls');
		const hexFieldEl = controlsEl.createDiv('operon-color-palette-field operon-color-palette-hex-field');
		const hexLabel = hexFieldEl.createEl('label', { text: t('settings', 'colorPaletteHexLabel'), cls: 'operon-color-palette-field-label' });
		const hexInput = hexLabel.createEl('input', {
			cls: 'operon-color-palette-input operon-color-palette-hex-input',
			attr: {
				type: 'text',
				spellcheck: 'false',
				value: entry.hex,
			},
		});
		setAccessibleLabelWithoutTooltip(hexInput, t('settings', 'colorPaletteHexLabel'));
		const hexHintEl = hexFieldEl.createDiv({
			cls: 'operon-color-palette-field-hint',
			text: t('settings', 'colorPaletteInvalidHex'),
		});

		const nameFieldEl = controlsEl.createDiv('operon-color-palette-field operon-color-palette-name-field');
		const nameLabel = nameFieldEl.createEl('label', { text: t('settings', 'colorPaletteNameLabel'), cls: 'operon-color-palette-field-label' });
		const nameInput = nameLabel.createEl('input', {
			cls: 'operon-color-palette-input operon-color-palette-name-input',
			attr: {
				type: 'text',
				spellcheck: 'false',
				value: entry.name,
			},
		});
		setAccessibleLabelWithoutTooltip(nameInput, t('settings', 'colorPaletteNameLabel'));
		const nameHintEl = nameFieldEl.createDiv({
			cls: 'operon-color-palette-field-hint',
			text: t('settings', 'colorPaletteInvalidName'),
		});

		const ownerWindow = containerEl.ownerDocument.defaultView ?? window;
		let saveTimer: number | null = null;
		const scheduleSave = (): void => {
			if (saveTimer !== null) {
				ownerWindow.clearTimeout(saveTimer);
			}
			saveTimer = ownerWindow.setTimeout(() => {
				saveTimer = null;
				runSettingsAsync('settings color palette save failed', async () => {
					await this.saveSettings();
					this.updateNativeSettingsDefinitions();
				});
			}, 300);
		};

		const setInvalid = (invalid: boolean, target: 'hex' | 'name'): void => {
			const fieldEl = target === 'hex' ? hexFieldEl : nameFieldEl;
			const inputEl = target === 'hex' ? hexInput : nameInput;
			const hintEl = target === 'hex' ? hexHintEl : nameHintEl;
			fieldEl.classList.toggle('is-invalid', invalid);
			inputEl.classList.toggle('is-invalid', invalid);
			hintEl.classList.toggle('is-visible', invalid);
			const hasInvalid = hexFieldEl.classList.contains('is-invalid') || nameFieldEl.classList.contains('is-invalid');
			rowEl.classList.toggle('is-invalid', hasInvalid);
		};

		hexInput.addEventListener('input', () => {
			const normalized = normalizeColorPaletteHex(hexInput.value);
			if (!normalized) {
				setInvalid(true, 'hex');
				return;
			}
			setInvalid(false, 'hex');
			this.updateColorPaletteEntry(entry.id, { hex: normalized });
			this.applyColorPaletteSwatch(swatchButton, normalized);
			scheduleSave();
		});
		hexInput.addEventListener('blur', () => {
			const normalized = normalizeColorPaletteHex(hexInput.value);
			if (normalized) {
				hexInput.value = normalized;
			}
		});
		hexInput.addEventListener('keydown', event => {
			if (event.key === 'Enter') {
				event.preventDefault();
				hexInput.blur();
			}
		});

		nameInput.addEventListener('input', () => {
			const normalized = normalizeColorPaletteName(nameInput.value);
			if (!normalized) {
				setInvalid(true, 'name');
				return;
			}
			setInvalid(false, 'name');
			this.updateColorPaletteEntry(entry.id, { name: normalized });
			setAccessibleLabelWithoutTooltip(
				swatchButton,
				t('settings', 'colorPaletteSwatchLabel', { name: normalized }),
			);
			scheduleSave();
		});
		nameInput.addEventListener('blur', () => {
			const normalized = normalizeColorPaletteName(nameInput.value);
			if (normalized) {
				nameInput.value = normalized;
			}
		});
		nameInput.addEventListener('keydown', event => {
			if (event.key === 'Enter') {
				event.preventDefault();
				nameInput.blur();
			}
		});
	}

	private getColorPaletteEntry(id: string): ColorPaletteEntry | null {
		const palette = localizeColorPaletteNames(this.settings.colorPalette);
		return palette.find(entry => entry.id === id) ?? null;
	}

	private applyColorPaletteSwatch(element: HTMLElement, hex: string): void {
		element.style.setProperty('--operon-color-palette-swatch', hex);
		element.style.backgroundColor = hex;
	}

	private updateColorPaletteEntry(id: string, patch: Partial<Pick<ColorPaletteEntry, 'name' | 'hex'>>): void {
		const palette = normalizeColorPalette(this.settings.colorPalette);
		const index = palette.findIndex(entry => entry.id === id);
		if (index < 0) return;
		palette[index] = {
			...palette[index],
			...patch,
		};
		this.settings.colorPalette = palette;
	}

	private confirmColorPaletteReset(): void {
		scopeSettingsModal(new ConfirmActionModal(this.app, {
			title: t('settings', 'colorPaletteResetTitle'),
			message: t('settings', 'colorPaletteResetMessage'),
			confirmText: t('settings', 'colorPaletteResetConfirm'),
			cancelText: t('buttons', 'cancel'),
			danger: true,
		}, confirmed => {
			if (!confirmed) return;
				runSettingsAsync('settings color palette reset failed', async () => {
					this.settings.colorPalette = cloneDefaultColorPalette();
					await this.saveSettings();
				new Notice(t('settings', 'colorPaletteResetNotice'));
				this.redisplayPreservingScroll();
			});
		}), true).open();
	}

	private renderMobileTaskEditorTab(containerEl: HTMLElement): void {
		this.renderBoundToggleSetting(containerEl, t('settings', 'taskEditorUseMobileLayout'), t('settings', 'taskEditorUseMobileLayoutDesc'), 'taskEditorUseMobileLayout');
		const title = t('settings', 'taskEditorMobileCoreTools');
		const sectionEl = renderNativeSettingsGroupedSection(
			containerEl,
			title,
			undefined,
			this.buildNativeSettingsDocsAction(title, 'DOCS-101 Mobile General'),
		);
		this.applyInterfaceIconListSectionStyle(sectionEl);
		this.renderTaskEditorMobileCoreToolSettingsSection(sectionEl);
		this.markSettingsSearchSectionTarget(sectionEl, 'ui.taskEditorMobileCoreTools');
		const workflowPickersTitle = t('settings', 'taskEditorWorkflowPickers');
		const propertiesSectionEl = renderNativeSettingsGroupedSection(
			containerEl,
			workflowPickersTitle,
			undefined,
			this.buildNativeSettingsDocsAction(workflowPickersTitle, 'DOCS-062 Field pickers overview'),
		);
		this.applyInterfaceIconListSectionStyle(propertiesSectionEl);
		this.renderTaskEditorWorkflowPickerSettingsSection(propertiesSectionEl);
		this.markSettingsSearchSectionTarget(propertiesSectionEl, 'ui.taskEditorWorkflowPickers');
	}

	private renderProjectSerialSettings(containerEl: HTMLElement): void {
		const sectionWrapperEl = containerEl.createDiv('operon-native-settings-section operon-project-serials-setting');
		sectionWrapperEl.createEl('p', {
			text: t('settings', 'projectSerialsDesc'),
			cls: 'operon-native-settings-section-desc',
		});
		this.markSettingsSearchSectionTarget(sectionWrapperEl, 'automation.projectSerials');

		const sectionEl = sectionWrapperEl.createDiv('operon-native-settings-section-card operon-project-serials-section-body');
		const listEl = sectionEl.createDiv('operon-project-serials-list');
		const addRowEl = sectionEl.createDiv('operon-project-serials-add-row');
		let prefixDraft = '';
		let parentDraft = '';
		let editingScopeId: string | null = null;
		let prefixEditDraft = '';

		const formatScopePreview = (scope: ProjectSerialScope, draftPrefix?: string): string => {
			const summary = this.storage.projectSerials.getSummary(scope.id);
			const prefix = draftPrefix ? normalizeProjectSerialPrefix(draftPrefix) : scope.prefix;
			if (!prefix) return summary?.formatPreview ?? formatProjectSerialLabel(scope.prefix, 1, 1);
			const maxAssignedNumber = summary?.maxAssignedNumber ?? 1;
			return formatProjectSerialLabel(prefix, Math.max(1, maxAssignedNumber), maxAssignedNumber);
		};

		const cancelPrefixEdit = (): void => {
			editingScopeId = null;
			prefixEditDraft = '';
			render();
		};

		const savePrefixEdit = async (scope: ProjectSerialScope): Promise<void> => {
			const renamed = await this.renameProjectSerialScope(scope, prefixEditDraft);
			if (!renamed) return;
			editingScopeId = null;
			prefixEditDraft = '';
			render();
		};

		const render = (): void => {
			this.settings.projectSerialScopes = this.getNormalizedProjectSerialScopes();
			const scopes = this.settings.projectSerialScopes;
			listEl.empty();
			if (scopes.length === 0) {
				listEl.createDiv({
					text: t('settings', 'projectSerialsEmpty'),
					cls: 'operon-project-serials-empty',
				});
			}
			for (const scope of scopes) {
				const summary = this.storage.projectSerials.getSummary(scope.id);
				const isEditing = editingScopeId === scope.id;
				const rowEl = listEl.createDiv({
					cls: `operon-project-serial-row${isEditing ? ' is-editing' : ''}`,
				});
				const mainEl = rowEl.createDiv('operon-project-serial-row-main');
				let previewEl: HTMLElement | null = null;
				if (isEditing) {
					const prefixInput = mainEl.createEl('input', {
						cls: 'operon-project-serial-input operon-project-serial-prefix-edit operon-settings-input-short',
						attr: {
							type: 'text',
							autocomplete: 'off',
							spellcheck: 'false',
							maxlength: '5',
						},
					});
					prefixInput.value = prefixEditDraft;
					setAccessibleLabelWithoutTooltip(prefixInput, t('settings', 'projectSerialPrefix'));
					prefixInput.addEventListener('input', () => {
						prefixEditDraft = prefixInput.value;
						if (previewEl) previewEl.setText(formatScopePreview(scope, prefixEditDraft));
					});
					prefixInput.addEventListener('keydown', event => {
						if (event.key === 'Enter') {
							event.preventDefault();
							void savePrefixEdit(scope);
						} else if (event.key === 'Escape') {
							event.preventDefault();
							cancelPrefixEdit();
						}
					});
					prefixInput.focus();
					prefixInput.select();
				} else {
					mainEl.createSpan({
						cls: 'operon-project-serial-row-prefix',
						text: scope.prefix,
					});
				}
				mainEl.createSpan({
					cls: 'operon-project-serial-row-parent',
					text: scope.parentOperonId,
				});
				const metaEl = rowEl.createDiv('operon-project-serial-row-meta');
				metaEl.createSpan({
					cls: 'operon-project-serial-row-count',
					text: t('settings', 'projectSerialActiveTaskCount', {
						count: String(summary?.activeTaskCount ?? 0),
					}),
				});
				previewEl = metaEl.createSpan({
					cls: 'operon-project-serial-row-preview',
					text: formatScopePreview(scope, isEditing ? prefixEditDraft : undefined),
				});
				const actionsEl = rowEl.createDiv('operon-project-serial-row-actions');
				if (isEditing) {
					const saveButton = actionsEl.createEl('button', {
						cls: 'operon-settings-icon-action-button operon-project-serial-save',
						attr: { type: 'button' },
					});
					setIcon(saveButton, 'check');
					setAccessibleLabelWithoutTooltip(saveButton, `${t('settings', 'saveProjectSerialPrefix')}: ${scope.prefix}`);
					saveButton.addEventListener('click', settingsAsyncHandler('settings project serial prefix save failed', async () => {
						await savePrefixEdit(scope);
					}));
					const cancelButton = actionsEl.createEl('button', {
						cls: 'operon-settings-icon-action-button operon-project-serial-cancel',
						attr: { type: 'button' },
					});
					setIcon(cancelButton, 'x');
					setAccessibleLabelWithoutTooltip(cancelButton, `${t('settings', 'cancelProjectSerialPrefixEdit')}: ${scope.prefix}`);
					cancelButton.addEventListener('click', cancelPrefixEdit);
				} else {
					const editButton = actionsEl.createEl('button', {
						cls: 'operon-settings-icon-action-button operon-project-serial-edit',
						attr: { type: 'button' },
					});
					setIcon(editButton, 'pencil');
					setAccessibleLabelWithoutTooltip(editButton, `${t('settings', 'editProjectSerialPrefix')}: ${scope.prefix}`);
					editButton.addEventListener('click', () => {
						editingScopeId = scope.id;
						prefixEditDraft = scope.prefix;
						render();
					});
					const deleteButton = actionsEl.createEl('button', {
						cls: 'operon-settings-danger-icon-button operon-project-serial-delete',
						attr: { type: 'button' },
					});
					setIcon(deleteButton, 'trash-2');
					setAccessibleLabelWithoutTooltip(deleteButton, `${t('settings', 'deleteProjectSerial')}: ${scope.prefix}`);
					deleteButton.addEventListener('click', settingsAsyncHandler('settings project serial delete failed', async () => {
						await this.deleteProjectSerialScope(scope);
						render();
					}));
				}
			}

			addRowEl.empty();
			const prefixInput = addRowEl.createEl('input', {
				cls: 'operon-project-serial-input operon-project-serial-prefix-input operon-settings-input-short',
				attr: {
					type: 'text',
					placeholder: t('settings', 'projectSerialPrefixPlaceholder'),
					autocomplete: 'off',
					spellcheck: 'false',
					maxlength: '5',
				},
			});
			prefixInput.value = prefixDraft;
			setAccessibleLabelWithoutTooltip(prefixInput, t('settings', 'projectSerialPrefix'));
			const parentInput = addRowEl.createEl('input', {
				cls: 'operon-project-serial-input operon-project-serial-parent-input operon-settings-input-long',
				attr: {
					type: 'text',
					placeholder: t('settings', 'projectSerialParentPlaceholder'),
					autocomplete: 'off',
					spellcheck: 'false',
				},
			});
			parentInput.value = parentDraft;
			setAccessibleLabelWithoutTooltip(parentInput, t('settings', 'projectSerialParentOperonId'));
			const addButton = createSettingsAddButton(addRowEl, t('settings', 'addProjectSerial'));

			const updateAddButton = (): void => {
				addButton.disabled = !prefixDraft.trim() || !parentDraft.trim();
			};
			const handleInput = (): void => {
				prefixDraft = prefixInput.value;
				parentDraft = parentInput.value;
				updateAddButton();
			};
			const addSerial = async (): Promise<void> => {
				const added = await this.addProjectSerialScope(prefixDraft, parentDraft);
				if (!added) return;
				prefixDraft = '';
				parentDraft = '';
				render();
			};
			prefixInput.addEventListener('input', handleInput);
			parentInput.addEventListener('input', handleInput);
			for (const input of [prefixInput, parentInput]) {
				input.addEventListener('keydown', event => {
					if (event.key !== 'Enter') return;
					event.preventDefault();
					void addSerial();
				});
			}
			addButton.addEventListener('click', settingsAsyncHandler('settings project serial add failed', addSerial));
			updateAddButton();
		};

		render();
	}

	private getNormalizedProjectSerialScopes(): ProjectSerialScope[] {
		const normalizedScopes: ProjectSerialScope[] = [];
		const seenIds = new Set<string>();
		const seenParents = new Set<string>();
		for (const scope of this.settings.projectSerialScopes ?? []) {
			const prefix = normalizeProjectSerialPrefix(scope.prefix);
			const parentOperonId = scope.parentOperonId.trim();
			const id = scope.id.trim();
			if (!id || !prefix || !parentOperonId || seenIds.has(id) || seenParents.has(parentOperonId)) continue;
			normalizedScopes.push({
				id,
				prefix,
				parentOperonId,
				createdAt: scope.createdAt.trim(),
				updatedAt: scope.updatedAt.trim(),
			});
			seenIds.add(id);
			seenParents.add(parentOperonId);
		}
		return normalizedScopes;
	}

	private async addProjectSerialScope(prefixInput: string, parentInput: string): Promise<boolean> {
		if (!this.indexer) {
			new Notice(t('settings', 'projectSerialIndexerUnavailable'));
			return false;
		}
		const prefix = normalizeProjectSerialPrefix(prefixInput);
		if (!prefix) {
			new Notice(t('settings', 'projectSerialInvalidPrefix'));
			return false;
		}
		const parentOperonId = parentInput.trim();
		if (!parentOperonId || !this.indexer.getTask(parentOperonId)) {
			new Notice(t('settings', 'projectSerialParentNotFound'));
			return false;
		}
		const scopes = this.getNormalizedProjectSerialScopes();
		if (scopes.some(scope => scope.parentOperonId === parentOperonId)) {
			new Notice(t('settings', 'projectSerialDuplicateParent'));
			return false;
		}
		const now = new Date().toISOString();
		const candidate: ProjectSerialScope = {
			id: createProjectSerialScopeId(scopes.map(scope => scope.id)),
			prefix,
			parentOperonId,
			createdAt: now,
			updatedAt: now,
		};
		const preview = previewProjectSerialScopeAdd({
			scopes,
			candidate,
			tasks: this.indexer.getAllTasks(),
		});
		if ((preview.duplicatePrefixScopeCount > 0 || preview.overlappingScopeCount > 0) && !await this.confirmAddProjectSerialScope(candidate, preview)) {
			return false;
		}
		this.settings.projectSerialScopes = [...scopes, candidate];
		await this.saveProjectSerialSettings();
		return true;
	}

	private async renameProjectSerialScope(scope: ProjectSerialScope, prefixInput: string): Promise<boolean> {
		const prefix = normalizeProjectSerialPrefix(prefixInput);
		if (!prefix) {
			new Notice(t('settings', 'projectSerialInvalidPrefix'));
			return false;
		}
		const scopes = this.getNormalizedProjectSerialScopes();
		const currentScope = scopes.find(candidate => candidate.id === scope.id);
		if (!currentScope) return false;
		if (prefix === currentScope.prefix) return true;
		const duplicatePrefixScopeCount = scopes.filter(candidate =>
			candidate.id !== currentScope.id && candidate.prefix.toLocaleLowerCase() === prefix.toLocaleLowerCase()
		).length;
		if (duplicatePrefixScopeCount > 0 && !await this.confirmRenameProjectSerialScope(prefix, duplicatePrefixScopeCount)) {
			return false;
		}
		const now = new Date().toISOString();
		this.settings.projectSerialScopes = scopes.map(candidate => candidate.id === currentScope.id
			? {
				id: currentScope.id,
				prefix,
				parentOperonId: currentScope.parentOperonId,
				createdAt: currentScope.createdAt,
				updatedAt: now,
			}
			: candidate);
		await this.saveProjectSerialSettings();
		return true;
	}

	private async deleteProjectSerialScope(scope: ProjectSerialScope): Promise<void> {
		if (!this.indexer) {
			new Notice(t('settings', 'projectSerialIndexerUnavailable'));
			return;
		}
		const scopes = this.getNormalizedProjectSerialScopes();
		const preview = previewProjectSerialScopeDelete({
			scopes,
			scopeId: scope.id,
			tasks: this.indexer.getAllTasks(),
		});
		if (!await this.confirmDeleteProjectSerialScope(scope, preview)) return;
		this.settings.projectSerialScopes = scopes.filter(candidate => candidate.id !== scope.id);
		await this.saveProjectSerialSettings();
	}

	private async saveProjectSerialSettings(): Promise<void> {
		await this.persistSettingsOnly();
		const result = await this.storage.projectSerials.reconcile(
			this.settings.projectSerialScopes,
			this.indexer?.getAllTasks() ?? [],
			new Date().toISOString(),
		);
		if (result.capacityBlockedScopeIds.length > 0) {
			new Notice(t('notifications', 'projectSerialCapacityReached'));
		}
		this.notifySettingsChanged();
		this.applyPendingSettingsChange();
	}

	private async confirmAddProjectSerialScope(
		scope: ProjectSerialScope,
		preview: ReturnType<typeof previewProjectSerialScopeAdd>,
	): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'projectSerialAddConfirmTitle', { prefix: scope.prefix }),
				message: this.buildProjectSerialAddConfirmMessage(preview),
				confirmText: t('settings', 'addProjectSerial'),
				cancelText: t('buttons', 'cancel'),
			}, resolve), true).open();
		});
	}

	private async confirmDeleteProjectSerialScope(
		scope: ProjectSerialScope,
		preview: ReturnType<typeof previewProjectSerialScopeDelete>,
	): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'projectSerialDeleteConfirmTitle', { prefix: scope.prefix }),
				message: this.buildProjectSerialDeleteConfirmMessage(preview),
				confirmText: t('settings', 'deleteProjectSerial'),
				cancelText: t('buttons', 'cancel'),
				danger: true,
			}, resolve), true).open();
		});
	}

	private async confirmRenameProjectSerialScope(prefix: string, duplicatePrefixScopeCount: number): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'projectSerialRenameConfirmTitle', { prefix }),
				message: t('settings', 'projectSerialRenameDuplicatePrefixConfirm', {
					count: String(duplicatePrefixScopeCount),
				}),
				confirmText: t('settings', 'saveProjectSerialPrefix'),
				cancelText: t('buttons', 'cancel'),
			}, resolve), true).open();
		});
	}

	private buildProjectSerialAddConfirmMessage(preview: ReturnType<typeof previewProjectSerialScopeAdd>): string {
		const lines: string[] = [];
		if (preview.duplicatePrefixScopeCount > 0) {
			lines.push(t('settings', 'projectSerialDuplicatePrefixConfirm', {
				count: String(preview.duplicatePrefixScopeCount),
			}));
		}
		if (preview.overlappingScopeCount > 0) {
			lines.push(t('settings', 'projectSerialOverlapConfirm', {
				count: String(preview.overlappingScopeCount),
			}));
		}
		lines.push(t('settings', 'projectSerialChangeCountConfirm', {
			count: String(preview.visibleSerialChangeCount),
		}));
		if (preview.nestedTaskCount > 0) {
			lines.push(t('settings', 'projectSerialNestedRemainConfirm', {
				count: String(preview.nestedTaskCount),
			}));
		}
		return lines.join('\n');
	}

	private buildProjectSerialDeleteConfirmMessage(preview: ReturnType<typeof previewProjectSerialScopeDelete>): string {
		const lines = [
			t('settings', 'projectSerialDeleteLossConfirm', {
				count: String(preview.serialLossCount),
			}),
		];
		if (preview.visibleSerialChangeCount > 0) {
			lines.push(t('settings', 'projectSerialChangeCountConfirm', {
				count: String(preview.visibleSerialChangeCount),
			}));
		}
		if (preview.nestedTaskCount > 0) {
			lines.push(t('settings', 'projectSerialNestedRemainConfirm', {
				count: String(preview.nestedTaskCount),
			}));
		}
		lines.push(t('settings', 'projectSerialDeleteAssignmentsConfirm'));
		return lines.join('\n');
	}

	private getChildTaskInheritanceStatusPipelineOptions(): DropdownSettingOption<ChildTaskInheritanceStatusPipelineSource>[] {
		return [
			{ value: 'parent', label: t('settings', 'childTaskInheritanceStatusPipelineParent') },
			{ value: 'default', label: t('settings', 'childTaskInheritanceStatusPipelineDefault') },
		];
	}

	private renderParentChildTaskInheritanceSettings(containerEl: HTMLElement): void {
		const isSearchRender = containerEl.hasClass('operon-settings-search-bounded-render');
		if (isSearchRender) {
			containerEl.addClass('operon-parent-child-inheritance-render-host');
		}
		const sectionWrapperEl = containerEl.createDiv('operon-native-settings-section operon-parent-child-inheritance-setting');
		sectionWrapperEl.createEl('p', {
			text: t('settings', 'parentChildTaskInheritanceDesc'),
			cls: 'operon-native-settings-section-desc',
		});
		this.markSettingsSearchSectionTarget(sectionWrapperEl, 'automation.parentChildTaskInheritance');

		const sectionEl = sectionWrapperEl.createDiv('operon-native-settings-section-card operon-parent-child-inheritance-section-body');

		const listEl = sectionEl.createDiv('operon-parent-child-inheritance-list');
		const addRowEl = sectionEl.createDiv('operon-parent-child-inheritance-add-row');
		parentChildInheritanceSearchInstanceId += 1;
		const searchListId = `operon-parent-child-inheritance-results-${parentChildInheritanceSearchInstanceId}`;
		const searchOptionIdPrefix = `${searchListId}-option`;

		let query = '';
		let selectedKey = '';
		let activeResultIndex = 0;

		const saveInheritanceFields = async (): Promise<void> => {
			this.settings.childTaskInheritanceFields = normalizeChildTaskInheritanceFields(
				this.settings.childTaskInheritanceFields,
				this.settings.keyMappings,
			);
			await this.saveSettings();
		};

		const getOption = (key: string): ChildTaskInheritanceFieldOption | null => {
			return this.getParentChildTaskInheritanceFieldOptions().find(option => option.key === key) ?? null;
		};

		const render = (): void => {
			this.settings.childTaskInheritanceFields = normalizeChildTaskInheritanceFields(
				this.settings.childTaskInheritanceFields,
				this.settings.keyMappings,
			);
			const selectedKeys = new Set(this.settings.childTaskInheritanceFields);
			listEl.empty();
			for (const fieldKey of this.settings.childTaskInheritanceFields) {
				const option = getOption(fieldKey);
				if (!option) continue;
				const rowEl = listEl.createDiv('operon-parent-child-inheritance-row');
				const iconEl = rowEl.createSpan('operon-parent-child-inheritance-row-icon');
				setIcon(iconEl, option.icon);
				rowEl.createSpan({
					cls: 'operon-parent-child-inheritance-row-label',
					text: option.label,
				});
				rowEl.createSpan({
					cls: 'operon-parent-child-inheritance-row-key',
					text: `{{${option.key}:: }}`,
				});
				const removeButton = rowEl.createEl('button', {
					cls: 'operon-parent-child-inheritance-remove',
					attr: { type: 'button' },
				});
				setIcon(removeButton, 'trash-2');
				setAccessibleLabelWithoutTooltip(removeButton, `${t('settings', 'removeParentChildInheritanceField')}: ${option.label}`);
				removeButton.addEventListener('click', settingsAsyncHandler('settings parent-child inheritance remove failed', async () => {
					this.settings.childTaskInheritanceFields = this.settings.childTaskInheritanceFields.filter(key => key !== fieldKey);
					await saveInheritanceFields();
					render();
				}));
			}
			if (this.settings.childTaskInheritanceFields.length === 0) {
				listEl.createDiv({
					text: t('settings', 'parentChildTaskInheritanceEmpty'),
					cls: 'operon-parent-child-inheritance-empty',
				});
			}

			addRowEl.empty();
			const inputWrapEl = addRowEl.createDiv('operon-parent-child-inheritance-search-wrap');
			const inputEl = inputWrapEl.createEl('input', {
				cls: 'operon-parent-child-inheritance-search operon-settings-input-long',
				attr: {
					type: 'text',
					placeholder: t('settings', 'parentChildTaskInheritanceSearchPlaceholder'),
					autocomplete: 'off',
					spellcheck: 'false',
					role: 'combobox',
					'aria-autocomplete': 'list',
					'aria-controls': searchListId,
					'aria-expanded': 'false',
				},
			});
			setAccessibleLabelWithoutTooltip(inputEl, t('settings', 'parentChildTaskInheritanceSearch'));
			inputEl.value = query;
			const resultsEl = inputWrapEl.createDiv('operon-parent-child-inheritance-results');
			resultsEl.id = searchListId;
			resultsEl.setAttribute('role', 'listbox');
			setAccessibleLabelWithoutTooltip(resultsEl, t('settings', 'parentChildTaskInheritanceSearch'));
			const addButton = createSettingsAddButton(addRowEl, t('settings', 'addParentChildInheritanceField'));
			addButton.disabled = true;
			let visibleOptions: ChildTaskInheritanceFieldOption[] = [];

			const selectResult = (option: ChildTaskInheritanceFieldOption): void => {
				selectedKey = option.key;
				query = option.label;
				inputEl.value = query;
				activeResultIndex = 0;
				renderResults();
			};

			const renderResults = (): void => {
				const normalizedQuery = query.trim().toLocaleLowerCase();
				const availableOptions = this.getParentChildTaskInheritanceFieldOptions()
					.filter(option => !selectedKeys.has(option.key));
				visibleOptions = [];
				resultsEl.empty();
				if (!normalizedQuery || selectedKey) {
					addButton.disabled = !selectedKey;
					inputEl.setAttribute('aria-expanded', 'false');
					inputEl.removeAttribute('aria-activedescendant');
					return;
				}
				if (availableOptions.length === 0) {
					addButton.disabled = true;
					inputEl.setAttribute('aria-expanded', 'true');
					inputEl.removeAttribute('aria-activedescendant');
					resultsEl.createDiv({
						text: t('settings', 'parentChildTaskInheritanceNoAvailableFields'),
						cls: 'operon-parent-child-inheritance-result-empty',
					});
					return;
				}
				visibleOptions = availableOptions
					.filter(option => option.searchText.includes(normalizedQuery))
					.slice(0, 8);
				addButton.disabled = !selectedKey;
				inputEl.setAttribute('aria-expanded', 'true');
				if (visibleOptions.length === 0) {
					inputEl.removeAttribute('aria-activedescendant');
					resultsEl.createDiv({
						text: t('settings', 'parentChildTaskInheritanceNoMatches'),
						cls: 'operon-parent-child-inheritance-result-empty',
					});
					return;
				}
				activeResultIndex = Math.max(0, Math.min(activeResultIndex, visibleOptions.length - 1));
				for (const [index, option] of visibleOptions.entries()) {
					const resultEl = resultsEl.createEl('button', {
						cls: 'operon-parent-child-inheritance-result',
						attr: {
							type: 'button',
							id: `${searchOptionIdPrefix}-${index}`,
							role: 'option',
							'aria-selected': String(index === activeResultIndex),
						},
					});
					resultEl.toggleClass('is-selected', index === activeResultIndex);
					resultEl.dataset.optionIndex = String(index);
					const iconEl = resultEl.createSpan('operon-parent-child-inheritance-result-icon');
					setIcon(iconEl, option.icon);
					resultEl.createSpan({
						cls: 'operon-parent-child-inheritance-result-label',
						text: option.label,
					});
					resultEl.createSpan({
						cls: 'operon-parent-child-inheritance-result-key',
						text: `{{${option.key}:: }}`,
					});
					resultEl.addEventListener('mouseenter', () => {
						if (activeResultIndex === index) return;
						activeResultIndex = index;
						renderResults();
					});
					resultEl.addEventListener('click', () => {
						selectResult(option);
					});
				}
				inputEl.setAttribute('aria-activedescendant', `${searchOptionIdPrefix}-${activeResultIndex}`);
			};

			inputEl.addEventListener('input', () => {
				query = inputEl.value;
				selectedKey = '';
				activeResultIndex = 0;
				renderResults();
			});
			inputEl.addEventListener('keydown', event => {
				if (event.key === 'ArrowDown') {
					if (visibleOptions.length === 0) return;
					event.preventDefault();
					activeResultIndex = Math.min(activeResultIndex + 1, visibleOptions.length - 1);
					renderResults();
					return;
				}
				if (event.key === 'ArrowUp') {
					if (visibleOptions.length === 0) return;
					event.preventDefault();
					activeResultIndex = Math.max(activeResultIndex - 1, 0);
					renderResults();
					return;
				}
				if (event.key !== 'Enter') return;
				if (selectedKey) {
					event.preventDefault();
					addButton.click();
					return;
				}
				const activeOption = visibleOptions[activeResultIndex];
				if (!activeOption) return;
				event.preventDefault();
				selectResult(activeOption);
			});
			addButton.addEventListener('click', settingsAsyncHandler('settings parent-child inheritance add failed', async () => {
				if (!selectedKey || selectedKeys.has(selectedKey)) return;
				this.settings.childTaskInheritanceFields = [...this.settings.childTaskInheritanceFields, selectedKey];
				query = '';
				selectedKey = '';
				await saveInheritanceFields();
				render();
			}));
			renderResults();
		};

		render();
	}

	private getParentChildTaskInheritanceFieldOptions(): ChildTaskInheritanceFieldOption[] {
		const options: ChildTaskInheritanceFieldOption[] = [];
		for (const canonical of CANONICAL_KEY_ORDER) {
			if (!isChildTaskInheritanceEligibleFieldKey(canonical.name, this.settings.keyMappings)) continue;
			const mapping = this.settings.keyMappings.find(candidate => candidate.canonicalKey === canonical.name);
			const label = mapping?.visiblePropertyName?.trim() || canonical.name;
			options.push({
				key: canonical.name,
				label,
				icon: mapping?.icon?.trim() || (TASK_CREATOR_FALLBACK_FIELD_ICONS as Record<string, string>)[canonical.name] || 'circle-dot',
				type: canonical.type,
				searchText: `${label} ${canonical.name} ${canonical.type} ${canonical.description}`.toLocaleLowerCase(),
			});
		}
		options.push({
			key: CHILD_TASK_INHERITANCE_TAGS_KEY,
			label: t('taskEditor', 'tags'),
			icon: (TASK_CREATOR_FALLBACK_FIELD_ICONS as Record<string, string>)[CHILD_TASK_INHERITANCE_TAGS_KEY] || 'tags',
			type: 'list',
			searchText: `${t('taskEditor', 'tags')} ${CHILD_TASK_INHERITANCE_TAGS_KEY} list`.toLocaleLowerCase(),
		});
		for (const mapping of getManagedCustomFieldMappings(this.settings.keyMappings, { includeCheckbox: true })) {
			if (mapping.canonicalKey === CHILD_TASK_INHERITANCE_TAGS_KEY) continue;
			if (!isChildTaskInheritanceEligibleFieldKey(mapping.canonicalKey, this.settings.keyMappings)) continue;
			const label = getCustomFieldLabel(mapping);
			options.push({
				key: mapping.canonicalKey,
				label,
				icon: getCustomFieldIcon(mapping),
				type: mapping.type,
				searchText: `${label} ${mapping.canonicalKey} ${mapping.type} ${mapping.description ?? ''}`.toLocaleLowerCase(),
			});
		}
		return options;
	}

	private renderFileTaskRoutingSettings(containerEl: HTMLElement, selectedKey?: string): void {
		const defaultLocationSection = containerEl.createDiv();
		let removedExcludedFolderConflict = false;
		const pruneExcludedFolderConflicts = (): void => {
			const before = this.settings.excludedFolders ?? [];
			const after = sanitizeExcludedFoldersForFileTasksFolder(
				before,
				this.settings.fileTasksFolder,
				this.settings.fileTaskPipelineLocations.map(rule => rule.folder),
			);
			removedExcludedFolderConflict = after.length !== before.length
				|| after.some((folder, index) => folder !== before[index]);
			this.settings.excludedFolders = after;
		};
		const reindexAfterExcludedFolderPrune = async (): Promise<void> => {
			if (!removedExcludedFolderConflict || !this.indexer) return;
			removedExcludedFolderConflict = false;
			new Notice(t('settings', 'excludedFileTasksFolderRemoved'));
			await this.indexer.fullReindex();
			new Notice(t('notifications', 'indexRebuilt', { count: String(this.indexer.taskCount) }));
		};

		if (!selectedKey || selectedKey === 'fileTasksFolder') {
			this.renderBoundTextSetting(defaultLocationSection, t('settings', 'fileTasksFolder'), t('settings', 'fileTasksFolderDesc'), 'fileTasksFolder', {
				placeholder: t('settings', 'fileTasksFolderPlaceholder'),
				settingClass: 'operon-settings-long-text-setting',
				controlClass: 'operon-settings-input-long',
				normalize: normalizeSettingsFolderPath,
				onBeforeSave: () => {
					pruneExcludedFolderConflicts();
				},
				onAfterChange: () => reindexAfterExcludedFolderPrune(),
				configure: text => {
					new FolderSuggest(this.app, text.inputEl, settingsAsyncHandler('settings file tasks folder selection failed', async (folder) => {
						this.settings.fileTasksFolder = normalizeSettingsFolderPath(folder.path);
						pruneExcludedFolderConflicts();
						await this.saveSettings();
						await reindexAfterExcludedFolderPrune();
					}));
				},
			});
		}

		if (!selectedKey || selectedKey === 'fileTaskPipelineLocations') {
			const pipelineLocationsHeading = new Setting(defaultLocationSection)
				.setName(t('settings', 'fileTaskPipelineLocations'))
				.setDesc(t('settings', 'fileTaskPipelineLocationsDesc'))
				.addExtraButton(this.buildDeclarativeSettingsDocsButton(
					t('settings', 'fileTaskPipelineLocations'),
					'DOCS-037 Pipelines and statuses',
					'operon-native-settings-declarative-docs-action--inline-heading',
				));
			pipelineLocationsHeading.settingEl.addClass('operon-settings-subsection-heading');
			defaultLocationSection.addClass('operon-file-task-pipeline-location-container');
			const pipelineRowsEl = defaultLocationSection.createDiv('operon-file-task-pipeline-location-rows');
			const addRowEl = defaultLocationSection.createDiv('operon-file-task-pipeline-location-add-row');
			addRowEl.addClass('operon-settings-add-row');
			let draft: FileTaskPipelineLocationRule | null = null;
			const saveLocations = async (): Promise<void> => {
				pruneExcludedFolderConflicts();
				await this.saveSettings();
				this.applyPendingSettingsChange();
				await reindexAfterExcludedFolderPrune();
			};
			this.renderPipelineFolderRuleList({
				rowsEl: pipelineRowsEl,
				addRowEl,
				getRules: () => this.settings.fileTaskPipelineLocations,
				setRules: rules => { this.settings.fileTaskPipelineLocations = rules; },
				getDraft: () => draft,
				setDraft: next => { draft = next; },
				allowIncompleteRules: true,
				idPrefix: 'operon-file-task-pipeline-location-creation',
				folderPlaceholder: t('settings', 'fileTasksFolderPlaceholder'),
				addLabel: t('settings', 'addFileTaskPipelineLocation'),
				save: saveLocations,
			});
		}
		if (!selectedKey || selectedKey === 'moveConvertedNotesToPipelineLocation') {
			this.renderBoundToggleSetting(
				defaultLocationSection,
				t('settings', 'moveConvertedNotesToPipelineLocation'),
				t('settings', 'moveConvertedNotesToPipelineLocationDesc'),
				'moveConvertedNotesToPipelineLocation',
				{ onAfterChange: () => this.applyPendingSettingsChange() },
			);
		}

	}

	private renderFileTaskParentRoutingSettings(containerEl: HTMLElement, selectedKey?: string): void {
		const placementSection = containerEl;

		if (!selectedKey || selectedKey === 'fileTaskParentInlineTargetMode') {
			this.renderBoundDropdownSetting(placementSection, t('settings', 'fileTaskInlineParentTargetMode'), t('settings', 'fileTaskInlineParentTargetModeDesc'), 'fileTaskParentInlineTargetMode', {
				value: this.settings.fileTaskParentInlineTargetMode,
				dropdownOptions: [
					{ value: 'same-folder', label: t('settings', 'fileTaskInlineParentTargetSameFolder') },
					{ value: 'default', label: t('settings', 'fileTaskParentTargetDefault') },
				],
			});
		}

		if (!selectedKey || selectedKey === 'fileTaskParentFileTargetMode') {
			this.renderBoundDropdownSetting(placementSection, t('settings', 'fileTaskFileParentTargetMode'), t('settings', 'fileTaskFileParentTargetModeDesc'), 'fileTaskParentFileTargetMode', {
				value: this.settings.fileTaskParentFileTargetMode,
				dropdownOptions: [
					{ value: 'same-folder', label: t('settings', 'fileTaskFileParentTargetSameFolder') },
					{ value: 'default', label: t('settings', 'fileTaskParentTargetDefault') },
				],
			});
		}
	}

	private renderFileCreationDefaultsSection(containerEl: HTMLElement, selectedKey?: string): void {
		this.renderNewFileTaskCreationDefaultSettings(containerEl, selectedKey);
	}

	private renderFileTemplatesSection(containerEl: HTMLElement): void {
		this.renderFileTaskTemplateSettings(containerEl);
	}

	private renderFileTaskDisplaySettings(containerEl: HTMLElement, selectedKey?: string): void {
		containerEl.addClass?.('operon-file-task-display-settings');
		if (!selectedKey || selectedKey === 'fileTaskDisplayTitleEnabled') {
			this.renderBoundToggleSetting(
				containerEl,
				t('settings', 'fileTaskDisplayTitleEnabled'),
				t('settings', 'fileTaskDisplayTitleEnabledDesc'),
				'fileTaskDisplayTitleEnabled',
				{ onAfterChange: () => this.redisplayPreservingScroll() },
			);
		}
		if (!this.settings.fileTaskDisplayTitleEnabled) return;
		if (!selectedKey || selectedKey === 'fileTaskDisplayTitleChangeMode') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'fileTaskDisplayTitleChangeMode'),
				t('settings', 'fileTaskDisplayTitleChangeModeDesc'), 'fileTaskDisplayTitleChangeMode', {
					value: this.settings.fileTaskDisplayTitleChangeMode,
					dropdownOptions: [
						{ value: 'keep', label: t('settings', 'fileTaskDisplayTitleChangeModeKeep') },
						{ value: 'ask', label: t('settings', 'fileTaskDisplayTitleChangeModeAsk') },
						{ value: 'auto', label: t('settings', 'fileTaskDisplayTitleChangeModeAuto') },
					],
					onAfterChange: () => this.redisplayPreservingScroll(),
				});
		}
		if (!selectedKey || selectedKey === 'fileTaskFilenameRule') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'fileTaskFilenameRule'),
				t('settings', 'fileTaskFilenameRuleDesc'), 'fileTaskFilenameRule', {
					value: this.settings.fileTaskFilenameRule.preset,
					dropdownOptions: [
						{ value: 'same', label: t('settings', 'fileTaskFilenameRuleSame') },
						{ value: 'kebab', label: t('settings', 'fileTaskFilenameRuleKebab') },
						{ value: 'snake', label: t('settings', 'fileTaskFilenameRuleSnake') },
					],
				});
		}
	}

	private renderFileConversionSection(containerEl: HTMLElement, selectedKey?: string): void {
		if (!selectedKey || selectedKey === 'inlineToFileTaskMovePlainCheckboxes') {
			this.renderBoundToggleSetting(
				containerEl,
				t('settings', 'inlineToFileTaskMovePlainCheckboxes'),
				t('settings', 'inlineToFileTaskMovePlainCheckboxesDesc'),
				'inlineToFileTaskMovePlainCheckboxes',
			);
		}
		if (!selectedKey || selectedKey === 'inlineToFileTaskSourceDisposition') {
			this.renderBoundDropdownSetting(
				containerEl,
				t('settings', 'inlineToFileTaskSourceDisposition'),
				t('settings', 'inlineToFileTaskSourceDispositionDesc'),
				'inlineToFileTaskSourceDisposition',
				{
					value: this.settings.inlineToFileTaskSourceDisposition,
					dropdownOptions: [
						{ value: 'keep-link', label: t('settings', 'inlineToFileTaskSourceDispositionKeepLink') },
						{ value: 'remove-inline-task', label: t('settings', 'inlineToFileTaskSourceDispositionRemoveTask') },
					],
				},
			);
		}
	}

	private renderInlineTaskRoutingSettings(containerEl: HTMLElement, selectedKey?: string): void {
		const defaultLocationSection = containerEl;
		const dailyNotesAvailable = isPeriodicNoteKindAvailable(
			'daily',
			this.settings,
			isDailyNotesCoreAvailable(this.app),
		);
		const effectiveInlineTaskSaveMode = resolveEffectiveInlineTaskSaveMode(this.settings, dailyNotesAvailable);

		if (!selectedKey || selectedKey === 'inlineTaskSaveMode') {
			this.renderBoundDropdownSetting(defaultLocationSection, t('settings', 'inlineTaskDefaultSavePath'), t('settings', 'inlineTaskDefaultSavePathDesc'), 'inlineTaskSaveMode', {
				value: effectiveInlineTaskSaveMode,
				dropdownOptions: [
					{ value: 'daily-notes', label: t('settings', 'inlineTaskSavePathDailyNotes') },
					{ value: 'weekly-notes', label: t('settings', 'inlineTaskSavePathWeeklyNotes') },
					{ value: 'specific-file', label: t('settings', 'inlineTaskSavePathSpecificFile') },
					{ value: 'active-file', label: t('settings', 'inlineTaskSavePathActiveFile') },
					{ value: 'ask-every-time', label: t('settings', 'inlineTaskSavePathAskEveryTime') },
				],
				normalize: value => value,
				onBeforeSave: value => {
					this.settings.inlineTaskUseDailyNote = value === 'daily-notes';
				},
				onAfterChange: () => {
					this.redisplayPreservingScroll();
				},
			});
		}

		if ((!selectedKey || selectedKey === 'inlineTaskTargetFile') && effectiveInlineTaskSaveMode === 'specific-file') {
			this.renderBoundTextSetting(defaultLocationSection, t('settings', 'inlineTaskTargetFile'), t('settings', 'inlineTaskTargetFileDesc'), 'inlineTaskTargetFile', {
				placeholder: DEFAULT_INLINE_TASK_TARGET_FILE,
				settingClass: 'operon-settings-long-text-setting',
				controlClass: 'operon-settings-input-long',
				configure: text => {
					new FileSuggest(this.app, text.inputEl, settingsAsyncHandler('settings inline target file selection failed', async (file) => {
						this.settings.inlineTaskTargetFile = file.path;
						await this.saveSettings();
					}));
				},
			});
		}

		if ((!selectedKey || selectedKey === 'inlineTaskSpecificFileHeading') && effectiveInlineTaskSaveMode === 'specific-file') {
			this.renderBoundTextSetting(defaultLocationSection, t('settings', 'inlineTaskSpecificFileHeading'),
				t('settings', 'inlineTaskSpecificFileHeadingDesc'), 'inlineTaskSpecificFileHeading', {
					normalize: normalizeSpecificFileHeading,
					settingClass: 'operon-settings-long-text-setting',
					controlClass: 'operon-settings-input-long',
				});
		}

		const inlineHeadingActive = effectiveInlineTaskSaveMode === 'daily-notes'
			|| effectiveInlineTaskSaveMode === 'active-file'
			|| effectiveInlineTaskSaveMode === 'ask-every-time';
		if ((!selectedKey || selectedKey === 'inlineTaskHeading') && inlineHeadingActive) {
			renderTextSetting({
				containerEl: defaultLocationSection,
				name: t('settings', 'inlineTaskHeading'),
				desc: t('settings', 'inlineTaskHeadingDesc'),
				value: this.settings.inlineTaskHeading,
				placeholder: DEFAULT_INLINE_TASK_HEADING_KEYWORD,
				settingClass: 'operon-settings-long-text-setting',
				controlClass: 'operon-settings-input-long',
				configure: text => {
					text.inputEl.addEventListener('blur', settingsAsyncHandler('settings inline task heading keyword blur failed', async () => {
						const normalized = normalizeInlineTaskHeadingKeyword(text.inputEl.value);
						this.settings.inlineTaskHeading = normalized;
						if (text.inputEl.value !== normalized) text.setValue(normalized);
						await this.saveSettings();
					}));
				},
				onChange: async (value) => {
					this.settings.inlineTaskHeading = value;
					await this.saveSettings();
				},
			});
		}

	}

	private renderInlineTaskParentRoutingSettings(containerEl: HTMLElement, selectedKey?: string): void {
		const placementSection = containerEl;

		if (!selectedKey || selectedKey === 'inlineTaskParentInlineTargetMode') {
			this.renderBoundDropdownSetting(placementSection, t('settings', 'inlineParentTaskTargetMode'), t('settings', 'inlineParentTaskTargetModeDesc'), 'inlineTaskParentInlineTargetMode', {
				value: this.settings.inlineTaskParentInlineTargetMode,
				dropdownOptions: [
					{ value: 'below-parent', label: t('settings', 'inlineParentTaskTargetBelowParent') },
					{ value: 'default', label: t('settings', 'inlineParentTaskTargetDefault') },
				],
			});
		}

		if (!selectedKey || selectedKey === 'inlineTaskParentFileTargetMode') {
			this.renderBoundDropdownSetting(placementSection, t('settings', 'fileParentTaskTargetMode'), t('settings', 'fileParentTaskTargetModeDesc'), 'inlineTaskParentFileTargetMode', {
				value: this.settings.inlineTaskParentFileTargetMode,
				dropdownOptions: [
					{ value: 'inside-parent-file', label: t('settings', 'fileParentTaskTargetInsideParentFile') },
					{ value: 'default', label: t('settings', 'fileParentTaskTargetDefault') },
				],
				onAfterChange: () => {
					this.redisplayPreservingScroll();
				},
			});
		}

		const parentFileHeadingActive = this.settings.inlineTaskParentFileTargetMode === 'inside-parent-file' || this.settings.keepInlineTasksWithParent;
		if ((!selectedKey || selectedKey === 'inlineTaskParentFileHeadingKeyword') && parentFileHeadingActive) {
			renderTextSetting({
				containerEl: placementSection,
				name: t('settings', 'parentFileHeadingKeyword'),
				desc: t('settings', 'parentFileHeadingKeywordDesc'),
				value: this.settings.inlineTaskParentFileHeadingKeyword,
				placeholder: DEFAULT_INLINE_TASK_PARENT_FILE_HEADING_KEYWORD,
				settingClass: 'operon-settings-long-text-setting',
				controlClass: 'operon-settings-input-long',
				configure: text => {
					text.inputEl.addEventListener('blur', settingsAsyncHandler('settings parent file heading keyword blur failed', async () => {
						const normalized = normalizeInlineTaskParentFileHeadingKeyword(text.inputEl.value);
						this.settings.inlineTaskParentFileHeadingKeyword = normalized;
						if (text.inputEl.value !== normalized) text.setValue(normalized);
						await this.saveSettings();
					}));
				},
				onChange: async (value) => {
					this.settings.inlineTaskParentFileHeadingKeyword = value;
					await this.saveSettings();
				},
			});
		}

		if (!selectedKey || selectedKey === 'keepInlineTasksWithParent') {
			this.renderBoundToggleSetting(placementSection, t('settings', 'keepInlineTasksWithParent'), t('settings', 'keepInlineTasksWithParentDesc'), 'keepInlineTasksWithParent', {
				rollbackOnSaveError: true,
				onAfterChange: () => this.redisplayPreservingScroll(),
			});
		}
	}

	private renderInlineDailyNoteDefaultsSettings(containerEl: HTMLElement, selectedKey?: string): void {
		if (!selectedKey || selectedKey === 'inlineTaskDailyNoteAddStartDate') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'inlineTaskDailyNoteAddStartDate'), t('settings', 'inlineTaskDailyNoteAddStartDateDesc'), 'inlineTaskDailyNoteAddStartDate');
		}
		if (!selectedKey || selectedKey === 'inlineTaskDailyNoteAddScheduledDate') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'inlineTaskDailyNoteAddScheduledDate'), t('settings', 'inlineTaskDailyNoteAddScheduledDateDesc'), 'inlineTaskDailyNoteAddScheduledDate');
		}
	}

	private readonly tasksConversionSettings = new Map<HTMLElement, () => void>();

	private renderTasksBulkConversion(containerEl: HTMLElement): () => void {
		for (const [host, dispose] of this.tasksConversionSettings) if (host.parentElement === containerEl) dispose();
		new Setting(containerEl).setName(t('settings', 'tasksBulkTitle')).setDesc(t('settings', 'tasksBulkHelp'));
		if (!this.tasksConversionUi?.available()) { containerEl.createEl('p', { text: t('settings', 'tasksBulkUnavailable') }); return () => {}; }
		const host = containerEl.createDiv();
		const dispose = this.tasksConversionUi.mount(host);
		const cleanup = () => { dispose(); this.tasksConversionSettings.delete(host); };
		this.tasksConversionSettings.set(host, cleanup);
		return cleanup;
	}

	private renderInlineConversionSettings(containerEl: HTMLElement, selectedKey?: string): void {
		if (!selectedKey || selectedKey === 'inlineTaskShowTasksEmojiConvertIcon') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'showTasksEmojiConvertIcon'), t('settings', 'showTasksEmojiConvertIconDesc'), 'inlineTaskShowTasksEmojiConvertIcon');
		}
		if (!selectedKey || selectedKey === 'inlineTaskShowPlainCheckboxConvertIcon') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'showPlainCheckboxConvertIcon'), t('settings', 'showPlainCheckboxConvertIconDesc'), 'inlineTaskShowPlainCheckboxConvertIcon');
		}

		if (!selectedKey || selectedKey === 'inlineTaskOpenCreatorBeforeConversion') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'openCreatorBeforeConversion'), t('settings', 'openCreatorBeforeConversionDesc'), 'inlineTaskOpenCreatorBeforeConversion');
		}

	}

	private renderTaskIconSetting(containerEl: HTMLElement, key: string): void {
		if (key === 'taskIconClickAction') {
			const actionSetting = this.renderBoundDropdownSetting(containerEl, t('settings', 'taskIconClickAction'), this.getTaskIconClickActionDescription(), 'taskIconClickAction', {
				value: this.settings.taskIconClickAction,
				dropdownOptions: Object.entries(this.getSettingsSearchDropdownOptions('taskIconClickAction')).map(([value, label]) => ({ value, label })),
				normalize: value => value === 'state' ? 'state' : 'pipeline',
				onAfterChange: () => {
					actionSetting.setDesc(this.getTaskIconClickActionDescription());
					this.applyPendingSettingsChange();
				},
				rollbackOnError: true,
			});
		} else if (key === 'fallbackTaskIconSource') {
			this.renderFallbackTaskIconSourceSetting(containerEl);
		} else if (key === 'taskStatusIconColorSource') {
			this.renderTaskStatusIconColorSourceSetting(containerEl);
		} else {
			const state = key === 'fallbackOpenStateIcon' ? 'open' : key === 'fallbackFinishedStateIcon' ? 'done' : key === 'fallbackCancelledStateIcon' ? 'cancelled' : null;
			if (!state) return;
			this.renderStateIconSetting(containerEl, state, t('settings', key), t('settings', `${key}Desc`));
			containerEl.addClass('operon-settings-search-control');
			containerEl.querySelector('.setting-item')?.addClass('operon-settings-search-control-row');
		}
	}

	private renderFallbackTaskIconSourceSetting(containerEl: HTMLElement): void {
		const setting = renderDropdownSetting<FallbackTaskIconSource>({
			containerEl,
			name: t('settings', 'fallbackTaskIconSource'),
			desc: t('settings', 'fallbackTaskIconSourceDesc'),
			value: this.settings.fallbackTaskIconSource,
			options: [
				{ value: 'pipelineStatusIcon', label: t('settings', 'fallbackTaskIconSourcePipelineStatus') },
				{ value: 'priorityIcon', label: t('settings', 'fallbackTaskIconSourcePriority') },
				{ value: 'stateIcon', label: t('settings', 'fallbackTaskIconSourceState') },
			],
			controlClass: 'operon-fallback-icon-source-dropdown',
			onChange: settingsAsyncHandler('settings fallback task icon source change failed', async (source) => {
				if (this.settings.fallbackTaskIconSource === source) return;
				this.settings.fallbackTaskIconSource = source;
				await this.saveSettings();
			}),
		});
		setting.settingEl.addClass('operon-fallback-icon-source-setting');
		setting.settingEl.dataset.operonSettingsSearchId = 'ui.fallbackTaskIconSource';
		this.markSettingsSearchTarget(setting, 'fallbackTaskIconSource');
	}

	private renderTaskStatusIconColorSourceSetting(containerEl: HTMLElement): void {
		this.renderBoundDropdownSetting(containerEl, t('settings', 'taskStatusIconColorSource'), t('settings', 'taskStatusIconColorSourceDesc'), 'taskStatusIconColorSource', {
			value: this.settings.taskStatusIconColorSource,
			dropdownOptions: [],
			configure: dropdown => {
				addTaskColorSourceOptions(dropdown, TASK_STATUS_ICON_COLOR_SOURCES);
			},
			normalize: value => normalizeTaskStatusIconColorSource(value),
			errorContext: 'settings task status icon color source change failed',
		});
	}

	private configureReminderInAppPreviewSetting(setting: Setting): void {
		setting
			.setName(t('settings', 'reminderInAppPreview'))
			.setDesc(t('settings', 'reminderInAppPreviewDesc'))
			.addButton(button => button.setButtonText(t('settings', 'reminderInAppPreviewButton')).onClick(() => this.previewReminderInOperon()));
	}

	private configureReminderSystemNotificationTestSetting(setting: Setting): void {
		setting
			.setName(t('settings', 'reminderSystemNotificationTest'))
			.setDesc(t('settings', 'reminderSystemNotificationTestDesc'))
			.addButton(button => button
				.setButtonText(t('settings', 'reminderSystemNotificationTestButton'))
				.setDisabled(!this.canPreviewReminderSystemNotification())
				.onClick(() => runSettingsAsync('settings system notification preview failed', async () => {
					if (await this.previewReminderSystemNotification()) return;
					new Notice(this.getReminderSystemNotificationPermissionDescription(this.getReminderSystemNotificationPermissionState()));
				})));
	}

	private canPreviewReminderSystemNotification(): boolean {
		return Platform.isDesktopApp && this.settings.reminderSystemNotificationsEnabled
			&& this.getReminderSystemNotificationPermissionState() === 'granted';
	}

	private configureReminderSoundSetting(soundSetting: Setting): void {
		soundSetting
			.setName(t('settings', 'reminderSound'))
			.setDesc(t('settings', 'reminderSoundDesc'));
		soundSetting.settingEl.addClass('operon-settings-long-text-setting');
		soundSetting.settingEl.addClass('operon-reminder-sound-setting');
		soundSetting.settingEl.dataset.operonSettingsSearchId = 'automation.reminderSoundFilePath';

		let soundText: TextComponent | null = null;
		let testButton: ExtraButtonComponent | null = null;
		let clearButton: ExtraButtonComponent | null = null;
		soundSetting.addText(text => {
			soundText = text;
			text
				.setValue(this.settings.reminderSoundFilePath)
				.setPlaceholder(t('settings', 'reminderSoundPlaceholder'))
				.onChange(value => {
					runSettingsAsync('settings reminder sound save failed', async () => {
						this.settings.reminderSoundFilePath = value.trim();
						await this.saveSettings();
						testButton?.setDisabled(!this.settings.reminderSoundFilePath);
						clearButton?.setDisabled(!this.settings.reminderSoundFilePath);
					});
				});
			text.inputEl.addClass('operon-settings-input-long');
			new FileSuggest(this.app, text.inputEl, () => {}, {
				files: () => this.app.vault.getFiles(),
				filter: isSupportedReminderSoundFile,
			});
		});
		soundSetting.addExtraButton(button => {
			testButton = button;
			button
				.setIcon('volume-2')
				.setDisabled(!this.settings.reminderSoundFilePath.trim())
				.onClick(() => {
					runSettingsAsync('settings reminder sound preview failed', () => this.previewReminderSound());
				});
			applyOperonTooltipToExtraButton(button, t('settings', 'reminderSoundTest'));
		});
		soundSetting.addExtraButton(button => {
			clearButton = button;
			button
				.setIcon('x')
				.setDisabled(!this.settings.reminderSoundFilePath.trim())
				.onClick(() => {
					runSettingsAsync('settings reminder sound clear failed', async () => {
						await this.clearReminderSound();
						soundText?.setValue('');
						testButton?.setDisabled(true);
						clearButton?.setDisabled(true);
					});
				});
			applyOperonTooltipToExtraButton(button, t('settings', 'reminderSoundClear'));
		});
		soundSetting.addButton(button => {
			const updateButton = (forceDownloading = false): void => {
				const status = this.reminderSoundPackManager.getStatus();
				const downloading = forceDownloading || status.activity === 'downloading';
				button.buttonEl.style.display = status.installed ? 'none' : '';
				button
					.setButtonText(t('settings', downloading ? 'reminderSoundPackDownloading' : 'reminderSoundPackDownload'))
					.setDisabled(downloading);
				this.decorateSettingsActionButtonIcon(button.buttonEl, 'download');
			};

			button.onClick(() => {
				updateButton(true);
				runSettingsAsync('settings reminder sound pack download failed', async () => {
					try {
						await this.reminderSoundPackManager.ensurePack();
						new Notice(t('settings', 'reminderSoundPackDownloadSuccess'));
					} catch {
						new Notice(t('settings', 'reminderSoundPackDownloadFailed'));
					} finally {
						updateButton();
					}
				});
			});
			updateButton();
			runSettingsAsync('settings reminder sound pack status refresh failed', async () => {
				await this.reminderSoundPackManager.refreshStatus();
				updateButton();
			});
		});
	}

	private getSettingsOwnerWindow(): Window | undefined {
		return this.containerEl.ownerDocument.defaultView ?? undefined;
	}

	private getReminderSystemNotificationPermissionState(): ReminderSystemNotificationPermissionState {
		if (!Platform.isDesktopApp) return 'mobile';
		return getReminderSystemNotificationPermission(this.getSettingsOwnerWindow());
	}

	private async resolveReminderSystemNotificationsValue(enabled: boolean): Promise<boolean> {
		if (!enabled) return false;
		const state = this.getReminderSystemNotificationPermissionState();
		if (state === 'granted') return true;
		if (state !== 'default') {
			new Notice(this.getReminderSystemNotificationPermissionDescription(state));
			return false;
		}
		const permission = await requestReminderSystemNotificationPermission(this.getSettingsOwnerWindow());
		if (permission === 'granted') return true;
		new Notice(t('settings', 'reminderSystemNotificationsPermissionDenied'));
		return false;
	}

	private getReminderSystemNotificationPermissionDescription(
		state: ReminderSystemNotificationPermissionState,
	): string {
		if (state === 'mobile') return t('settings', 'reminderSystemNotificationPermissionMobileDesc');
		if (state === 'unsupported') return t('settings', 'reminderSystemNotificationPermissionUnsupportedDesc');
		if (state === 'granted') return t('settings', 'reminderSystemNotificationPermissionGrantedDesc');
		if (state === 'denied') return t('settings', 'reminderSystemNotificationPermissionDeniedDesc');
		return t('settings', 'reminderSystemNotificationPermissionDefaultDesc');
	}

	private getReminderSoundPreviewController(): ReminderSoundPreviewController {
		const ownerWindow = this.getSettingsOwnerWindow() ?? window;
		if (!this.reminderSoundPreviewController || this.reminderSoundPreviewOwnerWindow !== ownerWindow) {
			this.reminderSoundPreviewController?.stop();
			this.reminderSoundPreviewController = new ReminderSoundPreviewController(this.app, ownerWindow);
			this.reminderSoundPreviewOwnerWindow = ownerWindow;
		}
		return this.reminderSoundPreviewController;
	}

	private stopReminderSoundPreview(): void {
		this.reminderSoundPreviewRequestId += 1;
		this.reminderSoundPreviewController?.stop();
	}

	private disposeReminderSoundPreview(): void {
		this.stopReminderSoundPreview();
		this.reminderSoundPreviewController = null;
		this.reminderSoundPreviewOwnerWindow = null;
	}

	private async previewReminderSound(): Promise<void> {
		const path = this.settings.reminderSoundFilePath.trim();
		if (!path) {
			this.stopReminderSoundPreview();
			new Notice(t('settings', 'reminderSoundSelectFile'));
			return;
		}
		const requestId = ++this.reminderSoundPreviewRequestId;
		const result = await this.getReminderSoundPreviewController().play(path);
		if (requestId !== this.reminderSoundPreviewRequestId) return;
		if (result === 'missing') {
			new Notice(t('settings', 'reminderSoundMissing'));
		} else if (result === 'unsupported') {
			new Notice(t('settings', 'reminderSoundUnsupported'));
		} else if (result === 'failed') {
			new Notice(t('settings', 'reminderSoundFailed'));
		}
	}

	private async clearReminderSound(): Promise<void> {
		this.stopReminderSoundPreview();
		if (!this.settings.reminderSoundFilePath) return;
		this.settings.reminderSoundFilePath = '';
		await this.saveSettings();
		this.updateNativeSettingsDefinitions();
	}

	private renderInterfaceTaskFinderTab(containerEl: HTMLElement): void {
		const behaviorSection = renderNativeSettingsGroupedSection(containerEl, t('settings', 'taskFinderBehaviorSection'));
		this.renderTaskFinderBehaviorSettingsSection(behaviorSection);
		const results = renderNativeSettingsGroupedSection(containerEl, t('settings', 'taskFinderResultBehaviorSection'));
		results.createEl('p', { cls: 'operon-settings-section-desc', text: t('settings', 'taskFinderResultBehaviorDesc') });
		for (const key of ['taskFinderFileResultBehavior', 'taskFinderInlineResultBehavior'] as const) {
			this.renderBoundDropdownSetting(results, t('settings', key), t('settings', `${key}Desc`), key, {
				value: this.settings[key],
				dropdownOptions: Object.entries(this.getSettingsSearchDropdownOptions(key)).map(([value, label]) => ({ value, label })),
				normalize: value => this.normalizeSettingsSearchDropdownValue(key, value) as OperonSettings[typeof key],
				errorContext: 'settings task finder result behavior change failed',
			});
		}
		this.renderTaskFinderShortcutSettings(containerEl);
	}

	private renderTaskChipsSettingsPageContent(
		pageId: TaskChipsSettingsPageId,
		containerEl: HTMLElement,
		options: { omitNativeTitle?: boolean; singleRow?: InterfaceIconRowSelection } = {},
	): void {
		const meta = TASK_CHIPS_SETTINGS_PAGE_META[pageId];
		const title = t('settings', meta.titleKey);
		const desc = t('settings', meta.descKey);
		const sectionOptions = {
			sectionId: pageId,
			desc,
			omitNativeTitle: options.omitNativeTitle,
			singleRow: options.singleRow,
		};

		if (pageId === 'generalChipSettings') {
			this.renderBoundTextSetting(
				(options.singleRow ? containerEl : this.renderTaskChipsGroupedSection(containerEl, title, sectionOptions)),
				t('settings', 'assigneeImageProperty'), t('settings', 'assigneeImagePropertyDesc'),
				'assigneeImageProperty', {
					placeholder: 'avatar, photo',
					configure: text => { new TextValueSuggest(this.app, text.inputEl, () => collectFileTaskMigrationPropertyKeyCandidates(this.app)); },
				},
			);
		} else if (pageId === 'taskCreatorToolbar') {
			this.renderTaskCreatorToolbarSettingsSection((options.singleRow ? containerEl : this.renderTaskChipsGroupedSection(containerEl, title, sectionOptions)), options.singleRow);
		} else if (pageId === 'inlineTaskChips') {
			this.renderInlineTaskCompactChipSettingsSection((options.singleRow ? containerEl : this.renderTaskChipsGroupedSection(containerEl, title, sectionOptions)), options.singleRow);
		} else if (pageId === 'taskFinderChips') {
			this.renderTaskFinderCompactChipSettingsSection((options.singleRow ? containerEl : this.renderTaskChipsGroupedSection(containerEl, title, sectionOptions)), options.singleRow);
		} else if (pageId === 'filterTaskChips') {
			this.renderFilterTaskCardsSection(containerEl, sectionOptions);
		} else if (pageId === 'taskCardChips') {
 this.renderKanbanTaskCompactChipSettingsSection((options.singleRow ? containerEl : this.renderTaskChipsGroupedSection(containerEl, title, sectionOptions)), 'taskCard', options.singleRow);
		} else if (pageId === 'kanbanTaskChips') {
			this.renderKanbanTaskCompactChipSettingsSection((options.singleRow ? containerEl : this.renderTaskChipsGroupedSection(containerEl, title, sectionOptions)), 'kanbanTask', options.singleRow);
		} else if (pageId === 'taskWikilinkOverlayChips') {
			this.renderTaskWikilinkOverlayCompactChipSettingsSection((options.singleRow ? containerEl : this.renderTaskChipsGroupedSection(containerEl, title, sectionOptions)), options.singleRow);
		}
	}

	private renderTaskChipsGroupedSection(
		containerEl: HTMLElement,
		title: string,
		options: {
			sectionId?: TaskChipsSettingsPageId;
			desc?: string;
			omitNativeTitle?: boolean;
		} = {},
	): HTMLElement {
		const isNativePage = !!containerEl.closest('.operon-settings-native-page-root');
		if (options.omitNativeTitle && isNativePage) {
			const sectionEl = containerEl.createDiv('operon-native-settings-section-card');
			this.applyInterfaceIconListSectionStyle(sectionEl);
			sectionEl.addClass('operon-task-chips-settings-section');
			return sectionEl;
		}

		const sectionEl = renderNativeSettingsGroupedSection(containerEl, title);
		this.applyInterfaceIconListSectionStyle(sectionEl);
		sectionEl.addClass('operon-task-chips-settings-section');
		return sectionEl;
	}

	private applyInterfaceIconListSectionStyle(sectionEl: HTMLElement): void {
		sectionEl.addClass('operon-settings-add-list-section');
		sectionEl.addClass('operon-settings-card-list-section');
		sectionEl.addClass('operon-interface-icon-list-settings-section');
	}

	private renderTaskFinderBehaviorSettingsSection(containerEl: HTMLElement): void {
		type TaskFinderVisibleResultCountOption = '3' | '4' | '5' | '6' | '7' | '8' | '9';
		this.renderBoundDropdownSetting(containerEl, t('settings', 'taskFinderRecentModifiedDays'), t('settings', 'taskFinderRecentModifiedDaysDesc'), 'taskFinderRecentModifiedDays', {
			value: String(this.settings.taskFinderRecentModifiedDays) as '1' | '2' | '3' | '4' | '5' | '6' | '7',
			dropdownOptions: [1, 2, 3, 4, 5, 6, 7].map(days => ({
				value: String(days) as '1' | '2' | '3' | '4' | '5' | '6' | '7',
				label: t('settings', days === 1 ? 'taskFinderRecentModifiedDaysOptionOne' : 'taskFinderRecentModifiedDaysOptionMany', {
					count: String(days),
				}),
			})),
			normalize: value => Math.max(1, Math.min(7, Number(value) || 3)),
			errorContext: 'settings task finder recent modified days change failed',
		});
		this.renderBoundDropdownSetting(containerEl, t('settings', 'taskFinderVisibleResultCount'), t('settings', 'taskFinderVisibleResultCountDesc'), 'taskFinderVisibleResultCount', {
			value: String(this.settings.taskFinderVisibleResultCount) as TaskFinderVisibleResultCountOption,
			dropdownOptions: [3, 4, 5, 6, 7, 8, 9].map(count => ({
				value: String(count) as TaskFinderVisibleResultCountOption,
				label: t('settings', 'taskFinderVisibleResultCountOption', {
					count: String(count),
				}),
			})),
			normalize: value => Math.max(3, Math.min(9, Number(value) || 5)),
			errorContext: 'settings task finder visible result count change failed',
		});
		this.renderBoundToggleSetting(containerEl, t('settings', 'taskFinderRememberLastScopes'), t('settings', 'taskFinderRememberLastScopesDesc'), 'taskFinderRememberLastScopes', {
			errorContext: 'settings task finder remember last scopes change failed',
			onBeforeSave: value => {
				if (value) return;
				this.settings.taskFinderDefaultScope = TASK_FINDER_DEFAULT_SCOPE_ORDER.map((key: TaskFinderDefaultScopeKey) => ({
					key,
					visible: key === 'includeInline' || key === 'includeFile',
				}));
				this.settings.taskFinderSelectedProjectId = '';
			},
		});
	}

	private renderTaskFinderShortcutSettings(containerEl: HTMLElement): void {
		const shortcutSection = renderNativeSettingsGroupedSection(containerEl, t('settings', 'taskFinderHotkeysSection'));
		shortcutSection.addClass('operon-settings-add-list-section');
		shortcutSection.addClass('operon-settings-card-list-section');

		const description = shortcutSection.createEl('p', {
			text: t('settings', 'taskFinderShortcutsDesc'),
		});
		description.addClass('operon-settings-section-desc');
		description.dataset.operonSettingsSearchId = 'ui.taskFinderHotkeys';

		const shortcutsEl = shortcutSection.createDiv('operon-task-finder-shortcut-settings');
		for (const key of TASK_FINDER_DEFAULT_SCOPE_ORDER) {
			this.renderTaskFinderShortcutSetting(shortcutsEl, key);
		}
	}

	private renderTaskFinderShortcutSetting(containerEl: HTMLElement, key: TaskFinderDefaultScopeKey): void {
		const label = this.getTaskFinderScopeLabel(key);
		const defaultShortcut = String(TASK_FINDER_DEFAULT_SCOPE_ORDER.indexOf(key) + 1);
		const currentShortcut = this.settings.taskFinderShortcuts.find(item => item.key === key)?.shortcut ?? '';
		let previewEl: HTMLElement | null = null;
		const formatPreview = (value: string): string => {
			const shortcut = value.trim();
			return shortcut ? `.${shortcut}` : t('settings', 'taskFinderShortcutNone');
		};
		const updatePreview = (value: string): void => {
			if (!previewEl) return;
			const command = formatPreview(value);
			const preview = t('settings', 'taskFinderShortcutPreview', { command });
			const commandStart = preview.indexOf(command);
			previewEl.empty();
			if (commandStart < 0) {
				previewEl.setText(preview);
				return;
			}
			previewEl.appendChild(previewEl.ownerDocument.createTextNode(preview.slice(0, commandStart)));
			previewEl.createSpan({
				text: command,
				cls: 'operon-task-finder-shortcut-preview-command',
			});
			previewEl.appendChild(previewEl.ownerDocument.createTextNode(preview.slice(commandStart + command.length)));
		};

		const setting = new Setting(containerEl)
			.setName(label)
			.addText(text => {
				text.setPlaceholder(defaultShortcut);
				text.setValue(currentShortcut);
				text.inputEl.addClass('operon-settings-input-compact');
				text.inputEl.addClass('operon-task-finder-shortcut-input');
				setAccessibleLabelWithoutTooltip(text.inputEl, label);
				text.inputEl.setAttribute('autocomplete', 'off');
				text.inputEl.setAttribute('autocapitalize', 'off');
				text.inputEl.spellcheck = false;
				previewEl = text.inputEl.ownerDocument.win.createSpan();
				previewEl.className = 'operon-task-finder-shortcut-preview';
				previewEl.setAttribute('aria-hidden', 'true');
				text.inputEl.insertAdjacentElement('beforebegin', previewEl);
				updatePreview(currentShortcut);
				text.inputEl.addEventListener('input', () => {
					updatePreview(text.inputEl.value);
				});

				text.onChange(settingsAsyncHandler('settings task finder shortcut change failed', async (value) => {
					const current = this.settings.taskFinderShortcuts.find(item => item.key === key)?.shortcut ?? '';
					const raw = value.trim();
					if (!raw) {
						this.updateTaskFinderShortcut(key, '');
						await this.saveSettings();
						updatePreview('');
						return;
					}
					const shortcut = normalizeTaskFinderShortcutValue(raw);
					if (!shortcut || shortcut !== raw.toLocaleLowerCase()) {
						text.setValue(current);
						updatePreview(current);
						new Notice(t('settings', 'taskFinderShortcutInvalid'));
						return;
					}
					const duplicate = this.settings.taskFinderShortcuts.find(item =>
						item.key !== key && item.shortcut.trim().toLocaleLowerCase() === shortcut,
					);
					if (duplicate) {
						text.setValue(current);
						updatePreview(current);
						new Notice(t('settings', 'taskFinderShortcutDuplicate', {
							shortcut,
							label: this.getTaskFinderScopeLabel(duplicate.key),
						}));
						return;
					}
					this.updateTaskFinderShortcut(key, shortcut);
					if (value !== shortcut) {
						text.setValue(shortcut);
					}
					updatePreview(shortcut);
					await this.saveSettings();
				}));
			});
		setting.settingEl.addClass('operon-task-finder-shortcut-setting');
		setting.settingEl.addClass('operon-settings-list-card');
	}

	private renderRepeatSeriesYamlPropertyRemovalBody(containerEl: HTMLElement): void {
		if (containerEl.hasClass('operon-settings-search-bounded-render')) {
			containerEl.addClass('operon-repeat-property-cleanup-render-host');
		}
		containerEl.addClass('operon-settings-add-list-section');
		containerEl.addClass('operon-settings-card-list-section');
		const repeatYamlCleanupDescEl = containerEl.createEl('p', {
			text: t('settings', 'repeatYamlPropertyRemovalListDesc'),
			cls: 'operon-settings-muted-block',
		});
		repeatYamlCleanupDescEl.dataset.operonSettingsSearchId = 'automation.repeatYamlCleanup';
		const listEl = containerEl.createDiv('operon-repeat-property-cleanup-list');
		const renderRows = (): void => {
			listEl.empty();
			const rowModels = this.getRepeatSeriesYamlRemovalRowModels();
			if (!rowModels.length) {
				listEl.createEl('p', {
					text: t('settings', 'repeatYamlPropertyRemovalEmpty'),
					cls: 'operon-settings-muted-block',
				});
				return;
			}

			for (const row of rowModels) {
				this.renderRepeatSeriesYamlPropertyRemovalCard(listEl, row, renderRows);
			}
		};

		const addRowEl = containerEl.createDiv('operon-settings-add-row operon-repeat-property-cleanup-add-row');
		const addBtn = createSettingsAddButton(addRowEl, t('settings', 'repeatYamlPropertyRemovalAdd'));
		addBtn.addEventListener('click', () => {
			this.openRepeatSeriesYamlPropertyRemovalModal(null, renderRows);
		});

		renderRows();
	}

	private renderRepeatSeriesYamlPropertyRemovalCard(
		listEl: HTMLElement,
		row: RepeatSeriesYamlRemovalRowModel,
		refresh: () => void,
	): void {
		const card = createSettingsListCard({
			containerEl: listEl,
			icon: 'file-cog',
			title: row.title,
			className: `operon-repeat-property-cleanup-card${row.isMissing ? ' is-missing' : ''}`,
		});

		if (row.isMissing) {
			const pathMetaEl = card.metaEl.createDiv('operon-repeat-property-cleanup-path-row');
			const pathValuesEl = this.createRepeatPropertyCleanupDetailRow(pathMetaEl, 'Path:');
			this.createRepeatPropertyCleanupValueChip({
				containerEl: pathValuesEl,
				icon: 'alert-triangle',
				label: t('settings', 'repeatYamlPropertyRemovalMissingSeries'),
				className: 'operon-repeat-property-cleanup-warning-chip',
			});
		} else if (row.path) {
			const pathMetaEl = card.metaEl.createDiv('operon-repeat-property-cleanup-path-row');
			const pathValuesEl = this.createRepeatPropertyCleanupDetailRow(pathMetaEl, 'Path:');
			this.createRepeatPropertyCleanupValueChip({
				containerEl: pathValuesEl,
				icon: 'file-text',
				label: row.path,
				className: 'operon-repeat-property-cleanup-path-chip',
			});
		}

		const properties = this.normalizeRepeatSeriesYamlRemovalInput(row.rawValue);
		if (properties.length > 0) {
			const propertiesMetaEl = card.metaEl.createDiv('operon-repeat-property-cleanup-property-row');
			const propertyValuesEl = this.createRepeatPropertyCleanupDetailRow(propertiesMetaEl, 'Properties:');
			for (const property of properties) {
				this.createRepeatPropertyCleanupValueChip({
					containerEl: propertyValuesEl,
					icon: 'table-properties',
					label: property,
					className: 'operon-repeat-property-cleanup-property-chip',
				});
			}
		}

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('buttons', 'edit'),
			text: t('buttons', 'edit'),
			tooltip: null,
			wide: true,
			errorContext: 'settings repeat YAML property removal edit failed',
			onClick: () => {
				this.openRepeatSeriesYamlPropertyRemovalModal(row, refresh);
			},
		});
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'repeatYamlPropertyRemovalRemove'),
			tooltip: null,
			icon: 'trash-2',
			danger: true,
			errorContext: 'settings repeat YAML property removal remove failed',
			onClick: async () => {
				const confirmed = await this.confirmDeleteRepeatYamlPropertyRemoval(row.title);
				if (!confirmed) return;
				await this.storage.repeatSeries.clearYamlPropertyValueRemovalRule(row.seriesId, new Date().toISOString());
				this.notifySettingsChanged();
				refresh();
			},
			});
		}

	private createRepeatPropertyCleanupDetailRow(containerEl: HTMLElement, label: string): HTMLElement {
		const rowEl = containerEl.createDiv('operon-repeat-property-cleanup-detail-row');
		rowEl.createSpan({
			text: label,
			cls: 'operon-repeat-property-cleanup-detail-label',
		});
		return rowEl.createDiv('operon-repeat-property-cleanup-detail-values');
	}

	private createRepeatPropertyCleanupValueChip(options: {
		containerEl: HTMLElement;
		icon: string;
		label: string;
		className: string;
	}): void {
		const chipEl = createInlineTaskCompactChipElement({
			key: 'tags',
			label: options.label,
			icon: options.icon,
			iconOnly: false,
			interactive: false,
			colorRole: 'default',
			linkTarget: null,
		}, `operon-editor-compact-selection-chip ${options.className}`, { forceFull: true, owner: options.containerEl });
		options.containerEl.appendChild(chipEl);
	}

	private openRepeatSeriesYamlPropertyRemovalModal(
		row: RepeatSeriesYamlRemovalRowModel | null,
		refresh: () => void,
	): void {
		const rows = this.getRepeatSeriesYamlRemovalRowModels();
		const options = this.getRepeatSeriesYamlRemovalSeriesOptions(row?.seriesId ?? null, rows);
		scopeSettingsModal(new RepeatSeriesPropertyCleanupModal({
			app: this.app,
			isNew: row === null,
			title: t('settings', row ? 'repeatYamlPropertyRemovalEditTitle' : 'repeatYamlPropertyRemovalCreateTitle'),
			seriesId: row?.seriesId ?? null,
			seriesTitle: row?.title ?? t('settings', 'repeatYamlPropertyRemovalChooseSeries'),
			seriesPath: row?.path ?? null,
			rawValue: row?.rawValue ?? '',
			seriesOptions: options.map(option => ({
				seriesId: option.seriesId,
				title: option.title,
				path: option.path,
			})),
			onSave: settingsAsyncHandler('settings repeat YAML property removal save failed', async (payload) => {
				await this.saveRepeatSeriesYamlPropertyRemoval(row, payload, options);
				refresh();
			}),
		}), true).open();
	}

	private getRepeatSeriesYamlRemovalRowModels(): RepeatSeriesYamlRemovalRowModel[] {
		const contexts = buildRepeatSeriesContexts(this.indexer?.getAllTasks() ?? []);
		const contextBySeriesId = new Map(contexts.map(context => [context.seriesId, context]));
		return this.storage.repeatSeries.getAllEntries()
			.filter(entry => {
				const context = contextBySeriesId.get(entry.seriesId);
				return shouldRenderRepeatSeriesYamlRemovalRow(entry, {
					currentFormat: context?.latestTask.primary.format ?? null,
				});
			})
			.map<RepeatSeriesYamlRemovalRowModel>(entry => {
				const context = contextBySeriesId.get(entry.seriesId);
				return {
					rowId: entry.seriesId,
					seriesId: entry.seriesId,
					title: context?.latestTask.description || entry.lastMaterializedTitle || entry.baseTitle || entry.seriesId,
					path: context?.latestTask.primary.filePath ?? null,
					rawValue: entry.yamlPropertyValueRemovals.join(', '),
					isMissing: !context,
				};
		});
	}

	private getRepeatSeriesYamlRemovalSeriesOptions(
		currentSeriesId: string | null,
		rows: RepeatSeriesYamlRemovalRowModel[],
	): RepeatSeriesYamlRemovalSeriesOption[] {
		const selectedSeriesIds = new Set(
			rows
				.map(row => row.seriesId)
				.filter((seriesId): seriesId is string => !!seriesId && seriesId !== currentSeriesId),
		);
		return buildRepeatSeriesContexts(this.indexer?.getAllTasks() ?? [])
			.filter(context => context.latestTask.primary.format === 'yaml')
			.filter(context => !selectedSeriesIds.has(context.seriesId))
			.map(context => ({
				seriesId: context.seriesId,
				title: context.latestTask.description,
				path: context.latestTask.primary.filePath,
				latestTask: context.latestTask,
			}))
			.sort((left, right) => left.title.localeCompare(right.title));
	}

	private normalizeRepeatSeriesYamlRemovalInput(rawValue: string): string[] {
		return [...new Set(
			rawValue
				.split(',')
				.map(part => part.trim())
				.filter(Boolean),
		)];
	}

	private async saveRepeatSeriesYamlPropertyRemoval(
		row: RepeatSeriesYamlRemovalRowModel | null,
		payload: RepeatSeriesPropertyCleanupModalSavePayload,
		options: RepeatSeriesYamlRemovalSeriesOption[],
	): Promise<void> {
		const selected = options.find(option => option.seriesId === payload.seriesId);
		if (selected) {
			await this.ensureRepeatSeriesEntryForSettings(selected.latestTask);
		} else if (!row || row.seriesId !== payload.seriesId) {
			new Notice(t('settings', 'repeatYamlPropertyRemovalNoSeries'));
			return;
		}

		if (row && row.seriesId !== payload.seriesId) {
			await this.storage.repeatSeries.clearYamlPropertyValueRemovalRule(row.seriesId, new Date().toISOString());
		}
		await this.storage.repeatSeries.updateYamlPropertyValueRemovals(
			payload.seriesId,
			this.normalizeRepeatSeriesYamlRemovalInput(payload.rawValue),
			new Date().toISOString(),
		);
		this.notifySettingsChanged();
	}

	private async ensureRepeatSeriesEntryForSettings(task: import('../types/fields').IndexedTask): Promise<void> {
		if (this.storage.repeatSeries.getEntry(task.fieldValues['repeatSeriesId'])) return;
		const basename = this.getSettingsTabFileBaseName(task.primary.filePath);
		await this.storage.repeatSeries.ensureSeries({
			seriesId: task.fieldValues['repeatSeriesId'],
			sourceTaskId: task.operonId,
			sourceFormat: task.primary.format,
			baseTitle: task.primary.format === 'yaml' ? this.deriveSettingsTabRepeatBaseTitle(task.primary.filePath) : null,
			lastMaterializedTitle: task.description,
			naming: task.primary.format === 'yaml' ? detectRepeatSeriesNamingConfig(basename) : detectRepeatSeriesNamingConfig(task.description),
			baseTemporalTemplate: deriveTemporalTemplateFromTask(task),
			now: new Date().toISOString(),
		});
	}

	private getSettingsTabFileBaseName(filePath: string): string {
		const abstract = this.app.vault.getAbstractFileByPath(filePath);
		return abstract instanceof TFile
			? abstract.basename
			: filePath.split('/').pop()?.replace(/\.md$/i, '') ?? t('taskEditor', 'untitledTaskFile');
	}

	private deriveSettingsTabRepeatBaseTitle(filePath: string): string {
		const basename = this.getSettingsTabFileBaseName(filePath);
		return basename.replace(/ - \d{4}-\d{2}-\d{2}(?: \(\d+\))?$/u, '').trim() || basename;
	}

	private isCustomSurfaceMappingVisible(mapping: KeyMapping, surface: CustomSurfaceSettingsTarget): boolean {
		if (surface === 'kanbanSwimlane') return mapping.showInKanbanSwimlane === true;
		if (surface === 'editor') return mapping.showInEditor !== false;
		const entries = surface === 'creator'
				? this.settings.taskCreatorToolbar
				: [
					...this.settings.inlineTaskCompactChips,
					...this.settings.taskFinderCompactChips,
					...this.settings.filterTaskCompactChips,
					...this.settings.kanbanTaskCompactChips,
 ...this.settings.taskCardCompactChips,
					...this.settings.taskWikilinkOverlayCompactChips,
				];
		const matches = entries.filter(entry => entry.key === mapping.canonicalKey);
		if (matches.length > 0) return matches.some(entry => entry.visible);
		if (surface === 'creator') return mapping.showInCreator !== false;
		return mapping.showInChips === true;
	}

	private setCustomSurfaceMappingVisible(mapping: KeyMapping, surface: CustomSurfaceSettingsTarget, visible: boolean, settings = this.settings): void {
		if (surface === 'editor') {
			mapping.showInEditor = visible;
			settings.taskEditorWorkflowPickers = this.setSurfaceEntryVisibility(
				settings.taskEditorWorkflowPickers,
				mapping.canonicalKey,
				visible,
				() => ({ key: mapping.canonicalKey, visible }),
			);
			settings.taskEditorMobileCoreTools = normalizeTaskEditorMobileCoreTools(
				this.setSurfaceEntryVisibility(
					settings.taskEditorMobileCoreTools,
					mapping.canonicalKey,
					visible,
					() => ({ key: mapping.canonicalKey, visible }),
				),
				DEFAULT_SETTINGS.taskEditorMobileCoreTools,
				settings.keyMappings,
			);
		} else if (surface === 'creator') {
			mapping.showInCreator = visible;
			settings.taskCreatorToolbar = this.setSurfaceEntryVisibility(
				settings.taskCreatorToolbar,
				mapping.canonicalKey,
				visible,
				() => ({ key: mapping.canonicalKey, visible }),
			);
		} else if (surface === 'chips') {
			mapping.showInChips = visible;
			settings.inlineTaskCompactChips = this.setSurfaceEntryVisibility(
				settings.inlineTaskCompactChips,
				mapping.canonicalKey,
				visible,
				() => ({ key: mapping.canonicalKey, visible, iconOnly: false }),
			);
			settings.taskFinderCompactChips = this.setSurfaceEntryVisibility(
				settings.taskFinderCompactChips,
				mapping.canonicalKey,
				visible,
				() => ({ key: mapping.canonicalKey, visible, iconOnly: false }),
			).map(item => ({ ...item, iconOnly: false }));
			settings.filterTaskCompactChips = this.setSurfaceEntryVisibility(
				settings.filterTaskCompactChips,
				mapping.canonicalKey,
				visible,
				() => ({ key: mapping.canonicalKey, visible, iconOnly: false }),
			);
			settings.kanbanTaskCompactChips = this.setSurfaceEntryVisibility(
				settings.kanbanTaskCompactChips,
				mapping.canonicalKey,
				visible,
				() => ({ key: mapping.canonicalKey, visible, iconOnly: false }),
			);			settings.taskCardCompactChips = this.setSurfaceEntryVisibility(
				settings.taskCardCompactChips,
				mapping.canonicalKey,
				visible,
				() => ({ key: mapping.canonicalKey, visible, iconOnly: false }),
			);
			settings.taskWikilinkOverlayCompactChips = this.setSurfaceEntryVisibility(
				settings.taskWikilinkOverlayCompactChips,
				mapping.canonicalKey,
				visible,
				() => ({ key: mapping.canonicalKey, visible, iconOnly: false }),
			);
		} else {
			mapping.showInKanbanSwimlane = visible;
		}
	}

	private setSurfaceEntryVisibility<T extends { key: string; visible: boolean }>(
		items: T[],
		key: string,
		visible: boolean,
		createItem: () => T,
	): T[] {
		let found = false;
		const next = items.map(item => {
			if (item.key !== key) return item;
			found = true;
			return { ...item, visible };
		});
		if (!found) next.push(createItem());
		return next;
	}

	private getRenderableSurfaceItems<T extends { key: string }>(items: T[], target: SurfaceSettingsListTarget): T[] {
		return items.filter(item => this.isRenderableSurfaceKey(item.key, target));
	}

	private mergeRenderableSurfaceItems<T extends { key: string }>(
		previousItems: T[],
		renderedItems: T[],
		target: SurfaceSettingsListTarget,
	): T[] {
		const renderedQueue = [...renderedItems];
		const next: T[] = [];
		for (const previous of previousItems) {
			if (this.isRenderableSurfaceKey(previous.key, target)) {
				const replacement = renderedQueue.shift();
				if (replacement) next.push(replacement);
			} else {
				next.push(previous);
			}
		}
		next.push(...renderedQueue);
		return next;
	}

	private isRenderableSurfaceKey(key: string, target: SurfaceSettingsListTarget): boolean {
		if (target === 'creator' && TASK_CREATOR_TOOLBAR_FIELD_KEY_SET.has(key)) return true;
		if (target === 'editorWorkflow' && TASK_EDITOR_WORKFLOW_PICKER_KEY_SET.has(key)) return true;
		if (target === 'editorMobile' && TASK_EDITOR_MOBILE_CORE_TOOL_KEY_SET.has(key)) return true;
		if (target === 'chips' && (isTaskInfoChipKey(key) || INLINE_TASK_COMPACT_CHIP_KEY_SET.has(key))) return true;
		return getManagedCustomFieldOptionMapping(key, this.settings.keyMappings) !== null;
	}

	private renderTaskEditorWorkflowPickerSettingsSection(containerEl: HTMLElement, singleRow?: InterfaceIconRowSelection): void {
		renderInterfaceIconToggleSection<string, TaskEditorWorkflowPickerItem>({
			singleRow,
			onReorder: singleRow ? () => this.updateNativeSettingsDefinitions() : undefined,
			layout: 'row-list',
			containerEl,
			description: t('settings', 'taskEditorWorkflowPickersDesc'),
			toggleTitle: t('settings', 'taskEditorWorkflowPickers'),
			reorderTitle: t('settings', 'taskEditorWorkflowPickersReorder'),
			moveUpLabel: t('settings', 'taskEditorWorkflowPickersMoveUp'),
			moveDownLabel: t('settings', 'taskEditorWorkflowPickersMoveDown'),
			descriptionSearchTargetId: 'ui.taskEditorWorkflowPickers',
			getItems: () => this.getRenderableSurfaceItems(this.settings.taskEditorWorkflowPickers, 'editorWorkflow'),
			setItems: items => {
				this.settings.taskEditorWorkflowPickers = this.mergeRenderableSurfaceItems(
					this.settings.taskEditorWorkflowPickers,
					items,
					'editorWorkflow',
				);
			},
			getLabel: key => this.getTaskEditorWorkflowPickerLabel(key),
			getIcon: key => this.getTaskEditorWorkflowPickerIcon(key),
			getCanonicalLabel: key => `{{${key}:: }}`,
			getVisibilityToggleLabel: label => t('settings', 'compactChipVisibilityToggle', { label }),
			save: () => this.saveSettings(),
			visibilityErrorContext: 'settings task editor workflow picker toggle failed',
			iconOnlyErrorContext: 'settings task editor workflow picker icon-only toggle failed',
			actionErrorContext: 'settings task editor workflow picker action toggle failed',
		});
	}

	private renderTaskEditorMobileCoreToolSettingsSection(containerEl: HTMLElement, singleRow?: InterfaceIconRowSelection): void {
		renderInterfaceIconToggleSection<string, TaskEditorMobileCoreToolItem>({
			layout: 'row-list',
			singleRow,
			onReorder: singleRow ? () => this.updateNativeSettingsDefinitions() : undefined,
			containerEl,
			description: t('settings', 'taskEditorMobileCoreToolsDesc'),
			toggleTitle: t('settings', 'taskEditorMobileCoreTools'),
			reorderTitle: t('settings', 'taskEditorMobileCoreToolsReorder'),
			moveUpLabel: t('settings', 'taskEditorMobileCoreToolsMoveUp'),
			moveDownLabel: t('settings', 'taskEditorMobileCoreToolsMoveDown'),
			descriptionSearchTargetId: 'ui.taskEditorMobileCoreTools',
			getItems: () => this.getRenderableSurfaceItems(this.settings.taskEditorMobileCoreTools, 'editorMobile'),
			setItems: items => {
				this.settings.taskEditorMobileCoreTools = normalizeTaskEditorMobileCoreTools(
					this.mergeRenderableSurfaceItems(this.settings.taskEditorMobileCoreTools, items, 'editorMobile'),
					DEFAULT_SETTINGS.taskEditorMobileCoreTools,
					this.settings.keyMappings,
				);
			},
			getLabel: key => this.getTaskEditorMobileCoreToolLabel(key),
			getIcon: key => this.getTaskEditorMobileCoreToolIcon(key),
			getCanonicalLabel: key => this.getTaskEditorMobileCoreToolCanonicalLabel(key),
			getVisibilityToggleLabel: label => t('settings', 'compactChipVisibilityToggle', { label }),
			canMoveUp: (item, index) => (
				item.key !== 'goToSource'
				&& item.key !== 'remove'
				&& index > 1
			),
			canMoveDown: (item, index, items) => (
				item.key !== 'goToSource'
				&& item.key !== 'remove'
				&& index < items.length - 2
			),
			save: () => this.saveSettings(),
			visibilityErrorContext: 'settings task editor mobile core tool toggle failed',
			iconOnlyErrorContext: 'settings task editor mobile core tool icon-only toggle failed',
			actionErrorContext: 'settings task editor mobile core tool action toggle failed',
		});
	}

	private renderTaskCreatorToolbarSettingsSection(containerEl: HTMLElement, singleRow?: InterfaceIconRowSelection): void {
		renderInterfaceIconToggleSection<string, TaskCreatorToolbarItem>({
			layout: 'row-list',
			singleRow,
			onReorder: singleRow ? () => this.updateNativeSettingsDefinitions() : undefined,
			containerEl,
			description: t('settings', 'taskCreatorToolbarSectionDesc'),
			descriptionSearchTargetId: 'ui.taskCreatorToolbar',
			toggleTitle: t('settings', 'taskCreatorToolbarToggleTitle'),
			reorderTitle: t('settings', 'taskCreatorToolbarReorder'),
			moveUpLabel: t('settings', 'taskCreatorToolbarMoveUp'),
			moveDownLabel: t('settings', 'taskCreatorToolbarMoveDown'),
			getItems: () => this.getRenderableSurfaceItems(this.settings.taskCreatorToolbar, 'creator'),
			setItems: items => {
				this.settings.taskCreatorToolbar = this.mergeRenderableSurfaceItems(
					this.settings.taskCreatorToolbar,
					items,
					'creator',
				);
			},
			getLabel: key => this.getTaskCreatorToolbarFieldLabel(key),
			getIcon: key => this.getTaskCreatorToolbarFieldIcon(key),
			getCanonicalLabel: key => `{{${key}:: }}`,
			getVisibilityToggleLabel: label => t('settings', 'compactChipVisibilityToggle', { label }),
			save: () => this.saveSettings(),
			visibilityErrorContext: 'settings task creator toolbar toggle failed',
			iconOnlyErrorContext: 'settings task creator toolbar icon-only toggle failed',
			actionErrorContext: 'settings task creator toolbar action toggle failed',
		});
	}

	private renderInlineTaskCompactChipSettingsSection(containerEl: HTMLElement, singleRow?: InterfaceIconRowSelection): void {
		renderCompactChipSettingsSection({
			layout: 'row-list',
			singleRow,
			onReorder: singleRow ? () => this.updateNativeSettingsDefinitions() : undefined,
			containerEl,
			description: t('settings', 'inlineTaskIconsSectionDesc'),
			descriptionSearchTargetId: 'ui.inlineTaskChips',
			toggleTitle: t('settings', 'inlineTaskIconsToggleTitle'),
			iconOnlyTitle: t('settings', 'inlineTaskIconsDisplayModeTitle'),
			reorderTitle: t('settings', 'inlineTaskIconsReorder'),
			moveUpLabel: t('settings', 'inlineTaskIconsMoveUp'),
			moveDownLabel: t('settings', 'inlineTaskIconsMoveDown'),
			getItems: () => this.getRenderableSurfaceItems(this.settings.inlineTaskCompactChips, 'chips'),
			setItems: items => {
				this.settings.inlineTaskCompactChips = this.mergeRenderableSurfaceItems(
					this.settings.inlineTaskCompactChips,
					items,
					'chips',
				);
			},
			getLabel: key => this.getInlineTaskCompactChipLabel(key),
			getIcon: key => this.getInlineTaskCompactChipIcon(key),
			getCanonicalLabel: key => isTaskInfoChipKey(key) ? '' : `{{${key}:: }}`,
			iconOnlyButtonLabel: t('settings', 'compactChipIconOnly'),
			actionTogglesTitle: t('settings', 'inlineTaskActionsSection'),
			getVisibilityToggleLabel: label => t('settings', 'compactChipVisibilityToggle', { label }),
			getIconOnlyToggleLabel: label => t('settings', 'compactChipIconOnlyToggle', { label }),
			save: () => this.saveSettings(),
			getActionToggles: () => [
				{
					visible: this.settings.inlineTaskShowPlayAction,
					icon: 'play',
					label: t('settings', 'inlineTaskPlayAction'),
					onToggle: async () => {
						this.settings.inlineTaskShowPlayAction = !this.settings.inlineTaskShowPlayAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.inlineTaskShowPinAction,
					icon: 'pin',
					label: t('settings', 'inlineTaskPinAction'),
					onToggle: async () => {
						this.settings.inlineTaskShowPinAction = !this.settings.inlineTaskShowPinAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.inlineTaskShowNoteAction,
					icon: 'notebook-pen',
					label: t('settings', 'inlineTaskNoteAction'),
					searchTargetId: 'ui.inlineTaskShowNoteAction',
					onToggle: async () => {
						this.settings.inlineTaskShowNoteAction = !this.settings.inlineTaskShowNoteAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.inlineTaskShowSubtaskAction,
					icon: 'list-plus',
					label: t('settings', 'inlineTaskSubtaskAction'),
					onToggle: async () => {
						this.settings.inlineTaskShowSubtaskAction = !this.settings.inlineTaskShowSubtaskAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.inlineTaskShowSourceAction,
					icon: 'file-search',
					label: t('settings', 'taskSourceAction'),
					searchTargetId: 'ui.inlineTaskShowSourceAction',
					onToggle: async () => {
						this.settings.inlineTaskShowSourceAction = !this.settings.inlineTaskShowSourceAction;
						await this.saveSettings();
					},
				},
			],
		});
	}

	private renderTaskFinderCompactChipSettingsSection(containerEl: HTMLElement, singleRow?: InterfaceIconRowSelection): void {
		renderCompactChipSettingsSection({
			layout: 'row-list',
			singleRow,
			onReorder: singleRow ? () => this.updateNativeSettingsDefinitions() : undefined,
			containerEl,
			description: t('settings', 'taskFinderIconsSectionDesc'),
			descriptionSearchTargetId: 'ui.taskFinderChips',
			toggleTitle: t('settings', 'taskFinderIconsToggleTitle'),
			reorderTitle: t('settings', 'taskFinderIconsReorder'),
			moveUpLabel: t('settings', 'taskFinderIconsMoveUp'),
			moveDownLabel: t('settings', 'taskFinderIconsMoveDown'),
			getItems: () => this.getRenderableSurfaceItems(this.settings.taskFinderCompactChips, 'chips'),
			setItems: items => {
				this.settings.taskFinderCompactChips = this.mergeRenderableSurfaceItems(
					this.settings.taskFinderCompactChips,
					items,
					'chips',
				).map(entry => ({ ...entry, iconOnly: false }));
			},
			getLabel: key => this.getInlineTaskCompactChipLabel(key),
			getIcon: key => this.getInlineTaskCompactChipIcon(key),
			getCanonicalLabel: key => isTaskInfoChipKey(key) ? '' : `{{${key}:: }}`,
			getVisibilityToggleLabel: label => t('settings', 'compactChipVisibilityToggle', { label }),
			save: () => this.saveSettings(),
		});
	}

	private renderTaskWikilinkOverlayCompactChipSettingsSection(containerEl: HTMLElement, singleRow?: InterfaceIconRowSelection): void {
		renderCompactChipSettingsSection({
			layout: 'row-list',
			singleRow,
			onReorder: singleRow ? () => this.updateNativeSettingsDefinitions() : undefined,
			containerEl,
			description: t('settings', 'taskWikilinkOverlayIconsSectionDesc'),
			descriptionSearchTargetId: 'ui.taskWikilinkOverlayChips',
			toggleTitle: t('settings', 'taskWikilinkOverlayIconsToggleTitle'),
			iconOnlyTitle: t('settings', 'taskWikilinkOverlayIconsDisplayModeTitle'),
			reorderTitle: t('settings', 'taskWikilinkOverlayIconsReorder'),
			moveUpLabel: t('settings', 'taskWikilinkOverlayIconsMoveUp'),
			moveDownLabel: t('settings', 'taskWikilinkOverlayIconsMoveDown'),
			getItems: () => this.getRenderableSurfaceItems(this.settings.taskWikilinkOverlayCompactChips, 'chips'),
			setItems: items => {
				this.settings.taskWikilinkOverlayCompactChips = this.mergeRenderableSurfaceItems(
					this.settings.taskWikilinkOverlayCompactChips,
					items,
					'chips',
				);
			},
			getLabel: key => this.getInlineTaskCompactChipLabel(key),
			getIcon: key => this.getInlineTaskCompactChipIcon(key),
			getCanonicalLabel: key => isTaskInfoChipKey(key) ? '' : `{{${key}:: }}`,
			iconOnlyButtonLabel: t('settings', 'compactChipIconOnly'),
			actionTogglesTitle: t('settings', 'taskWikilinkOverlayActionsSection'),
			getVisibilityToggleLabel: label => t('settings', 'compactChipVisibilityToggle', { label }),
			getIconOnlyToggleLabel: label => t('settings', 'compactChipIconOnlyToggle', { label }),
			save: () => this.saveSettings(),
			getActionToggles: () => [
				{
					visible: this.settings.taskWikilinkOverlayShowPlayAction,
					icon: 'play',
					label: t('settings', 'inlineTaskPlayAction'),
					onToggle: async () => {
						this.settings.taskWikilinkOverlayShowPlayAction = !this.settings.taskWikilinkOverlayShowPlayAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.taskWikilinkOverlayShowPinAction,
					icon: 'pin',
					label: t('settings', 'inlineTaskPinAction'),
					onToggle: async () => {
						this.settings.taskWikilinkOverlayShowPinAction = !this.settings.taskWikilinkOverlayShowPinAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.taskWikilinkOverlayShowNoteAction,
					icon: 'notebook-pen',
					label: t('settings', 'inlineTaskNoteAction'),
					onToggle: async () => {
						this.settings.taskWikilinkOverlayShowNoteAction = !this.settings.taskWikilinkOverlayShowNoteAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.taskWikilinkOverlayShowSubtaskAction,
					icon: 'list-plus',
					label: t('settings', 'inlineTaskSubtaskAction'),
					onToggle: async () => {
						this.settings.taskWikilinkOverlayShowSubtaskAction = !this.settings.taskWikilinkOverlayShowSubtaskAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.taskWikilinkOverlayShowPlainCheckboxAction,
					icon: 'layout-list',
					label: t('settings', 'taskWikilinkOverlayOpenCheckboxAction'),
					searchTargetId: 'ui.taskWikilinkOverlayShowPlainCheckboxAction',
					onToggle: async () => {
						this.settings.taskWikilinkOverlayShowPlainCheckboxAction = !this.settings.taskWikilinkOverlayShowPlainCheckboxAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.taskWikilinkOverlayShowSourceAction,
					icon: 'file-search',
					label: t('settings', 'taskSourceAction'),
					searchTargetId: 'ui.taskWikilinkOverlayShowSourceAction',
					onToggle: async () => {
						this.settings.taskWikilinkOverlayShowSourceAction = !this.settings.taskWikilinkOverlayShowSourceAction;
						await this.saveSettings();
					},
				},
			],
		});
	}

	private getTaskEditorWorkflowPickerLabel(key: string): string {
		const customMapping = getCustomFieldMapping(this.settings.keyMappings, key);
		if (customMapping) return getCustomFieldLabel(customMapping);
		if (key === 'tags') return t('taskEditor', 'tags');
		if (key === 'contexts') return t('taskEditor', 'contexts');
		if (key === 'assignees') return t('taskEditor', 'assignees');
		if (key === 'location') return t('location', 'location');
		if (key === 'links') return t('taskEditor', 'links');
		if (key === 'parentTask') return t('taskEditor', 'parentTask');
		if (key === 'subtasks') return t('taskEditor', 'subtasks');
		if (key === 'blocking') return t('taskEditor', 'blocking');
		if (key === 'blockedBy') return t('taskEditor', 'blockedBy');
		const mapping = this.settings.keyMappings.find(candidate => candidate.canonicalKey === key);
		return mapping?.visiblePropertyName?.trim() || key;
	}

	private getTaskEditorWorkflowPickerIcon(key: string): string {
		const customMapping = getCustomFieldMapping(this.settings.keyMappings, key);
		if (customMapping) return getCustomFieldIcon(customMapping);
		const mapping = this.settings.keyMappings.find(candidate => candidate.canonicalKey === key);
		return mapping?.icon?.trim() || (TASK_CREATOR_FALLBACK_FIELD_ICONS as Record<string, string>)[key] || 'circle-dot';
	}

	private getTaskEditorMobileCoreToolLabel(key: string): string {
		const customMapping = getCustomFieldMapping(this.settings.keyMappings, key);
		if (customMapping) return getCustomFieldLabel(customMapping);
		if (key === 'goToSource') return t('taskEditor', 'goToSource');
		if (key === 'play') return t('taskEditor', 'trackerStartButton');
		if (key === 'note') return t('taskEditor', 'notes');
		if (key === 'remove') return t('buttons', 'remove');
		if (key === 'dateStarted') return t('taskEditor', 'started');
		if (key === 'dateScheduled') return t('taskEditor', 'scheduled');
		if (key === 'dateDue') return t('taskEditor', 'dueDate');
		if (key === 'dateCompleted') return t('taskEditor', 'finished');
		if (key === 'dateCancelled') return t('taskEditor', 'cancelled');
		if (key === 'datetimeStart') return t('taskEditor', 'datetimeStart');
		if (key === 'datetimeEnd') return t('taskEditor', 'datetimeEnd');
		if (key === 'estimate') return t('taskEditor', 'estimateMinutesShort');
		if (key === 'repeat') return t('taskEditor', 'repeat');
		if (key === 'blocking') return t('taskEditor', 'blocking');
		if (key === 'blockedBy') return t('taskEditor', 'blockedBy');
		const mapping = this.settings.keyMappings.find(candidate => candidate.canonicalKey === key);
		return mapping?.visiblePropertyName?.trim() || key;
	}

	private getTaskEditorMobileCoreToolIcon(key: string): string {
		const customMapping = getCustomFieldMapping(this.settings.keyMappings, key);
		if (customMapping) return getCustomFieldIcon(customMapping);
		const mapping = this.settings.keyMappings.find(candidate => candidate.canonicalKey === key);
		return mapping?.icon?.trim() || (TASK_EDITOR_MOBILE_CORE_FALLBACK_ICONS as Record<string, string>)[key] || 'circle-dot';
	}

	private getTaskEditorMobileCoreToolCanonicalLabel(key: string): string {
		const mapping = this.settings.keyMappings.find(candidate => candidate.canonicalKey === key);
		return mapping ? `{{${mapping.canonicalKey}:: }}` : key;
	}

	private getTaskCreatorToolbarFieldLabel(key: string): string {
		const customMapping = getCustomFieldMapping(this.settings.keyMappings, key);
		if (customMapping) return getCustomFieldLabel(customMapping);
		if (key === 'note') return t('taskEditor', 'notes');
		if (key === 'subtasks') return t('taskEditor', 'subtasks');
		if (key === 'blocking') return t('taskEditor', 'blocking');
		if (key === 'blockedBy') return t('taskEditor', 'blockedBy');
		if (key === 'pinned') return t('settings', 'taskCreatorToolbarPinned');
		const mapping = this.settings.keyMappings.find(candidate => candidate.canonicalKey === key);
		return mapping?.visiblePropertyName?.trim() || key;
	}

	private getTaskCreatorToolbarFieldIcon(key: string): string {
		const customMapping = getCustomFieldMapping(this.settings.keyMappings, key);
		if (customMapping) return getCustomFieldIcon(customMapping);
		const mapping = this.settings.keyMappings.find(candidate => candidate.canonicalKey === key);
		return mapping?.icon?.trim() || (TASK_CREATOR_FALLBACK_FIELD_ICONS as Record<string, string>)[key] || 'circle-dot';
	}

	private getInlineTaskCompactChipLabel(key: string): string {
		if (isTaskInfoChipKey(key)) return TASK_INFO_CHIPS[key].label;
		const customMapping = getCustomFieldMapping(this.settings.keyMappings, key);
		if (customMapping) return getCustomFieldLabel(customMapping);
		if (key === 'tags') return t('settings', 'chipTags');
		if (key === 'status') return t('settings', 'chipStatus');
		const mapping = this.settings.keyMappings.find(candidate => candidate.canonicalKey === key);
		return mapping?.visiblePropertyName?.trim() || key;
	}

	private getInlineTaskCompactChipIcon(key: string): string {
		if (isTaskInfoChipKey(key)) return key === 'taskInfo.projectSerial' ? getConfiguredKeyMappingIcon('operonId', this.settings.keyMappings) || TASK_INFO_CHIPS[key].icon : TASK_INFO_CHIPS[key].icon;
		const customMapping = getCustomFieldMapping(this.settings.keyMappings, key);
		if (customMapping) return getCustomFieldIcon(customMapping);
		const mapping = this.settings.keyMappings.find(candidate => candidate.canonicalKey === key);
		return mapping?.icon?.trim() || (INLINE_TASK_COMPACT_FALLBACK_ICONS as Record<string, string>)[key] || 'circle-dot';
	}

	private getTaskFinderScopeLabel(key: TaskFinderDefaultScopeKey): string {
		switch (key) {
			case 'projectTasks':
				return t('modals', 'taskFinderProjectTasks');
			case 'projectTree':
				return t('modals', 'taskFinderProjectTree');
			case 'overdue':
				return t('modals', 'taskFinderOverdue');
			case 'happensToday':
				return t('modals', 'taskFinderHappensToday');
			case 'recentModified':
				return t('modals', 'taskFinderRecentModified');
			case 'includeInline':
				return t('modals', 'taskFinderIncludeInline');
			case 'includeFile':
				return t('modals', 'taskFinderIncludeFile');
			case 'includeCancelled':
				return t('modals', 'taskFinderIncludeCancelled');
			case 'includeFinished':
				return t('modals', 'taskFinderIncludeFinished');
		}
	}

	private updateTaskFinderShortcut(key: TaskFinderDefaultScopeKey, shortcut: string): void {
		this.settings.taskFinderShortcuts = TASK_FINDER_DEFAULT_SCOPE_ORDER.map(itemKey => {
			const existing = this.settings.taskFinderShortcuts.find(item => item.key === itemKey);
			return {
				key: itemKey,
				shortcut: itemKey === key ? shortcut : existing?.shortcut ?? '',
			};
		});
	}

	private renderContextualHoverMenuSettingsSection(containerEl: HTMLElement): void {
		const delaySection = renderNativeSettingsGroupedSection(containerEl, t('settings', 'contextMenuDelaySection'));
		this.renderBoundClampedNumericSetting(delaySection, t('settings', 'contextualMenuOpenDelay'), t('settings', 'contextualMenuOpenDelayDesc'), 'contextualMenuOpenDelayMs', {
			min: 0,
			max: 2000,
			fallback: DEFAULT_SETTINGS.contextualMenuOpenDelayMs,
		});

		const mobileSection = renderNativeSettingsGroupedSection(containerEl, t('settings', 'contextualMenuMobile'));
		this.renderBoundToggleSetting(mobileSection, t('settings', 'contextualMenuMobileEnabled'), t('settings', 'contextualMenuMobileEnabledDesc'), 'contextualMenuMobileEnabled');
		this.renderBoundClampedNumericSetting(mobileSection, t('settings', 'contextualMenuMobileLongPress'), t('settings', 'contextualMenuMobileLongPressDesc'), 'contextualMenuMobileLongPressMs', {
			min: 200,
			max: 600,
			fallback: DEFAULT_SETTINGS.contextualMenuMobileLongPressMs,
			step: '1',
		});
		this.renderBoundClampedNumericSetting(mobileSection, t('settings', 'contextualMenuMobileTransitionGrace'), t('settings', 'contextualMenuMobileTransitionGraceDesc'), 'contextualMenuMobileTransitionGraceMs', {
			min: 150,
			max: 1200,
			fallback: DEFAULT_SETTINGS.contextualMenuMobileTransitionGraceMs,
			step: '1',
		});
		this.renderBoundClampedNumericSetting(mobileSection, t('settings', 'contextualMenuMobileAutoHide'), t('settings', 'contextualMenuMobileAutoHideDesc'), 'contextualMenuMobileAutoHideMs', {
			min: 1000,
			max: 30000,
			fallback: DEFAULT_SETTINGS.contextualMenuMobileAutoHideMs,
			step: '1000',
		});

		this.renderContextualMenuActionsSettingsSection(containerEl);
		this.renderContextualMenuMatrixSettingsSection(containerEl);
	}

	private renderContextualMenuActionsSettingsSection(containerEl: HTMLElement): void {
		const actionsSection = renderNativeSettingsGroupedSection(containerEl, t('settings', 'contextualMenuActions'));
		actionsSection.addClass('operon-settings-add-list-section');
		actionsSection.addClass('operon-settings-card-list-section');
		const actionsDescription = actionsSection.createEl('p', {
			text: t('settings', 'contextualMenuActionsDesc'),
			cls: 'operon-settings-section-desc',
		});
		actionsDescription.dataset.operonSettingsSearchId = 'ui.contextMenuActions';
		const actionListEl = actionsSection.createDiv('operon-contextual-menu-action-list');

		const renderActionList = (): void => {
			actionListEl.empty();
			const enabledActionIds = this.settings.contextualMenuActionAllowlist
				.filter(id => CONFIGURABLE_CONTEXTUAL_MENU_ACTIONS.some(action => action.id === id));
			const disabledActions = CONFIGURABLE_CONTEXTUAL_MENU_ACTIONS
				.filter(action => !enabledActionIds.includes(action.id));
			const orderedActions = [
				...enabledActionIds
					.map(id => CONFIGURABLE_CONTEXTUAL_MENU_ACTIONS.find(action => action.id === id))
					.filter((action): action is typeof CONFIGURABLE_CONTEXTUAL_MENU_ACTIONS[number] => !!action),
				...disabledActions,
			];
			for (const action of orderedActions) {
				const enabled = this.settings.contextualMenuActionAllowlist.includes(action.id);
				const enabledIndex = this.settings.contextualMenuActionAllowlist.indexOf(action.id);
				const setting = new Setting(actionListEl)
					.setName(t('settings', action.labelKey))
					.setDesc(t('settings', action.descriptionKey));
				setting.settingEl.addClass('operon-settings-list-card');
				setting.settingEl.addClass('operon-contextual-menu-action-row');
				this.decorateContextualMenuActionSetting(
					setting,
					getContextualMenuActionIcon(action, this.settings.keyMappings),
				);

				setting.addToggle(toggle => {
					toggle.setValue(enabled);
					toggle.onChange(async (nextEnabled) => {
						const nextAllowlist = [...this.settings.contextualMenuActionAllowlist];
						const currentIndex = nextAllowlist.indexOf(action.id);
						if (nextEnabled && currentIndex === -1) {
							nextAllowlist.push(action.id);
						}
						if (!nextEnabled && currentIndex !== -1) {
							nextAllowlist.splice(currentIndex, 1);
						}
						this.settings.contextualMenuActionAllowlist = nextAllowlist;
						await this.saveSettings();
						renderActionList();
					});
				});

				setting.addExtraButton(button => {
					button.setIcon('arrow-up');
					applyOperonTooltipToExtraButton(button, t('settings', 'moveUp'));
					button.setDisabled(!enabled || enabledIndex <= 0);
					button.onClick(async () => {
						if (!enabled || enabledIndex <= 0) return;
						const nextAllowlist = [...this.settings.contextualMenuActionAllowlist];
						const [item] = nextAllowlist.splice(enabledIndex, 1);
						nextAllowlist.splice(enabledIndex - 1, 0, item);
						this.settings.contextualMenuActionAllowlist = nextAllowlist;
						await this.saveSettings();
						renderActionList();
					});
				});

				setting.addExtraButton(button => {
					button.setIcon('arrow-down');
					applyOperonTooltipToExtraButton(button, t('settings', 'moveDown'));
					button.setDisabled(!enabled || enabledIndex === -1 || enabledIndex >= this.settings.contextualMenuActionAllowlist.length - 1);
					button.onClick(async () => {
						if (!enabled || enabledIndex === -1 || enabledIndex >= this.settings.contextualMenuActionAllowlist.length - 1) return;
						const nextAllowlist = [...this.settings.contextualMenuActionAllowlist];
						const [item] = nextAllowlist.splice(enabledIndex, 1);
						nextAllowlist.splice(enabledIndex + 1, 0, item);
						this.settings.contextualMenuActionAllowlist = nextAllowlist;
						await this.saveSettings();
						renderActionList();
					});
				});
			}
		};
		renderActionList();
	}

	private renderContextualMenuMatrixSettingsSection(containerEl: HTMLElement): void {
		const matrixSection = renderNativeSettingsGroupedSection(containerEl, t('settings', 'contextualMenuMatrix'));
		matrixSection.addClass('operon-settings-add-list-section');
		const matrixDescription = matrixSection.createEl('p', {
			text: t('settings', 'contextualMenuMatrixDesc'),
			cls: 'operon-settings-muted-block',
		});
		matrixDescription.dataset.operonSettingsSearchId = 'ui.contextMenuMatrix';
		const matrixHost = matrixSection.createDiv();
		this.renderContextualMenuMatrix(matrixHost);
	}

	private decorateContextualMenuActionSetting(setting: Setting, icon: string): void {
		const nameEl = setting.settingEl.querySelector<HTMLElement>('.setting-item-name');
		if (!nameEl) return;
		nameEl.addClass('operon-settings-contextual-action-name');
		const iconEl = nameEl.createSpan();
		iconEl.className = 'operon-settings-contextual-action-icon';
		setIcon(iconEl, icon);
		nameEl.prepend(iconEl);
	}

 private getOrderedContextualMenuActions(): typeof CONFIGURABLE_CONTEXTUAL_MENU_ACTIONS {
  return resolveContextualMenuActionOrder(this.settings.contextualMenuActionOrder, this.settings.contextualMenuActionAllowlist)
   .map(id => CONFIGURABLE_CONTEXTUAL_MENU_ACTIONS.find(action => action.id === id)!);
 }

	private renderContextualMenuMatrix(containerEl: HTMLElement): void {
		const previousScroll = containerEl.querySelector<HTMLElement>('.operon-settings-contextual-menu-matrix-scroll')?.scrollLeft ?? 0;
		containerEl.empty();
		const matrix = containerEl.createDiv('operon-settings-contextual-menu-matrix');
		const actions = this.getOrderedContextualMenuActions().filter(action => this.settings.contextualMenuActionAllowlist.includes(action.id));
		if (!actions.length) { matrix.createDiv({cls: 'setting-item-description', text: t('settings', 'contextualMenuMatrixEmpty')}); return; }
		const scroll = matrix.createDiv('operon-settings-contextual-menu-matrix-scroll');
		const table = scroll.createDiv('operon-settings-contextual-menu-matrix-table');
		table.setAttribute('role', 'table');
		setAccessibleLabelWithoutTooltip(table, t('settings', 'contextualMenuMatrix'));
		table.style.setProperty('--operon-contextual-menu-action-count', String(actions.length));
		const header = table.createDiv('operon-settings-contextual-menu-matrix-row operon-settings-contextual-menu-matrix-header');
		header.setAttribute('role', 'row');
		header.createDiv({
			cls: 'operon-settings-contextual-menu-matrix-surface-cell',
			attr: { role: 'columnheader' },
		});
		for (const action of actions) {
			const actionIcon = getContextualMenuActionIcon(action, this.settings.keyMappings);
			const headerCell = header.createDiv({
				cls: 'operon-settings-contextual-menu-matrix-action-cell',
				attr: { role: 'columnheader' },
			});
			createInterfaceMatrixHeaderIcon({
				containerEl: headerCell,
				icon: actionIcon,
				label: t('settings', action.labelKey),
				className: 'operon-settings-contextual-menu-matrix-header-icon',
			});
		}

		for (const sourceGroup of CONFIGURABLE_CONTEXTUAL_MENU_SURFACE_GROUPS) {
			const group = { ...sourceGroup, surfaces: sourceGroup.id === 'calendar'
				? ['calendarTimedItem', 'calendarSidebarTaskPoolTask', ...sourceGroup.surfaces] as ContextualMenuSurface[]
				: sourceGroup.surfaces.filter(surface => surface !== 'calendarTimedItem' && surface !== 'calendarSidebarTaskPoolTask') };
			const groupRow = table.createDiv('operon-settings-contextual-menu-matrix-group');
			groupRow.setAttribute('role', 'row');
			groupRow.createDiv({
				text: t('settings', group.labelKey),
				attr: {
					role: 'cell',
					'aria-colspan': String(actions.length + 1),
				},
			});
			for (const surface of group.surfaces) {
				const row = table.createDiv('operon-settings-contextual-menu-matrix-row');
				row.setAttribute('role', 'row');
				row.createDiv({
					cls: 'operon-settings-contextual-menu-matrix-surface-cell',
					text: t('settings', CONTEXTUAL_MENU_SURFACE_LABEL_KEYS[surface]),
					attr: { role: 'rowheader' },
				});
				for (const action of actions) {
					this.renderContextualMenuMatrixCell(
						row,
						surface,
						action.id,
						getContextualMenuActionIcon(action, this.settings.keyMappings),
						t('settings', action.labelKey),
						containerEl,
					);
				}
			}
		}
			scroll.scrollLeft = previousScroll;
	}

	private renderContextualMenuMatrixCell(
		row: HTMLElement,
		surface: ContextualMenuSurface,
		actionId: ContextualMenuActionId,
		icon: string,
		label: string,
		matrixHost: HTMLElement,
	): void {
		const globallyEnabled = this.settings.contextualMenuActionAllowlist.includes(actionId);
		const surfaceSupported = isContextualMenuActionSupportedOnSurface(surface, actionId);
		const locked = !globallyEnabled || !surfaceSupported;
		const enabled = this.isContextualMenuSurfaceActionEnabled(surface, actionId);
		const actionCell = row.createDiv({
			cls: 'operon-settings-contextual-menu-matrix-action-cell',
			attr: { role: 'cell' },
		});
		const button = createInterfaceMatrixButton({
			containerEl: actionCell,
			icon,
			label: `${t('settings', CONTEXTUAL_MENU_SURFACE_LABEL_KEYS[surface])}: ${label}`,
			tooltip: label,
			className: 'operon-settings-contextual-menu-matrix-cell',
			active: enabled,
			locked,
			lockedTooltip: globallyEnabled
				? t('settings', 'contextualMenuMatrixLockedSurface')
				: t('settings', 'contextualMenuMatrixLockedGlobal'),
			errorContext: 'settings contextual menu matrix toggle failed',
			onClick: async () => {
    const current = new Set(this.settings.contextualMenuSurfaceActionMatrix[surface] ?? CONFIGURABLE_CONTEXTUAL_MENU_ACTIONS.map(action => action.id));
    if (enabled) current.delete(actionId); else current.add(actionId);
    await this.commitContextMenuChange({
     contextualMenuActionOrder: resolveContextualMenuActionOrder(this.settings.contextualMenuActionOrder, this.settings.contextualMenuActionAllowlist),
     contextualMenuSurfaceActionMatrix: { ...this.settings.contextualMenuSurfaceActionMatrix, [surface]: CONFIGURABLE_CONTEXTUAL_MENU_ACTIONS.map(action => action.id).filter(id => current.has(id)) },
    }, matrixHost);
			},
		});
			button.dataset.contextFocus = `${surface}:${actionId}`;
	}

	private isContextualMenuSurfaceActionEnabled(surface: ContextualMenuSurface, actionId: ContextualMenuActionId): boolean {
		const surfaceAllowlist = this.settings.contextualMenuSurfaceActionMatrix[surface];
		if (!Array.isArray(surfaceAllowlist)) return true;
		return surfaceAllowlist.includes(actionId);
	}

	private setContextualMenuSurfaceActionEnabled(surface: ContextualMenuSurface, actionId: ContextualMenuActionId, enabled: boolean): void {
		const current = new Set(this.settings.contextualMenuSurfaceActionMatrix[surface] ?? CONFIGURABLE_CONTEXTUAL_MENU_ACTIONS.map(action => action.id));
		if (enabled) {
			current.add(actionId);
		} else {
			current.delete(actionId);
		}
		this.settings.contextualMenuSurfaceActionMatrix = {
			...this.settings.contextualMenuSurfaceActionMatrix,
			[surface]: CONFIGURABLE_CONTEXTUAL_MENU_ACTIONS
				.map(action => action.id)
				.filter(id => current.has(id)),
		};
	}

	private renderCalendarSetting(containerEl: HTMLElement, key: string): void {
		if (key === 'miniCalendarCompact' || key === 'miniCalendarInfoBar') {
			this.markSettingsSearchTarget(renderToggleSetting({
				containerEl, name: t('calendar', key), desc: t('calendar', key === 'miniCalendarCompact' ? 'miniCalendarCompactDesc' : 'miniCalendarInfoBarDesc'),
				value: this.getControlValue(key) === true, configure: toggle => {
					if (key === 'miniCalendarCompact') this.miniCalendarCompactToggle = toggle;
					else this.miniCalendarInfoBarToggle = toggle;
				},
				onChange: settingsAsyncHandler('Mini Calendar preference save failed', value => this.setControlValue(key, value)),
			}), key);
			return;
		}
		if (key === 'miniCalendarDailyClickAction' || key === 'miniCalendarWeeklyClickAction' || key === 'miniCalendarViewMode') {
			let control: DropdownComponent | undefined;
			this.markSettingsSearchTarget(renderDropdownSetting({
				containerEl, configure: dropdown => { control = dropdown; }, name: t('calendar', key), desc: t('calendar', key + 'Desc'),
				value: String(this.getControlValue(key)),
				options: Object.entries(this.getSettingsSearchDropdownOptions(key)).map(([value, label]) => ({ value, label })),
				onChange: settingsAsyncHandler('Mini Calendar preference save failed', async value => {
					try { await this.setControlValue(key, value); }
					finally { control?.setValue(String(this.getControlValue(key))); this.applyPendingSettingsChange(); }
				}),
			}), key);
			return;
		}

		if (key === 'calendarDefaultPresetId') {
			this.renderBoundDropdownSetting(containerEl, t('calendar', 'defaultPreset'), t('calendar', 'defaultPresetDesc'), 'calendarDefaultPresetId', {
				value: this.settings.calendarDefaultPresetId ?? this.settings.calendarPresets[0]?.id ?? '',
				dropdownOptions: [],
				configure: drop => {
					for (const preset of this.settings.calendarPresets) {
						drop.addOption(preset.id, preset.name);
					}
				},
				normalize: value => value ? value : (this.settings.calendarPresets[0]?.id ?? null),
			});
		}
		if (key === 'calendarShowWeekLabelOnFirstDay') {
			this.renderBoundToggleSetting(containerEl, t('calendar', 'showWeekLabelOnFirstDay'), t('calendar', 'showWeekLabelOnFirstDayDesc'), 'calendarShowWeekLabelOnFirstDay');
		}
		if (key === 'calendarShowHoverAddButton') {
			this.renderBoundToggleSetting(containerEl, t('calendar', 'showHoverAddButton'), t('calendar', 'showHoverAddButtonDesc'), 'calendarShowHoverAddButton');
		}
		if (key === 'calendarDayTitleAction') {
			this.renderBoundDropdownSetting(containerEl, t('calendar', 'dayTitleAction'), t('calendar', 'dayTitleActionDesc'), 'calendarDayTitleAction', {
				value: this.settings.calendarDayTitleAction,
				dropdownOptions: [
					{ value: 'create-open-daily-note', label: t('calendar', 'dayTitleActionCreateOpenDailyNote') },
					{ value: 'nothing', label: t('calendar', 'dayTitleActionNothing') },
				],
				normalize: (value): CalendarDayTitleAction => value === 'nothing' ? 'nothing' : 'create-open-daily-note',
			});
		}
		if (key === 'calendarInitialScrollMode') {
			this.renderBoundDropdownSetting(containerEl, t('calendar', 'initialScrollMode'), t('calendar', 'initialScrollModeDesc'), 'calendarInitialScrollMode', {
				value: this.settings.calendarInitialScrollMode,
				dropdownOptions: [
					{ value: 'autoNow', label: t('calendar', 'initialScrollAutoNow') },
					{ value: 'fixedHour', label: t('calendar', 'initialScrollFixedHour') },
				],
				normalize: value => value === 'fixedHour' ? 'fixedHour' : 'autoNow',
				onAfterChange: () => {
					this.refreshNativeSettingsDom();
				},
			});
		}
		if (key === 'calendarAutoScrollPastRatio') {
			this.renderBoundDropdownSetting(containerEl, t('calendar', 'currentTimePosition'), t('calendar', 'currentTimePositionDesc'), 'calendarAutoScrollPastRatio', {
				value: String(this.settings.calendarAutoScrollPastRatio),
				dropdownOptions: CALENDAR_AUTO_SCROLL_POSITION_OPTIONS.map(ratio => {
					const past = Math.round(ratio * 100);
					const future = 100 - past;
					return { value: String(ratio), label: `${past} / ${future}` };
				}),
				normalize: value => {
					const parsed = Number.parseFloat(value);
					return CALENDAR_AUTO_SCROLL_POSITION_OPTIONS.includes(parsed as typeof CALENDAR_AUTO_SCROLL_POSITION_OPTIONS[number])
						? parsed
						: DEFAULT_SETTINGS.calendarAutoScrollPastRatio;
				},
			});
		}
		if (key === 'calendarDefaultScrollHour') {
			this.renderBoundClampedNumericSetting(containerEl, t('calendar', 'defaultScrollHour'), t('calendar', 'defaultScrollHourDesc'), 'calendarDefaultScrollHour', {
				min: 0,
				max: 23,
				fallback: DEFAULT_SETTINGS.calendarDefaultScrollHour,
			});
		}
		if (key === 'calendarTimeGridScale') {
			this.renderBoundDropdownSetting(containerEl, t('calendar', 'timeGridScale'), t('calendar', 'timeGridScaleDesc'), 'calendarTimeGridScale', {
				value: String(this.settings.calendarTimeGridScale),
				dropdownOptions: CALENDAR_TIME_GRID_SCALE_OPTIONS.map(scale => ({
					value: String(scale),
					label: `${this.formatCalendarTimeGridScaleLabel(scale)}x`,
				})),
				normalize: value => {
					const parsed = Number.parseFloat(value);
					return CALENDAR_TIME_GRID_SCALE_OPTIONS.includes(parsed as typeof CALENDAR_TIME_GRID_SCALE_OPTIONS[number])
						? parsed
						: DEFAULT_SETTINGS.calendarTimeGridScale;
				},
			});
		}
		if (key === 'calendarTouchTimeGridTaskMoveEnabled') {
			this.renderBoundToggleSetting(containerEl, t('calendar', 'touchTimeGridTaskMove'), t('calendar', 'touchTimeGridTaskMoveDesc'), 'calendarTouchTimeGridTaskMoveEnabled');
		}
		if (key === 'calendarTouchDragLongPressMs') {
			this.renderBoundClampedNumericSetting(containerEl, t('calendar', 'touchDragLongPress'), t('calendar', 'touchDragLongPressDesc'), 'calendarTouchDragLongPressMs', {
				min: 150,
				max: 600,
				fallback: DEFAULT_SETTINGS.calendarTouchDragLongPressMs,
				step: '1',
			});
		}
		if (key === 'calendarTouchDragCancelDistancePx') {
			this.renderBoundClampedNumericSetting(containerEl, t('calendar', 'touchDragCancelDistance'), t('calendar', 'touchDragCancelDistanceDesc'), 'calendarTouchDragCancelDistancePx', {
				min: 4,
				max: 24,
				fallback: DEFAULT_SETTINGS.calendarTouchDragCancelDistancePx,
				step: '1',
			});
		}
		if (key === 'calendarSidebarShowWeekNumbers') {
			this.renderBoundToggleSetting(containerEl, t('calendar', 'showWeekNumbers'), t('calendar', 'showWeekNumbersDesc'), 'calendarSidebarShowWeekNumbers');
		}
		if (key === 'calendarShowAllDayLane') {
			this.renderBoundToggleSetting(containerEl, t('calendar', 'showAllDayLane'), t('calendar', 'showAllDayLaneDesc'), 'calendarShowAllDayLane');
		}
		if (key === 'calendarShowDueMarkers') {
			this.renderBoundToggleSetting(containerEl, t('calendar', 'showDueLane'), t('calendar', 'showDueLaneDesc'), 'calendarShowDueMarkers');
		}
		if (key === 'calendarSidebarWidthPx') {
			this.renderBoundClampedNumericSetting(containerEl, t('calendar', 'sidebarWidth'), t('calendar', 'sidebarWidthDesc'), 'calendarSidebarWidthPx', {
				min: CALENDAR_SIDEBAR_WIDTH_MIN,
				max: CALENDAR_SIDEBAR_WIDTH_MAX,
				fallback: DEFAULT_SETTINGS.calendarSidebarWidthPx,
				step: '1',
			});
		}
		if (key === 'calendarSidebarCalendarsDefaultExpanded') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'calendarSidebarCalendarsDefaultState'), t('settings', 'calendarSidebarCalendarsDefaultStateDesc'), 'calendarSidebarCalendarsDefaultExpanded', {
				value: this.settings.calendarSidebarCalendarsDefaultExpanded ? 'expanded' : 'collapsed',
				dropdownOptions: [
					{ value: 'expanded', label: t('settings', 'expanded') },
					{ value: 'collapsed', label: t('settings', 'collapsed') },
				],
				normalize: value => value !== 'collapsed',
				onBeforeSave: () => this.normalizeCalendarSidebarDefaultState('calendarSidebarCalendarsDefaultExpanded'),
				onAfterChange: () => this.redisplayPreservingScroll(),
			});
		}
		if (key === 'calendarSidebarTaskPoolDefaultExpanded') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'calendarSidebarTaskPoolDefaultState'), t('settings', 'calendarSidebarTaskPoolDefaultStateDesc'), 'calendarSidebarTaskPoolDefaultExpanded', {
				value: this.settings.calendarSidebarTaskPoolDefaultExpanded ? 'expanded' : 'collapsed',
				dropdownOptions: [
					{ value: 'expanded', label: t('settings', 'expanded') },
					{ value: 'collapsed', label: t('settings', 'collapsed') },
				],
				normalize: value => value !== 'collapsed',
				onBeforeSave: () => this.normalizeCalendarSidebarDefaultState('calendarSidebarTaskPoolDefaultExpanded'),
				onAfterChange: () => this.redisplayPreservingScroll(),
			});
		}
	}

	private renderCalendarPresetsSection(containerEl: HTMLElement): void {
		const presetsSection = containerEl.createDiv('operon-calendar-presets-settings-list');
		presetsSection.addClass('operon-settings-add-list-section');
		presetsSection.addClass('operon-settings-card-list-section');
		const calendarPresetsDescEl = presetsSection.createEl('p', {
			text: t('calendar', 'viewPresetsDesc'),
			cls: 'operon-settings-muted-block',
		});
		calendarPresetsDescEl.dataset.operonSettingsSearchId = 'views.calendarPresets';

		const listEl = presetsSection.createDiv('operon-calendar-preset-list');
		const renderList = (): void => {
			listEl.empty();
			for (let index = 0; index < this.settings.calendarPresets.length; index++) {
				this.renderCalendarPresetRow(listEl, this.settings.calendarPresets[index], index, renderList);
			}
		};
		renderList();

		const addRowEl = presetsSection.createDiv('operon-settings-add-row');
		const addBtn = createSettingsAddButton(addRowEl, t('calendar', 'addPresetButton').replace(/^\+\s*/, ''));
		addBtn.addEventListener('click', settingsAsyncHandler('settings calendar preset add failed', async () => {
			const preset: CalendarPreset = {
				id: createCalendarPresetId(),
				name: t('calendar', 'newPresetName', { number: String(this.settings.calendarPresets.length + 1) }),
				surfaceType: 'timeGrid',
				weekCount: 2,
				focusedWeekNumber: 1,
				dayCount: 7,
				todayPosition: 1,
				slotMinutes: 15,
				filterSetId: null,
				navigationMode: 'sidebar',
				showAllDayLane: true,
				showDueMarkers: true,
				showWeekends: true,
				showProjectedOccurrences: true,
				showExternalCalendars: true,
				hiddenTimeStart: '00:00',
				hiddenTimeEnd: '06:00',
				colorSource: 'noColor',
				appearanceModeLight: 'theme',
				appearanceModeDark: 'theme',
				externalCalendarVisibility: {},
			};
			this.openCalendarPresetSettingsModal(preset, async saved => {
				this.applyCalendarPresetSaveEffects(saved);
				this.settings.calendarPresets.push(saved);
				if (!this.settings.calendarDefaultPresetId) {
					this.settings.calendarDefaultPresetId = this.settings.calendarPresets[0]?.id ?? null;
				}
				await this.saveSettings();
				renderList();
			});
		}));
	}

	private normalizeCalendarSidebarDefaultState(changedKey: CalendarSidebarDefaultStateKey): void {
		const normalized = normalizeCalendarSidebarDefaultExpansionState({
			calendarSidebarCalendarsDefaultExpanded: this.settings.calendarSidebarCalendarsDefaultExpanded,
			calendarSidebarTaskPoolDefaultExpanded: this.settings.calendarSidebarTaskPoolDefaultExpanded,
		}, changedKey);
		this.settings.calendarSidebarCalendarsDefaultExpanded = normalized.calendarSidebarCalendarsDefaultExpanded;
		this.settings.calendarSidebarTaskPoolDefaultExpanded = normalized.calendarSidebarTaskPoolDefaultExpanded;
		this.settings.calendarSidebarFinishedTasksDefaultExpanded = false;
	}

	private renderExternalCalendarsSection(containerEl: HTMLElement): void {
		const externalSection = containerEl.createDiv('operon-calendar-external-settings-list');
		externalSection.addClass('operon-settings-add-list-section');
		externalSection.addClass('operon-settings-card-list-section');
		const description = externalSection.createEl('p', {
			text: t('settings', 'externalCalendarsDesc'),
			cls: 'operon-settings-muted-block',
		});
		description.dataset.operonSettingsSearchId = 'integrations.externalCalendars';

		const listEl = externalSection.createDiv('operon-external-calendar-list');
		const renderList = (): void => {
			listEl.empty();
			if (this.settings.externalCalendars.length === 0) {
				listEl.createEl('p', {
					text: t('settings', 'externalCalendarsEmpty'),
					cls: 'operon-settings-muted-block',
				});
			} else {
				for (let index = 0; index < this.settings.externalCalendars.length; index++) {
					this.renderExternalCalendarSourceRow(listEl, this.settings.externalCalendars[index], index, renderList);
				}
			}
		};
		renderList();

		const addRowEl = externalSection.createDiv('operon-settings-add-row');
		const addBtn = createSettingsAddButton(addRowEl, t('settings', 'externalCalendarsAddButton').replace(/^\+\s*/, ''));
		addBtn.addEventListener('click', settingsAsyncHandler('settings external calendar add failed', async () => {
			const newSource: ExternalCalendarSource = {
				id: createExternalCalendarSourceId(),
				type: 'ics',
				name: '',
				url: '',
				color: '#8ecae6',
				enabled: true,
				hideCreatedEvents: false,
				refreshIntervalHours: 1,
			};
			this.settings.externalCalendars.push(newSource);
			await this.saveSettings();
			renderList();
			this.openExternalCalendarSourceEditModal(newSource, true, renderList);
		}));
	}

	private renderExternalCalendarSourceRow(
		listEl: HTMLElement,
		source: ExternalCalendarSource,
		index: number,
		refresh: () => void,
	): void {
		const displayName = source.name.trim() || t('settings', 'externalCalendarUntitled');
		const total = this.settings.externalCalendars.length;

		const card = createSettingsListCard({
			containerEl: listEl,
			icon: 'globe',
			title: displayName,
			className: 'operon-external-calendar-card',
		});

		const status = card.metaEl;
		status.addClass('operon-external-calendar-source-status');
		status.dataset.sourceId = source.id;
		this.renderExternalCalendarStatus(status, source.id);

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'externalCalendarMoveUp'),
			ariaLabel: `${t('settings', 'externalCalendarMoveUp')}: ${displayName}`,
			icon: 'arrow-up',
			disabled: index === 0,
			errorContext: 'settings external calendar move up failed',
			onClick: async () => {
				if (index === 0) return;
				if (await this.moveExternalCalendarSource(index, -1)) refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'externalCalendarMoveDown'),
			ariaLabel: `${t('settings', 'externalCalendarMoveDown')}: ${displayName}`,
			icon: 'arrow-down',
			disabled: index === total - 1,
			errorContext: 'settings external calendar move down failed',
			onClick: async () => {
				if (index >= total - 1) return;
				if (await this.moveExternalCalendarSource(index, 1)) refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'externalCalendarEditAria', { name: displayName }),
			ariaLabel: t('settings', 'externalCalendarEditAria', { name: displayName }),
			tooltip: t('settings', 'externalCalendarEditTooltip'),
			text: 'Edit',
			wide: true,
			onClick: () => {
				this.openExternalCalendarSourceEditModal(source, false, refresh);
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'externalCalendarRemove'),
			ariaLabel: `${t('settings', 'externalCalendarRemove')}: ${displayName}`,
			icon: 'trash-2',
			danger: true,
			errorContext: 'settings external calendar remove failed',
			onClick: async () => {
				const confirmed = await this.confirmDeleteExternalCalendarSource(displayName);
				if (!confirmed) return;
				this.settings.externalCalendars = this.settings.externalCalendars.filter(entry => entry.id !== source.id);
				for (const preset of this.settings.calendarPresets) {
					delete preset.externalCalendarVisibility[source.id];
				}
				await this.saveSettings();
				refresh();
			},
		});
	}

	public refreshExternalCalendarStatuses(): void {
		for (const el of Array.from(this.containerEl.querySelectorAll<HTMLElement>('.operon-external-calendar-source-status'))) {
			if (el.dataset.sourceId) this.renderExternalCalendarStatus(el, el.dataset.sourceId);
		}
	}

	private renderExternalCalendarStatus(containerEl: HTMLElement, sourceId: string): void {
		containerEl.empty();
		const cache = this.storage.externalCalendars.getSource(sourceId);
		const syncedAt = this.formatSettingsDateTime(cache?.syncedAt ?? null);
		createSettingsListCardChip({
			containerEl,
			icon: 'clock',
			label: t('settings', 'externalCalendarLastSynced', { value: syncedAt }),
		});
		if (cache?.lastError) {
			createSettingsListCardChip({
				containerEl,
				icon: 'alert-triangle',
				label: t('settings', 'externalCalendarLastError', { value: cache.lastError }),
				className: 'is-error',
			});
		}
	}

	private openExternalCalendarSourceEditModal(
		source: ExternalCalendarSource,
		isNew: boolean,
		refresh: () => void,
	): void {
		const clone: ExternalCalendarSource = { ...source };
		scopeSettingsModal(new ExternalCalendarSourceEditModal({
			app: this.app,
			source: clone,
			isNew,
			onSave: settingsAsyncHandler('settings external calendar edit failed', async (saved: ExternalCalendarSource) => {
				saved.enabled = true;
				const idx = this.settings.externalCalendars.findIndex(s => s.id === saved.id);
				if (idx >= 0) this.settings.externalCalendars[idx] = saved;
				await this.saveSettings();
				refresh();
			}),
			onCancel: settingsAsyncHandler('settings external calendar add cancel failed', async () => {
				this.settings.externalCalendars = this.settings.externalCalendars.filter(s => s.id !== source.id);
				await this.saveSettings();
				refresh();
			}),
			onSyncNow: async () => {
				await this.syncExternalCalendarSourceNow(source.id);
				refresh();
			},
		}), true).open();
	}

	private formatSettingsDateTime(value: string | null): string {
		if (!value) return t('settings', 'externalCalendarSyncNever');
		const parsed = new Date(value);
		if (Number.isNaN(parsed.getTime())) return t('settings', 'externalCalendarSyncNever');
		return new Intl.DateTimeFormat(getAppLocale(this.app), {
			dateStyle: 'medium',
			timeStyle: 'short',
		}).format(parsed);
	}

	private renderKanbanSetting(containerEl: HTMLElement, key: string): void {
		if (key === 'kanbanDefaultPresetId') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'kanbanDefaultPreset'), t('settings', 'kanbanDefaultPresetDesc'), 'kanbanDefaultPresetId', {
				value: this.settings.kanbanDefaultPresetId ?? this.settings.kanbanPresets[0]?.id ?? '',
				dropdownOptions: [],
				configure: drop => {
					for (const preset of this.settings.kanbanPresets) {
						drop.addOption(preset.id, preset.name);
					}
				},
				normalize: value => value ? value : (this.settings.kanbanPresets[0]?.id ?? null),
				onAfterChange: () => this.updateNativeSettingsDefinitions(),
			});
		} else if (key === 'kanbanShowHoverAddButton') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'kanbanShowHoverAddButton'), t('settings', 'kanbanShowHoverAddButtonDesc'), 'kanbanShowHoverAddButton');
		} else if (key === 'kanbanTaskShowNotesPreview') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'kanbanTaskShowNotesPreview'), t('settings', 'kanbanTaskShowNotesPreviewDesc'), 'kanbanTaskShowNotesPreview');
		} else if (key === 'kanbanTaskShowSubtaskProgress') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'kanbanTaskShowSubtaskProgress'), t('settings', 'kanbanTaskShowSubtaskProgressDesc'), 'kanbanTaskShowSubtaskProgress');
		} else if (key === 'kanbanTaskShowPlainCheckboxProgress') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'kanbanTaskShowPlainCheckboxProgress'), t('settings', 'kanbanTaskShowPlainCheckboxProgressDesc'), 'kanbanTaskShowPlainCheckboxProgress');
		}
	}

	private renderKanbanPresetsSection(containerEl: HTMLElement): void {
		const refresh = (): void => this.redisplayPreservingScroll();
		const presetsSection = containerEl.createDiv('operon-kanban-presets-settings-list');
		presetsSection.addClass('operon-settings-add-list-section');
		presetsSection.addClass('operon-settings-card-list-section');
		const kanbanPresetsDescEl = presetsSection.createEl('p', {
			text: t('settings', 'kanbanPresetsDesc'),
			cls: 'operon-settings-muted-block',
		});
		kanbanPresetsDescEl.dataset.operonSettingsSearchId = 'views.kanbanPresets';
		const listEl = presetsSection.createDiv('operon-kanban-preset-list');
		const renderList = (): void => {
			listEl.empty();
			for (let index = 0; index < this.settings.kanbanPresets.length; index++) {
				this.renderKanbanPresetRow(listEl, this.settings.kanbanPresets[index], index, refresh, refresh);
			}
		};
		renderList();

		const addRowEl = presetsSection.createDiv('operon-settings-add-row');
		const addBtn = createSettingsAddButton(addRowEl, t('settings', 'kanbanAddPresetButton').replace(/^\+\s*/, ''));
		addBtn.addEventListener('click', settingsAsyncHandler('settings kanban preset add failed', async () => {
			const preset: KanbanPreset = {
				id: createKanbanPresetId(),
				name: t('settings', 'kanbanNewPresetName', { number: String(this.settings.kanbanPresets.length + 1) }),
				pipelineId: null,
				filterSetId: null,
				swimlaneBy: 'priority',
				colorSource: 'noColor',
				cardImageSource: 'none',
				appearanceModeLight: 'theme',
				appearanceModeDark: 'theme',
				collapseEmptyColumns: true,
				collapseEmptySwimlanes: true,
				autoCollapseFinishedColumns: false,
				sortMode: 'automatic',
				sortRules: createDefaultKanbanSortRules(),
			};
			this.openKanbanPresetSettingsModal(preset, async saved => {
				await this.storage.createKanbanPreset(saved);
				this.notifySettingsChanged();
				refresh();
			});
		}));
	}

	private renderKanbanPresetRow(
		listEl: HTMLElement,
		preset: KanbanPreset,
		index: number,
		refresh: () => void,
		refreshTab: () => void,
	): void {
		const total = this.settings.kanbanPresets.length;
		const isOnlyPreset = total === 1;
		const presetName = preset.name.trim() || t('settings', 'kanbanFallbackPresetName', { number: String(index + 1) });
		const pipelineName = kanbanAxisSummary(preset, 'columns', this.settings);
		const filterName = getNormalFilterSets(this.settings.filterSets).find(entry => entry.id === preset.filterSetId)?.name ?? t('calendar', 'noFilter');
		const swimlaneLabel = kanbanAxisSummary(preset, 'swimlanes', this.settings);
		const card = createSettingsListCard({
			containerEl: listEl,
			icon: 'square-kanban',
			title: presetName,
			className: 'operon-kanban-preset-card',
		});

		if (preset.id === this.settings.kanbanDefaultPresetId) {
			createSettingsListCardChip({
				containerEl: card.metaEl,
				label: t('settings', 'default'),
			});
		}
		createSettingsListCardChip({
			containerEl: card.metaEl,
			icon: 'git-branch',
			label: pipelineName,
		});
		createSettingsListCardChip({
			containerEl: card.metaEl,
			icon: 'filter',
			label: filterName,
		});
		createSettingsListCardChip({
			containerEl: card.metaEl,
			icon: 'rows-3',
			label: swimlaneLabel,
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'moveUp'),
			ariaLabel: `${t('settings', 'moveUp')}: ${presetName}`,
			icon: 'arrow-up',
			disabled: index === 0,
			errorContext: 'settings kanban preset move up failed',
			onClick: async () => {
				if (await this.moveKanbanPreset(index, -1)) refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'moveDown'),
			ariaLabel: `${t('settings', 'moveDown')}: ${presetName}`,
			icon: 'arrow-down',
			disabled: index === total - 1,
			errorContext: 'settings kanban preset move down failed',
			onClick: async () => {
				if (await this.moveKanbanPreset(index, 1)) refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('tooltips', 'editKanbanPreset', { name: presetName }),
			ariaLabel: t('tooltips', 'editKanbanPreset', { name: presetName }),
			text: 'Edit',
			wide: true,
			onClick: () => {
				this.openKanbanPresetSettingsModal(preset, async (saved, expected) => {
					await this.storage.saveKanbanPresetIfUnchanged(expected, saved);
					this.notifySettingsChanged();
					refresh();
				});
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'kanbanDuplicatePreset'),
			ariaLabel: `${t('settings', 'kanbanDuplicatePreset')}: ${presetName}`,
			icon: 'copy',
			errorContext: 'settings kanban preset duplicate failed',
			onClick: async () => {
				const copy: KanbanPreset = {
					...preset,
					...(preset.axes === undefined ? {} : { axes: cloneKanbanAxesPayload(preset.axes) }),
					id: createKanbanPresetId(),
					name: `${presetName} Copy`,
					sortRules: preset.sortRules.map(rule => ({ ...rule })),
					...(preset.columnSortOverrides?.length ? { columnSortOverrides: preset.columnSortOverrides.map(override => ({
						...override,
						sortRules: override.sortRules.map(rule => ({ ...rule })),
					})) } : {}),
				};
				await this.storage.createKanbanPreset(copy, preset);
				this.notifySettingsChanged();
				refreshTab();
			},
		});

		const isFavorite = isPresetFavorite(this.settings.presetFavorites, 'kanban', preset.id);
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: getPresetFavoriteActionLabel(isFavorite),
			ariaLabel: `${getPresetFavoriteActionLabel(isFavorite)}: ${presetName}`,
			icon: 'star',
			className: 'operon-preset-favorite-button',
			active: isFavorite,
			errorContext: 'settings kanban preset favorite failed',
			onClick: async () => {
				await this.toggleSavedPresetFavorite('kanban', preset.id, this.settings.kanbanPresets.some(entry => entry.id === preset.id));
				refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('calendar', 'deletePresetConfirm'),
			ariaLabel: `${t('calendar', 'deletePresetConfirm')}: ${presetName}`,
			icon: 'trash-2',
			disabled: isOnlyPreset,
			danger: true,
			errorContext: 'settings kanban preset remove failed',
			onClick: async () => {
				if (this.settings.kanbanPresets.length === 1) {
					new Notice(t('settings', 'kanbanAtLeastOnePresetRequired'));
					return;
				}
				const confirmed = await this.confirmDeleteKanbanPreset(presetName);
				if (!confirmed) return;
				const deleted = await this.storage.deleteKanbanPresetWithFavoriteCleanup(preset.id);
				if (!deleted) return;
				await removeKanbanManualOrderForPresetDelete(preset.id, this.removeKanbanManualOrder);
				refreshTab();
			},
		});
	}

	private renderTableSetting(containerEl: HTMLElement, key: string): void {
		if (key === 'tableDefaultPresetId') {
			const tablePresets = this.getAvailableTablePresets();
			this.markSettingsSearchTarget(renderDropdownSetting({
				containerEl,
				name: t('settings', 'tableDefaultPreset'),
				desc: t('settings', 'tableDefaultPresetDesc'),
				value: this.settings.tableDefaultPresetId ?? tablePresets[0]?.id ?? '',
				options: [],
				configure: drop => {
					const labels = this.getTablePresetOptionLabels(tablePresets);
					for (const preset of tablePresets) {
						drop.addOption(preset.id, labels.get(preset.id) ?? preset.name);
					}
					const defaultPresetId = this.settings.tableDefaultPresetId;
					if (defaultPresetId && !tablePresets.some(preset => preset.id === defaultPresetId)) {
						const source = this.getTablePresetSourceMetadata(defaultPresetId);
						if (source?.kind === 'conflict' || source?.kind === 'missing') {
							drop.addOption(defaultPresetId, `${source.name} (${t('settings', source.kind === 'missing'
								? 'tablePresetMissingFile'
								: 'tablePresetConflict')})`);
						}
					}
				},
				onChange: settingsAsyncHandler('settings table default preset save failed', async value => {
					await this.saveTableSettingsAndRefresh(() => {
						this.settings.tableDefaultPresetId = value ? value : (tablePresets[0]?.id ?? null);
					});
				}),
			}), 'tableDefaultPresetId');
		}
		if (key === 'tableDefaultFolder') {
			this.renderBoundTextSetting(
				containerEl,
				t('settings', 'tableDefaultFolder'),
				t('settings', 'tableDefaultFolderDesc'),
				'tableDefaultFolder',
				{
					placeholder: t('settings', 'tableDefaultFolderPlaceholder'),
					settingClass: 'operon-settings-long-text-setting',
					controlClass: 'operon-settings-input-long',
					normalize: normalizeSettingsFolderPath,
					configure: text => {
						new FolderSuggest(this.app, text.inputEl, settingsAsyncHandler('settings table default folder selection failed', async folder => {
							this.settings.tableDefaultFolder = normalizeSettingsFolderPath(folder.path);
							await this.saveSettings();
						}));
					},
				},
			);
		}
		if (key === 'tableEmbedVisibleRows') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'tableEmbedVisibleRows'), t('settings', 'tableEmbedVisibleRowsDesc'), 'tableEmbedVisibleRows', {
				value: String(this.settings.tableEmbedVisibleRows) as `${TableEmbedVisibleRows}`,
				dropdownOptions: TABLE_EMBED_VISIBLE_ROW_OPTIONS.map(rows => ({
					value: String(rows) as `${TableEmbedVisibleRows}`,
					label: t('settings', 'tableEmbedVisibleRowsOption', { rows: String(rows) }),
				})),
				normalize: value => normalizeTableEmbedVisibleRows(value, DEFAULT_SETTINGS.tableEmbedVisibleRows),
				onAfterChange: () => this.applyPendingSettingsChange(),
			});
		}
		if (key === 'tableEmbedDefaultWidthPercent') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'tableEmbedDefaultWidthPercent'), t('settings', 'tableEmbedDefaultWidthPercentDesc'), 'tableEmbedDefaultWidthPercent', {
				value: String(this.settings.tableEmbedDefaultWidthPercent) as `${TableEmbedDefaultWidthPercent}`,
				dropdownOptions: TABLE_EMBED_DEFAULT_WIDTH_PERCENT_OPTIONS.map(width => ({
					value: String(width) as `${TableEmbedDefaultWidthPercent}`,
					label: `${String(width)}%`,
				})),
				normalize: value => normalizeTableEmbedDefaultWidthPercent(value, DEFAULT_SETTINGS.tableEmbedDefaultWidthPercent),
				onAfterChange: () => this.applyPendingSettingsChange(),
			});
		}
		if (key === 'tableShowLineNumbers') {
			this.renderBoundToggleSetting(
				containerEl,
				t('settings', 'tableShowLineNumbers'),
				t('settings', 'tableShowLineNumbersDesc'),
				'tableShowLineNumbers',
				{ onAfterChange: () => this.applyPendingSettingsChange() },
			);
		}
		if (key === 'tableShowTaskIcon') {
			this.renderBoundToggleSetting(
				containerEl,
				t('settings', 'tableShowTaskIcon'),
				t('settings', 'tableShowTaskIconDesc'),
				'tableShowTaskIcon',
				{ onAfterChange: () => this.applyPendingSettingsChange() },
			);
		}
		if (key === 'tableShowTaskDataTypeIcon') {
			this.renderBoundToggleSetting(
				containerEl,
				t('settings', 'tableShowTaskDataTypeIcon'),
				t('settings', 'tableShowTaskDataTypeIconDesc'),
				'tableShowTaskDataTypeIcon',
				{ onAfterChange: () => this.applyPendingSettingsChange() },
			);
		}
	}

	private renderTableRecoveryNotice(containerEl: HTMLElement): void {
		const recoveryDetails = this.tablePresetFileIntegration?.getRecoveryDetails?.();
		if (recoveryDetails && recoveryDetails.health !== 'ready') {
			const details = recoveryDetails;
			const notice = containerEl.createDiv('operon-settings-info-box');
			notice.setAttribute('role', 'status');
			notice.setAttribute('aria-live', 'polite');
			notice.createEl('strong', { text: details.health === 'repaired'
				? t('settings', details.code === 'table-file-duplicate'
					? 'tableFileConflictRecoveryNotice'
					: 'tableFileRecoveryNotice')
				: t('settings', 'tableFileDegradedNotice') });
			if (details?.code) notice.createDiv({
				text: t('settings', 'tableFileRecoveryReason', { reason: details.code }),
			});
			if (details?.detailCode) notice.createDiv({
				text: t('settings', 'tableFileRecoveryDetail', { detail: details.detailCode }),
			});
			for (const diagnostic of details?.fileDiagnostics ?? []) notice.createDiv({
				text: t('settings', 'tableFileRecoveryFileDiagnostic', {
					code: diagnostic.code,
					path: diagnostic.path ?? '—',
				}),
			});
			if (details?.backupPath) notice.createEl('code', { text: details.backupPath });
			if (details?.repairBackupPath) notice.createEl('code', { text: details.repairBackupPath });
			for (const path of details?.affectedPaths ?? []) notice.createEl('code', { text: path });
		}
	}

	private renderTablePresetsSection(containerEl: HTMLElement): () => void {
		const pageEl = containerEl.closest<HTMLElement>('.setting-page');
		const titlebarEl = pageEl?.querySelector<HTMLElement>('.setting-page-titlebar');
		const titleEl = titlebarEl?.querySelector<HTMLElement>('.setting-page-title');
		const ownsPage = (): boolean => !!pageEl && titlebarEl?.parentElement === pageEl
			&& titleEl?.parentElement === titlebarEl && titleEl?.textContent === t('settings', 'tabTables');
		let disposed = false;
		const refreshTablesTab = (): void => {
			if (disposed || !containerEl.isConnected || !containerEl.getClientRects().length
				|| containerEl.ownerDocument.defaultView?.getComputedStyle(containerEl).visibility !== 'visible') return;
			const scrollHost = this.resolveSettingsScrollHost(containerEl);
			const scrollTop = scrollHost?.scrollTop ?? 0;
			const scrollLeft = scrollHost?.scrollLeft ?? 0;
			this.updateNativeSettingsDefinitions();
			if (!scrollHost) return;

			const restore = (): void => {
				if (!ownsPage() || !scrollHost.isConnected || !pageEl?.getClientRects().length) return;
				const maxScrollTop = Math.max(0, scrollHost.scrollHeight - scrollHost.clientHeight);
				const maxScrollLeft = Math.max(0, scrollHost.scrollWidth - scrollHost.clientWidth);
				scrollHost.scrollTop = Math.min(scrollTop, maxScrollTop);
				scrollHost.scrollLeft = Math.min(scrollLeft, maxScrollLeft);
			};
			restore();
			scrollHost.ownerDocument.defaultView?.requestAnimationFrame(restore);
		};

		const refreshOwnedPage = (): void => {
			if (ownsPage()) refreshTablesTab();
		};
		if (ownsPage()) this.refreshTablesSettingsPage = refreshOwnedPage;
		this.renderTableRecoveryNotice(containerEl);
		const presetsSection = containerEl.createDiv('operon-table-presets-settings-list');
		presetsSection.addClass('operon-settings-add-list-section');
		presetsSection.addClass('operon-settings-card-list-section');
		const tablePresetsDescEl = presetsSection.createEl('p', {
			text: t('settings', 'tablePresetsDesc'),
			cls: 'operon-settings-muted-block',
		});
		tablePresetsDescEl.dataset.operonSettingsSearchId = 'views.tablePresets';
		const listEl = presetsSection.createDiv('operon-table-preset-list');
		const renderList = (): void => {
			listEl.empty();
			const presetsById = new Map(this.getAvailableTablePresets().map(preset => [preset.id, preset]));
			const unavailableById = new Map(
				(this.tablePresetFileIntegration?.listUnavailableSources?.() ?? []).map(source => [source.id, source]),
			);
			const renderedIds = new Set<string>();
			for (let index = 0; index < this.settings.tablePresetOrderIds.length; index++) {
				const presetId = this.settings.tablePresetOrderIds[index];
				renderedIds.add(presetId);
				const preset = presetsById.get(presetId);
				if (preset) {
					this.renderTablePresetRow(listEl, preset, index, renderList, refreshTablesTab);
					continue;
				}
				const unavailable = unavailableById.get(presetId);
				if (unavailable) this.renderUnavailableTablePresetRow(listEl, unavailable, refreshTablesTab);
			}
			for (const source of unavailableById.values()) {
				if (!renderedIds.has(source.id)) this.renderUnavailableTablePresetRow(listEl, source, refreshTablesTab);
			}
			for (const preset of presetsById.values()) {
				if (renderedIds.has(preset.id)) continue;
				renderedIds.add(preset.id);
				this.renderTablePresetRow(listEl, preset, null, renderList, refreshTablesTab);
			}
		};
		renderList();

		const addRowEl = presetsSection.createDiv('operon-settings-add-row');
		const addBtn = createSettingsAddButton(addRowEl, t('settings', 'tableAddPresetButton').replace(/^\+\s*/, ''));
		addBtn.addEventListener('click', settingsAsyncHandler('settings table preset add failed', async () => {
			const preset = createTablePresetFromSource(null, t('settings', 'tableFallbackPresetName', {
					number: String(this.settings.tablePresetOrderIds.length + 1),
				}), {
					splitPercent: this.settings.tableGanttDefaultSplitPercent,
					scale: this.settings.tableGanttDefaultScale,
					unitWidthMultiplier: this.settings.tableGanttDefaultUnitWidthMultiplier,
				});
				this.openTablePresetSettingsModal(preset, async (_patch, savedPreset) => {
					if (!await this.delegateTablePresetCreate(savedPreset, 'create', null)) {
						throw new Error('Table file integration is unavailable.');
					}
					refreshTablesTab();
				}, { saveWhenClean: true });
			}));
		return () => {
			disposed = true;
			if (this.refreshTablesSettingsPage === refreshOwnedPage) this.refreshTablesSettingsPage = null;
			closeFloatingPanelsForRoot(containerEl);
		};
	}

	private renderGanttSetting(containerEl: HTMLElement, key: string): void {
		if (key === 'tableGanttDefaultSplitPercent') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'ganttDefaultSplit'), t('settings', 'ganttDefaultSplitDesc'), 'tableGanttDefaultSplitPercent', {
				value: String(this.settings.tableGanttDefaultSplitPercent),
				dropdownOptions: TABLE_GANTT_SPLIT_OPTIONS.map(value => ({ value: String(value), label: `${value}%` })),
				normalize: value => Number(value),
			});
		}
		if (key === 'tableGanttDefaultScale') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'ganttDefaultScale'), t('settings', 'ganttDefaultScaleDesc'), 'tableGanttDefaultScale', {
				value: this.settings.tableGanttDefaultScale,
				dropdownOptions: GANTT_SCALES.map(value => ({ value, label: t('settings', `ganttScale${capitalize(value)}`) })),
				normalize: value => GANTT_SCALES.includes(value) ? value : 'day',
			});
		}
		if (key === 'tableGanttDefaultUnitWidthMultiplier') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'ganttDefaultUnitWidth'), t('settings', 'ganttDefaultUnitWidthDesc'), 'tableGanttDefaultUnitWidthMultiplier', {
				value: String(this.settings.tableGanttDefaultUnitWidthMultiplier),
				dropdownOptions: GANTT_UNIT_WIDTH_MULTIPLIERS.map(value => ({ value: String(value), label: `${value}x` })),
				normalize: value => Number(value) as typeof this.settings.tableGanttDefaultUnitWidthMultiplier,
			});
		}
		if (key === 'tableGanttShowDateStartedMarkers') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'ganttShowDateStartedMarkers'), t('settings', 'ganttShowDateStartedMarkersDesc'), 'tableGanttShowDateStartedMarkers');
		}
		if (key === 'tableGanttShowDateScheduledMarkers') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'ganttShowDateScheduledMarkers'), t('settings', 'ganttShowDateScheduledMarkersDesc'), 'tableGanttShowDateScheduledMarkers');
		}
		if (key === 'tableGanttShowDateDueMarkers') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'ganttShowDateDueMarkers'), t('settings', 'ganttShowDateDueMarkersDesc'), 'tableGanttShowDateDueMarkers');
		}
		if (key === 'tableGanttFocusTodayOnOpen') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'ganttFocusTodayOnOpen'), t('settings', 'ganttFocusTodayOnOpenDesc'), 'tableGanttFocusTodayOnOpen');
		}
		if (key === 'tableGanttMoveOpenDescendantsWithParent') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'ganttMoveOpenDescendantsWithParent'), t('settings', 'ganttMoveOpenDescendantsWithParentDesc'), 'tableGanttMoveOpenDescendantsWithParent');
		}
		if (key === 'tableGanttMoveOpenBlockedTasksWithBlocker') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'ganttMoveOpenBlockedTasksWithBlocker'), t('settings', 'ganttMoveOpenBlockedTasksWithBlockerDesc'), 'tableGanttMoveOpenBlockedTasksWithBlocker');
		}
		if (key === 'tableGanttBarClickAction') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'ganttBarClickAction'), t('settings', 'ganttBarClickActionDesc'), 'tableGanttBarClickAction', {
				value: this.settings.tableGanttBarClickAction,
				dropdownOptions: [
					{ value: 'none', label: t('settings', 'ganttBarClickNoAction') },
					{ value: 'openTaskEditor', label: t('settings', 'ganttBarClickOpenTaskEditor') },
					{ value: 'goToSource', label: t('settings', 'ganttBarClickGoToSource') },
					{ value: 'contextMenu', label: t('settings', 'ganttBarClickContextMenu') },
				],
				normalize: value => ['none', 'openTaskEditor', 'goToSource', 'contextMenu'].includes(value)
					? value
					: DEFAULT_SETTINGS.tableGanttBarClickAction,
			});
		}
		if (key === 'tableGanttBarRightClickAction') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'ganttBarRightClickAction'), t('settings', 'ganttBarRightClickActionDesc'), 'tableGanttBarRightClickAction', {
				value: this.settings.tableGanttBarRightClickAction,
				dropdownOptions: [
					{ value: 'none', label: t('settings', 'ganttBarClickNoAction') },
					{ value: 'openTaskEditor', label: t('settings', 'ganttBarClickOpenTaskEditor') },
					{ value: 'goToSource', label: t('settings', 'ganttBarClickGoToSource') },
					{ value: 'contextMenu', label: t('settings', 'ganttBarClickContextMenu') },
				],
				normalize: value => ['none', 'openTaskEditor', 'goToSource', 'contextMenu'].includes(value)
					? value
					: DEFAULT_SETTINGS.tableGanttBarRightClickAction,
			});
		}
		if (key === 'tableGanttOneDayClickBehavior') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'ganttOneDayClick'), t('settings', 'ganttOneDayClickDesc'), 'tableGanttOneDayClickBehavior', {
				value: this.settings.tableGanttOneDayClickBehavior,
				dropdownOptions: [
					{ value: 'scheduled', label: t('settings', 'ganttOneDayClickScheduled') },
					{ value: 'dateRange', label: t('settings', 'ganttOneDayClickRange') },
				],
				normalize: value => value === 'dateRange' ? 'dateRange' : 'scheduled',
			});
		}
	}

	private promptSettingsConfirmation(options: ConstructorParameters<typeof ConfirmActionModal>[1]): Promise<boolean> {
		return new Promise(resolve => scopeSettingsModal(new ConfirmActionModal(this.app, options, resolve), true).open());
	}

	private renderTablePresetRow(
		listEl: HTMLElement,
		preset: TablePreset,
		index: number | null,
		refresh: () => void,
		refreshTab: () => void,
	): void {
		const total = this.settings.tablePresetOrderIds.length;
		const isOnlyPreset = this.getAvailableTablePresets().length === 1;
		const presetName = preset.name.trim() || t('settings', 'tableFallbackPresetName', {
			number: String((index ?? total) + 1),
		});
		const scopeName = this.getTablePresetScopeLabel(preset);
		const visibleColumnCount = preset.columns.filter(column => !column.hidden).length;
		const groupLabel = preset.groupBy ? this.getTableFieldLabel(preset.groupBy) : t('table', 'noGrouping');
		const source = this.getTablePresetSourceMetadata(preset.id);
		const previousPresetId = index !== null ? this.settings.tablePresetOrderIds[index - 1] : null;
		const nextPresetId = index !== null ? this.settings.tablePresetOrderIds[index + 1] : null;
		const previousSource = previousPresetId ? this.getTablePresetSourceMetadata(previousPresetId) : null;
		const nextSource = nextPresetId ? this.getTablePresetSourceMetadata(nextPresetId) : null;
		const previousUnavailable = previousSource?.kind === 'missing' || previousSource?.kind === 'conflict';
		const nextUnavailable = nextSource?.kind === 'missing' || nextSource?.kind === 'conflict';
		const card = createSettingsListCard({
			containerEl: listEl,
			icon: 'table-2',
			title: presetName,
			className: 'operon-table-preset-card',
		});
		if (source?.kind === 'file-backed' && source.path) {
			card.metaEl.createSpan({
				cls: 'setting-item-description',
				text: source.path,
			});
		}

		if (preset.id === this.settings.tableDefaultPresetId) {
			createSettingsListCardChip({
				containerEl: card.metaEl,
				label: t('settings', 'default'),
			});
		}
		createSettingsListCardChip({
			containerEl: card.metaEl,
			icon: 'filter',
			label: scopeName,
		});
		createSettingsListCardChip({
			containerEl: card.metaEl,
			icon: 'columns-3',
			label: `${t('table', 'presetSectionColumns')}: ${String(visibleColumnCount)}`,
		});
		createSettingsListCardChip({
			containerEl: card.metaEl,
			icon: 'rows-3',
			label: `${t('table', 'groupBy')}: ${groupLabel}`,
		});
		if (preset.sortRules.length > 0) {
			createSettingsListCardChip({
				containerEl: card.metaEl,
				icon: 'arrow-up-down',
				label: `${t('table', 'presetSectionSort')}: ${String(preset.sortRules.length)}`,
			});
		}
		if (preset.summaries.length > 0) {
			createSettingsListCardChip({
				containerEl: card.metaEl,
				icon: 'sigma',
				label: `${t('table', 'presetSectionSummaries')}: ${String(preset.summaries.length)}`,
			});
		}

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'moveUp'),
			ariaLabel: `${t('settings', 'moveUp')}: ${presetName}`,
			icon: 'arrow-up',
			disabled: previousUnavailable || index === null || index === 0,
			errorContext: 'settings table preset move up failed',
			onClick: async () => {
				if (index !== null && await this.moveTablePreset(index, -1)) refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'moveDown'),
			ariaLabel: `${t('settings', 'moveDown')}: ${presetName}`,
			icon: 'arrow-down',
			disabled: nextUnavailable || index === null || index === total - 1,
			errorContext: 'settings table preset move down failed',
			onClick: async () => {
				if (index !== null && await this.moveTablePreset(index, 1)) refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('table', 'editPreset'),
			ariaLabel: `${t('table', 'editPreset')}: ${presetName}`,
			text: t('table', 'editPreset'),
			wide: true,
			disabled: source?.kind === 'missing' || source?.kind === 'conflict',
			onClick: () => {
				this.openTablePresetSettingsModal(preset, async patch => {
					if (!await this.delegateTablePresetPatch(patch)) {
						throw new Error('Table file integration is unavailable.');
					}
					refresh();
				});
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('table', 'duplicatePreset'),
			ariaLabel: `${t('table', 'duplicatePreset')}: ${presetName}`,
			icon: 'copy',
			errorContext: 'settings table preset duplicate failed',
			onClick: async () => {
				const copy = createTablePresetFromSource(preset, t('table', 'duplicatePresetName', { name: presetName }));
				if (!await this.delegateTablePresetCreate(copy, 'duplicate', preset.id)) {
					throw new Error('Table file integration is unavailable.');
				}
				refreshTab();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('table', 'copyEmbedCode'),
			ariaLabel: `${t('table', 'copyEmbedCode')}: ${presetName}`,
			text: '</>',
			monospace: true,
			errorContext: 'settings table preset embed copy failed',
			onClick: async () => {
				await this.copyTablePresetEmbedCode(preset);
			},
		});

		const isFavorite = isPresetFavorite(this.settings.presetFavorites, 'table', preset.id);
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: getPresetFavoriteActionLabel(isFavorite),
			ariaLabel: `${getPresetFavoriteActionLabel(isFavorite)}: ${presetName}`,
			icon: 'star',
			className: 'operon-preset-favorite-button',
			active: isFavorite,
			errorContext: 'settings table preset favorite failed',
			onClick: async () => {
				await this.saveTableSettingsAndRefresh(() => {
					if (!this.getAvailableTablePresets().some(entry => entry.id === preset.id)) return;
					this.settings.presetFavorites = togglePresetFavorite(this.settings.presetFavorites, 'table', preset.id);
				});
				refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('table', 'deletePreset'),
			ariaLabel: `${t('table', 'deletePreset')}: ${presetName}`,
			icon: 'trash-2',
			disabled: isOnlyPreset
				|| source?.kind !== 'file-backed'
				|| !this.tablePresetFileIntegration?.deletePreset,
			danger: true,
			errorContext: 'settings table preset remove failed',
			onClick: async () => {
				if (source?.kind !== 'file-backed' || !this.tablePresetFileIntegration?.deletePreset) return;
				await this.tablePresetFileIntegration.deletePreset(preset.id);
				refreshTab();
			},
		});
	}

	private renderUnavailableTablePresetRow(
		listEl: HTMLElement,
		source: TablePresetSettingsSourceMetadata,
		refreshTab: () => void,
	): void {
		const card = createSettingsListCard({
			containerEl: listEl,
			icon: 'file-warning',
			title: source.name,
			className: 'operon-table-preset-card is-unavailable',
		});
		if (source.path) card.metaEl.createSpan({ cls: 'setting-item-description', text: source.path });
		createSettingsListCardChip({
			containerEl: card.metaEl,
			label: t('settings', source.kind === 'missing' ? 'tablePresetMissingFile' : 'tablePresetConflict'),
		});
		if (source.id === this.settings.tableDefaultPresetId) {
			createSettingsListCardChip({ containerEl: card.metaEl, label: t('settings', 'default') });
		}
		for (const path of source.paths ?? []) {
			if (path === source.path) continue;
			card.metaEl.createSpan({ cls: 'setting-item-description', text: path });
		}
		if (source.kind === 'conflict' && this.tablePresetFileIntegration?.resolveIdConflict) {
			for (const path of source.paths ?? []) {
				const affectedPaths = (source.paths ?? []).filter(candidate => candidate !== path);
				createSettingsListCardActionButton({
					containerEl: card.actionsEl,
					label: t('settings', 'tableFileConflictKeepOriginal', { name: path.split('/').pop() ?? path }),
					icon: 'file-check-2',
					errorContext: 'settings Table file ID conflict resolution failed',
					onClick: async () => {
						const confirmed = await this.promptSettingsConfirmation({
							title: t('settings', 'tableFileConflictResolveTitle'),
							message: t('settings', 'tableFileConflictResolveMessage', {
								path,
								count: String(affectedPaths.length),
								paths: affectedPaths.join('\n'),
							}),
							confirmText: t('settings', 'tableFileConflictResolve'),
							cancelText: t('buttons', 'cancel'),
							danger: true,
						});
						if (!confirmed) return;
						await this.tablePresetFileIntegration?.resolveIdConflict?.(source.id, path);
						refreshTab();
					},
				});
			}
			return;
		}
	}

	private getTablePresetScopeLabel(preset: TablePreset): string {
		if (!preset.filterSetId) return t('table', 'allTasksScope');
		return getNormalFilterSets(this.settings.filterSets).find(entry => entry.id === preset.filterSetId)?.name
			?? t('calendar', 'noFilter');
	}

	private async copyTablePresetEmbedCode(preset: TablePreset): Promise<void> {
		const code = '```operon-table\npresetId: "' + preset.id + '"\n```';
		await navigator.clipboard.writeText(code);
		new Notice(t('table', 'embedCodeCopied'));
	}

	private getTableFieldLabel(key: string): string {
		return buildTableGroupSortFieldCatalog(this.settings).find(field => field.key === key)?.label ?? key;
	}

	private resolveEffectiveTablePresetId(excludedPresetId?: string): string | null {
		const tablePresets = this.getAvailableTablePresets();
		const availableIds = new Set(tablePresets.map(preset => preset.id));
		for (const presetId of this.settings.tablePresetOrderIds) {
			if (presetId !== excludedPresetId && availableIds.has(presetId)) return presetId;
		}
		return tablePresets.find(preset => preset.id !== excludedPresetId)?.id ?? null;
	}

	private getAvailableTablePresets(): TablePreset[] {
		return this.tablePresetFileIntegration?.listAvailablePresets?.() ?? [];
	}

	private getTablePresetOptionLabels(tablePresets: readonly TablePreset[]): Map<string, string> {
		const nameCounts = new Map<string, number>();
		for (const preset of tablePresets) {
			const key = preset.name.trim().toLocaleLowerCase('en-US');
			nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
		}
		return new Map(tablePresets.map(preset => {
			const name = preset.name.trim();
			if ((nameCounts.get(name.toLocaleLowerCase('en-US')) ?? 0) <= 1) return [preset.id, name];
			const source = this.getTablePresetSourceMetadata(preset.id);
			return [preset.id, source?.path ? `${name} (${source.path})` : `${name} (${preset.id})`];
		}));
	}

	private getTablePresetModalSettings(): OperonSettings {
		const tablePresets = this.getAvailableTablePresets();
		return tablePresets === this.settings.tablePresets
			? this.settings
			: { ...this.settings, tablePresets };
	}

	private getTablePresetSourceMetadata(presetId: string): TablePresetSettingsSourceMetadata | null {
		return this.tablePresetFileIntegration?.getSourceMetadata(presetId) ?? null;
	}

	private async delegateTablePresetCreate(
		preset: TablePreset,
		reason: TablePresetSettingsCreateContext['reason'],
		sourcePresetId: string | null,
	): Promise<boolean> {
		const createPreset = this.tablePresetFileIntegration?.createPreset;
		if (!createPreset) return false;
		await createPreset(cloneTablePreset(preset), { reason, sourcePresetId });
		return true;
	}

	private async delegateTablePresetPatch(patch: TablePresetPatch): Promise<boolean> {
		const source = this.getTablePresetSourceMetadata(patch.id);
		const patchPreset = this.tablePresetFileIntegration?.patchPreset;
		if (source?.kind !== 'file-backed' || !patchPreset) return false;
		await patchPreset(patch, source);
		return true;
	}

	private snapshotTablePresetSettings(): {
		tablePresets: TablePreset[];
		tablePresetFileBindings: OperonSettings['tablePresetFileBindings'];
		tablePresetOrderIds: string[];
		tableDefaultPresetId: string | null;
		presetFavorites: PresetFavorites;
	} {
		return {
			tablePresets: this.settings.tablePresets.map(cloneTablePreset),
			tablePresetFileBindings: this.settings.tablePresetFileBindings.map(binding => ({ ...binding })),
			tablePresetOrderIds: [...this.settings.tablePresetOrderIds],
			tableDefaultPresetId: this.settings.tableDefaultPresetId,
			presetFavorites: clonePresetFavorites(this.settings.presetFavorites),
		};
	}

	private restoreTablePresetSettings(snapshot: ReturnType<OperonSettingsTab['snapshotTablePresetSettings']>): void {
		this.settings.tablePresets = snapshot.tablePresets.map(cloneTablePreset);
		this.settings.tablePresetFileBindings = snapshot.tablePresetFileBindings.map(binding => ({ ...binding }));
		this.settings.tablePresetOrderIds = [...snapshot.tablePresetOrderIds];
		this.settings.tableDefaultPresetId = snapshot.tableDefaultPresetId;
		this.settings.presetFavorites = clonePresetFavorites(snapshot.presetFavorites);
	}

	private async saveTableSettingsAndRefresh(mutator?: () => void): Promise<void> {
		await this.enqueueTablePresetMutation(async () => {
			const snapshot = this.snapshotTablePresetSettings();
			try {
				mutator?.();
				await this.persistSettingsOnly();
			} catch (error) {
				this.restoreTablePresetSettings(snapshot);
				this.hasPendingSettingsChange = false;
				this.onSettingsChanged();
				throw error;
			}
			this.hasPendingSettingsChange = false;
			this.onSettingsChanged();
		});
	}

	private async moveTablePreset(index: number, direction: -1 | 1): Promise<boolean> {
		const targetIndex = index + direction;
		if (targetIndex < 0 || targetIndex >= this.settings.tablePresetOrderIds.length) return false;
		let movedPreset = false;
		await this.saveTableSettingsAndRefresh(() => {
			const currentTargetIndex = index + direction;
			if (currentTargetIndex < 0 || currentTargetIndex >= this.settings.tablePresetOrderIds.length) return;
			const orderIds = [...this.settings.tablePresetOrderIds];
			const [moved] = orderIds.splice(index, 1);
			if (!moved) return;
			orderIds.splice(currentTargetIndex, 0, moved);
			this.settings.tablePresetOrderIds = orderIds;
			const presetsById = new Map(this.getAvailableTablePresets().map(preset => [preset.id, preset]));
			this.settings.tablePresets = orderIds.flatMap(id => {
				const preset = presetsById.get(id);
				return preset ? [preset] : [];
			});
			movedPreset = true;
		});
		if (!movedPreset) return false;
		return true;
	}

	private openTablePresetSettingsModal(
		preset: TablePreset | null,
		onSave?: (patch: TablePresetPatch, preset: TablePreset) => Promise<void>,
		options: { saveWhenClean?: boolean } = {},
	): void {
		const source = preset ? this.getTablePresetSourceMetadata(preset.id) : null;
		const deleteFilePreset = this.tablePresetFileIntegration?.deletePreset;
		scopeSettingsModal(new TablePresetQuickSettingsModal(this.app, {
			getSettings: () => this.getTablePresetModalSettings(),
			filterEditorPickerPresentation: 'modal',
			tableFieldPickerPresentation: 'modal',
			getAdditionalColumnFields: scopedPreset => {
				const settings = this.getTablePresetModalSettings();
				const filterSet = scopedPreset.filterSetId
					? settings.filterSets.find(entry => entry.id === scopedPreset.filterSetId) ?? null
					: null;
				const allTasks = this.indexer?.getAllTasks() ?? [];
				let tasks = resolveTableSearchScopedTasks({
					filterSet,
					tasks: allTasks,
					priorities: settings.priorities,
					pinnedCache: this.pinnedCache,
					scope: scopedPreset.search.scope,
					settings,
					filePropertyContext: this.getFilterFilePropertySnapshot(allTasks) ?? undefined,
				});
				const parent = scopedPreset.search.parent;
				if (this.indexer && parent && parent.mode === scopedPreset.search.scope.projectMode) {
					const visibleIds = resolveTableParentSearchVisibleTaskIds(parent.parentId, parent.mode, tasks, {
						getChildIds: parentId => this.indexer?.secondary.getChildIds(parentId) ?? [],
						getAllDescendantIds: parentId => this.indexer?.secondary.getAllDescendantIds(parentId) ?? [],
					});
					tasks = tasks.filter(task => visibleIds.has(task.operonId));
				}
				return getTableFilePropertyIndex(this.app).getSnapshot(
					tasks,
					this.indexer?.getGeneration() ?? 0,
					{ keyMappings: settings.keyMappings },
				).fields;
			},
			preset,
			onSave: async (patch, savedPreset) => {
				if (onSave) {
					await onSave(patch, savedPreset);
				} else if (await this.delegateTablePresetPatch(patch)) {
					this.redisplayPreservingScroll();
				} else {
					throw new Error('Table file integration is unavailable.');
				}
			},
			onCreate: async created => {
				if (!await this.delegateTablePresetCreate(created, 'create', null)) {
					throw new Error('Table file integration is unavailable.');
				}
				this.redisplayPreservingScroll();
			},
			onDuplicate: async created => {
				if (!await this.delegateTablePresetCreate(created, 'duplicate', preset?.id ?? null)) {
					throw new Error('Table file integration is unavailable.');
				}
				this.redisplayPreservingScroll();
			},
			...(source?.kind === 'file-backed' && deleteFilePreset ? {
				onDelete: (presetId: string) => deleteFilePreset(presetId),
			} : {}),
			onToggleFavorite: async presetId => {
				await this.saveTableSettingsAndRefresh(() => {
					if (!this.getAvailableTablePresets().some(entry => entry.id === presetId)) return;
					this.settings.presetFavorites = togglePresetFavorite(this.settings.presetFavorites, 'table', presetId);
				});
				this.redisplayPreservingScroll();
			},
			onToggleFilterFavorite: filterSetId => this.toggleSavedPresetFavorite(
				'filter',
				filterSetId,
				getNormalFilterSets(this.settings.filterSets).some(entry => entry.id === filterSetId),
			),
			onSaveFilterSet: async filterSet => {
				await this.upsertFilterSet(filterSet);
				await this.saveSettings();
			},
			getFilterModalEvalDeps: () => this.makeEvalDeps(),
			saveWhenClean: options.saveWhenClean,
		}), true).open();
	}

	private async toggleSavedPresetFavorite(kind: PresetFavoriteKind, presetId: string, isStored: boolean): Promise<void> {
		if (!isStored) return;
		await this.storage.togglePresetFavorite(kind, presetId);
	}

	private openKanbanPresetSettingsModal(preset: KanbanPreset | null, onSave: (preset: KanbanPreset, expected: KanbanPreset) => Promise<void>): void {
		scopeSettingsModal(new KanbanPresetQuickSettingsModal(this.app, {
			getTasks: () => this.indexer?.getAllTasks() ?? [],
			getTaskRevision: () => this.indexer?.getGeneration() ?? 0,
			getSettings: () => this.settings,
			filterEditorPickerPresentation: 'modal',
			preset,
			onSave,
			onToggleFavorite: async presetId => {
				await this.toggleSavedPresetFavorite('kanban', presetId, this.settings.kanbanPresets.some(entry => entry.id === presetId));
			},
			onSaveFilterSet: async (filterSet) => {
				await this.upsertFilterSet(filterSet);
				await this.saveSettings();
			},
			onToggleFilterFavorite: filterSetId => this.toggleSavedPresetFavorite(
				'filter',
				filterSetId,
				getNormalFilterSets(this.settings.filterSets).some(entry => entry.id === filterSetId),
			),
			getFilterModalEvalDeps: () => this.makeEvalDeps(),
		}), true).open();
	}

	private replaceKanbanPreset(updated: KanbanPreset): void {
		const index = this.settings.kanbanPresets.findIndex(entry => entry.id === updated.id);
		if (index === -1) return;
		this.settings.kanbanPresets[index] = updated;
		if (!this.settings.kanbanPresets.some(entry => entry.id === this.settings.kanbanDefaultPresetId)) {
			this.settings.kanbanDefaultPresetId = this.settings.kanbanPresets[0]?.id ?? null;
		}
	}

	private renderKanbanSortSection(container: HTMLElement, preset: KanbanPreset): void {
		renderSettingsHeading(container, t('settings', 'kanbanSorting'));
		this.renderKanbanSortConfiguration(container, preset, null);
		renderSettingsHeading(container, t('settings', 'kanbanPipelineColumnSorting'));
		this.renderKanbanPipelineColumnSortSection(container, preset);
	}

	private renderKanbanSortConfiguration(
		container: HTMLElement,
		preset: KanbanPreset,
		statusId: string | null,
		onRemoveOverride?: () => Promise<void>,
	): void {
		const configuration = this.getKanbanSortConfiguration(preset, statusId);
		if (!configuration) return;
		if (statusId === null) this.renderKanbanSortModeControl(container, preset, statusId, configuration);
		if (configuration.sortMode === 'manual') {
			this.renderKanbanManualSortMessage(container);
			if (onRemoveOverride) {
				const footer = container.createDiv('operon-kanban-sort-add-row operon-kanban-column-sort-footer');
				this.renderKanbanColumnSortRemoveButton(footer, onRemoveOverride);
			}
			return;
		}

		const section = container.createDiv(statusId
			? 'operon-kanban-sort-rules operon-kanban-column-sort-rules'
			: 'operon-kanban-sort-rules operon-kanban-board-sort-rules');

		configuration.sortRules.forEach((rule, index) => {
			const row = section.createDiv('operon-kanban-sort-row');
			const ruleIndex = String(index + 1);

			row.createSpan({ text: t('settings', 'kanbanSortBy'), cls: 'operon-kanban-sort-label' });

			const fieldSelect = row.createEl('select', {
				cls: 'operon-kanban-sort-select',
			});
			setAccessibleLabelWithoutTooltip(
				fieldSelect,
				t('settings', 'kanbanSortFieldAria', { index: ruleIndex }),
			);
			for (const option of this.getKanbanSortFieldOptions()) {
				fieldSelect.add(new Option(option.label, option.value));
			}
			fieldSelect.value = rule.field;
			fieldSelect.addEventListener('change', settingsAsyncHandler('settings kanban sort field change failed', async () => {
				await this.updateKanbanPreset(preset.id, current => {
					this.updateKanbanSortConfiguration(current, statusId, target => {
						target.sortRules[index].field = fieldSelect.value;
					});
				});
			}));

			const directionLabel = t('settings', 'kanbanSortDirectionAria', {
				index: ruleIndex,
				direction: this.formatKanbanSortDirection(rule.direction),
			});
			const directionButton = row.createEl('button', {
				cls: 'operon-kanban-sort-toggle operon-kanban-sort-direction-toggle',
				attr: {
					type: 'button',
				},
			});
			setAccessibleLabelWithoutTooltip(directionButton, directionLabel);
			setIcon(directionButton, rule.direction === 'asc' ? 'arrow-down-a-z' : 'arrow-down-z-a');
			applyOperonTooltip(directionButton, directionLabel);
			directionButton.addEventListener('click', settingsAsyncHandler('settings kanban sort direction change failed', async () => {
				await this.updateKanbanPreset(preset.id, current => {
					this.updateKanbanSortConfiguration(current, statusId, target => {
						target.sortRules[index].direction = target.sortRules[index].direction === 'asc' ? 'desc' : 'asc';
					});
				});
				this.redisplayPreservingScroll();
			}));

			const emptyLabel = t('settings', 'kanbanSortEmptyAria', {
				index: ruleIndex,
				placement: this.formatKanbanSortEmpty(rule.empty),
			});
			const emptyButton = row.createEl('button', {
				text: this.formatKanbanSortEmpty(rule.empty),
				cls: 'operon-kanban-sort-toggle',
				attr: {
					type: 'button',
				},
			});
			setAccessibleLabelWithoutTooltip(emptyButton, emptyLabel);
			applyOperonTooltip(emptyButton, emptyLabel);
			emptyButton.addEventListener('click', settingsAsyncHandler('settings kanban sort empty placement change failed', async () => {
				await this.updateKanbanPreset(preset.id, current => {
					this.updateKanbanSortConfiguration(current, statusId, target => {
						target.sortRules[index].empty = target.sortRules[index].empty === 'last' ? 'first' : 'last';
					});
				});
				this.redisplayPreservingScroll();
			}));

			const upLabel = t('settings', 'kanbanSortMoveUpAria', { index: ruleIndex });
			const upButton = row.createEl('button', {
				text: '↑',
				cls: 'operon-kanban-sort-icon-button',
				attr: {
					type: 'button',
				},
			});
			setAccessibleLabelWithoutTooltip(upButton, upLabel);
			upButton.disabled = index === 0;
			applyOperonTooltip(upButton, upLabel);
			upButton.addEventListener('click', settingsAsyncHandler('settings kanban sort move up failed', async () => {
				if (index === 0) return;
				await this.updateKanbanPreset(preset.id, current => {
					this.updateKanbanSortConfiguration(current, statusId, target => {
						const [moved] = target.sortRules.splice(index, 1);
						target.sortRules.splice(index - 1, 0, moved);
					});
				});
				this.redisplayPreservingScroll();
			}));

			const downLabel = t('settings', 'kanbanSortMoveDownAria', { index: ruleIndex });
			const downButton = row.createEl('button', {
				text: '↓',
				cls: 'operon-kanban-sort-icon-button',
				attr: {
					type: 'button',
				},
			});
			setAccessibleLabelWithoutTooltip(downButton, downLabel);
			downButton.disabled = index >= configuration.sortRules.length - 1;
			applyOperonTooltip(downButton, downLabel);
			downButton.addEventListener('click', settingsAsyncHandler('settings kanban sort move down failed', async () => {
				if (index >= configuration.sortRules.length - 1) return;
				await this.updateKanbanPreset(preset.id, current => {
					this.updateKanbanSortConfiguration(current, statusId, target => {
						const [moved] = target.sortRules.splice(index, 1);
						target.sortRules.splice(index + 1, 0, moved);
					});
				});
				this.redisplayPreservingScroll();
			}));

			const removeLabel = t('settings', 'kanbanSortRemoveAria', { index: ruleIndex });
			const removeButton = row.createEl('button', {
				text: '✕',
				cls: 'operon-kanban-sort-icon-button',
				attr: {
					type: 'button',
				},
			});
			setAccessibleLabelWithoutTooltip(removeButton, removeLabel);
			removeButton.disabled = configuration.sortRules.length <= 1;
			applyOperonTooltip(removeButton, removeLabel);
			removeButton.addEventListener('click', settingsAsyncHandler('settings kanban sort remove failed', async () => {
				if (configuration.sortRules.length <= 1) return;
				await this.updateKanbanPreset(preset.id, current => {
					this.updateKanbanSortConfiguration(current, statusId, target => {
						target.sortRules.splice(index, 1);
					});
				});
				this.redisplayPreservingScroll();
			}));
		});

		const addRow = section.createDiv('operon-kanban-sort-add-row');
		const addButton = addRow.createEl('button', {
			text: t('settings', 'kanbanAddSortField'),
			attr: {
				type: 'button',
			},
		});
		setAccessibleLabelWithoutTooltip(addButton, t('settings', 'kanbanAddSortField'));
		applyOperonTooltip(addButton, t('settings', 'kanbanAddSortField'));
		addButton.addEventListener('click', settingsAsyncHandler('settings kanban sort add failed', async () => {
			await this.updateKanbanPreset(preset.id, current => {
				this.updateKanbanSortConfiguration(current, statusId, target => {
					target.sortRules.push({
						field: 'alphabetical',
						direction: 'asc',
						empty: 'last',
					});
				});
			});
			this.redisplayPreservingScroll();
		}));
		if (onRemoveOverride) {
			addRow.addClass('operon-kanban-column-sort-footer');
			this.renderKanbanColumnSortRemoveButton(addRow, onRemoveOverride);
		}
	}

	private renderKanbanSortModeControl(
		container: HTMLElement,
		preset: KanbanPreset,
		statusId: string | null,
		configuration: Pick<KanbanPreset, 'sortMode' | 'sortRules'>,
	): void {
		const setting = new Setting(container).setName(t('settings', 'kanbanSortMode'));
		setting.settingEl.addClass('operon-kanban-sort-mode-setting');
		setting.addDropdown(dropdown => {
			this.configureKanbanSortModeDropdown(dropdown, preset, statusId, configuration);
		});
	}

	private configureKanbanSortModeDropdown(
		dropdown: DropdownComponent,
		preset: KanbanPreset,
		statusId: string | null,
		configuration: Pick<KanbanPreset, 'sortMode' | 'sortRules'>,
	): void {
		dropdown.addOption('automatic', t('settings', 'kanbanSortModeAutomatic'));
		dropdown.addOption('manual', t('settings', 'kanbanSortModeManual'));
		dropdown.selectEl.addClass('operon-kanban-sort-mode-select');
		dropdown.setValue(configuration.sortMode);
		dropdown.onChange(async value => {
			const sortMode: KanbanSortMode = value === 'manual' ? 'manual' : 'automatic';
			if (configuration.sortMode === sortMode) return;
			await this.updateKanbanPreset(preset.id, current => {
				this.updateKanbanSortConfiguration(current, statusId, target => {
					target.sortMode = sortMode;
				});
			});
			this.redisplayPreservingScroll();
		});
	}

	private renderKanbanColumnSortRemoveButton(container: HTMLElement, onRemove: () => Promise<void>): void {
		const removeButton = container.createEl('button', {
			text: t('buttons', 'remove'),
			cls: 'operon-kanban-column-sort-remove-button',
			attr: { type: 'button' },
		});
		removeButton.addEventListener('click', settingsAsyncHandler('settings kanban column sorting remove failed', onRemove));
	}

	private renderKanbanPipelineColumnSortSection(container: HTMLElement, preset: KanbanPreset): void {
		const pipeline = this.settings.pipelines.find(entry => entry.id === preset.pipelineId) ?? null;
		if (!pipeline) {
			container.createDiv({ text: t('settings', 'kanbanColumnSortingNoPipeline'), cls: 'setting-item-description' });
			return;
		}
		const configured = new Set((preset.columnSortOverrides ?? []).map(override => override.statusId));
		const available = pipeline.statuses.filter(status => !configured.has(status.id));
		let selectedStatusId = available[0]?.id ?? '';
		const addRow = container.createDiv('setting-item-control operon-kanban-column-sort-add-row');
		const addDropdown = new Obsidian.DropdownComponent(addRow);
		for (const status of available) addDropdown.addOption(status.id, status.label);
		addDropdown.selectEl.addClass('operon-kanban-column-sort-add-select');
		addDropdown.selectEl.setAttr('aria-label', t('settings', 'kanbanPipelineColumnSorting'));
		addDropdown.setValue(selectedStatusId);
		addDropdown.setDisabled(available.length === 0);
		addDropdown.onChange(value => { selectedStatusId = value; });
		const addButton = addRow.createEl('button', {
			text: t('settings', 'kanbanAddColumnSorting'),
			attr: { type: 'button' },
		});
		addButton.disabled = available.length === 0;
		addButton.addEventListener('click', settingsAsyncHandler('settings kanban column sorting add failed', async () => {
			if (!selectedStatusId || configured.has(selectedStatusId)) return;
			await this.updateKanbanPreset(preset.id, current => {
				(current.columnSortOverrides ??= []).push({
					statusId: selectedStatusId,
					sortMode: current.sortMode,
					sortRules: current.sortRules.map(rule => ({ ...rule })),
				});
			});
			this.redisplayPreservingScroll();
		}));
		if (available.length === 0) {
			container.createDiv({
				text: t('settings', 'kanbanColumnSortingAllConfigured'),
				cls: 'setting-item-description operon-kanban-column-sort-complete-description',
			});
		}

		for (const status of pipeline.statuses) {
			if (!configured.has(status.id)) continue;
			const block = container.createDiv('operon-kanban-column-sort-block');
			const header = block.createDiv('setting-item-control operon-kanban-column-sort-header');
			header.createDiv({ text: status.label, cls: 'operon-kanban-column-sort-title' });
			const configuration = this.getKanbanSortConfiguration(preset, status.id);
			if (!configuration) continue;
			const modeDropdown = new Obsidian.DropdownComponent(header);
			this.configureKanbanSortModeDropdown(modeDropdown, preset, status.id, configuration);
			this.renderKanbanSortConfiguration(block, preset, status.id, async () => {
				await this.updateKanbanPreset(preset.id, current => {
					const overrides = (current.columnSortOverrides ?? []).filter(override => override.statusId !== status.id);
					if (overrides.length > 0) current.columnSortOverrides = overrides;
					else delete current.columnSortOverrides;
				});
				this.redisplayPreservingScroll();
			});
		}
	}

	private getKanbanSortConfiguration(
		preset: KanbanPreset,
		statusId: string | null,
	): Pick<KanbanPreset, 'sortMode' | 'sortRules'> | null {
		return statusId
			? preset.columnSortOverrides?.find(override => override.statusId === statusId) ?? null
			: preset;
	}

	private updateKanbanSortConfiguration(
		preset: KanbanPreset,
		statusId: string | null,
		update: (configuration: Pick<KanbanPreset, 'sortMode' | 'sortRules'>) => void,
	): void {
		const configuration = this.getKanbanSortConfiguration(preset, statusId);
		if (configuration) update(configuration);
	}

	private renderKanbanManualSortMessage(container: HTMLElement): void {
		const message = container.createDiv('operon-kanban-manual-sort-message');
		message.createDiv({ text: t('settings', 'kanbanManualOrderingActive') });
		message.createDiv({ text: t('settings', 'kanbanManualOrderingDesc') });
	}

	private formatKanbanSortDirection(direction: KanbanSortDirection): string {
		return direction === 'desc' ? t('settings', 'kanbanSortDesc') : t('settings', 'kanbanSortAsc');
	}

	private formatKanbanSortEmpty(empty: KanbanSortEmptyPlacement): string {
		return empty === 'first' ? t('settings', 'kanbanSortEmptyFirst') : t('settings', 'kanbanSortEmptyLast');
	}

	private renderCalendarPresetRow(
		listEl: HTMLElement,
		preset: CalendarPreset,
		index: number,
		refresh: () => void,
	): void {
		const total = this.settings.calendarPresets.length;
		const isOnlyPreset = total === 1;
		const presetName = preset.name.trim() || t('calendar', 'presetFallbackName', { number: String(index + 1) });
		const filterName = getNormalFilterSets(this.settings.filterSets).find(entry => entry.id === preset.filterSetId)?.name ?? t('calendar', 'noFilter');
		const card = createSettingsListCard({
			containerEl: listEl,
			icon: 'calendar',
			title: presetName,
			className: 'operon-calendar-preset-card',
		});

		if (preset.id === this.settings.calendarDefaultPresetId) {
			createSettingsListCardChip({
				containerEl: card.metaEl,
				label: t('settings', 'default'),
			});
		}
		createSettingsListCardChip({
			containerEl: card.metaEl,
			icon: this.getCalendarPresetSurfaceIcon(preset),
			label: this.describeCalendarPreset(preset),
		});
		createSettingsListCardChip({
			containerEl: card.metaEl,
			icon: 'filter',
			label: filterName,
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('calendar', 'movePresetUp'),
			ariaLabel: `${t('calendar', 'movePresetUp')}: ${presetName}`,
			icon: 'arrow-up',
			disabled: index === 0,
			errorContext: 'settings calendar preset move up failed',
			onClick: async () => {
				if (await this.moveCalendarPreset(index, -1)) refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('calendar', 'movePresetDown'),
			ariaLabel: `${t('calendar', 'movePresetDown')}: ${presetName}`,
			icon: 'arrow-down',
			disabled: index === total - 1,
			errorContext: 'settings calendar preset move down failed',
			onClick: async () => {
				if (await this.moveCalendarPreset(index, 1)) refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('calendar', 'editPreset', { name: presetName }),
			ariaLabel: t('calendar', 'editPreset', { name: presetName }),
			text: 'Edit',
			wide: true,
			onClick: () => {
				this.openCalendarPresetSettingsModal(preset, async saved => {
					this.applyCalendarPresetSaveEffects(saved);
					this.replaceCalendarPreset(saved);
					await this.saveSettings();
					refresh();
				});
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('calendar', 'duplicatePreset'),
			ariaLabel: `${t('calendar', 'duplicatePreset')}: ${presetName}`,
			icon: 'copy',
			errorContext: 'settings calendar preset duplicate failed',
			onClick: async () => {
				const copy: CalendarPreset = {
					...preset,
					id: createCalendarPresetId(),
					name: `${presetName} Copy`,
					externalCalendarVisibility: { ...preset.externalCalendarVisibility },
				};
				this.settings.calendarPresets.splice(index + 1, 0, copy);
				await this.saveSettings();
				this.redisplayPreservingScroll();
			},
		});

		const isFavorite = isPresetFavorite(this.settings.presetFavorites, 'calendar', preset.id);
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: getPresetFavoriteActionLabel(isFavorite),
			ariaLabel: `${getPresetFavoriteActionLabel(isFavorite)}: ${presetName}`,
			icon: 'star',
			className: 'operon-preset-favorite-button',
			active: isFavorite,
			errorContext: 'settings calendar preset favorite failed',
			onClick: async () => {
				await this.toggleSavedPresetFavorite('calendar', preset.id, this.settings.calendarPresets.some(entry => entry.id === preset.id));
				refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('calendar', 'deletePresetConfirm'),
			ariaLabel: `${t('calendar', 'deletePresetConfirm')}: ${presetName}`,
			icon: 'trash-2',
			disabled: isOnlyPreset,
			danger: true,
			errorContext: 'settings calendar preset remove failed',
			onClick: async () => {
				if (this.settings.calendarPresets.length === 1) {
					new Notice(t('calendar', 'atLeastOneCalendarPresetRequired'));
					return;
				}
				const confirmed = await this.confirmDeleteCalendarPreset(presetName);
				if (!confirmed) return;
				const deleted = await this.storage.deleteCalendarPresetWithFavoriteCleanup(preset.id);
				if (!deleted) return;
				this.redisplayPreservingScroll();
			},
		});
	}

	private openCalendarPresetSettingsModal(preset: CalendarPreset | null, onSave: (preset: CalendarPreset) => Promise<void>): void {
		scopeSettingsModal(new CalendarPresetQuickSettingsModal(this.app, {
			getSettings: () => this.settings,
			filterEditorPickerPresentation: 'modal',
			preset,
			onSave,
			onToggleFavorite: async presetId => {
				await this.toggleSavedPresetFavorite('calendar', presetId, this.settings.calendarPresets.some(entry => entry.id === presetId));
			},
			onToggleFilterFavorite: filterSetId => this.toggleSavedPresetFavorite(
				'filter',
				filterSetId,
				getNormalFilterSets(this.settings.filterSets).some(entry => entry.id === filterSetId),
			),
			onSaveFilterSet: async (filterSet) => {
				await this.upsertFilterSet(filterSet);
				await this.saveSettings();
			},
			getFilterModalEvalDeps: () => this.makeEvalDeps(),
		}), true).open();
	}

	private replaceCalendarPreset(updated: CalendarPreset): void {
		const index = this.settings.calendarPresets.findIndex(entry => entry.id === updated.id);
		if (index === -1) return;
		this.settings.calendarPresets[index] = updated;
		if (!this.settings.calendarPresets.some(entry => entry.id === this.settings.calendarDefaultPresetId)) {
			this.settings.calendarDefaultPresetId = this.settings.calendarPresets[0]?.id ?? null;
		}
	}

	private applyCalendarPresetSaveEffects(preset: CalendarPreset): void {
		for (const source of this.settings.externalCalendars) {
			if (preset.externalCalendarVisibility[source.id] === true) {
				source.enabled = true;
			}
		}
	}

	private renderCalendarPresetCard(containerEl: HTMLElement, preset: CalendarPreset, index: number): void {
		const isOnlyPreset = this.settings.calendarPresets.length === 1;
		const isOpen = isOnlyPreset || this.expandedCalendarPresetIds.has(preset.id);
		const card = createSettingsCollapsibleCard({
			containerEl,
			cardId: `calendar-preset-${preset.id}`,
			title: preset.name || t('calendar', 'presetFallbackName', { number: String(index + 1) }),
			subtitle: this.describeCalendarPreset(preset),
			isOpen,
			actions: [
				{
					type: 'icon',
					icon: 'arrow-up',
					label: t('calendar', 'movePresetUp'),
						disabled: index === 0,
						onClick: settingsAsyncHandler('settings calendar preset move up failed', async () => {
							if (index === 0) return;
							if (await this.moveCalendarPreset(index, -1)) this.redisplayPreservingScroll();
						}),
					},
				{
					type: 'icon',
					icon: 'arrow-down',
					label: t('calendar', 'movePresetDown'),
						disabled: index === this.settings.calendarPresets.length - 1,
						onClick: settingsAsyncHandler('settings calendar preset move down failed', async () => {
							if (index >= this.settings.calendarPresets.length - 1) return;
							if (await this.moveCalendarPreset(index, 1)) this.redisplayPreservingScroll();
						}),
					},
				{
					type: 'text',
					label: t('calendar', 'removePreset'),
					disabled: isOnlyPreset,
					onClick: settingsAsyncHandler('settings calendar preset remove failed', async () => {
						if (this.settings.calendarPresets.length === 1) {
							new Notice(t('calendar', 'atLeastOneCalendarPresetRequired'));
							return;
						}
						const confirmed = await this.confirmDeleteCalendarPreset(preset.name || t('calendar', 'presetFallbackName', { number: String(index + 1) }));
						if (!confirmed) return;
						this.settings.calendarPresets = this.settings.calendarPresets.filter(entry => entry.id !== preset.id);
						if (!this.settings.calendarPresets.some(entry => entry.id === this.settings.calendarDefaultPresetId)) {
							this.settings.calendarDefaultPresetId = this.settings.calendarPresets[0]?.id ?? null;
						}
						await this.saveSettings();
						this.redisplayPreservingScroll();
					}),
				},
			],
			onToggle: opening => {
				if (opening) {
					this.expandedCalendarPresetIds.add(preset.id);
				} else {
					this.expandedCalendarPresetIds.delete(preset.id);
				}
			},
		});
		const titleMain = card.titleEl;
		const titleSub = card.subtitleEl;
		const bodyInner = card.bodyInnerEl;

		const nameSetting = new Setting(bodyInner)
			.setName(t('calendar', 'presetName'))
			.setDesc(t('calendar', 'presetNameDesc'))
			.addText(text => {
				text.setValue(preset.name);
				text.inputEl.addClass('operon-preset-name-input');
				text.onChange(async (value) => {
					const trimmed = value.trim() || t('calendar', 'presetFallbackName', { number: String(index + 1) });
					await this.updateCalendarPreset(preset.id, current => {
						current.name = trimmed;
					});
					titleMain.setText(trimmed);
					titleSub.setText(this.describeCalendarPreset(preset));
				});
			});
		nameSetting.settingEl.addClass('operon-preset-name-setting');

		new Setting(bodyInner)
			.setName(t('calendar', 'calendarPresetType'))
			.setDesc(t('calendar', 'calendarPresetTypeDesc'))
			.addDropdown(dropdown => {
				dropdown.addOption('timeGrid', t('calendar', 'timeGrid'));
				dropdown.addOption('timeTrackerGrid', t('calendar', 'timeTrackerGrid'));
				dropdown.addOption('multiWeek', t('calendar', 'multiWeek'));
				dropdown.setValue(preset.surfaceType);
				dropdown.onChange(async value => {
					if (value !== 'timeGrid' && value !== 'timeTrackerGrid' && value !== 'multiWeek') return;
					await this.updateCalendarPreset(preset.id, current => {
						current.surfaceType = value;
						current.weekCount = this.normalizeCalendarPresetWeekCount(current.weekCount);
					});
					this.redisplayPreservingScroll();
				});
			});

		if (preset.surfaceType === 'multiWeek') {
			new Setting(bodyInner)
				.setName(t('calendar', 'weekCount'))
				.setDesc(t('calendar', 'weekCountDesc'))
				.addDropdown(dropdown => {
					dropdown.addOption('1', '1');
					dropdown.addOption('2', '2');
					dropdown.addOption('3', '3');
					dropdown.addOption('4', '4');
					dropdown.addOption('5', '5');
					dropdown.addOption('6', '6');
					dropdown.setValue(String(this.normalizeCalendarPresetWeekCount(preset.weekCount)));
					dropdown.onChange(async value => {
						const nextValue = this.normalizeCalendarPresetWeekCount(Number.parseInt(value, 10));
						await this.updateCalendarPreset(preset.id, current => {
							current.weekCount = nextValue;
						});
						this.redisplayPreservingScroll();
					});
				});
			new Setting(bodyInner)
				.setName(t('calendar', 'focusedWeekNumber'))
				.setDesc(t('calendar', 'focusedWeekNumberDesc'))
				.addDropdown(dropdown => {
					const weekCount = this.normalizeCalendarPresetWeekCount(preset.weekCount);
					for (let week = 1; week <= weekCount; week++) {
						dropdown.addOption(String(week), String(week));
					}
					dropdown.setValue(String(this.normalizeCalendarPresetFocusedWeekNumber(preset.focusedWeekNumber, weekCount)));
					dropdown.onChange(async value => {
						const nextValue = this.normalizeCalendarPresetFocusedWeekNumber(
							Number.parseInt(value, 10),
							this.normalizeCalendarPresetWeekCount(preset.weekCount),
						);
						await this.updateCalendarPreset(preset.id, current => {
							current.focusedWeekNumber = nextValue;
						});
						this.redisplayPreservingScroll();
					});
				});
		} else {
			const weekly = preset.rangeMode === 'calendarWeek';
			new Setting(bodyInner)
				.setName(t('calendar', 'dateRange'))
				.setDesc(t('calendar', 'dateRangeDesc'))
				.addDropdown(dropdown => {
					dropdown.addOption('rolling', t('calendar', 'rollingDays'));
					dropdown.addOption('calendarWeek', t('calendar', 'calendarWeek'));
					dropdown.setValue(preset.rangeMode ?? 'rolling');
					dropdown.onChange(async value => {
						await this.updateCalendarPreset(preset.id, current => { current.rangeMode = value === 'calendarWeek' ? 'calendarWeek' : 'rolling'; });
						this.redisplayPreservingScroll();
					});
				});
			new Setting(bodyInner)
				.setName(t('calendar', 'visibleDayCount'))
				.setDesc(weekly ? t('calendar', 'calendarWeekInactive') : t('calendar', 'visibleDayCountDesc'))
				.addText(text => {
					text.setDisabled(weekly);
					text.inputEl.type = 'number';
					text.inputEl.min = '1';
					text.inputEl.max = '31';
					text.setValue(String(preset.dayCount));
					text.onChange(async (value) => {
						const nextValue = this.parseCalendarPresetNumber(value, preset.dayCount, 1, 31);
						if (text.inputEl.value !== String(nextValue)) {
							text.setValue(String(nextValue));
						}
						await this.updateCalendarPreset(preset.id, current => {
							current.dayCount = nextValue;
						});
						titleSub.setText(this.describeCalendarPreset(preset));
					});
				});

			new Setting(bodyInner)
				.setName(t('calendar', 'todayPosition'))
				.setDesc(weekly ? t('calendar', 'calendarWeekInactive') : t('calendar', 'todayPositionDesc'))
				.addDropdown(dropdown => {
					dropdown.setDisabled(weekly);
					for (let position = 1; position <= Math.max(1, preset.dayCount); position++) {
						dropdown.addOption(String(position), String(position));
					}
					dropdown.setValue(String(Math.min(preset.dayCount, preset.todayPosition)));
					dropdown.onChange(async value => {
						const nextValue = this.parseCalendarPresetNumber(value, preset.todayPosition, 1, Math.max(1, preset.dayCount));
						await this.updateCalendarPreset(preset.id, current => {
							current.todayPosition = Math.min(current.dayCount, nextValue);
						});
						this.redisplayPreservingScroll();
					});
				});

			new Setting(bodyInner)
				.setName(t('calendar', 'slotMinutes'))
				.setDesc(t('calendar', 'slotMinutesDesc'))
				.addDropdown(dropdown => {
					dropdown.addOption('15', '15');
					dropdown.addOption('30', '30');
					dropdown.addOption('60', '60');
					const currentValue = ['15', '30', '60'].includes(String(preset.slotMinutes))
						? String(preset.slotMinutes)
						: '30';
					dropdown.setValue(currentValue);
					dropdown.onChange(async value => {
						const nextValue = this.parseCalendarPresetNumber(value, preset.slotMinutes, 15, 60);
						await this.updateCalendarPreset(preset.id, current => {
							current.slotMinutes = nextValue <= 15 ? 15 : nextValue >= 60 ? 60 : 30;
						});
						titleSub.setText(this.describeCalendarPreset(preset));
					});
				});
		}

		const currentFilter = getNormalFilterSets(this.settings.filterSets).find(entry => entry.id === preset.filterSetId) ?? null;
		new Setting(bodyInner)
			.setName(t('calendar', 'calendarFilter'))
			.setDesc(currentFilter?.name ?? t('calendar', 'noFilter'))
			.addButton(button => {
				button.setButtonText(t('calendar', 'chooseFilter'));
				button.onClick(() => {
					showFilterSetPicker(button.buttonEl, {
						settingsApp: this.app,
						value: preset.filterSetId,
						filterSets: getNormalFilterSets(this.settings.filterSets),
						onChooseFilter: settingsAsyncHandler('settings calendar preset filter selection failed', async (filterSetId) => {
							await this.updateCalendarPreset(preset.id, current => {
								current.filterSetId = filterSetId;
							});
							this.redisplayPreservingScroll();
						}),
					});
				});
			})
			.addButton(button => {
				button.setButtonText(t('calendar', 'clearFilter'));
				button.setDisabled(!preset.filterSetId);
				button.onClick(settingsAsyncHandler('settings calendar preset filter clear failed', async () => {
					await this.updateCalendarPreset(preset.id, current => {
						current.filterSetId = null;
					});
					this.redisplayPreservingScroll();
				}));
			});

		if (preset.surfaceType === 'timeGrid' || preset.surfaceType === 'timeTrackerGrid') {
			this.renderHiddenTimeSetting(bodyInner, preset);
		}

		new Setting(bodyInner)
			.setName(t('calendar', 'taskColorSource'))
			.setDesc(t('calendar', 'taskColorSourceDesc'))
			.addButton(button => {
				const currentSource = normalizeTaskColorSource(preset.colorSource, CALENDAR_PRESET_TASK_COLOR_SOURCES, 'taskColor');
				renderTaskColorSourceSelectButton(button.buttonEl, currentSource);
				button.onClick(event => {
					event.preventDefault();
					showTaskColorSourceSelectMenu(button.buttonEl, {
						sources: CALENDAR_PRESET_TASK_COLOR_SOURCES,
						currentSource,
						onSelect: settingsAsyncHandler('settings calendar preset task color source selection failed', async (source) => {
							await this.updateCalendarPreset(preset.id, current => {
								current.colorSource = source;
							});
							this.redisplayPreservingScroll();
						}),
					});
				});
			});

		new Setting(bodyInner)
			.setName(t('calendar', 'appearanceLight'))
			.setDesc(t('calendar', 'appearanceLightDesc'))
			.addDropdown(dropdown => {
				addAppearanceSchemeOptions(dropdown, APPEARANCE_SCHEME_LIGHT_OPTIONS);
				dropdown.setValue(preset.appearanceModeLight);
				dropdown.onChange(async (value) => {
					await this.updateCalendarPreset(preset.id, current => {
						current.appearanceModeLight = value as CalendarPreset['appearanceModeLight'];
					});
				});
			});

		new Setting(bodyInner)
			.setName(t('calendar', 'appearanceDark'))
			.setDesc(t('calendar', 'appearanceDarkDesc'))
			.addDropdown(dropdown => {
				addAppearanceSchemeOptions(dropdown, APPEARANCE_SCHEME_DARK_OPTIONS);
				dropdown.setValue(preset.appearanceModeDark);
				dropdown.onChange(async (value) => {
					await this.updateCalendarPreset(preset.id, current => {
						current.appearanceModeDark = value as CalendarPreset['appearanceModeDark'];
					});
				});
			});

		new Setting(bodyInner)
			.setName(t('calendar', 'showWeekends'))
			.setDesc(t('calendar', 'showWeekendsDesc'))
			.addToggle(toggle => {
				toggle.setValue(preset.showWeekends);
				toggle.onChange(async (value) => {
					await this.updateCalendarPreset(preset.id, current => {
						current.showWeekends = value;
					});
				});
			});

		new Setting(bodyInner)
			.setName(t('calendar', 'showFutureOccurrences'))
			.setDesc(t('calendar', 'showFutureOccurrencesDesc'))
			.addToggle(toggle => {
				toggle.setValue(preset.showProjectedOccurrences);
				toggle.onChange(async (value) => {
					await this.updateCalendarPreset(preset.id, current => {
						current.showProjectedOccurrences = value;
					});
				});
			});

		new Setting(bodyInner)
			.setName(t('calendar', 'showExternalCalendars'))
			.setDesc(t('calendar', 'showExternalCalendarsDesc'))
			.addToggle(toggle => {
				toggle.setValue(preset.showExternalCalendars);
				toggle.onChange(async (value) => {
					await this.updateCalendarPreset(preset.id, current => {
						current.showExternalCalendars = value;
					});
				});
			});

		const externalCalendars = this.settings.externalCalendars;
		if (externalCalendars.length > 0) {
			renderSettingsHeading(bodyInner, t('calendar', 'externalCalendarsSection'), 'operon-preset-settings-section-heading');
			for (const source of externalCalendars) {
				const isVisible = preset.externalCalendarVisibility[source.id] === true;
				new Setting(bodyInner)
					.setName(source.name || source.filePath || source.url)
					.addToggle(toggle => {
						toggle.setValue(isVisible);
						toggle.onChange(async (value) => {
							if (value) {
								const matchingSource = this.settings.externalCalendars.find(entry => entry.id === source.id);
								if (matchingSource) matchingSource.enabled = true;
							}
							await this.updateCalendarPreset(preset.id, current => {
								current.externalCalendarVisibility[source.id] = value;
							});
						});
					});
			}
		}
	}

	private parseCalendarPresetNumber(
		value: string,
		fallback: number,
		min: number,
		max: number,
		step = 1,
	): number {
		return parsePresetNumber(value, fallback, min, max, step);
	}

	private formatCalendarTimeGridScaleLabel(scale: number): string {
		const normalized = scale / 2;
		if (normalized < 1) return normalized.toFixed(2);
		return normalized.toFixed(2).replace(/\.?0+$/u, '');
	}

	private normalizeCalendarPresetWeekCount(value: number | undefined): 1 | 2 | 3 | 4 | 5 | 6 {
		if (typeof value !== 'number' || !Number.isFinite(value)) return 2;
		return Math.max(1, Math.min(6, Math.round(value))) as 1 | 2 | 3 | 4 | 5 | 6;
	}

	private normalizeCalendarPresetFocusedWeekNumber(
		value: number | undefined,
		weekCount: 1 | 2 | 3 | 4 | 5 | 6,
	): 1 | 2 | 3 | 4 | 5 | 6 {
		if (typeof value !== 'number' || !Number.isFinite(value)) return 1;
		return Math.max(1, Math.min(weekCount, Math.round(value))) as 1 | 2 | 3 | 4 | 5 | 6;
	}

	private describeCalendarPreset(preset: CalendarPreset): string {
		if (preset.surfaceType === 'multiWeek') {
			return t('calendar', 'presetSummaryMultiWeek', {
				count: String(this.normalizeCalendarPresetWeekCount(preset.weekCount)),
			});
		}
		if (preset.rangeMode === 'calendarWeek') return `${t('calendar', preset.surfaceType === 'timeTrackerGrid' ? 'timeTrackerGrid' : 'timeGrid')} · ${t('calendar', 'calendarWeek')}`;
		if (preset.surfaceType === 'timeTrackerGrid') {
			return t('calendar', 'presetSummaryTimeTrackerGrid', {
				count: String(preset.dayCount),
				minutes: String(preset.slotMinutes),
			});
		}
		return t('calendar', 'presetSummaryTimeGrid', {
			count: String(preset.dayCount),
			minutes: String(preset.slotMinutes),
		});
	}

	private getCalendarPresetSurfaceIcon(preset: CalendarPreset): string {
		if (preset.surfaceType === 'multiWeek') return 'calendar-range';
		if (preset.surfaceType === 'timeTrackerGrid') return 'columns-3';
		return 'calendar-days';
	}

	private async updateCalendarPreset(
		presetId: string,
		update: (preset: CalendarPreset) => void,
	): Promise<void> {
		const preset = this.settings.calendarPresets.find(entry => entry.id === presetId);
		if (!preset) return;
		const optionSignature = this.getCalendarPresetDropdownOptionSignature();
		update(preset);
		preset.surfaceType = preset.surfaceType === 'multiWeek' || preset.surfaceType === 'timeTrackerGrid'
			? preset.surfaceType
			: 'timeGrid';
		preset.weekCount = this.normalizeCalendarPresetWeekCount(preset.weekCount);
		preset.focusedWeekNumber = this.normalizeCalendarPresetFocusedWeekNumber(preset.focusedWeekNumber, preset.weekCount);
		preset.todayPosition = Math.max(1, Math.min(preset.dayCount, preset.todayPosition));
		await this.saveSettings();
		if (optionSignature !== this.getCalendarPresetDropdownOptionSignature()) {
			this.updateNativeSettingsDefinitions();
		}
	}

	private getCalendarPresetDropdownOptionSignature(): string {
		return this.settings.calendarPresets.map(preset => `${preset.id}:${preset.name}:${preset.surfaceType}`).join('|');
	}

	private async updateKanbanPreset(
		presetId: string,
		update: (preset: KanbanPreset) => void,
	): Promise<void> {
		const preset = this.settings.kanbanPresets.find(entry => entry.id === presetId);
		if (!preset) return;
		const previous = cloneWorkflowKanbanPresets([preset])[0];
		update(preset);
		await this.saveSettings();
		await this.handleKanbanPresetSortingChange(previous, preset);
	}

	private addKanbanSwimlaneOptions(dropdown: import('obsidian').DropdownComponent): void {
		dropdown.addOption('', t('settings', 'kanbanNoSwimlane'));
		dropdown.addOption('priority', this.getKanbanSwimlaneLabel('priority'));
		dropdown.addOption('tags', this.getKanbanSwimlaneLabel('tags'));
		dropdown.addOption('contexts', this.getKanbanSwimlaneLabel('contexts'));
		dropdown.addOption('assignees', this.getKanbanSwimlaneLabel('assignees'));
		dropdown.addOption('dateDue', this.getKanbanSwimlaneLabel('dateDue'));
		dropdown.addOption('dateScheduled', this.getKanbanSwimlaneLabel('dateScheduled'));
		for (const option of getKanbanSwimlaneCustomFieldOptions(this.settings.keyMappings)) {
			dropdown.addOption(option.field, option.label);
		}
	}

	private getKanbanSwimlaneLabel(value: KanbanSwimlaneBy | null): string {
		if (!value) return t('settings', 'kanbanNoSwimlane');
		const customMapping = getManagedCustomFieldOptionMapping(value, this.settings.keyMappings);
		if (customMapping) return customMapping.visiblePropertyName?.trim() || customMapping.canonicalKey;
		const key = `kanbanSwimlane_${value}`;
		const localized = t('settings', key);
		return localized === key ? value : localized;
	}

	private getKanbanSortFieldOptions(): Array<{ value: KanbanSortRule['field']; label: string }> {
		return [
			...KANBAN_SORT_FIELD_OPTIONS.map(option => ({
				value: option.value,
				label: this.getKanbanSortFieldLabel(option),
			})),
			...getManagedCustomFieldOptions(this.settings.keyMappings).map(option => ({
				value: option.field,
				label: option.label,
			})),
		];
	}

	private getKanbanSortFieldLabel(option: typeof KANBAN_SORT_FIELD_OPTIONS[number]): string {
		const key = option.value === 'projectSerial'
			? 'projectSerials'
			: `kanbanSortField_${option.value}`;
		const localized = t('settings', key);
		return localized === key ? option.label : localized;
	}

	private parseKanbanSwimlaneBy(value: string): KanbanSwimlaneBy | null {
		if (isBuiltInKanbanSwimlaneBy(value)) return value;
		return normalizeKanbanCustomFieldReference(value);
	}

	private renderHiddenTimeSetting(container: HTMLElement, preset: CalendarPreset): void {
		const setting = new Setting(container)
			.setName(t('calendar', 'hiddenTime'))
			.setDesc(t('calendar', 'hiddenTimeDesc'));

		setting.addDropdown(dropdown => {
			for (const option of buildCalendarHiddenTimeOptions({
				boundary: 'start',
				currentValue: preset.hiddenTimeStart,
				otherValue: preset.hiddenTimeEnd,
			})) dropdown.addOption(option.value, t('calendar', 'hiddenTimeStart', { time: option.label }));
			dropdown.setValue(preset.hiddenTimeStart);
			dropdown.onChange(settingsAsyncHandler('settings calendar hidden time start change failed', async value => {
				await this.updateCalendarPreset(preset.id, current => {
					current.hiddenTimeStart = value;
				});
				this.redisplayPreservingScroll();
			}));
		});

		setting.addDropdown(dropdown => {
			for (const option of buildCalendarHiddenTimeOptions({
				boundary: 'end',
				currentValue: preset.hiddenTimeEnd,
				otherValue: preset.hiddenTimeStart,
			})) dropdown.addOption(option.value, t('calendar', 'hiddenTimeEnd', { time: option.label }));
			dropdown.setValue(preset.hiddenTimeEnd);
			dropdown.onChange(settingsAsyncHandler('settings calendar hidden time end change failed', async value => {
				await this.updateCalendarPreset(preset.id, current => {
					current.hiddenTimeEnd = value;
				});
				this.redisplayPreservingScroll();
			}));
		});
	}

	private renderStateIconSetting(
		containerEl: HTMLElement,
		key: keyof OperonSettings['fallbackStateIcons'],
		name: string,
		desc: string,
	): void {
		const getValue = () => normalizeTaskIconValue(this.settings.fallbackStateIcons[key]);
		const setValue = async (value: string) => {
			this.settings.fallbackStateIcons[key] = normalizeTaskIconValue(value);
			await this.saveSettings();
		};

		renderSettingsIconPickerRow({
			app: this.app,
			containerEl,
			name,
			desc,
			value: getValue(),
			placeholder: t('settings', 'searchLucideIconPlaceholder'),
			tooltip: t('settings', 'searchLucideIconPlaceholder'),
			settingClass: 'operon-state-icon-setting',
			errorContext: 'settings fallback state icon change failed',
			onChange: async value => {
				await setValue(value);
			},
		});
	}

	/**
	 * Pipelines tab — pipeline groups with status definitions (Spec 5.3.2-5.3.4).
	 */
	private renderPipelinesTab(containerEl: HTMLElement): void {
		this.committedWorkflowSettingsSnapshot = this.captureWorkflowSettingsSnapshot();
		const refresh = () => { containerEl.empty(); this.renderPipelinesTab(containerEl); };
		this.renderPipelineRepairWarnings(containerEl, refresh);

		// Render each pipeline card
		for (let i = 0; i < this.settings.pipelines.length; i++) {
			this.renderPipelineCard(containerEl, this.settings.pipelines[i], i, refresh);
		}

		this.renderPipelineAddRow(containerEl, refresh);
	}

	private renderPipelineAddRow(containerEl: HTMLElement, refresh: () => void): void {
		createWorkflowInlineAddRow({
			containerEl,
			rowClass: 'operon-pipeline-add-row',
			inputClass: 'operon-pipeline-add-input',
			buttonLabel: t('settings', 'addPipeline'),
			placeholder: t('settings', 'newPipelineNamePlaceholder'),
			errorContext: 'settings pipeline add failed',
			onSubmit: async (value) => {
				const trimmed = value.trim();
				if (!trimmed) return;
				if (trimmed.includes('.')) {
					new Notice(t('settings', 'pipelineNameReservedDelimiter'));
					return;
				}
				if (this.settings.pipelines.some(p => p.name === trimmed)) {
					new Notice(t('settings', 'pipelineAlreadyExists', { name: trimmed }));
					return;
				}
				this.settings.pipelines.push({
					id: createPipelineId(),
					name: trimmed,
					statuses: [
						{ id: createStatusId(), label: t('settings', 'defaultStatusOpen'), color: '#808080', isFinished: false, isCancelled: false, isScheduledTarget: false, isTrackingTarget: false, propertyMapping: null },
						{ id: createStatusId(), label: t('settings', 'defaultStatusDone'), color: '#2ECC71', isFinished: true, isCancelled: false, isScheduledTarget: false, isTrackingTarget: false, propertyMapping: null },
					],
				});
				if (!this.settings.defaultPipelineName) {
					this.settings.defaultPipelineName = trimmed;
				}
				await this.saveWorkflowSettings();
				refresh();
			},
		});
	}

	private renderPipelineRepairWarnings(containerEl: HTMLElement, refresh: () => void): void {
		const validation = validatePipelineTaxonomy(this.settings.pipelines);
		const startupDiagnostics = this.storage.getStartupPipelineTaxonomyDiagnostics();
		const activeRename = this.storage.fieldRenameJournal.get();
		const currentTaxonomySnapshot = {
			pipelines: this.settings.pipelines,
			defaultPipelineName: this.settings.defaultPipelineName,
		};
		const activeRenameHasTaxonomyConflict = !!activeRename
			&& !workflowTaxonomySnapshotsEqual(currentTaxonomySnapshot, activeRename.oldSnapshot)
			&& !workflowTaxonomySnapshotsEqual(currentTaxonomySnapshot, activeRename.newSnapshot);
		const journalRecovery = this.storage.fieldRenameJournal.getRecoveryRequired();
		const writeSuspensionReason = this.storage.getCanonicalSettingsWriteSuspensionReason();
		if (
			validation.issues.length === 0
			&& !startupDiagnostics.backupPath
			&& !startupDiagnostics.backupFailed
			&& !activeRename
			&& !journalRecovery
			&& !writeSuspensionReason
		) return;

		const liveIssueCount = new Set(
			validation.issues.map(issue => `${issue.code}|${issue.path}|${issue.value ?? ''}`),
		).size;
		const warning = containerEl.createDiv('operon-pipeline-repair-warning');
		warning.createDiv({
			cls: 'operon-pipeline-repair-warning-title',
			text: t('settings', liveIssueCount > 0 ? 'pipelineRepairWarningTitle' : 'pipelineWorkflowAttentionTitle'),
		});
		if (liveIssueCount > 0) {
			warning.createDiv({
				cls: 'operon-pipeline-repair-warning-message',
				text: t('settings', 'pipelineRepairWarningMessage', { count: String(liveIssueCount) }),
			});
		}

		if (startupDiagnostics.backupPath) {
			const recoveredIssueCount = startupDiagnostics.issues.filter(issue => issue.destructive).length;
			warning.createDiv({
				cls: 'operon-pipeline-repair-warning-detail',
				text: t('notifications', 'pipelineTaxonomyRecovered', {
					count: String(recoveredIssueCount),
					path: startupDiagnostics.backupPath,
				}),
			});
		}
		if (startupDiagnostics.backupFailed) {
			warning.createDiv({
				cls: 'operon-pipeline-repair-warning-detail',
				text: t('notifications', 'pipelineTaxonomyRecoveryFailed', {
					count: String(startupDiagnostics.issues.length),
				}),
			});
		}
		if (writeSuspensionReason) {
			warning.createDiv({
				cls: 'operon-pipeline-repair-warning-detail',
				text: t('settings', 'pipelineRecoveryWritesSuspended', { reason: writeSuspensionReason }),
			});
		}
		if (activeRename) {
			warning.createDiv({
				cls: 'operon-pipeline-repair-warning-detail',
				text: t('settings', 'pipelineRenamePendingDetail', {
					phase: this.localizeWorkflowRenamePhase(activeRename.phase),
					failed: String(activeRename.taskMappings.filter(mapping => mapping.outcome === 'failed').length),
				}),
			});
		}
		if (journalRecovery) {
			warning.createDiv({
				cls: 'operon-pipeline-repair-warning-detail',
				text: t('settings', 'pipelineRenameJournalRecoveryDetail', {
					path: journalRecovery.backupPath,
				}),
			});
		}

		const actions = warning.createDiv('operon-pipeline-repair-warning-actions');
		if (validation.hasIdentityIssues) {
			createWorkflowActionButton({
				containerEl: actions,
				text: t('settings', 'pipelineRepairAction'),
				label: t('settings', 'pipelineRepairAction'),
				className: 'operon-settings-primary-button',
				disabled: !!activeRename || !!journalRecovery,
				errorContext: 'settings workflow pipeline repair open failed',
				onClick: async () => {
					if (!this.indexer) {
						new Notice(t('settings', 'pipelineRepairIndexUnavailable'));
						return;
					}
					scopeSettingsModal(new WorkflowPipelineRepairModal(this.app, {
						pipelines: this.settings.pipelines,
						defaultPipelineName: this.settings.defaultPipelineName,
						tasks: this.indexer.getAllTasks(),
						onSubmit: async input => {
							await this.applyWorkflowRenameTransaction(input);
							this.committedWorkflowSettingsSnapshot = this.captureWorkflowSettingsSnapshot();
							refresh();
						},
					}), true).open();
				},
			});
		}
		if (activeRename && !activeRenameHasTaxonomyConflict) {
			createWorkflowActionButton({
				containerEl: actions,
				text: t('settings', 'pipelineRenameRetryAction'),
				label: t('settings', 'pipelineRenameRetryAction'),
				className: 'operon-settings-secondary-button',
				errorContext: 'settings pending workflow rename retry failed',
				onClick: async () => {
					await this.retryPendingWorkflowRename();
					this.committedWorkflowSettingsSnapshot = this.captureWorkflowSettingsSnapshot();
					refresh();
				},
			});
		}
		if (activeRenameHasTaxonomyConflict && activeRename) {
			createWorkflowActionButton({
				containerEl: actions,
				text: t('settings', 'pipelineRenameConflictAction'),
				label: t('settings', 'pipelineRenameConflictAction'),
				className: 'operon-settings-secondary-button',
				errorContext: 'settings workflow rename taxonomy conflict resolution failed',
				onClick: async () => {
					const confirmed = await this.confirmWorkflowRenameConflictResolution(activeRename);
					if (!confirmed) return;
					await this.resolveWorkflowRenameConflict();
					this.committedWorkflowSettingsSnapshot = this.captureWorkflowSettingsSnapshot();
					refresh();
				},
			});
		}
		if (journalRecovery) {
			createWorkflowActionButton({
				containerEl: actions,
				text: t('settings', 'pipelineRenameJournalReviewAction'),
				label: t('settings', 'pipelineRenameJournalReviewAction'),
				className: 'operon-settings-secondary-button',
				errorContext: 'settings workflow rename journal review failed',
				onClick: async () => {
					const confirmed = await this.confirmDiscardInvalidWorkflowRenameJournal(journalRecovery.backupPath);
					if (!confirmed) return;
					await this.storage.fieldRenameJournal.clear();
					refresh();
				},
			});
		}
	}

	private async confirmDiscardInvalidWorkflowRenameJournal(backupPath: string): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'pipelineRenameJournalReviewTitle'),
				message: t('settings', 'pipelineRenameJournalReviewMessage', { path: backupPath }),
				confirmText: t('settings', 'pipelineRenameJournalAcknowledge'),
				cancelText: t('buttons', 'cancel'),
				danger: true,
			}, resolve), true).open();
		});
	}

	private async confirmWorkflowRenameConflictResolution(
		operation: import('../storage/field-rename-journal-store').WorkflowFieldRenameJournalOperation,
	): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'pipelineRenameConflictTitle'),
				message: t('settings', 'pipelineRenameConflictMessage'),
				detailsTable: buildWorkflowTaxonomyConflictDetails(
					{
						pipelines: this.settings.pipelines,
						defaultPipelineName: this.settings.defaultPipelineName,
					},
					operation.newSnapshot,
				),
				confirmText: t('settings', 'pipelineRenameConflictConfirm'),
				cancelText: t('buttons', 'cancel'),
				danger: true,
			}, resolve), true).open();
		});
	}

	private localizeWorkflowRenamePhase(phase: import('../storage/field-rename-journal-store').WorkflowFieldRenameJournalPhase): string {
		const keys: Record<import('../storage/field-rename-journal-store').WorkflowFieldRenameJournalPhase, string> = {
			prepared: 'pipelineRenamePhasePrepared',
			taxonomyCommitted: 'pipelineRenamePhaseTaxonomyCommitted',
			migrating: 'pipelineRenamePhaseMigrating',
			reindexPending: 'pipelineRenamePhaseReindexPending',
			needsRetry: 'pipelineRenamePhaseNeedsRetry',
			complete: 'pipelineRenamePhaseComplete',
		};
		return t('settings', keys[phase]);
	}

	/**
	 * Priority tab — ordered list of priority definitions with label + color.
	 * Index 0 = highest importance.
	 */
	private buildPrioritySettingsItems(): SettingDefinitionItem[] {
		const refresh = () => this.redisplayPreservingScroll();
		const committedPriorities = this.settings.priorities.map(priority => clonePriorityDefinition(priority));
		const prepareHost = (setting: Setting, grid = false): HTMLElement => {
			const host = setting.settingEl;
			host.empty();
			host.removeClass('setting-item');
			host.addClass('operon-settings-tab-root', 'operon-settings-native-page-root', 'operon-priority-search-item');
			if (grid) host.addClass('operon-priority-grid-item');
			return host;
		};
		return [{
			type: 'group', heading: t('settings', 'priorityLevels'), cls: 'operon-priority-levels-group',
			items: [{ name: '', searchable: false, render: setting => {
				const host = prepareHost(setting, true);
				host.createDiv({ cls: 'setting-item-description operon-priority-levels-description', text: t('settings', 'priorityLevelsDesc') });
				this.renderPriorityGridHeader(host);
				return attachDeclarativeSettingsPageTitleAction(host, t('settings', 'tabPriority'),
					this.buildNativeSettingsDocsAction(t('settings', 'tabPriority'), 'DOCS-038 Task priorities').action);
			} }, ...this.settings.priorities.map((priority): SettingDefinition => ({
				name: priority.label, desc: priority.description ?? '',
				render: setting => {
					const host = prepareHost(setting, true);
					host.dataset.operonPriorityId = priority.id;
					const index = this.settings.priorities.findIndex(candidate => candidate.id === priority.id);
					if (index >= 0) this.renderPriorityRow(host, this.settings.priorities[index], committedPriorities, index, this.buildPriorityCounts(), refresh);
					return () => { closeFloatingPanelsForRoot(host); cleanupOperonHoverTooltips(host); delete host.dataset.operonPriorityId; };
				},
			})), { name: '', searchable: false, render: setting => {
				const host = prepareHost(setting);
				this.renderPriorityAddRow(host, refresh);
				return () => cleanupOperonHoverTooltips(host);
			} }],
		}, {
			type: 'group', heading: t('settings', 'priorityDefaultsSection'), cls: 'operon-priority-defaults-group',
			extraButtons: [this.buildDeclarativeSettingsDocsButton(t('settings', 'priorityDefaultsSection'),
				'DOCS-061 operonId template variables', 'operon-native-settings-declarative-docs-action--inline-heading')],
			items: [{ name: t('settings', 'defaultPriority'), desc: t('settings', 'defaultPriorityDesc'),
				render: setting => this.renderDefaultPrioritySetting(setting) }],
		}];
	}

	private renderPriorityGridHeader(containerEl: HTMLElement): void {
		createWorkflowGridHeader({
			containerEl,
			className: 'operon-priority-column-header',
			labels: [
				t('settings', 'pipelineColumnColor'),
				t('settings', 'priorityColumnIcon'),
				t('settings', 'priorityColumnLabel'),
				t('settings', 'priorityTaskCount'),
				'',
			],
		});
	}

	private renderPriorityAddRow(containerEl: HTMLElement, refresh: () => void): void {
		createWorkflowActionButton({
			containerEl,
			text: t('settings', 'addPriority'),
			label: t('settings', 'addPriority'),
			className: 'operon-settings-primary-button operon-settings-spaced-top',
			errorContext: 'settings priority add failed',
			onClick: async () => {
				const label = createUniqueTaxonomyLabel(
					t('settings', 'newPriorityLabel'),
					this.settings.priorities.map(priority => priority.label),
				);
				this.settings.priorities.push({ id: createPriorityId(), label, color: '#6b7280' });
				await this.saveSettings();
				refresh();
			},
		});
	}

	private renderDefaultPrioritySetting(setting: Setting): void {
		setting
			.setName(t('settings', 'defaultPriority'))
			.setDesc(t('settings', 'defaultPriorityDesc'))
			.addDropdown(dd => {
				dd.addOption('', t('taskEditor', 'priorityNone'));
				for (const p of this.settings.priorities) {
					dd.addOption(p.label, p.label.charAt(0).toUpperCase() + p.label.slice(1));
				}
				dd.setValue(this.settings.defaultPriority ?? '');
				dd.onChange(async val => {
					this.settings.defaultPriority = val;
					await this.saveSettings();
				});
			});
	}

	/**
	 * Render a single priority row: color swatch + label input + stats + reorder + delete.
	 */
	private renderPriorityRow(
		listEl: HTMLElement,
		priority: PriorityDefinition,
		committedPriorities: PriorityDefinition[],
		index: number,
		priorityCounts: Map<string, number>,
		refresh: () => void,
	): void {
		const committedPriority = committedPriorities.find(candidate => candidate.id === priority.id) ?? clonePriorityDefinition(priority);
		const priorityId = priority.id;
		const getCurrentPriority = (): PriorityDefinition | null => this.findSettingsPriority(priorityId, priority.label);
		const row = listEl.createDiv('operon-priority-row');

		createWorkflowColorSwatch({
			app: this.app,
			containerEl: row,
			value: priority.color,
			palette: this.settings.colorPalette,
			label: t('settings', 'priorityColorAria', { name: priority.label }),
			errorContext: 'settings priority color change failed',
			onChange: async (value) => {
				const currentPriority = getCurrentPriority();
				if (!currentPriority) return;
				currentPriority.color = value;
				await this.saveSettings();
			},
		});

		this.renderPriorityIconPicker(row, priority);

		// Label input
		const labelInput = createWorkflowInput({
			containerEl: row,
			type: 'text',
			className: 'operon-settings-text-input',
			label: t('settings', 'priorityNameAria', { name: priority.label }),
		});
		labelInput.value = priority.label;
		labelInput.addEventListener('change', settingsAsyncHandler('settings priority label change failed', async () => {
			const trimmed = labelInput.value.trim();
			if (!trimmed) {
				labelInput.value = committedPriority.label;
				return;
			}
			if (trimmed === committedPriority.label) {
				labelInput.value = committedPriority.label;
				return;
			}
			if (hasDuplicatePriorityLabel(this.settings.priorities, priority.id, trimmed)) {
				new Notice(t('settings', 'priorityAlreadyExists', { name: trimmed }));
				labelInput.value = committedPriority.label;
				return;
			}
			const nextPriorities = this.settings.priorities.map(candidate => clonePriorityDefinition(candidate));
			const nextPriority = nextPriorities.find(candidate => candidate.id === priority.id);
			if (!nextPriority) {
				labelInput.value = committedPriority.label;
				return;
			}
			nextPriority.label = trimmed;
			await this.commitPriorityDraft(committedPriorities, nextPriorities, refresh, () => {
				labelInput.value = committedPriority.label;
			});
		}));

		const statsCell = row.createDiv('operon-settings-stats-cell');
		statsCell.setText(String(priorityCounts.get(priority.label) ?? 0));

		const actionsCell = row.createDiv('operon-settings-action-cell operon-settings-action-cell-spaced');

		const upDisabled = index === 0;
		createWorkflowActionButton({
			containerEl: actionsCell,
			icon: 'arrow-up',
			label: t('settings', 'moveUp'),
			className: 'operon-settings-small-secondary-button',
			disabled: upDisabled,
			errorContext: 'settings priority move up failed',
			onClick: async () => {
				if (index === 0) return;
				const arr = this.settings.priorities;
				[arr[index - 1], arr[index]] = [arr[index], arr[index - 1]];
				await this.saveSettings();
				refresh();
			},
		});

		const isLast = index === this.settings.priorities.length - 1;
		createWorkflowActionButton({
			containerEl: actionsCell,
			icon: 'arrow-down',
			label: t('settings', 'moveDown'),
			className: 'operon-settings-small-secondary-button',
			disabled: isLast,
			errorContext: 'settings priority move down failed',
			onClick: async () => {
				if (isLast) return;
				const arr = this.settings.priorities;
				[arr[index], arr[index + 1]] = [arr[index + 1], arr[index]];
				await this.saveSettings();
				refresh();
			},
		});

		const deleteDisabled = this.settings.priorities.length <= 1;
		createWorkflowActionButton({
			containerEl: actionsCell,
			icon: 'trash-2',
			label: t('settings', 'deletePriority'),
			className: 'operon-settings-small-secondary-button',
			disabled: deleteDisabled,
			danger: true,
			errorContext: 'settings priority delete failed',
			onClick: async () => {
				if (this.settings.priorities.length <= 1) return;
				const confirmed = await this.confirmDeletePriority(priority.label);
				if (!confirmed) return;
				const deletedPriorityLabel = priority.label;
				this.settings.priorities.splice(index, 1);
				this.settings.defaultPriority = resolveDefaultPriorityAfterDelete(
					this.settings.defaultPriority,
					deletedPriorityLabel,
					this.settings.priorities,
				);
				await this.saveSettings();
				refresh();
			},
		});

		const descriptionRow = row.createDiv('operon-priority-description-row');
		const descriptionTextarea = descriptionRow.createEl('textarea', {
			cls: 'operon-priority-description-textarea',
			attr: {
				placeholder: t('settings', 'priorityDescriptionPlaceholder'),
			},
		});
		descriptionTextarea.value = priority.description ?? '';
		setAccessibleLabelWithoutTooltip(
			descriptionTextarea,
			t('settings', 'priorityDescriptionAria', { name: priority.label }),
		);
		const savePriorityDescription = settingsAsyncHandler('settings priority description change failed', async () => {
			const currentPriority = getCurrentPriority();
			if (!currentPriority) return;
			const currentDescription = currentPriority.description?.trim() ?? '';
			const nextDescription = descriptionTextarea.value.trim();
			descriptionTextarea.value = nextDescription;
			if (nextDescription === currentDescription) return;
			if (nextDescription) {
				currentPriority.description = nextDescription;
			} else {
				delete currentPriority.description;
			}
			await this.saveSettings();
			this.updateNativeSettingsDefinitions();
		});
		descriptionTextarea.addEventListener('blur', savePriorityDescription);
		descriptionTextarea.addEventListener('change', savePriorityDescription);
	}

	private renderPriorityIconPicker(
		containerEl: HTMLElement,
		priority: PriorityDefinition,
	): void {
		const priorityId = priority.id;
		const getCurrentPriority = (): PriorityDefinition | null => this.findSettingsPriority(priorityId, priority.label);
		const iconButton = containerEl.createEl('button', {
			cls: 'operon-priority-icon-trigger',
			attr: {
				type: 'button',
			},
		});
		bindOperonHoverTooltip(iconButton, {
			content: t('settings', 'priorityIconTooltip'),
			taskColor: () => getCurrentPriority()?.color || null,
		});

		const getStoredIcon = (): string => normalizeTaskIconValue(getCurrentPriority()?.priorityIcon);
		const refreshIconPreview = (iconName = getStoredIcon()): void => {
			const normalizedIcon = normalizeTaskIconValue(iconName);
			const selectedIcon = normalizedIcon ? getIcon(normalizedIcon) : null;
			const iconEl = selectedIcon ?? getIcon('plus');

			iconButton.empty();
			iconButton.toggleClass('has-icon', !!selectedIcon);
			iconButton.toggleClass('is-placeholder', !selectedIcon);
			setAccessibleLabelWithoutTooltip(
				iconButton,
				t('settings', 'priorityIconAria', { name: priority.label }),
			);
			if (!iconEl) return;
			iconEl.addClass('operon-priority-icon-preview');
			iconButton.appendChild(iconEl);
		};

		const commitIconValue = async (nextValue: string): Promise<void> => {
			const normalizedIcon = normalizeTaskIconValue(nextValue);
			const currentPriority = getCurrentPriority();
			if (!currentPriority) return;
			if (normalizedIcon) {
				currentPriority.priorityIcon = normalizedIcon;
			} else {
				delete currentPriority.priorityIcon;
			}
			refreshIconPreview(normalizedIcon);
			await this.saveSettings();
		};

		const openPicker = (): void => {
			openSettingsIconPickerModal(this.app, {
				settingsScope: true,
				title: t('settings', 'priorityIconAria', { name: priority.label }),
				value: getStoredIcon(),
				query: '',
				onSelect: iconId => {
					runSettingsAsync('settings priority icon change failed', () => commitIconValue(iconId));
				},
				onClear: () => {
					runSettingsAsync('settings priority icon clear failed', () => commitIconValue(''));
				},
			});
		};

		refreshIconPreview();
		iconButton.addEventListener('pointerdown', event => {
			event.preventDefault();
			event.stopPropagation();
			openPicker();
		});
		iconButton.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			openPicker();
		});
	}

	private findSettingsPriority(priorityId: string, fallbackLabel: string): PriorityDefinition | null {
		return this.settings.priorities.find(candidate => candidate.id === priorityId)
			?? this.settings.priorities.find(candidate => candidate.label === fallbackLabel)
			?? null;
	}

	private buildPriorityCounts(): Map<string, number> {
		const counts = new Map<string, number>();
		if (!this.indexer) return counts;

		for (const priority of this.settings.priorities) {
			counts.set(priority.label, this.indexer.secondary.getTaskIdsByPriority(priority.label).size);
		}

		return counts;
	}

	private async commitPriorityDraft(
		committedPriorities: PriorityDefinition[],
		nextPriorities: PriorityDefinition[],
		refresh: () => void,
		onCancel: () => void,
	): Promise<void> {
		const plan = buildPriorityRenamePlan(committedPriorities, nextPriorities);
		const preview = this.indexer
			? collectPriorityRenamePreview(this.indexer, plan)
			: {
				plan,
				affectedTasks: [],
				fileTaskCount: 0,
				inlineTaskCount: 0,
				touchedFileCount: 0,
				totalTaskCount: 0,
			};

		if (preview.totalTaskCount > 0) {
			const confirmed = await this.confirmPriorityRenameMigration(preview);
			if (!confirmed) {
				onCancel();
				return;
			}
		}

		this.settings.priorities = nextPriorities;
		this.settings.defaultPriority = applyPriorityRenamePlanToDefaultPriority(this.settings.defaultPriority, plan);

		await this.persistSettingsOnly();
		try {
			if (preview.totalTaskCount > 0) {
				await this.applyPriorityRenameMigration(preview);
			}
		} catch (error) {
			console.error('Operon: priority rename migration failed unexpectedly', error);
			new Notice(t('settings', 'priorityRenameMigrationUnexpectedError'));
		}

		this.notifySettingsChanged();
		refresh();
	}

	private async confirmPriorityRenameMigration(preview: PriorityRenamePreview): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'priorityRenameMigrationTitle'),
				message: t('settings', 'priorityRenameMigrationMessage', {
					fileTaskCount: String(preview.fileTaskCount),
					inlineTaskCount: String(preview.inlineTaskCount),
					touchedFileCount: String(preview.touchedFileCount),
				}),
				confirmText: t('buttons', 'confirm'),
				cancelText: t('buttons', 'cancel'),
			}, resolve), true).open();
		});
	}

	/**
	 * Render a single pipeline card with its status list.
	 */
	private renderPipelineCard(containerEl: HTMLElement, pipeline: Pipeline, pipelineIndex: number, refresh: () => void): void {
		const committedPipeline = clonePipeline(pipeline);
		const statusCounts = this.buildPipelineStatusCounts(pipeline);
		const pipelineId = pipeline.id;
		const getCurrentPipeline = (): Pipeline | null => this.findSettingsPipeline(pipelineId, pipeline.name, pipelineIndex);
		const card = containerEl.createDiv('operon-pipeline-card');

		// Pipeline header row
		const headerRow = card.createDiv('operon-pipeline-header-row');

		const nameInput = createWorkflowInput({
			containerEl: headerRow,
			type: 'text',
			className: 'operon-pipeline-name-input',
			label: t('settings', 'pipelineNameAria', { name: pipeline.name }),
		});
		nameInput.value = pipeline.name;
		nameInput.addEventListener('change', settingsAsyncHandler('settings pipeline name change failed', async () => {
			const trimmed = nameInput.value.trim();
			if (!trimmed) {
				nameInput.value = committedPipeline.name;
				return;
			}
			if (trimmed === committedPipeline.name) {
				nameInput.value = committedPipeline.name;
				return;
			}
			if (trimmed.includes('.')) {
				new Notice(t('settings', 'pipelineNameReservedDelimiter'));
				nameInput.value = committedPipeline.name;
				return;
			}
			if (this.settings.pipelines.some((p, i) => i !== pipelineIndex && p.name === trimmed)) {
				new Notice(t('settings', 'pipelineAlreadyExists', { name: trimmed }));
				nameInput.value = committedPipeline.name;
				return;
			}
			const nextPipelineDraft = buildPipelineNameDraft(this.settings.pipelines[pipelineIndex] ?? pipeline, trimmed);
			await this.commitPipelineDraft(committedPipeline, nextPipelineDraft, refresh, () => {
				nameInput.value = committedPipeline.name;
			});
		}));

		const defaultWrapper = headerRow.createDiv('operon-pipeline-default-wrapper');

		const defaultRadio = createWorkflowInput({
			containerEl: defaultWrapper,
			type: 'radio',
			className: 'operon-pipeline-default-radio',
			name: 'operon-default-pipeline',
			label: t('settings', 'defaultPipelineAria', { name: pipeline.name }),
		});
		defaultRadio.checked = this.settings.defaultPipelineName === pipeline.name;
		defaultRadio.addEventListener('change', settingsAsyncHandler('settings default pipeline change failed', async () => {
			if (!defaultRadio.checked) return;
			if (this.settings.pipelines.filter(candidate => candidate.name === pipeline.name).length > 1) {
				new Notice(t('settings', 'pipelineRepairAmbiguousDefaultRequired'));
				refresh();
				return;
			}
			const currentPipeline = getCurrentPipeline();
			if (!currentPipeline) return;
			this.settings.defaultPipelineName = currentPipeline.name;
			await this.saveWorkflowSettings();
			refresh();
		}));

		defaultWrapper.createSpan({ text: t('settings', 'default') });

		// Spacer
		headerRow.createDiv('operon-pipeline-header-spacer');
		const headerActions = headerRow.createDiv('operon-pipeline-header-actions');

		createWorkflowActionButton({
			containerEl: headerActions,
			icon: 'arrow-up',
			label: `${t('settings', 'moveUp')}: ${pipeline.name}`,
			className: 'operon-settings-icon-action-button',
			placeholder: pipelineIndex <= 0,
			errorContext: 'settings pipeline move up failed',
			onClick: async () => {
				const currentPipelineIndex = this.settings.pipelines.findIndex(candidate => candidate.id === pipelineId);
				if (currentPipelineIndex <= 0) return;
				await this.commitPipelineReorder(currentPipelineIndex, currentPipelineIndex - 1, refresh);
			},
		});

		createWorkflowActionButton({
			containerEl: headerActions,
			icon: 'arrow-down',
			label: `${t('settings', 'moveDown')}: ${pipeline.name}`,
			className: 'operon-settings-icon-action-button',
			placeholder: pipelineIndex >= this.settings.pipelines.length - 1,
			errorContext: 'settings pipeline move down failed',
			onClick: async () => {
				const currentPipelineIndex = this.settings.pipelines.findIndex(candidate => candidate.id === pipelineId);
				if (currentPipelineIndex < 0 || currentPipelineIndex >= this.settings.pipelines.length - 1) return;
				await this.commitPipelineReorder(currentPipelineIndex, currentPipelineIndex + 1, refresh);
			},
		});

		createWorkflowActionButton({
			containerEl: headerActions,
			icon: 'x',
			label: this.settings.pipelines.length <= 1
				? t('settings', 'pipelineAtLeastOnePipeline')
				: t('settings', 'deletePipeline'),
			className: 'operon-settings-danger-icon-button',
			danger: true,
			disabled: this.settings.pipelines.length <= 1,
			errorContext: 'settings pipeline delete failed',
			onClick: async () => {
				const currentPipeline = getCurrentPipeline();
				if (!currentPipeline) return;
				if (this.settings.pipelines.length <= 1) {
					new Notice(t('settings', 'pipelineAtLeastOnePipeline'));
					return;
				}
				if (this.settings.pipelines.filter(candidate => candidate.name === this.settings.defaultPipelineName).length > 1) {
					new Notice(t('settings', 'pipelineRepairAmbiguousDefaultRequired'));
					return;
				}
				const currentPipelineIndex = this.settings.pipelines.findIndex(candidate => candidate.id === currentPipeline.id);
				if (currentPipelineIndex < 0) return;
				const confirmed = await this.confirmDeletePipeline(currentPipeline.name);
				if (!confirmed) return;
				const deletedWasDefault = this.settings.defaultPipelineName === currentPipeline.name;
				this.settings.pipelines.splice(currentPipelineIndex, 1);
				// Missing pipeline references stay visible for explicit repair.
				if (deletedWasDefault) {
					this.settings.defaultPipelineName = this.settings.pipelines[0]?.name ?? '';
				} else if (!this.settings.pipelines.some(candidate => candidate.name === this.settings.defaultPipelineName)) {
					this.settings.defaultPipelineName = this.settings.pipelines[0]?.name ?? '';
				}
				this.settings.fileTaskPipelineLocations = this.settings.fileTaskPipelineLocations
					.filter(rule => rule.pipelineId !== currentPipeline.id);
				await this.saveWorkflowSettings();
				refresh();
			},
		});

		const descriptionRow = card.createDiv('operon-pipeline-description-row');
		const descriptionTextarea = descriptionRow.createEl('textarea', {
			cls: 'operon-pipeline-description-textarea',
			attr: {
				placeholder: t('settings', 'pipelineDescriptionPlaceholder'),
			},
		});
		descriptionTextarea.value = pipeline.description ?? '';
		setAccessibleLabelWithoutTooltip(
			descriptionTextarea,
			t('settings', 'pipelineDescriptionAria', { name: pipeline.name }),
		);
		const savePipelineDescription = settingsAsyncHandler('settings pipeline description change failed', async () => {
			const currentPipeline = getCurrentPipeline();
			if (!currentPipeline) return;
			const currentDescription = currentPipeline.description?.trim() ?? '';
			const nextDescription = descriptionTextarea.value.trim();
			descriptionTextarea.value = nextDescription;
			if (nextDescription === currentDescription) return;
			if (nextDescription) {
				currentPipeline.description = nextDescription;
			} else {
				delete currentPipeline.description;
			}
			await this.saveWorkflowSettings();
			this.updateNativeSettingsDefinitions();
		});
		descriptionTextarea.addEventListener('blur', savePipelineDescription);
		descriptionTextarea.addEventListener('change', savePipelineDescription);

		const statusGrid = card.createDiv('operon-pipeline-status-grid');
		const columnLabels = [
			t('settings', 'pipelineColumnColor'),
			t('settings', 'pipelineColumnIcon'),
			t('settings', 'pipelineColumnStatusLabel'),
			t('settings', 'pipelineColumnStats'),
			t('settings', 'pipelineColumnScheduled'),
			t('settings', 'pipelineColumnTracking'),
			t('settings', 'pipelineColumnFinished'),
			t('settings', 'pipelineColumnCancelled'),
			'',
		];
		const columnHeader = createWorkflowGridHeader({
			containerEl: statusGrid,
			className: 'operon-status-column-header',
			labels: columnLabels,
		});
		const columnIcons = [
			'chart-column',
			...['dateScheduled', 'activeTracker', 'dateCompleted', 'dateCancelled'].map(key =>
				getConfiguredKeyMappingIcon(key, this.settings.keyMappings)
				|| getConfiguredKeyMappingIcon(key, DEFAULT_SETTINGS.keyMappings)),
		];
		Array.from(columnHeader.children).forEach((element, index) => {
			const cell = element as HTMLElement;
			if (index < 3) {
				cell.addClass('operon-pipeline-column-label');
			} else if (index < 8) {
				cell.empty();
				cell.addClass('operon-pipeline-column-icon');
				cell.tabIndex = 0;
				setIcon(cell, columnIcons[index - 3]);
				setAccessibleLabelWithoutTooltip(cell, columnLabels[index]);
				bindOperonHoverTooltip(cell, { content: columnLabels[index], taskColor: null });
			}
		});

		// Header and rows share a scroll host so their compact columns stay aligned.
		const statusList = statusGrid.createDiv('operon-status-list');

		for (let si = 0; si < pipeline.statuses.length; si++) {
			this.renderStatusRow(statusList, pipeline, committedPipeline, pipelineIndex, si, statusCounts, refresh);
		}

		createWorkflowActionButton({
			containerEl: card,
			text: t('settings', 'addStatus'),
			label: t('settings', 'addStatus'),
			className: 'operon-status-add-button operon-settings-accent-hover-button',
			errorContext: 'settings pipeline status add failed',
			onClick: async () => {
				const currentPipeline = getCurrentPipeline();
				if (!currentPipeline) return;
				const label = createUniqueTaxonomyLabel(
					t('settings', 'newStatusLabel'),
					currentPipeline.statuses.map(status => status.label),
				);
				currentPipeline.statuses.push({
					id: createStatusId(),
					label,
					color: '#808080',
					isFinished: false,
					isCancelled: false,
					isScheduledTarget: false,
					isTrackingTarget: false,
					propertyMapping: null,
				});
				await this.saveWorkflowSettings();
				refresh();
			},
		});
	}

	/**
	 * Render a single status row within a pipeline card.
	 */
	private renderStatusRow(
		containerEl: HTMLElement,
		pipeline: Pipeline,
		committedPipeline: Pipeline,
		pipelineIndex: number,
		statusIndex: number,
		statusCounts: Map<string, number>,
		refresh: () => void,
	): void {
		const status = pipeline.statuses[statusIndex];
		const pipelineId = pipeline.id;
		const statusId = status.id;
		const getCurrentStatus = (): { pipeline: Pipeline; status: StatusDefinition; statusIndex: number } | null => {
			return this.findSettingsPipelineStatus(pipelineId, pipeline.name, statusId, status.label, pipelineIndex);
		};
		const row = containerEl.createDiv('operon-status-row');

		createWorkflowColorSwatch({
			app: this.app,
			containerEl: row,
			value: status.color,
			palette: this.settings.colorPalette,
			label: t('settings', 'statusColorAria', { pipeline: pipeline.name, status: status.label }),
			errorContext: 'settings pipeline status color change failed',
			onChange: async (value) => {
				const current = getCurrentStatus();
				if (!current) return;
				current.status.color = value;
				await this.saveWorkflowSettings();
			},
		});

		this.renderPipelineStatusIconPicker(row, pipeline, status);

		// Label input
		const labelInput = createWorkflowInput({
			containerEl: row,
			type: 'text',
			className: 'operon-status-label-input',
			label: t('settings', 'statusNameAria', { pipeline: pipeline.name, status: status.label }),
		});
		labelInput.value = status.label;
		labelInput.addEventListener('change', settingsAsyncHandler('settings pipeline status label change failed', async () => {
			const committedStatus = committedPipeline.statuses.find(candidate => candidate.id === status.id) ?? status;
			const trimmed = labelInput.value.trim();
			if (!trimmed) {
				labelInput.value = committedStatus.label;
				return;
			}
			if (trimmed === committedStatus.label) {
				labelInput.value = committedStatus.label;
				return;
			}
			const currentPipeline = this.findSettingsPipeline(pipelineId, pipeline.name, pipelineIndex) ?? pipeline;
			if (hasDuplicateStatusLabel(currentPipeline.statuses, status.id, trimmed)) {
				new Notice(t('settings', 'statusAlreadyExists', { name: trimmed }));
				labelInput.value = committedStatus.label;
				return;
			}
			const nextPipelineDraft = buildPipelineStatusLabelDraft(currentPipeline, status.id, trimmed);
			if (!nextPipelineDraft) {
				labelInput.value = committedStatus.label;
				return;
			}
			await this.commitPipelineDraft(committedPipeline, nextPipelineDraft, refresh, () => {
				labelInput.value = committedStatus.label;
			});
		}));

		const statsCell = row.createDiv('operon-settings-stats-cell');
		statsCell.setText(String(statusCounts.get(composeStatusValue(pipeline.name, status.label)) ?? 0));

		let scheduledToggle: HTMLInputElement | null = null;
		let trackingToggle: HTMLInputElement | null = null;
		const clearAutomationTargets = (targetStatus: StatusDefinition) => {
			targetStatus.isScheduledTarget = false;
			targetStatus.isTrackingTarget = false;
			if (scheduledToggle) scheduledToggle.checked = false;
			if (trackingToggle) trackingToggle.checked = false;
		};
		const terminalDisabled = status.isScheduledTarget || status.isTrackingTarget;

		const automationDisabled = status.isFinished || status.isCancelled;

		const scheduledCell = row.createDiv('operon-settings-toggle-cell');

		const scheduledTooltip = automationDisabled
			? t('settings', 'scheduledTargetTerminalTooltip')
			: t('settings', 'scheduledTargetTooltip');
		scheduledToggle = createWorkflowInput({
			containerEl: scheduledCell,
			type: 'checkbox',
			className: 'operon-settings-small-toggle',
			label: t('settings', 'scheduledTargetAria', { pipeline: pipeline.name, status: status.label }),
			tooltip: scheduledTooltip,
		});
		scheduledToggle.checked = status.isScheduledTarget;
		scheduledToggle.disabled = automationDisabled;
		scheduledToggle.addEventListener('change', settingsAsyncHandler('settings scheduled target change failed', async () => {
			const current = getCurrentStatus();
			if (!current) return;
			const nextValue = scheduledToggle?.checked === true;
			for (const candidate of current.pipeline.statuses) {
				candidate.isScheduledTarget = false;
			}
			current.status.isScheduledTarget = nextValue;
			await this.saveWorkflowSettings();
			refresh();
		}));

		const trackingCell = row.createDiv('operon-settings-toggle-cell');

		const trackingTooltip = automationDisabled
			? t('settings', 'trackingTargetTerminalTooltip')
			: t('settings', 'trackingTargetTooltip');
		trackingToggle = createWorkflowInput({
			containerEl: trackingCell,
			type: 'checkbox',
			className: 'operon-settings-small-toggle',
			label: t('settings', 'trackingTargetAria', { pipeline: pipeline.name, status: status.label }),
			tooltip: trackingTooltip,
		});
		trackingToggle.checked = status.isTrackingTarget;
		trackingToggle.disabled = automationDisabled;
		trackingToggle.addEventListener('change', settingsAsyncHandler('settings tracking target change failed', async () => {
			const current = getCurrentStatus();
			if (!current) return;
			const nextValue = trackingToggle?.checked === true;
			for (const candidate of current.pipeline.statuses) {
				candidate.isTrackingTarget = false;
			}
			current.status.isTrackingTarget = nextValue;
			await this.saveWorkflowSettings();
			refresh();
		}));

		// Finished toggle (centered)
		const finishedCell = row.createDiv('operon-settings-toggle-cell');

		const finishedTooltip = terminalDisabled
			? t('settings', 'finishedStatusAutomationTooltip')
			: t('settings', 'finishedStatusTooltip');
		const finishedToggle = createWorkflowInput({
			containerEl: finishedCell,
			type: 'checkbox',
			className: 'operon-settings-small-toggle',
			label: t('settings', 'finishedStatusAria', { pipeline: pipeline.name, status: status.label }),
			tooltip: finishedTooltip,
		});
		finishedToggle.checked = status.isFinished;
		finishedToggle.disabled = terminalDisabled;
		finishedToggle.addEventListener('change', settingsAsyncHandler('settings finished status change failed', async () => {
			const current = getCurrentStatus();
			if (!current) return;
			const nextValue = finishedToggle.checked;
			for (const candidate of current.pipeline.statuses) {
				candidate.isFinished = false;
			}
			current.status.isFinished = nextValue;
			if (nextValue) {
				current.status.isCancelled = false;
				cancelledToggle.checked = false;
				clearAutomationTargets(current.status);
			}
			await this.saveWorkflowSettings();
			refresh();
		}));

		// Cancelled toggle (centered)
		const cancelledCell = row.createDiv('operon-settings-toggle-cell');

		const cancelledTooltip = terminalDisabled
			? t('settings', 'cancelledStatusAutomationTooltip')
			: t('settings', 'cancelledStatusTooltip');
		const cancelledToggle = createWorkflowInput({
			containerEl: cancelledCell,
			type: 'checkbox',
			className: 'operon-settings-small-toggle',
			label: t('settings', 'cancelledStatusAria', { pipeline: pipeline.name, status: status.label }),
			tooltip: cancelledTooltip,
		});
		cancelledToggle.checked = status.isCancelled;
		cancelledToggle.disabled = terminalDisabled;
		cancelledToggle.addEventListener('change', settingsAsyncHandler('settings cancelled status change failed', async () => {
			const current = getCurrentStatus();
			if (!current) return;
			const nextValue = cancelledToggle.checked;
			for (const candidate of current.pipeline.statuses) {
				candidate.isCancelled = false;
			}
			current.status.isCancelled = nextValue;
			if (nextValue) {
				current.status.isFinished = false;
				finishedToggle.checked = false;
				clearAutomationTargets(current.status);
			}
			await this.saveWorkflowSettings();
			refresh();
		}));

		const actionsCell = row.createDiv('operon-settings-action-cell operon-settings-action-cell-tight');

		createWorkflowActionButton({
			containerEl: actionsCell,
			icon: 'arrow-up',
			label: t('settings', 'moveUp'),
			className: 'operon-settings-icon-action-button',
			placeholder: statusIndex <= 0,
			errorContext: 'settings status move up failed',
			onClick: async () => {
				const current = getCurrentStatus();
				if (!current || current.statusIndex <= 0) return;
				await this.commitStatusReorder(current.pipeline.id, current.statusIndex, current.statusIndex - 1, refresh);
			},
		});

		createWorkflowActionButton({
			containerEl: actionsCell,
			icon: 'arrow-down',
			label: t('settings', 'moveDown'),
			className: 'operon-settings-icon-action-button',
			placeholder: statusIndex >= pipeline.statuses.length - 1,
			errorContext: 'settings status move down failed',
			onClick: async () => {
				const current = getCurrentStatus();
				if (!current || current.statusIndex >= current.pipeline.statuses.length - 1) return;
				await this.commitStatusReorder(current.pipeline.id, current.statusIndex, current.statusIndex + 1, refresh);
			},
		});

		createWorkflowActionButton({
			containerEl: actionsCell,
			icon: 'x',
			label: t('settings', 'deleteStatus'),
			className: 'operon-settings-danger-icon-button',
			danger: true,
			errorContext: 'settings status delete failed',
			onClick: async () => {
				const current = getCurrentStatus();
				if (!current) return;
				if (current.pipeline.statuses.length <= 1) {
					new Notice(t('settings', 'pipelineAtLeastOneStatus'));
					return;
				}
				const confirmed = await this.confirmDeleteStatus(current.status.label, current.pipeline.name);
				if (!confirmed) return;
				current.pipeline.statuses.splice(current.statusIndex, 1);
				await this.saveWorkflowSettings();
				refresh();
			},
		});
	}

	private renderPipelineStatusIconPicker(
		containerEl: HTMLElement,
		pipeline: Pipeline,
		status: StatusDefinition,
	): void {
		const pipelineId = pipeline.id;
		const statusId = status.id;
		const getCurrentStatus = (): StatusDefinition | null => this.findSettingsPipelineStatus(
			pipelineId,
			pipeline.name,
			statusId,
			status.label,
		)?.status ?? null;
		const iconButton = containerEl.createEl('button', {
			cls: 'operon-status-icon-trigger',
			attr: {
				type: 'button',
			},
		});
		bindOperonHoverTooltip(iconButton, {
			content: t('settings', 'statusIconTooltip'),
			taskColor: () => getCurrentStatus()?.color || null,
		});

		const getStoredIcon = (): string => normalizeTaskIconValue(getCurrentStatus()?.pipelineStatusIcon);
		const refreshIconPreview = (iconName = getStoredIcon()): void => {
			const normalizedIcon = normalizeTaskIconValue(iconName);
			const selectedIcon = normalizedIcon ? getIcon(normalizedIcon) : null;
			const iconEl = selectedIcon ?? getIcon('plus');

			iconButton.empty();
			iconButton.toggleClass('has-icon', !!selectedIcon);
			iconButton.toggleClass('is-placeholder', !selectedIcon);
			setAccessibleLabelWithoutTooltip(
				iconButton,
				t('settings', 'statusIconAria', { pipeline: pipeline.name, status: status.label }),
			);
			if (!iconEl) return;
			iconEl.addClass('operon-status-icon-preview');
			iconButton.appendChild(iconEl);
		};
		const commitIconValue = async (nextValue: string): Promise<void> => {
			const normalizedIcon = normalizeTaskIconValue(nextValue);
			const currentStatus = getCurrentStatus();
			if (!currentStatus) return;
			if (normalizedIcon) {
				currentStatus.pipelineStatusIcon = normalizedIcon;
			} else {
				delete currentStatus.pipelineStatusIcon;
			}
			refreshIconPreview(normalizedIcon);
			await this.saveWorkflowSettings();
		};

		const openPicker = (): void => {
			openSettingsIconPickerModal(this.app, {
				settingsScope: true,
				title: t('settings', 'statusIconAria', { pipeline: pipeline.name, status: status.label }),
				value: getStoredIcon(),
				query: '',
				onSelect: iconId => {
					runSettingsAsync('settings pipeline status icon change failed', () => commitIconValue(iconId));
				},
				onClear: () => {
					runSettingsAsync('settings pipeline status icon clear failed', () => commitIconValue(''));
				},
			});
		};

		refreshIconPreview();
		iconButton.addEventListener('pointerdown', event => {
			event.preventDefault();
			event.stopPropagation();
			openPicker();
		});
		iconButton.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			openPicker();
		});
	}

	private findSettingsPipeline(
		pipelineId: string,
		fallbackName: string,
		fallbackIndex?: number,
	): Pipeline | null {
		return this.settings.pipelines.find(candidate => candidate.id === pipelineId)
			?? this.settings.pipelines.find(candidate => candidate.name === fallbackName)
			?? (typeof fallbackIndex === 'number' ? this.settings.pipelines[fallbackIndex] ?? null : null);
	}

	private findSettingsPipelineStatus(
		pipelineId: string,
		fallbackPipelineName: string,
		statusId: string,
		fallbackStatusLabel: string,
		fallbackPipelineIndex?: number,
	): { pipeline: Pipeline; status: StatusDefinition; statusIndex: number } | null {
		const pipeline = this.findSettingsPipeline(pipelineId, fallbackPipelineName, fallbackPipelineIndex);
		if (!pipeline) return null;
		let statusIndex = pipeline.statuses.findIndex(candidate => candidate.id === statusId);
		if (statusIndex < 0) {
			statusIndex = pipeline.statuses.findIndex(candidate => candidate.label === fallbackStatusLabel);
		}
		if (statusIndex < 0) return null;
		return {
			pipeline,
			status: pipeline.statuses[statusIndex],
			statusIndex,
		};
	}

	private buildPipelineStatusCounts(pipeline: Pipeline): Map<string, number> {
		const counts = new Map<string, number>();
		if (!this.indexer) return counts;
		const identityIndex = buildWorkflowStatusIdentityIndex(this.settings.pipelines);

		for (const task of this.indexer.getAllTasks()) {
			const statusValue = task.fieldValues.status?.trim();
			if (!statusValue) continue;
			const identity = resolveConfiguredStatusIdentity(statusValue, identityIndex);
			if (identity.kind !== 'configured' || identity.pipeline.id !== pipeline.id) continue;
			counts.set(statusValue, (counts.get(statusValue) ?? 0) + 1);
		}

		return counts;
	}

	private async commitPipelineDraft(
		committedPipeline: Pipeline,
		nextPipelineDraft: Pipeline,
		refresh: () => void,
		onCancel: () => void,
	): Promise<void> {
		const matchingPipelineNames = this.settings.pipelines.filter(
			pipeline => pipeline.name === committedPipeline.name,
		);
		const ambiguousDefault = this.settings.pipelines.filter(
			pipeline => pipeline.name === this.settings.defaultPipelineName,
		).length > 1;
		if (committedPipeline.name.includes('.') || matchingPipelineNames.length > 1 || ambiguousDefault) {
			new Notice(t('settings', 'pipelineRepairRequired'));
			onCancel();
			return;
		}

		const plan = buildPipelineRenamePlan(committedPipeline, nextPipelineDraft);
		const preview = this.indexer
			? collectPipelineRenamePreview(this.indexer, plan)
			: {
				plan,
				affectedTasks: [],
				fileTaskCount: 0,
				inlineTaskCount: 0,
				touchedFileCount: 0,
				totalTaskCount: 0,
			};
		const identityIndex = buildWorkflowStatusIdentityIndex(this.settings.pipelines);
		if (preview.affectedTasks.some(task => (
			resolveConfiguredStatusIdentity(task.oldStatusValue, identityIndex).kind === 'ambiguous'
		))) {
			new Notice(t('settings', 'pipelineRepairRequired'));
			onCancel();
			return;
		}

		const proposedPipelines = this.settings.pipelines.map(pipeline => clonePipeline(pipeline));
		const proposedIndex = proposedPipelines.findIndex(pipeline => pipeline.id === nextPipelineDraft.id);
		if (proposedIndex < 0) {
			onCancel();
			return;
		}
		proposedPipelines[proposedIndex] = clonePipeline(nextPipelineDraft);
		if (createsNewPipelineIdentityIssue(this.settings.pipelines, proposedPipelines)) {
			new Notice(t('settings', 'pipelineCanonicalCollision'));
			onCancel();
			return;
		}

		if (shouldConfirmPipelineRenameMigration(preview, this.indexer !== null)) {
			const confirmed = await this.confirmPipelineRenameMigration(preview);
			if (!confirmed) {
				onCancel();
				return;
			}
		}

		try {
			await this.applyPipelineRenameMigration(preview);
			this.committedWorkflowSettingsSnapshot = this.captureWorkflowSettingsSnapshot();
		} catch (error) {
			console.error('Operon: pipeline rename migration failed unexpectedly', error);
			onCancel();
			new Notice(error instanceof Error && error.message
				? error.message
				: t('settings', 'pipelineRenameMigrationUnexpectedError'));
			return;
		}

		refresh();
	}

	private async confirmPipelineRenameMigration(preview: PipelineRenamePreview): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'pipelineRenameMigrationTitle'),
				message: t('settings', 'pipelineRenameMigrationMessage', {
					fileTaskCount: String(preview.fileTaskCount),
					inlineTaskCount: String(preview.inlineTaskCount),
					touchedFileCount: String(preview.touchedFileCount),
				}),
				detailsTable: preview.plan.operations.map(operation => ({
					label: operation.oldStatusLabel,
					before: operation.oldValue,
					after: operation.newValue,
				})),
				confirmText: t('buttons', 'confirm'),
				cancelText: t('buttons', 'cancel'),
			}, resolve), true).open();
		});
	}

	/**
	 * Render the Key Mappings section (Spec Section 5.4.1).
	 * Shows system canonical keys with editable visible property names.
	 */
	private buildKeyMappingsSettingsItems(): SettingDefinitionItem[] {
		const canonicalSortIndex = new Map(CANONICAL_KEY_ORDER.map((entry, index) => [entry.name, index]));
		const missingDefaultKeyMappingCollisions = getMissingDefaultKeyMappingCollisions(
			this.settings.keyMappings,
		);
		const systemMappings = this.settings.keyMappings
			.filter(mapping => mapping.isSystem && mapping.isInternal !== true)
			.sort((left, right) => (canonicalSortIndex.get(left.canonicalKey) ?? Number.MAX_SAFE_INTEGER)
				- (canonicalSortIndex.get(right.canonicalKey) ?? Number.MAX_SAFE_INTEGER));
		const prepareHost = (setting: Setting): HTMLElement => {
			const host = setting.settingEl;
			host.empty();
			host.removeClass('setting-item');
			host.addClass('operon-settings-tab-root', 'operon-settings-native-page-root', 'operon-key-mapping-search-item');
			return host;
		};
		return [{
			type: 'group', heading: t('settings', 'keyMappings'), cls: 'operon-key-mappings-group',
			items: [{ name: '', searchable: false, render: setting => {
				const host = prepareHost(setting);
				const explanation = host.createDiv('setting-item-description operon-key-mappings-help');
				explanation.createEl('p', { text: t('settings', 'keyMappingsIntro') });
				explanation.createEl('p', { text: t('settings', 'keyMappingsLegendHideDesc') });
				if (missingDefaultKeyMappingCollisions.length > 0) {
					explanation.createEl('p', {
						text: t('settings', 'keyMappingsMappingCollision'),
						cls: 'mod-warning',
					});
				}
				const title = t('settings', 'tabKeyMappings');
				return attachDeclarativeSettingsPageTitleAction(host, title,
					['DOCS-039 Key mappings', 'DOCS-018 Task properties'].map(target => this.buildNativeSettingsDocsAction(title, target).action));
			} }, ...systemMappings.map((mapping): SettingDefinition => ({
				name: mapping.visiblePropertyName === mapping.canonicalKey
					? mapping.canonicalKey : `${mapping.canonicalKey} — ${mapping.visiblePropertyName}`,
				desc: getKeyMappingDescription(mapping),
				aliases: [mapping.canonicalKey, mapping.visiblePropertyName, mapping.type, 'keymapping', 'key mappings'],
				render: setting => {
					const host = prepareHost(setting);
					const current = this.settings.keyMappings.find(candidate => candidate.canonicalKey === mapping.canonicalKey);
					if (current) this.renderKeyMappingRow(host, current, {
						onPropertySaved: () => this.updateNativeSettingsDefinitions(),
					});
					return () => { closeFloatingPanelsForRoot(host); cleanupOperonHoverTooltips(host); };
				},
			}))],
		}];
	}

	private buildCustomKeysSettingsItems(): SettingDefinitionItem[] {
		const customMappings = getManagedCustomFieldMappings(this.settings.keyMappings, { includeCheckbox: true });
		const customKeysTitle = t('settings', 'keyMappingsCustomHeader', { count: String(customMappings.length) });
		const prepareHost = (setting: Setting): HTMLElement => {
			const host = setting.settingEl;
			host.empty();
			host.removeClass('setting-item');
			host.addClass('operon-settings-tab-root', 'operon-settings-native-page-root', 'operon-custom-key-search-item');
			return host;
		};
		const customUsageSummaries = buildCustomFieldUsageSummaries({
			keyMappings: this.settings.keyMappings,
			filterSets: this.settings.filterSets,
			kanbanPresets: this.settings.kanbanPresets,
			tasks: this.indexer?.getAllTasks() ?? null,
			surfaces: {
				taskCreatorToolbar: this.settings.taskCreatorToolbar,
				taskEditorWorkflowPickers: this.settings.taskEditorWorkflowPickers,
				taskEditorMobileCoreTools: this.settings.taskEditorMobileCoreTools,
				inlineTaskCompactChips: this.settings.inlineTaskCompactChips,
				taskFinderCompactChips: this.settings.taskFinderCompactChips,
				filterTaskCompactChips: this.settings.filterTaskCompactChips,
				taskCardCompactChips: this.settings.taskCardCompactChips,
				kanbanTaskCompactChips: this.settings.kanbanTaskCompactChips,
				taskWikilinkOverlayCompactChips: this.settings.taskWikilinkOverlayCompactChips,
			},
		});
		const usageByCanonical = new Map(customUsageSummaries.map(usage => [usage.canonicalKey, usage] as const));

		return [{
			type: 'group', heading: customKeysTitle, cls: 'operon-custom-keys-group',
			items: [{ name: '', searchable: false, render: setting => {
				const host = prepareHost(setting);
				host.createEl('p', { cls: 'setting-item-description operon-custom-keys-help', text: t('settings', 'customKeysDesc') });
				if (customMappings.length === 0) host.createEl('p', {
					cls: 'setting-item-description', text: t('settings', 'keyMappingsNoCustom'),
				});
				const title = t('settings', 'tabCustomKeys');
				return attachDeclarativeSettingsPageTitleAction(host, title,
					['DOCS-040 Custom keys', 'DOCS-039 Key mappings'].map(target => this.buildNativeSettingsDocsAction(title, target).action));
			} }, ...customMappings.map((mapping, index): SettingDefinition => {
				// Native search reads definition metadata; keep the focused card mounted.
				const refreshSearchText = () => {
					const current = this.settings.keyMappings.find(candidate => candidate.canonicalKey === mapping.canonicalKey);
					if (!current) return;
					definition.name = current.visiblePropertyName === current.canonicalKey
						? current.canonicalKey : `${current.canonicalKey} — ${current.visiblePropertyName}`;
					definition.desc = current.description ?? '';
					definition.aliases = [current.canonicalKey, current.visiblePropertyName, current.type, 'custom keys', 'custom fields'];
				};
				const definition: SettingDefinition = {
					name: mapping.visiblePropertyName === mapping.canonicalKey
						? mapping.canonicalKey : `${mapping.canonicalKey} — ${mapping.visiblePropertyName}`,
					desc: mapping.description ?? '',
					aliases: [mapping.canonicalKey, mapping.visiblePropertyName, mapping.type, 'custom keys', 'custom fields'],
					render: setting => {
						const host = prepareHost(setting);
						const current = this.settings.keyMappings.find(candidate => candidate.canonicalKey === mapping.canonicalKey && candidate.isSystem === false);
						if (current) this.renderKeyMappingRow(host, current, {
							refresh: () => this.updateNativeSettingsDefinitions(),
							onPropertySaved: refreshSearchText,
							onDescriptionSaved: refreshSearchText,
							usage: usageByCanonical.get(mapping.canonicalKey),
							customIndex: index, customCount: customMappings.length,
						});
						return () => { closeFloatingPanelsForRoot(host); cleanupOperonHoverTooltips(host); };
					},
				};
				return definition;
			}), { name: t('settings', 'keyMappingsAddCustomField'), aliases: ['add custom key', 'add field'], render: setting => {
				const host = prepareHost(setting);
				this.renderCustomKeyAddButton(host);
			} }],
		}];
	}

	async synchronizeExistingCustomKeyTypes(isCurrent: () => boolean, backupDirectory: string): Promise<void> {
  if (!isCurrent()) return;
  await this.syncCustomKeyPropertyTypes(getManagedCustomFieldMappings(this.settings.keyMappings, { includeCheckbox: true }), false, isCurrent, backupDirectory);
 }

	private async syncCustomKeyPropertyTypes(mappings: readonly KeyMapping[], report = true, isCurrent: () => boolean = () => true, backupDirectory?: string): Promise<void> {
  let updated = 0, unchanged = 0, conflicts = 0, failed = 0;
  let restartRequired = false;
  for (const mapping of mappings) {
   const expected = JSON.stringify([mapping.canonicalKey, mapping.visiblePropertyName, mapping.type]);
   const result = await syncCustomPropertyType(this.app, mapping, () => isCurrent() && this.settings.keyMappings.some(current => current.isSystem === false && JSON.stringify([current.canonicalKey, current.visiblePropertyName, current.type]) === expected), backupDirectory);
   if (!isCurrent()) return;
   if (result.status === 'updated' || result.status === 'unchanged') {
    if (result.status === 'updated') updated++; else unchanged++;
    getNativePropertyIndex(this.app).setTypes(result.types);
   } else if (result.status === 'conflict') conflicts++;
   else { failed++; if (result.status === 'failed' && result.restartRequired) restartRequired = true; }
  }
  if (!isCurrent()) return;
  notifyPropertyTypeChanges(this.app);
  if (restartRequired) new Notice(t('settings', 'keyMappingsTypeSyncRecovery'));
  if (report || conflicts || failed) new Notice(t('settings', 'keyMappingsTypeSyncResult', { updated: String(updated), unchanged: String(unchanged), conflicts: String(conflicts), failed: String(failed) }));
 }

	private renderCustomKeyAddButton(host: HTMLElement): void {
		const addRowEl = host.createDiv('operon-settings-add-row operon-key-mapping-add-row');
		const addBtn = createSettingsAddButton(addRowEl, t('settings', 'keyMappingsAddCustomField'));
		addBtn.addEventListener('click', () => {
			scopeSettingsModal(new CustomKeyMappingModal({
				app: this.app,
				keyMappings: this.settings.keyMappings,
				onSave: async mapping => {
     await this.storage.saveCustomKeyMapping(mapping, {
      onCommittedWarning: message => { new Notice(message); },
      prepare: (current, writeSource) => prepareCustomKeyTypeReuse(this.app, current, mapping, () => this.settings, {
       writeSource,
       confirm: (changes, previousTypes, nextType) => new Promise(resolve => {
        scopeSettingsModal(new ConfirmActionModal(this.app, {
         title: 'Change custom property type',
         message: `${mapping.visiblePropertyName}: ${previousTypes.join(', ')} → ${nextType}. Empty values in ${changes.length} file(s) will become blank. Property names, order, and other values will be preserved.`,
         confirmText: 'Change type', initialFocus: 'cancel',
         detailsTable: changes.map(change => ({ label: change.path, before: 'Empty value', after: 'Blank property' })),
        }, resolve), true).open();
       }),
      }),
      surfaces: (settings, added) => {
       if (added.type === 'checkbox') return;
       this.setCustomSurfaceMappingVisible(added, 'editor', added.showInEditor !== false, settings);
       this.setCustomSurfaceMappingVisible(added, 'creator', added.showInCreator !== false, settings);
       this.setCustomSurfaceMappingVisible(added, 'chips', added.showInChips === true, settings);
      },
     });
     this.notifySettingsChanged();
     await this.syncCustomKeyPropertyTypes([mapping], false);
     this.updateNativeSettingsDefinitions();
    },
			}), true).open();
		});
	}

	private async confirmDeleteCustomKeyMapping(
		mapping: KeyMapping,
		usage: CustomFieldUsageSummary | undefined,
	): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'keyMappingsDeleteCustomFieldTitle', { name: mapping.canonicalKey }),
				message: t('settings', 'keyMappingsDeleteCustomFieldMessage'),
				confirmText: t('settings', 'keyMappingsDeleteCustomFieldConfirm'),
				cancelText: t('buttons', 'cancel'),
				danger: true,
				detailsTable: [
					{ label: t('settings', 'keyMappingsCustomFieldCanonicalLabel'), before: mapping.canonicalKey, after: '' },
					{ label: t('settings', 'keyMappingsPropertyLabel'), before: mapping.visiblePropertyName, after: '' },
					...this.buildCustomFieldUsageDetailRows(usage),
				],
			}, resolve), true).open();
		});
	}

	private formatCustomFieldUsageSummary(usage: CustomFieldUsageSummary | undefined): string {
		const tasks = usage?.taskValueCount === null || usage === undefined
			? t('settings', 'keyMappingsUsageTasksUnavailable')
			: t('settings', 'keyMappingsUsageTasks', { count: String(usage.taskValueCount) });
		const filters = this.formatCustomFieldUsageNames(
			usage?.filterNames ?? [],
			'keyMappingsUsageFilters',
			'keyMappingsUsageFiltersNone',
		);
		const kanban = this.formatCustomFieldUsageNames(
			usage?.kanbanPresetNames ?? [],
			'keyMappingsUsageKanban',
			'keyMappingsUsageKanbanNone',
		);
		return `${t('settings', 'keyMappingsUsageLabel')}: ${tasks} · ${filters} · ${kanban}`;
	}

	private buildCustomFieldUsageDetailRows(usage: CustomFieldUsageSummary | undefined): Array<{ label: string; before: string; after: string }> {
		const taskUsage = usage?.taskValueCount === null || usage === undefined
			? t('settings', 'keyMappingsUsageTasksUnavailable')
			: t('settings', 'keyMappingsUsageTasks', { count: String(usage.taskValueCount) });
		return [
			{ label: t('settings', 'keyMappingsUsageTasksLabel'), before: taskUsage, after: '' },
			{
				label: t('settings', 'keyMappingsUsageFiltersLabel'),
				before: usage?.filterNames.length ? usage.filterNames.join(', ') : t('settings', 'keyMappingsUsageNone'),
				after: '',
			},
			{
				label: t('settings', 'keyMappingsUsageKanbanLabel'),
				before: usage?.kanbanPresetNames.length ? usage.kanbanPresetNames.join(', ') : t('settings', 'keyMappingsUsageNone'),
				after: '',
			},
			{
				label: t('settings', 'keyMappingsUsageSurfacesLabel'),
				before: this.formatCustomFieldSurfaceNames(usage),
				after: '',
			},
		];
	}

	private formatCustomFieldUsageNames(
		names: string[],
		populatedKey: string,
		emptyKey: string,
	): string {
		if (names.length === 0) return t('settings', emptyKey);
		return t('settings', populatedKey, {
			count: String(names.length),
			names: names.join(', '),
		});
	}

	private formatCustomFieldSurfaceNames(usage: CustomFieldUsageSummary | undefined): string {
		const surfaceNames = (usage?.activeSurfaceKeys ?? []).map(key => {
			if (key === 'editor') return t('settings', 'keyMappingsUsageSurfaceEditor');
			if (key === 'creator') return t('settings', 'keyMappingsUsageSurfaceCreator');
			if (key === 'kanbanSwimlane') return t('settings', 'keyMappingsUsageSurfaceKanbanSwimlane');
			return t('settings', 'keyMappingsUsageSurfaceChips');
		});
		return surfaceNames.length ? surfaceNames.join(', ') : t('settings', 'keyMappingsUsageNone');
	}

	private async moveCustomKeyMapping(canonicalKey: string, direction: -1 | 1, refresh?: () => void): Promise<void> {
		this.settings.keyMappings = moveCustomKeyMappingOrder(this.settings.keyMappings, canonicalKey, direction);
		await this.saveSettings();
		refresh?.();
	}

	private async confirmDeletePipeline(pipelineName: string): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'deletePipelineTitle', { name: pipelineName }),
				message: t('settings', 'deletePipelineMessage'),
				confirmText: t('settings', 'deletePipeline'),
				cancelText: t('buttons', 'cancel'),
			}, resolve), true).open();
		});
	}

	private async confirmDeleteStatus(statusLabel: string, pipelineName: string): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'deleteStatusTitle', { name: statusLabel }),
				message: t('settings', 'deleteStatusMessage', { pipeline: pipelineName }),
				confirmText: t('settings', 'deleteStatus'),
				cancelText: t('buttons', 'cancel'),
			}, resolve), true).open();
		});
	}

	private async confirmDeletePriority(priorityLabel: string): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'deletePriorityTitle', { name: priorityLabel }),
				message: t('settings', 'deletePriorityMessage'),
				confirmText: t('settings', 'deletePriority'),
				cancelText: t('buttons', 'cancel'),
			}, resolve), true).open();
		});
	}

	private async confirmDeleteCalendarPreset(presetName: string): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('calendar', 'deletePresetTitle', { name: presetName }),
				message: t('calendar', 'deleteCalendarPresetMessage'),
				confirmText: t('calendar', 'deletePresetConfirm'),
				cancelText: t('buttons', 'cancel'),
			}, resolve), true).open();
		});
	}

	private async confirmDeleteKanbanPreset(presetName: string): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'deleteKanbanPresetTitle', { name: presetName }),
				message: t('settings', 'deleteKanbanPresetMessage'),
				confirmText: t('calendar', 'deletePresetConfirm'),
				cancelText: t('buttons', 'cancel'),
			}, resolve), true).open();
		});
	}

	private async confirmDeleteExternalCalendarSource(sourceName: string): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'deleteExternalCalendarTitle', { name: sourceName }),
				message: t('settings', 'deleteExternalCalendarMessage'),
				confirmText: t('settings', 'deleteExternalCalendarConfirm'),
				cancelText: t('buttons', 'cancel'),
				danger: true,
			}, resolve), true).open();
		});
	}

	private async confirmDeleteRepeatYamlPropertyRemoval(ruleName: string): Promise<boolean> {
		return await new Promise(resolve => {
			scopeSettingsModal(new ConfirmActionModal(this.app, {
				title: t('settings', 'repeatYamlPropertyRemovalDeleteTitle', { name: ruleName }),
				message: t('settings', 'repeatYamlPropertyRemovalDeleteMessage'),
				confirmText: t('settings', 'repeatYamlPropertyRemovalRemove'),
				cancelText: t('buttons', 'cancel'),
				danger: true,
			}, resolve), true).open();
		});
	}

	private async moveCalendarPreset(index: number, direction: -1 | 1): Promise<boolean> {
		const targetIndex = index + direction;
		if (targetIndex < 0 || targetIndex >= this.settings.calendarPresets.length) return false;
		const presets = [...this.settings.calendarPresets];
		const [moved] = presets.splice(index, 1);
		if (!moved) return false;
		presets.splice(targetIndex, 0, moved);
		this.settings.calendarPresets = presets;
		await this.saveSettings();
		return true;
	}

	private async moveKanbanPreset(index: number, direction: -1 | 1): Promise<boolean> {
		const targetIndex = index + direction;
		if (targetIndex < 0 || targetIndex >= this.settings.kanbanPresets.length) return false;
		const ids = this.settings.kanbanPresets.map(preset => preset.id);
		await this.storage.reorderKanbanPresets(ids, index, targetIndex);
		this.notifySettingsChanged();
		return true;
	}

	private async moveExternalCalendarSource(index: number, direction: -1 | 1): Promise<boolean> {
		const targetIndex = index + direction;
		if (targetIndex < 0 || targetIndex >= this.settings.externalCalendars.length) return false;
		const sources = [...this.settings.externalCalendars];
		const [moved] = sources.splice(index, 1);
		if (!moved) return false;
		sources.splice(targetIndex, 0, moved);
		this.settings.externalCalendars = sources;
		await this.saveSettings();
		return true;
	}

	/**
	 * Render a single key mapping row.
	 */
	private renderKeyMappingRow(
		containerEl: HTMLElement,
		mapping: KeyMapping,
		options: {
			refresh?: () => void;
			usage?: CustomFieldUsageSummary;
			customIndex?: number;
			customCount?: number;
			onPropertySaved?: () => void;
			onDescriptionSaved?: () => void;
		} = {},
	): void {
		const canonicalKey = mapping.canonicalKey;
		const getCurrentMapping = () => this.settings.keyMappings.find(candidate => candidate.canonicalKey === canonicalKey);
		const card = containerEl.createDiv('operon-key-mapping-card');

		// ── Row 1: title (left) + Property input (right) ────────────────
		const row1 = card.createDiv('operon-key-mapping-row1');

		const typeLabel = t('settings', `keyMappingsType_${mapping.type}`);
		const resolvedType = typeLabel === `keyMappingsType_${mapping.type}` ? mapping.type : typeLabel;
		if (options.onPropertySaved) {
			const title = row1.createDiv({ text: canonicalKey, cls: 'operon-key-mapping-title' });
			title.createSpan({ text: ` [${resolvedType}]`, cls: 'operon-key-mapping-type' });
		} else {
			row1.createDiv({ text: `${canonicalKey} [${resolvedType}]`, cls: 'operon-key-mapping-title' });
		}

		const propertyWrap = row1.createDiv('operon-key-mapping-property-wrap');
		propertyWrap.createEl('label', {
			text: `${t('settings', 'keyMappingsPropertyLabel')}:`,
			cls: 'operon-key-mapping-control-label',
		});
		const propertyInput = propertyWrap.createEl('input', {
			cls: 'operon-key-mapping-input',
			attr: { type: 'text' },
		});
		setAccessibleLabelWithoutTooltip(propertyInput, t('settings', 'keyMappingsPropertyAria'));
		propertyInput.placeholder = canonicalKey;
		propertyInput.value = mapping.visiblePropertyName;
		bindKeyMappingPropertyInput({
			inputEl: propertyInput,
			canonicalKey,
			getKeyMappings: () => this.settings.keyMappings,
			setKeyMappings: keyMappings => {
				this.settings.keyMappings = keyMappings;
			},
			saveSettings: async () => {
				await this.saveSettings();
				options.onPropertySaved?.();
			},
		});

		if (canonicalKey === 'operonId') {
			propertyInput.disabled = true;
			propertyInput.classList.add('is-disabled');
		}

		if (mapping.isSystem === false) {
			const actionsWrap = row1.createDiv('operon-key-mapping-actions');
			const canMoveUp = typeof options.customIndex === 'number' && options.customIndex > 0;
			const canMoveDown = typeof options.customIndex === 'number'
				&& typeof options.customCount === 'number'
				&& options.customIndex < options.customCount - 1;
			const upButton = actionsWrap.createEl('button', {
				cls: 'operon-key-mapping-reorder-button',
				attr: { type: 'button' },
			});
			setIcon(upButton, 'arrow-up');
			upButton.disabled = !canMoveUp;
			setAccessibleLabelWithoutTooltip(upButton, t('settings', 'keyMappingsCustomMoveUpAria'));
			upButton.addEventListener('click', settingsAsyncHandler('settings custom key mapping move up failed', async () => {
				if (!canMoveUp) return;
				await this.moveCustomKeyMapping(mapping.canonicalKey, -1, options.refresh);
			}));
			const downButton = actionsWrap.createEl('button', {
				cls: 'operon-key-mapping-reorder-button',
				attr: { type: 'button' },
			});
			setIcon(downButton, 'arrow-down');
			downButton.disabled = !canMoveDown;
			setAccessibleLabelWithoutTooltip(downButton, t('settings', 'keyMappingsCustomMoveDownAria'));
			downButton.addEventListener('click', settingsAsyncHandler('settings custom key mapping move down failed', async () => {
				if (!canMoveDown) return;
				await this.moveCustomKeyMapping(mapping.canonicalKey, 1, options.refresh);
			}));

			const deleteButton = actionsWrap.createEl('button', {
				cls: 'operon-key-mapping-delete-button',
				attr: { type: 'button' },
			});
			setIcon(deleteButton, 'trash-2');
			setAccessibleLabelWithoutTooltip(deleteButton, t('settings', 'keyMappingsDeleteCustomFieldAria'));
			deleteButton.addEventListener('click', settingsAsyncHandler('settings custom key mapping delete failed', async () => {
				const confirmed = await this.confirmDeleteCustomKeyMapping(mapping, options.usage);
				if (!confirmed) return;
    await this.storage.saveCustomKeyMapping(mapping, { remove: true });
    this.notifySettingsChanged();
				options.refresh?.();
			}));
		}

		// ── Row 2: icon btn + description (left) + Hide toggle (right) ──
		const row2 = card.createDiv('operon-key-mapping-row2');

		// Icon button (picker)
		const iconButton = row2.createEl('button', {
			cls: 'operon-key-mapping-icon-trigger',
			attr: {
				type: 'button',
			},
		});
		setAccessibleLabelWithoutTooltip(iconButton, t('settings', 'keyMappingsIconAria'));

		const iconPreview = iconButton.createSpan('operon-key-mapping-icon-preview');
		bindPropertyIcon(iconPreview, () => {
			const icon = normalizeTaskIconValue(getCurrentMapping()?.icon);
			iconButton.toggleClass('has-icon', !!icon);
			return icon;
		});
		let pickerOpen = false;
		iconButton.addEventListener('click', () => {
			if (pickerOpen) return;
			pickerOpen = !!this.openPropertyIconPicker(
				iconButton, { kind: 'mapped', key: canonicalKey }, getCurrentMapping()?.visiblePropertyName || canonicalKey,
				resolveEditorWorkflowPickerIcon(canonicalKey, this.settings.keyMappings), () => { pickerOpen = false; },
			);
		});

		// System rows show field help; custom rows show usage stats beside the icon.
		row2.createDiv({
			cls: 'operon-key-mapping-description',
			text: mapping.isSystem === false
				? this.formatCustomFieldUsageSummary(options.usage)
				: getKeyMappingDescription(mapping),
		});

		// Hide toggle (right side, pushed via margin-left: auto in CSS)
		const hideWrap = row2.createDiv('operon-key-mapping-hide-wrap');
		applyOperonTooltip(hideWrap, t('settings', 'keyMappingsHideTooltip'));
		hideWrap.createEl('label', {
			text: t('settings', 'keyMappingsHideLabel'),
			cls: 'operon-key-mapping-control-label',
		});
		const hideControlHost = hideWrap.createDiv('operon-key-mapping-toggle-host');
		const hideToggle = new ToggleComponent(hideControlHost);
		hideToggle.setValue(mapping.hideInFileTaskView === true);
		hideToggle.onChange(async value => {
			const current = getCurrentMapping();
			if (!current || (current.hideInFileTaskView === true) === value) return;
			current.hideInFileTaskView = value;
			await this.saveSettings();
		});
		setAccessibleLabelWithoutTooltip(hideControlHost, t('settings', 'keyMappingsHideAria'));

		if (mapping.isSystem === false) {
			const descriptionSetting = new Setting(card)
				.setName(t('settings', 'keyMappingsCustomFieldDescriptionLabel'))
				.addTextArea(text => {
					text.inputEl.addClass('operon-key-mapping-description-input');
					text.setPlaceholder(t('settings', 'keyMappingsCustomFieldDescriptionPlaceholder'));
					text.setValue(mapping.description ?? '');
					text.onChange(settingsAsyncHandler('settings key mapping description change failed', async value => {
						const current = getCurrentMapping();
						if (!current) return;
						const trimmed = value.trim();
						if (trimmed) {
							current.description = trimmed;
						} else {
							delete current.description;
						}
						await this.saveSettings();
						options.onDescriptionSaved?.();
					}));
				});
			descriptionSetting.settingEl.addClass('operon-key-mapping-description-setting');

			const surfaceRow = card.createDiv('operon-key-mapping-surface-row');
			const checkboxUnsupported = mapping.type === 'checkbox';
			const surfaceControls: Array<{
				key: 'showInEditor' | 'showInCreator' | 'showInChips' | 'showInKanbanSwimlane';
				label: string;
				tooltip: string;
				value: boolean;
			}> = [
				{
					key: 'showInEditor',
					label: t('settings', 'keyMappingsShowInEditorLabel'),
					tooltip: t('settings', 'keyMappingsShowInEditorTooltip'),
					value: this.isCustomSurfaceMappingVisible(mapping, 'editor'),
				},
				{
					key: 'showInCreator',
					label: t('settings', 'keyMappingsShowInCreatorLabel'),
					tooltip: t('settings', 'keyMappingsShowInCreatorTooltip'),
					value: this.isCustomSurfaceMappingVisible(mapping, 'creator'),
				},
				{
					key: 'showInChips',
					label: t('settings', 'keyMappingsShowInChipsLabel'),
					tooltip: t('settings', 'keyMappingsShowInChipsTooltip'),
					value: this.isCustomSurfaceMappingVisible(mapping, 'chips'),
				},
				{
					key: 'showInKanbanSwimlane',
					label: t('settings', 'keyMappingsShowInKanbanSwimlaneLabel'),
					tooltip: t('settings', 'keyMappingsShowInKanbanSwimlaneTooltip'),
					value: this.isCustomSurfaceMappingVisible(mapping, 'kanbanSwimlane'),
				},
			];
			for (const control of surfaceControls) {
				const wrap = surfaceRow.createDiv('operon-key-mapping-surface-toggle');
				applyOperonTooltip(wrap, checkboxUnsupported ? t('settings', 'keyMappingsSurfaceCheckboxUnsupported') : control.tooltip);
				wrap.createEl('label', {
					text: control.label,
					cls: 'operon-key-mapping-control-label',
				});
				const host = wrap.createDiv('operon-key-mapping-toggle-host');
				const toggle = new ToggleComponent(host);
				toggle.setValue(control.value);
				toggle.setDisabled(checkboxUnsupported);
				toggle.onChange(async value => {
					const current = getCurrentMapping();
					if (!current) return;
					if (control.key === 'showInEditor') {
						this.setCustomSurfaceMappingVisible(current, 'editor', value);
					} else if (control.key === 'showInCreator') {
						this.setCustomSurfaceMappingVisible(current, 'creator', value);
					} else if (control.key === 'showInChips') {
						this.setCustomSurfaceMappingVisible(current, 'chips', value);
					} else {
						this.setCustomSurfaceMappingVisible(current, 'kanbanSwimlane', value);
					}
					await this.saveSettings();
				});
				setAccessibleLabelWithoutTooltip(host, control.label);
			}
		}
	}

	/**
	 * Filters tab — list of user-defined filter sets.
	 */
	private buildNativeSettingsDocsAction(title: string, target: string) {
		return {
			action: {
				label: t('settings', 'openDocumentationFor', { name: title }),
				docsTarget: target,
				onClick: () => {
					runSettingsAsync('settings docs link open failed', () => openOperonDocsTarget(
						this.app,
						target,
						this.settings.operonDocsFolder,
					));
				},
			},
		};
	}

	private buildDeclarativeSettingsDocsButton(
		title: string,
		target: string,
		className?: string,
	): (component: ExtraButtonComponent) => void {
		const { action } = this.buildNativeSettingsDocsAction(title, target);
		return component => {
			component
				.setIcon('circle-question-mark')
				.onClick(action.onClick);
			component.extraSettingsEl.addClass('operon-native-settings-declarative-docs-action');
			if (className) component.extraSettingsEl.addClass(className);
			if (className) component.extraSettingsEl.closest('.setting-item')?.classList.add(`${className}-row`);
			component.extraSettingsEl.setAttribute('aria-label', action.label);
			attachNativeSettingsDocsTooltip(component.extraSettingsEl, action);
		};
	}

	private renderFilterSetting(containerEl: HTMLElement, key: string): void {
		containerEl.addClass('operon-filter-settings-control');
		if (key === 'filterShowSubtasks') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'filterShowSubtasks'), t('settings', 'filterShowSubtasksDesc'), 'filterShowSubtasks', {
				errorContext: 'settings filter show subtasks change failed',
				onAfterChange: () => this.refreshDomState(),
			});
		} else if (key === 'filterSubtaskAutoExpandLimit') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'filterSubtaskAutoExpandLimit'), t('settings', 'filterSubtaskAutoExpandLimitDesc'), 'filterSubtaskAutoExpandLimit', {
				value: String(this.settings.filterSubtaskAutoExpandLimit),
				dropdownOptions: DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS.map(limit => ({
					value: String(limit),
					label: getDynamicFileTaskFilterSubtaskAutoExpandLabel(limit),
				})),
				normalize: value => {
					const parsed = Number.parseInt(value, 10);
					return DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS.includes(parsed as typeof DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS[number])
						? parsed as typeof DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS[number]
						: DEFAULT_SETTINGS.filterSubtaskAutoExpandLimit;
				},
				errorContext: 'settings filter subtask auto-expand limit change failed',
			});
		} else if (key === 'filterShowOnlyOpenSubtasks') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'filterShowOnlyOpenSubtasks'), t('settings', 'filterShowOnlyOpenSubtasksDesc'), 'filterShowOnlyOpenSubtasks', {
				errorContext: 'settings filter open subtasks change failed',
			});
		} else if (key === 'dynamicFileTaskFilterEnabled') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'dynamicFileTaskFilterEnabled'), t('settings', 'dynamicFileTaskFilterEnabledDesc'), 'dynamicFileTaskFilterEnabled', {
				errorContext: 'settings dynamic file task filter enabled change failed',
				onAfterChange: () => this.refreshDomState(),
			});
		} else if (key === 'dynamicFileTaskFilterPlacement') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'dynamicFileTaskFilterPlacement'), t('settings', 'dynamicFileTaskFilterPlacementDesc'), 'dynamicFileTaskFilterPlacement', {
				value: this.settings.dynamicFileTaskFilterPlacement,
				dropdownOptions: [
					{ value: 'body-top', label: t('settings', 'dynamicFileTaskFilterPlacementBodyTop') },
					{ value: 'body-bottom', label: t('settings', 'dynamicFileTaskFilterPlacementBodyBottom') },
				],
				normalize: value => value,
				errorContext: 'settings dynamic file task filter placement change failed',
			});
		} else if (key === 'dynamicFileTaskFilterSubtaskAutoExpandLimit') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'dynamicFileTaskFilterSubtaskAutoExpandLimit'), t('settings', 'dynamicFileTaskFilterSubtaskAutoExpandLimitDesc'), 'dynamicFileTaskFilterSubtaskAutoExpandLimit', {
				value: String(this.settings.dynamicFileTaskFilterSubtaskAutoExpandLimit),
				dropdownOptions: DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS.map(limit => ({
					value: String(limit),
					label: getDynamicFileTaskFilterSubtaskAutoExpandLabel(limit),
				})),
				normalize: value => {
					const parsed = Number.parseInt(value, 10);
					return DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS.includes(parsed as typeof DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS[number])
						? parsed as typeof DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS[number]
						: DEFAULT_SETTINGS.dynamicFileTaskFilterSubtaskAutoExpandLimit;
				},
				errorContext: 'settings dynamic file task filter subtask auto-expand limit change failed',
			});
		} else if (key === 'dynamicFileTaskFilterShowOnlyOpenSubtasks') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'dynamicFileTaskFilterShowOnlyOpenSubtasks'), t('settings', 'dynamicFileTaskFilterShowOnlyOpenSubtasksDesc'), 'dynamicFileTaskFilterShowOnlyOpenSubtasks', {
				errorContext: 'settings dynamic file task filter open subtasks change failed',
			});
		} else if (key === 'dynamicSubtasksFilterSubtaskAutoExpandLimit') {
			this.renderBoundDropdownSetting(containerEl, t('settings', 'dynamicSubtasksFilterSubtaskAutoExpandLimit'), t('settings', 'dynamicSubtasksFilterSubtaskAutoExpandLimitDesc'), 'dynamicSubtasksFilterSubtaskAutoExpandLimit', {
				value: String(this.settings.dynamicSubtasksFilterSubtaskAutoExpandLimit),
				dropdownOptions: DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS.map(limit => ({
					value: String(limit),
					label: getDynamicFileTaskFilterSubtaskAutoExpandLabel(limit),
				})),
				normalize: value => {
					const parsed = Number.parseInt(value, 10);
					return DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS.includes(parsed as typeof DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS[number])
						? parsed as typeof DYNAMIC_FILE_TASK_FILTER_SUBTASK_AUTO_EXPAND_LIMIT_OPTIONS[number]
						: DEFAULT_SETTINGS.dynamicSubtasksFilterSubtaskAutoExpandLimit;
				},
				errorContext: 'settings dynamic subtasks filter subtask auto-expand limit change failed',
			});
		} else if (key === 'dynamicSubtasksFilterShowOnlyOpenSubtasks') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'dynamicSubtasksFilterShowOnlyOpenSubtasks'), t('settings', 'dynamicSubtasksFilterShowOnlyOpenSubtasksDesc'), 'dynamicSubtasksFilterShowOnlyOpenSubtasks', {
				errorContext: 'settings dynamic subtasks filter open subtasks change failed',
			});
		}
	}

	private renderSavedFiltersSection(containerEl: HTMLElement): void {
		const userFiltersSection = containerEl.createDiv('operon-saved-filters-settings-list');
		userFiltersSection.addClass('operon-settings-add-list-section');
		userFiltersSection.addClass('operon-settings-card-list-section');
		const userFiltersDescEl = userFiltersSection.createEl('p', {
			text: t('filterSets', 'userFiltersDesc'),
			cls: 'operon-settings-muted-block',
		});
		userFiltersDescEl.dataset.operonSettingsSearchId = 'views.filters';

		const listEl = userFiltersSection.createDiv('operon-filter-set-list');
		const renderList = () => {
			const visibleFilterSets = getNormalFilterSets(this.settings.filterSets);
			listEl.empty();
			if (visibleFilterSets.length === 0) {
				listEl.createEl('p', {
					text: t('filterSets', 'empty'),
					cls: 'setting-item-description operon-filter-empty-note',
				});
			}
			for (let i = 0; i < visibleFilterSets.length; i++) {
				this.renderFilterSetCard(listEl, visibleFilterSets[i], i, renderList);
			}
		};
		renderList();

		const addRowEl = userFiltersSection.createDiv('operon-settings-add-row');
		const addBtn = createSettingsAddButton(addRowEl, t('filterSets', 'addFilter').replace(/^\+\s*/, ''));

		addBtn.addEventListener('click', () => {
			this.openCreateFilterSetModal(renderList);
		});
	}
	private createNewFilterSet(): FilterSet {
		return {
			id: generateFilterSetId(),
			name: '',
			icon: 'filter',
			rootGroup: {
				id: 'fg_' + Math.random().toString(36).slice(2, 10),
				logic: 'all',
				children: [],
			},
			sorts: [],
			subgroupBy: undefined,
			subgroupOrder: undefined,
			matchLogic: 'all',
			conditions: [],
		};
	}

	private openCreateFilterSetModal(refresh: () => void): void {
		scopeSettingsModal(new FilterSetModal(this.app, this.createNewFilterSet(), this.settings.keyMappings, settingsAsyncHandler('settings filter create failed', async (saved) => {
			await this.upsertFilterSet(saved);
			await this.saveSettings();
			refresh();
		}), this.makeEvalDeps() ?? undefined, {
			pickerPresentation: 'modal',
			getSettings: () => this.settings,
			onToggleFavorite: filterSetId => this.toggleSavedPresetFavorite(
				'filter',
				filterSetId,
				getNormalFilterSets(this.settings.filterSets).some(entry => entry.id === filterSetId),
			),
		}), true).open();
	}

	private renderDynamicFileTaskFilterSection(containerEl: HTMLElement, refresh: () => void): void {
		const section = containerEl.createDiv('operon-filter-template-settings-list operon-settings-card-list-section operon-dynamic-file-task-filter-settings-section');
		const filterSet = normalizeDynamicFileTaskFilterSet(
			this.settings.filterSets.find(entry => isDynamicFileTaskFilterSet(entry)) ?? null,
		);
		const card = createSettingsListCard({
			containerEl: section.createDiv('operon-filter-set-list'),
			icon: filterSet.icon || 'filter',
			title: filterSet.name,
			className: 'operon-filter-set-card operon-dynamic-file-task-filter-card',
		});
		createSettingsListCardChip({
			containerEl: card.metaEl,
			icon: 'lock-keyhole',
			label: t('filterSets', 'dynamicFileTaskFilterLockedConditionChip'),
			className: 'operon-filter-card-used-chip',
		});
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('filterSets', 'editFilterNamed', { name: filterSet.name }),
			ariaLabel: t('filterSets', 'editFilterNamed', { name: filterSet.name }),
			tooltip: t('filterSets', 'editFilterNamed', { name: filterSet.name }),
			text: t('filterSets', 'edit'),
			wide: true,
			onClick: () => {
				const clone = normalizeDynamicFileTaskFilterSet(filterSet);
				scopeSettingsModal(new FilterSetModal(this.app, clone, this.settings.keyMappings, settingsAsyncHandler('settings dynamic file task filter edit failed', async (saved) => {
					await this.upsertFilterSet(normalizeDynamicFileTaskFilterSet(saved));
					await this.saveSettings();
					refresh();
				}), undefined, {
					pickerPresentation: 'modal',
					title: t('filterSets', 'dynamicFileTaskFilterTitle'),
					lockConditions: 'dynamicFileTask',
					hideUsageInfo: true,
					showCountBadge: false,
					getSettings: () => this.settings,
					getFilePropertyDiscoveryTasks: () => this.indexer?.getAllTasks() ?? [],
					getFilePropertySnapshot: tasks => this.getFilterFilePropertySnapshot(tasks),
				}), true).open();
			},
		});
	}

	private renderDynamicSubtasksFilterSection(containerEl: HTMLElement, refresh: () => void): void {
		const section = containerEl.createDiv('operon-filter-template-settings-list operon-settings-card-list-section operon-dynamic-file-task-filter-settings-section operon-dynamic-subtasks-filter-settings-section');
		const filterSet = normalizeDynamicSubtasksFilterSet(
			this.settings.filterSets.find(entry => isDynamicSubtasksFilterSet(entry)) ?? null,
		);
		const card = createSettingsListCard({
			containerEl: section.createDiv('operon-filter-set-list'),
			icon: filterSet.icon || 'filter',
			title: filterSet.name,
			className: 'operon-filter-set-card operon-dynamic-file-task-filter-card',
		});
		createSettingsListCardChip({
			containerEl: card.metaEl,
			icon: 'lock-keyhole',
			label: t('filterSets', 'dynamicFileTaskFilterLockedConditionChip'),
			className: 'operon-filter-card-used-chip',
		});
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('filterSets', 'editFilterNamed', { name: filterSet.name }),
			ariaLabel: t('filterSets', 'editFilterNamed', { name: filterSet.name }),
			tooltip: t('filterSets', 'editFilterNamed', { name: filterSet.name }),
			text: t('filterSets', 'edit'),
			wide: true,
			onClick: () => {
				const clone = normalizeDynamicSubtasksFilterSet(filterSet);
				scopeSettingsModal(new FilterSetModal(this.app, clone, this.settings.keyMappings, settingsAsyncHandler('settings dynamic subtasks filter edit failed', async (saved) => {
					await this.upsertFilterSet(normalizeDynamicSubtasksFilterSet(saved));
					await this.saveSettings();
					refresh();
				}), undefined, {
					pickerPresentation: 'modal',
					title: t('filterSets', 'dynamicSubtasksFilterTitle'),
					lockConditions: 'dynamicSubtasks',
					hideUsageInfo: true,
					showCountBadge: false,
					getSettings: () => this.settings,
					getFilePropertyDiscoveryTasks: () => this.indexer?.getAllTasks() ?? [],
					getFilePropertySnapshot: tasks => this.getFilterFilePropertySnapshot(tasks),
				}), true).open();
			},
		});
	}

	private countFilterConditions(filterSet: FilterSet): number {
		const countNodes = (nodes: typeof filterSet.rootGroup.children): number => {
			let count = 0;
			for (const node of nodes) {
				if ('children' in node) {
					count += countNodes(node.children);
				} else {
					count += 1;
				}
			}
			return count;
		};
		return filterSet.rootGroup?.children ? countNodes(filterSet.rootGroup.children) : filterSet.conditions.length;
	}

	private syncFilterSetsFromStore(): void {
		this.settings.filterSets = this.storage.filters.getAll();
	}

	private async upsertFilterSet(filterSet: FilterSet): Promise<void> {
		await this.storage.filters.upsert(filterSet);
		this.syncFilterSetsFromStore();
	}

	private async deleteFilterSet(filterId: string): Promise<void> {
		if (isSpecialDynamicFilterSetId(filterId)) return;
		await this.storage.deleteFilterSetWithFavoriteCleanup(filterId);
		this.syncFilterSetsFromStore();
	}

	private async moveFilterSet(filterId: string, direction: 'up' | 'down'): Promise<void> {
		if (isSpecialDynamicFilterSetId(filterId)) return;
		const ids = getNormalFilterSets(this.settings.filterSets).map(f => f.id);
		const idx = ids.indexOf(filterId);
		if (idx === -1) return;
		const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
		if (swapIdx < 0 || swapIdx >= ids.length) return;
		[ids[idx], ids[swapIdx]] = [ids[swapIdx], ids[idx]];
		await this.storage.filters.replaceOrder(ids);
		this.syncFilterSetsFromStore();
	}

	private async copyFilterSet(filterSet: FilterSet): Promise<void> {
		if (isSpecialDynamicFilterSet(filterSet)) return;
		const copy = cloneFilterSet(filterSet);
		copy.id = generateFilterSetId();
		copy.name = `${filterSet.name} Copy`;
		// Insert copy directly after the original
		const ids = getNormalFilterSets(this.settings.filterSets).map(f => f.id);
		const idx = ids.indexOf(filterSet.id);
		await this.upsertFilterSet(copy);
		const nextIds = this.settings.filterSets.map(f => f.id);
		const copyIdx = nextIds.indexOf(copy.id);
		if (idx !== -1 && copyIdx !== -1 && copyIdx !== idx + 1) {
			nextIds.splice(copyIdx, 1);
			nextIds.splice(idx + 1, 0, copy.id);
			await this.storage.filters.replaceOrder(nextIds);
			this.syncFilterSetsFromStore();
		}
	}

	private async duplicateFilterSet(filterSet: FilterSet, refresh: () => void): Promise<void> {
		await this.copyFilterSet(filterSet);
		await this.saveSettings();
		refresh();
	}

	private async copyFilterSetEmbedCode(filterSet: FilterSet): Promise<void> {
		const code = '```operon\nfilterId: "' + filterSet.id + '"\n```';
		await navigator.clipboard.writeText(code);
		new Notice(t('filterSets', 'embedCodeCopied'));
	}

	private confirmDeleteFilterSet(filterSet: FilterSet, refresh: () => void, onDeleted?: () => void): void {
		const modal = scopeSettingsModal(new ConfirmActionModal(
			this.app,
			{
				title: t('filterSets', 'deleteFilterTitle'),
				message: t('filterSets', 'deleteFilterMessage').replace('{{name}}', filterSet.name),
				confirmText: t('filterSets', 'deleteFilterConfirm'),
				cancelText: t('filterSets', 'deleteFilterCancel'),
				danger: true,
			},
			settingsAsyncHandler('settings filter delete failed', async (confirmed) => {
				if (!confirmed) return;
				await this.deleteFilterSet(filterSet.id);
				refresh();
				onDeleted?.();
			}),
		), true);
		modal.open();
	}

	private openEditFilterSetModal(filterSet: FilterSet, refresh: () => void): void {
		const clone = cloneFilterSet(filterSet);
		scopeSettingsModal(new FilterSetModal(this.app, clone, this.settings.keyMappings, settingsAsyncHandler('settings filter edit failed', async (saved) => {
			await this.upsertFilterSet(saved);
			await this.saveSettings();
			refresh();
		}), this.makeEvalDeps() ?? undefined, {
			pickerPresentation: 'modal',
			getSettings: () => this.settings,
			onToggleFavorite: filterSetId => this.toggleSavedPresetFavorite(
				'filter',
				filterSetId,
				getNormalFilterSets(this.settings.filterSets).some(entry => entry.id === filterSetId),
			),
		}), true).open();
	}

	private getFilterLogicLabel(filterSet: FilterSet): string {
		return (filterSet.rootGroup?.logic ?? filterSet.matchLogic ?? 'all').toUpperCase();
	}

	/**
	 * Render a single filter set card row.
	 */
	private renderFilterSetCard(
		listEl: HTMLElement,
		filterSet: FilterSet,
		index: number,
		refresh: () => void,
	): void {
		const filterName = filterSet.name.trim() || filterSet.id;
		const card = createSettingsListCard({
			containerEl: listEl,
			icon: filterSet.icon || 'filter',
			title: filterSet.name,
			className: 'operon-filter-set-card',
		});

		// "Used by" chips — calendar and kanban presets that reference this filter
		const calendarPresets = this.settings.calendarPresets.filter(p => p.filterSetId === filterSet.id);
		const kanbanPresets = this.settings.kanbanPresets.filter(p => p.filterSetId === filterSet.id);
		for (const preset of calendarPresets) {
			createSettingsListCardChip({
				containerEl: card.metaEl,
				icon: 'calendar',
				label: preset.name.trim() || preset.id,
				className: 'operon-filter-card-used-chip',
			});
		}
		for (const preset of kanbanPresets) {
			createSettingsListCardChip({
				containerEl: card.metaEl,
				icon: 'square-kanban',
				label: preset.name.trim() || preset.id,
				className: 'operon-filter-card-used-chip',
			});
		}

		// Up / Down reorder buttons
		const total = getNormalFilterSets(this.settings.filterSets).length;
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'moveUp'),
			ariaLabel: `${t('settings', 'moveUp')}: ${filterName}`,
			icon: 'arrow-up',
			disabled: index === 0,
			errorContext: 'settings filter move up failed',
			onClick: async () => {
				await this.moveFilterSet(filterSet.id, 'up');
				await this.saveSettings();
				refresh();
			},
		});

		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('settings', 'moveDown'),
			ariaLabel: `${t('settings', 'moveDown')}: ${filterName}`,
			icon: 'arrow-down',
			disabled: index === total - 1,
			errorContext: 'settings filter move down failed',
			onClick: async () => {
				await this.moveFilterSet(filterSet.id, 'down');
				await this.saveSettings();
				refresh();
			},
		});

		// Edit button
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('filterSets', 'editFilterNamed', { name: filterSet.name }),
			ariaLabel: t('filterSets', 'editFilterNamed', { name: filterName }),
			tooltip: t('filterSets', 'editFilterNamed', { name: filterName }),
			text: t('filterSets', 'edit'),
			wide: true,
			onClick: () => {
				this.openEditFilterSetModal(filterSet, refresh);
			},
		});

		// Copy button
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('filterSets', 'duplicateFilter'),
			ariaLabel: `${t('filterSets', 'duplicateFilter')}: ${filterName}`,
			icon: 'copy',
			errorContext: 'settings filter copy failed',
			onClick: async () => {
				await this.duplicateFilterSet(filterSet, refresh);
			},
		});

		// Open in sidebar button
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('filterSets', 'openInSidebar'),
			ariaLabel: `${t('filterSets', 'openInSidebar')}: ${filterName}`,
			icon: 'panel-right-open',
			errorContext: 'settings filter open in sidebar failed',
			onClick: async () => {
				await this.openFilterInSidebar(filterSet.id);
			},
		});

		// Embed button — copy embed code to clipboard
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('filterSets', 'copyEmbedCode'),
			ariaLabel: `${t('filterSets', 'copyEmbedCode')}: ${filterName}`,
			text: '</>',
			monospace: true,
			errorContext: 'settings filter embed copy failed',
			onClick: async () => {
				await this.copyFilterSetEmbedCode(filterSet);
			},
		});

		const isFavorite = isPresetFavorite(this.settings.presetFavorites, 'filter', filterSet.id);
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: getPresetFavoriteActionLabel(isFavorite),
			ariaLabel: `${getPresetFavoriteActionLabel(isFavorite)}: ${filterName}`,
			icon: 'star',
			className: 'operon-preset-favorite-button',
			active: isFavorite,
			errorContext: 'settings filter favorite failed',
			onClick: async () => {
				await this.toggleSavedPresetFavorite('filter', filterSet.id, getNormalFilterSets(this.settings.filterSets).some(entry => entry.id === filterSet.id));
				refresh();
			},
		});

		// Delete button
		createSettingsListCardActionButton({
			containerEl: card.actionsEl,
			label: t('filterSets', 'deleteFilterConfirm'),
			ariaLabel: `${t('filterSets', 'deleteFilterConfirm')}: ${filterName}`,
			tooltip: `${t('filterSets', 'deleteFilterConfirm')}: ${filterName}`,
			icon: 'trash-2',
			danger: true,
			onClick: () => {
				this.confirmDeleteFilterSet(filterSet, refresh);
			},
		});
	}

	private renderBoundToggleSetting(
		containerEl: HTMLElement,
		name: string,
		desc: string,
		key: BooleanSettingKey,
		options: {
			errorContext?: string;
			disabled?: boolean;
			configure?: (toggle: ToggleComponent) => void;
			onBeforeSave?: (value: boolean) => void | Promise<void>;
			onAfterChange?: (value: boolean) => void | Promise<void>;
			rollbackOnSaveError?: boolean;
		} = {},
	): Setting {
		const applyChange = async (value: boolean): Promise<void> => {
			const previousValue = this.settings[key];
			this.settings[key] = value;
			try {
				await options.onBeforeSave?.(value);
				await this.saveSettings();
			} catch (error) {
				if (options.rollbackOnSaveError) {
					this.settings[key] = previousValue;
					this.redisplayPreservingScroll();
				}
				throw error;
			}
			await options.onAfterChange?.(value);
		};
		return this.markSettingsSearchTarget(renderToggleSetting({
			containerEl,
			name,
			desc,
			value: this.settings[key] === true,
			disabled: options.disabled,
			configure: options.configure,
			onChange: options.errorContext
				? settingsAsyncHandler(options.errorContext, applyChange)
				: applyChange,
		}), key);
	}

	private async runParentTaskDateRangeReconciliation(): Promise<void> {
		const result = await this.reconcileParentTaskDateRanges();
		if (result.failedParentCount > 0) {
			new Notice(t('settings', 'autoExpandParentTaskDateRangePartialNotice', {
				updated: String(result.updatedParentCount),
				failed: String(result.failedParentCount),
			}));
			return;
		}
		new Notice(t('settings', 'autoExpandParentTaskDateRangeSuccessNotice', {
			updated: String(result.updatedParentCount),
		}));
	}

	private renderBoundDropdownSetting<TKey extends keyof OperonSettings, TValue extends string>(
		containerEl: HTMLElement,
		name: string,
		desc: string,
		key: TKey,
		options: {
			value: TValue;
			dropdownOptions: DropdownSettingOption<TValue>[];
			normalize?: (value: TValue) => OperonSettings[TKey];
			errorContext?: string;
			disabled?: boolean;
			configure?: (dropdown: DropdownComponent) => void;
			onBeforeSave?: (value: OperonSettings[TKey]) => void | Promise<void>;
			onAfterChange?: (value: OperonSettings[TKey]) => void | Promise<void>;
			assignAfterBeforeSave?: boolean;
			rollbackOnError?: boolean;
		},
	): Setting {
		const applyChange = async (value: TValue): Promise<void> => {
			const nextValue = options.normalize
				? options.normalize(value)
				: value as unknown as OperonSettings[TKey];
			const previousValue = this.settings[key];
			try {
				if (!options.assignAfterBeforeSave) this.settings[key] = nextValue;
				await options.onBeforeSave?.(nextValue);
				if (options.assignAfterBeforeSave) this.settings[key] = nextValue;
				await this.saveSettings();
				await options.onAfterChange?.(nextValue);
			} catch (error) {
				if (options.rollbackOnError) {
					this.settings[key] = previousValue;
					this.redisplayPreservingScroll();
				}
				throw error;
			}
		};
		return this.markSettingsSearchTarget(renderDropdownSetting({
			containerEl,
			name,
			desc,
			value: options.value,
			options: options.dropdownOptions,
			disabled: options.disabled,
			configure: options.configure,
			onChange: options.errorContext
				? settingsAsyncHandler(options.errorContext, applyChange)
				: applyChange,
		}), String(key));
	}

	private renderBoundTextSetting(
		containerEl: HTMLElement,
		name: string,
		desc: string,
		key: TextSettingKey,
		options: {
			placeholder?: string;
			settingClass?: string;
			controlClass?: string;
			trim?: boolean;
			normalize?: (value: string) => string;
			errorContext?: string;
			configure?: (text: TextComponent) => void;
			disabled?: boolean;
			onBeforeSave?: (value: string) => void | Promise<void>;
			onAfterChange?: (value: string) => void | Promise<void>;
		} = {},
	): Setting {
		const applyChange = async (value: string): Promise<void> => {
			const rawValue = options.trim === false ? value : value.trim();
			const nextValue = options.normalize ? options.normalize(rawValue) : rawValue;
			if (key === 'locationPickerMapDefaultCenter') {
				await this.storage.saveLocationPickerDefault({ kind: 'center', value: nextValue });
				this.notifySettingsChanged();
			} else {
				this.settings[key] = nextValue;
				await options.onBeforeSave?.(nextValue);
				await this.saveSettings();
			}
			await options.onAfterChange?.(nextValue);
		};
		return this.markSettingsSearchTarget(renderTextSetting({
			containerEl,
			name,
			desc,
			value: String(this.settings[key] ?? ''),
			placeholder: options.placeholder,
			settingClass: options.settingClass,
			controlClass: options.controlClass,
			disabled: options.disabled,
			configure: options.configure,
			onChange: options.errorContext
				? settingsAsyncHandler(options.errorContext, applyChange)
				: applyChange,
		}), key);
	}

	private renderBoundClampedNumericSetting(
		containerEl: HTMLElement,
		name: string,
		desc: string,
		key: NumberSettingKey,
		options: {
			min: number;
			max: number;
			fallback: number;
			step?: string;
			setting?: Setting;
			onCommit?: (value: number) => Promise<void>;
			onAfterChange?: (value: number) => void | Promise<void>;
		},
	): Setting {
		const setting = options.setting ?? new Setting(containerEl).setName(name).setDesc(desc);
		setting.addText(text => {
				text.setValue(String(this.settings[key]));
				text.inputEl.type = 'number';
				text.inputEl.min = String(options.min);
				text.inputEl.max = String(options.max);
				if (options.step) text.inputEl.step = options.step;

				let lastCommittedValue = this.settings[key];
				let commitPending = false;
				const commit = async (): Promise<void> => {
					if (commitPending) return;
					const nextValue = this.parseCalendarPresetNumber(text.inputEl.value, options.fallback, options.min, options.max);
					if (text.inputEl.value !== String(nextValue)) {
						text.setValue(String(nextValue));
					}
					if (nextValue === lastCommittedValue) return;

					if (options.onCommit) {
						commitPending = true;
						text.setDisabled(true);
						try { await options.onCommit(nextValue); }
						finally { text.setValue(String(this.settings[key])); text.setDisabled(false); commitPending = false; }
					} else if (key === 'locationPickerMapDefaultZoom') {
						await this.storage.saveLocationPickerDefault({ kind: 'zoom', value: nextValue });
						this.notifySettingsChanged();
					} else {
						this.settings[key] = nextValue;
						await this.saveSettings();
					}
					lastCommittedValue = nextValue;
					await options.onAfterChange?.(nextValue);
				};

				text.inputEl.addEventListener('blur', () => {
					runSettingsAsync('settings numeric value commit failed', commit);
				});
				text.inputEl.addEventListener('keydown', event => {
					if (event.key !== 'Enter') return;
					event.preventDefault();
					runSettingsAsync('settings numeric value commit failed', async () => {
						await commit();
						text.inputEl.blur();
					});
				});
			});
		return this.markSettingsSearchTarget(setting, key);
	}

	private renderFilterTaskCardsSection(
		containerEl: HTMLElement,
		options: {
			sectionId?: TaskChipsSettingsPageId;
			singleRow?: InterfaceIconRowSelection;
			desc?: string;
			omitNativeTitle?: boolean;
		} = {},
	): void {
		const sectionEl = options.singleRow ? containerEl : this.renderTaskChipsGroupedSection(containerEl, t('settings', 'filterTaskIconsSection'), options);
		renderCompactChipSettingsSection({
			layout: 'row-list',
			singleRow: options.singleRow,
			onReorder: options.singleRow ? () => this.updateNativeSettingsDefinitions() : undefined,
			containerEl: sectionEl,
			description: t('settings', 'filterTaskIconsSectionDesc'),
			descriptionSearchTargetId: 'ui.filterTaskChips',
			toggleTitle: t('settings', 'filterTaskIconsToggleTitle'),
			iconOnlyTitle: t('settings', 'filterTaskIconsDisplayModeTitle'),
			reorderTitle: t('settings', 'filterTaskIconsReorder'),
			moveUpLabel: t('settings', 'filterTaskIconsMoveUp'),
			moveDownLabel: t('settings', 'filterTaskIconsMoveDown'),
			getItems: () => this.getRenderableSurfaceItems(this.settings.filterTaskCompactChips, 'chips'),
			setItems: items => {
				this.settings.filterTaskCompactChips = this.mergeRenderableSurfaceItems(
					this.settings.filterTaskCompactChips,
					items,
					'chips',
				);
			},
			getLabel: key => this.getInlineTaskCompactChipLabel(key),
			getIcon: key => this.getInlineTaskCompactChipIcon(key),
			getCanonicalLabel: key => isTaskInfoChipKey(key) ? '' : `{{${key}:: }}`,
			iconOnlyButtonLabel: t('settings', 'compactChipIconOnly'),
			actionTogglesTitle: t('settings', 'filterTaskActionsSection'),
			getVisibilityToggleLabel: label => t('settings', 'compactChipVisibilityToggle', { label }),
			getIconOnlyToggleLabel: label => t('settings', 'compactChipIconOnlyToggle', { label }),
			save: () => this.saveSettings(),
			getActionToggles: () => [
				{
					visible: this.settings.filterTaskShowPlayAction,
					icon: 'play',
					label: t('settings', 'inlineTaskPlayAction'),
					onToggle: async () => {
						this.settings.filterTaskShowPlayAction = !this.settings.filterTaskShowPlayAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.filterTaskShowPinAction,
					icon: 'pin',
					label: t('settings', 'inlineTaskPinAction'),
					onToggle: async () => {
						this.settings.filterTaskShowPinAction = !this.settings.filterTaskShowPinAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.filterTaskShowNoteAction,
					icon: 'notebook-pen',
					label: t('settings', 'inlineTaskNoteAction'),
					searchTargetId: 'ui.filterTaskShowNoteAction',
					onToggle: async () => {
						this.settings.filterTaskShowNoteAction = !this.settings.filterTaskShowNoteAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.filterTaskShowSubtaskAction,
					icon: 'list-plus',
					label: t('settings', 'inlineTaskSubtaskAction'),
					onToggle: async () => {
						this.settings.filterTaskShowSubtaskAction = !this.settings.filterTaskShowSubtaskAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.filterTaskShowPlainCheckboxAction,
					icon: 'layout-list',
					label: t('settings', 'filterTaskOpenCheckboxAction'),
					searchTargetId: 'ui.filterTaskShowPlainCheckboxAction',
					onToggle: async () => {
						this.settings.filterTaskShowPlainCheckboxAction = !this.settings.filterTaskShowPlainCheckboxAction;
						await this.saveSettings();
					},
				},
				{
					visible: this.settings.filterTaskShowSourceAction,
					icon: 'file-search',
					label: t('settings', 'taskSourceAction'),
					searchTargetId: 'ui.filterTaskShowSourceAction',
					onToggle: async () => {
						this.settings.filterTaskShowSourceAction = !this.settings.filterTaskShowSourceAction;
						await this.saveSettings();
					},
				},
			],
		});
	}

	private renderKanbanTaskCompactChipSettingsSection(containerEl: HTMLElement, profile: 'kanbanTask' | 'taskCard' = 'kanbanTask', singleRow?: InterfaceIconRowSelection): void {
		renderCompactChipSettingsSection({
			layout: 'row-list',
			singleRow,
			onReorder: singleRow ? () => this.updateNativeSettingsDefinitions() : undefined,
			containerEl,
			description: t('settings', profile === 'taskCard' ? 'taskCardChipsDesc' : 'kanbanTaskIconsSectionDesc'),
			descriptionSearchTargetId: `ui.${profile}Chips`,
			toggleTitle: t('settings', 'kanbanTaskIconsToggleTitle'),
			iconOnlyTitle: t('settings', 'kanbanTaskIconsDisplayModeTitle'),
			reorderTitle: t('settings', 'kanbanTaskIconsReorder'),
			moveUpLabel: t('settings', 'kanbanTaskIconsMoveUp'),
			moveDownLabel: t('settings', 'kanbanTaskIconsMoveDown'),
			getItems: () => this.getRenderableSurfaceItems(this.settings[`${profile}CompactChips`], 'chips'),
			setItems: items => {
				this.settings[`${profile}CompactChips`] = this.mergeRenderableSurfaceItems(
					this.settings[`${profile}CompactChips`],
					items,
					'chips',
				);
				},
				getLabel: key => this.getInlineTaskCompactChipLabel(key),
				getIcon: key => this.getInlineTaskCompactChipIcon(key),
				getCanonicalLabel: key => isTaskInfoChipKey(key) ? '' : `{{${key}:: }}`,
				iconOnlyButtonLabel: t('settings', 'compactChipIconOnly'),
				actionTogglesTitle: t('settings', profile === 'taskCard' ? 'taskCardActionsSection' : 'kanbanTaskActionsSection'),
				getVisibilityToggleLabel: label => t('settings', 'compactChipVisibilityToggle', { label }),
				getIconOnlyToggleLabel: label => t('settings', 'compactChipIconOnlyToggle', { label }),
				save: () => this.saveSettings(),
				getActionToggles: () => [
					{
						visible: this.settings[`${profile}ShowPlayAction`],
						icon: 'play',
						label: t('settings', 'inlineTaskPlayAction'),
						searchTargetId: `ui.${profile}ShowPlayAction`,
						onToggle: async () => {
							this.settings[`${profile}ShowPlayAction`] = !this.settings[`${profile}ShowPlayAction`];
							await this.saveSettings();
						},
					},
					{
						visible: this.settings[`${profile}ShowPinAction`],
						icon: 'pin',
						label: t('settings', 'inlineTaskPinAction'),
						searchTargetId: `ui.${profile}ShowPinAction`,
						onToggle: async () => {
							this.settings[`${profile}ShowPinAction`] = !this.settings[`${profile}ShowPinAction`];
							await this.saveSettings();
						},
					},
					{
						visible: this.settings[`${profile}ShowNoteAction`],
						icon: 'notebook-pen',
						label: t('settings', 'inlineTaskNoteAction'),
						searchTargetId: `ui.${profile}ShowNoteAction`,
						onToggle: async () => {
							this.settings[`${profile}ShowNoteAction`] = !this.settings[`${profile}ShowNoteAction`];
							await this.saveSettings();
						},
					},
					{
						visible: this.settings[`${profile}ShowSubtaskAction`],
						icon: 'list-plus',
						label: t('settings', 'inlineTaskSubtaskAction'),
						searchTargetId: `ui.${profile}ShowSubtaskAction`,
						onToggle: async () => {
							this.settings[`${profile}ShowSubtaskAction`] = !this.settings[`${profile}ShowSubtaskAction`];
							await this.saveSettings();
						},
					},
					{
						visible: this.settings[`${profile}ShowPlainCheckboxAction`],
						icon: 'layout-list',
						label: t('settings', 'kanbanTaskOpenCheckboxAction'),
						searchTargetId: `ui.${profile}ShowPlainCheckboxAction`,
						onToggle: async () => {
							this.settings[`${profile}ShowPlainCheckboxAction`] = !this.settings[`${profile}ShowPlainCheckboxAction`];
							await this.saveSettings();
						},
					},
					{
						visible: this.settings[`${profile}ShowSourceAction`],
						icon: 'file-search',
						label: t('settings', 'taskSourceAction'),
						searchTargetId: `ui.${profile}ShowSourceAction`,
						onToggle: async () => {
							this.settings[`${profile}ShowSourceAction`] = !this.settings[`${profile}ShowSourceAction`];
							await this.saveSettings();
						},
					},
				],
			});
		}

	private renderFileTaskTemplateSettings(containerEl: HTMLElement): void {
		let preview: HTMLElement | null = null;

		const renderPreviewNote = (message: string): void => {
			preview?.createDiv({
				text: message,
				cls: 'operon-file-template-preview-note',
			});
		};

		const renderPreview = () => {
			if (!preview) return;

			preview.empty();
			const folderPath = this.settings.fileTaskTemplateFolder.trim();
			if (!folderPath) {
				renderPreviewNote(t('settings', 'fileTaskTemplatePreviewNoFolder'));
				return;
			}

			const folder = this.app.vault.getAbstractFileByPath(folderPath);
			if (!(folder instanceof TFolder)) {
				renderPreviewNote(t('settings', 'fileTaskTemplatePreviewFolderMissing'));
				return;
			}

			const templates = getTopLevelMarkdownFilesInFolder(folderPath, this.app.vault.getMarkdownFiles());
			if (templates.length === 0) {
				renderPreviewNote(t('settings', 'fileTaskTemplatePreviewNoTemplates'));
				return;
			}

			renderPreviewNote(t('settings', 'fileTaskTemplatePreviewDefaultConversion'));
			preview.createDiv({
				text: t('settings', 'fileTaskTemplatePreviewTemplatesIntro'),
				cls: 'operon-file-template-preview-label',
			});

			const chipsEl = preview.createDiv('operon-file-template-chip-list');
			for (const template of templates) {
				const chipEl = createInlineTaskCompactChipElement({
					key: 'tags',
					label: template.basename,
					icon: 'notepad-text-dashed',
					iconOnly: false,
					interactive: false,
					colorRole: 'default',
					linkTarget: null,
				}, 'operon-editor-compact-selection-chip operon-file-template-chip', { forceFull: true, owner: chipsEl });
				chipsEl.appendChild(chipEl);
			}
		};

		this.renderBoundTextSetting(containerEl, t('settings', 'fileTaskTemplateFolder'), t('settings', 'fileTaskTemplateFolderDesc'), 'fileTaskTemplateFolder', {
			placeholder: t('settings', 'fileTaskTemplateFolderPlaceholder'),
			settingClass: 'operon-settings-long-text-setting',
			controlClass: 'operon-settings-input-long',
			configure: text => {
				new FolderSuggest(this.app, text.inputEl, settingsAsyncHandler('settings file task template folder selection failed', async (folder) => {
					this.settings.fileTaskTemplateFolder = folder.path;
					await this.saveSettings();
					renderPreview();
				}));
			},
			onAfterChange: () => {
				renderPreview();
			},
		});

		preview = containerEl.createDiv('operon-file-template-preview');
		preview.setAttribute('aria-live', 'polite');
		preview.setAttribute('role', 'status');

		renderPreview();
	}

	private getDefaultFileTaskTemplateDropdownOptions(currentValue = this.getEffectiveDefaultFileTaskTemplateId()): DropdownSettingOption<string>[] {
		const options: DropdownSettingOption<string>[] = [
			{ value: '', label: t('settings', 'defaultFileTaskTemplateNone') },
			...buildFileTaskTemplateOptions(
				this.settings.fileTaskTemplateFolder,
				this.app.vault.getMarkdownFiles(),
				this.settings.pipelines,
			).map(template => ({
				value: template.id,
				label: template.name,
			})),
		];
		if (currentValue && !options.some(option => option.value === currentValue)) {
			options.push({
				value: currentValue,
				label: `${t('settings', 'defaultFileTaskTemplateUnavailable')} (${currentValue})`,
			});
		}
		return options;
	}

	private getEffectiveDefaultFileTaskTemplateId(): string {
		return normalizeStoredFileTaskTemplateId(
			this.settings.taskCreatorDefaultFileTemplateId,
			this.settings.pipelines,
			this.settings.defaultPipelineName,
		) ?? '';
	}

	private renderInlineCreationDefaultSettings(containerEl: HTMLElement, selectedKey?: string): void {
  if (!selectedKey || selectedKey === 'inlineTaskAfterCreate') {
   this.renderBoundDropdownSetting(containerEl, t('settings', 'inlineTaskAfterCreate'), t('settings', 'inlineTaskAfterCreateDesc'), 'inlineTaskAfterCreate', {
    value: this.settings.inlineTaskAfterCreate,
    dropdownOptions: Object.entries(this.getSettingsSearchDropdownOptions('inlineTaskAfterCreate')).map(([value, label]) => ({ value, label })),
    normalize: normalizeTaskAfterCreateAction, rollbackOnError: true,
   });
  }
		if (!selectedKey || selectedKey === 'defaultInlineTaskTemplateId') {
			this.renderBoundDropdownSetting<'defaultInlineTaskTemplateId', string>(
				containerEl, t('settings', 'defaultInlineTaskTemplate'), t('settings', 'defaultInlineTaskTemplateDesc'),
				'defaultInlineTaskTemplateId', {
					value: this.settings.defaultInlineTaskTemplateId ?? '',
					dropdownOptions: this.getDefaultFileTaskTemplateDropdownOptions(this.settings.defaultInlineTaskTemplateId ?? ''),
					normalize: value => value.trim() || null,
				},
			);
		}
		if (!selectedKey || selectedKey === 'inlineTaskUseLastTemplateAsDefault') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'useLastTemplateAsDefault'), t('settings', 'useLastTemplateAsDefaultDesc'), 'inlineTaskUseLastTemplateAsDefault');
		}
	}

	private renderNewFileTaskCreationDefaultSettings(containerEl: HTMLElement, selectedKey?: string): void {
		if (!selectedKey || selectedKey === 'taskCreatorDefaultToFileTask') {
			this.renderBoundToggleSetting(
				containerEl,
				t('settings', 'taskCreatorDefaultToFileTask'),
				t('settings', 'taskCreatorDefaultToFileTaskDesc'),
				'taskCreatorDefaultToFileTask',
			);
		}
  if (!selectedKey || selectedKey === 'fileTaskAfterCreate') {
   this.renderBoundDropdownSetting(containerEl, t('settings', 'fileTaskAfterCreate'), t('settings', 'fileTaskAfterCreateDesc'), 'fileTaskAfterCreate', {
    value: this.settings.fileTaskAfterCreate,
    dropdownOptions: Object.entries(this.getSettingsSearchDropdownOptions('fileTaskAfterCreate')).map(([value, label]) => ({ value, label })),
    normalize: normalizeTaskAfterCreateAction,
    rollbackOnError: true,
   });
  }
		if (!selectedKey || selectedKey === 'taskCreatorDefaultFileTemplateId') {
			this.renderBoundDropdownSetting<'taskCreatorDefaultFileTemplateId', string>(
				containerEl,
				t('settings', 'taskCreatorDefaultFileTemplate'),
				t('settings', 'taskCreatorDefaultFileTemplateDesc'),
				'taskCreatorDefaultFileTemplateId',
				{
					value: this.getEffectiveDefaultFileTaskTemplateId(),
					dropdownOptions: this.getDefaultFileTaskTemplateDropdownOptions(),
					normalize: value => value.trim() || null,
				},
			);
		}
		if (!selectedKey || selectedKey === 'fileTaskUseLastTemplateAsDefault') {
			this.renderBoundToggleSetting(containerEl, t('settings', 'useLastTemplateAsDefault'), t('settings', 'useLastTemplateAsDefaultDesc'), 'fileTaskUseLastTemplateAsDefault');
		}
	}

	private renderPeriodicRoutingSettings(containerEl: HTMLElement, selectedKey?: string): void {
		if (!selectedKey || selectedKey === 'manageDailyNotesWithOperon' || selectedKey.startsWith('dailyNote')) this.renderFileDailyNotesSettings(containerEl, selectedKey);
		if (!selectedKey || selectedKey === 'manageWeeklyNotesWithOperon' || selectedKey.startsWith('weeklyNote')) this.renderFileWeeklyNotesSettings(containerEl, selectedKey);
	}

	private renderPeriodicFileTaskSettings(containerEl: HTMLElement, selectedKey?: string): void {
		for (const key of ['createDailyNotesAsOperonTask', 'createWeeklyNotesAsOperonTask'] as const) {
			if (!selectedKey || selectedKey === key) this.renderBoundToggleSetting(containerEl, t('settings', key), t('settings', `${key}Desc`), key);
		}
	}

	private renderFileDailyNotesSettings(containerEl: HTMLElement, selectedKey?: string): void {
		this.renderPeriodicNoteSettings(containerEl, {
			kind: 'daily',
			managementKey: 'manageDailyNotesWithOperon',
			formatKey: 'dailyNoteFormat',
			templateKey: 'dailyNoteTemplate',
			folderKey: 'dailyNoteFolder',
		}, selectedKey);
	}

	private renderFileWeeklyNotesSettings(containerEl: HTMLElement, selectedKey?: string): void {
		this.renderPeriodicNoteSettings(containerEl, {
			kind: 'weekly',
			managementKey: 'manageWeeklyNotesWithOperon',
			formatKey: 'weeklyNoteFormat',
			templateKey: 'weeklyNoteTemplate',
			folderKey: 'weeklyNoteFolder',
		}, selectedKey);

	}

	private renderPeriodicNoteSettings(containerEl: HTMLElement, options: {
		kind: PeriodicNoteKind;
		managementKey: 'manageDailyNotesWithOperon' | 'manageWeeklyNotesWithOperon';
		formatKey: 'dailyNoteFormat' | 'weeklyNoteFormat';
		templateKey: 'dailyNoteTemplate' | 'weeklyNoteTemplate';
		folderKey: 'dailyNoteFolder' | 'weeklyNoteFolder';
	}, selectedKey?: string): void {
		const sectionEl = containerEl.createDiv();

		const renderManagedFields = (): void => {
			managedFieldsEl.empty();
			if (!selectedKey && !this.settings[options.managementKey]) return;

			if (!selectedKey || selectedKey === options.formatKey) this.renderPeriodicNoteFormatSetting(managedFieldsEl, options.kind, options.formatKey);
			if (!selectedKey || selectedKey === options.templateKey) {
				this.renderBoundTextSetting(
					managedFieldsEl,
					t('settings', options.templateKey),
					t('settings', `${options.templateKey}Desc`),
					options.templateKey,
					{
						placeholder: t('settings', `${options.templateKey}Placeholder`),
						settingClass: 'operon-settings-long-text-setting',
						controlClass: 'operon-settings-input-long',
						configure: text => {
							new FileSuggest(this.app, text.inputEl, settingsAsyncHandler(`settings ${options.kind} note template selection failed`, async file => {
								this.settings[options.templateKey] = file.path;
								await this.saveSettings();
							}), { filter: file => file.extension === 'md' });
						},
					},
				);
			}
			if (!selectedKey || selectedKey === options.folderKey) {
				this.renderBoundTextSetting(
					managedFieldsEl,
					t('settings', options.folderKey),
					t('settings', `${options.folderKey}Desc`),
					options.folderKey,
					{
						placeholder: t('settings', `${options.folderKey}Placeholder`),
						settingClass: 'operon-settings-long-text-setting',
						controlClass: 'operon-settings-input-long',
						configure: text => {
							new FolderSuggest(this.app, text.inputEl, settingsAsyncHandler(`settings ${options.kind} note folder selection failed`, async folder => {
								this.settings[options.folderKey] = folder.path;
								await this.saveSettings();
							}));
						},
					},
				);
			}
		};

		if (!selectedKey || selectedKey === options.managementKey) {
			this.renderBoundToggleSetting(
				sectionEl,
				t('settings', options.managementKey),
				t('settings', `${options.managementKey}Desc`),
				options.managementKey,
				{ onAfterChange: () => selectedKey ? this.refreshNativeSettingsDom() : renderManagedFields() },
			);
		}
		const managedFieldsEl = sectionEl.createDiv({ cls: `operon-file-task-${options.kind}-notes-managed-fields` });
		renderManagedFields();

	}

	private renderPeriodicNoteFormatSetting(
		containerEl: HTMLElement,
		kind: PeriodicNoteKind,
		key: 'dailyNoteFormat' | 'weeklyNoteFormat',
	): void {
		let previewEl: HTMLElement | null = null;
		const updatePreview = (value: string): void => {
			if (!previewEl) return;
			const preview = formatPeriodicNoteTitleFromDateKey(kind, localToday(), value, this.settings.calendarWeekStart);
			previewEl.toggleClass('is-invalid', !preview);
			previewEl.setText(preview
				? t('settings', 'periodicNoteSyntaxPreview', { example: preview })
				: t('settings', 'periodicNoteSyntaxInvalid'));
		};

		const setting = this.renderBoundTextSetting(
			containerEl,
			t('settings', key),
			'',
			key,
			{
				placeholder: kind === 'daily' ? DEFAULT_DAILY_NOTE_FORMAT : DEFAULT_WEEKLY_NOTE_FORMAT,
				normalize: value => value || (kind === 'daily' ? DEFAULT_DAILY_NOTE_FORMAT : DEFAULT_WEEKLY_NOTE_FORMAT),
				settingClass: 'operon-periodic-note-format-setting',
				controlClass: 'operon-settings-input-long',
				configure: text => {
					text.inputEl.addEventListener('input', () => updatePreview(text.inputEl.value));
				},
				onAfterChange: updatePreview,
			},
		);

		setting.descEl.empty();
		setting.descEl.createEl('a', {
			text: t('settings', 'periodicNoteSyntaxReference'),
			cls: 'operon-periodic-note-syntax-reference',
			attr: {
				href: 'https://momentjs.com/docs/#/displaying/format/',
				target: '_blank',
				rel: 'noopener noreferrer',
			},
		});
		previewEl = setting.descEl.createDiv('operon-periodic-note-format-preview');
		previewEl.setAttribute('role', 'status');
		previewEl.setAttribute('aria-live', 'polite');
		updatePreview(String(this.settings[key] ?? ''));
	}

	private renderPipelineFolderRuleList(options: {
		rowsEl: HTMLElement;
		addRowEl: HTMLElement;
		getRules: () => readonly FileTaskPipelineLocationRule[];
		setRules: (rules: FileTaskPipelineLocationRule[]) => void;
		getDraft: () => FileTaskPipelineLocationRule | null;
		setDraft: (draft: FileTaskPipelineLocationRule | null) => void;
		allowIncompleteRules: boolean;
		idPrefix: string;
		folderPlaceholder: string;
		addLabel: string;
		save: () => Promise<void>;
	}): void {
		const render = (): void => {
			options.rowsEl.empty();
			options.addRowEl.empty();
			const rules = options.getRules().map(rule => ({ ...rule }));
			const usedIds = new Set(rules.map(rule => rule.pipelineId));
			const entries: Array<{ rule: FileTaskPipelineLocationRule; draft: boolean }> = [
				...rules.map(rule => ({ rule, draft: false })),
				...(options.getDraft() ? [{ rule: options.getDraft()!, draft: true }] : []),
			];

			for (const entry of entries) {
				const { rule, draft } = entry;
				const rowEl = options.rowsEl.createDiv('operon-file-task-pipeline-location-row');
				if (draft) rowEl.addClass('is-draft');
				const pipelineId = `${options.idPrefix}-${draft ? 'draft' : rule.pipelineId}`;
				rowEl.createEl('label', {
					text: `${t('settings', 'fileTaskPipelineLocationPipeline')}:`,
					cls: 'operon-file-task-pipeline-location-label operon-file-task-pipeline-location-pipeline-label',
					attr: { for: pipelineId },
				});
				const pipelineDropdown = new Obsidian.DropdownComponent(rowEl);
				pipelineDropdown.selectEl.id = pipelineId;
				pipelineDropdown.selectEl.addClass('operon-file-task-pipeline-location-select');
				pipelineDropdown.addOption('', t('settings', 'fileTaskPipelineLocationSelectPipeline'));
				for (const pipeline of this.settings.pipelines) {
					if (draft && usedIds.has(pipeline.id)) continue;
					if (!draft && usedIds.has(pipeline.id) && pipeline.id !== rule.pipelineId) continue;
					pipelineDropdown.addOption(pipeline.id, pipeline.name);
				}
				pipelineDropdown.setValue(rule.pipelineId);
				pipelineDropdown.onChange(settingsAsyncHandler('settings pipeline folder selection failed', async nextPipelineId => {
					if (!nextPipelineId) return;
					if (!draft) {
						options.setRules(rules.map(candidate => candidate.pipelineId === rule.pipelineId
							? { ...candidate, pipelineId: nextPipelineId }
							: candidate));
						await options.save();
						render();
						return;
					}
					const next = { ...rule, pipelineId: nextPipelineId };
					if (next.folder.trim()) {
						options.setRules([...rules, next]);
						options.setDraft(null);
						await options.save();
					} else {
						options.setDraft(next);
					}
					render();
				}));

				const folderId = `${pipelineId}-folder`;
				rowEl.createEl('label', {
					text: `${t('settings', 'fileTaskPipelineLocationFolder')}:`,
					cls: 'operon-file-task-pipeline-location-label operon-file-task-pipeline-location-folder-label',
					attr: { for: folderId },
				});
				const folderText = new Obsidian.TextComponent(rowEl);
				folderText.inputEl.id = folderId;
				folderText.inputEl.addClass('operon-file-task-pipeline-location-folder');
				folderText.setPlaceholder(options.folderPlaceholder);
				folderText.setValue(rule.folder);
				const commitFolder = settingsAsyncHandler('settings pipeline folder save failed', async () => {
					const folder = folderText.getValue().trim();
					if (folder && !isSafeVaultRelativePath(folder)) {
						new Notice(t('settings', 'fileTaskPipelineLocationFolderInvalid'));
						folderText.setValue(rule.folder);
						return;
					}
					if (draft) {
						const next = { ...rule, folder };
						if (next.pipelineId && (options.allowIncompleteRules || !!next.folder)) {
							options.setRules([...rules, next]);
							options.setDraft(null);
							await options.save();
						} else {
							options.setDraft(next);
						}
						render();
						return;
					}
					if (folder === rule.folder) return;
					if (!folder && !options.allowIncompleteRules) {
						options.setRules(rules.filter(candidate => candidate.pipelineId !== rule.pipelineId));
						options.setDraft({ pipelineId: rule.pipelineId, folder: '' });
					} else {
						options.setRules(rules.map(candidate => candidate.pipelineId === rule.pipelineId
							? { ...candidate, folder }
							: candidate));
					}
					await options.save();
					render();
				});
				folderText.inputEl.addEventListener('blur', commitFolder);
				folderText.inputEl.addEventListener('keydown', event => {
					if (event.key !== 'Enter') return;
					event.preventDefault();
					void commitFolder();
				});
				new FolderSuggest(this.app, folderText.inputEl, settingsAsyncHandler('settings pipeline folder suggestion failed', async folder => {
					folderText.setValue(folder.path);
					commitFolder();
				}));

				const removeButton = rowEl.createEl('button', {
					cls: 'clickable-icon operon-file-task-pipeline-location-remove',
					attr: { type: 'button', 'aria-label': t('settings', 'fileTaskPipelineLocationRemove') },
				});
				setIcon(removeButton, draft ? 'x' : 'trash-2');
				setTooltip(removeButton, t('settings', 'fileTaskPipelineLocationRemove'));
				removeButton.addEventListener('click', settingsAsyncHandler('settings pipeline folder removal failed', async () => {
					if (draft) {
						options.setDraft(null);
					} else {
						options.setRules(rules.filter(candidate => candidate.pipelineId !== rule.pipelineId));
						await options.save();
					}
					render();
				}));
			}

			const hasDraft = options.getDraft() !== null;
			const addButton = createSettingsAddButton(options.addRowEl, options.addLabel);
			addButton.addClass('operon-file-task-pipeline-location-add-button');
			addButton.disabled = hasDraft;
			addButton.setAttribute('aria-disabled', hasDraft ? 'true' : 'false');
			addButton.addEventListener('click', () => {
				if (hasDraft) return;
				options.setDraft({ pipelineId: '', folder: '' });
				render();
			});
		};
		render();
	}

	private renderFileTaskArchiveSettings(containerEl: HTMLElement, selectedKey?: string): void {
		const sectionEl = containerEl.createDiv('operon-file-task-archive-setting');
		sectionEl.addClass('operon-file-task-pipeline-location-container');

		if (!selectedKey || selectedKey === 'fileTaskArchiveFolder') {
			this.renderBoundTextSetting(sectionEl, t('settings', 'fileTaskArchiveFolder'), t('settings', 'fileTaskArchiveFolderDesc'), 'fileTaskArchiveFolder', {
				placeholder: t('settings', 'fileTaskArchiveFolderPlaceholder'),
				settingClass: 'operon-settings-long-text-setting',
				controlClass: 'operon-settings-input-long',
				normalize: normalizeSettingsFolderPath,
				onAfterChange: () => this.applyPendingSettingsChange(),
				configure: text => {
					new FolderSuggest(this.app, text.inputEl, settingsAsyncHandler('settings file task archive folder selection failed', async (folder) => {
						this.settings.fileTaskArchiveFolder = normalizeSettingsFolderPath(folder.path);
						await this.saveSettings();
						this.applyPendingSettingsChange();
					}));
				},
			});
		}

		if (!selectedKey || selectedKey === 'fileTaskArchivePipelineLocations') {
			const heading = new Setting(sectionEl)
				.setName(t('settings', 'fileTaskArchivePipelineLocations'))
				.setDesc(t('settings', 'fileTaskArchivePipelineLocationsDesc'));
			heading.settingEl.addClass('operon-settings-subsection-heading');
			const rowsEl = sectionEl.createDiv('operon-file-task-pipeline-location-rows');
			const addRowEl = sectionEl.createDiv('operon-file-task-pipeline-location-add-row');
			addRowEl.addClass('operon-settings-add-row');
			let draft: FileTaskPipelineLocationRule | null = null;
			this.renderPipelineFolderRuleList({
				rowsEl,
				addRowEl,
				getRules: () => this.settings.fileTaskArchivePipelineLocations,
				setRules: rules => { this.settings.fileTaskArchivePipelineLocations = rules; },
				getDraft: () => draft,
				setDraft: next => { draft = next; },
				allowIncompleteRules: false,
				idPrefix: 'operon-file-task-pipeline-location-archive',
				folderPlaceholder: t('settings', 'fileTaskArchiveFolderPlaceholder'),
				addLabel: t('settings', 'addFileTaskPipelineLocation'),
				save: async () => {
					await this.saveSettings();
					this.applyPendingSettingsChange();
				},
			});
		}

	}

	private renderWorkspaceTweaksExcludedFolderSettings(containerEl: HTMLElement, grouped = true): void {
		const wrapper = containerEl.createDiv({ cls: 'operon-workspace-tweaks-excluded-folders-setting' });
		const sectionEl = grouped
			? renderNativeSettingsGroupedSection(wrapper, t('settings', 'workspaceTweaksPropertiesExcludedFolders'))
			: wrapper.createDiv();
		sectionEl.addClass('operon-settings-add-list-section');
		sectionEl.addClass('operon-settings-card-list-section');
		this.markSettingsSearchSectionTarget(sectionEl, 'ui.workspaceTweaksPropertiesExcludedFolders');

		sectionEl.createDiv({
			text: t('settings', 'workspaceTweaksPropertiesExcludedFoldersDesc'),
			cls: 'operon-excluded-folders-desc',
		});

		const listEl = sectionEl.createDiv('operon-excluded-folders-list');
		const pickerEl = sectionEl.createDiv('operon-excluded-folders-picker');
		const addRowEl = sectionEl.createDiv('operon-excluded-folders-add-row');
		addRowEl.addClass('operon-settings-add-row');

		const normalizeFolderList = (folders: readonly string[]): string[] => {
			const seen = new Set<string>();
			const normalizedFolders: string[] = [];
			for (const folder of folders) {
				const normalized = normalizeSettingsFolderPath(folder);
				const lower = normalized.toLowerCase();
				if (!normalized || seen.has(lower)) continue;
				seen.add(lower);
				normalizedFolders.push(normalized);
			}
			return normalizedFolders;
		};
		const renderFolderPath = (rowEl: HTMLElement, folderPath: string): void => {
			const slashIndex = folderPath.lastIndexOf('/');
			if (slashIndex >= 0) {
				rowEl.createSpan({ text: `${folderPath.slice(0, slashIndex + 1)}` });
				rowEl.createEl('strong', { text: folderPath.slice(slashIndex + 1) });
			} else {
				rowEl.createEl('strong', { text: folderPath });
			}
		};
		const hasExcludedFolder = (folderPath: string): boolean => {
			const normalized = normalizeSettingsFolderPath(folderPath).toLowerCase();
			return this.settings.workspaceTweaksPropertiesExcludedFolders
				.some(folder => normalizeSettingsFolderPath(folder).toLowerCase() === normalized);
		};
		const saveAndApply = async (): Promise<void> => {
			await this.saveSettings();
			this.applyPendingSettingsChange();
		};
		const addExcludedFolder = async (path: string): Promise<void> => {
			const normalized = normalizeSettingsFolderPath(path);
			if (!normalized) return;
			if (hasExcludedFolder(normalized)) {
				new Notice(t('settings', 'workspaceTweaksPropertiesExcludedFolderAlreadyAdded'));
				return;
			}
			this.settings.workspaceTweaksPropertiesExcludedFolders = normalizeFolderList([
				...this.settings.workspaceTweaksPropertiesExcludedFolders,
				normalized,
			]);
			pickerEl.empty();
			render();
			await saveAndApply();
		};
		const renderAddControls = (): void => {
			addRowEl.empty();
			const button = createSettingsAddButton(addRowEl, t('settings', 'workspaceTweaksAddPropertiesExcludedFolder'));
			button.onclick = () => {
				pickerEl.empty();
				new Setting(pickerEl)
					.setName(t('settings', 'workspaceTweaksPropertiesExcludedFolderSearch'))
					.addText(text => {
						text.setPlaceholder(t('settings', 'workspaceTweaksPropertiesExcludedFolderSearchPlaceholder'));
						text.inputEl.addClass('operon-settings-input-long');
						new FolderSuggest(this.app, text.inputEl, folder => {
							void addExcludedFolder(folder.path);
						}, {
							filter: folder => !hasExcludedFolder(folder.path),
						});
						text.inputEl.focus();
					})
					.addExtraButton(extra => {
						extra.setIcon('x');
						applyOperonTooltipToExtraButton(extra, t('buttons', 'cancel'));
						extra.onClick(() => {
							pickerEl.empty();
						});
					});
			};
		};
		const render = (): void => {
			const folders = normalizeFolderList(this.settings.workspaceTweaksPropertiesExcludedFolders);
			listEl.empty();
			for (const folderPath of folders) {
				const row = createSettingsListCard({
					containerEl: listEl,
					icon: 'panel-top-close',
					title: folderPath,
					className: 'operon-excluded-folder-row',
					titleClassName: 'operon-excluded-folder-path',
					metaClassName: 'operon-excluded-folder-meta',
					actionsClassName: 'operon-excluded-folder-actions',
					renderTitle: titleEl => {
						renderFolderPath(titleEl, folderPath);
					},
				});

				createSettingsListCardActionButton({
					containerEl: row.actionsEl,
					label: t('settings', 'workspaceTweaksRemovePropertiesExcludedFolder'),
					ariaLabel: `${t('settings', 'workspaceTweaksRemovePropertiesExcludedFolder')}: ${folderPath}`,
					tooltip: `${t('settings', 'workspaceTweaksRemovePropertiesExcludedFolder')}: ${folderPath}`,
					icon: 'trash-2',
					danger: true,
					className: 'operon-excluded-folder-remove',
					errorContext: 'settings workspace tweak excluded folder remove failed',
					onClick: async () => {
						this.settings.workspaceTweaksPropertiesExcludedFolders = this.settings.workspaceTweaksPropertiesExcludedFolders
							.filter(folder => normalizeSettingsFolderPath(folder).toLowerCase() !== folderPath.toLowerCase());
						render();
						await saveAndApply();
					},
				});
			}
			if (folders.length === 0) {
				listEl.createDiv({
					text: t('settings', 'workspaceTweaksPropertiesExcludedFoldersEmpty'),
					cls: 'operon-excluded-folders-empty',
				});
			}
			renderAddControls();
		};

		render();
	}

	private renderExcludedFolderSettings(containerEl: HTMLElement): void {
		const sectionEl = containerEl.createDiv();
		sectionEl.addClass('operon-settings-add-list-section');
		sectionEl.addClass('operon-settings-card-list-section');

		const excludedFoldersDescEl = sectionEl.createDiv({
			text: t('settings', 'excludedFoldersDesc'),
			cls: 'operon-excluded-folders-desc',
		});
		excludedFoldersDescEl.dataset.operonSettingsSearchId = 'automation.excludedFolders';

		const listEl = sectionEl.createDiv('operon-excluded-folders-list');

		const pickerEl = sectionEl.createDiv('operon-excluded-folders-picker');
		const addRowEl = sectionEl.createDiv('operon-excluded-folders-add-row');
		addRowEl.addClass('operon-settings-add-row');

		const renderFolderPath = (rowEl: HTMLElement, folderPath: string): void => {
			const slashIndex = folderPath.lastIndexOf('/');
			if (slashIndex >= 0) {
				rowEl.createSpan({ text: `${folderPath.slice(0, slashIndex + 1)}` });
				rowEl.createEl('strong', { text: folderPath.slice(slashIndex + 1) });
			} else {
				rowEl.createEl('strong', { text: folderPath });
			}
		};
		const saveAndReindex = async (): Promise<void> => {
			await this.saveSettings();
			if (this.indexer) {
				await this.indexer.fullReindex();
				new Notice(t('notifications', 'indexRebuilt', { count: String(this.indexer.taskCount) }));
			}
		};
		const addExcludedFolder = async (path: string): Promise<void> => {
			const normalized = normalizeSettingsFolderPath(path);
			if (!normalized) return;
			if (isExcludedFolderConflictWithFileTasksFolder(
				normalized,
				this.settings.fileTasksFolder,
				this.settings.fileTaskPipelineLocations.map(rule => rule.folder),
			)) {
				new Notice(t('settings', 'excludedFileTasksFolderBlocked', { folder: normalized }));
				return;
			}
			const exists = (this.settings.excludedFolders ?? []).some(folder => normalizeSettingsFolderPath(folder).toLowerCase() === normalized.toLowerCase());
			if (exists) {
				new Notice(t('settings', 'excludedFolderAlreadyAdded'));
				return;
			}
			this.settings.excludedFolders = [...(this.settings.excludedFolders ?? []), normalized];
			pickerEl.empty();
			render();
			await saveAndReindex();
		};
		const renderAddControls = (): void => {
			addRowEl.empty();
			const button = createSettingsAddButton(addRowEl, t('settings', 'addExcludedFolder').replace(/^\+\s*/, ''));
			button.onclick = () => {
				pickerEl.empty();
				new Setting(pickerEl)
					.setName(t('settings', 'excludedFolderSearch'))
					.addText(text => {
						text.setPlaceholder(t('settings', 'excludedFolderSearchPlaceholder'));
						text.inputEl.addClass('operon-settings-input-long');
						new FolderSuggest(this.app, text.inputEl, folder => {
							void addExcludedFolder(folder.path);
						}, {
							filter: folder => !isExcludedFolderConflictWithFileTasksFolder(
								folder.path,
								this.settings.fileTasksFolder,
								this.settings.fileTaskPipelineLocations.map(rule => rule.folder),
							),
						});
						text.inputEl.focus();
					})
					.addExtraButton(extra => {
						extra.setIcon('x');
						applyOperonTooltipToExtraButton(extra, t('buttons', 'cancel'));
						extra.onClick(() => {
							pickerEl.empty();
						});
					});
			};
		};
		const render = (): void => {
			const before = this.settings.excludedFolders ?? [];
			this.settings.excludedFolders = sanitizeExcludedFoldersForFileTasksFolder(
				before,
				this.settings.fileTasksFolder,
				this.settings.fileTaskPipelineLocations.map(rule => rule.folder),
			);
			const removedConflict = before.length !== this.settings.excludedFolders.length
				|| this.settings.excludedFolders.some((folder, index) => folder !== before[index]);
			if (removedConflict) {
				void saveAndReindex();
			}
			listEl.empty();
			for (const folderPath of this.settings.excludedFolders) {
				const row = createSettingsListCard({
					containerEl: listEl,
					icon: 'search-x',
					title: folderPath,
					className: 'operon-excluded-folder-row',
					titleClassName: 'operon-excluded-folder-path',
					metaClassName: 'operon-excluded-folder-meta',
					actionsClassName: 'operon-excluded-folder-actions',
					renderTitle: titleEl => {
						renderFolderPath(titleEl, folderPath);
					},
				});

				createSettingsListCardActionButton({
					containerEl: row.actionsEl,
					label: t('settings', 'removeExcludedFolder'),
					ariaLabel: `${t('settings', 'removeExcludedFolder')}: ${folderPath}`,
					tooltip: `${t('settings', 'removeExcludedFolder')}: ${folderPath}`,
					icon: 'trash-2',
					danger: true,
					className: 'operon-excluded-folder-remove',
					errorContext: 'settings excluded folder remove failed',
					onClick: async () => {
						this.settings.excludedFolders = this.settings.excludedFolders.filter(folder => normalizeSettingsFolderPath(folder).toLowerCase() !== folderPath.toLowerCase());
						render();
						await saveAndReindex();
					},
				});
			}
			if (this.settings.excludedFolders.length === 0) {
				listEl.createDiv({
					text: t('settings', 'excludedFoldersEmpty'),
					cls: 'operon-excluded-folders-empty',
				});
			}
			renderAddControls();
		};

		render();
	}

	private renderFileTaskMigrationSettings(containerEl: HTMLElement): void {
		const sectionEl = containerEl.createDiv();
		sectionEl.addClass('operon-file-task-migration-section');
		const fileTaskMigrationDescEl = sectionEl.createDiv({
			text: t('settings', 'fileTaskMigrationDesc'),
			cls: 'operon-file-task-migration-desc',
		});
		fileTaskMigrationDescEl.dataset.operonSettingsSearchId = 'automation.fileTaskMigration';

		let selectedType: FileTaskMigrationRuleType = 'folder';
		let folderPath = '';
		let tagValue = '';
		let propertyKey = '';
		let propertyValue = '';
		let lastScan: FileTaskMigrationScanResult | null = null;
		let scanWarning = '';

		const rows = new Map<FileTaskMigrationRuleType, HTMLElement>();
		const controls = new Map<FileTaskMigrationRuleType, HTMLInputElement[]>();

		const ruleListEl = sectionEl.createDiv('operon-file-task-migration-rule-list');
		const actionRowEl = sectionEl.createDiv('operon-file-task-migration-action-row');
		const scanButton = actionRowEl.createEl('button', {
			text: t('settings', 'fileTaskMigrationScanVault'),
			cls: 'operon-settings-primary-button',
			attr: { type: 'button' },
		});
		const resultEl = sectionEl.createDiv('operon-file-task-migration-result-wrap');
		resultEl.setAttribute('aria-live', 'polite');
		resultEl.setAttribute('role', 'status');

		const buildRule = (): FileTaskMigrationRule | null => {
			if (selectedType === 'folder') {
				const normalizedFolder = normalizeSettingsFolderPath(folderPath);
				return normalizedFolder ? { type: 'folder', folderPath: normalizedFolder } : null;
			}
			if (selectedType === 'tag') {
				const normalizedTag = normalizeFileTaskMigrationTag(tagValue);
				return normalizedTag ? { type: 'tag', tag: normalizedTag } : null;
			}
			const key = propertyKey.trim();
			const value = propertyValue.trim();
			return key && value ? { type: 'property', propertyKey: key, propertyValue: value } : null;
		};

		const updateScanButton = (): void => {
			scanButton.disabled = buildRule() === null;
		};

		const renderCompletion = (convertedCount: number, failedCount: number): void => {
			resultEl.empty();
			const panel = resultEl.createDiv('operon-file-task-migration-result');
			panel.createDiv({
				text: failedCount > 0
					? t('settings', 'fileTaskMigrationCompletedWithFailures', {
						converted: String(convertedCount),
						failed: String(failedCount),
					})
					: t('settings', 'fileTaskMigrationCompleted', { converted: String(convertedCount) }),
				cls: 'operon-file-task-migration-result-title',
			});
		};

			const renderScanResult = (): void => {
				resultEl.empty();
				if (!lastScan) return;

				const panel = resultEl.createDiv('operon-file-task-migration-result');
				panel.createDiv({
					text: t('settings', 'fileTaskMigrationScanResult'),
					cls: 'operon-file-task-migration-result-title',
				});
				panel.createDiv({
					text: t('settings', 'fileTaskMigrationResultSummary', {
						total: String(lastScan.totalMatchedCount),
						convertible: String(lastScan.convertibleFiles.length),
						already: String(lastScan.alreadyFileTaskFiles.length),
						excluded: String(lastScan.excludedFiles.length),
					}),
					cls: 'operon-file-task-migration-result-summary',
				});
				if (scanWarning) {
					panel.createDiv({
						text: scanWarning,
						cls: 'operon-file-task-migration-warning',
					});
				}
				if (lastScan.convertibleFiles.length > 0) {
					const previewEl = panel.createDiv('operon-file-task-migration-preview');
					previewEl.createDiv({
						text: t('settings', 'fileTaskMigrationPreviewTitle'),
						cls: 'operon-file-task-migration-preview-title',
					});
					const listEl = previewEl.createEl('ul');
					for (const snapshot of lastScan.convertibleSnapshots.slice(0, 10)) {
						listEl.createEl('li', { text: snapshot.path });
					}
					const remaining = Math.max(0, lastScan.convertibleSnapshots.length - 10);
					if (remaining > 0) {
						listEl.createEl('li', {
							text: t('settings', 'fileTaskMigrationPreviewMore', { count: String(remaining) }),
							cls: 'operon-file-task-migration-preview-more',
						});
					}
				}

				if (lastScan.convertibleFiles.length === 0) return;

				const convertRow = panel.createDiv('operon-file-task-migration-convert-row');
				const convertButton = convertRow.createEl('button', {
					text: t('settings', 'fileTaskMigrationConvertFiles', { count: String(lastScan.convertibleFiles.length) }),
					attr: { type: 'button' },
				});
				convertButton.addClass('mod-cta');
				convertButton.addEventListener('click', settingsAsyncHandler('settings file task migration convert failed', async () => {
					if (!lastScan || lastScan.convertibleFiles.length === 0) return;
					convertButton.disabled = true;
					const validation = validateFileTaskMigrationScan(this.app, this.settings, lastScan);
					if (!validation.valid) {
						lastScan = validation.currentScan;
						scanWarning = validation.abortedReason === 'fileChanged'
							? t('settings', 'fileTaskMigrationFilesChanged')
							: t('settings', 'fileTaskMigrationScanChanged');
						new Notice(scanWarning);
						renderScanResult();
						return;
					}
					lastScan = validation.currentScan;
					scanWarning = '';
					convertButton.disabled = false;
					scopeSettingsModal(new FileTaskMigrationProgressModal(this.app, {
						scanResult: validation.currentScan,
						ruleLabel: this.describeFileTaskMigrationRule(validation.currentScan.rule),
						onConvert: async (onProgress, setStatus) => {
							const applyResult = await applyFileTaskMigration(this.app, this.settings, validation.currentScan, { onProgress });
							if (applyResult.abortedReason) {
								lastScan = applyResult.currentScan ?? validation.currentScan;
								scanWarning = applyResult.abortedReason === 'fileChanged'
									? t('settings', 'fileTaskMigrationFilesChanged')
									: t('settings', 'fileTaskMigrationScanChanged');
								new Notice(scanWarning);
								renderScanResult();
								return applyResult;
							}
							if (applyResult.convertedFiles.length > 0 && this.indexer) {
								setStatus(t('settings', 'fileTaskMigrationReindexing'));
								await this.indexer.fullReindex();
								new Notice(t('notifications', 'indexRebuilt', { count: String(this.indexer.taskCount) }));
							}

							const failedCount = applyResult.failedFiles.length;
							new Notice(failedCount > 0
								? t('settings', 'fileTaskMigrationCompletedWithFailures', {
									converted: String(applyResult.convertedFiles.length),
									failed: String(failedCount),
								})
								: t('settings', 'fileTaskMigrationCompleted', { converted: String(applyResult.convertedFiles.length) }));
							lastScan = null;
							scanWarning = '';
							renderCompletion(applyResult.convertedFiles.length, failedCount);
							return applyResult;
						},
					}), true).open();
				}));
			};

			const clearScan = (): void => {
				lastScan = null;
				scanWarning = '';
				renderScanResult();
				updateScanButton();
			};

		const updateActivation = (): void => {
			for (const [type, row] of rows) {
				const active = type === selectedType;
				row.toggleClass('is-active', active);
				row.toggleClass('is-inactive', !active);
				for (const input of controls.get(type) ?? []) {
					input.disabled = !active;
				}
			}
			updateScanButton();
		};

		const selectType = (type: FileTaskMigrationRuleType): void => {
			if (selectedType === type) return;
			selectedType = type;
			clearScan();
			updateActivation();
		};

		const createRuleRow = (
			type: FileTaskMigrationRuleType,
			label: string,
			buildControls: (controlEl: HTMLElement) => HTMLInputElement[],
		): void => {
			const row = ruleListEl.createDiv('operon-file-task-migration-rule-row');
			row.addClass(`operon-file-task-migration-rule-${type}`);
			const radio = row.createEl('input', {
				attr: {
					type: 'radio',
					name: 'operon-file-task-migration-rule',
					value: type,
				},
			});
			setAccessibleLabelWithoutTooltip(radio, label);
			radio.checked = selectedType === type;
			radio.addEventListener('change', () => {
				if (radio.checked) selectType(type);
			});
			row.createSpan({ text: label, cls: 'operon-file-task-migration-rule-label' });
			const controlEl = row.createDiv('operon-file-task-migration-rule-control');
			rows.set(type, row);
			controls.set(type, buildControls(controlEl));
		};

		createRuleRow('folder', t('settings', 'fileTaskMigrationFolder'), controlEl => {
			const input = controlEl.createEl('input', {
				attr: {
					type: 'text',
					placeholder: t('settings', 'fileTaskMigrationFolderPlaceholder'),
				},
				cls: 'operon-settings-input-long',
			});
			input.addEventListener('input', () => {
				folderPath = input.value;
				clearScan();
			});
			new FolderSuggest(this.app, input, folder => {
				folderPath = folder.path;
				clearScan();
			});
			return [input];
		});

		createRuleRow('tag', t('settings', 'fileTaskMigrationTag'), controlEl => {
			const input = controlEl.createEl('input', {
				attr: {
					type: 'text',
					placeholder: t('settings', 'fileTaskMigrationTagPlaceholder'),
				},
				cls: 'operon-settings-input-long',
			});
			input.addEventListener('input', () => {
				tagValue = input.value;
				clearScan();
			});
			new TextValueSuggest(this.app, input, () => collectFileTaskMigrationTagCandidates(this.app), {
				formatValue: value => `#${normalizeFileTaskMigrationTag(value)}`,
			});
			return [input];
		});

		createRuleRow('property', t('settings', 'fileTaskMigrationProperty'), controlEl => {
			const keyInput = controlEl.createEl('input', {
				attr: {
					type: 'text',
					placeholder: t('settings', 'fileTaskMigrationPropertyKeyPlaceholder'),
				},
				cls: 'operon-file-task-migration-property-key',
			});
			const valueInput = controlEl.createEl('input', {
				attr: {
					type: 'text',
					placeholder: t('settings', 'fileTaskMigrationPropertyValuePlaceholder'),
				},
				cls: 'operon-file-task-migration-property-value',
			});
			keyInput.addEventListener('input', () => {
				propertyKey = keyInput.value;
				clearScan();
			});
			valueInput.addEventListener('input', () => {
				propertyValue = valueInput.value;
				clearScan();
			});
			new TextValueSuggest(this.app, keyInput, () => collectFileTaskMigrationPropertyKeyCandidates(this.app));
			new TextValueSuggest(this.app, valueInput, () => collectFileTaskMigrationPropertyValueCandidates(this.app, propertyKey));
			return [keyInput, valueInput];
		});

		scanButton.addEventListener('click', () => {
			const rule = buildRule();
			if (!rule) {
				new Notice(t('settings', 'fileTaskMigrationMissingRule'));
				return;
			}
				lastScan = scanFileTaskMigration(this.app, this.settings, rule);
				scanWarning = '';
				renderScanResult();
			});

		updateActivation();
	}

			private describeFileTaskMigrationRule(rule: FileTaskMigrationRule): string {
				if (rule.type === 'folder') {
					return t('settings', 'fileTaskMigrationRuleFolderValue', { value: rule.folderPath });
			}
			if (rule.type === 'tag') {
				return t('settings', 'fileTaskMigrationRuleTagValue', { value: `#${normalizeFileTaskMigrationTag(rule.tag)}` });
			}
			return t('settings', 'fileTaskMigrationRulePropertyValue', {
				key: rule.propertyKey,
				value: rule.propertyValue,
			});
		}
	private async persistSettingsOnly(): Promise<void> {
		await this.storage.saveSettings();
	}

	private async commitPipelineReorder(fromIndex: number, toIndex: number, refresh: () => void): Promise<void> {
		const nextPipelines = this.settings.pipelines.map(pipeline => clonePipeline(pipeline));
		[nextPipelines[fromIndex], nextPipelines[toIndex]] = [nextPipelines[toIndex], nextPipelines[fromIndex]];
		this.settings.pipelines = nextPipelines;
		try {
			await this.saveWorkflowSettings();
			refresh();
		} catch (error) {
			refresh();
			new Notice(t('settings', 'pipelineReorderSaveFailed'));
			throw error;
		}
	}

	private async commitStatusReorder(
		pipelineId: string,
		fromIndex: number,
		toIndex: number,
		refresh: () => void,
	): Promise<void> {
		const nextPipelines = this.settings.pipelines.map(pipeline => clonePipeline(pipeline));
		const pipeline = nextPipelines.find(candidate => candidate.id === pipelineId);
		if (!pipeline) return;
		[pipeline.statuses[fromIndex], pipeline.statuses[toIndex]] = [pipeline.statuses[toIndex], pipeline.statuses[fromIndex]];
		this.settings.pipelines = nextPipelines;
		try {
			await this.saveWorkflowSettings();
			refresh();
		} catch (error) {
			refresh();
			new Notice(t('settings', 'pipelineReorderSaveFailed'));
			throw error;
		}
	}

	private notifySettingsChanged(): void {
		this.hasPendingSettingsChange = true;
	}

	private applyPendingSettingsChange(): void {
		this.hasPendingSettingsChange = false;
		this.onSettingsChanged();
	}

	/**
	 * Creates a collapsible section with a clickable h3-style header.
	 * State persists across display() re-renders via expandedSectionIds.
	 * @param containerEl  Parent element to append the section to
	 * @param title        Section heading text
	 * @param sectionId    Stable identifier for open/closed state persistence
	 * @param defaultOpen  Whether the section starts open (default: false)
	 * @returns            The inner body element — append Setting rows here
	 */
	private createCollapsibleSection(
		containerEl: HTMLElement,
		title: string,
		sectionId: string,
		defaultOpen = false,
		desc?: string,
	): HTMLElement {
		return createSettingsCollapsibleSection({
			containerEl,
			title,
			sectionId,
			defaultOpen,
			desc,
			expandedSectionIds: this.expandedSectionIds,
		});
	}

	private async saveSettings(): Promise<void> {
		await this.persistSettingsOnly();
		this.notifySettingsChanged();
	}

	private async saveWorkflowSettings(): Promise<void> {
		const nextPipelines = this.settings.pipelines.map(pipeline => clonePipeline(pipeline));
		const pendingSettings = {
			pipelines: nextPipelines,
			defaultPipelineName: this.settings.defaultPipelineName,
		};
		try {
			await this.storage.updateSettings(pendingSettings);
		} catch (error) {
			this.redisplayPreservingScroll();
			throw error;
		}
		this.committedWorkflowSettingsSnapshot = this.captureWorkflowSettingsSnapshot();
		this.notifySettingsChanged();
		this.applyPendingSettingsChange();
	}

	private captureWorkflowSettingsSnapshot(): {
		pipelines: Pipeline[];
		defaultPipelineName: string;
		kanbanPipelineIds: Map<string, string | null>;
	} {
		return {
			pipelines: this.settings.pipelines.map(pipeline => clonePipeline(pipeline)),
			defaultPipelineName: this.settings.defaultPipelineName,
			kanbanPipelineIds: new Map(
				this.settings.kanbanPresets.map(preset => [preset.id, preset.pipelineId] as const),
			),
		};
	}

	private restoreWorkflowSettingsSnapshot(snapshot: {
		pipelines: Pipeline[];
		defaultPipelineName: string;
		kanbanPipelineIds: Map<string, string | null>;
	}): void {
		this.settings.pipelines = snapshot.pipelines.map(pipeline => clonePipeline(pipeline));
		this.settings.defaultPipelineName = snapshot.defaultPipelineName;
		for (const preset of this.settings.kanbanPresets) {
			if (snapshot.kanbanPipelineIds.has(preset.id)) {
				preset.pipelineId = snapshot.kanbanPipelineIds.get(preset.id) ?? null;
			}
		}
	}
}

function cloneWorkflowKanbanPresets(presets: readonly KanbanPreset[]): KanbanPreset[] {
	return presets.map(preset => {
		const cloned: unknown = JSON.parse(JSON.stringify(preset));
		return cloned as KanbanPreset;
	});
}

interface WorkflowTaxonomyConflictSnapshot {
	pipelines: Pipeline[];
	defaultPipelineName: string;
}

export function buildWorkflowTaxonomyConflictDetails(
	current: WorkflowTaxonomyConflictSnapshot,
	approved: WorkflowTaxonomyConflictSnapshot,
): Array<{ label: string; before: string; after: string }> {
	const details: Array<{ label: string; before: string; after: string }> = [];
	if (current.defaultPipelineName !== approved.defaultPipelineName) {
		details.push({
			label: t('settings', 'default'),
			before: current.defaultPipelineName || '—',
			after: approved.defaultPipelineName || '—',
		});
	}

	const currentById = new Map(current.pipelines.map((pipeline, index) => [pipeline.id, { pipeline, index }]));
	const approvedById = new Map(approved.pipelines.map((pipeline, index) => [pipeline.id, { pipeline, index }]));
	const pipelineIds = [
		...current.pipelines.map(pipeline => pipeline.id),
		...approved.pipelines
			.map(pipeline => pipeline.id)
			.filter(pipelineId => !currentById.has(pipelineId)),
	];
	for (const pipelineId of pipelineIds) {
		const currentEntry = currentById.get(pipelineId);
		const approvedEntry = approvedById.get(pipelineId);
		const before = formatWorkflowTaxonomyConflictPipeline(currentEntry);
		const after = formatWorkflowTaxonomyConflictPipeline(approvedEntry);
		if (before === after) continue;
		details.push({
			label: `${t('settings', 'pipelineRepairPipeline')} ${pipelineId}`,
			before,
			after,
		});
	}

	return details;
}

function formatWorkflowTaxonomyConflictPipeline(
	entry: { pipeline: Pipeline; index: number } | undefined,
): string {
	if (!entry) return '—';
	return `#${entry.index + 1} ${JSON.stringify(entry.pipeline)}`;
}

export function createsNewPipelineIdentityIssue(
	currentPipelines: Pipeline[],
	proposedPipelines: Pipeline[],
): boolean {
	const currentIssueKeys = new Set(
		validatePipelineTaxonomy(currentPipelines).issues
			.filter(issue => !issue.destructive)
			.map(issue => `${issue.code}|${issue.path}|${issue.value ?? ''}`),
	);
	return validatePipelineTaxonomy(proposedPipelines).issues
		.filter(issue => !issue.destructive)
		.some(issue => !currentIssueKeys.has(`${issue.code}|${issue.path}|${issue.value ?? ''}`));
}
