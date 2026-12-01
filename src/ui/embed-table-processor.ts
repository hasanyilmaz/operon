import { localWeekNumbering } from '../core/periodic-note-path';
import { cleanupTaskMediaChipPreviews } from './compact-chip-link-preview';
import { bindTableTaskOpening, bindTablePropertyOpening, bindTableMarkdownOpening, readTablePropertyLinkValue, type TableOpeningContext } from './table/table-link-opening';
import { isDesktopOpeningChip } from './links-chip-action';
import { parseCompactWikiLinkValue } from './compact-task-layout';
import { cleanupTaskContextualHoverMenus, hideTaskContextualHoverMenu } from './contextual-hover-menu';
import { clearTableNativePending, getPendingTableRenderState, retainTableNativePending } from './table/table-native-pending';
import { retainTablePropertyDraft, tablePropertyPickerDraft, tablePropertyUpdateRequest } from './table/table-file-property-editor';
import { cancelTableNativePropertyRequest, clearTableNativePropertySnapshot, getTableNativePropertySnapshot, getVerifiedTableRowKeys } from './table/table-native-property';
import { formatTableRepeatValue, formatTableCompactDuration } from './table/table-display';
import { registerFilterDayRefresh } from '../core/filter-day-refresh';
import { getScopedTrackerSessions } from '../core/time-scope-values';
import { withTableRowHover } from './table/table-row-hover';
import { withRetainedAssigneeImages } from './assignee-chip-image';
import { beginTableLoadPerformance } from './table/table-load-performance';
import { bindTableCompactAssigneeImage } from './table/table-assignee-image';
import { renderTableCountdownCell } from './table/table-countdown-cell';
import { MarkdownRenderChild, Notice, Platform, setIcon, TFile, type App, type MarkdownPostProcessorContext } from 'obsidian';
import type { OperonIndexer } from '../indexer/indexer';
import type { PinnedCache } from '../storage/pinned-cache';
import type { ProjectSerialDisplay } from '../core/project-serials';
import type { IndexedTask } from '../types/fields';
import type { GanttDateMarkerKey } from '../types/gantt';
import type { FilterSet, OperonSettings, TaskFinderDefaultScopeKey } from '../types/settings';
import type { TrackerSession } from '../types/tracker';
import type { RelatedViewCreateTarget, RelatedViewOpenTarget } from '../types/related-views';
import {
	TABLE_LINE_NUMBER_COLUMN_KEY,
	TABLE_TASK_ICON_COLUMN_KEY,
	TABLE_TASK_DATA_TYPE_COLUMN_KEY,
	TABLE_TASK_TREE_COLUMN_KEY,
	cloneTablePreset,
	cloneTablePresetSearchState,
	normalizeTableEmbedDefaultWidthPercent,
	normalizeTableEmbedVisibleRows,
	resolveTableDurationDisplayMode,
	resolveTablePresetFilterSet,
	type TableColumn,
	type TablePreset,
	type TablePresetPatch,
	type TablePresetSearchState,
	type TableSummaryFunction,
} from '../types/table';
import { evaluateTableQuerySummaries, queryTableRows, sortTableTaskTreeSiblings, type TableQueryGroup, type TableQueryResult, type TableQuerySubgroup } from '../systems/table-query';
import { filterTasksForDisplay as filterTasksForCalendar } from '../core/filter-display';
import { t } from '../core/i18n';
import { localNow } from '../core/local-time';
import { normalizeTaskFieldColor } from '../core/task-color-source';
import { getConfiguredKeyMappingIcon } from '../core/key-mapping-icons';
import {
	PROJECT_SERIAL_TABLE_FIELD_KEY,
	getTableTaskField,
	resolveTableFieldIcon,
	getTableTaskFieldLabel,
	getTableColumnLabel,
	isEditableTableTaskFieldKey,
	isTablePlainTextField,
	type TableTaskField,
} from './table/table-field-catalog';
import { getTableFilePropertyIndex, isTableFilePropertyColumnKey, type TableFilePropertyCellValue, type TableFilePropertyField, type TableFilePropertySnapshot } from './table/table-file-property';
import {
	bindTableFilePropertyRemovalMenu,
	canEditTableFilePropertyCell,
	openTableFilePropertyPicker,
	renderTableFilePropertyValue,
	toRawYamlPropertyExpectation,
	type TableFilePropertyUpdateRequest,
	type TableFilePropertyUpdateResult,
} from './table/table-file-property-editor';
import {
	formatTableTaskSource,
	parseTableTaskListValue,
} from './table/table-value-adapter';
import {
	bindTableTaskMediaChipActivation,
	formatTableDependencyTooltipContent,
	formatTableDetailedDatetimeValue,
	formatTableTaskDateSummaryValue,
	isTableTaskMediaField,
	renderTableCellChips,
	renderTableTrackerCell,
	createTableDurationTooltipContent,
} from './table/table-cell-chip';
import { resolveTableColumnCellAccent, resolveTableIconOnlyCellAccent } from './table/table-column-color';
import { renderTableDescriptionCellContent, renderTableTextValueDisplay } from './table/table-description-cell';
import { isCompactTaskMarkdownLinkEventTarget } from './compact-task-markdown-renderer';
import { getTaskSourceOpenModifierLabel, isTaskSourceOpenModifierClick } from './task-source-open-modifier';
import { bindTableParentTaskCellActivation } from './table/table-parent-task-cell';
import { formatTableParentTaskTooltipContent } from './table/table-parent-task-tooltip-content';
import { createCompactTaskMarkdownTooltipContent } from './operon-hover-tooltip';
import { bindMobileTableViewport, isMobileTableTextInputFocused } from './table/mobile-table-viewport';
import {
	formatTableIconOnlyTooltipContent,
	renderTableCompactDatetimeCell,
	renderTableCompactTextCell,
	renderTableIconOnlyCell,
	resolveTableIconOnlyCellIcon,
	resolveTableValueCellIcon,
} from './table/table-icon-only-cell';
import {
	buildTableGroupSortPresetPatch,
	resolveTableEditingPreset,
	type TableGroupSortPresetPatchScope,
} from './table/table-preset-model';
import { resolveTablePresetSearchSaveFailureRecovery } from './table/table-preset-search-recovery';
import {
	isTableProgressColumnKey,
	renderTableProgressCell,
	resolveTableParentContextContentColumn,
} from './table/table-progress-cell';
import type { TableValueResolver } from './table/table-value-cache';
import {
	TABLE_SEARCH_PREWARM_CHUNK_DELAY_MS,
	TABLE_SEARCH_PREWARM_DELAY_MS,
	TABLE_SEARCH_PREWARM_MAX_TASKS_PER_CHUNK,
	TABLE_SEARCH_PREWARM_TIME_BUDGET_MS,
	TABLE_SEARCH_DEBOUNCE_MS,
	buildTableNoSearchResultCacheKey,
	buildTableSearchCacheScopeKey,
	buildTableTaskSearchMatcherSignature,
	createTableTaskSearchMatcherCache,
	isTableSearchNarrowingSafe,
	type TableTaskSearchMatcherCache,
} from './table/table-search';
import { buildTableRelevantSettingsSignature, buildTableFieldLayoutSignature } from './table/table-signature';
import { bindTableActiveCellHighlight } from './table/table-active-cell-highlight';
import {
	TableProgrammaticScrollGuard,
	captureTableSearchFocusRange,
	resolveTableScrollUiDismissal,
	shouldReleaseTableSearchFocusLease,
} from './table/table-interaction-retention';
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
} from './table/table-search-scope';
import { getTableSummaryFunctionsForField, getTableSummaryIdleDelayMs, type TableSummaryCell } from './table/table-summary';
import {
	TABLE_DEFAULT_BODY_HEIGHT,
	TABLE_OVERSCAN_ROWS,
	applyTableColumnAlignmentClass,
	applyTableColumnGeometryClass,
	buildTableColumnGeometry,
	buildTableEditableCellKey,
	buildTableEditableCellFocusKey,
	buildTableRenderItems,
	buildTableTaskOrdinalMap,
	collectTableParentContextTasks,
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
	type TableRenderItem,
	type TableRowOrdinal,
} from './table/table-surface';
import { projectTableTaskTree, resolveTableTaskTreeProjectionOptions, type TableTaskTreeProjection, type TableTaskTreeRenderItem } from './table/table-task-tree';
import { renderTableTaskTreeCell } from './table/table-task-tree-cell';
import { TableScrollPerformanceRecorder } from './table/table-scroll-performance';
import {
	applyInteractiveTableColumnTemplate,
	cleanupTableHeaderActiveResize,
	createTableHeaderInteractionState,
	renderInteractiveTableHeaderCell,
	shouldUseTableIconOnlyColumn,
	type TableHeaderInteractionState,
	type TableHeaderPresetPatchScope,
} from './table/table-header-interactions';
import {
	getExcludedTablePickerTaskIds,
	getTableManualDatePickerOptions,
	normalizeTablePickerPayload,
} from './table/table-editing';
import { openTaskFieldPicker } from './task-field-picker-dispatch';
import { showTextFieldPopover } from './text-field-popover';
import { resolveTableParentTaskActivation, resolveTableTaskTextEditRoute, resolveTableTaskTextEditTarget } from './table/table-text-edit-route';
import { createFileTaskTitleAfterCommit } from './file-task-rename-callout';
import type { FileTaskRenameSuggestion } from '../core/filename-rule';
import { showTaskNotePopover } from './task-note-action';
import {
	buildTrackerSessionEditContext,
	TrackerSessionEditModal,
	type TrackerSessionTaskNoteOptions,
} from './tracker-session-edit-modal';
import { formatDurationHuman } from '../systems/tracker-utils';
import {
	closeFloatingPanelsForRoot,
	resolveSurfaceFloatingHostOptions,
	snapshotFloatingRectAnchor,
} from './field-pickers/common';
import { closeIconOnlyChipPreviewsForRoot } from './icon-only-chip-preview';
import { getOwnerWindow } from '../core/dom-compat';
import { getAppLocale } from '../core/obsidian-app';
import { setAccessibleLabelWithoutTooltip } from './accessibility-label';
import {
	applyTaskSearchBoxShortcutCommand,
	getTaskSearchBoxRecentModifiedCutoff,
	matchesTaskSearchBoxScope,
	toggleTaskSearchBoxScope,
	type TaskSearchBoxScopeState,
} from './task-search-box-integration';
import { updateSearchParentHighlight } from './search-scope-controls';
import type { ProjectSearchCandidate, ProjectSearchMode, ProjectSearchResolvers } from '../systems/task-search';
import { enginePerfLog, enginePerfNow } from '../core/engine-perf';
import type { ContextualMenuActionHandler } from '../core/contextual-menu-engine';
import { bindTableTaskContextualHoverMenu, renderTableTaskIconButton, showTableTaskContextualMenu } from './table/table-task-icon-button';
import { bindTableTaskDataTypeEditorOpen, renderTableTaskDataTypeButton } from './table/table-task-data-type-button';
import { showTableGroupSortPopover } from './table/table-group-sort-popover';
import { getTablePresetPickerLabel, showTablePresetPicker } from './table/table-preset-picker';
import { resolveTablePresetPickerButtonState } from './table/table-preset-visibility';
import { renderTableToolbarComposition } from './table/table-toolbar-composition';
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
	type TableGanttSessionState,
	type TableRetainedVirtualCoverage,
	type TableVirtualRange,
	type TableVisibleRowsRenderReason,
} from './table/table-gantt-split';
import {
	TABLE_GANTT_HEADER_HEIGHT_PX,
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
	type GanttTimelineLayout,
	type TableGanttRenderIntent,
	type TableGanttRenderOptions,
} from './table/table-gantt-renderer';
import { renderTableGanttViewportControls } from './table/table-gantt-viewport-controls';
import { renderTableGanttToolbarToggle, resolveNextTableGanttEnabled } from './table/table-gantt-toolbar-toggle';
import {
	TableGanttInteractionController,
	type TableGanttCommitContext,
	type TableGanttCommitOutcome,
	type TableGanttDependencyCandidateState,
	type TableGanttDependencyMutationOutcome,
} from './table/table-gantt-interaction';
import { TableGanttTaskModelCache } from './table/table-gantt-model-cache';
import { resolveTableToolbarSurfacePolicy } from './table/table-toolbar-surface-policy';
import {
	clearTableVirtualRowCache,
	createTableVirtualRowCache,
	orderTableVirtualRowElements,
	reconcileTableVirtualRows,
	getTableRowRevision,
	createTableLiveRowContext,
	resolveTableVirtualRowKey,
	type TableVirtualRowCache,
} from './table/table-virtual-row-reconciler';
import { showTableExportMenu } from './table/table-export-menu';
import { bindOperonHoverTooltip, cleanupOperonHoverTooltips, closeBoundOperonHoverTooltips } from './operon-hover-tooltip';
import { renderRelatedViewsLauncher } from './related-views';
import {
	buildPresetFilterUsageTooltip,
	createUniquePresetFilterName,
	showPresetFilterPopover,
} from './preset-filter-popover';
import {
	bindEmbedPercentWidth,
	parseEmbedWidthPercent,
	type EmbedWidthPercent,
} from './embed-percent-width';
import {
	buildTableLocationCellIndexSignature,
	getTableLocationCellResolver,
	resolveTableLocationCellVisual,
	type TableLocationCellResolver,
	type TableLocationCellVisual,
} from './table/table-location-cell';
import { showLocationMapPreview } from './location-map-preview';

export interface EmbedTableDeps {
	getRepeatSkipDates?: (seriesId: string) => string[];
	getRepeatSkipSignature?: () => string;
	app: App;
	indexer: OperonIndexer;
	getSettings: () => OperonSettings;
	resolveTablePreset?: (presetId: string) => TablePreset | null;
	getTablePresets?: () => readonly TablePreset[];
	getPinnedCache: () => PinnedCache | null;
	openTaskEditor: (operonId: string) => void;
	openTaskSource: (operonId: string) => void;
	allowWrites?: boolean;
	updateTaskFields?: (operonId: string, payload: Record<string, string>) => void | Promise<boolean>;
	onFileTaskTitleChanged?: (operonId: string, title: string) => Promise<FileTaskRenameSuggestion | null>;
	onRenameFileTask?: (operonId: string, filename: string) => Promise<void>;
	updateGanttTaskFields?: (
		operonId: string,
		payload: Record<string, string>,
		context?: TableGanttCommitContext,
	) => void | TableGanttCommitOutcome | Promise<TableGanttCommitOutcome>;
	validateGanttDependency?: (fromId: string, toId: string) => TableGanttDependencyCandidateState;
	createGanttDependency?: (fromId: string, toId: string) => TableGanttDependencyMutationOutcome | Promise<TableGanttDependencyMutationOutcome>;
	createGanttLinkedTask?: (sourceOperonId: string, side: 'incoming' | 'outgoing') => void;
	updateFileProperty?: (operonId: string, request: TableFilePropertyUpdateRequest) => void | Promise<TableFilePropertyUpdateResult>;
	getTaskSessions?: (operonId: string) => readonly TrackerSession[];
	addTaskSession?: (operonId: string, start: string, end: string) => void | Promise<boolean>;
	editTaskSession?: (session: TrackerSession, start: string, end: string) => void | Promise<boolean>;
	deleteTaskSession?: (session: TrackerSession) => void | Promise<boolean>;
	onStatusIconClick?: (taskId: string) => void | Promise<void>;
	onOpenCheckboxes?: (
		taskId: string,
		actionAnchor?: HTMLElement | null,
		actionAnchorRect?: DOMRect | null,
	) => void | Promise<void>;
	onContextualAction?: ContextualMenuActionHandler;
	onOpenPresetSettings?: (presetId: string) => void;
	onSavePresetPatch?: (patch: TablePresetPatch) => Promise<void>;
	onSaveFilterSet?: (filterSet: FilterSet) => Promise<void>;
	onOpenRelatedView?: (target: RelatedViewOpenTarget) => void | Promise<void>;
	onCreateRelatedView?: (target: RelatedViewCreateTarget) => void | Promise<void>;
	getProjectSerialDisplay?: (operonId: string, task?: IndexedTask) => ProjectSerialDisplay | null;
	getProjectSerialSignature?: () => string;
	isTaskPinned?: (taskId: string) => boolean;
	isTaskTracking?: (taskId: string) => boolean;
	hasSubtasks?: (taskId: string) => boolean;
}

interface EmbedTableInstance {
	el: HTMLElement;
	presetId: string;
	visibleRowsOverride: TableEmbedVisibleRowsOverride | null;
	widthPercent: EmbedWidthPercent | null;
	boundWidthPercent: EmbedWidthPercent | null;
	hasWidthBinding: boolean;
	widthCleanup: (() => void) | null;
	sourceContext: TableEmbedSourceContext | null;
	sourceContextResolver: (() => TableEmbedSourceContext | null) | null;
	lastQuerySignature: string | null;
	lastRenderSignature: string | null;
	lastRenderedRangeKey: string | null;
	retainedVirtualRange: TableVirtualRange | null;
	retainedVirtualCoverage: TableRetainedVirtualCoverage | null;
	retainedVirtualRangeIdentity: EmbeddedTableRenderState | null;
	searchQuery: string;
	pendingSearchQuery: string | null;
	searchScope: TaskSearchBoxScopeState;
	parentSearchSelection: TableParentSearchSelection | null;
	parentSearchHighlightedIndex: number;
	parentSearchDismissed: boolean;
	pendingSearchFocus: { start: number; end: number } | null;
	pendingMobileTextInputRender: boolean;
	mobileViewportCleanup: (() => void) | null;
	mobileScrollGestureUntil: number;
	appliedPresetSearchSignature: string | null;
	pendingPresetSearchSignature: string | null;
	searchDebounceTimer: number | null;
	isSearchComposing: boolean;
	scrollTop: number;
	scrollLeft: number;
	visibleRowsFrame: number | null;
	resizeObserverCleanup: (() => void) | null;
	toolbarLayoutCleanup: (() => void) | null;
	horizontalScrollerEl: HTMLElement | null;
	bodyScrollerEl: HTMLElement | null;
	bodyCanvasEl: HTMLElement | null;
	ganttBodyCanvasEl: HTMLElement | null;
	ganttTimelineBodyScrollerEl: HTMLElement | null;
	ganttTimelineHeaderScrollerEl: HTMLElement | null;
	ganttTimelineHeaderEl: HTMLElement | null;
	ganttVerticalSpacerEl: HTMLElement | null;
	tableVerticalSpacerEl: HTMLElement | null;
	ganttTimelineLayout: GanttTimelineLayout | null;
	ganttTimelineItems: readonly TableTaskTreeRenderItem[] | null;
	ganttTimelineSignature: string | null;
	ganttRenderIntent: TableGanttRenderIntent | null;
	ganttRenderInvalidated: boolean;
	ganttInteraction: TableGanttInteractionController | null;
	ganttDividerCleanup: ReturnType<typeof bindTableGanttDivider> | null;
	ganttSession: TableGanttSessionState;
	ganttTaskModelCache: TableGanttTaskModelCache;
	scrollPerformance: TableScrollPerformanceRecorder;
	virtualRows: TableVirtualRowCache<HTMLElement>;
	appliedGanttPresetSignature: string | null;
	currentRenderState: EmbeddedTableRenderState | null;
	activePickerClose: (() => void) | null;
	keepActivePickerOnRender: boolean;
	retainActivePickerOnScroll: boolean;
	programmaticScrollGuard: TableProgrammaticScrollGuard;
	headerInteractionState: TableHeaderInteractionState;
	pendingCellKey: string | null;
	pendingFocusKey: string | null;
	searchMatcherCache: TableTaskSearchMatcherCache;
	incrementalSearchCache: EmbeddedTableIncrementalSearchCache | null;
	sortedRowsCache: EmbeddedTableSortedRowsCache | null;
	noSearchResultCache: EmbeddedTableNoSearchResultCache | null;
	searchPrewarmTimer: number | null;
	searchPrewarmChunkTimer: number | null;
	searchPrewarmKey: string | null;
	completedSearchPrewarmKey: string | null;
	searchPrewarmIndex: number;
	deferSummariesForSearch: boolean;
	summaryIdleTimer: number | null;
	summaryRefreshToken: number;
}

interface EmbeddedTableRenderState {
	shellReuseSignature: string;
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
	settings: OperonSettings;
	allTasks: IndexedTask[];
	/** operonIds that passed the preset's filter set, before search narrowing and group collapse. */
	scopeFilteredTaskIds: ReadonlySet<string>;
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
	noSearchResultCacheKey: string | null;
}

interface EmbedTableResizeObserverLike {
	observe(target: Element): void;
	disconnect(): void;
}

type TableEmbedVisibleRowsOverride = number;

type EmbedTableResizeObserverConstructor = new (callback: () => void) => EmbedTableResizeObserverLike;

interface EmbeddedTableSearchContext {
	parentSearchUi: TableParentSearchUiState | null;
	activeSearchQuery: string;
	scopedTasks: IndexedTask[];
	scopeFilteredTasks: IndexedTask[];
	taskIdFilter?: Set<string>;
	scopeKey: string;
}

interface EmbeddedTableIncrementalSearchCache {
	scopeKey: string;
	query: string;
	rows: IndexedTask[];
}

interface EmbeddedTableSortedRowsCache {
	key: string;
	rows: IndexedTask[];
}

interface EmbeddedTableNoSearchResultCache {
	key: string;
	result: TableQueryResult;
	summariesEvaluated: boolean;
}

export interface TableEmbedReference {
	presetId: string;
	rows: TableEmbedVisibleRowsOverride | null;
	widthPercent: EmbedWidthPercent | null;
}

export interface TableEmbedSourceContext {
	sourcePath: string;
	lineStart: number;
	lineEnd: number;
}

const activeTableEmbeds: Set<EmbedTableInstance> = new Set();
export const TABLE_EMBED_HEADER_HEIGHT = 34;
export const TABLE_EMBED_MIN_BODY_HEIGHT = 180;

class TableEmbedPresetSourceUpdateSkippedError extends Error {
	constructor() {
		super('Embedded table source no longer matches the active preset reference.');
		this.name = 'TableEmbedPresetSourceUpdateSkippedError';
	}
}

export function parseTableEmbedReference(source: string): TableEmbedReference | null {
	let presetId: string | null = null;
	let rows: TableEmbedVisibleRowsOverride | null = null;
	let widthPercent: EmbedWidthPercent | null = null;
	for (const line of source.split('\n')) {
		const trimmed = line.trim();
		const idMatch = trimmed.match(/^presetId:\s*(.+?)\s*$/i);
		if (idMatch) presetId = parseTableEmbedPresetIdValue(idMatch[1]);
		const rowsMatch = trimmed.match(/^rows:\s*(.+?)\s*$/i);
		if (rowsMatch) rows = parseTableEmbedRowsValue(rowsMatch[1]);
		const widthMatch = trimmed.match(/^width:\s*(.+?)\s*$/i);
		if (widthMatch) widthPercent = parseEmbedWidthPercent(widthMatch[1], 50);
	}
	return presetId ? { presetId, rows, widthPercent } : null;
}

function parseTableEmbedPresetIdValue(value: string | undefined): string | null {
	const trimmed = value?.trim();
	if (!trimmed) return null;
	if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
		try {
			const parsed = JSON.parse(trimmed) as unknown;
			return typeof parsed === 'string' && parsed.trim() ? parsed.trim() : null;
		} catch {
			return null;
		}
	}
	if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
		const parsed = trimmed.slice(1, -1).trim();
		return parsed || null;
	}
	return trimmed;
}

function parseTableEmbedRowsValue(value: string | undefined): TableEmbedVisibleRowsOverride | null {
	const parsed = parseTableEmbedScalarValue(value);
	if (typeof parsed === 'number') {
		return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
	}
	if (typeof parsed !== 'string') return null;
	const trimmed = parsed.trim();
	if (!/^[1-9]\d*$/u.test(trimmed)) return null;
	const numeric = Number(trimmed);
	return Number.isSafeInteger(numeric) ? numeric : null;
}

function parseTableEmbedScalarValue(value: string | undefined): string | number | null {
	const trimmed = value?.trim();
	if (!trimmed) return null;
	if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
		try {
			const parsed = JSON.parse(trimmed) as unknown;
			return typeof parsed === 'string' || typeof parsed === 'number' ? parsed : null;
		} catch {
			return null;
		}
	}
	if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
		return trimmed.slice(1, -1).trim();
	}
	return trimmed;
}

export function resolveTableEmbedShellHeightPx(
	itemCount: number,
	rowHeight: number,
	visibleRows: number,
	ganttEnabled = false,
): number {
	const finiteItemCount = Number.isFinite(itemCount) ? Math.max(0, Math.floor(itemCount)) : 0;
	const finiteRowHeight = Number.isFinite(rowHeight) ? Math.max(1, Math.floor(rowHeight)) : 1;
	const finiteVisibleRows = Number.isFinite(visibleRows) ? Math.max(1, Math.floor(visibleRows)) : 1;
	const visibleItemCount = Math.min(finiteItemCount, finiteVisibleRows);
	const headerHeight = ganttEnabled ? TABLE_GANTT_HEADER_HEIGHT_PX : TABLE_EMBED_HEADER_HEIGHT;
	return Math.max(TABLE_EMBED_MIN_BODY_HEIGHT, headerHeight + visibleItemCount * finiteRowHeight);
}

