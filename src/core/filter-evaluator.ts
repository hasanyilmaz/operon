import { calendarRowWeekNumber, daysSinceWeekStart, hasInvalidWeekNumber, isWeekNumberOperator, type WeekNumbering } from './calendar-row-week';
import { getTaskOccurrenceDate, type RepeatSkipDateResolver } from './task-occurrence-date';
import { getTimeScopedFieldValues, getTaskTimeScope, withTaskTimeScope } from './time-scope-values';
/**
 * Filter evaluator for Operon filter sets.
 * Pure TypeScript — no Obsidian API dependencies.
 * Evaluation logic adapted from FileTransport plugin (same vault, same author).
 */

import { FilterFieldType, FilterGroup, FilterNode, FilterSet, FilterSetCondition, FilterSortSpec } from '../types/settings';
import { IndexedTask } from '../types/fields';
import type { Pipeline } from '../types/pipeline';
import { localToday, parseLocalTimestamp, toLocalDate } from './local-time';
import { getVaultPropertyDateError } from './vault-property-codec';
import { PinnedCache } from '../storage/pinned-cache';
import {
	buildWorkflowStatusOrderIndex,
	compareWorkflowStatusValues,
	type WorkflowStatusOrderIndex,
} from './workflow-status-order';
import { normalizePriorityValue } from './priority-rank';
import {
	createProjectSerialScopeFilterResolver,
	PROJECT_SERIAL_SCOPE_FILTER_FIELD,
	type ProjectSerialScopeFilterResolver,
} from './project-serials';
import type { OperonSettings, ProjectSerialScope } from '../types/settings';
import {
	classifyFilePropertyCell,
	isFilePropertyColumnKey,
	type FilePropertyFieldDescriptor,
	type FilePropertyQueryContext,
	type FilePropertyValueState,
} from './raw-yaml-property';
import { TrackedOnFilterEvaluation, usesTrackedOn, type TrackedOnTaskTime } from './tracked-on-filter';
import { isDependencyBlockerResolved } from './dependency-graph';
import {
	buildWorkflowStatusIdentityIndex,
	type WorkflowStatusIdentityIndex,
} from './workflow-status-identity';
import { parseTaskMediaReferenceList } from './task-media-reference';
import {
	evaluateTaskDataTypeCondition,
	TASK_DATA_TYPE_FIELD_KEY,
	TASK_DATA_TYPE_FILTER_OPERATORS,
} from './task-data-type';
import {
	evaluatePlainCheckboxesCondition,
	PLAIN_CHECKBOXES_FILTER_FIELD_KEY,
	PLAIN_CHECKBOXES_FILTER_OPERATORS,
} from './plain-checkbox-filter';

export interface GroupedFilterSubgroup {
	key: string;
	label: string;
	count: number;
	tasks: IndexedTask[];
}

export interface GroupedFilterGroup {
	key: string;
	label: string;
	count: number;
	tasks: IndexedTask[];
	subgroups?: GroupedFilterSubgroup[];
}

export interface GroupedFilterResults {
	totalCount: number;
	/** Number of rendered task memberships; list fan-out can exceed totalCount. */
	renderItemCount?: number;
	/** Matched tasks in source order, reusable by tree/search scopes without re-evaluating the filter. */
	matchedTasks?: IndexedTask[];
	groups: GroupedFilterGroup[];
	/** Sorted tasks returned directly when a stale raw group rule is suspended. */
	ungroupedTasks?: IndexedTask[];
	groupingSuspended?: boolean;
	subgroupingSuspended?: boolean;
}

interface EvalContext {
	conditionCache?: (condition: FilterSetCondition) => WeakMap<IndexedTask, FilterTruth>;
	canReadCondition?: (condition: FilterSetCondition, task: IndexedTask) => boolean;
	getRepeatSkipDates?: RepeatSkipDateResolver;
	occurrenceDates: WeakMap<IndexedTask, string>;
	hasInvalidWeekNumber?: boolean;
	trackedOnEvaluation: TrackedOnFilterEvaluation | null | undefined;
	timeScopeTasks: readonly IndexedTask[];
	today: string;
	weekStart: OperonSettings['calendarWeekStart'];
	weekNumbering?: WeekNumbering;
	priorityRankMap: Record<string, number> | null;
	workflowStatusOrder: WorkflowStatusOrderIndex;
	pinnedCache: Pick<PinnedCache, 'isPinned'> | null;
	taskById: Map<string, IndexedTask>;
	childIdsByParentId: Map<string, string[]>;
	dependencyTaskById: Map<string, IndexedTask>;
	dependencyBlockerIdsByTaskId: Map<string, Set<string>>;
	dependencyTargetIdsByTaskId: Map<string, Set<string>>;
	dependencyPipelines: Pipeline[];
	dependencyWorkflowStatusIdentityIndex: WorkflowStatusIdentityIndex;
	projectTreeMatchCache: Map<string, Set<string>>;
	folderTreeMatchCache: Map<string, Set<string>>;
	projectSerialScopeResolver: ProjectSerialScopeFilterResolver | null;
	filePropertyContext: FilePropertyQueryContext | null;
	filePropertyFields: ReadonlyMap<string, FilePropertyFieldDescriptor>;
}

export interface FilterEvaluationOptions {
	getRepeatSkipDates?: RepeatSkipDateResolver;
	/** Complete hierarchy, including descendants excluded from the input task scope. */
	timeScopeTasks?: readonly IndexedTask[];
	/** One local calendar-day snapshot for deterministic date evaluation. */
	today?: string;
	weekStart?: OperonSettings['calendarWeekStart'];
	weekNumbering?: WeekNumbering;
	projectSerialScopes?: readonly ProjectSerialScope[];
	projectSerialScopeTasks?: readonly IndexedTask[];
	dependencyTasks?: readonly IndexedTask[];
	pipelines?: readonly Pipeline[];
	filePropertyContext?: FilePropertyQueryContext;
}

export interface TaskSortContext {
	getRepeatSkipDates?: RepeatSkipDateResolver;
	priorities?: { label: string }[];
	pipelines?: readonly Pipeline[];
	isTaskPinned?: (taskId: string) => boolean;
	projectSerialScopeResolver?: ProjectSerialScopeFilterResolver | null;
	filePropertyContext?: FilePropertyQueryContext | null;
}

export interface PreparedTaskSortContext extends TaskSortContext {
	priorityRankMap: Record<string, number> | null;
	workflowStatusOrder: WorkflowStatusOrderIndex;
}

const EMPTY_WORKFLOW_STATUS_ORDER = buildWorkflowStatusOrderIndex([]);

// ============================================================
// Operator definitions by field type
// ============================================================

export const TEXT_OPERATORS = [
	{ id: 'contains', label: 'contains' },
	{ id: 'notContains', label: 'does not contain' },
	{ id: 'is', label: 'is' },
	{ id: 'isNot', label: 'is not' },
	{ id: 'startsWith', label: 'starts with' },
	{ id: 'endsWith', label: 'ends with' },
	{ id: 'hasAnyValue', label: 'has any value' },
	{ id: 'hasNoValue', label: 'has no value' },
	{ id: 'propPresent', label: 'property is present' },
	{ id: 'propMissing', label: 'property is missing' },
] as const;

export const NUMBER_OPERATORS = [
	{ id: 'eq', label: 'equals' },
	{ id: 'neq', label: 'does not equal' },
	{ id: 'lt', label: 'less than' },
	{ id: 'gt', label: 'more than' },
	{ id: 'lte', label: 'not less than' },
	{ id: 'gte', label: 'not more than' },
	{ id: 'divisible', label: 'divisible by' },
	{ id: 'notDivisible', label: 'not divisible by' },
	{ id: 'hasAnyValue', label: 'has any value' },
	{ id: 'hasNoValue', label: 'has no value' },
	{ id: 'propPresent', label: 'property is present' },
	{ id: 'propMissing', label: 'property is missing' },
] as const;

export const DATE_OPERATORS = [
	{ id: 'dateIs', label: 'date is' },
	{ id: 'before', label: 'before' },
	{ id: 'after', label: 'after' },
	{ id: 'isToday', relativeToToday: true, label: 'is today' },
	{ id: 'notToday', relativeToToday: true, label: 'not today' },
	{ id: 'beforeToday', relativeToToday: true, label: 'before today' },
	{ id: 'afterToday', relativeToToday: true, label: 'after today' },
	{ id: 'exactlyDaysAgo', relativeToToday: true, label: 'exactly X days ago' },
	{ id: 'exactlyDaysAway', relativeToToday: true, label: 'exactly X days away' },
	{ id: 'underDaysAgo', relativeToToday: true, label: 'under X days ago' },
	{ id: 'underDaysAway', relativeToToday: true, label: 'under X days away' },
	{ id: 'overDaysAgo', relativeToToday: true, label: 'over X days ago' },
	{ id: 'overDaysAway', relativeToToday: true, label: 'over X days away' },
	{ id: 'thisWeek', relativeToToday: true, label: 'this week' },
	{ id: 'lastWeek', relativeToToday: true, label: 'last week' },
	{ id: 'nextWeek', relativeToToday: true, label: 'next week' },
	{ id: 'thisMonth', relativeToToday: true, label: 'this month' },
	{ id: 'lastMonth', relativeToToday: true, label: 'last month' },
	{ id: 'nextMonth', relativeToToday: true, label: 'next month' },
	{ id: 'dayOfWeekIs', label: 'day of week is' },
	{ id: 'dayOfWeekNot', label: 'day of week is not' },
	{ id: 'weekIs', label: 'week is' },
	{ id: 'weekNot', label: 'week is not' },
	{ id: 'monthIs', label: 'month is' },
	{ id: 'monthNot', label: 'month is not' },
	{ id: 'hasAnyValue', label: 'has any value' },
	{ id: 'hasNoValue', label: 'has no value' },
] as const;

// datetime uses the same operators as date for filtering purposes
export const DATETIME_OPERATORS = DATE_OPERATORS;

