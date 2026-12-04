import { type WeekStart } from '../../core/calendar-row-week';
import { MiniCalendarCompactWeek, type MiniCalendarCompactControls } from './mini-calendar-compact';
import { MiniCalendarTaskSummary } from './mini-calendar-task-summary';
import type { MiniCalendarTaskSource } from './mini-calendar-task-counts';
import { bindMiniCalendarInput } from './mini-calendar-input';
import { MiniCalendarScroller, miniCalendarDay, miniCalendarDate, miniCalendarWeekStart } from './mini-calendar-scroll';
import { miniCalendarWeek, miniCalendarWeekLabel, MiniCalendarNoteOpener, type MiniCalendarNoteRequest } from './mini-calendar-notes';
import { ItemView, type Workspace, type WorkspaceLeaf } from 'obsidian';
import { t } from '../../core/i18n';
import { toLocalDate } from '../../core/local-time';
import { getAppLocale } from '../../core/obsidian-app';
import type { OperonSettings } from '../../types/settings';
import { cleanupOperonHoverTooltips, closeBoundOperonHoverTooltips } from '../operon-hover-tooltip';
import { closeFloatingPanelsForRoot } from '../field-pickers/common';
import { showCalendarMonthPicker } from './calendar-month-picker';
import { renderMiniCalendarMonth, renderMiniCalendarHeader, shiftCalendarMonth, type MiniCalendarOptions } from './mini-calendar';

export const MINI_CALENDAR_VIEW_TYPE = 'operon-mini-calendar';
const pendingOpenings = new WeakMap<Workspace, Promise<void>>();

export async function openMiniCalendar(workspace: Workspace): Promise<void> {
	const pending = pendingOpenings.get(workspace);
	if (pending) return await pending;
	const opening = (async () => {
		const existing = workspace.getLeavesOfType(MINI_CALENDAR_VIEW_TYPE)[0];
		const leaf = existing ?? workspace.getLeftLeaf(false);
		if (!leaf) throw new Error('Mini Calendar sidebar is unavailable.');
		if (!existing) await leaf.setViewState({ type: MINI_CALENDAR_VIEW_TYPE, active: true });
		await leaf.loadIfDeferred();
		await workspace.revealLeaf(leaf);
		if (leaf.view instanceof MiniCalendarView) {
			leaf.view.render();
			leaf.view.focusCalendar();
		}
	})();
	pendingOpenings.set(workspace, opening);
	try {
		await opening;
	} finally {
		pendingOpenings.delete(workspace);
	}
}

export class MiniCalendarView extends ItemView {
	private compactWeek: MiniCalendarCompactWeek | null = null;
	private compactDay: string | null = null;
	private taskSummary: MiniCalendarTaskSummary | null = null;
	private anchorDate = '';
	private navigationDate = '';
	private scroller: MiniCalendarScroller | null = null;
	private dateNavigation: ReturnType<typeof renderMiniCalendarHeader> | null = null;
	private hoveredCell: HTMLButtonElement | null = null;
	private input: ReturnType<typeof bindMiniCalendarInput> | null = null;
	private signature: string | null = null;
	private closed = true;
	private closeMonthPicker: (() => void) | null = null;
	private monthPickerAnchor: HTMLButtonElement | null = null;
	private stopWindowListeners: (() => void) | null = null;
	private stopMigration: (() => void) | null = null;
	private wakeTimer: number | null = null;
	private timerWindow: Window | null = null;
	private readonly noteOpener: MiniCalendarNoteOpener;

	constructor(leaf: WorkspaceLeaf, private readonly getSettings: () => OperonSettings,
		private readonly clock: () => Date = () => new Date(),
		openNote: (request: MiniCalendarNoteRequest) => Promise<void> = async () => {},
		onNoteError: (error: unknown) => void = error => { console.error('Operon: Mini Calendar opening failed', error); },
		private readonly resolveWeekStart?: (monday: string) => WeekStart,
		private readonly taskSource?: MiniCalendarTaskSource,
		private readonly compactControls?: MiniCalendarCompactControls) {
		super(leaf);
		this.noteOpener = new MiniCalendarNoteOpener(openNote, onNoteError);
	}

	getViewType(): string { return MINI_CALENDAR_VIEW_TYPE; }
	getDisplayText(): string { return t('calendar', 'miniCalendarTitle'); }
	getIcon(): string { return 'calendar-days'; }

