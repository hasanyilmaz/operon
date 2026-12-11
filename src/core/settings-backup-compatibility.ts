import { isMiniCalendarClickActionKey, MINI_CALENDAR_CLICK_ACTION_KEYS, type KeyMapping, type OperonSettings } from '../types/settings';

export const SETTINGS_BACKUP_GROUP_CODEC_VERSION = 1;

export type SettingsBackupSupportClass =
	| 'portable'
	| 'vault-reference'
	| 'device-local-excluded'
	| 'operational-excluded'
	| 'external-resource'
	| 'security-excluded';

export type SettingsBackupProfileGroupId =
	| 'general'
	| 'pipelines'
	| 'priorities'
	| 'system-key-mappings'
	| 'custom-keys'
	| 'filters'
	| 'calendar'
	| 'kanban'
	| 'automations'
	| 'preset-favorites'
	| 'table-global'
	| 'external-calendars';

export type SettingsBackupCompatibilityBucketId = SettingsBackupProfileGroupId | 'excluded';

export type SettingsBackupMergeStrategy = 'replace' | 'merge-by-id' | 'merge-system-overrides' | 'preserve-current';

export interface SettingsBackupGroupDefinition {
	readonly id: SettingsBackupProfileGroupId;
	readonly codecVersion: typeof SETTINGS_BACKUP_GROUP_CODEC_VERSION;
	readonly settingKeys: readonly (keyof OperonSettings)[];
	/**
	 * Reference dependencies are validation contexts, not automatic selection rules.
	 * A dependency may be satisfied by either the imported profile or the target vault.
	 */
	readonly dependencies: readonly SettingsBackupProfileGroupId[];
	readonly mergeStrategy: SettingsBackupMergeStrategy;
	readonly defaultSelected: boolean;
}

export interface SettingsBackupKeyCompatibility {
	readonly support: SettingsBackupSupportClass;
	readonly groups: readonly SettingsBackupCompatibilityBucketId[];
}

/**
 * System mappings retain the current canonical type, sync policy and internal
 * status. Only these user-owned presentation overrides are portable.
 */
export const SETTINGS_BACKUP_SYSTEM_KEY_OVERRIDE_FIELDS = [
	'visiblePropertyName',
	'hideInFileTaskView',
	'icon',
] as const satisfies readonly (keyof KeyMapping)[];

/**
 * This list intentionally names every logical setting. The type assertion below
 * makes adding an OperonSettings property without classifying it a compile error.
 */
