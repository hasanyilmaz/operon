import { setIcon } from 'obsidian';
import { t } from '../../core/i18n';
import { KANBAN_SORT_FIELD_OPTIONS, type KanbanSortRule } from '../../types/kanban';
import { setAccessibleLabelWithoutTooltip } from '../accessibility-label';
import { bindOperonHoverTooltip } from '../operon-hover-tooltip';
import { settingsAsyncHandler } from '../settings/async-settings-action';

export function getKanbanSortFieldOptions(custom: { field: string; label: string }[]) {
	return [
		...KANBAN_SORT_FIELD_OPTIONS.map(option => {
			if (option.value === '@pinned') return { value: option.value, label: t('filterSets', 'fieldPinned') };
			const key = option.value === 'projectSerial' ? 'projectSerials' : `kanbanSortField_${option.value}`;
			const label = t('settings', key);
			return { value: option.value, label: label === key ? option.label : label };
		}),
		...custom.map(option => ({ value: option.field, label: option.label })),
	];
}

export function renderKanbanSortControls(
	row: HTMLElement,
	rule: KanbanSortRule,
	index: string,
	fields: ReturnType<typeof getKanbanSortFieldOptions>,
	update: (edit: (current: KanbanSortRule) => void, redraw: boolean) => Promise<void>,
): void {
	const pinned = rule.field === '@pinned';
	row.createSpan({ text: t('settings', 'kanbanSortBy'), cls: 'operon-kanban-sort-label' });
	const fieldSelect = row.createEl('select', { cls: 'operon-kanban-sort-select' });
	setAccessibleLabelWithoutTooltip(fieldSelect, t('settings', 'kanbanSortFieldAria', { index }));
	for (const { label, value } of fields) fieldSelect.add(new Option(label, value));
	fieldSelect.value = rule.field;
	fieldSelect.addEventListener('change', settingsAsyncHandler('kanban sort field change failed', () => {
		const field = fieldSelect.value;
		return update(current => {
			current.field = field;
			if (field === '@pinned') current.direction = 'desc';
		}, pinned || field === '@pinned');
	}));

	const toggle = (label: string, edit: (current: KanbanSortRule) => void) => {
		const button = row.createEl('button', { cls: 'operon-kanban-sort-toggle', attr: { type: 'button' } });
		setAccessibleLabelWithoutTooltip(button, label, row);
		bindOperonHoverTooltip(button, { content: label, taskColor: null });
		button.addEventListener('click', settingsAsyncHandler('kanban sort toggle failed', () => update(edit, true)));
		return button;
	};
	const descending = rule.direction === 'desc';
	const direction = pinned
		? t('settings', descending ? 'kanbanPinnedFirst' : 'kanbanUnpinnedFirst')
		: t('settings', descending ? 'kanbanSortDesc' : 'kanbanSortAsc');
	const directionButton = toggle(t('settings', 'kanbanSortDirectionAria', { index, direction }), current => {
		current.direction = current.direction === 'asc' ? 'desc' : 'asc';
	});
	if (pinned) {
		directionButton.setText(direction);
		return;
	}
	directionButton.addClass('operon-kanban-sort-direction-toggle');
	setIcon(directionButton, rule.direction === 'asc' ? 'arrow-down-a-z' : 'arrow-down-z-a');
	const placement = t('settings', rule.empty === 'first' ? 'kanbanSortEmptyFirst' : 'kanbanSortEmptyLast');
	toggle(t('settings', 'kanbanSortEmptyAria', { index, placement }), current => {
		current.empty = current.empty === 'last' ? 'first' : 'last';
	}).setText(placement);
}