export function updateTableEmbedPresetIdInMarkdown(
	content: string,
	context: TableEmbedSourceContext,
	expectedPresetId: string,
	nextPresetId: string,
): string | null {
	if (!nextPresetId.trim()) return null;
	const lines = content.split('\n');
	if (
		!Number.isInteger(context.lineStart)
		|| !Number.isInteger(context.lineEnd)
		|| context.lineStart < 0
		|| context.lineEnd < context.lineStart
		|| context.lineEnd >= lines.length
	) {
		return null;
	}

	const rangeLines = lines.slice(context.lineStart, context.lineEnd + 1);
	const openFenceIndex = rangeLines.findIndex(line => line.trim().toLowerCase().startsWith('```operon-table'));
	if (openFenceIndex === -1) return null;
	const closeFenceIndex = rangeLines.findIndex((line, index) => index > openFenceIndex && line.trim().startsWith('```'));
	if (closeFenceIndex === -1) return null;

	const innerSource = rangeLines.slice(openFenceIndex + 1, closeFenceIndex).join('\n');
	const currentRef = parseTableEmbedReference(innerSource);
	if (!currentRef || currentRef.presetId !== expectedPresetId) return null;

	const presetLineIndices = rangeLines
		.map((line, index) => ({ line, index }))
		.filter(({ line, index }) => (
			index > openFenceIndex
			&& index < closeFenceIndex
			&& /^\s*presetId\s*:/iu.test(line)
		))
		.map(({ index }) => index);
	if (presetLineIndices.length !== 1) return null;
	const presetLineIndex = presetLineIndices[0];
	if (presetLineIndex === undefined) return null;

	const presetLine = rangeLines[presetLineIndex] ?? '';
	const indent = presetLine.match(/^(\s*)presetId\s*:/iu)?.[1] ?? '';
	const updatedLines = [...lines];
	updatedLines[context.lineStart + presetLineIndex] = `${indent}presetId: ${JSON.stringify(nextPresetId)}`;
	return updatedLines.join('\n');
}

export function registerEmbedTableProcessor(
	registerFn: (lang: string, handler: (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => void | Promise<void>) => void,
	deps: EmbedTableDeps,
): void {
	registerFn('operon-table', (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
		const tableRef = parseTableEmbedReference(source);
		if (!tableRef) {
			renderTableEmbedError(el, t('table', 'embedInvalidSyntax'));
			return;
		}

		const sourceContextResolver = (): TableEmbedSourceContext | null => resolveTableEmbedSourceContext(el, ctx);
		const instance = createEmbedTableInstance(el, tableRef.presetId, tableRef.rows, tableRef.widthPercent, sourceContextResolver);
		activeTableEmbeds.add(instance);
		ctx.addChild(new EmbedTableRenderChild(el, instance, () => renderEmbedTable(instance, deps)));
		renderEmbedTable(instance, deps);
	});
}

function resolveTableEmbedSourceContext(el: HTMLElement, ctx: MarkdownPostProcessorContext): TableEmbedSourceContext | null {
	const sectionInfo = typeof ctx.getSectionInfo === 'function' ? ctx.getSectionInfo(el) : null;
	if (!sectionInfo || !ctx.sourcePath) return null;
	return {
		sourcePath: ctx.sourcePath,
		lineStart: sectionInfo.lineStart,
		lineEnd: sectionInfo.lineEnd,
	};
}

export function refreshEmbedTables(deps: EmbedTableDeps, presetId?: string): void {
	for (const instance of activeTableEmbeds) {
		if (!instance.el.isConnected) {
			destroyEmbedTableInstance(instance);
			activeTableEmbeds.delete(instance);
			continue;
		}
		if (instance.el.offsetParent === null) {
			closeEmbedTableTransientUi(instance.el);
			closeEmbedTableActivePicker(instance);
			cleanupTableHeaderActiveResize(instance.headerInteractionState);
			cleanupEmbedMobileViewport(instance);
			instance.lastQuerySignature = null;
			instance.lastRenderSignature = null;
			continue;
		}
		if (presetId !== undefined && instance.presetId !== presetId) continue;
		renderEmbedTable(instance, deps);
	}
}

export function resolveTableEmbedWidthPercent(
	explicitWidthPercent: EmbedWidthPercent | null,
	settings: Pick<OperonSettings, 'tableEmbedDefaultWidthPercent'>,
): EmbedWidthPercent {
	return explicitWidthPercent
		?? normalizeTableEmbedDefaultWidthPercent(settings.tableEmbedDefaultWidthPercent);
}

export function shouldRebindTableEmbedWidth(
	hasWidthBinding: boolean,
	boundWidthPercent: EmbedWidthPercent | null,
	nextWidthPercent: EmbedWidthPercent,
): boolean {
	return !hasWidthBinding || boundWidthPercent !== nextWidthPercent;
}

function syncEmbedTableWidthBinding(
	instance: EmbedTableInstance,
	settings: Pick<OperonSettings, 'tableEmbedDefaultWidthPercent'>,
	deps: EmbedTableDeps,
): void {
	const nextWidthPercent = resolveTableEmbedWidthPercent(instance.widthPercent, settings);
	if (!shouldRebindTableEmbedWidth(instance.hasWidthBinding, instance.boundWidthPercent, nextWidthPercent)) return;
	instance.widthCleanup?.();
	instance.widthCleanup = bindEmbedPercentWidth(instance.el, nextWidthPercent, {
		onGeometryChange: () => handleEmbedTableWidthGeometryChange(instance, deps),
	});
	instance.boundWidthPercent = nextWidthPercent;
	instance.hasWidthBinding = true;
}

function createEmbedTableInstance(
	el: HTMLElement,
	presetId: string,
	visibleRowsOverride: TableEmbedVisibleRowsOverride | null,
	widthPercent: EmbedWidthPercent | null,
	sourceContextResolver: (() => TableEmbedSourceContext | null) | null,
): EmbedTableInstance {
	return {
		el,
		presetId,
		visibleRowsOverride,
		widthPercent,
		boundWidthPercent: null,
		hasWidthBinding: false,
		widthCleanup: null,
		sourceContext: sourceContextResolver?.() ?? null,
		sourceContextResolver,
		lastQuerySignature: null,
		lastRenderSignature: null,
		lastRenderedRangeKey: null,
		retainedVirtualRange: null,
		retainedVirtualCoverage: null,
		retainedVirtualRangeIdentity: null,
		searchQuery: '',
		pendingSearchQuery: null,
		searchScope: cloneTableSearchBoxScopeState(TABLE_SEARCH_BOX_DEFAULT_SCOPE),
		parentSearchSelection: null,
		parentSearchHighlightedIndex: 0,
		parentSearchDismissed: false,
		pendingSearchFocus: null,
		pendingMobileTextInputRender: false,
		mobileViewportCleanup: null,
		mobileScrollGestureUntil: 0,
		appliedPresetSearchSignature: null,
		pendingPresetSearchSignature: null,
		searchDebounceTimer: null,
		isSearchComposing: false,
		scrollTop: 0,
		scrollLeft: 0,
		visibleRowsFrame: null,
		resizeObserverCleanup: null,
		toolbarLayoutCleanup: null,
		horizontalScrollerEl: null,
		bodyScrollerEl: null,
		bodyCanvasEl: null,
		ganttBodyCanvasEl: null,
		ganttTimelineBodyScrollerEl: null,
		ganttTimelineHeaderScrollerEl: null,
		ganttTimelineHeaderEl: null,
		ganttVerticalSpacerEl: null,
		tableVerticalSpacerEl: null,
		ganttTimelineLayout: null,
		ganttTimelineItems: null,
		ganttTimelineSignature: null,
		ganttRenderIntent: null,
		ganttRenderInvalidated: false,
		ganttInteraction: null,
		ganttDividerCleanup: null,
		ganttSession: createTableGanttSessionState(),
		ganttTaskModelCache: new TableGanttTaskModelCache(),
		scrollPerformance: new TableScrollPerformanceRecorder('embedded'),
		virtualRows: createTableVirtualRowCache<HTMLElement>(),
		appliedGanttPresetSignature: null,
		currentRenderState: null,
		activePickerClose: null,
		keepActivePickerOnRender: false,
		retainActivePickerOnScroll: false,
		programmaticScrollGuard: new TableProgrammaticScrollGuard(),
		headerInteractionState: createTableHeaderInteractionState(),
		pendingCellKey: null,
		pendingFocusKey: null,
		searchMatcherCache: createTableTaskSearchMatcherCache(),
		incrementalSearchCache: null,
		sortedRowsCache: null,
		noSearchResultCache: null,
		searchPrewarmTimer: null,
		searchPrewarmChunkTimer: null,
		searchPrewarmKey: null,
		completedSearchPrewarmKey: null,
		searchPrewarmIndex: 0,
		deferSummariesForSearch: false,
		summaryIdleTimer: null,
		summaryRefreshToken: 0,
	};
}

function destroyEmbedTableInstance(instance: EmbedTableInstance): void {
	clearTableNativePending(instance.el);
	clearTableNativePropertySnapshot(instance);
	instance.pendingMobileTextInputRender = false;
	instance.mobileScrollGestureUntil = 0;
	closeEmbedTableTransientUi(instance.el);
	closeEmbedTableActivePicker(instance);
	cancelEmbedTableSearchDebounce(instance);
	cancelEmbedTableSummaryIdle(instance);
	cancelEmbedTableSearchPrewarm(instance);
	cleanupTableHeaderActiveResize(instance.headerInteractionState);
	instance.searchMatcherCache.clear();
	instance.incrementalSearchCache = null;
	instance.sortedRowsCache = null;
	instance.noSearchResultCache = null;
	cleanupEmbedTableResizeObserver(instance);
	cleanupEmbedTableToolbarLayout(instance);
	cleanupEmbedMobileViewport(instance);
	instance.ganttInteraction?.destroy();
	instance.ganttInteraction = null;
	instance.ganttDividerCleanup?.();
	instance.ganttDividerCleanup = null;
	instance.scrollPerformance.destroy();
	cleanupTaskMediaChipPreviews(instance.el);
	cleanupOperonHoverTooltips(instance.el);
	instance.widthCleanup?.();
	instance.widthCleanup = null;
	instance.boundWidthPercent = null;
	instance.hasWidthBinding = false;
	if (instance.visibleRowsFrame !== null) {
		window.cancelAnimationFrame(instance.visibleRowsFrame);
		instance.visibleRowsFrame = null;
	}
	resetEmbedTableRenderState(instance);
}

// Once the embed's DOM is torn down, every cached render artifact must go with it:
// a surviving lastQuerySignature/currentRenderState pair satisfies the early-return
// in renderEmbedTable and would freeze whatever is currently on screen.
function resetEmbedTableRenderState(instance: EmbedTableInstance): void {
	instance.ganttInteraction?.destroy();
	instance.ganttInteraction = null;
	instance.ganttDividerCleanup?.();
	instance.ganttDividerCleanup = null;
	instance.horizontalScrollerEl = null;
	instance.bodyScrollerEl = null;
	instance.bodyCanvasEl = null;
	instance.ganttBodyCanvasEl = null;
	instance.ganttTimelineBodyScrollerEl = null;
	instance.ganttTimelineHeaderScrollerEl = null;
	instance.ganttTimelineHeaderEl = null;
	instance.ganttVerticalSpacerEl = null;
	instance.tableVerticalSpacerEl = null;
	instance.ganttTimelineLayout = null;
	instance.ganttTimelineItems = null;
	instance.ganttTimelineSignature = null;
	instance.ganttRenderIntent = null;
	instance.ganttRenderInvalidated = false;
	instance.ganttTaskModelCache.clear();
	clearTableVirtualRowCache(instance.virtualRows, row => {
		cleanupTaskMediaChipPreviews(row);
		cleanupOperonHoverTooltips(row);
		cleanupTaskContextualHoverMenus(row);
		row.remove();
	});
	instance.currentRenderState = null;
	instance.retainedVirtualRange = null;
	instance.retainedVirtualCoverage = null;
	instance.retainedVirtualRangeIdentity = null;
	instance.lastQuerySignature = null;
	instance.lastRenderSignature = null;
}

function getEmbedTablePresets(deps: EmbedTableDeps): readonly TablePreset[] {
	return deps.getTablePresets?.() ?? deps.getSettings().tablePresets;
}

function resolveEmbedTablePreset(deps: EmbedTableDeps, presetId: string): TablePreset | null {
	if (deps.resolveTablePreset) return deps.resolveTablePreset(presetId);
	return getEmbedTablePresets(deps).find(preset => preset.id === presetId) ?? null;
}

class EmbedTableRenderChild extends MarkdownRenderChild {
	constructor(
		containerEl: HTMLElement,
		private readonly instance: EmbedTableInstance,
		private readonly refresh: () => void,
	) {
		super(containerEl);
	}

	onload(): void { registerFilterDayRefresh(this, this.refresh); }

	onunload(): void {
		destroyEmbedTableInstance(this.instance);
		activeTableEmbeds.delete(this.instance);
	}
}

function renderEmbedTable(instance: EmbedTableInstance, deps: EmbedTableDeps): void {
	withTableRowHover(instance.el, () => {
		withRetainedAssigneeImages(deps.app, instance.el, () => renderEmbedTableContents(instance, deps));
	});
}

function renderEmbedTableContents(instance: EmbedTableInstance, deps: EmbedTableDeps): void {
	const renderStartedAt = enginePerfNow();
	const settings = deps.getSettings();
	syncEmbedTableWidthBinding(instance, settings, deps);
	const preset = resolveEmbedTablePreset(deps, instance.presetId);
	if (!preset) {
		clearTableNativePending(instance.el);
		cancelTableNativePropertyRequest(instance);
		closeEmbedTableTransientUi(instance.el);
		closeEmbedTableActivePicker(instance);
		cleanupEmbedTableResizeObserver(instance);
		cleanupEmbedTableToolbarLayout(instance);
		cleanupEmbedMobileViewport(instance);
		cleanupTaskMediaChipPreviews(instance.el);
		cleanupOperonHoverTooltips(instance.el);
		instance.el.empty();
		resetEmbedTableRenderState(instance);
		renderTableEmbedError(instance.el, t('table', 'embedPresetNotFound', { presetId: instance.presetId }));
		return;
	}
	const previousRenderState = instance.currentRenderState ?? getPendingTableRenderState<EmbeddedTableRenderState>(instance.el);
	const renderTrace = beginTableLoadPerformance('table.embed.render.detail', getOwnerWindow(instance.el));
	renderTrace?.setContext({ presetId: preset.id, sortRules: preset.sortRules.length });
	syncEmbedTableGanttSessionFromPreset(instance, preset);

	syncEmbedTableSearchStateFromPreset(instance, preset);
	const activeInput = instance.el.querySelector<HTMLInputElement>('.operon-table-search-input');
	const restoreSearchFocus = instance.el.ownerDocument.activeElement === activeInput;
	const searchSelectionStart = activeInput?.selectionStart ?? null;
	const searchSelectionEnd = activeInput?.selectionEnd ?? null;
	const resolvedColumns = resolveTableColumns(preset, settings);
	const taskColumns = resolvedColumns.taskColumns.map(column => ({ ...column }));
	const columns = resolvedColumns.renderColumns.map(column => ({ ...column }));
	const locationResolver = getTableLocationCellResolver(deps.app, settings, columns);
	const locationIndexSignature = buildTableLocationCellIndexSignature(deps.app, settings, columns);
	const allTasks = deps.indexer.getAllTasks();
	const filterSet = resolveTablePresetFilterSet(preset, settings.filterSets);
	const filterFilePropertyContext = getTableFilePropertyIndex(deps.app).getSnapshot(
		allTasks,
		deps.indexer.getGeneration(),
		{ keyMappings: settings.keyMappings },
	);
	const searchContext = resolveEmbedTableSearchContext(instance, deps, filterSet, allTasks, settings, filterFilePropertyContext);
	const searchContextResolvedAt = enginePerfNow();
	renderTrace?.mark('scope');
	const baseFilePropertySnapshot = filterFilePropertyContext;
	const usesNativeProperties = [
		...preset.columns.map(column => column.key), ...preset.sortRules.map(rule => rule.key),
		...preset.summaries.map(rule => rule.key), preset.groupBy, preset.subgroupBy,
	].some(key => !!key && isTableFilePropertyColumnKey(key));
	const filePropertySnapshot = getTableNativePropertySnapshot(
		instance, deps.app, baseFilePropertySnapshot, searchContext.scopeFilteredTasks, deps.indexer.getGeneration(), settings,
		() => { if (instance.el.isConnected) renderEmbedTable(instance, deps); }, usesNativeProperties,
	);
	if (filePropertySnapshot.loading) {
		if (restoreSearchFocus && activeInput) instance.pendingSearchFocus = captureTableSearchFocusRange(activeInput);
		const retained = retainTableNativePending(instance.el, preset.id, previousRenderState?.preset.id, t('settings', 'languagePackUpdating'), getVerifiedTableRowKeys(deps.app, instance.virtualRows.rows.values(), previousRenderState, id => deps.indexer.getTask(id)), previousRenderState);
		closeEmbedTableTransientUi(instance.el);
		closeEmbedTableActivePicker(instance);
		hideTaskContextualHoverMenu(true, instance.el);
		closeBoundOperonHoverTooltips(instance.el);
		if (retained) {
			// Keep the DOM, not an actionable stale snapshot; force a coherent render on readiness.
			instance.currentRenderState = null;
			instance.lastQuerySignature = null;
			instance.lastRenderSignature = null;
			cancelEmbedTableSearchPrewarm(instance);
			cancelEmbedTableSummaryIdle(instance);
			cleanupTableHeaderActiveResize(instance.headerInteractionState);
			instance.ganttInteraction?.suspend();
			instance.ganttDividerCleanup?.suspend();
		} else {
			resetEmbedTableRenderState(instance);
			instance.el.empty();
			instance.el.createDiv({ text: t('table', 'fileLoading'), attr: { role: 'status', 'aria-live': 'polite' } });
		}
		renderTrace?.finish('loaded', () => instance.el.isConnected);
		return;
	}
	clearTableNativePending(instance.el);

	const querySignature = buildEmbedTableQuerySignature(
		instance,
		deps,
		preset,
		settings,
		allTasks,
		locationIndexSignature,
		filePropertySnapshot.signature,
		filterFilePropertyContext.signature,
	);
	if (querySignature === instance.lastQuerySignature && instance.currentRenderState) {
		renderTrace?.mark('matcher');
		renderTrace?.setContext({ presetId: preset.id, outcome: 'unchanged-query' });
		renderTrace?.finish('loaded', () => instance.el.isConnected);
		restoreEmbedTableSearchFocus(instance, activeInput, restoreSearchFocus, searchSelectionStart, searchSelectionEnd);
		return;
	}
	const normalizedSearchQuery = searchContext.activeSearchQuery.trim().toLocaleLowerCase();
	const searchCacheScopeKey = buildTableSearchCacheScopeKey(
		`${searchContext.scopeKey}|fileProperties=${filePropertySnapshot.signature}|repeatSkips=${deps.getRepeatSkipSignature?.() ?? ''}`,
		taskColumns,
		preset.sortRules,
	);
	const noSearchResultCacheKey = buildTableNoSearchResultCacheKey(
		`${searchContext.scopeKey}|fileProperties=${filePropertySnapshot.signature}|repeatSkips=${deps.getRepeatSkipSignature?.() ?? ''}`,
		taskColumns,
		preset,
	);
	const cachedNoSearchResult = !normalizedSearchQuery
		&& instance.noSearchResultCache?.key === noSearchResultCacheKey
		&& instance.noSearchResultCache.summariesEvaluated
		? instance.noSearchResultCache
		: null;
	const searchMatcher = normalizedSearchQuery
		? instance.searchMatcherCache.getMatcher({
			tasks: allTasks,
			settings,
			generation: deps.indexer.getGeneration(),
			columns: taskColumns,
			valueResolverOptions: { getProjectSerialDisplay: deps.getProjectSerialDisplay, getRepeatSkipDates: deps.getRepeatSkipDates },
			valueResolverSignature: `${deps.getProjectSerialSignature?.() ?? ''}|fileProperties=${filePropertySnapshot.signature}|repeatSkips=${deps.getRepeatSkipSignature?.() ?? ''}`,
			filePropertyContext: filePropertySnapshot,
		})
		: undefined;
	const matcherResolvedAt = enginePerfNow();
	renderTrace?.mark('matcher');
	const sortedSearchBaseRows = normalizedSearchQuery
		? resolveEmbedTableSortedSearchBaseRows(instance, deps, {
			preset,
			filterSet,
			tasks: allTasks,
			settings,
			searchContext,
			columns: taskColumns,
			cacheKey: searchCacheScopeKey,
			filePropertySnapshot,
			filterFilePropertyContext,
		})
		: null;
	const precomputedSearchedTasks = normalizedSearchQuery && searchMatcher
		? resolveEmbedTableIncrementalSearchedTasks(
			instance,
			sortedSearchBaseRows ?? searchContext.scopeFilteredTasks,
			normalizedSearchQuery,
			searchMatcher,
			searchCacheScopeKey,
		)
		: undefined;
	const cachedEmptySearchRows = !normalizedSearchQuery && instance.sortedRowsCache?.key === searchCacheScopeKey
		? instance.sortedRowsCache.rows
		: undefined;
	const precomputedRowsForQuery = precomputedSearchedTasks ?? cachedEmptySearchRows;
	if (!normalizedSearchQuery) {
		instance.incrementalSearchCache = null;
	}
	const activeSummaryRules = preset.summaries.filter(rule => getTableSummaryFunctionsForField(
		rule.key,
		settings,
		filePropertySnapshot.fields,
	).includes(rule.function));
	const hasSummaryRow = hasVisibleTableSummaryRule(activeSummaryRules, taskColumns);
	const shouldDeferSummaries = !cachedNoSearchResult && instance.deferSummariesForSearch && hasSummaryRow;
	if (cachedNoSearchResult) {
		instance.deferSummariesForSearch = false;
	}
	const result = cachedNoSearchResult?.result ?? queryTableRows({
		weekNumbering: localWeekNumbering(settings.weeklyNoteFormat),
		sortCacheOwner: instance,
		preset,
		filterSet,
		tasks: allTasks,
		priorities: settings.priorities,
		pinnedCache: deps.getPinnedCache(),
		getRepeatSkipDates: deps.getRepeatSkipDates,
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
			getProjectSerialDisplay: deps.getProjectSerialDisplay,
			filePropertyContext: filePropertySnapshot,
			getFilePropertyValue: (task, key) => isTableFilePropertyColumnKey(key)
				? filePropertySnapshot.getCell(task, key).normalizedValue
				: null,
		},
	});
	const queryResolvedAt = enginePerfNow();
	renderTrace?.mark('query');
	if (!normalizedSearchQuery && !cachedNoSearchResult) {
		instance.noSearchResultCache = {
			key: noSearchResultCacheKey,
			result,
			summariesEvaluated: !shouldDeferSummaries,
		};
	}
	const rowHeight = resolveTableRowHeight(result.preset);
	const columnGeometry = buildTableColumnGeometry(columns, settings);
	const tableWidthPx = columnGeometry.tableWidthPx;
	const scrollbarGutterPx = measureTableScrollbarGutterPx(instance.el.ownerDocument);
	const collapsedGroupKeys = result.preset.collapsedGroupKeys;
	const ordinalItems = buildTableRenderItems(
		result.rows,
		result.groups,
		[],
		hasSummaryRow,
		result.valueResolver.taskLookup,
	);
	const baseItems = collapsedGroupKeys.length === 0
		? ordinalItems
		: buildTableRenderItems(
			result.rows,
			result.groups,
			collapsedGroupKeys,
			hasSummaryRow,
			result.valueResolver.taskLookup,
		);
	const taskOrdinals = buildTableTaskOrdinalMap(ordinalItems);
	const scopeFilteredTaskIds = new Set(result.scopeFilteredTasks.map(task => task.operonId));
	const items: TableTaskTreeRenderItem[] = taskColumns.some(column => column.key === TABLE_TASK_TREE_COLUMN_KEY)
		? projectTableTaskTree(baseItems, allTasks, result.preset.expandedTaskTreeIds, siblings => sortTableTaskTreeSiblings(
			siblings,
			result.preset.sortRules,
			result.valueResolver,
			settings.priorities,
			settings,
		), taskOrdinals, resolveTableTaskTreeProjectionOptions(result.preset, scopeFilteredTaskIds))
		: baseItems;
	const contextFilePropertySnapshot = filePropertySnapshot;
	const filePropertyRenderProjection = createTableFilePropertyRenderProjection(
		filePropertySnapshot,
		contextFilePropertySnapshot,
		columns,
	);
	const renderSignature = buildEmbedTableRenderSignature(
		instance,
		deps,
		result.preset,
		columns,
		columnGeometry,
		result.rows,
		result.groups,
		items,
		locationIndexSignature,
		filePropertyRenderProjection.signature,
		filterFilePropertyContext.signature,
	);
	instance.lastQuerySignature = querySignature;
	if (renderSignature === instance.lastRenderSignature && instance.currentRenderState) {
		renderTrace?.mark('items');
		renderTrace?.setContext({ presetId: preset.id, outcome: 'unchanged-render' });
		renderTrace?.finish('loaded', () => instance.el.isConnected);
		restoreEmbedTableSearchFocus(instance, activeInput, restoreSearchFocus, searchSelectionStart, searchSelectionEnd);
		return;
	}
	instance.lastRenderSignature = renderSignature;
	instance.lastRenderedRangeKey = null;
	instance.currentRenderState = {
		shellReuseSignature: JSON.stringify([result.preset, columns, columnGeometry.signature, rowHeight, tableWidthPx, scrollbarGutterPx,
			buildTableFieldLayoutSignature(filePropertyRenderProjection.fields), buildTableRelevantSettingsSignature(settings), buildEmbedTableToolbarSignature(deps),
			instance.searchScope, instance.parentSearchSelection, searchContext.parentSearchUi, canWriteEmbedTable(deps),
			isTableSearchScopeActive(instance.searchScope, instance.parentSearchSelection, instance.searchQuery),
			resolveEmbedTableVisibleRows(instance, settings), instance.ganttSession.enabled]),
		performanceTraceId: renderTrace?.id,
		preset: result.preset,
		columns,
		taskColumns,
		rows: result.rows,
		groups: result.groups,
		items,
		taskOrdinals,
		scopeFilteredTaskIds,
		summaries: result.summaries,
		groupSummaries: result.groupSummaries,
		summariesCalculating: shouldDeferSummaries,
		settings,
		allTasks,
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
		rowHeight,
		tableWidthPx,
		columnGeometry,
		scrollbarGutterPx,
		noSearchResultCacheKey: normalizedSearchQuery ? null : noSearchResultCacheKey,
	};
	renderTrace?.mark('items');
	renderTrace?.setContext({ presetId: preset.id, tasks: allTasks.length, rows: result.rows.length, columns: columns.length, sortRules: preset.sortRules.length, summaryRules: preset.summaries.length });
	if (shouldDeferSummaries) {
		scheduleEmbedTableDeferredSummaryRefresh(instance, deps);
	}
	scheduleEmbedTableSearchPrewarm(
		instance,
		deps,
		allTasks,
		searchContext.scopeFilteredTasks,
		settings,
		taskColumns,
		normalizedSearchQuery,
		filePropertySnapshot,
	);

	renderTrace?.mark('scheduling');
	if (previousRenderState?.shellReuseSignature === instance.currentRenderState.shellReuseSignature
		&& instance.bodyCanvasEl?.isConnected && instance.bodyScrollerEl) {
		const root = instance.el.querySelector<HTMLElement>('.operon-table-root');
		const searchInput = instance.el.querySelector<HTMLInputElement>('.operon-table-search-input');
		if (searchInput) {
			searchInput.placeholder = formatTableSearchPlaceholder(result.counts.final);
			setAccessibleLabelWithoutTooltip(searchInput, searchInput.placeholder);
			searchInput.value = instance.searchQuery;
		}
		root?.style.setProperty('--operon-table-embed-shell-height', `${resolveTableEmbedShellHeightPx(items.length, rowHeight, resolveEmbedTableVisibleRows(instance, settings), result.preset.gantt.enabled)}px`);
		root?.querySelector('.operon-table-empty')?.remove();
		root?.querySelector('.operon-table-shell')?.setAttribute('aria-rowcount', String(items.length + 1));
		if (root && result.rows.length === 0) renderEmbedTableEmptyState(root, result.counts.scoped > 0 && isTableSearchScopeActive(instance.searchScope, instance.parentSearchSelection, instance.searchQuery));
		renderEmbedTableVisibleRows(instance, deps, false);
		restoreEmbedTablePendingCellFocus(instance);
		restoreEmbedTableSearchFocus(instance, searchInput, restoreSearchFocus, searchSelectionStart, searchSelectionEnd);
		renderTrace?.finish('loaded', () => instance.el.isConnected);
		return;
	}
	closeEmbedTableTransientUi(instance.el, {
		preserveSearchFocus: restoreSearchFocus || instance.pendingSearchFocus !== null,
		preserveFloatingPanels: instance.keepActivePickerOnRender,
	});
	// The group & sort popover saves on every change, which re-renders this embed;
	// it floats on document.body and must survive the render (operon-table-view
	// guards its render() the same way).
	if (!instance.keepActivePickerOnRender) {
		closeEmbedTableActivePicker(instance);
	}
	cleanupEmbedTableResizeObserver(instance);
	cleanupEmbedTableToolbarLayout(instance);
	cleanupEmbedMobileViewport(instance);
	cleanupTaskMediaChipPreviews(instance.el);
	cleanupOperonHoverTooltips(instance.el);
	instance.el.empty();
	const root = instance.el.createDiv('operon-table-embed operon-table-root operon-task-chip-surface');
	bindEmbedMobileViewport(instance, deps, root);
	root.addClass(`operon-table-density-${result.preset.display.density}`);
	root.style.setProperty('--operon-table-row-height', `${rowHeight}px`);
	root.style.setProperty('--operon-table-embed-shell-height', `${resolveTableEmbedShellHeightPx(
		items.length,
		rowHeight,
		resolveEmbedTableVisibleRows(instance, settings),
		result.preset.gantt.enabled,
	)}px`);
	const toolbar = renderEmbedTableToolbar(root, instance, result.preset, result.counts.final, deps, searchContext.parentSearchUi);
	updateEmbedTableToolbarHeight(root, toolbar);
	renderEmbedTableShell(root, instance, columns, rowHeight, deps, toolbar);
	if (result.rows.length === 0) {
		renderEmbedTableEmptyState(root, result.counts.scoped > 0 && isTableSearchScopeActive(instance.searchScope, instance.parentSearchSelection, instance.searchQuery));
	}
	if (instance.horizontalScrollerEl) {
		instance.programmaticScrollGuard.set(instance.horizontalScrollerEl, { scrollLeft: instance.scrollLeft });
	}
	if (instance.bodyScrollerEl) {
		instance.programmaticScrollGuard.set(instance.bodyScrollerEl, { scrollTop: instance.scrollTop });
		renderTrace?.mark('shell');
		renderEmbedTableVisibleRows(instance, deps, true);
		renderTrace?.mark('visibleRows');
	}
	restoreEmbedTablePendingCellFocus(instance);
	restoreEmbedTableSearchFocus(
		instance,
		instance.el.querySelector<HTMLInputElement>('.operon-table-search-input'),
		restoreSearchFocus,
		searchSelectionStart,
		searchSelectionEnd,
	);
	renderTrace?.finish('loaded', () => instance.el.isConnected);
	enginePerfLog(
		'table.embed.render',
		`${Math.round(enginePerfNow() - renderStartedAt)}ms`,
		`tasks=${allTasks.length}`,
		`rows=${result.rows.length}`,
		`stages=scope:${Math.round(searchContextResolvedAt - renderStartedAt)},matcher:${Math.round(matcherResolvedAt - searchContextResolvedAt)},query:${Math.round(queryResolvedAt - matcherResolvedAt)},dom:${Math.round(enginePerfNow() - queryResolvedAt)}`,
	);
}