export const ALL_OPERON_SETTINGS_BACKUP_KEYS = [
	'settingsVersion',
	'pipelines',
	'defaultPipelineName',
	'priorities',
	'defaultPriority',
	'keyMappings',
	'inlinePropertyDefinitions',
	'filterSets',
	'filterShowSubtasks',
	'filterSubtaskAutoExpandLimit',
	'filterShowOnlyOpenSubtasks',
	'dynamicFileTaskFilterEnabled',
	'dynamicFileTaskFilterPlacement',
	'dynamicFileTaskFilterSubtaskAutoExpandLimit',
	'dynamicFileTaskFilterShowOnlyOpenSubtasks',
	'dynamicSubtasksFilterSubtaskAutoExpandLimit',
	'dynamicSubtasksFilterShowOnlyOpenSubtasks',
	'language',
	'languagePackSubscriptions',
	'timeFormat',
	'dateDisplayFormat',
	'demoWorkspacePromptDismissed',
	'releaseNotesShowOnUpdate',
	'releaseNotesLastShownVersion',
	'checkForUpdatesOnStartup',
	'lastNotifiedReleaseVersion',
	'operonDocsFolder',
	'operonDocsAutoUpdateEnabled',
	'operonDocsLastAutoUpdateVersion',
	'colorPalette',
	'taskCreateDebounceMs',
	'taskDescriptionRequired',
	'assigneesRequired',
	'fileTasksFolder',
	'fileTaskPipelineLocations',
	'moveConvertedNotesToPipelineLocation',
	'fileTaskAutoArchiveEnabled',
	'fileTaskArchiveFolder',
	'fileTaskArchivePipelineLocations',
	'fileTaskArchiveDelaySeconds',
	'fileTaskArchiveOnlyFromFileTasksFolder',
	'fileTaskParentInlineTargetMode',
	'fileTaskParentFileTargetMode',
	'inlineToFileTaskMovePlainCheckboxes',
	'inlineToFileTaskSourceDisposition',
	'inlineTaskSaveMode',
	'inlineTaskUseDailyNote',
	'inlineTaskTargetFile',
	'inlineTaskSpecificFileHeading',
	'inlineTaskHeading',
	'inlineTaskParentInlineTargetMode',
	'inlineTaskParentFileTargetMode',
	'inlineTaskParentFileHeadingKeyword',
	'inlineTaskDailyNoteAddStartDate',
	'inlineTaskDailyNoteAddScheduledDate',
	'autoParentFileTask',
	'autoParentLinkedFileSubtasks',
	'inheritPropertiesOnParentLink',
	'childTaskInheritanceFields',
	'childTaskInheritanceStatusPipelineSource',
	'projectSerialScopes',
	'estimateAutoReallocation',
	'taskCreatorToolbar',
	'taskEditorSections',
	'vaultPropertyIcons',
	'taskEditorPosition',
	'taskEditorFileShowSource',
	'taskEditorInlineShowSource',
	'taskEditorShowLineNumbers',
	'taskEditorHighlightActiveLine',
	'taskEditorWorkflowPickers',
	'taskEditorUseMobileLayout',
	'taskEditorMobileCoreTools',
	'inlineTaskCompactChips',
	'filterTaskCompactChips',
	'kanbanTaskCompactChips',
	'kanbanTaskShowPlayAction',
	'kanbanTaskShowPinAction',
	'kanbanTaskShowNoteAction',
	'kanbanTaskShowSubtaskAction',
	'kanbanTaskShowPlainCheckboxAction',
	'taskFinderFileResultBehavior',
	'taskFinderInlineResultBehavior',
	'taskFinderCompactChips',
	'taskFinderDefaultScope',
	'taskFinderRememberLastScopes',
	'taskFinderSelectedProjectId',
	'taskFinderShortcuts',
	'taskFinderShowRecentModifiedOnOpen',
	'taskFinderRecentModifiedDays',
	'taskFinderVisibleResultCount',
	'taskWikilinkOverlayCompactChips',
	'taskWikilinkOverlayShowPlayAction',
	'taskWikilinkOverlayShowPinAction',
	'taskWikilinkOverlayShowNoteAction',
	'taskWikilinkOverlayShowSubtaskAction',
	'taskWikilinkOverlayShowPlainCheckboxAction',
	'inlineTaskShowSourceAction',
	'filterTaskShowSourceAction',
	'kanbanTaskShowSourceAction',
	'taskWikilinkOverlayShowSourceAction',
	'taskCardShowSourceAction',
	'inlineTaskShowPlayAction',
	'inlineTaskShowPinAction',
	'assigneeImageProperty',
	'inlineTaskShowNoteAction',
	'inlineTaskShowSubtaskAction',
	'inlineTaskShowTasksEmojiConvertIcon',
	'inlineTaskShowPlainCheckboxConvertIcon',
	'inlineTaskOpenCreatorBeforeConversion',
	'filterTaskShowPlayAction',
	'filterTaskShowPinAction',
	'filterTaskShowNoteAction',
	'filterTaskShowSubtaskAction',
	'filterTaskShowPlainCheckboxAction',
	'workspaceTweaksHideScrollbars',
	'workspaceTweaksBackgroundDimming',
	'workspaceTweaksCoreQuickSwitcherOpenBehavior',
	'workspaceTweaksLightboxSizes',
	'statusDockCreatorStartsTimer',
	'statusDockShowSeconds',
	'statusDockShowTimerDial',
	'statusDockTimerDialSize',
	'statusDockVisible',
	'statusDockSections',
	'statusDockClickAction',
	'statusDockMode',
	'statusDockAlignment',
	'statusDockPosition',
	'workspaceTweaksCollapseProperties',
	'workspaceTweaksPropertiesScope',
	'workspaceTweaksPropertiesExcludedFolders',
	'workspaceTweaksCompactSidebarTabIcons',
	'locationMapsAlwaysLightMode',
	'locationPlaceIconPropertyName',
	'locationPlaceColorPropertyName',
	'locationPickerMapDefaultCenter',
	'locationPickerMapDefaultZoom',
	'locationPreviewWidth',
	'locationPreviewHeight',
	'locationPreviewDefaultZoom',
	'locationPreviewMinZoom',
	'locationPreviewMaxZoom',
	'dockHoverOpenDelayMs',
	'floatingAutoCloseSec',
	'inlineRowWidth',
	'inlineRowDefaultMode',
	'inlineExpandedMetadataDensity',
	'inlineBackgroundIntensity',
	'pinnedTasksDesktopSurface',
	'upcomingStatusBarExpiryAction',
	'upcomingStatusBarClickAction',
	'upcomingCountdownDisplay',
	'upcomingDays',
	'upcomingShowAllDayTasks',
	'upcomingDailyGroupOrder',
	'upcomingSidebarSide',
	'upcomingTaskColorSource',
	'upcomingShowStatusBar',
	'pinnedTasksSidebarSide',
	'pinnedTaskSortMode',
	'pinnedTaskItemWidth',
	'pinnedDockPosition',
	'pinnedDockX',
	'pinnedDockY',
	'pinnedDockVisible',
	'pinnedDockCollapsed',
	'pinnedDockLayout',
	'pinnedDockGridCols',
	'pinnedDockDisableOnMobile',
	'mobileGlobalTaskFabEnabled',
	'mobileGlobalTaskFabHideInCalendar',
	'mobileGlobalTaskFabHideInKanban',
	'mobileGlobalTaskFabPosition',
	'pinnedDockAutoCloseEnabled',
	'pinnedDockAutoPin',
	'pinnedDockAutoUnpinFinished',
	'pinnedDockColorSource',
	'leftRailDefaultView',
	'leftRailDefaultFilterViewId',
	'leftRailMaxTabs',
	'rightRailMaxTabs',
	'leftRailViewOrder',
	'rightRailViewOrder',
	'presetFavorites',
	'calendarPresets',
	'calendarDefaultPresetId',
	'calendarWeekStart',
	'externalCalendars',
	'contextualMenuActionAllowlist',
	'contextualMenuActionOrder',
	'contextualMenuSurfaceActionMatrix',
	'contextualMenuOpenDelayMs',
	'contextualMenuMobileEnabled',
	'contextualMenuMobileLongPressMs',
	'contextualMenuMobileTransitionGraceMs',
	'contextualMenuMobileAutoHideMs',
	'calendarInlineTaskHeading',
	'calendarShowHoverAddButton',
	'calendarShowAllDayLane',
	'calendarShowDueMarkers',
	'calendarDefaultScrollHour',
	'calendarInitialScrollMode',
	'calendarDayTitleAction',
	'calendarAutoScrollPastRatio',
	'calendarTimeGridScale',
	'calendarSidebarWidthPx',
	'calendarSidebarCalendarsDefaultExpanded',
	'calendarSidebarShowWeekNumbers',
	'miniCalendarClickAction',
	...MINI_CALENDAR_CLICK_ACTION_KEYS,
	'miniCalendarViewMode',
	'miniCalendarCompact',
	'miniCalendarInfoBar',
	'calendarShowWeekLabelOnFirstDay',
	'calendarSidebarTaskPoolDefaultExpanded',
	'calendarSidebarFinishedTasksDefaultExpanded',
	'calendarTouchTimeGridTaskMoveEnabled',
	'calendarTouchDragLongPressMs',
	'calendarTouchDragCancelDistancePx',
	'calendarMobileEnabled',
	'calendarMobileMaxWidthPx',
	'calendarMobileDefaultView',
	'calendarMobileDefaultSourcePresetId',
	'calendarMobileAgendaEnabled',
	'calendarMobileDayEnabled',
	'calendarMobileTwoDayEnabled',
	'calendarMobileThreeDayEnabled',
	'calendarMobileAgendaSourcePresetId',
	'calendarMobileDaySourcePresetId',
	'calendarMobileTwoDaySourcePresetId',
	'calendarMobileThreeDaySourcePresetId',
	'calendarMobileSlotMinutes',
	'calendarMobileShowProjectedOccurrences',
	'calendarMobileShowExternalCalendars',
	'calendarMobileColorSource',
	'calendarMobileShowDueMarkers',
	'calendarMobileShowAllDayItems',
	'calendarMobileAgendaPastDays',
	'calendarMobileAgendaFutureDays',
	'calendarMobileAgendaShowCompletedItems',
	'calendarMobileAllDayVisibleTaskLimit',
	'calendarMobileShowCompletedItems',
	'kanbanPresets',
	'kanbanDefaultPresetId',
	'taskCardCompactChips',
	'taskCardShowPlayAction',
	'taskCardShowPinAction',
	'taskCardShowNoteAction',
	'taskCardShowSubtaskAction',
	'taskCardShowPlainCheckboxAction',
	'taskCardShowTaskProgress',
	'taskCardShowChips',
	'taskCardShowCheckboxProgress',
	'automationRules',
	'propertyValuePool',
	'canvasPropertyPoolWidth',
	'canvasPropertyPoolRows',
	'canvasTaskPoolWidth',
	'canvasTaskPoolRows',
	'canvasTaskPoolKeepOpen',
	'taskCardWidth',
	'canvasTaskCardWidth',
	'excalidrawTaskCardWidth',
	'taskCardAlign',
	'taskCardWrap',
	'taskCardColorSource',
	'taskCardImageSource',
	'taskCardImageRatio',
	'taskCardItemOrder',
	'kanbanExpandedColumnWidthPx',
	'kanbanCellHeightPx',
	'kanbanMaxVisibleTasksPerCell',
	'kanbanShowHoverAddButton',
	'kanbanTaskShowNotesPreview',
	'kanbanTaskShowSubtaskProgress',
	'kanbanTaskShowPlainCheckboxProgress',
	'kanbanMobileLayoutChromeEnabled',
	'kanbanMobileLayoutMaxWidthPx',
	'kanbanMobileCompactSwimlaneWidthPx',
	'kanbanMobileSwimlaneRailAlwaysVisible',
	'kanbanMobileHorizontalStatusSnapEnabled',
	'tablePresets',
	'tablePresetOrderIds',
	'tablePresetFileBindings',
	'tablePresetFileInitialized',
	'tableDefaultPresetId',
	'tableDefaultFolder',
	'tableEmbedVisibleRows',
	'tableEmbedDefaultWidthPercent',
	'tableShowLineNumbers',
	'tableShowTaskIcon',
	'tableShowTaskDataTypeIcon',
	'tableGanttDefaultSplitPercent',
	'tableGanttDefaultScale',
	'tableGanttDefaultUnitWidthMultiplier',
	'tableGanttDefaultBarColorMode',
	'tableGanttShowToday',
	'tableGanttShowWeekends',
	'tableGanttShowDateStartedMarkers',
	'tableGanttShowDateScheduledMarkers',
	'tableGanttShowDateDueMarkers',
	'tableGanttFocusTodayOnOpen',
	'tableGanttBarClickAction',
	'tableGanttBarRightClickAction',
	'tableGanttOneDayClickBehavior',
	'tableGanttMoveOpenDescendantsWithParent',
	'tableGanttMoveOpenBlockedTasksWithBlocker',
	'indexEventDebounceMs',
	'fullReindexOnStartup',
	'duplicateAlertAutoOpenManager',
	'duplicateAlertDelaySeconds',
	'taskStatsBackfillVersion',
	'taskCreatorDefaultToFileTask',
	'fileTaskAfterCreate',
	'inlineTaskAfterCreate',
	'taskCreatorDefaultFileTemplateId',
	'defaultInlineTaskTemplateId',
	'inlineTaskUseLastTemplateAsDefault',
	'fileTaskUseLastTemplateAsDefault',
	'fileTaskTemplateFolder',
	'excludedFolders',
	'manageDailyNotesWithOperon',
	'dailyNoteFormat',
	'dailyNoteTemplate',
	'dailyNoteFolder',
	'createDailyNotesAsOperonTask',
	'manageWeeklyNotesWithOperon',
	'weeklyNoteFormat',
	'weeklyNoteTemplate',
	'weeklyNoteFolder',
	'createWeeklyNotesAsOperonTask',
	'lastUsedFileTaskTemplateId',
	'defaultEstimateMinutes',
	'trackerHistoryDays',
	'trackerShowStatusBarTimer',
	'trackerSplitSessionsAtMidnight',
	'trackerStopOnObsidianQuit',
	'trackerTaskDescriptionClickAction',
	'flowTimeMode',
	'flowTimeSessionMinutes',
	'flowTimePauseMinutes',
	'flowTimeUseLastSelectedDuration',
	'flowTimeDefaultSessionMinutes',
	'flowTimeShowNumericTimer',
	'flowTimeNotifyOnTargetReached',
	'flowTimePlayReminderSoundOnTargetReached',
	'newOccurrencePosition',
	'fileRepeatDestination',
	'fileRepeatCustomFolder',
	'fileTaskDisplayTitleEnabled',
	'fileTaskDisplayTitleChangeMode',
	'fileTaskFilenameRule',
	'keepInlineTasksWithParent',
	'autoCompleteParentWhenAllChildrenTerminal',
	'cascadeCancelToDescendants',
	'autoExpandParentTaskDateRange',
	'reminderCatchUpWindowMinutes',
	'reminderNoticeDurationSeconds',
	'reminderAutoPinDueTasks',
	'reminderSystemNotificationsEnabled',
	'reminderSoundFilePath',
	'inlineExpandedTaskChips',
	'taskBarSubtasksDefaultExpanded',
	'taskIconClickAction',
	'fallbackTaskIconSource',
	'taskStatusIconColorSource',
	'fallbackStateIcons',
] as const satisfies readonly (keyof OperonSettings)[];

