import { openTaskFileLinkWithModifier } from './lightbox-opening';
import { bindDescendantFocusVisible } from './descendant-focus-visible';
import { taskDescriptionOpening } from './task-text-link-opening';
import { getTaskDisplayTitle } from '../core/task-display-title';
import { isTaskInfoChipKey } from '../core/task-info-chips';
import { bindTaskInfoSourceAction, createTaskSourceActionButton } from './task-info-chip-action';
import { getTimeScopeSignature, replaceTaskTimeScope } from '../core/time-scope-values';
import { bindDesktopChipOpening } from './links-chip-action';
import { identifyInlineTaskPart, registerInlineTaskDomRefresh, rememberInlineTaskDom, reconcileInlineTaskDom } from './inline-retained-dom';
import { bindAssigneeChipImage } from './assignee-chip-image';
import { getTaskIconActionLabel } from '../core/task-icon-action';
import { App, Platform, setIcon } from 'obsidian';
import { IndexedTask } from '../types/fields';
import { showDatePicker, type ManualDatePickerOptions } from './field-pickers/date-picker';
import { showPriorityPicker } from './field-pickers/priority-picker';
import { showEstimatePicker } from './field-pickers/estimate-picker';
import { InlineTaskCompactChipItem, OperonSettings, resolveTaskDisplayIcon } from '../types/settings';
import { findStatusDef, Pipeline, resolveWorkflowStatus } from '../types/pipeline';
import {
	buildWorkflowStatusIdentityIndex,
	type WorkflowStatusIdentityIndex,
} from '../core/workflow-status-identity';
import { PriorityDefinition } from '../types/priority';
import {
	buildInlineTaskCompactChipEntries,
	type CompactTaskRenderContext,
	createInlineTaskCompactChipElement,
	InlineTaskCompactChipEntry,
	isCompactTaskMediaChipKey,
	resolveCompactBlockedByIconColor,
	shouldResolveLocationCompactChips,
} from './compact-task-layout';
import { bindOperonHoverTooltip, createCompactTaskMarkdownTooltipContent, createOperonHoverIndicator } from './operon-hover-tooltip';
import { setAccessibleLabelWithoutTooltip } from './accessibility-label';
import { bindTaskContextualHoverMenu } from './contextual-hover-menu';
import type { ContextualMenuActionHandler } from '../core/contextual-menu-engine';
import { getConfiguredKeyMappingIcon } from '../core/key-mapping-icons';
import { getLocationPlaceIndex } from '../core/location-source-resolver';
import { bindCompactChipLinkPreview, bindTaskMediaChipPreview } from './compact-chip-link-preview';
import { bindExternalLinkContextMenu, openExternalUrl } from './external-link-actions';
import { showLocationMapPreview } from './location-map-preview';
import type { ProjectSerialDisplay } from '../core/project-serials';
import {
	bindAdaptiveIconOnlyExpansion,
	bindIconOnlyChipPreview,
	closeIconOnlyChipPreview,
	isIconOnlyChipExpansionSuppressed,
	openIconOnlyChipPreview,
	shouldOpenIconOnlyChipPreview,
} from './icon-only-chip-preview';
import { t } from '../core/i18n';
import { createOwnerElement, getOwnerWindow } from '../core/dom-compat';
import { resolveSubtaskChipKinds, resolveSubtaskActionIconForKind, resolveSubtaskActionLabelKeyForKind } from '../core/subtask-action';
import { resolveTaskDateToneColor } from '../core/task-date-tone';
import { resolveTaskStatusIconColor } from '../core/task-color-source';
import type { InlineRepeatCompletionMode } from '../storage/repeat-series-store';
import type { DescendantTaskSummary } from '../indexer/indexer';
import { enhanceReadingTaskFileWikilinks } from './reading-task-wikilink-overlay';
import {
	isCompactTaskMarkdownLinkEventTarget,
	renderCompactTaskMarkdown,
} from './compact-task-markdown-renderer';
import { openTaskFieldPicker } from './task-field-picker-dispatch';
import { getCustomFieldMapping, isProjectedCustomFieldType } from './custom-field-surfaces';
import { createTaskNoteActionButton, showTaskNotePopover } from './task-note-action';

export interface ReadingTaskRowCallbacks {
	app: App;
	getPipelines: () => Pipeline[];
	getPriorities: () => PriorityDefinition[];
	getSettings: () => OperonSettings;
	getAllTasks: () => IndexedTask[];
	getFileTaskByPath?: (filePath: string) => IndexedTask | undefined;
	getDescendantTaskSummary?: (operonId: string) => DescendantTaskSummary;
	openEditor: (operonId: string) => void;
	cycleStatus: (operonId: string) => void | Promise<void>;
	navigateToTask: (task: IndexedTask) => void;
	activateDescription?: (task: IndexedTask, event: MouseEvent | KeyboardEvent, anchor: HTMLElement) => void;
	updateField: (operonId: string, key: string, value: string) => void | boolean | Promise<void | boolean>;
	onContextualAction?: ContextualMenuActionHandler;
	isTaskPinned?: (taskId: string) => boolean;
	isTaskTracking?: (taskId: string) => boolean;
	toggleTimer?: (taskId: string) => void | Promise<void>;
	requestSubtask?: (operonId: string, requestedKind?: 'inline') => void | Promise<void>;
	updateFields?: (operonId: string, payload: Record<string, string>) => void | boolean | Promise<void | boolean>;
	updateSubtasks?: (operonId: string, subtaskIds: string[]) => void;
	updateDependencyField?: (operonId: string, field: 'blocking' | 'blockedBy', value: string) => void;
	getRepeatSeriesInlineCompletionMode?: (repeatSeriesId: string) => InlineRepeatCompletionMode;
	updateRepeatSeriesInlineCompletionMode?: (operonId: string, mode: InlineRepeatCompletionMode) => void | Promise<void>;
	getRepeatSkipDates?: (repeatSeriesId: string) => string[];
	getProjectSerialDisplay?: (operonId: string, task?: IndexedTask) => ProjectSerialDisplay | null;
}

const READING_DIRECT_CHIP_DAY_PICKER_DATE_KEYS = new Set<string>([
	'dateStarted',
	'dateScheduled',
	'dateDue',
	'dateCompleted',
	'dateCancelled',
]);

