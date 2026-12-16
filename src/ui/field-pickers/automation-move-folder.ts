import type { Vault } from 'obsidian';
import { isVaultConfigPath } from '../../core/vault-path-safety';
import { t } from '../../core/i18n';
import type { AutomationAction } from '../../core/automation-rules';
import { createFloatingPanel, scrollChildIntoView, type FloatingPanel } from './common';

/** Typing edits the draft directly. Only choosing the root option may set the root marker. */
export function bindMoveFolderInput(input: HTMLInputElement, vault: Vault, action: AutomationAction, changed: () => void): () => void {
	const root = '/ · ' + t('settings', 'tasksBulkVaultRoot');
	const label = t('settings', 'fileTaskPipelineLocationFolder');
	input.placeholder = label;
	input.setAttribute('aria-label', label);
	input.setAttribute('role', 'combobox');
	input.setAttribute('aria-autocomplete', 'list');
	input.setAttribute('aria-expanded', 'false');
	input.autocomplete = 'off';
	input.value = action.valueEncoding === 'vault-root-v1' ? root : String(action.value);

	let folders: string[] | undefined;
	let picker: FloatingPanel | undefined;
	let list: HTMLElement;
	let matches: string[] = [];
	let active = -1;
	let items: HTMLButtonElement[] = [];
	const close = () => picker?.close();
	const select = (path: string) => {
		input.value = path === '/' ? root : path;
		action.value = path === '/' ? '' : path;
		if (path === '/') action.valueEncoding = 'vault-root-v1';
		else delete action.valueEncoding;
		close();
		changed();
	};
	const render = () => {
		// Cache only for this interaction. A later opening can see newly created folders.
		folders ??= vault.getAllFolders(false).map(folder => folder.path).filter(path => !isVaultConfigPath(path, vault.configDir)).sort();
		const query = action.valueEncoding === 'vault-root-v1' ? '' : input.value.trim().toLowerCase();
		matches = root.toLowerCase().includes(query) ? ['/'] : [];
		for (const path of folders) {
			if (!query || path.toLowerCase().includes(query)) matches.push(path);
			if (matches.length >= 24) break;
		}
		active = -1;
		input.removeAttribute('aria-activedescendant');
		if (!matches.length) { close(); return; }
		if (!picker) {
			picker = createFloatingPanel(input, 'operon-floating-panel operon-searchable-option-picker-panel operon-move-folders', () => {
				picker = undefined;
				items = [];
				input.setAttribute('aria-expanded', 'false');
				input.removeAttribute('aria-controls');
				input.removeAttribute('aria-activedescendant');
			}, { outsideClickExclusions: [input], shouldHandleEscape: () => false });
			list = picker.panel.createDiv('operon-searchable-option-picker-list');
			list.id = 'operon-folders-' + crypto.randomUUID();
			list.setAttribute('role', 'listbox');
			list.setAttribute('aria-label', label);
			input.setAttribute('aria-expanded', 'true');
			input.setAttribute('aria-controls', list.id);
		}
		list.empty();
		list.scrollTop = 0;
		items = matches.map((path, i) => {
			const item = list.createEl('button', { type: 'button', cls: 'operon-searchable-option-picker-item',
				text: path === '/' ? root : path, attr: { role: 'option', tabindex: '-1' } });
			item.id = list.id + '-' + i;
			// A secondary click or a touch scroll must never select a destination.
			item.addEventListener('mousedown', event => event.preventDefault());
			item.addEventListener('click', event => { if (!event.button) select(path); });
			return item;
		});
	};
	const open = () => {
		if (picker) return;
		folders = undefined;
		render();
		if (action.valueEncoding === 'vault-root-v1') input.select();
	};
	input.addEventListener('focus', open);
	input.addEventListener('click', open);
	input.addEventListener('input', () => {
		delete action.valueEncoding;
		action.value = input.value.normalize('NFC');
		changed();
		render();
	});
	input.addEventListener('keydown', event => {
		if (event.isComposing) return;
		if (event.key === 'Tab') { close(); return; }
		if (event.key === 'Enter' && picker) {
			event.preventDefault();
			if (active >= 0) select(matches[active]);
			else close();
			return;
		}
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
		event.preventDefault();
		if (!picker) open();
		if (!picker) return;
		items[active]?.classList.remove('is-active');
		active = Math.max(0, Math.min(matches.length - 1, active + (event.key === 'ArrowDown' ? 1 : -1)));
		const item = items[active];
		item.classList.add('is-active');
		input.setAttribute('aria-activedescendant', item.id);
		scrollChildIntoView(list, item);
	});
	return close;
}