type DeclaredOperonSettingsBackupKey = typeof ALL_OPERON_SETTINGS_BACKUP_KEYS[number];
export type UndeclaredOperonSettingsBackupKey = Exclude<keyof OperonSettings, DeclaredOperonSettingsBackupKey>;
export const OPERON_SETTINGS_BACKUP_KEY_DECLARATION_IS_EXHAUSTIVE:
	[UndeclaredOperonSettingsBackupKey] extends [never] ? true : never = true;

const NON_PORTABLE_SUPPORT_BY_KEY = {
	settingsVersion: 'operational-excluded',
	demoWorkspacePromptDismissed: 'operational-excluded',
	releaseNotesLastShownVersion: 'operational-excluded',
	lastNotifiedReleaseVersion: 'operational-excluded',
	operonDocsLastAutoUpdateVersion: 'operational-excluded',
	taskFinderSelectedProjectId: 'vault-reference',
	statusDockPosition: 'device-local-excluded',
	pinnedDockX: 'device-local-excluded',
	pinnedDockY: 'device-local-excluded',
	pinnedDockVisible: 'device-local-excluded',
	pinnedDockCollapsed: 'device-local-excluded',
	mobileGlobalTaskFabPosition: 'device-local-excluded',
	externalCalendars: 'portable',
	tablePresets: 'external-resource',
	tablePresetOrderIds: 'external-resource',
	tablePresetFileBindings: 'external-resource',
	tablePresetFileInitialized: 'external-resource',
	tableDefaultPresetId: 'external-resource',
	taskStatsBackfillVersion: 'operational-excluded',
	lastUsedFileTaskTemplateId: 'operational-excluded',
	operonDocsFolder: 'vault-reference',
	fileTasksFolder: 'vault-reference',
	fileTaskPipelineLocations: 'vault-reference',
	fileTaskArchiveFolder: 'vault-reference',
	fileTaskArchivePipelineLocations: 'vault-reference',
	inlineTaskTargetFile: 'vault-reference',
	projectSerialScopes: 'vault-reference',
	workspaceTweaksPropertiesExcludedFolders: 'vault-reference',
	taskCreatorDefaultFileTemplateId: 'vault-reference',
	defaultInlineTaskTemplateId: 'vault-reference',
	fileTaskTemplateFolder: 'vault-reference',
	dailyNoteTemplate: 'vault-reference',
	dailyNoteFolder: 'vault-reference',
	weeklyNoteTemplate: 'vault-reference',
	weeklyNoteFolder: 'vault-reference',
	excludedFolders: 'vault-reference',
	fileRepeatCustomFolder: 'vault-reference',
	reminderSoundFilePath: 'vault-reference',
} as const satisfies Partial<Record<keyof OperonSettings, SettingsBackupSupportClass>>;