function getReadingDirectChipManualDatePickerOptions(key: string, settings: OperonSettings): ManualDatePickerOptions | undefined {
	if (!READING_DIRECT_CHIP_DAY_PICKER_DATE_KEYS.has(key)) return undefined;
	return {
		weekStart: settings.calendarWeekStart,
		showWeekNumbers: settings.calendarSidebarShowWeekNumbers,
		weeklyNoteFormat: settings.weeklyNoteFormat,
	};
}

function getMobileStableLocationPreviewAnchor(anchor: HTMLElement): HTMLElement | DOMRect {
	const ownerWindow = getOwnerWindow(anchor);
	const isMobileLike = typeof ownerWindow.matchMedia === 'function'
		? ownerWindow.matchMedia('(max-width: 720px), (hover: none), (pointer: coarse)').matches
		: ownerWindow.innerWidth <= 720;
	if (!isMobileLike) return anchor;

	const rect = anchor.getBoundingClientRect();
	const DOMRectCtor = (ownerWindow as Window & { DOMRect?: typeof DOMRect }).DOMRect ?? DOMRect;
	return new DOMRectCtor(rect.left, rect.top, Math.max(rect.width, 1), Math.max(rect.height, 1));
}

/** Preserve display providers while denying every task action, including detached menus. */
export function guardReadingTaskRowActions(
	callbacks: ReadingTaskRowCallbacks,
	onBlockedAction: () => void,
): ReadingTaskRowCallbacks {
	const rejectUpdate = () => { onBlockedAction(); return false; };
	return {
		...callbacks,
		openEditor: onBlockedAction,
		cycleStatus: onBlockedAction,
		navigateToTask: onBlockedAction,
		activateDescription: callbacks.activateDescription ? onBlockedAction : undefined,
		updateField: rejectUpdate,
		onContextualAction: callbacks.onContextualAction ? onBlockedAction : undefined,
		toggleTimer: callbacks.toggleTimer ? onBlockedAction : undefined,
		requestSubtask: callbacks.requestSubtask ? onBlockedAction : undefined,
		updateFields: callbacks.updateFields ? rejectUpdate : undefined,
		updateSubtasks: callbacks.updateSubtasks ? onBlockedAction : undefined,
		updateDependencyField: callbacks.updateDependencyField ? onBlockedAction : undefined,
		updateRepeatSeriesInlineCompletionMode: callbacks.updateRepeatSeriesInlineCompletionMode ? onBlockedAction : undefined,
	};
}

export interface ReadingTaskRowOptions {
	/** Opt-in refresh inputs for retained inline rows; shared once per section. */
	refreshSignature?: string;
	preparedEntries?: InlineTaskCompactChipEntry[];
	renderContext?: CompactTaskRenderContext;
 retainDom?: boolean;
	owner?: Node | null;
	workflowStatusIdentityIndex?: WorkflowStatusIdentityIndex;
	chipItems?: InlineTaskCompactChipItem[];
	readOnly?: boolean;
	/** Display task content without navigation, popovers or editing (pending approval). */
	staticPreview?: boolean;
	/** Show normal controls, but route attempts to explicit identity repair. */
	onBlockedAction?: () => void;
	showPlayAction?: boolean;
	showPinAction?: boolean;
	showNoteAction?: boolean;
	showSourceAction?: boolean;
	showSubtaskAction?: boolean;
	showEditAction?: boolean;
	rowClassName?: string;
	beforeTailContent?: (tail: HTMLElement, context: {
		task: IndexedTask;
		taskColor: string | null;
		isTerminal: boolean;
	}) => void;
	beforeEditAction?: (actions: HTMLElement, context: {
		task: IndexedTask;
		taskColor: string | null;
		isTerminal: boolean;
	}) => void;
}

const retainedInlineRows = new WeakMap<HTMLElement, { task: IndexedTask; callbacks: ReadingTaskRowCallbacks; readOnly: boolean; blocked: boolean; signature?: string; refreshSignature?: string }>();

/** Opt-in for Reading inline tasks only; other row consumers keep their existing renderer. */
export function updateReadingInlineTaskRow(
 previous: HTMLElement | null,
 source: IndexedTask,
 callbacks: ReadingTaskRowCallbacks,
 renderedDescription: HTMLElement | (() => HTMLElement),
 options: ReadingTaskRowOptions,
): HTMLElement {
 const state = previous ? retainedInlineRows.get(previous) : undefined;
 const canRetain = state && state.task.operonId === source.operonId && state.task.primary.filePath === source.primary.filePath
  && state.readOnly === !!options.readOnly && !options.onBlockedAction && !state.blocked;
 const model = canRetain ? state.task : { ...source, fieldValues: { ...source.fieldValues } };
 const currentCallbacks = canRetain ? state.callbacks : { ...callbacks };
 if (canRetain) {
  const values = model.fieldValues;
  replaceTaskTimeScope(values, source.fieldValues);
  for (const key of Object.keys(values)) delete values[key];
  Object.assign(values, source.fieldValues);
  Object.assign(model, source, { fieldValues: values });
  for (const key of Object.keys(currentCallbacks)) Reflect.deleteProperty(currentCallbacks, key);
  Object.assign(currentCallbacks, callbacks);
 }
 const preparedEntries = options.refreshSignature === undefined ? undefined : prepareReadingTaskChips(model, currentCallbacks, options);
 const signature = options.refreshSignature === undefined ? undefined : JSON.stringify([
  model, getTimeScopeSignature(model), preparedEntries,
  currentCallbacks.isTaskPinned?.(model.operonId), currentCallbacks.isTaskTracking?.(model.operonId),
  currentCallbacks.getProjectSerialDisplay?.(model.operonId, model),
  options.readOnly, options.rowClassName,
  options.showPlayAction, options.showPinAction, options.showNoteAction, options.showSourceAction, options.showSubtaskAction, options.showEditAction,
 ]);
 if (canRetain && previous && signature !== undefined && state.signature === signature && state.refreshSignature === options.refreshSignature
  && !options.beforeTailContent && !options.beforeEditAction) return previous;
 const description = typeof renderedDescription === 'function' ? renderedDescription() : renderedDescription;
 const next = buildReadingTaskRowElement(model, currentCallbacks, description, { ...options, preparedEntries, owner: previous ?? options.owner });
 rememberInlineTaskDom(next);
 if (canRetain && previous) {
  reconcileInlineTaskDom(previous, next);
  state.signature = signature;
  state.refreshSignature = options.refreshSignature;
  return previous;
 }
 retainedInlineRows.set(next, { task: model, callbacks: currentCallbacks, readOnly: !!options.readOnly, blocked: !!options.onBlockedAction, signature, refreshSignature: options.refreshSignature });
 return next;
}

