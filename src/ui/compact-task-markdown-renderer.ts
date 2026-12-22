import { type App, setIcon } from 'obsidian';
import { createOwnerElement } from '../core/dom-compat';
import { isMarkdownFenceLine } from '../core/markdown-fenced-lines';
import { collectMarkdownProtectedRanges } from '../core/markdown-protected-ranges';
import { bindTaskDescriptionWikilinkPreview } from './compact-chip-link-preview';
import { scanTaskWikiLinksInLine, type TaskWikiLinkMatch } from './task-wikilink-scanner';

export type CompactTaskMarkdownInteractionMode = 'interactive' | 'visual-only' | 'tooltip';

export type CompactTaskMarkdownNode =
	| { type: 'text'; value: string }
	| { type: 'code'; value: string }
	| { type: 'strong' | 'emphasis' | 'strikethrough' | 'underline'; children: CompactTaskMarkdownNode[] }
	| { type: 'highlight'; color?: string; children: CompactTaskMarkdownNode[] }
	| { type: 'wikilink'; target: string; label: string }
	| { type: 'markdown-link'; destination: string; label: string; external: boolean };

export type CompactTaskMarkdownLink = Extract<CompactTaskMarkdownNode, { type: 'wikilink' | 'markdown-link' }>;

export interface CompactTaskMarkdownRenderOptions {
	app?: App;
	value: string;
	sourcePath?: string;
	mode: CompactTaskMarkdownInteractionMode;
	/** Optional visible-character cap; truncates parsed text without breaking markup. */
	maxCharacters?: number;
	containerClassName?: string;
	linkClassName?: string;
	bindLink?: (anchor: HTMLElement, link: CompactTaskMarkdownLink) => void;
}

export interface CompactTaskMarkdownRenderResult {
	formatted: boolean;
	hasLinks: boolean;
}

interface MarkdownLinkMatch {
	end: number;
	label: string;
	destination: string;
	external: boolean;
}

const HIGHLIGHT_COLORS: Readonly<Record<string, string>> = {
	'🔴': 'red', '🟠': 'orange', '🟡': 'yellow',
	'🟢': 'green', '🔵': 'blue', '🟣': 'purple',
};