function buildEmbedTableRenderSignature(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	preset: TablePreset,
	columns: readonly TableColumn[],
	columnGeometry: TableColumnGeometry,
	rows: readonly IndexedTask[],
	groups: readonly TableQueryGroup[],
	items: readonly TableRenderItem[],
	locationIndexSignature: string,
	filePropertySignature: string,
	filterFilePropertySignature: string,
): string {
	const sessionTasks = new Map(rows.map(task => [task.operonId, task] as const));
	for (const task of collectTableParentContextTasks(items)) sessionTasks.set(task.operonId, task);
	return [
		deps.indexer.getGeneration(),
		deps.getPinnedCache()?.getGeneration() ?? 0,
		instance.presetId,
		instance.searchQuery.trim().toLocaleLowerCase(),
		JSON.stringify(instance.searchScope),
		instance.parentSearchSelection ? `${instance.parentSearchSelection.mode}:${instance.parentSearchSelection.parentId}` : '',
		preset.collapsedGroupKeys.join('\u0000'),
		JSON.stringify(preset),
		columnGeometry.signature,
		columns.map(column => `${column.key}:${column.widthPx ?? ''}:${column.hidden === true ? 'hidden' : 'visible'}:${column.pinned === true ? 'pinned' : 'unpinned'}`).join(','),
		rows.map(task => task.operonId).join(','),
		buildEmbedTableSessionSignature(deps, Array.from(sessionTasks.values())),
		groups.map(group => `${group.key}:${group.count}`).join(','),
		items.map(item => item.kind === 'task'
			? `task:${item.ordinalKey}:${item.task.operonId}`
			: item.kind === 'parentContext'
				? `parentContext:${item.occurrenceKey}:${item.task.operonId}:${item.task.datetimeModified}`
			: item.kind === 'group' || item.kind === 'groupSummary'
				? `${item.kind}:${item.groupKey}:${item.depth}`
				: 'summary').join(','),
		locationIndexSignature,
		filePropertySignature,
		filterFilePropertySignature,
		deps.getSettings().dateDisplayFormat,
		deps.getProjectSerialSignature?.() ?? '',
		deps.getRepeatSkipSignature?.() ?? '',
		buildTableRelevantSettingsSignature(deps.getSettings()),
		buildEmbedTableToolbarSignature(deps),
		instance.ganttSession.enabled ? 'gantt-split' : 'table-only',
		canWriteEmbedTable(deps) ? 'write' : 'readonly',
	].join('|');
}

function buildEmbedTableQuerySignature(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	preset: TablePreset,
	settings: OperonSettings,
	tasks: readonly IndexedTask[],
	locationIndexSignature: string,
	filePropertySignature: string,
	filterFilePropertySignature: string,
): string {
	return [
		deps.indexer.getGeneration(),
		deps.getPinnedCache()?.getGeneration() ?? 0,
		buildEmbedTableSessionSignature(deps, tasks),
		instance.presetId,
		instance.searchQuery.trim().toLocaleLowerCase(),
		JSON.stringify(instance.searchScope),
		instance.parentSearchSelection ? `${instance.parentSearchSelection.mode}:${instance.parentSearchSelection.parentId}` : '',
		preset.collapsedGroupKeys.join('\u0000'),
		JSON.stringify(preset),
		locationIndexSignature,
		filePropertySignature,
		filterFilePropertySignature,
		deps.getProjectSerialSignature?.() ?? '',
		deps.getRepeatSkipSignature?.() ?? '',
		buildTableRelevantSettingsSignature(settings),
		buildEmbedTableToolbarSignature(deps),
		canWriteEmbedTable(deps) ? 'write' : 'readonly',
	].join('|');
}

function buildEmbedTableToolbarSignature(deps: EmbedTableDeps): string {
	return JSON.stringify({
		presets: getEmbedTablePresets(deps).map(preset => [preset.id, preset.name]),
		favorites: deps.getSettings().presetFavorites.table,
	});
}

function canWriteEmbedTable(deps: EmbedTableDeps): boolean {
	return deps.allowWrites !== false && !!deps.updateTaskFields;
}

function canWriteEmbedFileProperty(deps: EmbedTableDeps): boolean {
	return deps.allowWrites !== false && !!deps.updateFileProperty;
}

function resolveEmbedTableVisibleRows(instance: EmbedTableInstance, settings: OperonSettings): number {
	return instance.visibleRowsOverride ?? normalizeTableEmbedVisibleRows(settings.tableEmbedVisibleRows);
}

function buildEmbedTableSessionSignature(deps: EmbedTableDeps, tasks: readonly IndexedTask[]): string {
	if (!deps.getTaskSessions) return '';
	return tasks.map(task => {
		const sessions = getScopedTrackerSessions(task, deps.getTaskSessions?.(task.operonId) ?? []);
		if (sessions.length === 0) return '';
		return `${task.operonId}:${sessions.map(session => `${session.start}>${session.end}`).join(',')}`;
	}).filter(Boolean).join('|');
}

function renderEmbedTableToolbar(
	root: HTMLElement,
	instance: EmbedTableInstance,
	preset: TablePreset,
	taskCount: number,
	deps: EmbedTableDeps,
	parentSearchUi: TableParentSearchUiState | null,
): HTMLElement {
	const settings = deps.getSettings();
	const tablePresets = getEmbedTablePresets(deps);
	cleanupEmbedTableToolbarLayout(instance);
	const composed = renderTableToolbarComposition({
		root,
		toolbarClassName: 'operon-table-embed-toolbar',
		surfaceTitle: t('table', 'title'),
		activePreset: preset,
		presets: tablePresets,
		favorites: settings.presetFavorites,
		policy: resolveTableToolbarSurfacePolicy('markdown-embed'),
		onSelectPreset: presetId => switchEmbedTablePreset(instance, deps, presetId),
		slots: {
			renderRelatedViews: start => renderEmbedTableRelatedViewsButton(start, instance, preset, deps),
			renderPresetPicker: end => renderEmbedTablePresetPickerButton(end, instance, preset, deps),
			renderGroupSort: end => renderEmbedTableGroupSortPopoverButton(end, instance, preset, deps),
			renderFilter: end => renderEmbedTableFilterPopoverButton(end, instance, preset, deps),
			renderSettings: end => renderEmbedTablePresetSettingsButton(end, preset, deps),
			renderGantt: end => renderEmbedTableGanttToggle(end, instance, preset, deps),
			renderSearch: end => renderEmbedTableToolbarSearch(
				end,
				instance,
				taskCount,
				deps,
				parentSearchUi,
			),
			renderExport: end => renderEmbedTableExportButton(end, instance),
		},
	});
	instance.toolbarLayoutCleanup = composed.disposeLayout;
	return composed.toolbar;
}

function renderEmbedTableGanttToggle(end: HTMLElement, instance: EmbedTableInstance, preset: TablePreset, deps: EmbedTableDeps): void {
	if (Platform.isPhone) return;
	renderTableGanttToolbarToggle({
		container: end,
		enabled: preset.gantt.enabled,
		canChangePreset: deps.onSavePresetPatch !== undefined,
		onToggle: async () => {
			if (!deps.onSavePresetPatch) throw new Error('Operon: embedded Table preset save callback is unavailable.');
			const currentPreset = getCurrentEmbedTablePreset(instance, deps);
			if (currentPreset.id !== preset.id) throw new Error('Operon: active embedded Table preset changed during Gantt view update.');
			await deps.onSavePresetPatch({
				id: currentPreset.id,
				gantt: { ...currentPreset.gantt, enabled: resolveNextTableGanttEnabled(currentPreset.gantt.enabled) },
			});
		},
		onToggleError: error => {
			console.error('Operon: failed to save embedded Gantt view update', error);
			new Notice(t('table', 'presetActionFailed'));
		},
		onInteraction: () => {
			closeEmbedTableTransientUi(instance.el);
			closeEmbedTableActivePicker(instance);
		},
	});
}

function buildEmbedTableGanttPresetSignature(presetId: string, gantt: TablePreset['gantt']): string {
	return `${presetId}:${JSON.stringify(gantt)}`;
}

function syncEmbedTableGanttSessionFromPreset(instance: EmbedTableInstance, preset: TablePreset): void {
	const signature = buildEmbedTableGanttPresetSignature(preset.id, preset.gantt);
	if (signature === instance.appliedGanttPresetSignature) return;
	instance.ganttSession.enabled = preset.gantt.enabled;
	instance.ganttSession.splitPercent = preset.gantt.splitPercent;
	instance.appliedGanttPresetSignature = signature;
}

function renderEmbedTableRelatedViewsButton(
	start: HTMLElement,
	instance: EmbedTableInstance,
	preset: TablePreset,
	deps: EmbedTableDeps,
): void {
	if (!deps.onOpenRelatedView) return;
	renderRelatedViewsLauncher({
		container: start,
		settings: deps.getSettings(),
		source: { type: 'table', preset },
		buttonClass: 'operon-table-toolbar-icon-button',
		closeBeforeOpen: () => closeEmbedTableActivePicker(instance),
		onOpenRelatedView: deps.onOpenRelatedView,
		onCreateRelatedView: deps.onCreateRelatedView,
	});
}

function renderEmbedTableExportButton(end: HTMLElement, instance: EmbedTableInstance): void {
	const button = end.createEl('button', {
		cls: 'operon-table-toolbar-icon-button',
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
		const renderState = instance.currentRenderState;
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

function renderEmbedTableToolbarSearch(
	end: HTMLElement,
	instance: EmbedTableInstance,
	taskCount: number,
	deps: EmbedTableDeps,
	parentSearchUi: TableParentSearchUiState | null,
): void {
	const settings = deps.getSettings();
	const displaySearchQuery = instance.pendingSearchQuery ?? instance.searchQuery;
	const searchWrap = end.createDiv('operon-table-search-wrap');
	syncTableSearchWrapClasses(searchWrap, instance.searchScope, instance.parentSearchSelection, displaySearchQuery);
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
	searchInput.value = displaySearchQuery;
	searchInput.addEventListener('compositionstart', () => {
		instance.isSearchComposing = true;
	});
	searchInput.addEventListener('compositionend', () => {
		instance.isSearchComposing = false;
		instance.pendingSearchFocus = captureTableSearchFocusRange(searchInput);
		handleEmbedTableSearchInput(instance, searchInput, deps, true);
	});
	searchInput.addEventListener('input', () => {
		instance.pendingSearchFocus = captureTableSearchFocusRange(searchInput);
		if (instance.isSearchComposing) return;
		handleEmbedTableSearchInput(instance, searchInput, deps, false);
	});
	searchInput.addEventListener('blur', () => {
		getOwnerWindow(searchInput).setTimeout(() => {
			if (shouldReleaseTableSearchFocusLease(searchInput)) instance.pendingSearchFocus = null;
		}, 0);
	});
	searchInput.addEventListener('keydown', event => {
		if (!parentSearchUi?.dropdownVisible || parentSearchUi.candidates.length === 0) return;
		const visibleCandidateCount = Math.min(parentSearchUi.candidates.length, TABLE_PARENT_SEARCH_MAX_CANDIDATES);
		if (event.key === 'ArrowDown') {
			event.preventDefault();
			updateEmbedTableParentSearchHighlight(instance, Math.min(visibleCandidateCount - 1, instance.parentSearchHighlightedIndex + 1));
			return;
		}
		if (event.key === 'ArrowUp') {
			event.preventDefault();
			updateEmbedTableParentSearchHighlight(instance, Math.max(0, instance.parentSearchHighlightedIndex - 1));
			return;
		}
		if (event.key === 'Enter') {
			event.preventDefault();
			const candidate = parentSearchUi.candidates[Math.min(instance.parentSearchHighlightedIndex, visibleCandidateCount - 1)] ?? parentSearchUi.candidates[0];
			if (candidate) selectEmbedTableParentSearchCandidate(instance, parentSearchUi.mode, candidate, deps);
			return;
		}
		if (event.key === 'Escape') {
			event.preventDefault();
			instance.parentSearchDismissed = true;
			instance.lastQuerySignature = null;
			instance.lastRenderSignature = null;
			renderEmbedTable(instance, deps);
		}
	});
	if (isTableSearchScopeActive(instance.searchScope, instance.parentSearchSelection, displaySearchQuery)) {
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
			clearEmbedTableSearchState(instance, deps);
		});
	}
	renderTableSearchScopePopover({
		searchWrap,
		scope: instance.searchScope,
		settings,
		selectedParent: instance.parentSearchSelection,
		onToggle: key => toggleEmbedTableSearchScopeKey(instance, key, deps),
		onClearParent: () => clearEmbedTableParentSearchState(instance, deps),
		onRefocus: () => focusEmbedTableSearchInput(instance),
	});
	renderTableParentSearchDropdown({
		searchWrap,
		parentSearchUi,
		highlightedIndex: instance.parentSearchHighlightedIndex,
		onSelect: candidate => selectEmbedTableParentSearchCandidate(instance, parentSearchUi?.mode ?? 'pc', candidate, deps),
	});
}

function renderEmbedTablePresetPickerButton(
	controls: HTMLElement,
	instance: EmbedTableInstance,
	preset: TablePreset,
	deps: EmbedTableDeps,
): void {
	const tablePresets = getEmbedTablePresets(deps);
	if (tablePresets.length === 0) return;
	const activeLabel = getTablePresetPickerLabel(preset);
	const button = controls.createEl('button', {
		cls: 'operon-table-toolbar-icon-button operon-table-preset-switcher-button',
		attr: {
			type: 'button',
			'aria-haspopup': 'listbox',
			'aria-expanded': 'false',
		},
	});
	const buttonState = resolveTablePresetPickerButtonState(
		preset,
		deps.getSettings().presetFavorites,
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
		closeEmbedTableActivePicker(instance);
		button.setAttribute('aria-expanded', 'true');
		let closePicker: (() => void) | null = null;
		closePicker = showTablePresetPicker(button, {
			value: preset.id,
			presets: tablePresets,
			onSelect: presetId => {
				void switchEmbedTablePreset(instance, deps, presetId);
			},
			onClose: () => {
				if (button.isConnected) button.setAttribute('aria-expanded', 'false');
				if (closePicker && instance.activePickerClose === closePicker) {
					instance.activePickerClose = null;
				}
				instance.keepActivePickerOnRender = false;
			},
			matchWidth: 280,
		});
		instance.activePickerClose = closePicker;
	});
}

function renderEmbedTablePresetSettingsButton(controls: HTMLElement, preset: TablePreset, deps: EmbedTableDeps): void {
	if (!deps.onOpenPresetSettings) return;
	const editPresetLabel = t('table', 'editPresetNamed', {
		name: getTablePresetPickerLabel(preset),
	});
	const button = controls.createEl('button', {
		cls: 'operon-table-toolbar-icon-button',
		attr: {
			type: 'button',
		},
	});
	setAccessibleLabelWithoutTooltip(button, editPresetLabel);
	setIcon(button, 'settings-2');
	bindOperonHoverTooltip(button, {
		content: editPresetLabel,
		taskColor: null,
		preferredVertical: 'above',
	});
	button.addEventListener('click', event => {
		event.preventDefault();
		event.stopPropagation();
		deps.onOpenPresetSettings?.(preset.id);
	});
}

function renderEmbedTableFilterPopoverButton(
	controls: HTMLElement,
	instance: EmbedTableInstance,
	preset: TablePreset,
	deps: EmbedTableDeps,
): void {
	if (!deps.onSavePresetPatch || !deps.onSaveFilterSet) return;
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
		content: t('table', 'filter'),
		taskColor: null,
		preferredVertical: 'above',
	});
	button.addEventListener('click', event => {
		event.preventDefault();
		event.stopPropagation();
		openEmbedTableFilterPopover(host, button, instance, preset, deps);
	});
}

function renderEmbedTableGroupSortPopoverButton(
	controls: HTMLElement,
	instance: EmbedTableInstance,
	preset: TablePreset,
	deps: EmbedTableDeps,
): void {
	if (!deps.onSavePresetPatch) return;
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
		openEmbedTableGroupSortPopover(button, instance, preset, deps);
	});
}

function openEmbedTableGroupSortPopover(
	button: HTMLButtonElement,
	instance: EmbedTableInstance,
	preset: TablePreset,
	deps: EmbedTableDeps,
): void {
	closeEmbedTableActivePicker(instance);
	button.setAttribute('aria-expanded', 'true');
	const editingPreset = getCurrentEmbedTablePreset(instance, deps);
	const floatingOptions = resolveSurfaceFloatingHostOptions(button);
	let closePopover: (() => void) | null = null;
	closePopover = showTableGroupSortPopover({
		anchor: snapshotFloatingRectAnchor(button),
		...floatingOptions,
		preset: editingPreset.id === preset.id ? editingPreset : preset,
		settings: deps.getSettings(),
		additionalFields: instance.currentRenderState?.additionalFields ?? [],
		onChange: (updatedPreset, scope) => saveEmbedTableGroupSortPresetPatch(instance, deps, updatedPreset, scope),
		onClose: () => {
			button.setAttribute('aria-expanded', 'false');
			if (closePopover && instance.activePickerClose === closePopover) {
				instance.activePickerClose = null;
				instance.keepActivePickerOnRender = false;
				instance.retainActivePickerOnScroll = false;
			}
			const ownerWindow = getOwnerWindow(button);
			ownerWindow.requestAnimationFrame(() => {
				const focusTarget = button.isConnected
					? button
					: instance.el.querySelector<HTMLButtonElement>('button.operon-table-group-sort-button');
				if (focusTarget?.isConnected) focusTarget.focus({ preventScroll: true });
			});
		},
	});
	instance.keepActivePickerOnRender = true;
	instance.retainActivePickerOnScroll = true;
	instance.activePickerClose = closePopover;
}