export const LIST_OPERATORS = [
	{ id: 'anyContains', label: 'any item contains' },
	{ id: 'anyStartsWith', label: 'any item starts with' },
	{ id: 'anyEndsWith', label: 'any item ends with' },
	{ id: 'noneContain', label: 'no item contains' },
	{ id: 'noneStartWith', label: 'no item starts with' },
	{ id: 'noneEndWith', label: 'no item ends with' },
	{ id: 'allAre', label: 'all items are' },
	{ id: 'allContain', label: 'all items contain' },
	{ id: 'countIs', label: 'count is' },
	{ id: 'countNot', label: 'count is not' },
	{ id: 'countLt', label: 'count less than' },
	{ id: 'countGt', label: 'count more than' },
	{ id: 'hasAnyValue', label: 'has any value' },
	{ id: 'hasNoValue', label: 'has no value' },
] as const;

export const BLOCKED_BY_DEPENDENCY_OPERATORS = [
	{ id: 'hasActiveBlockers', label: 'has active blockers' },
	{ id: 'hasNoActiveBlockers', label: 'has no active blockers' },
] as const;

export const BLOCKING_DEPENDENCY_OPERATORS = [
	{ id: 'isActivelyBlockingTasks', label: 'is actively blocking tasks' },
	{ id: 'isNotActivelyBlockingTasks', label: 'is not actively blocking tasks' },
] as const;

export const CHECKBOX_OPERATORS = [
	{ id: 'isOpen', label: 'is open' },
	{ id: 'isDone', label: 'is done' },
	{ id: 'isCancelled', label: 'is cancelled' },
] as const;

export const FILE_PROPERTY_CHECKBOX_OPERATORS = [
	{ id: 'isTrue', label: 'is true' },
	{ id: 'isFalse', label: 'is false' },
	{ id: 'hasAnyValue', label: 'has any value' },
	{ id: 'hasNoValue', label: 'has no value' },
	{ id: 'propPresent', label: 'property is present' },
	{ id: 'propMissing', label: 'property is missing' },
] as const;

export const PINNED_OPERATORS = [
	{ id: 'isPinned', label: 'is pinned' },
] as const;

export const PROJECT_TREE_OPERATORS = [
	{ id: 'matchesTree', label: 'matches task tree' },
] as const;

export const FOLDER_OPERATORS = [
	{ id: 'isInFolderTree', label: 'is in folder tree' },
] as const;

export const PROJECT_SERIAL_SCOPE_OPERATORS = [
	{ id: 'isAnyOf', label: 'is any of' },
	{ id: 'isNoneOf', label: 'is none of' },
	{ id: 'startsWith', label: 'starts with' },
	{ id: 'doesNotStartWith', label: 'does not start with' },
	{ id: 'hasProjectSerialGroup', label: 'has any project serial group' },
	{ id: 'hasNoProjectSerialGroup', label: 'has no project serial group' },
] as const;

/** Operators that require no value input */
export const NO_VALUE_OPERATORS = new Set([
	'hasAnyValue', 'hasNoValue', 'propPresent', 'propMissing',
	'hasActiveBlockers', 'hasNoActiveBlockers',
	'isActivelyBlockingTasks', 'isNotActivelyBlockingTasks',
	'isToday', 'notToday', 'beforeToday', 'afterToday',
	'thisWeek', 'lastWeek', 'nextWeek',
	'thisMonth', 'lastMonth', 'nextMonth',
	'isOpen', 'isDone', 'isCancelled',
	'hasOpen', 'allClosed', 'exists',
	'isTrue', 'isFalse',
	'isPinned',
	'hasProjectSerialGroup', 'hasNoProjectSerialGroup',
]);

/**
 * Date operators that need a numeric value input (days count, day-of-week, month number)
 * instead of a date picker. Used by the UI to select the correct input type.
 */
export const NUMERIC_INPUT_DATE_OPERATORS = new Set([
	'exactlyDaysAgo', 'exactlyDaysAway',
	'underDaysAgo', 'underDaysAway',
	'overDaysAgo', 'overDaysAway',
	'dayOfWeekIs', 'dayOfWeekNot',
	'weekIs', 'weekNot', 'monthIs', 'monthNot',
]);

interface FilterOperator { id: string; label: string; relativeToToday?: boolean }

export function conditionSignature(node: FilterNode): string {
	if ('children' in node) {
		const children = node.children.map(conditionSignature).sort();
		return '[' + [JSON.stringify(node.logic), ...children].join(',') + ']';
	}
	const { field, fieldType, operator, value, values } = node;
	const operand = operator === 'isAnyOf' || operator === 'isNoneOf' ? values?.slice().sort()
		: field === 'trackedOn' && operator === 'between' ? values : NO_VALUE_OPERATORS.has(operator) ? undefined : value;
	return JSON.stringify([field, fieldType, operator, operand]);
}

export function filterUsesLocalDay(node: FilterNode): boolean {
	if ('children' in node) return node.children.some(filterUsesLocalDay);
	if (node.fieldType !== 'date' && node.fieldType !== 'datetime') return false;
	return getOperatorsForField(node.field, node.fieldType, true).some(op => op.id === node.operator && op.relativeToToday);
}

/** Get the operator list for a given field type */
export function getOperatorsForType(type: FilterFieldType): readonly FilterOperator[] {
	switch (type) {
		case 'text': return TEXT_OPERATORS;
		case 'number': return NUMBER_OPERATORS;
		case 'date': return DATE_OPERATORS;
		case 'datetime': return DATETIME_OPERATORS;
		case 'list': return LIST_OPERATORS;
		case 'tags': return LIST_OPERATORS;
		case 'checkbox': return CHECKBOX_OPERATORS;
		case 'pinned': return PINNED_OPERATORS;
		case 'projectTree': return PROJECT_TREE_OPERATORS;
		case 'folders': return FOLDER_OPERATORS;
		case 'projectSerialScope': return PROJECT_SERIAL_SCOPE_OPERATORS;
		default: return TEXT_OPERATORS;
	}
}

/** Operators for a raw YAML File Task property. Managed-field semantics stay unchanged. */
export function getFilePropertyOperators(type: FilterFieldType): readonly FilterOperator[] {
	switch (type) {
		case 'checkbox': return FILE_PROPERTY_CHECKBOX_OPERATORS;
		case 'date':
		case 'datetime': return [
			...DATE_OPERATORS,
			{ id: 'propPresent', label: 'property is present' },
			{ id: 'propMissing', label: 'property is missing' },
		];
		case 'list':
		case 'tags': return [
			...LIST_OPERATORS,
			{ id: 'propPresent', label: 'property is present' },
			{ id: 'propMissing', label: 'property is missing' },
		];
		case 'number': return NUMBER_OPERATORS;
		case 'text':
		default: return TEXT_OPERATORS;
	}
}

/** Resolve operators by both field origin and type. */
export function getOperatorsForField(field: string, type: FilterFieldType, includeLegacy = false): readonly FilterOperator[] {
	if (field === 'trackedOn') {
		// Keep saved development filters readable without offering retired operators for new conditions.
		const dates = includeLegacy ? DATE_OPERATORS : DATE_OPERATORS.filter(op =>
			!['afterToday', 'exactlyDaysAway', 'underDaysAway', 'overDaysAway', 'nextWeek', 'nextMonth'].includes(op.id),
		);
		return [...dates, { id: 'inLastDays', relativeToToday: true, label: 'in the last X days' },
			...(includeLegacy ? [{ id: 'between', label: 'is between' }] : [])];
	}
	if (field === 'trackers') return includeLegacy ? LIST_OPERATORS : LIST_OPERATORS.filter(op =>
		['countIs', 'countNot', 'countLt', 'countGt', 'hasAnyValue', 'hasNoValue'].includes(op.id),
	);
	if (field === TASK_DATA_TYPE_FIELD_KEY) return TASK_DATA_TYPE_FILTER_OPERATORS;
	if (field === PLAIN_CHECKBOXES_FILTER_FIELD_KEY) return PLAIN_CHECKBOXES_FILTER_OPERATORS;
	if (field === 'blockedBy') return [...LIST_OPERATORS, ...BLOCKED_BY_DEPENDENCY_OPERATORS];
	if (field === 'blocking') return [...LIST_OPERATORS, ...BLOCKING_DEPENDENCY_OPERATORS];
	return isFilePropertyColumnKey(field) ? getFilePropertyOperators(type) : getOperatorsForType(type);
}

// ============================================================
// Main evaluation entry point
// ============================================================

/** Filter and sort an array of tasks using a FilterSet definition */
export interface ScopedFilterResult {
	/** Canonical tasks; projected values must never reach mutation or Runtime hydration. */
	tasks: IndexedTask[];
	timeScope: ReadonlyMap<string, TrackedOnTaskTime> | null;
}

export function evaluateFilterSet(
	filterSet: FilterSet,
	tasks: IndexedTask[],
	priorities?: { label: string }[],
	pinnedCache?: Pick<PinnedCache, 'isPinned'> | null,
	pipelines?: readonly Pipeline[],
	options?: FilterEvaluationOptions,
): IndexedTask[] {
	return evaluateFilterSetWithTimeScope(filterSet, tasks, priorities, pinnedCache, pipelines, options).tasks;
}

export function evaluateFilterSetWithTimeScope(
	filterSet: FilterSet,
	tasks: IndexedTask[],
	priorities?: { label: string }[],
	pinnedCache?: Pick<PinnedCache, 'isPinned'> | null,
	pipelines?: readonly Pipeline[],
	options?: FilterEvaluationOptions,
): ScopedFilterResult {
	const sorts = getFilterSortSpecs(filterSet);
	const context = createEvalContext(tasks, priorities, pinnedCache, pipelines, {
		sorts,
		dependencyState: filterSetUsesDependencyState(filterSet),
	}, options);
	const result = tasks.filter(task => matchesFilterSet(filterSet, task, context));
	const evaluation = context.trackedOnEvaluation;
	const timeScope = evaluation
		? new Map(result.map(task => [task.operonId, evaluation.evaluate(task).time]))
		: null;
	return { tasks: sortScopedFilterTasks(result, sorts, context), timeScope };
}

