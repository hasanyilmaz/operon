import assert from 'node:assert/strict';
import { moment } from 'obsidian';
import {
	DEFAULT_WEEKLY_NOTE_FORMAT,
	formatPeriodicNoteTitleFromDateKey,
	isValidPeriodicNoteFormat,
	localWeekNumbering,
	resolvePeriodicNoteDateKeyFromPath,
	resolvePeriodicNoteFormatTokens,
	resolvePeriodicNotePathFromDateKey,
} from '../src/core/periodic-note-path';

moment.locale('en');

let assertions = 0;

function equal(actual: unknown, expected: unknown, message: string): void {
	assert.deepEqual(actual, expected, message);
	assertions += 1;
}

function run(): void {
	// Validation: YYYY is accepted as the week's year next to either week family
	equal(isValidPeriodicNoteFormat('weekly', DEFAULT_WEEKLY_NOTE_FORMAT), true, 'the default weekly format stays valid');
	equal(isValidPeriodicNoteFormat('weekly', 'YYYY-[W]WW'), true, 'YYYY with the ISO week is valid');
	equal(isValidPeriodicNoteFormat('weekly', 'YYYY_[W]WW'), true, 'the underscore variant is valid');
	equal(isValidPeriodicNoteFormat('weekly', 'YYYY-[W]ww'), true, 'YYYY with the locale week is valid');
	equal(isValidPeriodicNoteFormat('weekly', 'YYYY-[W]WW-[W]ww'), false, 'mixing both week families stays invalid');
	equal(isValidPeriodicNoteFormat('weekly', '[W]WW'), false, 'a week number without a year stays invalid');
	equal(isValidPeriodicNoteFormat('weekly', 'YYYY'), true, 'a year without a week number is left alone');
	equal(isValidPeriodicNoteFormat('weekly', 'YYYY-GGGG-[W]WW'), true, 'YYYY beside GGGG is valid');
	equal(isValidPeriodicNoteFormat('daily', 'YYYYMMDD_ddd'), true, 'weekday names are valid in daily formats');

	// Token resolution: YYYY prints and parses as the family's year token, literals untouched
	equal(resolvePeriodicNoteFormatTokens('weekly', 'YYYY_[W]WW'), 'GGGG_[W]WW', 'YYYY resolves to the ISO week-year');
	equal(resolvePeriodicNoteFormatTokens('weekly', 'YYYY-[W]ww'), 'gggg-[W]ww', 'YYYY resolves to the locale week-year');
	equal(resolvePeriodicNoteFormatTokens('weekly', '[YYYY]-[W]WW'), '[YYYY]-[W]WW', 'literal YYYY stays literal');
	equal(resolvePeriodicNoteFormatTokens('weekly', 'GGGG-[W]WW'), 'GGGG-[W]WW', 'the default format is untouched');
	equal(resolvePeriodicNoteFormatTokens('weekly', 'YYYY-GGGG-[W]WW'), 'YYYY-GGGG-[W]WW', 'an explicit week-year wins over YYYY');
	equal(resolvePeriodicNoteFormatTokens('weekly', 'YYYYYY-[W]WW'), 'YYYYYY-[W]WW', 'other year tokens are untouched');
	equal(resolvePeriodicNoteFormatTokens('daily', 'YYYY-MM-DD'), 'YYYY-MM-DD', 'daily formats are untouched');

	// Titles: YYYY is the year of the week, matching the week number it is printed with
	equal(formatPeriodicNoteTitleFromDateKey('weekly', '2026-12-02', 'YYYY-[W]WW'), '2026-W49', 'a regular week');
	equal(formatPeriodicNoteTitleFromDateKey('weekly', '2025-12-29', 'YYYY-[W]WW'), '2026-W01', 'the week containing New Year belongs to the new year');
	equal(formatPeriodicNoteTitleFromDateKey('weekly', '2026-12-28', 'YYYY-[W]WW'), '2026-W53', 'a long ISO year keeps its fifty-third week');
	equal(formatPeriodicNoteTitleFromDateKey('weekly', '2026-12-02', 'YYYY_[W]WW', 'saturday'), '2026_W49', 'other week starts keep the same label');

	// Round trips: every title resolves back to its anchor
	const mondayIso = { format: 'YYYY-[W]WW', weekStart: 'monday' as const, folder: '' };
	equal(resolvePeriodicNoteDateKeyFromPath('weekly', '2026-W01.md', mondayIso), '2025-12-29', 'the New Year week resolves back to its Monday');
	equal(resolvePeriodicNoteDateKeyFromPath('weekly', '2026-W53.md', mondayIso), '2026-12-28', 'the fifty-third week resolves back to its Monday');
	equal(resolvePeriodicNoteDateKeyFromPath('weekly', '2026_W49.md', { format: 'YYYY_[W]WW', weekStart: 'saturday', folder: '' }), '2026-11-28', 'the underscore variant resolves to the Saturday anchor');
	equal(resolvePeriodicNoteDateKeyFromPath('weekly', '2025-W53.md', mondayIso), null, 'a week that does not exist does not resolve');
	equal(resolvePeriodicNotePathFromDateKey('weekly', '2025-12-29', mondayIso), '2026-W01.md', 'the New Year week gets its own note path');

	// Locale family follows the same rule. Locale weeks start on Obsidian's locale weekday (Sunday for en),
	// so pair them with that week start, exactly as the existing gggg/ww formats require.
	const localeWeek = { format: 'YYYY-[W]ww', weekStart: 'sunday' as const, folder: '' };
	equal(localWeekNumbering(localeWeek.format) !== undefined, true, 'YYYY with the locale week selects locale numbering');
	equal(localWeekNumbering(mondayIso.format), undefined, 'YYYY with the ISO week keeps ISO numbering');
	const localeTitle = formatPeriodicNoteTitleFromDateKey('weekly', '2026-12-02', localeWeek.format, 'sunday');
	equal(localeTitle, '2026-W49', 'a locale-week title is produced');
	equal(resolvePeriodicNoteDateKeyFromPath('weekly', `${localeTitle}.md`, localeWeek), '2026-11-29', 'the locale-week title resolves back to its Sunday anchor');

	// Daily notes with a weekday name, as requested in the issue
	const daily = { format: 'YYYYMMDD_ddd', folder: '' };
	equal(formatPeriodicNoteTitleFromDateKey('daily', '2026-11-30', daily.format), '20261130_Mon', 'a daily title can include the weekday name');
	equal(resolvePeriodicNoteDateKeyFromPath('daily', '20261130_Mon.md', daily), '2026-11-30', 'the daily title resolves back to its date');
	equal(resolvePeriodicNoteDateKeyFromPath('daily', '20261130_Tue.md', daily), null, 'a weekday that contradicts the date does not resolve');

	console.log(`Periodic note year token tests passed: ${assertions} assertions`);
}

run();
