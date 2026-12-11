import type { CustomKeySourceWriter } from '../ui/custom-key-empty-transaction';
import { normalizeStatusDockSections, type StatusDockSection } from '../types/status-dock-sections';
import { propertyIconEditMatches, type PropertyIconEdit } from '../core/property-icons';
import { normalizeTaskIconValue, normalizeVaultPropertyIcons, vaultPropertyIconKey } from '../core/task-icon-value';
import { normalizeTaskEditorSections, type TaskEditorSection } from '../types/task-editor-sections';
import { preserveKanbanOrderForAxisEdit } from '../systems/kanban-axis-state';
import { createKanbanPropertyAccess } from '../core/kanban-axis-properties';
import { getNativePropertyIndex } from '../indexer/native-property-index';
import type { FlowTimeTimerSettings } from '../systems/flow-time-controls';
import type { KanbanPreset } from '../types/kanban';
import { resolveKanbanAxes } from '../core/kanban-axis-model';
import { DEFAULT_STATUS_DOCK_TIMER_DIAL_SIZE, normalizeStatusDockPosition, normalizeStatusDockTimerDialSize, normalizeTaskAfterCreateAction, normalizeFilterSet, type StatusDockPosition } from '../types/settings';
import { withCustomPropertyTypeWriteLock } from '../core/custom-property-type-sync';
import type { CustomKeyReusePreparation } from '../ui/custom-key-type-reuse';
import { resolveInlinePropertyDefinition, cloneInlinePropertyDefinitions, reconcileInlinePropertyDefinitions, retainInlinePropertyDefinition, type InlinePropertyDefinition, type InlinePropertyDefinitions } from '../core/inline-property-definitions';
import { workflowColor, workflowColorDefinition, workflowColorKey, type WorkflowColorChange } from '../core/workflow-color';
import { readAutomationRules, type AutomationRule, type AutomationRulesSettings } from '../core/automation-rules';
import { editPropertyPoolPreferences, resolvePropertyPoolFavorite, type PropertyPoolEdit } from '../core/property-value-pool';
/**
 * Operon storage manager.
 * Handles Obsidian plugin-config storage, JSON persistence, and settings.
 * Based on Spec Section 9.6 Storage Location Contract.
 */

import { App } from 'obsidian';
import { normalizeLightboxSizes, type LightboxSizeProfile, type LightboxSizeAxis } from '../core/lightbox-size';
import type { LocationPickerDefaultChange } from '../core/location-picker-defaults';
import { OperonSettings, DEFAULT_SETTINGS, MINI_CALENDAR_CLICK_ACTION_KEYS, MINI_CALENDAR_CLICK_ACTIONS, migrateSettings, type KeyMapping, type MiniCalendarClickActionKey } from '../types/settings';
import { WriteQueue } from './write-queue';
import { PinnedCache } from './pinned-cache';
import { RepeatSeriesStore } from './repeat-series-store';
import { ExternalCalendarCacheStore } from './external-calendar-cache';
import { FilterStore } from './filter-store';
import { rewriteFilterFolderPaths } from '../core/filter-folder-paths';
import { PipelineStore, PipelineStoreSettings } from './pipeline-store';
import { CalendarPresetStore, CalendarPresetStoreSettings } from './calendar-preset-store';
import { KanbanPresetStore, KanbanPresetStoreSettings } from './kanban-preset-store';
import {
	pickTablePresetProjectionSettings,
	type ReconciledTablePresetFileAuthority,
} from './table-preset-manifest';
import { buildTablePresetAuthorityDataPackage } from './table-preset-authority-package';
import { discoverOperonTableFiles, getOperonTableFilePathKey } from './table-file';
import { sha256HexForStorage } from './storage-sha256';
import {
	overlayKnownDataPackageFieldsPreservingUnknownV1,
	readLooseTablePresetIdV1,
} from './table-preset-manifest-recovery';
import { KanbanOrderStore } from './kanban-order-store';
import { KeyMappingStore } from './key-mapping-store';
import { PriorityStore, PriorityStoreSettings } from './priority-store';
import { ExternalCalendarSourceStore } from './external-calendar-source-store';
import { ContextualMenuStore, ContextualMenuStoreSettings } from './contextual-menu-store';
import { TaskUiPreferenceStore, TaskUiPreferenceStoreSettings } from './task-ui-preference-store';
import { TaskCreationProfileStore, TaskCreationProfileStoreSettings } from './task-creation-profile-store';
import { TaskAutomationPolicyStore, TaskAutomationPolicyStoreSettings } from './task-automation-policy-store';
import { ActiveTrackerStore } from './active-tracker-store';
import { ProjectSerialStore } from './project-serial-store';
import { FieldRenameJournalStore } from './field-rename-journal-store';
import { PeriodicNoteContainerRegistry } from './periodic-note-container-registry';
import {
	enginePerfNow,
	WriteJsonMetrics,
} from '../core/engine-perf';
import { writeTextSafely, type RecoveredStoreWriteOptions } from './storage-file-ops';
import {
	buildOperonDataPackageFromSettings,
	adoptMobileNotificationsIntegration,
	composeOperonSettingsFromDataPackage,
	isUnsupportedTablePresetPackage,
	mergeTaskCreationProfilePreservingUnknownV1,
	mergePinnedTasksPackages,
	OPERON_PINNED_TASK_TOMBSTONE_RETENTION_MS,
	prunePinnedTaskTombstones,
	type OperonDataPackageV1,
	type OperonMobileNotificationsIntegrationAdoption,
	type OperonMobileNotificationsIntegrationV1,
} from './operon-data-package';
import {
	OperonDataPackageStore,
	SettingsWritesSuspendedError,
	type OperonDataPackageReloadStage,
	type OperonDataPackageReloadDiagnostics,
	type OperonPipelineTaxonomyDiagnostics,
	type OperonPluginDataAccess,
	type OperonTablePresetRecoveryDiagnostics,
} from './operon-data-package-store';
import {
	buildOperonStoragePaths,
	type OperonStoragePaths,
} from './operon-storage-paths';
import {
	clonePresetFavorites,
	createDefaultPresetFavorites,
	isPresetFavorite,
	removePresetFavorite,
	togglePresetFavorite,
	type PresetFavoriteKind,
} from '../core/preset-favorites';
import { isSpecialDynamicFilterSetId } from '../core/dynamic-file-task-filter';
import { cloneTablePreset, type TablePreset, type TablePresetProjectionSettings } from '../types/table';
import { getAppLocale } from '../core/obsidian-app';
import {
	buildOperonSettingsBackupSelectedPatchV1,
	computeOperonSettingsBackupSelectedSettingsFingerprintV1,
	computeOperonSettingsBackupSettingsFingerprintV1,
	createOperonSettingsBackupApplyReceiptV1,
	projectOperonSettingsBackupApplyDataPackageV1,
	validateOperonSettingsBackupApplyAcknowledgementV1,
	type OperonSettingsBackupApplyInputV1,
	type OperonSettingsBackupApplyBlockedReasonV1,
	type OperonSettingsBackupApplyReceiptV1,
	type OperonSettingsBackupApplyResultV1,
} from '../core/settings-backup-apply';
import {
	preflightOperonSettingsBackupRestoreV1,
	type OperonSettingsBackupPreflightSummaryV1,
	type OperonSettingsBackupRestorePlanV1,
} from '../core/settings-backup-preflight';
import { sha256HexV1 } from '../agent-runtime/contracts/v1/canonical';
import { canonicalizeOperonSettingsBackupJson } from '../core/settings-backup-format';

export type IndexV8RecoveryMarkerStatus = 'missing' | 'required' | 'invalid' | 'io-error';

const MAX_INDEX_V8_RECOVERY_MARKER_BYTES = 4 * 1024;

export interface OperonStorageOptions extends Partial<OperonPluginDataAccess> {
	pluginId?: string;
	pluginVersion?: string;
	onSettingsWriteBlocked?: () => void;
}

export interface OperonStorageReloadSettingsResult {
	changed: boolean;
	diagnostics: OperonDataPackageReloadDiagnostics;
}

export interface OperonCommittedSettingsBackupSnapshot {
	settings: OperonSettings;
	dataPackageSchemaVersion: OperonDataPackageV1['schemaVersion'];
	settingsVersion: number;
	canonicalWritesSuspended: boolean;
	canonicalWriteSuspensionReason: string | null;
}

export type OperonSettingsBackupUndoResultV1 =
	| { status: 'success'; receiptId: string; blockedReason: null }
	| {
		status: 'partial-user-decision-required';
		receiptId: string;
		blockedReason: null;
		failurePhase: 'runtime-commit' | 'commit-state-unknown';
	}
	| { status: 'blocked'; receiptId: string; blockedReason: 'not-available' | 'stale-target' | 'writes-suspended' }
	| { status: 'failed'; receiptId: string; blockedReason: null };

interface OperonSettingsBackupUndoEntryV1 {
	receiptId: string;
	selectedGroups: OperonSettingsBackupApplyReceiptV1['selectedGroups'];
	previousSettings: OperonSettings;
	expectedSelectedFingerprint: string;
}

function blockedSettingsBackupApply(
	reason: OperonSettingsBackupApplyBlockedReasonV1,
): OperonSettingsBackupApplyResultV1 {
	return { status: 'blocked', receipt: null, blockedReason: reason, failurePhase: null };
}

function failedSettingsBackupApply(
	phase: 'stage' | 'persist' | 'runtime-commit' | 'commit-state-unknown',
): OperonSettingsBackupApplyResultV1 {
	return { status: 'failed', receipt: null, blockedReason: null, failurePhase: phase };
}

function successfulSettingsBackupApply(
	receipt: OperonSettingsBackupApplyReceiptV1,
): OperonSettingsBackupApplyResultV1 {
	return {
		status: receipt.status === 'success-with-migrations' ? 'success-with-migrations' : 'success',
		receipt,
		blockedReason: null,
		failurePhase: null,
	};
}

function compareSettingsBackupRestorePlans(
	expected: OperonSettingsBackupRestorePlanV1,
	current: OperonSettingsBackupRestorePlanV1,
): OperonSettingsBackupApplyBlockedReasonV1 | null {
	if (expected.sourceBodyChecksum !== current.sourceBodyChecksum) return 'source-mismatch';
	if (!settingsBackupVaultReferenceChecksMatch(expected, current)) return 'vault-reference-changed';
	if (expected.targetConfigurationFingerprint !== current.targetConfigurationFingerprint) return 'stale-target';
	if (expected.selectionFingerprint !== current.selectionFingerprint) return 'selection-mismatch';
	if (expected.candidateFingerprint !== current.candidateFingerprint) return 'candidate-mismatch';
	if (expected.planId !== current.planId) return 'acknowledgement-mismatch';
	return null;
}

function compareSettingsBackupRestoreAdmissionIdentity(
	expected: OperonSettingsBackupRestorePlanV1,
	current: OperonSettingsBackupRestorePlanV1,
): OperonSettingsBackupApplyBlockedReasonV1 | null {
	if (expected.sourceBodyChecksum !== current.sourceBodyChecksum) return 'source-mismatch';
	if (!settingsBackupVaultReferenceChecksMatch(expected, current)) return 'vault-reference-changed';
	if (expected.selectionFingerprint !== current.selectionFingerprint) return 'selection-mismatch';
	return null;
}

function settingsBackupVaultReferenceChecksMatch(
	expected: OperonSettingsBackupRestorePlanV1,
	current: OperonSettingsBackupRestorePlanV1,
): boolean {
	return sha256HexV1(canonicalizeOperonSettingsBackupJson(expected.vaultReferenceChecks))
		=== sha256HexV1(canonicalizeOperonSettingsBackupJson(current.vaultReferenceChecks));
}

function pickSettingsBackupApplyCounts(
	summary: OperonSettingsBackupPreflightSummaryV1 | null,
): OperonSettingsBackupApplyReceiptV1['counts'] {
	return {
		added: summary?.added ?? 0,
		removed: summary?.removed ?? 0,
		changed: summary?.changed ?? 0,
		unchanged: summary?.unchanged ?? 0,
		migrated: summary?.migrated ?? 0,
		skipped: summary?.skipped ?? 0,
		conflicts: summary?.conflicts ?? 0,
		unresolved: summary?.unresolved ?? 0,
	};
}

function isCanonicalIsoTimestamp(value: string): boolean {
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
	const parsed = new Date(value);
	return !Number.isNaN(parsed.getTime()) && parsed.toISOString() === value;
}

function buildSettingsBackupUndoTokenId(planId: string, appliedAt: string): string {
	return sha256HexV1(`settings-backup-undo-v1\n${planId}\n${appliedAt}`);
}

function cloneOperonSettings(settings: OperonSettings): OperonSettings {
	return migrateSettings(JSON.parse(JSON.stringify(settings)) as unknown);
}

function cloneOperonSettingsPartial(partial: Partial<OperonSettings>): Partial<OperonSettings> {
	return JSON.parse(JSON.stringify(partial)) as Partial<OperonSettings>;
}

function pickPipelineStoreSettings(settings: OperonSettings): PipelineStoreSettings {
	return {
		pipelines: settings.pipelines,
		defaultPipelineName: settings.defaultPipelineName,
	};
}

function pickCalendarPresetStoreSettings(settings: OperonSettings): CalendarPresetStoreSettings {
	return {
		calendarPresets: settings.calendarPresets,
		calendarDefaultPresetId: settings.calendarDefaultPresetId,
	};
}

function pickKanbanPresetStoreSettings(settings: OperonSettings): KanbanPresetStoreSettings {
	return {
		kanbanPresets: settings.kanbanPresets,
		kanbanDefaultPresetId: settings.kanbanDefaultPresetId,
	};
}

function pickPriorityStoreSettings(settings: OperonSettings): PriorityStoreSettings {
	return {
		priorities: settings.priorities,
		defaultPriority: settings.defaultPriority,
	};
}

function pickContextualMenuStoreSettings(settings: OperonSettings): ContextualMenuStoreSettings {
	return {
		contextualMenuActionAllowlist: settings.contextualMenuActionAllowlist,
		...(settings.contextualMenuActionOrder === undefined ? {} : { contextualMenuActionOrder: settings.contextualMenuActionOrder }),
		contextualMenuSurfaceActionMatrix: settings.contextualMenuSurfaceActionMatrix,
		contextualMenuOpenDelayMs: settings.contextualMenuOpenDelayMs,
		contextualMenuMobileEnabled: settings.contextualMenuMobileEnabled,
		contextualMenuMobileLongPressMs: settings.contextualMenuMobileLongPressMs,
		contextualMenuMobileTransitionGraceMs: settings.contextualMenuMobileTransitionGraceMs,
		contextualMenuMobileAutoHideMs: settings.contextualMenuMobileAutoHideMs,
	};
}

function pickTaskUiPreferenceStoreSettings(settings: OperonSettings): TaskUiPreferenceStoreSettings {
	return {
		taskCreatorToolbar: settings.taskCreatorToolbar,
		taskEditorSections: settings.taskEditorSections,
		taskEditorPosition: settings.taskEditorPosition,
		taskEditorFileShowSource: settings.taskEditorFileShowSource,
		taskEditorInlineShowSource: settings.taskEditorInlineShowSource,
		taskEditorShowLineNumbers: settings.taskEditorShowLineNumbers,
		taskEditorHighlightActiveLine: settings.taskEditorHighlightActiveLine,
		taskEditorWorkflowPickers: settings.taskEditorWorkflowPickers,
		taskEditorUseMobileLayout: settings.taskEditorUseMobileLayout,
		taskEditorMobileCoreTools: settings.taskEditorMobileCoreTools,
		inlineExpandedTaskChips: settings.inlineExpandedTaskChips,
		inlineTaskCompactChips: settings.inlineTaskCompactChips,
		filterTaskCompactChips: settings.filterTaskCompactChips,
		kanbanTaskCompactChips: settings.kanbanTaskCompactChips,
		kanbanTaskShowPlayAction: settings.kanbanTaskShowPlayAction,
		kanbanTaskShowPinAction: settings.kanbanTaskShowPinAction,
		kanbanTaskShowNoteAction: settings.kanbanTaskShowNoteAction,
		kanbanTaskShowSubtaskAction: settings.kanbanTaskShowSubtaskAction,
		kanbanTaskShowPlainCheckboxAction: settings.kanbanTaskShowPlainCheckboxAction,
		taskFinderFileResultBehavior: settings.taskFinderFileResultBehavior,
		taskFinderInlineResultBehavior: settings.taskFinderInlineResultBehavior,
		taskFinderCompactChips: settings.taskFinderCompactChips,
		taskFinderDefaultScope: settings.taskFinderDefaultScope,
		taskFinderRememberLastScopes: settings.taskFinderRememberLastScopes,
		taskFinderSelectedProjectId: settings.taskFinderSelectedProjectId,
		taskFinderShortcuts: settings.taskFinderShortcuts,
		taskWikilinkOverlayCompactChips: settings.taskWikilinkOverlayCompactChips,
		taskWikilinkOverlayShowPlayAction: settings.taskWikilinkOverlayShowPlayAction,
		taskWikilinkOverlayShowPinAction: settings.taskWikilinkOverlayShowPinAction,
		taskWikilinkOverlayShowNoteAction: settings.taskWikilinkOverlayShowNoteAction,
		taskWikilinkOverlayShowSubtaskAction: settings.taskWikilinkOverlayShowSubtaskAction,
		taskWikilinkOverlayShowPlainCheckboxAction: settings.taskWikilinkOverlayShowPlainCheckboxAction,
		inlineTaskShowSourceAction: settings.inlineTaskShowSourceAction,
		filterTaskShowSourceAction: settings.filterTaskShowSourceAction,
		kanbanTaskShowSourceAction: settings.kanbanTaskShowSourceAction,
		taskWikilinkOverlayShowSourceAction: settings.taskWikilinkOverlayShowSourceAction,
		taskCardShowSourceAction: settings.taskCardShowSourceAction,
		inlineTaskShowPlayAction: settings.inlineTaskShowPlayAction,
		inlineTaskShowPinAction: settings.inlineTaskShowPinAction,
		assigneeImageProperty: settings.assigneeImageProperty,
		inlineTaskShowNoteAction: settings.inlineTaskShowNoteAction,
		inlineTaskShowSubtaskAction: settings.inlineTaskShowSubtaskAction,
		filterTaskShowPlayAction: settings.filterTaskShowPlayAction,
		filterTaskShowPinAction: settings.filterTaskShowPinAction,
		filterTaskShowNoteAction: settings.filterTaskShowNoteAction,
		filterTaskShowSubtaskAction: settings.filterTaskShowSubtaskAction,
		filterTaskShowPlainCheckboxAction: settings.filterTaskShowPlainCheckboxAction,
	};
}