export type SettingsBackupVaultReferenceKey = {
	[K in keyof typeof NON_PORTABLE_SUPPORT_BY_KEY]:
		typeof NON_PORTABLE_SUPPORT_BY_KEY[K] extends 'vault-reference' ? K : never;
}[keyof typeof NON_PORTABLE_SUPPORT_BY_KEY];

export const SETTINGS_BACKUP_VAULT_REFERENCE_KEYS = Object.freeze(
	Object.entries(NON_PORTABLE_SUPPORT_BY_KEY)
		.filter(([, support]) => support === 'vault-reference')
		.map(([key]) => key as SettingsBackupVaultReferenceKey),
);

const PIPELINE_KEYS = ['pipelines', 'defaultPipelineName'] as const satisfies readonly (keyof OperonSettings)[];
const PRIORITY_KEYS = ['priorities', 'defaultPriority'] as const satisfies readonly (keyof OperonSettings)[];
const KEY_MAPPING_KEYS = ['keyMappings', 'inlinePropertyDefinitions'] as const satisfies readonly (keyof OperonSettings)[];
const FILTER_KEYS = ['filterSets'] as const satisfies readonly (keyof OperonSettings)[];
const FAVORITE_KEYS = ['presetFavorites'] as const satisfies readonly (keyof OperonSettings)[];
const TABLE_GLOBAL_KEYS = [
	'tableDefaultFolder',
	'tableEmbedVisibleRows',
	'tableEmbedDefaultWidthPercent',
	'tableShowLineNumbers',
	'tableShowTaskIcon',
	'tableShowTaskDataTypeIcon',
	'tableGanttDefaultSplitPercent',
	'tableGanttDefaultScale',
	'tableGanttDefaultUnitWidthMultiplier',
	'tableGanttDefaultBarColorMode',
	'tableGanttShowToday',
	'tableGanttShowWeekends',
	'tableGanttShowDateStartedMarkers',
	'tableGanttShowDateScheduledMarkers',
	'tableGanttShowDateDueMarkers',
	'tableGanttFocusTodayOnOpen',
	'tableGanttBarClickAction',
	'tableGanttBarRightClickAction',
	'tableGanttOneDayClickBehavior',
	'tableGanttMoveOpenDescendantsWithParent',
	'tableGanttMoveOpenBlockedTasksWithBlocker',
] as const satisfies readonly (keyof OperonSettings)[];
const CALENDAR_KEYS = [
	'calendarPresets',
	'calendarDefaultPresetId',
	'calendarMobileDefaultSourcePresetId',
	'calendarMobileAgendaSourcePresetId',
	'calendarMobileDaySourcePresetId',
	'calendarMobileTwoDaySourcePresetId',
	'calendarMobileThreeDaySourcePresetId',
] as const satisfies readonly (keyof OperonSettings)[];
const KANBAN_KEYS = ['kanbanPresets', 'kanbanDefaultPresetId'] as const satisfies readonly (keyof OperonSettings)[];
const EXTERNAL_CALENDAR_KEYS = ['externalCalendars'] as const satisfies readonly (keyof OperonSettings)[];

