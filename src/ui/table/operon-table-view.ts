import { localWeekNumbering } from '../../core/periodic-note-path';
import { selectedDescendantAncestorIds, TableBulkSelection } from './table-bulk-selection';
import { TableBulkActionModal } from './table-bulk-action-modal';
import { bulkParentCandidates } from './table-bulk-parent';
import { planTableBulkDelete, snapshotTableBulkDeleteTasks, type TableBulkDeletePlan } from './table-bulk-delete-plan';
import { runTableBulkOperation } from './table-bulk-operation';
import type { TableBulkDeleteResult } from './table-bulk-delete';
import { ConfirmActionModal } from '../confirm-action-modal';

const TABLE_BULK_SELECT_COLUMN = '__bulkSelection';
import { cleanupTaskMediaChipPreviews } from '../compact-chip-link-preview';
import { bindTableTaskOpening, bindTablePropertyOpening, bindTableMarkdownOpening, readTablePropertyLinkValue, type TableOpeningContext } from './table-link-opening';
import { isDesktopOpeningChip } from '../links-chip-action';
import { parseCompactWikiLinkValue } from '../compact-task-layout';
import { trackLightboxTableCallbacks } from '../native-lightbox-lifecycle';
import { cleanupTaskContextualHoverMenus, hideTaskContextualHoverMenu } from '../contextual-hover-menu';
import { clearTableNativePending, getPendingTableRenderState, retainTableNativePending } from './table-native-pending';
import { retainTablePropertyDraft, tablePropertyPickerDraft, tablePropertyUpdateRequest } from './table-file-property-editor';
import { cancelTableNativePropertyRequest, clearTableNativePropertySnapshot, getTableNativePropertySnapshot, getVerifiedTableRowKeys } from './table-native-property';
import { formatTableRepeatValue, formatTableCompactDuration } from './table-display';
import { registerFilterDayRefresh } from '../../core/filter-day-refresh';
import { getScopedTrackerSessions } from '../../core/time-scope-values';
import { withTableRowHover } from './table-row-hover';
import { withRetainedAssigneeImages } from '../assignee-chip-image';
import { beginTableLoadPerformance } from './table-load-performance';
import { bindTableCompactAssigneeImage } from './table-assignee-image';
import { showFilterSetPicker } from '../filter-set-picker';
import { renderTableCountdownCell } from './table-countdown-cell';
import { FileView, Notice, Platform, TFile, WorkspaceLeaf, setIcon, type ViewStateResult } from 'obsidian';
import type { OperonIndexer } from '../../indexer/indexer';
import type { PinnedCache } from '../../storage/pinned-cache';
import type { ProjectSerialDisplay } from '../../core/project-serials';
import type { IndexedTask } from '../../types/fields';
import type { GanttDateMarkerKey } from '../../types/gantt';
import type { FilterSet, OperonSettings } from '../../types/settings';
import type { TaskFinderDefaultScopeKey } from '../../types/settings';
import type { TrackerSession } from '../../types/tracker';
import {
	OPERON_TABLE_VIEW_TYPE,
	OPERON_TABLE_FILE_VIEW_TYPE,
	TABLE_LINE_NUMBER_COLUMN_KEY,
	TABLE_TASK_ICON_COLUMN_KEY,
	TABLE_TASK_DATA_TYPE_COLUMN_KEY,
	TABLE_TASK_TREE_COLUMN_KEY,
	type TableColumn,
	type TableLeafState,
	type TablePreset,
	type TablePresetPatch,
	type TablePresetSearchState,
	type TableSummaryFunction,
	createDefaultTablePreset,
	cloneTablePreset,
	cloneTablePresetSearchState,
	resolveTablePresetFilterSet,
	resolveTableDurationDisplayMode,
} from '../../types/table';
import { parseOperonTableFile, serializeOperonTableFile } from '../../storage/table-file';
import type { OperonTableFileDiagnostic } from '../../types/table-file';
import type { TablePresetRegistryPatchControl } from '../../types/table-preset-registry';
import { evaluateTableQuerySummaries, queryTableRows, sortTableTaskTreeSiblings, type TableQueryGroup, type TableQueryResult, type TableQuerySubgroup } from '../../systems/table-query';
import { filterTasksForDisplay as filterTasksForCalendar } from '../../core/filter-display';
import { t } from '../../core/i18n';
import { localNow } from '../../core/local-time';
import { normalizeTaskFieldColor } from '../../core/task-color-source';
import { getConfiguredKeyMappingIcon } from '../../core/key-mapping-icons';
import {
	PROJECT_SERIAL_TABLE_FIELD_KEY,
	applyTablePresetFieldAliases,
	buildEffectiveTableTaskFieldCatalog,
	getTableTaskField,
	resolveTableFieldIcon,
	getTableTaskFieldLabel,
	getTableColumnLabel,
	isEditableTableTaskFieldKey,
	isTablePlainTextField,
	type TableTaskField,
} from './table-field-catalog';
import { getTableFilePropertyIndex, isTableFilePropertyColumnKey, type TableFilePropertyCellValue, type TableFilePropertyField, type TableFilePropertySnapshot } from './table-file-property';
import {
	bindTableFilePropertyRemovalMenu,
	canEditTableFilePropertyCell,
	openTableFilePropertyPicker,
	renderTableFilePropertyValue,
	toRawYamlPropertyExpectation,
	type TableFilePropertyUpdateRequest,
	type TableFilePropertyUpdateResult,
} from './table-file-property-editor';
import {
	formatTableTaskSource,
	parseTableTaskListValue,
} from './table-value-adapter';
import {
	bindTableTaskMediaChipActivation,
	formatTableDependencyTooltipContent,
	formatTableDetailedDatetimeValue,
	formatTableTaskDateSummaryValue,
	isTableTaskMediaField,
	renderTableCellChips,
	renderTableTrackerCell,
	createTableDurationTooltipContent,
} from './table-cell-chip';
import { resolveTableColumnCellAccent, resolveTableIconOnlyCellAccent } from './table-column-color';
import { renderTableDescriptionCellContent, renderTableTextValueDisplay } from './table-description-cell';
import type { FileTaskRenameSuggestion } from '../../core/filename-rule';
import { createFileTaskTitleAfterCommit } from '../file-task-rename-callout';
import { isCompactTaskMarkdownLinkEventTarget } from '../compact-task-markdown-renderer';
import { getTaskSourceOpenModifierLabel, isTaskSourceOpenModifierClick } from '../task-source-open-modifier';
import { bindTableParentTaskCellActivation } from './table-parent-task-cell';
import { formatTableParentTaskTooltipContent } from './table-parent-task-tooltip-content';
import { createCompactTaskMarkdownTooltipContent } from '../operon-hover-tooltip';
import { bindMobileTableViewport, isMobileTableTextInputFocused } from './mobile-table-viewport';
import type { TableValueResolver } from './table-value-cache';
import {
	TABLE_DEFAULT_BODY_HEIGHT,
	TABLE_OVERSCAN_ROWS,
	applyTableColumnAlignmentClass,
	applyTableColumnGeometryClass,
	buildTableColumnGeometry,
	buildTableColumnTemplate,
	buildTableEditableCellKey,
	buildTableEditableCellFocusKey,
	buildTableRenderItems,
	buildTableTaskOrdinalMap,
	createTableFilePropertyRenderProjection,
	findTableEditableCellByFocusKey,
	formatTableRowOrdinal,
	formatTableTaskCount,
	formatTableSearchPlaceholder,
	hasVisibleTableSummaryRule,
	isTableAdminColumn,
	measureTableScrollbarGutterPx,
	resolveTableGroupDisplayLabel,
	resolveTableColumns,
	resolveTableRowHeight,
	truncateTableSubgroupParentLabel,
	type TableColumnGeometry,
	type TableRowOrdinal,
} from './table-surface';
import { projectTableTaskTree, type TableTaskTreeProjection, type TableTaskTreeRenderItem } from './table-task-tree';
import { renderTableTaskTreeCell } from './table-task-tree-cell';
import {
	buildTableGroupSortPresetPatch,
	clearTablePresetSummary,
	resolveTableEditingPreset,
	setTablePresetSummary,
	type TableGroupSortPresetPatchScope,
} from './table-preset-model';
import {
	resolveTableToolbarSurfacePolicy,
	type TableToolbarSurfacePolicy,
} from './table-toolbar-surface-policy';
import { renderTableToolbarComposition } from './table-toolbar-composition';
import {
	TABLE_GANTT_MAX_SPLIT_PERCENT,
	TABLE_GANTT_MIN_SPLIT_PERCENT,
	bindTableGanttDivider,
	bindTableGanttLinkedRowHover,
	bindTableGanttPaneWheel,
	bindTableProxyVerticalKeyboard,
	createTableGanttSessionState,
	isTableScrollTopWithinRetainedCoverage,
	resolveTableRetainedVirtualCoverage,
	resolveTableRetainedVirtualRange,
	resolveTableVisibleRowsRenderAdmission,
	resolveTableGanttViewportRenderWidth,
	resolveTableVirtualRange,
	syncTableGanttCanvasOffset,
	syncTableGanttCanvasOffsets,
	type TableRetainedVirtualCoverage,
	type TableVirtualRange,
	type TableVisibleRowsRenderReason,
} from './table-gantt-split';
import { TableTrailingIdleScheduler } from './table-trailing-idle-scheduler';
import {
	TABLE_GANTT_MIN_AXIS_WIDTH_PX,
	buildTableGanttTimelineLayout,
	renderTableGanttTimeline,
	resolveTableGanttAnchoredScrollLeft,
	resolveTableGanttCenterAnchoredScrollLeft,
	resolveTableGanttInitialScrollLeft,
	resolveTableGanttTodayScrollLeft,
	resolveTableGanttRenderIntent,
	resolveTableGanttStartAnchoredScrollLeft,
	resolveTableGanttViewportCenterAnchor,
	resolveTableGanttViewportStartAnchor,
	shouldRenderTableGanttTimeline,
	syncTableGanttContextHeaderLabels,
	syncTableGanttNavigationRows,
	type TableGanttRenderIntent,
	type TableGanttRenderOptions,
	type GanttTimelineLayout,
} from './table-gantt-renderer';
import { renderTableGanttViewportControls } from './table-gantt-viewport-controls';
import {
	TableGanttInteractionController,
	type TableGanttCommitContext,
	type TableGanttCommitOutcome,
	type TableGanttDependencyCandidateState,
	type TableGanttDependencyMutationOutcome,
} from './table-gantt-interaction';
import { TableGanttTaskModelCache } from './table-gantt-model-cache';
import { TableScrollPerformanceRecorder } from './table-scroll-performance';
import {
	clearTableVirtualRowCache,
	createTableVirtualRowCache,
	orderTableVirtualRowElements,
	reconcileTableVirtualRows,
	getTableRowRevision,
	createTableLiveRowContext,
	resolveTableVirtualRowKey,
} from './table-virtual-row-reconciler';
import { resolveTablePresetPickerButtonState } from './table-preset-visibility';
import {
	TABLE_SEARCH_PREWARM_CHUNK_DELAY_MS,
	TABLE_SEARCH_PREWARM_DELAY_MS,
	TABLE_SEARCH_PREWARM_MAX_TASKS_PER_CHUNK,
	TABLE_SEARCH_PREWARM_TIME_BUDGET_MS,
	TABLE_SEARCH_DEBOUNCE_MS,
	buildTableNoSearchResultCacheKey,
	buildTableSearchCacheScopeKey,
	buildTableSearchVisibleColumnSignature,
	buildTableTaskSearchMatcherSignature,
	createTableTaskSearchMatcherCache,
	isTableSearchNarrowingSafe,
} from './table-search';
import { buildTableRelevantSettingsSignature, buildTableFieldLayoutSignature } from './table-signature';
import { bindTableActiveCellHighlight } from './table-active-cell-highlight';
import {
	TableProgrammaticScrollGuard,
	captureTableSearchFocusRange,
	resolveTableScrollUiDismissal,
	shouldReleaseTableSearchFocusLease,
} from './table-interaction-retention';
import {
	isTableProgressColumnKey,
	renderTableProgressCell,
	resolveTableParentContextContentColumn,
} from './table-progress-cell';
import {
	TABLE_SEARCH_BOX_DEFAULT_SCOPE,
	TABLE_SEARCH_BOX_DISABLED_KEYS,
	TABLE_PARENT_SEARCH_MAX_CANDIDATES,
	TABLE_SEARCH_MAX_QUERY_LENGTH,
	TABLE_SEARCH_PARENT_MIN_QUERY_LENGTH,
	buildTableParentSearchCandidates,
	clampTableSearchQuery,
	cloneTableSearchBoxScopeState,
	getTableActiveTextSearchQuery,
	getTableNormalTextSearchQuery,
	isTableSearchScopeActive,
	isTableActiveTextSearchClearing,
	renderTableParentSearchDropdown,
	renderTableSearchIcon,
	renderTableSearchScopePopover,
	resolveTableSearchBaseScopeTasks,
	resolveTableParentSearchSelection,
	resolveTableParentSearchVisibleTaskIds,
	syncTableSearchWrapClasses,
	type TableParentSearchSelection,
	type TableParentSearchUiState,
} from './table-search-scope';
import { getTableSummaryFunctionsForField, getTableSummaryIdleDelayMs, type TableSummaryCell } from './table-summary';
import { showTableSummaryPicker } from './table-summary-picker';
import {
	getExcludedTablePickerTaskIds,
	getTableManualDatePickerOptions,
	normalizeTablePickerPayload,
} from './table-editing';
import { openTaskFieldPicker } from '../task-field-picker-dispatch';
import { showTextFieldPopover } from '../text-field-popover';
import { resolveTableParentTaskActivation, resolveTableTaskTextEditRoute, resolveTableTaskTextEditTarget } from './table-text-edit-route';
import { showTaskNotePopover } from '../task-note-action';
import {
	buildTrackerSessionEditContext,
	TrackerSessionEditModal,
	type TrackerSessionTaskNoteOptions,
} from '../tracker-session-edit-modal';
import { formatDurationHuman } from '../../systems/tracker-utils';
import { asHTMLElement, getOwnerWindow } from '../../core/dom-compat';
import { getAppLocale } from '../../core/obsidian-app';
import type { ContextualMenuActionHandler } from '../../core/contextual-menu-engine';
import { setAccessibleLabelWithoutTooltip } from '../accessibility-label';
import { closeFloatingPanelsForRoot, resolveSurfaceFloatingHostOptions, snapshotFloatingRectAnchor } from '../field-pickers/common';
import { openWebViewerNewTab } from '../external-link-actions';
import { bindOperonHoverTooltip, cleanupOperonHoverTooltips, closeBoundOperonHoverTooltips } from '../operon-hover-tooltip';
import {
	buildPresetFilterUsageTooltip,
	createUniquePresetFilterName,
	showPresetFilterPopover,
} from '../preset-filter-popover';
import { bindTableTaskContextualHoverMenu, renderTableTaskIconButton, showTableTaskContextualMenu } from './table-task-icon-button';
import { bindTableTaskDataTypeEditorOpen, renderTableTaskDataTypeButton } from './table-task-data-type-button';
import {
	formatTableIconOnlyTooltipContent,
	renderTableCompactDatetimeCell,
	renderTableCompactTextCell,
	renderTableIconOnlyCell,
	resolveTableIconOnlyCellIcon,
	resolveTableValueCellIcon,
} from './table-icon-only-cell';
import { showTableExportMenu } from './table-export-menu';
import { renderTableGanttToolbarToggle, resolveNextTableGanttEnabled } from './table-gantt-toolbar-toggle';
import { showTableGroupSortPopover } from './table-group-sort-popover';
import { getTablePresetPickerLabel, showTablePresetPicker } from './table-preset-picker';
import {
	applyInteractiveTableColumnTemplate,
	cleanupTableHeaderActiveResize,
	createTableHeaderInteractionState,
	renderInteractiveTableHeaderCell,
	shouldUseTableIconOnlyColumn,
	type TableHeaderInteractionState,
	type TableHeaderPresetPatchScope,
} from './table-header-interactions';
import { renderRelatedViewsLauncher } from '../related-views';
import type { RelatedViewCreateTarget, RelatedViewOpenTarget } from '../../types/related-views';
import {
	applyTaskSearchBoxShortcutCommand,
	getTaskSearchBoxRecentModifiedCutoff,
	matchesTaskSearchBoxScope,
	toggleTaskSearchBoxScope,
	type TaskSearchBoxScopeState,
} from '../task-search-box-integration';
import { updateSearchParentHighlight } from '../search-scope-controls';
import type { ProjectSearchCandidate, ProjectSearchMode } from '../../systems/task-search';
import { enginePerfLog, enginePerfNow } from '../../core/engine-perf';
import {
	buildTableLocationCellIndexSignature,
	getTableLocationCellResolver,
	resolveTableLocationCellVisual,
	type TableLocationCellResolver,
	type TableLocationCellVisual,
} from './table-location-cell';
import { showLocationMapPreview } from '../location-map-preview';
import { resolveTablePresetSearchSaveFailureRecovery } from './table-preset-search-recovery';

export interface OperonTableCallbacks {
	getRepeatSkipDates?: (seriesId: string) => string[];
	getRepeatSkipSignature?: () => string;
	resolveTableFile?: (path: string, source: string) => {
		preset: TablePreset | null;
		diagnostics: OperonTableFileDiagnostic[];
	};
	resolveTablePreset?: (presetId: string) => TablePreset | null;
	getTablePresets?: () => readonly TablePreset[];
	onOpenTaskSource?: (operonId: string) => void;
	onOpenTaskEditor?: (operonId: string) => void;
	onOpenPresetSettings?: (presetId: string, options?: { managementMode?: 'full' | 'current-only' }) => void;
	onSelectPreset?: (presetId: string) => void | Promise<void>;
	onSavePresetPatch?: (patch: TablePresetPatch, context: { surfaceToken: string }) => TablePresetRegistryPatchControl;
	onFlushPresetWrites?: (presetId: string) => Promise<void>;
	onSaveFilterSet?: (filterSet: FilterSet) => Promise<void>;
	onUpdateTaskFields?: (operonId: string, payload: Record<string, string>) => void | Promise<boolean>;
	onBulkDeleteTasks?: (plan: TableBulkDeletePlan) => Promise<TableBulkDeleteResult>;
	onFileTaskTitleChanged?: (operonId: string, title: string) => Promise<FileTaskRenameSuggestion | null>;
	onRenameFileTask?: (operonId: string, filename: string) => Promise<void>;
	onUpdateGanttTaskFields?: (
		operonId: string,
		payload: Record<string, string>,
		context?: TableGanttCommitContext,
	) => void | TableGanttCommitOutcome | Promise<TableGanttCommitOutcome>;
	onValidateGanttDependency?: (fromId: string, toId: string) => TableGanttDependencyCandidateState;
	onCreateGanttDependency?: (fromId: string, toId: string) => TableGanttDependencyMutationOutcome | Promise<TableGanttDependencyMutationOutcome>;
	onCreateGanttLinkedTask?: (sourceOperonId: string, side: 'incoming' | 'outgoing') => void;
	onUpdateFileProperty?: (operonId: string, request: TableFilePropertyUpdateRequest) => void | Promise<TableFilePropertyUpdateResult>;
	getTaskSessions?: (operonId: string) => readonly TrackerSession[];
	onAddTaskSession?: (operonId: string, start: string, end: string) => void | Promise<boolean>;
	onEditTaskSession?: (session: TrackerSession, start: string, end: string) => void | Promise<boolean>;
	onDeleteTaskSession?: (session: TrackerSession) => void | Promise<boolean>;
	onStatusIconClick?: (taskId: string) => void | Promise<void>;
	onOpenCheckboxes?: (
		taskId: string,
		actionAnchor?: HTMLElement | null,
		actionAnchorRect?: DOMRect | null,
	) => void | Promise<void>;
	onContextualAction?: ContextualMenuActionHandler;
	onOpenRelatedView?: (target: RelatedViewOpenTarget) => void | Promise<void>;
	onCreateRelatedView?: (target: RelatedViewCreateTarget) => void | Promise<void>;
	getProjectSerialDisplay?: (operonId: string, task?: IndexedTask) => ProjectSerialDisplay | null;
	getProjectSerialSignature?: () => string;
	isTaskPinned?: (taskId: string) => boolean;
	isTaskTracking?: (taskId: string) => boolean;
	hasSubtasks?: (taskId: string) => boolean;
}

export interface OperonTableViewOptions {
	mode?: 'preset' | 'file';
}

let tableSurfaceSequence = 0;

interface TableRenderState {
	performanceTraceId?: number;
	preset: TablePreset;
	columns: TableColumn[];
	taskColumns: TableColumn[];
	rows: IndexedTask[];
	groups: TableQueryGroup[];
	items: TableTaskTreeRenderItem[];
	taskOrdinals: Map<string, number>;
	summaries: Map<string, TableSummaryCell>;
	groupSummaries: Map<string, Map<string, TableSummaryCell>>;
	summariesCalculating: boolean;
	scopedTaskCount: number;
	searchedTaskCount: number;
	settings: OperonSettings;
	allTasks: IndexedTask[];
	additionalFields: readonly TableTaskField[];
	contextRenderFields: readonly TableTaskField[];
	filePropertySignature: string;
	getFilePropertyCell: (task: IndexedTask, columnKey: string) => TableFilePropertyCellValue;
	getFilePropertyCandidates: (columnKey: string) => readonly string[];
	getContextFilePropertyCell: (task: IndexedTask, columnKey: string) => TableFilePropertyCellValue;
	getContextFilePropertyCandidates: (columnKey: string) => readonly string[];
	valueResolver: TableValueResolver;
	locationResolver: TableLocationCellResolver | null;
	locationIndexSignature: string;
	rowHeight: number;
	tableWidthPx: number;
	columnGeometry: TableColumnGeometry;
	scrollbarGutterPx: number;
	normalizedSearchQuery: string;
	searchControlSignature: string;
	shellReuseSignature: string;
	noSearchResultCacheKey: string | null;
}

interface TableResizeObserverLike {
	observe(target: Element): void;
	disconnect(): void;
}

type TableResizeObserverConstructor = new (callback: () => void) => TableResizeObserverLike;

interface TableSearchContext {
	parentSearchUi: TableParentSearchUiState | null;
	activeSearchQuery: string;
	scopedTasks: IndexedTask[];
	scopeFilteredTasks: IndexedTask[];
	taskIdFilter?: Set<string>;
	scopeKey: string;
}

interface TableIncrementalSearchCache {
	scopeKey: string;
	query: string;
	rows: IndexedTask[];
}

interface TableSortedRowsCache {
	key: string;
	rows: IndexedTask[];
}

interface TableNoSearchResultCache {
	key: string;
	result: TableQueryResult;
	summariesEvaluated: boolean;
}

export class OperonTableView extends FileView {
	private state: TableLeafState = {
		presetId: null,
		searchQuery: '',
		scrollTop: 0,
		scrollLeft: 0,
	};
	private renderFrame: number | null = null;
 private renderFrameWindow: Window | null = null;
 private visibleRowsFrameWindow: Window | null = null;
 private tableWindowCleanup: (() => void) | null = null;
	private visibleRowsFrame: number | null = null;
	private horizontalScrollerEl: HTMLElement | null = null;
	private bodyScrollerEl: HTMLElement | null = null;
	private bodyCanvasEl: HTMLElement | null = null;
	private ganttBodyCanvasEl: HTMLElement | null = null;
	private ganttTimelineBodyScrollerEl: HTMLElement | null = null;
	private ganttTimelineHeaderScrollerEl: HTMLElement | null = null;
	private ganttTimelineHeaderEl: HTMLElement | null = null;
	private ganttVerticalSpacerEl: HTMLElement | null = null;
	private tableVerticalSpacerEl: HTMLElement | null = null;
	private ganttTimelineLayout: GanttTimelineLayout | null = null;
	private ganttTimelineItems: readonly TableTaskTreeRenderItem[] | null = null;
	private ganttTimelineSignature: string | null = null;
	private ganttRenderIntent: TableGanttRenderIntent | null = null;
	private ganttRenderInvalidated = false;
	private ganttInteraction: TableGanttInteractionController | null = null;
	private ganttDividerCleanup: ReturnType<typeof bindTableGanttDivider> | null = null;
	private readonly ganttSession = createTableGanttSessionState();
	private readonly ganttTaskModelCache = new TableGanttTaskModelCache();
	private readonly scrollPerformance = new TableScrollPerformanceRecorder('workspace');
	private readonly virtualRows = createTableVirtualRowCache<HTMLElement>();
	private readonly bulkSelection = new TableBulkSelection();
	private bulkSelectionVisible = false;
	private bulkActionBusy = false;
	private bulkSelectionPresetId: string | null = null;
	private appliedGanttPresetSignature: string | null = null;
	private currentRenderState: TableRenderState | null = null;
	private lastRenderedRangeKey: string | null = null;
	private retainedVirtualRange: TableVirtualRange | null = null;
	private retainedVirtualCoverage: TableRetainedVirtualCoverage | null = null;
	private retainedVirtualRangeIdentity: TableRenderState | null = null;
	private readonly persistStateScheduler: TableTrailingIdleScheduler;
	private searchDebounceTimer: number | null = null;
	private tableResizeObserverCleanup: (() => void) | null = null;
	private toolbarLayoutCleanup: (() => void) | null = null;
	private tableCellOpeners = new WeakMap<HTMLElement, () => void>();
	private activePickerClose: (() => void) | null = null;
	private keepActivePickerOnRender = false;
	private retainActivePickerOnScroll = false;
	private readonly programmaticScrollGuard = new TableProgrammaticScrollGuard();
	private readonly headerInteractionState: TableHeaderInteractionState = createTableHeaderInteractionState();
	private pendingCellKey: string | null = null;
	private pendingFocusKey: string | null = null;
	private pendingSearchFocus: {
		input: HTMLInputElement | null;
		ownerDocument: Document;
		start: number;
		end: number;
		explicit: boolean;
		origin: Element | null;
		migrated: boolean;
	} | null = null;
	private searchBlurJob: { owner: Window; id: number | null } | null = null;
	private searchFocusFrame: { owner: Window; id: number | null } | null = null;
	private searchFocusIntentCleanup: (() => void) | null = null;
	private searchFocusClosed = false;
	private pendingMobileTextInputRender = false;
	private mobileViewportCleanup: (() => void) | null = null;
	private mobileScrollGestureUntil = 0;
	private isSearchComposing = false;
	private searchScope: TaskSearchBoxScopeState = cloneTableSearchBoxScopeState(TABLE_SEARCH_BOX_DEFAULT_SCOPE);
	private parentSearchSelection: TableParentSearchSelection | null = null;
	private parentSearchHighlightedIndex = 0;
	private parentSearchDismissed = false;
	private appliedPresetSearchSignature: string | null = null;
	private pendingPresetSearchSignature: string | null = null;
	private readonly searchMatcherCache = createTableTaskSearchMatcherCache();
	private incrementalSearchCache: TableIncrementalSearchCache | null = null;
	private sortedRowsCache: TableSortedRowsCache | null = null;
	private noSearchResultCache: TableNoSearchResultCache | null = null;
	private searchPrewarmTimer: number | null = null;
	private searchPrewarmChunkTimer: number | null = null;
	private searchPrewarmKey: string | null = null;
	private completedSearchPrewarmKey: string | null = null;
	private searchPrewarmIndex = 0;
	private deferSummariesForSearch = false;
	private summaryIdleTimer: number | null = null;
	private summaryRefreshToken = 0;
	private readonly fileMode: boolean;
	private filePreset: TablePreset | null = null;
	private fileSource = '';
	private fileDiagnostics: OperonTableFileDiagnostic[] = [];
	private fileLoadGeneration = 0;
	private lifecycleEpoch = 0;
	private presetSelectionGeneration = 0;
	private fileLoadState: 'loading' | 'loaded' | 'invalid' = 'loading';
	private pagePreviewSurface = false;
	private readonly surfaceToken = `table-surface-${++tableSurfaceSequence}`;

	constructor(
		leaf: WorkspaceLeaf,
		private readonly indexer: OperonIndexer,
		private readonly getSettings: () => OperonSettings,
		private readonly getPinnedCache: () => PinnedCache | null,
		private readonly callbacks: OperonTableCallbacks = {},
		options: OperonTableViewOptions = {},
	) {
		super(leaf);
		this.callbacks = trackLightboxTableCallbacks(leaf, callbacks);
		this.persistStateScheduler = new TableTrailingIdleScheduler(
			80,
			() => { void this.app.workspace.requestSaveLayout(); },
		);
		this.fileMode = options.mode === 'file';
		this.allowNoFile = !this.fileMode;
	}

	getViewType(): string {
		return this.fileMode ? OPERON_TABLE_FILE_VIEW_TYPE : OPERON_TABLE_VIEW_TYPE;
	}

	/** Read the stored definition plus queued patches, never the sanitized render projection. */
	getPropertySourceSnapshot(): string | null {
		if (this.fileMode && (!this.file || this.fileLoadState !== 'loaded')) return null;
		const preset = this.getCurrentPreset();
		if (!preset) return null;
		const source = serializeOperonTableFile(preset);
		if (!this.fileMode || !this.callbacks.resolveTableFile) return source;
		const resolved = this.callbacks.resolveTableFile(this.file!.path, source);
		return resolved.preset ? serializeOperonTableFile(resolved.preset) : null;
	}

	getDisplayText(): string {
		return this.getCurrentPreset()?.name ?? t('table', 'title');
	}

	getIcon(): string {
		return 'table-2';
	}

	getState(): Record<string, unknown> {
		return {
			...super.getState(),
			...this.ensureState(),
			scrollTop: this.bodyScrollerEl?.scrollTop ?? this.state.scrollTop,
			scrollLeft: this.horizontalScrollerEl?.scrollLeft ?? this.state.scrollLeft,
		};
	}

	getRequestedPresetId(): string | null {
		return this.state.presetId;
	}

	isPagePreview(): boolean {
		return this.fileMode && this.isPagePreviewSurface();
	}