function pickTaskCreationProfileStoreSettings(settings: OperonSettings): TaskCreationProfileStoreSettings {
	return {
		taskDescriptionRequired: settings.taskDescriptionRequired,
		assigneesRequired: settings.assigneesRequired,
		fileTasksFolder: settings.fileTasksFolder,
		fileTaskPipelineLocations: settings.fileTaskPipelineLocations.map(rule => ({ ...rule })),
		moveConvertedNotesToPipelineLocation: settings.moveConvertedNotesToPipelineLocation,
		inlineTaskSaveMode: settings.inlineTaskSaveMode,
		inlineTaskUseDailyNote: settings.inlineTaskUseDailyNote,
		inlineTaskTargetFile: settings.inlineTaskTargetFile,
		inlineTaskHeading: settings.inlineTaskHeading,
		inlineTaskSpecificFileHeading: settings.inlineTaskSpecificFileHeading,
		fileTaskParentInlineTargetMode: settings.fileTaskParentInlineTargetMode,
		fileTaskParentFileTargetMode: settings.fileTaskParentFileTargetMode,
		inlineToFileTaskMovePlainCheckboxes: settings.inlineToFileTaskMovePlainCheckboxes,
		inlineToFileTaskSourceDisposition: settings.inlineToFileTaskSourceDisposition,
		inlineTaskParentInlineTargetMode: settings.inlineTaskParentInlineTargetMode,
		inlineTaskParentFileTargetMode: settings.inlineTaskParentFileTargetMode,
		inlineTaskParentFileHeadingKeyword: settings.inlineTaskParentFileHeadingKeyword,
		inlineTaskDailyNoteAddStartDate: settings.inlineTaskDailyNoteAddStartDate,
		inlineTaskDailyNoteAddScheduledDate: settings.inlineTaskDailyNoteAddScheduledDate,
		calendarInlineTaskHeading: settings.calendarInlineTaskHeading,
		autoParentFileTask: settings.autoParentFileTask,
		autoParentLinkedFileSubtasks: settings.autoParentLinkedFileSubtasks,
		inheritPropertiesOnParentLink: settings.inheritPropertiesOnParentLink,
		childTaskInheritanceFields: settings.childTaskInheritanceFields,
		childTaskInheritanceStatusPipelineSource: settings.childTaskInheritanceStatusPipelineSource,
		taskCreatorDefaultToFileTask: settings.taskCreatorDefaultToFileTask,
  fileTaskAfterCreate: settings.fileTaskAfterCreate,
  inlineTaskAfterCreate: settings.inlineTaskAfterCreate,
		taskCreatorDefaultFileTemplateId: settings.taskCreatorDefaultFileTemplateId,
		defaultInlineTaskTemplateId: settings.defaultInlineTaskTemplateId,
		inlineTaskUseLastTemplateAsDefault: settings.inlineTaskUseLastTemplateAsDefault,
		fileTaskUseLastTemplateAsDefault: settings.fileTaskUseLastTemplateAsDefault,

		fileTaskTemplateFolder: settings.fileTaskTemplateFolder,
		manageDailyNotesWithOperon: settings.manageDailyNotesWithOperon,
		dailyNoteFormat: settings.dailyNoteFormat,
		dailyNoteTemplate: settings.dailyNoteTemplate,
		dailyNoteFolder: settings.dailyNoteFolder,
		createDailyNotesAsOperonTask: settings.createDailyNotesAsOperonTask,
		manageWeeklyNotesWithOperon: settings.manageWeeklyNotesWithOperon,
		weeklyNoteFormat: settings.weeklyNoteFormat,
		weeklyNoteTemplate: settings.weeklyNoteTemplate,
		weeklyNoteFolder: settings.weeklyNoteFolder,
		createWeeklyNotesAsOperonTask: settings.createWeeklyNotesAsOperonTask,
		defaultEstimateMinutes: settings.defaultEstimateMinutes,
	};
}

function pickTaskAutomationPolicyStoreSettings(settings: OperonSettings): TaskAutomationPolicyStoreSettings {
	return {
		keepInlineTasksWithParent: settings.keepInlineTasksWithParent,
		autoCompleteParentWhenAllChildrenTerminal: settings.autoCompleteParentWhenAllChildrenTerminal,
		cascadeCancelToDescendants: settings.cascadeCancelToDescendants,
		autoExpandParentTaskDateRange: settings.autoExpandParentTaskDateRange,
		newOccurrencePosition: settings.newOccurrencePosition,
		fileTaskAutoArchiveEnabled: settings.fileTaskAutoArchiveEnabled,
		fileTaskArchiveFolder: settings.fileTaskArchiveFolder,
		fileTaskArchivePipelineLocations: settings.fileTaskArchivePipelineLocations.map(rule => ({ ...rule })),
		fileTaskArchiveDelaySeconds: settings.fileTaskArchiveDelaySeconds,
		fileTaskArchiveOnlyFromFileTasksFolder: settings.fileTaskArchiveOnlyFromFileTasksFolder,
		fileRepeatDestination: settings.fileRepeatDestination,
		fileRepeatCustomFolder: settings.fileRepeatCustomFolder,
		estimateAutoReallocation: false,
		trackerSplitSessionsAtMidnight: settings.trackerSplitSessionsAtMidnight,
		trackerStopOnObsidianQuit: settings.trackerStopOnObsidianQuit,
		reminderCatchUpWindowMinutes: settings.reminderCatchUpWindowMinutes,
		reminderNoticeDurationSeconds: settings.reminderNoticeDurationSeconds,
		reminderAutoPinDueTasks: settings.reminderAutoPinDueTasks,
		reminderSystemNotificationsEnabled: settings.reminderSystemNotificationsEnabled,
		reminderSoundFilePath: settings.reminderSoundFilePath,
	};
}

export function mergeProtectedTablePresetOrder(
	currentIds: readonly string[],
	candidateIds: readonly string[],
	protectedIds: ReadonlySet<string>,
): string[] {
	const merged = [...candidateIds];
	for (const protectedId of currentIds.filter(id => protectedIds.has(id))) {
		if (merged.includes(protectedId)) continue;
		const currentIndex = currentIds.indexOf(protectedId);
		const nextAnchor = currentIds.slice(currentIndex + 1).find(id => merged.includes(id));
		const previousAnchor = [...currentIds.slice(0, currentIndex)].reverse().find(id => merged.includes(id));
		if (nextAnchor) merged.splice(merged.indexOf(nextAnchor), 0, protectedId);
		else if (previousAnchor) merged.splice(merged.indexOf(previousAnchor) + 1, 0, protectedId);
		else merged.push(protectedId);
	}
	return [...new Set(merged)];
}

export class OperonStorage {
	private app: App;
	private writeQueue: WriteQueue;
	private settingsSaveQueue: Promise<void> = Promise.resolve();
	private readonly propertyPoolListeners = new Set<() => void>();
	private propertyPoolSignature = '';

	onPropertyValuePoolChange(listener: () => void): () => void {
		if (!this.propertyPoolListeners.size) this.propertyPoolSignature = this.getPropertyPoolSignature();
		this.propertyPoolListeners.add(listener);
		return () => { this.propertyPoolListeners.delete(listener); };
	}

	private getPropertyPoolSignature(settings = this.dataPackageStore.getSettings(DEFAULT_SETTINGS)): string {
		return JSON.stringify([settings.propertyValuePool, settings.keyMappings, settings.priorities, settings.pipelines, settings.colorPalette]);
	}

	private notifyPropertyPoolChange(): void {
		if (!this.propertyPoolListeners.size) return;
		const signature = this.getPropertyPoolSignature();
		if (signature !== this.getPropertyPoolSignature(this.settings)) return;
		if (signature === this.propertyPoolSignature) return;
		this.propertyPoolSignature = signature;
		for (const listener of [...this.propertyPoolListeners]) {
			try { listener(); } catch (error) { console.error('Operon: Property Value Pool refresh failed', error); }
		}
	}
	private settings: OperonSettings;
	private storagePaths: OperonStoragePaths;
	private dataPackageStore: OperonDataPackageStore;
	private pinnedCache: PinnedCache;
	private repeatSeriesStore: RepeatSeriesStore;
	private externalCalendarCache: ExternalCalendarCacheStore;
	private filterStore: FilterStore;
	private pipelineStore: PipelineStore;
	private calendarPresetStore: CalendarPresetStore;
	private kanbanPresetStore: KanbanPresetStore;
	private kanbanOrderStore: KanbanOrderStore;
	private keyMappingStore: KeyMappingStore;
	private priorityStore: PriorityStore;
	private externalCalendarSourceStore: ExternalCalendarSourceStore;
	private contextualMenuStore: ContextualMenuStore;
	private taskUiPreferenceStore: TaskUiPreferenceStore;
	private taskCreationProfileStore: TaskCreationProfileStore;
	private taskAutomationPolicyStore: TaskAutomationPolicyStore;
	private activeTrackerStore: ActiveTrackerStore;
	private projectSerialStore: ProjectSerialStore;
	private unsupportedTablePresetPackage = false;
	private tablePresetRecovery: OperonTablePresetRecoveryDiagnostics = {
		health: 'ready',
		status: 'not-needed',
		code: null,
		backupPath: null,
		detailCode: null,
	};
	private tablePresetProtectedIds = new Set<string>();
	private tablePresetProtectionInitialized = false;
	private fieldRenameJournalStore: FieldRenameJournalStore;
	private periodicNoteContainerRegistry: PeriodicNoteContainerRegistry;
	private settingsBackupUndoEntries = new Map<string, OperonSettingsBackupUndoEntryV1>();

	constructor(app: App, options: OperonStorageOptions = {}) {
		this.app = app;
		this.writeQueue = new WriteQueue();
		this.storagePaths = buildOperonStoragePaths(this.app.vault.configDir, options.pluginId ?? 'operon');
		const pluginData = options.loadData && options.saveData
			? { loadData: options.loadData, saveData: options.saveData }
			: null;
		this.dataPackageStore = new OperonDataPackageStore(
			this.app.vault.adapter,
			this.storagePaths,
			pluginData,
			async () => {
				const sourceByPath = new Map<string, string>();
				const discovery = await discoverOperonTableFiles(this.app.vault.getFiles(), async file => {
					const source = await this.app.vault.read(file);
					sourceByPath.set(file.path, source);
					return source;
				});
				return await Promise.all(discovery.files.map(async file => {
					const source = sourceByPath.get(file.descriptor.path) ?? '';
					return {
						path: file.path,
						status: file.status,
						presetId: file.preset?.id ?? null,
						claimedPresetId: readLooseTablePresetIdV1(source),
						sourceSha256: await sha256HexForStorage(source),
						mtime: file.descriptor.stat.mtime,
					};
				}));
			},
			options.onSettingsWriteBlocked,
			options.pluginVersion,
		);
		this.settings = { ...DEFAULT_SETTINGS };
		this.pinnedCache = new PinnedCache(
			app,
			this.writeQueue,
		);
		this.pinnedCache.setPackagePersistence({
			getPackage: () => this.dataPackageStore.getDataPackage().state.pinnedTasks,
			updatePackage: async (mutator, canCommit) => {
				let nextPinnedTasksPackage = this.pinnedCache.toPackage();
				const mutate = (dataPackage: OperonDataPackageV1): OperonDataPackageV1 => {
					nextPinnedTasksPackage = mutator(dataPackage.state.pinnedTasks);
					return {
						...dataPackage,
						state: {
							...dataPackage.state,
							pinnedTasks: nextPinnedTasksPackage,
						},
					};
				};
    if (canCommit) await this.dataPackageStore.updateDataPackageCas(mutate, canCommit);
    else await this.dataPackageStore.updateDataPackage(mutate);
				return nextPinnedTasksPackage;
			},
			canPersist: () => this.dataPackageStore.canPersist(),
		});
		this.repeatSeriesStore = new RepeatSeriesStore(
			app,
			this.writeQueue,
			this.storagePaths.state.repeatSeriesPath,
		);
		this.externalCalendarCache = new ExternalCalendarCacheStore(
			app,
			this.writeQueue,
			this.storagePaths.cache.externalCalendarsPath,
		);
		this.filterStore = new FilterStore(app, this.writeQueue);
		this.pipelineStore = new PipelineStore(
			app,
			this.writeQueue,
			pickPipelineStoreSettings(DEFAULT_SETTINGS),
		);
		this.calendarPresetStore = new CalendarPresetStore(
			app,
			this.writeQueue,
			pickCalendarPresetStoreSettings(DEFAULT_SETTINGS),
		);
		this.kanbanPresetStore = new KanbanPresetStore(
			app,
			this.writeQueue,
			pickKanbanPresetStoreSettings(DEFAULT_SETTINGS),
		);
		this.kanbanOrderStore = new KanbanOrderStore(app, this.writeQueue);
		this.keyMappingStore = new KeyMappingStore(app, this.writeQueue);
		this.priorityStore = new PriorityStore(
			app,
			this.writeQueue,
			pickPriorityStoreSettings(DEFAULT_SETTINGS),
		);
		this.externalCalendarSourceStore = new ExternalCalendarSourceStore(app, this.writeQueue);
		this.contextualMenuStore = new ContextualMenuStore(
			app,
			this.writeQueue,
			pickContextualMenuStoreSettings(DEFAULT_SETTINGS),
		);
		this.taskUiPreferenceStore = new TaskUiPreferenceStore(
			app,
			this.writeQueue,
			pickTaskUiPreferenceStoreSettings(DEFAULT_SETTINGS),
		);
		this.taskCreationProfileStore = new TaskCreationProfileStore(
			app,
			this.writeQueue,
			pickTaskCreationProfileStoreSettings(DEFAULT_SETTINGS),
		);
		this.taskAutomationPolicyStore = new TaskAutomationPolicyStore(
			app,
			this.writeQueue,
			pickTaskAutomationPolicyStoreSettings(DEFAULT_SETTINGS),
		);
		this.activeTrackerStore = new ActiveTrackerStore(
			app,
			this.writeQueue,
			this.storagePaths.state.activeTrackersPath,
		);
		this.projectSerialStore = new ProjectSerialStore(
			app,
			this.writeQueue,
			this.storagePaths.state.projectSerialsPath,
		);
		this.fieldRenameJournalStore = new FieldRenameJournalStore(
			app,
			this.writeQueue,
			this.storagePaths.state.fieldRenameJournalPath,
		);
		this.periodicNoteContainerRegistry = new PeriodicNoteContainerRegistry(
			this.app.vault.adapter,
			this.writeQueue,
			this.storagePaths.state.periodicNoteContainersPath,
		);
		this.filterStore.setPackagePersistence(async () => {
			this.settings.filterSets = this.filterStore.getAll();
			await this.saveSettings();
		});
		this.keyMappingStore.setPackagePersistence(async (keyMappings) => {
			await this.enqueueSettingsTransaction(() => this.persistSettings({ forceRecoveredWrite: true }, [], keyMappings));
		});
		this.pipelineStore.setPackagePersistence(async (settings) => {
			await this.updateSettings(settings);
		});
		this.calendarPresetStore.setPackagePersistence(async (settings) => {
			Object.assign(this.settings, settings);
			await this.saveSettings();
		});
		this.kanbanPresetStore.setPackagePersistence(async (settings) => {
			const previousPresets = this.settings.kanbanPresets;
			const previousDefault = this.settings.kanbanDefaultPresetId;
			Object.assign(this.settings, settings);
			try { await this.saveSettings(); }
			catch (error) {
				if (this.settings.kanbanPresets === settings.kanbanPresets) this.settings.kanbanPresets = previousPresets;
				if (this.settings.kanbanDefaultPresetId === settings.kanbanDefaultPresetId) this.settings.kanbanDefaultPresetId = previousDefault;
				throw error;
			}
		});
		this.kanbanOrderStore.setPackagePersistence(async (order, canCommit) => {
   if (!canCommit) { await this.saveSettings(); return; }
   const expected = JSON.stringify(this.dataPackageStore.getDataPackage().views.kanbanOrder);
   await this.enqueueSettingsTransaction(async () => {
    await this.dataPackageStore.updateDataPackageCas(current => {
     if (JSON.stringify(current.views.kanbanOrder) !== expected) throw new Error('Kanban order changed');
     return { ...current, views: { ...current.views, kanbanOrder: order } };
    }, canCommit);
    this.kanbanOrderStore.loadFromPackage(this.dataPackageStore.getDataPackage().views.kanbanOrder);
   });
		});
		this.priorityStore.setPackagePersistence(async (settings) => {
			Object.assign(this.settings, settings);
			await this.saveSettings();
		});
		this.externalCalendarSourceStore.setPackagePersistence(async (sources) => {
			this.settings.externalCalendars = sources;
			await this.saveSettings();
		});
		this.contextualMenuStore.setPackagePersistence(async (settings) => {
			Object.assign(this.settings, settings);
			await this.saveSettings();
		});
		this.taskUiPreferenceStore.setPackagePersistence(async (settings) => {
			Object.assign(this.settings, settings);
			await this.saveSettings();
		});
		this.taskCreationProfileStore.setPackagePersistence(async (settings) => {
			Object.assign(this.settings, settings);
			await this.saveSettings();
		});
		this.taskAutomationPolicyStore.setPackagePersistence(async (settings) => {
			Object.assign(this.settings, settings);
			await this.saveSettings();
		});
	}