const ESCAPABLE_PUNCTUATION = /[!-/:-@[-`{-~]/u;
const URI_SCHEME = /^[a-z][a-z0-9+.-]*:/iu;
const SAFE_EXTERNAL_SCHEME = /^https?:\/\//iu;

/**
 * Parses only Operon's deliberately small, inline task-text Markdown subset.
 * It is synchronous, does not invoke Obsidian's Markdown post-processors, and
 * never materializes HTML, embeds, media, blocks, headings, or lists.
 */
export function parseCompactTaskMarkdown(value: string): CompactTaskMarkdownNode[] {
	return parseInline(value);
}

export function renderCompactNotePreview(container: HTMLElement, value: string): void {
	// Kanban clamps the preview to two lines. Keep list markers inert inside the note button.
	const lines = value.split(/\r\n?|\n/u, 2);
	const items = lines.map(line => /^[ \t]*(?:(?:-[ \t]*){3,}|(?:\*[ \t]*){3,})$/u.test(line)
		? null
		: /^([ \t]*)([-+*]|\d{1,9}[.)])[ \t]+(?:\[([ xX])\](?:[ \t]+|$))?/u.exec(line));
	if (!items.some(Boolean) || isMarkdownFenceLine(lines[0])) {
		renderCompactTaskMarkdown(container, { value, mode: 'visual-only' });
		return;
	}
	for (const [index, line] of lines.entries()) {
		const item = items[index];
		const marker = item?.[3];
		const done = marker === 'x' || marker === 'X';
		appendText(container, (index ? '\n' : '') + (item?.[1] ?? ''));
		if (marker !== undefined) {
			const icon = createOwnerElement(container, 'span');
			icon.className = 'operon-kanban-note-checkbox';
			setIcon(icon, done ? 'square-check-big' : 'square');
			container.appendChild(icon);
		} else if (item) {
			appendText(container, (item[2].length === 1 ? '•' : item[2]) + '\u00a0');
		}
		const label = createOwnerElement(container, done ? 's' : 'span');
		renderCompactTaskMarkdown(label, { value: item ? line.slice(item[0].length) : line, mode: 'visual-only' });
		container.appendChild(label);
	}
}

export function renderCompactTaskMarkdown(
	container: HTMLElement,
	options: CompactTaskMarkdownRenderOptions,
): CompactTaskMarkdownRenderResult {
	let nodes = parseCompactTaskMarkdown(options.value);
	if (options.maxCharacters !== undefined && Number.isFinite(options.maxCharacters)) {
		const limit = Math.max(1, Math.floor(options.maxCharacters));
		if (Array.from(flattenVisibleText(nodes)).length > limit) {
			let remaining = limit - 1;
			const shorten = (value: string): string => {
				const characters = Array.from(value), result = characters.slice(0, remaining).join('');
				remaining = Math.max(0, remaining - characters.length); return result;
			};
			const visit = (items: readonly CompactTaskMarkdownNode[]): CompactTaskMarkdownNode[] => items.flatMap<CompactTaskMarkdownNode>(node => {
				if (remaining === 0) return [];
				if ('children' in node) return [{ ...node, children: visit(node.children) }];
				if ('value' in node) return [{ ...node, value: shorten(node.value) }];
				return [{ ...node, label: shorten(node.label) }];
			});
			nodes = [...visit(nodes), { type: 'text', value: '…' }];
		}
	}
	const inspected = inspectNodes(nodes);
	const result = {
		formatted: inspected.formatted || flattenVisibleText(nodes) !== options.value,
		hasLinks: inspected.hasLinks,
	};
	container.addClass('operon-compact-task-markdown');
	container.addClass(`operon-compact-task-markdown--${options.mode}`);
	if (options.containerClassName) container.addClass(options.containerClassName);
	if (result.formatted) {
		appendNodes(container, nodes, options);
	} else {
		container.textContent = options.value;
	}
	return result;
}

export function isCompactTaskMarkdownLinkEventTarget(
	target: EventTarget | null,
	root: HTMLElement,
): boolean {
	if (!target || typeof (target as HTMLElement).closest !== 'function') return false;
	const link = (target as HTMLElement).closest('a.internal-link, a.external-link, [data-operon-table-link]');
	return !!link && root.contains(link);
}

function parseInline(value: string): CompactTaskMarkdownNode[] {
	const nodes: CompactTaskMarkdownNode[] = [];
	const protectedRanges = new Map(
		collectMarkdownProtectedRanges(value).map(range => [range.from, range]),
	);
	const wikilinks = new Map<number, TaskWikiLinkMatch>(
		scanTaskWikiLinksInLine(value, { includeEmbeds: false }).map(match => [match.from, match]),
	);
	let cursor = 0;
	let textStart = 0;

	const flushText = (to: number): void => {
		appendTextNode(nodes, value.slice(textStart, to));
	};

	while (cursor < value.length) {
		if (value[cursor] === '\\' && isEscapable(value[cursor + 1])) {
			flushText(cursor);
			appendTextNode(nodes, value[cursor + 1] ?? '');
			cursor += 2;
			textStart = cursor;
			continue;
		}

		const code = value[cursor] === '`' ? findCodeSpan(value, cursor) : null;
		if (code) {
			flushText(cursor);
			nodes.push({ type: 'code', value: code.value });
			cursor = code.end;
			textStart = cursor;
			continue;
		}

		const wikilink = wikilinks.get(cursor);
		if (wikilink) {
			flushText(cursor);
			nodes.push({
				type: 'wikilink',
				target: wikilink.linktext,
				label: wikilink.alias ?? wikilink.linktext,
			});
			cursor = wikilink.to;
			textStart = cursor;
			continue;
		}

		if (value[cursor] === '[' && value[cursor - 1] !== '!') {
			const markdownLink = findMarkdownLink(value, cursor);
			if (markdownLink) {
				flushText(cursor);
				if (isSafeLinkDestination(markdownLink.destination)) {
					nodes.push({
						type: 'markdown-link',
						destination: markdownLink.destination,
						label: markdownLink.label,
						external: markdownLink.external,
					});
				} else {
					appendTextNode(nodes, value.slice(cursor, markdownLink.end));
				}
				cursor = markdownLink.end;
				textStart = cursor;
				continue;
			}
		}

		const protectedRange = protectedRanges.get(cursor);
		if (protectedRange) {
			flushText(cursor);
			appendTextNode(nodes, value.slice(protectedRange.from, protectedRange.to));
			cursor = protectedRange.to;
			textStart = cursor;
			continue;
		}

		const format = findFormat(value, cursor, protectedRanges);
		if (format) {
			flushText(cursor);
			const content = value.slice(format.contentStart, format.contentEnd);
			const color = format.type === 'highlight' ? HIGHLIGHT_COLORS[content.slice(0, 2)] : undefined;
			nodes.push(color
				? { type: 'highlight', color, children: parseInline(content.slice(2)) }
				: { type: format.type, children: parseInline(content) });
			cursor = format.end;
			textStart = cursor;
			continue;
		}

		cursor++;
	}
	flushText(value.length);
	return nodes;
}