	async setState(state: Partial<TableLeafState> | null | undefined, result: ViewStateResult): Promise<void> {
		if (this.fileMode) {
			await super.setState(state, result);
		}
		const previousPresetId = this.state.presetId;
		const nextState = this.normalizeState(state);
		const changed = !areTableLeafStatesEqual(this.state, nextState);
		this.state = nextState;
		if (previousPresetId !== nextState.presetId) {
			cancelTableNativePropertyRequest(this);
			this.lifecycleEpoch += 1;
			this.syncTableSearchStateFromPreset(this.getCurrentPreset(), { force: true });
		}
		this.syncLeafTitle();
		if (changed && this.containerEl.isConnected) {
			this.markDirty();
		}
	}

	async onLoadFile(file: TFile): Promise<void> {
		if (!this.fileMode) return;
		await this.loadTableFile(file);
	}

	async onUnloadFile(_file: TFile): Promise<void> {
		clearTableNativePropertySnapshot(this);
		if (!this.fileMode) return;
		this.lifecycleEpoch += 1;
		this.fileLoadGeneration += 1;
		this.fileLoadState = 'loading';
		this.filePreset = null;
		this.fileSource = '';
		this.fileDiagnostics = [];
		this.currentRenderState = null;
	}

	async onRename(file: TFile): Promise<void> {
		if (!this.fileMode) return;
		await this.loadTableFile(file);
	}

	async reloadCurrentTableFile(): Promise<void> {
		if (!this.fileMode) return;
		const file = this.file;
		if (file) {
			await this.loadTableFile(file);
			return;
		}
		this.fileLoadGeneration += 1;
		this.fileLoadState = 'invalid';
		this.filePreset = null;
		this.fileSource = '';
		this.fileDiagnostics = [{
			code: 'read-failed',
			severity: 'error',
			path: '',
			message: t('table', 'fileNotAttached'),
		}];
		this.currentRenderState = null;
		if (this.containerEl.isConnected) this.render();
	}

	async onOpen(): Promise<void> {
		this.searchFocusClosed = false;
		registerFilterDayRefresh(this, () => { this.markDirty(); this.render(); });
		this.state = this.ensureState();
		this.syncTableSearchStateFromPreset(this.getCurrentPreset(), { force: true });
		this.syncLeafTitle();
		this.registerEvent(this.app.workspace.on('css-change', () => { this.markDirty(); }));
  this.tableWindowCleanup?.();
  let owner = getOwnerWindow(this.contentEl);
  const resize = (): void => { this.closeActivePicker(); this.scheduleVisibleRowsRender(); };
  owner.addEventListener('resize', resize);
  const stopMigration = this.contentEl.onWindowMigrated?.(() => {
   const next = getOwnerWindow(this.contentEl);
   if (owner === next) return;
   const renderPending = this.renderFrame !== null, rowsPending = this.visibleRowsFrame !== null;
   owner.removeEventListener('resize', resize);
   if (this.renderFrame !== null) this.renderFrameWindow?.cancelAnimationFrame(this.renderFrame);
   if (this.visibleRowsFrame !== null) this.visibleRowsFrameWindow?.cancelAnimationFrame(this.visibleRowsFrame);
   this.renderFrame = null; this.visibleRowsFrame = null;
   owner = next; owner.addEventListener('resize', resize);
   this.cancelSearchFocusWork();
   const focus = this.pendingSearchFocus;
   if (focus) {
    focus.migrated = true;
    focus.ownerDocument = this.contentEl.ownerDocument;
    this.watchSearchFocusIntent();
   }
   if (renderPending) this.scheduleRender();
   if (rowsPending) this.scheduleVisibleRowsRender();
   if (!renderPending) this.restoreSearchFocus();
  });
  this.tableWindowCleanup = () => { stopMigration?.(); owner.removeEventListener('resize', resize); };
		this.render();
	}

	async onClose(): Promise<void> {
		this.searchFocusClosed = true;
		this.clearSearchFocus();
  this.tableWindowCleanup?.(); this.tableWindowCleanup = null;
		clearTableNativePending(this.contentEl);
		clearTableNativePropertySnapshot(this);
		this.presetSelectionGeneration += 1;
		this.lifecycleEpoch += 1;
		this.fileLoadGeneration += 1;
		const presetId = this.getCurrentPreset()?.id;
		if (presetId && !this.pagePreviewSurface) await this.callbacks.onFlushPresetWrites?.(presetId);
		this.closeActivePicker();
		this.pendingMobileTextInputRender = false;
		this.mobileScrollGestureUntil = 0;
		if (this.renderFrame !== null) {
			this.renderFrameWindow?.cancelAnimationFrame(this.renderFrame);
			this.renderFrame = null;
		}
		if (this.visibleRowsFrame !== null) {
			this.visibleRowsFrameWindow?.cancelAnimationFrame(this.visibleRowsFrame);
			this.visibleRowsFrame = null;
		}
		this.persistStateScheduler.cancel();
		if (this.searchDebounceTimer !== null) {
			window.clearTimeout(this.searchDebounceTimer);
			this.searchDebounceTimer = null;
		}
		if (this.summaryIdleTimer !== null) {
			window.clearTimeout(this.summaryIdleTimer);
			this.summaryIdleTimer = null;
		}
		this.cancelSearchPrewarm();
		this.cleanupActiveResize();
		this.cleanupTableResizeObserver();
		this.cleanupToolbarLayout();
		this.cleanupMobileViewport();
		this.ganttInteraction?.destroy();
		this.ganttInteraction = null;
		this.ganttDividerCleanup?.();
		this.ganttDividerCleanup = null;
		this.scrollPerformance.destroy();
		this.searchMatcherCache.clear();
		this.incrementalSearchCache = null;
		this.noSearchResultCache = null;
		this.horizontalScrollerEl = null;
		this.bodyScrollerEl = null;
		this.bodyCanvasEl = null;
		this.ganttBodyCanvasEl = null;
		this.ganttTimelineBodyScrollerEl = null;
		this.ganttTimelineHeaderScrollerEl = null;
		this.ganttTimelineHeaderEl = null;
		this.ganttVerticalSpacerEl = null;
		this.tableVerticalSpacerEl = null;
		this.ganttTimelineLayout = null;
		this.ganttTimelineItems = null;
		this.ganttTimelineSignature = null;
		this.ganttRenderIntent = null;
		this.ganttRenderInvalidated = false;
		this.ganttTaskModelCache.clear();
		clearTableVirtualRowCache(this.virtualRows, row => {
			cleanupTaskMediaChipPreviews(row);
			cleanupOperonHoverTooltips(row);
			cleanupTaskContextualHoverMenus(row);
			row.remove();
		});
		this.currentRenderState = null;
		this.lastRenderedRangeKey = null;
		this.retainedVirtualRange = null;
		this.retainedVirtualCoverage = null;
		this.retainedVirtualRangeIdentity = null;
		cleanupTaskMediaChipPreviews(this.contentEl);
		cleanupOperonHoverTooltips(this.contentEl);
		this.contentEl.empty();
	}

	markDirty(): void {
		this.scheduleRender();
	}

	renderIfVisibleOrInvalidate(): void {
		if (!this.containerEl.isConnected || this.containerEl.offsetParent === null) {
			this.closeActivePicker();
			this.cleanupActiveResize();
			this.currentRenderState = null;
			return;
		}
		this.scheduleRender();
	}

	applyRegistryPreset(preset: TablePreset): void {
		if (!this.fileMode || this.filePreset?.id !== preset.id) return;
		cancelTableNativePropertyRequest(this);
		this.lifecycleEpoch += 1;
		this.fileLoadGeneration += 1;
		this.filePreset = cloneTablePreset(preset);
		this.fileLoadState = 'loaded';
		this.state = this.normalizeState({ ...this.state, presetId: preset.id });
		this.syncTableSearchStateFromPreset(preset, { force: true });
		this.renderIfVisibleOrInvalidate();
	}

	private async loadTableFile(file: TFile): Promise<void> {
		cancelTableNativePropertyRequest(this);
		const performanceTrace = beginTableLoadPerformance('table.file.load', getOwnerWindow(this.contentEl));
		this.scrollPerformance.flush();
		this.lifecycleEpoch += 1;
		const generation = this.fileLoadGeneration + 1;
		this.fileLoadGeneration = generation;
		const expectedPath = file.path;
		this.fileLoadState = 'loading';
		this.currentRenderState = null;
		if (this.containerEl.isConnected) this.render();
		performanceTrace?.mark('loadingShell');
		try {
			const source = await this.app.vault.read(file);
			performanceTrace?.mark('read');
			if (!this.isCurrentFileLoad(generation, expectedPath)) return;
			this.fileSource = source;
			const resolved = this.callbacks.resolveTableFile?.(expectedPath, source);
			const parsed = resolved ? null : parseOperonTableFile(source, expectedPath);
			this.filePreset = resolved?.preset ?? (parsed?.status === 'valid' ? parsed.preset : null);
			this.fileDiagnostics = resolved?.diagnostics ?? (parsed?.diagnostics ? [...parsed.diagnostics] : []);
			this.fileLoadState = this.filePreset ? 'loaded' : 'invalid';
			performanceTrace?.mark('resolve');
		} catch (error) {
			if (!this.isCurrentFileLoad(generation, expectedPath)) return;
			this.fileLoadState = 'invalid';
			this.filePreset = null;
			this.fileSource = '';
			this.fileDiagnostics = [{
				code: 'read-failed',
				severity: 'error',
				path: file.path,
				message: error instanceof Error ? error.message : String(error),
			}];
		}
		this.state = this.normalizeState({
			...this.state,
			presetId: this.filePreset?.id ?? null,
		});
		this.syncTableSearchStateFromPreset(this.getCurrentPreset(), { force: true });
		this.syncLeafTitle();
		if (this.containerEl.isConnected) this.render();
		// Error paths have no complete phase breakdown; only report successful resolution phases.
		if (this.fileLoadState === 'loaded') performanceTrace?.mark('render');
		performanceTrace?.setContext({ presetId: this.filePreset?.id ?? '', generation });
		performanceTrace?.finish(this.fileLoadState, () => this.containerEl.isConnected
			&& this.isCurrentFileLoad(generation, expectedPath));
	}

	private isCurrentFileLoad(generation: number, expectedPath: string): boolean {
		return generation === this.fileLoadGeneration && this.file?.path === expectedPath;
	}

	private renderLoadingTableFile(): void {
		clearTableNativePending(this.contentEl);
		this.currentRenderState = null;
		this.cleanupActiveResize();
		this.cleanupTableResizeObserver();
		this.cleanupToolbarLayout();
		this.cleanupMobileViewport();
		cleanupTaskMediaChipPreviews(this.contentEl);
		cleanupOperonHoverTooltips(this.contentEl);
		this.contentEl.empty();
		this.contentEl.removeClass('operon-table-file-error-view');
		this.contentEl.addClass('operon-table-view', 'operon-table-file-loading-view');
		const root = this.contentEl.createDiv('operon-table-file-error operon-table-file-loading');
		root.setAttribute('role', 'status');
		root.setAttribute('aria-live', 'polite');
		const heading = root.createDiv('operon-table-file-error-heading operon-table-file-loading-heading');
		const icon = heading.createSpan('operon-table-file-error-icon operon-table-file-loading-icon');
		setIcon(icon, 'loader-circle');
		heading.createEl('h2', { text: this.file?.name ?? t('table', 'title') });
		root.createEl('p', { text: t('table', 'fileLoading') });
	}

	private renderInvalidTableFile(): void {
		clearTableNativePending(this.contentEl);
		this.cleanupActiveResize();
		this.cleanupTableResizeObserver();
		this.cleanupToolbarLayout();
		this.cleanupMobileViewport();
		cleanupTaskMediaChipPreviews(this.contentEl);
		cleanupOperonHoverTooltips(this.contentEl);
		this.contentEl.empty();
		this.contentEl.removeClass('operon-table-file-loading-view');
		this.contentEl.addClass('operon-table-view', 'operon-table-file-error-view');
		const root = this.contentEl.createDiv('operon-table-file-error');
		const heading = root.createDiv('operon-table-file-error-heading');
		const icon = heading.createSpan('operon-table-file-error-icon');
		setIcon(icon, 'file-warning');
		heading.createEl('h2', { text: this.file?.name ?? t('table', 'title') });
		root.createEl('p', { text: t('table', 'fileOpenFailed') });
		if (this.fileDiagnostics.length > 0) {
			const diagnostics = root.createEl('ul', { cls: 'operon-table-file-diagnostics' });
			for (const entry of this.fileDiagnostics) {
				diagnostics.createEl('li', { text: this.getTableFileDiagnosticText(entry) });
			}
		}
		const source = root.createEl('pre', { cls: 'operon-table-file-source' });
		source.createEl('code', { text: this.fileSource });
	}

	private getTableFileDiagnosticText(entry: OperonTableFileDiagnostic): string {
		const keyByCode: Record<OperonTableFileDiagnostic['code'], string> = {
			'invalid-json': 'fileDiagnosticInvalidJson',
			'invalid-root': 'fileDiagnosticInvalidRoot',
			'invalid-format': 'fileDiagnosticInvalidFormat',
			'unsupported-version': 'fileDiagnosticUnsupportedVersion',
			'missing-field': 'fileDiagnosticMissingField',
			'invalid-field': 'fileDiagnosticInvalidField',
			'unknown-field': 'fileDiagnosticUnknownField',
			'read-failed': 'fileDiagnosticReadFailed',
			'duplicate-id': 'fileDiagnosticDuplicateId',
		};
		const message = t('table', keyByCode[entry.code]);
		return entry.field ? `${entry.field}: ${message}` : message;
	}

	render(): void {
		withTableRowHover(this.contentEl, () => {
			withRetainedAssigneeImages(this.app, this.contentEl, () => this.renderTableContents());
		});
	}

	private renderTableContents(): void {
		if (!this.keepActivePickerOnRender) {
			this.closeActivePicker();
		}
		const renderStartedAt = enginePerfNow();
		if (this.renderFrame !== null) {
			this.renderFrameWindow?.cancelAnimationFrame(this.renderFrame);
			this.renderFrame = null;
		}
		this.state = this.ensureState();
		this.syncLeafTitle();
		this.pagePreviewSurface = this.fileMode && this.isPagePreviewSurface();
		if (this.fileMode && this.fileLoadState === 'loading') {
			cancelTableNativePropertyRequest(this);
			this.renderLoadingTableFile();
			return;
		}
		if (this.fileMode && this.fileLoadState === 'invalid') {
			cancelTableNativePropertyRequest(this);
			this.renderInvalidTableFile();
			return;
		}
		const previousRenderState = this.currentRenderState ?? getPendingTableRenderState<TableRenderState>(this.contentEl);
		const activeElement = asHTMLElement(this.contentEl.ownerDocument.activeElement, this.contentEl);
		const activeSearchInput = activeElement?.tagName === 'INPUT'
			&& activeElement.matches('.operon-table-search-input')
			&& this.contentEl.contains(activeElement)
			? activeElement as HTMLInputElement
			: null;
		if (activeSearchInput && !this.pendingSearchFocus?.explicit) {
			this.rememberSearchFocus(activeSearchInput);
		} else if (!this.canRestoreSearchFocus()) {
			this.clearSearchFocus();
		}

		const settings = this.getSettings();
		const tablePresets = this.getAvailableTablePresets();
		const projectSerialSignature = this.callbacks.getProjectSerialSignature?.() ?? '';
		const preset = this.getCurrentPreset() ?? tablePresets[0] ?? createDefaultTablePreset();
		if (this.bulkSelectionPresetId !== preset.id) {
			this.bulkSelection.clear();
			this.bulkSelectionPresetId = preset.id;
		}
		const renderTrace = beginTableLoadPerformance('table.render.detail', getOwnerWindow(this.contentEl));
		renderTrace?.setContext({ presetId: preset.id, sortRules: preset.sortRules.length });
		this.syncGanttSessionFromPreset(preset);
		this.syncTableSearchStateFromPreset(preset);
			const filterSet = preset ? resolveTablePresetFilterSet(preset, settings.filterSets) : null;
			const tasks = this.indexer.getAllTasks();
			const tasksResolvedAt = enginePerfNow();
			const filterFilePropertyContext = getTableFilePropertyIndex(this.app).getSnapshot(
				tasks,
				this.indexer.getGeneration(),
				{ keyMappings: settings.keyMappings },
			);
			const searchContext = this.resolveTableSearchContext(filterSet, tasks, settings, filterFilePropertyContext);
		const searchContextResolvedAt = enginePerfNow();
		renderTrace?.mark('scope');
		const baseFilePropertySnapshot = filterFilePropertyContext;
		const usesNativeProperties = [
			...preset.columns.map(column => column.key), ...preset.sortRules.map(rule => rule.key),
			...preset.summaries.map(rule => rule.key), preset.groupBy, preset.subgroupBy,
		].some(key => !!key && isTableFilePropertyColumnKey(key));
		const filePropertySnapshot = getTableNativePropertySnapshot(
			this, this.app, baseFilePropertySnapshot, searchContext.scopeFilteredTasks, this.indexer.getGeneration(), settings,
			() => { if (this.contentEl.isConnected) this.render(); }, usesNativeProperties,
		);
		if (filePropertySnapshot.loading) {
			if (retainTableNativePending(this.contentEl, preset.id, previousRenderState?.preset.id, t('settings', 'languagePackUpdating'), getVerifiedTableRowKeys(this.app, this.virtualRows.rows.values(), previousRenderState, id => this.indexer.getTask(id)), previousRenderState)) {
				// Retain pixels only: pending values must not drive export, queries or deferred rows.
				this.currentRenderState = null;
				this.cancelSearchPrewarm();
				this.closeActivePicker();
				closeFloatingPanelsForRoot(this.contentEl);
				hideTaskContextualHoverMenu(true, this.contentEl);
				closeBoundOperonHoverTooltips(this.contentEl);
				this.cleanupActiveResize();
				this.ganttInteraction?.suspend();
				this.ganttDividerCleanup?.suspend();
			} else {
				this.renderLoadingTableFile();
			}
			renderTrace?.finish('loaded', () => this.containerEl.isConnected);
			return;
		}
		clearTableNativePending(this.contentEl);

		const resolvedColumns = resolveTableColumns(preset, settings);
		const taskColumns = resolvedColumns.taskColumns.map(column => ({ ...column }));
		const columns = resolvedColumns.renderColumns.map(column => ({ ...column }));
		if (this.bulkSelectionVisible) {
			columns.unshift({ key: TABLE_BULK_SELECT_COLUMN, kind: 'admin', widthPx: 42 });
		}
		const locationResolver = getTableLocationCellResolver(this.app, settings, columns);
		const locationIndexSignature = buildTableLocationCellIndexSignature(this.app, settings, columns);
		const normalizedSearchQuery = searchContext.activeSearchQuery.trim().toLocaleLowerCase();
		const searchCacheScopeKey = buildTableSearchCacheScopeKey(
			`${searchContext.scopeKey}|fileProperties=${filePropertySnapshot.signature}|repeatSkips=${this.callbacks.getRepeatSkipSignature?.() ?? ''}`,
			taskColumns,
			preset.sortRules,
		);
		const noSearchResultCacheKey = buildTableNoSearchResultCacheKey(
			`${searchContext.scopeKey}|fileProperties=${filePropertySnapshot.signature}|repeatSkips=${this.callbacks.getRepeatSkipSignature?.() ?? ''}`,
			taskColumns,
			preset,
		);
		const cachedNoSearchResult = !normalizedSearchQuery
			&& this.noSearchResultCache?.key === noSearchResultCacheKey
			&& this.noSearchResultCache.summariesEvaluated
			? this.noSearchResultCache
			: null;
		const searchMatcher = normalizedSearchQuery
			? this.searchMatcherCache.getMatcher({
				tasks,
				settings,
				generation: this.indexer.getGeneration(),
				columns: taskColumns,
				valueResolverOptions: { getProjectSerialDisplay: this.callbacks.getProjectSerialDisplay, getRepeatSkipDates: this.callbacks.getRepeatSkipDates },
				valueResolverSignature: `${projectSerialSignature}|fileProperties=${filePropertySnapshot.signature}|repeatSkips=${this.callbacks.getRepeatSkipSignature?.() ?? ''}`,
				filePropertyContext: filePropertySnapshot,
			})
			: undefined;
		const matcherResolvedAt = enginePerfNow();
		renderTrace?.mark('matcher');
		const sortedSearchBaseRows = normalizedSearchQuery
			? this.resolveSortedSearchBaseRows({
				preset,
				filterSet,
				tasks,
				settings,
				searchContext,
				columns: taskColumns,
					cacheKey: searchCacheScopeKey,
					filePropertySnapshot,
					filterFilePropertyContext,
				})
			: null;
		const precomputedSearchedTasks = normalizedSearchQuery && searchMatcher
			? this.resolveIncrementalSearchedTasks(
				sortedSearchBaseRows ?? searchContext.scopeFilteredTasks,
				normalizedSearchQuery,
				searchMatcher,
				searchCacheScopeKey,
			)
			: undefined;
		const cachedEmptySearchRows = !normalizedSearchQuery && this.sortedRowsCache?.key === searchCacheScopeKey
			? this.sortedRowsCache.rows
			: undefined;
		const precomputedRowsForQuery = precomputedSearchedTasks ?? cachedEmptySearchRows;
		if (!normalizedSearchQuery) {
			this.incrementalSearchCache = null;
		}
		const activeSummaryRules = preset.summaries.filter(rule => getTableSummaryFunctionsForField(
			rule.key,
			settings,
			filePropertySnapshot.fields,
		).includes(rule.function));
		const hasSummaryRow = hasVisibleTableSummaryRule(activeSummaryRules, taskColumns);
		const shouldDeferSummaries = !cachedNoSearchResult && this.deferSummariesForSearch && hasSummaryRow;
		if (cachedNoSearchResult) {
			this.deferSummariesForSearch = false;
		}
		const result = cachedNoSearchResult?.result ?? queryTableRows({
			weekNumbering: localWeekNumbering(settings.weeklyNoteFormat),
			sortCacheOwner: this,
			preset,
			filterSet,
			tasks,
			priorities: settings.priorities,
			pinnedCache: this.getPinnedCache(),
				getRepeatSkipDates: this.callbacks.getRepeatSkipDates,
				projectSerialScopes: settings.projectSerialScopes,
				filePropertyContext: filterFilePropertyContext,
			settings,
			searchQuery: searchContext.activeSearchQuery,
			searchMatcher,
			precomputedScopedTasks: searchContext.scopedTasks,
			precomputedScopeFilteredTasks: searchContext.scopeFilteredTasks,
			precomputedSearchedTasks,
			precomputedRows: precomputedRowsForQuery,
			taskIdFilter: searchContext.taskIdFilter,
			summaryMode: shouldDeferSummaries ? 'skip' : 'evaluate',
			summaryKeys: new Set(taskColumns.map(column => column.key)),
			performanceTraceId: renderTrace?.id,
			valueResolverOptions: {
				getProjectSerialDisplay: this.callbacks.getProjectSerialDisplay,
				filePropertyContext: filePropertySnapshot,
				getFilePropertyValue: (task, key) => isTableFilePropertyColumnKey(key)
					? filePropertySnapshot.getCell(task, key).normalizedValue
					: null,
			},
		});
		const queryResolvedAt = enginePerfNow();
		renderTrace?.mark('query');
		renderTrace?.setContext({ presetId: preset.id, tasks: tasks.length, rows: result.rows.length, columns: columns.length, sortRules: preset.sortRules.length, summaryRules: preset.summaries.length });
		if (!normalizedSearchQuery && !cachedNoSearchResult) {
			this.noSearchResultCache = {
				key: noSearchResultCacheKey,
				result,
				summariesEvaluated: !shouldDeferSummaries,
			};
		}
		const rowHeight = resolveTableRowHeight(result.preset);
		const columnGeometry = buildTableColumnGeometry(columns, settings);
		const tableWidthPx = columnGeometry.tableWidthPx;
		const scrollbarGutterPx = measureTableScrollbarGutterPx(this.contentEl.ownerDocument);
		const searchControlSignature = this.buildSearchControlSignature(searchContext.parentSearchUi);
		const ordinalItems = buildTableRenderItems(
			result.rows,
			result.groups,
			[],
			hasSummaryRow,
			result.valueResolver.taskLookup,
		);
		const baseItems = result.preset.collapsedGroupKeys.length === 0
			? ordinalItems
			: buildTableRenderItems(
				result.rows,
				result.groups,
				result.preset.collapsedGroupKeys,
				hasSummaryRow,
				result.valueResolver.taskLookup,
			);
		const taskOrdinals = buildTableTaskOrdinalMap(ordinalItems);
		const taskTreeEnabled = taskColumns.some(column => column.key === TABLE_TASK_TREE_COLUMN_KEY);
		const items: TableTaskTreeRenderItem[] = taskTreeEnabled
			? projectTableTaskTree(baseItems, tasks, result.preset.expandedTaskTreeIds, siblings => sortTableTaskTreeSiblings(
				siblings,
				result.preset.sortRules,
				result.valueResolver,
				settings.priorities,
				settings,
			), taskOrdinals)
			: baseItems;
		const contextFilePropertySnapshot = filePropertySnapshot;
		const filePropertyRenderProjection = createTableFilePropertyRenderProjection(
			filePropertySnapshot,
			contextFilePropertySnapshot,
			columns,
		);
		this.currentRenderState = {
			performanceTraceId: renderTrace?.id,
			preset: result.preset,
			columns,
			taskColumns,
			rows: result.rows,
			groups: result.groups,
			items,
			taskOrdinals,
			summaries: result.summaries,
			groupSummaries: result.groupSummaries,
			scopedTaskCount: result.counts.scoped,
			searchedTaskCount: result.counts.searched,
			settings,
			allTasks: tasks,
			additionalFields: filePropertySnapshot.fields,
			contextRenderFields: filePropertyRenderProjection.fields,
			filePropertySignature: filePropertyRenderProjection.signature,
			getFilePropertyCell: (task, columnKey) => filePropertyRenderProjection.getCell(task, columnKey, false),
			getFilePropertyCandidates: columnKey => filePropertyRenderProjection.getCandidates(columnKey, false),
			getContextFilePropertyCell: (task, columnKey) => filePropertyRenderProjection.getCell(task, columnKey, true),
			getContextFilePropertyCandidates: columnKey => filePropertyRenderProjection.getCandidates(columnKey, true),
			valueResolver: result.valueResolver,
			locationResolver,
			locationIndexSignature,
			summariesCalculating: shouldDeferSummaries,
			rowHeight,
			tableWidthPx,
			columnGeometry,
			scrollbarGutterPx,
			normalizedSearchQuery,
			searchControlSignature,
			noSearchResultCacheKey: normalizedSearchQuery ? null : noSearchResultCacheKey,
			shellReuseSignature: this.buildTableShellReuseSignature({
				preset: result.preset,
				columns,
				settings,
				rowHeight,
				tableWidthPx,
				columnGeometry,
				scrollbarGutterPx,
				searchControlSignature,
				locationIndexSignature,
				projectSerialSignature,
				filePropertySignature: buildTableFieldLayoutSignature(filePropertyRenderProjection.fields),
			}),
		};
		renderTrace?.mark('items');
		this.lastRenderedRangeKey = null;
		if (shouldDeferSummaries) {
			this.scheduleDeferredSummaryRefresh();
		}
		this.scheduleSearchPrewarm(
			tasks,
			searchContext.scopeFilteredTasks,
			settings,
			taskColumns,
			normalizedSearchQuery,
			filePropertySnapshot,
		);

		renderTrace?.mark('scheduling');
		if (this.canReuseTableShell(previousRenderState, this.currentRenderState, searchContext.parentSearchUi)) {
			this.updateExistingTableShell(result.counts.final, this.isSearchEmpty(result.counts.scoped));
			this.lastRenderedRangeKey = null;
			if (this.horizontalScrollerEl) {
				this.programmaticScrollGuard.set(this.horizontalScrollerEl, { scrollLeft: this.state.scrollLeft });
			}
			if (this.bodyScrollerEl) {
				this.programmaticScrollGuard.set(this.bodyScrollerEl, { scrollTop: this.state.scrollTop });
				renderTrace?.mark('shell');
				this.renderVisibleRows(false);
				renderTrace?.mark('visibleRows');
			}
			this.restoreSearchFocus();
			renderTrace?.finish('loaded', () => this.containerEl.isConnected);
			enginePerfLog(
				'table.render',
				`${Math.round(enginePerfNow() - renderStartedAt)}ms`,
				`tasks=${tasks.length}`,
				`rows=${result.rows.length}`,
				`shell=reuse`,
				`stages=tasks:${Math.round(tasksResolvedAt - renderStartedAt)},scope:${Math.round(searchContextResolvedAt - tasksResolvedAt)},matcher:${Math.round(matcherResolvedAt - searchContextResolvedAt)},query:${Math.round(queryResolvedAt - matcherResolvedAt)},dom:${Math.round(enginePerfNow() - queryResolvedAt)}`,
			);
			return;
		}

		this.cleanupActiveResize();
		this.cleanupTableResizeObserver();
		this.cleanupToolbarLayout();
		this.cleanupMobileViewport();
		cleanupTaskMediaChipPreviews(this.contentEl);
		cleanupOperonHoverTooltips(this.contentEl);
		this.contentEl.empty();
		this.contentEl.removeClass('operon-table-file-error-view', 'operon-table-file-loading-view');
		this.contentEl.addClass('operon-table-view');
		const root = this.contentEl.createDiv('operon-table-root operon-task-chip-surface');
		this.bindMobileViewport(root);
		root.addClass(`operon-table-density-${result.preset.display.density}`);
		root.style.setProperty('--operon-table-row-height', `${rowHeight}px`);
		this.renderToolbar(root, result.preset, result.counts.final, this.state.searchQuery, searchContext.parentSearchUi);
		this.renderTable(root, columns, rowHeight);
		if (result.rows.length === 0) {
			this.renderEmptyState(root, this.isSearchEmpty(result.counts.scoped));
		}
		if (this.horizontalScrollerEl) {
			this.programmaticScrollGuard.set(this.horizontalScrollerEl, { scrollLeft: this.state.scrollLeft });
		}
		if (this.bodyScrollerEl) {
			this.programmaticScrollGuard.set(this.bodyScrollerEl, { scrollTop: this.state.scrollTop });
			renderTrace?.mark('shell');
			this.renderVisibleRows(true);
			renderTrace?.mark('visibleRows');
		}
		this.restorePendingCellFocus();
		this.restoreSearchFocus();
		renderTrace?.finish('loaded', () => this.containerEl.isConnected);
		enginePerfLog(
			'table.render',
			`${Math.round(enginePerfNow() - renderStartedAt)}ms`,
			`tasks=${tasks.length}`,
			`rows=${result.rows.length}`,
			`stages=tasks:${Math.round(tasksResolvedAt - renderStartedAt)},scope:${Math.round(searchContextResolvedAt - tasksResolvedAt)},matcher:${Math.round(matcherResolvedAt - searchContextResolvedAt)},query:${Math.round(queryResolvedAt - matcherResolvedAt)},dom:${Math.round(enginePerfNow() - queryResolvedAt)}`,
		);
	}