	/**
	 * Narrow host-owned persistence seam for Developer API grants. The
	 * controller receives no direct adapter or plugin-data access.
	 */
	canPersistSettings(): boolean {
		return this.dataPackageStore.canPersist();
	}

	getDeveloperApiGrantDataStore(): Pick<
		OperonDataPackageStore,
		'canPersist' | 'getDataPackage' | 'updateDataPackage'
	> {
		return this.dataPackageStore;
	}

	/**
	 * Initialize storage: create plugin-config folders, load settings package, then load state/cache.
	 */
	async initialize(): Promise<void> {
		const { dataPackage, loadedExistingPinnedTasksPackage, unsupportedTablePresetPackage, tablePresetRecovery } = await this.dataPackageStore.initialize(
			DEFAULT_SETTINGS,
			getAppLocale(this.app),
		);
		this.unsupportedTablePresetPackage = unsupportedTablePresetPackage;
		this.tablePresetRecovery = tablePresetRecovery;
		await this.hydrateFromDataPackage(dataPackage);
		if (this.unsupportedTablePresetPackage) return;
		await this.ensureCanonicalFolders();
		await this.pinnedCache.load({ preferPackage: loadedExistingPinnedTasksPackage });
		await this.saveSettings({ forceRecoveredWrite: false });
		await this.activeTrackerStore.load();
		await this.repeatSeriesStore.load();
		await this.projectSerialStore.load();
		await this.fieldRenameJournalStore.load();
		await this.periodicNoteContainerRegistry.load();
		await this.externalCalendarCache.load();
	}

	/**
	 * Ensure the plugin config directory structure exists.
	 */
	private async ensureCanonicalFolders(): Promise<void> {
		await this.ensureFolder(this.storagePaths.pluginDir);
		await this.ensureFolder(`${this.storagePaths.pluginDir}/state`);
		await this.ensureFolder(`${this.storagePaths.pluginDir}/runtime`);
		await this.ensureFolder(`${this.storagePaths.pluginDir}/cache`);
	}

	private async ensureFolder(path: string): Promise<void> {
		const adapter = this.app.vault.adapter;
		const segments = path.split('/').filter(Boolean);
		let current = '';
		for (const segment of segments) {
			current = current ? `${current}/${segment}` : segment;
			if (!(await adapter.exists(current))) {
				await adapter.mkdir(current);
			}
		}
	}

	// --- Settings ---

	/**
	 * Load settings from the canonical data package.
	 */
	async loadSettings(): Promise<OperonSettings> {
		return this.settings;
	}

	/**
	 * Save current settings to the canonical data package.
	 */
	async saveSettings(_options: RecoveredStoreWriteOptions = { forceRecoveredWrite: true }): Promise<void> {
		const run = this.settingsSaveQueue.then(() => this.persistSettings(_options));
		this.settingsSaveQueue = run.catch(() => {});
		await run;
	}

	/** Retarget only saved filter conditions after an Obsidian folder rename. */
	async renameSavedFilterFolders(renames: ReadonlyMap<string, string>, active: () => boolean): Promise<boolean> {
		if (renames.size === 0) return false;
		return this.enqueueSettingsTransaction(async () => {
			if (!active()) return false;
			const previous = this.dataPackageStore.getDataPackage().views.filters;
			const itemsById = { ...previous.itemsById };
			const expected = new Map<string, string>();
			for (const [id, filter] of Object.entries(previous.itemsById)) {
				const normalized = normalizeFilterSet(filter);
				if (!normalized || normalized.id !== id) continue;
				const updated = rewriteFilterFolderPaths(filter, renames);
				if (updated === filter) continue;
				const current = this.filterStore.getById(id);
				const baseline = JSON.stringify(normalized);
				if (JSON.stringify(current) !== baseline) throw new Error('Saved filter changed before folder rename could be applied');
				expected.set(id, baseline);
				itemsById[id] = updated;
			}
			if (expected.size === 0) return false;
			const canCommit = () => active() && Array.from(expected).every(([id, baseline]) =>
				JSON.stringify(this.filterStore.getById(id)) === baseline);
			await this.dataPackageStore.updateDataPackageCas(current => {
				if (JSON.stringify(current.views.filters) !== JSON.stringify(previous)) throw new Error('Saved filters changed during folder rename');
				return { ...current, views: { ...current.views, filters: { ...current.views.filters, itemsById } } };
			}, canCommit);
			this.filterStore.publishFolderRenames(expected.keys(), renames);
			this.settings.filterSets = this.filterStore.getAll();
			return true;
		});
	}

 private customKeySourceWriter: CustomKeySourceWriter | undefined;
 setCustomKeySourceWriter(writer: CustomKeySourceWriter): void { this.customKeySourceWriter = writer; }

 /** Publish custom mapping and surface preferences only after one successful settings write. */
 async saveCustomKeyMapping(mapping: KeyMapping, options: {
  remove?: boolean;
  surfaces?: (settings: OperonSettings, mapping: KeyMapping) => void;
  onCommittedWarning?: (message: string) => void;
  prepare?: (settings: OperonSettings, writeSource?: CustomKeySourceWriter) => Promise<CustomKeyReusePreparation | undefined>;
 } = {}): Promise<void> {
  await this.enqueueSettingsTransaction(() => withCustomPropertyTypeWriteLock(this.app, async () => {
   const current = this.getSettings({ committedMappings: true });
   const expectedMappings = JSON.stringify(this.settings.keyMappings);
   const expectedDefinitions = JSON.stringify(this.settings.inlinePropertyDefinitions);
   const existing = current.keyMappings.find(item => item.canonicalKey.toLowerCase() === mapping.canonicalKey.toLowerCase());
   if (options.remove ? !existing || existing.isSystem !== false || JSON.stringify(existing) !== JSON.stringify(mapping) : !!existing) throw new Error('Custom key settings changed. Please try again.');
   const next = structuredClone(current);
   const added = { ...mapping };
   next.keyMappings = options.remove ? next.keyMappings.filter(item => item.canonicalKey !== mapping.canonicalKey) : [...next.keyMappings, added];
   if (!options.remove) options.surfaces?.(next, added);
   const patch: Partial<OperonSettings> = {};
   for (const key of Object.keys(next) as (keyof OperonSettings)[]) if (JSON.stringify(next[key]) !== JSON.stringify(current[key])) Object.assign(patch, { [key]: next[key] });
   const submitted = new Map(Object.keys(patch).map(key => [key, this.settings[key as keyof OperonSettings]]));
   const settingsUnchanged = this.dataPackageStore.captureSettingsRollbackGuard();
   let prepared: CustomKeyReusePreparation | undefined;
   try {
    prepared = options.remove ? undefined : await options.prepare?.(current, this.customKeySourceWriter);
    const canCommit = () => JSON.stringify(this.settings.keyMappings) === expectedMappings && JSON.stringify(this.settings.inlinePropertyDefinitions) === expectedDefinitions
     && [...submitted].every(([key,value]) => this.settings[key as keyof OperonSettings] === value) && (prepared?.isCurrent() ?? true);
    await this.persistSettings({ forceRecoveredWrite: true }, [], next.keyMappings, true, patch, canCommit, prepared?.definitions);
    // A recovery-record failure must not turn a committed setting into a failed add.
    try { await prepared?.complete?.(); }
    catch (error) {
     const message = `Custom property was saved, but its recovery record could not be completed: ${error instanceof Error ? error.message : String(error)}`;
     if (options.onCommittedWarning) options.onCommittedWarning(message);
     else console.warn(message);
    }
   } catch (error) {
    if (prepared) {
     if (await settingsUnchanged()) await prepared.rollback();
     else await prepared.recordUncertainSettings?.();
    }
    throw error;
   } finally { prepared?.dispose(); }
  }), true);
 }

	/** Persist source interpretation before the caller writes a typed inline value. */
	async ensureInlinePropertyDefinitions(entries: readonly InlinePropertyDefinition[], canCommit: () => boolean = () => true): Promise<InlinePropertyDefinitions> {
		return this.enqueueSettingsTransaction(async () => {
			await this.persistSettings({ forceRecoveredWrite: true }, entries, undefined, false, {}, canCommit);
			const definitions = this.getCommittedInlinePropertyDefinitions();
			if (!definitions) throw new Error('Missing property definitions');
			return definitions;
		});
	}

	/** Runtime creation may register only the definitions approved in its journal. */
	async registerRuntimeInlinePropertyDefinitions(entries: readonly InlinePropertyDefinition[], canCommit: () => boolean): Promise<InlinePropertyDefinitions> {
		return this.enqueueSettingsTransaction(async () => {
			const submitted = this.settings.inlinePropertyDefinitions;
			const expectedMappings = JSON.stringify(this.settings.keyMappings);
			const expectedDefinitions = JSON.stringify(this.getCommittedInlinePropertyDefinitions());
			const current = () => canCommit() && JSON.stringify(this.settings.keyMappings) === expectedMappings
				&& JSON.stringify(this.settings.inlinePropertyDefinitions) === expectedDefinitions;
			if (!current()) throw new Error('Native property settings changed before registration.');
			await this.dataPackageStore.updateDataPackageCas(pkg => {
				const mappings = [...pkg.taxonomy.keyMappings.system, ...pkg.taxonomy.keyMappings.custom];
				if (JSON.stringify(mappings) !== expectedMappings || JSON.stringify(pkg.taxonomy.inlinePropertyDefinitions) !== expectedDefinitions) throw new Error('Committed property settings changed before registration.');
				let definitions = cloneInlinePropertyDefinitions(pkg.taxonomy.inlinePropertyDefinitions);
				for (const entry of entries) {
					const resolved = resolveInlinePropertyDefinition(entry.sourceName, entry.type, mappings, definitions);
					if (resolved.encoding !== entry.encoding) throw new Error('Native property interpretation changed.');
					definitions = retainInlinePropertyDefinition(definitions, entry);
				}
				// Use the already-existing typed-property package version and its backup-before-write path.
				return { ...pkg, schemaVersion: 3, taxonomy: { ...pkg.taxonomy, inlinePropertyDefinitions: definitions } };
			}, current);
			const definitions = this.getCommittedInlinePropertyDefinitions();
			if (!definitions) throw new Error('Missing committed native property definitions.');
			if (this.settings.inlinePropertyDefinitions === submitted) this.settings.inlinePropertyDefinitions = cloneInlinePropertyDefinitions(definitions);
			this.notifyPropertyPoolChange();
			return definitions;
		});
	}

	/** Record only verified Creator success, preserving preferences changed during submission. */
	async saveTaskCreatorTemplateUsage(change: { createType: 'inline' | 'file'; templateId: string; enabledAtSubmit: boolean; expectedDefaultId: string | null }): Promise<void> {
		await this.enqueueSettingsTransaction(async () => {
			const defaultKey = change.createType === 'inline' ? 'defaultInlineTaskTemplateId' : 'taskCreatorDefaultFileTemplateId';
			const toggleKey = change.createType === 'inline' ? 'inlineTaskUseLastTemplateAsDefault' : 'fileTaskUseLastTemplateAsDefault';
			const eligible = () => change.enabledAtSubmit && this.settings[toggleKey] && this.settings[defaultKey] === change.expectedDefaultId;
			const learn = eligible() && this.settings[defaultKey] !== change.templateId;
			const patch: Partial<OperonSettings> = {};
			if (this.settings.lastUsedFileTaskTemplateId !== change.templateId) patch.lastUsedFileTaskTemplateId = change.templateId;
			if (learn) Object.assign(patch, { [defaultKey]: change.templateId });
			if (!Object.keys(patch).length) return;
			const canCommit = () => !learn || eligible();
			try {
				await this.persistSettings({ forceRecoveredWrite: true }, [], undefined, false, patch, canCommit);
			} catch (error) {
				if (!canCommit()) return;
				throw error;
			}
		});
	}

	async saveFlowTimeTimerSettings(expected: Partial<FlowTimeTimerSettings>, values: Partial<FlowTimeTimerSettings>): Promise<void> {
		await this.enqueueSettingsTransaction(async () => {
			const canCommit = () => (
				(expected.flowTimeSessionMinutes === undefined || this.settings.flowTimeSessionMinutes === expected.flowTimeSessionMinutes)
				&& (expected.flowTimeMode === undefined || this.settings.flowTimeMode === expected.flowTimeMode)
			);
			const update = (current: OperonDataPackageV1): OperonDataPackageV1 => ({
				...current,
				settings: { ...current.settings, ...values },
			});
			if (this.tablePresetRecovery.health === 'degraded') {
				await this.dataPackageStore.updateDataPackageCas(update, canCommit);
			} else {
				await this.dataPackageStore.updateDataPackage(update, canCommit);
			}
			// Preserve newer in-memory edits if one arrived during write verification.
			for (const key of ['flowTimeMode', 'flowTimeSessionMinutes'] as const) {
				if (values[key] !== undefined && this.settings[key] === expected[key]) Object.assign(this.settings, { [key]: values[key] });
			}
		});
	}

	/** A command with no explicit value inverts the latest committed visibility. */
	saveStatusDockVisibility(visible?: boolean): Promise<void> {
		return this.saveStatusDockBooleanPreference('statusDockVisible', visible);
	}

	saveStatusDockTimerPreference(key: 'statusDockCreatorStartsTimer' | 'statusDockShowSeconds' | 'statusDockShowTimerDial', enabled: boolean): Promise<void> {
		return this.saveStatusDockBooleanPreference(key, enabled);
	}

	private async saveStatusDockBooleanPreference(key: 'statusDockVisible' | 'statusDockCreatorStartsTimer' | 'statusDockShowSeconds' | 'statusDockShowTimerDial', value?: boolean): Promise<void> {
		const fields = { statusDockVisible: 'visible', statusDockCreatorStartsTimer: 'creatorStartsTimer', statusDockShowSeconds: 'showSeconds', statusDockShowTimerDial: 'showTimerDial' } as const;
		const field = fields[key];
		await this.enqueueSettingsTransaction(async () => {
			const expected = this.settings[key];
			const enabled = expected ?? (key === 'statusDockVisible' || key === 'statusDockCreatorStartsTimer');
			const next = value ?? !enabled;
			if (next === enabled) return;
			await this.dataPackageStore.updateDataPackageCas(current => {
				const stored = current.ui.statusDock?.[field];
				if ((typeof stored === 'boolean' ? stored : undefined) !== expected) throw new Error('Status dock preference changed on disk');
				return { ...current, ui: { ...current.ui, statusDock: { ...current.ui.statusDock, [field]: next } } };
			}, () => this.settings[key] === expected);
			this.settings[key] = next;
		});
	}