function sortScopedFilterTasks(tasks: IndexedTask[], sorts: FilterSortSpec[], context: EvalContext): IndexedTask[] {
	const evaluation = context.trackedOnEvaluation;
	if (!evaluation) return sortTasks(tasks, sorts, context.priorityRankMap, context.workflowStatusOrder, context.pinnedCache, context.projectSerialScopeResolver, context.filePropertyContext, context.getRepeatSkipDates);
	const originals = new Map<IndexedTask, IndexedTask>();
	const projected = tasks.map(task => {
		const time = evaluation.evaluate(task).time;
		const projection = withTaskTimeScope(task, time);
		originals.set(projection, task);
		return projection;
	});
	return sortTasks(projected, sorts, context.priorityRankMap, context.workflowStatusOrder, context.pinnedCache, context.projectSerialScopeResolver, context.filePropertyContext, context.getRepeatSkipDates)
		.map(task => originals.get(task) ?? task);
}

/** Sort a task list using a FilterSet definition without re-applying conditions. */
export function sortFilterTasks(
	filterSet: FilterSet,
	tasks: IndexedTask[],
	priorities?: { label: string }[],
	pinnedCache?: Pick<PinnedCache, 'isPinned'> | null,
	pipelines?: readonly Pipeline[],
	options?: FilterEvaluationOptions,
): IndexedTask[] {
	const sorts = getFilterSortSpecs(filterSet);
	const context = createEvalContext(tasks, priorities, pinnedCache, pipelines, { sorts }, options);
	return sortTasks(tasks, sorts, context.priorityRankMap, context.workflowStatusOrder, context.pinnedCache, context.projectSerialScopeResolver, context.filePropertyContext, context.getRepeatSkipDates);
}

/** Filter tasks using filter-set matching only, preserving the original input order. */
export function filterTasksOnly(
	filterSet: FilterSet,
	tasks: IndexedTask[],
	priorities?: { label: string }[],
	pinnedCache?: Pick<PinnedCache, 'isPinned'> | null,
	options?: FilterEvaluationOptions,
): IndexedTask[] {
	const context = createEvalContext(tasks, priorities, pinnedCache, undefined, {
		dependencyState: filterSetUsesDependencyState(filterSet),
	}, options);
	return tasks.filter(task => matchesFilterSet(filterSet, task, context));
}

/**
 * Filter, multi-sort, then build grouped results.
 * Tasks with no value for group keys land in the '' (empty) group, rendered last.
 */
export function evaluateFilterSetGrouped(
	filterSet: FilterSet,
	tasks: IndexedTask[],
	priorities?: { label: string }[],
	pinnedCache?: Pick<PinnedCache, 'isPinned'> | null,
	pipelines?: readonly Pipeline[],
	options?: FilterEvaluationOptions,
): GroupedFilterResults {
	const sorts = getFilterSortSpecs(filterSet);
	const context = createEvalContext(tasks, priorities, pinnedCache, pipelines, {
		sorts,
		groupBy: filterSet.groupBy,
		subgroupBy: filterSet.subgroupBy,
		dependencyState: filterSetUsesDependencyState(filterSet),
	}, options);
	const matchedTasks = tasks.filter(task => matchesFilterSet(filterSet, task, context));
	const sortedTasks = sortScopedFilterTasks(matchedTasks, sorts, context);
	return {
		...groupSortedFilterTasks(filterSet, sortedTasks, context),
		matchedTasks,
	};
}

export function groupFilterTasks(
	filterSet: FilterSet,
	tasks: IndexedTask[],
	priorities?: { label: string }[],
	pinnedCache?: Pick<PinnedCache, 'isPinned'> | null,
	pipelines?: readonly Pipeline[],
	options?: FilterEvaluationOptions,
): GroupedFilterResults {
	const sorts = getFilterSortSpecs(filterSet);
	const context = createEvalContext(tasks, priorities, pinnedCache, pipelines, {
		sorts,
		groupBy: filterSet.groupBy,
		subgroupBy: filterSet.subgroupBy,
	}, options);
	const sortedTasks = sortTasks(
		tasks,
		sorts,
		context.priorityRankMap,
		context.workflowStatusOrder,
		context.pinnedCache,
		context.projectSerialScopeResolver,
		context.filePropertyContext,
		context.getRepeatSkipDates,
	);
	return groupSortedFilterTasks(filterSet, sortedTasks, context);
}

function groupSortedFilterTasks(
	filterSet: FilterSet,
	sortedTasks: IndexedTask[],
	context: EvalContext,
): GroupedFilterResults {
	const groupBy = filterSet.groupBy!;
	const groupIsSuspended = isUnavailableFilePropertyGroupField(groupBy, context);
	if (groupIsSuspended) {
		return {
			totalCount: sortedTasks.length,
			renderItemCount: sortedTasks.length,
			groups: [],
			ungroupedTasks: sortedTasks,
			groupingSuspended: true,
			subgroupingSuspended: false,
		};
	}
	const configuredSubgroupBy = filterSet.subgroupBy;
	const subgroupIsSuspended = configuredSubgroupBy
		? isUnavailableFilePropertyGroupField(configuredSubgroupBy, context)
		: false;
	const subgroupBy = subgroupIsSuspended ? undefined : configuredSubgroupBy;
	const groupMap = new Map<string, IndexedTask[]>();
	const subgroupMaps = new Map<string, Map<string, IndexedTask[]>>();

	for (const task of sortedTasks) {
		const groupKeys = getTaskGroupKeys(task, groupBy, context);
		const subgroupKeys = subgroupBy ? getTaskGroupKeys(task, subgroupBy, context) : [];
		for (const groupKey of groupKeys) {
			if (!groupMap.has(groupKey)) groupMap.set(groupKey, []);
			groupMap.get(groupKey)!.push(task);

			if (subgroupBy) {
				if (!subgroupMaps.has(groupKey)) subgroupMaps.set(groupKey, new Map());
				const subgroupMap = subgroupMaps.get(groupKey)!;
				for (const subgroupKey of subgroupKeys) {
					if (!subgroupMap.has(subgroupKey)) subgroupMap.set(subgroupKey, []);
					subgroupMap.get(subgroupKey)!.push(task);
				}
			}
		}
	}

	const groups = [...groupMap.entries()]
		.sort(([a], [b]) => compareGroupKeys(a, b, groupBy, filterSet.groupOrder, context.priorityRankMap, context.workflowStatusOrder, context.projectSerialScopeResolver, context.filePropertyContext))
		.map(([key, groupTasks]) => {
			const subgroups = subgroupBy
				? [...(subgroupMaps.get(key)?.entries() ?? [])]
					.sort(([a], [b]) => compareGroupKeys(a, b, subgroupBy, filterSet.subgroupOrder, context.priorityRankMap, context.workflowStatusOrder, context.projectSerialScopeResolver, context.filePropertyContext))
					.map(([subgroupKey, subgroupTasks]) => ({
						key: subgroupKey,
						label: getTaskGroupLabel(subgroupKey, subgroupBy, context.projectSerialScopeResolver),
						count: subgroupTasks.length,
						tasks: subgroupTasks,
					}))
				: undefined;

			return {
				key,
				label: getTaskGroupLabel(key, groupBy, context.projectSerialScopeResolver),
				count: groupTasks.length,
				tasks: groupTasks,
				subgroups,
			};
		});

	return {
		totalCount: sortedTasks.length,
		renderItemCount: groups.reduce((total, group) => (
			total + (group.subgroups?.reduce((subtotal, subgroup) => subtotal + subgroup.tasks.length, 0)
				?? group.tasks.length)
		), 0),
		groups,
		groupingSuspended: false,
		subgroupingSuspended: subgroupIsSuspended,
	};
}

function isUnavailableFilePropertyGroupField(field: string, context: EvalContext): boolean {
	if (!field.startsWith('file.property:')) return false;
	return !isFilePropertyColumnKey(field)
		|| !context.filePropertyContext
		|| !context.filePropertyFields.has(field);
}

export function getTaskGroupKey(
	task: IndexedTask,
	groupBy: string,
	pinnedCache?: Pick<PinnedCache, 'isPinned'> | null,
	projectSerialScopeResolver?: ProjectSerialScopeFilterResolver | null,
): string {
	if (groupBy === 'checkbox') return task.checkbox;
	if (groupBy === 'description') return task.description;
	if (groupBy === 'pinned') return pinnedCache?.isPinned(task.operonId) ? 'true' : '';
	if (groupBy === 'happensOn') return getPrimaryHappensOnDateValue(task);
	if (groupBy === PROJECT_SERIAL_SCOPE_FILTER_FIELD) {
		return projectSerialScopeResolver?.resolve(task)?.scopeId ?? '';
	}
	const value = getTimeScopedFieldValues(task.fieldValues)[groupBy] ?? '';
	return groupBy === 'status' ? value.trim() : value;
}

const FILE_PROPERTY_GROUP_VALUE_PREFIX = '__file_property_value__:';
export const FILE_PROPERTY_UNSUPPORTED_GROUP_KEY = '__file_property_unsupported__';

function getTaskGroupKeys(task: IndexedTask, groupBy: string, context: EvalContext): string[] {
	if (!groupBy.startsWith('file.property:')) {
		return [getTaskGroupKey(task, groupBy, context.pinnedCache, context.projectSerialScopeResolver)];
	}
	if (!isFilePropertyColumnKey(groupBy) || !context.filePropertyContext) return [''];
	const field = context.filePropertyFields.get(groupBy);
	if (!field) return [''];
	const state = classifyFilePropertyCell(field, context.filePropertyContext.getCell(task, groupBy));
	if (state.kind === 'empty') return [''];
	if (state.kind === 'unsupported') return [FILE_PROPERTY_UNSUPPORTED_GROUP_KEY];
	const values = Array.isArray(state.value) ? normalizeRawListItems(state.value) : [state.value];
	const keys = values.map(value => `${FILE_PROPERTY_GROUP_VALUE_PREFIX}${encodeURIComponent(String(value))}`);
	return keys.length > 0 ? [...new Set(keys)] : [''];
}