	async onOpen(): Promise<void> {
		this.dispose();
		this.closed = false;
		this.anchorDate = this.navigationDate = toLocalDate(this.clock());
		this.signature = null;
		this.contentEl.addClass('operon-mini-calendar-view');
		this.contentEl.tabIndex = -1;
		if (this.taskSource) this.taskSummary = new MiniCalendarTaskSummary(this.contentEl, this.taskSource, this.anchorDate, this.clock, () => {
			this.compactWeek?.refresh();
			this.scheduleWake();
		});
		this.bindWindowListeners();
		this.stopMigration = this.containerEl.onWindowMigrated?.(() => {
			this.noteOpener.invalidate();
			this.closePicker();
			this.bindWindowListeners();
			this.signature = null;
			this.render();
		}) ?? null;
		this.render();
	}

	async onClose(): Promise<void> {
		this.closed = true;
		this.dispose();
	}

	refreshCompactTasks(): void { this.compactWeek?.refresh(); }

	focusCalendar(): void { this.contentEl.focus({ preventScroll: true }); }

	render(): void {
		if (this.closed) return;
		const settings = this.getSettings();
		const today = toLocalDate(this.clock());
		const locale = getAppLocale(this.app);
		const compact = !!this.compactControls && settings.miniCalendarCompact === true;
		const monthLayout = settings.miniCalendarViewMode === 'month';
		const continuous = !compact && !monthLayout;
		this.contentEl.classList.toggle('is-month-layout', monthLayout);
		const signature = JSON.stringify([compact, continuous ? null : this.navigationDate, continuous ? null : this.anchorDate, continuous ? null : today, locale, settings.language,
			settings.dateDisplayFormat, settings.calendarWeekStart, settings.calendarSidebarShowWeekNumbers, settings.weeklyNoteFormat, settings.weeklyNoteFolder, continuous, this.getDisplayText()]);
		const options: MiniCalendarOptions = {
			compact, onToggleCompact: this.compactControls ? () => { void this.compactControls?.saveMode(!compact); } : undefined,
			decorateTaskCell: this.taskSummary?.decorate, boundedDates: true, dateKey: this.navigationDate, selectedDate: this.anchorDate, today, locale,
			dateDisplayFormat: settings.dateDisplayFormat, weekStart: settings.calendarWeekStart,
			showWeekNumbers: settings.calendarSidebarShowWeekNumbers,
			onToday: () => {
				const date = toLocalDate(this.clock());
				this.compactDay = compact ? date : null;
				this.navigate(date);
				if (compact) this.contentEl.querySelector<HTMLButtonElement>(`button[data-date-key="${date}"]`)?.focus({ preventScroll: true });
			},
			onShiftMonth: delta => {
				if (compact) {
					const target = miniCalendarDate(miniCalendarDay(this.compactDay ?? this.navigationDate) + delta * 7);
					if (target.length !== 10 || target < '0001-01-01' || target > '9999-12-31') return;
					if (this.compactDay) this.compactDay = target;
					this.navigate(target);
					return;
				}
				const target = shiftCalendarMonth(this.navigationDate, delta, true).padStart(10, '0');
				if (target.length === 10 && target >= '0001-01-01' && target <= '9999-12-31') this.navigate(target);
			},
			onSelectDate: date => { if (!compact) this.selectDate(date); this.noteOpener.request('daily', date, this.contentEl); },
			weekNote: { describe: monday => this.describeWeek(monday),
				select: monday => this.noteOpener.request('weekly', monday, this.contentEl) },
			onChooseMonth: anchor => this.openMonthPicker(anchor),
		};
		if (this.taskSummary) {
			const pipeline = settings.pipelines?.find(item => item.name === settings.defaultPipelineName);
			const finishedColor = pipeline?.statuses.find(status => status.isFinished)?.color;
			this.contentEl.setCssProps({ '--operon-mini-finished': finishedColor || 'var(--text-muted)' });
			this.taskSummary.configure(options, settings.miniCalendarInfoBar !== false);
		}
		if (signature === this.signature) {
			this.scroller?.update(options);
			this.compactWeek?.refresh();
			return;
		}
		// Month mode still refreshes its selected/today marks without changing its reference month.
		const root = this.contentEl;
		const active = root.ownerDocument.activeElement;
		const controls = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
		const focused = controls.find(button => button === active) ?? this.monthPickerAnchor;
		const focusKey = focused?.dataset.miniCalendarFocus;
		const restoreFocus = root.contains(active) || this.monthPickerAnchor !== null;
		const oldPosition = this.scroller?.getPosition();
		this.compactWeek?.dispose();
		this.compactWeek = null;
		if (!compact) this.compactDay = null;
		this.scroller?.dispose();
		this.scroller = null;
		this.closePicker();
		cleanupOperonHoverTooltips(root);
		this.dateNavigation = null;
		this.previewCell(null);
		root.empty();
		root.classList.toggle('is-continuous', continuous);
		root.classList.toggle('is-compact', compact);
		if (compact && this.compactControls && this.taskSummary) {
			this.dateNavigation = renderMiniCalendarHeader(root, options);
			if (this.compactDay && miniCalendarWeekStart(miniCalendarDay(this.compactDay), options.weekStart)
				!== miniCalendarWeekStart(miniCalendarDay(this.navigationDate), options.weekStart)) this.compactDay = null;
			this.compactWeek = new MiniCalendarCompactWeek(root, options, this.taskSummary, this.compactControls,
				() => !!this.getSettings().fileTaskDisplayTitleEnabled, (day, monday) => {
					this.compactDay = day;
					if (day) this.dateNavigation?.update(day);
					else this.showWeekInHeader(monday);
				}, this.compactDay);
		} else if (continuous) {
			this.dateNavigation = renderMiniCalendarHeader(root, options);
			const position = oldPosition ? { ...oldPosition, week: miniCalendarWeekStart(miniCalendarDay(this.navigationDate), settings.calendarWeekStart) } : undefined;
			this.scroller = new MiniCalendarScroller(root, options, date => {
				this.navigationDate = date;
				this.updateDateNavigation();
				this.taskSummary?.reference(date);
			}, () => this.input?.scrolled(), this.clearPreview, position);
		} else {
			this.dateNavigation = renderMiniCalendarMonth(root, options) ?? null;
		}
		this.taskSummary?.mount(this.navigationDate);
		const nextControls = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
		nextControls.forEach((button, index) => {
			button.dataset.miniCalendarFocus = button.dataset.dateKey ?? (button.dataset.weekDate ? `week-${button.dataset.weekDate}` : undefined)
				?? (button.classList.contains('operon-calendar-year-button') ? 'year'
					: button.classList.contains('operon-calendar-date-button') ? 'today' : `control-${index}`);
		});
		this.signature = signature;
		if (restoreFocus) {
			const target = nextControls.find(button => button.dataset.miniCalendarFocus === focusKey) ?? root;
			target.focus({ preventScroll: true });
		}
	}

