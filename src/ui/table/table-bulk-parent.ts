import type { IndexedTask } from '../../types/fields';

/** Exclude selected tasks, their descendants, and ambiguous/cyclic ancestry. */
export function bulkParentCandidates(tasks: readonly IndexedTask[], selectedIds: readonly string[]): IndexedTask[] {
	const selected = new Set(selectedIds);
	const byId = new Map(tasks.map(task => [task.operonId, task]));
	return tasks.filter(task => {
		const seen = new Set<string>();
		let id = task.operonId;
		while (id) {
			if (selected.has(id) || seen.has(id)) return false;
			seen.add(id);
			const current = byId.get(id);
			if (!current) return false;
			id = (current.fieldValues.parentTask ?? '').trim();
		}
		return true;
	});
}