const STRUCTURED_GROUP_KEYS = new Set<keyof OperonSettings>([
	...PIPELINE_KEYS,
	...PRIORITY_KEYS,
	...KEY_MAPPING_KEYS,
	...FILTER_KEYS,
	...CALENDAR_KEYS,
	...KANBAN_KEYS,
	'automationRules',
	...FAVORITE_KEYS,
	...TABLE_GLOBAL_KEYS,
	...EXTERNAL_CALENDAR_KEYS,
]);

function supportForKey(key: keyof OperonSettings): SettingsBackupSupportClass {
	return NON_PORTABLE_SUPPORT_BY_KEY[key as keyof typeof NON_PORTABLE_SUPPORT_BY_KEY] ?? 'portable';
}

function isExcludedSupport(support: SettingsBackupSupportClass): boolean {
	return support === 'device-local-excluded'
		|| support === 'operational-excluded'
		|| support === 'external-resource'
		|| support === 'security-excluded';
}

const EXCLUDED_KEYS = ALL_OPERON_SETTINGS_BACKUP_KEYS.filter(key => isExcludedSupport(supportForKey(key)));
const GENERAL_KEYS = ALL_OPERON_SETTINGS_BACKUP_KEYS.filter(key =>
	!STRUCTURED_GROUP_KEYS.has(key) && !EXCLUDED_KEYS.includes(key)
);