function prepareReadingTaskChips(
	task: IndexedTask,
	callbacks: ReadingTaskRowCallbacks,
	options?: ReadingTaskRowOptions,
	workflowStatusIdentityIndex = options?.workflowStatusIdentityIndex ?? buildWorkflowStatusIdentityIndex(callbacks.getPipelines()),
): InlineTaskCompactChipEntry[] {
	const settings = callbacks.getSettings();
	const locationResolver = shouldResolveLocationCompactChips(settings, options?.chipItems)
		? getLocationPlaceIndex(callbacks.app, settings).resolve
		: undefined;
	return buildInlineTaskCompactChipEntries(
		task.fieldValues,
		task.tags,
		settings,
		options?.renderContext?.tasks ?? callbacks.getAllTasks(),
		options?.chipItems,
		locationResolver,
		{
			app: callbacks.app,
			task, projectSerialDisplay: callbacks.getProjectSerialDisplay?.(task.operonId, task),
			repeatSkipDateResolver: callbacks.getRepeatSkipDates,
			workflowStatusIdentityIndex,
			taskLookup: options?.renderContext?.taskLookup,
		},
	);
}

const retainedFilterRows = new WeakMap<HTMLElement, { task: IndexedTask; callbacks: ReadingTaskRowCallbacks; adopt: (task: IndexedTask, callbacks: ReadingTaskRowCallbacks) => void }>();