	private describeWeek(monday: string): ReturnType<typeof miniCalendarWeek> {
		const settings = this.getSettings();
		return miniCalendarWeek(monday, settings.weeklyNoteFormat, settings.calendarWeekStart, this.resolveWeekStart);
	}

	private showWeekInHeader(monday: string): void {
		const { label, year } = this.describeWeek(monday);
		this.dateNavigation?.update(monday, { label: miniCalendarWeekLabel(label), year });
	}

	private updateDateNavigation(): void {
		const weekDate = this.hoveredCell?.dataset.weekDate;
		if (weekDate) {
			this.showWeekInHeader(weekDate);
			return;
		}
		const day = this.scroller ? this.hoveredCell?.dataset.dateKey : undefined;
		this.dateNavigation?.update(day ?? this.navigationDate);
	}

	private previewCell(cell: HTMLButtonElement | null): void {
		this.taskSummary?.preview(cell);
		if (this.hoveredCell === cell) return;
		const wasWeek = this.hoveredCell?.dataset.weekDate;
		this.hoveredCell?.classList.remove('is-pointer-preview');
		this.hoveredCell = cell;
		cell?.classList.add('is-pointer-preview');
		this.contentEl.classList.toggle('is-hovering-calendar-cell', cell !== null);
		this.scroller?.preview(cell);
		if (this.scroller || wasWeek || cell?.dataset.weekDate) this.updateDateNavigation();
	}

	private readonly onCellPointer = (event: PointerEvent): void => {
		if (this.compactWeek) return;
		if (event.pointerType !== 'mouse') {
			if (event.type === 'pointerover') this.clearPreview();
			return;
		}
		const target = (event.type === 'pointerout' ? event.relatedTarget : event.target) as Element | null;
		const cell = target?.closest?.<HTMLButtonElement>('button[data-date-key], button[data-week-date]');
		if (cell && this.contentEl.contains(cell)) {
			this.previewCell(cell.disabled ? null : cell);
			return;
		}
		// A grid gap belongs to the previous preview until the pointer reaches another cell.
		const grid = target?.closest?.('.operon-calendar-sidebar-month-grid');
		if (!grid || !this.contentEl.contains(grid)) this.clearPreview();
	};

	private readonly clearPreview = (): void => this.previewCell(null);

	private selectDate(date: string): void {
		if (date !== this.anchorDate) this.noteOpener.invalidate();
		this.anchorDate = date;
		if (!this.scroller) this.navigationDate = date;
		this.render();
	}