function defineGroup(
	id: SettingsBackupProfileGroupId,
	settingKeys: readonly (keyof OperonSettings)[],
	dependencies: readonly SettingsBackupProfileGroupId[],
	mergeStrategy: SettingsBackupMergeStrategy,
	options: { defaultSelected?: boolean } = {},
): SettingsBackupGroupDefinition {
	return Object.freeze({
		id,
		codecVersion: SETTINGS_BACKUP_GROUP_CODEC_VERSION,
		settingKeys: Object.freeze([...settingKeys]),
		dependencies: Object.freeze([...dependencies]),
		mergeStrategy,
		defaultSelected: options.defaultSelected ?? true,
	});
}

export const SETTINGS_BACKUP_GROUPS = [
	defineGroup('general', GENERAL_KEYS, ['pipelines', 'priorities', 'system-key-mappings', 'custom-keys', 'filters'], 'replace'),
	defineGroup('pipelines', PIPELINE_KEYS, [], 'replace'),
	defineGroup('priorities', PRIORITY_KEYS, [], 'replace'),
	defineGroup('system-key-mappings', ['keyMappings'], [], 'merge-system-overrides'),
	defineGroup('custom-keys', KEY_MAPPING_KEYS, ['system-key-mappings'], 'replace'),
	defineGroup('filters', FILTER_KEYS, ['system-key-mappings', 'custom-keys'], 'replace'),
	defineGroup('calendar', CALENDAR_KEYS, ['filters'], 'replace'),
	defineGroup('kanban', KANBAN_KEYS, ['pipelines', 'filters', 'system-key-mappings', 'custom-keys'], 'replace'),
	defineGroup('automations', ['automationRules'], [], 'replace'),
	defineGroup('preset-favorites', FAVORITE_KEYS, ['filters', 'calendar', 'kanban'], 'replace'),
	defineGroup('table-global', TABLE_GLOBAL_KEYS, [], 'replace'),
	defineGroup('external-calendars', EXTERNAL_CALENDAR_KEYS, [], 'replace'),
] as const satisfies readonly SettingsBackupGroupDefinition[];

