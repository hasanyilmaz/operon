import { planTableBulkDelete, type TableBulkDeletePlan, type TableBulkDeleteTask } from './table-bulk-delete-plan';

export interface TableBulkDeleteResult {
	readonly deletedIds: readonly string[];
	readonly remainingIds: readonly string[];
	readonly outcome: 'committed' | 'changed' | 'partial';
}

/**
 * Serial guarded single-task transactions, not one atomic transaction. All tasks
 * in files to be trashed are individually deleted first, so their references and
 * surviving children receive the same cleanup as an ordinary task deletion.
 */
export async function executeTableBulkDelete(
	confirmed: TableBulkDeletePlan,
	backend: {
		refreshAll(): Promise<boolean>;
		snapshot(): readonly TableBulkDeleteTask[];
		refreshFile(path: string): Promise<string | null>;
		backup(paths: readonly string[]): Promise<ReadonlyMap<string, string> | null>;
		deleteOne(id: string, expectedContent: string, expectedRelations: readonly string[]): Promise<boolean>;
	},
): Promise<TableBulkDeleteResult> {
	const deletedIds: string[] = [];
	const finish = (outcome: TableBulkDeleteResult['outcome']): TableBulkDeleteResult => ({
		deletedIds,
		remainingIds: confirmed.removedIds.filter(id => !deletedIds.includes(id)),
		outcome,
	});
	try {
	if (!await backend.refreshAll()) return finish('changed');
	const original = backend.snapshot();
	const fresh = planTableBulkDelete(confirmed.selectedIds, original);
	if (!fresh || JSON.stringify(fresh) !== JSON.stringify(confirmed)) return finish('changed');
	const targets = confirmed.removedIds.map(id => original.find(task => task.id === id));
	if (targets.some(task => !task)) return finish('changed');
	const affectedIds = new Set([...confirmed.removedIds, ...confirmed.orphanedIds, ...confirmed.dependencyIds]);
	const backupPaths = [...new Set(original.filter(task => affectedIds.has(task.id)).map(task => task.locator.filePath))];
	const backup = await backend.backup(backupPaths);
	if (!backup) return finish('changed');
	const touchedPaths = new Set<string>();
	const ordered = targets.filter((task): task is TableBulkDeleteTask => !!task)
		.sort((a, b) => Number(a.locator.representation === 'file') - Number(b.locator.representation === 'file'));
	for (const target of ordered) {
		const content = await backend.refreshFile(target.locator.filePath);
		if (content === null || (!touchedPaths.has(target.locator.filePath) && backup.get(target.locator.filePath) !== content)) return finish(deletedIds.length ? 'partial' : 'changed');
		touchedPaths.add(target.locator.filePath);
		const current = backend.snapshot();
		const task = current.find(candidate => candidate.id === target.id);
		const relationships = (snapshot: readonly TableBulkDeleteTask[]): string[] => snapshot
			.filter(candidate => candidate.id !== target.id && !deletedIds.includes(candidate.id))
			.flatMap(candidate => [
				...(candidate.parentId === target.id ? [`parent:${candidate.id}`] : []),
				...((candidate.blockingIds ?? []).includes(target.id) ? [`blocking:${candidate.id}`] : []),
				...((candidate.blockedByIds ?? []).includes(target.id) ? [`blockedBy:${candidate.id}`] : []),
			]).sort((a, b) => a.localeCompare(b));
		if (JSON.stringify(relationships(current)) !== JSON.stringify(relationships(original))) {
			return finish(deletedIds.length ? 'partial' : 'changed');
		}
		if (!task || task.duplicate || task.locator.filePath !== target.locator.filePath
			|| task.locator.representation !== target.locator.representation
			|| (task.locator.representation === 'file' && current.some(candidate => candidate.id !== task.id && candidate.locator.filePath === task.locator.filePath))) {
			return finish(deletedIds.length ? 'partial' : 'changed');
		}
		if (!await backend.deleteOne(target.id, content, relationships(current))) return finish(deletedIds.length ? 'partial' : 'changed');
		deletedIds.push(target.id);
	}
	return finish('committed');
	} catch (error) {
		console.error('Operon: bulk deletion stopped', error);
		return finish(deletedIds.length ? 'partial' : 'changed');
	}
}