function openEmbedTableFilterPopover(
	host: HTMLElement,
	button: HTMLButtonElement,
	instance: EmbedTableInstance,
	preset: TablePreset,
	deps: EmbedTableDeps,
): void {
	closeEmbedTableActivePicker(instance);
	const settings = deps.getSettings();
	const currentFilter = resolveTablePresetFilterSet(preset, settings.filterSets);
	const sourceFilterSetId = currentFilter?.id ?? null;
	let closePopover: (() => void) | null = null;
	closePopover = showPresetFilterPopover({
		app: deps.app,
		anchor: button,
		triggerHost: host,
		label: t('table', 'filter'),
		currentFilter,
		newFilterName: createUniquePresetFilterName(t('table', 'newFilterName'), settings.filterSets),
		keyMappings: settings.keyMappings,
		filterModalOptions: {
			getSettings: deps.getSettings,
			getProjectSerialScopeTasks: () => deps.indexer.getAllTasks(),
			getFilePropertyDiscoveryTasks: () => deps.indexer.getAllTasks(),
			getFilePropertySnapshot: tasks => getTableFilePropertyIndex(deps.app).getSnapshot(
				tasks,
				deps.indexer.getGeneration(),
				{ keyMappings: deps.getSettings().keyMappings },
			),
		},
		countTasks: filterSet => filterTasksForCalendar(
			filterSet,
			deps.indexer.getAllTasks(),
			deps.getSettings().priorities,
			deps.getPinnedCache(),
				{
					getRepeatSkipDates: deps.getRepeatSkipDates,
					weekStart: deps.getSettings().calendarWeekStart,
					weekNumbering: localWeekNumbering(deps.getSettings().weeklyNoteFormat),
					projectSerialScopes: deps.getSettings().projectSerialScopes,
					projectSerialScopeTasks: deps.indexer.getAllTasks(),
					dependencyTasks: deps.indexer.getAllTasks(),
					pipelines: deps.getSettings().pipelines,
					filePropertyContext: getTableFilePropertyIndex(deps.app).getSnapshot(
					deps.indexer.getAllTasks(),
					deps.indexer.getGeneration(),
					{ keyMappings: deps.getSettings().keyMappings },
				),
			},
		).length,
		saveTooltip: sourceFilterSetId
			? buildPresetFilterUsageTooltip(settings, sourceFilterSetId, getEmbedTablePresets(deps))
			: undefined,
		classNames: ['operon-table-filter-popover'],
		onCommit: updated => saveEmbedTableFilterPopoverDraft(instance, deps, updated, sourceFilterSetId),
		onCommitError: error => {
			console.error('Operon: failed to save embedded table filter popover draft', error);
			new Notice(t('table', 'presetActionFailed'));
		},
		onClose: close => {
			if (instance.activePickerClose === close) {
				instance.activePickerClose = null;
				instance.keepActivePickerOnRender = false;
			}
		},
		resolveFallbackFocusTarget: () => instance.el.querySelector<HTMLButtonElement>(
			'button.operon-table-filter-popover-button',
		),
	});
	instance.keepActivePickerOnRender = true;
	instance.activePickerClose = closePopover;
}

async function saveEmbedTableFilterPopoverDraft(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	filterSet: FilterSet,
	sourceFilterSetId: string | null,
): Promise<void> {
	if (!deps.onSaveFilterSet) {
		throw new Error('Operon: embedded Table filter save callback is unavailable.');
	}
	await deps.onSaveFilterSet(filterSet);
	if (!sourceFilterSetId) {
		if (!deps.onSavePresetPatch) {
			throw new Error('Operon: embedded Table preset save callback is unavailable.');
		}
		await deps.onSavePresetPatch({
			id: getCurrentEmbedTablePreset(instance, deps).id,
			filterSetId: filterSet.id,
		});
	}
}

function renderEmbedTableShell(
	root: HTMLElement,
	instance: EmbedTableInstance,
	columns: TableColumn[],
	rowHeight: number,
	deps: EmbedTableDeps,
	toolbar: HTMLElement,
): void {
	const shell = root.createDiv('operon-table-shell');
	shell.setAttribute('role', 'grid');
	shell.setAttribute('aria-rowcount', String((instance.currentRenderState?.items.length ?? 0) + 1));
	shell.setAttribute('aria-colcount', String(columns.length));
	if (instance.ganttSession.enabled && !Platform.isPhone) {
		renderEmbedTableGanttSplitShell(root, shell, instance, columns, rowHeight, deps, toolbar);
		return;
	}
	instance.ganttInteraction?.destroy();
	instance.ganttInteraction = null;
	instance.ganttDividerCleanup?.();
	instance.ganttDividerCleanup = null;
	instance.ganttBodyCanvasEl = null;
	instance.ganttTimelineBodyScrollerEl = null;
	instance.ganttTimelineHeaderScrollerEl = null;
	instance.ganttTimelineHeaderEl = null;
	instance.ganttVerticalSpacerEl = null;
	instance.tableVerticalSpacerEl = null;
	let activeCellHighlight: ReturnType<typeof bindTableActiveCellHighlight> | null = null;
	const useProxyVerticalScroll = !Platform.isPhone;
	if (useProxyVerticalScroll) shell.addClass('is-table-proxy-scroll');
	const horizontalScroller = shell.createDiv('operon-table-horizontal-scroll');
	const columnGeometry = instance.currentRenderState?.columnGeometry ?? buildTableColumnGeometry(columns);
	const columnTemplate = columnGeometry.columnTemplate;
	const tableWidthPx = columnGeometry.tableWidthPx;
	const surfaceWidthPx = tableWidthPx + (useProxyVerticalScroll
		? 0
		: instance.currentRenderState?.scrollbarGutterPx ?? 0);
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
		renderInteractiveTableHeaderCell(header, column, index, {
			root: instance.el,
			state: instance.headerInteractionState,
			getRenderState: () => instance.currentRenderState,
			getCurrentPreset: () => getCurrentEmbedTablePreset(instance, deps),
			savePreset: (updatedPreset, scope) => saveEmbedTablePresetFromHeader(instance, deps, updatedPreset, scope),
			applyColumnTemplate: nextColumns => applyEmbedTableColumnTemplate(instance, nextColumns),
			closeActivePicker: () => closeEmbedTableActivePicker(instance),
			getActivePickerClose: () => instance.activePickerClose,
			setActivePickerClose: close => {
				instance.activePickerClose = close;
			},
			...(deps.onOpenPresetSettings
				? { onOpenPresetSettings: deps.onOpenPresetSettings }
				: {}),
		});
	}

	const canvas = bodyScroller.createDiv('operon-table-body-canvas');
	canvas.setAttribute('role', 'rowgroup');
	canvas.style.width = tableWidth;
	canvas.style.minWidth = tableWidth;
	canvas.style.setProperty('--operon-table-group-scroll-left', `${instance.scrollLeft}px`);
	canvas.style.height = `${(instance.currentRenderState?.items.length ?? 0) * rowHeight}px`;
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
		instance.tableVerticalSpacerEl = verticalSpacer;
	}
	instance.horizontalScrollerEl = bodyScroller;
	instance.bodyScrollerEl = verticalScroller;
	instance.bodyCanvasEl = canvas;
	observeEmbedTableBodyResize(instance, deps, root, shell, verticalScroller, toolbar);
	const resolveScrollPerformanceContext = () => {
		const renderState = instance.currentRenderState;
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
		instance.mobileScrollGestureUntil = Date.now() + 900;
	}, { passive: true });
	if (useProxyVerticalScroll && headerScroller) {
		instance.programmaticScrollGuard.set(bodyScroller, { scrollLeft: instance.scrollLeft });
		headerScroller.scrollLeft = bodyScroller.scrollLeft;
		instance.programmaticScrollGuard.set(verticalScroller, { scrollTop: instance.scrollTop });
		syncTableGanttCanvasOffsets(verticalScroller.scrollTop, canvas);
		bindTableGanttPaneWheel(bodyScroller, verticalScroller);
		bindTableProxyVerticalKeyboard(bodyScroller, verticalScroller, rowHeight);
		bodyScroller.addEventListener('scroll', () => {
			const dismissal = resolveTableScrollUiDismissal(
				instance.programmaticScrollGuard.isExpected(bodyScroller),
				instance.retainActivePickerOnScroll,
			);
			activeCellHighlight?.clear();
			headerScroller.scrollLeft = bodyScroller.scrollLeft;
			if (instance.currentRenderState?.groups.length) {
				canvas.style.setProperty('--operon-table-group-scroll-left', `${bodyScroller.scrollLeft}px`);
			}
			closeEmbedTableTransientUi(instance.el, {
				preserveSearchFocus: !dismissal.blurSearch,
				preserveFloatingPanels: !dismissal.closeActivePicker,
			});
			if (dismissal.closeActivePicker) closeEmbedTableActivePicker(instance);
			instance.scrollLeft = bodyScroller.scrollLeft;
		});
		verticalScroller.addEventListener('scroll', () => {
			const dismissal = resolveTableScrollUiDismissal(
				instance.programmaticScrollGuard.isExpected(verticalScroller),
				instance.retainActivePickerOnScroll,
			);
			const perfStartedAt = instance.scrollPerformance.beginVerticalScroll(resolveScrollPerformanceContext);
			try {
				activeCellHighlight?.clear();
				closeEmbedTableTransientUi(instance.el, {
					preserveSearchFocus: !dismissal.blurSearch,
					preserveFloatingPanels: !dismissal.closeActivePicker,
				});
				if (dismissal.closeActivePicker) closeEmbedTableActivePicker(instance);
				instance.scrollTop = verticalScroller.scrollTop;
				syncTableGanttCanvasOffsets(instance.scrollTop, canvas);
				scheduleEmbedTableVisibleRowsRender(instance, deps, 'vertical-scroll');
			} finally {
				instance.scrollPerformance.endVerticalScroll(perfStartedAt);
			}
		});
		return;
	}
	bodyScroller.addEventListener('scroll', () => {
		const verticalScrollChanged = bodyScroller.scrollTop !== instance.scrollTop;
		const dismissal = resolveTableScrollUiDismissal(
			instance.programmaticScrollGuard.isExpected(bodyScroller),
			instance.retainActivePickerOnScroll,
		);
		const perfStartedAt = verticalScrollChanged
			? instance.scrollPerformance.beginVerticalScroll(resolveScrollPerformanceContext)
			: null;
		try {
			activeCellHighlight?.clear();
			closeEmbedTableTransientUi(instance.el, {
				preserveSearchFocus: !dismissal.blurSearch,
				preserveFloatingPanels: !dismissal.closeActivePicker,
			});
			if (dismissal.closeActivePicker) closeEmbedTableActivePicker(instance);
			if (instance.currentRenderState?.groups.length) {
				canvas.style.setProperty('--operon-table-group-scroll-left', `${bodyScroller.scrollLeft}px`);
			}
			instance.scrollTop = bodyScroller.scrollTop;
			instance.scrollLeft = bodyScroller.scrollLeft;
			scheduleEmbedTableVisibleRowsRender(
				instance,
				deps,
				verticalScrollChanged ? 'vertical-scroll' : 'required',
			);
		} finally {
			if (verticalScrollChanged) instance.scrollPerformance.endVerticalScroll(perfStartedAt);
		}
	});
}

function renderEmbedTableGanttSplitShell(
	root: HTMLElement,
	shell: HTMLElement,
	instance: EmbedTableInstance,
	columns: TableColumn[],
	rowHeight: number,
	deps: EmbedTableDeps,
	toolbar: HTMLElement,
): void {
	instance.ganttInteraction?.destroy();
	instance.ganttInteraction = null;
	instance.ganttDividerCleanup?.();
	instance.ganttDividerCleanup = null;
	instance.tableVerticalSpacerEl = null;
	instance.ganttRenderIntent = null;
	instance.ganttRenderInvalidated = false;
	shell.addClass('is-gantt-split');
	const itemCount = instance.currentRenderState?.items.length ?? 0;
	const totalHeight = itemCount * rowHeight;
	const columnGeometry = instance.currentRenderState?.columnGeometry ?? buildTableColumnGeometry(columns);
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
	for (const [index, column] of columns.entries()) {
		renderInteractiveTableHeaderCell(header, column, index, {
			root: instance.el,
			state: instance.headerInteractionState,
			getRenderState: () => instance.currentRenderState,
			getCurrentPreset: () => getCurrentEmbedTablePreset(instance, deps),
			savePreset: (updatedPreset, scope) => saveEmbedTablePresetFromHeader(instance, deps, updatedPreset, scope),
			applyColumnTemplate: nextColumns => applyEmbedTableColumnTemplate(instance, nextColumns),
			closeActivePicker: () => closeEmbedTableActivePicker(instance),
			getActivePickerClose: () => instance.activePickerClose,
			setActivePickerClose: close => {
				instance.activePickerClose = close;
			},
			...(deps.onOpenPresetSettings ? { onOpenPresetSettings: deps.onOpenPresetSettings } : {}),
		});
	}

	const tableBodyScroller = tablePane.createDiv('operon-table-gantt-pane-body operon-table-gantt-table-body');
	tableBodyScroller.tabIndex = 0;
	const canvas = tableBodyScroller.createDiv('operon-table-body-canvas');
	canvas.setAttribute('role', 'rowgroup');
	canvas.style.width = tableWidth;
	canvas.style.minWidth = tableWidth;
	canvas.style.height = `${totalHeight}px`;
	canvas.style.setProperty('--operon-table-group-scroll-left', `${instance.scrollLeft}px`);
	const activeCellHighlight = bindTableActiveCellHighlight(canvas);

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

	instance.horizontalScrollerEl = tableBodyScroller;
	instance.bodyScrollerEl = verticalScroller;
	instance.bodyCanvasEl = canvas;
	instance.ganttBodyCanvasEl = timelineCanvas;
	instance.ganttTimelineBodyScrollerEl = timelineBodyScroller;
	instance.ganttTimelineHeaderScrollerEl = timelineHeaderScroller;
	instance.ganttTimelineHeaderEl = timelineHeader;
	instance.ganttVerticalSpacerEl = verticalSpacer;
	const ganttWriteback = deps.updateGanttTaskFields ?? deps.updateTaskFields;
	if (canWriteEmbedTable(deps) && ganttWriteback) {
		instance.ganttInteraction = new TableGanttInteractionController({
			canvasEl: timelineCanvas,
			scrollerEl: timelineBodyScroller,
			verticalScrollerEl: verticalScroller,
			onCommit: async (task, payload, context) => (
				await ganttWriteback(task.operonId, payload, context) ?? false
			),
			...(deps.validateGanttDependency ? { onValidateDependency: deps.validateGanttDependency } : {}),
			...(deps.createGanttDependency ? { onCreateDependency: deps.createGanttDependency } : {}),
			...(deps.createGanttLinkedTask ? {
				onActivateDependencyPort: (task, side) => deps.createGanttLinkedTask?.(task.operonId, side),
			} : {}),
			onActivateDateMarker: (task, key, anchor) => {
				openEmbedTableGanttDateMarkerPicker(
					instance,
					deps,
					anchor,
					task,
					key,
					deps.getSettings(),
					async (operonId, payload) => await ganttWriteback(operonId, payload) === true,
				);
			},
			onActivateBar: (task, anchor, activation) => activateEmbedTableGanttBar(deps, task, anchor, activation),
			onRequestRender: () => {
				instance.ganttRenderInvalidated = true;
				scheduleEmbedTableVisibleRowsRender(instance, deps);
			},
			onWriteFailure: () => new Notice(t('notifications', 'taskSaveFailed')),
		});
	} else if (!canActivateEmbedTableGanttBar(deps)) {
		timelinePane.setAttribute('aria-hidden', 'true');
	}

	instance.programmaticScrollGuard.set(tableBodyScroller, { scrollLeft: instance.scrollLeft });
	tableHeaderScroller.scrollLeft = tableBodyScroller.scrollLeft;
	instance.programmaticScrollGuard.set(timelineBodyScroller, { scrollLeft: instance.ganttSession.timelineScrollLeft });
	timelineHeaderScroller.scrollLeft = timelineBodyScroller.scrollLeft;
	instance.programmaticScrollGuard.set(verticalScroller, { scrollTop: instance.scrollTop });
	syncTableGanttCanvasOffsets(verticalScroller.scrollTop, canvas, timelineCanvas);
	const ganttPreset = instance.currentRenderState?.preset ?? resolveEmbedTablePreset(deps, instance.presetId);
	if (ganttPreset) {
		renderTableGanttViewportControls({
			hostEl: timelinePane,
			gantt: ganttPreset.gantt,
			canChangePreset: deps.onSavePresetPatch !== undefined,
			onGoToToday: () => {
				const layout = instance.ganttTimelineLayout;
				if (!layout) return;
				timelineBodyScroller.scrollTo({
					left: resolveTableGanttTodayScrollLeft(layout),
					behavior: 'smooth',
				});
			},
			onCommitGantt: async gantt => {
				if (!deps.onSavePresetPatch) throw new Error('Operon: embedded Table preset save callback is unavailable.');
				const currentPreset = getCurrentEmbedTablePreset(instance, deps);
				if (currentPreset.id !== ganttPreset.id) throw new Error('Operon: active embedded Table preset changed during Gantt quick control update.');
				const layout = instance.ganttTimelineLayout;
				if (layout) {
					const anchor = resolveTableGanttViewportCenterAnchor(
						layout,
						timelineBodyScroller.scrollLeft,
					);
					instance.ganttSession.timelineCenterAnchorDate = anchor.date;
					instance.ganttSession.timelineCenterAnchorDayOffsetRatio = anchor.dayOffsetRatio;
				}
				await deps.onSavePresetPatch({ id: currentPreset.id, gantt });
			},
			onCommitError: error => {
				instance.ganttSession.timelineCenterAnchorDate = null;
				console.error('Operon: failed to save embedded Gantt quick control update', error);
				new Notice(t('table', 'presetActionFailed'));
			},
			onInteraction: () => {
				closeEmbedTableTransientUi(instance.el);
				closeEmbedTableActivePicker(instance);
			},
		});
	}

	instance.ganttDividerCleanup = bindTableGanttDivider({
		divider,
		track,
		getPercent: () => instance.ganttSession.splitPercent,
		onChange: percent => {
			instance.ganttSession.splitPercent = percent;
			instance.lastRenderedRangeKey = null;
			scheduleEmbedTableVisibleRowsRender(instance, deps);
		},
		onCommit: percent => {
			if (!ganttPreset) return;
			const gantt = { ...ganttPreset.gantt, splitPercent: percent };
			instance.appliedGanttPresetSignature = buildEmbedTableGanttPresetSignature(ganttPreset.id, gantt);
			saveEmbedTablePresetPatch(deps, { id: ganttPreset.id, gantt }, 'Operon: failed to save embedded Gantt split position');
		},
		onInteraction: () => {
			closeEmbedTableTransientUi(instance.el);
			closeEmbedTableActivePicker(instance);
		},
	});
	bindTableGanttPaneWheel(tableBodyScroller, verticalScroller);
	bindTableGanttPaneWheel(timelineBodyScroller, verticalScroller);
	bindTableGanttLinkedRowHover(canvas, timelineCanvas, rowHeight);

	tableBodyScroller.addEventListener('scroll', () => {
		const dismissal = resolveTableScrollUiDismissal(
			instance.programmaticScrollGuard.isExpected(tableBodyScroller),
			instance.retainActivePickerOnScroll,
		);
		activeCellHighlight.clear();
		tableHeaderScroller.scrollLeft = tableBodyScroller.scrollLeft;
		if (instance.currentRenderState?.groups.length) {
			canvas.style.setProperty('--operon-table-group-scroll-left', `${tableBodyScroller.scrollLeft}px`);
		}
		closeEmbedTableTransientUi(instance.el, {
			preserveSearchFocus: !dismissal.blurSearch,
			preserveFloatingPanels: !dismissal.closeActivePicker,
		});
		if (dismissal.closeActivePicker) closeEmbedTableActivePicker(instance);
		instance.scrollLeft = tableBodyScroller.scrollLeft;
	});
	timelineBodyScroller.addEventListener('scroll', () => {
		const programmaticScroll = instance.programmaticScrollGuard.isExpected(timelineBodyScroller);
		const dismissal = resolveTableScrollUiDismissal(
			programmaticScroll,
			instance.retainActivePickerOnScroll,
		);
		timelineHeaderScroller.scrollLeft = timelineBodyScroller.scrollLeft;
		instance.ganttSession.timelineScrollLeft = timelineBodyScroller.scrollLeft;
		if (!programmaticScroll && instance.ganttTimelineLayout && timelineBodyScroller.clientWidth > 0) {
			const anchor = resolveTableGanttViewportStartAnchor(
				instance.ganttTimelineLayout,
				timelineBodyScroller.scrollLeft,
			);
			instance.ganttSession.timelineAnchorDate = anchor.date;
			instance.ganttSession.timelineAnchorDayOffsetRatio = anchor.dayOffsetRatio;
			const viewportAnchor = resolveTableGanttViewportCenterAnchor(
				instance.ganttTimelineLayout,
				timelineBodyScroller.scrollLeft,
			);
			instance.ganttSession.timelineViewportAnchorDate = viewportAnchor.date;
			instance.ganttSession.timelineViewportAnchorDayOffsetRatio = viewportAnchor.dayOffsetRatio;
			instance.ganttSession.timelineViewportWidth = timelineBodyScroller.clientWidth;
			instance.ganttSession.timelineViewportRestorePending = false;
		}
		closeEmbedTableTransientUi(instance.el, {
			preserveSearchFocus: !dismissal.blurSearch,
			preserveFloatingPanels: !dismissal.closeActivePicker,
		});
		if (dismissal.closeActivePicker) closeEmbedTableActivePicker(instance);
		scheduleEmbedTableVisibleRowsRender(instance, deps);
	});
	const resolveScrollPerformanceContext = () => {
		const renderState = instance.currentRenderState;
		return {
			ganttEnabled: instance.ganttSession.enabled,
			taskTreeEnabled: renderState?.columns.some(column => column.key === TABLE_TASK_TREE_COLUMN_KEY) ?? false,
			itemCount: renderState?.items.length ?? 0,
			columnCount: renderState?.columns.length ?? 0,
			rowHeight: renderState?.rowHeight ?? 0,
		};
	};
	verticalScroller.addEventListener('scroll', () => {
		const dismissal = resolveTableScrollUiDismissal(
			instance.programmaticScrollGuard.isExpected(verticalScroller),
			instance.retainActivePickerOnScroll,
		);
		const perfStartedAt = instance.scrollPerformance.beginVerticalScroll(resolveScrollPerformanceContext);
		try {
			activeCellHighlight.clear();
			closeEmbedTableTransientUi(instance.el, {
				preserveSearchFocus: !dismissal.blurSearch,
				preserveFloatingPanels: !dismissal.closeActivePicker,
			});
			if (dismissal.closeActivePicker) closeEmbedTableActivePicker(instance);
			instance.scrollTop = verticalScroller.scrollTop;
			syncTableGanttCanvasOffsets(instance.scrollTop, canvas, timelineCanvas);
			scheduleEmbedTableVisibleRowsRender(instance, deps, 'vertical-scroll');
		} finally {
			instance.scrollPerformance.endVerticalScroll(perfStartedAt);
		}
	});
	observeEmbedTableBodyResize(instance, deps, root, shell, verticalScroller, toolbar);
}

function getCurrentEmbedTablePreset(instance: EmbedTableInstance, deps: EmbedTableDeps): TablePreset {
	const storedPreset = resolveEmbedTablePreset(deps, instance.presetId)
		?? null;
	const renderedPreset = instance.currentRenderState?.preset.id === instance.presetId
		? instance.currentRenderState.preset
		: null;
	return resolveTableEditingPreset(storedPreset, renderedPreset);
}

function syncEmbedTableSearchStateFromPreset(
	instance: EmbedTableInstance,
	preset: TablePreset,
	options: { force?: boolean } = {},
): void {
	const signature = buildEmbedTablePresetSearchSignature(preset.id, preset.search);
	if (!options.force) {
		if (signature === instance.appliedPresetSearchSignature) {
			if (instance.pendingPresetSearchSignature === signature) {
				instance.pendingPresetSearchSignature = null;
			}
			return;
		}
		if (instance.pendingPresetSearchSignature && signature !== instance.pendingPresetSearchSignature) return;
	}
	const search = cloneTablePresetSearchState(preset.search);
	instance.searchScope = cloneTableSearchBoxScopeState(search.scope);
	instance.parentSearchSelection = search.parent
		? {
			mode: search.parent.mode,
			parentId: search.parent.parentId,
			parentName: search.parent.parentName ?? search.parent.parentId,
		}
		: null;
	instance.parentSearchHighlightedIndex = 0;
	instance.parentSearchDismissed = false;
	instance.appliedPresetSearchSignature = signature;
	if (instance.pendingPresetSearchSignature === signature) {
		instance.pendingPresetSearchSignature = null;
	}
	resetEmbedTableSearchPerformanceState(instance);
}

function buildEmbedTableCurrentPresetSearchState(instance: EmbedTableInstance): TablePresetSearchState {
	return {
		scope: cloneTableSearchBoxScopeState(instance.searchScope),
		parent: instance.parentSearchSelection && instance.parentSearchSelection.mode === instance.searchScope.projectMode
			? { ...instance.parentSearchSelection }
			: null,
	};
}