/** Keys that a portable profile must preserve from the target unchanged. */
export const SETTINGS_BACKUP_EXCLUDED_BUCKET = Object.freeze({
	id: 'excluded' as const,
	settingKeys: Object.freeze([...EXCLUDED_KEYS]),
	mergeStrategy: 'preserve-current' as const,
});

const GROUPS_BY_SETTING_KEY = buildGroupsBySettingKey();

export const SETTINGS_BACKUP_COMPATIBILITY_BY_KEY = Object.freeze(
	Object.fromEntries(ALL_OPERON_SETTINGS_BACKUP_KEYS.map(key => [
		key,
		Object.freeze({
			support: supportForKey(key),
			groups: Object.freeze(GROUPS_BY_SETTING_KEY.get(key) ?? []),
		}),
	])) as Record<keyof OperonSettings, SettingsBackupKeyCompatibility>,
);

function buildGroupsBySettingKey(): Map<keyof OperonSettings, SettingsBackupCompatibilityBucketId[]> {
	const groupsByKey = new Map<keyof OperonSettings, SettingsBackupCompatibilityBucketId[]>();
	for (const group of SETTINGS_BACKUP_GROUPS) {
		for (const key of group.settingKeys) {
			const groupIds = groupsByKey.get(key) ?? [];
			if (!groupIds.includes(group.id)) groupIds.push(group.id);
			groupsByKey.set(key, groupIds);
		}
	}
	for (const key of SETTINGS_BACKUP_EXCLUDED_BUCKET.settingKeys) {
		const groupIds = groupsByKey.get(key) ?? [];
		groupIds.push(SETTINGS_BACKUP_EXCLUDED_BUCKET.id);
		groupsByKey.set(key, groupIds);
	}
	return groupsByKey;
}

