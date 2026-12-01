import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
	WEEK_START_DAYS,
	calendarWeekNumberFor,
	daysSinceWeekStart,
	isWeekStartDay,
	normalizeWeekStartDay,
	weekMondayOffset,
	weekStartDayIndex,
	weekdayOrder,
	type WeekStartDay,
} from '../src/core/week-start';
import { calendarRowWeekNumber } from '../src/core/calendar-row-week';
import { buildPresetCalendarDates, type CalendarQueryPreset } from '../src/systems/calendar-query';
import {
	formatPeriodicNoteTitleFromDateKey,
	resolvePeriodicNoteAnchorDateKey,
	resolvePeriodicNoteDateKeyFromPath,
	weeklyRowMonday,
} from '../src/core/periodic-note-path';
import { evaluateFilterSet } from '../src/core/filter-evaluator';
import { buildGanttDateAxis } from '../src/systems/gantt-core';
import { DEFAULT_SETTINGS, migrateSettings, type FilterSet, type FilterSetCondition } from '../src/types/settings';
import type { IndexedTask } from '../src/types/fields';

let assertions = 0;

function equal(actual: unknown, expected: unknown, message: string): void {
	assert.deepEqual(actual, expected, message);
	assertions += 1;
}

// Reference copies of the previous Monday/Sunday implementations, kept to prove nothing changed for those days.
const DAY = 86_400_000;
const ISO_WEEK = { firstDay: 1, januaryAnchor: 4 };

function legacyFirstWeekStart(year: number): number {
	const anchor = new Date(0);
	anchor.setUTCFullYear(year, 0, ISO_WEEK.januaryAnchor);
	return anchor.getTime() - ((anchor.getUTCDay() - ISO_WEEK.firstDay + 7) % 7) * DAY;
}