export function buildReadingTaskRowElement(
	task: IndexedTask,
	callbacks: ReadingTaskRowCallbacks,
	renderedDescription?: HTMLElement,
	options?: ReadingTaskRowOptions,
): HTMLElement {
	const owner = renderedDescription ?? options?.owner ?? null;
	const row = el('div', 'operon-reading-task-row operon-task-chip-surface', owner);
	if (!options?.staticPreview && Platform.isDesktopApp) bindDescendantFocusVisible(row);
	if (options?.rowClassName) row.classList.add(options.rowClassName);
 if (options?.retainDom) {
  const state = { task, callbacks, adopt: (nextTask: IndexedTask, nextCallbacks: ReadingTaskRowCallbacks) => { task = nextTask; callbacks = nextCallbacks; state.task = task; state.callbacks = callbacks; } };
  retainedFilterRows.set(row, state);
  registerInlineTaskDomRefresh(row, fresh => {
   const next = retainedFilterRows.get(fresh);
   if (!next) return;
   next.adopt(task, callbacks);
  });
 }

	const onBlockedAction = options?.onBlockedAction;
	if (onBlockedAction) {
		callbacks = guardReadingTaskRowActions(callbacks, onBlockedAction);
		const block = (event: Event) => {
			event.preventDefault();
			event.stopImmediatePropagation();
			onBlockedAction();
		};
		for (const eventName of ['click', 'auxclick', 'contextmenu', 'dragstart']) {
			row.addEventListener(eventName, block, true);
		}
		row.addEventListener('keydown', event => {
			if (event.key === 'Enter' || event.key === ' ') block(event);
		}, true);
	}
	const staticPreview = options?.staticPreview === true;
	const readOnly = staticPreview || (options?.readOnly === true && !onBlockedAction);
	if (readOnly) row.classList.add('is-read-only');
	const head = el('div', 'operon-reading-task-head', row);
	const tail = el('div', 'operon-reading-task-tail', row);

	const taskColor = normalizeTaskColor(task.fieldValues['taskColor']);
	if (taskColor) row.style.setProperty('--operon-live-hover-border', taskColor);
	if (taskColor) row.style.setProperty('--operon-task-chip-hover-accent', taskColor);
	const pipelines = callbacks.getPipelines();
	const workflowStatusIdentityIndex = options?.workflowStatusIdentityIndex
		?? buildWorkflowStatusIdentityIndex(pipelines);
	const statusColor = lookupStatusColor(task.fieldValues['status'], pipelines, workflowStatusIdentityIndex);
	const terminalVisualState = resolveTerminalVisualState(task, pipelines, workflowStatusIdentityIndex);
	const isTerminal = terminalVisualState !== null;
	if (terminalVisualState === 'done') {
		row.classList.add('operon-filter-row-done');
	} else if (terminalVisualState === 'cancelled') {
		row.classList.add('operon-filter-row-cancelled');
	}

	const iconButton = readOnly
		? el('span', 'operon-live-preview-status-icon operon-reading-task-icon', row)
		: el('button', 'operon-live-preview-status-icon operon-reading-task-icon', row);
	if (!readOnly) (iconButton as HTMLButtonElement).type = 'button';
	else iconButton.setAttribute('aria-hidden', 'true');
	const iconColor = resolveTaskStatusIconColor(
		task.fieldValues,
		callbacks.getSettings(),
		workflowStatusIdentityIndex,
	);
	if (iconColor) iconButton.style.setProperty('--operon-live-icon-color', iconColor);
	else iconButton.style.removeProperty('--operon-live-icon-color');
	renderTaskIcon(iconButton, task, callbacks, workflowStatusIdentityIndex);
	if (!readOnly) setAccessibleLabelWithoutTooltip(iconButton, getTaskIconActionLabel(callbacks.getSettings(), task.checkbox));
	if (!readOnly) {
		iconButton.addEventListener('click', (event) => {
			event.preventDefault();
			event.stopPropagation();
			runReadingRowStatusCycle(callbacks, task.operonId);
		});
	}
	if (!readOnly && callbacks.onContextualAction) {
		bindTaskContextualHoverMenu(iconButton, {
			surface: 'readingRow',
			taskId: task.operonId,
			getTask: () => task,
			getSettings: callbacks.getSettings,
			onAction: callbacks.onContextualAction,
			isPinned: callbacks.isTaskPinned ? () => callbacks.isTaskPinned?.(task.operonId) === true : undefined,
			isTracking: () => callbacks.isTaskTracking?.(task.operonId) === true,
			hasSubtasks: callbacks.getDescendantTaskSummary
				? () => callbacks.getDescendantTaskSummary?.(task.operonId).hasDescendants === true
				: undefined,
		});
	}
	identifyInlineTaskPart(iconButton, 'status-icon', iconButton.outerHTML.replace(/operon-accessible-label-\d+/g, 'operon-accessible-label'));
	head.appendChild(iconButton);

	const description = el('div', 'operon-reading-task-description operon-task-description', row);
	if (renderedDescription) {
		description.appendChild(renderedDescription);
	} else {
		renderTaskDescription(description, task, callbacks, staticPreview);
	}
	if (terminalVisualState === 'done') {
		description.classList.add('operon-task-done');
	} else if (terminalVisualState === 'cancelled') {
		description.classList.add('operon-task-cancelled');
	}
	if (!staticPreview) {
		description.setAttribute('role', 'button');
		description.setAttribute('tabindex', '0');
		description.addEventListener('click', (event) => {
			if (isCompactTaskMarkdownLinkEventTarget(event.target, description)) return;
			event.preventDefault();
			if (Platform.isDesktopApp && callbacks.activateDescription) {
				if (event.button !== 0 || event.detail > 1) return;
				event.stopPropagation();
				callbacks.activateDescription(task, event, description);
			} else callbacks.navigateToTask(task);
		});
		description.addEventListener('keydown', (event) => {
			if (event.target !== description) return;
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			if (Platform.isDesktopApp && callbacks.activateDescription) {
				if (event.repeat) return;
				event.stopPropagation();
				callbacks.activateDescription(task, event, description);
			} else callbacks.navigateToTask(task);
		});
	}
	head.appendChild(description);

	options?.beforeTailContent?.(tail, {
		task,
		taskColor,
		isTerminal,
	});

	const settings = callbacks.getSettings();
	const entries = options?.preparedEntries ?? prepareReadingTaskChips(task, callbacks, options, workflowStatusIdentityIndex);
	for (const entry of entries) {
		const renderEntry = readOnly && entry.interactive ? { ...entry, interactive: false } : entry;
		const chip = createInlineTaskCompactChipElement(renderEntry, 'operon-reading-task-chip operon-task-chip', { owner: tail });
		bindAssigneeChipImage(chip, renderEntry, callbacks.app, task.primary.filePath, settings.assigneeImageProperty);
		applyCompactChipVisualStyles(chip, renderEntry, task, callbacks, statusColor, taskColor);
		if (staticPreview) {
			tail.appendChild(chip);
			continue;
		}
		if (renderEntry.iconOnly) {
			bindAdaptiveIconOnlyExpansion(chip, renderEntry.label, taskColor ?? null, {
				showTooltip: !isCompactTaskMediaChipKey(renderEntry.key),
			});
			if (renderEntry.externalUrl) {
				bindExternalLinkContextMenu(chip, renderEntry.externalUrl, renderEntry.externalRawValue);
			}
			if (renderEntry.tooltipContent) {
				bindOperonHoverTooltip(chip, {
					title: renderEntry.tooltipTitle ?? t('taskEditor', 'details'),
					content: renderEntry.tooltipContent,
					taskColor,
					shouldOpen: () => isIconOnlyChipExpansionSuppressed(chip),
				});
			}
			if (renderEntry.interactive) {
				attachReadingChipAction(chip, renderEntry, task, callbacks, () => closeIconOnlyChipPreview(chip), taskColor, options?.retainDom ? () => ({ task, callbacks }) : undefined);
			} else {
				if (entry.key !== 'taskInfo.projectSerial') bindIconOnlyChipPreview(chip);
			}
			const previewLinkTarget = renderEntry.previewLinkTarget ?? renderEntry.linkTarget;
			if (isCompactTaskMediaChipKey(renderEntry.key)) {
				bindTaskMediaChipPreview(callbacks.app, chip, {
					localLinkTarget: previewLinkTarget,
					externalUrl: renderEntry.externalUrl,
					label: renderEntry.ariaLabel ?? renderEntry.label,
					sourcePath: task.primary.filePath,
				});
			} else if (previewLinkTarget) {
				bindCompactChipLinkPreview(callbacks.app, chip, previewLinkTarget, task.primary.filePath);
			}
			identifyInlineTaskPart(chip, `${renderEntry.key}:${renderEntry.linkTarget ?? renderEntry.label}`, JSON.stringify([renderEntry, taskColor, chip.style.cssText]));
			tail.appendChild(chip);
			continue;
		}
		if (renderEntry.interactive) {
			attachReadingChipAction(chip, renderEntry, task, callbacks, undefined, taskColor, options?.retainDom ? () => ({ task, callbacks }) : undefined);
		}
		if (isTaskInfoChipKey(renderEntry.key) || renderEntry.tooltipContent) {
			bindOperonHoverTooltip(chip, {
				title: isTaskInfoChipKey(renderEntry.key) ? renderEntry.tooltipTitle : renderEntry.tooltipTitle ?? t('taskEditor', 'details'),
				content: renderEntry.tooltipContent,
				taskColor,
			});
		}
		const chipNode = chip;
		if (renderEntry.externalUrl) {
			bindExternalLinkContextMenu(chip, renderEntry.externalUrl, renderEntry.externalRawValue);
		}
		const previewLinkTarget = renderEntry.previewLinkTarget ?? renderEntry.linkTarget;
		if (isCompactTaskMediaChipKey(renderEntry.key)) {
			bindTaskMediaChipPreview(callbacks.app, chip, {
				localLinkTarget: previewLinkTarget,
				externalUrl: renderEntry.externalUrl,
				label: renderEntry.ariaLabel ?? renderEntry.label,
				sourcePath: task.primary.filePath,
			});
		} else if (previewLinkTarget) {
			bindCompactChipLinkPreview(callbacks.app, chip, previewLinkTarget, task.primary.filePath);
		}
		identifyInlineTaskPart(chipNode, `${renderEntry.key}:${renderEntry.linkTarget ?? renderEntry.label}`, JSON.stringify([renderEntry, taskColor, chip.style.cssText]));
		tail.appendChild(chipNode);
	}

	const actions = el('div', 'operon-reading-task-actions', row);

	const showPlayAction = !readOnly && (options?.showPlayAction ?? callbacks.getSettings().inlineTaskShowPlayAction);
	const showPinAction = !readOnly && (options?.showPinAction ?? callbacks.getSettings().inlineTaskShowPinAction);
	const showNoteAction = !staticPreview && (options?.showNoteAction ?? callbacks.getSettings().inlineTaskShowNoteAction);
	const showSubtaskAction = !readOnly && (options?.showSubtaskAction ?? callbacks.getSettings().inlineTaskShowSubtaskAction);
	const showEditAction = !readOnly && (options?.showEditAction ?? true);

	if (!isTerminal && callbacks.requestSubtask && showSubtaskAction) {
		for (const kind of resolveSubtaskChipKinds(task)) {
			const subtaskLabel = t('buttons', resolveSubtaskActionLabelKeyForKind(kind));
			const subtaskButton = el('button', 'operon-live-preview-edit operon-reading-task-edit operon-live-preview-action operon-task-chip-action', row);
			subtaskButton.type = 'button';
			setIcon(subtaskButton, resolveSubtaskActionIconForKind(kind));
			setAccessibleLabelWithoutTooltip(subtaskButton, subtaskLabel);
			bindOperonHoverTooltip(subtaskButton, {
				content: subtaskLabel,
				taskColor,
			});
			subtaskButton.addEventListener('click', (event) => {
				event.preventDefault();
				event.stopPropagation();
				void callbacks.requestSubtask?.(task.operonId, kind === 'inline' ? 'inline' : undefined);
			});
			if (taskColor) subtaskButton.style.setProperty('--operon-live-hover-border', taskColor);
			identifyInlineTaskPart(subtaskButton, kind === resolveSubtaskChipKinds(task)[0] ? 'subtask' : 'subtask-inline', subtaskButton.outerHTML.replace(/operon-accessible-label-\d+/g, 'operon-accessible-label'));
			actions.appendChild(subtaskButton);
		}
	}

	if (!readOnly) {
		options?.beforeEditAction?.(actions, {
			task,
			taskColor,
			isTerminal,
		});
	}

	if (!isTerminal && callbacks.onContextualAction && showPinAction) {
		const isPinned = callbacks.isTaskPinned?.(task.operonId) === true;
		const pinButton = el('button', 'operon-live-preview-edit operon-reading-task-edit operon-live-preview-action operon-task-chip-action', row);
		pinButton.type = 'button';
		if (isPinned) pinButton.classList.add('is-active');
		bindOperonHoverTooltip(pinButton, {
			content: t('contextMenu', isPinned ? 'unpinTask' : 'pinTask'),
			taskColor,
		});
		setIcon(pinButton, isPinned ? 'pin-off' : 'pin');
		setAccessibleLabelWithoutTooltip(pinButton, t('contextMenu', isPinned ? 'unpinTask' : 'pinTask'));
		pinButton.addEventListener('click', (event) => {
			event.preventDefault();
			event.stopPropagation();
			void callbacks.onContextualAction?.(task.operonId, 'pinToggle');
		});
		if (taskColor) pinButton.style.setProperty('--operon-live-hover-border', taskColor);
		identifyInlineTaskPart(pinButton, 'pin', pinButton.outerHTML.replace(/operon-accessible-label-\d+/g, 'operon-accessible-label'));
		actions.appendChild(pinButton);
	}

	if (!isTerminal && callbacks.toggleTimer && showPlayAction && task.checkbox === 'open') {
		const isTracking = callbacks.isTaskTracking?.(task.operonId) === true;
		const playButton = el('button', 'operon-live-preview-edit operon-reading-task-edit operon-live-preview-action operon-task-chip-action operon-task-timer-action', row);
		playButton.type = 'button';
		if (isTracking) playButton.classList.add('is-active');
		setIcon(playButton, isTracking ? 'square' : 'play');
		const timerLabel = t('tooltips', isTracking ? 'stopTimer' : 'startTimer');
		setAccessibleLabelWithoutTooltip(playButton, timerLabel);
		bindOperonHoverTooltip(playButton, {
			content: timerLabel,
			taskColor,
		});
		playButton.addEventListener('click', (event) => {
			event.preventDefault();
			event.stopPropagation();
			void callbacks.toggleTimer?.(task.operonId);
		});
		if (taskColor) playButton.style.setProperty('--operon-live-hover-border', taskColor);
		identifyInlineTaskPart(playButton, 'timer', playButton.outerHTML.replace(/operon-accessible-label-\d+/g, 'operon-accessible-label'));
		actions.appendChild(playButton);
	}

	let noteAction: HTMLElement | null = null;
	const rawNoteValue = task.fieldValues['note'] ?? '';
	const noteValue = rawNoteValue.trim();
	if (showNoteAction && readOnly && noteValue) {
		const noteIndicator = createOperonHoverIndicator({
			owner: actions,
			title: t('taskEditor', 'notes'),
			contentElFactory: () => createCompactTaskMarkdownTooltipContent(actions, noteValue),
			icon: getConfiguredKeyMappingIcon('note', callbacks.getSettings().keyMappings) || 'notebook-pen',
			taskColor,
			preferredHorizontal: 'right',
		});
		noteIndicator.querySelector('.operon-hover-trigger')?.classList.add('operon-reading-task-note-neutral', 'operon-task-chip-action');
		identifyInlineTaskPart(noteIndicator, 'note', JSON.stringify([rawNoteValue, taskColor, settings.language, noteIndicator.outerHTML.replace(/operon-accessible-label-\d+/g, 'operon-accessible-label')]));
		noteAction = noteIndicator;
		actions.appendChild(noteIndicator);
	} else if (showNoteAction && !readOnly && (!isTerminal || noteValue)) {
		// Keep action closures independent of the render-pass lookup.
		const retainDom = options?.retainDom;
		const owner = options?.owner;
		const noteButton = createTaskNoteActionButton({
			owner: row,
			noteValue,
			icon: getConfiguredKeyMappingIcon('note', callbacks.getSettings().keyMappings) || 'notebook-pen',
			label: t('taskEditor', noteValue ? 'editNote' : 'addNote'),
			tooltipTitle: t('taskEditor', 'notes'),
			taskColor,
			neutral: true,
			classNames: 'operon-reading-task-edit operon-reading-task-note-action operon-reading-task-note-neutral',
			onActivate: (anchor) => {
				showTaskNotePopover({
					app: callbacks.app,
					anchor,
					operonId: task.operonId,
					sourcePath: task.primary.filePath,
					lifecycleOwner: resolveReadingTaskNoteLifecycleOwner(retainDom ? noteButton.closest<HTMLElement>('.operon-reading-task-row') ?? row : row, owner),
					initialValue: rawNoteValue,
					taskDescription: task.description,
					taskColor,
					onCommit: value => callbacks.updateField(task.operonId, 'note', value),
					onFocusReturn: () => {
						if (noteButton.isConnected) noteButton.focus();
					},
				});
			},
		});
		identifyInlineTaskPart(noteButton, 'note', JSON.stringify([rawNoteValue, taskColor, settings.language, noteButton.outerHTML.replace(/operon-accessible-label-\d+/g, 'operon-accessible-label')]));
		noteAction = noteButton;
		actions.appendChild(noteButton);
	}

	if (!staticPreview && Platform.isDesktopApp && !options?.onBlockedAction && (options?.showSourceAction ?? settings.inlineTaskShowSourceAction)) {
  const sourceButton = createTaskSourceActionButton({ app: callbacks.app, owner: actions,
   getSettings: callbacks.getSettings, getTask: () => callbacks.getAllTasks().find(current => current.operonId === task.operonId),
   taskColor, className: 'operon-live-preview-edit operon-reading-task-edit operon-live-preview-action operon-task-chip-action',
  });
  identifyInlineTaskPart(sourceButton, 'source', sourceButton.outerHTML.replace(/operon-accessible-label-\d+/g, 'operon-accessible-label'));
  actions.insertBefore(sourceButton, noteAction);
 }

	if (showEditAction) {
		const editButton = el('button', 'operon-live-preview-edit operon-reading-task-edit operon-task-chip-action', row);
		editButton.type = 'button';
		setIcon(editButton, 'settings-2');
		const editLabel = t('tooltips', 'editTask');
		setAccessibleLabelWithoutTooltip(editButton, editLabel);
		bindOperonHoverTooltip(editButton, {
			content: editLabel,
			taskColor,
		});
		editButton.addEventListener('click', (event) => {
			event.preventDefault();
			event.stopPropagation();
			callbacks.openEditor(task.operonId);
		});
		if (taskColor) editButton.style.setProperty('--operon-live-hover-border', taskColor);
		identifyInlineTaskPart(editButton, 'edit', editButton.outerHTML.replace(/operon-accessible-label-\d+/g, 'operon-accessible-label'));
		actions.appendChild(editButton);
	}

	row.appendChild(head);
	if (tail.children.length > 0 || actions.children.length > 0) {
		const tailWrap = el('div', 'operon-reading-task-tail-wrap', row);
		tailWrap.appendChild(tail);
		tailWrap.appendChild(actions);
		row.appendChild(tailWrap);
	}

	return row;
}

