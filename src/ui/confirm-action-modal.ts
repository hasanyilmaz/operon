import { App, Modal } from 'obsidian';
import { bindOperonSurfaceTooltips } from './operon-surface-tooltips';

export interface ConfirmActionComparisonRow {
	label: string;
	currentValue: string;
	newValue: string;
	currentTotal?: string;
	newTotal?: string;
}

export interface ConfirmActionComparisonTable {
	requestedDeltaLabel: string;
	requestedDeltaValue: string;
	headers: {
		label: string;
		currentValue: string;
		newValue: string;
		currentTotal: string;
		newTotal: string;
	};
	rows: ConfirmActionComparisonRow[];
}

export interface ConfirmActionModalOptions {
	title: string;
	message: string;
	confirmText?: string;
	cancelText?: string;
	dismissText?: string;
	readOnly?: boolean;
	danger?: boolean;
	/** Called only by the explicit secondary button, before the result callback. */
	onCancelButton?: () => void;
	operonTooltips?: boolean;
	initialFocus?: 'confirm' | 'cancel';
	renderDetails?: (content: HTMLElement, title: HTMLElement) => void;
	detailsTable?: Array<{ label: string; before: string; after: string }>;
	comparisonTable?: ConfirmActionComparisonTable;
}

export class ConfirmActionModal extends Modal {
	private readonly options: ConfirmActionModalOptions;
	private readonly onCloseResult: (confirmed: boolean) => void;
	private resolved = false;
	private revision = 0;
	private unbindTooltips?: () => void;

	constructor(app: App, options: ConfirmActionModalOptions, onCloseResult: (confirmed: boolean) => void) {
		super(app);
		this.options = options;
		this.onCloseResult = onCloseResult;
	}

	onOpen(): void {
		if (this.options.operonTooltips) this.unbindTooltips = bindOperonSurfaceTooltips(this.modalEl);
		this.redraw(true);
	}

	redraw(initial = false): void {
		if (this.resolved) return;
		const revision = ++this.revision;
		const { contentEl } = this;
		const focused = initial ? -1 : Array.from(contentEl.querySelector('.operon-confirm-action-buttons')?.children ?? [])
			.findIndex(button => button === contentEl.ownerDocument.activeElement);
		this.modalEl.addClass('operon-confirm-action-modal');
		if (this.options.comparisonTable) {
			this.modalEl.addClass('operon-confirm-action-modal-wide');
		}
		contentEl.empty();
		this.titleEl.setText(this.options.title);
		this.options.renderDetails?.(contentEl, this.titleEl);
		if (this.options.comparisonTable) {
			this.renderComparisonTable(contentEl, this.options.comparisonTable);
		} else if (this.options.detailsTable?.length) {
			const table = contentEl.createDiv('operon-confirm-action-table');
			for (const row of this.options.detailsTable) {
				const item = table.createDiv('operon-confirm-action-table-row');
				item.createDiv({ cls: 'operon-confirm-action-table-label', text: row.label });
				if (row.after) {
					item.createDiv({ cls: 'operon-confirm-action-table-before', text: row.before });
					item.createDiv({ cls: 'operon-confirm-action-table-after', text: row.after });
					} else {
						item.createDiv({ cls: 'operon-confirm-action-table-value operon-confirm-action-table-value-full', text: row.before });
					}
				}
			}
			if (this.options.message) contentEl.createEl('p', { text: this.options.message });

			const actions = contentEl.createDiv('operon-confirm-action-buttons');

			if (this.options.readOnly) {
			const dismissButton = actions.createEl('button', { text: this.options.dismissText ?? 'Close' });
			dismissButton.addClass('mod-cta');
			dismissButton.addEventListener('click', () => {
				this.finish(false);
			});
			this.contentEl.ownerDocument.defaultView?.setTimeout(() => dismissButton.focus(), 0);
			return;
		}

		const cancelButton = actions.createEl('button', { text: this.options.cancelText ?? 'Cancel' });
		cancelButton.addEventListener('click', () => {
			if (this.resolved || revision !== this.revision) return;
			this.options.onCancelButton?.();
			this.finish(false);
		});

		const confirmButton = actions.createEl('button', { text: this.options.confirmText ?? 'Confirm' });
		confirmButton.addClass(this.options.danger ? 'mod-warning' : 'mod-cta');
		confirmButton.addEventListener('click', () => {
			if (revision === this.revision) this.finish(true);
		});
		const initialFocusButton = this.options.initialFocus === 'cancel' ? cancelButton : confirmButton;
		if (initial) this.contentEl.ownerDocument.defaultView?.setTimeout(() => {
			if (!this.resolved && revision === this.revision) initialFocusButton.focus();
		}, 0);
		else if (focused >= 0) (focused === 0 ? cancelButton : confirmButton).focus();
	}

	onClose(): void {
		this.unbindTooltips?.();
		this.contentEl.empty();
		if (!this.resolved) {
			this.resolved = true;
			this.onCloseResult(false);
		}
	}

	private finish(confirmed: boolean): void {
		if (this.resolved) return;
		this.resolved = true;
		this.close();
		this.onCloseResult(confirmed);
	}

	private renderComparisonTable(contentEl: HTMLElement, tableData: ConfirmActionComparisonTable): void {
		const summary = contentEl.createDiv('operon-confirm-action-summary');
		summary.createSpan({ cls: 'operon-confirm-action-summary-label', text: `${tableData.requestedDeltaLabel}:` });
		summary.createSpan({ cls: 'operon-confirm-action-summary-value', text: tableData.requestedDeltaValue });

		const tableWrap = contentEl.createDiv('operon-confirm-action-comparison');
		const table = tableWrap.createEl('table', { cls: 'operon-confirm-action-comparison-table' });
		const thead = table.createEl('thead');
		const headerRow = thead.createEl('tr');
		headerRow.createEl('th', { text: tableData.headers.label });
		headerRow.createEl('th', { text: tableData.headers.currentValue });
		headerRow.createEl('th', { text: tableData.headers.newValue });
		headerRow.createEl('th', { text: tableData.headers.currentTotal });
		headerRow.createEl('th', { text: tableData.headers.newTotal });

		const tbody = table.createEl('tbody');
		for (const row of tableData.rows) {
			const tr = tbody.createEl('tr');
			tr.createEl('td', { cls: 'operon-confirm-action-comparison-label', text: row.label });
			tr.createEl('td', { text: row.currentValue });
			tr.createEl('td', { text: row.newValue });
			tr.createEl('td', { text: row.currentTotal ?? '' });
			tr.createEl('td', { text: row.newTotal ?? '' });
		}
	}
}