	async saveStatusDockTimerDialSize(value: unknown): Promise<void> {
		const size = normalizeStatusDockTimerDialSize(value);
		if (size === undefined) throw new Error('Invalid Status Dock timer dial size');
		await this.enqueueSettingsTransaction(async () => {
			const expected = this.settings.statusDockTimerDialSize;
			if ((expected ?? DEFAULT_STATUS_DOCK_TIMER_DIAL_SIZE) === size) return;
			const matches = () => this.settings.statusDockTimerDialSize === expected;
			await this.dataPackageStore.updateDataPackageCas(pkg => {
				if (normalizeStatusDockTimerDialSize(pkg.ui.statusDock?.timerDialSize) !== expected) throw new Error('Status Dock timer dial size changed on disk');
				return { ...pkg, ui: { ...pkg.ui, statusDock: { ...pkg.ui.statusDock, timerDialSize: size } } };
			}, matches);
			if (matches()) this.settings.statusDockTimerDialSize = size;
		});
	}

	async saveStatusDockSections(change: (current: StatusDockSection[]) => StatusDockSection[]): Promise<void> {
  await this.enqueueSettingsTransaction(async () => {
   const current = normalizeStatusDockSections(this.settings.statusDockSections);
   const expected = JSON.stringify(current);
   const next = normalizeStatusDockSections(change(current));
   if (JSON.stringify(next) === expected) return;
   const matches = () => JSON.stringify(normalizeStatusDockSections(this.settings.statusDockSections)) === expected;
   await this.dataPackageStore.updateDataPackageCas(pkg => {
    if (JSON.stringify(normalizeStatusDockSections(pkg.ui.statusDock?.sections)) !== expected) throw new Error('Status dock sections changed on disk');
    return { ...pkg, ui: { ...pkg.ui, statusDock: { ...pkg.ui.statusDock, sections: next } } };
   }, matches);
   this.settings.statusDockSections = next;
  });
 }

 async saveTaskEditorSections(change: (current: TaskEditorSection[], mappings: readonly KeyMapping[]) => TaskEditorSection[]): Promise<void> {
  await this.enqueueSettingsTransaction(async () => {
   const current = normalizeTaskEditorSections(this.settings.taskEditorSections);
   const expected = JSON.stringify(current);
   const next = normalizeTaskEditorSections(change(current, this.settings.keyMappings));
   if (JSON.stringify(next) === expected) return;
   const same = (sections: unknown) => JSON.stringify(normalizeTaskEditorSections(sections)) === expected;
   await this.dataPackageStore.updateDataPackageCas(pkg => {
    const preferences = pkg.ui.taskUiPreferences;
    if (!same(preferences.taskEditorSections)) throw new Error('Task Editor sections changed on disk');
    return { ...pkg, ui: { ...pkg.ui, taskUiPreferences: { ...preferences, taskEditorSections: next } } };
   }, () => same(this.settings.taskEditorSections));
   this.settings.taskEditorSections = next;
  });
 }

	async savePropertyIcon(edit: PropertyIconEdit, iconValue: string): Promise<boolean> {
		const icon = normalizeTaskIconValue(iconValue) || edit.defaultIcon || '';
		const ref = edit.ref;
		const matches = () => propertyIconEditMatches(this.settings, edit);
		const updateMapping = (mapping: KeyMapping): KeyMapping => {
			return { ...mapping, icon };
		};
		const updateVaultIcons = (icons: OperonSettings['vaultPropertyIcons'], name: string): Record<string, string> => {
			const entries = icons && typeof icons === 'object' && !Array.isArray(icons) ? Object.entries(icons) : [];
			const updated = entries.filter(([key]) => vaultPropertyIconKey(key) !== name);
			if (icon) updated.push([name, icon]);
			return Object.fromEntries(updated);
		};
		return this.enqueueSettingsTransaction(async () => {
			if (!matches()) throw new Error('Property icon target changed before save');
			if (icon === edit.icon) return false;
			await this.dataPackageStore.updateDataPackageCas(pkg => {
				const taxonomy = pkg.taxonomy;
				const mappings = [...taxonomy.keyMappings.system, ...taxonomy.keyMappings.custom];
				const preferences = pkg.ui.taskUiPreferences;
				const vaultPropertyIcons = normalizeVaultPropertyIcons(preferences.vaultPropertyIcons);
				if (!propertyIconEditMatches({ keyMappings: mappings, vaultPropertyIcons }, edit)) {
					throw new Error('Property icon target changed on disk');
				}
				if (ref.kind === 'vault') {
					const next = { ...preferences, vaultPropertyIcons: updateVaultIcons(preferences.vaultPropertyIcons, ref.name) };
					return { ...pkg, ui: { ...pkg.ui, taskUiPreferences: next } };
				}
				const keyMappings = { ...taxonomy.keyMappings };
				for (const group of ['system', 'custom'] as const) {
					keyMappings[group] = keyMappings[group].map(mapping => mapping.canonicalKey === ref.key ? updateMapping(mapping) : mapping);
				}
				return { ...pkg, taxonomy: { ...taxonomy, keyMappings } };
			}, matches);
			if (ref.kind === 'vault') {
				this.settings.vaultPropertyIcons = updateVaultIcons(this.settings.vaultPropertyIcons, ref.name);
			} else {
				this.settings.keyMappings = this.settings.keyMappings.map(mapping => mapping.canonicalKey === ref.key ? updateMapping(mapping) : mapping);
				this.keyMappingStore.loadFromPackage(this.dataPackageStore.getDataPackage().taxonomy.keyMappings);
			}
			return true;
		}, ref.kind === 'mapped');
	}

 /** Explicit dock/settings actions only; serialized, narrow CAS with no optimistic mutation. */
	async saveStatusDockPreference(key: 'statusDockMode' | 'statusDockAlignment' | 'statusDockClickAction', value: string): Promise<void> {
		const field = key === 'statusDockClickAction' ? 'clickAction' : key === 'statusDockMode' ? 'mode' : 'alignment';
		const allowed = key === 'statusDockClickAction' ? ['source', 'source-and-editor', 'editor'] : key === 'statusDockMode' ? ['compact', 'detailed'] : ['left', 'center', 'right'];
		if (!allowed.includes(value)) throw new Error('Invalid status dock preference');
		const expected = this.settings[key];
		await this.enqueueSettingsTransaction(async () => {
			const matches = () => this.settings[key] === expected;
			if (!matches()) throw new Error('Status dock preference changed; refresh before saving');
			await this.dataPackageStore.updateDataPackageCas(current => {
				const stored = current.ui.statusDock?.[field];
				if ((allowed.includes(stored ?? '') ? stored : undefined) !== expected) throw new Error('Status dock preference changed on disk');
				return { ...current, ui: { ...current.ui, statusDock: { ...current.ui.statusDock, [field]: value } } };
			}, matches);
			Object.assign(this.settings, { [key]: value });
		});
	}

	async saveStatusDockPosition(position: StatusDockPosition | null): Promise<void> {
		const next = normalizeStatusDockPosition(position);
		if (position !== null && next === null) throw new Error('Invalid Status Dock position');
		await this.enqueueSettingsTransaction(async () => {
			const expected = this.settings.statusDockPosition;
			if (next?.x === expected?.x && next?.y === expected?.y) return;
			await this.dataPackageStore.updateDataPackageCas(current => {
				const stored = normalizeStatusDockPosition(current.ui.statusDock?.position);
				if (stored?.x !== expected?.x || stored?.y !== expected?.y) {
					throw new Error('Status Dock position changed on disk');
				}
				const ui = { ...current.ui };
				const statusDock = { ...ui.statusDock };
				if (next) statusDock.position = next;
				else delete statusDock.position;
				if (Object.keys(statusDock).length) ui.statusDock = statusDock;
				else delete ui.statusDock;
				return { ...current, ui };
			}, () => this.settings.statusDockPosition === expected);
			this.settings.statusDockPosition = next;
		});
	}

	async saveMiniCalendarClickAction(key: MiniCalendarClickActionKey, value: string): Promise<void> {
		await this.saveMiniCalendarPreference(key, value);
	}
	async saveMiniCalendarViewMode(value: string): Promise<void> {
		await this.saveMiniCalendarPreference('miniCalendarViewMode', value);
	}
	async saveMiniCalendarCompact(value: boolean): Promise<void> {
		await this.saveMiniCalendarPreference('miniCalendarCompact', value);
	}
	async saveMiniCalendarInfoBar(value: boolean): Promise<void> {
		await this.saveMiniCalendarPreference('miniCalendarInfoBar', value);
	}
	/** Publish a single preference only after its serialized, narrow CAS succeeds. */
	private async saveMiniCalendarPreference(key: MiniCalendarClickActionKey | 'miniCalendarViewMode' | 'miniCalendarCompact' | 'miniCalendarInfoBar', value: string | boolean): Promise<void> {
		const allowed: readonly (string | boolean)[] = key === 'miniCalendarCompact' || key === 'miniCalendarInfoBar' ? [true, false] : key === 'miniCalendarViewMode' ? ['continuous', 'month'] : MINI_CALENDAR_CLICK_ACTIONS;
		if (!allowed.includes(value)) throw new Error('Invalid Mini Calendar preference');
		await this.enqueueSettingsTransaction(async () => {
			const expected = this.settings[key];
			const matches = () => this.settings[key] === expected;
			await this.dataPackageStore.updateDataPackageCas(current => {
				const stored = current.settings[key];
				if ((allowed.includes(stored ?? '') ? stored : undefined) !== expected) throw new Error('Mini Calendar preference changed on disk');
				return { ...current, settings: { ...current.settings, [key]: value } };
			}, matches);
			Object.assign(this.settings, { [key]: value });
		});
	}

	async saveLightboxSize(profile: LightboxSizeProfile, axis: LightboxSizeAxis, value: number): Promise<void> {
  await this.enqueueSettingsTransaction(async () => {
   const sizes = normalizeLightboxSizes(this.settings.workspaceTweaksLightboxSizes);
   const next = normalizeLightboxSizes({ [profile]: { [axis]: value } })[profile]?.[axis];
   if (next === undefined || sizes[profile]?.[axis] === next) return;
   sizes[profile] = { ...sizes[profile], [axis]: next };
   await this.persistSettings({ forceRecoveredWrite: true }, [], undefined, false, { workspaceTweaksLightboxSizes: sizes });
  });
 }

	async saveLocationPickerDefault(change: LocationPickerDefaultChange): Promise<void> {
		// Menu coordinates are normalized at its boundary; Settings retains its existing text rules.
		await this.enqueueSettingsTransaction(async () => {
			const key = change.kind === 'center' ? 'locationPickerMapDefaultCenter' : 'locationPickerMapDefaultZoom';
			const previous = this.settings[key];
			if (previous === change.value) return;
			Object.assign(this.settings, { [key]: change.value });
			try {
				await this.persistSettings({ forceRecoveredWrite: true });
			} catch (error) {
				if (this.settings[key] === change.value) Object.assign(this.settings, { [key]: previous });
				throw error;
			}
		});
	}

	async reconcileTablePresetFileAuthority(
		authority: ReconciledTablePresetFileAuthority,
		availablePresets: readonly TablePreset[],
	): Promise<void> {
		await this.enqueueSettingsTransaction(async () => {
			const previous = {
				tablePresets: this.settings.tablePresets.map(cloneTablePreset),
				tablePresetOrderIds: [...this.settings.tablePresetOrderIds],
				tablePresetFileBindings: this.settings.tablePresetFileBindings.map(binding => ({ ...binding })),
				tablePresetFileInitialized: this.settings.tablePresetFileInitialized,
				tableDefaultPresetId: this.settings.tableDefaultPresetId,
			};
			const presetsById = new Map(availablePresets.map(preset => [preset.id, preset]));
			this.settings.tablePresets = authority.presetIds.flatMap(id => {
				const preset = presetsById.get(id);
				return preset ? [cloneTablePreset(preset)] : [];
			});
			this.settings.tablePresetOrderIds = [...authority.presetIds];
			this.settings.tablePresetFileBindings = authority.fileBindings.map(binding => ({ ...binding }));
			this.settings.tablePresetFileInitialized = authority.initialized;
			this.settings.tableDefaultPresetId = authority.tableDefaultPresetId;
			// Discovery is not a user deletion. Favorites survive unavailable files;
			// explicit preset deletion already removes its own favorite.

			try {
				await this.dataPackageStore.updateDataPackageCas(currentPackage => buildTablePresetAuthorityDataPackage(
					currentPackage,
					authority,
					this.settings,
				));
			} catch (error) {
				this.settings.tablePresets = previous.tablePresets.map(cloneTablePreset);
				this.settings.tablePresetOrderIds = [...previous.tablePresetOrderIds];
				this.settings.tablePresetFileBindings = previous.tablePresetFileBindings.map(binding => ({ ...binding }));
				this.settings.tablePresetFileInitialized = previous.tablePresetFileInitialized;
				this.settings.tableDefaultPresetId = previous.tableDefaultPresetId;
				throw error;
			}
			this.tablePresetRecovery = {
				health: 'ready',
				status: 'not-needed',
				code: null,
				backupPath: null,
				detailCode: null,
			};
			this.hydratePackageBackedSettingStores();
		});
	}

	private enqueueSettingsTransaction<T>(operation: () => Promise<T>, coordinateMappings = false): Promise<T> {
		const run = this.settingsSaveQueue.then(async () => {
			const result = await (coordinateMappings ? this.mappingMutationCoordinator(async () => {
				const result = await operation();
				const mappings = this.dataPackageStore.getDataPackage().taxonomy.keyMappings;
				this.publishCommittedMappings([...mappings.system, ...mappings.custom]);
				return result;
			}) : operation());
			this.notifyPropertyPoolChange();
			return result;
		});
		this.settingsSaveQueue = run.then(() => undefined, () => undefined);
		return run;
	}

	private isStoredPresetFavoriteTarget(kind: PresetFavoriteKind, presetId: string): boolean {
		switch (kind) {
			case 'calendar':
				return this.settings.calendarPresets.some(entry => entry.id === presetId);
			case 'kanban':
				return this.settings.kanbanPresets.some(entry => entry.id === presetId);
			case 'filter':
				return !isSpecialDynamicFilterSetId(presetId)
					&& this.filterStore.getAll().some(entry => entry.id === presetId);
			case 'table':
				return this.settings.tablePresets.some(entry => entry.id === presetId);
		}
	}

	private restorePresetFavoriteMembership(
		kind: PresetFavoriteKind,
		presetId: string,
		previousFavorites: OperonSettings['presetFavorites'],
	): void {
		const wasFavorite = isPresetFavorite(previousFavorites, kind, presetId);
		const isFavorite = isPresetFavorite(this.settings.presetFavorites, kind, presetId);
		if (wasFavorite === isFavorite) return;
		if (!wasFavorite) {
			this.settings.presetFavorites = removePresetFavorite(this.settings.presetFavorites, kind, presetId);
			return;
		}
		const nextFavorites = clonePresetFavorites(this.settings.presetFavorites);
		const previousIndex = previousFavorites[kind].indexOf(presetId);
		nextFavorites[kind].splice(Math.min(Math.max(previousIndex, 0), nextFavorites[kind].length), 0, presetId);
		this.settings.presetFavorites = nextFavorites;
	}

	private syncCalendarPresetStoreFromSettings(): void {
		const dataPackage = buildOperonDataPackageFromSettings(this.settings, {
			filterSets: this.filterStore.getAll(),
			kanbanOrderBoards: this.kanbanOrderStore.toPackage().boards,
		});
		this.calendarPresetStore.loadFromPackage(dataPackage.views.calendarPresets);
	}

	private syncKanbanPresetStoreFromSettings(): void {
		const dataPackage = buildOperonDataPackageFromSettings(this.settings, {
			filterSets: this.filterStore.getAll(),
			kanbanOrderBoards: this.kanbanOrderStore.toPackage().boards,
		});
		this.kanbanPresetStore.loadFromPackage(dataPackage.views.kanbanPresets);
	}