function resolveReadingTaskNoteLifecycleOwner(row: HTMLElement, preferredOwner: Node | null | undefined): Node {
	return row.closest(
		'.operon-filter-view, .operon-filter-set-modal, .operon-embed-filter, .markdown-preview-view, .markdown-source-view',
	) ?? preferredOwner ?? row;
}

function renderTaskDescription(
	descriptionEl: HTMLElement,
	task: IndexedTask,
	callbacks: ReadingTaskRowCallbacks,
	staticPreview: boolean,
): void {
	const description = getTaskDisplayTitle(
		task,
		callbacks.getSettings().fileTaskDisplayTitleEnabled,
	) || t('taskEditor', 'untitledTask');
	const rendered = renderCompactTaskMarkdown(descriptionEl, {
		app: callbacks.app,
		value: description,
		bindLink: staticPreview ? undefined : taskDescriptionOpening(
			callbacks.app,
			() => callbacks.getAllTasks().find(current => current.operonId === task.operonId),
			undefined,
			callbacks.getSettings().fileTaskDisplayTitleEnabled,
		),
		sourcePath: task.primary.filePath,
		mode: staticPreview ? 'visual-only' : 'interactive',
		containerClassName: 'operon-reading-task-description-markdown',
		linkClassName: 'operon-reading-task-description-wikilink',
	});
	if (!staticPreview && rendered.hasLinks) enhanceTaskDescriptionWikilinkOverlays(descriptionEl, task, callbacks);
}

