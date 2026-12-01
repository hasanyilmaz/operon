export function selectedDescendantAncestorIds(
	tasks: readonly { operonId: string; fieldValues: { parentTask?: string | null } }[],
	selectedIds: readonly string[],
): Set<string> {
	const parents = new Map(tasks.map(task => [task.operonId, (task.fieldValues.parentTask ?? '').trim()]));
	const ancestors = new Set<string>();
	for (const id of selectedIds) {
		const visited = new Set([id]);
		let parent = parents.get(id);
		while (parent && !visited.has(parent) && parents.has(parent)) {
			visited.add(parent);
			ancestors.add(parent);
			parent = parents.get(parent);
		}
	}
	return ancestors;
}

/** Selection is keyed by task identity, not rendered row: a task may have several row occurrences. */
export class TableBulkSelection {
	private readonly selected = new Set<string>();
	private anchorKey: string | null = null;

	has(id: string): boolean {
		return this.selected.has(id);
	}

	get size(): number {
		return this.selected.size;
	}

	ids(): string[] {
		return [...this.selected];
	}

	set(id: string, selected: boolean): void {
		if (!id) return;
		if (selected) this.selected.add(id);
		else this.selected.delete(id);
	}

	setVisible(ids: Iterable<string>, selected: boolean): void {
		this.anchorKey = null;
		for (const id of ids) this.set(id, selected);
	}

	selectRow(rows: readonly { key: string; id: string }[], key: string, selected: boolean, range: boolean): void {
		const end = rows.findIndex(row => row.key === key);
		if (end < 0) return;
		const start = range && this.anchorKey !== null ? rows.findIndex(row => row.key === this.anchorKey) : -1;
		if (start < 0) {
			this.set(rows[end].id, selected);
			this.anchorKey = key;
			return;
		}
		for (const row of rows.slice(Math.min(start, end), Math.max(start, end) + 1)) this.set(row.id, selected);
	}

	visibleState(ids: Iterable<string>): 'none' | 'some' | 'all' {
		const visible = new Set([...ids].filter(Boolean));
		if (visible.size === 0) return 'none';
		let count = 0;
		for (const id of visible) if (this.selected.has(id)) count++;
		if (count === 0) return 'none';
		return count === visible.size ? 'all' : 'some';
	}

	clear(): void {
		this.selected.clear();
		this.anchorKey = null;
	}
}
