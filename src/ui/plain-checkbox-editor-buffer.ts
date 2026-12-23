import { measureMarkdownIndent } from '../core/markdown-list-items';

export const PLAIN_CHECKBOX_EDITOR_ROOT_LINE = '- operon-plain-checkbox-root';

const PLAIN_CHECKBOX_EDITOR_ROOT_PREFIX = `${PLAIN_CHECKBOX_EDITOR_ROOT_LINE}\n`;

// The shallowest checkbox sets the margin, including when tabs and spaces are mixed.
export function getPlainCheckboxBaseIndent(lines: readonly { indent: string }[]): string {
	let base = '';
	let minWidth = Infinity;
	for (const { indent } of lines) {
		if (!indent) return '';
		if (indent === base) continue;
		const width = measureMarkdownIndent(indent);
		if (width < minWidth) {
			minWidth = width;
			base = indent;
		}
	}
	return base;
}

export function getPlainCheckboxEditorIndent(indent: string, base: string): string {
	if (indent.startsWith(base)) return indent.slice(base.length);
	return ' '.repeat(Math.max(0, measureMarkdownIndent(indent) - measureMarkdownIndent(base)));
}

export function projectPlainCheckboxEditorValue(value: string): string {
	return `${PLAIN_CHECKBOX_EDITOR_ROOT_PREFIX}${unprojectPlainCheckboxEditorValue(value)}`;
}

export function unprojectPlainCheckboxEditorValue(value: string): string {
	return value.startsWith(PLAIN_CHECKBOX_EDITOR_ROOT_PREFIX)
		? value.slice(PLAIN_CHECKBOX_EDITOR_ROOT_PREFIX.length)
		: value;
}
