import { parseYaml } from 'obsidian';
import type { KeyMapping } from '../types/settings';
import { buildReverseMapping, readYamlFields } from './yaml-fields';

export function parseYamlFrontmatter(content: string): { raw: string; values: Record<string, unknown> } | null {
	const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u);
	if (!match) return null;
	try {
		const parsed: unknown = parseYaml(match[1]);
		return isPlainRecord(parsed) ? { raw: match[1], values: parsed } : null;
	} catch {
		return null;
	}
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object'
		&& value !== null
		&& !Array.isArray(value)
		&& Object.getPrototypeOf(value) === Object.prototype;
}

/** Look back only from a candidate on its own line, skipping comments and blank lines. */
function followsYamlColon(raw: string, end: number): boolean {
	while (end > 0) {
		const start = raw.lastIndexOf('\n', end - 1) + 1;
		const line = raw.slice(start, end).trim();
		if (line && !line.startsWith('#')) return line.endsWith(':') || /:[ \t]+#/u.test(line);
		end = start - 1;
	}
	return false;
}

/** Let YAML distinguish flow entries and quoted text from a literal root property. */
function matchesProbedId(raw: string, key: string, id: string): boolean {
	// Mark only complete decimal tokens. Changing another property must never create our key.
	let marker = 'x' + id;
	while (key.includes(marker)) marker += marker;
	const marked = raw.replace(/([:\n][ \t]*)(\d{7})(?=[ \t]*(?:[,}#\r\n]|$))/gu,
		(token: string, prefix: string, digits: string, offset: number) => {
			if (digits !== id || (prefix[0] === '\n' && !followsYamlColon(raw, offset))) return token;
			return prefix + marker;
		});
	if (marked === raw) return false;
	try {
		const probe: unknown = parseYaml(marked);
		return isPlainRecord(probe) && probe[key] === marker;
	} catch {
		return false;
	}
}

/** YAML can turn 12345e2 or 001234567 into a different seven-digit ID. */
function matchesNumericYamlId(raw: string, key: string, id: string): boolean {
	// Only numeric IDs need their original spelling. Use the existing header, never the note body.
	const names = [key, JSON.stringify(key), "'" + key.replace(/'/gu, "''") + "'"];
	let indent: number | undefined;
	let found = false;
	let continuation = false;
	for (const [line] of raw.matchAll(/[^\r\n]+/gu)) {
		const text = line.replace(/^[ \t]+/u, '');
		if (!text || text.startsWith('#')) continue;
		const depth = line.length - text.length;
		indent ??= depth;
		let value = text;
		if (continuation) {
			if (depth <= indent) return false;
		} else {
			if (depth !== indent) continue;
			const name = names.find(candidate => text.startsWith(candidate));
			if (!name) {
				// Flow maps, explicit keys and escaped keys cannot be located by indentation alone.
				if (!found && /^(?:[?{]|"[^"]*\\|<<:)/u.test(text)) return matchesProbedId(raw, key, id);
				continue;
			}
			const tail = text.slice(name.length).replace(/^[ \t]+/u, '');
			if (!tail.startsWith(':')) continue;
			if (found) return false;
			value = tail.slice(1).replace(/^[ \t]+/u, '');
			if (!value || value.startsWith('#')) {
				continuation = true;
				continue;
			}
		}
		if (value.match(/^(\d{7})(?:[ \t]+(?:#[^\r\n]*)?)?$/u)?.[1] !== id) return false;
		found = true;
		continuation = false;
	}
	return found;
}

/** Reads can resolve mirrored aliases. A patch must still have a single writable ID. */
export function readYamlOperonId(
	raw: string,
	values: Record<string, unknown>,
	keys: readonly string[],
	mode: 'read' | 'write',
): string | null {
	let operonId: string | null = null;
	for (const key of keys) {
		if (!Object.prototype.hasOwnProperty.call(values, key)) continue;
		const value = values[key];
		if (value == null || (typeof value === 'string' && !value.trim())) continue;
		if (typeof value !== 'string' && typeof value !== 'number') return null;
		const id = String(value);
		if (typeof value === 'number' && !matchesNumericYamlId(raw, key, id)) return null;
		if (operonId && (mode === 'write' || id !== operonId)) return null;
		operonId = id;
	}
	return operonId;
}

export function readYamlTaskSource(content: string, keyMappings: KeyMapping[]): {
	operonId: string;
	fieldValues: Record<string, string>;
	tags: string[];
} | null {
	const document = parseYamlFrontmatter(content);
	if (!document) return null;
	const { raw, values } = document;
	// Canonical field names take precedence over a colliding display name.
	const reverse = buildReverseMapping(keyMappings);
	const keys = Object.keys(values).filter(key => (reverse.get(key) ?? key) === 'operonId');
	const operonId = readYamlOperonId(raw, values, keys, 'read');
	if (!operonId) return null;
	const fieldValues = readYamlFields(values, keyMappings, reverse);
	fieldValues['operonId'] = operonId;
	return { operonId, fieldValues, tags: normalizeYamlTags(values['tags']) };
}

function normalizeYamlTags(value: unknown): string[] {
	if (Array.isArray(value)) return value.map(item => String(item).trim()).filter(Boolean);
	if (typeof value !== 'string') return [];
	return value.split(/[;,]/u).map(item => item.trim()).filter(Boolean);
}