function enhanceTaskDescriptionWikilinkOverlays(
	descriptionEl: HTMLElement,
	task: IndexedTask,
	callbacks: ReadingTaskRowCallbacks,
): void {
	if (!callbacks.getFileTaskByPath || !callbacks.getDescendantTaskSummary) return;
	enhanceReadingTaskFileWikilinks(descriptionEl, task.primary.filePath, {
		app: callbacks.app,
		getSettings: callbacks.getSettings,
		getPipelines: callbacks.getPipelines,
		getAllTasks: callbacks.getAllTasks,
		getFileTaskByPath: callbacks.getFileTaskByPath,
		getDescendantTaskSummary: callbacks.getDescendantTaskSummary,
		openTaskEditor: callbacks.openEditor,
		cycleStatus: (operonId) => { void callbacks.cycleStatus(operonId); },
		onContextualAction: callbacks.onContextualAction,
		isTaskPinned: callbacks.isTaskPinned,
		isTaskTracking: callbacks.isTaskTracking,
		toggleTimer: callbacks.toggleTimer,
		requestSubtask: callbacks.requestSubtask,
		updateField: callbacks.updateField,
		getProjectSerialDisplay: callbacks.getProjectSerialDisplay,
		getRepeatSkipDates: callbacks.getRepeatSkipDates,
	}, {
		sourceText: task.description,
	});
}

function applyCompactChipVisualStyles(
	chip: HTMLElement,
	entry: InlineTaskCompactChipEntry,
	task: IndexedTask,
	callbacks: ReadingTaskRowCallbacks,
	statusColor: string,
	taskColor: string | null,
): void {
	const hoverColor = taskColor ?? entry.taskColor;
	if (hoverColor) {
		chip.style.setProperty('--operon-live-hover-border', hoverColor);
		chip.style.setProperty('--operon-task-chip-hover-accent', hoverColor);
	}
	if (entry.colorRole === 'priority') {
		const def = callbacks.getPriorities().find((priority) => priority.label === task.fieldValues['priority']);
		if (def) chip.style.setProperty('--operon-inline-chip-icon-color', def.color);
	}
	if (entry.colorRole === 'status') {
		chip.style.setProperty('--operon-inline-chip-icon-color', statusColor);
	}
	if (entry.key === 'location') {
		const locationIconColor = entry.locationMarkerColor ?? taskColor;
		if (locationIconColor) chip.style.setProperty('--operon-inline-chip-icon-color', locationIconColor);
	}
	const dateToneColor = resolveTaskDateToneColor(entry.iconTone ?? 'default');
	if (dateToneColor) chip.setCssProps({ '--operon-inline-chip-icon-color': dateToneColor });
	const blockedByColor = resolveCompactBlockedByIconColor(entry);
	if (blockedByColor) chip.setCssProps({ '--operon-inline-chip-icon-color': blockedByColor });
}