function findCodeSpan(value: string, start: number): { end: number; value: string } | null {
	const delimiterLength = countRun(value, start, '`');
	const delimiter = '`'.repeat(delimiterLength);
	let close = start + delimiterLength;
	while (close < value.length) {
		close = value.indexOf(delimiter, close);
		if (close < 0) return null;
		if (countRun(value, close, '`') === delimiterLength) {
			return {
				end: close + delimiterLength,
				value: value.slice(start + delimiterLength, close),
			};
		}
		close += delimiterLength;
	}
	return null;
}

function findMarkdownLink(value: string, start: number): MarkdownLinkMatch | null {
	let labelEnd = start + 1;
	for (; labelEnd < value.length; labelEnd++) {
		if (value[labelEnd] === '\\') {
			labelEnd++;
			continue;
		}
		if (value[labelEnd] === '\n' || value[labelEnd] === '\r' || value[labelEnd] === '[') return null;
		if (value[labelEnd] === ']') break;
	}
	if (labelEnd >= value.length || value[labelEnd + 1] !== '(') return null;
	const label = unescapeMarkdown(value.slice(start + 1, labelEnd));
	if (!label) return null;

	let depth = 1;
	let destinationEnd = labelEnd + 2;
	for (; destinationEnd < value.length; destinationEnd++) {
		const character = value[destinationEnd];
		if (character === '\\') {
			destinationEnd++;
			continue;
		}
		if (character === '\n' || character === '\r') return null;
		if (character === '(') depth++;
		if (character === ')') {
			depth--;
			if (depth === 0) break;
		}
	}
	if (depth !== 0) return null;
	const destination = unescapeMarkdown(value.slice(labelEnd + 2, destinationEnd).trim());
	if (!destination || /\s/u.test(destination)) return null;
	return {
		end: destinationEnd + 1,
		label,
		destination,
		external: SAFE_EXTERNAL_SCHEME.test(destination),
	};
}

function findFormat(
	value: string,
	start: number,
	protectedRanges: ReadonlyMap<number, { from: number; to: number }>,
): {
	type: 'strong' | 'emphasis' | 'strikethrough' | 'underline' | 'highlight';
	contentStart: number;
	contentEnd: number;
	end: number;
} | null {
	const candidates: Array<{
		delimiter: string;
		type: 'strong' | 'emphasis' | 'strikethrough' | 'underline' | 'highlight';
		wordBoundary: boolean;
	}> = [
		{ delimiter: '**', type: 'strong', wordBoundary: false },
		{ delimiter: '__', type: 'strong', wordBoundary: true },
		{ delimiter: '~~', type: 'strikethrough', wordBoundary: false },
		{ delimiter: '++', type: 'underline', wordBoundary: true },
		{ delimiter: '==', type: 'highlight', wordBoundary: false },
		{ delimiter: '*', type: 'emphasis', wordBoundary: false },
		{ delimiter: '_', type: 'emphasis', wordBoundary: true },
	];

	for (const candidate of candidates) {
		if (!value.startsWith(candidate.delimiter, start)) continue;
		if (!isOpeningDelimiter(value, start, candidate.delimiter, candidate.wordBoundary)) continue;
		const contentStart = start + candidate.delimiter.length;
		const contentEnd = findClosingDelimiter(
			value,
			contentStart,
			candidate.delimiter,
			candidate.wordBoundary,
			protectedRanges,
		);
		if (contentEnd < 0) continue;
		return {
			type: candidate.type,
			contentStart,
			contentEnd,
			end: contentEnd + candidate.delimiter.length,
		};
	}
	return null;
}

