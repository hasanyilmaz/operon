import { calendarRowWeekNumber, daysSinceWeekStart, weekMondayOffset, weekStartDay, type WeekNumbering, type WeekStart } from '../../core/calendar-row-week';
import { setIcon } from 'obsidian';
import { t } from '../../core/i18n';
import type { DateDisplayFormat } from '../../types/settings';
import { bindOperonHoverTooltip } from '../operon-hover-tooltip';
import { setAccessibleLabelWithoutTooltip } from '../accessibility-label';
import { calendarMonthTarget, calendarNavigationLabels } from './calendar-month-picker';

export interface CalendarDateNavigationOptions {
	dateKey: string;
	locale: string | undefined;
	dateDisplayFormat: DateDisplayFormat;
	sidebar: boolean;
	onToday: () => void;
	onChooseMonth: (anchor: HTMLButtonElement) => void;
}

export interface MiniCalendarOptions extends Omit<CalendarDateNavigationOptions, 'sidebar'> {
	today: string;
	selectedDate?: string;
	boundedDates?: boolean;
	compact?: boolean;
	onToggleCompact?: () => void;
	decorateTaskCell?: (button: HTMLButtonElement) => void;
	weekStart: WeekStart;
	showWeekNumbers: boolean;
	weekNumbering?: WeekNumbering;
	onShiftMonth: (delta: number) => void;
	onSelectDate: (dateKey: string) => void;
	weekNote?: { describe: (monday: string) => { label: string; description: string }; select: (monday: string) => void };
}

export function shiftCalendarMonth(dateKey: string, delta: number, bounded = false): string {
	const date = parseDateKey(dateKey);
	if (!date) return dateKey;
	if (bounded) {
		const [year, month] = dateKey.split('-').map(Number);
		const index = year * 12 + month - 1 + delta;
		const nextYear = Math.floor(index / 12);
		if (nextYear < 1 || nextYear > 9999) return dateKey;
		return calendarMonthTarget(dateKey, nextYear, index % 12);
	}
	const target = new Date(date.getFullYear(), date.getMonth() + delta, 1, 12);
	const targetKey = calendarMonthTarget(formatDateKey(date).padStart(10, '0'), target.getFullYear(), target.getMonth());
	target.setDate(Number(targetKey.slice(-2)));
	return formatDateKey(target);
}

export function renderCalendarDateNavigation(container: HTMLElement, options: CalendarDateNavigationOptions) {
	const labels = calendarNavigationLabels(options.dateKey, options.dateDisplayFormat, options.locale);
	const group = container.createDiv('operon-calendar-date-navigation');
	group.classList.toggle('is-year-first', labels.yearFirst);
	const year = group.createEl('button', { text: labels.year, cls: 'operon-calendar-toolbar-button operon-calendar-year-button', attr: {
		type: 'button', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', 'aria-label': `${t('buttons', 'choose')}: ${labels.full}`,
	} });
	const date = group.createEl('button', { text: labels.date, cls: `operon-calendar-toolbar-button operon-calendar-date-button${options.sidebar ? ' operon-calendar-sidebar-month-nav-today' : ''}`, attr: { type: 'button', 'aria-label': labels.full } });
	if (!labels.yearFirst) group.insertBefore(date, year);
	bindOperonHoverTooltip(date, { content: t('calendar', 'mobileGoToToday'), taskColor: null });
	bindOperonHoverTooltip(year, { content: labels.full, taskColor: null });
	date.addEventListener('click', () => { options.onToday(); });
	year.addEventListener('click', event => {
		event.preventDefault();
		event.stopPropagation();
		options.onChooseMonth(year);
	});
	return { update(dateKey: string, week?: { label: string; year: string }) {
		const next = calendarNavigationLabels(dateKey, options.dateDisplayFormat, options.locale);
		year.textContent = week?.year ?? next.year;
		date.textContent = week?.label ?? next.date;
		const yearDescription = week ? week.label + ', ' + week.year : next.full;
		setAccessibleLabelWithoutTooltip(year, `${t('buttons', 'choose')}: ${yearDescription}`);
		setAccessibleLabelWithoutTooltip(date, week?.label ?? next.full);
		bindOperonHoverTooltip(year, { content: yearDescription, taskColor: null });
	} };
}

export function renderMiniCalendar(container: HTMLElement, options: MiniCalendarOptions): void {
	renderMiniCalendarMonth(container.createDiv('operon-calendar-sidebar-month'), options);
}

