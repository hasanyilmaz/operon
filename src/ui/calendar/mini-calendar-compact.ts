import { weekMondayOffset } from '../../core/calendar-row-week';
import { t } from '../../core/i18n';
import type { IndexedTask } from '../../types/fields';
import type { SidebarTaskRows } from '../sidebar-task-rows';
import { renderMiniCalendarWeek, type MiniCalendarOptions } from './mini-calendar';
import { miniCalendarDate, miniCalendarDay, miniCalendarWeekStart } from './mini-calendar-scroll';
import type { MiniCalendarTaskSummary } from './mini-calendar-task-summary';

export interface MiniCalendarCompactControls {
	saveMode(value: boolean): Promise<void>;
	rows: Pick<SidebarTaskRows, 'create' | 'update'>;
	activeTracker(): string | null;
	cleanupMenus(root: HTMLElement): void;
}

/** One mounted week, with a selection shared by the list, header, and summary. */
export class MiniCalendarCompactWeek {
	private readonly grid: HTMLElement;
	private readonly list: HTMLElement;
	private readonly first: string;
	private readonly monday: string;
	private readonly rows = new Map<string, HTMLElement>();
	private lastTap: HTMLElement | null = null;
	private touch = false;

	constructor(container: HTMLElement, options: MiniCalendarOptions,
		private readonly summary: MiniCalendarTaskSummary, private readonly controls: MiniCalendarCompactControls,
		private readonly displayFileTitle: () => boolean, private readonly select: (day: string | null, monday: string) => void,
		private day: string | null) {
		const firstDay = miniCalendarWeekStart(miniCalendarDay(options.dateKey), options.weekStart);
		this.first = miniCalendarDate(firstDay);
		this.monday = miniCalendarDate(firstDay + weekMondayOffset(options.weekStart));
		const [year, month, date] = this.first.split('-').map(Number);
		const start = new Date(0);
		start.setFullYear(year, month - 1, date);
		start.setHours(12, 0, 0, 0);
		this.grid = container.createDiv('operon-calendar-sidebar-month-grid operon-mini-compact-week');
		this.grid.classList.toggle('has-week-numbers', options.showWeekNumbers);
		renderMiniCalendarWeek(this.grid, start, options, true);
		this.list = container.createDiv('operon-pinned-sidebar-list operon-mini-compact-list');
		this.grid.addEventListener('pointerover', event => {
			if (event.pointerType === 'mouse') this.selectCell(event);
		});
		this.grid.addEventListener('pointerdown', event => {
			this.touch = event.pointerType === 'touch' || event.pointerType === 'pen';
			if (!this.touch) this.lastTap = null;
		});
		this.grid.addEventListener('keydown', event => {
			this.touch = false;
			this.lastTap = null;
			if (event.key === 'ArrowDown') {
				event.preventDefault();
				this.list.querySelector<HTMLElement>('.operon-pinned-sidebar-desc')?.focus();
			}
		});
		this.list.addEventListener('keydown', event => {
			if (event.key === 'ArrowUp') {
				event.preventDefault();
				this.grid.querySelector<HTMLElement>('button[aria-pressed="true"]')?.focus();
			}
		});
		this.grid.addEventListener('focusin', event => {
			if (!this.touch) this.selectCell(event);
		});
		this.grid.addEventListener('click', event => {
			const button = this.selectCell(event);
			if (this.touch && event.detail > 0 && button && this.lastTap !== button) {
				event.preventDefault();
				event.stopPropagation();
				this.lastTap = button;
			} else this.lastTap = null;
			this.touch = false;
		}, true);
		this.updateSelection();
	}

	private selectCell(event: Event): HTMLElement | null {
		const cell = (event.target as Element).closest<HTMLElement>('button:enabled');
		if (!cell || !this.grid.contains(cell)) return null;
		const day = cell.dataset.dateKey ?? null;
		if (day !== this.day) {
			this.day = day;
			this.updateSelection();
			this.list.scrollTop = 0;
		}
		return cell;
	}

	private updateSelection(): void {
		for (const cell of Array.from(this.grid.querySelectorAll<HTMLElement>('button'))) {
			const selected = this.day ? cell.dataset.dateKey === this.day : !!cell.dataset.weekDate;
			cell.classList.toggle('is-anchor', selected);
			cell.setAttribute('aria-pressed', String(selected));
		}
		this.select(this.day, this.monday);
		this.summary.selectCompactDay(this.day);
		this.refresh();
	}

	refresh(): void {
		const tasks = this.summary.counts.tasks(this.day ?? this.first, this.day ? 1 : 7, this.displayFileTitle());
		const ids = new Set(tasks.map(task => task.operonId));
		for (const [id, row] of this.rows) {
			if (ids.has(id)) continue;
			this.controls.cleanupMenus(row);
			row.remove();
			this.rows.delete(id);
		}
		if (!tasks.length) {
			if (!this.list.firstChild) this.list.createDiv({ cls: 'operon-pinned-sidebar-empty', text: t('calendar', 'noMatchingTasks') });
			return;
		}
		this.list.querySelector('.operon-pinned-sidebar-empty')?.remove();
		const tracker = this.controls.activeTracker();
		tasks.forEach((task: IndexedTask, index) => {
			let row = this.rows.get(task.operonId);
			if (row) this.controls.rows.update(row, task, tracker);
			else {
				row = this.controls.rows.create(this.list, task, tracker);
				this.rows.set(task.operonId, row);
			}
			if (this.list.children[index] !== row) this.list.insertBefore(row, this.list.children[index] ?? null);
		});
	}

	dispose(): void { this.controls.cleanupMenus(this.list); }
}
