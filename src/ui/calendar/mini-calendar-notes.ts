import { calendarRowWeekNumber, type WeekStart } from '../../core/calendar-row-week';
import { moment } from 'obsidian';
import { t } from '../../core/i18n';
import { localWeekNumbering, formatPeriodicNoteTitleFromDateKey, normalizePeriodicNoteFormat, type PeriodicNoteKind } from '../../core/periodic-note-path';

export function miniCalendarWeek(monday: string, format: string, weekStart: WeekStart = 'monday', resolveWeekStart?: (monday: string) => WeekStart): { label: string; year: string; description: string } {
	const normalized = normalizePeriodicNoteFormat('weekly', format);
	const local = localWeekNumbering(normalized);
	const parse = moment as unknown as (value: string, format: string, strict: boolean) => { format: (pattern: string) => string };
	const date = parse(monday, 'YYYY-MM-DD', true);
	const label = moment.localeData().postformat(String(calendarRowWeekNumber(monday, 'monday', local)));
	const mondayTitle = formatPeriodicNoteTitleFromDateKey('weekly', monday, normalized) ?? monday;
	let title = mondayTitle;
	if (weekStart !== 'monday') {
		const configuredTitle = formatPeriodicNoteTitleFromDateKey('weekly', monday, normalized, weekStart) ?? monday;
		if (configuredTitle !== mondayTitle && resolveWeekStart?.(monday) !== 'monday') title = configuredTitle;
	}
	return { label, year: date.format(local ? 'gggg' : 'GGGG'), description: t('calendar', 'miniCalendarOpenWeek', { week: date.format(local ? 'gggg-[W]ww' : 'GGGG-[W]WW'), title }) };
}

export function miniCalendarWeekLabel(number: string | number): string {
	return t('taskEditor', 'repeatFreqWeek') + ' ' + number;
}

export interface MiniCalendarNoteRequest {
	kind: PeriodicNoteKind;
	dateKey: string;
	anchor: HTMLElement;
	isCurrent: () => boolean;
}

type PendingNote = { key: string; settled: boolean; request: MiniCalendarNoteRequest };

/** Serialize creation, coalesce repeats, and let only the latest live request open a view. */
export class MiniCalendarNoteOpener {
	private current: PendingNote | null = null;
	private pending: PendingNote | null = null;
	private running = false;

	constructor(private readonly open: (request: MiniCalendarNoteRequest) => Promise<void>, private readonly onError: (error: unknown) => void) {}

	request(kind: PeriodicNoteKind, dateKey: string, anchor: HTMLElement): void {
		const key = `${kind}:${dateKey}`;
		if (this.current?.key === key && !this.current.settled && this.current.request.isCurrent()) return;
		const doc = anchor.ownerDocument;
		const entry: PendingNote = { key, settled: false, request: { kind, dateKey, anchor,
			isCurrent: () => this.current === entry && anchor.isConnected && anchor.ownerDocument === doc && !doc.defaultView?.closed,
		} };
		this.current = entry;
		this.pending = entry;
		if (!this.running) void this.drain();
	}

	invalidate(): void { this.current = null; this.pending = null; }

	private async drain(): Promise<void> {
		this.running = true;
		try {
			while (this.pending) {
				const entry = this.pending;
				this.pending = null;
				try { if (entry.request.isCurrent()) await this.open(entry.request); }
				catch (error) { if (entry.request.isCurrent()) this.onError(error); }
				finally { entry.settled = true; }
			}
		} finally { this.running = false; }
	}
}