function attachReadingChipAction(
	chip: HTMLElement,
	entry: InlineTaskCompactChipEntry,
	task: IndexedTask,
	callbacks: ReadingTaskRowCallbacks,
	onCommit?: () => void,
	taskColor?: string | null,
 getCurrent?: () => { task: IndexedTask; callbacks: ReadingTaskRowCallbacks },
): void {

 const currentCallbacks = () => getCurrent?.().callbacks ?? callbacks;
 if (bindDesktopChipOpening(chip, entry, {
  app: callbacks.app, getSettings: () => currentCallbacks().getSettings(),
  getTask: () => currentCallbacks().getAllTasks().find(candidate => candidate.operonId === task.operonId),
  getTaskById: id => currentCallbacks().getAllTasks().find(candidate => candidate.operonId === id),
  getAllTasks: () => currentCallbacks().getAllTasks(),
  picker: current => ({ onCommit: payload => {
   const live = currentCallbacks();
   const normalized = Object.fromEntries(Object.entries(payload).map(([key, value]) => [key, Array.isArray(value) ? value.join('; ') : value]));
   if (live.updateFields) void live.updateFields(current.operonId, normalized);
   else for (const [key, value] of Object.entries(normalized)) void live.updateField(current.operonId, key, value);
   onCommit?.();
  } }),
 })) return;
	if (entry.key === 'taskInfo.projectSerial') return;
	if (entry.key === 'taskInfo.source') {
		bindTaskInfoSourceAction(chip, () => { const current = getCurrent?.() ?? { task, callbacks };
			void current.callbacks.onContextualAction?.(current.task.operonId, 'jumpToSource'); }, callbacks.app, () => {
			const current = getCurrent?.() ?? { task, callbacks };
			return current.callbacks.getAllTasks().find(candidate => candidate.operonId === current.task.operonId);
		});
		return;
	}

	let tagPickerOpen = false;
	let statusPickerOpen = false;
	chip.addEventListener('click', (event) => {
		event.preventDefault();
		event.stopPropagation();
		if (entry.key !== 'tags' && entry.key !== 'status' && entry.iconOnly && shouldOpenIconOnlyChipPreview(chip)) {
			openIconOnlyChipPreview(chip);
			return;
		}
		const current = getCurrent?.();
        if (current) { task = current.task; callbacks = current.callbacks; }
		const reminderItem = entry.reminderItem;
		if (reminderItem) {
			openTaskFieldPicker({
				app: callbacks.app,
				settings: callbacks.getSettings(),
				allTasks: callbacks.getAllTasks(),
				canonicalKey: reminderItem.fieldKey,
				anchor: chip,
				currentFieldValues: task.fieldValues,
				getCurrentFieldValues: () => {
					const currentTask = callbacks.getAllTasks().find(candidate => candidate.operonId === task.operonId);
					return currentTask?.fieldValues ?? {
						...task.fieldValues,
						[reminderItem.fieldKey]: '',
					};
				},
				currentTags: task.tags,
				sourcePath: task.primary.filePath,
				taskFormat: task.primary.format,
				reminderOperation: {
					kind: 'edit',
					item: { index: reminderItem.index, rawValue: reminderItem.rawValue },
				},
				onCommit: payload => {
					const value = payload[reminderItem.fieldKey];
					if (typeof value !== 'string') return;
					void callbacks.updateField(task.operonId, reminderItem.fieldKey, value);
					onCommit?.();
				},
			});
			return;
		}
		switch (entry.key) {
			case 'status':
			case 'taskType':
				if (entry.key === 'status' && statusPickerOpen) return;
				if (entry.key === 'status') statusPickerOpen = true;
				openTaskFieldPicker({
					app: callbacks.app,
					settings: callbacks.getSettings(),
					allTasks: callbacks.getAllTasks(),
					canonicalKey: entry.key,
					onClose: () => { statusPickerOpen = false; },
					anchor: chip,
					currentFieldValues: task.fieldValues,
					getCurrentFieldValues: () => callbacks.getAllTasks()
						.find(candidate => candidate.operonId === task.operonId)?.fieldValues ?? task.fieldValues,
					currentTags: task.tags,
					sourcePath: task.primary.filePath,
					taskFormat: task.primary.format,
					onCommit: payload => {
						const value = payload[entry.key];
						statusPickerOpen = false;
						if (typeof value !== 'string') return;
						void callbacks.updateField(task.operonId, entry.key, value);
						onCommit?.();
					},
				});
				break;
			case 'location':
				if (entry.locationCoordinate) {
					showLocationMapPreview(
						callbacks.app,
						getMobileStableLocationPreviewAnchor(chip),
						callbacks.getSettings(),
						entry.locationCoordinate,
						task.primary.filePath,
						entry.taskColor ?? null,
						entry.locationMarkerIcon ?? null,
						entry.locationMarkerColor ?? null,
						entry.linkTarget ?? null,
						task.description,
					);
					onCommit?.();
				}
				break;
			case 'priority':
					showPriorityPicker(chip, {
						priorities: callbacks.getPriorities(),
						value: task.fieldValues['priority'],
						onSelect: (next) => {
							void callbacks.updateField(task.operonId, 'priority', next);
							onCommit?.();
						},
						onClear: () => {
							void callbacks.updateField(task.operonId, 'priority', '');
							onCommit?.();
						},
				});
				break;
			case 'dateStarted':
			case 'dateDue':
			case 'dateScheduled':
			case 'dateCompleted':
			case 'dateCancelled':
				showDatePicker(chip, {
					app: callbacks.app,
						fieldKey: entry.key,
						value: task.fieldValues[entry.key],
						dateDisplayFormat: callbacks.getSettings().dateDisplayFormat,
						manualDatePicker: getReadingDirectChipManualDatePickerOptions(entry.key, callbacks.getSettings()),
						onSelect: (next) => {
							void callbacks.updateField(task.operonId, entry.key, next);
							onCommit?.();
						},
						canRemove: !!task.fieldValues[entry.key],
						onRemove: () => {
							void callbacks.updateField(task.operonId, entry.key, '');
							onCommit?.();
						},
				});
				break;
			case 'assignees':
			case 'contexts':
			case 'parentTask':
			case 'blocking':
			case 'blockedBy':
				if (entry.linkTarget) {
					if (entry.key === 'blocking' || entry.key === 'blockedBy') {
						void openTaskFileLinkWithModifier(callbacks.app, chip, entry.linkTarget, task.primary.filePath, event);
					} else {
						void callbacks.app.workspace.openLinkText(entry.linkTarget, task.primary.filePath, false);
					}
					onCommit?.();
				}
				break;
			case 'tags':
				if (tagPickerOpen) return;
				tagPickerOpen = true;
				openTaskFieldPicker({
					app: callbacks.app,
					settings: callbacks.getSettings(),
					allTasks: callbacks.getAllTasks(),
					canonicalKey: 'tags',
					anchor: chip,
					currentFieldValues: task.fieldValues,
					currentTags: callbacks.getAllTasks().find(candidate => candidate.operonId === task.operonId)?.tags ?? task.tags,
					sourcePath: task.primary.filePath,
					taskFormat: task.primary.format,
					closeListPickerOnSelect: true,
					onClose: () => { tagPickerOpen = false; },
					onCommit: payload => {
						if (!Array.isArray(payload.tags)) return;
						void callbacks.updateField(task.operonId, '_tags', payload.tags.join('; '));
						onCommit?.();
					},
				});
				break;
			case 'links':
				openExternalUrl(entry.externalUrl);
				onCommit?.();
				break;
			case 'taskImage':
			case 'taskGallery':
				if (entry.linkTarget) {
					void callbacks.app.workspace.openLinkText(entry.linkTarget, task.primary.filePath, false);
					onCommit?.();
				} else if (entry.externalUrl) {
					openExternalUrl(entry.externalUrl);
					onCommit?.();
				}
				break;
			case 'estimate':
					showEstimatePicker(chip, {
						value: task.fieldValues['estimate'],
						onSelect: (next) => {
							void callbacks.updateField(task.operonId, 'estimate', next);
							onCommit?.();
						},
						canRemove: !!task.fieldValues['estimate'],
						onRemove: () => {
							void callbacks.updateField(task.operonId, 'estimate', '');
							onCommit?.();
						},
				});
				break;
			case 'repeat': {
				const settings = callbacks.getSettings();
				openTaskFieldPicker({
					app: callbacks.app,
					settings,
					allTasks: callbacks.getAllTasks(),
					canonicalKey: 'repeat',
					anchor: chip,
					currentFieldValues: task.fieldValues,
					currentTags: task.tags,
					sourcePath: task.primary.filePath,
					taskFormat: task.primary.format,
					repeatInlineCompletionMode: callbacks.getRepeatSeriesInlineCompletionMode?.(task.fieldValues['repeatSeriesId'] ?? ''),
					onRepeatInlineCompletionModeChange: mode => callbacks.updateRepeatSeriesInlineCompletionMode?.(task.operonId, mode),
					onCommit: payload => {
						const normalizedPayload = Object.fromEntries(
							Object.entries(payload).map(([key, value]) => [
								key,
								Array.isArray(value) ? value.join('; ') : value,
							]),
						);
						if (callbacks.updateFields) {
							void callbacks.updateFields(task.operonId, normalizedPayload);
						} else {
							for (const [key, value] of Object.entries(normalizedPayload)) {
								void callbacks.updateField(task.operonId, key, value);
							}
						}
						onCommit?.();
					},
				});
				break;
			}
			case 'duration':
			case 'totalDuration':
			case 'totalEstimate':
				break;
			default: {
				const settings = callbacks.getSettings();
				const customMapping = getCustomFieldMapping(settings.keyMappings, entry.key);
				if (!customMapping || !isProjectedCustomFieldType(customMapping)) return;
				if (entry.linkTarget) {
					void callbacks.app.workspace.openLinkText(entry.linkTarget, task.primary.filePath, false);
					onCommit?.();
					return;
				}
				openTaskFieldPicker({
					app: callbacks.app,
					settings,
					allTasks: callbacks.getAllTasks(),
					canonicalKey: entry.key,
					anchor: chip,
					currentFieldValues: task.fieldValues,
					currentTags: task.tags,
					sourcePath: task.primary.filePath,
					taskFormat: task.primary.format,
					onCommit: payload => {
						const normalizedPayload = Object.fromEntries(
							Object.entries(payload).map(([key, value]) => [
								key,
								Array.isArray(value) ? value.join('; ') : value,
							]),
						);
						if (callbacks.updateFields) {
							void callbacks.updateFields(task.operonId, normalizedPayload);
						} else {
							for (const [key, value] of Object.entries(normalizedPayload)) {
								void callbacks.updateField(task.operonId, key, value);
							}
						}
						onCommit?.();
					},
				});
				break;
			}
		}
	});
	if (taskColor) chip.style.setProperty('--operon-live-hover-border', taskColor);
}

