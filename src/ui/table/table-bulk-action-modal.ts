import { App, Modal } from 'obsidian';
import type { IndexedTask } from '../../types/fields';
import type { OperonSettings } from '../../types/settings';
import { composeStatusValue } from '../../types/pipeline';
import { t } from '../../core/i18n';
import { bulkParentCandidates } from './table-bulk-parent';

export class TableBulkActionModal extends Modal {
	constructor(
		app: App,
		private readonly settings: OperonSettings,
		private readonly tasks: readonly IndexedTask[],
		private readonly selectedIds: readonly string[],
		private readonly onApply: (payload: Record<string, string>) => void,
		private readonly onDelete: () => void,
	) { super(app); }

	onOpen(): void {
		this.modalEl.addClass('operon-table-bulk-modal');
		this.titleEl.setText(t('table', 'bulkActions', { count: String(this.selectedIds.length) }));
		const fieldLabel = this.contentEl.createEl('label', { text: t('table', 'bulkField') });
		const field = fieldLabel.createEl('select');
		for (const [key, label] of [
			['status', t('table', 'bulkStatus')], ['priority', t('table', 'bulkPriority')],
			['dateDue', t('table', 'bulkDue')], ['dateScheduled', t('table', 'bulkScheduled')],
			['parentTask', t('table', 'bulkParent')],
		]) field.createEl('option', { text: label, value: key });
		const valueLabel = this.contentEl.createEl('label', { text: t('table', 'bulkValue') });
		const valueContainer = valueLabel.createDiv();
		let value: HTMLSelectElement | HTMLInputElement;
		const renderValue = (): void => {
			valueContainer.empty();
			if (field.value === 'dateDue' || field.value === 'dateScheduled') {
				value = valueContainer.createEl('input', { type: 'date' });
				return;
			}
			const select = valueContainer.createEl('select');
			value = select;
			if (field.value === 'status') {
				for (const pipeline of this.settings.pipelines) for (const status of pipeline.statuses) {
					const statusValue = composeStatusValue(pipeline.name, status.label);
					select.createEl('option', { text: statusValue, value: statusValue });
				}
			} else if (field.value === 'priority') {
				select.createEl('option', { text: t('table', 'bulkClear'), value: '' });
				for (const priority of this.settings.priorities) select.createEl('option', { text: priority.label, value: priority.label });
			} else {
				select.createEl('option', { text: t('table', 'bulkNoParent'), value: '' });
				for (const task of bulkParentCandidates(this.tasks, this.selectedIds)) {
					select.createEl('option', { text: `${task.description} (${task.operonId})`, value: task.operonId });
				}
			}
		};
		renderValue();
		field.addEventListener('change', renderValue);
		const actions = this.contentEl.createDiv('modal-button-container');
		const remove = actions.createEl('button', { text: t('table', 'bulkDelete') });
		remove.addClass('mod-warning');
		remove.addEventListener('click', () => { this.close(); this.onDelete(); });
		const apply = actions.createEl('button', { text: t('table', 'bulkApply') });
		apply.addClass('mod-cta');
		apply.addEventListener('click', () => {
			if (field.value === 'status' && !value.value) return;
			const payload = { [field.value]: value.value };
			this.close();
			this.onApply(payload);
		});
	}

	onClose(): void { this.contentEl.empty(); }
}