function getTaskGroupLabel(
	key: string,
	field: string,
	projectSerialScopeResolver?: ProjectSerialScopeFilterResolver | null,
): string {
	if (!key) return field.startsWith('file.property:') ? '' : '(no value)';
	if (key === FILE_PROPERTY_UNSUPPORTED_GROUP_KEY) return '';
	if (key.startsWith(FILE_PROPERTY_GROUP_VALUE_PREFIX)) {
		try {
			const decoded = decodeURIComponent(key.slice(FILE_PROPERTY_GROUP_VALUE_PREFIX.length));
			return decoded.length > 0 ? decoded : '""';
		} catch {
			return '(unsupported value)';
		}
	}
	if (field === PROJECT_SERIAL_SCOPE_FILTER_FIELD) {
		return projectSerialScopeResolver?.getLabel(key) ?? key;
	}
	return key;
}

type FilterTruth = 'true' | 'false' | 'unknown';

function matchesFilterSet(filterSet: FilterSet, task: IndexedTask, context: EvalContext): boolean {
	return matchRootGroup(getRootGroup(filterSet), task, context) === 'true';
}

/** Match several groups against one snapshot. Tracking and invalid-week state are per group. */
export function prepareFilterGroupMatchers(
	tasks: IndexedTask[],
	pinned: Pick<PinnedCache, 'isPinned'> | null,
	options: FilterEvaluationOptions,
	canReadCondition: NonNullable<EvalContext['canReadCondition']>,
	shareConditions = false,
): (root: FilterGroup) => (task: IndexedTask) => FilterTruth {
	const contexts = new Map<boolean, EvalContext>();
	const byNode = new WeakMap<FilterSetCondition, WeakMap<IndexedTask, FilterTruth>>();
	const byValue = new Map<string, WeakMap<IndexedTask, FilterTruth>>();
	const conditionCache = (node: FilterSetCondition) => {
		let hits = byNode.get(node);
		if (!hits) {
			const key = conditionSignature(node);
			hits = byValue.get(key);
			if (!hits) byValue.set(key, hits = new WeakMap());
			byNode.set(node, hits);
		}
		return hits;
	};
	return root => {
		const dependencyState = root.children.some(nodeUsesDependencyState);
		let base = contexts.get(dependencyState);
		if (!base) {
			base = createEvalContext(tasks, undefined, pinned, undefined, { dependencyState }, options);
			contexts.set(dependencyState, base);
		}
		const context = { ...base, canReadCondition, conditionCache: shareConditions ? conditionCache : undefined };
		return task => matchRootGroup(root, task, context);
	};
}

function matchRootGroup(rootGroup: FilterGroup, task: IndexedTask, context: EvalContext): FilterTruth {
	context.hasInvalidWeekNumber ??= hasInvalidWeekNumber(rootGroup);
	if (context.hasInvalidWeekNumber) return 'unknown';
	if (context.trackedOnEvaluation === undefined) {
		context.trackedOnEvaluation = usesTrackedOn(rootGroup)
			? new TrackedOnFilterEvaluation(rootGroup, context.timeScopeTasks, context.today, DATE_OPERATORS.map(operator => operator.id),
				(op, date, value) => evaluateDateCondition(op, date, value, context),
				(node, candidate) => matchesFilterNode(node, candidate, context))
			: null;
	}
	if (context.trackedOnEvaluation) return context.trackedOnEvaluation.evaluate(task).truth;
	if (rootGroup.children.length === 0) return 'true';
	return matchesFilterGroup(rootGroup, task, context);
}

function getRootGroup(filterSet: FilterSet): FilterGroup {
	if (filterSet.rootGroup?.children) return filterSet.rootGroup;
	return {
		id: `derived_${filterSet.id}`,
		logic: filterSet.matchLogic,
		children: filterSet.conditions,
	};
}

function filterSetUsesDependencyState(filterSet: FilterSet): boolean {
	return getRootGroup(filterSet).children.some(nodeUsesDependencyState);
}

/** Stored fields whose changes can alter a trigger, including computed filter columns. */
export function automationTriggerFields(node: FilterNode, fields = new Set<string>()): Set<string> {
	if ('children' in node) {
		for (const child of node.children) automationTriggerFields(child, fields);
	} else if (nodeUsesDependencyState(node)) {
		for (const field of ['blockedBy', 'blocking', 'status', 'checkbox', 'dateCompleted', 'dateCancelled']) fields.add(field);
	} else if (node.fieldType === 'projectTree') fields.add('parentTask').add('description');
	else if (node.fieldType === 'projectSerialScope') fields.add('parentTask');
	else if (node.field === 'trackedOn') fields.add('trackers').add('parentTask');
	else if (node.field === 'happensOn') fields.add('dateDue').add('dateStarted').add('dateScheduled');
	else if (node.field === 'taskOccurrenceDate') fields.add('repeatOccurrenceDate');
	else fields.add(node.field);
	return fields;
}

export function automationFilterNeedsGraph(node: FilterNode): boolean {
	if (isFilterGroup(node)) return node.children.some(automationFilterNeedsGraph);
	return node.fieldType === 'projectTree' || node.fieldType === 'projectSerialScope'
		|| node.field === 'trackedOn' || nodeUsesDependencyState(node);
}

function nodeUsesDependencyState(node: FilterNode): boolean {
	if (isFilterGroup(node)) return node.children.some(nodeUsesDependencyState);
	return node.operator === 'hasActiveBlockers'
		|| node.operator === 'hasNoActiveBlockers'
		|| node.operator === 'isActivelyBlockingTasks'
		|| node.operator === 'isNotActivelyBlockingTasks';
}

function matchesFilterNode(node: FilterNode, task: IndexedTask, context: EvalContext): FilterTruth {
	if (isFilterGroup(node)) return matchesFilterGroup(node, task, context);
	const hits = context.conditionCache?.(node);
	const cached = hits?.get(task);
	if (cached) return cached;
	const result = context.canReadCondition && !context.canReadCondition(node, task) ? 'unknown'
		: node.field.startsWith('file.property:') ? evaluateFilePropertyCondition(node, task, context)
		: evaluateCondition(node, task, context);
	hits?.set(task, result);
	return result;
}

function matchesFilterGroup(group: FilterGroup, task: IndexedTask, context: EvalContext): FilterTruth {
	if (group.children.length === 0) return 'true';
	const orderedChildren = [...group.children].sort(compareFilterNodeCost);
	let sawUnknown = false;

	switch (group.logic) {
		case 'all':
			for (const child of orderedChildren) {
				const result = matchesFilterNode(child, task, context);
				if (result === 'false') return 'false';
				if (result === 'unknown') sawUnknown = true;
			}
			return sawUnknown ? 'unknown' : 'true';
		case 'any':
			for (const child of orderedChildren) {
				const result = matchesFilterNode(child, task, context);
				if (result === 'true') return 'true';
				if (result === 'unknown') sawUnknown = true;
			}
			return sawUnknown ? 'unknown' : 'false';
		case 'none':
			for (const child of orderedChildren) {
				const result = matchesFilterNode(child, task, context);
				if (result === 'true') return 'false';
				if (result === 'unknown') sawUnknown = true;
			}
			return sawUnknown ? 'unknown' : 'true';
		default: return 'true';
	}
}

function isFilterGroup(node: FilterNode): node is FilterGroup {
	return !!node && typeof node === 'object' && Array.isArray((node as FilterGroup).children);
}

function compareFilterNodeCost(a: FilterNode, b: FilterNode): number {
	return getFilterNodeCost(a) - getFilterNodeCost(b);
}

function getFilterNodeCost(node: FilterNode): number {
	if (isFilterGroup(node)) return 4;
	if (node.field === 'pinned' || node.fieldType === 'pinned') return 0;
	if (node.fieldType === 'checkbox') return 0;
	if (node.fieldType === 'date' || node.fieldType === 'datetime') return 1;
	if (node.fieldType === 'number') return 2;
	if (node.fieldType === 'list' || node.fieldType === 'tags') return 3;
	if (node.fieldType === 'projectTree') return 6;
	if (node.fieldType === 'folders') return 6;
	return 5;
}

export function getFilterSortSpecs(filterSet: FilterSet): FilterSortSpec[] {
	if (filterSet.sorts.length > 0) return filterSet.sorts;
	if (filterSet.sortBy) {
		return [{
			field: filterSet.sortBy,
			order: filterSet.sortOrder ?? 'asc',
		}];
	}
	return [];
}

// ============================================================
// Condition evaluation
// ============================================================

function evaluateCondition(cond: FilterSetCondition, task: IndexedTask, context: EvalContext): FilterTruth {
	const dependencyState = evaluateDependencyStateCondition(cond, task, context);
	if (dependencyState !== null) return toFilterTruth(dependencyState);
	if (cond.field === TASK_DATA_TYPE_FIELD_KEY) {
		return toFilterTruth(
			cond.fieldType === 'text'
			&& evaluateTaskDataTypeCondition(task, cond.operator, cond.value),
		);
	}
	if (cond.field === PLAIN_CHECKBOXES_FILTER_FIELD_KEY) {
		return toFilterTruth(
			cond.fieldType === 'checkbox'
			&& evaluatePlainCheckboxesCondition(task, cond.operator),
		);
	}
	const isDescriptionField = cond.field === 'description';
	const rawFieldValue = cond.field === 'taskOccurrenceDate'
		? readTaskOccurrenceDate(task, context.occurrenceDates)
		: isDescriptionField ? task.description : task.fieldValues[cond.field];
	const hasProperty = isDescriptionField
		? true
		: Object.prototype.hasOwnProperty.call(task.fieldValues, cond.field) === true;

	switch (cond.fieldType) {
		case 'date':
		case 'datetime':
			if (cond.field === 'happensOn') {
				return toFilterTruth(evaluateDateSetCondition(
					cond.operator,
					getHappensOnDateValues(task),
					cond.value ?? '',
					context,
				));
			}
			return toFilterTruth(evaluateDateCondition(
				cond.operator,
				rawFieldValue ?? '',
				cond.value ?? '',
				context,
				cond.fieldType,
			));

		case 'pinned':
			return toFilterTruth(evaluatePinnedCondition(cond.operator, task, context.pinnedCache));

		case 'projectTree':
			return toFilterTruth(evaluateProjectTreeCondition(
				cond.operator,
				task,
				cond.value ?? '',
				context,
			));

		case 'folders':
			return toFilterTruth(evaluateFolderCondition(
				cond.operator,
				task,
				cond.value ?? '',
				context,
			));

		case 'projectSerialScope':
			return toFilterTruth(evaluateProjectSerialScopeCondition(
				cond.operator,
				cond.value ?? '',
				cond.values ?? [],
				context.projectSerialScopeResolver?.resolve(task) ?? null,
			));

		case 'checkbox':
			return toFilterTruth(evaluateCheckboxCondition(cond.operator, task.checkbox));

		case 'text':
			return toFilterTruth(evaluateTextCondition(
				cond.operator,
				rawFieldValue,
				cond.value ?? '',
				hasProperty,
			));

		case 'number':
			return toFilterTruth(evaluateNumberCondition(
				cond.operator,
				rawFieldValue,
				cond.value ?? '',
				hasProperty,
			));

		case 'list':
			return toFilterTruth(evaluateListCondition(
				cond.operator,
				cond.field === 'taskGallery'
					? parseTaskMediaReferenceList(task.fieldValues[cond.field] ?? '')
					: parseListValue(task.fieldValues[cond.field] ?? ''),
				cond.value ?? '',
			));

		case 'tags':
			return toFilterTruth(evaluateListCondition(
				cond.operator,
				task.tags,
				cond.value ?? '',
			));

		default:
			if (cond.field === 'pinned') return toFilterTruth(evaluatePinnedCondition(cond.operator, task, context.pinnedCache));
			return 'true';
	}
}

