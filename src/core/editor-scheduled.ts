import type { OperonField } from '../types/fields';
import type { KeyMapping } from '../types/settings';
import { planFileTaskPropertyWrite, type PropertyEditorDocument } from './property-editor-document';
import { isWritableRawYamlPropertyName } from './raw-yaml-property';
import { parseIsoDate } from './ui-date-format';
import { getManagedYamlAliases } from './yaml-fields';

export interface ScheduledSource {
	format: 'inline' | 'yaml';
	mapped: string;
	entries: { name: string; value: string | null }[];
}

export interface ScheduledEdit {
	source: ScheduledSource;
	value: string;
	/** Two YAML names: preserve this exact entry and remove only the other. */
	keep?: string;
}

export function inspectEditorDate(format: ScheduledSource['format'], text: string, fields: readonly OperonField[], mappings: KeyMapping[], key: 'dateScheduled' | 'dateDue' = 'dateScheduled', properties?: PropertyEditorDocument): ScheduledSource | 'mapping' | 'unsafe' {
	const aliases = getManagedYamlAliases(key, mappings);
	const mapped = aliases[0];
	const other = mappings.filter(item => item.canonicalKey !== key);
	if (mappings.length - other.length > 1 || mappings.some(item => item.canonicalKey === key && item.isSystem === false)
		|| mapped !== key && !isWritableRawYamlPropertyName(mapped, other, 'case-insensitive')
		|| other.some(item => item.visiblePropertyName?.toLowerCase() === key.toLowerCase())) return 'mapping';
	const entries: ScheduledSource['entries'] = [];
	if (format === 'inline') {
		for (const field of fields) {
			if (field.key !== key) continue;
			if (entries.length || !aliases.includes(field.sourceKey)) return 'unsafe';
			entries.push({ name: field.sourceKey, value: field.rawValue });
		}
	} else {
		// Share the writer's checks for anchors, duplicate names and unsupported YAML.
		if (!properties) {
			const plan = planFileTaskPropertyWrite(text, mappings, []);
			if (plan.status !== 'ready') return 'unsafe';
			properties = plan.properties;
		}
		for (const name of properties.order) {
			if (!aliases.some(alias => alias.toLowerCase() === name.toLowerCase())) continue;
			const value = properties.frontmatter[name];
			if (!aliases.includes(name) || properties.readonlyNames?.has(name)
				|| value !== null && typeof value !== 'string') return 'unsafe';
			entries.push({ name, value });
		}
	}
	return { format, mapped, entries };
}

export function dateNeedsConsent(source: ScheduledSource): boolean {
	const value = source.entries[0]?.value;
	return source.entries.length > 1 || !!value && !parseIsoDate(value);
}

// A lossless edit may converge independently. Destructive edits require the exact verified receipt.
export function matchesScheduledResult(source: ScheduledSource, edit: ScheduledEdit): boolean {
	if (source.format !== edit.source.format || source.mapped !== edit.source.mapped) return false;
	const [entry] = source.entries;
	if (edit.keep) {
		const kept = edit.source.entries.find(item => item.name === edit.keep);
		return source.entries.length === 1 && entry.name === edit.keep && entry.value === kept?.value;
	}
	if (!entry) return !edit.value && (source.format === 'inline' || !edit.source.entries.length);
	return source.entries.length === 1 && (entry.value ?? '') === edit.value
		&& (entry.name === (edit.source.entries[0]?.name ?? source.mapped) || source.format === 'inline' && !edit.source.entries.length);
}

// A second day chosen during the first save can use its verified baseline. An approval
// to remove a name or replace text must never transfer to a different source.
export function remainingScheduledEdit(current?: ScheduledEdit, submitted?: ScheduledEdit): ScheduledEdit | undefined {
	if (current === submitted) return undefined;
	if (current && submitted && !dateNeedsConsent(current.source)
		&& JSON.stringify(current.source) === JSON.stringify(submitted.source)) return undefined;
	return current;
}

export function matchesScheduledEdit(actual: ReturnType<typeof inspectEditorDate>, edit: ScheduledEdit, value: string): boolean {
	if (typeof actual === 'string' || JSON.stringify(actual) !== JSON.stringify(edit.source) || edit.value !== value) return false;
	if (actual.entries.length === 2) {
		const selected = actual.entries.find(entry => entry.name === edit.keep);
		return !!selected && (selected.value ?? '') === value;
	}
	return !edit.keep && (!value || !!parseIsoDate(value));
}