 /** Patch only workflow colors in the canonical package, preserving all unrelated settings. */
 async changeWorkflowColors(changes: readonly WorkflowColorChange[], allowed: () => boolean): Promise<boolean> {
  const pending = changes.map(change => ({ ...change, ref: { ...change.ref } }));
  return this.enqueueSettingsTransaction(async () => {
   if (!pending.length) return true;
   if (new Set(pending.map(change => workflowColorKey(change.ref))).size !== pending.length) return false;
   const matches = () => allowed() && pending.every(change => /^#[0-9a-f]{6}$/.test(change.next) && workflowColor(this.settings, change.ref) === change.expected);
   if (!matches()) return false;
   await this.dataPackageStore.updateDataPackageCas(current => {
    const settings = { priorities: current.taxonomy.priorities.priorities, pipelines: current.taxonomy.pipelines.pipelines };
    if (!pending.every(change => workflowColor(settings, change.ref) === change.expected)) throw new Error('Workflow colors changed');
    for (const change of pending) workflowColorDefinition(settings, change.ref)!.color = change.next;
    return current;
   }, matches);
   for (const change of pending) {
    const definition = workflowColorDefinition(this.settings, change.ref);
    if (definition && workflowColor(this.settings, change.ref) === change.expected) definition.color = change.next;
   }
   this.hydratePackageBackedSettingStores();
   return true;
  });
 }

	private readonly viewPresetListeners = new Set<() => void>();
	private viewCommandSignature = '';

	private getViewCommandSignature(): string {
		const names = (presets: readonly { id: string; name: string }[]) => presets.map(({ id, name }) => [id, name]);
		const { kanbanPresets, calendarPresets, filterSets, tableDefaultPresetId } = this.settings;
		return JSON.stringify([names(kanbanPresets), names(calendarPresets), names(filterSets), tableDefaultPresetId]);
	}

	subscribeViewPresets(listener: () => void): () => void {
		if (!this.viewPresetListeners.size) this.viewCommandSignature = this.getViewCommandSignature();
		this.viewPresetListeners.add(listener);
		return () => { this.viewPresetListeners.delete(listener); };
	}

	private notifyViewPresetsChange(): void {
		if (!this.viewPresetListeners.size) return;
		const next = this.getViewCommandSignature();
		if (next === this.viewCommandSignature) return;
		this.viewCommandSignature = next;
		for (const listener of this.viewPresetListeners) {
			try { listener(); } catch (error) { console.error('Operon: View commands refresh failed', error); }
		}
	}

	private readonly automationRuleListeners = new Set<() => void>();
	private automationRulesSignature?: string;

	subscribeAutomationRules(listener: () => void): () => void {
		if (!this.automationRuleListeners.size) this.automationRulesSignature = JSON.stringify(this.settings.automationRules);
		this.automationRuleListeners.add(listener);
		return () => { this.automationRuleListeners.delete(listener); };
	}

	private notifyAutomationRulesChange(): void {
		if (!this.automationRuleListeners.size) return;
		const signature = JSON.stringify(this.settings.automationRules);
		if (signature === this.automationRulesSignature) return;
		this.automationRulesSignature = signature;
		for (const listener of [...this.automationRuleListeners]) {
			try { listener(); } catch (error) { console.error('Operon: Automation rules refresh failed', error); }
		}
	}

	async saveAutomationRules(expected: unknown, next: AutomationRulesSettings): Promise<void> {
		const expectedSource = JSON.stringify(expected);
		const updated = readAutomationRules(next);
		await this.updateAutomationRules(raw => {
			if (JSON.stringify(raw) !== expectedSource) throw new Error('Automation rules changed before save');
			readAutomationRules(raw);
			return updated;
		});
	}

	async saveAutomationRule(original: AutomationRule | undefined, draft: AutomationRule): Promise<void> {
		const expected = JSON.stringify(original);
		const replacement = structuredClone(draft);
		if (original && original.id !== replacement.id) throw new Error('Automation rule ID changed');
		await this.updateAutomationRules(raw => {
			const current = readAutomationRules(raw);
			const index = current.rules.findIndex(rule => rule.id === replacement.id);
			if (JSON.stringify(current.rules[index]) !== expected) throw new Error('Automation rule changed before save');
			if (index < 0) current.rules.push(replacement);
			else current.rules[index] = replacement;
			return readAutomationRules(current);
		});
	}

	private async updateAutomationRules(update: (raw: unknown) => AutomationRulesSettings): Promise<void> {
		await this.enqueueSettingsTransaction(async () => {
			let updated!: AutomationRulesSettings;
			await this.dataPackageStore.updateDataPackageCas(current => {
				updated = update(current.automation.ruleSettings);
				return { ...current, automation: { ...current.automation, ruleSettings: updated } };
			});
			this.settings.automationRules = updated;
			this.notifyAutomationRulesChange();
		});
	}

	/** A narrow CAS update, serialized with saves and reloads; memory changes only after commit. */
	async editPropertyValuePool(edit: PropertyPoolEdit, expected: unknown, canCommit: () => boolean = () => true): Promise<void> {
		const pending = JSON.parse(JSON.stringify(edit)) as PropertyPoolEdit;
		const expectedSource = JSON.stringify(expected);
		await this.enqueueSettingsTransaction(async () => {
   if (!canCommit()) return;
			if (pending.kind === 'favorite' && pending.saved && !resolvePropertyPoolFavorite(this.settings, pending.favorite)) throw new Error('Property value is unavailable');
			let committed: unknown;
			await this.dataPackageStore.updateDataPackageCas(current => {
				if (JSON.stringify(current.ui.propertyValuePool) !== expectedSource) throw new Error('Property Value Pool settings changed; refresh before saving');
				committed = editPropertyPoolPreferences(current.ui.propertyValuePool, pending);
				return { ...current, ui: { ...current.ui, propertyValuePool: committed } };
			}, canCommit);
			this.settings.propertyValuePool = committed;
		});
	}

	async togglePresetFavorite(kind: PresetFavoriteKind, presetId: string): Promise<boolean> {
		return this.enqueueSettingsTransaction(async () => {
			if (!this.isStoredPresetFavoriteTarget(kind, presetId)) return false;
			const previousFavorites = clonePresetFavorites(this.settings.presetFavorites);
			this.settings.presetFavorites = togglePresetFavorite(this.settings.presetFavorites, kind, presetId);
			try {
				await this.persistSettings({ forceRecoveredWrite: true });
			} catch (error) {
				this.restorePresetFavoriteMembership(kind, presetId, previousFavorites);
				throw error;
			}
			return true;
		});
	}

	async deleteCalendarPresetWithFavoriteCleanup(presetId: string): Promise<boolean> {
		return this.enqueueSettingsTransaction(async () => {
			if (this.settings.calendarPresets.length <= 1) return false;
			if (!this.settings.calendarPresets.some(entry => entry.id === presetId)) return false;
			const previousPreset = this.settings.calendarPresets.find(entry => entry.id === presetId)!;
			const previousPresetIndex = this.settings.calendarPresets.indexOf(previousPreset);
			const previousDefaultId = this.settings.calendarDefaultPresetId;
			const previousFavorites = clonePresetFavorites(this.settings.presetFavorites);
			this.settings.calendarPresets = this.settings.calendarPresets.filter(entry => entry.id !== presetId);
			this.settings.presetFavorites = removePresetFavorite(this.settings.presetFavorites, 'calendar', presetId);
			if (!this.settings.calendarPresets.some(entry => entry.id === this.settings.calendarDefaultPresetId)) {
				this.settings.calendarDefaultPresetId = this.settings.calendarPresets[0]?.id ?? null;
			}
			const replacementDefaultId = this.settings.calendarDefaultPresetId;
			try {
				await this.persistSettings({ forceRecoveredWrite: true });
			} catch (error) {
				if (!this.settings.calendarPresets.some(entry => entry.id === presetId)) {
					this.settings.calendarPresets.splice(
						Math.min(previousPresetIndex, this.settings.calendarPresets.length),
						0,
						previousPreset,
					);
				}
				if (previousDefaultId === presetId && this.settings.calendarDefaultPresetId === replacementDefaultId) {
					this.settings.calendarDefaultPresetId = previousDefaultId;
				}
				this.restorePresetFavoriteMembership('calendar', presetId, previousFavorites);
				this.syncCalendarPresetStoreFromSettings();
				throw error;
			}
			return true;
		});
	}

	async deleteKanbanPresetWithFavoriteCleanup(presetId: string): Promise<boolean> {
		return this.enqueueSettingsTransaction(async () => {
			if (this.settings.kanbanPresets.length <= 1) return false;
			if (!this.settings.kanbanPresets.some(entry => entry.id === presetId)) return false;
			const previousPreset = this.settings.kanbanPresets.find(entry => entry.id === presetId)!;
			const previousPresetIndex = this.settings.kanbanPresets.indexOf(previousPreset);
			const previousDefaultId = this.settings.kanbanDefaultPresetId;
			const previousFavorites = clonePresetFavorites(this.settings.presetFavorites);
			const previousKanbanOrder = this.kanbanOrderStore.toPackage();
			const nextKanbanOrder = this.kanbanOrderStore.toPackage();
			delete nextKanbanOrder.boards[presetId];
			this.kanbanOrderStore.loadFromPackage(nextKanbanOrder);
			this.settings.kanbanPresets = this.settings.kanbanPresets.filter(entry => entry.id !== presetId);
			this.settings.presetFavorites = removePresetFavorite(this.settings.presetFavorites, 'kanban', presetId);
			if (!this.settings.kanbanPresets.some(entry => entry.id === this.settings.kanbanDefaultPresetId)) {
				this.settings.kanbanDefaultPresetId = this.settings.kanbanPresets[0]?.id ?? null;
			}
			const replacementDefaultId = this.settings.kanbanDefaultPresetId;
			try {
				await this.persistSettings({ forceRecoveredWrite: true });
			} catch (error) {
				if (!this.settings.kanbanPresets.some(entry => entry.id === presetId)) {
					this.settings.kanbanPresets.splice(
						Math.min(previousPresetIndex, this.settings.kanbanPresets.length),
						0,
						previousPreset,
					);
				}
				if (previousDefaultId === presetId && this.settings.kanbanDefaultPresetId === replacementDefaultId) {
					this.settings.kanbanDefaultPresetId = previousDefaultId;
				}
				this.restorePresetFavoriteMembership('kanban', presetId, previousFavorites);
				const currentKanbanOrder = this.kanbanOrderStore.toPackage();
				if (!(presetId in currentKanbanOrder.boards) && presetId in previousKanbanOrder.boards) {
					currentKanbanOrder.boards[presetId] = previousKanbanOrder.boards[presetId]!;
					this.kanbanOrderStore.loadFromPackage(currentKanbanOrder);
				}
				this.syncKanbanPresetStoreFromSettings();
				throw error;
			}
			return true;
		});
	}


	/** Save a modal draft against the exact preset it opened, together with existing order aliases. */
	async reorderKanbanPresets(expectedIds: readonly string[], index: number, targetIndex: number): Promise<void> {
		await this.enqueueSettingsTransaction(async () => {
			const matches = () => JSON.stringify(this.settings.kanbanPresets.map(p => p.id)) === JSON.stringify(expectedIds);
			if (!matches() || index < 0 || targetIndex < 0 || targetIndex >= expectedIds.length || index >= expectedIds.length) throw new Error('Kanban preset order changed. Try again.');
			const presets = [...this.settings.kanbanPresets];
			presets.splice(targetIndex, 0, presets.splice(index, 1)[0]);
			await this.persistSettings({ forceRecoveredWrite: true }, [], undefined, false, { kanbanPresets: presets }, matches);
			this.syncKanbanPresetStoreFromSettings();
		});
	}

	async createKanbanPreset(draft: KanbanPreset, source?: KanbanPreset): Promise<void> {
		const next = structuredClone(draft), expectedSource = source ? JSON.stringify(source) : null;
		await this.kanbanOrderStore.withExclusiveMutation(() => this.enqueueSettingsTransaction(async () => {
			const valid = () => !this.settings.kanbanPresets.some(p => p.id === next.id)
				&& (!source || JSON.stringify(this.settings.kanbanPresets.find(p => p.id === source.id)) === expectedSource);
			if (!valid() || !resolveKanbanAxes(next, this.settings.keyMappings).ok) throw new Error('Kanban preset changed or is unavailable.');
			const presets = [...this.settings.kanbanPresets], order = this.kanbanOrderStore.toPackage();
			presets.splice(source ? presets.findIndex(p => p.id === source.id) + 1 : presets.length, 0, next);
			if (source && order.boards[source.id]) order.boards[next.id] = structuredClone(order.boards[source.id]);
			await this.persistSettings({ forceRecoveredWrite: true }, [], undefined, false,
				{ kanbanPresets: presets, kanbanDefaultPresetId: this.settings.kanbanDefaultPresetId ?? next.id }, valid, undefined, order.boards);
			this.kanbanOrderStore.loadFromPackage(order);
			this.syncKanbanPresetStoreFromSettings();
		}));
	}

	async saveKanbanPresetIfUnchanged(expected: KanbanPreset, next: KanbanPreset): Promise<void> {
		const before = JSON.stringify(expected), draft = structuredClone(next);
		await this.kanbanOrderStore.withExclusiveMutation(() => this.enqueueSettingsTransaction(async () => {
			const matches = () => JSON.stringify(this.settings.kanbanPresets.find(p => p.id === expected.id)) === before;
			if (draft.id !== expected.id || !matches()) throw new Error('Kanban preset changed while editing. Reopen its settings.');
			if (!resolveKanbanAxes(draft, this.settings.keyMappings).ok) throw new Error('Kanban axes cannot be saved without losing unsupported data.');
			const native = getNativePropertyIndex(this.app);
			native.configure(this.settings);
			const order = this.kanbanOrderStore.toPackage();
			const bound = preserveKanbanOrderForAxisEdit(expected, order.boards[expected.id] ?? {}, this.settings, createKanbanPropertyAccess(this.settings, native));
			if (Object.keys(bound).length) order.boards[expected.id] = bound;
			else delete order.boards[expected.id];
			await this.persistSettings({ forceRecoveredWrite: true }, [], undefined, false,
				{ kanbanPresets: this.settings.kanbanPresets.map(p => p.id === draft.id ? draft : p) }, matches, undefined, order.boards);
			this.kanbanOrderStore.loadFromPackage(order);
			this.syncKanbanPresetStoreFromSettings();
		}));
	}

	async attachKanbanPresetFilterIfUnchanged(
		presetId: string,
		expectedFilterSetId: string | null,
		nextFilterSetId: string | null,
	): Promise<boolean> {
		return this.enqueueSettingsTransaction(async () => {
			const preset = this.settings.kanbanPresets.find(entry => entry.id === presetId) ?? null;
			if (!preset || preset.filterSetId !== expectedFilterSetId) return false;
			preset.filterSetId = nextFilterSetId;
			try {
				await this.persistSettings({ forceRecoveredWrite: true });
			} catch (error) {
				const currentPreset = this.settings.kanbanPresets.find(entry => entry.id === presetId) ?? null;
				if (currentPreset?.filterSetId === nextFilterSetId) {
					currentPreset.filterSetId = expectedFilterSetId;
					this.syncKanbanPresetStoreFromSettings();
				}
				throw error;
			}
			return this.settings.kanbanPresets.find(entry => entry.id === presetId)?.filterSetId === nextFilterSetId;
		});
	}

	getCommittedInlinePropertyDefinitions(): InlinePropertyDefinitions | undefined {
		return cloneInlinePropertyDefinitions(this.dataPackageStore.getDataPackage().taxonomy.inlinePropertyDefinitions);
	}

	private mappingMutationCoordinator: <T>(operation: () => Promise<T>) => Promise<T> = operation => operation();
	private publishCommittedMappings: (mappings: KeyMapping[]) => void = () => {};

	setMappingMutationCoordinator(run: <T>(operation: () => Promise<T>) => Promise<T>, publish: (mappings: KeyMapping[]) => void): void {
		this.mappingMutationCoordinator = run;
		this.publishCommittedMappings = publish;
	}

	private async persistSettings(_options: RecoveredStoreWriteOptions, entries: readonly InlinePropertyDefinition[] = [], mappings?: KeyMapping[], coordinated = false, patch: Partial<OperonSettings> = {}, canCommit: () => boolean = () => true, unusedDefinitions?: InlinePropertyDefinitions, kanbanOrderBoards?: Record<string, Record<string, string[]>>): Promise<void> {
		if (!canCommit()) throw new Error('Settings operation cancelled');
		mappings ??= patch.keyMappings;
		const currentMappings = this.dataPackageStore.getDataPackage().taxonomy.keyMappings;
		const mappingsChanged = JSON.stringify([...currentMappings.system, ...currentMappings.custom]) !== JSON.stringify(mappings ?? this.settings.keyMappings);
		if (mappingsChanged && !coordinated) {
			return this.mappingMutationCoordinator(() => this.persistSettings(_options, entries, mappings, true, patch, canCommit, unusedDefinitions, kanbanOrderBoards));
		}
		if (!this.dataPackageStore.canPersist()) {
			if (_options.forceRecoveredWrite === false) return;
			throw new SettingsWritesSuspendedError(`Operon settings writes are suspended: ${this.dataPackageStore.getWriteSuspensionReason() ?? 'data.json could not be preserved safely'}`);
		}
		if (this.settings.pipelines.length === 0) {
			throw new Error('Operon requires at least one configured pipeline');
		}
		this.settings.filterSets = this.filterStore.getAll();
		const committedPropertyPackage = this.dataPackageStore.getDataPackage();
		let definitions = cloneInlinePropertyDefinitions(unusedDefinitions ?? committedPropertyPackage.taxonomy.inlinePropertyDefinitions);
		for (const entry of (unusedDefinitions ?? patch.inlinePropertyDefinitions ?? this.settings.inlinePropertyDefinitions)?.entries ?? []) definitions = retainInlinePropertyDefinition(definitions, entry);
		definitions = reconcileInlinePropertyDefinitions(
			[...committedPropertyPackage.taxonomy.keyMappings.system, ...committedPropertyPackage.taxonomy.keyMappings.custom],
			mappings ?? this.settings.keyMappings, definitions);
		for (const entry of entries) definitions = retainInlinePropertyDefinition(definitions, entry);
		const submitted = { ...this.settings };
		const normalized = migrateSettings({ ...submitted, ...patch, keyMappings: mappings ?? submitted.keyMappings, inlinePropertyDefinitions: definitions });
		const dataPackage = buildOperonDataPackageFromSettings(normalized, {
			filterSets: this.filterStore.getAll(),
			kanbanOrderBoards: kanbanOrderBoards ?? this.kanbanOrderStore.toPackage().boards,
			pinnedTasks: this.pinnedCache.toPackage(),
		});
		const updateDataPackage = (currentPackage: OperonDataPackageV1): OperonDataPackageV1 => {
			const currentMobileNotifications = currentPackage.integrations.mobileNotifications;
			const currentDeveloperApi = currentPackage.integrations.developerApi;
			const pinnedTasks = prunePinnedTaskTombstones(
				mergePinnedTasksPackages(
					currentPackage.state.pinnedTasks,
					dataPackage.state.pinnedTasks,
				),
				new Date().toISOString(),
				OPERON_PINNED_TASK_TOMBSTONE_RETENTION_MS,
			);
			const currentTablePresetManifest = currentPackage.views.tablePresets;
			const candidateTablePresetManifest = dataPackage.views.tablePresets;
			const canSelectivelyMergeDegradedTableManifest = this.isRescannableTablePresetDegradation()
				&& this.tablePresetProtectionInitialized;
			const currentBindings = canSelectivelyMergeDegradedTableManifest
				&& Array.isArray(currentTablePresetManifest.fileBindings)
				? currentTablePresetManifest.fileBindings.filter((binding): binding is { id: string; path: string } =>
					typeof binding === 'object' && binding !== null
					&& typeof (binding as { id?: unknown }).id === 'string'
					&& typeof (binding as { path?: unknown }).path === 'string')
				: [];
			const candidateBindings = candidateTablePresetManifest.fileBindings ?? [];
			const currentPresetIds = canSelectivelyMergeDegradedTableManifest
				&& Array.isArray(currentTablePresetManifest.presetIds)
				? currentTablePresetManifest.presetIds.filter((id): id is string => typeof id === 'string')
				: [];
			const candidatePresetIds = candidateTablePresetManifest.presetIds ?? [];
			const protectedTablePresetIds = this.tablePresetProtectedIds;
			const mergedPresetIds = mergeProtectedTablePresetOrder(
				currentPresetIds,
				candidatePresetIds,
				protectedTablePresetIds,
			);
			const mergedBindings = [
				...currentBindings.filter(binding => protectedTablePresetIds.has(binding.id)),
				...candidateBindings.filter(binding => !protectedTablePresetIds.has(binding.id)),
			].filter((binding, index, bindings) => bindings.findIndex(candidate =>
				candidate.id === binding.id
				|| getOperonTableFilePathKey(candidate.path) === getOperonTableFilePathKey(binding.path)) === index);
			const boundIds = new Set(mergedBindings.map(binding => binding.id));
			const validMergedPresetIds = mergedPresetIds.filter(id => boundIds.has(id));
			const candidateDefaultId = candidateTablePresetManifest.tableDefaultPresetId;
			const currentDefaultId = currentTablePresetManifest.tableDefaultPresetId;
			const mergedDefaultId = candidateDefaultId && validMergedPresetIds.includes(candidateDefaultId)
				? candidateDefaultId
				: currentDefaultId && validMergedPresetIds.includes(currentDefaultId)
					? currentDefaultId
					: validMergedPresetIds[0] ?? null;
			const degradedTablePresets = canSelectivelyMergeDegradedTableManifest
				? {
					...currentTablePresetManifest,
					presetIds: validMergedPresetIds,
					fileBindings: mergedBindings,
					tableDefaultPresetId: mergedDefaultId,
					tableDefaultFolder: dataPackage.views.tablePresets.tableDefaultFolder,
					tableEmbedVisibleRows: dataPackage.views.tablePresets.tableEmbedVisibleRows,
					tableEmbedDefaultWidthPercent: dataPackage.views.tablePresets.tableEmbedDefaultWidthPercent,
					tableShowLineNumbers: dataPackage.views.tablePresets.tableShowLineNumbers,
					tableShowTaskIcon: dataPackage.views.tablePresets.tableShowTaskIcon,
					tableShowTaskDataTypeIcon: dataPackage.views.tablePresets.tableShowTaskDataTypeIcon,
				}
				: currentPackage.views.tablePresets;
			const nextPackage = {
				...dataPackage,
				automation: { ...currentPackage.automation, taskAutomationPolicy: dataPackage.automation.taskAutomationPolicy },
				views: this.tablePresetRecovery.health === 'degraded'
					? { ...dataPackage.views, tablePresets: degradedTablePresets }
					: dataPackage.views,
				ui: {
					...dataPackage.ui,
					taskCreationProfile: mergeTaskCreationProfilePreservingUnknownV1(
						currentPackage.ui.taskCreationProfile,
						dataPackage.ui.taskCreationProfile,
      !Object.prototype.hasOwnProperty.call(patch, 'fileTaskAfterCreate')
       && normalized.fileTaskAfterCreate === normalizeTaskAfterCreateAction(currentPackage.ui.taskCreationProfile.fileTaskAfterCreate),
      !Object.prototype.hasOwnProperty.call(patch, 'inlineTaskAfterCreate')
       && normalized.inlineTaskAfterCreate === normalizeTaskAfterCreateAction(currentPackage.ui.taskCreationProfile.inlineTaskAfterCreate),
					),
				},
				integrations: {
					...dataPackage.integrations,
					mobileNotifications: adoptMobileNotificationsIntegration(currentMobileNotifications, {}),
					developerApi: currentDeveloperApi,
				},
				state: {
					...dataPackage.state,
					pinnedTasks,
				},
			};
			// Layout defaults are interpreted in memory, never introduced by startup saves.
			if (_options.forceRecoveredWrite === false) {
				const previousPresets = new Map(currentPackage.views.kanbanPresets.kanbanPresets.map(preset => [preset.id, preset]));
				for (const preset of nextPackage.views.kanbanPresets.kanbanPresets) {
					const previous = previousPresets.get(preset.id);
					for (const key of ['columnWidthPx', 'cellHeightPx'] as const) {
						if (previous && Object.prototype.hasOwnProperty.call(previous, key)) {
							Object.assign(preset, { [key]: previous[key] });
						} else Reflect.deleteProperty(preset, key);
					}
				}
				for (const key of ['kanbanCellHeightPx', 'kanbanMaxVisibleTasksPerCell'] as const) {
					if (Object.prototype.hasOwnProperty.call(currentPackage.settings, key)) {
						Object.assign(nextPackage.settings, { [key]: currentPackage.settings[key] });
					} else {
						Reflect.deleteProperty(nextPackage.settings, key);
					}
				}
			}
			// Older vaults use these defaults in memory until an explicit settings save.
			if (_options.forceRecoveredWrite === false) {
				const previous = currentPackage.ui.contextualMenu.contextualMenuSurfaceActionMatrix ?? {};
				const matrix = { ...nextPackage.ui.contextualMenu.contextualMenuSurfaceActionMatrix };
				for (const surface of ['excalidrawTask', 'sidebarMiniCalendar'] as const) {
					if (!Object.prototype.hasOwnProperty.call(previous, surface)) delete matrix[surface];
				}
				nextPackage.ui.contextualMenu = { ...nextPackage.ui.contextualMenu, contextualMenuSurfaceActionMatrix: matrix };
			}
			return this.tablePresetRecovery.health === 'repaired'
				? overlayKnownDataPackageFieldsPreservingUnknownV1(currentPackage, nextPackage)
				: nextPackage;
		};
		if (this.tablePresetRecovery.health === 'degraded') await this.dataPackageStore.updateDataPackageCas(updateDataPackage, canCommit);
        else await this.dataPackageStore.updateDataPackage(updateDataPackage, canCommit);
		if (mappingsChanged) this.publishCommittedMappings(normalized.keyMappings);
		// Publish committed values only; edits made during the save remain pending.
		for (const key of Object.keys(normalized) as (keyof OperonSettings)[]) {
			if (this.settings[key] === submitted[key]) Object.assign(this.settings, { [key]: normalized[key] });
		}
		this.hydratePackageBackedSettingStores();
		this.notifyViewPresetsChange();
		this.notifyPropertyPoolChange();
	}

	/**
	 * Get current settings (in-memory).
	 */
	getSettings(options?: { committedMappings?: boolean }): OperonSettings {
		if (options?.committedMappings) {
			const taxonomy = this.dataPackageStore.getDataPackage().taxonomy;
			return { ...this.settings, keyMappings: structuredClone([...taxonomy.keyMappings.system, ...taxonomy.keyMappings.custom]), inlinePropertyDefinitions: cloneInlinePropertyDefinitions(taxonomy.inlinePropertyDefinitions) };
		}
		return this.settings;
	}

	/**
	 * Capture a logical settings snapshot from the last successfully persisted
	 * canonical package. This read participates in both settings and package
	 * queues and intentionally does not overlay runtime Table preset contents.
	 */
	captureCommittedSettingsBackupSnapshot(): Promise<OperonCommittedSettingsBackupSnapshot> {
		return this.enqueueSettingsTransaction(async () => {
			const committed = await this.dataPackageStore.captureCommittedSettingsSnapshot(DEFAULT_SETTINGS);
			const canonicalWritesSuspended = !this.dataPackageStore.canPersist();
			return {
				settings: committed.settings,
				dataPackageSchemaVersion: committed.dataPackageSchemaVersion,
				settingsVersion: committed.settings.settingsVersion,
				canonicalWritesSuspended,
				canonicalWriteSuspensionReason: canonicalWritesSuspended
					? this.dataPackageStore.getWriteSuspensionReason() ?? 'Canonical settings writes are suspended'
					: null,
			};
		});
	}

	async applySettingsBackupRestorePlanV1(
		input: OperonSettingsBackupApplyInputV1,
		refreshVaultReferenceChecks?: () => Promise<OperonSettingsBackupApplyInputV1['refreshedVaultReferenceChecks']>,
	): Promise<OperonSettingsBackupApplyResultV1> {
		return this.enqueueSettingsTransaction(async () => {
			const acknowledgement = validateOperonSettingsBackupApplyAcknowledgementV1(
				input.restorePlan,
				input.acknowledgement,
			);
			if (!acknowledgement.ok) return blockedSettingsBackupApply(acknowledgement.reason);
			if (!isCanonicalIsoTimestamp(input.appliedAt)) return blockedSettingsBackupApply('invalid-applied-at');
			if (!this.dataPackageStore.canPersist()) return blockedSettingsBackupApply('writes-suspended');
			let refreshedVaultReferenceChecks = input.refreshedVaultReferenceChecks;
			if (refreshVaultReferenceChecks) {
				try {
					refreshedVaultReferenceChecks = await refreshVaultReferenceChecks();
				} catch {
					return blockedSettingsBackupApply('vault-reference-changed');
				}
			}

			let staged: OperonDataPackageReloadStage | null = null;
			let previousSettings: OperonSettings | null = null;
			let activePlan = input.restorePlan;
			let activeSummary: OperonSettingsBackupPreflightSummaryV1 | null = null;
			let admissionResult: OperonSettingsBackupApplyResultV1 | null = null;
			let alreadyApplied = false;
			let admittedCurrentSettingsFingerprint: string | null = null;

			let observed: Awaited<ReturnType<OperonDataPackageStore['updateDataPackageObserved']>>;
			try {
				observed = await this.dataPackageStore.updateDataPackageObserved(currentPackage => {
				const currentSettings = composeOperonSettingsFromDataPackage(currentPackage, DEFAULT_SETTINGS);
				const fresh = preflightOperonSettingsBackupRestoreV1({
					sourceJson: input.sourceJson,
					targetSnapshot: {
						settings: currentSettings,
						dataPackageSchemaVersion: currentPackage.schemaVersion,
						settingsVersion: currentSettings.settingsVersion,
						canonicalWritesSuspended: !this.dataPackageStore.canPersist(),
						canonicalWriteSuspensionReason: this.dataPackageStore.getWriteSuspensionReason(),
					},
					selectedGroups: input.restorePlan.selectedGroups,
					vaultReferenceChecks: refreshedVaultReferenceChecks,
					vaultReferenceDecisions: input.restorePlan.vaultReferenceDecisions,
				});
				if (!fresh.ok) {
					admissionResult = blockedSettingsBackupApply('source-mismatch');
					return currentPackage;
				}
				if (fresh.classification !== 'ready' || !fresh.restorePlan) {
					admissionResult = blockedSettingsBackupApply(
						fresh.preview.canonicalWritesSuspended ? 'writes-suspended' : 'user-decision-required',
					);
					return currentPackage;
				}
				activeSummary = fresh.preview.summary;
				const admissionMismatch = compareSettingsBackupRestoreAdmissionIdentity(input.restorePlan, fresh.restorePlan);
				if (admissionMismatch) {
					admissionResult = blockedSettingsBackupApply(admissionMismatch);
					return currentPackage;
				}
				const currentSettingsFingerprint = computeOperonSettingsBackupSettingsFingerprintV1(currentSettings);
				admittedCurrentSettingsFingerprint = currentSettingsFingerprint;
				if (fresh.restorePlan.candidateFingerprint === currentSettingsFingerprint) {
					alreadyApplied = true;
					activePlan = fresh.restorePlan;
					return currentPackage;
				}
				const staleReason = compareSettingsBackupRestorePlans(input.restorePlan, fresh.restorePlan);
				if (staleReason) {
					admissionResult = blockedSettingsBackupApply(staleReason);
					return currentPackage;
				}
				activePlan = fresh.restorePlan;
				previousSettings = cloneOperonSettings(currentSettings);
				const candidatePackage = projectOperonSettingsBackupApplyDataPackageV1(
					currentPackage,
					fresh.restorePlan.candidateSettings,
				);
				staged = this.stageCanonicalDataPackageReload(candidatePackage);
				return candidatePackage;
				});
			} catch {
				return failedSettingsBackupApply('stage');
			}

			if (admissionResult) return admissionResult;
			const counts = pickSettingsBackupApplyCounts(activeSummary);
			if (alreadyApplied || observed.status === 'unchanged') {
				const receipt = createOperonSettingsBackupApplyReceiptV1({
					status: counts.migrated > 0 ? 'success-with-migrations' : 'success',
					appliedAt: input.appliedAt,
					plan: activePlan,
					previousTargetFingerprint: activePlan.targetConfigurationFingerprint,
					currentTargetFingerprint: admittedCurrentSettingsFingerprint ?? activePlan.candidateFingerprint,
					counts,
					recovery: {
						mode: 'none', undoTokenId: null, expectedCurrentFingerprint: null,
						keepAvailable: false, retryRuntimeRefreshAvailable: false, undoAvailable: false,
					},
					alreadyApplied: true,
					canonicalWrite: 'not-attempted',
					runtimeSettlement: 'settled',
				});
				return successfulSettingsBackupApply(receipt);
			}
			if (observed.status === 'failed-clean') return failedSettingsBackupApply('persist');
			if (observed.status === 'commit-state-unknown') {
				const receipt = createOperonSettingsBackupApplyReceiptV1({
					status: 'commit-state-unknown',
					appliedAt: input.appliedAt,
					plan: activePlan,
					previousTargetFingerprint: activePlan.targetConfigurationFingerprint,
					currentTargetFingerprint: null,
					counts,
					recovery: {
						mode: 'manual-backup-required', undoTokenId: null, expectedCurrentFingerprint: null,
						keepAvailable: false, retryRuntimeRefreshAvailable: false, undoAvailable: false,
					},
					canonicalWrite: 'state-unknown',
					runtimeSettlement: 'not-started',
					warnings: ['Canonical settings commit state could not be verified.'],
				});
				return {
					status: 'partial-user-decision-required',
					receipt,
					blockedReason: null,
					failurePhase: 'commit-state-unknown',
				};
			}

			let runtimeCommitFailed = false;
			const stagedRuntime = staged as OperonDataPackageReloadStage | null;
			try {
				stagedRuntime?.commit();
			} catch {
				runtimeCommitFailed = true;
				try {
					stagedRuntime?.rollback();
				} catch {
					// The canonical package is already committed. Main owns explicit reload recovery.
				}
			}
			if (!runtimeCommitFailed) {
				this.notifyViewPresetsChange();
				this.notifyAutomationRulesChange();
			}
			const retainSessionUndo = input.retainSessionUndo !== false;
			const recoveryTokenId = retainSessionUndo && (runtimeCommitFailed || previousSettings)
				? buildSettingsBackupUndoTokenId(activePlan.planId, input.appliedAt)
				: null;
			const receipt = createOperonSettingsBackupApplyReceiptV1({
				status: runtimeCommitFailed
					? 'runtime-degraded'
					: counts.migrated > 0 ? 'success-with-migrations' : 'success',
				appliedAt: input.appliedAt,
				plan: activePlan,
				previousTargetFingerprint: activePlan.targetConfigurationFingerprint,
				currentTargetFingerprint: activePlan.candidateFingerprint,
				counts,
				recovery: recoveryTokenId
					? {
						mode: 'session-conditional-undo',
						undoTokenId: recoveryTokenId,
						expectedCurrentFingerprint: computeOperonSettingsBackupSelectedSettingsFingerprintV1(
							activePlan.candidateSettings,
							activePlan.selectedGroups,
						),
						keepAvailable: true,
						retryRuntimeRefreshAvailable: runtimeCommitFailed,
						undoAvailable: true,
					}
					: runtimeCommitFailed
						? {
							mode: 'reload-required', undoTokenId: null, expectedCurrentFingerprint: null,
							keepAvailable: false, retryRuntimeRefreshAvailable: true, undoAvailable: false,
						}
					: {
						mode: 'none', undoTokenId: null, expectedCurrentFingerprint: null,
						keepAvailable: false, retryRuntimeRefreshAvailable: false, undoAvailable: false,
					},
				canonicalWrite: observed.status === 'committed-after-error' ? 'committed-after-error' : 'committed',
				runtimeSettlement: runtimeCommitFailed ? 'degraded' : 'not-started',
				warnings: observed.status === 'committed-after-error'
					? ['Canonical write acknowledgement failed, but committed data was verified.']
					: [],
			});
			if (recoveryTokenId && previousSettings) {
				this.settingsBackupUndoEntries.set(recoveryTokenId, {
					receiptId: receipt.receiptId,
					selectedGroups: receipt.selectedGroups,
					previousSettings,
					expectedSelectedFingerprint: computeOperonSettingsBackupSelectedSettingsFingerprintV1(
						activePlan.candidateSettings,
						activePlan.selectedGroups,
					),
				});
			}
			if (runtimeCommitFailed) {
				return {
					status: 'partial-user-decision-required',
					receipt,
					blockedReason: null,
					failurePhase: 'runtime-commit',
				};
			}
			return successfulSettingsBackupApply(receipt);
		}, true);
	}

	discardSettingsBackupUndo(undoTokenId: string, expectedReceiptId: string): boolean {
		const entry = this.settingsBackupUndoEntries.get(undoTokenId);
		if (!entry || entry.receiptId !== expectedReceiptId) return false;
		return this.settingsBackupUndoEntries.delete(undoTokenId);
	}

	updateSettingsBackupUndoReceiptId(undoTokenId: string, expectedReceiptId: string, receiptId: string): void {
		const entry = this.settingsBackupUndoEntries.get(undoTokenId);
		if (entry?.receiptId === expectedReceiptId) entry.receiptId = receiptId;
	}

	async undoSettingsBackupRestoreV1(
		undoTokenId: string,
		expectedReceiptId: string,
	): Promise<OperonSettingsBackupUndoResultV1> {
		return this.enqueueSettingsTransaction(async () => {
			const entry = this.settingsBackupUndoEntries.get(undoTokenId);
			if (!entry) return { status: 'blocked', receiptId: undoTokenId, blockedReason: 'not-available' };
			const { receiptId } = entry;
			if (receiptId !== expectedReceiptId) {
				return { status: 'blocked', receiptId: expectedReceiptId, blockedReason: 'not-available' };
			}
			if (!this.dataPackageStore.canPersist()) {
				return { status: 'blocked', receiptId, blockedReason: 'writes-suspended' };
			}
			let staged: OperonDataPackageReloadStage | null = null;
			let stale = false;
			let observed: Awaited<ReturnType<OperonDataPackageStore['updateDataPackageObserved']>>;
			try {
				observed = await this.dataPackageStore.updateDataPackageObserved(currentPackage => {
				const currentSettings = composeOperonSettingsFromDataPackage(currentPackage, DEFAULT_SETTINGS);
				const currentSelectedFingerprint = computeOperonSettingsBackupSelectedSettingsFingerprintV1(
					currentSettings,
					entry.selectedGroups,
				);
				if (currentSelectedFingerprint !== entry.expectedSelectedFingerprint) {
					stale = true;
					return currentPackage;
				}
				const previousPatch = buildOperonSettingsBackupSelectedPatchV1({
					selectedGroups: entry.selectedGroups,
					candidateSettings: entry.previousSettings,
				});
				const candidateInput = { ...currentSettings, ...previousPatch };
				if (entry.selectedGroups.includes('automations') && entry.previousSettings.automationRules === undefined) delete candidateInput.automationRules;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.propertyValuePool === undefined) delete candidateInput.propertyValuePool;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.workspaceTweaksCoreQuickSwitcherOpenBehavior === undefined) delete candidateInput.workspaceTweaksCoreQuickSwitcherOpenBehavior;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.statusDockCreatorStartsTimer === undefined) delete candidateInput.statusDockCreatorStartsTimer;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.statusDockShowSeconds === undefined) delete candidateInput.statusDockShowSeconds;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.statusDockShowTimerDial === undefined) delete candidateInput.statusDockShowTimerDial;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.statusDockTimerDialSize === undefined) delete candidateInput.statusDockTimerDialSize;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.statusDockVisible === undefined) delete candidateInput.statusDockVisible;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.statusDockClickAction === undefined) delete candidateInput.statusDockClickAction;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.statusDockSections === undefined) delete candidateInput.statusDockSections;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.miniCalendarClickAction === undefined) delete candidateInput.miniCalendarClickAction;
				if (entry.selectedGroups.includes('general')) {
					for (const key of MINI_CALENDAR_CLICK_ACTION_KEYS) {
						if (entry.previousSettings[key] === undefined) delete candidateInput[key];
					}
				}
				if (entry.selectedGroups.includes('general') && entry.previousSettings.miniCalendarCompact === undefined) delete candidateInput.miniCalendarCompact;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.miniCalendarInfoBar === undefined) delete candidateInput.miniCalendarInfoBar;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.miniCalendarViewMode === undefined) delete candidateInput.miniCalendarViewMode;
				if (entry.selectedGroups.includes('general') && entry.previousSettings.vaultPropertyIcons === undefined) delete candidateInput.vaultPropertyIcons;
				const candidateSettings = migrateSettings(candidateInput);
				const candidatePackage = projectOperonSettingsBackupApplyDataPackageV1(currentPackage, candidateSettings);
				staged = this.stageCanonicalDataPackageReload(candidatePackage);
				return candidatePackage;
				});
			} catch {
				return { status: 'failed', receiptId, blockedReason: null };
			}
			if (stale) return { status: 'blocked', receiptId, blockedReason: 'stale-target' };
			if (observed.status === 'failed-clean') {
				return { status: 'failed', receiptId, blockedReason: null };
			}
			if (observed.status === 'commit-state-unknown') {
				this.settingsBackupUndoEntries.delete(undoTokenId);
				return {
					status: 'partial-user-decision-required',
					receiptId,
					blockedReason: null,
					failurePhase: 'commit-state-unknown',
				};
			}
			const stagedRuntime = staged as OperonDataPackageReloadStage | null;
			try {
				stagedRuntime?.commit();
			} catch {
				try {
					stagedRuntime?.rollback();
				} catch {
					// Leave the recovery token available for an explicit retry or manual recovery.
				}
				this.settingsBackupUndoEntries.delete(undoTokenId);
				return {
					status: 'partial-user-decision-required',
					receiptId,
					blockedReason: null,
					failurePhase: 'runtime-commit',
				};
			}
			this.settingsBackupUndoEntries.delete(undoTokenId);
			this.notifyViewPresetsChange();
			this.notifyAutomationRulesChange();
			return { status: 'success', receiptId, blockedReason: null };
		}, true);
	}

	/**
	 * Update settings and persist.
	 */
	async updateSettings(partial: Partial<OperonSettings>): Promise<void> {
		if (Object.prototype.hasOwnProperty.call(partial, 'automationRules')) throw new Error('Automation rules require a conditional save');
		const pendingUpdate = cloneOperonSettingsPartial(partial);
		if (pendingUpdate.pipelines?.length === 0) {
			throw new Error('Operon requires at least one configured pipeline');
		}
		// Apply the patch only after earlier saves or reloads commit, so it rebases on their latest state.
		const run = this.settingsSaveQueue.then(async () => {
			await this.persistSettings({ forceRecoveredWrite: true }, [], undefined, false, pendingUpdate);
		});
		this.settingsSaveQueue = run.then(() => undefined, () => undefined);
		await run;
	}

	async reloadCanonicalSettingsPackage(): Promise<OperonStorageReloadSettingsResult> {
		// Reload shares both settings and task mutation coordination with mapping saves.
		const run = this.enqueueSettingsTransaction(async () => {
			const result = await this.dataPackageStore.reloadCanonicalDataPackage(DEFAULT_SETTINGS, {
				stage: async dataPackage => this.stageCanonicalDataPackageReload(dataPackage),
			});
			if (!result.dataPackage.ui.presetFavorites) {
				await this.persistSettings({ forceRecoveredWrite: true }, [], undefined, true);
			}
			this.notifyPropertyPoolChange();
			this.notifyViewPresetsChange();
			this.notifyAutomationRulesChange();
			return {
				changed: result.changed,
				diagnostics: result.diagnostics,
			};
		}, true);
		return run;
	}

	async backupCanonicalSettingsPackage(raw?: unknown): Promise<string> {
		return this.dataPackageStore.backupCanonicalDataPackage(raw);
	}

	suspendCanonicalSettingsWrites(reason: string): void {
		this.dataPackageStore.suspendWrites(reason);
	}

	resumeCanonicalSettingsWrites(): void {
		this.dataPackageStore.resumeWrites();
	}

	getCanonicalSettingsWriteSuspensionReason(): string | null {
		return this.dataPackageStore.getWriteSuspensionReason();
	}

	getStartupPipelineTaxonomyDiagnostics(): OperonPipelineTaxonomyDiagnostics {
		return this.dataPackageStore.getStartupPipelineTaxonomyDiagnostics();
	}

	private applySettingsInPlace(normalized: OperonSettings): void {
		if (normalized.vaultPropertyIcons === undefined) delete this.settings.vaultPropertyIcons;
		if (normalized.miniCalendarCompact === undefined) delete this.settings.miniCalendarCompact;
		if (normalized.miniCalendarInfoBar === undefined) delete this.settings.miniCalendarInfoBar;
		if (normalized.miniCalendarViewMode === undefined) delete this.settings.miniCalendarViewMode;
		if (normalized.miniCalendarClickAction === undefined) delete this.settings.miniCalendarClickAction;
		for (const key of MINI_CALENDAR_CLICK_ACTION_KEYS) {
			if (normalized[key] === undefined) delete this.settings[key];
		}
		if (normalized.workspaceTweaksCoreQuickSwitcherOpenBehavior === undefined) delete this.settings.workspaceTweaksCoreQuickSwitcherOpenBehavior;
		if (!Object.prototype.hasOwnProperty.call(normalized, 'statusDockCreatorStartsTimer')) delete this.settings.statusDockCreatorStartsTimer;
		if (!Object.prototype.hasOwnProperty.call(normalized, 'statusDockShowSeconds')) delete this.settings.statusDockShowSeconds;
		if (!Object.prototype.hasOwnProperty.call(normalized, 'statusDockShowTimerDial')) delete this.settings.statusDockShowTimerDial;
		if (!Object.prototype.hasOwnProperty.call(normalized, 'statusDockTimerDialSize')) delete this.settings.statusDockTimerDialSize;
		if (!Object.prototype.hasOwnProperty.call(normalized, 'statusDockVisible')) delete this.settings.statusDockVisible;
		if (!Object.prototype.hasOwnProperty.call(normalized, 'statusDockClickAction')) delete this.settings.statusDockClickAction;
		if (!Object.prototype.hasOwnProperty.call(normalized, 'statusDockSections')) delete this.settings.statusDockSections;
		if (!Object.prototype.hasOwnProperty.call(normalized, 'statusDockMode')) delete this.settings.statusDockMode;
		if (!Object.prototype.hasOwnProperty.call(normalized, 'statusDockAlignment')) delete this.settings.statusDockAlignment;
		if (!Object.prototype.hasOwnProperty.call(normalized, 'contextualMenuActionOrder')) delete this.settings.contextualMenuActionOrder;
		if (normalized.automationRules === undefined) delete this.settings.automationRules;
		if (!Object.prototype.hasOwnProperty.call(normalized, 'propertyValuePool')) delete this.settings.propertyValuePool;
		const target = this.settings as unknown as Record<string, unknown>;
		const source = normalized as unknown as Record<string, unknown>;
		for (const key of Object.keys(normalized)) {
			target[key] = source[key];
		}
	}

	private getCommittedSettingsSnapshot(): OperonSettings {
		const committed = this.dataPackageStore.getSettings(DEFAULT_SETTINGS);
		const packageTableManifest = pickTablePresetProjectionSettings(committed);
		this.applyTablePresetManifest(committed, packageTableManifest, this.settings.tablePresets);
		return committed;
	}

	private applyTablePresetManifest(
		target: OperonSettings,
		manifest: TablePresetProjectionSettings,
		runtimePresets: readonly TablePreset[] = [],
	): void {
		const boundPresetIds = new Set((manifest.tablePresetFileBindings ?? []).map(binding => binding.id));
		const presetsById = new Map(target.tablePresets.map(preset => [preset.id, preset]));
		for (const preset of runtimePresets) {
			if (boundPresetIds.has(preset.id)) presetsById.set(preset.id, cloneTablePreset(preset));
		}
		const orderIds = [...(manifest.tablePresetOrderIds ?? [])];
		const orderedPresetIds = new Set(orderIds);
		target.tablePresets = [
			...orderIds.flatMap(presetId => {
				const preset = presetsById.get(presetId);
				return preset ? [preset] : [];
			}),
			...[...presetsById.values()].filter(preset => !orderedPresetIds.has(preset.id)),
		];
		target.tablePresetOrderIds = orderIds;
		target.tablePresetFileBindings = (manifest.tablePresetFileBindings ?? []).map(binding => ({ ...binding }));
		target.tablePresetFileInitialized = manifest.tablePresetFileInitialized;
		target.tableDefaultPresetId = manifest.tableDefaultPresetId;
		target.tableDefaultFolder = manifest.tableDefaultFolder;
		target.tableEmbedVisibleRows = manifest.tableEmbedVisibleRows;
		target.tableEmbedDefaultWidthPercent = manifest.tableEmbedDefaultWidthPercent;
		target.tableShowLineNumbers = manifest.tableShowLineNumbers;
		target.tableShowTaskIcon = manifest.tableShowTaskIcon;
		target.tableShowTaskDataTypeIcon = manifest.tableShowTaskDataTypeIcon;
	}

	private stageCanonicalDataPackageReload(
		dataPackage: OperonDataPackageV1,
	): OperonDataPackageReloadStage {
		const unsupportedTablePackage = isUnsupportedTablePresetPackage(dataPackage);
		const previousDataPackage = this.dataPackageStore.getDataPackage();
		const runtimePackage = unsupportedTablePackage
			? {
				...dataPackage,
				views: { ...dataPackage.views, tablePresets: previousDataPackage.views.tablePresets },
			}
			: dataPackage;
		const nextSettings = composeOperonSettingsFromDataPackage(runtimePackage, DEFAULT_SETTINGS);
		const packageTableManifest = pickTablePresetProjectionSettings(nextSettings);
		const stagedFilterStore = new FilterStore(this.app, this.writeQueue);
		stagedFilterStore.loadFromPackage(runtimePackage.views.filters, {
			seedDynamicDefaultSorts: runtimePackage.settings.settingsVersion < 88,
		});
		nextSettings.filterSets = stagedFilterStore.getAll();
		this.applyTablePresetManifest(nextSettings, packageTableManifest, this.settings.tablePresets);
		if (!dataPackage.ui.presetFavorites) {
			nextSettings.presetFavorites = createDefaultPresetFavorites({
				table: nextSettings.tableDefaultPresetId,
				calendar: nextSettings.calendarDefaultPresetId,
				kanban: nextSettings.kanbanDefaultPresetId,
			});
		}

		const previousSettings = cloneOperonSettings(this.settings);
		const previousRecovery = this.getTablePresetRecoveryDiagnostics();
		// Compare the actual runtime projection, not its migrated rollback copy.
		const previousTableSnapshot = pickTablePresetProjectionSettings(this.settings);
		const nextTableSnapshot = pickTablePresetProjectionSettings(nextSettings);
		const tableProjectionChanged = JSON.stringify(previousTableSnapshot)
			!== JSON.stringify(nextTableSnapshot);
		let commitStarted = false;

		const applyRuntimePackage = (
			packageToApply: OperonDataPackageV1,
			settingsToApply: OperonSettings,
		): void => {
			this.filterStore.loadFromPackage(packageToApply.views.filters, {
				seedDynamicDefaultSorts: packageToApply.settings.settingsVersion < 88,
			});
			this.kanbanOrderStore.loadFromPackage(packageToApply.views.kanbanOrder);
			this.pinnedCache.loadFromPackage(packageToApply.state.pinnedTasks, {
				resetGeneration: false,
			});
			this.applySettingsInPlace(settingsToApply);
			this.settings.filterSets = this.filterStore.getAll();
			this.hydratePackageBackedSettingStores();
		};

		return {
			changed: tableProjectionChanged,
			commit: () => {
				commitStarted = true;
				applyRuntimePackage(runtimePackage, nextSettings);
				if (unsupportedTablePackage) {
					this.markTablePresetDegraded('manifest-version-future', 'runtime-unsupported-table-package');
				}
			},
			rollback: () => {
				if (!commitStarted) return;
				applyRuntimePackage(previousDataPackage, previousSettings);
				this.tablePresetRecovery = previousRecovery;
			},
		};
	}

	private async hydrateFromDataPackage(
		dataPackage: OperonDataPackageV1,
		options: { preserveSettingsIdentity?: boolean } = {},
	): Promise<boolean> {
		const shouldSeedPresetFavorites = !dataPackage.ui.presetFavorites;
		this.filterStore.loadFromPackage(dataPackage.views.filters, {
			seedDynamicDefaultSorts: dataPackage.settings.settingsVersion < 88,
		});
		this.kanbanOrderStore.loadFromPackage(dataPackage.views.kanbanOrder);
		this.pinnedCache.loadFromPackage(dataPackage.state.pinnedTasks, {
			resetGeneration: !options.preserveSettingsIdentity,
		});
		const nextSettings = composeOperonSettingsFromDataPackage(dataPackage, DEFAULT_SETTINGS);
		const previousTableSnapshot = pickTablePresetProjectionSettings(this.settings);
		const packageTableManifest = pickTablePresetProjectionSettings(nextSettings);
		this.applyTablePresetManifest(nextSettings, packageTableManifest);
		if (shouldSeedPresetFavorites) {
			nextSettings.presetFavorites = createDefaultPresetFavorites({
				table: nextSettings.tableDefaultPresetId,
				calendar: nextSettings.calendarDefaultPresetId,
				kanban: nextSettings.kanbanDefaultPresetId,
			});
		}
		if (options.preserveSettingsIdentity) {
			this.applySettingsInPlace(nextSettings);
		} else {
			this.settings = nextSettings;
		}
		this.settings.filterSets = this.filterStore.getAll();
		this.hydratePackageBackedSettingStores();
		return JSON.stringify(previousTableSnapshot)
			!== JSON.stringify(pickTablePresetProjectionSettings(nextSettings));
	}

	private hydratePackageBackedSettingStores(): void {
		const dataPackage = buildOperonDataPackageFromSettings(this.settings, {
			filterSets: this.filterStore.getAll(),
			kanbanOrderBoards: this.kanbanOrderStore.toPackage().boards,
		});
		this.keyMappingStore.loadFromPackage(dataPackage.taxonomy.keyMappings);
		this.pipelineStore.loadFromPackage(dataPackage.taxonomy.pipelines);
		this.calendarPresetStore.loadFromPackage(dataPackage.views.calendarPresets);
		this.kanbanPresetStore.loadFromPackage(dataPackage.views.kanbanPresets);
		this.priorityStore.loadFromPackage(dataPackage.taxonomy.priorities);
		this.externalCalendarSourceStore.loadFromPackage(dataPackage.integrations.externalCalendarSources.sources);
		this.contextualMenuStore.loadFromPackage(dataPackage.ui.contextualMenu);
		this.taskUiPreferenceStore.loadFromPackage(dataPackage.ui.taskUiPreferences);
		this.taskCreationProfileStore.loadFromPackage(dataPackage.ui.taskCreationProfile);
		const policy = dataPackage.automation.taskAutomationPolicy;
		this.taskAutomationPolicyStore.loadFromPackage({
			...policy,
			trackerStopOnObsidianQuit: policy.trackerStopOnObsidianQuit === true,
		});
	}

	async inspectIndexV8RecoveryRequired(): Promise<IndexV8RecoveryMarkerStatus> {
		const path = this.storagePaths.runtime.indexV8RecoveryRequiredPath;
		try {
			const stat = await this.app.vault.adapter.stat(path);
			if (!stat) return 'missing';
			if (stat.type !== 'file' || stat.size > MAX_INDEX_V8_RECOVERY_MARKER_BYTES) return 'invalid';
			const payload = await this.app.vault.adapter.read(path);
			if (this.getJsonByteLength(payload) > MAX_INDEX_V8_RECOVERY_MARKER_BYTES) return 'invalid';
			let parsed: unknown;
			try {
				parsed = JSON.parse(payload) as unknown;
			} catch {
				return 'invalid';
			}
			const marker = parsed as { version?: unknown; required?: unknown } | null;
			return marker?.version === 1 && marker.required === true ? 'required' : 'invalid';
		} catch {
			return 'io-error';
		}
	}

	async hasIndexV8RecoveryRequired(): Promise<boolean> {
		return await this.inspectIndexV8RecoveryRequired() !== 'missing';
	}

	async markIndexV8RecoveryRequired(): Promise<void> {
		await this.writeJson(this.storagePaths.runtime.indexV8RecoveryRequiredPath, {
			version: 1,
			required: true,
		});
	}

	async clearIndexV8RecoveryRequired(): Promise<void> {
		const path = this.storagePaths.runtime.indexV8RecoveryRequiredPath;
		await this.writeQueue.enqueue(path, async () => {
			if (await this.app.vault.adapter.exists(path)) await this.app.vault.adapter.remove(path);
		});
	}

	// --- Generic JSON I/O ---

	/**
	 * Read and parse a JSON file. Returns null if file doesn't exist or parse fails.
	 */
	private async readJson<T>(path: string): Promise<T | null> {
		const adapter = this.app.vault.adapter;
		if (!(await adapter.exists(path))) return null;

		try {
			const raw = await adapter.read(path);
			return JSON.parse(raw) as T;
		} catch {
			console.warn(`Operon: Failed to parse ${path}`);
			return null;
		}
	}

	/**
	 * Write data as JSON to a file. Uses write queue for atomic writes.
	 */
	private async writeJson<T>(path: string, data: T): Promise<WriteJsonMetrics> {
		const totalStartedAt = enginePerfNow();
		let metrics: WriteJsonMetrics | null = null;
		await this.writeQueue.enqueue(path, async () => {
			const operationStartedAt = enginePerfNow();
			const stringifyStartedAt = enginePerfNow();
			const json = JSON.stringify(data, null, '\t');
			const stringifyMs = enginePerfNow() - stringifyStartedAt;
			const writeStartedAt = enginePerfNow();
			await writeTextSafely(this.app.vault.adapter, path, json);
			const writeMs = enginePerfNow() - writeStartedAt;
			metrics = {
				jsonBytes: this.getJsonByteLength(json),
				stringifyMs,
				writeMs,
				queueWaitMs: operationStartedAt - totalStartedAt,
				totalMs: enginePerfNow() - totalStartedAt,
			};
		});
		return metrics ?? {
			jsonBytes: 0,
			stringifyMs: 0,
			writeMs: 0,
			queueWaitMs: 0,
			totalMs: enginePerfNow() - totalStartedAt,
		};
	}

	private getJsonByteLength(json: string): number {
		if (typeof TextEncoder !== 'undefined') {
			return new TextEncoder().encode(json).length;
		}
		return json.length;
	}

	// --- Paths ---

	get dataFolder(): string { return this.storagePaths.pluginDir; }
	get settingsPath(): string { return this.storagePaths.dataPackagePath; }
	get indexV8Paths(): OperonStoragePaths['runtime']['indexV8'] { return { ...this.storagePaths.runtime.indexV8 }; }
	get pinned(): PinnedCache { return this.pinnedCache; }
	get activeTrackers(): ActiveTrackerStore { return this.activeTrackerStore; }
	get repeatSeries(): RepeatSeriesStore { return this.repeatSeriesStore; }
	get projectSerials(): ProjectSerialStore { return this.projectSerialStore; }
	get fieldRenameJournal(): FieldRenameJournalStore { return this.fieldRenameJournalStore; }
	get periodicNoteContainers(): PeriodicNoteContainerRegistry { return this.periodicNoteContainerRegistry; }
	get externalCalendars(): ExternalCalendarCacheStore { return this.externalCalendarCache; }
	get externalCalendarSources(): ExternalCalendarSourceStore { return this.externalCalendarSourceStore; }
	get filters(): FilterStore { return this.filterStore; }

	getMobileNotificationsIntegration(): OperonMobileNotificationsIntegrationV1 {
		return structuredClone(this.dataPackageStore.getDataPackage().integrations.mobileNotifications);
	}

	async adoptMobileNotificationsIntegration(
		candidate: OperonMobileNotificationsIntegrationAdoption,
	): Promise<OperonMobileNotificationsIntegrationV1> {
		let adopted = this.getMobileNotificationsIntegration();
		await this.dataPackageStore.updateDataPackage(dataPackage => {
			adopted = adoptMobileNotificationsIntegration(dataPackage.integrations.mobileNotifications, candidate);
			return {
				...dataPackage,
				integrations: {
					...dataPackage.integrations,
					mobileNotifications: adopted,
				},
			};
		});
		return structuredClone(adopted);
	}

	async getOrCreateMobileNotificationsVaultId(adoptedVaultId?: string | null): Promise<string> {
		let vaultId = '';
		await this.dataPackageStore.updateDataPackage(dataPackage => {
			let current = adoptMobileNotificationsIntegration(dataPackage.integrations.mobileNotifications, {
				vaultId: adoptedVaultId,
			});
			if (!current.vaultId) {
				const generatedVaultId = window.crypto?.randomUUID?.().toLowerCase();
				if (!generatedVaultId) throw new Error('Could not generate the mobile notifications vault identity');
				current = adoptMobileNotificationsIntegration(current, { vaultId: generatedVaultId });
			}
			vaultId = current.vaultId ?? '';
			return {
				...dataPackage,
				integrations: {
					...dataPackage.integrations,
					mobileNotifications: current,
				},
			};
		});
		if (!vaultId) throw new Error('Could not persist the mobile notifications vault identity');
		return vaultId;
	}

	async deleteFilterSetWithFavoriteCleanup(filterId: string): Promise<void> {
		await this.enqueueSettingsTransaction(async () => {
			if (isSpecialDynamicFilterSetId(filterId)) return;
			const previousFavorites = clonePresetFavorites(this.settings.presetFavorites);
			const previousFilters = this.filterStore.toPackage();
			if (!previousFilters.filterIds.includes(filterId)) return;
			const nextFilters = this.filterStore.toPackage();
			nextFilters.filterIds = nextFilters.filterIds.filter(id => id !== filterId);
			delete nextFilters.itemsById[filterId];
			this.filterStore.loadFromPackage(nextFilters);
			this.settings.filterSets = this.filterStore.getAll();
			this.settings.presetFavorites = removePresetFavorite(this.settings.presetFavorites, 'filter', filterId);
			try {
				await this.persistSettings({ forceRecoveredWrite: true });
			} catch (error) {
				const currentFilters = this.filterStore.toPackage();
				if (!(filterId in currentFilters.itemsById)) {
					const previousFilter = previousFilters.itemsById[filterId];
					if (previousFilter) {
						currentFilters.itemsById[filterId] = previousFilter;
						const previousIndex = previousFilters.filterIds.indexOf(filterId);
						currentFilters.filterIds.splice(
							Math.min(Math.max(previousIndex, 0), currentFilters.filterIds.length),
							0,
							filterId,
						);
					}
				}
				this.filterStore.loadFromPackage(currentFilters);
				this.settings.filterSets = this.filterStore.getAll();
				this.restorePresetFavoriteMembership('filter', filterId, previousFavorites);
				throw error;
			}
		});
	}

	get pipelines(): PipelineStore { return this.pipelineStore; }
	get calendarPresets(): CalendarPresetStore { return this.calendarPresetStore; }
	get kanbanPresets(): KanbanPresetStore { return this.kanbanPresetStore; }
	hasUnsupportedTablePresetPackage(): boolean { return this.unsupportedTablePresetPackage; }
	getTablePresetRecoveryDiagnostics(): OperonTablePresetRecoveryDiagnostics {
		return {
			...this.tablePresetRecovery,
		};
	}
	setTablePresetProtectedIds(ids: Iterable<string>): void {
		this.tablePresetProtectedIds = new Set(ids);
		this.tablePresetProtectionInitialized = true;
	}
	markTablePresetDegraded(
		code: NonNullable<OperonTablePresetRecoveryDiagnostics['code']>,
		detailCode: string | null = null,
		evidence: { affectedPaths?: readonly string[]; repairBackupPath?: string | null } = {},
	): void {
		this.unsupportedTablePresetPackage = false;
		this.tablePresetRecovery = {
			...this.tablePresetRecovery,
			health: 'degraded',
			status: 'degraded',
			code,
			detailCode,
			...(evidence.affectedPaths ? { affectedPaths: [...evidence.affectedPaths] } : {}),
			...(evidence.repairBackupPath !== undefined ? { repairBackupPath: evidence.repairBackupPath } : {}),
		};
	}
	markTablePresetReadyAfterRescan(): void {
		if (this.tablePresetRecovery.health !== 'degraded' || !this.isRescannableTablePresetDegradation()) return;
		this.tablePresetRecovery = {
			health: 'ready',
			status: 'not-needed',
			code: null,
			backupPath: null,
			detailCode: null,
		};
	}
	recordTablePresetFileRepairs(paths: readonly string[], repairedConflict = false): void {
		if (paths.length === 0) return;
		this.tablePresetRecovery = {
			...this.tablePresetRecovery,
			...(repairedConflict ? { code: 'table-file-duplicate' as const } : {}),
			...(this.tablePresetRecovery.health === 'ready'
				? { health: 'repaired' as const, status: 'recovered' as const }
				: {}),
			affectedPaths: [...paths],
			repairBackupPath: `${this.app.vault.configDir}/plugins/operon/state/table-file-v3-migration/backups`,
		};
	}
	canRunTablePresetFileRecovery(): boolean {
		return this.canPersistSettings() && (this.tablePresetRecovery.health !== 'degraded' || this.isRescannableTablePresetDegradation());
	}
	private isRescannableTablePresetDegradation(): boolean {
		const fileLevel = this.tablePresetRecovery.code === 'table-file-missing'
			|| this.tablePresetRecovery.code === 'table-file-invalid'
			|| this.tablePresetRecovery.code === 'table-file-duplicate';
		if (!fileLevel) return false;
		const detail = this.tablePresetRecovery.detailCode;
		return detail === null || detail === undefined
			|| detail === 'isolated-invalid-table-file'
			|| detail === 'runtime-missing-table-file'
			|| detail === 'runtime-table-file-conflict';
	}
	get kanbanOrder(): KanbanOrderStore { return this.kanbanOrderStore; }
	get keyMappings(): KeyMappingStore { return this.keyMappingStore; }
	get priorities(): PriorityStore { return this.priorityStore; }

		async flushPendingWrites(): Promise<void> {
			const storeDrainResults = await Promise.allSettled([
				this.settingsSaveQueue,
				this.dataPackageStore.drain(),
				this.pinnedCache.drain(),
				this.activeTrackerStore.drain(),
			this.repeatSeriesStore.drain(),
			this.projectSerialStore.drain(),
			this.fieldRenameJournalStore.drain(),
			this.periodicNoteContainerRegistry.drain(),
			this.externalCalendarCache.drain(),
		]);
		await this.writeQueue.drain();
		const failedDrain = storeDrainResults.find(result => result.status === 'rejected');
		if (failedDrain?.status === 'rejected') {
			throw failedDrain.reason;
		}
	}

	/**
	 * Cleanup on plugin unload.
	 */
	destroy(): void {
		this.writeQueue.clear();
	}
}
