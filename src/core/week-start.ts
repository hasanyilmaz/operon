/**
 * Shared week-start helpers.
 *
 * A week start day is stored by name (`'monday'` … `'sunday'`) so settings,
 * backups and automation snapshots stay readable. Every helper here is pure
 * calendar-day arithmetic; callers that need a `Date` work in UTC so time zones
 * and DST never move a day across a week boundary.
 */

/** Week start days in menu order (Monday first, matching the previous Monday/Sunday choice). */
export const WEEK_START_DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;

export type WeekStartDay = (typeof WEEK_START_DAYS)[number];

const WEEK_START_DAY_INDEX: Readonly<Record<WeekStartDay, number>> = {
	sunday: 0,
	monday: 1,
	tuesday: 2,
	wednesday: 3,
	thursday: 4,
	friday: 5,
	saturday: 6,
};

const DAY = 86_400_000;

export function isWeekStartDay(value: unknown): value is WeekStartDay {
	return typeof value === 'string' && (WEEK_START_DAYS as readonly string[]).includes(value);
}

export function normalizeWeekStartDay(value: unknown, fallback: WeekStartDay = 'monday'): WeekStartDay {
	return isWeekStartDay(value) ? value : fallback;
}

/** `Date#getDay()` / `Date#getUTCDay()` index of a week start day (Sunday is 0). */
export function weekStartDayIndex(day: WeekStartDay): number {
	return WEEK_START_DAY_INDEX[day];
}

/** Days between the start of the week and a weekday index (0-6, Sunday is 0). */
export function daysSinceWeekStart(weekday: number, weekStart: WeekStartDay): number {
	return (weekday - WEEK_START_DAY_INDEX[weekStart] + 7) % 7;
}

/** Position of Monday inside a week that starts on `weekStart`; every seven-day week holds exactly one Monday. */
export function weekMondayOffset(weekStart: WeekStartDay): number {
	return (1 - WEEK_START_DAY_INDEX[weekStart] + 7) % 7;
}

/** Weekday indices (Sunday is 0) in display order for a week that starts on `weekStart`. */
export function weekdayOrder(weekStart: WeekStartDay): number[] {
	const start = WEEK_START_DAY_INDEX[weekStart];
	return Array.from({ length: 7 }, (_, index) => (start + index) % 7);
}

/** `YYYY-MM-DD` for the local calendar day of `date`. */
export function toCalendarDateKey(date: Date): string {
	const pad = (value: number) => String(value).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** `YYYY-MM-DD` shifted by whole days. */
export function shiftCalendarDateKey(dateKey: string, days: number): string {
	const date = utcDayFromKey(dateKey);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}

export function utcDayFromKey(dateKey: string): Date {
	return new Date(`${dateKey}T00:00:00Z`);
}

/**
 * Calendar week number shown by calendars, date pickers and the Gantt.
 *
 * Monday-start weeks use ISO 8601 week numbers. Every other start day keeps the
 * Sunday convention the plugin already used: week 1 is the week that contains
 * January 1 of the calendar year of `dateKey`.
 */
export function calendarWeekNumberFor(dateKey: string, weekStart: WeekStartDay): number {
	const current = utcDayFromKey(dateKey);
	if (weekStart === 'monday') return isoWeekNumber(current);
	const yearStart = Date.UTC(current.getUTCFullYear(), 0, 1);
	const firstWeekStart = yearStart - daysSinceWeekStart(new Date(yearStart).getUTCDay(), weekStart) * DAY;
	return Math.floor((current.getTime() - firstWeekStart) / (7 * DAY)) + 1;
}

function isoWeekNumber(utcDay: Date): number {
	const thursday = new Date(utcDay.getTime());
	const weekday = thursday.getUTCDay() || 7;
	thursday.setUTCDate(thursday.getUTCDate() + 4 - weekday);
	const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
	return Math.ceil(((thursday.getTime() - yearStart) / DAY + 1) / 7);
}