	private navigate(date: string): void {
		this.noteOpener.invalidate();
		this.anchorDate = this.navigationDate = date;
		if (this.compactWeek) this.signature = null;
		this.render();
		this.scroller?.center(date);
	}

	private openMonthPicker(anchor: HTMLButtonElement): void {
		const wasOpen = this.monthPickerAnchor === anchor;
		this.closePicker();
		if (wasOpen) return;
		this.monthPickerAnchor = anchor;
		anchor.setAttribute('aria-expanded', 'true');
		this.closeMonthPicker = showCalendarMonthPicker(anchor, {
			dateKey: this.compactDay ?? this.navigationDate, locale: getAppLocale(this.app),
			onSelect: date => { this.compactDay = null; this.navigate(date); },
			onClose: () => {
				this.closeMonthPicker = null;
				this.monthPickerAnchor = null;
				anchor.setAttribute('aria-expanded', 'false');
				if (anchor.isConnected && !this.closed) anchor.focus({ preventScroll: true });
			},
		});
	}

	private closePicker(): void {
		this.closeMonthPicker?.();
		this.closeMonthPicker = null;
		this.monthPickerAnchor = null;
		closeFloatingPanelsForRoot(this.contentEl);
	}

	private scheduleWake(): void {
		if (this.wakeTimer !== null) this.timerWindow?.clearTimeout(this.wakeTimer);
		this.wakeTimer = null;
		if (this.closed || !this.timerWindow) return;
		const now = this.clock();
		const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
		const next = Math.min(midnight.getTime(), this.taskSummary?.counts.nextStartChange() ?? Infinity);
		this.wakeTimer = this.timerWindow.setTimeout(() => {
			this.wakeTimer = null;
			this.refreshClock();
		}, Math.max(1, next - now.getTime()));
	}

	private readonly refreshClock = (): void => {
		this.render();
		this.taskSummary?.refresh();
		this.scheduleWake();
	};

	private bindWindowListeners(): void {
		this.stopWindowListeners?.();
		this.input?.dispose();
		this.input = bindMiniCalendarInput(this.contentEl, () => {
			this.noteOpener.invalidate();
			this.closePicker();
			closeBoundOperonHoverTooltips(this.contentEl);
			if (!this.contentEl.contains(this.contentEl.ownerDocument.activeElement)) this.focusCalendar();
		});
		const doc = this.contentEl.ownerDocument;
		const win = doc.defaultView;
		this.timerWindow = win;
		const retainFocus = (): void => {
			if (!this.contentEl.contains(doc.activeElement)) this.focusCalendar();
		};
		this.contentEl.addEventListener('pointerdown', retainFocus);
		this.contentEl.addEventListener('pointerover', this.onCellPointer);
		this.contentEl.addEventListener('pointerout', this.onCellPointer);
		this.contentEl.addEventListener('pointermove', this.onCellPointer);
		win?.addEventListener('blur', this.clearPreview);
		doc.addEventListener('visibilitychange', this.refreshClock);
		win?.addEventListener('focus', this.refreshClock);
		win?.addEventListener('pageshow', this.refreshClock);
		this.stopWindowListeners = () => {
			this.contentEl.removeEventListener('pointerdown', retainFocus);
			this.contentEl.removeEventListener('pointerover', this.onCellPointer);
			this.contentEl.removeEventListener('pointerout', this.onCellPointer);
			this.contentEl.removeEventListener('pointermove', this.onCellPointer);
			win?.removeEventListener('blur', this.clearPreview);
			doc.removeEventListener('visibilitychange', this.refreshClock);
			win?.removeEventListener('focus', this.refreshClock);
			win?.removeEventListener('pageshow', this.refreshClock);
			if (this.wakeTimer !== null) win?.clearTimeout(this.wakeTimer);
			this.wakeTimer = null;
		};
		this.scheduleWake();
	}

	private dispose(): void {
		this.compactWeek?.dispose();
		this.compactWeek = null;
		this.compactDay = null;
		this.taskSummary?.dispose();
		this.taskSummary = null;
		this.scroller?.dispose();
		this.scroller = null;
		this.dateNavigation = null;
		this.clearPreview();
		this.input?.dispose();
		this.input = null;
		this.noteOpener.invalidate();
		this.stopMigration?.();
		this.stopMigration = null;
		this.stopWindowListeners?.();
		this.stopWindowListeners = null;
		this.timerWindow = null;
		this.closePicker();
		cleanupOperonHoverTooltips(this.contentEl);
	}
}