export function getSettingsBackupCompatibilityForKey(
	key: keyof OperonSettings,
): SettingsBackupKeyCompatibility {
	return SETTINGS_BACKUP_COMPATIBILITY_BY_KEY[key];
}

/**
 * Runtime guard for schema drift and hand-edited registries. This should run in
 * focused tests and may also be called before export/import preflight.
 */
export function assertSettingsBackupCompatibilityRegistryExhaustive(settings: OperonSettings): void {
	const declared = new Set<keyof OperonSettings>();
	for (const key of ALL_OPERON_SETTINGS_BACKUP_KEYS) {
		if (declared.has(key)) throw new Error(`Duplicate settings backup compatibility key: ${key}`);
		declared.add(key);
		// Optional UI preferences are deliberately absent until the first explicit edit.
		if (key !== 'vaultPropertyIcons' && key !== 'miniCalendarInfoBar' && key !== 'miniCalendarCompact' && key !== 'miniCalendarViewMode' && key !== 'miniCalendarClickAction' && !isMiniCalendarClickActionKey(key) && key !== 'workspaceTweaksCoreQuickSwitcherOpenBehavior' && key !== 'statusDockCreatorStartsTimer' && key !== 'statusDockShowSeconds' && key !== 'statusDockShowTimerDial' && key !== 'statusDockTimerDialSize' && key !== 'statusDockVisible' && key !== 'statusDockSections' && key !== 'statusDockClickAction' && key !== 'statusDockMode' && key !== 'statusDockAlignment' && key !== 'inlinePropertyDefinitions' && key !== 'propertyValuePool' && key !== 'automationRules' && key !== 'contextualMenuActionOrder' && !(key in settings)) throw new Error(`Runtime settings are missing compatibility key: ${key}`);
		const compatibility = SETTINGS_BACKUP_COMPATIBILITY_BY_KEY[key];
		if (!compatibility || compatibility.groups.length === 0) {
			throw new Error(`Unclassified settings backup compatibility key: ${key}`);
		}
	}

	for (const runtimeKey of Object.keys(settings)) {
		if (!declared.has(runtimeKey as keyof OperonSettings)) {
			throw new Error(`Missing settings backup compatibility key: ${runtimeKey}`);
		}
	}

	const groupIds = new Set<SettingsBackupProfileGroupId>();
	for (const group of SETTINGS_BACKUP_GROUPS) {
		if (groupIds.has(group.id)) throw new Error(`Duplicate settings backup group: ${group.id}`);
		groupIds.add(group.id);
	}
}
