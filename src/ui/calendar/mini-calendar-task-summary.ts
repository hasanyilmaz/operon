import { calendarRowWeekNumber, weekMondayOffset } from '../../core/calendar-row-week';
import { miniCalendarDate, miniCalendarDay, miniCalendarWeekStart } from './mini-calendar-scroll';
import { getCurrentLang, t } from '../../core/i18n';
import { TASK_DATE_TONE_OVERDUE_COLOR, TASK_DATE_TONE_TODAY_COLOR } from '../../core/task-date-tone';
import type { MiniCalendarOptions } from './mini-calendar';
import { calendarNavigationLabels } from './calendar-month-picker';
import { MiniCalendarTaskCounts, dotKinds, taskKinds, type MiniCalendarTaskSource, type TaskCounts } from './mini-calendar-task-counts';

const cells = 'button[data-date-key]:enabled, button[data-week-date]:enabled';

/** Owned by one open standalone panel. Pointer targets are independent of the calendar's persistent date. */
export class MiniCalendarTaskSummary {
	readonly counts: MiniCalendarTaskCounts;
	private readonly unsubscribe: () => void;
	private pointer: HTMLButtonElement | null = null;
	private keyboard: HTMLButtonElement | null = null;
	private footer: HTMLElement | null = null;
	private options: MiniCalendarOptions | null = null;
	private idleDate = '';
	private today: string;
	private lastSummary = '';
	private compactDay: string | null = null;

	constructor(private readonly root: HTMLElement, source: MiniCalendarTaskSource, today: string, clock: () => Date,
		private readonly onTasksChanged?: () => void) {
		this.today = today;
		this.counts = new MiniCalendarTaskCounts(source, clock);
		this.counts.reset(today);
		this.unsubscribe = source.subscribeIndexReconciliation(event => {
			if (event.kind === 'full') this.counts.reset(this.today);
			else if (!this.counts.update(event.affectedOperonIds)) { this.onTasksChanged?.(); return; }
			this.refresh();
			this.onTasksChanged?.();
		});
		root.setCssProps({ '--operon-mini-overdue': TASK_DATE_TONE_OVERDUE_COLOR, '--operon-mini-today': TASK_DATE_TONE_TODAY_COLOR });
		root.addEventListener('pointerover', this.onPointer);
		root.addEventListener('pointerout', this.onPointer);
		root.addEventListener('pointermove', this.onPointer);
		root.addEventListener('focusin', this.onFocus);
		root.addEventListener('focusout', this.onFocus);
	}

	configure(options: MiniCalendarOptions): void {
		this.options = options;
		if (this.today !== options.today) {
			this.today = options.today;
			this.counts.reset(this.today);
			this.refresh();
		}
	}

	mount(date: string): void {
		this.pointer = this.keyboard = null;
		this.idleDate = date;
		this.lastSummary = '';
		this.footer = this.root.createDiv({ cls: 'operon-mini-task-footer', attr: { 'aria-live': 'off' } });
		this.draw();
	}

	selectCompactDay(day: string | null): void {
		this.compactDay = day;
		this.draw();
	}

	reference(date: string): void {
		this.idleDate = date;
		this.draw();
	}

	private cell(target: EventTarget | null): HTMLButtonElement | null {
		const button = (target as Element | null)?.closest?.<HTMLButtonElement>(cells);
		return button && this.root.contains(button) ? button : null;
	}

	private readonly onPointer = (event: PointerEvent): void => {
		if (this.options?.compact || event.pointerType !== 'mouse') return;
		const next = this.cell(event.type === 'pointerout' ? event.relatedTarget : event.target);
		if (this.pointer === next) return;
		this.pointer = next;
		if (next) this.keyboard = null;
		this.draw();
	};

	private readonly onFocus = (event: FocusEvent): void => {
		const button = this.cell(event.type === 'focusout' ? event.relatedTarget : event.target);
		this.keyboard = button?.matches(':focus-visible') ? button : null;
		if (this.keyboard) this.pointer = null;
		this.draw();
	};

	private values(button: HTMLButtonElement): TaskCounts {
		return button.dataset.weekDate
			? this.counts.week(button.dataset.weekDate, this.options!.weekStart)
			: this.counts.day(button.dataset.dateKey!);
	}

