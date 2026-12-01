import { isValidOperonId } from '../../core/id-generator';
import type { TaskEditorDeleteSourceLocator } from '../../systems/task-editor-delete-plan';
import type { OperonIndexer } from '../../indexer/indexer';
import { parseDependencyIdList } from '../../core/dependency-graph';

export function snapshotTableBulkDeleteTasks(indexer: OperonIndexer): TableBulkDeleteTask[] {
	return indexer.getAllTasks().map(task => ({
		id: task.operonId,
		locator: task.primary.format === 'yaml'
			? { representation: 'file', filePath: task.primary.filePath }
			: { representation: 'inline', filePath: task.primary.filePath, lineNumber: task.primary.lineNumber },
		parentId: (task.fieldValues.parentTask ?? '').trim() || null,
		blockingIds: parseDependencyIdList(task.fieldValues.blocking),
		blockedByIds: parseDependencyIdList(task.fieldValues.blockedBy),
		duplicate: indexer.hasDuplicateOperonIdConflict(task.operonId),
	}));
}

/** Snapshot from the authoritative task index, not from the filtered table. */
export interface TableBulkDeleteTask {
	readonly id: string;
	readonly locator: TaskEditorDeleteSourceLocator;
	readonly parentId: string | null;
	readonly blockingIds?: readonly string[];
	readonly blockedByIds?: readonly string[];
	readonly duplicate: boolean;
}

export interface TableBulkDeletePlan {
	readonly selectedIds: readonly string[];
	/** Includes inline tasks removed because their containing file will be trashed. */
	readonly removedIds: readonly string[];
	readonly collateralIds: readonly string[];
	readonly orphanedIds: readonly string[];
	readonly dependencyIds: readonly string[];
	readonly trashedFiles: readonly string[];
}

/**
 * Calculate the effects to display before confirmation. This is a preview only:
 * callers must revalidate both source contents and the index before mutation.
 */
export function planTableBulkDelete(
	selectedIds: Iterable<string>,
	tasks: readonly TableBulkDeleteTask[],
): TableBulkDeletePlan | null {
	const selected = new Set(selectedIds);
	if (selected.size === 0 || [...selected].some(id => !isValidOperonId(id))) return null;
	const byId = new Map<string, TableBulkDeleteTask>();
	for (const task of tasks) {
		if (!isValidOperonId(task.id) || !task.locator.filePath.trim() || task.duplicate || byId.has(task.id)) return null;
		if (task.locator.representation === 'inline'
			&& (!Number.isInteger(task.locator.lineNumber) || task.locator.lineNumber < 0)) return null;
		byId.set(task.id, task);
	}
	if ([...selected].some(id => !byId.has(id))) return null;
	const files = new Set<string>();
	for (const id of selected) {
		const task = byId.get(id);
		if (!task) return null;
		if (task.locator.representation === 'file') files.add(task.locator.filePath);
	}
	const removed = new Set(selected);
	for (const task of tasks) {
		if (files.has(task.locator.filePath)) removed.add(task.id);
	}
	const ordered = (values: Iterable<string>): string[] => [...values].sort((a, b) => a.localeCompare(b));
	return {
		selectedIds: ordered(selected),
		removedIds: ordered(removed),
		collateralIds: ordered([...removed].filter(id => !selected.has(id))),
		orphanedIds: ordered(tasks.filter(task => !removed.has(task.id) && task.parentId !== null && removed.has(task.parentId)).map(task => task.id)),
		dependencyIds: ordered(tasks.filter(task => !removed.has(task.id)
			&& [...(task.blockingIds ?? []), ...(task.blockedByIds ?? [])].some(id => removed.has(id))).map(task => task.id)),
		trashedFiles: ordered(files),
	};
}