/** Calendars, date pickers and the Gantt: ISO for Monday, "the week containing January 1 is week 1" for Sunday. */
function legacyWeekNumber(date: Date, weekStart: 'monday' | 'sunday'): number {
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

/** Filters and the mini calendar label the row by its Monday under ISO rules. */
function legacyRowWeekNumber(day: string, weekStart: 'monday' | 'sunday'): number {
	const monday = new Date(day + 'T00:00:00Z');
	const weekday = monday.getUTCDay();
	const offset = weekStart === 'sunday' ? 1 - weekday : -((weekday + 6) % 7);
	monday.setUTCDate(monday.getUTCDate() + offset);
	const year = monday.getUTCFullYear();
	let start = legacyFirstWeekStart(year);
	if (monday.getTime() < start) start = legacyFirstWeekStart(year - 1);
	else {
		const next = legacyFirstWeekStart(year + 1);
		if (monday.getTime() >= next) start = next;
	}
	return Math.floor((monday.getTime() - start) / (7 * DAY)) + 1;
}

function eachDay(start: string, end: string, visit: (key: string) => void): number {
	const cursor = new Date(`${start}T00:00:00Z`);
	const last = new Date(`${end}T00:00:00Z`);
	let count = 0;
	while (cursor <= last) {
		visit(cursor.toISOString().slice(0, 10));
		cursor.setUTCDate(cursor.getUTCDate() + 1);
		count += 1;
	}
	return count;
}

function task(operonId: string, dueDate: string): IndexedTask {
	return {
		operonId,
		description: operonId,
		checkbox: ' ',
		tags: [],
		fieldValues: { operonId, checkbox: ' ', dueDate },
		primary: { filePath: `${operonId}.md`, lineNumber: 0, format: 'yaml' },
		datetimeModified: '2026-08-30T20:00:00',
		tier: 'hot',
	} as unknown as IndexedTask;
}

function condition(operator: string, value?: string): FilterSetCondition {
	return { id: `condition-${operator}`, field: 'dueDate', fieldType: 'date', operator, value } as FilterSetCondition;
}

function matchedIds(node: FilterSetCondition, tasks: IndexedTask[], options: { today: string; weekStart: WeekStartDay }): string[] {
	const filterSet: FilterSet = { id: 'filter', name: 'filter', rootGroup: { id: 'root', logic: 'all', children: [node] }, sorts: [], matchLogic: 'all', conditions: [node] };
	return evaluateFilterSet(filterSet, tasks, undefined, undefined, undefined, options).map(candidate => candidate.operonId);
}

function setTimeZone(timeZone: string): void {
	process.env.TZ = timeZone;
	// Force the runtime to re-read the zone before any calendar arithmetic.
	void new Date().getTimezoneOffset();
}

function run(): void {
	setTimeZone('UTC');
	// Model
	equal([...WEEK_START_DAYS], ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], 'the menu lists Monday first and Sunday last');
	for (const day of WEEK_START_DAYS) equal(isWeekStartDay(day), true, `${day} is a week start day`);
	equal(isWeekStartDay('Moonday'), false, 'unknown days are rejected');
	equal(normalizeWeekStartDay('saturday'), 'saturday', 'any day survives normalization');
	equal(normalizeWeekStartDay('someday'), 'monday', 'unknown days fall back to Monday');
	equal(normalizeWeekStartDay(undefined, 'sunday'), 'sunday', 'callers can choose the fallback');
	equal(WEEK_START_DAYS.map(weekStartDayIndex), [1, 2, 3, 4, 5, 6, 0], 'day names map to Date#getDay indices');
	for (const start of WEEK_START_DAYS) {
		for (let weekday = 0; weekday <= 6; weekday += 1) {
			const since = daysSinceWeekStart(weekday, start);
			assert.ok(since >= 0 && since <= 6, `${weekday} since ${start} stays inside one week`);
			assertions += 1;
		}
		equal(daysSinceWeekStart(weekStartDayIndex(start), start), 0, `${start} is zero days after its own week start`);
		equal(daysSinceWeekStart((weekStartDayIndex(start) + 6) % 7, start), 6, `the day before ${start} ends the week`);
	}
	equal(weekdayOrder('monday'), [1, 2, 3, 4, 5, 6, 0], 'Monday order is unchanged');
	equal(weekdayOrder('sunday'), [0, 1, 2, 3, 4, 5, 6], 'Sunday order is unchanged');
	equal(weekdayOrder('saturday'), [6, 0, 1, 2, 3, 4, 5], 'Saturday order starts on Saturday');
	equal(WEEK_START_DAYS.map(weekMondayOffset), [0, 6, 5, 4, 3, 2, 1], 'Monday sits at a fixed position inside every week');

	// Monday and Sunday keep the previous week numbers on every day of five years (the previous code used local noon, so compare in UTC)
	for (const start of ['monday', 'sunday'] as const) {
		let weekMismatches = 0;
		let rowMismatches = 0;
		const days = eachDay('2024-01-01', '2028-12-31', key => {
			if (calendarWeekNumberFor(key, start) !== legacyWeekNumber(new Date(`${key}T12:00:00`), start)) weekMismatches += 1;
			if (calendarRowWeekNumber(key, start) !== legacyRowWeekNumber(key, start)) rowMismatches += 1;
		});
		equal(weekMismatches, 0, `calendar week numbers with a ${start} start match the previous implementation on ${days} days`);
		equal(rowMismatches, 0, `filter row numbers with a ${start} start match the previous implementation on ${days} days`);
	}
	// Week numbers no longer depend on the machine's daylight-saving clock
	const summerRow = ['2026-07-05', '2026-07-06', '2026-07-11'];
	const utcSundayRow = summerRow.map(key => calendarWeekNumberFor(key, 'sunday'));
	setTimeZone('Europe/Madrid');
	equal(summerRow.map(key => calendarWeekNumberFor(key, 'sunday')), utcSundayRow, 'Sunday week numbers are identical in UTC and in a daylight-saving zone');
	equal(new Set(utcSundayRow).size, 1, 'every day of one Sunday-start row shows the same week number');
	equal(legacyWeekNumber(new Date('2026-07-05T12:00:00'), 'sunday'), utcSundayRow[0] - 1, 'the previous local-noon implementation labelled the Sunday of that row one week earlier');
	setTimeZone('UTC');
	equal(calendarWeekNumberFor('2026-01-01', 'monday'), 1, 'Monday keeps ISO week numbers (2026-01-01 is week 1)');
	equal(calendarWeekNumberFor('2027-01-01', 'monday'), 53, 'Monday keeps ISO week numbers (2027-01-01 is 2026 week 53)');

	// Saturday: week 1 is the week that contains January 1, like the Sunday convention
	equal(calendarWeekNumberFor('2026-01-01', 'saturday'), 1, 'the Saturday week containing January 1, 2026 is week 1');
	equal(calendarWeekNumberFor('2025-12-27', 'saturday'), 53, 'the Saturday before that row closes 2025');
	equal(calendarWeekNumberFor('2026-01-03', 'saturday'), 2, 'the next Saturday starts week 2');
	equal(calendarWeekNumberFor('2027-01-01', 'saturday'), 1, 'the Saturday week containing January 1, 2027 is week 1');

	// Every day of a Saturday row resolves to the same Monday, so filters and weekly notes share one label
	for (const key of ['2026-11-28', '2026-11-30', '2026-12-04']) {
		equal(calendarRowWeekNumber(key, 'saturday'), 49, `${key} belongs to the row labelled 2026-W49`);
	}
	equal(calendarRowWeekNumber('2026-11-28', 'saturday'), calendarRowWeekNumber('2026-11-30', 'monday'), 'a Saturday row and the Monday row inside it share a label');

	// Calendar query
	const weekPreset = { dayCount: 7, showWeekends: true, todayPosition: 1, rangeMode: 'calendarWeek', surfaceType: 'desktop' } as unknown as CalendarQueryPreset;
	equal(buildPresetCalendarDates('2026-12-02', weekPreset, 'saturday'), ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'], 'a Saturday calendar week starts on Saturday');
	equal(buildPresetCalendarDates('2026-12-02', weekPreset)[0], '2026-11-30', 'Monday weeks still start on Monday');
	equal(buildPresetCalendarDates('2026-12-02', weekPreset, 'sunday')[0], '2026-11-29', 'Sunday weeks still start on Sunday');

	// Periodic notes
	equal(resolvePeriodicNoteAnchorDateKey('daily', '2026-12-02', 'saturday'), '2026-12-02', 'daily anchors ignore the week start');
	equal(resolvePeriodicNoteAnchorDateKey('weekly', '2026-12-02'), '2026-11-30', 'weekly anchors default to Monday');
	equal(resolvePeriodicNoteAnchorDateKey('weekly', '2026-12-02', 'sunday'), '2026-11-29', 'Sunday weekly anchors are unchanged');
	equal(resolvePeriodicNoteAnchorDateKey('weekly', '2026-12-02', 'saturday'), '2026-11-28', 'Saturday weekly anchors are the Saturday of the row');
	equal(weeklyRowMonday('2026-12-02', 'saturday'), '2026-11-30', 'the Monday inside a Saturday row labels its week tokens');
	equal(weeklyRowMonday('2026-11-28', 'saturday'), '2026-11-30', 'the row start itself resolves to the same Monday');
	equal(formatPeriodicNoteTitleFromDateKey('weekly', '2026-12-02', 'GGGG-[W]WW', 'saturday'), '2026-W49', 'week tokens keep describing the row by its Monday');
	const saturdayConfig = { format: 'GGGG-[W]WW', weekStart: 'saturday' as const, folder: '' };
	equal(resolvePeriodicNoteDateKeyFromPath('weekly', '2026-W49.md', saturdayConfig), '2026-11-28', 'a weekly note resolves back to the Saturday anchor');
	equal(resolvePeriodicNoteDateKeyFromPath('weekly', '2026-W48.md', saturdayConfig), '2026-11-21', 'the previous weekly note resolves to the previous Saturday');
	equal(resolvePeriodicNoteDateKeyFromPath('weekly', '2026-W49.md', { format: 'GGGG-[W]WW', weekStart: 'monday', folder: '' }), '2026-11-30', 'Monday weekly notes are unchanged');

	// Filters: "week is" and the relative week operators follow the configured start
	const tasks = [task('sat', '2026-11-28'), task('fri', '2026-12-04'), task('sat2', '2026-12-05')];
	const today = '2026-12-02';
	const saturdayWeek = { today, weekStart: 'saturday' as const };
	equal(matchedIds(condition('weekIs', '49'), tasks, saturdayWeek), ['sat', 'fri'], 'week is 49 matches the whole Saturday row');
	equal(matchedIds(condition('weekIs', '50'), tasks, saturdayWeek), ['sat2'], 'the next Saturday row is week 50');
	equal(matchedIds(condition('thisWeek'), tasks, saturdayWeek), ['sat', 'fri'], 'this week spans Saturday to Friday');
	equal(matchedIds(condition('lastWeek'), tasks, saturdayWeek), [], 'last week excludes the current Saturday row');
	equal(matchedIds(condition('nextWeek'), tasks, saturdayWeek), ['sat2'], 'next week starts on the next Saturday');
	equal(matchedIds(condition('thisWeek'), tasks, { today, weekStart: 'monday' }), ['fri', 'sat2'], 'Monday weeks are unchanged');

	// Gantt axis
	const axis = buildGanttDateAxis({ startDate: '2026-11-25', endDate: '2026-12-20', scale: 'week', weekStart: 'saturday', baseDayWidthPx: 32, unitWidthMultiplier: 1 });
	assert.ok(axis, 'the Gantt axis builds with a Saturday week start');
	assertions += 1;
	equal(axis!.headerGroups.map(group => [group.startDate, group.endDate]), [
		['2026-11-25', '2026-11-27'],
		['2026-11-28', '2026-12-04'],
		['2026-12-05', '2026-12-11'],
		['2026-12-12', '2026-12-18'],
		['2026-12-19', '2026-12-20'],
	], 'Gantt week groups break on Saturdays');
	const mondayAxis = buildGanttDateAxis({ startDate: '2026-11-25', endDate: '2026-12-20', scale: 'week', weekStart: 'monday', baseDayWidthPx: 32, unitWidthMultiplier: 1 });
	equal(mondayAxis?.headerGroups.map(group => group.startDate), ['2026-11-25', '2026-11-30', '2026-12-07', '2026-12-14'], 'Monday Gantt weeks are unchanged');

	// Settings
	equal(migrateSettings({ ...DEFAULT_SETTINGS, calendarWeekStart: 'saturday' }).calendarWeekStart, 'saturday', 'any week start day survives settings migration');
	equal(migrateSettings({ ...DEFAULT_SETTINGS, calendarWeekStart: 'friday' }).calendarWeekStart, 'friday', 'Friday survives settings migration');
	equal(migrateSettings({ ...DEFAULT_SETTINGS, calendarWeekStart: 'someday' }).calendarWeekStart, 'monday', 'unknown week start days fall back to Monday');
	equal(migrateSettings({}).calendarWeekStart, 'monday', 'settings without a week start default to Monday');

	// Translations
	for (const locale of ['en', 'es', 'de', 'fr', 'it', 'ja', 'ko', 'pt-BR', 'ru', 'tr', 'zh-CN', 'zh-TW']) {
		const calendar = (JSON.parse(readFileSync(`i18n/locales/${locale}.json`, 'utf8')) as { calendar: Record<string, unknown> }).calendar;
		for (const day of WEEK_START_DAYS) {
			assert.ok(typeof calendar[day] === 'string' && calendar[day], `${locale} translates ${day}`);
			assertions += 1;
		}
	}
	const english = (JSON.parse(readFileSync('i18n/locales/en.json', 'utf8')) as { calendar: Record<string, string> }).calendar;
	equal(WEEK_START_DAYS.map(day => english[day]), ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], 'the English menu lists the seven days in order');

	console.log(`Week start day tests passed: ${assertions} assertions`);
}

run();
