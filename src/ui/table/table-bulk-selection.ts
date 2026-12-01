/** Selection is keyed by task identity, not rendered row: a task may have several row occurrences. */
export class TableBulkSelection {
	private readonly selected = new Set<string>();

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
		for (const id of ids) this.set(id, selected);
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
	}
}
