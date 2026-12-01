import type { FilterNode } from '../types/settings';
import { daysSinceWeekStart, utcDayFromKey, weekMondayOffset, type WeekStartDay } from './week-start';

export interface WeekNumbering {
	firstDay: number;
	januaryAnchor: number;
}

const ISO_WEEK: WeekNumbering = { firstDay: 1, januaryAnchor: 4 };
const DAY = 86_400_000;

function firstWeekStart(year: number, rules: WeekNumbering): number {
	const anchor = new Date(0);
	anchor.setUTCFullYear(year, 0, rules.januaryAnchor);
	return anchor.getTime() - ((anchor.getUTCDay() - rules.firstDay + 7) % 7) * DAY;
}

/** The sidebar labels the whole row by its Monday, whichever day starts the week. */
export function calendarRowWeekNumber(day: string, weekStart: WeekStartDay, rules = ISO_WEEK): number {
	const monday = utcDayFromKey(day);
	monday.setUTCDate(monday.getUTCDate() - daysSinceWeekStart(monday.getUTCDay(), weekStart) + weekMondayOffset(weekStart));
	const year = monday.getUTCFullYear();
	let start = firstWeekStart(year, rules);
	if (monday.getTime() < start) start = firstWeekStart(year - 1, rules);
	else {
		const next = firstWeekStart(year + 1, rules);
		if (monday.getTime() >= next) start = next;
	}
	return Math.floor((monday.getTime() - start) / (7 * DAY)) + 1;
}

export function isWeekNumberOperator(operator: string): boolean {
	return operator === 'weekIs' || operator === 'weekNot';
}

export function isValidWeekNumber(value: string | undefined): boolean {
	return /^(?:[1-9]|[1-4]\d|5[0-3])$/u.test(value ?? '');
}

export function hasInvalidWeekNumber(node: FilterNode): boolean {
	return 'children' in node
		? node.children.some(hasInvalidWeekNumber)
		: isWeekNumberOperator(node.operator) && !isValidWeekNumber(node.value);
}