	private isPagePreviewSurface(): boolean {
		return this.containerEl.closest('.hover-popover, .popover.hover-popover') !== null;
	}

	private scheduleRender(): void {
		if (this.renderFrame !== null) return;
		if (this.searchFocusFrame?.id != null) this.searchFocusFrame.owner.cancelAnimationFrame(this.searchFocusFrame.id);
		this.searchFocusFrame = null;
		this.renderFrameWindow = getOwnerWindow(this.contentEl);
		this.renderFrame = this.renderFrameWindow.requestAnimationFrame(() => {
			this.renderFrame = null;
			this.render();
		});
	}

	private canReuseTableShell(
		previous: TableRenderState | null,
		next: TableRenderState | null,
		parentSearchUi: TableParentSearchUiState | null,
	): boolean {
		if (!previous || !next || !this.bodyScrollerEl || !this.bodyCanvasEl) return false;
		if (parentSearchUi?.dropdownVisible) return false;
		if (previous.preset.id !== next.preset.id) return false;
		if (previous.preset.groupBy !== next.preset.groupBy) return false;
		if (previous.preset.groupOrder !== next.preset.groupOrder) return false;
		if (previous.preset.subgroupBy !== next.preset.subgroupBy) return false;
		if (previous.preset.subgroupOrder !== next.preset.subgroupOrder) return false;
		if (previous.preset.display.density !== next.preset.display.density) return false;
		if (previous.rowHeight !== next.rowHeight) return false;
		if (previous.tableWidthPx !== next.tableWidthPx || previous.scrollbarGutterPx !== next.scrollbarGutterPx) return false;
		if (previous.columnGeometry.signature !== next.columnGeometry.signature) return false;
		if (previous.searchControlSignature !== next.searchControlSignature) return false;
		if (previous.shellReuseSignature !== next.shellReuseSignature) return false;
		return buildTableColumnTemplate(previous.columns) === buildTableColumnTemplate(next.columns)
			&& buildTableSearchVisibleColumnSignature(previous.columns) === buildTableSearchVisibleColumnSignature(next.columns);
	}

	private buildSearchControlSignature(parentSearchUi: TableParentSearchUiState | null): string {
		const searchQuery = this.ensureState().searchQuery;
		return [
			isTableSearchScopeActive(this.searchScope, this.parentSearchSelection, searchQuery) ? 'active' : 'inactive',
			JSON.stringify(this.searchScope),
			this.parentSearchSelection
				? `${this.parentSearchSelection.mode}:${this.parentSearchSelection.parentId}:${this.parentSearchSelection.parentName}`
				: '',
			parentSearchUi
				? `${parentSearchUi.mode}:${parentSearchUi.selectedParentId ?? ''}:${parentSearchUi.dropdownVisible ? 'open' : 'closed'}`
				: '',
		].join('|');
	}

	private buildTableShellReuseSignature(input: {
		preset: TablePreset;
		columns: readonly TableColumn[];
		settings: OperonSettings;
		rowHeight: number;
		tableWidthPx: number;
		columnGeometry: TableColumnGeometry;
		scrollbarGutterPx: number;
		searchControlSignature: string;
		locationIndexSignature: string;
		projectSerialSignature: string;
		filePropertySignature: string;
	}): string {
		return [
			JSON.stringify(input.preset),
			input.rowHeight,
			input.tableWidthPx,
			input.scrollbarGutterPx,
			input.columnGeometry.signature,
			buildTableColumnTemplate(input.columns),
			buildTableSearchVisibleColumnSignature(input.columns),
			input.searchControlSignature,
			input.filePropertySignature,
			input.settings.dateDisplayFormat,
			this.ganttSession.enabled ? 'gantt-split' : 'table-only',
			JSON.stringify(this.getAvailableTablePresets().map(preset => [preset.id, preset.name])),
			JSON.stringify(input.settings.presetFavorites.table),
			buildTableRelevantSettingsSignature(input.settings),
		].join('|');
	}

	private updateExistingTableShell(taskCount: number, searchEmpty: boolean): void {
		const searchPlaceholder = formatTableSearchPlaceholder(taskCount);
		const searchInput = this.contentEl.querySelector<HTMLInputElement>('.operon-table-search-input');
		if (searchInput) {
			searchInput.placeholder = searchPlaceholder;
			setAccessibleLabelWithoutTooltip(searchInput, searchPlaceholder);
			if (searchInput.value !== this.state.searchQuery) {
				searchInput.value = this.state.searchQuery;
			}
		}
		this.contentEl.querySelector<HTMLElement>('.operon-table-shell')?.setAttribute(
			'aria-rowcount',
			String((this.currentRenderState?.items.length ?? 0) + 1),
		);
		const root = this.contentEl.querySelector<HTMLElement>('.operon-table-root');
		if (!root) return;
		root.querySelector<HTMLElement>('.operon-table-empty')?.remove();
		if (taskCount === 0) {
			this.renderEmptyState(root, searchEmpty);
		}
	}

	private renderToolbar(
		root: HTMLElement,
		preset: TablePreset,
		taskCount: number,
		searchQuery: string,
		parentSearchUi: TableParentSearchUiState | null,
	): void {
		const settings = this.getSettings();
		const tablePresets = this.getAvailableTablePresets();
		const surfacePolicy = this.getToolbarSurfacePolicy();
		this.cleanupToolbarLayout();
		const composed = renderTableToolbarComposition({
			root,
			surfaceTitle: t('table', 'title'),
			activePreset: preset,
			presets: tablePresets,
			favorites: settings.presetFavorites,
			policy: surfacePolicy,
			onSelectPreset: presetId => this.selectTablePreset(presetId),
			slots: {
				renderRelatedViews: titleWrap => this.renderTableRelatedViewsButton(titleWrap, preset),
				renderPresetPicker: end => this.renderTablePresetPicker(end, tablePresets, preset),
				renderGroupSort: end => this.renderTableGroupSortPopoverButton(end, preset),
				renderFilter: end => this.renderTableFilterPopoverButton(end, preset),
				renderSettings: end => this.renderTablePresetSettingsButton(
					end,
					preset,
					surfacePolicy.settingsManagementMode,
				),
				renderGantt: end => this.renderTableGanttToggle(end, preset),
				renderSearch: end => this.renderTableToolbarSearch(
					end,
					taskCount,
					searchQuery,
					parentSearchUi,
				),
				renderExport: end => {
					this.renderTableBulkToggle(end);
					this.renderTableExportButton(end);
				},
			},
		});
		this.toolbarLayoutCleanup = composed.disposeLayout;
	}

	private renderTableBulkToggle(end: HTMLElement): void {
		const button = end.createEl('button', { cls: 'operon-table-toolbar-icon-button', attr: { 'aria-label': t('table', 'bulkSelectionToggle'), 'aria-pressed': String(this.bulkSelectionVisible), title: t('table', 'bulkSelectionToggle') } });
		setIcon(button, 'list-checks');
		button.disabled = this.bulkActionBusy;
		button.addEventListener('click', () => {
			this.bulkSelectionVisible = !this.bulkSelectionVisible;
			if (!this.bulkSelectionVisible) this.bulkSelection.clear();
			this.render();
		});
		if (!this.bulkSelectionVisible) return;
		const actions = end.createEl('button', { cls: 'operon-table-bulk-actions', text: t('table', 'bulkActions', { count: String(this.bulkSelection.size) }) });
		actions.disabled = this.bulkActionBusy || !this.bulkSelection.size;
		actions.addEventListener('click', () => this.openBulkActions());
	}

	private openBulkActions(): void {
		if (this.bulkActionBusy || !this.bulkSelection.size) return;
		const ids = this.bulkSelection.ids();
		new TableBulkActionModal(this.app, this.getSettings(), this.indexer.getAllTasks(), ids,
			payload => { void this.applyBulkFields(ids, payload); },
			() => this.confirmBulkDelete(ids),
		).open();
	}

	private async applyBulkFields(ids: string[], payload: Record<string, string>): Promise<void> {
		const update = this.callbacks.onUpdateTaskFields;
		if (!update || this.bulkActionBusy) return;
		this.bulkActionBusy = true;
		this.syncBulkSelection();
		try {
			const result = await runTableBulkOperation(ids, async id => {
				if (this.indexer.hasDuplicateOperonIdConflict(id) || !this.indexer.getTask(id)) return false;
				const parent = payload.parentTask;
				if (parent && !bulkParentCandidates(this.indexer.getAllTasks(), ids).some(task => task.operonId === parent)) return false;
				return await update(id, payload) !== false;
			});
			for (const id of result.succeeded) this.bulkSelection.set(id, false);
			new Notice(t('table', 'bulkResult', { success: String(result.succeeded.length), failed: String(result.failed.length) }));
		} finally {
			this.bulkActionBusy = false;
			this.render();
		}
	}

	private confirmBulkDelete(ids: string[]): void {
		if (!this.callbacks.onBulkDeleteTasks || this.bulkActionBusy) return;
		const plan = planTableBulkDelete(ids, snapshotTableBulkDeleteTasks(this.indexer));
		if (!plan) { new Notice(t('table', 'bulkChanged')); return; }
		const taskLabel = (id: string): string => {
			const task = this.indexer.getTask(id);
			return task ? `${task.description} (${id}, ${task.primary.filePath})` : id;
		};
		new ConfirmActionModal(this.app, {
			title: t('table', 'bulkDelete'),
			message: t('table', 'bulkDeleteWarning'),
			confirmText: t('table', 'bulkDeleteConfirm'),
			cancelText: t('table', 'bulkCancel'),
			danger: true,
			initialFocus: 'cancel',
			renderDetails: content => {
				const add = (label: string, values: readonly string[]): void => {
					content.createEl('h3', { text: `${label} (${values.length})` });
					const list = content.createEl('ul');
					for (const value of values) list.createEl('li', { text: value });
				};
				add(t('table', 'bulkSelected'), plan.selectedIds.map(taskLabel));
				add(t('table', 'bulkCollateral'), plan.collateralIds.map(taskLabel));
				add(t('table', 'bulkOrphans'), plan.orphanedIds.map(taskLabel));
				add(t('table', 'bulkDependencies'), plan.dependencyIds.map(taskLabel));
				add(t('table', 'bulkFiles'), plan.trashedFiles);
			},
		}, confirmed => { if (confirmed) void this.executeBulkDelete(plan); }).open();
	}

	private async executeBulkDelete(plan: TableBulkDeletePlan): Promise<void> {
		const remove = this.callbacks.onBulkDeleteTasks;
		if (!remove || this.bulkActionBusy) return;
		this.bulkActionBusy = true;
		this.syncBulkSelection();
		try {
			const result = await remove(plan);
			for (const id of result.deletedIds) this.bulkSelection.set(id, false);
			new Notice(result.outcome === 'committed'
				? t('table', 'bulkDeleted', { count: String(result.deletedIds.length) })
				: t('table', 'bulkDeleteStopped', { success: String(result.deletedIds.length), remaining: String(result.remainingIds.length) }));
		} catch (error) {
			console.error('Operon: bulk deletion failed', error);
			new Notice(t('table', 'bulkChanged'));
		} finally {
			this.bulkActionBusy = false;
			this.render();
		}
	}

	private bulkVisibleIds(): string[] {
		return (this.currentRenderState?.items ?? []).flatMap(item =>
			item.kind === 'task' || item.kind === 'parentContext' ? [item.task.operonId] : []);
	}

	private syncBulkSelection(): void {
		this.contentEl.querySelectorAll<HTMLButtonElement>('.operon-table-bulk-actions').forEach(button => {
			button.disabled = this.bulkActionBusy || !this.bulkSelection.size;
			button.setText(t('table', 'bulkActions', { count: String(this.bulkSelection.size) }));
		});
		const ancestors = this.bulkSelection.size
			? selectedDescendantAncestorIds(this.indexer.getAllTasks(), this.bulkSelection.ids())
			: new Set<string>();
		this.contentEl.querySelectorAll<HTMLInputElement>('input[data-bulk-task-id]').forEach(input => {
			input.disabled = this.bulkActionBusy;
			const id = input.dataset.bulkTaskId ?? '';
			input.checked = this.bulkSelection.has(id);
			const rowIndex = Number(input.closest<HTMLElement>('.operon-table-row')?.dataset.operonRowIndex);
			const item = this.currentRenderState?.items[rowIndex];
			input.indeterminate = !!(item?.kind === 'task' && item.task.operonId === id
				&& item.tree?.hasChildren && !item.tree.expanded && ancestors.has(id));
		});
		const state = this.bulkSelection.visibleState(this.bulkVisibleIds());
		this.contentEl.querySelectorAll<HTMLInputElement>('input[data-bulk-select-all]').forEach(input => {
			input.disabled = this.bulkActionBusy;
			input.checked = state === 'all';
			input.indeterminate = state === 'some';
		});
	}

	private renderTableGanttToggle(end: HTMLElement, preset: TablePreset): void {
		if (Platform.isPhone) return;
		renderTableGanttToolbarToggle({
			container: end,
			enabled: preset.gantt.enabled,
			canChangePreset: this.callbacks.onSavePresetPatch !== undefined,
			onToggle: async () => {
				if (!this.callbacks.onSavePresetPatch) throw new Error('Operon: Table preset save callback is unavailable.');
				const currentPreset = this.getCurrentEditingPreset();
				if (currentPreset.id !== preset.id) throw new Error('Operon: active Table preset changed during Gantt view update.');
				const ticket = this.callbacks.onSavePresetPatch({
					id: currentPreset.id,
					gantt: { ...currentPreset.gantt, enabled: resolveNextTableGanttEnabled(currentPreset.gantt.enabled) },
				}, { surfaceToken: this.surfaceToken });
				await ticket.flush();
			},
			onToggleError: error => {
				console.error('Operon: failed to save Gantt view update', error);
				new Notice(t('table', 'presetActionFailed'));
			},
			onInteraction: () => {
				this.closeSearchTransientUi();
				this.closeActivePicker();
			},
		});
	}

	private buildGanttPresetSignature(presetId: string, gantt: TablePreset['gantt']): string {
		return `${presetId}:${JSON.stringify(gantt)}`;
	}

	private syncGanttSessionFromPreset(preset: TablePreset): void {
		const signature = this.buildGanttPresetSignature(preset.id, preset.gantt);
		if (signature === this.appliedGanttPresetSignature) return;
		this.ganttSession.enabled = preset.gantt.enabled;
		this.ganttSession.splitPercent = preset.gantt.splitPercent;
		this.appliedGanttPresetSignature = signature;
	}

	private getToolbarSurfacePolicy(): TableToolbarSurfacePolicy {
		return resolveTableToolbarSurfacePolicy(
			this.pagePreviewSurface
				? 'page-preview'
				: this.fileMode
					? 'file-leaf'
					: 'workspace-leaf',
		);
	}

	private renderTableToolbarSearch(
		end: HTMLElement,
		taskCount: number,
		searchQuery: string,
		parentSearchUi: TableParentSearchUiState | null,
	): void {
		const settings = this.getSettings();
		const searchWrap = end.createDiv('operon-table-search-wrap');
		syncTableSearchWrapClasses(searchWrap, this.searchScope, this.parentSearchSelection, searchQuery);
		searchWrap.classList.toggle('has-parent-search-dropdown', !!parentSearchUi?.dropdownVisible);
		renderTableSearchIcon(searchWrap);
		const searchPlaceholder = formatTableSearchPlaceholder(taskCount);
		const searchInput = searchWrap.createEl('input', {
			cls: 'operon-table-search-input',
			attr: {
				type: 'search',
				placeholder: searchPlaceholder,
				autocomplete: 'off',
				spellcheck: 'false',
				maxlength: String(TABLE_SEARCH_MAX_QUERY_LENGTH),
			},
		});
		setAccessibleLabelWithoutTooltip(searchInput, searchPlaceholder);
		searchInput.value = searchQuery;
		searchInput.addEventListener('focus', () => this.rememberSearchFocus(searchInput));
		searchInput.addEventListener('compositionstart', () => {
			this.isSearchComposing = true;
		});
		searchInput.addEventListener('compositionend', () => {
			this.isSearchComposing = false;
			this.rememberSearchFocus(searchInput);
			this.handleTableSearchInput(searchInput, true);
		});
		searchInput.addEventListener('input', () => {
			this.rememberSearchFocus(searchInput);
			if (!this.isSearchComposing) {
				this.handleTableSearchInput(searchInput, false);
			}
		});
		searchInput.addEventListener('blur', event => {
			const focus = this.pendingSearchFocus;
			if (!focus || focus.input !== searchInput) return;
			if (event.relatedTarget && event.relatedTarget !== searchInput) {
				this.clearSearchFocus();
				return;
			}
			Object.assign(focus, captureTableSearchFocusRange(searchInput));
			if (this.searchBlurJob?.id != null) this.searchBlurJob.owner.clearTimeout(this.searchBlurJob.id);
			const job = { owner: getOwnerWindow(searchInput), id: null as number | null };
			this.searchBlurJob = job;
			job.id = job.owner.setTimeout(() => {
				if (this.searchBlurJob !== job) return;
				this.searchBlurJob = null;
				if (this.pendingSearchFocus !== focus || focus.ownerDocument !== searchInput.ownerDocument) return;
				if (shouldReleaseTableSearchFocusLease(searchInput)) this.clearSearchFocus();
			}, 0);
		});
		searchInput.addEventListener('keydown', event => {
			if (!parentSearchUi?.dropdownVisible || parentSearchUi.candidates.length === 0) return;
			const visibleCandidateCount = Math.min(parentSearchUi.candidates.length, TABLE_PARENT_SEARCH_MAX_CANDIDATES);
			if (event.key === 'ArrowDown') {
				event.preventDefault();
				this.updateParentSearchHighlight(Math.min(visibleCandidateCount - 1, this.parentSearchHighlightedIndex + 1));
				return;
			}
			if (event.key === 'ArrowUp') {
				event.preventDefault();
				this.updateParentSearchHighlight(Math.max(0, this.parentSearchHighlightedIndex - 1));
				return;
			}
			if (event.key === 'Enter') {
				event.preventDefault();
				const candidate = parentSearchUi.candidates[Math.min(this.parentSearchHighlightedIndex, visibleCandidateCount - 1)] ?? parentSearchUi.candidates[0];
				if (candidate) this.selectParentSearchCandidate(parentSearchUi.mode, candidate);
				return;
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				this.parentSearchDismissed = true;
				this.scheduleRender();
			}
		});
		if (isTableSearchScopeActive(this.searchScope, this.parentSearchSelection, searchQuery)) {
			const clearButton = searchWrap.createEl('button', {
				cls: 'operon-table-search-clear',
				attr: {
					type: 'button',
				},
			});
			setAccessibleLabelWithoutTooltip(clearButton, t('table', 'clearSearch'));
			setIcon(clearButton, 'x');
			clearButton.addEventListener('click', event => {
				event.preventDefault();
				this.rememberSearchFocus(searchInput, true, { start: 0, end: 0 });
				this.clearTableSearchState();
			});
		}
		renderTableSearchScopePopover({
			searchWrap,
			scope: this.searchScope,
			settings,
			selectedParent: this.parentSearchSelection,
			onToggle: key => this.toggleSearchScopeKey(key),
			onClearParent: () => this.clearParentSearchState(),
			onRefocus: () => this.focusTableSearchInput(),
		});
		renderTableParentSearchDropdown({
			searchWrap,
			parentSearchUi,
			highlightedIndex: this.parentSearchHighlightedIndex,
			onSelect: candidate => this.selectParentSearchCandidate(parentSearchUi?.mode ?? 'pc', candidate),
		});
	}

	private renderTablePresetSettingsButton(
		end: HTMLElement,
		preset: TablePreset,
		managementMode: 'full' | 'current-only',
	): void {
		const editPresetLabel = t('table', 'editPresetNamed', {
			name: getTablePresetPickerLabel(preset),
		});
		const editButton = end.createEl('button', {
			cls: 'operon-table-toolbar-icon-button operon-table-preset-settings-button',
			attr: { type: 'button' },
		});
		setAccessibleLabelWithoutTooltip(editButton, editPresetLabel);
		setIcon(editButton, 'settings-2');
		bindOperonHoverTooltip(editButton, {
			content: editPresetLabel,
			taskColor: null,
			preferredVertical: 'above',
		});
		editButton.addEventListener('click', () => {
			this.callbacks.onOpenPresetSettings?.(preset.id, { managementMode });
		});
	}

	private renderTableRelatedViewsButton(titleWrap: HTMLElement, preset: TablePreset): void {
		renderRelatedViewsLauncher({
			container: titleWrap,
			settings: this.getSettings(),
			source: { type: 'table', preset },
			buttonClass: 'operon-table-toolbar-icon-button',
			closeBeforeOpen: () => this.closeActivePicker(),
			onOpenRelatedView: target => this.callbacks.onOpenRelatedView?.(target),
			onCreateRelatedView: target => this.callbacks.onCreateRelatedView?.(target),
		});
	}