function saveEmbedTableCurrentPresetSearchState(instance: EmbedTableInstance, deps: EmbedTableDeps): void {
	const currentPreset = resolveEmbedTablePreset(deps, instance.presetId);
	if (!currentPreset) return;
	const search = buildEmbedTableCurrentPresetSearchState(instance);
	const signature = buildEmbedTablePresetSearchSignature(currentPreset.id, search);
	instance.appliedPresetSearchSignature = signature;
	instance.pendingPresetSearchSignature = signature;
	if (instance.currentRenderState?.preset.id === currentPreset.id) {
		instance.currentRenderState = {
			...instance.currentRenderState,
			preset: {
				...cloneTablePreset(instance.currentRenderState.preset),
				search,
			},
		};
	}
	if (!deps.onSavePresetPatch) return;
	deps.onSavePresetPatch({
		id: currentPreset.id,
		search,
	}).then(() => {
		if (instance.pendingPresetSearchSignature === signature) {
			instance.pendingPresetSearchSignature = null;
		}
	}).catch(error => {
		console.error('Operon: failed to save embedded table preset search scope', error);
		recoverEmbedTablePresetSearchStateAfterFailedSave(instance, deps, signature);
		new Notice(t('table', 'presetActionFailed'));
	});
}

function buildEmbedTablePresetSearchSignature(presetId: string, search: TablePresetSearchState): string {
	return `${presetId}:${JSON.stringify(search)}`;
}

function recoverEmbedTablePresetSearchStateAfterFailedSave(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	signature: string,
): void {
	const recovery = resolveTablePresetSearchSaveFailureRecovery(instance.pendingPresetSearchSignature, signature);
	instance.pendingPresetSearchSignature = recovery.pendingPresetSearchSignature;
	if (!recovery.shouldRecover) return;
	const currentPreset = resolveEmbedTablePreset(deps, instance.presetId);
	if (!currentPreset) return;
	syncEmbedTableSearchStateFromPreset(instance, currentPreset, { force: true });
	if (instance.el.isConnected) {
		renderEmbedTable(instance, deps);
	}
}

async function switchEmbedTablePreset(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	nextPresetId: string,
): Promise<void> {
	if (nextPresetId === instance.presetId) return;
	const nextPreset = resolveEmbedTablePreset(deps, nextPresetId);
	if (!nextPreset) {
		new Notice(t('table', 'presetActionFailed'));
		return;
	}

	closeEmbedTableActivePicker(instance);
	const updated = await updateEmbedTableSourcePresetId(instance, deps, nextPresetId);
	if (!updated || !instance.el.isConnected) return;
	applyEmbedTablePresetSwitch(instance, nextPreset);
	renderEmbedTable(instance, deps);
}

async function updateEmbedTableSourcePresetId(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	nextPresetId: string,
): Promise<boolean> {
	const sourceContext = resolveCurrentEmbedTableSourceContext(instance);
	if (!sourceContext) {
		new Notice(t('table', 'presetActionFailed'));
		return false;
	}

	const file = deps.app.vault.getAbstractFileByPath(sourceContext.sourcePath);
	if (!(file instanceof TFile)) {
		new Notice(t('table', 'presetActionFailed'));
		return false;
	}

	try {
		await deps.app.vault.process(file, content => {
			const updatedContent = updateTableEmbedPresetIdInMarkdown(content, sourceContext, instance.presetId, nextPresetId);
			if (!updatedContent || updatedContent === content) {
				throw new TableEmbedPresetSourceUpdateSkippedError();
			}
			return updatedContent;
		});
		return true;
	} catch (error) {
		if (error instanceof TableEmbedPresetSourceUpdateSkippedError) {
			new Notice(t('table', 'presetActionFailed'));
			return false;
		}
		console.error('Operon: failed to update embedded table preset reference', error);
		new Notice(t('table', 'presetActionFailed'));
		return false;
	}
}

function resolveCurrentEmbedTableSourceContext(instance: EmbedTableInstance): TableEmbedSourceContext | null {
	const sourceContext = instance.sourceContextResolver?.() ?? null;
	instance.sourceContext = sourceContext;
	return sourceContext;
}

function applyEmbedTablePresetSwitch(instance: EmbedTableInstance, nextPreset: TablePreset): void {
	cancelTableNativePropertyRequest(instance);
	instance.presetId = nextPreset.id;
	instance.searchQuery = '';
	instance.pendingSearchQuery = null;
	instance.pendingSearchFocus = null;
	instance.parentSearchSelection = null;
	instance.parentSearchHighlightedIndex = 0;
	instance.parentSearchDismissed = false;
	instance.appliedPresetSearchSignature = null;
	instance.pendingPresetSearchSignature = null;
	instance.scrollTop = 0;
	instance.scrollLeft = 0;
	instance.lastRenderedRangeKey = null;
	resetEmbedTableSearchPerformanceState(instance);
	resetEmbedTableRenderState(instance);
	syncEmbedTableSearchStateFromPreset(instance, nextPreset, { force: true });
}