function evaluateDependencyStateCondition(
	cond: FilterSetCondition,
	task: IndexedTask,
	context: EvalContext,
): boolean | null {
	if (cond.field === 'blockedBy') {
		const hasActiveBlockers = hasActiveDependencyBlockers(task, context);
		if (cond.operator === 'hasActiveBlockers') return hasActiveBlockers;
		if (cond.operator === 'hasNoActiveBlockers') return !hasActiveBlockers;
		return null;
	}
	if (cond.field === 'blocking') {
		const isActivelyBlocking = isTaskActivelyBlocking(task, context);
		if (cond.operator === 'isActivelyBlockingTasks') return isActivelyBlocking;
		if (cond.operator === 'isNotActivelyBlockingTasks') return !isActivelyBlocking;
	}
	return null;
}

function hasActiveDependencyBlockers(task: IndexedTask, context: EvalContext): boolean {
	const blockerIds = context.dependencyBlockerIdsByTaskId.get(task.operonId);
	if (!blockerIds || blockerIds.size === 0) return false;
	for (const blockerId of blockerIds) {
		if (!isDependencyBlockerResolved(
			context.dependencyTaskById.get(blockerId),
			context.dependencyPipelines,
			context.dependencyWorkflowStatusIdentityIndex,
		)) return true;
	}
	return false;
}

function isTaskActivelyBlocking(task: IndexedTask, context: EvalContext): boolean {
	if (isDependencyBlockerResolved(
		task,
		context.dependencyPipelines,
		context.dependencyWorkflowStatusIdentityIndex,
	)) return false;
	const targetIds = context.dependencyTargetIdsByTaskId.get(task.operonId);
	if (!targetIds || targetIds.size === 0) return false;
	for (const targetId of targetIds) {
		if (context.dependencyTaskById.has(targetId)) return true;
	}
	return false;
}

function toFilterTruth(value: boolean): FilterTruth {
	return value ? 'true' : 'false';
}

function evaluateFilePropertyCondition(
	cond: FilterSetCondition,
	task: IndexedTask,
	context: EvalContext,
): FilterTruth {
	if (!isFilePropertyColumnKey(cond.field)) return 'unknown';
	const field = context.filePropertyFields.get(cond.field);
	if (!field || !context.filePropertyContext) return 'unknown';
	const supportedOperators = getFilePropertyOperators(field.type);
	if (!supportedOperators.some(operator => operator.id === cond.operator)) return 'unknown';

	const cell = context.filePropertyContext.getCell(task, cond.field);
	const state = classifyFilePropertyCell(field, cell);
	if (cond.operator === 'propPresent') return toFilterTruth(cell.present);
	if (cond.operator === 'propMissing') return toFilterTruth(!cell.present);
	if (cond.operator === 'hasAnyValue') return toFilterTruth(state.kind !== 'empty');
	if (cond.operator === 'hasNoValue') return toFilterTruth(state.kind === 'empty');
	if (state.kind === 'unsupported') return 'false';
	if (state.kind === 'empty') return 'false';

	const target = cond.value ?? '';
	switch (field.type) {
		case 'checkbox':
			if (typeof state.value !== 'boolean') return 'unknown';
			return toFilterTruth(cond.operator === 'isTrue' ? state.value : !state.value);
		case 'number':
			if (typeof state.value !== 'number') return 'unknown';
			return toFilterTruth(evaluateTypedNumberCondition(cond.operator, state.value, target));
		case 'date':
		case 'datetime':
			if (typeof state.value !== 'string') return 'unknown';
			return toFilterTruth(evaluateDateCondition(cond.operator, state.value, target, context, field.type));
		case 'list':
		case 'tags':
			if (!Array.isArray(state.value)) return 'unknown';
			return toFilterTruth(evaluateListCondition(cond.operator, normalizeRawListItems(state.value), target));
		case 'text':
		default:
			if (typeof state.value !== 'string') return 'unknown';
			return toFilterTruth(evaluateTextCondition(cond.operator, state.value, target, cell.present));
	}
}

function evaluateTypedNumberCondition(op: string, value: number, target: string): boolean {
	const targetValue = Number(target);
	if (!Number.isFinite(targetValue)) return false;
	switch (op) {
		case 'eq': return value === targetValue;
		case 'neq': return value !== targetValue;
		case 'lt': return value < targetValue;
		case 'gt': return value > targetValue;
		case 'lte': return value <= targetValue;
		case 'gte': return value >= targetValue;
		case 'divisible': return targetValue !== 0 && value % targetValue === 0;
		case 'notDivisible': return targetValue !== 0 && value % targetValue !== 0;
		default: return false;
	}
}

function normalizeRawListItems(items: readonly (string | number | boolean | null)[]): string[] {
	return items
		.filter((item): item is string | number | boolean => item !== null)
		.map(item => String(item).trim());
}

// ============================================================
// Type-specific evaluators
// ============================================================

function evaluateCheckboxCondition(op: string, checkbox: string): boolean {
	switch (op) {
		case 'isOpen': return checkbox === 'open';
		case 'isDone': return checkbox === 'done';
		case 'isCancelled': return checkbox === 'cancelled';
		default: return false;
	}
}

function evaluatePinnedCondition(op: string, task: IndexedTask, pinnedCache?: Pick<PinnedCache, 'isPinned'> | null): boolean {
	switch (op) {
		case 'isPinned':
			return pinnedCache?.isPinned(task.operonId) ?? false;
		default:
			return false;
	}
}

function evaluateProjectTreeCondition(op: string, task: IndexedTask, target: string, context: EvalContext): boolean {
	switch (op) {
		case 'matchesTree':
			return resolveProjectTreeMatches(target, context).has(task.operonId);
		default:
			return false;
	}
}

/** Compile a condition whose result depends only on this indexed task. */
export function prepareLocalAutomationCondition(condition: FilterSetCondition): ((task: IndexedTask) => boolean) | null {
	const { field, fieldType, operator, value = '' } = condition;
	if (!getOperatorsForField(field, fieldType, true).some(option => option.id === operator)) return null;
	if (field === 'folders' && fieldType === 'folders') {
		const query = normalizeFolderQuery(value);
		return task => !!query && isFolderTreeMatch(getFolderPath(task.primary.filePath), query);
	}
	if (field === 'tags' && fieldType === 'tags') return task => evaluateListCondition(operator, task.tags, value);
	if (field === 'description' && fieldType === 'text') return task => evaluateTextCondition(operator, task.description, value, true);
	if (field === 'priority' && fieldType === 'text') return task => evaluateTextCondition(operator, task.fieldValues.priority, value,
		Object.prototype.hasOwnProperty.call(task.fieldValues, field) === true);
	return null;
}

function evaluateFolderCondition(op: string, task: IndexedTask, target: string, context: EvalContext): boolean {
	switch (op) {
		case 'isInFolderTree':
			return resolveFolderTreeMatches(target, context).has(task.operonId);
		default:
			return false;
	}
}

function evaluateProjectSerialScopeCondition(
	op: string,
	prefix: string,
	scopeIds: readonly string[],
	resolved: { scopeId: string; prefix: string } | null,
): boolean {
	const normalizedPrefix = prefix.trim().toLocaleLowerCase();
	switch (op) {
		case 'isAnyOf': return scopeIds.length > 0 && resolved !== null && scopeIds.includes(resolved.scopeId);
		case 'isNoneOf': return scopeIds.length > 0 && (resolved === null || !scopeIds.includes(resolved.scopeId));
		case 'startsWith': return normalizedPrefix.length > 0 && resolved !== null && resolved.prefix.toLocaleLowerCase().startsWith(normalizedPrefix);
		case 'doesNotStartWith': return normalizedPrefix.length > 0 && (resolved === null || !resolved.prefix.toLocaleLowerCase().startsWith(normalizedPrefix));
		case 'hasProjectSerialGroup': return resolved !== null;
		case 'hasNoProjectSerialGroup': return resolved === null;
		default: return false;
	}
}

function resolveProjectTreeMatches(query: string, context: EvalContext): Set<string> {
	const normalizedQuery = query.trim().toLowerCase();
	if (!normalizedQuery) return new Set<string>();

	const cached = context.projectTreeMatchCache.get(normalizedQuery);
	if (cached) return cached;

	const exactIdRoots: string[] = [];
	const partialRoots: string[] = [];
	for (const task of context.taskById.values()) {
		const taskId = task.operonId.toLowerCase();
		const description = task.description.toLowerCase();
		if (taskId === normalizedQuery) {
			exactIdRoots.push(task.operonId);
			continue;
		}
		if (taskId.includes(normalizedQuery) || description.includes(normalizedQuery)) {
			partialRoots.push(task.operonId);
		}
	}

	const rootIds = exactIdRoots.length > 0 ? exactIdRoots : partialRoots;
	const matches = new Set<string>();
	for (const rootId of rootIds) {
		matches.add(rootId);
		for (const descendantId of collectDescendantIds(rootId, context.childIdsByParentId)) {
			matches.add(descendantId);
		}
	}

	context.projectTreeMatchCache.set(normalizedQuery, matches);
	return matches;
}