function renderTaskIcon(
	container: HTMLElement,
	task: IndexedTask,
	callbacks: ReadingTaskRowCallbacks,
	workflowStatusIdentityIndex: WorkflowStatusIdentityIndex,
): void {
	setIcon(container, resolveTaskDisplayIcon(
		callbacks.getSettings(),
		task.fieldValues,
		task.checkbox,
		workflowStatusIdentityIndex,
	));
}

function runReadingRowStatusCycle(callbacks: ReadingTaskRowCallbacks, operonId: string): void {
	void Promise.resolve(callbacks.cycleStatus(operonId)).catch(error => {
		console.error('Operon: reading task status cycle failed', error);
	});
}

function lookupStatusColor(
	statusValue: string | undefined,
	pipelines: Pipeline[],
	workflowStatusIdentityIndex: WorkflowStatusIdentityIndex,
): string {
	if (!statusValue) return '#6b7280';
	return findStatusDef(pipelines, statusValue, workflowStatusIdentityIndex)?.color ?? '#6b7280';
}

function normalizeTaskColor(taskColor: string | undefined): string | null {
	if (!taskColor) return null;
	const trimmed = taskColor.trim();
	if (!trimmed) return null;
	return trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
}

function resolveTerminalVisualState(
	task: IndexedTask,
	pipelines: Pipeline[],
	workflowStatusIdentityIndex: WorkflowStatusIdentityIndex,
): 'done' | 'cancelled' | null {
	const workflow = resolveWorkflowStatus(pipelines, task.fieldValues['status'], workflowStatusIdentityIndex);
	if (workflow) {
		if (workflow.checkbox === 'done') return 'done';
		if (workflow.checkbox === 'cancelled') return 'cancelled';
		return null;
	}
	if (task.checkbox === 'cancelled' || !!task.fieldValues['dateCancelled']?.trim()) {
		return 'cancelled';
	}
	if (task.checkbox === 'done' || !!task.fieldValues['dateCompleted']?.trim()) {
		return 'done';
	}
	return null;
}

function el<K extends keyof HTMLElementTagNameMap>(
	tag: K,
	className?: string,
	owner?: Node | null,
): HTMLElementTagNameMap[K] {
	const element = createOwnerElement(owner, tag);
	if (className) element.className = className;
	return element;
}