function buildEmbedTableHeaderPresetPatch(updatedPreset: TablePreset, scope: TableHeaderPresetPatchScope): TablePresetPatch {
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

function saveEmbedTablePresetPatch(deps: EmbedTableDeps, patch: TablePresetPatch, context: string): void {
	if (!deps.onSavePresetPatch) return;
	deps.onSavePresetPatch(patch).catch(error => {
		console.error(context, error);
		new Notice(t('table', 'presetActionFailed'));
	});
}

function toggleEmbedTableTaskTree(instance: EmbedTableInstance, deps: EmbedTableDeps, expansionKey: string): void {
	const currentPreset = instance.currentRenderState?.preset ?? resolveEmbedTablePreset(deps, instance.presetId);
	if (!currentPreset) return;
	const expanded = new Set(currentPreset.expandedTaskTreeIds);
	if (expanded.has(expansionKey)) expanded.delete(expansionKey);
	else expanded.add(expansionKey);
	const expandedTaskTreeIds = Array.from(expanded).sort();
	const nextPreset: TablePreset = { ...currentPreset, expandedTaskTreeIds };
	if (instance.currentRenderState) {
		const hasSummaryRow = hasVisibleTableSummaryRule(nextPreset.summaries, instance.currentRenderState.taskColumns);
		instance.currentRenderState = {
			...instance.currentRenderState,
			preset: nextPreset,
			items: projectTableTaskTree(
				buildTableRenderItems(
					instance.currentRenderState.rows,
					instance.currentRenderState.groups,
					nextPreset.collapsedGroupKeys,
					hasSummaryRow,
					instance.currentRenderState.valueResolver.taskLookup,
				),
				instance.currentRenderState.allTasks,
				expandedTaskTreeIds,
				siblings => sortTableTaskTreeSiblings(
					siblings,
					nextPreset.sortRules,
					instance.currentRenderState!.valueResolver,
					instance.currentRenderState!.settings.priorities,
					instance.currentRenderState!.settings,
				),
				instance.currentRenderState.taskOrdinals,
				resolveTableTaskTreeProjectionOptions(nextPreset, instance.currentRenderState.scopeFilteredTaskIds),
			),
		};
	}
	instance.el.querySelector<HTMLElement>('.operon-table-shell')?.setAttribute(
		'aria-rowcount',
		String((instance.currentRenderState?.items.length ?? 0) + 1),
	);
	instance.lastRenderedRangeKey = null;
	renderEmbedTableVisibleRows(instance, deps, true);
	saveEmbedTablePresetPatch(deps, { id: nextPreset.id, expandedTaskTreeIds }, 'Operon: failed to save embedded table task tree state');
}

function saveEmbedTableGroupSortPresetPatch(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	updatedPreset: TablePreset,
	scope: TableGroupSortPresetPatchScope,
): void {
	const currentPreset = instance.currentRenderState?.preset ?? resolveEmbedTablePreset(deps, instance.presetId);
	const groupingChanged = scope === 'grouping'
		&& !!currentPreset
		&& ((updatedPreset.groupBy ?? null) !== (currentPreset.groupBy ?? null)
			|| (updatedPreset.subgroupBy ?? null) !== (currentPreset.subgroupBy ?? null));
	if (scope === 'grouping' && updatedPreset.id === instance.presetId) instance.lastRenderedRangeKey = null;
	saveEmbedTablePresetPatch(
		deps,
		buildTableGroupSortPresetPatch(updatedPreset, scope, { clearCollapsedGroupKeys: groupingChanged }),
		'Operon: failed to save embedded table group sort preset patch',
	);
}

function saveEmbedTablePresetFromHeader(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	updatedPreset: TablePreset,
	scope: TableHeaderPresetPatchScope,
): void {
	if (updatedPreset.id === instance.presetId) {
		instance.lastRenderedRangeKey = null;
		instance.lastQuerySignature = null;
		instance.lastRenderSignature = null;
	}
	saveEmbedTablePresetPatch(
		deps,
		buildEmbedTableHeaderPresetPatch(updatedPreset, scope),
		'Operon: failed to save embedded table preset patch',
	);
	if (updatedPreset.id === instance.presetId && instance.el.isConnected) {
		renderEmbedTable(instance, deps);
	}
}

function applyEmbedTableColumnTemplate(instance: EmbedTableInstance, columns: readonly TableColumn[]): void {
	const columnGeometry = applyInteractiveTableColumnTemplate(instance.el, instance.currentRenderState, columns);
	if (instance.currentRenderState) {
		instance.currentRenderState = {
			...instance.currentRenderState,
			tableWidthPx: columnGeometry.tableWidthPx,
			columnGeometry,
		};
	}
	instance.lastRenderedRangeKey = null;
}

function renderEmbedTableGanttTimeline(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	renderState: EmbeddedTableRenderState,
	range: ReturnType<typeof resolveTableVirtualRange>,
	force = false,
): void {
	const headerEl = instance.ganttTimelineHeaderEl;
	const headerScroller = instance.ganttTimelineHeaderScrollerEl;
	const bodyScroller = instance.ganttTimelineBodyScrollerEl;
	const canvasEl = instance.ganttBodyCanvasEl;
	if (!headerEl || !headerScroller || !bodyScroller || !canvasEl) return;
	const measuredViewportWidth = bodyScroller.clientWidth;
	const viewportWidth = resolveTableGanttViewportRenderWidth(
		measuredViewportWidth,
		instance.ganttSession.timelineInitialized,
	);
	if (viewportWidth === null) {
		instance.ganttSession.timelineViewportRestorePending = true;
		return;
	}
	if (measuredViewportWidth <= 0) instance.ganttSession.timelineViewportRestorePending = true;
	const perfStartedAt = instance.scrollPerformance.beginTiming();
	const signature = JSON.stringify({
		viewportWidth,
		gantt: renderState.preset.gantt,
		calendarWeekStart: renderState.settings.calendarWeekStart,
	});
	let restoredScrollLeft: number | null = null;
	if (
		!instance.ganttTimelineLayout
		|| instance.ganttTimelineItems !== renderState.items
		|| instance.ganttTimelineSignature !== signature
		|| instance.ganttSession.timelineViewportRestorePending
	) {
		const centerAnchorDate = instance.ganttSession.timelineCenterAnchorDate
			?? instance.ganttSession.timelineViewportAnchorDate;
		const centerAnchorDayOffsetRatio = instance.ganttSession.timelineCenterAnchorDate
			? instance.ganttSession.timelineCenterAnchorDayOffsetRatio
			: instance.ganttSession.timelineViewportAnchorDayOffsetRatio;
		const layout = buildTableGanttTimelineLayout({
			items: renderState.items,
			gantt: renderState.preset.gantt,
			calendarWeekStart: renderState.settings.calendarWeekStart,
			viewportWidth,
			anchorDate: centerAnchorDate ?? instance.ganttSession.timelineAnchorDate,
			modelCache: instance.ganttTaskModelCache,
			performanceTraceId: renderState.performanceTraceId,
			performanceRecorder: instance.scrollPerformance,
		});
		const scrollLeft = centerAnchorDate
			? resolveTableGanttCenterAnchoredScrollLeft(layout, {
				date: centerAnchorDate,
				dayOffsetRatio: centerAnchorDayOffsetRatio,
			})
			: instance.ganttSession.timelineInitialized && instance.ganttSession.timelineAnchorDate
			? resolveTableGanttStartAnchoredScrollLeft(layout, {
				date: instance.ganttSession.timelineAnchorDate,
				dayOffsetRatio: instance.ganttSession.timelineAnchorDayOffsetRatio,
			})
			: resolveTableGanttInitialScrollLeft(
				layout,
				renderState.settings.tableGanttFocusTodayOnOpen,
			);
		instance.ganttTimelineLayout = layout;
		instance.ganttTimelineItems = renderState.items;
		instance.ganttTimelineSignature = signature;
		instance.ganttSession.timelineInitialized = true;
		instance.ganttSession.timelineCenterAnchorDate = null;
		restoredScrollLeft = scrollLeft;
	}

	const layout = instance.ganttTimelineLayout;
	if (!layout) return;
	const ganttWriteback = deps.updateGanttTaskFields ?? deps.updateTaskFields;
	const renderOptions: TableGanttRenderOptions = {
		headerEl,
		canvasEl,
		items: renderState.items,
		verticalRange: range,
		rowHeight: renderState.rowHeight,
		layout,
		scrollLeft: restoredScrollLeft ?? bodyScroller.scrollLeft,
		locale: getAppLocale(deps.app) ?? 'en',
		gantt: renderState.preset.gantt,
		settings: renderState.settings,
		workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
		onActivateBar: (task, anchor, activation) => activateEmbedTableGanttBar(deps, task, anchor, activation),
		onNavigateToDate: date => {
			bodyScroller.scrollTo({
				left: resolveTableGanttAnchoredScrollLeft(layout, date),
				behavior: 'smooth',
			});
		},
		performanceRecorder: instance.scrollPerformance,
		...(instance.ganttInteraction ? { interaction: instance.ganttInteraction } : {}),
		...(canWriteEmbedTable(deps) && ganttWriteback ? {
			onOpenDateMarkerPicker: (anchor: HTMLElement, task: IndexedTask, key: GanttDateMarkerKey) => {
				openEmbedTableGanttDateMarkerPicker(
					instance,
					deps,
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
	const forceRows = force || instance.ganttRenderInvalidated;
	if (shouldRenderTableGanttTimeline(instance.ganttRenderIntent, nextRenderIntent, forceRows)) {
		instance.scrollPerformance.recordCounter('ganttTimelineRenders');
		renderTableGanttTimeline(renderOptions, nextRenderIntent, forceRows);
		instance.ganttRenderIntent = nextRenderIntent;
		instance.ganttRenderInvalidated = false;
		instance.scrollPerformance.endTiming('ganttTotal', perfStartedAt);
	}
	syncTableGanttNavigationRows(renderOptions);
	syncTableGanttContextHeaderLabels(renderOptions);
	if (restoredScrollLeft !== null) {
		instance.programmaticScrollGuard.set(bodyScroller, { scrollLeft: restoredScrollLeft });
		headerScroller.scrollLeft = bodyScroller.scrollLeft;
		instance.ganttSession.timelineScrollLeft = bodyScroller.scrollLeft;
		const anchor = resolveTableGanttViewportStartAnchor(layout, bodyScroller.scrollLeft);
		instance.ganttSession.timelineAnchorDate = anchor.date;
		instance.ganttSession.timelineAnchorDayOffsetRatio = anchor.dayOffsetRatio;
	}
	if (measuredViewportWidth > 0) {
		const viewportAnchor = resolveTableGanttViewportCenterAnchor(layout, bodyScroller.scrollLeft);
		instance.ganttSession.timelineViewportAnchorDate = viewportAnchor.date;
		instance.ganttSession.timelineViewportAnchorDayOffsetRatio = viewportAnchor.dayOffsetRatio;
		instance.ganttSession.timelineViewportWidth = measuredViewportWidth;
		instance.ganttSession.timelineViewportRestorePending = false;
	}
	syncTableGanttCanvasOffset(canvasEl, range.scrollTop);
}

function canActivateEmbedTableGanttBar(deps: EmbedTableDeps): boolean {
	const settings = deps.getSettings();
	return canActivateEmbedTableGanttBarAction(deps, settings.tableGanttBarClickAction)
		|| canActivateEmbedTableGanttBarAction(deps, settings.tableGanttBarRightClickAction);
}

function canActivateEmbedTableGanttBarAction(
	deps: EmbedTableDeps,
	action: OperonSettings['tableGanttBarClickAction'],
): boolean {
	return action === 'openTaskEditor'
		|| action === 'goToSource'
		|| (action === 'contextMenu' && canWriteEmbedTable(deps) && deps.onContextualAction !== undefined);
}

function activateEmbedTableGanttBar(
	deps: EmbedTableDeps,
	task: IndexedTask,
	anchor: HTMLElement,
	activation: 'primary' | 'secondary',
): void {
	const settings = deps.getSettings();
	const action = activation === 'secondary'
		? settings.tableGanttBarRightClickAction
		: settings.tableGanttBarClickAction;
	if (action === 'openTaskEditor') deps.openTaskEditor(task.operonId);
	else if (action === 'goToSource') deps.openTaskSource(task.operonId);
	else if (action === 'contextMenu' && canWriteEmbedTable(deps) && deps.onContextualAction) {
		showTableTaskContextualMenu(anchor, {
			task,
			settings,
			onContextualAction: deps.onContextualAction,
			isPinned: deps.isTaskPinned,
			isTracking: deps.isTaskTracking,
			hasSubtasks: deps.hasSubtasks,
		});
	}
}

function openEmbedTableGanttDateMarkerPicker(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	anchor: HTMLElement,
	task: IndexedTask,
	key: GanttDateMarkerKey,
	settings: OperonSettings,
	writeback: (operonId: string, payload: Record<string, string>) => void | Promise<boolean>,
): void {
	if (!canWriteEmbedTable(deps) || instance.pendingCellKey !== null || instance.ganttInteraction?.isPending(task.operonId)) return;
	closeEmbedTableActivePicker(instance);
	const allTasks = deps.indexer.getAllTasks();
	const closePicker = openTaskFieldPicker({
		app: deps.app,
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
				console.error('Operon: failed to update embedded Gantt date marker', {
					operonId: task.operonId,
					key,
					error: error instanceof Error ? error.message : String(error),
				});
				new Notice(t('notifications', 'taskSaveFailed'));
			});
		},
		onClose: () => {
			if (instance.activePickerClose === closePicker) {
				instance.activePickerClose = null;
				instance.keepActivePickerOnRender = false;
			}
		},
	});
	if (!closePicker) return;
	instance.keepActivePickerOnRender = true;
	instance.activePickerClose = closePicker;
}

function renderEmbedTableVisibleRows(instance: EmbedTableInstance, deps: EmbedTableDeps, force = false): void {
	if (force) withTableRowHover(instance.el, () => {
		withRetainedAssigneeImages(deps.app, instance.el, () => renderEmbedTableVisibleRowsContents(instance, deps, force));
	});
	else renderEmbedTableVisibleRowsContents(instance, deps, force);
}

function renderEmbedTableVisibleRowsContents(instance: EmbedTableInstance, deps: EmbedTableDeps, force: boolean): void {
	const renderState = instance.currentRenderState;
	const scroller = instance.bodyScrollerEl;
	const canvas = instance.bodyCanvasEl;
	if (!renderState || !scroller || !canvas) return;

	const items = renderState.items;
	const viewportHeight = scroller.clientHeight || TABLE_DEFAULT_BODY_HEIGHT;
	const rowHeight = renderState.rowHeight;
	const previousRange = !force
		&& instance.lastRenderedRangeKey !== null
		&& instance.retainedVirtualRangeIdentity === renderState
		? instance.retainedVirtualRange
		: null;
	const resolvedRange = resolveTableRetainedVirtualRange({
		itemCount: items.length,
		rowHeight,
		viewportHeight,
		scrollTop: scroller.scrollTop,
		overscanRows: TABLE_OVERSCAN_ROWS,
	}, previousRange);
	const range = resolvedRange.range;
	instance.retainedVirtualRange = range;
	instance.retainedVirtualCoverage = resolveTableRetainedVirtualCoverage(range, items.length, rowHeight);
	instance.retainedVirtualRangeIdentity = renderState;
	instance.scrollPerformance.recordCounter(
		resolvedRange.retained ? 'virtualWindowRetentions' : 'virtualWindowShifts',
	);
	if (range.scrollTop !== scroller.scrollTop) scroller.scrollTop = range.scrollTop;
	syncTableGanttCanvasOffsets(
		range.scrollTop,
		instance.ganttSession.enabled || instance.tableVerticalSpacerEl ? canvas : null,
		instance.ganttBodyCanvasEl,
	);
	if (instance.tableVerticalSpacerEl) instance.tableVerticalSpacerEl.style.height = `${range.totalHeight}px`;
	if (instance.ganttVerticalSpacerEl) instance.ganttVerticalSpacerEl.style.height = `${range.totalHeight}px`;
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
	const rangeStable = rangeKey === instance.lastRenderedRangeKey;
	instance.scrollPerformance.recordVirtualRange(rangeStable);
	renderEmbedTableGanttTimeline(instance, deps, renderState, range, force);
	if (rangeStable) return;
	if (!force && shouldDeferEmbedMobileVisibleRows(instance)) {
		instance.pendingMobileTextInputRender = true;
		return;
	}
	instance.lastRenderedRangeKey = rangeKey;
	const tableDomStartedAt = instance.scrollPerformance.beginRender(() => ({
		ganttEnabled: instance.ganttSession.enabled,
		taskTreeEnabled: renderState.columns.some(column => column.key === TABLE_TASK_TREE_COLUMN_KEY),
		itemCount: items.length,
		columnCount: renderState.columns.length,
		rowHeight,
	}), force);
	canvas.style.width = `${renderState.tableWidthPx}px`;
	canvas.style.minWidth = `${renderState.tableWidthPx}px`;
	canvas.style.height = `${range.totalHeight}px`;
	canvas.style.setProperty('--operon-table-group-scroll-left', `${instance.horizontalScrollerEl?.scrollLeft ?? instance.scrollLeft}px`);
	const columnTemplate = renderState.columnGeometry.columnTemplate;
	const createRow = (descriptor: { item: TableTaskTreeRenderItem; index: number }): HTMLElement => {
		const rowContext = createTableLiveRowContext(() => instance.currentRenderState, () => getPendingTableRenderState<EmbeddedTableRenderState>(instance.el));
		const staging = canvas.ownerDocument.win.createDiv();
		staging.dataset.operonAvatarRow = resolveTableVirtualRowKey(descriptor.item);
		const item = descriptor.item;
		const index = descriptor.index;
		if (item.kind === 'group') {
			renderEmbedTableGroupRow(staging, instance, item.group, item.groupKey, item.depth, index, rowContext, deps, item.parentGroup);
		} else if (item.kind === 'summary') {
			renderEmbedTableSummaryRow(staging, index, columnTemplate, rowContext, renderState.summaries, false);
		} else if (item.kind === 'groupSummary') {
			renderEmbedTableSummaryRow(
				staging,
				index,
				columnTemplate,
				rowContext,
				renderState.groupSummaries.get(item.groupKey) ?? new Map<string, TableSummaryCell>(),
				true,
			);
		} else if (item.kind === 'parentContext') {
			renderEmbedTableTaskRow(staging, instance, item.task, index, columnTemplate, rowContext, deps, 'P', item.occurrenceKey);
		} else {
			renderEmbedTableTaskRow(
				staging,
				instance,
				item.task,
				index,
				columnTemplate,
				rowContext,
				deps,
				item.tree && item.tree.depth > 0 ? null : renderState.taskOrdinals.get(item.ordinalKey) ?? null,
				item.tree?.context ? item.ordinalKey : null,
				item.tree,
			);
		}
		const row = staging.firstElementChild as HTMLElement | null;
		if (!row) throw new Error('Operon: failed to render embedded virtual Table row.');
		// Count every physical row and cell built for the visible window.
		instance.scrollPerformance.recordCounter('tableRowBuilds');
		instance.scrollPerformance.recordCounter('tableCellBuilds', row.children.length);
		return row;
	};
	const reconciled = reconcileTableVirtualRows({
		cache: instance.virtualRows,
		host: canvas,
		renderIdentity: renderState,
		items,
		startIndex: range.startIndex,
		endIndex: range.endIndex,
		forceReset: force,
		resolveKey: resolveTableVirtualRowKey,
		resolveRevision: item => getTableRowRevision(item, renderState, item.kind === 'task' || item.kind === 'parentContext' ? [
			deps.getTaskSessions?.(item.task.operonId), deps.getProjectSerialDisplay?.(item.task.operonId, item.task),
			deps.isTaskPinned?.(item.task.operonId), deps.hasSubtasks?.(item.task.operonId), renderState.locationIndexSignature,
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
	instance.scrollPerformance.recordCounter('virtualRowsEntered', reconciled.stats.entered);
	instance.scrollPerformance.recordCounter('virtualRowsExited', reconciled.stats.exited);
	instance.scrollPerformance.recordCounter('tableRowsCreated', reconciled.stats.created);
	instance.scrollPerformance.recordCounter('tableRowsReused', reconciled.stats.reused);
	instance.scrollPerformance.recordCounter('tableRowsRemoved', reconciled.stats.removed);
	if (reconciled.stats.reset) instance.scrollPerformance.recordCounter('tableDomResets');
	instance.scrollPerformance.endRender(tableDomStartedAt);
}

function renderEmbedTableGroupRow(
	canvas: HTMLElement,
	instance: EmbedTableInstance,
	group: TableQueryGroup | TableQuerySubgroup,
	groupKey: string,
	depth: number,
	index: number,
	renderState: EmbeddedTableRenderState,
	deps: EmbedTableDeps,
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
	const collapsed = renderState.preset.collapsedGroupKeys.includes(groupKey);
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
	renderEmbedTableGroupLabelContent(button, groupLabel, parentLabel);
	button.createSpan({
		cls: 'operon-table-group-count',
		text: formatTableTaskCount(group.count),
	});
	if (collapsed) {
		renderEmbedTableGroupSummaryHints(button, groupKey, renderState);
	}
	button.addEventListener('click', event => {
		event.preventDefault();
		const currentPreset = resolveEmbedTablePreset(deps, instance.presetId) ?? instance.currentRenderState?.preset;
		if (!currentPreset) return;
		if (instance.currentRenderState
			&& (instance.currentRenderState.preset.groupBy !== currentPreset.groupBy
				|| instance.currentRenderState.preset.subgroupBy !== currentPreset.subgroupBy)) {
			renderEmbedTable(instance, deps);
			return;
		}
		const collapsedGroupKeys = new Set(currentPreset.collapsedGroupKeys);
		if (collapsedGroupKeys.has(groupKey)) {
			collapsedGroupKeys.delete(groupKey);
		} else {
			collapsedGroupKeys.add(groupKey);
		}
		const nextCollapsedGroupKeys = Array.from(collapsedGroupKeys).sort();
		const nextPreset: TablePreset = {
			...currentPreset,
			collapsedGroupKeys: nextCollapsedGroupKeys,
		};
		if (instance.currentRenderState?.preset.id === nextPreset.id) {
			const activeSummaryRules = nextPreset.summaries.filter(rule => getTableSummaryFunctionsForField(
				rule.key,
				instance.currentRenderState!.settings,
				instance.currentRenderState!.additionalFields,
			).includes(rule.function));
			const hasSummaryRow = hasVisibleTableSummaryRule(activeSummaryRules, instance.currentRenderState.taskColumns);
			const baseItems = buildTableRenderItems(
				instance.currentRenderState.rows,
				instance.currentRenderState.groups,
				nextCollapsedGroupKeys,
				hasSummaryRow,
				instance.currentRenderState.valueResolver.taskLookup,
			);
			const ordinalItems = nextCollapsedGroupKeys.length === 0
				? baseItems
				: buildTableRenderItems(
					instance.currentRenderState.rows,
					instance.currentRenderState.groups,
					[],
					hasSummaryRow,
					instance.currentRenderState.valueResolver.taskLookup,
				);
			const items = instance.currentRenderState.taskColumns.some(column => column.key === TABLE_TASK_TREE_COLUMN_KEY)
				? projectTableTaskTree(baseItems, instance.currentRenderState.allTasks, nextPreset.expandedTaskTreeIds, siblings => sortTableTaskTreeSiblings(
					siblings,
					nextPreset.sortRules,
					instance.currentRenderState!.valueResolver,
					instance.currentRenderState!.settings.priorities,
					instance.currentRenderState!.settings,
				), buildTableTaskOrdinalMap(ordinalItems), resolveTableTaskTreeProjectionOptions(nextPreset, instance.currentRenderState.scopeFilteredTaskIds))
				: baseItems;
			instance.currentRenderState = {
				...instance.currentRenderState,
				preset: nextPreset,
				items,
				taskOrdinals: buildTableTaskOrdinalMap(ordinalItems),
			};
		}
		instance.el.querySelector<HTMLElement>('.operon-table-shell')?.setAttribute(
			'aria-rowcount',
			String((instance.currentRenderState?.items.length ?? 0) + 1),
		);
		instance.lastRenderedRangeKey = null;
		renderEmbedTableVisibleRows(instance, deps, true);
		saveEmbedTablePresetPatch(deps, {
			id: nextPreset.id,
			collapsedGroupKeys: nextCollapsedGroupKeys,
		}, 'Operon: failed to save embedded table group collapse state');
	});
}

function renderEmbedTableGroupLabelContent(button: HTMLElement, groupLabel: string, parentLabel: string | null): void {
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

function renderEmbedTableGroupSummaryHints(
	container: HTMLElement,
	groupKey: string,
	renderState: EmbeddedTableRenderState,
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
		parts.push(`${fieldLabel} ${t('table', `summary${summary.function}`)} ${displayValue}`);
	}
	if (parts.length === 0) return;
	const visibleParts = parts.slice(0, 3);
	container.createSpan({
		cls: 'operon-table-group-summary-hints',
		text: visibleParts.join(' · ') + (parts.length > visibleParts.length ? ' · ...' : ''),
	});
}

function resolveEmbedTableSearchContext(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	filterSet: ReturnType<typeof resolveTablePresetFilterSet>,
	tasks: IndexedTask[],
	settings: OperonSettings,
	filePropertyContext: TableFilePropertySnapshot,
): EmbeddedTableSearchContext {
	const filterScopedTasks = resolveTableSearchBaseScopeTasks({
		filterSet,
		tasks,
		priorities: settings.priorities,
			pinnedCache: deps.getPinnedCache(),
			getRepeatSkipDates: deps.getRepeatSkipDates,
			weekStart: settings.calendarWeekStart,
			weekNumbering: localWeekNumbering(settings.weeklyNoteFormat),
			projectSerialScopes: settings.projectSerialScopes,
			pipelines: settings.pipelines,
			filePropertyContext,
		});
	const recentModifiedCutoff = getTaskSearchBoxRecentModifiedCutoff(settings);
	const scopedTasks = filterScopedTasks.filter(task => matchesTaskSearchBoxScope(task, instance.searchScope, { recentModifiedCutoff }));
	const parentSearchUi = buildEmbedTableParentSearchUiState(instance, deps, scopedTasks, filterScopedTasks, settings);
	const taskIdFilter = parentSearchUi?.selectedParentId
		? resolveTableParentSearchVisibleTaskIds(
			parentSearchUi.selectedParentId,
			parentSearchUi.mode,
			scopedTasks,
			getEmbedTableParentSearchResolvers(deps),
		)
		: undefined;
	const scopeFilteredTasks = taskIdFilter
		? scopedTasks.filter(task => taskIdFilter.has(task.operonId))
		: scopedTasks;
	const activeSearchQuery = getTableActiveTextSearchQuery(instance.searchQuery, parentSearchUi);
	return {
		parentSearchUi,
		activeSearchQuery,
		scopedTasks,
		scopeFilteredTasks,
		taskIdFilter,
		scopeKey: buildEmbedTableSearchScopeKey(instance, deps, JSON.stringify(filterSet ?? null), scopedTasks, scopeFilteredTasks, settings, recentModifiedCutoff, filePropertyContext.signature),
	};
}

function buildEmbedTableSearchScopeKey(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	filterSetSignature: string,
	scopedTasks: readonly IndexedTask[],
	scopeFilteredTasks: readonly IndexedTask[],
	settings: OperonSettings,
	recentModifiedCutoff: number,
	filePropertySignature: string,
): string {
	return [
		deps.indexer.getGeneration(),
		deps.getPinnedCache()?.getGeneration() ?? 0,
		instance.presetId,
		filterSetSignature,
		buildTableRelevantSettingsSignature(settings),
		deps.getProjectSerialSignature?.() ?? '',
		deps.getRepeatSkipSignature?.() ?? '',
		filePropertySignature,
		JSON.stringify(instance.searchScope),
		instance.searchScope.showRecentModified ? `recentModifiedCutoff=${recentModifiedCutoff}` : '',
		instance.parentSearchSelection ? `${instance.parentSearchSelection.mode}:${instance.parentSearchSelection.parentId}` : '',
		`scoped=${scopedTasks.length}`,
		`scopeFiltered=${scopeFilteredTasks.length}`,
	].join('|');
}

function resolveEmbedTableSortedSearchBaseRows(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	input: {
		preset: TablePreset;
		filterSet: ReturnType<typeof resolveTablePresetFilterSet>;
		tasks: IndexedTask[];
		settings: OperonSettings;
		searchContext: EmbeddedTableSearchContext;
		columns: readonly TableColumn[];
		cacheKey: string;
		filePropertySnapshot: TableFilePropertySnapshot;
		filterFilePropertyContext: TableFilePropertySnapshot;
	},
): IndexedTask[] {
	if (instance.sortedRowsCache?.key === input.cacheKey) return instance.sortedRowsCache.rows;
	const sortedPreset: TablePreset = {
		...input.preset,
		groupBy: null,
		summaries: [],
	};
	const result = queryTableRows({
		weekNumbering: localWeekNumbering(input.settings.weeklyNoteFormat),
		sortCacheOwner: instance,
		preset: sortedPreset,
		filterSet: input.filterSet,
		tasks: input.tasks,
		priorities: input.settings.priorities,
		pinnedCache: deps.getPinnedCache(),
		getRepeatSkipDates: deps.getRepeatSkipDates,
		projectSerialScopes: input.settings.projectSerialScopes,
		filePropertyContext: input.filterFilePropertyContext,
		settings: input.settings,
		precomputedScopedTasks: input.searchContext.scopedTasks,
		precomputedScopeFilteredTasks: input.searchContext.scopeFilteredTasks,
		summaryMode: 'skip',
		valueResolverOptions: {
			getProjectSerialDisplay: deps.getProjectSerialDisplay,
			filePropertyContext: input.filePropertySnapshot,
			getFilePropertyValue: (task, key) => isTableFilePropertyColumnKey(key)
				? input.filePropertySnapshot.getCell(task, key).normalizedValue
				: null,
		},
	});
	instance.sortedRowsCache = {
		key: input.cacheKey,
		rows: result.rows,
	};
	return result.rows;
}

function resolveEmbedTableIncrementalSearchedTasks(
	instance: EmbedTableInstance,
	scopeFilteredTasks: readonly IndexedTask[],
	normalizedQuery: string,
	searchMatcher: (task: IndexedTask, normalizedQuery: string) => boolean,
	scopeKey: string,
): IndexedTask[] {
	const previous = instance.incrementalSearchCache;
	const canNarrowPrevious = !!previous
		&& previous.scopeKey === scopeKey
		&& previous.query.length > 0
		&& isTableSearchNarrowingSafe(previous.query, normalizedQuery);
	const searchBase = canNarrowPrevious ? previous.rows : scopeFilteredTasks;
	const rows = searchBase.filter(task => searchMatcher(task, normalizedQuery));
	instance.incrementalSearchCache = { scopeKey, query: normalizedQuery, rows };
	return rows;
}

function buildEmbedTableParentSearchUiState(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	scopedTasks: IndexedTask[],
	candidateTasks: IndexedTask[],
	settings: OperonSettings,
): TableParentSearchUiState | null {
	const mode = instance.searchScope.projectMode;
	if (!mode) {
		instance.parentSearchSelection = null;
		return null;
	}
	const trimmedQuery = instance.searchQuery.trim();
	const queryMeetsThreshold = !trimmedQuery || trimmedQuery.length >= TABLE_SEARCH_PARENT_MIN_QUERY_LENGTH;
	const normalizedQuery = queryMeetsThreshold ? trimmedQuery.toLocaleLowerCase() : '';
	const candidates = queryMeetsThreshold
		? buildTableParentSearchCandidates({
			scopedTasks,
			candidateTasks,
			mode,
			normalizedQuery,
			resolvers: getEmbedTableParentSearchResolvers(deps),
			settings,
		})
		: [];
	const retainedSelection = resolveTableParentSearchSelection(instance.parentSearchSelection, mode);
	instance.parentSearchSelection = retainedSelection;
	const selectedParentId = retainedSelection?.parentId ?? null;
	instance.parentSearchHighlightedIndex = Math.min(
		Math.max(instance.parentSearchHighlightedIndex, 0),
		Math.max(0, Math.min(candidates.length, TABLE_PARENT_SEARCH_MAX_CANDIDATES) - 1),
	);
	return {
		mode,
		query: normalizedQuery,
		candidates,
		selectedParentId,
		dropdownVisible: !instance.parentSearchDismissed && !selectedParentId,
	};
}

function getEmbedTableParentSearchResolvers(deps: EmbedTableDeps): ProjectSearchResolvers {
	return {
		getChildIds: parentId => deps.indexer.secondary.getChildIds(parentId),
		getAllDescendantIds: parentId => deps.indexer.secondary.getAllDescendantIds(parentId),
	};
}

function handleEmbedTableSearchInput(
	instance: EmbedTableInstance,
	searchInput: HTMLInputElement,
	deps: EmbedTableDeps,
	immediate: boolean,
): void {
	const shortcutResult = applyTaskSearchBoxShortcutCommand(
		searchInput.value,
		instance.searchScope,
		deps.getSettings(),
		{
			disabledKeys: TABLE_SEARCH_BOX_DISABLED_KEYS,
			preserveTerminalStateScopes: true,
		},
	);
	let nextSearchQuery = searchInput.value;
	if (shortcutResult.handled) {
		nextSearchQuery = shortcutResult.query;
		searchInput.value = nextSearchQuery;
		const previousProjectMode = instance.searchScope.projectMode;
		instance.searchScope = shortcutResult.scope;
		if (previousProjectMode !== instance.searchScope.projectMode) {
			instance.parentSearchSelection = null;
		}
		instance.parentSearchDismissed = false;
		instance.parentSearchHighlightedIndex = 0;
		saveEmbedTableCurrentPresetSearchState(instance, deps);
		immediate = true;
	}
	const currentDisplaySearchQuery = instance.pendingSearchQuery ?? instance.searchQuery;
	if (instance.searchScope.projectMode && nextSearchQuery !== currentDisplaySearchQuery) {
		instance.parentSearchDismissed = false;
	}
	if (instance.searchScope.projectMode !== instance.parentSearchSelection?.mode) {
		instance.parentSearchSelection = null;
	}
	queueEmbedTableSearch(instance, nextSearchQuery, deps, shortcutResult.handled || immediate);
}

function queueEmbedTableSearch(
	instance: EmbedTableInstance,
	rawValue: string,
	deps: EmbedTableDeps,
	forceRender = false,
): void {
	const nextQuery = clampTableSearchQuery(rawValue);
	const currentQueuedQuery = instance.pendingSearchQuery ?? instance.searchQuery;
	if (!forceRender && nextQuery === currentQueuedQuery) return;
	const currentActiveQuery = resolveEmbedTableNormalTextSearchQueryForRender(instance.searchQuery);
	const nextActiveQuery = resolveEmbedTableNormalTextSearchQueryForRender(nextQuery);
	const isClearingActiveSearch = isTableActiveTextSearchClearing(instance.searchQuery, nextQuery);
	const canSkipRender = !forceRender
		&& !instance.searchScope.projectMode
		&& instance.scrollTop === 0
		&& currentActiveQuery === nextActiveQuery;
	cancelEmbedTableSearchDebounce(instance);
	cancelEmbedTableSearchPrewarm(instance);
	if (canSkipRender) {
		instance.pendingSearchQuery = null;
		instance.searchQuery = nextQuery;
		return;
	}
	if (forceRender || isClearingActiveSearch) {
		applyEmbedTableSearchQuery(instance, nextQuery, deps, forceRender);
		return;
	}
	instance.summaryRefreshToken++;
	cancelEmbedTableSummaryIdle(instance);
	instance.pendingSearchQuery = nextQuery;
	instance.searchDebounceTimer = window.setTimeout(() => {
		instance.searchDebounceTimer = null;
		const queuedQuery = instance.pendingSearchQuery;
		if (queuedQuery === null) return;
		applyEmbedTableSearchQuery(instance, queuedQuery, deps);
	}, TABLE_SEARCH_DEBOUNCE_MS);
}

function applyEmbedTableSearchQuery(
	instance: EmbedTableInstance,
	nextQuery: string,
	deps: EmbedTableDeps,
	forceRender = false,
): void {
	const currentActiveQuery = resolveEmbedTableNormalTextSearchQueryForRender(instance.searchQuery);
	const nextActiveQuery = resolveEmbedTableNormalTextSearchQueryForRender(nextQuery);
	const isClearingActiveSearch = isTableActiveTextSearchClearing(instance.searchQuery, nextQuery);
	const canSkipRender = !forceRender
		&& !instance.searchScope.projectMode
		&& instance.scrollTop === 0
		&& currentActiveQuery === nextActiveQuery;
	instance.pendingSearchQuery = null;
	instance.searchQuery = nextQuery;
	if (canSkipRender) return;
	instance.scrollTop = 0;
	instance.scrollLeft = 0;
	if (instance.horizontalScrollerEl) {
		instance.programmaticScrollGuard.set(instance.horizontalScrollerEl, { scrollLeft: 0 });
	}
	instance.summaryRefreshToken++;
	cancelEmbedTableSummaryIdle(instance);
	instance.deferSummariesForSearch = nextActiveQuery.length > 0 || isClearingActiveSearch;
	if (!instance.deferSummariesForSearch) {
		instance.incrementalSearchCache = null;
	}
	instance.lastQuerySignature = null;
	instance.lastRenderSignature = null;
	if (!instance.el.isConnected) return;
	renderEmbedTable(instance, deps);
}

function resolveEmbedTableNormalTextSearchQueryForRender(rawQuery: string): string {
	return getTableNormalTextSearchQuery(rawQuery);
}

function toggleEmbedTableSearchScopeKey(
	instance: EmbedTableInstance,
	key: TaskFinderDefaultScopeKey,
	deps: EmbedTableDeps,
): void {
	closeEmbedTableActivePicker(instance);
	resetEmbedTableSearchPerformanceState(instance);
	const previousProjectMode = instance.searchScope.projectMode;
	instance.searchScope = toggleTaskSearchBoxScope(instance.searchScope, key, {
		preserveTerminalStateScopes: true,
	});
	if (previousProjectMode !== instance.searchScope.projectMode) {
		instance.parentSearchSelection = null;
	}
	instance.parentSearchDismissed = false;
	instance.parentSearchHighlightedIndex = 0;
	saveEmbedTableCurrentPresetSearchState(instance, deps);
	instance.scrollTop = 0;
	instance.scrollLeft = 0;
	if (instance.horizontalScrollerEl) {
		instance.programmaticScrollGuard.set(instance.horizontalScrollerEl, { scrollLeft: 0 });
	}
	instance.lastQuerySignature = null;
	instance.lastRenderSignature = null;
	renderEmbedTable(instance, deps);
}

function clearEmbedTableSearchState(instance: EmbedTableInstance, deps: EmbedTableDeps): void {
	resetEmbedTableSearchPerformanceState(instance, { preserveNoSearchResultCache: true, preserveSortedRowsCache: true });
	instance.searchScope = cloneTableSearchBoxScopeState(TABLE_SEARCH_BOX_DEFAULT_SCOPE);
	instance.parentSearchSelection = null;
	instance.parentSearchHighlightedIndex = 0;
	instance.parentSearchDismissed = false;
	saveEmbedTableCurrentPresetSearchState(instance, deps);
	queueEmbedTableSearch(instance, '', deps, true);
}

function clearEmbedTableParentSearchState(instance: EmbedTableInstance, deps: EmbedTableDeps): void {
	resetEmbedTableSearchPerformanceState(instance);
	instance.searchScope = {
		...instance.searchScope,
		projectMode: null,
	};
	instance.parentSearchSelection = null;
	instance.parentSearchHighlightedIndex = 0;
	instance.parentSearchDismissed = false;
	saveEmbedTableCurrentPresetSearchState(instance, deps);
	instance.scrollTop = 0;
	instance.scrollLeft = 0;
	if (instance.horizontalScrollerEl) {
		instance.programmaticScrollGuard.set(instance.horizontalScrollerEl, { scrollLeft: 0 });
	}
	if (instance.bodyScrollerEl) {
		instance.programmaticScrollGuard.set(instance.bodyScrollerEl, { scrollTop: 0 });
	}
	instance.lastQuerySignature = null;
	instance.lastRenderSignature = null;
	renderEmbedTable(instance, deps);
}

function selectEmbedTableParentSearchCandidate(
	instance: EmbedTableInstance,
	mode: ProjectSearchMode,
	candidate: ProjectSearchCandidate,
	deps: EmbedTableDeps,
): void {
	resetEmbedTableSearchPerformanceState(instance);
	instance.parentSearchSelection = {
		mode,
		parentId: candidate.task.operonId,
		parentName: candidate.task.description,
	};
	instance.parentSearchDismissed = true;
	instance.parentSearchHighlightedIndex = 0;
	saveEmbedTableCurrentPresetSearchState(instance, deps);
	queueEmbedTableSearch(instance, '', deps, true);
	focusEmbedTableSearchInput(instance);
}

function updateEmbedTableParentSearchHighlight(instance: EmbedTableInstance, nextIndex: number): void {
	instance.parentSearchHighlightedIndex = updateSearchParentHighlight({
		root: instance.el,
		itemSelector: '.operon-table-parent-search-item',
		currentIndex: instance.parentSearchHighlightedIndex,
		nextIndex,
	});
}

function focusEmbedTableSearchInput(instance: EmbedTableInstance): void {
	const input = instance.el.querySelector<HTMLInputElement>('.operon-table-search-input');
	const fallbackPosition = input?.value.length ?? (instance.pendingSearchQuery ?? instance.searchQuery).length;
	instance.pendingSearchFocus = input
		? captureTableSearchFocusRange(input)
		: { start: fallbackPosition, end: fallbackPosition };
	window.requestAnimationFrame(() => {
		restoreEmbedTableSearchFocus(instance, input, true, null, null);
	});
}

function cancelEmbedTableSearchDebounce(instance: EmbedTableInstance): void {
	instance.pendingSearchQuery = null;
	if (instance.searchDebounceTimer === null) return;
	window.clearTimeout(instance.searchDebounceTimer);
	instance.searchDebounceTimer = null;
}

function cancelEmbedTableSummaryIdle(instance: EmbedTableInstance): void {
	if (instance.summaryIdleTimer === null) return;
	window.clearTimeout(instance.summaryIdleTimer);
	instance.summaryIdleTimer = null;
}

function cancelEmbedTableSearchPrewarm(instance: EmbedTableInstance): void {
	if (instance.searchPrewarmTimer !== null) {
		window.clearTimeout(instance.searchPrewarmTimer);
		instance.searchPrewarmTimer = null;
	}
	if (instance.searchPrewarmChunkTimer !== null) {
		window.clearTimeout(instance.searchPrewarmChunkTimer);
		instance.searchPrewarmChunkTimer = null;
	}
	instance.searchPrewarmKey = null;
	instance.searchPrewarmIndex = 0;
}

function resetEmbedTableSearchPerformanceState(
	instance: EmbedTableInstance,
	options: { preserveNoSearchResultCache?: boolean; preserveSortedRowsCache?: boolean } = {},
): void {
	cancelEmbedTableSearchDebounce(instance);
	instance.incrementalSearchCache = null;
	if (!options.preserveSortedRowsCache) {
		instance.sortedRowsCache = null;
	}
	if (!options.preserveNoSearchResultCache) {
		instance.noSearchResultCache = null;
	}
	instance.completedSearchPrewarmKey = null;
	cancelEmbedTableSearchPrewarm(instance);
	instance.deferSummariesForSearch = false;
	instance.summaryRefreshToken++;
	cancelEmbedTableSummaryIdle(instance);
}

function scheduleEmbedTableSearchPrewarm(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	tasks: readonly IndexedTask[],
	tasksToPrewarm: readonly IndexedTask[],
	settings: OperonSettings,
	columns: readonly TableColumn[],
	normalizedSearchQuery: string,
	filePropertySnapshot: TableFilePropertySnapshot,
): void {
	if (normalizedSearchQuery.length > 0 || tasks.length === 0 || tasksToPrewarm.length === 0 || columns.length === 0) {
		cancelEmbedTableSearchPrewarm(instance);
		return;
	}
	if (!instance.el.isConnected || instance.el.offsetParent === null) {
		cancelEmbedTableSearchPrewarm(instance);
		return;
	}
	const generation = deps.indexer.getGeneration();
	const projectSerialSignature = deps.getProjectSerialSignature?.() ?? '';
	const valueResolverSignature = `${projectSerialSignature}|fileProperties=${filePropertySnapshot.signature}|repeatSkips=${deps.getRepeatSkipSignature?.() ?? ''}`;
	const prewarmKey = buildTableTaskSearchMatcherSignature(tasks, settings, generation, columns, valueResolverSignature);
	if (instance.completedSearchPrewarmKey === prewarmKey || instance.searchPrewarmKey === prewarmKey) return;
	cancelEmbedTableSearchPrewarm(instance);
	instance.searchPrewarmKey = prewarmKey;
	instance.searchPrewarmIndex = 0;
	instance.searchPrewarmTimer = window.setTimeout(() => {
		instance.searchPrewarmTimer = null;
		runEmbedTableSearchPrewarmChunk(instance, deps, prewarmKey, tasks, tasksToPrewarm, settings, generation, columns, filePropertySnapshot);
	}, TABLE_SEARCH_PREWARM_DELAY_MS);
}

function runEmbedTableSearchPrewarmChunk(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	prewarmKey: string,
	tasks: readonly IndexedTask[],
	tasksToPrewarm: readonly IndexedTask[],
	settings: OperonSettings,
	generation: number | string,
	columns: readonly TableColumn[],
	filePropertySnapshot: TableFilePropertySnapshot,
): void {
	if (instance.searchPrewarmKey !== prewarmKey) return;
	if (!instance.el.isConnected || instance.el.offsetParent === null || deps.indexer.getGeneration() !== generation) {
		cancelEmbedTableSearchPrewarm(instance);
		return;
	}
	if (resolveEmbedTableNormalTextSearchQueryForRender(instance.searchQuery).length > 0) {
		cancelEmbedTableSearchPrewarm(instance);
		return;
	}
	const startedAt = enginePerfNow();
	const result = instance.searchMatcherCache.prewarm({
		tasks,
		settings,
		generation,
		columns,
		valueResolverOptions: { getProjectSerialDisplay: deps.getProjectSerialDisplay, getRepeatSkipDates: deps.getRepeatSkipDates },
		valueResolverSignature: `${deps.getProjectSerialSignature?.() ?? ''}|fileProperties=${filePropertySnapshot.signature}|repeatSkips=${deps.getRepeatSkipSignature?.() ?? ''}`,
		filePropertyContext: filePropertySnapshot,
	}, {
		startIndex: instance.searchPrewarmIndex,
		timeBudgetMs: TABLE_SEARCH_PREWARM_TIME_BUDGET_MS,
		maxTasks: TABLE_SEARCH_PREWARM_MAX_TASKS_PER_CHUNK,
		tasksToWarm: tasksToPrewarm,
	});
	instance.searchPrewarmIndex = result.nextIndex;
	if (result.done) {
		instance.completedSearchPrewarmKey = prewarmKey;
		instance.searchPrewarmKey = null;
		instance.searchPrewarmIndex = 0;
		enginePerfLog(
			'table.embed.search.prewarm',
			`${Math.round(enginePerfNow() - startedAt)}ms`,
			`tasks=${tasksToPrewarm.length}`,
			`status=complete`,
		);
		return;
	}
	instance.searchPrewarmChunkTimer = window.setTimeout(() => {
		instance.searchPrewarmChunkTimer = null;
		runEmbedTableSearchPrewarmChunk(instance, deps, prewarmKey, tasks, tasksToPrewarm, settings, generation, columns, filePropertySnapshot);
	}, TABLE_SEARCH_PREWARM_CHUNK_DELAY_MS);
}

function scheduleEmbedTableDeferredSummaryRefresh(instance: EmbedTableInstance, deps: EmbedTableDeps): void {
	cancelEmbedTableSummaryIdle(instance);
	const token = ++instance.summaryRefreshToken;
	const delayMs = getTableSummaryIdleDelayMs(instance.currentRenderState?.rows.length ?? 0);
	instance.summaryIdleTimer = window.setTimeout(() => {
		instance.summaryIdleTimer = null;
		const renderState = instance.currentRenderState;
		if (!renderState || !renderState.summariesCalculating || token !== instance.summaryRefreshToken) return;
		const startedAt = enginePerfNow();
		const evaluated = evaluateTableQuerySummaries({
			rows: renderState.rows,
			groups: renderState.groups,
			rules: renderState.preset.summaries.filter(rule => renderState.taskColumns.some(column => column.key === rule.key)),
			allTasks: renderState.allTasks,
			settings: renderState.settings,
			valueResolver: renderState.valueResolver,
		});
		if (token !== instance.summaryRefreshToken) return;
		instance.deferSummariesForSearch = false;
		if (renderState.noSearchResultCacheKey
			&& instance.noSearchResultCache?.key === renderState.noSearchResultCacheKey) {
			instance.noSearchResultCache = {
				key: renderState.noSearchResultCacheKey,
				result: {
					...instance.noSearchResultCache.result,
					summaries: evaluated.summaries,
					groupSummaries: evaluated.groupSummaries,
				},
				summariesEvaluated: true,
			};
		}
		instance.currentRenderState = {
			...renderState,
			summaries: evaluated.summaries,
			groupSummaries: evaluated.groupSummaries,
			summariesCalculating: false,
		};
		instance.lastRenderedRangeKey = null;
		renderEmbedTableVisibleRows(instance, deps, true);
		enginePerfLog(
			'table.embed.summaries.deferred',
			`${Math.round(enginePerfNow() - startedAt)}ms`,
			`rows=${renderState.rows.length}`,
			`groups=${renderState.groups.length}`,
		);
	}, delayMs);
}

function renderEmbedTableTaskRow(
	canvas: HTMLElement,
	instance: EmbedTableInstance,
	task: IndexedTask,
	index: number,
	columnTemplate: string,
	renderState: EmbeddedTableRenderState,
	deps: EmbedTableDeps,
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
		deps.openTaskEditor(task.operonId);
	});

	for (const [columnIndex, column] of renderState.columns.entries()) {
		renderEmbedTableCell(row, instance, task, column, renderState, columnIndex, deps, rowOrdinal, parentContextOccurrenceKey !== null, taskTreeProjection);
		const renderedCell = row.lastElementChild as HTMLElement | null;
		if (parentContextOccurrenceKey && renderedCell?.dataset.editCellKey) {
			renderedCell.dataset.editFocusKey = buildTableEditableCellFocusKey(
				renderedCell.dataset.editCellKey,
				parentContextOccurrenceKey,
			);
		}
	}
}

function renderEmbedTableSummaryRow(
	canvas: HTMLElement,
	index: number,
	columnTemplate: string,
	renderState: EmbeddedTableRenderState,
	summaries: Map<string, TableSummaryCell>,
	isGroupSummary: boolean,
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
		const summary = summaries.get(column.key);
		const fallbackFunction = getEmbedTableConfiguredSummaryFunction(column.key, renderState);
		if (!summary && renderState.summariesCalculating && fallbackFunction) {
			cell.addClass('is-calculating');
			cell.createSpan({
				cls: 'operon-table-summary-label',
				text: t('table', `summary${fallbackFunction}`),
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
			text: t('table', `summary${summary.function}`),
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

function getEmbedTableConfiguredSummaryFunction(
	columnKey: string,
	renderState: EmbeddedTableRenderState,
): TableSummaryFunction | null {
	return renderState.preset.summaries.find(rule => rule.key === columnKey)?.function ?? null;
}

function renderEmbedTableCell(
	row: HTMLElement,
	instance: EmbedTableInstance,
	task: IndexedTask,
	column: TableColumn,
	renderState: EmbeddedTableRenderState,
	columnIndex: number,
	deps: EmbedTableDeps,
	rowOrdinal: TableRowOrdinal,
	isParentContext: boolean,
	taskTreeProjection?: TableTaskTreeProjection,
): void {
	const cell = row.createDiv('operon-table-cell');
	cell.setAttribute('role', 'gridcell');
	cell.setAttribute('aria-colindex', String(columnIndex + 1));
	cell.dataset.column = column.key;
	applyTableColumnGeometryClass(cell, renderState.columnGeometry.entries[columnIndex]);
	if (isTableAdminColumn(column)) {
		renderEmbedTableAdminCell(cell, task, column, renderState, deps, rowOrdinal);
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
				onToggle: expansionKey => toggleEmbedTableTaskTree(instance, deps, expansionKey),
			});
		}
		return;
	}
	const displayValue = renderState.valueResolver.getDisplayValue(task, contentColumn.key);
	if (isTableFilePropertyColumnKey(contentColumn.key)) {
		renderEmbedTableFilePropertyCell(cell, task, contentColumn, renderState, deps, isParentContext);
		return;
	}

	if (contentColumn.key === 'description' || contentColumn.key === 'note') {
		renderEmbedTableInlineTextCell(cell, task, contentColumn, displayValue, renderState, deps);
		return;
	}
	if (contentColumn.key === 'source') {
		renderEmbedTableSourceCell(cell, task, contentColumn, displayValue, renderState, deps);
		return;
	}
	if (contentColumn.key === 'trackers') {
		const compact = shouldUseEmbedTableIconOnlyColumn(contentColumn, renderState.settings);
		const editable = !compact && canWriteEmbedTable(deps) && !!deps.editTaskSession;
		const canAdd = canWriteEmbedTable(deps) && !!deps.addTaskSession;
		const cellKey = buildTableEditableCellKey(task, 'trackers');
		if (editable || canAdd) {
			cell.addClass('is-editable');
			cell.dataset.editCellKey = cellKey;
			syncEmbedTablePendingCellState(cell, cellKey, instance);
		} else cell.setAttribute('aria-readonly', 'true');
		renderTableTrackerCell(cell, task, displayValue, {
			compact, column: contentColumn, task, settings: renderState.settings,
			durationSeconds: Number(renderState.valueResolver.getRawValue(task, 'duration') || NaN),
			workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
			onAddSession: canAdd ? () => {
				if (instance.pendingCellKey !== null) return;
				closeEmbedTableActivePicker(instance);
				openEmbedTableAddTaskSessionModal(instance, deps, cell, task, cellKey);
			} : undefined,
			onEditSession: editable ? session => {
				if (instance.pendingCellKey !== null) return;
				closeEmbedTableActivePicker(instance);
				openEmbedTableEditTaskSessionModal(instance, deps, cell, task, session, cellKey);
			} : undefined,
		});
		return;
	}
	if (contentColumn.key === 'duration') {
		renderEmbedTableDurationCell(cell, task, contentColumn, displayValue, renderState, deps);
		return;
	}
	if (isTableProgressColumnKey(contentColumn.key)) {
		renderTableProgressCell(cell, {
			task,
			column: contentColumn,
			settings: renderState.settings,
			valueResolver: renderState.valueResolver,
			iconOnly: shouldUseEmbedTableIconOnlyColumn(contentColumn, renderState.settings),
		onActivate: canWriteEmbedTable(deps) && (deps.onContextualAction || deps.onOpenCheckboxes)
			? ({ task: progressTask, kind, trigger, actionAnchorRect }) => {
				if (kind === 'checkboxes' && deps.onOpenCheckboxes) {
					return deps.onOpenCheckboxes(
						progressTask.operonId,
						trigger,
						actionAnchorRect,
					);
				}
				return deps.onContextualAction?.(
					progressTask.operonId,
					kind === 'subtasks' ? 'subtasks' : 'checkboxes',
					{
						surface: 'tableTask',
						taskId: progressTask.operonId,
						task: progressTask,
						now: localNow(),
						isPinned: deps.isTaskPinned?.(progressTask.operonId) === true,
						hasSubtasks: kind === 'subtasks'
							? true
							: deps.hasSubtasks?.(progressTask.operonId) === true,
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
	if (contentColumn.key === PROJECT_SERIAL_TABLE_FIELD_KEY && !displayValue.trim()) {
		return;
	}
	const editable = isEditableTableTaskFieldKey(contentColumn.key, renderState.settings);
	decorateEmbedTableEditableTaskCell(cell, task, contentColumn.key, displayValue, renderState, deps, editable);
	if (shouldUseEmbedTableIconOnlyColumn(contentColumn, renderState.settings)) {
		renderEmbedTableIconOnlyCell(cell, task, contentColumn, displayValue, renderState, deps, {
			focusable: !editable && column.key !== 'parentTask',
		});
		return;
	}
	if (isTablePlainTextField(getTableTaskField(column.key, renderState.settings))) {
  const conditional = isDesktopOpeningChip(column.key, renderState.settings);
  if (conditional && parseCompactWikiLinkValue(displayValue)) {
   const chip = cell.createSpan('operon-table-cell-chip operon-chip operon-inline-compact-chip operon-task-chip');
   chip.createSpan({ cls: 'operon-table-cell-chip-label', text: parseCompactWikiLinkValue(displayValue)!.displayValue });
   bindOperonHoverTooltip(chip, { content: displayValue, taskColor: null });
   bindEmbedTableValueOpening(chip, cell, task, column.key, displayValue, deps);
   return;
  }
		renderTableTextValueDisplay(cell, {
			value: displayValue, visualOnlyLinks: conditional,
			wikilinks: { app: deps.app, sourcePath: task.primary.filePath },
		});
		return;
	}
	if (!displayValue.trim()) {
		return;
	}
	const chipClass = editable ? 'operon-table-editable-chip' : 'operon-chip-readonly';
	renderTableCellChips(cell, column.key, displayValue, {
  ...(Platform.isDesktopApp && isDesktopOpeningChip(column.key, renderState.settings) ? { bindOpening: (chip: HTMLElement, raw: string) => bindEmbedTableValueOpening(chip, cell, task, column.key, raw, deps) } : {}),
		chipClassName: `operon-table-cell-chip operon-chip operon-live-preview-chip operon-inline-compact-chip operon-task-chip ${chipClass}`,
		column,
		task,
		settings: renderState.settings,
		app: deps.app,
		sourcePath: task.primary.filePath,
		taskLookup: renderState.valueResolver.taskLookup,
		workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
		locationResolver: renderState.locationResolver,
		onLocationPreview: (trigger, visual) => openEmbedTableLocationMapPreview(deps, trigger, task, visual, renderState),
	});
}

function renderEmbedTableFilePropertyCell(
	cell: HTMLElement,
	task: IndexedTask,
	column: TableColumn,
	renderState: EmbeddedTableRenderState,
	deps: EmbedTableDeps,
	isParentContext: boolean,
): void {
	const availableFields = isParentContext ? renderState.contextRenderFields : renderState.additionalFields;
	const field = (availableFields.find(entry => entry.key === column.key && entry.group === 'fileProperty')
		?? null) as TableFilePropertyField | null;
	const cellValue = isParentContext
		? renderState.getContextFilePropertyCell(task, column.key)
		: renderState.getFilePropertyCell(task, column.key);
	const editable = canEditTableFilePropertyCell(task, field, cellValue, canWriteEmbedFileProperty(deps));
	const label = getTableColumnLabel(column, renderState.settings, availableFields);
	const cellKey = buildTableEditableCellKey(task, column.key);
	const instance = findEmbedTableInstance(cell);
	if (editable) {
		cell.addClass('is-editable');
		cell.dataset.editCellKey = cellKey;
		cell.tabIndex = field?.type === 'checkbox' ? -1 : 0;
		syncEmbedTablePendingCellState(cell, cellKey, instance);
	} else cell.setAttribute('aria-readonly', 'true');
	const commit = (mutation: import('../core/raw-yaml-property').RawYamlPropertyMutation): void => {
		if (instance && field) void commitEmbedTableFilePropertyUpdate(instance, deps, cell, task, field, cellValue, cellKey, mutation);
	};
	if (field) bindTableFilePropertyRemovalMenu({ cell, field, cellValue, editable, onRemove: () => commit({ kind: 'delete' }) });
	if (renderTableFilePropertyValue({
  ...(Platform.isDesktopApp && field && (field.type === 'text' || field.type === 'list') ? {
   bindOpening: (chip: HTMLElement, member?: unknown, memberIndex?: number) => bindTablePropertyOpening(chip, {
    ...embedTableOpeningContext(cell, task, deps), onPicker: () => { if (editable) openPicker(memberIndex); },
   }, () => readTablePropertyLinkValue(deps.app, deps.indexer.getTask(task.operonId), field, member)),
  } : {}),
		cell,
		field,
		label,
		cellValue,
		column,
		task,
		settings: renderState.settings,
		workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
		app: deps.app,
		sourcePath: task.primary.filePath,
		editable,
		onToggle: commit,
 onEditListMember: index => openPicker(index),
	})) return;
	if (!editable || !field || !instance) return;
	setAccessibleLabelWithoutTooltip(cell, `${label}: ${cellValue.normalizedValue || t('table', 'filePropertyNotSet')}. ${t('table', 'editCellAria')}`);
	const openPicker = (editListIndex?: number): void => {
		if (instance.pendingCellKey !== null) return;
		closeEmbedTableActivePicker(instance);
		let closePicker: (() => void) | null = null;
		closePicker = openTableFilePropertyPicker({
			app: deps.app,
			anchor: snapshotFloatingRectAnchor(cell),
			field,
			label,
			cellValue: tablePropertyPickerDraft(instance, cellKey, cellValue),
 nativeList: cellValue.nativeState === 'ready', preserveListValues: true, editListIndex,
			candidates: isParentContext
				? renderState.getContextFilePropertyCandidates(column.key)
				: renderState.getFilePropertyCandidates(column.key),
			settings: renderState.settings,
			sourcePath: task.primary.filePath,
			lifecycleOwner: instance.el,
			sessionKey: `embed-table-file-property:${task.operonId}:${field.propertyName}`,
			onFocusReturn: () => {
				if (cell.isConnected) cell.focus();
			},
			onMutation: commit,
			onClose: () => {
				if (instance.activePickerClose === closePicker) instance.activePickerClose = null;
				instance.keepActivePickerOnRender = false;
			},
		});
		if (!closePicker) return;
		instance.keepActivePickerOnRender = true;
		instance.activePickerClose = closePicker;
	};
 embedTableCellOpeners.set(cell, () => openPicker());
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

async function commitEmbedTableFilePropertyUpdate(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	cell: HTMLElement,
	task: IndexedTask,
	field: TableFilePropertyField,
	cellValue: TableFilePropertyCellValue,
	cellKey: string,
	mutation: import('../core/raw-yaml-property').RawYamlPropertyMutation,
): Promise<boolean> {
	const expected = toRawYamlPropertyExpectation(cellValue);
	if (!expected || !deps.updateFileProperty || instance.pendingCellKey !== null) return false;
	instance.pendingCellKey = cellKey;
	instance.pendingFocusKey = cell.dataset.editFocusKey ?? cellKey;
	syncEmbedTablePendingCellState(cell, cellKey, instance);
	closeEmbedTableActivePicker(instance);
	let success = false;
	try {
		retainTablePropertyDraft(instance, cellKey, mutation);
		const outcome = await deps.updateFileProperty(task.operonId, tablePropertyUpdateRequest(task, field, cellValue, mutation)!);
		success = outcome === 'updated' || outcome === 'already-updated';
 if (success) retainTablePropertyDraft(instance, cellKey);
		if (outcome === 'conflict') new Notice(t('table', 'filePropertyConflict'));
		else if (!success) new Notice(t('notifications', 'taskSaveFailed'));
	} catch (error: unknown) {
		console.error('Operon: failed to update embedded Table file property', error);
		new Notice(t('notifications', 'taskSaveFailed'));
	} finally {
		if (instance.pendingCellKey === cellKey) instance.pendingCellKey = null;
		clearRenderedEmbedTablePendingCellState(instance, cellKey);
		queueEmbedTablePendingCellFocusRestore(instance);
	}
	return success;
}

function shouldUseEmbedTableIconOnlyColumn(column: TableColumn, settings: Pick<OperonSettings, 'keyMappings'>): boolean {
	return shouldUseTableIconOnlyColumn(column, settings);
}

function renderEmbedTableIconOnlyCell(
	cell: HTMLElement,
	task: IndexedTask,
	column: TableColumn,
	value: string,
	renderState: EmbeddedTableRenderState,
	deps: EmbedTableDeps,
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
	bindTableCompactAssigneeImage(icon, column.key, value, deps.app, task.primary.filePath, renderState.settings.assigneeImageProperty);
	if (locationVisual) {
		bindEmbedTableLocationMapPreviewTrigger(icon, deps, task, locationVisual, renderState);
	}
 const openingKey = column.key === 'source' ? 'taskInfo.source' : column.key;
 const summaryList = field?.type === 'list' || ['links', 'assignees', 'contexts'].includes(column.key);
 if (!summaryList && !isTableTaskMediaField(column.key) && column.key !== 'source' && isDesktopOpeningChip(openingKey, renderState.settings)) bindEmbedTableValueOpening(icon, cell, task, column.key, task.fieldValues[column.key] ?? value, deps);
	if (isTableTaskMediaField(column.key)) {
		const mediaValue = column.key === 'taskGallery'
			? parseTableTaskListValue(column.key, value)[0] ?? ''
			: value;
		if (!bindEmbedTableValueOpening(icon, cell, task, column.key, mediaValue, deps)) bindTableTaskMediaChipActivation(icon, column.key, mediaValue, {
			app: deps.app,
			sourcePath: task.primary.filePath,
		});
	}
	if ((isTaskIconColumn || isTaskDataTypeColumn) && canWriteEmbedTable(deps) && deps.onContextualAction) {
		bindTableTaskContextualHoverMenu(icon, {
			task,
			settings: renderState.settings,
			onContextualAction: deps.onContextualAction,
			isPinned: deps.isTaskPinned,
			isTracking: deps.isTaskTracking,
			hasSubtasks: deps.hasSubtasks,
		});
	}
	if (isTaskDataTypeColumn) {
		bindTableTaskDataTypeEditorOpen(icon, {
			task,
			onOpenTaskEditor: deps.openTaskEditor,
			onOpenTaskSource: deps.openTaskSource,
		});
	}
}

function bindEmbedTableLocationMapPreviewTrigger(
	trigger: HTMLElement,
	deps: EmbedTableDeps,
	task: IndexedTask,
	visual: TableLocationCellVisual,
	renderState: EmbeddedTableRenderState,
): void {
	const openPreview = (event: Event): void => {
		event.preventDefault();
		event.stopPropagation();
		openEmbedTableLocationMapPreview(deps, trigger, task, visual, renderState);
	};
	trigger.addEventListener('click', openPreview);
	trigger.addEventListener('keydown', event => {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		openPreview(event);
	});
}

function openEmbedTableLocationMapPreview(
	deps: EmbedTableDeps,
	anchor: HTMLElement,
	task: IndexedTask,
	visual: TableLocationCellVisual,
	renderState: EmbeddedTableRenderState,
): void {
	const instance = findEmbedTableInstance(anchor);
	if (instance) {
		closeEmbedTableActivePicker(instance);
	}
	showLocationMapPreview(
		deps.app,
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

function renderEmbedTableAdminCell(
	cell: HTMLElement,
	task: IndexedTask,
	column: TableColumn,
	renderState: EmbeddedTableRenderState,
	deps: EmbedTableDeps,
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
		const canWrite = canWriteEmbedTable(deps);
		cell.addClass('operon-table-task-icon-cell');
		renderTableTaskIconButton(cell, {
			task,
			settings: renderState.settings,
			workflowStatusIdentityIndex: renderState.valueResolver.workflowStatusIdentityIndex,
			readOnly: !canWrite,
			onStatusIconClick: canWrite ? deps.onStatusIconClick : undefined,
			onContextualAction: canWrite ? deps.onContextualAction : undefined,
			isPinned: deps.isTaskPinned,
			isTracking: deps.isTaskTracking,
			hasSubtasks: deps.hasSubtasks,
		});
		return;
	}
	if (column.key === TABLE_TASK_DATA_TYPE_COLUMN_KEY) {
		const canWrite = canWriteEmbedTable(deps);
		cell.addClass('operon-table-task-data-type-cell');
		renderTableTaskDataTypeButton(cell, {
			task,
			onOpenTaskEditor: deps.openTaskEditor,
			onOpenTaskSource: deps.openTaskSource,
			settings: renderState.settings,
			onContextualAction: canWrite ? deps.onContextualAction : undefined,
			isPinned: deps.isTaskPinned,
			isTracking: deps.isTaskTracking,
			hasSubtasks: deps.hasSubtasks,
		});
	}
}

function renderEmbedTableDurationCell(
	cell: HTMLElement,
	task: IndexedTask,
	column: TableColumn,
	value: string,
	renderState: EmbeddedTableRenderState,
	deps: EmbedTableDeps,
): void {
	const canEditSessions = canWriteEmbedTable(deps) && !!deps.addTaskSession && !!deps.editTaskSession;
	const cellKey = buildTableEditableCellKey(task, 'duration');
	const iconOnly = shouldUseEmbedTableIconOnlyColumn(column, renderState.settings);
	cell.addClass('operon-table-duration-cell');
	if (!canEditSessions) {
		cell.setAttribute('aria-readonly', 'true');
		if (iconOnly) {
			renderEmbedTableIconOnlyCell(cell, task, column, value, renderState, deps);
			return;
		}
		renderEmbedTableDurationFallbackValue(cell, value, renderState);
		return;
	}
	cell.addClass('is-editable');
	cell.dataset.editCellKey = cellKey;
	cell.tabIndex = 0;
	setAccessibleLabelWithoutTooltip(cell, `${getTableTaskFieldLabel('duration', renderState.settings)}. ${t('taskEditor', 'addSession')}`);
	syncEmbedTablePendingCellState(cell, cellKey, findEmbedTableInstance(cell));
	const openAdd = () => {
		const instance = findEmbedTableInstance(cell);
		if (!instance || instance.pendingCellKey !== null) return;
		closeEmbedTableActivePicker(instance);
		openEmbedTableAddTaskSessionModal(instance, deps, cell, task, cellKey);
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
		renderEmbedTableIconOnlyCell(cell, task, column, value, renderState, deps, { focusable: false });
		return;
	}
	if (resolveTableDurationDisplayMode(column) === 'total') {
		renderEmbedTableDurationFallbackValue(cell, value, renderState);
		return;
	}
	const sessions = getScopedTrackerSessions(task, deps.getTaskSessions?.(task.operonId) ?? []);
	if (sessions.length === 0) {
		renderEmbedTableDurationFallbackValue(cell, value, renderState);
	} else {
		const list = cell.createDiv('operon-table-duration-session-list');
		for (const session of [...sessions].sort((left, right) => left.start.localeCompare(right.start))) {
			renderEmbedTableDurationSessionChip(list, cell, task, session, cellKey, deps);
		}
	}
}

function renderEmbedTableDurationFallbackValue(
	cell: HTMLElement,
	value: string,
	renderState: EmbeddedTableRenderState,
): void {
	if (!value.trim()) {
		return;
	}
	const chip = cell.createSpan('operon-table-duration-like-chip operon-table-cell-chip operon-chip operon-live-preview-chip operon-inline-compact-chip operon-task-chip operon-chip-readonly');
	chip.setText(value);
}

function renderEmbedTableDurationSessionChip(
	container: HTMLElement,
	cell: HTMLElement,
	task: IndexedTask,
	session: TrackerSession,
	cellKey: string,
	deps: EmbedTableDeps,
): void {
	const chip = container.createEl('button', {
		cls: 'operon-table-duration-session-chip operon-table-duration-like-chip operon-table-cell-chip operon-chip operon-live-preview-chip operon-inline-compact-chip operon-task-chip operon-table-editable-chip',
		attr: {
			type: 'button',
		},
	});
	setAccessibleLabelWithoutTooltip(chip, t('taskEditor', 'editSession'));
	chip.setText(formatDurationHuman(session.durationSeconds));
	chip.addEventListener('click', event => {
		event.preventDefault();
		event.stopPropagation();
		const instance = findEmbedTableInstance(cell);
		if (!instance || instance.pendingCellKey !== null) return;
		closeEmbedTableActivePicker(instance);
		openEmbedTableEditTaskSessionModal(instance, deps, cell, task, session, cellKey);
	});
}

function decorateEmbedTableEditableTaskCell(
	cell: HTMLElement,
	task: IndexedTask,
	key: string,
	value: string,
	renderState: EmbeddedTableRenderState,
	deps: EmbedTableDeps,
	editable: boolean,
): void {
	const canEdit = editable && canWriteEmbedTable(deps);
	const parentTaskId = key === 'parentTask' ? (task.fieldValues['parentTask'] ?? '').trim() : '';
	const parentExists = !!parentTaskId && !!deps.indexer.getTask(parentTaskId);
	const canOpenParentTask = !Platform.isDesktopApp && resolveTableParentTaskActivation({
		parentTaskId,
		parentExists,
		canOpenEditor: true,
		canOpenSource: true,
		sourceModifier: false,
	}) === 'editor';
	if (!canEdit && !canOpenParentTask) {
		cell.setAttribute('aria-readonly', 'true');
		return;
	}
	const instance = findEmbedTableInstance(cell);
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
	if (canEdit) syncEmbedTablePendingCellState(cell, cellKey, instance);
	const field = getTableTaskField(key, renderState.settings);
	const editRoute = resolveTableTaskTextEditRoute(field, value);
	const openPicker = () => {
		const activeInstance = findEmbedTableInstance(cell);
		if (!activeInstance || activeInstance.pendingCellKey !== null) return;
		if (editRoute === 'popover') {
			openEmbedTableInlineTextPopover(activeInstance, deps, cell, task, key, value, fieldLabel, cellKey, key, true);
			return;
		}
		closeEmbedTableActivePicker(activeInstance);
		const allTasks = deps.indexer.getAllTasks();
		const closePicker = openTaskFieldPicker({
			app: deps.app,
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
				openEmbedTableInlineTextPopover(activeInstance, deps, cell, task, key, rawValue, fieldLabel, cellKey, key, true, true);
				return activeInstance.activePickerClose ?? (() => {});
			},
			onCommit: payload => {
				const normalizedPayload = normalizeTablePickerPayload(payload);
				if (Object.keys(normalizedPayload).length === 0) return;
				void commitEmbedTableCellUpdate(activeInstance, deps, cell, task, key, cellKey, normalizedPayload);
			},
			onOpenNote: () => {
				deps.openTaskEditor(task.operonId);
			},
			onClose: () => {
				if (activeInstance.activePickerClose === closePicker) {
					activeInstance.activePickerClose = null;
					activeInstance.keepActivePickerOnRender = false;
				}
			},
		});
		if (!closePicker) return;
		activeInstance.keepActivePickerOnRender = true;
		activeInstance.activePickerClose = closePicker;
	};
 if (canEdit) embedTableCellOpeners.set(cell, openPicker);
	if (key === 'parentTask' && !Platform.isDesktopApp) {
		bindTableParentTaskCellActivation(cell, {
			parentTaskId,
			parentExists,
			canOpenEditor: true,
			canOpenSource: true,
			isSourceModifier: isTaskSourceOpenModifierClick,
			shouldIgnoreTarget: target => isCompactTaskMarkdownLinkEventTarget(target, cell),
			onOpenPicker: openPicker,
			onOpenEditor: deps.openTaskEditor,
			onOpenSource: deps.openTaskSource,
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

async function commitEmbedTableCellUpdate(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	cell: HTMLElement,
	task: IndexedTask,
	key: string,
	cellKey: string,
	payload: Record<string, string>,
	options: { showFailureNotice?: boolean } = {},
): Promise<boolean> {
	const showFailureNotice = options.showFailureNotice !== false;
	if (!canWriteEmbedTable(deps)) return false;
	if (instance.pendingCellKey !== null) return false;
	instance.pendingCellKey = cellKey;
	instance.pendingFocusKey = cell.dataset.editFocusKey ?? cellKey;
	syncEmbedTablePendingCellState(cell, cellKey, instance);
	closeEmbedTableActivePicker(instance);
	let success = false;
	try {
		const wrote = await deps.updateTaskFields?.(task.operonId, payload);
		if (wrote === false) {
			if (showFailureNotice) new Notice(t('notifications', 'taskSaveFailed'));
		} else {
			success = true;
		}
	} catch (error: unknown) {
		console.error('Operon: failed to update embedded table task cell', {
			operonId: task.operonId,
			key,
			error: error instanceof Error ? error.message : String(error),
		});
		if (showFailureNotice) new Notice(t('notifications', 'taskSaveFailed'));
	} finally {
		if (instance.pendingCellKey === cellKey) {
			instance.pendingCellKey = null;
		}
		clearRenderedEmbedTablePendingCellState(instance, cellKey);
		queueEmbedTablePendingCellFocusRestore(instance);
	}
	return success;
}

function openEmbedTableAddTaskSessionModal(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	cell: HTMLElement,
	task: IndexedTask,
	cellKey: string,
): void {
	new TrackerSessionEditModal(deps.app, {
		title: t('taskEditor', 'addSession'),
		contextTitle: task.description || task.operonId,
		taskNote: buildEmbedTrackerSessionTaskNoteOptions(deps, task),
		onSave: async (start, end) => {
			await commitEmbedTableSessionCellUpdate(instance, deps, cell, cellKey, async () => {
				const wrote = await deps.addTaskSession?.(task.operonId, start, end);
				return wrote !== false;
			});
		},
	}).open();
}

function openEmbedTableEditTaskSessionModal(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	cell: HTMLElement,
	task: IndexedTask,
	session: TrackerSession,
	cellKey: string,
): void {
	new TrackerSessionEditModal(deps.app, {
		title: t('taskEditor', 'editSession'),
		taskNote: buildEmbedTrackerSessionTaskNoteOptions(deps, task),
		...buildTrackerSessionEditContext({
			taskLabel: task.description || session.task.description || session.operonId,
			start: session.start,
			end: session.end,
		}),
		initialStart: session.start,
		initialEnd: session.end,
		onSave: async (start, end) => {
			await commitEmbedTableSessionCellUpdate(instance, deps, cell, cellKey, async () => {
				const wrote = await deps.editTaskSession?.(session, start, end);
				return wrote !== false;
			});
		},
		onDelete: deps.deleteTaskSession
			? async () => {
				await commitEmbedTableSessionCellUpdate(instance, deps, cell, cellKey, async () => {
					const deleted = await deps.deleteTaskSession?.(session);
					return deleted !== false;
				});
			}
			: undefined,
	}).open();
}

function buildEmbedTrackerSessionTaskNoteOptions(
	deps: EmbedTableDeps,
	task: IndexedTask,
): TrackerSessionTaskNoteOptions {
	const settings = deps.getSettings();
	return {
		operonId: task.operonId,
		sourcePath: task.primary.filePath,
		initialValue: task.fieldValues['note'] ?? '',
		taskDescription: task.description,
		taskColor: normalizeTaskFieldColor(task.fieldValues['taskColor']),
		icon: getConfiguredKeyMappingIcon('note', settings.keyMappings) || 'notebook-pen',
		onCommit: value => deps.updateTaskFields?.(task.operonId, { note: value }) ?? false,
	};
}

async function commitEmbedTableSessionCellUpdate(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	cell: HTMLElement,
	cellKey: string,
	operation: () => Promise<boolean>,
): Promise<void> {
	if (!canWriteEmbedTable(deps)) return;
	if (instance.pendingCellKey !== null) return;
	instance.pendingCellKey = cellKey;
	instance.pendingFocusKey = cell.dataset.editFocusKey ?? cellKey;
	syncEmbedTablePendingCellState(cell, cellKey, instance);
	try {
		const wrote = await operation();
		if (wrote === false) {
			new Notice(t('notifications', 'taskSaveFailed'));
		}
	} catch (error: unknown) {
		console.error('Operon: failed to update embedded table tracker session', {
			error: error instanceof Error ? error.message : String(error),
		});
		new Notice(t('notifications', 'taskSaveFailed'));
	} finally {
		if (instance.pendingCellKey === cellKey) {
			instance.pendingCellKey = null;
		}
		clearRenderedEmbedTablePendingCellState(instance, cellKey);
		queueEmbedTablePendingCellFocusRestore(instance);
	}
}

function syncEmbedTablePendingCellState(
	cell: HTMLElement,
	cellKey: string,
	instance: EmbedTableInstance | null,
): void {
	const pending = instance?.pendingCellKey === cellKey;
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

function clearRenderedEmbedTablePendingCellState(instance: EmbedTableInstance, cellKey: string): void {
	for (const cell of Array.from(instance.el.querySelectorAll<HTMLElement>('.operon-table-cell.is-pending'))) {
		if (cell.dataset.editCellKey !== cellKey) continue;
		syncEmbedTablePendingCellState(cell, cellKey, instance);
	}
}

function restoreEmbedTablePendingCellFocus(instance: EmbedTableInstance): void {
	if (!instance.currentRenderState) return;
	const cellKey = instance.pendingFocusKey;
	if (!cellKey) return;
	instance.pendingFocusKey = null;
	const cell = findTableEditableCellByFocusKey(
		Array.from(instance.el.querySelectorAll<HTMLElement>('.operon-table-cell.is-editable')),
		cellKey,
	);
	(cell?.querySelector<HTMLElement>('.operon-table-file-property-checkbox')
		?? cell
		?? instance.horizontalScrollerEl
		?? instance.bodyScrollerEl)?.focus();
}

function queueEmbedTablePendingCellFocusRestore(instance: EmbedTableInstance): void {
	getOwnerWindow(instance.el).requestAnimationFrame(() => {
		restoreEmbedTablePendingCellFocus(instance);
	});
}

function closeEmbedTableActivePicker(instance: EmbedTableInstance): void {
	const close = instance.activePickerClose;
	if (!close) {
		instance.keepActivePickerOnRender = false;
		instance.retainActivePickerOnScroll = false;
		return;
	}
	const preserveUntilClose = instance.keepActivePickerOnRender;
	close();
	if (preserveUntilClose) return;
	if (instance.activePickerClose !== close) return;
	instance.activePickerClose = null;
	instance.keepActivePickerOnRender = false;
	instance.retainActivePickerOnScroll = false;
}

function findEmbedTableInstance(element: HTMLElement): EmbedTableInstance | null {
	for (const instance of activeTableEmbeds) {
		if (instance.el.contains(element)) return instance;
	}
	return null;
}

function renderEmbedTableInlineTextCell(
	cell: HTMLElement,
	task: IndexedTask,
	column: TableColumn,
	value: string,
	renderState: EmbeddedTableRenderState,
	deps: EmbedTableDeps,
): void {
	const key = column.key;
	const editable = isEditableTableTaskFieldKey(key, renderState.settings) && canWriteEmbedTable(deps);
	const instance = findEmbedTableInstance(cell);
	const cellKey = buildTableEditableCellKey(task, key);
	const { payloadKey, editValue } = resolveTableTaskTextEditTarget(task, key, value, renderState.settings.fileTaskDisplayTitleEnabled);
	const showIconOnly = shouldUseEmbedTableIconOnlyColumn(column, renderState.settings);
	const canOpenTextPopover = editable && !!instance;
	if (canOpenTextPopover) {
		cell.addClass('is-editable');
		cell.dataset.editCellKey = cellKey;
		cell.tabIndex = 0;
		syncEmbedTablePendingCellState(cell, cellKey, instance);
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
 if (canOpenTextPopover && instance) embedTableCellOpeners.set(cell, () => openEmbedTableInlineTextPopover(instance, deps, cell, task, column.key, editValue, fieldLabel, cellKey, payloadKey));
	renderTableDescriptionCellContent(cell, {
  ...(Platform.isDesktopApp ? { bindLink: (anchor, link) => bindTableMarkdownOpening(anchor, link, key === 'note' ? 'note' : 'description', embedTableOpeningContext(cell, task, deps)) } : {}),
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
			app: deps.app,
			sourcePath: task.primary.filePath,
		},
		onOpen: canOpenTextPopover && instance
			? () => openEmbedTableInlineTextPopover(instance, deps, cell, task, column.key, editValue, fieldLabel, cellKey, payloadKey)
			: undefined,
	});
}

function openEmbedTableInlineTextPopover(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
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
	if (instance.pendingCellKey !== null) return;
	const editsTitle = payloadKey === 'fileTaskDisplayTitle';
	if (editsTitle) allowEmptyCommit = true;
	closeEmbedTableActivePicker(instance);
	let closeTextPopover: (() => void) | null = null;
	const releaseTextPopoverOwnership = (): boolean => {
		if (instance.activePickerClose !== closeTextPopover) return false;
		instance.activePickerClose = null;
		instance.keepActivePickerOnRender = false;
		return true;
	};
	const commitValue = async (nextValue: string): Promise<boolean> => {
			const owned = releaseTextPopoverOwnership();
		const success = await commitEmbedTableCellUpdate(instance, deps, cell, task, key, cellKey, { [payloadKey]: nextValue }, {
				showFailureNotice: false,
			});
			if (success === false && closeTextPopover && owned) {
				instance.activePickerClose = closeTextPopover;
				instance.keepActivePickerOnRender = true;
			}
			return success;
		};
	const stableAnchor = snapshotFloatingRectAnchor(cell);
	closeTextPopover = key === 'note'
		? showTaskNotePopover({
			app: deps.app,
			anchor: stableAnchor,
			operonId: task.operonId,
			sourcePath: task.primary.filePath,
			lifecycleOwner: instance.el,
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
			app: deps.app,
			anchor: stableAnchor,
			title: fieldLabel,
			subtitle: task.description || formatTableTaskSource(task),
			subtitlePresentation: 'compact-markdown',
			initialValue: value,
			allowEmptyCommit,
			taskColor: normalizeTaskFieldColor(task.fieldValues['taskColor']),
			sessionKey: `embed-table-text:${task.operonId}:${key}`,
			lifecycleOwner: instance.el,
			editor: {
				kind: 'compact-markdown', openLinksInLightbox: key === 'description',
				textPolicy: preserveLineBreaks ? 'task-note' : 'single-line',
				sourcePath: task.primary.filePath,
			},
			onCommit: commitValue,
			...(editsTitle ? { onAfterCommit: createFileTaskTitleAfterCommit(task, deps) } : {}),
			onClose: releaseTextPopoverOwnership,
			onFocusReturn: () => {
				if (cell.isConnected) cell.focus();
			},
		});
	instance.activePickerClose = closeTextPopover;
	instance.keepActivePickerOnRender = true;
}

const embedTableCellOpeners = new WeakMap<HTMLElement, () => void>();
function embedTableOpeningContext(cell: HTMLElement, task: IndexedTask, deps: EmbedTableDeps): TableOpeningContext {
 return {
  app: deps.app, getSettings: () => deps.getSettings(),
  getTask: () => deps.indexer.getTask(task.operonId),
  getTaskById: id => deps.indexer.getTask(id), getAllTasks: () => deps.indexer.getAllTasks(),
  canActivate: () => {
   const instance = findEmbedTableInstance(cell);
   return cell.isConnected && !!instance && instance.pendingCellKey === null && !instance.ganttInteraction?.isPending(task.operonId);
  },
  picker: () => null, onPicker: () => embedTableCellOpeners.get(cell)?.(),
 };
}
function bindEmbedTableValueOpening(chip: HTMLElement, cell: HTMLElement, task: IndexedTask, key: string, rawValue: string, deps: EmbedTableDeps): boolean {
 return bindTableTaskOpening(chip, key, rawValue, embedTableOpeningContext(cell, task, deps));
}

function renderEmbedTableSourceCell(
	cell: HTMLElement,
	task: IndexedTask,
	column: TableColumn,
	value: string,
	renderState: EmbeddedTableRenderState,
	deps: EmbedTableDeps,
): void {
	const fullSource = formatTableTaskSource(task);
	if (shouldUseEmbedTableIconOnlyColumn(column, renderState.settings)) {
		cell.addClass('is-editable');
		cell.tabIndex = 0;
		setAccessibleLabelWithoutTooltip(cell, t('table', 'openSource', { source: fullSource }));
		renderEmbedTableIconOnlyCell(cell, task, column, fullSource, renderState, deps, { focusable: false });
  if (Platform.isDesktopApp) {
   bindEmbedTableValueOpening(cell, cell, task, 'source', '', deps);
   return;
  }
		const openSource = (): void => deps.openTaskSource(task.operonId);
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
 if (bindEmbedTableValueOpening(button, cell, task, 'source', '', deps)) return;
	button.addEventListener('click', event => {
		event.preventDefault();
		event.stopPropagation();
		deps.openTaskSource(task.operonId);
	});
}

function renderEmbedTableEmptyState(root: HTMLElement, searchEmpty: boolean): void {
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

function scheduleEmbedTableVisibleRowsRender(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	reason: TableVisibleRowsRenderReason = 'required',
): void {
	const admission = resolveTableVisibleRowsRenderAdmission({
		reason,
		hasPendingFrame: instance.visibleRowsFrame !== null,
		retainedRangeCovered: instance.visibleRowsFrame === null
			&& reason === 'vertical-scroll'
			&& canRetainEmbedTableVisibleRowsForCurrentScroll(instance),
	});
	if (admission === 'coalesce') {
		instance.scrollPerformance.recordScheduleRequest(false);
		return;
	}
	if (admission === 'skip-covered') {
		instance.scrollPerformance.recordScheduleRequest(false);
		instance.scrollPerformance.recordCounter('virtualWindowRetentions');
		instance.scrollPerformance.recordCounter('renderScheduleSkipsCovered');
		return;
	}
	instance.scrollPerformance.recordScheduleRequest(true);
	instance.visibleRowsFrame = window.requestAnimationFrame(() => {
		instance.visibleRowsFrame = null;
		const perfStartedAt = instance.scrollPerformance.beginRafRun();
		try {
			renderEmbedTableVisibleRows(instance, deps);
		} finally {
			instance.scrollPerformance.endRafRun(perfStartedAt);
		}
	});
}

function canRetainEmbedTableVisibleRowsForCurrentScroll(instance: EmbedTableInstance): boolean {
	const scroller = instance.bodyScrollerEl;
	if (
		!instance.currentRenderState
		|| !scroller
		|| instance.lastRenderedRangeKey === null
		|| instance.ganttRenderInvalidated
		|| instance.retainedVirtualRangeIdentity !== instance.currentRenderState
	) return false;
	return isTableScrollTopWithinRetainedCoverage(instance.retainedVirtualCoverage, scroller.scrollTop);
}

function shouldDeferEmbedMobileVisibleRows(instance: EmbedTableInstance): boolean {
	return isMobileTableTextInputFocused(instance.el);
}

function bindEmbedMobileViewport(instance: EmbedTableInstance, deps: EmbedTableDeps, root: HTMLElement): void {
	cleanupEmbedMobileViewport(instance);
	instance.mobileViewportCleanup = bindMobileTableViewport(root, () => {
		if (!instance.el.isConnected || instance.el.offsetParent === null) return;
		instance.lastRenderedRangeKey = null;
		if (shouldDeferEmbedMobileVisibleRows(instance)) {
			instance.pendingMobileTextInputRender = true;
			return;
		}
		flushEmbedMobileDeferredVisibleRows(instance, deps);
		scheduleEmbedTableVisibleRowsRender(instance, deps);
	});
}

function cleanupEmbedMobileViewport(instance: EmbedTableInstance): void {
	instance.mobileViewportCleanup?.();
	instance.mobileViewportCleanup = null;
}

function flushEmbedMobileDeferredVisibleRows(instance: EmbedTableInstance, deps: EmbedTableDeps): void {
	if (shouldDeferEmbedMobileVisibleRows(instance)) return;
	const shouldRender = instance.pendingMobileTextInputRender
		&& !!instance.bodyCanvasEl?.isConnected
		&& instance.el.isConnected;
	instance.pendingMobileTextInputRender = false;
	if (!shouldRender) return;
	instance.lastRenderedRangeKey = null;
	scheduleEmbedTableVisibleRowsRender(instance, deps);
}

function updateEmbedTableToolbarHeight(root: HTMLElement, toolbar: HTMLElement): void {
	const toolbarRectHeight = toolbar.getBoundingClientRect().height;
	const toolbarHeight = Math.ceil(toolbarRectHeight || toolbar.offsetHeight || 44);
	root.style.setProperty('--operon-table-embed-toolbar-height', `${toolbarHeight}px`);
}

function observeEmbedTableBodyResize(
	instance: EmbedTableInstance,
	deps: EmbedTableDeps,
	root: HTMLElement,
	shell: HTMLElement,
	bodyScroller: HTMLElement,
	toolbar: HTMLElement,
): void {
	cleanupEmbedTableResizeObserver(instance);
	const ownerWindow = getOwnerWindow(bodyScroller) as unknown as { ResizeObserver?: EmbedTableResizeObserverConstructor };
	const ResizeObserverCtor = ownerWindow.ResizeObserver;
	if (!ResizeObserverCtor) return;
	const observer = new ResizeObserverCtor(() => {
		updateEmbedTableToolbarHeight(root, toolbar);
		const timelineScroller = instance.ganttTimelineBodyScrollerEl;
		if (
			instance.ganttSession.enabled
			&& timelineScroller
			&& resolveTableGanttViewportRenderWidth(
				timelineScroller.clientWidth,
				instance.ganttSession.timelineInitialized,
			) === null
		) {
			instance.ganttSession.timelineViewportRestorePending = true;
			return;
		}
		instance.lastRenderedRangeKey = null;
		scheduleEmbedTableVisibleRowsRender(instance, deps);
	});
	observer.observe(toolbar);
	observer.observe(shell);
	observer.observe(bodyScroller);
	instance.resizeObserverCleanup = () => {
		observer.disconnect();
	};
}

function cleanupEmbedTableResizeObserver(instance: EmbedTableInstance): void {
	instance.resizeObserverCleanup?.();
	instance.resizeObserverCleanup = null;
}

function cleanupEmbedTableToolbarLayout(instance: EmbedTableInstance): void {
	instance.toolbarLayoutCleanup?.();
	instance.toolbarLayoutCleanup = null;
}

function handleEmbedTableWidthGeometryChange(instance: EmbedTableInstance, deps: EmbedTableDeps): void {
	cleanupTableHeaderActiveResize(instance.headerInteractionState);
	closeEmbedTableActivePicker(instance);
	closeFloatingPanelsForRoot(instance.el);
	closeIconOnlyChipPreviewsForRoot(instance.el);
	instance.lastRenderedRangeKey = null;
	scheduleEmbedTableVisibleRowsRender(instance, deps);
}

function restoreEmbedTableSearchFocus(
	instance: EmbedTableInstance,
	input: HTMLInputElement | null | undefined,
	shouldRestore: boolean,
	selectionStart: number | null,
	selectionEnd: number | null,
): void {
	const pending = instance.pendingSearchFocus;
	if (!shouldRestore && !pending) return;
	const searchInput = input?.isConnected
		? input
		: instance.el.querySelector<HTMLInputElement>('.operon-table-search-input');
	if (!searchInput) return;
	const start = pending?.start ?? selectionStart;
	const end = pending?.end ?? selectionEnd;
	instance.pendingSearchFocus = null;
	searchInput.focus({ preventScroll: true });
	if (start === null || end === null) return;
	try {
		searchInput.setSelectionRange(start, end);
	} catch {
		// Search focus is enough when a browser/theme rejects selection restoration.
	}
}

function closeEmbedTableTransientUi(
	root: HTMLElement,
	options: { preserveSearchFocus?: boolean; preserveFloatingPanels?: boolean } = {},
): void {
	const activeElement = root.ownerDocument.activeElement;
	if (!options.preserveSearchFocus
		&& activeElement?.matches('.operon-table-search-input')
		&& root.contains(activeElement)) {
		(activeElement as HTMLInputElement).blur();
	}
	if (!options.preserveFloatingPanels) closeFloatingPanelsForRoot(root);
	closeIconOnlyChipPreviewsForRoot(root);
}

function renderTableEmbedError(el: HTMLElement, message: string): void {
	el.empty();
	const root = el.createDiv('operon-table-embed-error');
	const iconEl = root.createSpan('operon-table-title-icon');
	setIcon(iconEl, 'triangle-alert');
	root.createSpan({ text: message });
}