function collectDescendantIds(rootId: string, childIdsByParentId: Map<string, string[]>): Set<string> {
	const descendants = new Set<string>();
	const stack = [...(childIdsByParentId.get(rootId) ?? [])];

	while (stack.length > 0) {
		const currentId = stack.pop()!;
		if (descendants.has(currentId)) continue;
		descendants.add(currentId);
		const childIds = childIdsByParentId.get(currentId) ?? [];
		for (const childId of childIds) {
			if (!descendants.has(childId)) stack.push(childId);
		}
	}

	return descendants;
}

function resolveFolderTreeMatches(query: string, context: EvalContext): Set<string> {
	const normalizedQuery = normalizeFolderQuery(query);
	if (!normalizedQuery) return new Set<string>();

	const cached = context.folderTreeMatchCache.get(normalizedQuery);
	if (cached) return cached;

	const matches = new Set<string>();
	for (const task of context.taskById.values()) {
		const folderPath = getFolderPath(task.primary.filePath);
		if (isFolderTreeMatch(folderPath, normalizedQuery)) {
			matches.add(task.operonId);
		}
	}

	context.folderTreeMatchCache.set(normalizedQuery, matches);
	return matches;
}

function stripOuterSlashes(path: string): string {
	let start = 0;
	let end = path.length;
	while (start < end && path[start] === '/') start++;
	while (end > start && path[end - 1] === '/') end--;
	return path.slice(start, end);
}

function normalizeFolderQuery(query: string): string {
	return stripOuterSlashes(query.replace(/\\/g, '/').trim()).toLowerCase();
}

function getFolderPath(filePath: string): string {
	const normalizedPath = stripOuterSlashes(filePath.replace(/\\/g, '/'));
	const lastSlashIndex = normalizedPath.lastIndexOf('/');
	if (lastSlashIndex === -1) return '';
	return normalizedPath.slice(0, lastSlashIndex).toLowerCase();
}

function isFolderTreeMatch(folderPath: string, normalizedQuery: string): boolean {
	if (!folderPath) return false;
	if (folderPath === normalizedQuery) return true;

	const queryLooksLikePath = normalizedQuery.includes('/');
	const segments = folderPath.split('/').filter(Boolean);
	let currentPath = '';

	for (const segment of segments) {
		currentPath = currentPath ? `${currentPath}/${segment}` : segment;
		if (queryLooksLikePath) {
			if (currentPath === normalizedQuery || currentPath.endsWith(`/${normalizedQuery}`)) {
				return true;
			}
			continue;
		}

		if (segment === normalizedQuery) return true;
	}

	return false;
}

function evaluateTextCondition(op: string, value: string | undefined, target: string, hasProperty: boolean): boolean {
	const rawValue = value ?? '';
	const v = rawValue.toLowerCase();
	const t = target.toLowerCase();
	switch (op) {
		case 'contains': return v.includes(t);
		case 'notContains': return !v.includes(t);
		case 'is': return v === t;
		case 'isNot': return v !== t;
		case 'startsWith': return v.startsWith(t);
		case 'endsWith': return v.endsWith(t);
		case 'hasAnyValue': return rawValue.trim() !== '';
		case 'hasNoValue': return rawValue.trim() === '';
		case 'propPresent': return hasProperty;
		case 'propMissing': return !hasProperty;
		default: return true;
	}
}

function evaluateNumberCondition(op: string, rawValue: string | undefined, target: string, hasProperty: boolean): boolean {
	const normalizedValue = rawValue ?? '';
	const hasValue = normalizedValue.trim() !== '';
	const num = parseFloat(normalizedValue);
	const tgt = parseFloat(target);

	switch (op) {
		case 'hasAnyValue': return hasValue;
		case 'hasNoValue': return !hasValue;
		case 'propPresent': return hasProperty;
		case 'propMissing': return !hasProperty;
		case 'eq': return hasValue && !isNaN(tgt) && num === tgt;
		case 'neq': return hasValue && !isNaN(tgt) && num !== tgt;
		case 'lt': return hasValue && !isNaN(tgt) && num < tgt;
		case 'gt': return hasValue && !isNaN(tgt) && num > tgt;
		case 'lte': return hasValue && !isNaN(tgt) && num >= tgt;
		case 'gte': return hasValue && !isNaN(tgt) && num <= tgt;
		case 'divisible': return hasValue && !isNaN(tgt) && tgt !== 0 && num % tgt === 0;
		case 'notDivisible': return hasValue && !isNaN(tgt) && tgt !== 0 && num % tgt !== 0;
		default: return true;
	}
}

function evaluateDateCondition(op: string, rawValue: string, target: string, { today, weekStart, weekNumbering }: Pick<EvalContext, 'today' | 'weekStart' | 'weekNumbering'>, type: 'date' | 'datetime' = 'date'): boolean {
	const hasValue = rawValue.trim() !== '';

	switch (op) {
		case 'hasAnyValue': return hasValue;
		case 'hasNoValue': return !hasValue;
		case 'dateIs': return rawValue === target;
		case 'before': return hasValue && rawValue < target;
		case 'after': return hasValue && rawValue > target;
	}
	if (!hasValue) return false;
	let value = rawValue;
	if (type === 'datetime') {
		const stored = rawValue.trim().replace(' ', 'T');
		if (getVaultPropertyDateError(stored, stored.length > 10)) return false;
		// Only an explicit timezone can put a stored timestamp on a different local day.
		if (/(?:Z|[+-]\d{2}:\d{2})$/u.test(stored)) {
			const timestamp = parseLocalTimestamp(stored);
			if (timestamp === null) return false;
			value = toLocalDate(new Date(timestamp));
		} else {
			value = stored.slice(0, 10);
		}
	}

	switch (op) {
		case 'isToday': return value === today;
		case 'notToday': return value !== today;
		case 'beforeToday': return value < today;
		case 'afterToday': return value > today;
		case 'exactlyDaysAgo': {
			const n = parseInt(target, 10);
			if (isNaN(n)) return false;
			return value === offsetDate(today, -n);
		}
		case 'exactlyDaysAway': {
			const n = parseInt(target, 10);
			if (isNaN(n)) return false;
			return value === offsetDate(today, n);
		}
		case 'underDaysAgo': {
			const n = parseInt(target, 10);
			if (isNaN(n)) return false;
			const threshold = offsetDate(today, -n);
			return value >= threshold && value < today;
		}
		case 'underDaysAway': {
			const n = parseInt(target, 10);
			if (isNaN(n)) return false;
			const threshold = offsetDate(today, n);
			return value > today && value <= threshold;
		}
		case 'overDaysAgo': {
			const n = parseInt(target, 10);
			if (isNaN(n)) return false;
			return value < offsetDate(today, -n);
		}
		case 'overDaysAway': {
			const n = parseInt(target, 10);
			if (isNaN(n)) return false;
			return value > offsetDate(today, n);
		}
		case 'lastWeek':
		case 'nextWeek':
		case 'thisWeek': {
			const offset = op === 'lastWeek' ? -1 : op === 'nextWeek' ? 1 : 0;
			const { start, end } = getWeekRange(today, weekStart, offset);
			const dateOnly = value.slice(0, 10);
			return dateOnly >= start && dateOnly <= end;
		}
		case 'thisMonth': {
			const dateOnly = value.slice(0, 10);
			return dateOnly.slice(0, 7) === today.slice(0, 7);
		}
		case 'lastMonth': {
			const { ym } = getMonthOffset(today, -1);
			return value.slice(0, 7) === ym;
		}
		case 'nextMonth': {
			const { ym } = getMonthOffset(today, 1);
			return value.slice(0, 7) === ym;
		}
		case 'dayOfWeekIs': {
			const d = new Date(value + 'T00:00:00');
			return d.getDay() === parseInt(target, 10);
		}
		case 'dayOfWeekNot': {
			const d = new Date(value + 'T00:00:00');
			return d.getDay() !== parseInt(target, 10);
		}
		case 'weekIs':
		case 'weekNot': {
			if (getVaultPropertyDateError(value, false)) return false;
			const matches = calendarRowWeekNumber(value, weekStart, weekNumbering) === Number(target);
			return op === 'weekIs' ? matches : !matches;
		}
		case 'monthIs': {
			const d = new Date(value + 'T00:00:00');
			return (d.getMonth() + 1) === parseInt(target, 10);
		}
		case 'monthNot': {
			const d = new Date(value + 'T00:00:00');
			return (d.getMonth() + 1) !== parseInt(target, 10);
		}
		default: return true;
	}
}

function evaluateDateSetCondition(op: string, values: string[], target: string, context: EvalContext): boolean {
	if (isWeekNumberOperator(op)) {
		const dates = values.map(value => value.trim()).filter(value => value && !getVaultPropertyDateError(value, false));
		const matches = dates.some(date => calendarRowWeekNumber(date, context.weekStart, context.weekNumbering) === Number(target));
		return dates.length > 0 && (op === 'weekIs' ? matches : !matches);
	}
	const normalizedValues = values
		.map(value => value.trim())
		.filter(Boolean);
	const hasAnyValue = normalizedValues.length > 0;

	switch (op) {
		case 'hasAnyValue': return hasAnyValue;
		case 'hasNoValue': return !hasAnyValue;
		case 'notToday':
		case 'dayOfWeekNot':
		case 'monthNot':
			return hasAnyValue && normalizedValues.every(value =>
				!evaluateDateCondition(getPositiveDateOperatorForNegative(op), value, target, context),
			);
		default:
			return normalizedValues.some(value => evaluateDateCondition(op, value, target, context));
	}
}

function getPositiveDateOperatorForNegative(op: string): string {
	switch (op) {
		case 'notToday': return 'isToday';
		case 'dayOfWeekNot': return 'dayOfWeekIs';
		case 'monthNot': return 'monthIs';
		default: return op;
	}
}

