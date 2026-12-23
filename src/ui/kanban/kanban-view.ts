import { localWeekNumbering } from '../../core/periodic-note-path';
import { SurfacePropertyValueDrop } from '../surface-property-value-drop';
import type { PropertyPoolPanelState } from '../surface-property-value-pool';
import { startKanbanPoolDrag, type KanbanPoolTarget } from './kanban-pool-drag';
import { KanbanPools, type KanbanPoolServices } from './kanban-pools';
import { kanbanAxisReason, kanbanCustomPropertyConflict, kanbanCellPlanPreview } from './kanban-axis-labels';
import { queryKanbanAxisBoard, getKanbanAutoCollapse, kanbanTaskMatchesCell, projectKanbanStatusIcon, type KanbanBoardData, type KanbanColumn, type KanbanLane, type KanbanBoardOverlay } from '../../systems/kanban-board';
import { createKanbanPropertyAccess } from '../../core/kanban-axis-properties';
import { getNativePropertyIndex } from '../../indexer/native-property-index';
import { kanbanAxisScope, normalizeKanbanAxisLeafState } from '../../systems/kanban-axis-state';
import { parseKanbanCellKey } from '../../systems/kanban-query';
import { hasFloatingPanelForRoot } from '../field-pickers/common';
import { KanbanCellViewport } from './kanban-cell-viewport';
import { resolveKanbanAxes } from '../../core/kanban-axis-model';
import { taskDescriptionOpening } from '../task-text-link-opening';
import { localToday } from '../../core/local-time';
import { splitTaskListValue } from '../../core/task-field-patch';
import { registerFilterDayRefresh } from '../../core/filter-day-refresh';
import { showFilterSetPicker } from '../filter-set-picker';
import { getTaskIconActionLabel } from '../../core/task-icon-action';
import { getTaskDisplayTitle } from '../../core/task-display-title';
import { ItemView, Notice, Platform, setIcon, TFile, WorkspaceLeaf } from 'obsidian';
import { getSchemePalette, isLightScheme } from '../appearance-schemes';
import { OperonIndexer } from '../../indexer/indexer';
import { PinnedCache } from '../../storage/pinned-cache';
import { IndexedTask } from '../../types/fields';
import {
	areKanbanLeafStatesEqual,
	KanbanCellActionContext,
	KanbanDropContext,
	KanbanLeafState,
	KanbanPreset,
	KanbanViewCallbacks,
	KANBAN_COLLAPSED_COLUMN_WIDTH_PX,

	hasManualKanbanSorting,

	resolveKanbanEffectiveSorting,
} from '../../types/kanban';
import {
	resolveContextualMenu,
	type ContextualMenuActionId,
	type ContextualMenuContext,
	type ResolvedContextualMenuAction,
} from '../../core/contextual-menu-engine';
import { bindContextualHoverMenuTrigger, ContextualHoverMenuController } from '../contextual-hover-menu';
import { resolveContextualHoverMenuPosition } from '../contextual-hover-menu-position';
import { findStatusDef, Pipeline } from '../../types/pipeline';
import {
	FilterSet,
	OperonSettings,
	KANBAN_CELL_HEIGHT_OPTIONS,
	KANBAN_COLUMN_WIDTH_OPTIONS,
	resolveKanbanPresetLayout,
	normalizeKanbanCellHeightPx,
	resolveTaskDisplayIcon,
	TaskFinderDefaultScopeKey,
} from '../../types/settings';
import { getCurrentLang, t } from '../../core/i18n';
import { isSpecialDynamicFilterSet } from '../../core/dynamic-file-task-filter';
import {
	normalizeTaskFieldColor,
	resolveTaskColorSourceForTask,
	resolveTaskStatusIconColorForTask,
} from '../../core/task-color-source';
import { getConfiguredKeyMappingIcon } from '../../core/key-mapping-icons';
import { bindPropertyIcon } from '../property-icon-presentation';
import { filterTasksForDisplay as filterTasksForCalendar } from '../../core/filter-display';
import { stripFilterViewOnlyOptions } from '../../systems/calendar-filter-materialization';
import {
	buildKanbanTaskComparator,
	buildKanbanCellKey,

	KANBAN_NO_VALUE_KEY,
} from '../../systems/kanban-query';
import {
	KanbanDragInteractionGate,
	KanbanDropPersistenceGate,
	classifyKanbanDropCallbackSettlement,
	shouldSuppressKanbanGestureClick,
} from '../../systems/kanban-drag-interaction';
import {
	buildKanbanDropBoardSignature,
 kanbanPoolSourceSignature,
	buildKanbanDropFailureDiagnostic,
	KanbanCardOperationRegistry,
	resolveKanbanDropNoticeKey,
} from '../../systems/kanban-drop-transaction';
import {
	buildWorkflowStatusIdentityIndex,
	type WorkflowStatusIdentityIndex,
} from '../../core/workflow-status-identity';
import {
	KANBAN_OPTIMISTIC_MOVE_TTL_MS,
	KanbanOptimisticMove,
	shouldApplyImmediateKanbanCardDrop,
} from '../../systems/kanban-optimistic-move';
import {
	buildProjectSearchCandidates,
	ProjectSearchCandidate,
	ProjectSearchMode,
	resolveProjectSearchVisibleTaskIds,
} from '../../systems/task-search';
import { asHTMLElement, createOwnerElement, getOwnerBody, getOwnerDocument, getOwnerWindow } from '../../core/dom-compat';
import { localNow } from '../../core/local-time';
import { bindOperonHoverTooltip, cleanupOperonHoverTooltips, showOperonPointerTooltip } from '../operon-hover-tooltip';
import { renderRelatedViewsLauncher } from '../related-views';
import { setAccessibleLabelWithoutTooltip } from '../accessibility-label';
import { bindTaskTitleLinkPreview } from '../compact-chip-link-preview';
import { renderCompactNotePreview, renderCompactTaskMarkdown } from '../compact-task-markdown-renderer';
import {
	isPrimaryTouchLikePointer,
	isTouchLikePointer,
	resolveTouchDragIntent,
	TouchDragSessionFence,
} from '../touch-drag-session';
import { isTaskSourceOpenModifierClick } from '../task-source-open-modifier';
import { showTaskNotePopover } from '../task-note-action';
import {
	buildKanbanTaskChipRow,
	getKanbanTaskChipLocationSignature,
} from './kanban-task-chips';
import {
	createCompactTaskLookup,
	type CompactTaskLookupContext,
} from '../compact-task-layout';
import {
	buildTaskProgressTracks,
	renderTaskProgressHorizontalTrack,
	resolveTaskProgressDescendantSummary,
	type TaskProgressDescendantSummary,
	type TaskProgressTrack,
} from '../task-progress-tracks';
import { getKanbanPresetPickerLabel, showKanbanPresetPicker } from './kanban-preset-picker';
import { getFavoriteKanbanPresets, resolveKanbanPresetPickerButtonState } from './kanban-preset-visibility';
import {
	buildPresetFilterUsageTooltip,
	createUniquePresetFilterName,
	showPresetFilterPopover,
} from '../preset-filter-popover';
import {
	applyTaskSearchBoxShortcutCommand,
	cloneTaskSearchBoxScopeState,
	getTaskSearchBoxRecentModifiedCutoff,
	isDefaultKanbanSearchBoxScope,
	KANBAN_SEARCH_BOX_DEFAULT_SCOPE,
	matchesTaskSearchBoxScope,
	resolveTaskSearchBoxTextQuery,
	TaskSearchBoxScopeState,
	toggleTaskSearchBoxScope,
} from '../task-search-box-integration';
import { getTableFilePropertyIndex } from '../table/table-file-property';
import { resolveKanbanCardImageReference } from '../../core/kanban-card-image-source';
import {
	SEARCH_SCOPE_CONTROL_GROUPS,
	hasTaskSearchScopeFilters,
	renderParentSearchDropdown,
	renderSearchScopePopover,
	syncSearchScopeControlWrapClasses,
	updateSearchParentHighlight,
	type SearchParentSelection,
	type SearchParentUiState,
	type SearchScopeControlClassNames,
} from '../search-scope-controls';
import {
	buildKanbanTaskStableSignature,
	buildKanbanTaskVolatileSignature,
	KanbanTaskSignatureIndex,
	KANBAN_TRACKER_FIELD_KEYS,
} from '../../systems/kanban-render-signature';
import {
	KanbanCellScrollAnchor,
	KanbanViewportContentAnchor,
	matchesKanbanProgrammaticScrollState,
	resolveKanbanCellAnchorScrollTop,
	resolveKanbanCellInitialRenderLimit,
	resolveKanbanCellScrollRestore,
	resolveKanbanDropLaneAnchorScroll,
	resolveKanbanViewportScrollCompensation,
	resolveKanbanViewportAnchorScroll,
	shouldReleaseKanbanViewportScrollCompensation,
} from '../../systems/kanban-cell-materialization';

export const KANBAN_VIEW_TYPE = 'operon-kanban-view';
const KANBAN_CARD_RENDER_BATCH_SIZE = 10;
const KANBAN_SEARCH_MIN_QUERY_LENGTH = 2;
const KANBAN_MOBILE_LAYOUT_MEDIA_QUERY = '(hover: none) and (pointer: coarse)';
const KANBAN_MOBILE_SWIMLANE_SCROLL_LEFT_THRESHOLD_PX = 8;
const KANBAN_PHONE_TOOLBAR_MAX_WIDTH_PX = 720;
const KANBAN_MOBILE_DRAG_EDGE_SNAP_ZONE_PX = 56;
const KANBAN_MOBILE_DRAG_EDGE_SNAP_COOLDOWN_MS = 420;
const KANBAN_MOBILE_DRAG_EDGE_SNAP_EPSILON_PX = 12;
const KANBAN_MOBILE_DRAG_VERTICAL_SCROLL_EDGE_PX = 64;
const KANBAN_MOBILE_DRAG_VERTICAL_SCROLL_MIN_STEP_PX = 4;
const KANBAN_MOBILE_DRAG_VERTICAL_SCROLL_MAX_STEP_PX = 18;
const KANBAN_MOBILE_CARD_LONG_PRESS_MS = 260;
const KANBAN_MOBILE_CARD_SCROLL_INTENT_PX = 10;
const KANBAN_MOBILE_CARD_HORIZONTAL_SCROLL_INTENT_PX = 5;
const KANBAN_MOBILE_CARD_CLICK_SUPPRESSION_MS = 350;
const KANBAN_MOBILE_CARD_SCROLL_SNAP_SETTLE_MS = 420;
const KANBAN_CELL_SCROLL_RESTORE_TTL_MS = 2000;
const KANBAN_CELL_SCROLL_ANCHOR_MAX_CARDS = 4;
const KANBAN_VIEWPORT_ANCHOR_MAX_ITEMS = 3;
const KANBAN_VIEWPORT_ANCHOR_MIN_SETTLE_MS = 140;
const KANBAN_PROGRAMMATIC_SCROLL_EVENT_WINDOW_MS = 120;
const KANBAN_VIEWPORT_ANCHOR_STABLE_PASSES = 2;
const KANBAN_VIEWPORT_ANCHOR_TTL_MS = 2000;
const KANBAN_SEARCH_BOX_DISABLED_KEYS = new Set<TaskFinderDefaultScopeKey>();
const KANBAN_LANE_COLUMN_MIN_WIDTH_PX = 96;
const KANBAN_SEARCH_REFRESH_DEBOUNCE_MS = 150;
const KANBAN_ESTIMATED_CARD_HEIGHT_PX = 72;
const KANBAN_ESTIMATED_CARD_GAP_PX = 8;
const KANBAN_LANE_COLUMN_MAX_WIDTH_PX = 192;
const KANBAN_SEARCH_SCOPE_GROUPS = SEARCH_SCOPE_CONTROL_GROUPS;
const KANBAN_SEARCH_SCOPE_CONTROL_CLASSES: SearchScopeControlClassNames = {
	popover: 'operon-kanban-search-scope-popover',
	tools: 'operon-kanban-search-scope-tools',
	group: 'operon-kanban-search-scope-group',
	button: 'operon-kanban-search-scope-button',
	selectedParent: 'operon-kanban-search-selected-parent',
	selectedParentLabel: 'operon-kanban-search-selected-parent-label',
	selectedParentClear: 'operon-kanban-search-selected-parent-clear',
	dropdown: 'operon-kanban-parent-search-dropdown',
	empty: 'operon-kanban-parent-search-empty',
	item: 'operon-kanban-parent-search-item',
	itemName: 'operon-kanban-parent-search-item-name',
	itemMeta: 'operon-kanban-parent-search-item-meta',
};

const isKanbanMobilePlatform = (): boolean => Platform.isMobile
	|| Platform.isMobileApp
	|| Platform.isPhone
	|| Platform.isTablet;

function clampKanbanLaneColumnWidth(widthPx: number): number {
	return Math.min(KANBAN_LANE_COLUMN_MAX_WIDTH_PX, Math.max(KANBAN_LANE_COLUMN_MIN_WIDTH_PX, widthPx));
}

function formatKanbanSwimlaneDisplayLabel(rawLabel: string): string {
	const trimmed = rawLabel.trim();
	const match = /^!?\[\[([^\]]+)\]\]$/u.exec(trimmed);
	if (!match) return rawLabel;
	const body = match[1]?.trim() ?? '';
	if (!body) return rawLabel;
	const pipeIndex = body.indexOf('|');
	if (pipeIndex >= 0) {
		const alias = body.slice(pipeIndex + 1).trim();
		if (alias) return alias;
	}
	const linkTarget = (pipeIndex >= 0 ? body.slice(0, pipeIndex) : body).trim();
	if (!linkTarget) return rawLabel;
	return formatKanbanWikiLinkTargetLabel(linkTarget) || rawLabel;
}

function renderKanbanSwimlaneTitle(title: HTMLElement, label: string): void {
	const ownerDocument = getOwnerDocument(title);
	let segmentStart = 0;
	for (let index = 0; index < label.length; index++) {
		if (label[index] !== '/') continue;
		title.appendChild(ownerDocument.createTextNode(label.slice(segmentStart, index + 1)));
		title.appendChild(ownerDocument.win.createEl('wbr'));
		segmentStart = index + 1;
	}
	if (segmentStart < label.length) {
		title.appendChild(ownerDocument.createTextNode(label.slice(segmentStart)));
	}
}