	private renderTablePresetPicker(
		container: HTMLElement,
		presets: readonly TablePreset[],
		activePreset: TablePreset,
	): void {
		const button = container.createEl('button', {
			cls: 'operon-table-toolbar-icon-button operon-table-preset-switcher-button',
			attr: {
				type: 'button',
				'aria-haspopup': 'listbox',
				'aria-expanded': 'false',
			},
		});
		const activeLabel = getTablePresetPickerLabel(activePreset);
		const buttonState = resolveTablePresetPickerButtonState(
			activePreset,
			this.getSettings().presetFavorites,
			t('table', 'selectPreset'),
			activeLabel,
		);
		button.classList.toggle('has-active-nonfavorite-preset', buttonState.hasActiveNonFavoritePreset);
		setAccessibleLabelWithoutTooltip(button, `${t('table', 'selectPreset')}: ${activeLabel}`);
		setIcon(button.createSpan('operon-table-preset-switcher-button-icon'), 'table-2');
		bindOperonHoverTooltip(button, {
			content: buttonState.tooltip,
			taskColor: null,
			preferredVertical: 'above',
		});
		button.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			this.closeActivePicker();
			button.setAttribute('aria-expanded', 'true');
			let closePicker: (() => void) | null = null;
			closePicker = showTablePresetPicker(button, {
				value: activePreset.id,
				presets,
				onSelect: presetId => this.selectTablePreset(presetId),
				onClose: () => {
					if (button.isConnected) button.setAttribute('aria-expanded', 'false');
					if (closePicker && this.activePickerClose === closePicker) {
						this.activePickerClose = null;
					}
				},
				matchWidth: 280,
			});
			this.activePickerClose = closePicker;
		});
	}

	private selectTablePreset(presetId: string): void {
		cancelTableNativePropertyRequest(this);
		const trace = beginTableLoadPerformance('table.preset.switch', getOwnerWindow(this.contentEl));
		trace?.setContext({ presetId });
		const operation = this.fileMode && this.callbacks.onSelectPreset
			? this.callbacks.onSelectPreset(presetId)
			: this.switchPreset(presetId);
		if (!trace) return;
		const generation = ++this.presetSelectionGeneration;
		const isCurrent = (): boolean => this.containerEl.isConnected && this.presetSelectionGeneration === generation
			&& this.getCurrentPreset()?.id === presetId;
		void Promise.resolve(operation).then(
			() => trace.finish(!this.fileMode || this.fileLoadState === 'loaded' ? 'loaded' : 'invalid', isCurrent),
			() => trace.finish('failed', isCurrent),
		);
	}

	private cleanupToolbarLayout(): void {
		this.toolbarLayoutCleanup?.();
		this.toolbarLayoutCleanup = null;
	}

	private renderTableGroupSortPopoverButton(controls: HTMLElement, preset: TablePreset): void {
		const button = controls.createEl('button', {
			cls: 'operon-table-toolbar-icon-button operon-table-group-sort-button',
			attr: {
				type: 'button',
				'aria-haspopup': 'dialog',
				'aria-expanded': 'false',
			},
		});
		setAccessibleLabelWithoutTooltip(button, t('table', 'groupSort'));
		button.toggleClass('is-active', !!preset.groupBy || !!preset.subgroupBy || preset.sortRules.length > 0);
		setIcon(button, 'arrow-up-down');
		bindOperonHoverTooltip(button, {
			content: t('table', 'groupSort'),
			taskColor: null,
			preferredVertical: 'above',
		});
		button.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			this.openTableGroupSortPopover(button, preset);
		});
	}

	private openTableGroupSortPopover(button: HTMLButtonElement, preset: TablePreset): void {
		this.closeActivePicker();
		button.setAttribute('aria-expanded', 'true');
		const editingPreset = this.getCurrentEditingPreset();
		const floatingOptions = resolveSurfaceFloatingHostOptions(button);
		let closePopover: (() => void) | null = null;
		closePopover = showTableGroupSortPopover({
			anchor: snapshotFloatingRectAnchor(button),
			...floatingOptions,
			preset: editingPreset.id === preset.id ? editingPreset : preset,
			settings: this.getSettings(),
			additionalFields: this.currentRenderState?.additionalFields ?? [],
			onChange: (updatedPreset, scope) => this.savePresetGroupSortDraft(updatedPreset, scope),
			onClose: () => {
				button.setAttribute('aria-expanded', 'false');
				if (closePopover && this.activePickerClose === closePopover) {
					this.activePickerClose = null;
					this.keepActivePickerOnRender = false;
					this.retainActivePickerOnScroll = false;
				}
				const ownerWindow = getOwnerWindow(button);
				ownerWindow.requestAnimationFrame(() => {
					const focusTarget = button.isConnected
						? button
						: this.contentEl.querySelector<HTMLButtonElement>('button.operon-table-group-sort-button');
					if (focusTarget?.isConnected) focusTarget.focus({ preventScroll: true });
				});
			},
		});
		this.keepActivePickerOnRender = true;
		this.retainActivePickerOnScroll = true;
		this.activePickerClose = closePopover;
	}

	private renderTableFilterPopoverButton(controls: HTMLElement, preset: TablePreset): void {
		const host = controls.createDiv('operon-table-filter-popover-host');
		const button = host.createEl('button', {
			cls: 'operon-table-toolbar-icon-button operon-table-filter-popover-button',
			attr: {
				type: 'button',
				'aria-haspopup': 'dialog',
				'aria-expanded': 'false',
			},
		});
		setAccessibleLabelWithoutTooltip(button, t('table', 'filter'));
		button.toggleClass('is-active', !!preset.filterSetId);
		setIcon(button, 'funnel');
		bindOperonHoverTooltip(button, {
			content: t('table', 'filterClickHint'),
			taskColor: null,
			preferredVertical: 'above',
		});
		button.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			this.openTableFilterPicker(button, preset);
		});
		button.addEventListener('contextmenu', event => {
			event.preventDefault();
			event.stopPropagation();
			this.openTableFilterPopover(host, button, preset);
		});
	}

	private openTableFilterPicker(button: HTMLButtonElement, preset: TablePreset): void {
		this.closeActivePicker();
		button.setAttribute('aria-expanded', 'true');
		const closePicker = showFilterSetPicker(button, {
			filterSets: this.getSettings().filterSets,
			value: preset.filterSetId,
			onClose: () => button.setAttribute('aria-expanded', 'false'),
			onChooseFilter: filterSetId => {
				if (filterSetId === preset.filterSetId) return;
				void this.selectTablePresetFilter(preset, filterSetId).catch(error => {
					console.error('Operon: failed to select Table preset filter', error);
					new Notice(t('table', 'presetActionFailed'));
				});
			},
		});
		this.activePickerClose = () => {
			button.setAttribute('aria-expanded', 'false');
			closePicker();
		};
	}

	private async selectTablePresetFilter(preset: TablePreset, filterSetId: string | null): Promise<void> {
		if (!this.callbacks.onSavePresetPatch) throw new Error('Operon: Table preset save callback is unavailable.');
		const ticket = this.callbacks.onSavePresetPatch({ id: preset.id, filterSetId }, { surfaceToken: this.surfaceToken });
		await ticket.flush();
	}

	private openTableFilterPopover(host: HTMLElement, button: HTMLButtonElement, preset: TablePreset): void {
		this.closeActivePicker();
		const settings = this.getSettings();
		const currentFilter = resolveTablePresetFilterSet(preset, settings.filterSets);
		const sourceFilterSetId = currentFilter?.id ?? null;
		let closePopover: (() => void) | null = null;
		closePopover = showPresetFilterPopover({
			app: this.app,
			anchor: button,
			triggerHost: host,
			label: t('table', 'filter'),
			currentFilter,
			newFilterName: createUniquePresetFilterName(t('table', 'newFilterName'), settings.filterSets),
			keyMappings: settings.keyMappings,
			filterModalOptions: {
				getSettings: () => this.getSettings(),
				getProjectSerialScopeTasks: () => this.indexer.getAllTasks(),
				getFilePropertyDiscoveryTasks: () => this.indexer.getAllTasks(),
				getFilePropertySnapshot: tasks => getTableFilePropertyIndex(this.app).getSnapshot(
					tasks,
					this.indexer.getGeneration(),
					{ keyMappings: this.getSettings().keyMappings },
				),
			},
			countTasks: filterSet => filterTasksForCalendar(
				filterSet,
				this.indexer.getAllTasks(),
				this.getSettings().priorities,
				this.getPinnedCache(),
				{
					getRepeatSkipDates: this.callbacks.getRepeatSkipDates,
					weekStart: this.getSettings().calendarWeekStart,
					weekNumbering: localWeekNumbering(this.getSettings().weeklyNoteFormat),
					projectSerialScopes: this.getSettings().projectSerialScopes,
					projectSerialScopeTasks: this.indexer.getAllTasks(),
					dependencyTasks: this.indexer.getAllTasks(),
					pipelines: this.getSettings().pipelines,
					filePropertyContext: getTableFilePropertyIndex(this.app).getSnapshot(
						this.indexer.getAllTasks(),
						this.indexer.getGeneration(),
						{ keyMappings: this.getSettings().keyMappings },
					),
				},
			).length,
			saveTooltip: sourceFilterSetId
				? buildPresetFilterUsageTooltip(settings, sourceFilterSetId)
				: undefined,
			classNames: ['operon-table-filter-popover'],
			onCommit: updated => this.saveTableFilterPopoverDraft(updated, sourceFilterSetId, preset),
			onCommitError: error => {
				console.error('Operon: failed to save table filter popover draft', error);
				new Notice(t('table', 'presetActionFailed'));
			},
			onClose: close => {
				if (this.activePickerClose === close) {
					this.activePickerClose = null;
					this.keepActivePickerOnRender = false;
				}
			},
			resolveFallbackFocusTarget: () => this.contentEl.querySelector<HTMLButtonElement>(
				'button.operon-table-filter-popover-button',
			),
		});
		this.keepActivePickerOnRender = true;
		this.activePickerClose = closePopover;
	}

	private async saveTableFilterPopoverDraft(
		filterSet: FilterSet,
		sourceFilterSetId: string | null,
		preset: TablePreset,
	): Promise<void> {
		if (!this.callbacks.onSaveFilterSet) {
			throw new Error('Operon: Table filter save callback is unavailable.');
		}
		await this.callbacks.onSaveFilterSet(filterSet);
		if (!sourceFilterSetId) {
			if (!this.callbacks.onSavePresetPatch) {
				throw new Error('Operon: Table preset save callback is unavailable.');
			}
			const ticket = this.callbacks.onSavePresetPatch({
				id: preset.id,
				filterSetId: filterSet.id,
			}, { surfaceToken: this.surfaceToken });
			await ticket.flush();
		}
	}

	private renderTableExportButton(controls: HTMLElement): void {
		const button = controls.createEl('button', {
			cls: 'operon-table-toolbar-icon-button operon-table-export-button',
			attr: {
				type: 'button',
				'aria-haspopup': 'menu',
				'aria-expanded': 'false',
			},
		});
		setAccessibleLabelWithoutTooltip(button, t('table', 'exportMenuLabel'));
		setIcon(button, 'file-down');
		bindOperonHoverTooltip(button, {
			content: t('table', 'exportMenuLabel'),
			taskColor: null,
			preferredVertical: 'above',
		});
		button.addEventListener('click', event => {
			event.preventDefault();
			const renderState = this.currentRenderState;
			if (!renderState) return;
			button.setAttribute('aria-expanded', 'true');
			showTableExportMenu({
				anchor: button,
				event,
				preset: renderState.preset,
				source: renderState,
			});
		});
	}

	private renderTable(root: HTMLElement, columns: TableColumn[], rowHeight: number): void {
		const shell = root.createDiv('operon-table-shell');
		shell.setAttribute('role', 'grid');
		shell.setAttribute('aria-rowcount', String((this.currentRenderState?.items.length ?? 0) + 1));
		shell.setAttribute('aria-colcount', String(columns.length));
		if (this.ganttSession.enabled && !Platform.isPhone) {
			this.renderGanttSplitTable(shell, columns, rowHeight);
			return;
		}
		this.ganttInteraction?.destroy();
		this.ganttInteraction = null;
		this.ganttDividerCleanup?.();
		this.ganttDividerCleanup = null;
		this.ganttBodyCanvasEl = null;
		this.ganttTimelineBodyScrollerEl = null;
		this.ganttTimelineHeaderScrollerEl = null;
		this.ganttTimelineHeaderEl = null;
		this.ganttVerticalSpacerEl = null;
		this.tableVerticalSpacerEl = null;
		let activeCellHighlight: ReturnType<typeof bindTableActiveCellHighlight> | null = null;
		const useProxyVerticalScroll = !Platform.isPhone;
		if (useProxyVerticalScroll) shell.addClass('is-table-proxy-scroll');
		const horizontalScroller = shell.createDiv('operon-table-horizontal-scroll');
		const columnGeometry = this.currentRenderState?.columnGeometry ?? buildTableColumnGeometry(columns);
		const columnTemplate = columnGeometry.columnTemplate;
		const tableWidthPx = columnGeometry.tableWidthPx;
		const surfaceWidthPx = tableWidthPx + (useProxyVerticalScroll
			? 0
			: this.currentRenderState?.scrollbarGutterPx ?? 0);
		const tableWidth = `${tableWidthPx}px`;
		const surfaceWidth = `${surfaceWidthPx}px`;

		const headerScroller = useProxyVerticalScroll
			? horizontalScroller.createDiv('operon-table-proxy-header-scroller')
			: null;
		const bodyScroller = horizontalScroller.createDiv(useProxyVerticalScroll
			? 'operon-table-gantt-pane-body operon-table-proxy-body-scroller'
			: 'operon-table-body-scroller');
		bodyScroller.tabIndex = 0;
		const header = (headerScroller ?? bodyScroller).createDiv('operon-table-header');
		header.setAttribute('role', 'row');
		header.setAttribute('aria-rowindex', '1');
		header.style.gridTemplateColumns = columnTemplate;
		header.style.width = surfaceWidth;
		header.style.minWidth = surfaceWidth;
		for (const [index, column] of columns.entries()) {
			this.renderHeaderCell(header, column, index);
		}

		const canvas = bodyScroller.createDiv('operon-table-body-canvas');
		canvas.setAttribute('role', 'rowgroup');
		canvas.style.width = tableWidth;
		canvas.style.minWidth = tableWidth;
		canvas.style.height = `${(this.currentRenderState?.items.length ?? 0) * rowHeight}px`;
		canvas.style.setProperty('--operon-table-group-scroll-left', `${this.state.scrollLeft}px`);
		activeCellHighlight = bindTableActiveCellHighlight(canvas);
		let verticalScroller = bodyScroller;
		if (useProxyVerticalScroll) {
			const scrollColumn = shell.createDiv('operon-table-gantt-scroll-column operon-table-proxy-scroll-column');
			scrollColumn.createDiv('operon-table-gantt-scroll-header-spacer operon-table-proxy-scroll-header-spacer');
			verticalScroller = scrollColumn.createDiv('operon-table-gantt-vertical-scroller operon-table-proxy-vertical-scroller');
			verticalScroller.tabIndex = 0;
			verticalScroller.setAttribute('aria-label', `${t('settings', 'tabViews')}: Table`);
			const verticalSpacer = verticalScroller.createDiv('operon-table-gantt-vertical-spacer');
			verticalSpacer.style.height = canvas.style.height;
			this.tableVerticalSpacerEl = verticalSpacer;
		}
		this.horizontalScrollerEl = bodyScroller;
		this.bodyScrollerEl = verticalScroller;
		this.bodyCanvasEl = canvas;
		this.observeTableBodyResize(shell, verticalScroller);
		const resolveScrollPerformanceContext = () => {
			const renderState = this.currentRenderState;
			return {
				ganttEnabled: false,
				taskTreeEnabled: renderState?.columns.some(column => column.key === TABLE_TASK_TREE_COLUMN_KEY) ?? false,
				itemCount: renderState?.items.length ?? 0,
				columnCount: renderState?.columns.length ?? 0,
				rowHeight: renderState?.rowHeight ?? 0,
			};
		};
		bodyScroller.addEventListener('pointermove', event => {
			if (!Platform.isPhone || event.pointerType === 'mouse') return;
			this.mobileScrollGestureUntil = Date.now() + 900;
		}, { passive: true });
		if (useProxyVerticalScroll && headerScroller) {
			this.programmaticScrollGuard.set(bodyScroller, { scrollLeft: this.state.scrollLeft });
			headerScroller.scrollLeft = bodyScroller.scrollLeft;
			this.programmaticScrollGuard.set(verticalScroller, { scrollTop: this.state.scrollTop });
			syncTableGanttCanvasOffsets(verticalScroller.scrollTop, canvas);
			bindTableGanttPaneWheel(bodyScroller, verticalScroller);
			bindTableProxyVerticalKeyboard(bodyScroller, verticalScroller, rowHeight);
			bodyScroller.addEventListener('scroll', () => {
				const dismissal = resolveTableScrollUiDismissal(
					this.programmaticScrollGuard.isExpected(bodyScroller),
					this.retainActivePickerOnScroll,
				);
				activeCellHighlight?.clear();
				headerScroller.scrollLeft = bodyScroller.scrollLeft;
				if (this.currentRenderState?.groups.length) {
					canvas.style.setProperty('--operon-table-group-scroll-left', `${bodyScroller.scrollLeft}px`);
				}
				if (dismissal.blurSearch) this.closeSearchTransientUi();
				if (dismissal.closeActivePicker) this.closeActivePicker();
				this.state.scrollLeft = bodyScroller.scrollLeft;
				this.scheduleLeafStatePersistence();
			});
			verticalScroller.addEventListener('scroll', () => {
				const dismissal = resolveTableScrollUiDismissal(
					this.programmaticScrollGuard.isExpected(verticalScroller),
					this.retainActivePickerOnScroll,
				);
				const perfStartedAt = this.scrollPerformance.beginVerticalScroll(resolveScrollPerformanceContext);
				try {
					activeCellHighlight?.clear();
					if (dismissal.blurSearch) this.closeSearchTransientUi();
					if (dismissal.closeActivePicker) this.closeActivePicker();
					const scrollTop = verticalScroller.scrollTop;
					syncTableGanttCanvasOffsets(scrollTop, canvas);
					this.state.scrollTop = scrollTop;
					this.scheduleVisibleRowsRender('vertical-scroll');
					this.scheduleLeafStatePersistence();
				} finally {
					this.scrollPerformance.endVerticalScroll(perfStartedAt);
				}
			});
			return;
		}
		bodyScroller.addEventListener('scroll', () => {
			const verticalScrollChanged = bodyScroller.scrollTop !== this.state.scrollTop;
			const dismissal = resolveTableScrollUiDismissal(
				this.programmaticScrollGuard.isExpected(bodyScroller),
				this.retainActivePickerOnScroll,
			);
			const perfStartedAt = verticalScrollChanged
				? this.scrollPerformance.beginVerticalScroll(resolveScrollPerformanceContext)
				: null;
			try {
				activeCellHighlight?.clear();
				if (dismissal.blurSearch) this.closeSearchTransientUi();
				if (dismissal.closeActivePicker) this.closeActivePicker();
				if (this.currentRenderState?.groups.length) {
					canvas.style.setProperty('--operon-table-group-scroll-left', `${bodyScroller.scrollLeft}px`);
				}
				this.state.scrollTop = bodyScroller.scrollTop;
				this.state.scrollLeft = bodyScroller.scrollLeft;
				this.scheduleVisibleRowsRender(verticalScrollChanged ? 'vertical-scroll' : 'required');
				this.scheduleLeafStatePersistence();
			} finally {
				if (verticalScrollChanged) this.scrollPerformance.endVerticalScroll(perfStartedAt);
			}
		});
	}

	private renderGanttSplitTable(shell: HTMLElement, columns: TableColumn[], rowHeight: number): void {
		this.ganttInteraction?.destroy();
		this.ganttInteraction = null;
		this.ganttDividerCleanup?.();
		this.ganttDividerCleanup = null;
		this.tableVerticalSpacerEl = null;
		this.ganttRenderIntent = null;
		this.ganttRenderInvalidated = false;
		shell.addClass('is-gantt-split');
		const itemCount = this.currentRenderState?.items.length ?? 0;
		const totalHeight = itemCount * rowHeight;
		const columnGeometry = this.currentRenderState?.columnGeometry ?? buildTableColumnGeometry(columns);
		const columnTemplate = columnGeometry.columnTemplate;
		const tableWidth = `${columnGeometry.tableWidthPx}px`;
		const scaffoldWidth = `${TABLE_GANTT_MIN_AXIS_WIDTH_PX}px`;
		const split = shell.createDiv('operon-table-gantt-split');
		const track = split.createDiv('operon-table-gantt-pane-track');

		const tablePane = track.createDiv('operon-table-gantt-pane operon-table-gantt-table-pane');
		const tableHeaderScroller = tablePane.createDiv('operon-table-gantt-header-scroller');
		const header = tableHeaderScroller.createDiv('operon-table-header');
		header.setAttribute('role', 'row');
		header.setAttribute('aria-rowindex', '1');
		header.style.gridTemplateColumns = columnTemplate;
		header.style.width = tableWidth;
		header.style.minWidth = tableWidth;
		for (const [index, column] of columns.entries()) this.renderHeaderCell(header, column, index);

		const tableBodyScroller = tablePane.createDiv('operon-table-gantt-pane-body operon-table-gantt-table-body');
		tableBodyScroller.tabIndex = 0;
		const canvas = tableBodyScroller.createDiv('operon-table-body-canvas');
		canvas.setAttribute('role', 'rowgroup');
		canvas.style.width = tableWidth;
		canvas.style.minWidth = tableWidth;
		canvas.style.height = `${totalHeight}px`;
		canvas.style.setProperty('--operon-table-group-scroll-left', `${this.state.scrollLeft}px`);
		let activeCellHighlight: ReturnType<typeof bindTableActiveCellHighlight> | null = bindTableActiveCellHighlight(canvas);

		const divider = track.createDiv('operon-table-gantt-divider');
		divider.tabIndex = 0;
		divider.setAttribute('role', 'separator');
		divider.setAttribute('aria-orientation', 'vertical');
		divider.setAttribute('aria-valuemin', String(TABLE_GANTT_MIN_SPLIT_PERCENT));
		divider.setAttribute('aria-valuemax', String(TABLE_GANTT_MAX_SPLIT_PERCENT));

		const timelinePane = track.createDiv('operon-table-gantt-pane operon-table-gantt-timeline-pane');
		const timelineHeaderScroller = timelinePane.createDiv('operon-table-gantt-header-scroller');
		const timelineHeader = timelineHeaderScroller.createDiv('operon-table-gantt-timeline-header');
		timelineHeader.style.width = scaffoldWidth;
		timelineHeader.style.minWidth = scaffoldWidth;
		const timelineBodyScroller = timelinePane.createDiv('operon-table-gantt-pane-body operon-table-gantt-timeline-body');
		const timelineCanvas = timelineBodyScroller.createDiv('operon-table-gantt-scaffold-canvas');
		timelineCanvas.style.width = scaffoldWidth;
		timelineCanvas.style.minWidth = scaffoldWidth;
		timelineCanvas.style.height = `${totalHeight}px`;

		const scrollColumn = split.createDiv('operon-table-gantt-scroll-column');
		scrollColumn.createDiv('operon-table-gantt-scroll-header-spacer');
		const verticalScroller = scrollColumn.createDiv('operon-table-gantt-vertical-scroller');
		verticalScroller.tabIndex = 0;
		verticalScroller.setAttribute('aria-label', `${t('settings', 'tabViews')}: Gantt`);
		const verticalSpacer = verticalScroller.createDiv('operon-table-gantt-vertical-spacer');
		verticalSpacer.style.height = `${totalHeight}px`;

		this.horizontalScrollerEl = tableBodyScroller;
		this.bodyScrollerEl = verticalScroller;
		this.bodyCanvasEl = canvas;
		this.ganttBodyCanvasEl = timelineCanvas;
		this.ganttTimelineBodyScrollerEl = timelineBodyScroller;
		this.ganttTimelineHeaderScrollerEl = timelineHeaderScroller;
		this.ganttTimelineHeaderEl = timelineHeader;
		this.ganttVerticalSpacerEl = verticalSpacer;
		const ganttWriteback = this.callbacks.onUpdateGanttTaskFields ?? this.callbacks.onUpdateTaskFields;
		if (ganttWriteback) {
			this.ganttInteraction = new TableGanttInteractionController({
				canvasEl: timelineCanvas,
				scrollerEl: timelineBodyScroller,
				verticalScrollerEl: verticalScroller,
				onCommit: async (task, payload, context) => (
					await ganttWriteback(task.operonId, payload, context) ?? false
				),
				...(this.callbacks.onValidateGanttDependency ? {
					onValidateDependency: this.callbacks.onValidateGanttDependency,
				} : {}),
				...(this.callbacks.onCreateGanttDependency ? {
					onCreateDependency: this.callbacks.onCreateGanttDependency,
				} : {}),
				...(this.callbacks.onCreateGanttLinkedTask ? {
					onActivateDependencyPort: (task, side) => this.callbacks.onCreateGanttLinkedTask?.(task.operonId, side),
				} : {}),
				onActivateDateMarker: (task, key, anchor) => {
					this.openGanttDateMarkerPicker(
						anchor,
						task,
						key,
						this.getSettings(),
						async (operonId, payload) => await ganttWriteback(operonId, payload) === true,
					);
				},
				onActivateBar: (task, anchor, activation) => this.activateGanttBar(task, anchor, activation),
				onRequestRender: () => {
					this.ganttRenderInvalidated = true;
					this.scheduleVisibleRowsRender();
				},
				onWriteFailure: () => new Notice(t('notifications', 'taskSaveFailed')),
			});
		} else if (!this.canActivateGanttBar()) {
			timelinePane.setAttribute('aria-hidden', 'true');
		}

		this.programmaticScrollGuard.set(tableBodyScroller, { scrollLeft: this.state.scrollLeft });
		tableHeaderScroller.scrollLeft = tableBodyScroller.scrollLeft;
		this.programmaticScrollGuard.set(timelineBodyScroller, { scrollLeft: this.ganttSession.timelineScrollLeft });
		timelineHeaderScroller.scrollLeft = timelineBodyScroller.scrollLeft;
		this.programmaticScrollGuard.set(verticalScroller, { scrollTop: this.state.scrollTop });
		syncTableGanttCanvasOffsets(verticalScroller.scrollTop, canvas, timelineCanvas);
		const ganttPreset = this.currentRenderState?.preset ?? this.getCurrentEditingPreset();
		renderTableGanttViewportControls({
			hostEl: timelinePane,
			gantt: ganttPreset.gantt,
			canChangePreset: this.callbacks.onSavePresetPatch !== undefined,
			onGoToToday: () => {
				const layout = this.ganttTimelineLayout;
				if (!layout) return;
				timelineBodyScroller.scrollTo({
					left: resolveTableGanttTodayScrollLeft(layout),
					behavior: 'smooth',
				});
			},
			onCommitGantt: async gantt => {
				if (!this.callbacks.onSavePresetPatch) throw new Error('Operon: Table preset save callback is unavailable.');
				const currentPreset = this.getCurrentEditingPreset();
				if (currentPreset.id !== ganttPreset.id) throw new Error('Operon: active Table preset changed during Gantt quick control update.');
				const layout = this.ganttTimelineLayout;
				if (layout) {
					const anchor = resolveTableGanttViewportCenterAnchor(
						layout,
						timelineBodyScroller.scrollLeft,
					);
					this.ganttSession.timelineCenterAnchorDate = anchor.date;
					this.ganttSession.timelineCenterAnchorDayOffsetRatio = anchor.dayOffsetRatio;
				}
				const ticket = this.callbacks.onSavePresetPatch({ id: currentPreset.id, gantt }, { surfaceToken: this.surfaceToken });
				await ticket.flush();
			},
			onCommitError: error => {
				this.ganttSession.timelineCenterAnchorDate = null;
				console.error('Operon: failed to save Gantt quick control update', error);
				new Notice(t('table', 'presetActionFailed'));
			},
			onInteraction: () => {
				this.closeSearchTransientUi();
				this.closeActivePicker();
			},
		});

		this.ganttDividerCleanup = bindTableGanttDivider({
			divider,
			track,
			getPercent: () => this.ganttSession.splitPercent,
			onChange: percent => {
				this.ganttSession.splitPercent = percent;
				this.lastRenderedRangeKey = null;
				this.scheduleVisibleRowsRender();
			},
			onCommit: percent => {
				const gantt = { ...ganttPreset.gantt, splitPercent: percent };
				this.appliedGanttPresetSignature = this.buildGanttPresetSignature(ganttPreset.id, gantt);
				this.savePresetPatch({ id: ganttPreset.id, gantt }, 'Operon: failed to save Gantt split position');
			},
			onInteraction: () => {
				this.closeSearchTransientUi();
				this.closeActivePicker();
			},
		});
		bindTableGanttPaneWheel(tableBodyScroller, verticalScroller);
		bindTableGanttPaneWheel(timelineBodyScroller, verticalScroller);
		bindTableGanttLinkedRowHover(canvas, timelineCanvas, rowHeight);

		tableBodyScroller.addEventListener('scroll', () => {
			const dismissal = resolveTableScrollUiDismissal(
				this.programmaticScrollGuard.isExpected(tableBodyScroller),
				this.retainActivePickerOnScroll,
			);
			activeCellHighlight?.clear();
			tableHeaderScroller.scrollLeft = tableBodyScroller.scrollLeft;
			if (this.currentRenderState?.groups.length) {
				canvas.style.setProperty('--operon-table-group-scroll-left', `${tableBodyScroller.scrollLeft}px`);
			}
			if (dismissal.blurSearch) this.closeSearchTransientUi();
			if (dismissal.closeActivePicker) this.closeActivePicker();
			this.state.scrollLeft = tableBodyScroller.scrollLeft;
			this.scheduleLeafStatePersistence();
		});
		timelineBodyScroller.addEventListener('scroll', () => {
			const programmaticScroll = this.programmaticScrollGuard.isExpected(timelineBodyScroller);
			const dismissal = resolveTableScrollUiDismissal(
				programmaticScroll,
				this.retainActivePickerOnScroll,
			);
			timelineHeaderScroller.scrollLeft = timelineBodyScroller.scrollLeft;
			this.ganttSession.timelineScrollLeft = timelineBodyScroller.scrollLeft;
			if (!programmaticScroll && this.ganttTimelineLayout && timelineBodyScroller.clientWidth > 0) {
				const anchor = resolveTableGanttViewportStartAnchor(
					this.ganttTimelineLayout,
					timelineBodyScroller.scrollLeft,
				);
				this.ganttSession.timelineAnchorDate = anchor.date;
				this.ganttSession.timelineAnchorDayOffsetRatio = anchor.dayOffsetRatio;
				const viewportAnchor = resolveTableGanttViewportCenterAnchor(
					this.ganttTimelineLayout,
					timelineBodyScroller.scrollLeft,
				);
				this.ganttSession.timelineViewportAnchorDate = viewportAnchor.date;
				this.ganttSession.timelineViewportAnchorDayOffsetRatio = viewportAnchor.dayOffsetRatio;
				this.ganttSession.timelineViewportWidth = timelineBodyScroller.clientWidth;
				this.ganttSession.timelineViewportRestorePending = false;
			}
			if (dismissal.blurSearch) this.closeSearchTransientUi();
			if (dismissal.closeActivePicker) this.closeActivePicker();
			this.scheduleVisibleRowsRender();
		});
		const resolveScrollPerformanceContext = () => {
			const renderState = this.currentRenderState;
			return {
				ganttEnabled: this.ganttSession.enabled,
				taskTreeEnabled: renderState?.columns.some(column => column.key === TABLE_TASK_TREE_COLUMN_KEY) ?? false,
				itemCount: renderState?.items.length ?? 0,
				columnCount: renderState?.columns.length ?? 0,
				rowHeight: renderState?.rowHeight ?? 0,
			};
		};
		verticalScroller.addEventListener('scroll', () => {
			const dismissal = resolveTableScrollUiDismissal(
				this.programmaticScrollGuard.isExpected(verticalScroller),
				this.retainActivePickerOnScroll,
			);
			const perfStartedAt = this.scrollPerformance.beginVerticalScroll(resolveScrollPerformanceContext);
			try {
				activeCellHighlight?.clear();
				if (dismissal.blurSearch) this.closeSearchTransientUi();
				if (dismissal.closeActivePicker) this.closeActivePicker();
				const scrollTop = verticalScroller.scrollTop;
				syncTableGanttCanvasOffsets(scrollTop, canvas, timelineCanvas);
				this.state.scrollTop = scrollTop;
				this.scheduleVisibleRowsRender('vertical-scroll');
				this.scheduleLeafStatePersistence();
			} finally {
				this.scrollPerformance.endVerticalScroll(perfStartedAt);
			}
		});
		this.observeTableBodyResize(shell, verticalScroller);
	}

	private renderHeaderCell(header: HTMLElement, column: TableColumn, columnIndex: number): void {
		if (column.key === TABLE_BULK_SELECT_COLUMN) {
			const cell = header.createDiv('operon-table-header-cell operon-table-admin-cell operon-table-bulk-select-cell');
			cell.setAttribute('role', 'columnheader');
			cell.setAttribute('aria-colindex', String(columnIndex + 1));
			applyTableColumnGeometryClass(cell, this.currentRenderState?.columnGeometry.entries[columnIndex]);
			const input = cell.createEl('input', { type: 'checkbox', attr: { 'aria-label': t('table', 'bulkSelectVisible'), 'data-bulk-select-all': '' } });
			const state = this.bulkSelection.visibleState(this.bulkVisibleIds());
			input.checked = state === 'all';
			input.indeterminate = state === 'some';
			input.addEventListener('change', () => {
				this.bulkSelection.setVisible(this.bulkVisibleIds(), input.checked);
				this.syncBulkSelection();
			});
			return;
		}
		renderInteractiveTableHeaderCell(header, column, columnIndex, {
			root: this.contentEl,
			state: this.headerInteractionState,
			getRenderState: () => this.currentRenderState,
			getCurrentPreset: () => this.getCurrentEditingPreset(),
			savePreset: (updatedPreset, scope) => this.savePresetFromHeader(updatedPreset, scope),
			applyColumnTemplate: columns => this.applyColumnTemplate(columns),
			closeActivePicker: () => this.closeActivePicker(),
			getActivePickerClose: () => this.activePickerClose,
			setActivePickerClose: close => {
				this.activePickerClose = close;
			},
			floatingHostOptions: resolveSurfaceFloatingHostOptions(this.contentEl),
			...(this.callbacks.onOpenPresetSettings
				? { onOpenPresetSettings: (presetId: string) => this.callbacks.onOpenPresetSettings?.(presetId, {
					managementMode: this.getToolbarSurfacePolicy().settingsManagementMode,
				}) }
				: {}),
		});
	}

	private shouldUseIconOnlyColumn(column: TableColumn, settings: Pick<OperonSettings, 'keyMappings'>): boolean {
		return shouldUseTableIconOnlyColumn(column, settings);
	}

	private renderGanttTimeline(
		renderState: TableRenderState,
		range: ReturnType<typeof resolveTableVirtualRange>,
		force = false,
	): void {
		const headerEl = this.ganttTimelineHeaderEl;
		const headerScroller = this.ganttTimelineHeaderScrollerEl;
		const bodyScroller = this.ganttTimelineBodyScrollerEl;
		const canvasEl = this.ganttBodyCanvasEl;
		if (!headerEl || !headerScroller || !bodyScroller || !canvasEl) return;
		const measuredViewportWidth = bodyScroller.clientWidth;
		const viewportWidth = resolveTableGanttViewportRenderWidth(
			measuredViewportWidth,
			this.ganttSession.timelineInitialized,
		);
		if (viewportWidth === null) {
			this.ganttSession.timelineViewportRestorePending = true;
			return;
		}
		if (measuredViewportWidth <= 0) this.ganttSession.timelineViewportRestorePending = true;
		const perfStartedAt = this.scrollPerformance.beginTiming();
		const signature = JSON.stringify({
			viewportWidth,
			gantt: renderState.preset.gantt,
			calendarWeekStart: renderState.settings.calendarWeekStart,
		});
		let restoredScrollLeft: number | null = null;
		if (
			!this.ganttTimelineLayout
			|| this.ganttTimelineItems !== renderState.items
			|| this.ganttTimelineSignature !== signature
			|| this.ganttSession.timelineViewportRestorePending
		) {
			const centerAnchorDate = this.ganttSession.timelineCenterAnchorDate
				?? this.ganttSession.timelineViewportAnchorDate;
			const centerAnchorDayOffsetRatio = this.ganttSession.timelineCenterAnchorDate
				? this.ganttSession.timelineCenterAnchorDayOffsetRatio
				: this.ganttSession.timelineViewportAnchorDayOffsetRatio;
			const layout = buildTableGanttTimelineLayout({
				items: renderState.items,
				gantt: renderState.preset.gantt,
				calendarWeekStart: renderState.settings.calendarWeekStart,
				viewportWidth,
				anchorDate: centerAnchorDate ?? this.ganttSession.timelineAnchorDate,
				modelCache: this.ganttTaskModelCache,
				performanceTraceId: renderState.performanceTraceId,
				performanceRecorder: this.scrollPerformance,
			});
			const scrollLeft = centerAnchorDate
				? resolveTableGanttCenterAnchoredScrollLeft(layout, {
					date: centerAnchorDate,
					dayOffsetRatio: centerAnchorDayOffsetRatio,
				})
				: this.ganttSession.timelineInitialized && this.ganttSession.timelineAnchorDate
				? resolveTableGanttStartAnchoredScrollLeft(layout, {
					date: this.ganttSession.timelineAnchorDate,
					dayOffsetRatio: this.ganttSession.timelineAnchorDayOffsetRatio,
				})
				: resolveTableGanttInitialScrollLeft(
					layout,
					renderState.settings.tableGanttFocusTodayOnOpen,
				);
			this.ganttTimelineLayout = layout;
			this.ganttTimelineItems = renderState.items;
			this.ganttTimelineSignature = signature;
			this.ganttSession.timelineInitialized = true;
			this.ganttSession.timelineCenterAnchorDate = null;
			restoredScrollLeft = scrollLeft;
		}

		const layout = this.ganttTimelineLayout;
		if (!layout) return;
		const ganttWriteback = this.callbacks.onUpdateGanttTaskFields ?? this.callbacks.onUpdateTaskFields;
		const renderOptions: TableGanttRenderOptions = {
			headerEl,
			canvasEl,
			items: renderState.items,
			verticalRange: range,
			rowHeight: renderState.rowHeight,
			layout,
			scrollLeft: restoredScrollLeft ?? bodyScroller.scrollLeft,
			locale: getAppLocale(this.app) ?? 'en',
			gantt: renderState.preset.gantt,
			settings: renderState.settings,
			workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
			onActivateBar: (task, anchor, activation) => this.activateGanttBar(task, anchor, activation),
			onNavigateToDate: date => {
				bodyScroller.scrollTo({
					left: resolveTableGanttAnchoredScrollLeft(layout, date),
					behavior: 'smooth',
				});
			},
			performanceRecorder: this.scrollPerformance,
			...(this.ganttInteraction ? { interaction: this.ganttInteraction } : {}),
			...(ganttWriteback ? {
				onOpenDateMarkerPicker: (anchor: HTMLElement, task: IndexedTask, key: GanttDateMarkerKey) => {
					this.openGanttDateMarkerPicker(
						anchor,
						task,
						key,
						renderState.settings,
						async (operonId, payload) => await ganttWriteback(operonId, payload) === true,
					);
				},
			} : {}),
		};
		const nextRenderIntent = resolveTableGanttRenderIntent(renderOptions);
		const forceRows = force || this.ganttRenderInvalidated;
		if (shouldRenderTableGanttTimeline(this.ganttRenderIntent, nextRenderIntent, forceRows)) {
			this.scrollPerformance.recordCounter('ganttTimelineRenders');
			renderTableGanttTimeline(renderOptions, nextRenderIntent, forceRows);
			this.ganttRenderIntent = nextRenderIntent;
			this.ganttRenderInvalidated = false;
			this.scrollPerformance.endTiming('ganttTotal', perfStartedAt);
		}
		syncTableGanttNavigationRows(renderOptions);
		syncTableGanttContextHeaderLabels(renderOptions);
		if (restoredScrollLeft !== null) {
			this.programmaticScrollGuard.set(bodyScroller, { scrollLeft: restoredScrollLeft });
			headerScroller.scrollLeft = bodyScroller.scrollLeft;
			this.ganttSession.timelineScrollLeft = bodyScroller.scrollLeft;
			const anchor = resolveTableGanttViewportStartAnchor(layout, bodyScroller.scrollLeft);
			this.ganttSession.timelineAnchorDate = anchor.date;
			this.ganttSession.timelineAnchorDayOffsetRatio = anchor.dayOffsetRatio;
		}
		if (measuredViewportWidth > 0) {
			const viewportAnchor = resolveTableGanttViewportCenterAnchor(layout, bodyScroller.scrollLeft);
			this.ganttSession.timelineViewportAnchorDate = viewportAnchor.date;
			this.ganttSession.timelineViewportAnchorDayOffsetRatio = viewportAnchor.dayOffsetRatio;
			this.ganttSession.timelineViewportWidth = measuredViewportWidth;
			this.ganttSession.timelineViewportRestorePending = false;
		}
		syncTableGanttCanvasOffset(canvasEl, range.scrollTop);
	}

	private canActivateGanttBar(): boolean {
		const settings = this.getSettings();
		return this.canActivateGanttBarAction(settings.tableGanttBarClickAction)
			|| this.canActivateGanttBarAction(settings.tableGanttBarRightClickAction);
	}

	private canActivateGanttBarAction(action: OperonSettings['tableGanttBarClickAction']): boolean {
		return action === 'openTaskEditor'
			? this.callbacks.onOpenTaskEditor !== undefined
			: action === 'goToSource'
				? this.callbacks.onOpenTaskSource !== undefined
				: action === 'contextMenu' && this.callbacks.onContextualAction !== undefined;
	}

	private activateGanttBar(
		task: IndexedTask,
		anchor: HTMLElement,
		activation: 'primary' | 'secondary',
	): void {
		const settings = this.getSettings();
		const action = activation === 'secondary'
			? settings.tableGanttBarRightClickAction
			: settings.tableGanttBarClickAction;
		if (action === 'openTaskEditor') this.callbacks.onOpenTaskEditor?.(task.operonId);
		else if (action === 'goToSource') this.callbacks.onOpenTaskSource?.(task.operonId);
		else if (action === 'contextMenu' && this.callbacks.onContextualAction) {
			showTableTaskContextualMenu(anchor, {
				task,
				settings,
				onContextualAction: this.callbacks.onContextualAction,
				isPinned: this.callbacks.isTaskPinned,
				isTracking: this.callbacks.isTaskTracking,
				hasSubtasks: this.callbacks.hasSubtasks,
			});
		}
	}

	private openGanttDateMarkerPicker(
		anchor: HTMLElement,
		task: IndexedTask,
		key: GanttDateMarkerKey,
		settings: OperonSettings,
		writeback: (operonId: string, payload: Record<string, string>) => void | Promise<boolean>,
	): void {
		if (this.pendingCellKey !== null || this.ganttInteraction?.isPending(task.operonId)) return;
		this.closeActivePicker();
		const allTasks = this.indexer.getAllTasks();
		const closePicker = openTaskFieldPicker({
			app: this.app,
			settings,
			allTasks,
			canonicalKey: key,
			anchor: snapshotFloatingRectAnchor(anchor),
			currentFieldValues: task.fieldValues,
			currentTags: task.tags,
			currentTaskId: task.operonId,
			excludedTaskIds: getExcludedTablePickerTaskIds(key, task, allTasks),
			sourcePath: task.primary.filePath,
			taskFormat: task.primary.format,
			manualDatePicker: getTableManualDatePickerOptions(key, settings),
			onCommit: payload => {
				const normalizedPayload = normalizeTablePickerPayload(payload);
				if (Object.keys(normalizedPayload).length === 0) return;
				void Promise.resolve(writeback(task.operonId, normalizedPayload)).then(wrote => {
					if (wrote === false) new Notice(t('notifications', 'taskSaveFailed'));
				}).catch((error: unknown) => {
					console.error('Operon: failed to update Gantt date marker', {
						operonId: task.operonId,
						key,
						error: error instanceof Error ? error.message : String(error),
					});
					new Notice(t('notifications', 'taskSaveFailed'));
				});
			},
			onClose: () => {
				if (this.activePickerClose === closePicker) {
					this.activePickerClose = null;
					this.keepActivePickerOnRender = false;
				}
			},
		});
		if (!closePicker) return;
		this.keepActivePickerOnRender = true;
		this.activePickerClose = closePicker;
	}

	private renderVisibleRows(force = false): void {
		if (force) withTableRowHover(this.contentEl, () => {
			withRetainedAssigneeImages(this.app, this.contentEl, () => this.renderVisibleRowsContents(force));
		});
		else this.renderVisibleRowsContents(force);
	}

	private renderVisibleRowsContents(force: boolean): void {
		const renderState = this.currentRenderState;
		const scroller = this.bodyScrollerEl;
		const canvas = this.bodyCanvasEl;
		if (!renderState || !scroller || !canvas) return;

		const items = renderState.items;
		const viewportHeight = scroller.clientHeight || TABLE_DEFAULT_BODY_HEIGHT;
		const rowHeight = renderState.rowHeight;
		const previousRange = !force
			&& this.lastRenderedRangeKey !== null
			&& this.retainedVirtualRangeIdentity === renderState
			? this.retainedVirtualRange
			: null;
		const resolvedRange = resolveTableRetainedVirtualRange({
			itemCount: items.length,
			rowHeight,
			viewportHeight,
			scrollTop: scroller.scrollTop,
			overscanRows: TABLE_OVERSCAN_ROWS,
		}, previousRange);
		const range = resolvedRange.range;
		this.retainedVirtualRange = range;
		this.retainedVirtualCoverage = resolveTableRetainedVirtualCoverage(range, items.length, rowHeight);
		this.retainedVirtualRangeIdentity = renderState;
		this.scrollPerformance.recordCounter(
			resolvedRange.retained ? 'virtualWindowRetentions' : 'virtualWindowShifts',
		);
		if (range.scrollTop !== scroller.scrollTop) scroller.scrollTop = range.scrollTop;
		syncTableGanttCanvasOffsets(
			range.scrollTop,
			this.ganttSession.enabled || this.tableVerticalSpacerEl ? canvas : null,
			this.ganttBodyCanvasEl,
		);
		if (this.tableVerticalSpacerEl) this.tableVerticalSpacerEl.style.height = `${range.totalHeight}px`;
		if (this.ganttVerticalSpacerEl) this.ganttVerticalSpacerEl.style.height = `${range.totalHeight}px`;
		const rangeKey = [
			range.startIndex,
			range.endIndex,
			items.length,
			renderState.columns.length,
			rowHeight,
			renderState.preset.groupBy ?? '',
			renderState.preset.groupOrder,
			renderState.preset.subgroupBy ?? '',
			renderState.preset.subgroupOrder,
			renderState.preset.collapsedGroupKeys.join('\u0000'),
			renderState.preset.expandedTaskTreeIds.join('\u0000'),
		].join(':');
		const rangeStable = rangeKey === this.lastRenderedRangeKey;
		this.scrollPerformance.recordVirtualRange(rangeStable);
		this.renderGanttTimeline(renderState, range, force);
		if (rangeStable) return;
		if (!force && this.shouldDeferMobileVisibleRowsRender()) {
			this.pendingMobileTextInputRender = true;
			return;
		}
		this.lastRenderedRangeKey = rangeKey;
		canvas.style.width = `${renderState.tableWidthPx}px`;
		canvas.style.minWidth = `${renderState.tableWidthPx}px`;
		canvas.style.height = `${range.totalHeight}px`;
		canvas.style.setProperty('--operon-table-group-scroll-left', `${this.horizontalScrollerEl?.scrollLeft ?? this.state.scrollLeft}px`);
		const columnTemplate = renderState.columnGeometry.columnTemplate;
		const tableDomStartedAt = this.scrollPerformance.beginRender(() => ({
			ganttEnabled: this.ganttSession.enabled,
			taskTreeEnabled: renderState.columns.some(column => column.key === TABLE_TASK_TREE_COLUMN_KEY),
			itemCount: items.length,
			columnCount: renderState.columns.length,
			rowHeight,
		}), force);
		const createRow = (descriptor: { item: TableTaskTreeRenderItem; index: number }): HTMLElement => {
			const staging = canvas.ownerDocument.win.createDiv();
			staging.dataset.operonAvatarRow = resolveTableVirtualRowKey(descriptor.item);
			this.renderVirtualRow(staging, descriptor.item, descriptor.index, columnTemplate, createTableLiveRowContext(() => this.currentRenderState, () => getPendingTableRenderState<TableRenderState>(this.contentEl)));
			const row = staging.firstElementChild as HTMLElement | null;
			if (!row) throw new Error('Operon: failed to render virtual Table row.');
			// Count every physical row and cell built for the visible window.
			this.scrollPerformance.recordCounter('tableRowBuilds');
			this.scrollPerformance.recordCounter('tableCellBuilds', row.children.length);
			return row;
		};
		const reconciled = reconcileTableVirtualRows({
			cache: this.virtualRows,
			host: canvas,
			renderIdentity: renderState,
			items,
			startIndex: range.startIndex,
			endIndex: range.endIndex,
			forceReset: force,
			resolveKey: resolveTableVirtualRowKey,
			resolveRevision: item => getTableRowRevision(item, renderState, item.kind === 'task' || item.kind === 'parentContext' ? [
				this.callbacks.getTaskSessions?.(item.task.operonId), this.callbacks.getProjectSerialDisplay?.(item.task.operonId, item.task),
				this.callbacks.isTaskPinned?.(item.task.operonId), this.callbacks.hasSubtasks?.(item.task.operonId),
				renderState.locationIndexSignature,
				renderState.columns.some(column => column.key === '__countdown') ? renderState.rows.map(task => task.operonId) : null,
			] : null),
			createRow,
			updateRow: (row, descriptor) => {
				row.dataset.operonVirtualRowKey = descriptor.key;
				row.setAttribute('aria-rowindex', String(descriptor.index + 2));
				row.style.transform = `translateY(${descriptor.index * rowHeight}px)`;
				if (row.classList.contains('operon-table-row')) {
					row.dataset.operonRowIndex = String(descriptor.index);
				}
			},
			removeRow: row => {
				cleanupTaskMediaChipPreviews(row);
				cleanupOperonHoverTooltips(row);
				cleanupTaskContextualHoverMenus(row);
				row.remove();
			},
		});
		orderTableVirtualRowElements(canvas, reconciled.entries.map(entry => entry.row));
		if (this.bulkSelectionVisible) this.syncBulkSelection();
		this.scrollPerformance.recordCounter('virtualRowsEntered', reconciled.stats.entered);
		this.scrollPerformance.recordCounter('virtualRowsExited', reconciled.stats.exited);
		this.scrollPerformance.recordCounter('tableRowsCreated', reconciled.stats.created);
		this.scrollPerformance.recordCounter('tableRowsReused', reconciled.stats.reused);
		this.scrollPerformance.recordCounter('tableRowsRemoved', reconciled.stats.removed);
		if (reconciled.stats.reset) this.scrollPerformance.recordCounter('tableDomResets');
		this.scrollPerformance.endRender(tableDomStartedAt);
	}

	private renderVirtualRow(
		canvas: HTMLElement,
		item: TableTaskTreeRenderItem,
		index: number,
		columnTemplate: string,
		renderState: TableRenderState,
	): void {
		if (item.kind === 'group') {
			this.renderGroupRow(canvas, item.group, item.groupKey, item.depth, index, renderState, item.parentGroup);
			return;
		}
		if (item.kind === 'summary') {
			this.renderSummaryRow(canvas, index, columnTemplate, renderState, renderState.summaries, false, renderState.rows);
			return;
		}
		if (item.kind === 'groupSummary') {
			this.renderSummaryRow(
				canvas,
				index,
				columnTemplate,
				renderState,
				renderState.groupSummaries.get(item.groupKey) ?? new Map<string, TableSummaryCell>(),
				true,
				item.group.rows,
			);
			return;
		}
		if (item.kind === 'parentContext') {
			this.renderRow(canvas, item.task, index, columnTemplate, renderState, 'P', item.occurrenceKey);
			return;
		}
		this.renderRow(
			canvas,
			item.task,
			index,
			columnTemplate,
			renderState,
			item.tree && item.tree.depth > 0 ? null : renderState.taskOrdinals.get(item.ordinalKey) ?? null,
			item.tree?.context ? item.ordinalKey : null,
			item.tree,
		);
	}

	private renderGroupRow(
		canvas: HTMLElement,
		group: TableQueryGroup | TableQuerySubgroup,
		groupKey: string,
		depth: number,
		index: number,
		renderState: TableRenderState,
		parentGroup?: TableQueryGroup,
	): void {
		const row = canvas.createDiv('operon-table-group-row');
		row.classList.toggle('is-subgroup', depth > 0);
		row.setAttribute('role', 'row');
		row.setAttribute('aria-rowindex', String(index + 2));
		row.style.width = `${renderState.tableWidthPx}px`;
		row.style.transform = `translateY(${index * renderState.rowHeight}px)`;
		const groupLeadingOffset = renderState.columnGeometry.pinnedBoundaryPx;
		row.style.setProperty('--operon-table-group-leading-offset', `${groupLeadingOffset}px`);
		row.style.setProperty('--operon-table-group-depth', String(depth));
		row.style.setProperty('--operon-table-group-indent', `${depth * 18}px`);
		const collapsed = this.isGroupCollapsed(groupKey);
		const groupLabel = formatTableDetailedDatetimeValue(
			group.fieldKey,
			resolveTableGroupDisplayLabel(group),
			renderState.settings,
		);
		const parentLabel = parentGroup ? formatTableDetailedDatetimeValue(
			parentGroup.fieldKey,
			resolveTableGroupDisplayLabel(parentGroup),
			renderState.settings,
		) : null;
		const accessibleGroupLabel = parentLabel ? `${parentLabel} > ${groupLabel}` : groupLabel;
		const groupToggleLabel = `${t('table', collapsed ? 'expandGroup' : 'collapseGroup')}: ${accessibleGroupLabel} (${formatTableTaskCount(group.count)})`;
		const button = row.createEl('button', {
			cls: 'operon-table-group-toggle',
			attr: {
				type: 'button',
				'aria-expanded': String(!collapsed),
			},
		});
		setAccessibleLabelWithoutTooltip(button, groupToggleLabel);
		const iconEl = button.createSpan('operon-table-group-icon');
		setIcon(iconEl, collapsed ? 'chevron-right' : 'chevron-down');
		this.renderGroupLabelContent(button, groupLabel, parentLabel);
		button.createSpan({
			cls: 'operon-table-group-count',
			text: formatTableTaskCount(group.count),
		});
		if (collapsed) {
			this.renderGroupSummaryHints(button, groupKey, renderState);
		}
		button.addEventListener('click', event => {
			event.preventDefault();
			this.toggleGroupCollapsed(groupKey);
		});
	}

	private renderGroupLabelContent(button: HTMLElement, groupLabel: string, parentLabel: string | null): void {
		if (!parentLabel) {
			button.createSpan({
				cls: 'operon-table-group-label',
				text: groupLabel,
			});
			return;
		}
		button.createSpan({
			cls: 'operon-table-group-parent-label',
			text: truncateTableSubgroupParentLabel(parentLabel),
		});
		const breadcrumbIcon = button.createSpan('operon-table-group-breadcrumb-icon');
		setIcon(breadcrumbIcon, 'chevron-right');
		button.createSpan({
			cls: 'operon-table-group-label',
			text: groupLabel,
		});
	}

	private renderGroupSummaryHints(
		container: HTMLElement,
		groupKey: string,
		renderState: TableRenderState,
	): void {
		const summaries = renderState.groupSummaries.get(groupKey);
		if (!summaries || summaries.size === 0) return;
		const parts: string[] = [];
		for (const column of renderState.columns) {
			const summary = summaries.get(column.key);
			if (!summary?.value.trim()) continue;
			const fieldLabel = column.label?.trim() || getTableTaskFieldLabel(column.key, renderState.settings);
			const displayValue = formatTableTaskDateSummaryValue(
				column.key,
				summary.value,
				summary.function,
				renderState.settings,
			);
			parts.push(`${fieldLabel} ${getTableSummaryFunctionLabel(summary.function)} ${displayValue}`);
		}
		if (parts.length === 0) return;
		const visibleParts = parts.slice(0, 3);
		container.createSpan({
			cls: 'operon-table-group-summary-hints',
			text: visibleParts.join(' · ') + (parts.length > visibleParts.length ? ' · ...' : ''),
		});
	}

	private renderRow(
		canvas: HTMLElement,
		task: IndexedTask,
		index: number,
		columnTemplate: string,
		renderState: TableRenderState,
		rowOrdinal: TableRowOrdinal,
		parentContextOccurrenceKey: string | null = null,
		taskTreeProjection?: TableTaskTreeProjection,
	): void {
		const row = canvas.createDiv('operon-table-row');
		row.classList.toggle('operon-table-parent-context-row', parentContextOccurrenceKey !== null);
		row.setAttribute('role', 'row');
		row.setAttribute('aria-rowindex', String(index + 2));
		row.style.gridTemplateColumns = columnTemplate;
		row.style.width = `${renderState.tableWidthPx}px`;
		row.style.transform = `translateY(${index * renderState.rowHeight}px)`;
		row.dataset.operonId = task.operonId;
		row.dataset.operonRowIndex = String(index);
		if (parentContextOccurrenceKey) row.dataset.occurrenceKey = parentContextOccurrenceKey;
		row.addEventListener('dblclick', () => {
			this.callbacks.onOpenTaskEditor?.(task.operonId);
		});

		for (const [columnIndex, column] of renderState.columns.entries()) {
			this.renderCell(row, task, column, renderState, columnIndex, rowOrdinal, parentContextOccurrenceKey !== null, taskTreeProjection);
			const renderedCell = row.lastElementChild as HTMLElement | null;
			if (parentContextOccurrenceKey && renderedCell?.dataset.editCellKey) {
				renderedCell.dataset.editFocusKey = buildTableEditableCellFocusKey(
					renderedCell.dataset.editCellKey,
					parentContextOccurrenceKey,
				);
			}
		}
	}

	private renderSummaryRow(
		canvas: HTMLElement,
		index: number,
		columnTemplate: string,
		renderState: TableRenderState,
		summaries: Map<string, TableSummaryCell>,
		isGroupSummary: boolean,
		summaryRows: readonly IndexedTask[],
	): void {
		const row = canvas.createDiv('operon-table-summary-row');
		row.classList.toggle('operon-table-group-summary-row', isGroupSummary);
		row.classList.toggle('operon-table-total-summary-row', !isGroupSummary);
		row.setAttribute('role', 'row');
		row.setAttribute('aria-rowindex', String(index + 2));
		row.style.gridTemplateColumns = columnTemplate;
		row.style.width = `${renderState.tableWidthPx}px`;
		row.style.transform = `translateY(${index * renderState.rowHeight}px)`;
		for (const [columnIndex, column] of renderState.columns.entries()) {
			const cell = row.createDiv('operon-table-summary-cell');
			cell.setAttribute('role', 'gridcell');
			cell.setAttribute('aria-colindex', String(columnIndex + 1));
			applyTableColumnGeometryClass(cell, renderState.columnGeometry.entries[columnIndex]);
			if (isTableAdminColumn(column)) {
				cell.addClass('operon-table-admin-cell');
				continue;
			}
			applyTableColumnAlignmentClass(cell, column);
			if (column.key === TABLE_TASK_TREE_COLUMN_KEY) continue;
			const summary = summaries.get(column.key);
			const fallbackFunction = this.getConfiguredSummaryFunction(column.key, renderState);
			this.decorateSummaryCell(cell, column, renderState, summaryRows, summary?.function ?? fallbackFunction);
			if (!summary && renderState.summariesCalculating && fallbackFunction) {
				cell.addClass('is-calculating');
				cell.createSpan({
					cls: 'operon-table-summary-label',
					text: getTableSummaryFunctionLabel(fallbackFunction),
				});
				cell.createSpan({
					cls: 'operon-table-summary-value',
					text: t('table', 'summaryCalculating'),
				});
				continue;
			}
			if (!summary) continue;
			cell.createSpan({
				cls: 'operon-table-summary-label',
				text: getTableSummaryFunctionLabel(summary.function),
			});
			if (summary.value.trim()) {
				cell.createSpan({
					cls: 'operon-table-summary-value',
					text: formatTableTaskDateSummaryValue(
						column.key,
						summary.value,
						summary.function,
						renderState.settings,
					),
				});
			}
		}
	}

	private getConfiguredSummaryFunction(
		columnKey: string,
		renderState: TableRenderState,
	): TableSummaryFunction | null {
		return renderState.preset.summaries.find(rule => rule.key === columnKey)?.function ?? null;
	}

	private decorateSummaryCell(
		cell: HTMLElement,
		column: TableColumn,
		renderState: TableRenderState,
		summaryRows: readonly IndexedTask[],
		currentFunction: TableSummaryFunction | null,
	): void {
		if (renderState.summariesCalculating) return;
		const fieldLabel = getTableColumnLabel(
			column,
			renderState.settings,
			renderState.additionalFields ?? [],
		);
		cell.addClass('is-interactive');
		cell.tabIndex = 0;
		cell.dataset.summaryColumnKey = column.key;
		setAccessibleLabelWithoutTooltip(cell, t('table', 'summaryPickerAria', { field: fieldLabel }));
		const openPicker = () => this.openSummaryPicker(cell, column, summaryRows, currentFunction);
		cell.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			openPicker();
		});
		cell.addEventListener('keydown', event => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			event.stopPropagation();
			openPicker();
		});
	}

	private openSummaryPicker(
		cell: HTMLElement,
		column: TableColumn,
		summaryRows: readonly IndexedTask[],
		currentFunction: TableSummaryFunction | null,
	): void {
		const renderState = this.currentRenderState;
		if (!renderState) return;
		this.closeActivePicker();
		const additionalFields = applyTablePresetFieldAliases(
			renderState.additionalFields ?? [],
			renderState.preset.columns,
		);
		const supportedKeys = new Set(buildEffectiveTableTaskFieldCatalog(
			renderState.settings,
			additionalFields,
		).map(field => field.key));
		let closePicker: (() => void) | null = null;
		closePicker = showTableSummaryPicker({
			anchor: cell,
			fieldKey: column.key,
			rows: summaryRows,
			allTasks: this.indexer.getAllTasks(),
			settings: renderState.settings,
			additionalFields,
			valueResolver: renderState.valueResolver,
			currentFunction,
			onSelect: summaryFunction => {
				this.savePresetFromHeader(setTablePresetSummary(this.getCurrentEditingPreset(), column.key, summaryFunction, supportedKeys), 'summaries');
			},
			onClear: () => {
				this.savePresetFromHeader(clearTablePresetSummary(this.getCurrentEditingPreset(), column.key), 'summaries');
			},
			onClose: () => {
				if (closePicker && this.activePickerClose === closePicker) {
					this.activePickerClose = null;
				}
			},
		});
		this.activePickerClose = closePicker;
	}

	private renderCell(
		row: HTMLElement,
		task: IndexedTask,
		column: TableColumn,
		renderState: TableRenderState,
		columnIndex: number,
		rowOrdinal: TableRowOrdinal,
		isParentContext: boolean,
		taskTreeProjection?: TableTaskTreeProjection,
	): void {
		const cell = row.createDiv('operon-table-cell');
		cell.setAttribute('role', 'gridcell');
		cell.setAttribute('aria-colindex', String(columnIndex + 1));
		cell.dataset.column = column.key;
		applyTableColumnGeometryClass(cell, renderState.columnGeometry.entries[columnIndex]);
		if (column.key === TABLE_BULK_SELECT_COLUMN) {
			cell.addClass('operon-table-admin-cell', 'operon-table-bulk-select-cell');
			const input = cell.createEl('input', { type: 'checkbox', attr: { 'aria-label': t('table', 'bulkSelectTask'), 'data-bulk-task-id': task.operonId } });
			input.checked = this.bulkSelection.has(task.operonId);
			let rangeRequested = false;
			input.addEventListener('click', event => {
				event.stopPropagation();
				rangeRequested = event.shiftKey;
			});
			input.addEventListener('dblclick', event => event.stopPropagation());
			input.addEventListener('change', () => {
				const items = this.currentRenderState?.items ?? [];
				const index = Number(row.dataset.operonRowIndex);
				const item = items[index];
				if (item && (item.kind === 'task' || item.kind === 'parentContext') && item.task.operonId === task.operonId) {
					const rows = items.flatMap(candidate => candidate.kind === 'task' || candidate.kind === 'parentContext'
						? [{ key: resolveTableVirtualRowKey(candidate), id: candidate.task.operonId }] : []);
					this.bulkSelection.selectRow(rows, resolveTableVirtualRowKey(item), input.checked, rangeRequested);
				} else {
					this.bulkSelection.set(task.operonId, input.checked);
				}
				rangeRequested = false;
				this.syncBulkSelection();
			});
			return;
		}
		if (isTableAdminColumn(column)) {
			this.renderAdminCell(cell, task, column, renderState, rowOrdinal);
			return;
		}
		applyTableColumnAlignmentClass(cell, column);
		const contentColumn = resolveTableParentContextContentColumn(column, rowOrdinal === 'P');
		if (contentColumn.key === '__countdown') {
			renderTableCountdownCell(cell, task, contentColumn, renderState.settings, renderState.rows);
			return;
		}
		if (contentColumn.key === TABLE_TASK_TREE_COLUMN_KEY) {
			if (taskTreeProjection) {
				renderTableTaskTreeCell(cell, task, column, taskTreeProjection, {
					settings: renderState.settings,
					workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
					onToggle: expansionKey => this.toggleTaskTreeExpanded(expansionKey),
				});
			}
			return;
		}
		const displayValue = renderState.valueResolver.getDisplayValue(task, contentColumn.key);

		if (contentColumn.key === 'description' || contentColumn.key === 'note') {
			this.renderInlineTextCell(cell, task, contentColumn, displayValue, renderState);
			return;
		}
		if (contentColumn.key === 'source') {
			this.renderSourceCell(cell, task, contentColumn, displayValue, renderState);
			return;
		}
		this.renderValueCell(cell, task, contentColumn, displayValue, renderState, isParentContext);
	}

	private renderAdminCell(
		cell: HTMLElement,
		task: IndexedTask,
		column: TableColumn,
		renderState: TableRenderState,
		rowOrdinal: TableRowOrdinal,
	): void {
		cell.addClass('operon-table-admin-cell');
		if (column.key === TABLE_LINE_NUMBER_COLUMN_KEY) {
			cell.addClass('operon-table-line-number-cell');
			if (rowOrdinal === 'P') {
				setAccessibleLabelWithoutTooltip(cell, getTableTaskFieldLabel('parentTask', renderState.settings));
			}
			cell.createSpan({
				cls: 'operon-table-line-number',
				text: formatTableRowOrdinal(rowOrdinal),
			});
			return;
		}
		if (column.key === TABLE_TASK_ICON_COLUMN_KEY) {
			cell.addClass('operon-table-task-icon-cell');
				renderTableTaskIconButton(cell, {
				task,
				settings: renderState.settings,
				workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
					onStatusIconClick: this.callbacks.onStatusIconClick,
					onContextualAction: this.callbacks.onContextualAction,
				isPinned: this.callbacks.isTaskPinned,
				isTracking: this.callbacks.isTaskTracking,
				hasSubtasks: this.callbacks.hasSubtasks,
			});
			return;
		}
		if (column.key === TABLE_TASK_DATA_TYPE_COLUMN_KEY) {
			cell.addClass('operon-table-task-data-type-cell');
			renderTableTaskDataTypeButton(cell, {
				task,
				onOpenTaskEditor: this.callbacks.onOpenTaskEditor,
				onOpenTaskSource: this.callbacks.onOpenTaskSource,
				settings: renderState.settings,
				onContextualAction: this.callbacks.onContextualAction,
				isPinned: this.callbacks.isTaskPinned,
				isTracking: this.callbacks.isTaskTracking,
				hasSubtasks: this.callbacks.hasSubtasks,
			});
		}
	}

	private renderInlineTextCell(
		cell: HTMLElement,
		task: IndexedTask,
		column: TableColumn,
		value: string,
		renderState: TableRenderState,
	): void {
		const key = column.key;
		const editable = this.isEditableTaskCell(key, renderState);
		const cellKey = buildTableEditableCellKey(task, key);
		const { payloadKey, editValue } = resolveTableTaskTextEditTarget(task, key, value, renderState.settings.fileTaskDisplayTitleEnabled);
		const showIconOnly = this.shouldUseIconOnlyColumn(column, renderState.settings);
		const canOpenTextPopover = editable && !!this.callbacks.onUpdateTaskFields;
		if (canOpenTextPopover) {
			cell.addClass('is-editable');
			cell.dataset.editCellKey = cellKey;
				cell.tabIndex = 0;
			this.syncPendingCellState(cell, cellKey);
		} else {
			cell.removeClass('is-editable');
			delete cell.dataset.editCellKey;
			cell.removeAttribute('tabindex');
		}
		const fieldLabel = getTableTaskFieldLabel(key, renderState.settings);
		const iconColor = showIconOnly && getTableTaskField(key, renderState.settings)?.type !== 'text'
			? resolveTableColumnCellAccent(column, value, {
				task,
				settings: renderState.settings,
				workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
			})
			: null;
		const iconContent = formatTableIconOnlyTooltipContent(value);
  if (canOpenTextPopover) this.tableCellOpeners.set(cell, () => this.openInlineTextPopover(cell, task, column.key, editValue, fieldLabel, cellKey, payloadKey));
		renderTableDescriptionCellContent(cell, {
   ...(Platform.isDesktopApp ? { bindLink: (anchor, link) => bindTableMarkdownOpening(anchor, link, key === 'note' ? 'note' : 'description', this.tableOpeningContext(cell, task)) } : {}),
			value,
			fieldLabel,
			editLabel: t('table', 'editCellAria'),
			...(key === 'note' ? { cellClassName: 'operon-table-note-cell' } : {}),
			...(showIconOnly
				? {
					iconOnly: {
						icon: getTableTaskField(key, renderState.settings)?.icon ?? 'text',
						color: iconColor,
						title: fieldLabel,
						content: iconContent,
						ariaLabel: `${fieldLabel}: ${iconContent}`,
					},
				}
				: {}),
			wikilinks: {
				app: this.app,
				sourcePath: task.primary.filePath,
			},
			onOpen: canOpenTextPopover
				? () => this.openInlineTextPopover(cell, task, column.key, editValue, fieldLabel, cellKey, payloadKey)
				: undefined,
		});
	}

	private renderIconOnlyCell(
		cell: HTMLElement,
		task: IndexedTask,
		column: TableColumn,
		value: string,
		renderState: TableRenderState,
		options: { focusable?: boolean } = {},
	): void {
		if (!value.trim()) return;
		const fieldLabel = getTableTaskFieldLabel(column.key, renderState.settings);
		const locationVisual = resolveTableLocationCellVisual(column.key, value, {
			settings: renderState.settings,
			task,
			locationResolver: renderState.locationResolver,
		});
		const field = getTableTaskField(column.key, renderState.settings);
		const baseContent = column.key === 'repeat' ? formatTableRepeatValue(value)
			: field?.type === 'date' || field?.type === 'datetime'
			? formatTableDetailedDatetimeValue(column.key, value, renderState.settings)
			: locationVisual?.label
			?? formatTableDependencyTooltipContent(column.key, value, renderState.valueResolver.taskLookup)
			?? formatTableIconOnlyTooltipContent(value);
		const rawParentTaskId = column.key === 'parentTask' ? (task.fieldValues['parentTask'] ?? '').trim() : '';
		const canOpenParentTask = !!rawParentTaskId && !!renderState.valueResolver.taskLookup.getTask(rawParentTaskId);
		const content = canOpenParentTask && !Platform.isDesktopApp
			? `${baseContent}\n${formatTableParentTaskTooltipContent(rawParentTaskId, getTaskSourceOpenModifierLabel())}`
			: baseContent;
		const fallbackIcon = () => field ? resolveTableFieldIcon(field, renderState.settings) : 'text';
		const isTaskIconColumn = column.key === 'taskIcon';
		const isTaskDataTypeColumn = column.key === TABLE_TASK_DATA_TYPE_COLUMN_KEY;
		const compactDuration = formatTableCompactDuration(column.key, renderState.valueResolver.getRawValue(task, column.key));
		if (compactDuration !== null) {
			renderTableCompactTextCell(cell, {
				text: compactDuration, title: column.key === 'duration' ? content : fieldLabel,
				content: column.key === 'duration' ? '' : content,
				contentElFactory: column.key === 'duration' ? () => createTableDurationTooltipContent(cell, task) : undefined,
				ariaLabel: `${fieldLabel}: ${content}`,
				color: resolveTableIconOnlyCellAccent(column, value, {
					task, settings: renderState.settings,
					taskLookup: renderState.valueResolver.taskLookup,
					workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
				}),
				focusable: options.focusable,
			});
			return;
		}
		if (field?.type === 'datetime') {
			renderTableCompactDatetimeCell(cell, {
				value,
				timeFormat: renderState.settings.timeFormat,
				title: fieldLabel,
				content,
				ariaLabel: `${fieldLabel}: ${content}`,
				color: resolveTableIconOnlyCellAccent(column, value, {
					task,
					settings: renderState.settings,
					taskLookup: renderState.valueResolver.taskLookup,
					workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
				}),
				focusable: options.focusable,
			});
			return;
		}
		const icon = renderTableIconOnlyCell(cell, {
			icon: () => locationVisual?.icon ?? resolveTableIconOnlyCellIcon(
				column.key,
				value,
				resolveTableValueCellIcon(
					column.key,
					value,
					renderState.settings,
					fallbackIcon(),
					renderState.valueResolver.workflowStatusIdentityIndex,
				),
			),
			title: fieldLabel,
			content,
			...(isTablePlainTextField(field)
				? { contentEl: createCompactTaskMarkdownTooltipContent(cell, value) }
				: {}),
			ariaLabel: `${fieldLabel}: ${content}`,
			color: isTablePlainTextField(field) ? null : resolveTableIconOnlyCellAccent(column, value, {
				task,
				settings: renderState.settings,
				taskLookup: renderState.valueResolver.taskLookup,
				workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
			}),
			focusable: options.focusable,
			showTooltip: !isTaskIconColumn && !isTaskDataTypeColumn && !isTableTaskMediaField(column.key),
		});
		bindTableCompactAssigneeImage(icon, column.key, value, this.app, task.primary.filePath, renderState.settings.assigneeImageProperty);
		if (locationVisual) {
			this.bindLocationMapPreviewTrigger(icon, task, locationVisual, renderState);
		}
  const openingKey = column.key === 'source' ? 'taskInfo.source' : column.key;
  const summaryList = field?.type === 'list' || ['links', 'assignees', 'contexts'].includes(column.key);
  if (!summaryList && !isTableTaskMediaField(column.key) && column.key !== 'source' && isDesktopOpeningChip(openingKey, renderState.settings)) {
   this.bindTableValueOpening(icon, cell, task, column.key, task.fieldValues[column.key] ?? value);
  }
		if (isTableTaskMediaField(column.key)) {
			const mediaValue = column.key === 'taskGallery'
				? parseTableTaskListValue(column.key, value)[0] ?? ''
				: value;
			if (!this.bindTableValueOpening(icon, cell, task, column.key, mediaValue)) bindTableTaskMediaChipActivation(icon, column.key, mediaValue, {
				app: this.app,
				sourcePath: task.primary.filePath,
			});
		}
		if ((isTaskIconColumn || isTaskDataTypeColumn) && this.callbacks.onContextualAction) {
			bindTableTaskContextualHoverMenu(icon, {
				task,
				settings: renderState.settings,
				onContextualAction: this.callbacks.onContextualAction,
				isPinned: this.callbacks.isTaskPinned,
				isTracking: this.callbacks.isTaskTracking,
				hasSubtasks: this.callbacks.hasSubtasks,
			});
		}
		if (isTaskDataTypeColumn) {
			bindTableTaskDataTypeEditorOpen(icon, {
				task,
				onOpenTaskEditor: this.callbacks.onOpenTaskEditor,
				onOpenTaskSource: this.callbacks.onOpenTaskSource,
			});
		}
	}

	private openInlineTextPopover(
		cell: HTMLElement,
		task: IndexedTask,
		key: string,
		value: string,
		fieldLabel: string,
		cellKey: string,
		payloadKey: string,
		allowEmptyCommit = false,
		preserveLineBreaks = false,
	): void {
		if (this.pendingCellKey !== null) return;
		const editsTitle = payloadKey === 'fileTaskDisplayTitle';
		if (editsTitle) allowEmptyCommit = true;
		this.closeActivePicker();
		let closeTextPopover: (() => void) | null = null;
		const releaseTextPopoverOwnership = (): boolean => {
			if (this.activePickerClose !== closeTextPopover) return false;
			this.activePickerClose = null;
			this.keepActivePickerOnRender = false;
			return true;
		};
		const commitValue = async (nextValue: string): Promise<boolean> => {
				const owned = releaseTextPopoverOwnership();
				const success = await this.commitTaskCellUpdate(cell, task, key, cellKey, { [payloadKey]: nextValue }, {
					showFailureNotice: false,
				});
				if (success === false && closeTextPopover && owned) {
					this.activePickerClose = closeTextPopover;
					this.keepActivePickerOnRender = true;
				}
				return success;
			};
		const stableAnchor = snapshotFloatingRectAnchor(cell);
		closeTextPopover = key === 'note'
			? showTaskNotePopover({
				app: this.app,
				anchor: stableAnchor,
				operonId: task.operonId,
				sourcePath: task.primary.filePath,
				lifecycleOwner: this.contentEl,
				initialValue: value,
				taskDescription: task.description || formatTableTaskSource(task),
				taskColor: normalizeTaskFieldColor(task.fieldValues['taskColor']),
				onCommit: commitValue,
				onClose: releaseTextPopoverOwnership,
				onFocusReturn: () => {
					if (cell.isConnected) cell.focus();
				},
			})
			: showTextFieldPopover({
				app: this.app,
				anchor: stableAnchor,
				title: fieldLabel,
				subtitle: task.description || formatTableTaskSource(task),
				subtitlePresentation: 'compact-markdown',
				initialValue: value,
				allowEmptyCommit,
				taskColor: normalizeTaskFieldColor(task.fieldValues['taskColor']),
				sessionKey: `table-text:${task.operonId}:${key}`,
				lifecycleOwner: this.contentEl,
				editor: {
					kind: 'compact-markdown', openLinksInLightbox: key === 'description',
					textPolicy: preserveLineBreaks ? 'task-note' : 'single-line',
					sourcePath: task.primary.filePath,
				},
				onCommit: commitValue,
				...(editsTitle ? { onAfterCommit: createFileTaskTitleAfterCommit(task, this.callbacks) } : {}),
				onClose: releaseTextPopoverOwnership,
				onFocusReturn: () => {
					if (cell.isConnected) cell.focus();
				},
			});
		this.activePickerClose = closeTextPopover;
		this.keepActivePickerOnRender = true;
	}

 private tableOpeningContext(cell: HTMLElement, task: IndexedTask): TableOpeningContext {
  return {
   app: this.app, getSettings: () => this.getSettings(),
   getTask: () => this.indexer.getTask(task.operonId),
   getTaskById: id => this.indexer.getTask(id), getAllTasks: () => this.indexer.getAllTasks(),
   canActivate: () => cell.isConnected && this.pendingCellKey === null && !this.ganttInteraction?.isPending(task.operonId),
   picker: () => null, onPicker: () => this.tableCellOpeners.get(cell)?.(),
  };
 }
 private bindTableValueOpening(chip: HTMLElement, cell: HTMLElement, task: IndexedTask, key: string, rawValue: string): boolean {
  return bindTableTaskOpening(chip, key, rawValue, this.tableOpeningContext(cell, task));
 }

	private renderSourceCell(
		cell: HTMLElement,
		task: IndexedTask,
		column: TableColumn,
		value: string,
		renderState: TableRenderState,
	): void {
		const fullSource = formatTableTaskSource(task);
		if (this.shouldUseIconOnlyColumn(column, renderState.settings)) {
			cell.addClass('is-editable');
			cell.tabIndex = 0;
			setAccessibleLabelWithoutTooltip(cell, t('table', 'openSource', { source: fullSource }));
			this.renderIconOnlyCell(cell, task, column, fullSource, renderState, { focusable: false });
   if (Platform.isDesktopApp) {
    this.bindTableValueOpening(cell, cell, task, 'source', '');
    return;
   }
			const openSource = (): void => {
				this.callbacks.onOpenTaskSource?.(task.operonId);
			};
			cell.addEventListener('click', event => {
				event.preventDefault();
				event.stopPropagation();
				openSource();
			});
			cell.addEventListener('keydown', event => {
				if (event.key !== 'Enter' && event.key !== ' ') return;
				event.preventDefault();
				event.stopPropagation();
				openSource();
			});
			return;
		}
		const button = cell.createEl('button', {
			cls: 'operon-table-source-button',
			attr: { type: 'button' },
		});
		setAccessibleLabelWithoutTooltip(button, t('table', 'openSource', { source: fullSource }));
		const iconEl = button.createSpan('operon-table-source-icon');
		setIcon(iconEl, task.primary.format === 'inline' ? 'text-cursor-input' : 'file-text');
		button.createSpan({ cls: 'operon-table-source-label', text: value });
  if (this.bindTableValueOpening(button, cell, task, 'source', '')) return;
		button.addEventListener('click', (event) => {
			event.preventDefault();
			event.stopPropagation();
			this.callbacks.onOpenTaskSource?.(task.operonId);
		});
	}

	private renderValueCell(
		cell: HTMLElement,
		task: IndexedTask,
		column: TableColumn,
		value: string,
		renderState: TableRenderState,
		isParentContext: boolean,
	): void {
		if (isTableFilePropertyColumnKey(column.key)) {
			this.renderFilePropertyCell(cell, task, column, renderState, isParentContext);
			return;
		}
		if (isTableProgressColumnKey(column.key)) {
			renderTableProgressCell(cell, {
				task,
				column,
				settings: renderState.settings,
				valueResolver: renderState.valueResolver,
				iconOnly: this.shouldUseIconOnlyColumn(column, renderState.settings),
				onActivate: this.callbacks.onContextualAction || this.callbacks.onOpenCheckboxes
					? ({ task: progressTask, kind, trigger, actionAnchorRect }) => {
						if (kind === 'checkboxes' && this.callbacks.onOpenCheckboxes) {
							return this.callbacks.onOpenCheckboxes(
								progressTask.operonId,
								trigger,
								actionAnchorRect,
							);
						}
						return this.callbacks.onContextualAction?.(
							progressTask.operonId,
							kind === 'subtasks' ? 'subtasks' : 'checkboxes',
							{
								surface: 'tableTask',
								taskId: progressTask.operonId,
								task: progressTask,
								now: localNow(),
								isPinned: this.callbacks.isTaskPinned?.(progressTask.operonId) === true,
								hasSubtasks: kind === 'subtasks'
									? true
									: this.callbacks.hasSubtasks?.(progressTask.operonId) === true,
							},
							{
								actionAnchor: trigger,
								actionAnchorRect,
							},
						);
					}
					: undefined,
			});
			return;
		}
		if (column.key === 'trackers') {
			const compact = this.shouldUseIconOnlyColumn(column, renderState.settings);
			const editable = !compact && !!this.callbacks.onEditTaskSession;
			const canAdd = !!this.callbacks.onAddTaskSession;
			const cellKey = buildTableEditableCellKey(task, 'trackers');
			if (editable || canAdd) {
				cell.addClass('is-editable');
				cell.dataset.editCellKey = cellKey;
				this.syncPendingCellState(cell, cellKey);
			} else cell.setAttribute('aria-readonly', 'true');
			renderTableTrackerCell(cell, task, value, {
				compact, column, task, settings: renderState.settings,
				durationSeconds: Number(renderState.valueResolver.getRawValue(task, 'duration') || NaN),
				workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
				onAddSession: canAdd ? () => {
					if (this.pendingCellKey !== null) return;
					this.closeActivePicker();
					this.openAddTaskSessionModal(cell, task, cellKey);
				} : undefined,
				onEditSession: editable ? session => {
					if (this.pendingCellKey !== null) return;
					this.closeActivePicker();
					this.openEditTaskSessionModal(cell, task, session, cellKey);
				} : undefined,
			});
			return;
		}
		if (column.key === 'duration') {
			this.renderDurationCell(cell, task, column, value, renderState);
			return;
		}
		if (column.key === PROJECT_SERIAL_TABLE_FIELD_KEY && !value.trim()) {
			return;
		}
		const editable = this.isEditableTaskCell(column.key, renderState);
		this.decorateEditableTaskCell(cell, task, column.key, value, renderState, editable);
		if (this.shouldUseIconOnlyColumn(column, renderState.settings)) {
			this.renderIconOnlyCell(cell, task, column, value, renderState, {
				focusable: !editable && column.key !== 'parentTask',
			});
			return;
		}
		if (isTablePlainTextField(getTableTaskField(column.key, renderState.settings))) {
   const conditional = isDesktopOpeningChip(column.key, renderState.settings);
   if (conditional && parseCompactWikiLinkValue(value)) {
    const chip = cell.createSpan('operon-table-cell-chip operon-chip operon-inline-compact-chip operon-task-chip');
    chip.createSpan({ cls: 'operon-table-cell-chip-label', text: parseCompactWikiLinkValue(value)!.displayValue });
   bindOperonHoverTooltip(chip, { content: value, taskColor: null });
    this.bindTableValueOpening(chip, cell, task, column.key, value);
    return;
   }
			renderTableTextValueDisplay(cell, {
				value, visualOnlyLinks: conditional,
				wikilinks: { app: this.app, sourcePath: task.primary.filePath },
			});
			return;
		}
		if (!value.trim()) {
			return;
		}
		renderTableCellChips(cell, column.key, value, {
   ...(Platform.isDesktopApp && isDesktopOpeningChip(column.key, renderState.settings) ? { bindOpening: (chip: HTMLElement, raw: string) => this.bindTableValueOpening(chip, cell, task, column.key, raw) } : {}),
			chipClassName: `operon-table-cell-chip operon-chip operon-live-preview-chip operon-inline-compact-chip operon-task-chip${editable ? ' operon-table-editable-chip' : ' operon-chip-readonly'}`,
			column,
			task,
			settings: renderState.settings,
			app: this.app,
			sourcePath: task.primary.filePath,
			taskLookup: renderState.valueResolver.taskLookup,
			workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
			locationResolver: renderState.locationResolver,
			onLocationPreview: (trigger, visual) => this.openLocationMapPreview(trigger, task, visual, renderState),
			onExternalLinkModifierActivate: (_trigger, link) => {
				if (!openWebViewerNewTab(this.app, link.url)) {
					new Notice(t('notifications', 'webViewerUnavailable'));
				}
			},
		});
	}

	private renderFilePropertyCell(
		cell: HTMLElement,
		task: IndexedTask,
		column: TableColumn,
		renderState: TableRenderState,
		isParentContext: boolean,
	): void {
		const availableFields = isParentContext ? renderState.contextRenderFields : renderState.additionalFields;
		const field = (availableFields.find(entry => entry.key === column.key && entry.group === 'fileProperty')
			?? null) as TableFilePropertyField | null;
		const cellValue = isParentContext
			? renderState.getContextFilePropertyCell(task, column.key)
			: renderState.getFilePropertyCell(task, column.key);
		const editable = canEditTableFilePropertyCell(task, field, cellValue, !!this.callbacks.onUpdateFileProperty);
		const label = getTableColumnLabel(column, renderState.settings, availableFields);
		const cellKey = buildTableEditableCellKey(task, column.key);
		if (editable) {
			cell.addClass('is-editable');
			cell.dataset.editCellKey = cellKey;
			cell.tabIndex = field?.type === 'checkbox' ? -1 : 0;
			this.syncPendingCellState(cell, cellKey);
		} else {
			cell.setAttribute('aria-readonly', 'true');
		}
		const commit = (mutation: import('../../core/raw-yaml-property').RawYamlPropertyMutation): void => {
			void this.commitFilePropertyCellUpdate(cell, task, field, cellValue, cellKey, mutation);
		};
		bindTableFilePropertyRemovalMenu({
			cell,
			field: field ?? {
				key: column.key, label, type: 'text', group: 'fileProperty', icon: 'text', readonly: true,
				aliases: [], propertyName: column.key, sourceType: 'unknown', sourceFileCount: 0,
			},
			cellValue,
			editable,
			onRemove: () => commit({ kind: 'delete' }),
		});
		if (renderTableFilePropertyValue({
   ...(Platform.isDesktopApp && field && (field.type === 'text' || field.type === 'list') ? {
    bindOpening: (chip: HTMLElement, member?: unknown, memberIndex?: number) => bindTablePropertyOpening(chip, {
     ...this.tableOpeningContext(cell, task), onPicker: () => { if (editable) openPicker(memberIndex); },
    }, () => readTablePropertyLinkValue(this.app, this.indexer.getTask(task.operonId), field, member)),
   } : {}),
			cell,
			field,
			label,
			cellValue,
			column,
			task,
			settings: renderState.settings,
			workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
			app: this.app,
			sourcePath: task.primary.filePath,
			editable,
			onToggle: commit,
 onEditListMember: index => openPicker(index),
		})) return;
		if (!editable || !field) return;
		setAccessibleLabelWithoutTooltip(cell, `${label}: ${cellValue.normalizedValue || t('table', 'filePropertyNotSet')}. ${t('table', 'editCellAria')}`);
		const openPicker = (editListIndex?: number): void => {
			if (this.pendingCellKey !== null) return;
			this.closeActivePicker();
			let closePicker: (() => void) | null = null;
			closePicker = openTableFilePropertyPicker({
				app: this.app,
				anchor: snapshotFloatingRectAnchor(cell),
				field,
				label,
				cellValue: tablePropertyPickerDraft(this, cellKey, cellValue),
 nativeList: cellValue.nativeState === 'ready', preserveListValues: true, editListIndex,
				candidates: isParentContext
					? renderState.getContextFilePropertyCandidates(column.key)
					: renderState.getFilePropertyCandidates(column.key),
				settings: renderState.settings,
				sourcePath: task.primary.filePath,
				lifecycleOwner: this.contentEl,
				sessionKey: `table-file-property:${task.operonId}:${field.propertyName}`,
				onFocusReturn: () => {
					if (cell.isConnected) cell.focus();
				},
				onMutation: commit,
				onClose: () => {
					if (this.activePickerClose === closePicker) this.activePickerClose = null;
					this.keepActivePickerOnRender = false;
				},
			});
			if (!closePicker) return;
			this.keepActivePickerOnRender = true;
			this.activePickerClose = closePicker;
		};
  this.tableCellOpeners.set(cell, () => openPicker());
		cell.addEventListener('click', event => {
			if (isCompactTaskMarkdownLinkEventTarget(event.target, cell)) return;
			event.preventDefault();
			event.stopPropagation();
			openPicker();
		});
		cell.addEventListener('dblclick', event => event.stopPropagation());
		cell.addEventListener('keydown', event => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			if (isCompactTaskMarkdownLinkEventTarget(event.target, cell)) return;
			event.preventDefault();
			event.stopPropagation();
			openPicker();
		});
	}

	private async commitFilePropertyCellUpdate(
		cell: HTMLElement,
		task: IndexedTask,
		field: TableFilePropertyField | null,
		cellValue: TableFilePropertyCellValue,
		cellKey: string,
		mutation: import('../../core/raw-yaml-property').RawYamlPropertyMutation,
	): Promise<boolean> {
		const expected = toRawYamlPropertyExpectation(cellValue);
		if (!field || !expected || !this.callbacks.onUpdateFileProperty || this.pendingCellKey !== null) return false;
		this.pendingCellKey = cellKey;
		this.pendingFocusKey = cell.dataset.editFocusKey ?? cellKey;
		this.syncPendingCellState(cell, cellKey);
		this.closeActivePicker();
		let success = false;
		try {
			retainTablePropertyDraft(this, cellKey, mutation);
			const outcome = await this.callbacks.onUpdateFileProperty(task.operonId, tablePropertyUpdateRequest(task, field, cellValue, mutation)!);
			success = outcome === 'updated' || outcome === 'already-updated';
 if (success) retainTablePropertyDraft(this, cellKey);
			if (outcome === 'conflict') new Notice(t('table', 'filePropertyConflict'));
			else if (!success) new Notice(t('notifications', 'taskSaveFailed'));
		} catch (error: unknown) {
			console.error('Operon: failed to update Table file property', error);
			new Notice(t('notifications', 'taskSaveFailed'));
		} finally {
			if (this.pendingCellKey === cellKey) this.pendingCellKey = null;
			this.clearRenderedPendingCellState(cellKey);
			this.queuePendingCellFocusRestore();
		}
		return success;
	}

	private bindLocationMapPreviewTrigger(
		trigger: HTMLElement,
		task: IndexedTask,
		visual: TableLocationCellVisual,
		renderState: TableRenderState,
	): void {
		const openPreview = (event: Event): void => {
			event.preventDefault();
			event.stopPropagation();
			this.openLocationMapPreview(trigger, task, visual, renderState);
		};
		trigger.addEventListener('click', openPreview);
		trigger.addEventListener('keydown', event => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			openPreview(event);
		});
	}

	private openLocationMapPreview(
		anchor: HTMLElement,
		task: IndexedTask,
		visual: TableLocationCellVisual,
		renderState: TableRenderState,
	): void {
		this.closeActivePicker();
		showLocationMapPreview(
			this.app,
			anchor,
			renderState.settings,
			visual.coordinate,
			task.primary.filePath,
			visual.taskColor,
			visual.markerIcon,
			visual.markerColor,
			visual.path,
			task.description,
		);
	}

	private renderDurationCell(
		cell: HTMLElement,
		task: IndexedTask,
		column: TableColumn,
		value: string,
		renderState: TableRenderState,
	): void {
		const canEditSessions = !!this.callbacks.onAddTaskSession && !!this.callbacks.onEditTaskSession;
		const cellKey = buildTableEditableCellKey(task, 'duration');
		const iconOnly = this.shouldUseIconOnlyColumn(column, renderState.settings);
		cell.addClass('operon-table-duration-cell');
		if (!canEditSessions) {
			cell.setAttribute('aria-readonly', 'true');
			if (iconOnly) {
				this.renderIconOnlyCell(cell, task, column, value, renderState);
				return;
			}
			this.renderDurationFallbackValue(cell, value, renderState);
			return;
		}
		cell.addClass('is-editable');
		cell.dataset.editCellKey = cellKey;
		cell.tabIndex = 0;
		setAccessibleLabelWithoutTooltip(cell, `${getTableTaskFieldLabel('duration', renderState.settings)}. ${t('taskEditor', 'addSession')}`);
		this.syncPendingCellState(cell, cellKey);
		const openAdd = () => {
			if (this.pendingCellKey !== null) return;
			this.closeActivePicker();
			this.openAddTaskSessionModal(cell, task, cellKey);
		};
		cell.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			openAdd();
		});
		cell.addEventListener('keydown', event => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			event.stopPropagation();
			openAdd();
		});
		if (iconOnly) {
			this.renderIconOnlyCell(cell, task, column, value, renderState, { focusable: false });
			return;
		}
		if (resolveTableDurationDisplayMode(column) === 'total') {
			this.renderDurationFallbackValue(cell, value, renderState);
			return;
		}
		const sessions = getScopedTrackerSessions(task, this.callbacks.getTaskSessions?.(task.operonId) ?? []);
		if (sessions.length === 0) {
			this.renderDurationFallbackValue(cell, value, renderState);
		} else {
			const list = cell.createDiv('operon-table-duration-session-list');
			for (const session of [...sessions].sort((left, right) => left.start.localeCompare(right.start))) {
				this.renderDurationSessionChip(list, cell, task, session, cellKey);
			}
		}
	}

	private renderDurationFallbackValue(cell: HTMLElement, value: string, renderState: TableRenderState): void {
		if (!value.trim()) {
			return;
		}
		const chip = cell.createSpan('operon-table-duration-like-chip operon-table-cell-chip operon-chip operon-live-preview-chip operon-inline-compact-chip operon-task-chip operon-chip-readonly');
		chip.setText(value);
	}

	private renderDurationSessionChip(
		container: HTMLElement,
		cell: HTMLElement,
		task: IndexedTask,
		session: TrackerSession,
		cellKey: string,
	): void {
		const chip = container.createEl('button', {
			cls: 'operon-table-duration-session-chip operon-table-duration-like-chip operon-table-cell-chip operon-chip operon-live-preview-chip operon-inline-compact-chip operon-task-chip operon-table-editable-chip',
			attr: {
				type: 'button',
			},
		});
		setAccessibleLabelWithoutTooltip(chip, t('taskEditor', 'editSession'));
		const label = formatDurationHuman(session.durationSeconds);
		chip.setText(label);
		chip.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			if (this.pendingCellKey !== null) return;
			this.closeActivePicker();
			this.openEditTaskSessionModal(cell, task, session, cellKey);
		});
	}

	private openAddTaskSessionModal(cell: HTMLElement, task: IndexedTask, cellKey: string): void {
		new TrackerSessionEditModal(this.app, {
			title: t('taskEditor', 'addSession'),
			contextTitle: task.description || task.operonId,
			taskNote: this.buildTrackerSessionTaskNoteOptions(task),
			onSave: async (start, end) => {
				await this.commitTaskSessionCellUpdate(cell, cellKey, async () => {
					const wrote = await this.callbacks.onAddTaskSession?.(task.operonId, start, end);
					return wrote !== false;
				});
			},
		}).open();
	}

	private openEditTaskSessionModal(cell: HTMLElement, task: IndexedTask, session: TrackerSession, cellKey: string): void {
		new TrackerSessionEditModal(this.app, {
			title: t('taskEditor', 'editSession'),
			taskNote: this.buildTrackerSessionTaskNoteOptions(task),
			...buildTrackerSessionEditContext({
				taskLabel: task.description || session.task.description || session.operonId,
				start: session.start,
				end: session.end,
			}),
			initialStart: session.start,
			initialEnd: session.end,
			onSave: async (start, end) => {
				await this.commitTaskSessionCellUpdate(cell, cellKey, async () => {
					const wrote = await this.callbacks.onEditTaskSession?.(session, start, end);
					return wrote !== false;
				});
			},
			onDelete: this.callbacks.onDeleteTaskSession
				? async () => {
					await this.commitTaskSessionCellUpdate(cell, cellKey, async () => {
						const deleted = await this.callbacks.onDeleteTaskSession?.(session);
						return deleted !== false;
					});
				}
				: undefined,
		}).open();
	}

	private buildTrackerSessionTaskNoteOptions(task: IndexedTask): TrackerSessionTaskNoteOptions {
		return {
			operonId: task.operonId,
			sourcePath: task.primary.filePath,
			initialValue: task.fieldValues['note'] ?? '',
			taskDescription: task.description,
			taskColor: normalizeTaskFieldColor(task.fieldValues['taskColor']),
			icon: getConfiguredKeyMappingIcon('note', this.getSettings().keyMappings) || 'notebook-pen',
			onCommit: value => this.callbacks.onUpdateTaskFields?.(task.operonId, { note: value }) ?? false,
		};
	}

	private async commitTaskSessionCellUpdate(
		cell: HTMLElement,
		cellKey: string,
		operation: () => Promise<boolean>,
	): Promise<void> {
		if (this.pendingCellKey !== null) return;
		this.pendingCellKey = cellKey;
		this.pendingFocusKey = cell.dataset.editFocusKey ?? cellKey;
		this.syncPendingCellState(cell, cellKey);
		try {
			const wrote = await operation();
			if (wrote === false) {
				new Notice(t('notifications', 'taskSaveFailed'));
			}
		} catch (error: unknown) {
			console.error('Operon: failed to update table tracker session', {
				error: error instanceof Error ? error.message : String(error),
			});
			new Notice(t('notifications', 'taskSaveFailed'));
		} finally {
			if (this.pendingCellKey === cellKey) {
				this.pendingCellKey = null;
			}
			this.clearRenderedPendingCellState(cellKey);
			this.queuePendingCellFocusRestore();
		}
	}

	private decorateEditableTaskCell(
		cell: HTMLElement,
		task: IndexedTask,
		key: string,
		value: string,
		renderState: TableRenderState,
		editable: boolean,
	): void {
		const canEdit = editable && !!this.callbacks.onUpdateTaskFields;
		const parentTaskId = key === 'parentTask' ? (task.fieldValues['parentTask'] ?? '').trim() : '';
		const parentExists = !!parentTaskId && !!this.indexer.getTask(parentTaskId);
		const canOpenParentTask = !Platform.isDesktopApp && resolveTableParentTaskActivation({
			parentTaskId,
			parentExists,
			canOpenEditor: !!this.callbacks.onOpenTaskEditor,
			canOpenSource: !!this.callbacks.onOpenTaskSource,
			sourceModifier: false,
		}) === 'editor';
		if (!canEdit && !canOpenParentTask) {
			cell.setAttribute('aria-readonly', 'true');
			return;
		}
		const cellKey = buildTableEditableCellKey(task, key);
		if (canEdit) {
			cell.addClass('is-editable');
			cell.dataset.editCellKey = cellKey;
		}
		if (canOpenParentTask) {
			cell.addClass('operon-table-parent-task-cell');
		}
		cell.tabIndex = 0;
		const fieldLabel = getTableTaskFieldLabel(key, renderState.settings);
		const valueLabel = key === 'repeat' ? formatTableRepeatValue(value) : value.trim();
		const editCellLabel = t('table', 'editCellAria');
		setAccessibleLabelWithoutTooltip(
			cell,
			canOpenParentTask
				? `${fieldLabel}: ${valueLabel}. ${t('tooltips', 'openTaskEditor')}`
				: valueLabel ? `${fieldLabel}: ${valueLabel}. ${editCellLabel}` : `${fieldLabel}. ${editCellLabel}`,
		);
		if (canEdit) this.syncPendingCellState(cell, cellKey);
		const field = getTableTaskField(key, renderState.settings);
		const editRoute = resolveTableTaskTextEditRoute(field, value);
		const openPicker = () => {
			if (this.pendingCellKey !== null) return;
			if (editRoute === 'popover') {
				this.openInlineTextPopover(cell, task, key, value, fieldLabel, cellKey, key, true);
				return;
			}
			this.closeActivePicker();
			const allTasks = this.indexer.getAllTasks();
			const closePicker = openTaskFieldPicker({
				app: this.app,
				settings: renderState.settings,
				allTasks,
				canonicalKey: key === 'repeatOccurrenceDate' || key === 'taskOccurrenceDate' ? 'repeat' : key,
				anchor: snapshotFloatingRectAnchor(cell),
				currentFieldValues: task.fieldValues,
				currentTags: task.tags,
				currentTaskId: task.operonId,
				excludedTaskIds: getExcludedTablePickerTaskIds(key, task, allTasks),
				sourcePath: task.primary.filePath,
				taskFormat: task.primary.format,
				manualDatePicker: getTableManualDatePickerOptions(key, renderState.settings),
				onEditMultilineText: rawValue => {
					this.openInlineTextPopover(cell, task, key, rawValue, fieldLabel, cellKey, key, true, true);
					return this.activePickerClose ?? (() => {});
				},
				onCommit: payload => {
					const normalizedPayload = normalizeTablePickerPayload(payload);
					if (Object.keys(normalizedPayload).length === 0) return;
					void this.commitTaskCellUpdate(cell, task, key, cellKey, normalizedPayload);
				},
				onOpenNote: () => {
					this.callbacks.onOpenTaskEditor?.(task.operonId);
				},
				onClose: () => {
					if (this.activePickerClose === closePicker) {
						this.activePickerClose = null;
						this.keepActivePickerOnRender = false;
					}
				},
			});
			if (!closePicker) return;
			this.keepActivePickerOnRender = true;
			this.activePickerClose = closePicker;
		};
  if (canEdit) this.tableCellOpeners.set(cell, openPicker);
		if (key === 'parentTask' && !Platform.isDesktopApp) {
			bindTableParentTaskCellActivation(cell, {
				parentTaskId,
				parentExists,
				canOpenEditor: !!this.callbacks.onOpenTaskEditor,
				canOpenSource: !!this.callbacks.onOpenTaskSource,
				isSourceModifier: isTaskSourceOpenModifierClick,
				shouldIgnoreTarget: target => isCompactTaskMarkdownLinkEventTarget(target, cell),
				onOpenPicker: openPicker,
				onOpenEditor: id => this.callbacks.onOpenTaskEditor?.(id),
				onOpenSource: id => this.callbacks.onOpenTaskSource?.(id),
			});
			return;
		}
		let suppressPointerClick = false;
		let suppressPointerClickToken = 0;
		cell.addEventListener('pointerdown', event => {
			if (event.button !== 0) return;
			if (isCompactTaskMarkdownLinkEventTarget(event.target, cell)) return;
			suppressPointerClick = true;
			const token = suppressPointerClickToken + 1;
			suppressPointerClickToken = token;
			event.preventDefault();
			event.stopPropagation();
			openPicker();
			getOwnerWindow(cell).setTimeout(() => {
				if (suppressPointerClickToken === token) {
					suppressPointerClick = false;
				}
			}, 2000);
		});
		cell.addEventListener('click', event => {
			if (isCompactTaskMarkdownLinkEventTarget(event.target, cell)) return;
			event.preventDefault();
			event.stopPropagation();
			if (suppressPointerClick && event.detail > 0) {
				suppressPointerClick = false;
				suppressPointerClickToken++;
				return;
			}
			suppressPointerClick = false;
			suppressPointerClickToken++;
			openPicker();
		});
		cell.addEventListener('keydown', event => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			if (isCompactTaskMarkdownLinkEventTarget(event.target, cell)) return;
			event.preventDefault();
			event.stopPropagation();
			openPicker();
		});
	}

	private async commitTaskCellUpdate(
		cell: HTMLElement,
		task: IndexedTask,
		key: string,
		cellKey: string,
		payload: Record<string, string>,
		options: { showFailureNotice?: boolean } = {},
	): Promise<boolean> {
		const showFailureNotice = options.showFailureNotice !== false;
		if (this.pendingCellKey !== null) return false;
		this.pendingCellKey = cellKey;
		this.pendingFocusKey = cell.dataset.editFocusKey ?? cellKey;
		this.syncPendingCellState(cell, cellKey);
		this.closeActivePicker();
		let success = false;
		try {
			const wrote = await this.callbacks.onUpdateTaskFields?.(task.operonId, payload);
			if (wrote === false) {
				if (showFailureNotice) new Notice(t('notifications', 'taskSaveFailed'));
			} else {
				success = true;
			}
		} catch (error: unknown) {
			console.error('Operon: failed to update table task cell', {
				operonId: task.operonId,
				key,
				error: error instanceof Error ? error.message : String(error),
			});
			if (showFailureNotice) new Notice(t('notifications', 'taskSaveFailed'));
		} finally {
			if (this.pendingCellKey === cellKey) {
				this.pendingCellKey = null;
			}
			this.clearRenderedPendingCellState(cellKey);
			this.queuePendingCellFocusRestore();
		}
		return success;
	}

	private syncPendingCellState(cell: HTMLElement, cellKey: string): void {
		const pending = this.pendingCellKey === cellKey;
		cell.classList.toggle('is-pending', pending);
		if (pending) {
			cell.setAttribute('aria-busy', 'true');
			cell.setAttribute('aria-disabled', 'true');
			const checkbox = cell.querySelector<HTMLButtonElement>('.operon-table-file-property-checkbox');
			if (checkbox) {
				checkbox.disabled = true;
				checkbox.setAttribute('aria-busy', 'true');
			}
			return;
		}
		cell.removeAttribute('aria-busy');
		cell.removeAttribute('aria-disabled');
		const checkbox = cell.querySelector<HTMLButtonElement>('.operon-table-file-property-checkbox');
		if (checkbox) {
			checkbox.disabled = false;
			checkbox.removeAttribute('aria-busy');
		}
	}

	private clearRenderedPendingCellState(cellKey: string): void {
		for (const cell of Array.from(this.contentEl.querySelectorAll<HTMLElement>('.operon-table-cell.is-pending'))) {
			if (cell.dataset.editCellKey !== cellKey) continue;
			this.syncPendingCellState(cell, cellKey);
		}
	}

	private restorePendingCellFocus(): void {
		if (!this.currentRenderState) return;
		const cellKey = this.pendingFocusKey;
		if (!cellKey) return;
		this.pendingFocusKey = null;
		const cell = this.findRenderedEditableCell(cellKey);
		(cell?.querySelector<HTMLElement>('.operon-table-file-property-checkbox')
			?? cell
			?? this.horizontalScrollerEl
			?? this.bodyScrollerEl)?.focus();
	}

	private queuePendingCellFocusRestore(): void {
		getOwnerWindow(this.contentEl).requestAnimationFrame(() => {
			this.restorePendingCellFocus();
		});
	}

	private findRenderedEditableCell(cellKey: string): HTMLElement | null {
		return findTableEditableCellByFocusKey(
			Array.from(this.contentEl.querySelectorAll<HTMLElement>('.operon-table-cell.is-editable')),
			cellKey,
		);
	}

	private closeActivePicker(): void {
		const close = this.activePickerClose;
		if (!close) {
			this.keepActivePickerOnRender = false;
			this.retainActivePickerOnScroll = false;
			return;
		}
		const preserveUntilClose = this.keepActivePickerOnRender;
		close();
		if (preserveUntilClose) return;
		if (this.activePickerClose !== close) return;
		this.activePickerClose = null;
		this.keepActivePickerOnRender = false;
		this.retainActivePickerOnScroll = false;
	}

	private closeSearchTransientUi(): void {
		this.clearSearchFocus();
		const activeElement = this.contentEl.ownerDocument.activeElement;
		if (activeElement?.matches('.operon-table-search-input') && this.contentEl.contains(activeElement)) {
			(activeElement as HTMLInputElement).blur();
		}
	}

	private isEditableTaskCell(key: string, renderState: TableRenderState): boolean {
		return isEditableTableTaskFieldKey(key, renderState.settings);
	}

	private renderEmptyState(root: HTMLElement, searchEmpty: boolean): void {
		const empty = root.createDiv('operon-table-empty');
		empty.createDiv({
			cls: 'operon-table-empty-title',
			text: t('table', searchEmpty ? 'searchEmptyTitle' : 'emptyTitle'),
		});
		empty.createDiv({
			cls: 'operon-table-empty-description',
			text: t('table', searchEmpty ? 'searchEmptyDescription' : 'emptyDescription'),
		});
	}

	private scheduleVisibleRowsRender(reason: TableVisibleRowsRenderReason = 'required'): void {
		const admission = resolveTableVisibleRowsRenderAdmission({
			reason,
			hasPendingFrame: this.visibleRowsFrame !== null,
			retainedRangeCovered: this.visibleRowsFrame === null
				&& reason === 'vertical-scroll'
				&& this.canRetainVisibleRowsForCurrentScroll(),
		});
		if (admission === 'coalesce') {
			this.scrollPerformance.recordScheduleRequest(false);
			return;
		}
		if (admission === 'skip-covered') {
			this.scrollPerformance.recordScheduleRequest(false);
			this.scrollPerformance.recordCounter('virtualWindowRetentions');
			this.scrollPerformance.recordCounter('renderScheduleSkipsCovered');
			return;
		}
		this.scrollPerformance.recordScheduleRequest(true);
		this.visibleRowsFrameWindow = getOwnerWindow(this.contentEl);
		this.visibleRowsFrame = this.visibleRowsFrameWindow.requestAnimationFrame(() => {
			this.visibleRowsFrame = null;
			const perfStartedAt = this.scrollPerformance.beginRafRun();
			try {
				this.renderVisibleRows();
			} finally {
				this.scrollPerformance.endRafRun(perfStartedAt);
			}
		});
	}

	private canRetainVisibleRowsForCurrentScroll(): boolean {
		const scroller = this.bodyScrollerEl;
		if (
			!this.currentRenderState
			|| !scroller
			|| this.lastRenderedRangeKey === null
			|| this.ganttRenderInvalidated
			|| this.retainedVirtualRangeIdentity !== this.currentRenderState
		) return false;
		return isTableScrollTopWithinRetainedCoverage(this.retainedVirtualCoverage, scroller.scrollTop);
	}

	private shouldDeferMobileVisibleRowsRender(): boolean {
		return isMobileTableTextInputFocused(this.contentEl);
	}

	private bindMobileViewport(root: HTMLElement): void {
		this.cleanupMobileViewport();
		this.mobileViewportCleanup = bindMobileTableViewport(root, () => {
			this.lastRenderedRangeKey = null;
			if (this.shouldDeferMobileVisibleRowsRender()) {
				this.pendingMobileTextInputRender = true;
				return;
			}
			this.flushMobileDeferredVisibleRows();
			this.scheduleVisibleRowsRender();
		});
	}

	private cleanupMobileViewport(): void {
		this.mobileViewportCleanup?.();
		this.mobileViewportCleanup = null;
	}

	private flushMobileDeferredVisibleRows(): void {
		if (this.shouldDeferMobileVisibleRowsRender()) return;
		const shouldRender = this.pendingMobileTextInputRender && !!this.bodyCanvasEl?.isConnected;
		this.pendingMobileTextInputRender = false;
		if (!shouldRender) return;
		this.lastRenderedRangeKey = null;
		this.scheduleVisibleRowsRender();
	}

	private observeTableBodyResize(shell: HTMLElement, bodyScroller: HTMLElement): void {
		this.cleanupTableResizeObserver();
		const ownerWindow = getOwnerWindow(bodyScroller) as unknown as { ResizeObserver?: TableResizeObserverConstructor };
		const ResizeObserverCtor = ownerWindow.ResizeObserver;
		if (!ResizeObserverCtor) return;
		const observer = new ResizeObserverCtor(() => {
			const timelineScroller = this.ganttTimelineBodyScrollerEl;
			if (
				this.ganttSession.enabled
				&& timelineScroller
				&& resolveTableGanttViewportRenderWidth(
					timelineScroller.clientWidth,
					this.ganttSession.timelineInitialized,
				) === null
			) {
				this.ganttSession.timelineViewportRestorePending = true;
				return;
			}
			this.lastRenderedRangeKey = null;
			this.scheduleVisibleRowsRender();
		});
		observer.observe(shell);
		observer.observe(bodyScroller);
		this.tableResizeObserverCleanup = () => {
			observer.disconnect();
		};
	}

	private cleanupTableResizeObserver(): void {
		this.tableResizeObserverCleanup?.();
		this.tableResizeObserverCleanup = null;
	}

	private scheduleDeferredSummaryRefresh(): void {
		if (this.summaryIdleTimer !== null) {
			window.clearTimeout(this.summaryIdleTimer);
			this.summaryIdleTimer = null;
		}
		const token = ++this.summaryRefreshToken;
		const delayMs = getTableSummaryIdleDelayMs(this.currentRenderState?.rows.length ?? 0);
		this.summaryIdleTimer = window.setTimeout(() => {
			this.summaryIdleTimer = null;
			const renderState = this.currentRenderState;
			if (!renderState || !renderState.summariesCalculating || token !== this.summaryRefreshToken) return;
			const startedAt = enginePerfNow();
			const evaluated = evaluateTableQuerySummaries({
				rows: renderState.rows,
				groups: renderState.groups,
				rules: renderState.preset.summaries.filter(rule => renderState.taskColumns.some(column => column.key === rule.key)),
				allTasks: renderState.allTasks,
				settings: renderState.settings,
				valueResolver: renderState.valueResolver,
			});
			if (token !== this.summaryRefreshToken) return;
			this.deferSummariesForSearch = false;
			if (renderState.noSearchResultCacheKey
				&& this.noSearchResultCache?.key === renderState.noSearchResultCacheKey) {
				this.noSearchResultCache = {
					key: renderState.noSearchResultCacheKey,
					result: {
						...this.noSearchResultCache.result,
						summaries: evaluated.summaries,
						groupSummaries: evaluated.groupSummaries,
					},
					summariesEvaluated: true,
				};
			}
			this.currentRenderState = {
				...renderState,
				summaries: evaluated.summaries,
				groupSummaries: evaluated.groupSummaries,
				summariesCalculating: false,
			};
			this.lastRenderedRangeKey = null;
			this.renderVisibleRows(true);
			enginePerfLog(
				'table.summaries.deferred',
				`${Math.round(enginePerfNow() - startedAt)}ms`,
				`rows=${renderState.rows.length}`,
				`groups=${renderState.groups.length}`,
			);
		}, delayMs);
	}

	private scheduleSearchPrewarm(
		tasks: readonly IndexedTask[],
		tasksToPrewarm: readonly IndexedTask[],
		settings: OperonSettings,
		columns: readonly TableColumn[],
		normalizedSearchQuery: string,
		filePropertySnapshot: TableFilePropertySnapshot,
	): void {
		if (normalizedSearchQuery.length > 0 || tasks.length === 0 || tasksToPrewarm.length === 0 || columns.length === 0) {
			this.cancelSearchPrewarm();
			return;
		}
		if (!this.containerEl.isConnected || this.containerEl.offsetParent === null) {
			this.cancelSearchPrewarm();
			return;
		}
		const generation = this.indexer.getGeneration();
		const projectSerialSignature = this.callbacks.getProjectSerialSignature?.() ?? '';
		const valueResolverSignature = `${projectSerialSignature}|fileProperties=${filePropertySnapshot.signature}|repeatSkips=${this.callbacks.getRepeatSkipSignature?.() ?? ''}`;
		const prewarmKey = buildTableTaskSearchMatcherSignature(tasks, settings, generation, columns, valueResolverSignature);
		if (this.completedSearchPrewarmKey === prewarmKey || this.searchPrewarmKey === prewarmKey) return;
		this.cancelSearchPrewarm();
		this.searchPrewarmKey = prewarmKey;
		this.searchPrewarmIndex = 0;
		this.searchPrewarmTimer = window.setTimeout(() => {
			this.searchPrewarmTimer = null;
			this.runSearchPrewarmChunk(prewarmKey, tasks, tasksToPrewarm, settings, generation, columns, filePropertySnapshot);
		}, TABLE_SEARCH_PREWARM_DELAY_MS);
	}

	private runSearchPrewarmChunk(
		prewarmKey: string,
		tasks: readonly IndexedTask[],
		tasksToPrewarm: readonly IndexedTask[],
		settings: OperonSettings,
		generation: number | string,
		columns: readonly TableColumn[],
		filePropertySnapshot: TableFilePropertySnapshot,
	): void {
		if (this.searchPrewarmKey !== prewarmKey) return;
		if (!this.containerEl.isConnected || this.containerEl.offsetParent === null || this.indexer.getGeneration() !== generation) {
			this.cancelSearchPrewarm();
			return;
		}
		if (this.resolveNormalTextSearchQueryForRender(this.state.searchQuery).length > 0) {
			this.cancelSearchPrewarm();
			return;
		}
		const startedAt = enginePerfNow();
		const result = this.searchMatcherCache.prewarm({
			tasks,
			settings,
			generation,
			columns,
			valueResolverOptions: { getProjectSerialDisplay: this.callbacks.getProjectSerialDisplay, getRepeatSkipDates: this.callbacks.getRepeatSkipDates },
			valueResolverSignature: `${this.callbacks.getProjectSerialSignature?.() ?? ''}|fileProperties=${filePropertySnapshot.signature}|repeatSkips=${this.callbacks.getRepeatSkipSignature?.() ?? ''}`,
			filePropertyContext: filePropertySnapshot,
		}, {
			startIndex: this.searchPrewarmIndex,
			timeBudgetMs: TABLE_SEARCH_PREWARM_TIME_BUDGET_MS,
			maxTasks: TABLE_SEARCH_PREWARM_MAX_TASKS_PER_CHUNK,
			tasksToWarm: tasksToPrewarm,
		});
		this.searchPrewarmIndex = result.nextIndex;
		if (result.done) {
			this.completedSearchPrewarmKey = prewarmKey;
			this.searchPrewarmKey = null;
			this.searchPrewarmIndex = 0;
			enginePerfLog(
				'table.search.prewarm',
				`${Math.round(enginePerfNow() - startedAt)}ms`,
				`tasks=${tasksToPrewarm.length}`,
				`status=complete`,
			);
			return;
		}
		this.searchPrewarmChunkTimer = window.setTimeout(() => {
			this.searchPrewarmChunkTimer = null;
			this.runSearchPrewarmChunk(prewarmKey, tasks, tasksToPrewarm, settings, generation, columns, filePropertySnapshot);
		}, TABLE_SEARCH_PREWARM_CHUNK_DELAY_MS);
	}

	private cancelSearchPrewarm(): void {
		if (this.searchPrewarmTimer !== null) {
			window.clearTimeout(this.searchPrewarmTimer);
			this.searchPrewarmTimer = null;
		}
		if (this.searchPrewarmChunkTimer !== null) {
			window.clearTimeout(this.searchPrewarmChunkTimer);
			this.searchPrewarmChunkTimer = null;
		}
		this.searchPrewarmKey = null;
		this.searchPrewarmIndex = 0;
	}

	private getCurrentPreset(): TablePreset | null {
		const settings = this.getSettings();
		if (this.fileMode) return this.filePreset;
		const state = this.ensureState();
		const requestedPresetId = state.presetId ?? settings.tableDefaultPresetId;
		const tablePresets = this.getAvailableTablePresets();
		return (requestedPresetId ? this.resolveAvailableTablePreset(requestedPresetId) : null)
			?? (settings.tableDefaultPresetId ? this.resolveAvailableTablePreset(settings.tableDefaultPresetId) : null)
			?? tablePresets[0]
			?? null;
	}

	private resolveAvailableTablePreset(presetId: string): TablePreset | null {
		if (this.callbacks.resolveTablePreset) return this.callbacks.resolveTablePreset(presetId);
		return this.getSettings().tablePresets.find(preset => preset.id === presetId) ?? null;
	}

	private getAvailableTablePresets(): readonly TablePreset[] {
		return this.callbacks.getTablePresets?.() ?? this.getSettings().tablePresets;
	}

	private getCurrentEditingPreset(): TablePreset {
		return resolveTableEditingPreset(this.getCurrentPreset(), this.currentRenderState?.preset ?? null);
	}

	private resolveTableSearchContext(
		filterSet: ReturnType<typeof resolveTablePresetFilterSet>,
		tasks: IndexedTask[],
		settings: OperonSettings,
		filePropertyContext: TableFilePropertySnapshot,
	): TableSearchContext {
		const filterScopedTasks = resolveTableSearchBaseScopeTasks({
			filterSet,
			tasks,
			priorities: settings.priorities,
				pinnedCache: this.getPinnedCache(),
				getRepeatSkipDates: this.callbacks.getRepeatSkipDates,
				weekStart: settings.calendarWeekStart,
				weekNumbering: localWeekNumbering(settings.weeklyNoteFormat),
				projectSerialScopes: settings.projectSerialScopes,
				pipelines: settings.pipelines,
				filePropertyContext,
			});
		const recentModifiedCutoff = getTaskSearchBoxRecentModifiedCutoff(settings);
		const scopedTasks = filterScopedTasks.filter(task => matchesTaskSearchBoxScope(task, this.searchScope, { recentModifiedCutoff }));
		const parentSearchUi = this.buildParentSearchUiState(this.state.searchQuery, scopedTasks, filterScopedTasks, settings);
		const taskIdFilter = parentSearchUi?.selectedParentId
			? resolveTableParentSearchVisibleTaskIds(
				parentSearchUi.selectedParentId,
				parentSearchUi.mode,
				scopedTasks,
				this.getParentSearchResolvers(),
			)
			: undefined;
		const scopeFilteredTasks = taskIdFilter
			? scopedTasks.filter(task => taskIdFilter.has(task.operonId))
			: scopedTasks;
		const activeSearchQuery = getTableActiveTextSearchQuery(this.state.searchQuery, parentSearchUi);
		return {
			parentSearchUi,
			activeSearchQuery,
			scopedTasks,
			scopeFilteredTasks,
			taskIdFilter,
			scopeKey: this.buildSearchScopeKey(JSON.stringify(filterSet ?? null), scopedTasks, scopeFilteredTasks, settings, recentModifiedCutoff, filePropertyContext.signature),
		};
	}

	private buildSearchScopeKey(
		filterSetSignature: string,
		scopedTasks: readonly IndexedTask[],
		scopeFilteredTasks: readonly IndexedTask[],
		settings: OperonSettings,
		recentModifiedCutoff: number,
		filePropertySignature: string,
	): string {
		return [
			this.indexer.getGeneration(),
			this.getPinnedCache()?.getGeneration() ?? 0,
			this.state.presetId ?? '',
			filterSetSignature,
			buildTableRelevantSettingsSignature(settings),
			this.callbacks.getProjectSerialSignature?.() ?? '',
			this.callbacks.getRepeatSkipSignature?.() ?? '',
			filePropertySignature,
			JSON.stringify(this.searchScope),
			this.searchScope.showRecentModified ? `recentModifiedCutoff=${recentModifiedCutoff}` : '',
			this.parentSearchSelection ? `${this.parentSearchSelection.mode}:${this.parentSearchSelection.parentId}` : '',
			`scoped=${scopedTasks.length}`,
			`scopeFiltered=${scopeFilteredTasks.length}`,
		].join('|');
	}

	private resolveSortedSearchBaseRows(input: {
		preset: TablePreset;
		filterSet: ReturnType<typeof resolveTablePresetFilterSet>;
		tasks: IndexedTask[];
		settings: OperonSettings;
		searchContext: TableSearchContext;
		columns: readonly TableColumn[];
		cacheKey: string;
		filePropertySnapshot: TableFilePropertySnapshot;
		filterFilePropertyContext: TableFilePropertySnapshot;
	}): IndexedTask[] {
		if (this.sortedRowsCache?.key === input.cacheKey) return this.sortedRowsCache.rows;
		const sortedPreset: TablePreset = {
			...input.preset,
			groupBy: null,
			summaries: [],
		};
		const result = queryTableRows({
			weekNumbering: localWeekNumbering(input.settings.weeklyNoteFormat),
			sortCacheOwner: this,
			preset: sortedPreset,
			filterSet: input.filterSet,
			tasks: input.tasks,
			priorities: input.settings.priorities,
			pinnedCache: this.getPinnedCache(),
			getRepeatSkipDates: this.callbacks.getRepeatSkipDates,
			projectSerialScopes: input.settings.projectSerialScopes,
			filePropertyContext: input.filterFilePropertyContext,
			settings: input.settings,
			precomputedScopedTasks: input.searchContext.scopedTasks,
			precomputedScopeFilteredTasks: input.searchContext.scopeFilteredTasks,
			summaryMode: 'skip',
			valueResolverOptions: {
				getProjectSerialDisplay: this.callbacks.getProjectSerialDisplay,
				filePropertyContext: input.filePropertySnapshot,
				getFilePropertyValue: (task, key) => isTableFilePropertyColumnKey(key)
					? input.filePropertySnapshot.getCell(task, key).normalizedValue
					: null,
			},
		});
		this.sortedRowsCache = {
			key: input.cacheKey,
			rows: result.rows,
		};
		return result.rows;
	}

	private resolveIncrementalSearchedTasks(
		scopeFilteredTasks: readonly IndexedTask[],
		normalizedQuery: string,
		searchMatcher: (task: IndexedTask, normalizedQuery: string) => boolean,
		scopeKey: string,
	): IndexedTask[] {
		const previous = this.incrementalSearchCache;
		const canNarrowPrevious = !!previous
			&& previous.scopeKey === scopeKey
			&& previous.query.length > 0
			&& isTableSearchNarrowingSafe(previous.query, normalizedQuery);
		const searchBase = canNarrowPrevious ? previous.rows : scopeFilteredTasks;
		const rows = searchBase.filter(task => searchMatcher(task, normalizedQuery));
		this.incrementalSearchCache = { scopeKey, query: normalizedQuery, rows };
		return rows;
	}

	private buildParentSearchUiState(
		rawQuery: string,
		scopedTasks: IndexedTask[],
		candidateTasks: IndexedTask[],
		settings: OperonSettings,
	): TableParentSearchUiState | null {
		const mode = this.searchScope.projectMode;
		if (!mode) {
			this.parentSearchSelection = null;
			return null;
		}
		const trimmedQuery = rawQuery.trim();
		const queryMeetsThreshold = !trimmedQuery || trimmedQuery.length >= TABLE_SEARCH_PARENT_MIN_QUERY_LENGTH;
		const normalizedQuery = queryMeetsThreshold ? trimmedQuery.toLocaleLowerCase() : '';
		const candidates = queryMeetsThreshold
			? buildTableParentSearchCandidates({
				scopedTasks,
				candidateTasks,
				mode,
				normalizedQuery,
				resolvers: this.getParentSearchResolvers(),
				settings,
			})
			: [];
		const retainedSelection = resolveTableParentSearchSelection(this.parentSearchSelection, mode);
		this.parentSearchSelection = retainedSelection;
		const selectedParentId = retainedSelection?.parentId ?? null;
		this.parentSearchHighlightedIndex = Math.min(
			Math.max(this.parentSearchHighlightedIndex, 0),
			Math.max(0, Math.min(candidates.length, TABLE_PARENT_SEARCH_MAX_CANDIDATES) - 1),
		);
		return {
			mode,
			query: normalizedQuery,
			candidates,
			selectedParentId,
			dropdownVisible: !this.parentSearchDismissed && !selectedParentId,
		};
	}

	private getParentSearchResolvers(): {
		getChildIds: (parentId: string) => Iterable<string>;
		getAllDescendantIds: (parentId: string) => Iterable<string>;
	} {
		return {
			getChildIds: parentId => this.indexer.secondary.getChildIds(parentId),
			getAllDescendantIds: parentId => this.indexer.secondary.getAllDescendantIds(parentId),
		};
	}

	private async switchPreset(presetId: string): Promise<void> {
		this.closeActivePicker();
		this.resetSearchPerformanceState();
		const nextState = this.normalizeState({
			...this.ensureState(),
			presetId,
			scrollTop: 0,
			scrollLeft: 0,
		});
		if (areTableLeafStatesEqual(this.state, nextState)) return;
		this.state = nextState;
		this.syncTableSearchStateFromPreset(this.getCurrentPreset(), { force: true });
		this.render();
		this.scheduleLeafStatePersistence();
	}

	private handleTableSearchInput(searchInput: HTMLInputElement, immediate: boolean): void {
		const shortcutResult = applyTaskSearchBoxShortcutCommand(
			searchInput.value,
			this.searchScope,
			this.getSettings(),
			{
				disabledKeys: TABLE_SEARCH_BOX_DISABLED_KEYS,
				preserveTerminalStateScopes: true,
			},
		);
		let nextSearchQuery = searchInput.value;
		if (shortcutResult.handled) {
			nextSearchQuery = shortcutResult.query;
			searchInput.value = nextSearchQuery;
			const previousProjectMode = this.searchScope.projectMode;
			this.searchScope = shortcutResult.scope;
			if (previousProjectMode !== this.searchScope.projectMode) {
				this.parentSearchSelection = null;
			}
			this.parentSearchDismissed = false;
			this.parentSearchHighlightedIndex = 0;
			this.saveCurrentTablePresetSearchState();
			immediate = true;
		}
		if (this.searchScope.projectMode && nextSearchQuery !== this.state.searchQuery) {
			this.parentSearchDismissed = false;
		}
		if (this.searchScope.projectMode !== this.parentSearchSelection?.mode) {
			this.parentSearchSelection = null;
		}
		if (immediate) {
			this.setSearchQuery(nextSearchQuery, shortcutResult.handled);
		} else {
			this.queueSearchQuery(nextSearchQuery);
		}
	}

	private toggleSearchScopeKey(key: TaskFinderDefaultScopeKey): void {
		this.closeActivePicker();
		this.resetSearchPerformanceState();
		const previousProjectMode = this.searchScope.projectMode;
		this.searchScope = toggleTaskSearchBoxScope(this.searchScope, key, {
			preserveTerminalStateScopes: true,
		});
		if (previousProjectMode !== this.searchScope.projectMode) {
			this.parentSearchSelection = null;
		}
		this.parentSearchDismissed = false;
		this.parentSearchHighlightedIndex = 0;
		this.saveCurrentTablePresetSearchState();
		this.state = this.normalizeState({
			...this.ensureState(),
			scrollTop: 0,
			scrollLeft: 0,
		});
		if (this.horizontalScrollerEl) {
			this.programmaticScrollGuard.set(this.horizontalScrollerEl, { scrollLeft: 0 });
		}
		if (this.bodyScrollerEl) {
			this.programmaticScrollGuard.set(this.bodyScrollerEl, { scrollTop: 0 });
		}
		this.scheduleRender();
		this.scheduleLeafStatePersistence();
	}

	private resetTableSearchScope(options: { preserveNoSearchResultCache?: boolean; preserveSortedRowsCache?: boolean } = {}): void {
		this.searchScope = cloneTableSearchBoxScopeState(TABLE_SEARCH_BOX_DEFAULT_SCOPE);
		this.parentSearchSelection = null;
		this.parentSearchHighlightedIndex = 0;
		this.parentSearchDismissed = false;
		this.resetSearchPerformanceState(options);
	}

	private clearTableSearchState(): void {
		this.resetTableSearchScope({ preserveNoSearchResultCache: true, preserveSortedRowsCache: true });
		this.saveCurrentTablePresetSearchState();
		this.setSearchQuery('', true);
	}

	private clearParentSearchState(): void {
		this.resetSearchPerformanceState();
		this.searchScope = {
			...this.searchScope,
			projectMode: null,
		};
		this.parentSearchSelection = null;
		this.parentSearchHighlightedIndex = 0;
		this.parentSearchDismissed = false;
		this.saveCurrentTablePresetSearchState();
		this.state = this.normalizeState({
			...this.ensureState(),
			scrollTop: 0,
			scrollLeft: 0,
		});
		if (this.horizontalScrollerEl) {
			this.programmaticScrollGuard.set(this.horizontalScrollerEl, { scrollLeft: 0 });
		}
		if (this.bodyScrollerEl) {
			this.programmaticScrollGuard.set(this.bodyScrollerEl, { scrollTop: 0 });
		}
		this.scheduleRender();
		this.scheduleLeafStatePersistence();
	}

	private selectParentSearchCandidate(mode: ProjectSearchMode, candidate: ProjectSearchCandidate): void {
		this.resetSearchPerformanceState();
		this.parentSearchSelection = {
			mode,
			parentId: candidate.task.operonId,
			parentName: candidate.task.description,
		};
		this.parentSearchDismissed = true;
		this.parentSearchHighlightedIndex = 0;
		this.saveCurrentTablePresetSearchState();
		this.state = this.normalizeState({
			...this.ensureState(),
			searchQuery: '',
			scrollTop: 0,
			scrollLeft: 0,
		});
		if (this.horizontalScrollerEl) {
			this.programmaticScrollGuard.set(this.horizontalScrollerEl, { scrollLeft: 0 });
		}
		if (this.bodyScrollerEl) {
			this.programmaticScrollGuard.set(this.bodyScrollerEl, { scrollTop: 0 });
		}
		this.scheduleRender();
		this.scheduleLeafStatePersistence();
		this.focusTableSearchInput();
	}

	private updateParentSearchHighlight(nextIndex: number): void {
		this.parentSearchHighlightedIndex = updateSearchParentHighlight({
			root: this.contentEl,
			itemSelector: '.operon-table-parent-search-item',
			currentIndex: this.parentSearchHighlightedIndex,
			nextIndex,
		});
	}

	private cancelSearchFocusWork(): void {
		if (this.searchBlurJob?.id != null) this.searchBlurJob.owner.clearTimeout(this.searchBlurJob.id);
		if (this.searchFocusFrame?.id != null) this.searchFocusFrame.owner.cancelAnimationFrame(this.searchFocusFrame.id);
		this.searchBlurJob = null;
		this.searchFocusFrame = null;
		this.searchFocusIntentCleanup?.();
		this.searchFocusIntentCleanup = null;
	}

	private clearSearchFocus(): void {
		this.cancelSearchFocusWork();
		this.pendingSearchFocus = null;
	}

	private watchSearchFocusIntent(): void {
		const focus = this.pendingSearchFocus;
		if (!focus?.explicit) return;
		const doc = focus.ownerDocument;
		const onFocus = (event: FocusEvent): void => {
			if (this.pendingSearchFocus === focus && event.target !== focus.input) this.clearSearchFocus();
		};
		doc.addEventListener('focusin', onFocus, true);
		this.searchFocusIntentCleanup = () => doc.removeEventListener('focusin', onFocus, true);
	}

	private rememberSearchFocus(
		input: HTMLInputElement | null,
		explicit = false,
		range?: { start: number; end: number },
	): void {
		if (this.searchFocusClosed) return;
		const doc = this.contentEl.ownerDocument;
		if (!explicit && (!input || doc.activeElement !== input || !this.contentEl.contains(input))) return;
		this.clearSearchFocus();
		const end = this.state.searchQuery.length;
		this.pendingSearchFocus = {
			input, ownerDocument: doc, explicit, origin: doc.activeElement, migrated: false,
			...(range ?? (input ? captureTableSearchFocusRange(input) : { start: end, end })),
		};
		this.watchSearchFocusIntent();
	}

	private canRestoreSearchFocus(): boolean {
		const focus = this.pendingSearchFocus;
		if (!focus || this.searchFocusClosed || !this.contentEl.isConnected) return false;
		const doc = this.contentEl.ownerDocument;
		const active = doc.activeElement;
		if (active === focus.input && this.contentEl.contains(focus.input)) return true;
		const emptyFocus = !active || active === doc.body || active === doc.documentElement;
		if (focus.explicit) return emptyFocus || active === focus.origin;
		if (!emptyFocus) return false;
		return focus.migrated || focus.ownerDocument !== doc || !focus.input?.isConnected;
	}

	private focusTableSearchInput(): void {
		const input = this.contentEl.querySelector<HTMLInputElement>('.operon-table-search-input');
		this.rememberSearchFocus(input, true);
		if (this.searchFocusClosed || this.renderFrame !== null) return;
		const frame = { owner: getOwnerWindow(this.contentEl), id: null as number | null };
		this.searchFocusFrame = frame;
		frame.id = frame.owner.requestAnimationFrame(() => {
			if (this.searchFocusFrame !== frame) return;
			this.searchFocusFrame = null;
			this.restoreSearchFocus();
		});
	}

	private setSearchQuery(searchQuery: string, forceRender = false): void {
		this.closeActivePicker();
		if (this.searchDebounceTimer !== null) {
			window.clearTimeout(this.searchDebounceTimer);
			this.searchDebounceTimer = null;
		}
		const normalizedQuery = clampTableSearchQuery(searchQuery);
		const current = this.ensureState();
		if (!forceRender && current.searchQuery === normalizedQuery && current.scrollTop === 0) return;
		const currentActiveQuery = this.resolveNormalTextSearchQueryForRender(current.searchQuery);
		const nextActiveQuery = this.resolveNormalTextSearchQueryForRender(normalizedQuery);
		const isClearingActiveSearch = currentActiveQuery.length > 0 && nextActiveQuery.length === 0;
		const canSkipRender = !forceRender
			&& !this.searchScope.projectMode
			&& current.scrollTop === 0
			&& currentActiveQuery === nextActiveQuery;
		this.summaryRefreshToken++;
		if (this.summaryIdleTimer !== null) {
			window.clearTimeout(this.summaryIdleTimer);
			this.summaryIdleTimer = null;
		}
		this.deferSummariesForSearch = nextActiveQuery.length > 0 || isClearingActiveSearch;
		if (!this.deferSummariesForSearch) {
			this.incrementalSearchCache = null;
		}
		this.cancelSearchPrewarm();
		this.state = this.normalizeState({
			...current,
			searchQuery: normalizedQuery,
			scrollTop: canSkipRender ? current.scrollTop : 0,
			scrollLeft: canSkipRender ? current.scrollLeft : 0,
		});
		if (canSkipRender) {
			this.scheduleLeafStatePersistence();
			return;
		}
		if (this.bodyScrollerEl) {
			this.programmaticScrollGuard.set(this.bodyScrollerEl, { scrollTop: 0 });
		}
		if (this.horizontalScrollerEl) {
			this.programmaticScrollGuard.set(this.horizontalScrollerEl, { scrollLeft: 0 });
		}
		this.scheduleRender();
		this.scheduleLeafStatePersistence();
	}

	private resolveNormalTextSearchQueryForRender(rawQuery: string): string {
		return getTableNormalTextSearchQuery(rawQuery);
	}

	private queueSearchQuery(searchQuery: string): void {
		if (isTableActiveTextSearchClearing(this.ensureState().searchQuery, searchQuery)) {
			this.setSearchQuery(searchQuery);
			return;
		}
		if (this.searchDebounceTimer !== null) {
			window.clearTimeout(this.searchDebounceTimer);
		}
		this.summaryRefreshToken++;
		if (this.summaryIdleTimer !== null) {
			window.clearTimeout(this.summaryIdleTimer);
			this.summaryIdleTimer = null;
		}
		this.searchDebounceTimer = window.setTimeout(() => {
			this.searchDebounceTimer = null;
			this.setSearchQuery(searchQuery);
		}, TABLE_SEARCH_DEBOUNCE_MS);
	}

	private resetSearchPerformanceState(options: { preserveNoSearchResultCache?: boolean; preserveSortedRowsCache?: boolean } = {}): void {
		this.incrementalSearchCache = null;
		if (!options.preserveSortedRowsCache) {
			this.sortedRowsCache = null;
		}
		if (!options.preserveNoSearchResultCache) {
			this.noSearchResultCache = null;
		}
		this.deferSummariesForSearch = false;
		this.summaryRefreshToken++;
		this.completedSearchPrewarmKey = null;
		this.cancelSearchPrewarm();
		if (this.summaryIdleTimer !== null) {
			window.clearTimeout(this.summaryIdleTimer);
			this.summaryIdleTimer = null;
		}
	}

	private buildHeaderPresetPatch(updatedPreset: TablePreset, scope: TableHeaderPresetPatchScope): TablePresetPatch {
		if (scope === 'columns') {
			return {
				id: updatedPreset.id,
				columns: updatedPreset.columns.map(column => ({ ...column })),
				expandedTaskTreeIds: [...updatedPreset.expandedTaskTreeIds],
			};
		}
		if (scope === 'summaries') {
			return {
				id: updatedPreset.id,
				summaries: updatedPreset.summaries.map(summary => ({ ...summary })),
			};
		}
		return {
			id: updatedPreset.id,
			sortRules: updatedPreset.sortRules.map(rule => ({ ...rule })),
		};
	}

	private savePresetPatch(patch: TablePresetPatch, context: string): void {
		if (!this.callbacks.onSavePresetPatch) return;
		let ticket: TablePresetRegistryPatchControl;
		try {
			ticket = this.callbacks.onSavePresetPatch(patch, { surfaceToken: this.surfaceToken });
		} catch (error) {
			console.error(context, error);
			return;
		}
		void ticket.settled.catch(error => {
			console.error(context, error);
		});
	}

	private savePresetGroupSortDraft(updatedPreset: TablePreset, scope: TableGroupSortPresetPatchScope): void {
		const currentPreset = this.getCurrentEditingPreset();
		const groupingChanged = (updatedPreset.groupBy ?? null) !== (currentPreset.groupBy ?? null)
			|| (updatedPreset.subgroupBy ?? null) !== (currentPreset.subgroupBy ?? null);
		if (scope === 'grouping' && groupingChanged) {
			if (this.horizontalScrollerEl) {
				this.programmaticScrollGuard.set(this.horizontalScrollerEl, { scrollLeft: 0 });
			}
			if (this.bodyScrollerEl) {
				this.programmaticScrollGuard.set(this.bodyScrollerEl, { scrollTop: 0 });
			}
		}
		this.savePresetPatch(
			buildTableGroupSortPresetPatch(updatedPreset, scope, { clearCollapsedGroupKeys: groupingChanged }),
			'Operon: failed to save table group sort preset patch',
		);
	}

	private toggleGroupCollapsed(groupKey: string): void {
		this.closeActivePicker();
		const currentPreset = this.getCurrentEditingPreset();
		if (this.currentRenderState
			&& (this.currentRenderState.preset.groupBy !== currentPreset.groupBy
				|| this.currentRenderState.preset.subgroupBy !== currentPreset.subgroupBy)) {
			this.markDirty();
			return;
		}
		const collapsed = new Set(currentPreset.collapsedGroupKeys);
		if (collapsed.has(groupKey)) {
			collapsed.delete(groupKey);
		} else {
			collapsed.add(groupKey);
		}
		const nextCollapsedGroupKeys = Array.from(collapsed).sort();
		const nextPreset: TablePreset = {
			...currentPreset,
			collapsedGroupKeys: nextCollapsedGroupKeys,
		};
		if (this.currentRenderState) {
			const activeSummaryRules = nextPreset.summaries.filter(rule => getTableSummaryFunctionsForField(
				rule.key,
				this.currentRenderState!.settings,
				this.currentRenderState!.additionalFields,
			).includes(rule.function));
			const hasSummaryRow = hasVisibleTableSummaryRule(activeSummaryRules, this.currentRenderState.taskColumns);
			const baseItems = buildTableRenderItems(
				this.currentRenderState.rows,
				this.currentRenderState.groups,
				nextCollapsedGroupKeys,
				hasSummaryRow,
				this.currentRenderState.valueResolver.taskLookup,
			);
			const ordinalItems = nextCollapsedGroupKeys.length === 0
				? baseItems
				: buildTableRenderItems(
					this.currentRenderState.rows,
					this.currentRenderState.groups,
					[],
					hasSummaryRow,
					this.currentRenderState.valueResolver.taskLookup,
				);
			const items = this.currentRenderState.taskColumns.some(column => column.key === TABLE_TASK_TREE_COLUMN_KEY)
				? projectTableTaskTree(baseItems, this.currentRenderState.allTasks, nextPreset.expandedTaskTreeIds, siblings => sortTableTaskTreeSiblings(
					siblings,
					nextPreset.sortRules,
					this.currentRenderState!.valueResolver,
					this.currentRenderState!.settings.priorities,
					this.currentRenderState!.settings,
				), buildTableTaskOrdinalMap(ordinalItems))
				: baseItems;
			this.currentRenderState = {
				...this.currentRenderState,
				preset: nextPreset,
				items,
				taskOrdinals: buildTableTaskOrdinalMap(ordinalItems),
			};
		}
		this.contentEl.querySelector<HTMLElement>('.operon-table-shell')?.setAttribute(
			'aria-rowcount',
			String((this.currentRenderState?.items.length ?? 0) + 1),
		);
		this.lastRenderedRangeKey = null;
		this.renderVisibleRows(true);
		this.savePresetPatch({
			id: nextPreset.id,
			collapsedGroupKeys: nextCollapsedGroupKeys,
		}, 'Operon: failed to save table group collapse state');
	}

	private isGroupCollapsed(groupKey: string): boolean {
		return this.currentRenderState?.preset.collapsedGroupKeys.includes(groupKey) ?? false;
	}

	private toggleTaskTreeExpanded(expansionKey: string): void {
		this.closeActivePicker();
		const currentPreset = this.currentRenderState?.preset ?? this.getCurrentEditingPreset();
		const expanded = new Set(currentPreset.expandedTaskTreeIds);
		if (expanded.has(expansionKey)) expanded.delete(expansionKey);
		else expanded.add(expansionKey);
		const expandedTaskTreeIds = Array.from(expanded).sort();
		const nextPreset: TablePreset = { ...currentPreset, expandedTaskTreeIds };
		if (this.currentRenderState) {
			this.currentRenderState = {
				...this.currentRenderState,
				preset: nextPreset,
				items: projectTableTaskTree(
					buildTableRenderItems(
						this.currentRenderState.rows,
						this.currentRenderState.groups,
						nextPreset.collapsedGroupKeys,
						hasVisibleTableSummaryRule(nextPreset.summaries, this.currentRenderState.taskColumns),
						this.currentRenderState.valueResolver.taskLookup,
					),
					this.currentRenderState.allTasks,
					expandedTaskTreeIds,
					siblings => sortTableTaskTreeSiblings(
						siblings,
						nextPreset.sortRules,
						this.currentRenderState!.valueResolver,
						this.currentRenderState!.settings.priorities,
						this.currentRenderState!.settings,
					),
					this.currentRenderState.taskOrdinals,
				),
			};
		}
		this.contentEl.querySelector<HTMLElement>('.operon-table-shell')?.setAttribute(
			'aria-rowcount',
			String((this.currentRenderState?.items.length ?? 0) + 1),
		);
		this.lastRenderedRangeKey = null;
		this.renderVisibleRows(true);
		this.savePresetPatch({
			id: nextPreset.id,
			expandedTaskTreeIds,
		}, 'Operon: failed to save table task tree expansion state');
	}

	private restoreSearchFocus(): void {
		const pending = this.pendingSearchFocus;
		if (!pending) return;
		if (!this.canRestoreSearchFocus()) {
			this.clearSearchFocus();
			return;
		}
		const input = this.contentEl.querySelector<HTMLInputElement>('.operon-table-search-input');
		if (!input) return;
		this.clearSearchFocus();
		input.focus({ preventScroll: true });
		try {
			input.setSelectionRange(pending.start, pending.end);
		} catch {
			// Some input types/themes may reject programmatic selection; focus restoration is enough.
		}
		this.rememberSearchFocus(input);
	}

	private isSearchEmpty(scopedTaskCount: number): boolean {
		return scopedTaskCount > 0
			&& isTableSearchScopeActive(this.searchScope, this.parentSearchSelection, this.ensureState().searchQuery);
	}

	private scheduleLeafStatePersistence(): void {
		if (this.pagePreviewSurface || this.isPagePreviewSurface()) return;
		this.persistStateScheduler.request();
	}

	private syncTableSearchStateFromPreset(
		preset: TablePreset | null,
		options: { force?: boolean } = {},
	): void {
		if (!preset) return;
		const signature = this.buildPresetSearchSignature(preset.id, preset.search);
		if (!options.force) {
			if (signature === this.appliedPresetSearchSignature) {
				if (this.pendingPresetSearchSignature === signature) {
					this.pendingPresetSearchSignature = null;
				}
				return;
			}
			if (this.pendingPresetSearchSignature && signature !== this.pendingPresetSearchSignature) return;
		}
		const search = cloneTablePresetSearchState(preset.search);
		this.searchScope = cloneTableSearchBoxScopeState(search.scope);
		this.parentSearchSelection = search.parent
			? {
				mode: search.parent.mode,
				parentId: search.parent.parentId,
				parentName: search.parent.parentName ?? search.parent.parentId,
			}
			: null;
		this.parentSearchHighlightedIndex = 0;
		this.parentSearchDismissed = false;
		this.appliedPresetSearchSignature = signature;
		if (this.pendingPresetSearchSignature === signature) {
			this.pendingPresetSearchSignature = null;
		}
		this.resetSearchPerformanceState();
	}

	private buildCurrentTablePresetSearchState(): TablePresetSearchState {
		return {
			scope: cloneTableSearchBoxScopeState(this.searchScope),
			parent: this.parentSearchSelection && this.parentSearchSelection.mode === this.searchScope.projectMode
				? { ...this.parentSearchSelection }
				: null,
		};
	}

	private saveCurrentTablePresetSearchState(): void {
		const currentPreset = this.getCurrentPreset();
		if (!currentPreset) return;
		const search = this.buildCurrentTablePresetSearchState();
		const signature = this.buildPresetSearchSignature(currentPreset.id, search);
		this.appliedPresetSearchSignature = signature;
		this.pendingPresetSearchSignature = signature;
		if (this.currentRenderState?.preset.id === currentPreset.id) {
			this.currentRenderState = {
				...this.currentRenderState,
				preset: {
					...cloneTablePreset(this.currentRenderState.preset),
					search,
				},
			};
		}
		if (!this.callbacks.onSavePresetPatch) return;
		let ticket: TablePresetRegistryPatchControl;
		try {
			ticket = this.callbacks.onSavePresetPatch({
				id: currentPreset.id,
				search,
			}, { surfaceToken: this.surfaceToken });
		} catch (error) {
			console.error('Operon: failed to queue table preset search scope', error);
			this.recoverTablePresetSearchStateAfterFailedSave(signature);
			return;
		}
		const lifecycleEpoch = this.lifecycleEpoch;
		void ticket.settled.then(() => {
			if (!this.isCurrentPresetLifecycle(lifecycleEpoch, currentPreset.id)) return;
			if (this.pendingPresetSearchSignature === signature) {
				this.pendingPresetSearchSignature = null;
			}
		}).catch(error => {
			console.error('Operon: failed to save table preset search scope', error);
			if (!this.isCurrentPresetLifecycle(lifecycleEpoch, currentPreset.id)) return;
			this.recoverTablePresetSearchStateAfterFailedSave(signature);
		});
	}

	private isCurrentPresetLifecycle(lifecycleEpoch: number, presetId: string): boolean {
		return lifecycleEpoch === this.lifecycleEpoch
			&& this.containerEl.isConnected
			&& this.getCurrentPreset()?.id === presetId;
	}

	private buildPresetSearchSignature(presetId: string, search: TablePresetSearchState): string {
		return `${presetId}:${JSON.stringify(search)}`;
	}

	private recoverTablePresetSearchStateAfterFailedSave(signature: string): void {
		const recovery = resolveTablePresetSearchSaveFailureRecovery(this.pendingPresetSearchSignature, signature);
		this.pendingPresetSearchSignature = recovery.pendingPresetSearchSignature;
		if (!recovery.shouldRecover) return;
		this.syncTableSearchStateFromPreset(this.getCurrentPreset(), { force: true });
		this.scheduleRender();
	}

	private savePresetFromHeader(updatedPreset: TablePreset, scope: TableHeaderPresetPatchScope): void {
		this.savePresetPatch(this.buildHeaderPresetPatch(updatedPreset, scope), 'Operon: failed to save table preset patch');
		this.markDirty();
	}

	private cleanupActiveResize(): void {
		cleanupTableHeaderActiveResize(this.headerInteractionState);
	}

	private applyColumnTemplate(columns: readonly TableColumn[]): void {
		const columnGeometry = applyInteractiveTableColumnTemplate(this.contentEl, this.currentRenderState, columns);
		if (this.currentRenderState) {
			this.currentRenderState = {
				...this.currentRenderState,
				tableWidthPx: columnGeometry.tableWidthPx,
				columnGeometry,
			};
		}
	}

	private ensureState(): TableLeafState {
		this.state = this.normalizeState(this.state);
		return this.state;
	}

	private normalizeState(raw: Partial<TableLeafState> | null | undefined): TableLeafState {
		const settings = this.getSettings();
		const tablePresets = this.getAvailableTablePresets();
		const availablePresetIds = this.fileMode
			? this.filePreset ? [this.filePreset.id] : []
			: tablePresets.map(preset => preset.id);
		const knownPresetIds = this.fileMode ? availablePresetIds : settings.tablePresetOrderIds;
		const fallbackPresetId = settings.tableDefaultPresetId && availablePresetIds.includes(settings.tableDefaultPresetId)
			? settings.tableDefaultPresetId
			: availablePresetIds[0] ?? null;
		const requestedPresetId = typeof raw?.presetId === 'string' && knownPresetIds.includes(raw.presetId)
			? raw.presetId
			: fallbackPresetId;
		return {
			presetId: requestedPresetId,
			searchQuery: typeof raw?.searchQuery === 'string' ? clampTableSearchQuery(raw.searchQuery) : '',
			scrollTop: typeof raw?.scrollTop === 'number' && Number.isFinite(raw.scrollTop)
				? Math.max(0, raw.scrollTop)
				: 0,
			scrollLeft: typeof raw?.scrollLeft === 'number' && Number.isFinite(raw.scrollLeft)
				? Math.max(0, raw.scrollLeft)
				: 0,
		};
	}

	private syncLeafTitle(): void {
		const title = this.getCurrentPreset()?.name ?? this.file?.basename ?? t('table', 'title');
		const leafWithHeader = this.leaf as WorkspaceLeaf & {
			tabHeaderInnerTitleEl?: HTMLElement;
			tabHeaderInnerIconEl?: HTMLElement;
		};
		leafWithHeader.tabHeaderInnerTitleEl?.setText(title);
		if (leafWithHeader.tabHeaderInnerIconEl) {
			leafWithHeader.tabHeaderInnerIconEl.empty();
			setIcon(leafWithHeader.tabHeaderInnerIconEl, 'table-2');
		}
	}
}

function getTableSummaryFunctionLabel(summaryFunction: string): string {
	return t('table', `summary${summaryFunction}`);
}

function areTableLeafStatesEqual(left: TableLeafState, right: TableLeafState): boolean {
	return left.presetId === right.presetId
		&& left.searchQuery === right.searchQuery
		&& left.scrollTop === right.scrollTop
		&& left.scrollLeft === right.scrollLeft;
}