function getHappensOnDateValues(task: IndexedTask): string[] {
	return [
		task.fieldValues['dateStarted'] ?? '',
		task.fieldValues['dateScheduled'] ?? '',
		task.fieldValues['dateDue'] ?? '',
	];
}

function getPrimaryHappensOnDateValue(task: IndexedTask): string {
	return (task.fieldValues['dateScheduled'] ?? '').trim()
		|| (task.fieldValues['dateDue'] ?? '').trim()
		|| (task.fieldValues['dateStarted'] ?? '').trim();
}

function evaluateListCondition(op: string, items: string[], target: string): boolean {
	const t = target.toLowerCase();
	const count = items.length;

	switch (op) {
		case 'anyContains': return items.some(i => i.toLowerCase().includes(t));
		case 'anyStartsWith': return items.some(i => i.toLowerCase().startsWith(t));
		case 'anyEndsWith': return items.some(i => i.toLowerCase().endsWith(t));
		case 'noneContain': return items.every(i => !i.toLowerCase().includes(t));
		case 'noneStartWith': return items.every(i => !i.toLowerCase().startsWith(t));
		case 'noneEndWith': return items.every(i => !i.toLowerCase().endsWith(t));
		case 'allAre': return count > 0 && items.every(i => i.toLowerCase() === t);
		case 'allContain': return count > 0 && items.every(i => i.toLowerCase().includes(t));
		case 'countIs': return count === parseInt(target, 10);
		case 'countNot': return count !== parseInt(target, 10);
		case 'countLt': return count < parseInt(target, 10);
		case 'countGt': return count > parseInt(target, 10);
		case 'hasAnyValue': return count > 0;
		case 'hasNoValue': return count === 0;
		default: return true;
	}
}

// ============================================================
// Sort
// ============================================================

function sortTasks(
	tasks: IndexedTask[],
	sorts: FilterSortSpec[],
	priorityRankMap: Record<string, number> | null | undefined,
	workflowStatusOrder: WorkflowStatusOrderIndex,
	pinnedCache?: Pick<PinnedCache, 'isPinned'> | null,
	projectSerialScopeResolver?: ProjectSerialScopeFilterResolver | null,
	filePropertyContext?: FilePropertyQueryContext | null,
	getRepeatSkipDates?: RepeatSkipDateResolver,
): IndexedTask[] {
	return sortTasksBySpecs(tasks, sorts, {
		priorityRankMap,
		workflowStatusOrder,
		isTaskPinned: pinnedCache ? taskId => pinnedCache.isPinned(taskId) : undefined,
		projectSerialScopeResolver,
		filePropertyContext,
		getRepeatSkipDates,
	});
}

export function sortTasksBySpecs(
	tasks: IndexedTask[],
	sorts: FilterSortSpec[],
	context: TaskSortContext & {
		priorityRankMap?: Record<string, number> | null;
		workflowStatusOrder?: WorkflowStatusOrderIndex;
	} = {},
): IndexedTask[] {
	if (sorts.length === 0) return tasks;
	const prepared = prepareTaskSortContext(sorts, context);
	const priorityRankMap = prepared.priorityRankMap;
	const workflowStatusOrder = prepared.workflowStatusOrder;
	const filePropertyFields = new Map(
		(context.filePropertyContext?.fields ?? []).map(field => [field.key, field] as const),
	);
	const filePropertyStateCache = new WeakMap<IndexedTask, Map<string, FilePropertyValueState>>();
	const occurrenceDates = new WeakMap<IndexedTask, string>();

	return [...tasks].sort((a, b) => {
		for (const sort of sorts) {
			const cmp = compareTaskBySortSpec(a, b, sort, priorityRankMap, workflowStatusOrder, context.isTaskPinned, context.projectSerialScopeResolver, context.filePropertyContext, filePropertyFields, filePropertyStateCache, occurrenceDates);
			if (cmp !== 0) return cmp;
		}
		return 0;
	});
}

export function prepareTaskSortContext(
	sorts: readonly FilterSortSpec[],
	context: TaskSortContext & {
		priorityRankMap?: Record<string, number> | null;
		workflowStatusOrder?: WorkflowStatusOrderIndex;
	} = {},
): PreparedTaskSortContext {
	const needsPriorityOrder = sorts.some(sort => sort.field === 'priority');
	const needsWorkflowOrder = sorts.some(sort => sort.field === 'status');
	return {
		...context,
		priorityRankMap: context.priorityRankMap
			?? (needsPriorityOrder ? buildPriorityRankMap(context.priorities) : null),
		workflowStatusOrder: context.workflowStatusOrder
			?? (needsWorkflowOrder
				? buildWorkflowStatusOrderIndex(context.pipelines ?? [])
				: EMPTY_WORKFLOW_STATUS_ORDER),
	};
}

function compareTaskBySortSpec(
	a: IndexedTask,
	b: IndexedTask,
	sort: FilterSortSpec,
	priorityRankMap: Record<string, number> | null | undefined,
	workflowStatusOrder: WorkflowStatusOrderIndex,
	isTaskPinned?: (taskId: string) => boolean,
	projectSerialScopeResolver?: ProjectSerialScopeFilterResolver | null,
	filePropertyContext?: FilePropertyQueryContext | null,
	filePropertyFields?: ReadonlyMap<string, FilePropertyFieldDescriptor>,
	filePropertyStateCache?: WeakMap<IndexedTask, Map<string, FilePropertyValueState>>,
	occurrenceDates = new WeakMap<IndexedTask, string>(),
): number {
	const asc = sort.order !== 'desc';
	if (sort.field.startsWith('file.property:')) {
		return compareFilePropertyTasks(a, b, sort, filePropertyContext, filePropertyFields, filePropertyStateCache);
	}
	if (sort.field === 'status') {
		return compareWorkflowStatusValues(
			getTimeScopedFieldValues(a.fieldValues)['status'],
			getTimeScopedFieldValues(b.fieldValues)['status'],
			workflowStatusOrder,
			{
				direction: asc ? 'asc' : 'desc',
				empty: 'last',
			},
		);
	}
	let cmp = 0;

	if (sort.field === 'taskOccurrenceDate') {
		cmp = readTaskOccurrenceDate(a, occurrenceDates).localeCompare(readTaskOccurrenceDate(b, occurrenceDates));
	} else if (sort.field === 'checkbox') {
		const order: Record<string, number> = { open: 0, done: 1, cancelled: 2 };
		cmp = (order[a.checkbox] ?? 0) - (order[b.checkbox] ?? 0);
	} else if (sort.field === 'description') {
		cmp = a.description.localeCompare(b.description, undefined, { sensitivity: 'base' });
	} else if (sort.field === 'pinned') {
		const aPinned = isTaskPinned?.(a.operonId) ? 0 : 1;
		const bPinned = isTaskPinned?.(b.operonId) ? 0 : 1;
		cmp = aPinned - bPinned;
	} else if (sort.field === 'happensOn') {
		cmp = getPrimaryHappensOnDateValue(a).localeCompare(getPrimaryHappensOnDateValue(b));
	} else if (sort.field === PROJECT_SERIAL_SCOPE_FILTER_FIELD) {
		const aValue = projectSerialScopeResolver?.resolve(a)?.label ?? '';
		const bValue = projectSerialScopeResolver?.resolve(b)?.label ?? '';
		cmp = aValue.localeCompare(bValue, undefined, { sensitivity: 'base' });
	} else if (sort.field === 'priority' && priorityRankMap) {
		const aRank = priorityRankMap[normalizePriorityValue(getTimeScopedFieldValues(a.fieldValues)['priority'] ?? '')] ?? 999;
		const bRank = priorityRankMap[normalizePriorityValue(getTimeScopedFieldValues(b.fieldValues)['priority'] ?? '')] ?? 999;
		cmp = aRank - bRank;
	} else {
		const aVal = getTimeScopedFieldValues(a.fieldValues)[sort.field] ?? '';
		const bVal = getTimeScopedFieldValues(b.fieldValues)[sort.field] ?? '';
		cmp = (sort.field === 'duration' || sort.field === 'totalDuration') && (getTaskTimeScope(a) || getTaskTimeScope(b))
			? Number(aVal || 0) - Number(bVal || 0) : aVal.localeCompare(bVal);
	}

	return asc ? cmp : -cmp;
}

function compareFilePropertyTasks(
	a: IndexedTask,
	b: IndexedTask,
	sort: FilterSortSpec,
	context?: FilePropertyQueryContext | null,
	fields?: ReadonlyMap<string, FilePropertyFieldDescriptor>,
	stateCache?: WeakMap<IndexedTask, Map<string, FilePropertyValueState>>,
): number {
	if (!isFilePropertyColumnKey(sort.field) || !context) return 0;
	const field = fields?.get(sort.field) ?? context.fields.find(candidate => candidate.key === sort.field);
	if (!field) return 0;
	const resolveState = (task: IndexedTask): FilePropertyValueState => {
		const byField = stateCache?.get(task);
		const cached = byField?.get(sort.field);
		if (cached) return cached;
		const state = classifyFilePropertyCell(field, context.getCell(task, sort.field));
		if (stateCache) {
			const next = byField ?? new Map<string, FilePropertyValueState>();
			next.set(sort.field, state);
			if (!byField) stateCache.set(task, next);
		}
		return state;
	};
	const aState = resolveState(a);
	const bState = resolveState(b);
	const aRank = getFilePropertyStateRank(aState);
	const bRank = getFilePropertyStateRank(bState);
	if (aRank !== bRank) return aRank - bRank;
	if (aState.kind !== 'valid' || bState.kind !== 'valid') return 0;
	let comparison = compareValidFilePropertyValues(field, aState.value, bState.value);
	if (sort.order === 'desc') comparison = -comparison;
	return comparison;
}

function getFilePropertyStateRank(state: FilePropertyValueState): number {
	if (state.kind === 'valid') return 0;
	if (state.kind === 'unsupported') return 1;
	return 2;
}