export function renderMiniCalendarMonth(container: HTMLElement, options: MiniCalendarOptions) {
	const anchorDate = options.dateKey;
	const anchorDateObject = parseDateKey(anchorDate) ?? parseDateKey(options.today);
	if (!anchorDateObject) return;
	if (options.boundedDates) {
		const [year, month, day] = anchorDate.split('-').map(Number);
		anchorDateObject.setFullYear(year, month - 1, day);
	}
	const navigation = renderMiniCalendarHeader(container, options);
	const showWeekNumbers = options.showWeekNumbers;
	const grid = container.createDiv('operon-calendar-sidebar-month-grid');
	grid.classList.toggle('has-week-numbers', showWeekNumbers);
	const monthStart = new Date(anchorDateObject.getFullYear(), anchorDateObject.getMonth(), 1, 12, 0, 0, 0);
	if (options.boundedDates) monthStart.setFullYear(anchorDateObject.getFullYear(), anchorDateObject.getMonth(), 1);
	const monthStartWeekday = monthStart.getDay();
	const weekStartOffset = daysSinceWeekStart(monthStartWeekday, options.weekStart);
	const gridStart = new Date(monthStart);
	gridStart.setDate(gridStart.getDate() - weekStartOffset);

	for (let weekIndex = 0; weekIndex < 6; weekIndex++) {
		const weekStartDate = new Date(gridStart);
		weekStartDate.setDate(gridStart.getDate() + weekIndex * 7);
		renderMiniCalendarWeek(grid, weekStartDate, options);
	}
	return navigation;
}

export function renderMiniCalendarHeader(container: HTMLElement, options: MiniCalendarOptions) {
	const navRow = container.createDiv('operon-calendar-sidebar-month-nav');
	const previous = options.compact ? t('calendar', 'previousWeek') : t('calendar', 'previousMonth');
	const next = options.compact ? t('calendar', 'nextWeek') : t('calendar', 'nextMonth');
	createToolbarIconButton(navRow, ['step-back'], () => options.onShiftMonth(-1), previous, previous, 'operon-calendar-sidebar-month-nav-button');
	const navigation = renderCalendarDateNavigation(navRow, { ...options, sidebar: true });
	if (options.onToggleCompact) {
		navRow.addClass('has-compact-toggle');
		const label = options.compact ? t('calendar', 'miniCalendarExpand') : t('calendar', 'miniCalendarCollapse');
		const button = createToolbarIconButton(navRow, [options.compact ? 'calendar-days' : 'calendar-range'],
			options.onToggleCompact, label, label, 'operon-calendar-sidebar-month-nav-button operon-mini-compact-toggle');
		button.setAttribute('aria-pressed', String(!!options.compact));
	}
	createToolbarIconButton(navRow, ['step-forward'], () => options.onShiftMonth(1), next, next, 'operon-calendar-sidebar-month-nav-button');
	const showWeekNumbers = options.showWeekNumbers;
	const weekdayRow = container.createDiv('operon-calendar-sidebar-month-weekdays');
	weekdayRow.classList.toggle('has-week-numbers', showWeekNumbers);
	if (showWeekNumbers) {
		weekdayRow.createDiv({
			text: 'W',
			cls: 'operon-calendar-sidebar-month-weeknum-header',
		});
	}
	const weekdayFormatter = new Intl.DateTimeFormat(options.locale, { weekday: 'short' });
	const firstWeekday = weekStartDay(options.weekStart);
	for (let offset = 0; offset < 7; offset++) {
		const weekdayIndex = (firstWeekday + offset) % 7;
		const weekdayDate = new Date(2026, 2, 1 + weekdayIndex);
		const weekdayLabel = weekdayFormatter.format(weekdayDate).replace('.', '');
		const normalizedWeekdayLabel = weekdayLabel
			? weekdayLabel.charAt(0).toUpperCase() + weekdayLabel.slice(1).toLowerCase()
			: weekdayLabel;
		const weekdayEl = weekdayRow.createDiv({
			text: normalizedWeekdayLabel,
			cls: 'operon-calendar-sidebar-month-weekday',
		});
		weekdayEl.classList.toggle('is-weekend', weekdayIndex === 0 || weekdayIndex === 6);
	}

	return navigation;
}