function findClosingDelimiter(
	value: string,
	from: number,
	delimiter: string,
	wordBoundary: boolean,
	protectedRanges: ReadonlyMap<number, { from: number; to: number }>,
): number {
	for (let cursor = from; cursor <= value.length - delimiter.length; cursor++) {
		const protectedRange = protectedRanges.get(cursor);
		if (protectedRange) {
			const trailingDelimiterStart = protectedRange.to - delimiter.length;
			cursor = value.startsWith(delimiter, trailingDelimiterStart)
				? trailingDelimiterStart - 1
				: protectedRange.to - 1;
			continue;
		}
		if (value[cursor] === '\\') {
			cursor++;
			continue;
		}
		if (value[cursor] === '`') {
			const code = findCodeSpan(value, cursor);
			if (code) {
				cursor = code.end - 1;
				continue;
			}
		}
		if (!value.startsWith(delimiter, cursor)) continue;
		if (cursor === from || /\s/u.test(value[cursor - 1] ?? '')) continue;
		if (
			(delimiter === '++'
				&& (value[cursor - 1] === '+' || value[cursor + delimiter.length] === '+'))
			|| (delimiter === '=='
				&& (value[cursor - 1] === '=' || value[cursor + delimiter.length] === '='))
		) continue;
		if (wordBoundary && isWordCharacter(value[cursor + delimiter.length])) continue;
		return cursor;
	}
	return -1;
}

function isOpeningDelimiter(value: string, start: number, delimiter: string, wordBoundary: boolean): boolean {
	const after = value[start + delimiter.length];
	if (!after || /\s/u.test(after) || after === delimiter[0]) return false;
	if (
		(delimiter === '++' && value[start - 1] === '+')
		|| (delimiter === '==' && value[start - 1] === '=')
	) return false;
	if (wordBoundary && isWordCharacter(value[start - 1])) return false;
	return true;
}

function isSafeLinkDestination(destination: string): boolean {
	for (const character of destination) {
		const codePoint = character.codePointAt(0) ?? 0;
		if (codePoint <= 0x1F || codePoint === 0x7F) return false;
	}
	const scheme = URI_SCHEME.exec(destination);
	return !scheme || SAFE_EXTERNAL_SCHEME.test(destination);
}

