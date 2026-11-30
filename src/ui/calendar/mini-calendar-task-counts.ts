import type { OperonIndexer } from '../../indexer/indexer';
import { getTaskDisplayTitle } from '../../core/task-display-title';
import type { IndexedTask } from '../../types/fields';
import { getTaskHappensTodayPriority, getTaskOverdueDate } from '../task-search-box-integration';
import { miniCalendarDate, miniCalendarDay, miniCalendarWeekStart } from './mini-calendar-scroll';

export type MiniCalendarTaskSource = Pick<OperonIndexer, 'getAllTasks' | 'getTask' | 'subscribeIndexReconciliation'>;
export const dotKinds = ['overdue', 'today', 'planned'] as const;
export const taskKinds = ['finished', ...dotKinds] as const;
type Kind = typeof taskKinds[number];
export type TaskCounts = Record<Kind, number>;
const empty = (): TaskCounts => ({ finished: 0, overdue: 0, today: 0, planned: 0 });

/** Each task contributes at most one date in each category. Keep its old contribution for removals. */
export class MiniCalendarTaskCounts {
	private readonly byDay = new Map<string, TaskCounts>();
	private readonly byId = new Map<string, Partial<Record<Kind, string>>>();
	// A task listed on an earlier date can also be due or scheduled today.
	private readonly additionalTodayIds = new Set<string>();
	private readonly listDateById = new Map<string, string>();
	private readonly idsByListDate = new Map<string, Set<string>>();
	private today = '';

	constructor(private readonly source: MiniCalendarTaskSource) {}

	reset(today: string): void {
		this.today = today;
		this.byDay.clear();
		this.additionalTodayIds.clear();
		this.listDateById.clear();
		this.idsByListDate.clear();
		this.byId.clear();
		for (const task of this.source.getAllTasks()) this.replace(task.operonId, task);
	}

	update(ids: readonly string[]): boolean {
		let changed = false;
		for (const id of ids) {
			if (this.replace(id, this.source.getTask(id))) changed = true;
		}
		return changed;
	}

	private replace(id: string, task?: IndexedTask): boolean {
		const previous = this.listDateById.get(id);
		const fields = task?.fieldValues;
		const dates = task?.checkbox === 'open' ? [fields?.dateScheduled, fields?.dateDue]
			.map(value => value?.trim()).filter((value): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/u.test(value)
				&& value >= '0001-01-01' && miniCalendarDate(miniCalendarDay(value)) === value) : [];
		const first = dates.sort()[0];
		const alsoToday = first !== this.today && dates.includes(this.today);
		const todayMembershipChanged = this.additionalTodayIds.has(id) !== alsoToday;
		if (alsoToday) this.additionalTodayIds.add(id);
		else this.additionalTodayIds.delete(id);
		if (first !== previous) {
			if (previous) {
				const ids = this.idsByListDate.get(previous)!;
				ids.delete(id);
				if (!ids.size) this.idsByListDate.delete(previous);
				this.listDateById.delete(id);
			}
			if (first) {
				const ids = this.idsByListDate.get(first) ?? new Set<string>();
				ids.add(id);
				this.idsByListDate.set(first, ids);
				this.listDateById.set(id, first);
			}
		}
		const before = this.byId.get(id);
		const after: Partial<Record<Kind, string>> = {};
		if (task?.checkbox === 'done') {
			const completed = task.fieldValues.dateCompleted?.trim() ?? '';
			if (/^\d{4}-\d{2}-\d{2}$/u.test(completed)) after.finished = completed;
		} else if (task?.checkbox === 'open') {
			const overdue = getTaskOverdueDate(task, this.today);
			if (overdue) after.overdue = overdue;
			if (getTaskHappensTodayPriority(task, this.today)) after.today = this.today;
			const scheduled = task.fieldValues.dateScheduled?.trim() ?? '';
			if (/^\d{4}-\d{2}-\d{2}$/u.test(scheduled) && scheduled > this.today) after.planned = scheduled;
		}

		let changed = false;
		for (const kind of taskKinds) {
			const oldDate = before?.[kind], newDate = after[kind];
			if (oldDate === newDate) continue;
			changed = true;
			if (oldDate) {
				const counts = this.byDay.get(oldDate)!;
				counts[kind]--;
				if (!taskKinds.some(key => counts[key])) this.byDay.delete(oldDate);
			}
			if (newDate) {
				const counts = this.byDay.get(newDate) ?? empty();
				counts[kind]++;
				this.byDay.set(newDate, counts);
			}
		}
		if (changed) {
			if (taskKinds.some(kind => after[kind])) this.byId.set(id, after);
			else this.byId.delete(id);
		}
		return changed || first !== previous || todayMembershipChanged;
	}

	tasks(date: string, days: number, fileTitle: boolean): IndexedTask[] {
		const ids = new Set<string>();
		const first = miniCalendarDay(date);
		for (let offset = 0; offset < days; offset++) {
			const day = miniCalendarDate(first + offset);
			for (const id of this.idsByListDate.get(day) ?? []) ids.add(id);
			if (day === this.today) for (const id of this.additionalTodayIds) ids.add(id);
		}
		const tasks = Array.from(ids, id => this.source.getTask(id)).filter((task): task is IndexedTask => !!task);
		return tasks.sort((a, b) => this.listDateById.get(a.operonId)!.localeCompare(this.listDateById.get(b.operonId)!)
			|| getTaskDisplayTitle(a, fileTitle).localeCompare(getTaskDisplayTitle(b, fileTitle))
			|| a.operonId.localeCompare(b.operonId));
	}

	day(date: string): TaskCounts { return this.byDay.get(date) ?? empty(); }

	week(date: string, start: 'sunday' | 'monday'): TaskCounts {
		const first = miniCalendarWeekStart(miniCalendarDay(date), start);
		const total = empty();
		for (let i = 0; i < 7; i++) {
			const counts = this.byDay.get(miniCalendarDate(first + i));
			if (counts) for (const kind of taskKinds) total[kind] += counts[kind];
		}
		return total;
	}
}