export function renderMiniCalendarWeek(container: HTMLElement, weekStartDate: Date, options: MiniCalendarOptions, continuous = false): void {
	const fullDate = continuous ? new Intl.DateTimeFormat(options.locale, { dateStyle: 'full' }) : null;
	const monthLabel = continuous ? new Intl.DateTimeFormat(options.locale, { month: 'short' }) : null;
	if (options.showWeekNumbers) {
		if (options.weekNote) {
			const monday = new Date(weekStartDate);
			monday.setDate(monday.getDate() + weekMondayOffset(options.weekStart));
			const dateKey = (continuous || options.boundedDates) ? formatDateKey(monday).padStart(10, '0') : formatDateKey(monday);
			const note = options.weekNote.describe(dateKey);
			const button = container.createEl('button', { text: note.label, cls: 'operon-calendar-sidebar-month-weeknum',
				attr: { type: 'button', 'data-week-date': dateKey, 'data-mini-calendar-focus': `week-${dateKey}` } });
			setAccessibleLabelWithoutTooltip(button, note.description);
			options.decorateTaskCell?.(button);
			button.addEventListener('click', () => options.weekNote?.select(dateKey));
		} else {
			container.createDiv({ text: String(calendarWeekNumber(weekStartDate, options.weekStart, options.weekNumbering)), cls: 'operon-calendar-sidebar-month-weeknum' });
		}
	}
	for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
		const current = new Date(weekStartDate);
		current.setDate(weekStartDate.getDate() + dayOffset);
		const dateKey = (continuous || options.boundedDates) ? formatDateKey(current).padStart(10, '0') : formatDateKey(current);
		const button = container.createEl('button', {
			text: String(current.getDate()),
			cls: 'operon-calendar-sidebar-month-day',
			attr: { type: 'button', 'data-date-key': dateKey, 'data-mini-calendar-focus': dateKey },
		});
		if (continuous) {
			button.textContent = '';
			if (current.getDate() === 1) button.createSpan({ cls: 'operon-mini-month-label', text: monthLabel!.format(current), attr: { 'aria-hidden': 'true' } });
			else button.createSpan({ cls: 'operon-mini-day-number', text: String(current.getDate()) });
			setAccessibleLabelWithoutTooltip(button, fullDate!.format(current));
		}
		if (continuous || options.boundedDates) button.disabled = current.getFullYear() < 1 || current.getFullYear() > 9999;
		button.classList.toggle('is-weekend', current.getDay() === 0 || current.getDay() === 6);
		button.classList.toggle('is-outside-month', !continuous && current.getMonth() !== parseDateKey(options.dateKey)?.getMonth());
		button.classList.toggle('is-anchor', dateKey === (options.selectedDate ?? options.dateKey));
		button.classList.toggle('is-today', dateKey === options.today);
		if (!button.disabled) options.decorateTaskCell?.(button);
		button.addEventListener('click', () => options.onSelectDate(dateKey));
	}
}

export function calendarWeekNumber(date: Date, weekStart: WeekStart, weekNumbering?: WeekNumbering): number {
	if (weekStart === 'saturday') return calendarRowWeekNumber(formatDateKey(date).padStart(10, '0'), weekStart, weekNumbering);
	if (weekStart === 'monday') {
		const current = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
		const day = current.getUTCDay() || 7;
		current.setUTCDate(current.getUTCDate() + 4 - day);
		const yearStart = new Date(Date.UTC(current.getUTCFullYear(), 0, 1));
		return Math.ceil((((current.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
	}
	const current = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
	const yearStart = new Date(current.getFullYear(), 0, 1, 12, 0, 0, 0);
	const offset = yearStart.getDay();
	const firstWeekStart = new Date(yearStart);
	firstWeekStart.setDate(yearStart.getDate() - offset);
	return Math.floor((current.getTime() - firstWeekStart.getTime()) / (7 * 86400000)) + 1;
}

function parseDateKey(dateKey: string): Date | null {
	const [year, month, day] = dateKey.split('-').map(part => Number.parseInt(part, 10));
	if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) return null;
	return new Date(year, month - 1, day, 12, 0, 0, 0);
}

function formatDateKey(date: Date): string {
	const year = date.getFullYear();
	const month = String(date.getMonth() + 1).padStart(2, '0');
	const day = String(date.getDate()).padStart(2, '0');
	return `${year}-${month}-${day}`;
}

export function createToolbarIconButton(
	container: HTMLElement,
	icons: string[],
	onClick: () => void,
	ariaLabel: string,
	title?: string,
	extraClass?: string,
): HTMLButtonElement {
	const button = container.createEl('button', {
		cls: `operon-calendar-toolbar-button is-icon-only${extraClass ? ` ${extraClass}` : ''}`,
		attr: { type: 'button' },
	});
	for (const iconName of icons) {
		const iconWrap = button.createSpan({ cls: 'operon-calendar-toolbar-icon' });
		setIcon(iconWrap, iconName);
	}
	setAccessibleLabelWithoutTooltip(button, ariaLabel);
	if (title) bindOperonHoverTooltip(button, { content: title, taskColor: null });
	button.addEventListener('click', onClick);
	return button;
}