function compareValidFilePropertyValues(
	field: FilePropertyFieldDescriptor,
	a: Exclude<FilePropertyValueState, { kind: 'empty' | 'unsupported' }>['value'],
	b: Exclude<FilePropertyValueState, { kind: 'empty' | 'unsupported' }>['value'],
): number {
	if (field.type === 'number' && typeof a === 'number' && typeof b === 'number') return a - b;
	if (field.type === 'checkbox' && typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
	if ((field.type === 'date' || field.type === 'datetime') && typeof a === 'string' && typeof b === 'string') {
		return (parseLocalTimestamp(a) ?? 0) - (parseLocalTimestamp(b) ?? 0);
	}
	const aText = Array.isArray(a) ? a.map(item => String(item)).join('; ') : String(a);
	const bText = Array.isArray(b) ? b.map(item => String(item)).join('; ') : String(b);
	return aText.localeCompare(bText, undefined, { numeric: field.type === 'date' || field.type === 'datetime', sensitivity: 'base' });
}

function compareGroupKeys(
	a: string,
	b: string,
	field: string,
	order: 'asc' | 'desc' | undefined,
	priorityRankMap: Record<string, number> | null | undefined,
	workflowStatusOrder: WorkflowStatusOrderIndex,
	projectSerialScopeResolver?: ProjectSerialScopeFilterResolver | null,
	filePropertyContext?: FilePropertyQueryContext | null,
): number {
	if (field.startsWith('file.property:')) {
		return compareFilePropertyGroupKeys(a, b, field, order, filePropertyContext);
	}
	if (field === 'status') {
		return compareWorkflowStatusValues(a, b, workflowStatusOrder, {
			direction: order === 'desc' ? 'desc' : 'asc',
			empty: 'last',
		});
	}
	if (a === '') return 1;
	if (b === '') return -1;
	if (field === PROJECT_SERIAL_SCOPE_FILTER_FIELD) {
		const aLabel = projectSerialScopeResolver?.getLabel(a) ?? a;
		const bLabel = projectSerialScopeResolver?.getLabel(b) ?? b;
		const cmp = aLabel.localeCompare(bLabel, undefined, { sensitivity: 'base' });
		return order === 'desc' ? -cmp : cmp;
	}
	let cmp: number;
	if (field === 'priority' && priorityRankMap) {
		cmp = (priorityRankMap[normalizePriorityValue(a)] ?? 999) - (priorityRankMap[normalizePriorityValue(b)] ?? 999);
	} else if (field === 'pinned') {
		const aPinned = a === 'true' ? 0 : 1;
		const bPinned = b === 'true' ? 0 : 1;
		cmp = aPinned - bPinned;
	} else {
		cmp = a.localeCompare(b);
	}
	return order === 'desc' ? -cmp : cmp;
}

function compareFilePropertyGroupKeys(
	a: string,
	b: string,
	fieldKey: string,
	order: 'asc' | 'desc' | undefined,
	context?: FilePropertyQueryContext | null,
): number {
	const rank = (key: string): number => {
		if (key === '') return 2;
		if (key === FILE_PROPERTY_UNSUPPORTED_GROUP_KEY) return 1;
		return 0;
	};
	const aRank = rank(a);
	const bRank = rank(b);
	if (aRank !== bRank) return aRank - bRank;
	if (aRank !== 0) return 0;
	const field = context?.fields.find(candidate => candidate.key === fieldKey);
	const aLabel = getTaskGroupLabel(a, fieldKey);
	const bLabel = getTaskGroupLabel(b, fieldKey);
	let comparison: number;
	if (field?.type === 'number') {
		comparison = Number(aLabel) - Number(bLabel);
	} else if (field?.type === 'checkbox') {
		comparison = Number(aLabel === 'true') - Number(bLabel === 'true');
	} else if (field?.type === 'date' || field?.type === 'datetime') {
		comparison = (parseLocalTimestamp(aLabel) ?? 0) - (parseLocalTimestamp(bLabel) ?? 0);
	} else {
		comparison = aLabel.localeCompare(bLabel, undefined, {
			sensitivity: 'base',
		});
	}
	return order === 'desc' ? -comparison : comparison;
}

// ============================================================
// Helpers
// ============================================================

/** Split a semicolon-separated list value string into individual items */
function parseListValue(raw: string): string[] {
	if (!raw.trim()) return [];
	return raw.split(';').map(s => s.trim()).filter(s => s.length > 0);
}

/** Offset a YYYY-MM-DD date string by N days */
function offsetDate(dateStr: string, days: number): string {
	const d = new Date(dateStr + 'T00:00:00');
	d.setDate(d.getDate() + days);
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function getWeekRange(today: string, weekStart: OperonSettings['calendarWeekStart'], weekOffset: number): { start: string; end: string } {
	const weekday = new Date(today + 'T00:00:00').getDay();
	const daysSinceStart = daysSinceWeekStart(weekday, weekStart);
	const start = offsetDate(today, weekOffset * 7 - daysSinceStart);
	return { start, end: offsetDate(start, 6) };
}

/** Get YYYY-MM string for a month offset from today (0 = this month, -1 = last, +1 = next) */
function getMonthOffset(today: string, monthOffset: number): { ym: string } {
	const d = new Date(today + 'T00:00:00');
	d.setMonth(d.getMonth() + monthOffset, 1);
	const pad = (n: number) => String(n).padStart(2, '0');
	return { ym: `${d.getFullYear()}-${pad(d.getMonth() + 1)}` };
}

function createEvalContext(
	tasks: IndexedTask[],
	priorities?: { label: string }[],
	pinnedCache?: Pick<PinnedCache, 'isPinned'> | null,
	pipelines?: readonly Pipeline[],
	orderRequirements: {
		sorts?: readonly FilterSortSpec[];
		groupBy?: string;
		subgroupBy?: string;
		dependencyState?: boolean;
	} = {},
	options?: FilterEvaluationOptions,
): EvalContext {
	const taskById = new Map<string, IndexedTask>();
	const childIdsByParentId = new Map<string, string[]>();
	for (const task of tasks) {
		taskById.set(task.operonId, task);
		const parentId = (task.fieldValues['parentTask'] ?? '').trim();
		if (!parentId) continue;
		const existing = childIdsByParentId.get(parentId);
		if (existing) {
			existing.push(task.operonId);
		} else {
			childIdsByParentId.set(parentId, [task.operonId]);
		}
	}

	const orderFields = new Set([
		...(orderRequirements.sorts ?? []).map(sort => sort.field),
		orderRequirements.groupBy ?? '',
		orderRequirements.subgroupBy ?? '',
	]);
	const dependencyTasks = orderRequirements.dependencyState
		? options?.dependencyTasks ?? tasks
		: [];
	const dependencyTaskById = new Map<string, IndexedTask>(
		dependencyTasks.map(task => [task.operonId, task]),
	);
	const dependencyBlockerIdsByTaskId = new Map<string, Set<string>>();
	const dependencyTargetIdsByTaskId = new Map<string, Set<string>>();
	for (const dependencyTask of dependencyTasks) {
		for (const targetId of parseListValue(dependencyTask.fieldValues['blocking'] ?? '')) {
			addDependencyIndexValue(dependencyTargetIdsByTaskId, dependencyTask.operonId, targetId);
			addDependencyIndexValue(dependencyBlockerIdsByTaskId, targetId, dependencyTask.operonId);
		}
		for (const blockerId of parseListValue(dependencyTask.fieldValues['blockedBy'] ?? '')) {
			addDependencyIndexValue(dependencyBlockerIdsByTaskId, dependencyTask.operonId, blockerId);
			addDependencyIndexValue(dependencyTargetIdsByTaskId, blockerId, dependencyTask.operonId);
		}
	}
	const dependencyPipelines = orderRequirements.dependencyState
		? [...(pipelines ?? options?.pipelines ?? [])]
		: [];
	return {
		getRepeatSkipDates: options?.getRepeatSkipDates,
		occurrenceDates: new WeakMap(),
		today: options?.today ?? localToday(),
		weekStart: options?.weekStart ?? 'monday',
		weekNumbering: options?.weekNumbering,
		trackedOnEvaluation: undefined,
		timeScopeTasks: options?.timeScopeTasks ?? options?.projectSerialScopeTasks ?? options?.dependencyTasks ?? tasks,
		priorityRankMap: orderFields.has('priority') ? buildPriorityRankMap(priorities) : null,
		workflowStatusOrder: orderFields.has('status')
			? buildWorkflowStatusOrderIndex(pipelines ?? [])
			: EMPTY_WORKFLOW_STATUS_ORDER,
		pinnedCache: pinnedCache ?? null,
		taskById,
		childIdsByParentId,
		dependencyTaskById,
		dependencyBlockerIdsByTaskId,
		dependencyTargetIdsByTaskId,
		dependencyPipelines,
		dependencyWorkflowStatusIdentityIndex: buildWorkflowStatusIdentityIndex(dependencyPipelines),
		projectTreeMatchCache: new Map<string, Set<string>>(),
		folderTreeMatchCache: new Map<string, Set<string>>(),
		projectSerialScopeResolver: options?.projectSerialScopes
			? createProjectSerialScopeFilterResolver(options.projectSerialScopes, options.projectSerialScopeTasks ?? tasks)
			: null,
		filePropertyContext: options?.filePropertyContext ?? null,
		filePropertyFields: new Map(
			(options?.filePropertyContext?.fields ?? []).map(field => [field.key, field] as const),
		),
	};
}

function addDependencyIndexValue(
	index: Map<string, Set<string>>,
	key: string,
	value: string,
): void {
	const normalizedKey = key.trim();
	const normalizedValue = value.trim();
	if (!normalizedKey || !normalizedValue) return;
	const values = index.get(normalizedKey);
	if (values) {
		values.add(normalizedValue);
	} else {
		index.set(normalizedKey, new Set([normalizedValue]));
	}
}

function buildPriorityRankMap(priorities?: { label: string }[]): Record<string, number> | null {
	if (!priorities || priorities.length === 0) return null;
	const priorityRankMap: Record<string, number> = {};
	priorities.forEach((priority, index) => {
		priorityRankMap[normalizePriorityValue(priority.label)] = index;
	});
	return priorityRankMap;
}

function readTaskOccurrenceDate(task: IndexedTask, cache: WeakMap<IndexedTask, string>): string {
	let date = cache.get(task);
	if (date === undefined) {
		date = getTaskOccurrenceDate(task.fieldValues);
		cache.set(task, date);
	}
	return date;
}