	readonly decorate = (button: HTMLButtonElement): void => {
		const values = this.values(button);
		// Overdue and Late share a single red dot, even when both have tasks.
		const visible = dotKinds.filter(kind => values[kind] || (kind === 'overdue' && values.late));
		const mask = visible.join(' ');
		if ((button.dataset.taskKinds ?? '') === mask) return;
		button.dataset.taskKinds = mask;
		button.querySelector('.operon-mini-task-dots')?.remove();
		if (!mask) return;
		const dots = button.createSpan({ cls: 'operon-mini-task-dots', attr: { 'aria-hidden': 'true' } });
		for (const kind of visible) dots.createSpan('is-' + kind);
	};

	refresh(): void {
		this.counts.sampleClock();
		if (!this.options) return;
		this.root.querySelectorAll<HTMLButtonElement>(cells).forEach(this.decorate);
		this.draw();
	}

	private draw(): void {
		if (!this.footer || !this.options || !this.idleDate) return;
		const target = this.pointer?.isConnected ? this.pointer : this.keyboard?.isConnected ? this.keyboard : null;
		const dayDate = this.options.compact ? this.compactDay : target?.dataset.dateKey;
		const weekStart = this.options.weekStart;
		// Week buttons identify their row by its Monday, regardless of the configured first day.
		const weekDate = (this.options.compact ? undefined : target?.dataset.weekDate) ?? (dayDate ? undefined : miniCalendarDate(
			miniCalendarWeekStart(miniCalendarDay(this.idleDate), weekStart) + weekMondayOffset(weekStart),
		));
		const values = weekDate ? this.counts.week(weekDate, weekStart) : this.counts.day(dayDate!);
		const signature = [weekDate, dayDate, ...taskKinds.map(kind => values[kind])].join('/');
		this.footer.setAttribute('aria-live', this.keyboard && !this.pointer ? 'polite' : 'off');
		if (signature === this.lastSummary) return;
		this.lastSummary = signature;
		this.footer.empty();
		const bar = this.footer.createDiv({ cls: 'operon-mini-task-bar', attr: { 'aria-hidden': 'true' } });
		for (const kind of taskKinds) {
			if (!values[kind]) continue;
			const part = bar.createSpan('is-' + kind);
			part.style.flexGrow = String(values[kind]);
			part.style.backgroundSize = (100 / values[kind]) + '% 100%';
		}
		const line = this.footer.createDiv('operon-mini-task-summary');
		const scope = weekDate
			? t('taskEditor', 'repeatFreqWeek') + ' ' + (this.options.weekNote?.describe(weekDate).label ?? calendarRowWeekNumber(weekDate, 'monday'))
			: calendarNavigationLabels(dayDate!, this.options.dateDisplayFormat, this.options.locale).date;
		const name = line.createSpan({ cls: 'operon-mini-task-scope', text: scope });
		name.ariaLabel = scope;
		const lang = getCurrentLang();
		const labels = {
			finished: t('calendar', 'finished'),
			overdue: t('calendar', 'overdue'),
			late: t('calendar', 'miniCalendarLate'),
			today: new Intl.RelativeTimeFormat(lang, { numeric: 'auto' }).format(0, 'day')
				.replace(/^./u, first => first.toLocaleUpperCase(lang)),
			planned: t('calendar', 'timeTrackerGridLane_planned'),
		};
		for (const kind of taskKinds) {
			if (!values[kind]) continue;
			const metric = line.createSpan('operon-mini-task-metric');
			if (kind === 'late') metric.title = t('calendar', 'miniCalendarLateDescription');
			metric.createSpan({ cls: 'operon-mini-task-label', text: labels[kind] });
			metric.createEl('b', { cls: 'is-' + kind, text: String(values[kind]) });
		}
		if (!taskKinds.some(kind => values[kind])) line.createSpan({ text: t('calendar', 'noMatchingTasks') });
	}

	dispose(): void {
		this.unsubscribe();
		this.root.removeEventListener('pointerover', this.onPointer);
		this.root.removeEventListener('pointerout', this.onPointer);
		this.root.removeEventListener('pointermove', this.onPointer);
		this.root.removeEventListener('focusin', this.onFocus);
		this.root.removeEventListener('focusout', this.onFocus);
		this.footer?.remove();
	}
}