function unescapeMarkdown(value: string): string {
	return value.replace(/\\([!-/:-@[-`{-~])/gu, '$1');
}

function isEscapable(value: string | undefined): boolean {
	return Boolean(value && ESCAPABLE_PUNCTUATION.test(value));
}

function isWordCharacter(value: string | undefined): boolean {
	return Boolean(value && /[\p{L}\p{N}_]/u.test(value));
}

function countRun(value: string, start: number, character: string): number {
	let length = 0;
	while (value[start + length] === character) length++;
	return length;
}

function appendTextNode(nodes: CompactTaskMarkdownNode[], value: string): void {
	if (!value) return;
	const previous = nodes[nodes.length - 1];
	if (previous?.type === 'text') {
		previous.value += value;
	} else {
		nodes.push({ type: 'text', value });
	}
}

function inspectNodes(nodes: readonly CompactTaskMarkdownNode[]): CompactTaskMarkdownRenderResult {
	let formatted = false;
	let hasLinks = false;
	for (const node of nodes) {
		if (node.type !== 'text') formatted = true;
		if (node.type === 'wikilink' || node.type === 'markdown-link') hasLinks = true;
		if ('children' in node) {
			const childResult = inspectNodes(node.children);
			formatted ||= childResult.formatted;
			hasLinks ||= childResult.hasLinks;
		}
	}
	return { formatted, hasLinks };
}

function flattenVisibleText(nodes: readonly CompactTaskMarkdownNode[]): string {
	return nodes.map(node => {
		if (node.type === 'text' || node.type === 'code') return node.value;
		if (node.type === 'wikilink') return node.label;
		if (node.type === 'markdown-link') return node.label;
		return flattenVisibleText(node.children);
	}).join('');
}

function appendNodes(
	container: HTMLElement,
	nodes: readonly CompactTaskMarkdownNode[],
	options: CompactTaskMarkdownRenderOptions,
): void {
	for (const node of nodes) {
		if (node.type === 'text') {
			appendText(container, node.value);
			continue;
		}
		if (node.type === 'code') {
			appendElement(container, 'code', 'operon-compact-task-markdown-code', node.value);
			continue;
		}
		if (node.type === 'wikilink' || node.type === 'markdown-link') {
			appendLink(container, node, options);
			continue;
		}
		const tagName = node.type === 'strong'
			? 'strong'
			: node.type === 'emphasis'
				? 'em'
				: node.type === 'strikethrough'
					? 's'
					: node.type === 'highlight'
						? 'mark'
						: 'span';
		const className = `operon-compact-task-markdown-${node.type}`;
		const element = createOwnerElement(container, tagName);
		element.className = className;
		if (node.type === 'highlight' && node.color) element.setAttribute('data-highlight', node.color);
		container.appendChild(element);
		appendNodes(element, node.children, options);
	}
}

function appendText(container: HTMLElement, value: string): void {
	if (!value) return;
	const span = createOwnerElement(container, 'span');
	span.textContent = value;
	container.appendChild(span);
}

function appendElement<K extends keyof HTMLElementTagNameMap>(
	container: HTMLElement,
	tagName: K,
	className: string,
	value: string,
): void {
	const element = createOwnerElement(container, tagName);
	element.className = className;
	element.textContent = value;
	container.appendChild(element);
}

function appendLink(
	container: HTMLElement,
	node: Extract<CompactTaskMarkdownNode, { type: 'wikilink' | 'markdown-link' }>,
	options: CompactTaskMarkdownRenderOptions,
): void {
	if (options.mode !== 'interactive' || !canActivateLink(node, options)) {
		const label = createOwnerElement(container, 'span');
		label.className = [
			'operon-compact-task-markdown-link-label',
			options.mode === 'tooltip' ? 'operon-hover-tooltip-link-label' : '',
			options.linkClassName ?? '',
		].filter(Boolean).join(' ');
		label.textContent = node.label;
		container.appendChild(label);
		return;
	}

	const anchor = createOwnerElement(container, 'a');
	anchor.classList.add(
		node.type === 'wikilink' || !node.external ? 'internal-link' : 'external-link',
		'operon-compact-task-markdown-link',
	);
	if (options.linkClassName) anchor.classList.add(options.linkClassName);
	anchor.textContent = node.label;
	if (options.bindLink) {
		options.bindLink(anchor, node);
		container.appendChild(anchor);
		return;
	}
	anchor.setAttribute('draggable', 'false');
	anchor.draggable = false;
	anchor.addEventListener('pointerdown', stopPropagation);
	anchor.addEventListener('dragstart', preventDrag);
	anchor.addEventListener('mouseover', stopPropagation);
	anchor.addEventListener('mousemove', stopPropagation);
	if (node.type === 'wikilink' || !node.external) {
		anchor.setAttribute('data-href', node.type === 'wikilink' ? node.target : node.destination);
		anchor.setAttribute('href', node.type === 'wikilink' ? node.target : node.destination);
		anchor.addEventListener('click', event => {
			event.preventDefault();
			event.stopPropagation();
			const destination = node.type === 'wikilink' ? node.target : node.destination;
			void options.app?.workspace.openLinkText(destination, options.sourcePath ?? '', false);
		});
		bindTaskDescriptionWikilinkPreview(
			options.app as App,
			anchor,
			node.type === 'wikilink' ? node.target : node.destination,
			options.sourcePath ?? '',
		);
	} else {
		anchor.setAttribute('href', node.destination);
		anchor.setAttribute('target', '_blank');
		anchor.setAttribute('rel', 'noopener noreferrer');
		anchor.addEventListener('click', stopPropagation);
	}
	container.appendChild(anchor);
}

function canActivateLink(
	node: Extract<CompactTaskMarkdownNode, { type: 'wikilink' | 'markdown-link' }>,
	options: CompactTaskMarkdownRenderOptions,
): boolean {
	if (node.type === 'markdown-link' && node.external) return true;
	return Boolean(options.app && options.sourcePath);
}

function stopPropagation(event: Event): void {
	event.stopPropagation();
}

function preventDrag(event: Event): void {
	event.preventDefault();
	event.stopPropagation();
}