function formatKanbanWikiLinkTargetLabel(linkTarget: string): string {
	const lastSegment = linkTarget.split('/').pop()?.trim() ?? linkTarget.trim();
	return lastSegment.replace(/\.md(?=($|[#^]))/i, '');
}

const closestInteractiveKanbanChipRow = (target: HTMLElement): HTMLElement | null => {
	const chipRow = target.closest<HTMLElement>('.operon-kanban-card-chip-row');
	if (!chipRow || chipRow.classList.contains('is-read-only')) return null;
	if (chipRow.closest('.operon-kanban-board.is-mobile-layout')) return null;
	return chipRow;
};

const closestKanbanNotePreview = (target: HTMLElement): HTMLElement | null => (
	target.closest<HTMLElement>('.operon-kanban-card-note-preview')
);

const KANBAN_CARD_INTERACTIVE_SELECTOR = [
	'a',
	'button',
	'input',
	'textarea',
	'select',
	'[contenteditable]:not([contenteditable="false"])',
	'.operon-calendar-hover-menu',
	'.operon-kanban-card-chip-row',
	'.operon-kanban-card-note-preview',
	'.operon-kanban-descendant-toggle',
].join(', ');

const isKanbanCardInteractionTarget = (target: HTMLElement): boolean => Boolean(
	target.closest(KANBAN_CARD_INTERACTIVE_SELECTOR)
);

function isKanbanButtonElement(element: HTMLElement): element is HTMLButtonElement {
	const elementWithInstanceOf = element as HTMLElement & {
		instanceOf?: (constructor: typeof HTMLButtonElement) => boolean;
	};
	if (typeof elementWithInstanceOf.instanceOf === 'function') {
		return elementWithInstanceOf.instanceOf(HTMLButtonElement);
	}
	return element.tagName === 'BUTTON';
}

function bindKanbanNotePreviewDragShield(preview: HTMLElement): void {
	let restoreCard: HTMLElement | null = null;
	let restoreDraggable = false;

	const release = (): void => {
		if (restoreCard) {
			restoreCard.draggable = restoreDraggable;
			restoreCard = null;
		}
		const ownerWindow = getOwnerWindow(preview);
		ownerWindow.removeEventListener('pointerup', release, true);
		ownerWindow.removeEventListener('pointercancel', release, true);
		ownerWindow.removeEventListener('mouseup', release, true);
		ownerWindow.removeEventListener('dragend', release, true);
		ownerWindow.removeEventListener('blur', release, true);
	};

	const arm = (event: PointerEvent | MouseEvent): void => {
		if (event.button !== 0 || restoreCard) return;
		const card = preview.closest<HTMLElement>('.operon-kanban-card');
		if (!card || !card.draggable) return;
		restoreCard = card;
		restoreDraggable = card.draggable;
		card.draggable = false;
		const ownerWindow = getOwnerWindow(preview);
		ownerWindow.addEventListener('pointerup', release, true);
		ownerWindow.addEventListener('pointercancel', release, true);
		ownerWindow.addEventListener('mouseup', release, true);
		ownerWindow.addEventListener('dragend', release, true);
		ownerWindow.addEventListener('blur', release, true);
	};

	preview.addEventListener('pointerdown', arm, { capture: true });
	preview.addEventListener('mousedown', arm, { capture: true });
	preview.addEventListener('dragstart', event => {
		event.preventDefault();
		event.stopPropagation();
		release();
	}, { capture: true });
}

const isKanbanPhoneToolbarLayoutEligible = (settings: OperonSettings, toolbarWidth: number): boolean => (
	settings.kanbanMobileLayoutChromeEnabled === true
	&& toolbarWidth <= KANBAN_PHONE_TOOLBAR_MAX_WIDTH_PX
	&& (Platform.isPhone || Platform.isMobileApp)
);

interface KanbanScrollState {
	left: number;
	top: number;
}

interface KanbanViewportAnchor {
	clampToNaturalBounds?: boolean;
	state: KanbanScrollState;
	scope: string;
	laneAnchors: KanbanViewportContentAnchor[];
	columnAnchors: KanbanViewportContentAnchor[];
	expiresAt: number;
	settleAfter: number;
	stablePasses: number;
	lastAppliedState: KanbanScrollState | null;
	drop: {
		targetLaneAnchor: KanbanViewportContentAnchor;
		outcome: 'succeeded' | 'failed' | 'cancelled' | null;
	} | null;
}

interface KanbanMarkDirtyOptions {
	preserveViewport?: boolean;
}

interface KanbanBoardQueryResult {
	board: KanbanBoardData | null;
	reason?: string;
	detail?: string;
	searchActive: boolean;
}

interface KanbanSearchFocusState {
	selectionStart: number | null;
	selectionEnd: number | null;
}

type KanbanParentSearchMode = ProjectSearchMode;

type KanbanParentSearchSelection = SearchParentSelection;

type KanbanParentSearchCandidate = ProjectSearchCandidate;

type KanbanParentSearchUiState = SearchParentUiState;

interface DraggedKanbanCardContext extends Pick<KanbanDropContext, 'taskId' | 'sourceStatusId' | 'sourceStatusValue' | 'sourceLaneKey' | 'boardSignature'> {
	cardEl: HTMLElement;
}

type KanbanMobileCardGestureMode = 'pending' | 'scrolling' | 'dragging';
type KanbanMobileCardScrollAxis = 'x' | 'y';

interface KanbanMobileCardGestureState {
	pointerId: number;
	leaseGeneration: number;
	mode: KanbanMobileCardGestureMode;
	cardEl: HTMLElement;
	startCell: HTMLElement | null;
	ownerWindow: Window;
	timerId: ReturnType<Window['setTimeout']> | null;
	initialClientX: number;
	initialClientY: number;
	previousClientX: number;
	previousClientY: number;
	latestClientX: number;
	latestClientY: number;
	dragOffsetX: number;
	dragOffsetY: number;
	previewEl: HTMLElement | null;
	activeDropCell: HTMLElement | null;
	clickSuppressed: boolean;
	wasDraggable: boolean;
	horizontalScrollDistance: number;
	scrollAxis: KanbanMobileCardScrollAxis | null;
}

interface KanbanDescendantSummary extends TaskProgressDescendantSummary {
	generation: number;
}

interface WorkspaceLeafTitleSyncOptions {
	setTabHeaderLabel?: boolean;
}

type WorkspaceLeafWithPrivateHeader = WorkspaceLeaf & {
	tabHeaderEl?: HTMLElement;
	tabHeaderInnerTitleEl?: HTMLElement;
};

function syncWorkspaceLeafTitle(leaf: WorkspaceLeaf, title: string, options: WorkspaceLeafTitleSyncOptions = {}): void {
	const leafWithHeader = leaf as WorkspaceLeafWithPrivateHeader;
	leafWithHeader.tabHeaderInnerTitleEl?.setText(title);
	if (options.setTabHeaderLabel && leafWithHeader.tabHeaderEl) {
		setAccessibleLabelWithoutTooltip(leafWithHeader.tabHeaderEl, title);
	}
}

interface KanbanCellRenderFinalizer {
	commit: () => void;
}

interface KanbanDeferredCellEntry {
	cell: HTMLElement;
	materialize: (viewportHeightPx: number) => KanbanCellRenderFinalizer;
}

export class KanbanView extends ItemView {
	private readonly indexer: OperonIndexer;
	private readonly getSettings: () => OperonSettings;
	private readonly getPinnedCache: () => PinnedCache | null;
	private readonly callbacks: KanbanViewCallbacks;
	private state: KanbanLeafState | null = null;
	private persistStateTimer: number | null = null;
	private renderFrame: number | null = null;
	private laneColumnWidthFrame: number | null = null;
	private boardLayoutRefreshFrame: number | null = null;
	private boardLayoutRefreshWindow: Window | null = null;
	private boardLayoutRefreshCleanup: (() => void) | null = null;
	private toolbarLayoutCleanup: (() => void) | null = null;
	private activePresetPickerClose: (() => void) | null = null;
	private activeFilterPopoverClose: (() => void) | null = null;
	private kanbanSearchScopePopoverCleanup: (() => void) | null = null;
	private kanbanMobileLayoutCleanup: (() => void) | null = null;
	private kanbanLazyObservers: IntersectionObserver[] = [];
	private cellViewport: KanbanCellViewport | null = null;
	private updateVirtualBoard: ((board: KanbanBoardData) => void) | null = null;
	private refreshVirtualLayout: (() => void) | null = null;
	private virtualScrollScope: string | null = null;
	private readonly virtualCellScrolls = new Map<string, { row: string; column: string; top: number; anchors: KanbanCellScrollAnchor[] }>();
	private hoverMenuAnchor: HTMLElement | null = null;
	private readonly virtualDropCells = new Map<string, { source: string | null; target: string }>();
	private readonly cellHoverCleanups = new WeakMap<HTMLElement, () => void>();
	private lastLaneColumnWidthPx: number | null = null;
	private readonly hoverMenu = new ContextualHoverMenuController({
		getDelayMs: () => this.getSettings().contextualMenuOpenDelayMs,
		getHost: () => this.contentEl,
		positionMenu: (anchorRect, menu) => this.positionHoverMenu(anchorRect, menu),
	});
	private draggedCardContext: DraggedKanbanCardContext | null = null;
	private readonly dragInteractionGate = new KanbanDragInteractionGate();
	private readonly mobileDropPersistenceGate = new KanbanDropPersistenceGate();
	private readonly cardOperations = new KanbanCardOperationRegistry();
	private manualDropIndicatorFrame: { win: Window; id: number } | null = null;
	private pendingManualDropIndicatorUpdate: { cell: HTMLElement; pointerY: number; preset: KanbanPreset } | null = null;
	private kanbanSearchRefreshTimer: { win: Window; id: number } | null = null;
	private optimisticMoveExpiryTimer: { win: Window; id: number } | null = null;
	private optimisticMoves = new Map<string, KanbanOptimisticMove & KanbanBoardOverlay>();
	private lastBoardScrollState: KanbanScrollState = { left: 0, top: 0 };
	private pendingViewportAnchor: KanbanViewportAnchor | null = null;
	private boardBottomScrollCompensationPx = 0;
	private boardBottomScrollCompensationScope: string | null = null;
	private preserveViewportOnNextRender = false;
	private boardViewportRestoreFrame: { win: Window; id: number } | null = null;
	private pendingProgrammaticBoardScroll: { state: KanbanScrollState; expiresAt: number } | null = null;
	private boardCompensationReleaseFrame: { win: Window; id: number } | null = null;
	private pendingCellScrollRestores = new Map<string, { top: number; anchors: KanbanCellScrollAnchor[]; expiresAt: number }>();
	private cellScrollRestoreScope: string | null = null;
	private pendingSearchFocusState: KanbanSearchFocusState | null = null;
	private temporarilyExpandedAutoCollapsedStatusTokens = new Set<string>();
	private temporarilyExpandedAutoCollapsedLaneTokens = new Set<string>();
	private searchScope: TaskSearchBoxScopeState = cloneTaskSearchBoxScopeState(KANBAN_SEARCH_BOX_DEFAULT_SCOPE);
	private parentSearchSelection: KanbanParentSearchSelection | null = null;
	private parentSearchHighlightedIndex = 0;
	private parentSearchDismissed = false;
	private descendantSummaryCache = new Map<string, KanbanDescendantSummary>();
	private lastDescendantSummaryCacheGeneration: number | null = null;
	private lastRenderSignature: string | null = null;
	private lastRenderedBoard: KanbanBoardData | null = null;
	private lastRenderedBoardScope: string | null = null;
	private lastRenderedBoardTaskSignatures: Map<string, string> | null = null;
	private readonly taskSignatureIndex = new KanbanTaskSignatureIndex();
	private pendingCellMaterializers = new Map<HTMLElement, (viewportHeightPx: number) => KanbanCellRenderFinalizer>();
	private cellLazySentinelObservers = new WeakMap<HTMLElement, IntersectionObserver>();
	private readonly cellQuickAddCleanups = new WeakMap<HTMLElement, () => void>();
	private activeTaskNotePopoverClose: (() => void) | null = null;
	private activeTaskNotePopoverTaskId: string | null = null;
	private activeTaskNoteCellKey: string | null = null;
	private cellSizeSavePending = false;
	private taskNoteShouldReturnFocus = true;
	private pendingTaskNoteOpen: {
		anchor: DOMRect;
		task: IndexedTask;
		openerSelector: string;
		cellKey: string | null;
	} | null = null;
	private taskNoteScrollSuppressionFrame: { win: Window; id: number } | null = null;

 private propertyPoolRefreshMount: object | null = null;
 private propertyPoolRestore: PropertyPoolPanelState | null = null;
 private propertyDropCell: HTMLElement | null = null;
 private poolDragActive = false;
 private poolDragScroll: ((point: { x: number; y: number } | null) => void) | null = null;
 private pools: KanbanPools | null = null;
 private poolMount: { board: HTMLElement; presetId: string } | null = null;

 /** Called once shared card services become available, and for each new board DOM. */
 syncPools(): void {
  const mount = this.poolMount, services = this.getPoolServices?.();
  if (!services) { if (this.pools) this.clearPools(); return; }
  if (!mount) return;
  const isCurrent = () => this.poolMount === mount && this.ensureState().presetId === mount.presetId
   && this.getSettings().kanbanPresets.some(preset => preset.id === mount.presetId);
  if (!isCurrent()) { this.clearPools(); return; }
  if (!this.pools) this.pools = this.addChild(new KanbanPools(this.app, mount.board, services, isCurrent, {
   startPlacementDrag: (event, task, row, place, finish) => {
    if (this.hasActiveKanbanDragInteraction()) { finish(); return () => {}; }
    const preset = this.resolveCurrentPreset();
    const signature = this.resolveKanbanDropBoardSignature(preset);
    const sourceSignature = kanbanPoolSourceSignature(task);
    const properties = () => JSON.stringify([this.getSettings().keyMappings, this.getSettings().priorities, this.getSettings().pipelines, getNativePropertyIndex(this.app).getTypes()]);
    const propertySignature = properties();
    let preview: ReturnType<typeof showOperonPointerTooltip> | null = null;
    let previewAnchor: HTMLElement | null = null, previewText = '';
    const clearPreview = () => { preview?.close(); preview = null; previewAnchor = null; previewText = ''; };
    const showPreview = (anchor: HTMLElement, content: string) => {
     if (anchor !== previewAnchor || content !== previewText) {
      clearPreview(); previewAnchor = anchor; previewText = content;
      preview = showOperonPointerTooltip(anchor, { title: task.description || task.operonId, content, taskColor: null,
       preferredVertical: 'above', floatingHorizontalBoundary: mount.board, constrainToVisualViewport: true });
     } else preview?.position();
    };
    const current = () => isCurrent() && properties() === propertySignature && this.resolveKanbanDropBoardSignature(this.resolveCurrentPreset()) === signature
     && services.cards.resolve(task.operonId).state === 'ready';
    return startKanbanPoolDrag(event, task, row, {
     isCurrent: () => current() && !!this.indexer.getTask(task.operonId)
      && kanbanPoolSourceSignature(this.indexer.getTask(task.operonId)!) === sourceSignature,
     begin: () => { if (this.hasActiveKanbanDragInteraction()) return false; this.poolDragActive = true; this.beginKanbanDragInteraction(); this.requestActiveTaskNotePopoverClose(false); return true; },
     end: () => { this.poolDragActive = false; this.poolDragScroll?.(null); this.clearManualDropIndicators(mount.board); this.endKanbanDragInteraction(); },
     update: point => this.poolDragScroll?.(point),
     target: (point, notify, anchor) => {
      this.clearManualDropIndicators(mount.board);
      const hit = mount.board.ownerDocument.elementFromPoint(point.x, point.y);
      const cell = hit?.closest<HTMLElement>('.operon-kanban-cell');
      if (!cell || !mount.board.contains(cell) || cell.closest('.operon-kanban-board') !== mount.board
       || cell.classList.contains('is-collapsed') || hit?.closest('.operon-kanban-pool-controls, .operon-kanban-cell-header, .operon-kanban-cell-actions, .operon-kanban-cell-add-overlay')) { clearPreview(); return null; }
      const column = cell.dataset.kanbanStatusId, lane = cell.dataset.kanbanLaneKey;
      if (!column || !lane) { clearPreview(); return null; }
      this.materializeKanbanCellIfPending(cell);
      const target = this.lastRenderedBoard?.getTarget(column, lane);
      const plan = this.lastRenderedBoard?.getActionPlan(column, lane, task);
      if (!target || !plan || plan.state === 'blocked') {
       showPreview(anchor ?? cell, kanbanAxisReason(plan?.state === 'blocked' ? plan.reason : 'unavailable'));
       if (notify) new Notice(t('notifications', 'kanbanCellActionBlocked', { reason: kanbanAxisReason(plan?.state === 'blocked' ? plan.reason : 'unavailable') }));
       return null;
      }
      cell.addClass('is-drop-target'); this.hideCellQuickAdd(cell);
      const manual = this.getColumnSorting(preset, column).sortMode === 'manual';
      showPreview(anchor ?? cell, kanbanCellPlanPreview(plan, this.getSettings(), manual, task));
      const before = manual
       ? this.resolveManualDropBeforeTaskIdAt(cell, point.y, preset, task.operonId) : null;
      return { point, sourceSignature, isCurrent: current, context: {
       taskId: task.operonId, presetId: preset.id, boardSignature: signature,
       sourceStatusId: null, sourceLaneKey: '', targetStatusId: column, targetLaneKey: lane,
       targetBeforeTaskId: before, swimlaneBy: preset.swimlaneBy, target,
      } };
     },
     place, finish: () => { clearPreview(); finish(); },
    });
   },
   add: async target => {
    const request = target as KanbanPoolTarget;
    if (!request.isCurrent() || !this.callbacks.onPoolDrop) return false;
    this.mobileDropPersistenceGate.begin();
    // Hold the board generation through postflight, including pool pin/search state.
    this.beginKanbanDragInteraction();
    try { return await this.callbacks.onPoolDrop(request); }
    catch (error) { new Notice(t('notifications', resolveKanbanDropNoticeKey(error))); return false; }
    finally {
     if (this.mobileDropPersistenceGate.end()) this.callbacks.onDragInteractionEnd?.();
     this.endKanbanDragInteraction(); this.markDirty();
    }
   },
  }, services.preferences.tasks ? (alive) => {
   let owned = false;
   let hovered: HTMLElement | null = null;
   let signature: string | null = null;
   const current = () => isCurrent() && mount.board.isConnected && alive()
    && (signature === null || signature === this.resolveKanbanDropBoardSignature(this.resolveCurrentPreset()));
   const clearTarget = () => { hovered?.removeClass('is-property-drop-target'); hovered = null; this.propertyDropCell = null; };
   return new SurfacePropertyValueDrop({
    contentEl: mount.board, file: () => null, identity: () => mount, isCurrent: current,
    readOnly: () => false, supported: () => !!this.callbacks.onPropertyPoolApply,
    busy: () => !owned && this.hasActiveKanbanDragInteraction(), scopedClickSuppression: true,
    unavailable: () => t('settings', 'kanbanPropertyPoolCardOnly'),
    interaction: {
     begin: () => {
      owned = true; signature = this.resolveKanbanDropBoardSignature(this.resolveCurrentPreset());
      this.poolDragActive = true; this.beginKanbanDragInteraction(); this.requestActiveTaskNotePopoverClose(false);
      return () => {
       owned = false; signature = null; clearTarget(); this.poolDragActive = false;
       this.poolDragScroll?.(null); this.endKanbanDragInteraction();
      };
     },
     update: (x, y) => this.poolDragScroll?.({ x, y }),
     invalidDrop: () => new Notice(t('settings', 'kanbanPropertyPoolCardOnly')),
    },
    targetAt: (x, y) => {
     const hit = mount.board.ownerDocument.elementFromPoint(x, y);
     const card = hit?.closest<HTMLElement>('.operon-kanban-card');
     const cell = card?.closest<HTMLElement>('.operon-kanban-cell');
     const id = card?.dataset.operonTaskId;
     if (!current() || !card || !cell || !id || card.dataset.kanbanPreview === 'true'
      || !mount.board.contains(card) || card.closest('.operon-kanban-board') !== mount.board
      || cell.classList.contains('is-collapsed') || services.cards.resolve(id).state !== 'ready' || this.cardOperations.isTaskPending(id)) { clearTarget(); return null; }
     if (hovered !== card) { clearTarget(); hovered = card; card.addClass('is-property-drop-target'); }
     this.propertyDropCell = cell;
     return { id, taskId: id, nodeEl: card, current: () => current() && card.isConnected
      && mount.board.contains(card) && card.dataset.operonTaskId === id && services.cards.resolve(id).state === 'ready' };
    },
    apply: async (plan, allowed) => {
     const operation = this.cardOperations.begin(plan.id, mount.presetId, 'drop', signature ?? '');
     if (!operation || !allowed() || !this.callbacks.onPropertyPoolApply) {
      if (operation) this.cardOperations.end(operation);
      return { status: 'blocked' };
     }
     this.mobileDropPersistenceGate.begin();
     try { return await this.callbacks.onPropertyPoolApply(plan, allowed); }
     finally {
      if (current()) this.propertyPoolRefreshMount = mount;
      this.cardOperations.end(operation);
      if (this.mobileDropPersistenceGate.end()) this.callbacks.onDragInteractionEnd?.();
      this.markDirty();
     }
    },
   }, services.preferences.tasks!);
  } : undefined));
 }
 private clearPools(): void {
  this.propertyPoolRefreshMount = null; this.propertyPoolRestore = null;
  this.poolMount = null;
  if (this.pools) this.removeChild(this.pools);
  this.pools = null;
 }
 private mountPools(board: HTMLElement, presetId: string): void {
  const restore = this.propertyPoolRestore;
  this.clearPools(); this.poolMount = { board, presetId }; this.syncPools();
  if (restore) this.pools?.restorePropertyState(restore);
 }

	constructor(
		leaf: WorkspaceLeaf,
		indexer: OperonIndexer,
		getSettings: () => OperonSettings,
		getPinnedCache: () => PinnedCache | null,
		callbacks: KanbanViewCallbacks = {},
  private getPoolServices?: () => KanbanPoolServices | null,
	) {
		super(leaf);
		this.indexer = indexer;
		this.getSettings = getSettings;
		this.getPinnedCache = getPinnedCache;
		this.callbacks = callbacks;
	}

	getViewType(): string {
		return KANBAN_VIEW_TYPE;
	}

	getDisplayText(): string {
		return this.getCurrentPresetTitle();
	}

	private getCurrentPresetTitle(): string {
		const settings = this.getSettings();
		const state = this.state;
		return settings.kanbanPresets.find(entry => entry.id === state?.presetId)?.name ?? t('commands', 'openKanban');
	}

	private syncLeafTitle(): void {
		const title = this.getCurrentPresetTitle();
		syncWorkspaceLeafTitle(this.leaf, title, { setTabHeaderLabel: true });
	}

	getIcon(): string {
		return 'square-kanban';
	}

	getState(): Record<string, unknown> {
		return {
			...this.ensureState(),
			searchQuery: '',
		};
	}

	async setState(state: Partial<KanbanLeafState> | null | undefined, _result: unknown): Promise<void> {
		const rawState = !this.containerEl.isConnected
			? { ...(state ?? {}), searchQuery: '' }
			: state;
		const nextState = this.normalizeState(
			rawState,
		);
		const prunedCollapseScopes = this.didPruneCollapseScopeState(rawState, nextState);
		const changed = !this.areLeafStatesEqual(this.state, nextState);
		const presetChanged = this.state?.presetId !== nextState.presetId;
		if (presetChanged) { this.clearPools(); this.invalidateDropUiGeneration(); }
		if (changed) this.resetBoardViewportRetention();
		this.state = nextState;
		this.syncLeafTitle();
		if (changed && this.containerEl.isConnected) {
			this.markDirty();
		}
		if (prunedCollapseScopes) {
			this.scheduleLeafStatePersistence();
		}
	}

	async onOpen(): Promise<void> {
		registerFilterDayRefresh(this, () => { this.markDirty(); this.render(); });
		const lifetime = ++this.nativeLifetime;
		this.register(getNativePropertyIndex(this.app).subscribe(() => { if (this.nativeLifetime === lifetime) this.markDirty(); }));
		this.temporarilyExpandedAutoCollapsedStatusTokens.clear();
		this.temporarilyExpandedAutoCollapsedLaneTokens.clear();
		this.resetKanbanSearchScope();
		this.resetBoardViewportRetention();
		this.lastRenderSignature = null;
		this.state = {
			...this.ensureState(),
			searchQuery: '',
		};
		this.syncLeafTitle();
		this.registerEvent(this.app.workspace.on('css-change', () => { this.render(); }));
		this.render();
	}

	async onClose(): Promise<void> {
  this.clearPools();
		this.nativeLifetime++;
		this.nativePreparation = null;
		this.collapseCache = null;
		const interactionWasActive = this.dragInteractionGate.isActive()
			|| this.mobileDropPersistenceGate.isActive();
		this.dragInteractionGate.reset();
		this.mobileDropPersistenceGate.reset();
		this.cardOperations.reset();
		this.virtualDropCells.clear();
		this.optimisticMoves.clear();
		if (interactionWasActive) this.callbacks.onDragInteractionEnd?.();
		this.pendingTaskNoteOpen = null;
		this.requestActiveTaskNotePopoverClose(false);
		this.temporarilyExpandedAutoCollapsedStatusTokens.clear();
		this.temporarilyExpandedAutoCollapsedLaneTokens.clear();
		this.resetKanbanSearchScope();
		this.lastRenderSignature = null;
		this.closeActivePresetPicker();
		this.closeActiveFilterPopover();
		if (this.persistStateTimer !== null) {
			this.clearPersistStateTimer();
			this.app.workspace.requestSaveLayout();
		}
		this.clearRender();
		cleanupOperonHoverTooltips(this.contentEl);
		this.clearLaneColumnWidthFrame();
		this.clearBoardLayoutRefresh();
		this.clearToolbarLayout();
		this.clearKanbanSearchScopePopoverPositioning();
		this.clearKanbanMobileLayout();
		this.clearKanbanLazyObservers();
		this.cancelPendingManualDropIndicatorUpdate();
		this.clearKanbanSearchRefreshTimer();
		this.clearOptimisticMoveExpiryTimer();
		if (this.taskNoteScrollSuppressionFrame) {
			this.taskNoteScrollSuppressionFrame.win.cancelAnimationFrame(this.taskNoteScrollSuppressionFrame.id);
			this.taskNoteScrollSuppressionFrame = null;
		}
		this.resetBoardViewportRetention();
		this.hideHoverMenu(true);
		this.virtualCellScrolls.clear();
		this.virtualScrollScope = null;
	}

	markDirty(options: KanbanMarkDirtyOptions = {}): void {
		if (options.preserveViewport) {
			if (
				this.pendingViewportAnchor
				&& (
					this.pendingViewportAnchor.expiresAt < Date.now()
					|| this.pendingViewportAnchor.scope !== this.buildDropScrollAnchorScope()
				)
			) this.clearViewportAnchor();
			const board = this.contentEl.querySelector<HTMLElement>('.operon-kanban-grid-viewport');
			if (board && !this.pendingViewportAnchor) {
				this.captureBoardViewportAnchor(board);
			} else if (!board) {
				this.preserveViewportOnNextRender = true;
			}
		}
		this.scheduleRender(false);
	}

	hasActiveKanbanDragInteraction(): boolean {
		return this.dragInteractionGate.isActive()
			|| this.mobileDropPersistenceGate.isActive();
	}

	private beginKanbanDragInteraction(): void {
		this.dragInteractionGate.begin();
	}

	private endKanbanDragInteraction(): void {
		if (!this.dragInteractionGate.isActive()) return;
		const renderPending = this.dragInteractionGate.end();
		this.callbacks.onDragInteractionEnd?.();
		this.cellViewport?.schedule();
		if (renderPending) this.scheduleRender(false);
	}

	private render(): void {
		if (this.dragInteractionGate.deferRenderIfActive()) return;
		const container = this.contentEl;
		const state = this.ensureState();
		const settings = this.getSettings();
		const layout = this.getPresetLayout();
		const previousLayout = this.lastRenderSignature
			? JSON.parse(this.lastRenderSignature) as { cellHeightPx?: number; columnWidthPx?: number }
			: layout;
		const layoutChanged = (previousLayout.cellHeightPx !== layout.cellHeightPx || previousLayout.columnWidthPx !== layout.columnWidthPx)
			&& this.lastRenderedBoardScope === this.buildDropScrollAnchorScope();
		const preserveViewport = this.preserveViewportOnNextRender || layoutChanged;
		const preset = settings.kanbanPresets.find(entry => entry.id === state.presetId) ?? settings.kanbanPresets[0] ?? null;
		const pipeline = preset?.pipelineId
			? settings.pipelines.find(entry => entry.id === preset.pipelineId) ?? null
			: null;
		const currentFilter = preset ? this.resolveEditableKanbanFilter(preset, settings) : null;
		const filterSet = currentFilter ? stripFilterViewOnlyOptions(currentFilter) : null;
		const parentSearchUi = preset
			? this.buildParentSearchUiState(state.searchQuery, pipeline, filterSet, settings, this.searchScope)
			: null;
		const nextSignature = this.buildRenderSignature(container, state, preset, pipeline, filterSet, settings, parentSearchUi);
		if (this.lastRenderSignature === nextSignature && container.classList.contains('operon-kanban-view')) {
   this.propertyPoolRefreshMount = null;
			return;
		}
		if (preset && this.refreshKanbanTasksInPlace(
			nextSignature, state, preset, pipeline, filterSet, settings, parentSearchUi,
		)) {
			this.preserveViewportOnNextRender = false;
   this.propertyPoolRefreshMount = null;
			return;
		}
		this.preserveViewportOnNextRender = false;

		this.closeActivePresetPicker();
		this.closeActiveFilterPopover();
		this.hoverMenu.refreshAfterRender();
		const widthControlDirection = container.querySelector<HTMLElement>('.operon-kanban-cell-width-button:focus')?.dataset.sizeDirection;
		const heightControlDirection = container.querySelector<HTMLElement>('.operon-kanban-cell-height-button:focus')?.dataset.sizeDirection;
		this.captureSearchFocusState(container);
		this.captureBoardScrollState(container, preserveViewport);
		if (layoutChanged && this.pendingViewportAnchor) this.pendingViewportAnchor.clampToNaturalBounds = true;
		this.clearKanbanSearchRefreshTimer();
		this.clearBoardLayoutRefresh();
		this.clearToolbarLayout();
		this.clearKanbanSearchScopePopoverPositioning();
		this.clearKanbanMobileLayout();
		this.clearKanbanLazyObservers();
		cleanupOperonHoverTooltips(container);
  const restorePropertyPool = this.propertyPoolRefreshMount === this.poolMount ? this.pools?.capturePropertyState() ?? null : null;
		this.clearPools();
  this.propertyPoolRestore = restorePropertyPool;
		container.empty();
		container.addClass('operon-kanban-view');

		const root = container.createDiv('operon-kanban-root');
		if (!preset) {
			root.createDiv({ text: t('notifications', 'kanbanPresetsMissing') });
			this.lastRenderSignature = nextSignature;
			return;
		}
		this.applyKanbanPresetTheme(root, preset);

		this.renderToolbar(root, state, preset, currentFilter, parentSearchUi);
		const content = root.createDiv('operon-kanban-content');
		const optimisticMoveCountBeforeBoardRender = this.optimisticMoves.size;
		this.renderBoardContent(content, state, preset, pipeline, filterSet, settings, parentSearchUi);
		this.restoreSearchFocus(root);
		if (heightControlDirection) this.restoreCellSizeControlFocus(heightControlDirection);
		if (widthControlDirection) this.restoreCellSizeControlFocus(widthControlDirection, true);
		this.lastRenderSignature = this.optimisticMoves.size === optimisticMoveCountBeforeBoardRender
			? nextSignature
			: this.buildRenderSignature(container, state, preset, pipeline, filterSet, settings, parentSearchUi);
	}

	private refreshKanbanTasksInPlace(
		nextSignature: string,
		state: KanbanLeafState,
		preset: KanbanPreset,
		pipeline: Pipeline | null,
		filterSet: FilterSet | null,
		settings: OperonSettings,
		parentSearchUi: KanbanParentSearchUiState | null,
		includePendingDrop = false,
	): boolean {
		const previous = this.lastRenderedBoard;
		if (!resolveKanbanAxes(preset, settings.keyMappings).ok) return false;
		if (!this.lastRenderSignature || !previous
			|| this.lastRenderedBoardScope !== this.buildDropScrollAnchorScope()) return false;
		// Task and file-property data are queried below; controls still require identical settings.
		const before = JSON.parse(this.lastRenderSignature) as Record<string, unknown>;
		const after = JSON.parse(nextSignature) as Record<string, unknown>;
		for (const key of ['tasks', 'optimisticMoves', 'manualOrder', 'filePropertySignature', 'nativeRevision']) {
			delete before[key];
			delete after[key];
		}
		if (JSON.stringify(before) !== JSON.stringify(after)) return false;
		// Fold task-only notifications into the pending drop's final fresh query.
		// Control/settings changes above still take their normal render path.
		if (!includePendingDrop && Array.from(this.optimisticMoves.values()).some(move => move.kind === 'drop'
			&& move.operationId && this.cardOperations.isTaskPending(move.taskId))) return true;
		const boardEl = this.contentEl.querySelector<HTMLElement>('.operon-kanban-board');
		if (!boardEl) return false;
		const { board, searchActive } = this.queryKanbanBoardData(
			state, preset, pipeline, filterSet, settings, parentSearchUi,
		);
		if (!board || board.columns.length === 0 || board.lanes.length === 0) return false;
		// Auto-collapse changes grid geometry, not just card membership.
		if (!this.areStringArraysEqual(
			Array.from(this.resolveCollapsedStatusIds(previous, state, searchActive)).sort(),
			Array.from(this.resolveCollapsedStatusIds(board, state, searchActive)).sort(),
		) || !this.areStringArraysEqual(
			Array.from(this.resolveCollapsedLaneKeys(previous, state, searchActive)).sort(),
			Array.from(this.resolveCollapsedLaneKeys(board, state, searchActive)).sort(),
		)) return false;
		// Signatures include the related tasks displayed by chips and child previews.
		// Late save notifications can therefore patch only genuinely changed cells.
		const signatures = this.buildKanbanBoardTaskSignatures(board);
		if (!signatures || !this.applyKanbanBoardPatchInPlace(
			boardEl, previous, board, this.lastRenderedBoardTaskSignatures ?? new Map<string, string>(), signatures, null, state, settings, searchActive,
		)) return false;
		this.lastRenderedBoard = board;
		this.lastRenderedBoardTaskSignatures = signatures;
		this.lastRenderSignature = this.buildRenderSignature(
			this.contentEl, state, preset, pipeline, filterSet, settings, parentSearchUi,
		);
		const viewport = boardEl.querySelector<HTMLElement>('.operon-kanban-grid-viewport');
		if (viewport) this.restoreBoardViewportAnchor(viewport);
		return true;
	}

	private buildRenderSignature(
		container: HTMLElement,
		state: KanbanLeafState,
		preset: KanbanPreset | null,
		pipeline: Pipeline | null,
		filterSet: FilterSet | null,
		settings: OperonSettings,
		parentSearchUi: KanbanParentSearchUiState | null,
	): string {
		const includeTrackerFields = this.usesTrackerFields(preset, filterSet)
			|| this.usesTrackerFieldsInKanbanTaskChips(settings);
		const taskSignature = this.taskSignatureIndex.buildBoardSignature(
			this.indexer.getAllTasks(),
			includeTrackerFields,
			this.indexer.getGeneration(),
		);
		const includePinnedGeneration = this.filterSetUsesField(filterSet, 'pinned')
			|| (preset && (usesPinnedSorting(preset) || preset.columnSortOverrides?.some(usesPinnedSorting)));
		const includePinnedActionState = settings.kanbanTaskShowPinAction;
		const pinnedGeneration = includePinnedGeneration || includePinnedActionState
			? (this.getPinnedCache()?.getGeneration() ?? 0)
			: 0;
		const trackingSignature = settings.kanbanTaskShowPlayAction
			? this.callbacks.getTrackingSignature?.() ?? ''
			: '';
		const activeAppearanceMode = preset
			? (getOwnerBody(container).classList.contains('theme-dark') ? preset.appearanceModeDark : preset.appearanceModeLight)
			: 'theme';

		return JSON.stringify({
			nativeRevision: getNativePropertyIndex(this.app).getRevision(),
			day: localToday(),
			appearance: activeAppearanceMode,
			state,
			searchScope: this.searchScope,
			parentSearchSelection: this.parentSearchSelection,
			parentSearchDismissed: this.parentSearchDismissed,
			parentSearchHighlightedIndex: this.parentSearchHighlightedIndex,
			parentSearchUi: this.buildParentSearchUiSignature(parentSearchUi),
			kanbanPresets: settings.kanbanPresets,
			kanbanPresetFavorites: settings.presetFavorites.kanban,
			pipeline,
			pipelines: settings.pipelines,
			filterSet,
			priorities: settings.priorities,
			keyMappings: settings.keyMappings,
			weekStart: settings.calendarWeekStart,
			weekNumbering: localWeekNumbering(settings.weeklyNoteFormat),
			projectSerialScopes: settings.projectSerialScopes,
			filePropertySignature: this.getFilePropertyContext(settings).signature,
			language: getCurrentLang(),
			timeFormat: settings.timeFormat,
			dateDisplayFormat: settings.dateDisplayFormat,
			fallbackTaskIconSource: settings.fallbackTaskIconSource,
			taskIconClickAction: settings.taskIconClickAction,
		taskStatusIconColorSource: settings.taskStatusIconColorSource,
			fallbackStateIcons: settings.fallbackStateIcons,
			kanbanTaskCompactChips: settings.kanbanTaskCompactChips,
			kanbanTaskShowPlayAction: settings.kanbanTaskShowPlayAction,
			kanbanTaskShowPinAction: settings.kanbanTaskShowPinAction,
			kanbanTaskShowNoteAction: settings.kanbanTaskShowNoteAction,
			kanbanTaskShowSourceAction: settings.kanbanTaskShowSourceAction,
			kanbanTaskShowSubtaskAction: settings.kanbanTaskShowSubtaskAction,
			kanbanTaskShowPlainCheckboxAction: settings.kanbanTaskShowPlainCheckboxAction,
			kanbanTaskShowNotesPreview: settings.kanbanTaskShowNotesPreview,
			kanbanTaskShowSubtaskProgress: settings.kanbanTaskShowSubtaskProgress,
			kanbanTaskShowPlainCheckboxProgress: settings.kanbanTaskShowPlainCheckboxProgress,
			kanbanTaskTrackingSignature: trackingSignature,
			kanbanTaskChipLocationSignature: getKanbanTaskChipLocationSignature(this.app, settings),
			projectSerialSignature: this.callbacks.getProjectSerialSignature?.() ?? '',
			repeatSkipSignature: this.callbacks.getRepeatSkipSignature?.() ?? '',
			cellHeightPx: this.getPresetLayout().cellHeightPx,
			columnWidthPx: this.getPresetLayout().columnWidthPx,
			kanbanMobileLayoutChromeEnabled: settings.kanbanMobileLayoutChromeEnabled,
			kanbanMobileLayoutMaxWidthPx: settings.kanbanMobileLayoutMaxWidthPx,
			kanbanMobileCompactSwimlaneWidthPx: settings.kanbanMobileCompactSwimlaneWidthPx,
			kanbanMobileSwimlaneRailAlwaysVisible: settings.kanbanMobileSwimlaneRailAlwaysVisible,
			kanbanMobileHorizontalStatusSnapEnabled: settings.kanbanMobileHorizontalStatusSnapEnabled,
			taskFinderShortcuts: settings.taskFinderShortcuts,
			pinnedGeneration,
				optimisticMoves: Array.from(this.optimisticMoves.entries())
					.map(([taskId, move]) => ({ taskId, move }))
					.sort((left, right) => left.taskId.localeCompare(right.taskId)),
				temporaryAutoCollapsedStatusTokens: Array.from(this.temporarilyExpandedAutoCollapsedStatusTokens).sort(),
				temporaryAutoCollapsedLaneTokens: Array.from(this.temporarilyExpandedAutoCollapsedLaneTokens).sort(),
				manualOrder: preset && hasManualKanbanSorting(preset) && preset.id
					? this.callbacks.getManualOrder?.(preset.id) ?? {}
					: null,
			tasks: taskSignature,
		});
	}

	private usesTrackerFieldsInKanbanTaskChips(settings: OperonSettings): boolean {
		return settings.kanbanTaskCompactChips.some(item => KANBAN_TRACKER_FIELD_KEYS.has(item.key));
	}

	private buildParentSearchUiSignature(parentSearchUi: KanbanParentSearchUiState | null): unknown {
		if (!parentSearchUi) return null;
		return {
			mode: parentSearchUi.mode,
			query: parentSearchUi.query,
			selectedParentId: parentSearchUi.selectedParentId,
			dropdownVisible: parentSearchUi.dropdownVisible,
			candidates: parentSearchUi.candidates.map(candidate => ({
				taskId: candidate.task.operonId,
				taskName: candidate.task.description,
				directVisibleCount: candidate.directVisibleCount,
				treeVisibleCount: candidate.treeVisibleCount,
			})),
		};
	}

	private usesTrackerFields(preset: KanbanPreset | null, filterSet: FilterSet | null): boolean {
		if (preset?.sortRules.some(rule => KANBAN_TRACKER_FIELD_KEYS.has(rule.field))) return true;
		if (preset?.columnSortOverrides?.some(override => override.sortRules.some(rule => KANBAN_TRACKER_FIELD_KEYS.has(rule.field)))) return true;
		if (this.filterSetUsesTrackerFields(filterSet)) return true;
		return false;
	}

	private filterSetUsesTrackerFields(filterSet: FilterSet | null): boolean {
		return this.filterSetUsesField(filterSet, 'trackedOn') || Array.from(KANBAN_TRACKER_FIELD_KEYS).some(field => this.filterSetUsesField(filterSet, field));
	}

	private filterSetUsesField(filterSet: FilterSet | null, field: string): boolean {
		if (!filterSet) return false;
		for (const condition of filterSet.conditions) {
			if (condition.field === field) return true;
		}
		if (filterSet.sorts.some(sort => sort.field === field)) return true;
		for (const key of [filterSet.sortBy, filterSet.groupBy, filterSet.subgroupBy]) {
			if (key === field) return true;
		}
		return this.filterNodeUsesField(filterSet.rootGroup, field);
	}

	private filterNodeUsesField(node: FilterSet['rootGroup'], field: string): boolean {
		for (const child of node.children) {
			if ('children' in child) {
				if (this.filterNodeUsesField(child, field)) return true;
				continue;
			}
			if (child.field === field) return true;
		}
		return false;
	}

	private renderBoardContent(
		container: HTMLElement,
		state: KanbanLeafState,
		preset: KanbanPreset,
		pipeline: Pipeline | null,
		filterSet: FilterSet | null,
		settings: OperonSettings,
		parentSearchUi: KanbanParentSearchUiState | null,
	): void {
		const { board, searchActive, reason, detail } = this.queryKanbanBoardData(
			state,
			preset,
			pipeline,
			filterSet,
			settings,
			parentSearchUi,
		);
		if (!board) {
			this.lastRenderedBoard = null;
			this.renderEmptyState(container, detail ?? kanbanAxisReason(reason ?? 'unavailable'));
			container.createEl('button', { text: t('buttons', 'edit') }).onclick = () => { void this.callbacks.onOpenPresetSettings?.(preset.id); };
			return;
		}
		if (!board.snapshot.countsComplete) this.renderKanbanPartialState(container, board);
		this.lastRenderedBoard = board;
		this.lastRenderedBoardScope = this.buildDropScrollAnchorScope();
		this.lastRenderedBoardTaskSignatures = this.buildKanbanBoardTaskSignatures(board);
		if (board.columns.length === 0 || board.lanes.length === 0) {
   const emptyBoard = container.createDiv('operon-kanban-board');
   this.mountPools(emptyBoard, board.preset.id);
			this.renderEmptyState(emptyBoard, t('notifications', 'kanbanAxisEmpty'));
			emptyBoard.createEl('button', { text: t('buttons', 'edit') }).onclick = () => { void this.callbacks.onOpenPresetSettings?.(preset.id); };
			return;
		}

		this.renderBoard(container, board, searchActive);
	}

	private nativePreparation: { scope: string; generation: number } | null = null;
	private nativeLifetime = 0;

	private queryKanbanBoardData(state: KanbanLeafState, preset: KanbanPreset, pipeline: Pipeline | null,
		filterSet: FilterSet | null, settings: OperonSettings, parentSearchUi: KanbanParentSearchUiState | null): KanbanBoardQueryResult {
		const native = getNativePropertyIndex(this.app);
		native.configure(settings);
		const tasks = this.indexer.getAllTasks();
		const decoded = resolveKanbanAxes(preset, settings.keyMappings);
		const access = createKanbanPropertyAccess(settings, native);
		const needsNative = decoded.ok && [decoded.axes.columns, decoded.axes.swimlanes].some(axis => {
			if (axis?.kind !== 'property') return false;
			const field = access.resolve(axis.property);
			return !field.ok || field.field.encoding === 'vault-v1';
		});
		if (needsNative && !native.isReady(tasks)) {
			const scope = JSON.stringify([preset.id, preset.axes, this.indexer.getGeneration(), settings.keyMappings, settings.inlinePropertyDefinitions]);
			if (this.nativePreparation?.scope !== scope) {
				const request = { scope, generation: this.nativeLifetime };
				this.nativePreparation = request;
				void native.ensure(tasks).then(() => {
					if (this.nativePreparation !== request || this.nativeLifetime !== request.generation) return;
					this.nativePreparation = null;
					if (this.containerEl.isConnected) this.markDirty();
				}).catch(() => { /* Keep the partial result and do not retry this revision automatically. */ });
			}
		}
		const activeSearchQuery = this.getActiveSearchQuery(state.searchQuery, parentSearchUi);
		const taskIdFilter = this.resolveKanbanSearchTaskIdFilter(this.searchScope, filterSet, pipeline, settings, parentSearchUi);
		const searchActive = !!activeSearchQuery || !!parentSearchUi?.selectedParentId || this.hasKanbanSearchScopeFilters(this.searchScope);
		const signature = buildKanbanDropBoardSignature(preset, pipeline, this.getSettings());
		for (const [id, move] of this.optimisticMoves) {
			if (move.expiresAt < Date.now() || !this.indexer.getTask(id) || move.presetId && move.presetId !== preset.id || move.boardSignature && move.boardSignature !== signature) this.optimisticMoves.delete(id);
		}
		const board = queryKanbanAxisBoard({ preset, settings, tasks, propertyAccess: access,
			revision: { tasks: this.indexer.getGeneration(), settings: signature }, filterSet,
			filterEvaluationOptions: { weekNumbering: localWeekNumbering(settings.weeklyNoteFormat), getRepeatSkipDates: this.callbacks.getRepeatSkipDates, filePropertyContext: this.getFilePropertyContext(settings), projectSerialScopes: settings.projectSerialScopes },
			pinnedCache: this.getPinnedCache(), searchQuery: activeSearchQuery, taskIdFilter,
			manualOrder: this.callbacks.getManualOrder?.(preset.id), overlays: [...this.optimisticMoves.values()],
			getProjectSerialDisplay: this.callbacks.getProjectSerialDisplay });
		if (!('state' in board)) return { board, searchActive };
		const axis = decoded.ok && board.reason === 'type-conflict'
			? (board.axis === 'rows' ? decoded.axes.swimlanes : decoded.axes.columns) : null;
		const mapping = axis?.kind === 'property' && axis.property.source === 'managed'
			? settings.keyMappings.find(item => item.isSystem === false && item.canonicalKey === axis.property.key) : undefined;
		return { board: null, reason: board.reason, searchActive,
			detail: mapping && kanbanCustomPropertyConflict(mapping, settings.keyMappings, native.getTypes()) };
	}

	private renderKanbanPartialState(container: HTMLElement, board: KanbanBoardData): void {
		const ids = new Set(board.snapshot.diagnostics.map(entry => entry.taskId));
		const status = container.createDiv({ cls: 'operon-kanban-partial-state', text: t('notifications', 'kanbanPartialResults', { count: String(ids.size) }) });
		status.setAttribute('role', 'status');
		const reasons = [...new Set(board.snapshot.diagnostics.map(entry => kanbanAxisReason(entry.reason)))].join(', ');
		status.setAttribute('aria-label', `${status.textContent} ${reasons}`);
		bindOperonHoverTooltip(status, { taskColor: null, content: reasons });
	}

	private renderToolbar(
		container: HTMLElement,
		state: KanbanLeafState,
		preset: KanbanPreset,
		currentFilter: FilterSet | null,
		parentSearchUi: KanbanParentSearchUiState | null,
	): void {
		const toolbar = container.createDiv('operon-kanban-toolbar');
		const start = toolbar.createDiv('operon-kanban-toolbar-start');
		const center = toolbar.createDiv('operon-kanban-toolbar-center');
		const end = toolbar.createDiv('operon-kanban-toolbar-end');
		const kanbanPresets = this.getSettings().kanbanPresets;
		const title = start.createDiv('operon-kanban-toolbar-title');
		const titleIcon = title.createSpan('operon-kanban-toolbar-title-icon');
		setIcon(titleIcon, 'square-kanban');
		title.createDiv({
			text: t('commands', 'openKanban'),
			cls: 'operon-kanban-toolbar-title-main',
		});
		this.renderKanbanRelatedViewsButton(title, preset);
		const mobilePresetSelect = start.createEl('select', {
			cls: 'operon-kanban-toolbar-mobile-preset-select',
		});
		setAccessibleLabelWithoutTooltip(mobilePresetSelect, t('tooltips', 'selectKanbanPreset'));
		for (const entry of kanbanPresets) {
			const option = mobilePresetSelect.createEl('option', {
				text: entry.name,
				value: entry.id,
			});
			option.selected = entry.id === preset.id;
		}
		mobilePresetSelect.value = preset.id;
		mobilePresetSelect.addEventListener('change', () => {
			const nextPresetId = mobilePresetSelect.value;
			const nextPreset = kanbanPresets.find(entry => entry.id === nextPresetId);
			if (!nextPreset) {
				mobilePresetSelect.value = preset.id;
				return;
			}
			if (nextPreset.id === preset.id) return;
			this.clearParentSearchState();
			void this.updateLeafState(this.buildStateForPresetSwitch(nextPreset.id));
		});

		for (const entry of getFavoriteKanbanPresets(kanbanPresets, this.getSettings().presetFavorites)) {
			const button = center.createEl('button', {
				text: entry.name,
				cls: 'operon-kanban-toolbar-preset-button',
				attr: { type: 'button' },
			});
			button.classList.toggle('is-active', entry.id === preset.id);
			button.addEventListener('click', () => {
				this.clearParentSearchState();
				void this.updateLeafState(this.buildStateForPresetSwitch(entry.id));
			});
		}

		this.renderKanbanPresetPickerButton(end, kanbanPresets, preset);
		this.renderKanbanFilterPopoverButton(end, preset, currentFilter);

		const searchWrap = end.createDiv('operon-kanban-toolbar-search-wrap');
		this.syncKanbanSearchWrapClasses(searchWrap, state.searchQuery);
		searchWrap.addClass('has-scope-popover');
		const searchIcon = searchWrap.createSpan('operon-kanban-toolbar-search-icon');
		searchIcon.setAttribute('aria-hidden', 'true');
		setIcon(searchIcon, 'scan-search');
		if (!searchIcon.querySelector('svg')) {
			setIcon(searchIcon, 'search');
		}
		const searchInput = searchWrap.createEl('input', {
			cls: 'operon-kanban-toolbar-search',
			attr: {
				type: 'search',
				placeholder: '',
			},
		});
		setAccessibleLabelWithoutTooltip(searchInput, t('tooltips', 'searchTasksInKanban', { name: preset.name }));
		searchInput.value = state.searchQuery;
		searchInput.addEventListener('input', () => {
			const previousSearchQuery = this.ensureState().searchQuery;
			const shortcutResult = applyTaskSearchBoxShortcutCommand(
				searchInput.value,
				this.searchScope,
				this.getSettings(),
				{
					disabledKeys: KANBAN_SEARCH_BOX_DISABLED_KEYS,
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
			}
			this.parentSearchDismissed = false;
			this.parentSearchHighlightedIndex = 0;
			if (this.searchScope.projectMode !== this.parentSearchSelection?.mode) {
				this.parentSearchSelection = null;
			}
			this.setSearchQueryState(nextSearchQuery);
			if (shortcutResult.handled) {
				if (nextSearchQuery === previousSearchQuery) {
					this.markDirty();
				} else {
					this.render();
				}
			} else {
				this.syncKanbanSearchWrapClasses(searchWrap, nextSearchQuery);
				this.scheduleKanbanSearchRefresh(searchWrap);
			}
		});
		searchInput.addEventListener('keydown', event => {
			const currentParentSearchUi = this.resolveCurrentParentSearchUi();
			if (!currentParentSearchUi || !currentParentSearchUi.dropdownVisible || currentParentSearchUi.candidates.length === 0) {
				return;
			}
			if (event.key === 'ArrowDown') {
				event.preventDefault();
				this.updateParentSearchHighlight(Math.min(
					currentParentSearchUi.candidates.length - 1,
					this.parentSearchHighlightedIndex + 1,
				));
				return;
			}
			if (event.key === 'ArrowUp') {
				event.preventDefault();
				this.updateParentSearchHighlight(Math.max(0, this.parentSearchHighlightedIndex - 1));
				return;
			}
			if (event.key === 'Enter') {
				event.preventDefault();
				const candidate = currentParentSearchUi.candidates[this.parentSearchHighlightedIndex] ?? currentParentSearchUi.candidates[0];
				if (candidate) {
					this.selectParentSearchCandidate(currentParentSearchUi.mode, candidate);
				}
				return;
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				this.parentSearchDismissed = true;
				this.render();
			}
		});
		const clearButton = searchWrap.createEl('button', {
			cls: 'operon-kanban-toolbar-search-clear',
			text: '×',
			attr: {
				type: 'button',
			},
		});
		setAccessibleLabelWithoutTooltip(clearButton, t('tooltips', 'clearSearch'));
		clearButton.addEventListener('pointerdown', event => {
			event.preventDefault();
		});
		clearButton.addEventListener('click', () => {
			const previousSearchQuery = this.ensureState().searchQuery;
			this.clearKanbanSearchRefreshTimer();
			this.resetKanbanSearchScope();
			searchInput.value = '';
			this.syncKanbanSearchWrapClasses(searchWrap, '');
			searchInput.focus({ preventScroll: true });
			void this.updateLeafState({
				...this.ensureState(),
				searchQuery: '',
			});
			if (!previousSearchQuery) {
				this.markDirty();
			}
		});
		this.renderKanbanSearchScopeToolbar(searchWrap);
		this.renderParentSearchDropdown(searchWrap, parentSearchUi);

		const settingsButton = end.createEl('button', {
			cls: 'operon-kanban-toolbar-settings-button operon-kanban-toolbar-preset-settings-button',
			attr: { type: 'button' },
		});
		setIcon(settingsButton, 'settings-2');
		setAccessibleLabelWithoutTooltip(settingsButton, t('tooltips', 'editKanbanPreset', { name: preset.name }));
		bindOperonHoverTooltip(settingsButton, {
			content: t('tooltips', 'editKanbanPreset', { name: preset.name }),
			taskColor: null,
		});
		settingsButton.addEventListener('click', () => {
			if (!preset.id) return;
			this.closeActivePresetPicker();
			this.closeActiveFilterPopover();
			void this.callbacks.onOpenPresetSettings?.(preset.id);
		});
		this.applyKanbanToolbarLayoutMode(toolbar, start, center, end);
	}

	private resolveEditableKanbanFilter(preset: KanbanPreset, settings: OperonSettings): FilterSet | null {
		if (!preset.filterSetId) return null;
		const filterSet = settings.filterSets.find(entry => entry.id === preset.filterSetId) ?? null;
		return filterSet && !isSpecialDynamicFilterSet(filterSet) ? filterSet : null;
	}

	private renderKanbanFilterPopoverButton(
		container: HTMLElement,
		preset: KanbanPreset,
		currentFilter: FilterSet | null,
	): void {
		const host = container.createDiv('operon-kanban-filter-popover-host');
		const button = host.createEl('button', {
			cls: 'operon-kanban-toolbar-settings-button operon-kanban-filter-popover-button',
			attr: {
				type: 'button',
				'aria-haspopup': 'dialog',
				'aria-expanded': 'false',
			},
		});
		button.classList.toggle('is-active', currentFilter !== null);
		setIcon(button, 'funnel');
		setAccessibleLabelWithoutTooltip(button, t('table', 'filter'));
		bindOperonHoverTooltip(button, {
			content: t('table', 'filterClickHint'),
			taskColor: null,
			preferredVertical: 'above',
		});
		button.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			this.openKanbanFilterPicker(button, preset);
		});
		button.addEventListener('contextmenu', event => {
			event.preventDefault();
			event.stopPropagation();
			this.closeActivePresetPicker();
			this.closeActiveFilterPopover();
			this.openKanbanFilterPopover(host, button, preset, currentFilter);
		});
	}

	private openKanbanFilterPicker(button: HTMLButtonElement, preset: KanbanPreset): void {
		this.closeActivePresetPicker();
		this.closeActiveFilterPopover();
		button.setAttribute('aria-expanded', 'true');
		const closePicker = showFilterSetPicker(button, {
			filterSets: this.getSettings().filterSets,
			value: preset.filterSetId,
			onClose: () => button.setAttribute('aria-expanded', 'false'),
			onChooseFilter: filterSetId => {
				if (filterSetId === preset.filterSetId) return;
				void this.selectKanbanPresetFilter(preset, filterSetId).catch(error => {
					console.error('Operon: failed to select Kanban preset filter', error);
					new Notice(t('table', 'presetActionFailed'));
				});
			},
		});
		this.activeFilterPopoverClose = () => {
			button.setAttribute('aria-expanded', 'false');
			closePicker();
		};
	}

	private async selectKanbanPresetFilter(preset: KanbanPreset, filterSetId: string | null): Promise<void> {
		if (!this.callbacks.onSelectPresetFilter) throw new Error('Operon: Kanban preset save callback is unavailable.');
		await this.callbacks.onSelectPresetFilter(preset.id, preset.filterSetId, filterSetId);
	}

	private openKanbanFilterPopover(
		host: HTMLElement,
		button: HTMLButtonElement,
		preset: KanbanPreset,
		currentFilter: FilterSet | null,
	): void {
		const settings = this.getSettings();
		const expectedPresetFilterSetId = preset.filterSetId;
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
					filePropertyContext: this.getFilePropertyContext(this.getSettings()),
				},
			).length,
			saveTooltip: currentFilter
				? buildPresetFilterUsageTooltip(settings, currentFilter.id)
				: undefined,
			classNames: ['operon-kanban-filter-popover'],
			onCommit: async (filterSet, sourceFilterSetId) => {
				if (!this.callbacks.onCommitPresetFilter) {
					throw new Error('Operon: Kanban filter save callback is unavailable.');
				}
				await this.callbacks.onCommitPresetFilter({
					presetId: preset.id,
					filterSet,
					sourceFilterSetId,
					expectedPresetFilterSetId,
				});
			},
			onCommitError: error => {
				console.error('Operon: failed to save Kanban filter popover draft', error);
				new Notice(t('table', 'presetActionFailed'));
			},
			onClose: close => {
				if (this.activeFilterPopoverClose === close) this.activeFilterPopoverClose = null;
			},
			resolveFallbackFocusTarget: () => this.contentEl.querySelector<HTMLButtonElement>(
				'button.operon-kanban-filter-popover-button',
			),
		});
		this.activeFilterPopoverClose = closePopover;
	}

	private renderKanbanRelatedViewsButton(container: HTMLElement, preset: KanbanPreset): void {
		renderRelatedViewsLauncher({
			container,
			settings: this.getSettings(),
			source: { type: 'kanban', preset },
			buttonClass: 'operon-kanban-related-views-button',
			closeBeforeOpen: () => {
				this.closeActivePresetPicker();
				this.closeActiveFilterPopover();
			},
			onOpenRelatedView: target => this.callbacks.onOpenRelatedView?.(target),
			onCreateRelatedView: target => this.callbacks.onCreateRelatedView?.(target),
		});
	}

	private renderKanbanPresetPickerButton(
		container: HTMLElement,
		presets: readonly KanbanPreset[],
		activePreset: KanbanPreset,
	): void {
		const button = container.createEl('button', {
			cls: 'operon-kanban-toolbar-settings-button operon-kanban-toolbar-preset-picker-button',
			attr: {
				type: 'button',
				'aria-haspopup': 'listbox',
				'aria-expanded': 'false',
			},
		});
		const activePresetIndex = Math.max(0, presets.findIndex(entry => entry.id === activePreset.id));
		const activeLabel = getKanbanPresetPickerLabel(activePreset, activePresetIndex);
		const buttonState = resolveKanbanPresetPickerButtonState(
			activePreset,
			this.getSettings().presetFavorites,
			t('tooltips', 'selectKanbanPreset'),
			activeLabel,
		);
		button.classList.toggle('has-active-nonfavorite-preset', buttonState.hasActiveNonFavoritePreset);
		setAccessibleLabelWithoutTooltip(button, `${t('tooltips', 'selectKanbanPreset')}: ${activeLabel}`);
		setIcon(button, 'square-kanban');
		bindOperonHoverTooltip(button, {
			content: buttonState.tooltip,
			taskColor: null,
			preferredVertical: 'above',
		});
		button.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			this.closeActivePresetPicker();
			this.closeActiveFilterPopover();
			button.setAttribute('aria-expanded', 'true');
			let closePicker: (() => void) | null = null;
			closePicker = showKanbanPresetPicker(button, {
				value: activePreset.id,
				presets,
				onSelect: presetId => {
					this.clearParentSearchState();
					void this.updateLeafState(this.buildStateForPresetSwitch(presetId));
				},
				onClose: () => {
					if (button.isConnected) button.setAttribute('aria-expanded', 'false');
					if (closePicker && this.activePresetPickerClose === closePicker) {
						this.activePresetPickerClose = null;
					}
				},
				floatingHost: container.ownerDocument.body,
				floatingScrollHost: container.ownerDocument.defaultView ?? window,
				matchWidth: 280,
			});
			this.activePresetPickerClose = closePicker;
		});
	}

	private closeActivePresetPicker(): void {
		const close = this.activePresetPickerClose;
		this.activePresetPickerClose = null;
		close?.();
	}

	private closeActiveFilterPopover(): void {
		const close = this.activeFilterPopoverClose;
		this.activeFilterPopoverClose = null;
		close?.();
	}

		private applyKanbanToolbarLayoutMode(
			toolbar: HTMLElement,
			start: HTMLElement,
			center: HTMLElement,
			end: HTMLElement,
		): void {
			const updateLayout = (): void => {
				const width = toolbar.clientWidth;
				if (width <= 0) return;
				const phonePresetDropdown = isKanbanPhoneToolbarLayoutEligible(this.getSettings(), width);
				toolbar.classList.toggle('is-phone-preset-dropdown', phonePresetDropdown);
				if (phonePresetDropdown) this.closeActivePresetPicker();
				const requiredWidth = this.measureKanbanToolbarGroupWidth(start)
					+ this.measureKanbanToolbarGroupWidth(center)
					+ this.measureKanbanToolbarGroupWidth(end)
					+ 24;
				toolbar.classList.toggle('is-compact', !phonePresetDropdown && requiredWidth > width);
			};

			this.clearToolbarLayout();

			updateLayout();
			window.requestAnimationFrame(updateLayout);
			const lateUpdateTimer = window.setTimeout(updateLayout, 120);

			const observer = new ResizeObserver(() => updateLayout());
			observer.observe(toolbar);
			observer.observe(start);
			observer.observe(center);
			observer.observe(end);
			this.toolbarLayoutCleanup = () => {
				observer.disconnect();
				window.clearTimeout(lateUpdateTimer);
			};
		}

		private measureKanbanToolbarGroupWidth(group: HTMLElement): number {
			const children = Array.from(group.children) as HTMLElement[];
			if (children.length === 0) return 0;
			let total = 0;
			for (const child of children) {
				const rectWidth = Math.ceil(child.getBoundingClientRect().width);
				const naturalWidth = Math.ceil(child.scrollWidth || 0);
				total += Math.max(rectWidth, naturalWidth);
			}
			return total + Math.max(0, children.length - 1) * 8;
		}

		private clearToolbarLayout(): void {
			this.toolbarLayoutCleanup?.();
			this.toolbarLayoutCleanup = null;
		}

		private clearKanbanSearchScopePopoverPositioning(): void {
			this.kanbanSearchScopePopoverCleanup?.();
			this.kanbanSearchScopePopoverCleanup = null;
		}

	private syncKanbanSearchWrapClasses(searchWrap: HTMLElement, rawQuery: string): void {
		syncSearchScopeControlWrapClasses({
			searchWrap,
			scope: this.searchScope,
			selection: this.parentSearchSelection,
			rawQuery,
			isDefaultScope: isDefaultKanbanSearchBoxScope,
		});
	}

	private isKanbanMobileLayoutEligible(gridViewport: HTMLElement): boolean {
		if (this.ensureState().forceMobileLayout) return true;
		const settings = this.getSettings();
		const ownerWindow = getOwnerWindow(gridViewport);
		const coarsePointer = typeof ownerWindow.matchMedia === 'function'
			&& ownerWindow.matchMedia(KANBAN_MOBILE_LAYOUT_MEDIA_QUERY).matches;
		const viewportWidth = Math.ceil(
			gridViewport.getBoundingClientRect().width
			|| gridViewport.clientWidth
			|| gridViewport.parentElement?.getBoundingClientRect().width
			|| this.contentEl.getBoundingClientRect().width
			|| ownerWindow.innerWidth
			|| 0,
		);
		return settings.kanbanMobileLayoutChromeEnabled === true
			&& (coarsePointer || isKanbanMobilePlatform())
			&& viewportWidth <= settings.kanbanMobileLayoutMaxWidthPx;
	}

		private setSearchQueryState(searchQuery: string): void {
			this.state = this.normalizeState({
				...this.ensureState(),
				searchQuery,
			});
			this.lastRenderSignature = null;
		}

		private scheduleKanbanSearchRefresh(searchWrap: HTMLElement): void {
			this.clearKanbanSearchRefreshTimer();
			const ownerWindow = getOwnerWindow(searchWrap);
			this.kanbanSearchRefreshTimer = {
				win: ownerWindow,
				id: ownerWindow.setTimeout(() => {
					this.kanbanSearchRefreshTimer = null;
					if (!searchWrap.isConnected) return;
					this.refreshKanbanSearchResults(searchWrap);
				}, KANBAN_SEARCH_REFRESH_DEBOUNCE_MS),
			};
		}

		private clearKanbanSearchRefreshTimer(): void {
			if (this.kanbanSearchRefreshTimer === null) return;
			this.kanbanSearchRefreshTimer.win.clearTimeout(this.kanbanSearchRefreshTimer.id);
			this.kanbanSearchRefreshTimer = null;
		}

		private refreshKanbanSearchResults(searchWrap: HTMLElement): void {
			const root = this.contentEl.querySelector<HTMLElement>('.operon-kanban-root');
			const content = root?.querySelector<HTMLElement>('.operon-kanban-content');
			if (!root || !content) {
				this.render();
				return;
			}
			const state = this.ensureState();
			const settings = this.getSettings();
			const preset = settings.kanbanPresets.find(entry => entry.id === state.presetId) ?? settings.kanbanPresets[0] ?? null;
			if (!preset) {
				this.render();
				return;
			}
			const pipeline = preset.pipelineId
				? settings.pipelines.find(entry => entry.id === preset.pipelineId) ?? null
				: null;
			const filterSet = (() => {
				const raw = preset.filterSetId
					? settings.filterSets.find(entry => entry.id === preset.filterSetId) ?? null
					: null;
				if (raw && isSpecialDynamicFilterSet(raw)) return null;
				return raw ? stripFilterViewOnlyOptions(raw) : null;
			})();
			const parentSearchUi = pipeline
				? this.buildParentSearchUiState(state.searchQuery, pipeline, filterSet, settings, this.searchScope)
				: null;
			this.renderParentSearchDropdown(searchWrap, parentSearchUi);
			this.hoverMenu.refreshAfterRender();
			this.captureBoardScrollState(content);
			this.clearBoardLayoutRefresh();
			this.clearKanbanLazyObservers();
			cleanupOperonHoverTooltips(content);
			this.clearPools();
			content.empty();
			this.renderBoardContent(content, state, preset, pipeline, filterSet, settings, parentSearchUi);
		}

		private bindKanbanSearchScopePopoverPositioning(searchWrap: HTMLElement, popover: HTMLElement): void {
			this.clearKanbanSearchScopePopoverPositioning();
			const ownerWindow = getOwnerWindow(searchWrap);
			const ownerDocument = getOwnerDocument(searchWrap);
			const clearPosition = (): void => {
				popover.style.removeProperty('--operon-kanban-search-scope-left');
				popover.style.removeProperty('--operon-kanban-search-scope-top');
				popover.style.removeProperty('--operon-kanban-search-scope-width');
			};
			const updatePosition = (): void => {
				const root = searchWrap.closest<HTMLElement>('.operon-kanban-root');
				if (!root?.classList.contains('is-mobile-layout')) {
					clearPosition();
					return;
				}
				const viewportWidth = ownerWindow.innerWidth || ownerDocument.documentElement.clientWidth;
				if (viewportWidth <= 0) return;
				const margin = 10;
				const width = Math.max(0, Math.min(336, viewportWidth - (margin * 2)));
				const rect = searchWrap.getBoundingClientRect();
				const left = Math.max(margin, Math.min(viewportWidth - margin - width, rect.right - width));
				const top = Math.max(margin, rect.bottom + 8);
				popover.style.setProperty('--operon-kanban-search-scope-left', `${Math.round(left)}px`);
				popover.style.setProperty('--operon-kanban-search-scope-top', `${Math.round(top)}px`);
				popover.style.setProperty('--operon-kanban-search-scope-width', `${Math.round(width)}px`);
			};
			const updateWhenOpen = (): void => {
				if (searchWrap.matches(':focus-within')) {
					updatePosition();
				}
			};
			const resizeObserver = new ResizeObserver(updateWhenOpen);
			resizeObserver.observe(searchWrap);
			ownerWindow.addEventListener('resize', updateWhenOpen);
			ownerWindow.addEventListener('orientationchange', updateWhenOpen);
			searchWrap.addEventListener('focusin', updatePosition);
			searchWrap.addEventListener('pointerdown', updatePosition);
			this.kanbanSearchScopePopoverCleanup = () => {
				resizeObserver.disconnect();
				ownerWindow.removeEventListener('resize', updateWhenOpen);
				ownerWindow.removeEventListener('orientationchange', updateWhenOpen);
				searchWrap.removeEventListener('focusin', updatePosition);
				searchWrap.removeEventListener('pointerdown', updatePosition);
				clearPosition();
			};
		}

		private resolveCurrentParentSearchUi(): KanbanParentSearchUiState | null {
			const state = this.ensureState();
			const settings = this.getSettings();
			const preset = settings.kanbanPresets.find(entry => entry.id === state.presetId) ?? settings.kanbanPresets[0] ?? null;
			if (!preset) return null;
			const pipeline = preset.pipelineId
				? settings.pipelines.find(entry => entry.id === preset.pipelineId) ?? null
				: null;
			if (!pipeline) return null;
			const filterSet = (() => {
				const raw = preset.filterSetId
					? settings.filterSets.find(entry => entry.id === preset.filterSetId) ?? null
					: null;
				if (raw && isSpecialDynamicFilterSet(raw)) return null;
				return raw ? stripFilterViewOnlyOptions(raw) : null;
			})();
			return this.buildParentSearchUiState(state.searchQuery, pipeline, filterSet, settings, this.searchScope);
		}

		private renderKanbanSearchScopeToolbar(searchWrap: HTMLElement): void {
			renderSearchScopePopover({
				searchWrap,
				scope: this.searchScope,
				settings: this.getSettings(),
				selectedParent: this.parentSearchSelection,
				classNames: KANBAN_SEARCH_SCOPE_CONTROL_CLASSES,
				groups: KANBAN_SEARCH_SCOPE_GROUPS,
				disabledKeys: KANBAN_SEARCH_BOX_DISABLED_KEYS,
				unavailableTooltip: t('modals', 'taskFinderScopeUnavailable'),
				onPopoverCreated: popover => this.bindKanbanSearchScopePopoverPositioning(searchWrap, popover),
				onToggle: key => {
					const previousProjectMode = this.searchScope.projectMode;
					this.searchScope = toggleTaskSearchBoxScope(this.searchScope, key, {
						preserveTerminalStateScopes: true,
					});
					if (previousProjectMode !== this.searchScope.projectMode) {
						this.parentSearchSelection = null;
					}
					this.parentSearchDismissed = false;
					this.parentSearchHighlightedIndex = 0;
					this.markDirty();
				},
				onClearParent: () => {
					this.parentSearchSelection = null;
					this.parentSearchDismissed = false;
					this.parentSearchHighlightedIndex = 0;
					this.markDirty();
				},
				onRefocus: () => this.focusKanbanSearchInput(),
				selectedParentClearControl: { kind: 'text', text: '×' },
			});
		}

		private renderParentSearchDropdown(
			searchWrap: HTMLElement,
			parentSearchUi: KanbanParentSearchUiState | null,
		): void {
			renderParentSearchDropdown({
				searchWrap,
				parentSearchUi,
				highlightedIndex: this.parentSearchHighlightedIndex,
				classNames: KANBAN_SEARCH_SCOPE_CONTROL_CLASSES,
				noParentsText: t('notifications', 'kanbanParentSearchNoParents'),
				onSelect: candidate => {
					if (!parentSearchUi) return;
					this.selectParentSearchCandidate(parentSearchUi.mode, candidate);
				},
			});
		}

	private getPresetLayout(): ReturnType<typeof resolveKanbanPresetLayout> {
		const settings = this.getSettings();
		return resolveKanbanPresetLayout(settings.kanbanPresets.find(preset => preset.id === this.ensureState().presetId) ?? settings.kanbanPresets[0]);
	}

	private renderCellSizeControls(boardEl: HTMLElement, width = false): void {
		if (!(width ? this.callbacks.onSetColumnWidth : this.callbacks.onSetCellHeight)) return;
		const controls = boardEl.createDiv(`operon-kanban-cell-${width ? 'width' : 'height'}-controls`);
		controls.setAttribute('role', 'group');
		setAccessibleLabelWithoutTooltip(controls, t('settings', width ? 'kanbanExpandedColumnWidth' : 'kanbanCellHeight'));
		for (const direction of [-1, 1] as const) {
			const button = controls.createEl('button', {
				cls: `operon-kanban-toolbar-settings-button operon-kanban-cell-size-button operon-kanban-cell-${width ? 'width' : 'height'}-button`,
				attr: { type: 'button', 'data-size-direction': String(direction) },
			});
			setIcon(button, direction === 1 ? 'plus' : 'minus');
			button.addEventListener('click', () => { void this.changeCellSize(direction, width); });
		}
		this.syncCellSizeControls(width);
	}

	private syncCellSizeControls(width = false): void {
		const focused = this.contentEl.querySelector<HTMLButtonElement>(`.operon-kanban-cell-${width ? 'width' : 'height'}-button:focus`);
		const height = width ? this.getPresetLayout().columnWidthPx : this.getPresetLayout().cellHeightPx;
		const options: readonly number[] = width ? KANBAN_COLUMN_WIDTH_OPTIONS : KANBAN_CELL_HEIGHT_OPTIONS;
		const index = options.indexOf(height);
		for (const button of Array.from(this.contentEl.querySelectorAll<HTMLButtonElement>(`.operon-kanban-cell-${width ? 'width' : 'height'}-button`))) {
			const direction = Number(button.dataset.sizeDirection);
			button.disabled = options[index + direction] === undefined;
			// Keep keyboard focus while persistence is pending; the action guard
			// rejects repeat activation without disabling the focused element.
			button.setAttribute('aria-disabled', String(button.disabled || this.cellSizeSavePending));
			const action = t('settings', width ? (direction === 1 ? 'kanbanColumnWidthIncrease' : 'kanbanColumnWidthDecrease') : (direction === 1 ? 'kanbanCellHeightIncrease' : 'kanbanCellHeightDecrease'));
			const current = `${t('settings', width ? 'kanbanExpandedColumnWidth' : 'kanbanCellHeight')}: ${height} px`;
			setAccessibleLabelWithoutTooltip(button, `${action}. ${current}`);
			bindOperonHoverTooltip(button, { title: action, content: current, taskColor: null });
		}
		if (focused?.disabled) this.restoreCellSizeControlFocus(focused.dataset.sizeDirection ?? '', width);
	}

	private restoreCellSizeControlFocus(direction: string, width = false): void {
		const buttons = Array.from(this.contentEl.querySelectorAll<HTMLButtonElement>(`.operon-kanban-cell-${width ? 'width' : 'height'}-button`));
		const target = buttons.find(button => !button.disabled && button.dataset.sizeDirection === direction)
			?? buttons.find(button => !button.disabled);
		target?.focus({ preventScroll: true });
	}

	private async changeCellSize(direction: 1 | -1, width = false): Promise<void> {
		if (this.cellSizeSavePending || !(width ? this.callbacks.onSetColumnWidth : this.callbacks.onSetCellHeight)) return;
		const settings = this.getSettings();
		const preset = settings.kanbanPresets.find(entry => entry.id === this.ensureState().presetId) ?? settings.kanbanPresets[0];
		if (!preset) return;
		const expected = structuredClone(preset);
		const current = width ? this.getPresetLayout().columnWidthPx : this.getPresetLayout().cellHeightPx;
		const options: readonly number[] = width ? KANBAN_COLUMN_WIDTH_OPTIONS : KANBAN_CELL_HEIGHT_OPTIONS;
		const next = options[options.indexOf(current) + direction];
		if (next === undefined) return;
		this.cellSizeSavePending = true;
		this.syncCellSizeControls();
		this.syncCellSizeControls(true);
		try {
			if (width) await this.callbacks.onSetColumnWidth!(expected, next);
			else await this.callbacks.onSetCellHeight!(expected, normalizeKanbanCellHeightPx(next));
		} catch (error) {
			console.error('Operon: Kanban cell size save failed', error);
			new Notice(t('settings', width ? 'kanbanColumnWidthSaveFailed' : 'kanbanCellHeightSaveFailed'));
		} finally {
			this.cellSizeSavePending = false;
			this.syncCellSizeControls();
			this.syncCellSizeControls(true);
		}
	}

	private renderBoard(container: HTMLElement, board: KanbanBoardData, searchActive: boolean): void {
		const boardEl = container.createDiv('operon-kanban-board');
  this.mountPools(boardEl, board.preset.id);
		boardEl.dataset.kanbanDropBoardSignature = buildKanbanDropBoardSignature(board.preset, board.pipeline, this.getSettings());
		this.bindBoardDelegatedCardEvents(boardEl);
		const hasSwimlanes = !board.snapshot.rowAxisHidden;
		if (hasSwimlanes) this.renderCellSizeControls(boardEl);
		this.renderCellSizeControls(boardEl, true);
		boardEl.toggleClass('is-no-swimlanes', !hasSwimlanes);
		boardEl.style.setProperty('--operon-kanban-cell-height', `${this.getPresetLayout().cellHeightPx}px`);
		boardEl.toggleClass('is-manual-order', hasManualKanbanSorting(board.preset));
		boardEl.style.setProperty('--operon-kanban-column-width', `${this.getPresetLayout().columnWidthPx}px`);
		boardEl.style.setProperty('--operon-kanban-collapsed-width', `${KANBAN_COLLAPSED_COLUMN_WIDTH_PX}px`);
		boardEl.style.setProperty('--operon-kanban-lane-column-width', `${clampKanbanLaneColumnWidth(this.lastLaneColumnWidthPx ?? KANBAN_LANE_COLUMN_MIN_WIDTH_PX)}px`);
		const state = this.ensureState();
		let allTasks = this.indexer.getAllTasks();
		let taskLookup = createCompactTaskLookup(allTasks);
		let workflowStatusIdentityIndex = buildWorkflowStatusIdentityIndex(this.getSettings().pipelines);
		let collapsedStatusIds = this.resolveCollapsedStatusIds(board, state, searchActive);
		let collapsedLaneKeys = this.resolveCollapsedLaneKeys(board, state, searchActive);

		const gridViewport = boardEl.createDiv('operon-kanban-grid-viewport');
		// One delegated listener replaces the former per-cell viewport scroll
		// listeners: hide any open quick-add overlay and clear the axis once.
		gridViewport.addEventListener('scroll', () => {
			this.hideCellQuickAdds(boardEl);
			boardEl.dispatchEvent(new Event('operon-kanban-axis-clear'));
			this.closeTaskNotePopoverForUserScroll();
		}, { passive: true });
		const gridContent = gridViewport.createDiv('operon-kanban-grid-content');
		this.restoreBoardBottomScrollCompensation(gridContent);
		const renderAsMobileLayout = this.isKanbanMobileLayoutEligible(gridViewport);
		boardEl.closest<HTMLElement>('.operon-kanban-root')?.classList.toggle('is-mobile-layout', renderAsMobileLayout);
		boardEl.classList.toggle('is-mobile-layout', renderAsMobileLayout);
		const headerRow = gridContent.createDiv('operon-kanban-header-row');
		if (hasSwimlanes) {
			const corner = headerRow.createDiv('operon-kanban-corner-cell');
			this.renderCornerSummary(corner, board.relevantTasks.length);
		}
		const columnHeaderByStatusId = new Map<string, HTMLElement>();

		const createHeader = (index: number): HTMLElement => {
			const column = board.columns[index];
			const header = headerRow.createDiv('operon-kanban-column-header');
			header.dataset.kanbanStatusId = column.statusId;
			columnHeaderByStatusId.set(column.statusId, header);
			const isCollapsed = collapsedStatusIds.has(column.statusId);
			header.classList.toggle('is-collapsed', isCollapsed);
			if (column.color) {
				header.style.setProperty('--operon-kanban-status-color', column.color);
			}
			const title = header.createDiv('operon-kanban-column-header-title');
			title.setText(column.statusLabel);
				const toggle = header.createEl('button', {
					cls: 'operon-kanban-column-count-button',
					text: String(column.count),
					attr: {
						type: 'button',
					},
				});
				setAccessibleLabelWithoutTooltip(toggle, isCollapsed
					? t('tooltips', 'expandKanbanColumn', { name: column.statusLabel })
					: t('tooltips', 'collapseKanbanColumn', { name: column.statusLabel }));
				bindOperonHoverTooltip(toggle, {
					content: column.statusLabel,
					taskColor: column.color || null,
					tooltipClassName: 'operon-kanban-axis-tooltip',
				});
				toggle.addEventListener('click', () => {
					if (this.isStatusAutoCollapsed(this.lastRenderedBoard ?? board, column)) {
						const state = this.ensureState();
						const statusToken = this.buildStatusCollapseToken(board.preset, column.statusId);
						const isTemporarilyExpanded = this.temporarilyExpandedAutoCollapsedStatusTokens.has(statusToken);
						const isManuallyCollapsed = state.collapsedStatusIds.includes(column.statusId);
						if (collapsedStatusIds.has(column.statusId)) {
							this.temporarilyExpandedAutoCollapsedStatusTokens.add(statusToken);
							if (isManuallyCollapsed) {
								const nextCollapsed = new Set(state.collapsedStatusIds);
								nextCollapsed.delete(column.statusId);
							void this.updateLeafState(this.withCurrentPresetCollapseState({
								collapsedStatusIds: Array.from(nextCollapsed),
							}));
							return;
						}
						this.render();
							return;
						}
						if (isTemporarilyExpanded) {
							this.temporarilyExpandedAutoCollapsedStatusTokens.delete(statusToken);
							this.render();
							return;
						}
				}
				const nextCollapsed = new Set(this.ensureState().collapsedStatusIds);
				if (nextCollapsed.has(column.statusId)) {
					nextCollapsed.delete(column.statusId);
				} else {
					nextCollapsed.add(column.statusId);
				}
				void this.updateLeafState(this.withCurrentPresetCollapseState({
					collapsedStatusIds: Array.from(nextCollapsed),
				}));
			});
			return header;
		};

		const laneLabelByKey = new Map<string, HTMLElement>();
		const deferredCells: KanbanDeferredCellEntry[] = [];

		const createRow = (index: number): HTMLElement => {
			const lane = board.lanes[index];
			const row = gridContent.createDiv('operon-kanban-row');
			row.dataset.kanbanLaneKey = lane.key;
			const isLaneCollapsed = hasSwimlanes && collapsedLaneKeys.has(lane.key);
			row.classList.toggle('is-collapsed', isLaneCollapsed);
			let laneLabel: HTMLElement | null = null;
			if (hasSwimlanes) {
				laneLabel = row.createDiv('operon-kanban-lane-label');
				laneLabel.dataset.kanbanLaneKey = lane.key;
				laneLabelByKey.set(lane.key, laneLabel);
				laneLabel.classList.toggle('is-collapsed', isLaneCollapsed);
				laneLabel.classList.toggle('is-no-value', lane.isNoValue);
				if (lane.color) {
					laneLabel.style.setProperty('--operon-kanban-lane-color', lane.color);
				}
				const laneDisplayLabel = formatKanbanSwimlaneDisplayLabel(lane.label);
				const laneTitle = laneLabel.createDiv('operon-kanban-lane-title');
				renderKanbanSwimlaneTitle(laneTitle, laneDisplayLabel);
				const laneToggle = laneLabel.createEl('button', {
					cls: 'operon-kanban-lane-count-button',
					text: String(lane.count),
					attr: {
						type: 'button',
					},
				});
				setAccessibleLabelWithoutTooltip(laneToggle, isLaneCollapsed
					? t('tooltips', 'expandKanbanSwimlane', { name: laneDisplayLabel })
					: t('tooltips', 'collapseKanbanSwimlane', { name: laneDisplayLabel }));
				bindOperonHoverTooltip(laneToggle, {
					content: laneDisplayLabel,
					taskColor: lane.color || null,
					tooltipClassName: 'operon-kanban-axis-tooltip',
				});
					laneToggle.addEventListener('click', () => {
						if (this.isLaneAutoCollapsed(this.lastRenderedBoard ?? board, lane)) {
							const state = this.ensureState();
							const laneToken = this.buildLaneCollapseToken(board.preset, lane.key);
							const isTemporarilyExpanded = this.temporarilyExpandedAutoCollapsedLaneTokens.has(laneToken);
							const isManuallyCollapsed = state.collapsedLaneKeys.includes(lane.key);
							if (collapsedLaneKeys.has(lane.key)) {
								this.temporarilyExpandedAutoCollapsedLaneTokens.add(laneToken);
								if (isManuallyCollapsed) {
									const nextCollapsed = new Set(state.collapsedLaneKeys);
									nextCollapsed.delete(lane.key);
								void this.updateLeafState(this.withCurrentPresetCollapseState({
									collapsedLaneKeys: Array.from(nextCollapsed),
								}));
								return;
							}
							this.render();
								return;
							}
							if (isTemporarilyExpanded) {
								this.temporarilyExpandedAutoCollapsedLaneTokens.delete(laneToken);
								this.render();
								return;
							}
					}
					const nextCollapsed = new Set(this.ensureState().collapsedLaneKeys);
					if (nextCollapsed.has(lane.key)) {
						nextCollapsed.delete(lane.key);
					} else {
						nextCollapsed.add(lane.key);
					}
					void this.updateLeafState(this.withCurrentPresetCollapseState({
						collapsedLaneKeys: Array.from(nextCollapsed),
					}));
				});
			}

			return row;
		};
		const createCell = (row: HTMLElement, rowIndex: number, columnIndex: number): HTMLElement => {
			const lane = board.lanes[rowIndex];
			const column = board.columns[columnIndex];
			const isLaneCollapsed = hasSwimlanes && collapsedLaneKeys.has(lane.key);

			const cell = row.createDiv('operon-kanban-cell');
			cell.dataset.kanbanStatusId = column.statusId;
			cell.dataset.kanbanLaneKey = lane.key;
			const cellKey = buildKanbanCellKey(column.statusId, lane.key);
			const saved = this.virtualCellScrolls.get(cellKey);
			if (saved) this.pendingCellScrollRestores.set(cellKey, { top: saved.top, anchors: saved.anchors, expiresAt: Date.now() + KANBAN_CELL_SCROLL_RESTORE_TTL_MS });
			const tasks = board.getCellTasks(column.statusId, lane.key);
			const taskCount = board.getCellCount(column.statusId, lane.key);
			const isColumnCollapsed = collapsedStatusIds.has(column.statusId);
			const isSearchCollapsed = searchActive && board.snapshot.countsComplete && taskCount === 0;
			const isCollapsed = isColumnCollapsed || isLaneCollapsed || isSearchCollapsed;
			cell.classList.toggle('is-collapsed', isCollapsed);
			cell.classList.toggle('is-scroll-limited', !isCollapsed);
			if (column.color) {
				cell.style.setProperty('--operon-kanban-status-color', column.color);
			}
			if (lane.color) {
				cell.style.setProperty('--operon-kanban-lane-color', lane.color);
			}
			this.bindCellDropTarget(cell, column, lane, board.preset);
			if (isCollapsed) {
				this.renderCollapsedCellSummary(cell, taskCount);
				return cell;
			}
			// Row geometry is already fixed before cards materialize or scroll is restored.
			deferredCells.push({
				cell,
				materialize: this.createKanbanCellMaterializer(
					cell,
					tasks,
					board,
					column,
					lane,
					allTasks,
					taskLookup,
					workflowStatusIdentityIndex,
					renderAsMobileLayout,
				),
			});
			return cell;
		};

		const removeHeader = (header: HTMLElement): void => {
			columnHeaderByStatusId.delete(header.dataset.kanbanStatusId ?? '');
			cleanupOperonHoverTooltips(header);
		};
		const removeRow = (row: HTMLElement): void => {
			laneLabelByKey.delete(row.dataset.kanbanLaneKey ?? '');
			cleanupOperonHoverTooltips(row);
		};
		let headerHeight = 54;
		// Measure only axis labels once, never cells or cards. Width remains stable while scrolling.
		const measureAxes = (): void => {
			if (gridViewport.getBoundingClientRect().width <= 0) return;
			const host = boardEl.createDiv('operon-kanban-axis-measure');
			host.setAttribute('aria-hidden', 'true');
			const headers = board.columns.map(column => {
				const header = host.createDiv('operon-kanban-column-header');
				const collapsed = collapsedStatusIds.has(column.statusId);
				header.toggleClass('is-collapsed', collapsed);
				header.style.width = `${collapsed ? KANBAN_COLLAPSED_COLUMN_WIDTH_PX : this.getPresetLayout().columnWidthPx}px`;
				header.createDiv({ cls: 'operon-kanban-column-header-title', text: column.statusLabel });
				const count = header.createEl('button', { cls: 'operon-kanban-column-count-button', text: String(column.count) });
				count.tabIndex = -1;
				return header;
			});
			const titles = hasSwimlanes ? board.lanes.map(lane => {
				const label = host.createDiv('operon-kanban-lane-label');
				label.toggleClass('is-collapsed', collapsedLaneKeys.has(lane.key));
				const title = label.createDiv('operon-kanban-lane-title');
				renderKanbanSwimlaneTitle(title, formatKanbanSwimlaneDisplayLabel(lane.label));
				const count = label.createEl('button', { cls: 'operon-kanban-lane-count-button', text: String(lane.count) });
				count.tabIndex = -1;
				return title;
			}) : [];
			if (hasSwimlanes) this.refreshLaneColumnWidth(boardEl, titles);
			headerHeight = headers.reduce((height, header) => Math.max(height, header.getBoundingClientRect().height), 54);
			host.remove();
		};
		measureAxes();
		const scope = JSON.stringify([board.preset.id, buildKanbanDropBoardSignature(board.preset, board.pipeline, this.getSettings())]);
		if (scope !== this.virtualScrollScope) {
			this.virtualCellScrolls.clear();
			this.pendingCellScrollRestores.clear();
			this.virtualScrollScope = scope;
		}
		const refreshGeometry = (): void => {
			boardEl.style.setProperty('--operon-kanban-header-height', `${headerHeight}px`);
			const computed = getOwnerWindow(boardEl).getComputedStyle(boardEl);
			const rail = hasSwimlanes ? Number.parseFloat(computed.getPropertyValue('--operon-kanban-active-lane-column-width')) || this.lastLaneColumnWidthPx || KANBAN_LANE_COLUMN_MIN_WIDTH_PX : 0;
			this.cellViewport?.update({
				rows: board.lanes.map(lane => ({ key: lane.key, size: collapsedLaneKeys.has(lane.key) ? 54 : this.getPresetLayout().cellHeightPx })),
				columns: board.columns.map(column => ({ key: column.statusId, size: collapsedStatusIds.has(column.statusId) ? KANBAN_COLLAPSED_COLUMN_WIDTH_PX : this.getPresetLayout().columnWidthPx })),
				gap: 10, railWidth: rail, headerHeight, classic: !hasSwimlanes,
			});
		};
		this.cellViewport = new KanbanCellViewport({
			viewport: gridViewport, content: gridContent, header: headerRow,
			createHeader, createRow, createCell, removeHeader, removeRow,
			removeCell: cell => {
				this.rememberVirtualCellScroll(cell);
				this.unobserveKanbanCellContent(cell);
				this.pendingCellMaterializers.delete(cell);
				this.clearCellQuickAdd(cell);
				this.cleanupVirtualCardBindings(cell);
				cleanupOperonHoverTooltips(cell);
			},
			keepCell: cell => this.shouldKeepVirtualCell(cell),
			beforeFirstMount: () => { this.restoreBoardScrollState(gridViewport); },
			afterMount: () => {
				this.activateDeferredCellMaterialization(gridViewport, deferredCells.splice(0));
			},
			onResize: () => { measureAxes(); refreshGeometry(); },
		});
		this.refreshVirtualLayout = refreshGeometry;
		this.updateVirtualBoard = next => {
			board = next;
			allTasks = this.indexer.getAllTasks();
			taskLookup = createCompactTaskLookup(allTasks);
			workflowStatusIdentityIndex = buildWorkflowStatusIdentityIndex(this.getSettings().pipelines);
			collapsedStatusIds = this.resolveCollapsedStatusIds(board, this.ensureState(), searchActive);
			collapsedLaneKeys = this.resolveCollapsedLaneKeys(board, this.ensureState(), searchActive);
			const rows = new Set(board.lanes.map(lane => lane.key));
			const columns = new Set(board.columns.map(column => column.statusId));
			refreshGeometry();
			for (const [key, entry] of this.virtualCellScrolls) if (!rows.has(entry.row) || !columns.has(entry.column)) {
				this.virtualCellScrolls.delete(key);
				this.pendingCellScrollRestores.delete(key);
			}
		};
		refreshGeometry();
		this.bindBoardAxisHighlighting(boardEl, columnHeaderByStatusId, laneLabelByKey);
		this.bindBoardScrollStateTracking(gridViewport);
		this.restoreBoardViewportAnchor(gridViewport);
		this.bindKanbanMobileLayout(boardEl, gridViewport, hasSwimlanes);
		this.bindBoardLayoutRefresh(boardEl, [], hasSwimlanes);
	}

	private shouldKeepVirtualCell(cell: HTMLElement): boolean {
  if (cell === this.propertyDropCell) return true;
		const active = cell.ownerDocument.activeElement;
		if ((active && cell.contains(active)) || hasFloatingPanelForRoot(cell)) return true;
		const key = buildKanbanCellKey(cell.dataset.kanbanStatusId ?? '', cell.dataset.kanbanLaneKey ?? '');
		for (const pending of this.virtualDropCells.values()) if (pending.source === key || pending.target === key) return true;
		if (cell.matches('.is-drop-target') || cell.querySelector('.is-mobile-touch-dragging')) return true;
		const source = this.draggedCardContext;
		if (source && cell.dataset.kanbanStatusId === source.sourceStatusId && cell.dataset.kanbanLaneKey === source.sourceLaneKey) return true;
		if (this.hoverMenuAnchor && cell.contains(this.hoverMenuAnchor) && this.hoverMenu.isActive(this.hoverMenuAnchor.closest<HTMLElement>('[data-operon-task-id]')?.dataset.operonTaskId ?? '')) return true;
		return key === this.activeTaskNoteCellKey || key === this.pendingTaskNoteOpen?.cellKey;
	}

	private cleanupVirtualCardBindings(root: HTMLElement): void {
		for (const trigger of Array.from(root.querySelectorAll<HTMLElement>('[data-operon-contextual-trigger]'))) {
			this.cellHoverCleanups.get(trigger)?.();
			this.cellHoverCleanups.delete(trigger);
		}
		if (this.hoverMenuAnchor && root.contains(this.hoverMenuAnchor)) this.hoverMenuAnchor = null;
	}

	private rememberVirtualCellScroll(cell: HTMLElement): void {
		if (this.virtualScrollScope === null) return;
		const row = cell.dataset.kanbanLaneKey;
		const column = cell.dataset.kanbanStatusId;
		if (row === undefined || column === undefined || cell.classList.contains('is-collapsed')) return;
		const key = buildKanbanCellKey(column, row);
		const pending = this.pendingCellScrollRestores.get(key);
		const top = pending ? Math.max(pending.top, cell.scrollTop) : cell.scrollTop;
		if (top <= 0) { this.virtualCellScrolls.delete(key); return; }
		const anchors = this.collectCellScrollAnchors(cell);
		this.virtualCellScrolls.set(key, { row, column, top, anchors: anchors.length ? anchors : pending?.anchors ?? [] });
	}

	private createKanbanCellMaterializer(
		cell: HTMLElement,
		tasks: IndexedTask[],
		board: KanbanBoardData,
		column: KanbanColumn,
		lane: KanbanLane,
		allTasks: IndexedTask[],
		taskLookup: CompactTaskLookupContext,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex,
		readOnlyChips: boolean,
		retainedCards?: ReadonlyMap<string, HTMLElement>,
	): (viewportHeightPx: number) => KanbanCellRenderFinalizer {
		return (viewportHeightPx) => {
			cell.style.removeProperty('min-height');
			this.bindCellQuickAdd(cell, column, lane, board.preset);
			return this.renderInitialCellTasks(
				cell,
				tasks,
				board.pipeline,
				board.preset,
				column.statusId,
				lane.key,
				allTasks,
				taskLookup,
				workflowStatusIdentityIndex,
				readOnlyChips,
				viewportHeightPx,
				retainedCards,
			);
		};
	}

	private renderInitialCellTasks(
		cell: HTMLElement,
		tasks: IndexedTask[],
		pipeline: Pipeline | null,
		preset: KanbanPreset,
		statusId: string,
		laneKey: string,
		allTasks: IndexedTask[],
		taskLookup: CompactTaskLookupContext,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex,
		readOnlyChips: boolean,
		viewportHeightPx: number,
		retainedCards?: ReadonlyMap<string, HTMLElement>,
	): KanbanCellRenderFinalizer {
		const requestedLimit = resolveKanbanCellInitialRenderLimit({
			taskCount: tasks.length,
			renderBatchSize: KANBAN_CARD_RENDER_BATCH_SIZE,
			viewportHeightPx,
			savedScrollTopPx: this.getPendingCellScrollTop(statusId, laneKey),
			cardHeightPx: KANBAN_ESTIMATED_CARD_HEIGHT_PX,
			cardGapPx: KANBAN_ESTIMATED_CARD_GAP_PX,
		});
		// Keep already materialized cards during settlement, including scrolled batches.
		let retainedLimit = 0;
		if (retainedCards) {
			for (let index = 0; index < tasks.length; index++) {
				if (retainedCards.has(tasks[index].operonId)) retainedLimit = index + 1;
			}
		}
		const initialLimit = retainedCards
			? Math.min(tasks.length, Math.max(requestedLimit, retainedLimit, Number(cell.dataset.kanbanVisibleCount) || 0))
			: requestedLimit;
		this.renderTaskCardBatch(cell, tasks, 0, initialLimit, pipeline, preset, statusId, laneKey, allTasks, taskLookup, workflowStatusIdentityIndex, readOnlyChips, null, retainedCards);
		cell.dataset.kanbanVisibleCount = String(initialLimit);
		return {
			commit: () => {
				if (tasks.length > initialLimit) {
					this.attachCellLazySentinel(cell, tasks, pipeline, preset, statusId, laneKey, allTasks, taskLookup, workflowStatusIdentityIndex, readOnlyChips);
				}
				this.restoreCellScrollIfPending(cell);
			},
		};
	}

	private renderTaskCardBatch(
		cell: HTMLElement,
		tasks: IndexedTask[],
		startIndex: number,
		endIndex: number,
		pipeline: Pipeline | null,
		preset: KanbanPreset,
		statusId: string,
		laneKey: string,
		allTasks: IndexedTask[],
		taskLookup: CompactTaskLookupContext,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex,
		readOnlyChips: boolean,
		beforeEl: HTMLElement | null,
		retainedCards?: ReadonlyMap<string, HTMLElement>,
	): void {
		let nextCard = retainedCards ? cell.querySelector<HTMLElement>(':scope > .operon-kanban-card') : null;
		for (let index = startIndex; index < endIndex; index++) {
			const task = tasks[index];
			if (!task) continue;
			const card = retainedCards?.get(task.operonId)
				?? this.renderTaskCard(cell, task, pipeline, preset, statusId, laneKey, allTasks, taskLookup, workflowStatusIdentityIndex, readOnlyChips, false, 0);
			if (retainedCards) {
				if (card !== nextCard) cell.insertBefore(card, nextCard);
				nextCard = card.nextElementSibling as HTMLElement | null;
			} else if (beforeEl) {
				cell.insertBefore(card, beforeEl);
			}
		}
	}

	private attachCellLazySentinel(
		cell: HTMLElement,
		tasks: IndexedTask[],
		pipeline: Pipeline | null,
		preset: KanbanPreset,
		statusId: string,
		laneKey: string,
		allTasks: IndexedTask[],
		taskLookup: CompactTaskLookupContext,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex,
		readOnlyChips: boolean,
	): void {
		this.clearCellLazySentinelObserver(cell);
		const sentinel = cell.createDiv('operon-kanban-lazy-sentinel');
		sentinel.setAttr('aria-hidden', 'true');
		const setSentinelNextTaskId = (visibleCount: number): void => {
			const nextTaskId = tasks[visibleCount]?.operonId ?? '';
			if (nextTaskId) {
				sentinel.dataset.kanbanNextTaskId = nextTaskId;
			} else {
				delete sentinel.dataset.kanbanNextTaskId;
			}
		};
		setSentinelNextTaskId(Number(cell.dataset.kanbanVisibleCount ?? '0') || 0);
		let observer: IntersectionObserver;
		observer = new (getOwnerWindow(cell) as Window & { IntersectionObserver: typeof IntersectionObserver }).IntersectionObserver((entries) => {
			if (!cell.isConnected || this.cellLazySentinelObservers.get(cell) !== observer) return;
			if (!entries.some(entry => entry.isIntersecting)) return;
			const currentVisible = Number(cell.dataset.kanbanVisibleCount ?? '0') || 0;
			if (currentVisible >= tasks.length) {
				observer.disconnect();
				this.forgetKanbanLazyObserver(observer);
				if (this.cellLazySentinelObservers.get(cell) === observer) {
					this.cellLazySentinelObservers.delete(cell);
				}
				sentinel.remove();
				return;
			}
			const nextVisible = Math.min(tasks.length, currentVisible + KANBAN_CARD_RENDER_BATCH_SIZE);
			this.renderTaskCardBatch(cell, tasks, currentVisible, nextVisible, pipeline, preset, statusId, laneKey, allTasks, taskLookup, workflowStatusIdentityIndex, readOnlyChips, sentinel);
			cell.dataset.kanbanVisibleCount = String(nextVisible);
			setSentinelNextTaskId(nextVisible);
			this.scheduleBoardLayoutRefreshFromCell(cell);
			if (nextVisible >= tasks.length) {
				observer.disconnect();
				this.forgetKanbanLazyObserver(observer);
				if (this.cellLazySentinelObservers.get(cell) === observer) {
					this.cellLazySentinelObservers.delete(cell);
				}
				sentinel.remove();
			}
			this.restoreCellScrollIfPending(cell);
		}, { root: cell, rootMargin: '0px' });
		this.kanbanLazyObservers.push(observer);
		this.cellLazySentinelObservers.set(cell, observer);
		observer.observe(sentinel);
	}

	private activateDeferredCellMaterialization(
		_gridViewport: HTMLElement,
		deferredCells: KanbanDeferredCellEntry[],
	): void {
		const heights = deferredCells.map(entry => entry.cell.clientHeight);
		const finalizers = deferredCells.map((entry, index) => entry.materialize(heights[index]));
		for (const finalizer of finalizers) finalizer.commit();
	}

	private materializeKanbanCellIfPending(cell: HTMLElement | null): boolean {
		return cell ? this.materializeKanbanCellsIfPending([cell]) : false;
	}

	private materializeKanbanCellsIfPending(cells: readonly HTMLElement[]): boolean {
		const heights = new Map(cells.filter(cell => this.pendingCellMaterializers.has(cell)).map(cell => [cell, cell.clientHeight]));
		const finalizers: KanbanCellRenderFinalizer[] = [];
		for (const cell of cells) {
			const materialize = this.pendingCellMaterializers.get(cell);
			if (!materialize) continue;
			this.pendingCellMaterializers.delete(cell);
			finalizers.push(materialize(heights.get(cell) ?? 0));
		}
		for (const finalizer of finalizers) finalizer.commit();
		return finalizers.length > 0;
	}

	private bindBoardDelegatedCardEvents(boardEl: HTMLElement): void {
		boardEl.addEventListener('click', event => {
			const target = asHTMLElement(event.target, boardEl);
			if (!target) return;

			if (boardEl.classList.contains('is-mobile-layout') && target.matches('.operon-kanban-cell.is-collapsed')) {
				if (this.draggedCardContext || this.poolDragActive) return;
				if (this.cellQuickAddCleanups.has(target)) this.clearCellQuickAdd(target);
				else this.showCollapsedQuickAdd(target, boardEl);
				return;
			}

			const descendantToggle = target.closest<HTMLButtonElement>('.operon-kanban-descendant-toggle');
			if (descendantToggle && !descendantToggle.disabled) {
				const card = descendantToggle.closest<HTMLElement>('.operon-kanban-card');
				const taskId = card?.dataset.operonTaskId;
				if (!taskId) return;
				event.preventDefault();
				event.stopPropagation();
				this.toggleDescendantPreview(taskId);
				return;
			}

			if (
				closestInteractiveKanbanChipRow(target)
				|| closestKanbanNotePreview(target)
				|| target.closest('.operon-calendar-status-button, .operon-calendar-hover-menu, a.internal-link')
			) return;
			const card = target.closest<HTMLElement>('.operon-kanban-card');
			const taskId = card?.dataset.operonTaskId;
			if (!card || !taskId || !boardEl.contains(card)) return;
			event.stopPropagation();
			if (isTaskSourceOpenModifierClick(event) && this.callbacks.onOpenTaskSource) {
				event.preventDefault();
				void Promise.resolve(this.callbacks.onOpenTaskSource(taskId)).catch(error => {
					console.error('Operon: failed to open Kanban task source', error);
				});
				return;
			}
			void this.callbacks.onItemAction?.(taskId, 'openEditor');
		});

		boardEl.addEventListener('dragstart', event => {
   if (this.poolDragActive) { event.preventDefault(); return; }
			const target = asHTMLElement(event.target, boardEl);
			if (target && isKanbanCardInteractionTarget(target)) {
				event.preventDefault();
				event.stopPropagation();
				return;
			}
			const card = target?.closest<HTMLElement>('.operon-kanban-card');
			if (!card || card.dataset.kanbanPreview === 'true') return;
			if (boardEl.classList.contains('is-mobile-layout') && boardEl.dataset.kanbanMobileTouchPointerActive === 'true') {
				event.preventDefault();
				return;
			}
			const taskId = card.dataset.operonTaskId;
			const sourceLaneKey = card.dataset.kanbanLaneKey;
			const boardSignature = boardEl.dataset.kanbanDropBoardSignature;
			if (!taskId || !sourceLaneKey || !boardSignature) return;
			if (this.cardOperations.isTaskPending(taskId)) {
				event.preventDefault();
				return;
			}
			this.draggedCardContext = {
				taskId,
				sourceStatusId: card.dataset.kanbanStatusId ?? null,
				sourceStatusValue: card.dataset.kanbanStatusValue ?? '',
				sourceLaneKey,
				boardSignature,
				cardEl: card,
			};
			this.beginKanbanDragInteraction();
			this.requestActiveTaskNotePopoverClose(false);
			event.dataTransfer?.setData('text/plain', taskId);
			if (event.dataTransfer) {
				event.dataTransfer.effectAllowed = 'move';
			}
			card.addClass('is-dragging');
		});

		boardEl.addEventListener('dragend', event => {
			const target = asHTMLElement(event.target, boardEl);
			const card = target?.closest<HTMLElement>('.operon-kanban-card');
			this.draggedCardContext = null;
			this.clearManualDropIndicators(boardEl);
			card?.removeClass('is-dragging');
			card?.removeClass('is-mobile-touch-dragging');
			this.endKanbanDragInteraction();
		});
	}

	private bindBoardAxisHighlighting(
		boardEl: HTMLElement,
		columnHeaderByStatusId: Map<string, HTMLElement>,
		laneLabelByKey: Map<string, HTMLElement>,
	): void {
		let activeColumnHeader: HTMLElement | null = null;
		let activeLaneLabel: HTMLElement | null = null;
		let lastTouchLikeAxisPointerAt = 0;

		const clearActiveAxis = (): void => {
			activeColumnHeader?.removeClass('is-axis-active');
			activeLaneLabel?.removeClass('is-axis-active');
			activeColumnHeader = null;
			activeLaneLabel = null;
		};

		const isTouchLikeAxisPointer = (event: PointerEvent): boolean => event.pointerType === 'touch' || event.pointerType === 'pen';

		const resolveElementFromTarget = (target: unknown): Element | null => {
			if (typeof target !== 'object' || target === null) return null;
			const maybeElement = target as { closest?: unknown; nodeType?: number; ownerDocument?: Document | null };
			if (
				maybeElement.nodeType !== 1
				|| maybeElement.ownerDocument !== getOwnerDocument(boardEl)
				|| typeof maybeElement.closest !== 'function'
			) {
				return null;
			}
			return target as Element;
		};

		const resolveCellFromTarget = (target: unknown): HTMLElement | null => {
			const targetEl = resolveElementFromTarget(target);
			const cell = targetEl?.closest<HTMLElement>('.operon-kanban-cell') ?? null;
			if (!cell || !boardEl.contains(cell)) return null;
			return cell;
		};

		const activateCellAxis = (cell: HTMLElement | null): void => {
			if (!cell || boardEl.classList.contains('is-mobile-layout')) {
				clearActiveAxis();
				return;
			}
			const columnHeader = cell.dataset.kanbanStatusId
				? columnHeaderByStatusId.get(cell.dataset.kanbanStatusId) ?? null
				: null;
			const laneLabel = cell.dataset.kanbanLaneKey
				? laneLabelByKey.get(cell.dataset.kanbanLaneKey) ?? null
				: null;
			if (columnHeader === activeColumnHeader && laneLabel === activeLaneLabel) return;
			clearActiveAxis();
			activeColumnHeader = columnHeader;
			activeLaneLabel = laneLabel;
			activeColumnHeader?.addClass('is-axis-active');
			activeLaneLabel?.addClass('is-axis-active');
		};

		const isLeavingCell = (cell: HTMLElement, relatedTarget: EventTarget | null): boolean => {
			const relatedEl = resolveElementFromTarget(relatedTarget);
			return !relatedEl || !cell.contains(relatedEl);
		};

		const isPointerInsideCellRect = (event: PointerEvent, cell: HTMLElement): boolean => {
			const rect = cell.getBoundingClientRect();
			return event.clientX >= rect.left
				&& event.clientX <= rect.right
				&& event.clientY >= rect.top
				&& event.clientY <= rect.bottom;
		};

		const resolveCellFromPointer = (event: PointerEvent): HTMLElement | null => {
			const hoveredEl = boardEl.ownerDocument.elementFromPoint(event.clientX, event.clientY);
			return resolveCellFromTarget(hoveredEl);
		};

		const resolveCellFromDrag = (event: DragEvent): HTMLElement | null => {
			const targetCell = resolveCellFromTarget(event.target);
			if (targetCell) return targetCell;
			const hoveredEl = boardEl.ownerDocument.elementFromPoint(event.clientX, event.clientY);
			return resolveCellFromTarget(hoveredEl);
		};

		const shouldIgnoreFocusAxis = (): boolean => isKanbanMobilePlatform()
			|| (lastTouchLikeAxisPointerAt > 0 && Date.now() - lastTouchLikeAxisPointerAt < 800);

		boardEl.addEventListener('pointerdown', event => {
			if (isTouchLikeAxisPointer(event)) {
				lastTouchLikeAxisPointerAt = Date.now();
				clearActiveAxis();
				return;
			}
			lastTouchLikeAxisPointerAt = 0;
		}, { capture: true });
		boardEl.addEventListener('pointerover', event => {
			if (isTouchLikeAxisPointer(event)) return;
			const cell = resolveCellFromTarget(event.target);
			activateCellAxis(cell);
			if (cell?.classList.contains('is-collapsed') && !this.draggedCardContext
				&& !boardEl.classList.contains('is-mobile-layout') && !this.cellQuickAddCleanups.has(cell)) {
				this.showCollapsedQuickAdd(cell, boardEl);
			}
		});
		boardEl.addEventListener('pointerout', event => {
			if (isTouchLikeAxisPointer(event)) return;
			const cell = resolveCellFromTarget(event.target);
			if (!cell || !isLeavingCell(cell, event.relatedTarget)) return;
			if (isPointerInsideCellRect(event, cell)) return;
			const nextCell = resolveCellFromTarget(event.relatedTarget) ?? resolveCellFromPointer(event);
			if (nextCell) {
				activateCellAxis(nextCell);
				return;
			}
			clearActiveAxis();
		});
		boardEl.addEventListener('operon-kanban-axis-activate', event => {
			const customEvent = event as CustomEvent<{ cell?: unknown }>;
			const cell = asHTMLElement(customEvent.detail?.cell, boardEl);
			activateCellAxis(cell && boardEl.contains(cell) ? cell : resolveCellFromTarget(event.target));
		});
		boardEl.addEventListener('focusin', event => {
			if (shouldIgnoreFocusAxis()) {
				clearActiveAxis();
				return;
			}
			activateCellAxis(resolveCellFromTarget(event.target));
		});
		boardEl.addEventListener('focusout', event => {
			const cell = resolveCellFromTarget(event.target);
			if (!cell || !isLeavingCell(cell, event.relatedTarget)) return;
			const nextCell = resolveCellFromTarget(event.relatedTarget);
			if (nextCell) {
				activateCellAxis(nextCell);
				return;
			}
			clearActiveAxis();
		});
		boardEl.addEventListener('dragstart', event => {
			if (event.defaultPrevented) {
				clearActiveAxis();
				return;
			}
			activateCellAxis(resolveCellFromDrag(event));
		});
		boardEl.addEventListener('dragover', event => {
			if (!this.draggedCardContext) return;
			const dragCell = resolveCellFromDrag(event);
			if (!dragCell) return;
			activateCellAxis(dragCell);
		});
		boardEl.addEventListener('dragend', clearActiveAxis);
		boardEl.addEventListener('drop', clearActiveAxis);
		boardEl.addEventListener('pointercancel', clearActiveAxis);
		boardEl.addEventListener('operon-kanban-axis-clear', clearActiveAxis);
	}

	private toggleDescendantPreview(taskId: string): void {
		const expanded = new Set(this.ensureState().expandedPreviewParentIds);
		if (expanded.has(taskId)) {
			expanded.delete(taskId);
		} else {
			expanded.add(taskId);
		}
		void this.updateLeafState({
			...this.ensureState(),
			expandedPreviewParentIds: Array.from(expanded),
		});
	}

	private renderTaskCard(
		container: HTMLElement,
		task: IndexedTask,
		pipeline: Pipeline | null,
		preset: KanbanPreset,
		statusId: string | null,
		laneKey: string,
		allTasks: IndexedTask[],
		taskLookup: CompactTaskLookupContext | undefined,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex | undefined,
		readOnlyChips: boolean,
		isPreview: boolean,
		depth: number,
	): HTMLElement {
		const card = container.createDiv('operon-kanban-card');
		const dropPending = !isPreview && this.cardOperations.isTaskPending(task.operonId);
		card.dataset.operonTaskId = task.operonId;
		card.dataset.kanbanLaneKey = laneKey;
		card.dataset.kanbanStatusValue = task.fieldValues['status'] ?? '';
		card.dataset.kanbanPreview = isPreview ? 'true' : 'false';
		if (statusId) {
			card.dataset.kanbanStatusId = statusId;
		}
		card.classList.toggle('is-readonly-preview', isPreview);
		card.classList.toggle('is-done', task.checkbox === 'done');
		card.classList.toggle('is-cancelled', task.checkbox === 'cancelled');
		card.classList.toggle('is-drop-pending', dropPending);
		if (dropPending) card.setAttr('aria-busy', 'true');
		card.style.setProperty('--operon-kanban-preview-depth', String(depth));
		this.applyTaskColor(card, task, preset, workflowStatusIdentityIndex);

		if (isPreview && depth > 0) {
			card.addClass('is-nested-preview');
		}
		if (!isPreview) {
			this.renderCardImage(card, task, preset);
		}

		const head = card.createDiv('operon-kanban-card-head');
		const hoverTrigger = head.createSpan('operon-calendar-hover-menu-trigger');
		this.renderStatusButton(
			hoverTrigger,
			task,
			pipeline,
			preset,
			statusId,
			laneKey,
			workflowStatusIdentityIndex,
		);
		const displayTitleEnabled = this.getSettings().fileTaskDisplayTitleEnabled;
		const titleText = getTaskDisplayTitle(task, displayTitleEnabled) || task.operonId;
		const titleEl = head.createSpan({
			cls: 'operon-kanban-card-title',
		});
		renderCompactTaskMarkdown(titleEl, {
			app: this.app,
			value: titleText,
			bindLink: taskDescriptionOpening(this.app, () => this.indexer.getTask(task.operonId), undefined, displayTitleEnabled),
			sourcePath: task.primary.filePath,
			mode: 'interactive',
			containerClassName: 'operon-task-description-markdown',
		});
		const hasInteractiveDescriptionLink = !!titleEl.querySelector('a.internal-link, a.external-link');
		if (!hasInteractiveDescriptionLink && task.primary.format === 'yaml') {
			bindTaskTitleLinkPreview(this.app, titleEl, task.primary.filePath, task.primary.filePath);
		}

		const descendantSummary = this.buildDescendantSummary(task.operonId);
		if (descendantSummary.total > 0) {
			const button = head.createEl('button', {
				text: `${descendantSummary.open}/${descendantSummary.total}`,
				cls: 'operon-kanban-descendant-toggle',
				attr: { type: 'button' },
			});
			setAccessibleLabelWithoutTooltip(button, t('tooltips', 'toggleDescendantPreview'));
			if (isPreview) {
				button.disabled = true;
			} else {
				button.classList.toggle('is-expanded', this.ensureState().expandedPreviewParentIds.includes(task.operonId));
			}
		}

		if (!isPreview) {
			this.renderCardNotePreview(card, task);
			const progressTracks = this.buildCardProgressTracks(task);
			this.renderCardProgressTracks(
				card,
				task,
				preset,
				pipeline,
				statusId,
				workflowStatusIdentityIndex,
				progressTracks,
				'subtasks',
				'is-body',
			);
			const chipRow = buildKanbanTaskChipRow(task, {
				app: this.app,
				getSettings: this.getSettings,
				onAction: this.callbacks.onItemAction,
				isTaskPinned: (operonId) => this.getPinnedCache()?.isPinned(operonId) ?? false,
				isTaskTracking: this.callbacks.isTaskTracking,
				toggleTimer: this.callbacks.toggleTimer,
				getProjectSerialDisplay: this.callbacks.getProjectSerialDisplay,
				getRepeatSkipDates: this.callbacks.getRepeatSkipDates,
				getRepeatSeriesInlineCompletionMode: this.callbacks.getRepeatSeriesInlineCompletionMode,
				updateRepeatSeriesInlineCompletionMode: this.callbacks.updateRepeatSeriesInlineCompletionMode,
				updateField: this.callbacks.updateField,
				updateFields: this.callbacks.updateFields,
				updateSubtasks: this.callbacks.updateSubtasks,
				updateDependencyField: this.callbacks.updateDependencyField,
				openEditor: (operonId) => this.callbacks.onItemAction?.(operonId, 'openEditor'),
				getAllTasks: () => this.indexer.getAllTasks(),
				getTaskById: (operonId) => this.indexer.getTask(operonId),
				openNotePopover: (anchor, noteTask) => this.openTaskNotePopover(anchor, noteTask),
			}, {
				allTasks,
				taskLookup,
				workflowStatusIdentityIndex,
				owner: card,
				readOnly: readOnlyChips,
				mobileLayout: readOnlyChips,
				noteEditable: !!this.callbacks.updateFields || !!this.callbacks.updateField,
			});
			if (chipRow) card.appendChild(chipRow);
			this.renderCardProgressTracks(
				card,
				task,
				preset,
				pipeline,
				statusId,
				workflowStatusIdentityIndex,
				progressTracks,
				'checkboxes',
				'is-footer',
			);
		}

		if (!isPreview) {
			this.bindHoverMenuTarget(hoverTrigger, task);
			card.draggable = !dropPending;
			card.classList.toggle('is-draggable', !dropPending);
		}

		if (!isPreview && this.ensureState().expandedPreviewParentIds.includes(task.operonId)) {
			const preview = card.createDiv('operon-kanban-preview-tree');
			for (const child of this.getPreviewChildren(task.operonId)) {
				this.renderPreviewNode(
					preview,
					child,
					preset,
					pipeline,
					workflowStatusIdentityIndex,
					depth + 1,
				);
			}
		}
		return card;
	}

	private renderCardImage(card: HTMLElement, task: IndexedTask, preset: KanbanPreset): void {
		const resolved = resolveKanbanCardImageReference(task.fieldValues, preset.cardImageSource);
		if (!resolved?.target) return;

		let imageSource: string | null = null;
		if (resolved.kind === 'http-url') {
			imageSource = resolved.target;
		} else {
			const file = this.app.metadataCache.getFirstLinkpathDest(resolved.target, task.primary.filePath);
			if (file instanceof TFile) imageSource = this.app.vault.getResourcePath(file);
		}
		if (!imageSource) return;

		const imageWrap = card.createDiv('operon-kanban-card-image');
		const image = imageWrap.createEl('img', {
			attr: {
				alt: '',
				decoding: 'async',
				loading: 'lazy',
				referrerpolicy: 'no-referrer',
			},
		});
		image.draggable = false;
		const refreshSettledLayout = (): void => {
			const cell = card.closest<HTMLElement>('.operon-kanban-cell');
			if (cell) this.scheduleBoardLayoutRefreshFromCell(cell);
		};
		image.addEventListener('load', refreshSettledLayout, { once: true });
		image.addEventListener('error', () => {
			imageWrap.remove();
			refreshSettledLayout();
		}, { once: true });
		image.src = imageSource;
	}

	private renderCardNotePreview(card: HTMLElement, task: IndexedTask): void {
		const settings = this.getSettings();
		if (settings.kanbanTaskShowNotesPreview !== true) return;
		const noteValue = task.fieldValues['note']?.trim() ?? '';
		if (!noteValue) return;

		const preview = card.createEl('button', {
			cls: 'operon-kanban-card-note-preview',
			attr: { type: 'button' },
		});
		preview.draggable = false;
		bindKanbanNotePreviewDragShield(preview);
		const icon = preview.createSpan('operon-kanban-card-note-preview-icon');
		bindPropertyIcon(icon, () => getConfiguredKeyMappingIcon('note', settings.keyMappings) || 'notebook-pen');
		const noteText = preview.createSpan('operon-kanban-card-note-preview-text');
		renderCompactNotePreview(noteText, noteValue);

		setAccessibleLabelWithoutTooltip(preview, `${t('taskEditor', 'notes')}: ${noteValue}`);
		const openPopover = (event: Event): void => {
			event.preventDefault();
			event.stopPropagation();
			this.openTaskNotePopover(preview, task);
		};

		preview.addEventListener('pointerdown', event => {
			event.stopPropagation();
		});
		preview.addEventListener('dragstart', event => {
			event.preventDefault();
			event.stopPropagation();
		});
		preview.addEventListener('click', openPopover);
		preview.addEventListener('keydown', event => {
			if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'F2') return;
			openPopover(event);
		});
	}

	private openTaskNotePopover(
		anchor: HTMLElement | DOMRect,
		task: IndexedTask,
		openerSelector?: string,
		sourceCellKey?: string | null,
	): void {
		const anchorEl = asHTMLElement(anchor);
		const cell = anchorEl?.closest<HTMLElement>('.operon-kanban-cell');
		const cellKey = sourceCellKey ?? (cell ? buildKanbanCellKey(cell.dataset.kanbanStatusId ?? '', cell.dataset.kanbanLaneKey ?? '') : null);
		const resolvedOpenerSelector = openerSelector
			?? (anchorEl?.matches('.operon-kanban-card-note-preview')
				? '.operon-kanban-card-note-preview'
				: '.operon-kanban-card-action-chip.is-note-action');
		if (
			this.activeTaskNotePopoverClose
			&& this.activeTaskNotePopoverTaskId
			&& this.activeTaskNotePopoverTaskId !== task.operonId
		) {
			const rect = anchorEl ? anchorEl.getBoundingClientRect() : anchor as DOMRect;
			this.pendingTaskNoteOpen = { anchor: rect, task, openerSelector: resolvedOpenerSelector, cellKey };
			this.requestActiveTaskNotePopoverClose(false);
			return;
		}
		this.taskNoteShouldReturnFocus = true;
		const closePopover = showTaskNotePopover({
			app: this.app,
			anchor,
			operonId: task.operonId,
			sourcePath: task.primary.filePath,
			lifecycleOwner: this.contentEl,
			initialValue: task.fieldValues['note'] ?? '',
			taskDescription: task.description,
			taskColor: normalizeTaskFieldColor(task.fieldValues['taskColor']),
			onCommit: nextValue => {
				if (this.callbacks.updateFields) {
					return this.callbacks.updateFields(task.operonId, { note: nextValue });
				}
				if (this.callbacks.updateField) {
					return this.callbacks.updateField(task.operonId, 'note', nextValue);
				}
				return false;
			},
			onFocusReturn: () => {
				if (this.activeTaskNotePopoverClose === closePopover) {
					this.activeTaskNotePopoverClose = null;
					this.activeTaskNotePopoverTaskId = null;
					this.activeTaskNoteCellKey = null;
				}
				const pending = this.pendingTaskNoteOpen;
				this.pendingTaskNoteOpen = null;
				if (pending) {
					this.openTaskNotePopover(pending.anchor, pending.task, pending.openerSelector, pending.cellKey);
					return;
				}
				if (this.taskNoteShouldReturnFocus) {
					this.restoreTaskNoteTriggerFocus(task.operonId, resolvedOpenerSelector);
				}
				this.taskNoteShouldReturnFocus = true;
			},
		});
		this.activeTaskNotePopoverClose = closePopover;
		this.activeTaskNotePopoverTaskId = task.operonId;
		this.activeTaskNoteCellKey = cellKey;
	}

	private restoreTaskNoteTriggerFocus(operonId: string, openerSelector: string): void {
		const card = this.contentEl.querySelector<HTMLElement>(
			`.operon-kanban-card[data-operon-task-id="${CSS.escape(operonId)}"]`,
		);
		const trigger = card?.querySelector<HTMLElement>(openerSelector);
		if (trigger?.isConnected) {
			trigger.focus();
			return;
		}
		const board = this.contentEl.querySelector<HTMLElement>('.operon-kanban-board');
		if (!board) return;
		if (board.tabIndex < 0) board.tabIndex = -1;
		board.focus();
	}

	private closeTaskNotePopoverForUserScroll(): void {
		if (this.taskNoteScrollSuppressionFrame !== null) return;
		this.requestActiveTaskNotePopoverClose(false);
	}

	private requestActiveTaskNotePopoverClose(returnFocus: boolean): void {
		this.taskNoteShouldReturnFocus = returnFocus;
		this.activeTaskNotePopoverClose?.();
	}

	private suppressTaskNoteScrollCloseForFrame(owner: HTMLElement): void {
		const ownerWindow = getOwnerWindow(owner);
		const current = this.taskNoteScrollSuppressionFrame;
		if (current) current.win.cancelAnimationFrame(current.id);
		const id = ownerWindow.requestAnimationFrame(() => {
			if (this.taskNoteScrollSuppressionFrame?.id === id) {
				this.taskNoteScrollSuppressionFrame = null;
			}
		});
		this.taskNoteScrollSuppressionFrame = { win: ownerWindow, id };
	}

	private renderPreviewNode(
		container: HTMLElement,
		task: IndexedTask,
		preset: KanbanPreset,
		pipeline: Pipeline | null,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex | undefined,
		depth: number,
	): void {
		this.renderTaskCard(
			container,
			task,
			pipeline,
			preset,
			null,
			KANBAN_NO_VALUE_KEY,
			[],
			undefined,
			workflowStatusIdentityIndex,
			true,
			true,
			depth,
		);
		const children = this.getPreviewChildren(task.operonId);
		if (children.length === 0) return;
		const childrenWrap = container.createDiv('operon-kanban-preview-children');
		for (const child of children) {
			this.renderPreviewNode(
				childrenWrap,
				child,
				preset,
				pipeline,
				workflowStatusIdentityIndex,
				depth + 1,
			);
		}
	}

	private getPreviewChildren(parentId: string): IndexedTask[] {
		const comparator = buildKanbanTaskComparator({
			preset: this.resolveCurrentPreset(),
			pinnedCache: this.getPinnedCache(),
			priorities: this.getSettings().priorities,
			keyMappings: this.getSettings().keyMappings,
		});
		return [...this.indexer.secondary.getChildIds(parentId)]
			.map(childId => this.indexer.getTask(childId))
			.filter((task): task is IndexedTask => !!task)
			.sort((left, right) => {
				const stateCompare = this.getPreviewChildStateBucket(left) - this.getPreviewChildStateBucket(right);
				if (stateCompare !== 0) return stateCompare;
				return comparator(left, right);
			});
	}

	private getPreviewChildStateBucket(task: IndexedTask): number {
		if (task.checkbox === 'open') return 0;
		if (task.checkbox === 'done') return 1;
		return 2;
	}

	private buildDescendantSummary(parentId: string): TaskProgressDescendantSummary {
		const generation = this.indexer.getGeneration();
		if (this.lastDescendantSummaryCacheGeneration !== generation) {
			this.descendantSummaryCache.clear();
			this.lastDescendantSummaryCacheGeneration = generation;
		}
		const cached = this.descendantSummaryCache.get(parentId);
		if (cached?.generation === generation) {
			return { done: cached.done, open: cached.open, total: cached.total };
		}
		const parentTask = this.indexer.getTask(parentId);
		const resolvedSummary = parentTask
			? resolveTaskProgressDescendantSummary(parentTask, {
				getTask: operonId => this.indexer.getTask(operonId),
				getAllDescendantIds: operonId => this.indexer.secondary.getAllDescendantIds(operonId),
			})
			: { done: 0, open: 0, total: 0 };
		const summary = { generation, ...resolvedSummary };
		this.descendantSummaryCache.set(parentId, summary);
		return { done: summary.done, open: summary.open, total: summary.total };
	}

	private renderCardProgressTracks(
		card: HTMLElement,
		task: IndexedTask,
		preset: KanbanPreset,
		pipeline: Pipeline | null,
		statusId: string | null,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex | undefined,
		tracks: TaskProgressTrack[],
		kind: TaskProgressTrack['kind'],
		placementClass: string,
	): void {
		const visibleTracks = tracks.filter(track => track.kind === kind);
		if (visibleTracks.length === 0) return;

		const wrap = card.createDiv('operon-kanban-card-progress');
		wrap.addClass(placementClass);
		const color = this.resolveCardProgressColor(
			task,
			preset,
			pipeline,
			statusId,
			workflowStatusIdentityIndex,
		);
		if (color) {
			wrap.style.setProperty('--operon-kanban-card-progress-color', color);
		}

		for (const track of visibleTracks) {
			this.renderCardProgressTrack(wrap, task, track, color);
		}
	}

	private buildCardProgressTracks(task: IndexedTask): TaskProgressTrack[] {
		const settings = this.getSettings();
		return buildTaskProgressTracks({
			includeSubtasks: settings.kanbanTaskShowSubtaskProgress,
			includeCheckboxes: settings.kanbanTaskShowPlainCheckboxProgress,
			descendantSummary: settings.kanbanTaskShowSubtaskProgress ? this.buildDescendantSummary(task.operonId) : null,
			plainCheckboxProgress: task.plainCheckboxProgress,
		});
	}

	private renderCardProgressTrack(
		container: HTMLElement,
		task: IndexedTask,
		track: TaskProgressTrack,
		taskColor: string | null,
	): void {
		const actionContext = this.resolveCardProgressActionContext(task, track);
		const actionable = !!actionContext;
		const el = renderTaskProgressHorizontalTrack(container, track, {
			className: 'operon-kanban-card-progress-track',
			interactive: actionable,
		});
		setAccessibleLabelWithoutTooltip(el, `${track.title}: ${track.tooltip}`);
		bindOperonHoverTooltip(el, {
			title: track.title,
			content: track.tooltip,
			taskColor,
		});

		if (!isKanbanButtonElement(el)) return;
		el.addEventListener('pointerdown', event => {
			event.preventDefault();
			event.stopPropagation();
		});
		el.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			const context = this.resolveCardProgressActionContext(task, track);
			if (!context) return;
			void this.callbacks.onItemAction?.(task.operonId, this.getCardProgressActionId(track), context, {
				actionAnchor: el,
				actionAnchorRect: el.getBoundingClientRect(),
			});
		});
	}

	private resolveCardProgressActionContext(
		task: IndexedTask,
		track: TaskProgressTrack,
	): ContextualMenuContext | null {
		if (!this.callbacks.onItemAction) return null;
		if (track.kind === 'subtasks' && task.checkbox !== 'open') return null;
		const context = this.resolveHoverContext(this.indexer.getTask(task.operonId) ?? task);
		const actionId = this.getCardProgressActionId(track);
		if (actionId === 'subtasks') context.hasSubtasks = true;
		return context;
	}

	private getCardProgressActionId(track: TaskProgressTrack): ContextualMenuActionId {
		return track.kind === 'subtasks' ? 'subtasks' : 'checkboxes';
	}

	private resolveCardProgressColor(
		task: IndexedTask,
		preset: KanbanPreset,
		pipeline: Pipeline | null,
		statusId: string | null,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex | undefined,
	): string | null {
		if (preset.colorSource === 'noColor') {
			return this.resolveCardProgressStatusColor(
				task,
				pipeline,
				statusId,
				workflowStatusIdentityIndex,
			);
		}
		return resolveTaskColorSourceForTask(
			task,
			preset.colorSource,
			this.getSettings(),
			workflowStatusIdentityIndex,
		);
	}

	private resolveCardProgressStatusColor(
		task: IndexedTask,
		pipeline: Pipeline | null,
		statusId: string | null,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex | undefined,
	): string | null {
		if (pipeline && statusId) {
			const status = pipeline.statuses.find(candidate => candidate.id === statusId);
			if (status?.color) return status.color;
		}
		return findStatusDef(
			this.getSettings().pipelines,
			task.fieldValues['status'] ?? '',
			workflowStatusIdentityIndex,
		)?.color ?? null;
	}

	clearOptimisticMove(taskId: string, operationId?: string, renderImmediately = false): void {
		const move = this.optimisticMoves.get(taskId);
		if (operationId && move?.operationId !== operationId) return;
		if (!this.optimisticMoves.delete(taskId)) return;
		if (renderImmediately && this.containerEl.isConnected) {
			this.lastRenderSignature = null;
			this.render();
			return;
		}
		this.markDirty();
	}

	private scheduleOptimisticMoveExpiryRender(): void {
		this.clearOptimisticMoveExpiryTimer();
		let nextExpiresAt = Number.POSITIVE_INFINITY;
		for (const move of this.optimisticMoves.values()) {
			if (Number.isFinite(move.expiresAt)) {
				nextExpiresAt = Math.min(nextExpiresAt, move.expiresAt);
			}
		}
		if (!Number.isFinite(nextExpiresAt)) return;
		const ownerWindow = getOwnerWindow(this.contentEl);
		this.optimisticMoveExpiryTimer = {
			win: ownerWindow,
			id: ownerWindow.setTimeout(() => {
				this.optimisticMoveExpiryTimer = null;
				this.lastRenderSignature = null;
				this.markDirty();
			}, Math.max(0, nextExpiresAt - Date.now() + 1)),
		};
	}

	private clearOptimisticMoveExpiryTimer(): void {
		if (this.optimisticMoveExpiryTimer === null) return;
		this.optimisticMoveExpiryTimer.win.clearTimeout(this.optimisticMoveExpiryTimer.id);
		this.optimisticMoveExpiryTimer = null;
	}

	private getColumnSorting(preset: KanbanPreset, columnKey: string | null | undefined) {
		return this.lastRenderedBoard?.preset.id === preset.id && columnKey
			? this.lastRenderedBoard.getSorting(columnKey) : resolveKanbanEffectiveSorting(preset, columnKey);
	}

	private bindCellDropTarget(
		cell: HTMLElement,
		column: KanbanColumn,
		lane: KanbanLane,
		preset: KanbanPreset,
	): void {
		cell.addEventListener('dragenter', event => {
			if (!this.draggedCardContext) return;
			event.preventDefault();
			this.materializeKanbanCellIfPending(cell);
			this.hideCellQuickAdd(cell);
			cell.addClass('is-drop-target');
			this.updateManualDropIndicator(cell, event, preset);
		});
		cell.addEventListener('dragover', event => {
			if (!this.draggedCardContext) return;
			event.preventDefault();
			if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
			this.materializeKanbanCellIfPending(cell);
			this.hideCellQuickAdd(cell);
			cell.addClass('is-drop-target');
			this.updateManualDropIndicator(cell, event, preset);
		});
		cell.addEventListener('dragleave', event => {
			const related = asHTMLElement(event.relatedTarget, cell);
			if (related && cell.contains(related)) return;
			if (this.pendingManualDropIndicatorUpdate?.cell === cell) {
				this.pendingManualDropIndicatorUpdate = null;
			}
			cell.removeClass('is-drop-target');
			this.clearManualDropIndicator(cell);
		});
		cell.addEventListener('drop', event => {
			if (!this.draggedCardContext || !this.callbacks.onCardDrop) return;
			event.preventDefault();
			this.hideCellQuickAdd(cell);
			cell.removeClass('is-drop-target');
			const dragged = this.draggedCardContext;
			const targetBeforeTaskId = this.getColumnSorting(preset, column.statusId).sortMode === 'manual'
				? this.resolveManualDropBeforeTaskId(cell, event, preset)
				: null;
			const context: KanbanDropContext = {
				taskId: dragged.taskId,
				sourceStatusId: dragged.sourceStatusId,
				sourceStatusValue: dragged.sourceStatusValue,
				sourceLaneKey: dragged.sourceLaneKey,
				boardSignature: dragged.boardSignature,
				targetStatusId: column.statusId,
				targetLaneKey: lane.key,
				swimlaneBy: preset.swimlaneBy,
				targetBeforeTaskId,
			};
			this.completeKanbanCardDrop(cell, dragged, context, targetBeforeTaskId, preset);
		});
	}

	private updateManualDropIndicator(cell: HTMLElement, event: DragEvent, preset: KanbanPreset): void {
		// dragover fires far more often than frames paint; throttle the card
		// rect scans to one indicator update per animation frame.
		this.pendingManualDropIndicatorUpdate = { cell, pointerY: event.clientY, preset };
		if (this.manualDropIndicatorFrame !== null) return;
		const ownerWindow = getOwnerWindow(cell);
		this.manualDropIndicatorFrame = {
			win: ownerWindow,
			id: ownerWindow.requestAnimationFrame(() => {
				this.manualDropIndicatorFrame = null;
				const pending = this.pendingManualDropIndicatorUpdate;
				this.pendingManualDropIndicatorUpdate = null;
				if (!pending || !this.draggedCardContext || !pending.cell.isConnected) return;
				this.updateManualDropIndicatorAt(pending.cell, pending.pointerY, pending.preset);
			}),
		};
	}

	private cancelPendingManualDropIndicatorUpdate(): void {
		this.pendingManualDropIndicatorUpdate = null;
		if (this.manualDropIndicatorFrame === null) return;
		this.manualDropIndicatorFrame.win.cancelAnimationFrame(this.manualDropIndicatorFrame.id);
		this.manualDropIndicatorFrame = null;
	}

	private updateManualDropIndicatorAt(cell: HTMLElement, pointerY: number, preset: KanbanPreset, excludeTaskId?: string): void {
		const statusId = cell.dataset.kanbanStatusId ?? null;
		if (this.getColumnSorting(preset, statusId).sortMode !== 'manual' || cell.classList.contains('is-collapsed')) {
			this.clearManualDropIndicator(cell);
			return;
		}
		const beforeCard = this.findManualDropBeforeCard(cell, pointerY, excludeTaskId);
		const indicator = this.ensureManualDropIndicator(cell);
		let beforeTaskId = beforeCard?.dataset.operonTaskId ?? '';
		if (beforeCard) {
			cell.insertBefore(indicator, beforeCard);
		} else {
			const sentinel = cell.querySelector<HTMLElement>(':scope > .operon-kanban-lazy-sentinel');
			if (sentinel) {
				cell.insertBefore(indicator, sentinel);
				beforeTaskId = sentinel.dataset.kanbanNextTaskId ?? '';
			} else {
				cell.appendChild(indicator);
			}
		}
		cell.dataset.kanbanDropBeforeTaskId = beforeTaskId;
	}

	private resolveManualDropBeforeTaskId(cell: HTMLElement, event: DragEvent, preset: KanbanPreset): string | null {
		return this.resolveManualDropBeforeTaskIdAt(cell, event.clientY, preset);
	}

	private resolveManualDropBeforeTaskIdAt(cell: HTMLElement, pointerY: number, preset: KanbanPreset, excludeTaskId?: string): string | null {
		this.updateManualDropIndicatorAt(cell, pointerY, preset, excludeTaskId);
		const beforeTaskId = cell.dataset.kanbanDropBeforeTaskId ?? '';
		return beforeTaskId || null;
	}

	private completeKanbanCardDrop(
		targetCell: HTMLElement,
		dragged: DraggedKanbanCardContext,
		context: KanbanDropContext,
		targetBeforeTaskId: string | null,
		preset: KanbanPreset,
		freezeRefreshUntilSettled = false,
		onSettled?: (outcome: 'succeeded' | 'failed' | 'cancelled') => void,
	): void {
		const target = this.lastRenderedBoard?.getTarget(context.targetStatusId, context.targetLaneKey);
		const source = context.sourceStatusId ? this.lastRenderedBoard?.getTarget(context.sourceStatusId, context.sourceLaneKey) : null;
		const task = this.indexer.getTask(context.taskId);
		const plan = task ? this.lastRenderedBoard?.getActionPlan(context.targetStatusId, context.targetLaneKey, task) : null;
		if (!target || !source || !plan || plan.state === 'blocked') {
			new Notice(t('notifications', 'kanbanCellActionBlocked', { reason: kanbanAxisReason(plan?.state === 'blocked' ? plan.reason : 'unavailable') }));
			dragged.cardEl.removeClass('is-dragging');
			this.draggedCardContext = null;
			this.endKanbanDragInteraction();
			onSettled?.('cancelled');
			return;
		}
		context = { ...context, target, source };
		this.draggedCardContext = null;
		const dropBaseBoard = this.lastRenderedBoard;
		const dropBaseScope = this.lastRenderedBoardScope;
		const dropBaseTaskSignatures = this.lastRenderedBoardTaskSignatures;
		let settledInPlace = false;
		const notifySettlement = (outcome: 'succeeded' | 'failed' | 'cancelled'): void => {
			try {
				onSettled?.(outcome);
			} catch (error) {
				console.warn('Operon: Kanban drop settlement callback failed', error);
			}
		};
		const applyImmediateDrop = shouldApplyImmediateKanbanCardDrop(targetCell.classList.contains('is-collapsed'));
		const dropViewportAnchor = this.beginDropScrollAnchor(targetCell, context);
		this.materializeKanbanCellIfPending(targetCell);
		targetCell.removeClass('is-drop-target');
		this.clearManualDropIndicator(targetCell);
		if (
			this.getColumnSorting(preset, context.targetStatusId).sortMode !== 'manual'
			&& context.sourceStatusId === context.targetStatusId
			&& context.sourceLaneKey === context.targetLaneKey
		) {
			dragged.cardEl.removeClass('is-dragging');
			this.settleDropViewportAnchor(dropViewportAnchor, 'succeeded');
			this.endKanbanDragInteraction();
			notifySettlement('succeeded');
			return;
		}
		if (!this.callbacks.onCardDrop) {
			dragged.cardEl.removeClass('is-dragging');
			this.settleDropViewportAnchor(dropViewportAnchor, 'cancelled');
			this.endKanbanDragInteraction();
			notifySettlement('cancelled');
			return;
		}
		const operation = this.cardOperations.begin(
			context.taskId,
			preset.id,
			'drop',
			context.boardSignature ?? this.resolveKanbanDropBoardSignature(preset),
		);
		if (!operation) {
			dragged.cardEl.removeClass('is-dragging');
			this.settleDropViewportAnchor(dropViewportAnchor, 'cancelled');
			this.endKanbanDragInteraction();
			notifySettlement('cancelled');
			return;
		}
		this.virtualDropCells.set(operation.id, {
			source: context.sourceStatusId === null ? null : buildKanbanCellKey(context.sourceStatusId, context.sourceLaneKey),
			target: buildKanbanCellKey(context.targetStatusId, context.targetLaneKey),
		});
		const operationContext: KanbanDropContext = {
			...context,
			operationId: operation.id,
			presetId: preset.id,
			boardSignature: operation.boardSignature,
		};
		dragged.cardEl.addClass('is-drop-pending');
		dragged.cardEl.setAttr('aria-busy', 'true');
		dragged.cardEl.draggable = false;
		this.registerOptimisticMove(operationContext);
		const retainedSource = plan.requirements.some(requirement => requirement.field.reference.type === 'list')
			&& !!dropBaseBoard && !!task && kanbanTaskMatchesCell(dropBaseBoard.axes, source, task,
				createKanbanPropertyAccess(this.getSettings(), getNativePropertyIndex(this.app)), plan);
		if (applyImmediateDrop && !retainedSource) {
			this.applyImmediateCardDrop(targetCell, dragged.cardEl, this.resolveImmediateKanbanDropBeforeTaskId(targetCell, operationContext, preset));
		} else {
			dragged.cardEl.removeClass('is-dragging');
		}
		if (retainedSource && applyImmediateDrop && this.lastRenderSignature && dropBaseBoard) {
			const state = this.ensureState(), settings = this.getSettings();
			const parentSearch = this.buildParentSearchUiState(state.searchQuery, dropBaseBoard.pipeline, dropBaseBoard.filterSet, settings, this.searchScope);
			this.refreshKanbanTasksInPlace(this.lastRenderSignature, state, preset, dropBaseBoard.pipeline,
				dropBaseBoard.filterSet, settings, parentSearch, true);
		}
		if (freezeRefreshUntilSettled) this.mobileDropPersistenceGate.begin();
		void Promise.resolve()
			.then(() => this.callbacks.onCardDrop?.(operationContext))
			.then(result => {
				const outcome = classifyKanbanDropCallbackSettlement(result);
				const currentPreset = this.resolveCurrentPreset();
				if (this.cardOperations.isUiCurrent(
					operation,
					currentPreset.id,
					this.resolveKanbanDropBoardSignature(currentPreset),
				)) {
					settledInPlace = this.settleKanbanDropDomInPlace(
						dropBaseBoard,
						dropBaseScope,
						dropBaseTaskSignatures,
						operationContext,
						operation.id,
					);
				} else {
					this.deleteOptimisticMove(context.taskId, operation.id);
				}
				this.settleDropViewportAnchor(dropViewportAnchor, outcome);
				notifySettlement(outcome);
			})
			.catch(error => {
				if (!this.cardOperations.owns(operation)) return;
				const sourceSortMode = context.sourceStatusId
					? this.getColumnSorting(preset, context.sourceStatusId).sortMode
					: null;
				const targetSortMode = this.getColumnSorting(preset, context.targetStatusId).sortMode;
				console.error(
					'Operon: Kanban card drop failed',
					buildKanbanDropFailureDiagnostic({
						taskId: context.taskId,
						presetId: preset.id,
						sourceStatusId: context.sourceStatusId,
						targetStatusId: context.targetStatusId,
						sourceLaneKey: context.sourceLaneKey,
						targetLaneKey: context.targetLaneKey,
						sourceSortMode,
						targetSortMode,
						error,
					}),
					error,
				);
				const currentPreset = this.resolveCurrentPreset();
				if (this.cardOperations.isUiCurrent(
					operation,
					currentPreset.id,
					this.resolveKanbanDropBoardSignature(currentPreset),
				)) {
					settledInPlace = this.settleKanbanDropDomInPlace(
						dropBaseBoard,
						dropBaseScope,
						dropBaseTaskSignatures,
						operationContext,
						operation.id,
					);
					new Notice(t('notifications', resolveKanbanDropNoticeKey(error)));
				} else {
					this.deleteOptimisticMove(context.taskId, operation.id);
				}
				this.settleDropViewportAnchor(dropViewportAnchor, 'failed');
				notifySettlement('failed');
			})
			.finally(() => {
				this.virtualDropCells.delete(operation.id);
				this.cellViewport?.schedule();
				const ended = this.cardOperations.end(operation);
				if (ended) this.clearDropPendingCardState(context.taskId);
				if (
					freezeRefreshUntilSettled
					&& this.mobileDropPersistenceGate.end()
				) this.callbacks.onDragInteractionEnd?.();
				if (ended && this.containerEl.isConnected && !settledInPlace) this.markDirty();
			});
		this.endKanbanDragInteraction();
	}

	private deleteOptimisticMove(taskId: string, operationId: string): boolean {
		const move = this.optimisticMoves.get(taskId);
		if (!move || move.operationId !== operationId) return false;
		this.optimisticMoves.delete(taskId);
		this.scheduleOptimisticMoveExpiryRender();
		return true;
	}

	private clearDropPendingCardState(taskId: string): void {
		this.cellViewport?.schedule();
		for (const card of Array.from(this.contentEl.querySelectorAll<HTMLElement>('.operon-kanban-card'))) {
			if (card.dataset.operonTaskId !== taskId) continue;
			card.removeClass('is-drop-pending', 'is-optimistic-move');
			card.removeAttribute('aria-busy');
			card.draggable = true;
		}
	}

	private settleKanbanDropDomInPlace(
		baseBoard: KanbanBoardData | null,
		baseScope: string | null,
		baseTaskSignatures: Map<string, string> | null,
		context: KanbanDropContext,
		operationId: string,
	): boolean {
		this.deleteOptimisticMove(context.taskId, operationId);
		if (!baseBoard || !baseScope || !baseTaskSignatures || baseScope !== this.buildDropScrollAnchorScope()) return false;
		const state = this.ensureState();
		const settings = this.getSettings();
		const preset = settings.kanbanPresets.find(entry => entry.id === state.presetId) ?? null;
		if (!preset || !resolveKanbanAxes(preset, settings.keyMappings).ok || preset.id !== context.presetId ) return false;
		const pipeline = settings.pipelines.find(entry => entry.id === preset.pipelineId) ?? null;
		if (buildKanbanDropBoardSignature(preset, pipeline, this.getSettings()) !== context.boardSignature) return false;
		const boardEl = this.contentEl.querySelector<HTMLElement>('.operon-kanban-board');
		if (!boardEl || boardEl.dataset.kanbanDropBoardSignature !== context.boardSignature) return false;
		const currentFilter = this.resolveEditableKanbanFilter(preset, settings);
		const filterSet = currentFilter ? stripFilterViewOnlyOptions(currentFilter) : null;
		const parentSearchUi = this.buildParentSearchUiState(
			state.searchQuery,
			pipeline,
			filterSet,
			settings,
			this.searchScope,
		);
		const { board, searchActive } = this.queryKanbanBoardData(
			state,
			preset,
			pipeline,
			filterSet,
			settings,
			parentSearchUi,
		);
		if (!board) return false;
		// Task-only notifications may have been folded into this settlement.
		// A changed grid collapse state still requires the normal full render.
		if (!this.areStringArraysEqual(
			Array.from(this.resolveCollapsedStatusIds(baseBoard, state, searchActive)).sort(),
			Array.from(this.resolveCollapsedStatusIds(board, state, searchActive)).sort(),
		) || !this.areStringArraysEqual(
			Array.from(this.resolveCollapsedLaneKeys(baseBoard, state, searchActive)).sort(),
			Array.from(this.resolveCollapsedLaneKeys(board, state, searchActive)).sort(),
		)) return false;
		const nextTaskSignatures = this.buildKanbanBoardTaskSignatures(board);
		if (!nextTaskSignatures) return false;
		if (!this.applyKanbanBoardPatchInPlace(
			boardEl,
			baseBoard,
			board,
			baseTaskSignatures,
			nextTaskSignatures,
			context,
			state,
			settings,
			searchActive,
		)) return false;
		this.lastRenderedBoard = board;
		this.lastRenderedBoardScope = baseScope;
		this.lastRenderedBoardTaskSignatures = nextTaskSignatures;
		this.lastRenderSignature = this.buildRenderSignature(
			this.contentEl,
			state,
			preset,
			pipeline,
			filterSet,
			settings,
			parentSearchUi,
		);
		return true;
	}

	private applyKanbanBoardPatchInPlace(
		boardEl: HTMLElement,
		previous: KanbanBoardData,
		next: KanbanBoardData,
		previousTaskSignatures: Map<string, string>,
		nextTaskSignatures: Map<string, string>,
		context: KanbanDropContext | null,
		state: KanbanLeafState,
		settings: OperonSettings,
		searchActive: boolean,
	): boolean {
		const previousColumnIds = previous.columns.map(column => column.statusId);
		const nextColumnIds = next.columns.map(column => column.statusId);
		if (!this.areStringArraysEqual(previousColumnIds, nextColumnIds)) return false;
		const previousLaneKeys = previous.lanes.map(lane => lane.key);
		const nextLaneKeys = next.lanes.map(lane => lane.key);
		const survivingPreviousLaneKeys = previousLaneKeys.filter(key => nextLaneKeys.includes(key));
		if (!this.areStringArraysEqual(survivingPreviousLaneKeys, nextLaneKeys)) return false;

		const gridViewport = boardEl.querySelector<HTMLElement>('.operon-kanban-grid-viewport');
		if (!gridViewport) return false;
		this.captureCellScrollStates(gridViewport);
		const forcedCellKeys = context ? [buildKanbanCellKey(context.targetStatusId, context.targetLaneKey)] : [];
		if (context && context.sourceStatusId !== null) forcedCellKeys.push(buildKanbanCellKey(context.sourceStatusId, context.sourceLaneKey));

		if (JSON.stringify(previous.snapshot.diagnostics) !== JSON.stringify(next.snapshot.diagnostics)) return false;
		const changedCellKeys = new Set(forcedCellKeys);
		for (const cell of Array.from(boardEl.querySelectorAll<HTMLElement>('.operon-kanban-cell'))) {
			const column = cell.dataset.kanbanStatusId, row = cell.dataset.kanbanLaneKey;
			if (!column || !row) continue;
			const before = previous.getCellTasks(column, row), after = next.getCellTasks(column, row);
			if (!this.areStringArraysEqual(before.map(task => task.operonId), after.map(task => task.operonId))
				|| after.some(task => previousTaskSignatures.get(task.operonId) !== nextTaskSignatures.get(task.operonId))) changedCellKeys.add(buildKanbanCellKey(column, row));
		}
		const nextLaneKeySet = new Set(nextLaneKeys);
		const nextColumns = new Map(next.columns.map(column => [column.statusId, column] as const));
		const nextLanes = new Map(next.lanes.map(lane => [lane.key, lane] as const));
		const collapsedStatusIds = this.resolveCollapsedStatusIds(next, state, searchActive);
		const collapsedLaneKeys = this.resolveCollapsedLaneKeys(next, state, searchActive);
		const allTasks = this.indexer.getAllTasks();
		const taskLookup = createCompactTaskLookup(allTasks);
		const workflowStatusIdentityIndex = buildWorkflowStatusIdentityIndex(settings.pipelines);
		const readOnlyChips = boardEl.classList.contains('is-mobile-layout');
		const viewportHeightPx = next.snapshot.rowAxisHidden
			? boardEl.querySelector<HTMLElement>('.operon-kanban-grid-viewport')?.clientHeight ?? 0
			: this.getPresetLayout().cellHeightPx;
		const finalizers: KanbanCellRenderFinalizer[] = [];

		for (const cellKey of changedCellKeys) {
			const parts = parseKanbanCellKey(cellKey);
			if (!parts) return false;
			const [statusId, laneKey] = parts;
			if (!nextLaneKeySet.has(laneKey)) continue;
			const column = nextColumns.get(statusId);
			const lane = nextLanes.get(laneKey);
			const cell = this.findKanbanCell(boardEl, statusId, laneKey);
			if (!column || !lane) return false;
			if (!cell) continue;
			const tasks = next.getCellTasks(statusId, laneKey);
			const taskCount = next.getCellCount(statusId, laneKey);
			const isCollapsed = collapsedStatusIds.has(statusId)
				|| collapsedLaneKeys.has(laneKey)
				|| (searchActive && next.snapshot.countsComplete && taskCount === 0);
			cell.classList.toggle('is-collapsed', isCollapsed);
			cell.classList.toggle('is-scroll-limited', !isCollapsed);
			if (isCollapsed) {
				this.unobserveKanbanCellContent(cell);
				this.pendingCellMaterializers.delete(cell);
				this.clearCellQuickAdd(cell);
				cleanupOperonHoverTooltips(cell);
				this.cleanupVirtualCardBindings(cell);
				this.renderCollapsedCellSummary(cell, taskCount);
				delete cell.dataset.kanbanVisibleCount;
				continue;
			}
			// Reuse unchanged card DOM during both settlement and late task refreshes.
			const retainedCards = new Map<string, HTMLElement>();
			const reusableTaskIds = new Set(tasks.map(task => task.operonId));
			for (const card of Array.from(cell.querySelectorAll<HTMLElement>(':scope > .operon-kanban-card'))) {
				const taskId = card.dataset.operonTaskId;
				if (!taskId || taskId === context?.taskId || retainedCards.has(taskId)
					|| card.dataset.kanbanPreview === 'true'
					|| card.dataset.kanbanStatusId !== statusId || card.dataset.kanbanLaneKey !== laneKey) continue;
				const previousSignature = previousTaskSignatures.get(taskId);
				if (previousSignature !== undefined && previousSignature === nextTaskSignatures.get(taskId)
					&& reusableTaskIds.has(taskId)) retainedCards.set(taskId, card);
			}
			const materialize = this.createKanbanCellMaterializer(
				cell,
				tasks,
				next,
				column,
				lane,
				allTasks,
				taskLookup,
				workflowStatusIdentityIndex,
				readOnlyChips,
				retainedCards,
			);
			if (this.pendingCellMaterializers.has(cell)) {
				this.pendingCellMaterializers.set(cell, materialize);
				continue;
			}
			this.unobserveKanbanCellContent(cell);
			this.clearCellQuickAdd(cell);
			cell.dataset.kanbanVisibleCount = String(Math.max(
				Number(cell.dataset.kanbanVisibleCount) || 0,
				cell.querySelectorAll(':scope > .operon-kanban-card').length,
			));
			for (const child of Array.from(cell.children)) {
				if (child === retainedCards.get((child as HTMLElement).dataset.operonTaskId ?? '')) continue;
				this.cleanupVirtualCardBindings(child as HTMLElement);
				cleanupOperonHoverTooltips(child as HTMLElement);
				child.remove();
			}
			finalizers.push(materialize(viewportHeightPx));
		}

		for (const finalizer of finalizers) finalizer.commit();
		for (const laneKey of this.cellViewport ? [] : previousLaneKeys) {
			if (nextLaneKeySet.has(laneKey)) continue;
			const row = this.findKanbanRow(boardEl, laneKey);
			if (!row) continue;
			for (const cell of Array.from(row.querySelectorAll<HTMLElement>('.operon-kanban-cell'))) {
				this.unobserveKanbanCellContent(cell);
				this.pendingCellMaterializers.delete(cell);
				this.clearCellQuickAdd(cell);
			}
			cleanupOperonHoverTooltips(row);
			row.remove();
		}
		this.updateVirtualBoard?.(next);
		this.updateKanbanBoardCounts(boardEl, next, changedCellKeys);
		return true;
	}

	private buildKanbanBoardTaskSignatures(board: KanbanBoardData): Map<string, string> | null {
		const signatures = new Map<string, string>();
		const taskById = new Map(this.indexer.getAllTasks().map(task => [task.operonId, task]));
		for (const task of board.relevantTasks) taskById.set(task.operonId, task);
		const ownSignatures = new Map<string, string>();
		const ownSignature = (taskId: string): string | null => {
			const task = taskById.get(taskId);
			if (!task) return null;
			let signature = ownSignatures.get(taskId);
			if (signature === undefined) {
				signature = `${buildKanbanTaskStableSignature(task)}\u0001${buildKanbanTaskVolatileSignature(task, true)}\u0001${JSON.stringify(task.plainCheckboxProgress ?? null)}`;
				ownSignatures.set(taskId, signature);
			}
			return signature;
		};
		const linkSignature = (taskId: string, includeStatus = false): unknown[] => {
			const related = taskById.get(taskId);
			return [taskId, related?.description, related?.primary,
				...(includeStatus ? [related?.checkbox, related?.fieldValues['status']] : [])];
		};
		const expandedIds = new Set(this.ensureState().expandedPreviewParentIds);
		for (const task of board.relevantTasks) {
			if (signatures.has(task.operonId)) return null;
			const parentId = task.fieldValues['parentTask']?.trim();
			signatures.set(task.operonId, JSON.stringify([
				ownSignature(task.operonId),
				splitTaskListValue(task.fieldValues['blocking']).map(taskId => linkSignature(taskId)),
				splitTaskListValue(task.fieldValues['blockedBy']).map(taskId => linkSignature(taskId, true)),
				parentId ? linkSignature(parentId) : null,
				this.indexer.secondary.getChildIds(task.operonId).size > 0 ? this.buildDescendantSummary(task.operonId) : null,
				expandedIds.has(task.operonId)
					? Array.from(this.indexer.secondary.getAllDescendantIds(task.operonId)).sort().map(taskId => [taskId, ownSignature(taskId)])
					: null,
			]));
		}
		return signatures;
	}

	private areStringArraysEqual(left: readonly string[], right: readonly string[]): boolean {
		return left.length === right.length && left.every((value, index) => value === right[index]);
	}

	private findKanbanRow(boardEl: HTMLElement, laneKey: string): HTMLElement | null {
		if (this.cellViewport) return this.cellViewport.getRow(laneKey);
		return Array.from(boardEl.querySelectorAll<HTMLElement>('.operon-kanban-row[data-kanban-lane-key]'))
			.find(row => row.dataset.kanbanLaneKey === laneKey) ?? null;
	}

	private findKanbanCell(boardEl: HTMLElement, statusId: string, laneKey: string): HTMLElement | null {
		if (this.cellViewport) return this.cellViewport.getCell(laneKey, statusId);
		const row = this.findKanbanRow(boardEl, laneKey);
		return row
			? Array.from(row.querySelectorAll<HTMLElement>(':scope > .operon-kanban-cell'))
				.find(cell => cell.dataset.kanbanStatusId === statusId) ?? null
			: null;
	}

	private unobserveKanbanCellContent(cell: HTMLElement): void {
		this.clearCellLazySentinelObserver(cell);
	}

	private clearCellLazySentinelObserver(cell: HTMLElement): void {
		const observer = this.cellLazySentinelObservers.get(cell);
		if (!observer) return;
		observer.disconnect();
		this.forgetKanbanLazyObserver(observer);
		this.cellLazySentinelObservers.delete(cell);
	}

	private forgetKanbanLazyObserver(observer: IntersectionObserver): void {
		const index = this.kanbanLazyObservers.indexOf(observer);
		if (index >= 0) this.kanbanLazyObservers.splice(index, 1);
	}

	private updateKanbanBoardCounts(
		boardEl: HTMLElement,
		board: KanbanBoardData,
		changedCellKeys: ReadonlySet<string>,
	): void {
		const corner = boardEl.querySelector<HTMLElement>('.operon-kanban-corner-cell');
		if (corner) this.renderCornerSummary(corner, board.relevantTasks.length);
		const changedStatusIds = new Set<string>();
		const changedLaneKeys = new Set<string>();
		for (const cellKey of changedCellKeys) {
			const parts = parseKanbanCellKey(cellKey);
			if (!parts) continue;
			changedStatusIds.add(parts[0]);
			changedLaneKeys.add(parts[1]);
		}
		const columns = new Map(board.columns.map(column => [column.statusId, column] as const));
		for (const header of Array.from(boardEl.querySelectorAll<HTMLElement>('.operon-kanban-column-header'))) {
			const statusId = header.dataset.kanbanStatusId;
			const column = statusId ? columns.get(statusId) : null;
			if (column) header.querySelector<HTMLElement>('.operon-kanban-column-count-button')?.setText(String(column.count));
		}
		const lanes = new Map(board.lanes.map(lane => [lane.key, lane] as const));
		for (const row of Array.from(boardEl.querySelectorAll<HTMLElement>('.operon-kanban-row[data-kanban-lane-key]'))) {
			const laneKey = row.dataset.kanbanLaneKey;
			const lane = laneKey !== undefined ? lanes.get(laneKey) : null;
			if (lane) row.querySelector<HTMLElement>('.operon-kanban-lane-count-button')?.setText(String(lane.count));
		}
	}

	private ensureManualDropIndicator(cell: HTMLElement): HTMLElement {
		const existing = cell.querySelector<HTMLElement>(':scope > .operon-kanban-drop-indicator');
		if (existing) return existing;
		const indicator = cell.createDiv('operon-kanban-drop-indicator');
		indicator.setAttr('aria-hidden', 'true');
		return indicator;
	}

	private findManualDropBeforeCard(cell: HTMLElement, pointerY: number, excludeTaskId?: string): HTMLElement | null {
		const cards = Array.from(cell.querySelectorAll<HTMLElement>(':scope > .operon-kanban-card'))
			.filter(card => card.dataset.kanbanPreview !== 'true' && card.dataset.operonTaskId !== excludeTaskId)
			.filter(card => !card.classList.contains('is-dragging'));
		return cards.find(card => {
			const rect = card.getBoundingClientRect();
			return pointerY < rect.top + rect.height / 2;
		}) ?? null;
	}

	private clearManualDropIndicators(root: HTMLElement): void {
		this.cancelPendingManualDropIndicatorUpdate();
		for (const cell of Array.from(root.querySelectorAll<HTMLElement>('.operon-kanban-cell'))) {
			cell.removeClass('is-drop-target');
			this.clearManualDropIndicator(cell);
		}
	}

	private clearManualDropIndicator(cell: HTMLElement): void {
		cell.querySelector<HTMLElement>(':scope > .operon-kanban-drop-indicator')?.remove();
		delete cell.dataset.kanbanDropBeforeTaskId;
	}

	private resolveImmediateKanbanDropBeforeTaskId(targetCell: HTMLElement, context: KanbanDropContext, preset: KanbanPreset): string | null {
		const sorting = this.getColumnSorting(preset, context.targetStatusId);
		if (sorting.sortMode === 'manual') return context.targetBeforeTaskId ?? null;
		const task = this.indexer.getTask(context.taskId);
		const projected = this.optimisticMoves.get(context.taskId)?.nextTask;
		if (!task || !projected) return null;
		const compare = buildKanbanTaskComparator({ preset, sorting, pinnedCache: this.getPinnedCache(), priorities: this.getSettings().priorities, keyMappings: this.getSettings().keyMappings, getProjectSerialDisplay: this.callbacks.getProjectSerialDisplay });
		for (const card of Array.from(targetCell.querySelectorAll<HTMLElement>(':scope > .operon-kanban-card'))) {
			const candidate = this.indexer.getTask(card.dataset.operonTaskId ?? '');
			if (candidate && candidate.operonId !== task.operonId && compare(projected, this.optimisticMoves.get(candidate.operonId)?.nextTask ?? candidate) < 0) return candidate.operonId;
		}
		return null;
	}

	private applyImmediateCardDrop(targetCell: HTMLElement, cardEl: HTMLElement, beforeTaskId: string | null): void {
		if (!cardEl.isConnected) return;
		const targetStatusId = targetCell.dataset.kanbanStatusId;
		if (targetStatusId) {
			cardEl.dataset.kanbanStatusId = targetStatusId;
		} else {
			delete cardEl.dataset.kanbanStatusId;
		}
		const targetLaneKey = targetCell.dataset.kanbanLaneKey;
		if (targetLaneKey) {
			cardEl.dataset.kanbanLaneKey = targetLaneKey;
		}
		cardEl.removeClass('is-dragging');
		cardEl.addClass('is-optimistic-move');
		const beforeCard = beforeTaskId
			? Array.from(targetCell.querySelectorAll<HTMLElement>(':scope > .operon-kanban-card'))
				.find(card => card.dataset.operonTaskId === beforeTaskId && card !== cardEl) ?? null
			: null;
		const sentinel = targetCell.querySelector<HTMLElement>(':scope > .operon-kanban-lazy-sentinel');
		if (beforeCard) {
			targetCell.insertBefore(cardEl, beforeCard);
		} else if (sentinel) {
			targetCell.insertBefore(cardEl, sentinel);
		} else {
			targetCell.appendChild(cardEl);
		}
		const boardEl = targetCell.closest<HTMLElement>('.operon-kanban-board');
		if (!boardEl) return;
		const gridViewport = boardEl.querySelector<HTMLElement>('.operon-kanban-grid-viewport');
		if (gridViewport) this.scheduleBoardViewportAnchorRestore(gridViewport);
	}

	private registerOptimisticMove(context: KanbanDropContext): void {
		const task = this.indexer.getTask(context.taskId);
		const plan = task && this.lastRenderedBoard?.getActionPlan(context.targetStatusId, context.targetLaneKey, task);
		if (!task || !plan || plan.state === 'blocked') return;
		const modified = plan.state === 'ready' ? localNow() : task.datetimeModified;
		const nextTask = { ...task, ...plan.nextDraft, datetimeModified: modified, fieldValues: { ...plan.nextDraft.fieldValues } };
		if (plan.state === 'ready') {
			nextTask.fieldValues.datetimeModified = modified;
			nextTask.fieldValues.dateModified = modified.slice(0, 10);
		}
		this.optimisticMoves.set(context.taskId, { ...context, kind: 'drop', plan, nextTask,
			columnKey: context.targetStatusId, rowKey: context.targetLaneKey, beforeTaskId: context.targetBeforeTaskId,
			sourceLaneKeys: [context.sourceLaneKey], targetLaneKeys: [context.targetLaneKey], expiresAt: Date.now() + KANBAN_OPTIMISTIC_MOVE_TTL_MS });
		this.scheduleOptimisticMoveExpiryRender();
	}

	// Collapsed cells skip materialization. Only bind the cell being hovered or tapped.
	private showCollapsedQuickAdd(cell: HTMLElement, boardEl: HTMLElement): void {
		const board = this.lastRenderedBoard;
		if (!board) return;
		const { kanbanStatusId, kanbanLaneKey } = cell.dataset;
		const column = board.columns.find(item => item.statusId === kanbanStatusId);
		const lane = board.lanes.find(item => item.key === kanbanLaneKey);
		if (column && lane) this.bindCellQuickAdd(cell, column, lane, board.preset, boardEl);
	}

	private bindCellQuickAdd(
		cell: HTMLElement,
		column: KanbanColumn,
		lane: KanbanLane,
		preset: KanbanPreset,
		collapsedBoard?: HTMLElement,
	): void {
		this.clearCellQuickAdd(cell);
		if (!this.getSettings().kanbanShowHoverAddButton) return;
		if (!this.callbacks.onCellAction) return;
		const overlay = cell.createDiv('operon-kanban-cell-add-overlay');
		const button = overlay.createEl('button', {
			cls: 'operon-kanban-cell-add-button',
			attr: {
				type: 'button',
			},
		});
		const mobileCollapsed = collapsedBoard?.classList.contains('is-mobile-layout');
		if (!mobileCollapsed) {
			const desktopIcon = button.createSpan('operon-kanban-cell-add-icon is-desktop-icon');
			setIcon(desktopIcon, 'plus');
			if (!desktopIcon.querySelector('svg')) desktopIcon.setText('+');
		}
		if (!collapsedBoard || mobileCollapsed) {
			const mobileIcon = button.createSpan('operon-kanban-cell-add-icon is-mobile-icon');
			setIcon(mobileIcon, 'plus');
			if (!mobileIcon.querySelector('svg')) mobileIcon.setText('+');
		}
		setAccessibleLabelWithoutTooltip(button, this.lastRenderedBoard?.axes.swimlanes
			? t('tooltips', 'addTaskToKanbanCell', {
				status: column.statusLabel,
				lane: lane.label,
			})
			: t('tooltips', 'addTaskToKanbanStatus', {
				status: column.statusLabel,
			}));
		const actionContext: KanbanCellActionContext = {
			target: { columns: column.axisValue, swimlanes: lane.axisValue },
			presetId: preset.id,
			boardSignature: collapsedBoard?.dataset.kanbanDropBoardSignature
				?? buildKanbanDropBoardSignature(preset, this.lastRenderedBoard?.pipeline ?? null, this.getSettings()),
			targetStatusId: column.statusId,
			targetStatusLabel: column.statusLabel,
			targetLaneKey: lane.key,
			targetLaneLabel: lane.label,
			swimlaneBy: preset.swimlaneBy,
			pipelineId: preset.pipelineId,
		};
		const requestAxisHighlight = (): void => {
			const boardEl = cell.closest<HTMLElement>('.operon-kanban-board');
			if (!boardEl || boardEl.classList.contains('is-mobile-layout')) return;
			boardEl.dispatchEvent(new CustomEvent('operon-kanban-axis-activate', {
				bubbles: true,
				detail: { cell },
			}));
		};
		const clearAxisHighlight = (): void => {
			cell.closest<HTMLElement>('.operon-kanban-board')
				?.dispatchEvent(new Event('operon-kanban-axis-clear'));
		};
		button.addEventListener('pointerenter', event => {
			if (event.pointerType === 'touch' || event.pointerType === 'pen') return;
			requestAxisHighlight();
		});
		button.addEventListener('focus', requestAxisHighlight);
		button.addEventListener('pointerdown', event => {
			event.preventDefault();
			event.stopPropagation();
		});
		button.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			this.hideCellQuickAdd(cell);
			clearAxisHighlight();
			void this.callbacks.onCellAction?.(actionContext);
		});

		const setVisible = (nextVisible: boolean): void => {
			const isVisible = overlay.classList.contains('is-visible');
			if (isVisible === nextVisible) return;
			// The overlay shares the cell's scroll container; keep its center in the viewport.
			if (nextVisible && !collapsedBoard) overlay.style.setProperty('transform', `translate(${cell.scrollLeft}px, ${cell.scrollTop}px)`);
			else overlay.style.removeProperty('transform');
			cell.classList.toggle('is-add-hotspot-active', nextVisible);
			overlay.classList.toggle('is-visible', nextVisible);
			if (nextVisible) {
				requestAxisHighlight();
			}
		};
		const isMobileQuickAddLayout = (): boolean => {
			const boardEl = cell.closest<HTMLElement>('.operon-kanban-board');
			return boardEl?.classList.contains('is-mobile-layout') === true;
		};
		const handleMobileCellClick = (event: MouseEvent): void => {
			if (!isMobileQuickAddLayout() || this.draggedCardContext) return;
			const target = asHTMLElement(event.target, cell);
			if (!target) return;
			if (target.closest('.operon-kanban-cell-add-button')) return;
			this.hideCellQuickAdds(cell, cell);
			if (target.closest('.operon-kanban-card, button, input, textarea, select, a, .operon-calendar-hover-menu')) {
				setVisible(false);
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			if (overlay.classList.contains('is-visible')) {
				setVisible(false);
				return;
			}
			setVisible(true);
		};
		const updateFromPointer = (event: PointerEvent): void => {
			if (collapsedBoard) {
				setVisible(!this.draggedCardContext && !collapsedBoard.classList.contains('is-mobile-layout')
					&& event.pointerType !== 'touch' && event.pointerType !== 'pen');
				return;
			}
			if (isMobileQuickAddLayout()) return;
			if (this.draggedCardContext) {
				setVisible(false);
				return;
			}
			const rect = cell.getBoundingClientRect();
			if (rect.width <= 0 || rect.height <= 0) {
				setVisible(false);
				return;
			}
			const xRatio = (event.clientX - rect.left) / rect.width;
			const yRatio = (event.clientY - rect.top) / rect.height;
			const isWithinCenter = xRatio >= 0.375 && xRatio <= 0.625
				&& yRatio >= 0.375 && yRatio <= 0.625;
			setVisible(isWithinCenter);
		};

		const handlePointerLeave = (): void => {
			// A touch release can send pointerleave before the button click.
			if (isMobileQuickAddLayout()) return;
			if (collapsedBoard) this.clearCellQuickAdd(cell);
			else setVisible(false);
		};
		const handleScroll = (): void => {
			setVisible(false);
			clearAxisHighlight();
			this.closeTaskNotePopoverForUserScroll();
		};
		const handleDragStart = (): void => {
			setVisible(false);
			clearAxisHighlight();
		};
		const handleDrop = (): void => {
			setVisible(false);
			clearAxisHighlight();
		};
		if (collapsedBoard) {
			if (mobileCollapsed) this.hideCellQuickAdds(collapsedBoard);
			setVisible(true);
		} else {
			cell.addEventListener('click', handleMobileCellClick);
			cell.addEventListener('scroll', handleScroll);
			cell.addEventListener('dragstart', handleDragStart);
			cell.addEventListener('drop', handleDrop);
		}
		if (!mobileCollapsed) {
			cell.addEventListener('pointermove', updateFromPointer);
			cell.addEventListener('pointerleave', handlePointerLeave);
		}
		this.cellQuickAddCleanups.set(cell, () => {
			if (!collapsedBoard) {
				cell.removeEventListener('click', handleMobileCellClick);
				cell.removeEventListener('scroll', handleScroll);
				cell.removeEventListener('dragstart', handleDragStart);
				cell.removeEventListener('drop', handleDrop);
			}
			if (!mobileCollapsed) {
				cell.removeEventListener('pointermove', updateFromPointer);
				cell.removeEventListener('pointerleave', handlePointerLeave);
			}
			overlay.remove();
			cell.classList.remove('is-add-hotspot-active');
		});
	}

	private clearCellQuickAdd(cell: HTMLElement): void {
		this.cellQuickAddCleanups.get(cell)?.();
		this.cellQuickAddCleanups.delete(cell);
	}

	private hideCellQuickAdds(container: HTMLElement, exceptCell?: HTMLElement): void {
		const boardEl = container.closest<HTMLElement>('.operon-kanban-board');
		const root = boardEl ?? container;
		const visibleCells = Array.from(root.querySelectorAll('.operon-kanban-cell.is-add-hotspot-active'))
			.map(element => asHTMLElement(element, root))
			.filter((element): element is HTMLElement => element !== null);
		for (const cell of visibleCells) {
			if (cell === exceptCell) continue;
			this.hideCellQuickAdd(cell);
		}
	}

	private hideCellQuickAdd(cell: HTMLElement): void {
		if (cell.classList.contains('is-collapsed') && cell.closest('.operon-kanban-board.is-mobile-layout')) {
			this.clearCellQuickAdd(cell);
			return;
		}
		cell.classList.remove('is-add-hotspot-active');
		const overlay = cell.querySelector<HTMLElement>('.operon-kanban-cell-add-overlay');
		overlay?.classList.remove('is-visible');
		overlay?.style.removeProperty('transform');
	}

	private renderStatusButton(
		container: HTMLElement,
		task: IndexedTask,
		pipeline: Pipeline | null,
		preset: KanbanPreset,
		statusId: string | null,
		laneKey: string,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex | undefined,
	): void {
		if (!this.callbacks.onStatusIconClick) return;
		const button = container.createEl('button', {
			cls: 'operon-checkbox operon-calendar-status-button is-compact operon-kanban-status-button',
			attr: {
				type: 'button',
			},
		});
		const iconName = resolveTaskDisplayIcon(
			this.getSettings(),
			task.fieldValues,
			task.checkbox,
			workflowStatusIdentityIndex,
		);
		if (iconName) {
			setIcon(button, iconName);
		}
		setAccessibleLabelWithoutTooltip(button, getTaskIconActionLabel(this.getSettings(), task.checkbox));
		const iconColor = resolveTaskStatusIconColorForTask(
			task,
			this.getSettings(),
			workflowStatusIdentityIndex,
		);
		if (iconColor) button.style.color = iconColor;
		else button.style.removeProperty('color');
		button.addEventListener('pointerdown', event => {
			event.preventDefault();
			event.stopPropagation();
		});
		button.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			const card = button.closest<HTMLElement>('.operon-kanban-card');
			const currentStatusId = card?.dataset.kanbanStatusId ?? statusId;
			const currentLaneKey = card?.dataset.kanbanLaneKey ?? laneKey;
			this.invokeKanbanStatusIconClick(task, pipeline, preset, currentStatusId, currentLaneKey);
		});
	}

	private invokeKanbanStatusIconClick(task: IndexedTask, pipeline: Pipeline | null, preset: KanbanPreset, statusId: string | null, laneKey: string): void {
		if (!this.callbacks.onStatusIconClick || this.cardOperations.isTaskPending(task.operonId)) return;
		const operation = this.cardOperations.begin(task.operonId, preset.id, 'status', buildKanbanDropBoardSignature(preset, pipeline, this.getSettings()));
		if (!operation) return;
		if (this.hoverMenu.isActive(task.operonId)) this.hideHoverMenu(true);
		const viewport = this.contentEl.querySelector<HTMLElement>('.operon-kanban-grid-viewport');
		if (viewport) this.captureBoardViewportAnchor(viewport);
		const settings = this.getSettings();
		const nextTask = projectKanbanStatusIcon(task, settings, createKanbanPropertyAccess(settings, getNativePropertyIndex(this.app)));
		if (nextTask) this.optimisticMoves.set(task.operonId, { taskId: task.operonId, kind: 'status', operationId: operation.id, presetId: preset.id, boardSignature: operation.boardSignature,
			sourceStatusId: statusId, sourceLaneKey: laneKey, targetStatusId: statusId ?? '', targetLaneKey: laneKey, sourceLaneKeys: [laneKey], targetLaneKeys: [laneKey], swimlaneBy: preset.swimlaneBy, targetBeforeTaskId: null,
			nextTask, expiresAt: Date.now() + KANBAN_OPTIMISTIC_MOVE_TTL_MS });
		this.scheduleOptimisticMoveExpiryRender();
		this.render();
		void Promise.resolve().then(() => this.callbacks.onStatusIconClick?.(task.operonId)).catch(error => {
			console.error('Operon: Kanban status click failed', error);
			new Notice(t('notifications', 'taskChangeOutcomeUnknown'));
		}).finally(() => {
			this.clearOptimisticMove(task.operonId, operation.id);
			if (this.cardOperations.end(operation) && this.containerEl.isConnected) this.markDirty();
		});
	}

	private applyTaskColor(
		element: HTMLElement,
		task: IndexedTask,
		preset: KanbanPreset,
		workflowStatusIdentityIndex: WorkflowStatusIdentityIndex | undefined,
	): void {
		if (preset.colorSource === 'noColor') {
			element.setCssProps({
				'--operon-calendar-accent': 'var(--background-modifier-border-hover, var(--background-modifier-border))',
			});
			element.style.removeProperty('--operon-kanban-card-chip-hover-accent');
			return;
		}
		const resolvedColor = resolveTaskColorSourceForTask(
			task,
			preset.colorSource,
			this.getSettings(),
			workflowStatusIdentityIndex,
		);
		if (!resolvedColor) {
			element.style.removeProperty('--operon-calendar-accent');
			element.style.removeProperty('--operon-kanban-card-chip-hover-accent');
			return;
		}
		element.style.setProperty('--operon-calendar-accent', resolvedColor);
		element.style.setProperty('--operon-kanban-card-chip-hover-accent', resolvedColor);
	}

	private bindHoverMenuTarget(triggerEl: HTMLElement, task: IndexedTask): void {
		if (!this.callbacks.onItemAction) return;
		const cleanup = bindContextualHoverMenuTrigger({
			controller: this.hoverMenu,
			triggerEl,
			menuKey: task.operonId,
			getSettings: () => this.getSettings(),
			openMenu: ({ mobile }) => {
				const context = this.resolveHoverContext(this.indexer.getTask(task.operonId) ?? task);
				const actions = this.resolveHoverActions(context);
				if (actions.length === 0) return false;
				return this.showHoverMenu(triggerEl, task.operonId, actions, context, mobile);
			},
		});
		this.cellHoverCleanups.set(triggerEl, cleanup);
	}

	private resolveHoverContext(task: IndexedTask): ContextualMenuContext {
		return {
			surface: 'kanbanCard',
			taskId: task.operonId,
			task,
			now: localNow(),
			isPinned: this.getPinnedCache()?.isPinned(task.operonId) ?? false,
			isTracking: this.callbacks.isTaskTracking?.(task.operonId) === true,
			hasSubtasks: this.indexer.secondary.getChildIds(task.operonId).size > 0,
		};
	}

	private resolveHoverActions(context: ContextualMenuContext): ResolvedContextualMenuAction[] {
		const settings = this.getSettings();
		return resolveContextualMenu(
			context,
			settings.contextualMenuActionAllowlist,
			settings.contextualMenuSurfaceActionMatrix,
			settings.keyMappings,
		);
	}

	private showHoverMenu(
		anchorEl: HTMLElement,
		taskId: string,
		actions: ResolvedContextualMenuAction[],
		context: ContextualMenuContext,
		mobileInteraction = false,
	): boolean {
		if (actions.length === 0 || !this.callbacks.onItemAction) return false;
		this.hoverMenuAnchor = anchorEl;
		return this.hoverMenu.show({
			key: taskId,
			taskId,
			actions,
			anchorRect: anchorEl.getBoundingClientRect(),
			context,
			onAction: this.callbacks.onItemAction,
			mobileInteraction: mobileInteraction
				? {
					transitionGraceMs: this.getSettings().contextualMenuMobileTransitionGraceMs,
					autoHideMs: this.getSettings().contextualMenuMobileAutoHideMs,
					guardTargets: [anchorEl],
				}
				: undefined,
		});
	}

	private positionHoverMenu(anchorRect: DOMRect, menu: HTMLElement): boolean {
		const host = this.contentEl;
		const hostRect = host.getBoundingClientRect();
		const position = resolveContextualHoverMenuPosition(
			anchorRect,
			hostRect,
			menu.getBoundingClientRect(),
		);
		if (!position) return false;
		menu.style.left = `${position.left - hostRect.left}px`;
		menu.style.top = `${position.top - hostRect.top}px`;
		menu.style.width = `${position.width}px`;
		menu.style.maxHeight = `${Math.floor(position.maxHeight)}px`;
		return true;
	}

	private hideHoverMenu(immediate = true): void {
		this.hoverMenu.hide(immediate);
		this.hoverMenuAnchor = null;
		this.cellViewport?.schedule();
	}


	private renderCornerSummary(container: HTMLElement, totalTasks: number): void {
		if (container.querySelector('.operon-kanban-corner-total')?.textContent === String(totalTasks)) return;
		container.empty();
		container.createDiv({
			text: String(totalTasks),
			cls: 'operon-kanban-corner-total',
		});
	}

	private renderCollapsedCellSummary(container: HTMLElement, count: number): void {
		container.empty();
		if (count === 0) return;
		const summary = container.createDiv('operon-kanban-collapsed-cell-summary');
		summary.setText(String(count));
	}

	private scheduleLaneColumnWidthRefresh(boardEl: HTMLElement, laneTitles: HTMLElement[]): void {
		this.clearLaneColumnWidthFrame();
		this.laneColumnWidthFrame = window.requestAnimationFrame(() => {
			this.laneColumnWidthFrame = null;
			this.refreshLaneColumnWidth(boardEl, laneTitles);
		});
	}

	private measureLaneTitleNaturalWidths(titles: HTMLElement[]): number[] {
		const widths = new Array<number>(titles.length).fill(0);
		// Read phase: computed styles first, building detached measurers (no layout).
		const measurable: Array<{ index: number; measurer: HTMLElement }> = [];
		for (let index = 0; index < titles.length; index++) {
			const title = titles[index];
			const text = title?.textContent ?? '';
			if (!title || !text) continue;
			const computed = getOwnerWindow(title).getComputedStyle(title);
			const measurer = createOwnerElement(title, 'span');
			measurer.addClass('operon-kanban-lane-measurer');
			measurer.textContent = text;
			measurer.style.font = computed.font;
			measurer.style.fontWeight = computed.fontWeight;
			measurer.style.fontSize = computed.fontSize;
			measurer.style.fontFamily = computed.fontFamily;
			measurer.style.letterSpacing = computed.letterSpacing;
			measurer.style.textTransform = computed.textTransform;
			measurable.push({ index, measurer });
		}
		if (measurable.length === 0) return widths;
		// Write phase: attach all measurers at once.
		const body = getOwnerBody(titles[measurable[0].index]);
		for (const entry of measurable) {
			body.appendChild(entry.measurer);
		}
		// Read phase: one forced layout for every title width.
		for (const entry of measurable) {
			widths[entry.index] = entry.measurer.getBoundingClientRect().width;
		}
		for (const entry of measurable) {
			entry.measurer.remove();
		}
		return widths;
	}

	private refreshLaneColumnWidth(boardEl: HTMLElement, laneTitles: HTMLElement[]): void {
		if (boardEl.classList.contains('is-mobile-swimlane-overlay') && this.lastLaneColumnWidthPx !== null) {
			boardEl.style.setProperty('--operon-kanban-lane-column-width', `${clampKanbanLaneColumnWidth(this.lastLaneColumnWidthPx)}px`);
			return;
		}
		const firstLabel = laneTitles[0]?.parentElement;
		const countButton = firstLabel?.querySelector<HTMLElement>('.operon-kanban-lane-count-button');
		if (!firstLabel || !countButton || laneTitles.length === 0) {
			this.lastLaneColumnWidthPx = KANBAN_LANE_COLUMN_MIN_WIDTH_PX;
			boardEl.setCssProps({ '--operon-kanban-lane-column-width': `${KANBAN_LANE_COLUMN_MIN_WIDTH_PX}px` });
			return;
		}
		const computed = getOwnerWindow(firstLabel).getComputedStyle(firstLabel);
		const countWidth = countButton.getBoundingClientRect().width;
		const laneMetrics = laneTitles.map(title => {
			const label = title.parentElement;
			const labelComputed = label ? getOwnerWindow(label).getComputedStyle(label) : computed;
			return {
				collapsed: label?.classList.contains('is-collapsed') === true,
				gap: Number.parseFloat(labelComputed.columnGap || labelComputed.gap || '0') || 0,
				paddingInline:
					(Number.parseFloat(labelComputed.paddingLeft || '0') || 0) +
					(Number.parseFloat(labelComputed.paddingRight || '0') || 0),
			};
		});
		let requiredWidth = 0;
		for (const [index, titleWidth] of this.measureLaneTitleNaturalWidths(laneTitles).entries()) {
			const metrics = laneMetrics[index] ?? { collapsed: false, gap: 0, paddingInline: 0 };
			const contentWidth = metrics.collapsed
				? titleWidth + countWidth + metrics.gap
				: Math.max(titleWidth, countWidth);
			requiredWidth = Math.max(requiredWidth, contentWidth + metrics.paddingInline);
		}
		const widthPx = clampKanbanLaneColumnWidth(Math.ceil(requiredWidth));
		this.lastLaneColumnWidthPx = widthPx;
		boardEl.style.setProperty('--operon-kanban-lane-column-width', `${widthPx}px`);
	}

	private clearLaneColumnWidthFrame(): void {
		if (this.laneColumnWidthFrame === null) return;
		window.cancelAnimationFrame(this.laneColumnWidthFrame);
		this.laneColumnWidthFrame = null;
	}

	private bindBoardLayoutRefresh(
		boardEl: HTMLElement,
		laneTitles: HTMLElement[],
		hasSwimlanes: boolean,
	): void {
		const refresh = (): void => {
			if (!boardEl.isConnected || boardEl.getBoundingClientRect().width <= 0) return;
			if (hasSwimlanes && !this.cellViewport) {
				this.scheduleLaneColumnWidthRefresh(boardEl, laneTitles.filter(title => title.isConnected));
			}
			const gridViewport = boardEl.querySelector<HTMLElement>('.operon-kanban-grid-viewport');
			if (gridViewport) this.scheduleBoardViewportAnchorRestore(gridViewport);
		};
		const scheduleRefresh = (): void => {
			if (this.boardLayoutRefreshFrame !== null) return;
			this.boardLayoutRefreshWindow = getOwnerWindow(boardEl);
			this.boardLayoutRefreshFrame = this.boardLayoutRefreshWindow.requestAnimationFrame(() => {
				this.boardLayoutRefreshFrame = null;
				refresh();
			});
		};

		this.clearBoardLayoutRefresh();
		scheduleRefresh();
		getOwnerWindow(boardEl).requestAnimationFrame(scheduleRefresh);

		let lastBoardHeight = boardEl.getBoundingClientRect().height;
		let lastBoardWidth = boardEl.getBoundingClientRect().width;
		let lastParentWidth = boardEl.parentElement?.getBoundingClientRect().width ?? null;
		const observer = new (getOwnerWindow(boardEl) as Window & { ResizeObserver: typeof ResizeObserver }).ResizeObserver(entries => {
			let widthChanged = false;
			for (const entry of entries) {
				const width = entry.contentRect.width;
				if (entry.target === boardEl) {
					if (Math.abs(width - lastBoardWidth) > 0.5) widthChanged = true;
					if (Math.abs(entry.contentRect.height - lastBoardHeight) > 0.5) widthChanged = true;
					lastBoardHeight = entry.contentRect.height;
					lastBoardWidth = width;
					continue;
				}
				if (entry.target === boardEl.parentElement) {
					if (lastParentWidth === null || Math.abs(width - lastParentWidth) > 0.5) widthChanged = true;
					lastParentWidth = width;
				}
			}
			if (widthChanged) scheduleRefresh();
		});
		observer.observe(boardEl);
		if (boardEl.parentElement) observer.observe(boardEl.parentElement);
		this.boardLayoutRefreshCleanup = () => {
			observer.disconnect();
		};
	}

	private clearBoardLayoutRefresh(): void {
		if (this.boardLayoutRefreshFrame !== null) {
			this.boardLayoutRefreshWindow?.cancelAnimationFrame(this.boardLayoutRefreshFrame);
			this.boardLayoutRefreshFrame = null;
		}
		this.boardLayoutRefreshWindow = null;
		this.boardLayoutRefreshCleanup?.();
		this.boardLayoutRefreshCleanup = null;
	}

	private bindKanbanMobileLayout(boardEl: HTMLElement, gridViewport: HTMLElement, hasSwimlanes: boolean): void {
		this.clearKanbanMobileLayout();
		const root = boardEl.closest<HTMLElement>('.operon-kanban-root');
		if (!root) return;

		const ownerWindow = getOwnerWindow(gridViewport);
		const mediaQuery = ownerWindow.matchMedia(KANBAN_MOBILE_LAYOUT_MEDIA_QUERY);
		let applyFrame: number | null = null;
		let lastDragEdgeSnapAt = 0;
		let verticalDragScrollFrame: number | null = null;
		let verticalDragScrollClientX = 0;
		let verticalDragScrollClientY = 0;
		let verticalDragScrollActive = false;
		let lastMobileLayout: boolean | null = null;

		const dispatchAxisClear = (): void => {
			boardEl.dispatchEvent(new Event('operon-kanban-axis-clear'));
		};
		const applyState = (): void => {
			applyFrame = null;
			const settings = this.getSettings();
			boardEl.style.setProperty('--operon-kanban-mobile-lane-handle-width', `${settings.kanbanMobileCompactSwimlaneWidthPx}px`);
			const mobileLayout = this.isKanbanMobileLayoutEligible(gridViewport);
			const mobileLayoutChanged = lastMobileLayout !== null && lastMobileLayout !== mobileLayout;
			if (mobileLayout || mobileLayoutChanged) {
				dispatchAxisClear();
			}
			lastMobileLayout = mobileLayout;
			root.classList.toggle('is-mobile-layout', mobileLayout);
			boardEl.classList.toggle('is-mobile-layout', mobileLayout);
			if (mobileLayoutChanged) {
				const cell = boardEl.querySelector('.operon-kanban-cell.is-collapsed .operon-kanban-cell-add-overlay')?.parentElement;
				if (cell) this.clearCellQuickAdd(cell);
				this.markDirty();
				return;
			}

			if (!mobileLayout) {
				clearMobileCardHorizontalSettle();
				root.classList.remove('is-mobile-chrome-hidden', 'is-mobile-status-rail', 'is-mobile-status-snap', 'is-mobile-swimlane-overlay');
				boardEl.classList.remove('is-mobile-chrome-hidden', 'is-mobile-status-rail', 'is-mobile-status-snap', 'is-mobile-swimlane-overlay');
				return;
			}

			const swimlaneOverlay = hasSwimlanes
				&& (
					settings.kanbanMobileSwimlaneRailAlwaysVisible === true
					|| gridViewport.scrollLeft > KANBAN_MOBILE_SWIMLANE_SCROLL_LEFT_THRESHOLD_PX
				);
			const statusSnap = settings.kanbanMobileHorizontalStatusSnapEnabled === true;
			root.classList.toggle('is-mobile-swimlane-overlay', swimlaneOverlay);
			const railChanged = boardEl.classList.contains('is-mobile-swimlane-overlay') !== swimlaneOverlay;
			boardEl.classList.toggle('is-mobile-swimlane-overlay', swimlaneOverlay);
			if (railChanged) this.refreshVirtualLayout?.();
			root.classList.toggle('is-mobile-status-snap', statusSnap);
			boardEl.classList.toggle('is-mobile-status-snap', statusSnap);
		};
		const clearMobileCardHorizontalSettle = (): void => {
			if (mobileCardHorizontalSettleTimer !== null) {
				ownerWindow.clearTimeout(mobileCardHorizontalSettleTimer);
				mobileCardHorizontalSettleTimer = null;
			}
			boardEl.removeClass('is-mobile-card-scroll-active');
		};
		const resolveStatusSnapScrollLeftTargets = (): number[] => {
			const viewportRect = gridViewport.getBoundingClientRect();
			const maxScrollLeft = Math.max(0, gridViewport.scrollWidth - gridViewport.clientWidth);
			if (maxScrollLeft <= 0) return [];
			const currentLeft = gridViewport.scrollLeft;
			const computed = ownerWindow.getComputedStyle(gridViewport);
			const scrollPaddingLeft = Number.parseFloat(computed.scrollPaddingLeft || '0') || 0;
			if (this.cellViewport) return [...this.cellViewport.getColumnOffsets().values()].map(left => Math.max(0, Math.min(maxScrollLeft, Math.round(left - scrollPaddingLeft)))).filter((left, index, values) => index === 0 || left !== values[index - 1]);
			return Array.from(gridViewport.querySelectorAll<HTMLElement>('.operon-kanban-column-header'))
				.map(header => {
					const rect = header.getBoundingClientRect();
					return Math.round(currentLeft + rect.left - viewportRect.left - scrollPaddingLeft);
				})
				.map(left => Math.max(0, Math.min(maxScrollLeft, left)))
				.filter((left, index, allTargets) => index === 0 || left !== allTargets[index - 1]);
		};
		const resolveAdjacentSnapScrollLeft = (direction: -1 | 1): number | null => {
			const currentLeft = gridViewport.scrollLeft;
			const targets = resolveStatusSnapScrollLeftTargets();
			if (direction > 0) {
				return targets.find(left => left > currentLeft + KANBAN_MOBILE_DRAG_EDGE_SNAP_EPSILON_PX) ?? null;
			}
			for (let index = targets.length - 1; index >= 0; index--) {
				const left = targets[index];
				if (left < currentLeft - KANBAN_MOBILE_DRAG_EDGE_SNAP_EPSILON_PX) return left;
			}
			return null;
		};
		const resolveNearestSnapScrollLeft = (): number | null => {
			const targets = resolveStatusSnapScrollLeftTargets();
			if (targets.length === 0) return null;
			const currentLeft = gridViewport.scrollLeft;
			let nearest = targets[0];
			let nearestDistance = Math.abs(nearest - currentLeft);
			for (const target of targets.slice(1)) {
				const distance = Math.abs(target - currentLeft);
				if (distance < nearestDistance) {
					nearest = target;
					nearestDistance = distance;
				}
			}
			return nearest;
		};
		const maybeSnapDragToAdjacentStatus = (clientX: number): void => {
			const settings = this.getSettings();
			if (
					(!this.draggedCardContext && !this.poolDragActive)
					|| settings.kanbanMobileHorizontalStatusSnapEnabled !== true
					|| !this.isKanbanMobileLayoutEligible(gridViewport)
				) {
					return;
				}
			const viewportRect = gridViewport.getBoundingClientRect();
			if (viewportRect.width <= 0) return;
			let direction: -1 | 1 | null = null;
			if (clientX <= viewportRect.left + KANBAN_MOBILE_DRAG_EDGE_SNAP_ZONE_PX) {
				direction = -1;
			} else if (clientX >= viewportRect.right - KANBAN_MOBILE_DRAG_EDGE_SNAP_ZONE_PX) {
				direction = 1;
			}
			if (direction === null) return;
			const now = ownerWindow.performance.now();
			if (now - lastDragEdgeSnapAt < KANBAN_MOBILE_DRAG_EDGE_SNAP_COOLDOWN_MS) return;
			const targetLeft = resolveAdjacentSnapScrollLeft(direction);
			if (targetLeft === null) return;
			lastDragEdgeSnapAt = now;
			gridViewport.scrollTo({ left: targetLeft, behavior: 'smooth' });
			scheduleApplyState();
		};
		const canScrollVertically = (element: HTMLElement, direction: -1 | 1): boolean => {
			const maxScrollTop = Math.max(0, element.scrollHeight - element.clientHeight);
			if (maxScrollTop <= 0) return false;
			return direction < 0
				? element.scrollTop > 0
				: element.scrollTop < maxScrollTop - 1;
		};
		const resolveVerticalScrollDirection = (rect: DOMRect, clientY: number, edgeSize: number): -1 | 1 | null => {
			if (clientY <= rect.top + edgeSize) return -1;
			if (clientY >= rect.bottom - edgeSize) return 1;
			return null;
		};
		const resolveVerticalScrollStep = (rect: DOMRect, clientY: number, direction: -1 | 1, edgeSize: number): number => {
			const edgeDistance = direction < 0
				? Math.max(0, edgeSize - (clientY - rect.top))
				: Math.max(0, edgeSize - (rect.bottom - clientY));
			const ratio = Math.max(0, Math.min(1, edgeDistance / edgeSize));
			return Math.round(
				KANBAN_MOBILE_DRAG_VERTICAL_SCROLL_MIN_STEP_PX
				+ ((KANBAN_MOBILE_DRAG_VERTICAL_SCROLL_MAX_STEP_PX - KANBAN_MOBILE_DRAG_VERTICAL_SCROLL_MIN_STEP_PX) * ratio),
			);
		};
		const resolveVerticalDragScroll = (clientX: number, clientY: number): {
			direction: -1 | 1;
			step: number;
			target: HTMLElement;
		} | null => {
			this.cellViewport?.refresh();
			const pointElement = asHTMLElement(getOwnerDocument(gridViewport).elementFromPoint(clientX, clientY), gridViewport);
			const scrollCell = pointElement?.closest<HTMLElement>('.operon-kanban-cell.is-scroll-limited') ?? null;
			if (scrollCell && gridViewport.contains(scrollCell)) {
				const cellRect = scrollCell.getBoundingClientRect();
				const cellEdgeSize = Math.max(24, Math.min(KANBAN_MOBILE_DRAG_VERTICAL_SCROLL_EDGE_PX, cellRect.height / 3));
				const cellDirection = resolveVerticalScrollDirection(cellRect, clientY, cellEdgeSize);
				if (cellDirection !== null && canScrollVertically(scrollCell, cellDirection)) {
					return {
						direction: cellDirection,
						step: resolveVerticalScrollStep(cellRect, clientY, cellDirection, cellEdgeSize),
						target: scrollCell,
					};
				}
			}

			const viewportRect = gridViewport.getBoundingClientRect();
			const viewportDirection = resolveVerticalScrollDirection(
				viewportRect,
				clientY,
				KANBAN_MOBILE_DRAG_VERTICAL_SCROLL_EDGE_PX,
			);
			if (viewportDirection === null || !canScrollVertically(gridViewport, viewportDirection)) return null;
			return {
				direction: viewportDirection,
				step: resolveVerticalScrollStep(
					viewportRect,
					clientY,
					viewportDirection,
					KANBAN_MOBILE_DRAG_VERTICAL_SCROLL_EDGE_PX,
				),
				target: gridViewport,
			};
		};
		const stopVerticalDragAutoScroll = (): void => {
			verticalDragScrollActive = false;
			if (verticalDragScrollFrame !== null) {
				ownerWindow.cancelAnimationFrame(verticalDragScrollFrame);
				verticalDragScrollFrame = null;
			}
		};
		const runVerticalDragAutoScroll = (): void => {
			verticalDragScrollFrame = null;
			if (!verticalDragScrollActive || (!this.draggedCardContext && !this.poolDragActive)) {
				stopVerticalDragAutoScroll();
				return;
			}
			const scroll = resolveVerticalDragScroll(verticalDragScrollClientX, verticalDragScrollClientY);
			if (scroll === null) {
				stopVerticalDragAutoScroll();
				return;
			}
			const maxScrollTop = Math.max(0, scroll.target.scrollHeight - scroll.target.clientHeight);
			const nextTop = Math.max(0, Math.min(maxScrollTop, scroll.target.scrollTop + (scroll.step * scroll.direction)));
			if (nextTop === scroll.target.scrollTop) {
				stopVerticalDragAutoScroll();
				return;
			}
			scroll.target.scrollTop = nextTop;
			if (scroll.target === gridViewport) scheduleApplyState();
			verticalDragScrollFrame = ownerWindow.requestAnimationFrame(runVerticalDragAutoScroll);
		};
		const maybeAutoScrollDragVertically = (clientX: number, clientY: number): void => {
			if (!this.draggedCardContext && !this.poolDragActive) {
				stopVerticalDragAutoScroll();
				return;
			}
			verticalDragScrollClientX = clientX;
			verticalDragScrollClientY = clientY;
			if (resolveVerticalDragScroll(verticalDragScrollClientX, verticalDragScrollClientY) === null) {
				stopVerticalDragAutoScroll();
				return;
			}
			verticalDragScrollActive = true;
			if (verticalDragScrollFrame === null) {
				verticalDragScrollFrame = ownerWindow.requestAnimationFrame(runVerticalDragAutoScroll);
			}
		};
		const handleMobileDragOver = (event: DragEvent): void => {
			if (!this.isKanbanMobileLayoutEligible(gridViewport)) return;
			maybeSnapDragToAdjacentStatus(event.clientX);
			maybeAutoScrollDragVertically(event.clientX, event.clientY);
		};
		let mobileGesture: KanbanMobileCardGestureState | null = null;
		let mobileDragFrame: number | null = null;
		let mobileClickSuppressionCleanup: (() => void) | null = null;
		let mobileTouchDragActiveBody: HTMLElement | null = null;
		let mobileCardHorizontalSettleTimer: ReturnType<Window['setTimeout']> | null = null;
		const mobileTouchSessionFence = new TouchDragSessionFence();

		const resolveGestureCard = (target: HTMLElement | null): HTMLElement | null => {
			if (!target || isKanbanCardInteractionTarget(target)) return null;
			const card = target.closest<HTMLElement>('.operon-kanban-card');
			if (!card || card.dataset.kanbanPreview === 'true' || !boardEl.contains(card)) return null;
			return card;
		};
		const suppressNextMobileCardClick = (gesture: KanbanMobileCardGestureState): void => {
			if (gesture.clickSuppressed) return;
			const sourceTaskId = gesture.cardEl.dataset.operonTaskId ?? '';
			if (!sourceTaskId) return;
			gesture.clickSuppressed = true;
			mobileClickSuppressionCleanup?.();
			let cleanupTimer: ReturnType<Window['setTimeout']> | null = null;
			const cleanup = (): void => {
				gesture.ownerWindow.removeEventListener('click', onClick, true);
				if (cleanupTimer !== null) {
					gesture.ownerWindow.clearTimeout(cleanupTimer);
					cleanupTimer = null;
				}
				if (mobileClickSuppressionCleanup === cleanup) {
					mobileClickSuppressionCleanup = null;
				}
			};
			const onClick = (clickEvent: MouseEvent): void => {
				const target = asHTMLElement(clickEvent.target, boardEl);
				if (!target || !boardEl.contains(target)) return;
				const clickedTaskId = target.closest<HTMLElement>('.operon-kanban-card')?.dataset.operonTaskId ?? null;
				if (!shouldSuppressKanbanGestureClick(sourceTaskId, clickedTaskId)) return;
				clickEvent.preventDefault();
				clickEvent.stopPropagation();
				clickEvent.stopImmediatePropagation();
				cleanup();
			};
			gesture.ownerWindow.addEventListener('click', onClick, true);
			cleanupTimer = gesture.ownerWindow.setTimeout(cleanup, KANBAN_MOBILE_CARD_CLICK_SUPPRESSION_MS);
			mobileClickSuppressionCleanup = cleanup;
		};
		const scrollElementBy = (element: HTMLElement, delta: number): number => {
			if (Math.abs(delta) < 0.01) return 0;
			const maxScroll = Math.max(0, element.scrollHeight - element.clientHeight);
			if (maxScroll <= 0) return delta;
			const start = element.scrollTop;
			const next = Math.max(0, Math.min(maxScroll, start + delta));
			element.scrollTop = next;
			return delta - (next - start);
		};
		const scrollViewportHorizontally = (delta: number): number => {
			if (Math.abs(delta) < 0.01) return 0;
			boardEl.addClass('is-mobile-card-scroll-active');
			const maxScroll = Math.max(0, gridViewport.scrollWidth - gridViewport.clientWidth);
			const start = gridViewport.scrollLeft;
			const next = Math.max(0, Math.min(maxScroll, gridViewport.scrollLeft + delta));
			gridViewport.scrollLeft = next;
			return next - start;
		};
		const maybeAutoScrollDesktopTouchDragHorizontally = (clientX: number): void => {
			const viewportRect = gridViewport.getBoundingClientRect();
			let direction = 0;
			if (clientX <= viewportRect.left + KANBAN_MOBILE_DRAG_EDGE_SNAP_ZONE_PX) direction = -1;
			else if (clientX >= viewportRect.right - KANBAN_MOBILE_DRAG_EDGE_SNAP_ZONE_PX) direction = 1;
			if (direction === 0) return;
			scrollViewportHorizontally(direction * KANBAN_MOBILE_DRAG_VERTICAL_SCROLL_MAX_STEP_PX);
			scheduleApplyState();
		};
  const poolScroll = (point: { x: number; y: number } | null): void => {
   if (!point) { stopVerticalDragAutoScroll(); boardEl.removeClass('is-mobile-card-scroll-active'); return; }
   const rect = gridViewport.getBoundingClientRect();
   if (point.x < rect.left || point.x > rect.right || point.y < rect.top || point.y > rect.bottom
    || !gridViewport.contains(getOwnerDocument(gridViewport).elementFromPoint(point.x, point.y))) { stopVerticalDragAutoScroll(); return; }
   if (this.isKanbanMobileLayoutEligible(gridViewport)) maybeSnapDragToAdjacentStatus(point.x);
   else maybeAutoScrollDesktopTouchDragHorizontally(point.x);
   maybeAutoScrollDragVertically(point.x, point.y);
  };
  this.poolDragScroll = poolScroll;
		const settleMobileCardHorizontalScroll = (gesture: KanbanMobileCardGestureState): void => {
			const settings = this.getSettings();
			if (
					gesture.horizontalScrollDistance < 1
					|| settings.kanbanMobileHorizontalStatusSnapEnabled !== true
					|| !this.isKanbanMobileLayoutEligible(gridViewport)
				) {
					clearMobileCardHorizontalSettle();
					return;
			}
			const targetLeft = resolveNearestSnapScrollLeft();
			if (targetLeft === null) {
				clearMobileCardHorizontalSettle();
				return;
			}
			if (mobileCardHorizontalSettleTimer !== null) {
				ownerWindow.clearTimeout(mobileCardHorizontalSettleTimer);
			}
			boardEl.addClass('is-mobile-card-scroll-active');
			gridViewport.scrollTo({ left: targetLeft, behavior: 'smooth' });
			scheduleApplyState();
			mobileCardHorizontalSettleTimer = ownerWindow.setTimeout(() => {
				mobileCardHorizontalSettleTimer = null;
				boardEl.removeClass('is-mobile-card-scroll-active');
				scheduleApplyState();
			}, KANBAN_MOBILE_CARD_SCROLL_SNAP_SETTLE_MS);
		};
		const applyMobileCardScroll = (gesture: KanbanMobileCardGestureState, event: PointerEvent): void => {
			const deltaX = gesture.previousClientX - event.clientX;
			const deltaY = gesture.previousClientY - event.clientY;
			if (gesture.scrollAxis === 'x') {
				const horizontalDelta = scrollViewportHorizontally(deltaX);
				gesture.horizontalScrollDistance += Math.abs(horizontalDelta);
			} else {
				let remainingY = deltaY;
				if (gesture.startCell?.classList.contains('is-scroll-limited') && gridViewport.contains(gesture.startCell)) {
					remainingY = scrollElementBy(gesture.startCell, remainingY);
				}
				if (Math.abs(remainingY) >= 0.01) {
					scrollElementBy(gridViewport, remainingY);
				}
			}
			gesture.previousClientX = event.clientX;
			gesture.previousClientY = event.clientY;
			gesture.latestClientX = event.clientX;
			gesture.latestClientY = event.clientY;
			this.hideCellQuickAdds(boardEl);
			scheduleApplyState();
		};
		const resolveMobileDropCell = (clientX: number, clientY: number): HTMLElement | null => {
			this.cellViewport?.refresh();
			const pointElement = asHTMLElement(getOwnerDocument(gridViewport).elementFromPoint(clientX, clientY), gridViewport);
			const cell = pointElement?.closest<HTMLElement>('.operon-kanban-cell') ?? null;
			return cell && boardEl.contains(cell) ? cell : null;
		};
		const clearMobileDropTarget = (gesture: KanbanMobileCardGestureState): void => {
			gesture.activeDropCell?.removeClass('is-drop-target');
			if (gesture.activeDropCell) {
				this.clearManualDropIndicator(gesture.activeDropCell);
			}
			gesture.activeDropCell = null;
		};
		const updateMobileDropTarget = (gesture: KanbanMobileCardGestureState): void => {
			const nextCell = resolveMobileDropCell(gesture.latestClientX, gesture.latestClientY);
			if (gesture.activeDropCell && gesture.activeDropCell !== nextCell) {
				gesture.activeDropCell.removeClass('is-drop-target');
				this.clearManualDropIndicator(gesture.activeDropCell);
				gesture.activeDropCell = null;
			}
			if (!nextCell) return;
			this.materializeKanbanCellIfPending(nextCell);
			this.hideCellQuickAdd(nextCell);
			nextCell.addClass('is-drop-target');
			this.updateManualDropIndicatorAt(nextCell, gesture.latestClientY, this.resolveCurrentPreset());
			gesture.activeDropCell = nextCell;
		};
		const updateMobileDragPreview = (gesture: KanbanMobileCardGestureState): void => {
			if (!gesture.previewEl) return;
			const left = Math.round(gesture.latestClientX - gesture.dragOffsetX);
			const top = Math.round(gesture.latestClientY - gesture.dragOffsetY);
			gesture.previewEl.style.transform = `translate3d(${left}px, ${top}px, 0)`;
		};
		const createMobileDragPreview = (gesture: KanbanMobileCardGestureState): void => {
			const rect = gesture.cardEl.getBoundingClientRect();
			const preview = gesture.cardEl.cloneNode(true) as HTMLElement;
			preview.removeAttribute('draggable');
			preview.setAttr('aria-hidden', 'true');
			preview.removeClass('is-dragging');
			preview.removeClass('is-mobile-touch-dragging');
			preview.addClass('operon-kanban-mobile-drag-preview');
			preview.style.width = `${Math.max(1, rect.width)}px`;
			preview.style.height = `${Math.max(1, rect.height)}px`;
			gesture.previewEl = preview;
			getOwnerBody(gridViewport).appendChild(preview);
			updateMobileDragPreview(gesture);
		};
		const setMobileTouchDragActiveClass = (): void => {
			const body = getOwnerBody(gridViewport);
			if (mobileTouchDragActiveBody && mobileTouchDragActiveBody !== body) {
				mobileTouchDragActiveBody.classList.remove('operon-kanban-touch-drag-active');
			}
			mobileTouchDragActiveBody = body;
			mobileTouchDragActiveBody.classList.add('operon-kanban-touch-drag-active');
		};
		const clearMobileTouchDragActiveClass = (): void => {
			mobileTouchDragActiveBody?.classList.remove('operon-kanban-touch-drag-active');
			mobileTouchDragActiveBody = null;
		};
		const stopMobileDragLoop = (): void => {
			if (mobileDragFrame !== null) {
				ownerWindow.cancelAnimationFrame(mobileDragFrame);
				mobileDragFrame = null;
			}
		};
		const runMobileDragLoop = (): void => {
			mobileDragFrame = null;
			const gesture = mobileGesture;
			if (!gesture || gesture.mode !== 'dragging') return;
			if (this.isKanbanMobileLayoutEligible(gridViewport)) {
				maybeSnapDragToAdjacentStatus(gesture.latestClientX);
			} else {
				maybeAutoScrollDesktopTouchDragHorizontally(gesture.latestClientX);
			}
			maybeAutoScrollDragVertically(gesture.latestClientX, gesture.latestClientY);
			updateMobileDropTarget(gesture);
			mobileDragFrame = ownerWindow.requestAnimationFrame(runMobileDragLoop);
		};
		const startMobileDragLoop = (): void => {
			if (mobileDragFrame !== null) return;
			mobileDragFrame = ownerWindow.requestAnimationFrame(runMobileDragLoop);
		};
		const clearMobileGestureTimer = (gesture: KanbanMobileCardGestureState): void => {
			if (gesture.timerId === null) return;
			gesture.ownerWindow.clearTimeout(gesture.timerId);
			gesture.timerId = null;
		};
		const onMobileWindowScroll = (): void => {
			if (mobileGesture?.mode === 'pending') cleanupMobileCardGesture(true);
		};
		const cleanupMobileCardGesture = (
			clearDraggedContext: boolean,
			keepHorizontalScrollSettle = false,
		): KanbanMobileCardGestureState | null => {
			const gesture = mobileGesture;
			if (!gesture) return null;
			clearMobileGestureTimer(gesture);
			gesture.ownerWindow.removeEventListener('pointermove', onMobileCardPointerMove, true);
			gesture.ownerWindow.removeEventListener('pointerup', onMobileCardPointerUp, true);
			gesture.ownerWindow.removeEventListener('pointercancel', onMobileCardPointerCancel, true);
			gesture.ownerWindow.removeEventListener('blur', onMobileWindowBlur, true);
			gesture.ownerWindow.removeEventListener('scroll', onMobileWindowScroll, true);
			getOwnerDocument(gridViewport).removeEventListener('visibilitychange', onMobileVisibilityChange, true);
			gesture.cardEl.removeEventListener('lostpointercapture', onMobileCardLostPointerCapture);
			stopMobileDragLoop();
			stopVerticalDragAutoScroll();
			clearMobileTouchDragActiveClass();
			clearMobileDropTarget(gesture);
			gesture.previewEl?.remove();
			gesture.previewEl = null;
			gesture.cardEl.draggable = gesture.wasDraggable;
			gesture.cardEl.removeClass('is-mobile-touch-dragging');
			gesture.cardEl.removeClass('is-dragging');
			mobileTouchSessionFence.cancel(gesture.leaseGeneration);
			try {
				gesture.cardEl.releasePointerCapture?.(gesture.pointerId);
			} catch {
				// Pointer capture is best-effort in mobile WebViews.
			}
			delete boardEl.dataset.kanbanMobileTouchPointerActive;
			if (!keepHorizontalScrollSettle) {
				clearMobileCardHorizontalSettle();
			}
			if (clearDraggedContext && gesture.mode === 'dragging') {
				this.draggedCardContext = null;
				this.clearManualDropIndicators(boardEl);
				this.endKanbanDragInteraction();
			}
			mobileGesture = null;
			return gesture;
		};
		const startMobileCardDrag = (gesture: KanbanMobileCardGestureState): void => {
   if (this.hasActiveKanbanDragInteraction()) { cleanupMobileCardGesture(true); return; }
			const taskId = gesture.cardEl.dataset.operonTaskId;
			const sourceLaneKey = gesture.cardEl.dataset.kanbanLaneKey;
			const boardSignature = boardEl.dataset.kanbanDropBoardSignature;
			if (!taskId || !sourceLaneKey || !boardSignature) {
				cleanupMobileCardGesture(true);
				return;
			}
			clearMobileGestureTimer(gesture);
			if (!mobileTouchSessionFence.isCurrent(gesture.leaseGeneration, gesture.pointerId)) return;
			gesture.mode = 'dragging';
			try {
				gesture.cardEl.setPointerCapture?.(gesture.pointerId);
			} catch {
				// Pointer capture is best-effort in touch WebViews.
			}
			this.beginKanbanDragInteraction();
			this.requestActiveTaskNotePopoverClose(false);
			gesture.previousClientX = gesture.latestClientX;
			gesture.previousClientY = gesture.latestClientY;
			suppressNextMobileCardClick(gesture);
			setMobileTouchDragActiveClass();
			this.hideCellQuickAdds(boardEl);
			this.draggedCardContext = {
				taskId,
				sourceStatusId: gesture.cardEl.dataset.kanbanStatusId ?? null,
				sourceStatusValue: gesture.cardEl.dataset.kanbanStatusValue ?? '',
				sourceLaneKey,
				boardSignature,
				cardEl: gesture.cardEl,
			};
			gesture.cardEl.addClass('is-dragging');
			gesture.cardEl.addClass('is-mobile-touch-dragging');
			createMobileDragPreview(gesture);
			updateMobileDropTarget(gesture);
			startMobileDragLoop();
		};
		const commitMobileCardDrag = (event: PointerEvent): void => {
			const gesture = mobileGesture;
			const dragged = this.draggedCardContext;
			if (!gesture || gesture.mode !== 'dragging' || !dragged) {
				cleanupMobileCardGesture(true);
				return;
			}
			gesture.latestClientX = event.clientX;
			gesture.latestClientY = event.clientY;
			const targetCell = resolveMobileDropCell(event.clientX, event.clientY);
			if (targetCell) {
				this.materializeKanbanCellIfPending(targetCell);
				this.hideCellQuickAdd(targetCell);
			}
			const targetStatusId = targetCell?.dataset.kanbanStatusId ?? null;
			const targetLaneKey = targetCell?.dataset.kanbanLaneKey ?? null;
			const preset = this.resolveCurrentPreset();
			const targetBeforeTaskId = targetCell && this.getColumnSorting(preset, targetStatusId).sortMode === 'manual'
				? this.resolveManualDropBeforeTaskIdAt(targetCell, event.clientY, preset)
				: null;
			cleanupMobileCardGesture(false);
			if (!targetCell || !targetStatusId || !targetLaneKey) {
				this.draggedCardContext = null;
				dragged.cardEl.removeClass('is-dragging');
				this.clearManualDropIndicators(boardEl);
				this.endKanbanDragInteraction();
				return;
			}
			const context: KanbanDropContext = {
				taskId: dragged.taskId,
				sourceStatusId: dragged.sourceStatusId,
				sourceStatusValue: dragged.sourceStatusValue,
				sourceLaneKey: dragged.sourceLaneKey,
				boardSignature: dragged.boardSignature,
				targetStatusId,
				targetLaneKey,
				swimlaneBy: preset.swimlaneBy,
				targetBeforeTaskId,
			};
			this.completeKanbanCardDrop(targetCell, dragged, context, targetBeforeTaskId, preset, true);
		};
		const onMobileCardPointerMove = (event: PointerEvent): void => {
			const gesture = mobileGesture;
			if (!gesture || !mobileTouchSessionFence.isCurrent(gesture.leaseGeneration, event.pointerId)) return;
			const intentDeltaX = Math.abs(event.clientX - gesture.initialClientX);
			const intentDeltaY = Math.abs(event.clientY - gesture.initialClientY);
			const intent = resolveTouchDragIntent(
				intentDeltaX,
				intentDeltaY,
				KANBAN_MOBILE_CARD_HORIZONTAL_SCROLL_INTENT_PX,
				KANBAN_MOBILE_CARD_SCROLL_INTENT_PX,
			);
			if (gesture.mode === 'pending' && intent !== 'pending') {
				clearMobileGestureTimer(gesture);
				gesture.scrollAxis = intent === 'scroll-x' ? 'x' : 'y';
				gesture.mode = 'scrolling';
			}
			if (gesture.mode === 'scrolling') {
				event.preventDefault();
				event.stopPropagation();
				applyMobileCardScroll(gesture, event);
				return;
			}
			gesture.latestClientX = event.clientX;
			gesture.latestClientY = event.clientY;
			if (gesture.mode === 'dragging') {
				event.preventDefault();
				event.stopPropagation();
				// Keep the preview glued to the finger; drop-target resolution
				// (elementFromPoint + indicator) is owned by the rAF drag loop.
				updateMobileDragPreview(gesture);
			}
		};
		const onMobileCardPointerUp = (event: PointerEvent): void => {
			const gesture = mobileGesture;
			if (!gesture || event.pointerId !== gesture.pointerId) return;
			if (gesture.mode === 'dragging') {
				event.preventDefault();
				event.stopPropagation();
				commitMobileCardDrag(event);
				return;
			}
			if (gesture.mode === 'scrolling') {
				event.preventDefault();
				event.stopPropagation();
				const completedGesture = cleanupMobileCardGesture(true, true);
				if (completedGesture) {
					settleMobileCardHorizontalScroll(completedGesture);
				}
				return;
			}
			cleanupMobileCardGesture(true);
		};
		const onMobileCardPointerCancel = (event: PointerEvent): void => {
			if (!mobileGesture || event.pointerId !== mobileGesture.pointerId) return;
			event.preventDefault();
			cleanupMobileCardGesture(true);
		};
		const onMobileWindowBlur = (): void => {
			cleanupMobileCardGesture(true);
		};
		const onMobileVisibilityChange = (): void => {
			if (getOwnerDocument(gridViewport).visibilityState !== 'visible') cleanupMobileCardGesture(true);
		};
		const onMobileCardLostPointerCapture = (): void => {
			cleanupMobileCardGesture(true);
		};
		const handleMobileCardPointerDown = (event: PointerEvent): void => {
   if (this.poolDragActive) { event.preventDefault(); return; }
			if (isTouchLikePointer(event) && mobileGesture && event.pointerId !== mobileGesture.pointerId) {
				cleanupMobileCardGesture(true);
				return;
			}
			if (!isPrimaryTouchLikePointer(event)) return;
			const target = asHTMLElement(event.target, boardEl);
			const card = resolveGestureCard(target);
			if (!card) return;
			const taskId = card.dataset.operonTaskId;
			if (!taskId || this.cardOperations.isTaskPending(taskId)) return;
			clearMobileCardHorizontalSettle();
			cleanupMobileCardGesture(true);
			boardEl.dataset.kanbanMobileTouchPointerActive = 'true';
			const rect = card.getBoundingClientRect();
			const gesture: KanbanMobileCardGestureState = {
				pointerId: event.pointerId,
				leaseGeneration: mobileTouchSessionFence.begin(event.pointerId),
				mode: 'pending',
				cardEl: card,
				startCell: card.closest<HTMLElement>('.operon-kanban-cell'),
				ownerWindow,
				timerId: null,
				initialClientX: event.clientX,
				initialClientY: event.clientY,
				previousClientX: event.clientX,
				previousClientY: event.clientY,
				latestClientX: event.clientX,
				latestClientY: event.clientY,
				dragOffsetX: event.clientX - rect.left,
				dragOffsetY: event.clientY - rect.top,
				previewEl: null,
				activeDropCell: null,
				clickSuppressed: false,
				wasDraggable: card.draggable,
				horizontalScrollDistance: 0,
				scrollAxis: null,
			};
			card.draggable = false;
			mobileGesture = gesture;
			gesture.timerId = ownerWindow.setTimeout(() => {
				if (
					mobileGesture !== gesture
					|| gesture.mode !== 'pending'
					|| !mobileTouchSessionFence.isCurrent(gesture.leaseGeneration, gesture.pointerId)
				) return;
				startMobileCardDrag(gesture);
			}, KANBAN_MOBILE_CARD_LONG_PRESS_MS);
			ownerWindow.addEventListener('pointermove', onMobileCardPointerMove, { capture: true, passive: false });
			ownerWindow.addEventListener('pointerup', onMobileCardPointerUp, true);
			ownerWindow.addEventListener('pointercancel', onMobileCardPointerCancel, true);
			ownerWindow.addEventListener('blur', onMobileWindowBlur, true);
			ownerWindow.addEventListener('scroll', onMobileWindowScroll, true);
			getOwnerDocument(gridViewport).addEventListener('visibilitychange', onMobileVisibilityChange, true);
			card.addEventListener('lostpointercapture', onMobileCardLostPointerCapture);
		};
		const scheduleApplyState = (): void => {
			if (applyFrame !== null) return;
			applyFrame = ownerWindow.requestAnimationFrame(applyState);
		};
		const handleEnvironmentChange = (): void => {
			scheduleApplyState();
		};

		gridViewport.addEventListener('scroll', scheduleApplyState, { passive: true });
		gridViewport.addEventListener('dragover', handleMobileDragOver);
		boardEl.addEventListener('pointerdown', handleMobileCardPointerDown);
		mediaQuery.addEventListener('change', handleEnvironmentChange);
		const resizeObserver = new ResizeObserver(handleEnvironmentChange);
		resizeObserver.observe(gridViewport);

		this.kanbanMobileLayoutCleanup = () => {
   if (this.poolDragScroll === poolScroll) this.poolDragScroll = null;
			cleanupMobileCardGesture(true);
			clearMobileCardHorizontalSettle();
			mobileClickSuppressionCleanup?.();
			mobileClickSuppressionCleanup = null;
			stopVerticalDragAutoScroll();
			gridViewport.removeEventListener('scroll', scheduleApplyState);
			gridViewport.removeEventListener('dragover', handleMobileDragOver);
			boardEl.removeEventListener('pointerdown', handleMobileCardPointerDown);
			mediaQuery.removeEventListener('change', handleEnvironmentChange);
			resizeObserver.disconnect();
			if (applyFrame !== null) {
				ownerWindow.cancelAnimationFrame(applyFrame);
				applyFrame = null;
			}
			dispatchAxisClear();
			root.classList.remove('is-mobile-layout', 'is-mobile-chrome-hidden', 'is-mobile-status-rail', 'is-mobile-status-snap', 'is-mobile-swimlane-overlay');
			boardEl.classList.remove('is-mobile-layout', 'is-mobile-chrome-hidden', 'is-mobile-status-rail', 'is-mobile-status-snap', 'is-mobile-swimlane-overlay', 'is-mobile-card-scroll-active');
			boardEl.style.removeProperty('--operon-kanban-mobile-lane-handle-width');
		};

		applyState();
	}

	private clearKanbanMobileLayout(): void {
		this.kanbanMobileLayoutCleanup?.();
		this.kanbanMobileLayoutCleanup = null;
	}

	private scheduleBoardLayoutRefreshFromCell(cell: HTMLElement): void {
		const boardEl = cell.closest<HTMLElement>('.operon-kanban-board');
		if (!boardEl || this.boardLayoutRefreshFrame !== null) return;
		this.boardLayoutRefreshWindow = getOwnerWindow(cell);
		this.boardLayoutRefreshFrame = this.boardLayoutRefreshWindow.requestAnimationFrame(() => {
			this.boardLayoutRefreshFrame = null;
			if (!boardEl.isConnected || !cell.isConnected) return;
			this.restoreCellScrollIfPending(cell);
			const gridViewport = boardEl.querySelector<HTMLElement>('.operon-kanban-grid-viewport');
			if (gridViewport) this.scheduleBoardViewportAnchorRestore(gridViewport);
		});
	}

	private clearKanbanLazyObservers(): void {
		this.cellViewport?.dispose();
		this.cellViewport = null;
		this.updateVirtualBoard = null;
		this.refreshVirtualLayout = null;
		for (const observer of this.kanbanLazyObservers) {
			observer.disconnect();
		}
		this.kanbanLazyObservers = [];
		this.cellLazySentinelObservers = new WeakMap<HTMLElement, IntersectionObserver>();
		this.pendingCellMaterializers.clear();
	}

	private renderEmptyState(container: HTMLElement, text: string): void {
		const empty = container.createDiv('operon-kanban-empty-state');
		empty.setText(text);
	}

	private resolveCollapsedStatusIds(board: KanbanBoardData, state: KanbanLeafState, searchActive: boolean): Set<string> {
		if (searchActive && board.snapshot.countsComplete) return new Set(board.columns.filter(column => column.count === 0).map(column => column.statusId));
		return new Set([...state.collapsedStatusIds, ...this.getAutoCollapse(board).columns]);
	}

	private resolveCollapsedLaneKeys(board: KanbanBoardData, state: KanbanLeafState, searchActive: boolean): Set<string> {
		if (searchActive && board.snapshot.countsComplete) return new Set(board.lanes.filter(lane => lane.count === 0).map(lane => lane.key));
		return new Set([...state.collapsedLaneKeys, ...this.getAutoCollapse(board).rows]);
	}

	private captureBoardScrollState(container: HTMLElement, preserveViewport = false): void {
		const board = asHTMLElement(container.querySelector('.operon-kanban-grid-viewport'), container);
		if (!board) return;
		this.captureCellScrollStates(board);
		const viewportAnchor = this.pendingViewportAnchor;
		if (
			viewportAnchor
			&& viewportAnchor.expiresAt >= Date.now()
			&& viewportAnchor.scope === this.buildDropScrollAnchorScope()
		) {
			this.lastBoardScrollState = { ...viewportAnchor.state };
			return;
		}
		this.lastBoardScrollState = {
			left: board.scrollLeft,
			top: board.scrollTop,
		};
		if (preserveViewport && !this.pendingViewportAnchor) {
			this.captureBoardViewportAnchor(board);
		}
	}

	private captureBoardViewportAnchor(board: HTMLElement): KanbanViewportAnchor {
		const viewportRect = board.getBoundingClientRect();
		const laneAnchors: KanbanViewportContentAnchor[] = [];
		const rows = board.querySelectorAll<HTMLElement>('.operon-kanban-row[data-kanban-lane-key]');
		for (const row of Array.from(rows)) {
			const rect = row.getBoundingClientRect();
			if (rect.bottom <= viewportRect.top || rect.top >= viewportRect.bottom) continue;
			const key = row.dataset.kanbanLaneKey;
			if (key === undefined) continue;
			laneAnchors.push({ key, viewportOffsetPx: rect.top - viewportRect.top });
			if (laneAnchors.length >= KANBAN_VIEWPORT_ANCHOR_MAX_ITEMS) break;
		}

		const columnAnchors: KanbanViewportContentAnchor[] = [];
		const headers = board.querySelectorAll<HTMLElement>('.operon-kanban-column-header[data-kanban-status-id]');
		for (const header of Array.from(headers)) {
			const rect = header.getBoundingClientRect();
			if (rect.right <= viewportRect.left || rect.left >= viewportRect.right) continue;
			const key = header.dataset.kanbanStatusId;
			if (!key) continue;
			columnAnchors.push({ key, viewportOffsetPx: rect.left - viewportRect.left });
			if (columnAnchors.length >= KANBAN_VIEWPORT_ANCHOR_MAX_ITEMS) break;
		}

		const now = Date.now();
		const anchor: KanbanViewportAnchor = {
			state: { left: board.scrollLeft, top: board.scrollTop },
			scope: this.buildDropScrollAnchorScope(),
			laneAnchors,
			columnAnchors,
			expiresAt: now + KANBAN_VIEWPORT_ANCHOR_TTL_MS,
			settleAfter: now + KANBAN_VIEWPORT_ANCHOR_MIN_SETTLE_MS,
			stablePasses: 0,
			lastAppliedState: null,
			drop: null,
		};
		this.pendingViewportAnchor = anchor;
		return anchor;
	}

	private restoreBoardScrollState(board: HTMLElement): void {
		const viewportAnchor = this.pendingViewportAnchor;
		const activeAnchor = viewportAnchor
			&& viewportAnchor.expiresAt >= Date.now()
			&& viewportAnchor.scope === this.buildDropScrollAnchorScope()
			? viewportAnchor
			: null;
		const { left, top } = activeAnchor?.state ?? this.lastBoardScrollState;
		if (!activeAnchor && left === 0 && top === 0) return;
		this.suppressTaskNoteScrollCloseForFrame(board);
		board.scrollLeft = left;
		board.scrollTop = top;
		this.markProgrammaticBoardScroll(board);
	}

	private restoreBoardViewportAnchor(board: HTMLElement): void {
		if (board.clientWidth <= 0 || board.clientHeight <= 0) return;
		const anchor = this.pendingViewportAnchor;
		if (!anchor) return;
		if (anchor.scope !== this.buildDropScrollAnchorScope()) {
			this.clearViewportAnchor();
			this.clearBoardBottomScrollCompensation();
			return;
		}
		if (anchor.expiresAt < Date.now()) {
			this.clearViewportAnchor();
			return;
		}
		const viewportRect = board.getBoundingClientRect();
		const laneContentTops = new Map<string, number>();
		for (const row of Array.from(board.querySelectorAll<HTMLElement>('.operon-kanban-row[data-kanban-lane-key]'))) {
			const key = row.dataset.kanbanLaneKey;
			if (key === undefined || laneContentTops.has(key)) continue;
			laneContentTops.set(key, row.getBoundingClientRect().top - viewportRect.top + board.scrollTop);
		}
		const columnContentLefts = new Map<string, number>();
		for (const header of Array.from(board.querySelectorAll<HTMLElement>('.operon-kanban-column-header[data-kanban-status-id]'))) {
			const key = header.dataset.kanbanStatusId;
			if (!key || columnContentLefts.has(key)) continue;
			columnContentLefts.set(key, header.getBoundingClientRect().left - viewportRect.left + board.scrollLeft);
		}

		if (this.cellViewport) {
			for (const [key, offset] of this.cellViewport.getRowOffsets()) laneContentTops.set(key, offset);
			for (const [key, offset] of this.cellViewport.getColumnOffsets()) columnContentLefts.set(key, offset);
		}
		const dropAllowsTargetAnchor = anchor.drop?.outcome !== 'failed'
			&& anchor.drop?.outcome !== 'cancelled';
		const desiredScrollTop = resolveKanbanDropLaneAnchorScroll({
			anchors: anchor.laneAnchors,
			targetLaneAnchor: anchor.drop?.targetLaneAnchor ?? null,
			contentOffsets: laneContentTops,
			fallbackScroll: anchor.state.top,
			allowTargetAnchor: dropAllowsTargetAnchor,
		});
		const compensation = anchor.clampToNaturalBounds
			? { scrollTop: Math.max(0, desiredScrollTop), bottomCompensationPx: 0 }
			: resolveKanbanViewportScrollCompensation({
			desiredScrollTop,
			naturalMaxScrollTop: Math.max(
				0,
				board.scrollHeight - board.clientHeight - this.getAppliedBoardBottomScrollCompensation(board),
			),
		});
		this.applyBoardBottomScrollCompensation(board, compensation.bottomCompensationPx);
		const targetState = {
			left: Math.min(
				Math.max(0, board.scrollWidth - board.clientWidth),
				resolveKanbanViewportAnchorScroll(anchor.columnAnchors, columnContentLefts, anchor.state.left),
			),
			top: Math.min(
				Math.max(0, board.scrollHeight - board.clientHeight),
				compensation.scrollTop,
			),
		};
		this.suppressTaskNoteScrollCloseForFrame(board);
		board.scrollLeft = targetState.left;
		board.scrollTop = targetState.top;
		this.markProgrammaticBoardScroll(board);
		this.cellViewport?.refresh();

		const lastApplied = anchor.lastAppliedState;
		const stable = lastApplied !== null
			&& Math.abs(lastApplied.left - targetState.left) <= 1
			&& Math.abs(lastApplied.top - targetState.top) <= 1;
		const hasPendingImages = Array.from(board.querySelectorAll<HTMLImageElement>('.operon-kanban-card-image > img'))
			.some(image => !image.complete);
		anchor.lastAppliedState = targetState;
		anchor.stablePasses = !hasPendingImages && stable ? anchor.stablePasses + 1 : 0;
		if (
			anchor.stablePasses >= KANBAN_VIEWPORT_ANCHOR_STABLE_PASSES
			&& Date.now() >= anchor.settleAfter
			&& anchor.drop?.outcome !== null
		) {
			this.clearViewportAnchor();
		}
	}

	private scheduleBoardViewportAnchorRestore(board: HTMLElement): void {
		if (!this.pendingViewportAnchor) return;
		const ownerWindow = getOwnerWindow(board);
		if (this.boardViewportRestoreFrame) {
			this.boardViewportRestoreFrame.win.cancelAnimationFrame(this.boardViewportRestoreFrame.id);
		}
		const id = ownerWindow.requestAnimationFrame(() => {
			if (this.boardViewportRestoreFrame?.id !== id) return;
			this.boardViewportRestoreFrame = null;
			if (board.isConnected) this.restoreBoardViewportAnchor(board);
		});
		this.boardViewportRestoreFrame = { win: ownerWindow, id };
	}

	private clearViewportAnchor(): void {
		this.pendingViewportAnchor = null;
		if (!this.boardViewportRestoreFrame) return;
		this.boardViewportRestoreFrame.win.cancelAnimationFrame(this.boardViewportRestoreFrame.id);
		this.boardViewportRestoreFrame = null;
	}

	private markProgrammaticBoardScroll(board: HTMLElement): void {
		const state = { left: board.scrollLeft, top: board.scrollTop };
		this.lastBoardScrollState = state;
		this.pendingProgrammaticBoardScroll = {
			state,
			expiresAt: Date.now() + KANBAN_PROGRAMMATIC_SCROLL_EVENT_WINDOW_MS,
		};
	}

	private restoreBoardBottomScrollCompensation(gridContent: HTMLElement): void {
		if (
			this.boardBottomScrollCompensationPx <= 0
			|| this.boardBottomScrollCompensationScope !== this.buildDropScrollAnchorScope()
		) {
			this.boardBottomScrollCompensationPx = 0;
			this.boardBottomScrollCompensationScope = null;
			gridContent.style.removeProperty('padding-bottom');
			return;
		}
		gridContent.style.paddingBottom = `${this.boardBottomScrollCompensationPx}px`;
	}

	private getAppliedBoardBottomScrollCompensation(board: HTMLElement): number {
		if (this.boardBottomScrollCompensationScope !== this.buildDropScrollAnchorScope()) return 0;
		const gridContent = board.querySelector<HTMLElement>(':scope > .operon-kanban-grid-content');
		if (!gridContent || this.boardBottomScrollCompensationPx <= 0) return 0;
		return this.boardBottomScrollCompensationPx;
	}

	private applyBoardBottomScrollCompensation(board: HTMLElement, compensationPx: number): void {
		const gridContent = board.querySelector<HTMLElement>(':scope > .operon-kanban-grid-content');
		if (!gridContent) return;
		this.cancelBoardBottomScrollCompensationRelease();
		const nextCompensationPx = Math.max(0, compensationPx);
		this.boardBottomScrollCompensationPx = nextCompensationPx;
		this.boardBottomScrollCompensationScope = nextCompensationPx > 0
			? this.buildDropScrollAnchorScope()
			: null;
		if (nextCompensationPx > 0) {
			gridContent.style.paddingBottom = `${nextCompensationPx}px`;
		} else {
			gridContent.style.removeProperty('padding-bottom');
		}
	}

	private clearBoardBottomScrollCompensation(): void {
		this.cancelBoardBottomScrollCompensationRelease();
		this.boardBottomScrollCompensationPx = 0;
		this.boardBottomScrollCompensationScope = null;
		this.contentEl.querySelector<HTMLElement>('.operon-kanban-grid-content')
			?.style.removeProperty('padding-bottom');
	}

	private releaseBoardBottomScrollCompensationIfNatural(board: HTMLElement): void {
		const appliedCompensationPx = this.getAppliedBoardBottomScrollCompensation(board);
		if (appliedCompensationPx <= 0) return;
		const naturalMaxScrollTop = Math.max(
			0,
			board.scrollHeight - board.clientHeight - appliedCompensationPx,
		);
		if (shouldReleaseKanbanViewportScrollCompensation({
			scrollTop: board.scrollTop,
			naturalMaxScrollTop,
			bottomCompensationPx: appliedCompensationPx,
		})) {
			this.applyBoardBottomScrollCompensation(board, 0);
		}
	}

	private scheduleBoardBottomScrollCompensationRelease(board: HTMLElement): void {
		const appliedCompensationPx = this.getAppliedBoardBottomScrollCompensation(board);
		if (appliedCompensationPx <= 0) {
			this.cancelBoardBottomScrollCompensationRelease();
			return;
		}
		const naturalMaxScrollTop = Math.max(
			0,
			board.scrollHeight - board.clientHeight - appliedCompensationPx,
		);
		if (!shouldReleaseKanbanViewportScrollCompensation({
			scrollTop: board.scrollTop,
			naturalMaxScrollTop,
			bottomCompensationPx: appliedCompensationPx,
		})) {
			this.cancelBoardBottomScrollCompensationRelease();
			return;
		}
		this.cancelBoardBottomScrollCompensationRelease();
		const ownerWindow = getOwnerWindow(board);
		const id = ownerWindow.requestAnimationFrame(() => {
			if (this.boardCompensationReleaseFrame?.id !== id) return;
			this.boardCompensationReleaseFrame = null;
			if (board.isConnected) this.releaseBoardBottomScrollCompensationIfNatural(board);
		});
		this.boardCompensationReleaseFrame = { win: ownerWindow, id };
	}

	private cancelBoardBottomScrollCompensationRelease(): void {
		if (!this.boardCompensationReleaseFrame) return;
		this.boardCompensationReleaseFrame.win.cancelAnimationFrame(this.boardCompensationReleaseFrame.id);
		this.boardCompensationReleaseFrame = null;
	}

	private resetBoardViewportRetention(): void {
		this.preserveViewportOnNextRender = false;
		this.pendingProgrammaticBoardScroll = null;
		this.clearViewportAnchor();
		this.clearBoardBottomScrollCompensation();
	}

	private captureCellScrollStates(board: HTMLElement): void {
		const scope = this.buildDropScrollAnchorScope();
		if (this.cellScrollRestoreScope !== scope) {
			this.pendingCellScrollRestores.clear();
			this.cellScrollRestoreScope = scope;
		}
		const now = Date.now();
		for (const [key, entry] of this.pendingCellScrollRestores) {
			if (entry.expiresAt < now) this.pendingCellScrollRestores.delete(key);
		}
		const cells = board.querySelectorAll<HTMLElement>('.operon-kanban-cell.is-scroll-limited');
		for (const cell of Array.from(cells)) {
			const statusId = cell.dataset.kanbanStatusId;
			const laneKey = cell.dataset.kanbanLaneKey;
			if (!statusId || laneKey === undefined) continue;
			const top = cell.scrollTop;
			if (top <= 0) continue;
			const key = buildKanbanCellKey(statusId, laneKey);
			// A still-pending clamped restore holds a deeper position than the
			// interim DOM (lazy batches had not caught up yet); keep the deeper
			// target so a mid-restore rebuild does not shallow it.
			const pending = this.pendingCellScrollRestores.get(key);
			const anchors = this.collectCellScrollAnchors(cell);
			this.pendingCellScrollRestores.set(key, {
				top: pending ? Math.max(pending.top, top) : top,
				anchors: anchors.length > 0 ? anchors : (pending?.anchors ?? []),
				expiresAt: now + KANBAN_CELL_SCROLL_RESTORE_TTL_MS,
			});
		}
	}

	private getPendingCellScrollTop(statusId: string, laneKey: string): number {
		const key = buildKanbanCellKey(statusId, laneKey);
		const entry = this.pendingCellScrollRestores.get(key);
		if (!entry) return 0;
		if (entry.expiresAt < Date.now()) {
			this.pendingCellScrollRestores.delete(key);
			return 0;
		}
		return entry.top;
	}

	private collectCellScrollAnchors(cell: HTMLElement): KanbanCellScrollAnchor[] {
		const cellRect = cell.getBoundingClientRect();
		const anchors: KanbanCellScrollAnchor[] = [];
		const cards = cell.querySelectorAll<HTMLElement>(':scope > .operon-kanban-card');
		for (const card of Array.from(cards)) {
			const cardRect = card.getBoundingClientRect();
			if (cardRect.bottom <= cellRect.top) continue;
			const viewportOffsetPx = cardRect.top - cellRect.top;
			if (viewportOffsetPx >= cellRect.height) break;
			const taskId = card.dataset.operonTaskId;
			if (!taskId) continue;
			anchors.push({ taskId, viewportOffsetPx });
			if (anchors.length >= KANBAN_CELL_SCROLL_ANCHOR_MAX_CARDS) break;
		}
		return anchors;
	}

	private resolveCellAnchorScrollTop(cell: HTMLElement, entry: { top: number; anchors: KanbanCellScrollAnchor[] }): number {
		if (entry.anchors.length === 0) return entry.top;
		const cellRect = cell.getBoundingClientRect();
		const cardContentTops = new Map<string, number>();
		for (const anchor of entry.anchors) {
			if (cardContentTops.has(anchor.taskId)) continue;
			const card = cell.querySelector<HTMLElement>(`:scope > .operon-kanban-card[data-operon-task-id="${CSS.escape(anchor.taskId)}"]`);
			if (!card) continue;
			cardContentTops.set(anchor.taskId, card.getBoundingClientRect().top - cellRect.top + cell.scrollTop);
		}
		return resolveKanbanCellAnchorScrollTop(entry.anchors, cardContentTops, entry.top);
	}

	private restoreCellScrollIfPending(cell: HTMLElement): void {
		const statusId = cell.dataset.kanbanStatusId;
		const laneKey = cell.dataset.kanbanLaneKey;
		if (!statusId || laneKey === undefined) return;
		const key = buildKanbanCellKey(statusId, laneKey);
		const entry = this.pendingCellScrollRestores.get(key);
		if (!entry) return;
		const targetTop = this.resolveCellAnchorScrollTop(cell, entry);
		this.suppressTaskNoteScrollCloseForFrame(cell);
		cell.scrollTop = targetTop;
		const outcome = resolveKanbanCellScrollRestore({
			targetTop,
			achievedTop: cell.scrollTop,
			now: Date.now(),
			expiresAt: entry.expiresAt,
			// A clamped restore pushes the lazy sentinel into the cell's
			// viewport, so the IntersectionObserver renders the next batch and
			// re-invokes this restore until the saved depth is reachable.
			canGrow: cell.querySelector(':scope > .operon-kanban-lazy-sentinel') !== null,
		});
		if (outcome !== 'retry') this.pendingCellScrollRestores.delete(key);
	}

	private beginDropScrollAnchor(
		root: HTMLElement,
		context: KanbanDropContext,
	): KanbanViewportAnchor | null {
		const board = root.closest<HTMLElement>('.operon-kanban-grid-viewport')
			?? asHTMLElement(this.contentEl.querySelector('.operon-kanban-grid-viewport'), this.contentEl);
		if (!board) return null;
		const viewportAnchor = this.captureBoardViewportAnchor(board);
		const viewportRect = board.getBoundingClientRect();
		const targetRow = root.closest<HTMLElement>('.operon-kanban-row[data-kanban-lane-key]');
		viewportAnchor.drop = {
			targetLaneAnchor: {
				key: context.targetLaneKey,
				viewportOffsetPx: (targetRow ?? root).getBoundingClientRect().top - viewportRect.top,
			},
			outcome: null,
		};
		viewportAnchor.expiresAt = Date.now() + KANBAN_OPTIMISTIC_MOVE_TTL_MS;
		this.lastBoardScrollState = { ...viewportAnchor.state };
		return viewportAnchor;
	}

	private settleDropViewportAnchor(
		anchor: KanbanViewportAnchor | null,
		outcome: 'succeeded' | 'failed' | 'cancelled',
	): void {
		if (!anchor?.drop || this.pendingViewportAnchor !== anchor) return;
		anchor.drop.outcome = outcome;
		anchor.stablePasses = 0;
		anchor.lastAppliedState = null;
		anchor.settleAfter = Date.now() + KANBAN_VIEWPORT_ANCHOR_MIN_SETTLE_MS;
		const board = this.contentEl.querySelector<HTMLElement>('.operon-kanban-grid-viewport');
		if (board) this.scheduleBoardViewportAnchorRestore(board);
	}

	private buildDropScrollAnchorScope(): string {
		const state = this.ensureState();
		return JSON.stringify({
			presetId: state.presetId,
			searchQuery: state.searchQuery,
			collapsedStatusIds: state.collapsedStatusIds,
			collapsedLaneKeys: state.collapsedLaneKeys,
			parentSearchSelection: this.parentSearchSelection,
			searchScope: this.searchScope,
		});
	}

	private bindBoardScrollStateTracking(gridViewport: HTMLElement): void {
		const cancelViewportRestore = (): void => {
			this.pendingProgrammaticBoardScroll = null;
			this.clearViewportAnchor();
			this.preserveViewportOnNextRender = false;
		};
		gridViewport.addEventListener('wheel', cancelViewportRestore, { passive: true });
		gridViewport.addEventListener('pointerdown', cancelViewportRestore, { passive: true });
		gridViewport.addEventListener('touchstart', cancelViewportRestore, { passive: true });
		gridViewport.addEventListener('keydown', cancelViewportRestore);
		gridViewport.addEventListener('scroll', () => {
			const expected = this.pendingProgrammaticBoardScroll;
			if (
				expected
				&& expected.expiresAt >= Date.now()
				&& matchesKanbanProgrammaticScrollState(
					{ left: gridViewport.scrollLeft, top: gridViewport.scrollTop },
					expected.state,
				)
			) return;
			this.pendingProgrammaticBoardScroll = null;
			if (this.pendingViewportAnchor) {
				this.clearViewportAnchor();
				this.preserveViewportOnNextRender = false;
			}
			this.lastBoardScrollState = {
				left: gridViewport.scrollLeft,
				top: gridViewport.scrollTop,
			};
			this.scheduleBoardBottomScrollCompensationRelease(gridViewport);
		});
	}

	private ensureState(): KanbanLeafState {
		if (this.state) return this.state;
		const nextState = this.normalizeState(null);
		this.state = nextState;
		return nextState;
	}

	private resolveCurrentPreset(): KanbanPreset {
		const settings = this.getSettings();
		const state = this.ensureState();
		const fallbackPreset = settings.kanbanPresets.find(entry => entry.id === settings.kanbanDefaultPresetId)
			?? settings.kanbanPresets[0];
		return settings.kanbanPresets.find(entry => entry.id === state.presetId)
			?? fallbackPreset;
	}

	private resolveKanbanDropBoardSignature(preset: KanbanPreset): string {
		const pipeline = preset.pipelineId
			? this.getSettings().pipelines.find(entry => entry.id === preset.pipelineId) ?? null
			: null;
		return buildKanbanDropBoardSignature(preset, pipeline, this.getSettings());
	}

	private invalidateDropUiGeneration(): void {
		this.virtualDropCells.clear();
		this.cardOperations.invalidateUi();
		this.draggedCardContext = null;
		for (const [taskId, move] of this.optimisticMoves) {
			if (move.operationId) this.optimisticMoves.delete(taskId);
		}
		this.clearOptimisticMoveExpiryTimer();
		this.scheduleOptimisticMoveExpiryRender();
	}

	private normalizeState(state: Partial<KanbanLeafState> | null | undefined): KanbanLeafState {
		const settings = this.getSettings();
		return normalizeKanbanAxisLeafState(state, settings, createKanbanPropertyAccess(settings, getNativePropertyIndex(this.app)));
	}

	private areLeafStatesEqual(left: KanbanLeafState | null, right: KanbanLeafState | null): boolean {
		return areKanbanLeafStatesEqual(left, right);
	}

	private async updateLeafState(nextState: KanbanLeafState): Promise<void> {
		const normalized = this.normalizeState(this.withCurrentPresetCollapseState(nextState));
		const changed = !this.areLeafStatesEqual(this.state, normalized);
		const presetChanged = this.state?.presetId !== normalized.presetId;
		if (presetChanged) { this.clearPools(); this.invalidateDropUiGeneration(); }
		if (!changed) return;
		this.resetBoardViewportRetention();
		this.state = normalized;
		if (presetChanged) {
			this.temporarilyExpandedAutoCollapsedStatusTokens.clear();
			this.temporarilyExpandedAutoCollapsedLaneTokens.clear();
			this.clearParentSearchState();
			this.syncLeafTitle();
		}
		this.render();
		this.scheduleLeafStatePersistence();
	}

	private scheduleRender(resetTemporaryExpandedFinishedColumns: boolean): void {
		if (resetTemporaryExpandedFinishedColumns) {
			this.temporarilyExpandedAutoCollapsedStatusTokens.clear();
			this.temporarilyExpandedAutoCollapsedLaneTokens.clear();
		}
		if (this.dragInteractionGate.deferRenderIfActive()) return;
		if (this.renderFrame !== null) return;
		this.renderFrame = window.requestAnimationFrame(() => {
			this.renderFrame = null;
			this.render();
		});
	}

	private collapseCache: { board: KanbanBoardData; key: string; value: ReturnType<typeof getKanbanAutoCollapse> } | null = null;
	private getAutoCollapse(board: KanbanBoardData): ReturnType<typeof getKanbanAutoCollapse> {
		const columns = this.getTemporarilyExpandedStatusIds(board.preset), rows = this.getTemporarilyExpandedLaneKeys(board.preset);
		const key = JSON.stringify([columns, rows]);
		if (this.collapseCache?.board === board && this.collapseCache.key === key) return this.collapseCache.value;
		const value = getKanbanAutoCollapse(board, columns, rows);
		this.collapseCache = { board, key, value };
		return value;
	}
	private isStatusAutoCollapsed(board: KanbanBoardData, column: KanbanColumn): boolean {
		return this.getAutoCollapse(board).columns.has(column.statusId);
	}
	private isLaneAutoCollapsed(board: KanbanBoardData, lane: KanbanLane): boolean {
		return this.getAutoCollapse(board).rows.has(lane.key);
	}

	private buildStatusCollapseToken(preset: KanbanPreset, statusId: string): string {
		return `${this.getStatusCollapseScopeKey(preset) ?? 'none'}::${statusId}`;
	}

	private buildLaneCollapseToken(preset: KanbanPreset, laneKey: string): string {
		return `${this.getLaneCollapseScopeKey(preset) ?? 'none'}::${laneKey}`;
	}

	private getTemporarilyExpandedStatusIds(preset: KanbanPreset): string[] {
		return this.getTemporarilyExpandedScopedIds(
			this.temporarilyExpandedAutoCollapsedStatusTokens,
			this.getStatusCollapseScopeKey(preset),
		);
	}

	private getTemporarilyExpandedLaneKeys(preset: KanbanPreset): string[] {
		return this.getTemporarilyExpandedScopedIds(
			this.temporarilyExpandedAutoCollapsedLaneTokens,
			this.getLaneCollapseScopeKey(preset),
		);
	}

	private getTemporarilyExpandedScopedIds(tokens: Set<string>, scopeKey: string | null): string[] {
		if (!scopeKey) return [];
		const prefix = `${scopeKey}::`;
		return Array.from(tokens)
			.filter(token => token.startsWith(prefix))
			.map(token => token.slice(prefix.length));
	}

	private getStatusCollapseScopeKey(preset: KanbanPreset | null): string | null {
		return preset ? kanbanAxisScope(preset, 'columns', this.getSettings(), createKanbanPropertyAccess(this.getSettings(), getNativePropertyIndex(this.app))) : null;
	}

	private getLaneCollapseScopeKey(preset: KanbanPreset | null): string | null {
		return preset ? kanbanAxisScope(preset, 'swimlanes', this.getSettings(), createKanbanPropertyAccess(this.getSettings(), getNativePropertyIndex(this.app))) : null;
	}

	private didPruneCollapseScopeState(
		rawState: Partial<KanbanLeafState> | null | undefined,
		normalized: KanbanLeafState,
	): boolean {
		return this.didPruneCollapseScopeMap(rawState?.collapsedStatusIdsByScope, normalized.collapsedStatusIdsByScope)
			|| this.didPruneCollapseScopeMap(rawState?.collapsedLaneKeysByScope, normalized.collapsedLaneKeysByScope);
	}

	private didPruneCollapseScopeMap(rawMap: unknown, normalizedMap: Record<string, string[]>): boolean {
		if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return false;
		for (const [scopeKey, value] of Object.entries(rawMap as Record<string, unknown>)) {
			if (!scopeKey.trim() || !Array.isArray(value)) continue;
			if (!(scopeKey in normalizedMap)) return true;
		}
		return false;
	}

	private withCurrentPresetCollapseState(
		nextState: Partial<KanbanLeafState>,
	): KanbanLeafState {
		const current = this.state ?? this.normalizeState(null);
		const merged: KanbanLeafState = {
			...current,
			...nextState,
			collapsedStatusIdsByPreset: {
				...current.collapsedStatusIdsByPreset,
				...(nextState.collapsedStatusIdsByPreset ?? {}),
			},
			collapsedLaneKeysByPreset: {
				...current.collapsedLaneKeysByPreset,
				...(nextState.collapsedLaneKeysByPreset ?? {}),
			},
			collapsedStatusIdsByScope: {
				...current.collapsedStatusIdsByScope,
				...(nextState.collapsedStatusIdsByScope ?? {}),
			},
			collapsedLaneKeysByScope: {
				...current.collapsedLaneKeysByScope,
				...(nextState.collapsedLaneKeysByScope ?? {}),
			},
		};
		const preset = this.getSettings().kanbanPresets.find(entry => entry.id === merged.presetId) ?? null;
		const statusScopeKey = this.getStatusCollapseScopeKey(preset);
		const laneScopeKey = this.getLaneCollapseScopeKey(preset);
		if (statusScopeKey) {
			merged.collapsedStatusIdsByScope[statusScopeKey] = Array.from(new Set(merged.collapsedStatusIds));
		}
		if (laneScopeKey) {
			merged.collapsedLaneKeysByScope[laneScopeKey] = Array.from(new Set(merged.collapsedLaneKeys));
		}
		return merged;
	}

	private buildStateForPresetSwitch(targetPresetId: string): KanbanLeafState {
		const persisted = this.withCurrentPresetCollapseState({});
		return this.normalizeState({
			...persisted,
			presetId: targetPresetId,
			collapsedStatusIds: [],
			collapsedLaneKeys: [],
		});
	}

	private getActiveSearchQuery(rawQuery: string, parentSearchUi: KanbanParentSearchUiState | null): string {
		if (parentSearchUi && !parentSearchUi.selectedParentId) return '';
		return resolveTaskSearchBoxTextQuery(rawQuery, KANBAN_SEARCH_MIN_QUERY_LENGTH);
	}

	private buildParentSearchUiState(
		rawQuery: string,
		pipeline: Pipeline | null,
		filterSet: FilterSet | null,
		settings: OperonSettings,
		scope: TaskSearchBoxScopeState,
	): KanbanParentSearchUiState | null {
		const mode = scope.projectMode;
		if (!mode) return null;
		const scopedTasks = this.getCurrentSearchScopeTasks(filterSet, pipeline, settings, scope);
		const trimmedQuery = rawQuery.trim();
		const queryMeetsThreshold = !trimmedQuery || trimmedQuery.length >= KANBAN_SEARCH_MIN_QUERY_LENGTH;
		const normalizedQuery = queryMeetsThreshold ? trimmedQuery.toLocaleLowerCase() : '';
		const candidates = queryMeetsThreshold
			? this.buildParentSearchCandidates(scopedTasks, normalizedQuery)
			: [];
		const selectedParentId = this.parentSearchSelection?.mode === mode
			&& scopedTasks.some(task => task.operonId === this.parentSearchSelection?.parentId)
			? this.parentSearchSelection.parentId
			: null;
		if (!selectedParentId) {
			this.parentSearchSelection = null;
		}
		this.parentSearchHighlightedIndex = Math.min(
			Math.max(this.parentSearchHighlightedIndex, 0),
			Math.max(0, candidates.length - 1),
		);
		return {
			mode,
			query: normalizedQuery,
			candidates,
			selectedParentId,
			dropdownVisible: !this.parentSearchDismissed && !selectedParentId,
		};
	}

	private getCurrentScopeTasks(filterSet: FilterSet | null, _pipeline: Pipeline | null, settings: OperonSettings): IndexedTask[] {
		const preset = this.resolveCurrentPreset();
		if (!preset) return [];
		const native = getNativePropertyIndex(this.app);
		const board = queryKanbanAxisBoard({ preset, settings, tasks: this.indexer.getAllTasks(),
			propertyAccess: createKanbanPropertyAccess(settings, native), revision: { tasks: this.indexer.getGeneration(), settings: 0 },
			filterSet, pinnedCache: this.getPinnedCache(), filterEvaluationOptions: { weekNumbering: localWeekNumbering(settings.weeklyNoteFormat), getRepeatSkipDates: this.callbacks.getRepeatSkipDates, filePropertyContext: this.getFilePropertyContext(settings), projectSerialScopes: settings.projectSerialScopes } });
		return 'state' in board ? [] : board.relevantTasks;
	}

	private getFilePropertyContext(settings: OperonSettings) {
		return getTableFilePropertyIndex(this.app).getSnapshot(
			this.indexer.getAllTasks(),
			this.indexer.getGeneration(),
			{ keyMappings: settings.keyMappings },
		);
	}

	private getCurrentSearchScopeTasks(
		filterSet: FilterSet | null,
		pipeline: Pipeline | null,
		settings: OperonSettings,
		scope: TaskSearchBoxScopeState,
	): IndexedTask[] {
		const recentModifiedCutoff = getTaskSearchBoxRecentModifiedCutoff(settings);
		return this.getCurrentScopeTasks(filterSet, pipeline, settings)
			.filter(task => matchesTaskSearchBoxScope(task, scope, { recentModifiedCutoff }));
	}

	private resolveKanbanSearchTaskIdFilter(
		scope: TaskSearchBoxScopeState,
		filterSet: FilterSet | null,
		pipeline: Pipeline | null,
		settings: OperonSettings,
		parentSearchUi: KanbanParentSearchUiState | null,
	): Set<string> | undefined {
		if (!this.hasKanbanSearchScopeFilters(scope) && !parentSearchUi?.selectedParentId) {
			return undefined;
		}
		const scopedTasks = this.getCurrentSearchScopeTasks(filterSet, pipeline, settings, scope);
		if (parentSearchUi?.selectedParentId) {
			return this.resolveParentSearchVisibleTaskIds(parentSearchUi.selectedParentId, parentSearchUi.mode, scopedTasks);
		}
		return new Set(scopedTasks.map(task => task.operonId));
	}

	private hasKanbanSearchScopeFilters(scope: TaskSearchBoxScopeState): boolean {
		return hasTaskSearchScopeFilters(scope);
	}

	private resetKanbanSearchScope(): void {
		this.searchScope = cloneTaskSearchBoxScopeState(KANBAN_SEARCH_BOX_DEFAULT_SCOPE);
		this.clearParentSearchState();
	}

	private buildParentSearchCandidates(
		scopedTasks: IndexedTask[],
		normalizedQuery: string,
	): KanbanParentSearchCandidate[] {
		return buildProjectSearchCandidates(scopedTasks, normalizedQuery, {
			getChildIds: parentId => this.indexer.secondary.getChildIds(parentId),
			getAllDescendantIds: parentId => this.indexer.secondary.getAllDescendantIds(parentId),
		}, { keyMappings: this.getSettings().keyMappings });
	}

	private resolveParentSearchVisibleTaskIds(
		selectedParentId: string,
		mode: KanbanParentSearchMode,
		scopedTasks: IndexedTask[],
	): Set<string> {
		return resolveProjectSearchVisibleTaskIds(
			selectedParentId,
			mode,
			scopedTasks,
			{
				getChildIds: parentId => this.indexer.secondary.getChildIds(parentId),
				getAllDescendantIds: parentId => this.indexer.secondary.getAllDescendantIds(parentId),
			},
		);
	}

	private selectParentSearchCandidate(mode: KanbanParentSearchMode, candidate: KanbanParentSearchCandidate): void {
		this.parentSearchSelection = {
			mode,
			parentId: candidate.task.operonId,
			parentName: candidate.task.description,
		};
		this.parentSearchDismissed = true;
		this.parentSearchHighlightedIndex = 0;
		this.state = this.normalizeState({
			...this.ensureState(),
			searchQuery: '',
		});
		this.markDirty();
		this.focusKanbanSearchInput();
	}

	private updateParentSearchHighlight(nextIndex: number): void {
		this.parentSearchHighlightedIndex = updateSearchParentHighlight({
			root: this.contentEl,
			itemSelector: '.operon-kanban-parent-search-item',
			currentIndex: this.parentSearchHighlightedIndex,
			nextIndex,
		});
	}

	private clearParentSearchState(): void {
		this.searchScope = {
			...this.searchScope,
			projectMode: null,
		};
		this.parentSearchSelection = null;
		this.parentSearchHighlightedIndex = 0;
		this.parentSearchDismissed = false;
	}

	private captureSearchFocusState(container: HTMLElement): void {
		const searchInput = container.querySelector<HTMLInputElement>('.operon-kanban-toolbar-search');
		if (!searchInput || getOwnerDocument(container).activeElement !== searchInput) {
			this.pendingSearchFocusState = null;
			return;
		}
		this.pendingSearchFocusState = {
			selectionStart: searchInput.selectionStart,
			selectionEnd: searchInput.selectionEnd,
		};
	}

	private restoreSearchFocus(root: HTMLElement): void {
		const focusState = this.pendingSearchFocusState;
		this.pendingSearchFocusState = null;
		if (!focusState) return;
		const searchInput = root.querySelector<HTMLInputElement>('.operon-kanban-toolbar-search');
		if (!searchInput) return;
		searchInput.focus({ preventScroll: true });
		if (focusState.selectionStart !== null || focusState.selectionEnd !== null) {
			searchInput.setSelectionRange(
				focusState.selectionStart ?? searchInput.value.length,
				focusState.selectionEnd ?? focusState.selectionStart ?? searchInput.value.length,
			);
		}
	}

	private focusKanbanSearchInput(): void {
		window.requestAnimationFrame(() => {
			const searchInput = this.contentEl.querySelector<HTMLInputElement>('.operon-kanban-toolbar-search');
			searchInput?.focus({ preventScroll: true });
		});
	}

	private scheduleLeafStatePersistence(): void {
		this.clearPersistStateTimer();
		this.persistStateTimer = window.setTimeout(() => {
			this.persistStateTimer = null;
			void this.app.workspace.requestSaveLayout();
		}, 80);
	}

	private clearPersistStateTimer(): void {
		if (!this.persistStateTimer) return;
		window.clearTimeout(this.persistStateTimer);
		this.persistStateTimer = null;
	}

	private clearRender(): void {
		if (this.renderFrame === null) return;
		window.cancelAnimationFrame(this.renderFrame);
		this.renderFrame = null;
	}

	private applyKanbanPresetTheme(root: HTMLElement, preset: KanbanPreset): void {
		root.removeClass('is-background-themed');
		root.removeClass('is-background-tinted');
		root.removeClass('is-background-custom');
		root.removeClass('is-appearance-light');
		root.removeClass('is-appearance-dark');
		root.style.removeProperty('color-scheme');
		root.style.removeProperty('--operon-kanban-background-color');
		root.style.removeProperty('--operon-kanban-background-strong');
		root.style.removeProperty('--operon-kanban-background-soft');
		root.style.removeProperty('--background-primary');
		root.style.removeProperty('--background-secondary');
		root.style.removeProperty('--background-modifier-border');
		root.style.removeProperty('--background-modifier-hover');
		root.style.removeProperty('--text-normal');
		root.style.removeProperty('--text-muted');
		root.style.removeProperty('--interactive-normal');

		const obsidianDark = getOwnerBody(root).classList.contains('theme-dark');
		const activeAppearanceMode = obsidianDark ? preset.appearanceModeDark : preset.appearanceModeLight;
		if (activeAppearanceMode !== 'theme') {
			const light = isLightScheme(activeAppearanceMode);
			root.addClass(light ? 'is-appearance-light' : 'is-appearance-dark');
			root.style.setProperty('color-scheme', light ? 'light' : 'dark');
			const palette = getSchemePalette(activeAppearanceMode);
			root.style.setProperty('--background-primary', palette.backgroundPrimary);
			root.style.setProperty('--background-secondary', palette.backgroundSecondary);
			root.style.setProperty('--background-modifier-border', palette.borderColor);
			root.style.setProperty('--background-modifier-hover', palette.hoverColor);
			root.style.setProperty('--text-normal', palette.textNormal);
			root.style.setProperty('--text-muted', palette.textMuted);
			root.style.setProperty('--interactive-normal', palette.interactiveNormal);
		}

	}

}

function usesPinnedSorting(policy: Pick<KanbanPreset, 'sortMode' | 'sortRules'>): boolean {
	return policy.sortMode !== 'manual' && policy.sortRules.some(rule => rule.field === '@pinned');
}
