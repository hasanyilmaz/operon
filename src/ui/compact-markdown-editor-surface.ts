import { taskTextLinkEditorExtension } from './task-text-link-editor';
import { Platform, TFile, normalizePath, type App } from 'obsidian';
import { Prec, type Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type {
	CompactTaskTextCommit,
	CompactTaskTextDraft,
	CompactTaskTextPolicy,
} from '../core/compact-task-text';
import { iterateMarkdownFencedBlocks } from '../core/markdown-fenced-lines';
import { getOwnerWindow } from '../core/dom-compat';
import {
	CompactMarkdownEditorController,
	type CompactSourceSyncResult,
	type CompactTextSelection,
	normalizeCompactTextSelection,
} from './compact-markdown-editor-controller';
import {
	resolveCompactEditorKeyIntent,
	type CompactEditorKeyIntent,
} from './compact-editor-key-intent';
import { compactEditorSurfaceScopeExtension } from './editor-augmentation-scope';
import { EmbeddedMarkdownSourceEditor } from './embedded-markdown-source-editor';
import { setAccessibleLabelWithoutTooltip } from './accessibility-label';
import { compactMarkdownUnderlineExtension } from './compact-markdown-underline-extension';

export interface CompactMarkdownEditorSurfaceOptions {
	onCompositionSettled?: () => void;
	app: App;
	sourceValue: string;
 openLinksInLightbox?: boolean;
	sourcePath?: string;
	placeholder?: string;
	ariaLabel: string;
	/** Defaults to the existing compact single-line behavior. */
	textPolicy?: CompactTaskTextPolicy;
	onUserChange?: (draft: CompactTaskTextDraft) => void;
	onSelectionChange?: () => void;
	/** Lets an owning surface handle local navigation before compact key intents run. */
	onKeyDown?: (event: KeyboardEvent, view?: EditorView) => boolean;
	/** Keeps a host-owned textarea fallback sized without coupling this shared surface to host CSS. */
	onTextareaLayout?: (textarea: HTMLTextAreaElement) => void;
	onIntent: (intent: Exclude<CompactEditorKeyIntent, 'none' | 'insert-line-break'>) => void;
}

export interface CompactMarkdownEditorSurface {
	getDraft(): CompactTaskTextDraft;
	getCommit(): CompactTaskTextCommit;
	getSelection?(): CompactTextSelection;
	setSelection?(selection: CompactTextSelection): void;
	replaceRange?(start: number, end: number, value: string): CompactTaskTextDraft;
	setSourceValue(value: string, sourcePath?: string): CompactSourceSyncResult;
	acceptCommittedValue(value: string, sourcePath?: string): void;
	focus(options?: FocusOptions): void;
	focusEnd(): void;
	selectAll(): void;
	refreshLayout(): void;
	destroy(): void;
}

interface CompactEditorBackend {
	getValue(): string;
	getSelection(): CompactTextSelection;
	setValue(value: string, selection?: CompactTextSelection): void;
	setSelection?(selection: CompactTextSelection): void;
	focus(options?: FocusOptions): void;
	focusEnd(): void;
	selectAll(): void;
	refreshLayout(): void;
	destroy(): void;
}

interface CompactEditorBackendCallbacks {
	onInput(value: string, selection: CompactTextSelection): void;
	onSelectionChange(): void;
	onCompositionStart(): void;
	onCompositionEnd(value: string, selection: CompactTextSelection): void;
	onKeyDown(event: KeyboardEvent, view?: EditorView): boolean;
}

interface CompactEditorBackendInput {
	container: HTMLElement;
	options: CompactMarkdownEditorSurfaceOptions;
	displayValue: string;
	sourcePath: string;
	callbacks: CompactEditorBackendCallbacks;
}

export interface CompactMarkdownEditorSurfaceDependencies {
	isPhone: () => boolean;
	createEmbeddedBackend: (input: CompactEditorBackendInput) => CompactEditorBackend;
	createTextareaBackend: (input: CompactEditorBackendInput) => CompactEditorBackend;
}

const DEFAULT_DEPENDENCIES: CompactMarkdownEditorSurfaceDependencies = {
	isPhone: () => Platform.isPhone,
	createEmbeddedBackend,
	createTextareaBackend,
};

export function createCompactMarkdownEditorSurface(
	container: HTMLElement,
	options: CompactMarkdownEditorSurfaceOptions,
	dependencies: CompactMarkdownEditorSurfaceDependencies = DEFAULT_DEPENDENCIES,
): CompactMarkdownEditorSurface {
	const textPolicy = options.textPolicy ?? 'single-line';
	const controller = new CompactMarkdownEditorController(options.sourceValue, textPolicy);
	let sourcePath = normalizeSourcePath(options.sourcePath);
	let backend: CompactEditorBackend | null = null;
	let suppressInput = false;
	let destroyed = false;

	const callbacks: CompactEditorBackendCallbacks = {
		onInput: (value, selection) => {
			if (destroyed || suppressInput) return;
			const result = controller.applyUserInput(value, selection);
			if (!result) return;
			syncBackendProjection(result.displayValue, result.selection);
			options.onUserChange?.(result.draft);
		},
		onCompositionStart: () => {
			if (!destroyed) controller.beginComposition();
		},
		onCompositionEnd: (value, selection) => {
			if (destroyed) return;
			const result = controller.endComposition(value, selection);
			if (!result) {
				syncBackendProjection(
					controller.getDraft().displayValue,
					normalizeCompactTextSelection(value, selection, false),
				);
				options.onCompositionSettled?.();
				return;
			}
			syncBackendProjection(result.displayValue, result.selection);
			options.onUserChange?.(result.draft);
			options.onCompositionSettled?.();
		},
		onSelectionChange: () => {
			if (!destroyed) options.onSelectionChange?.();
		},
		onKeyDown: (event, view) => {
			if (destroyed) return false;
			if (
				event.isComposing
				|| controller.isCompositionActive()
				|| getLegacyKeyboardEventKeyCode(event) === 229
			) {
				return false;
			}
			if (options.onKeyDown?.(event, view)) return true;
			const intent = resolveCompactEditorKeyIntent({
				key: event.key,
				shiftKey: event.shiftKey,
				metaKey: event.metaKey,
				ctrlKey: event.ctrlKey,
				isComposing: event.isComposing,
				localCompositionActive: controller.isCompositionActive(),
				keyCode: getLegacyKeyboardEventKeyCode(event),
				textPolicy,
			});
			if (intent === 'none') return false;
			if (intent === 'insert-line-break') return false;
			event.preventDefault();
			event.stopPropagation();
			options.onIntent(intent);
			return true;
		},
	};

	createBackendForCurrentSource();

	function createBackendForCurrentSource(): void {
		if (destroyed) return;
		backend?.destroy();
		backend = null;
		container.empty();
		const input: CompactEditorBackendInput = {
			container,
			options,
			displayValue: controller.getDraft().displayValue,
			sourcePath,
			callbacks,
		};
		if (!dependencies.isPhone()) {
			try {
				backend = dependencies.createEmbeddedBackend(input);
				return;
			} catch {
				container.empty();
			}
		}
		try {
			backend = dependencies.createTextareaBackend(input);
		} catch (error) {
			container.empty();
			throw error;
		}
	}

	function syncBackendProjection(value: string, selection: CompactTextSelection): void {
		if (!backend || backend.getValue() === value) return;
		suppressInput = true;
		try {
			backend.setValue(value, selection);
		} finally {
			suppressInput = false;
		}
	}

	function syncSourceProjection(): void {
		if (!backend || controller.isCompositionActive()) return;
		const displayValue = controller.getDraft().displayValue;
		if (backend.getValue() === displayValue) return;
		suppressInput = true;
		try {
			backend.setValue(displayValue);
		} finally {
			suppressInput = false;
		}
	}

	return {
		getDraft: () => controller.getDraft(),
		getCommit: () => controller.getCommit(),
		getSelection: () => backend?.getSelection() ?? {
			anchor: controller.getDraft().displayValue.length,
			head: controller.getDraft().displayValue.length,
		},
		setSelection: selection => backend?.setSelection?.(selection),
		replaceRange: (start, end, value) => {
			const currentValue = backend?.getValue() ?? controller.getDraft().displayValue;
			const safeStart = Math.max(0, Math.min(start, currentValue.length));
			const safeEnd = Math.max(safeStart, Math.min(end, currentValue.length));
			const nextValue = `${currentValue.slice(0, safeStart)}${value}${currentValue.slice(safeEnd)}`;
			const selectionOffset = safeStart + value.length;
			const result = controller.applyUserInput(nextValue, {
				anchor: selectionOffset,
				head: selectionOffset,
			});
			if (!result) return controller.getDraft();
			syncBackendProjection(result.displayValue, result.selection);
			options.onUserChange?.(result.draft);
			return result.draft;
		},
		setSourceValue: (value, nextSourcePath) => {
			const result = controller.setSourceValue(value);
			if (result === 'conflict') return result;
			const normalizedPath = normalizeSourcePath(nextSourcePath ?? sourcePath);
			if (normalizedPath !== sourcePath) {
				sourcePath = normalizedPath;
				createBackendForCurrentSource();
			} else {
				syncSourceProjection();
			}
			return result;
		},
		acceptCommittedValue: (value, nextSourcePath) => {
			controller.acceptCommittedValue(value);
			const normalizedPath = normalizeSourcePath(nextSourcePath ?? sourcePath);
			if (normalizedPath !== sourcePath) {
				sourcePath = normalizedPath;
				createBackendForCurrentSource();
			} else {
				syncSourceProjection();
			}
		},
		focus: (options?: FocusOptions) => backend?.focus(options),
		focusEnd: () => backend?.focusEnd(),
		selectAll: () => backend?.selectAll(),
		refreshLayout: () => backend?.refreshLayout(),
		destroy: () => {
			if (destroyed) return;
			destroyed = true;
			backend?.destroy();
			backend = null;
			container.empty();
		},
	};
}

function createEmbeddedBackend(input: CompactEditorBackendInput): CompactEditorBackend {
	const host = input.container.createDiv('operon-compact-markdown-editor-host');
	let editor: EmbeddedMarkdownSourceEditor | null = null;
	let compositionEndTimer: number | null = null;
	try {
		const eventExtension = createEmbeddedEventExtension(
			() => editor,
			input.callbacks,
			host,
			() => {
				if (compositionEndTimer === null) return;
				getOwnerWindow(host).clearTimeout(compositionEndTimer);
				compositionEndTimer = null;
			},
			timer => {
				if (compositionEndTimer !== null) {
					getOwnerWindow(host).clearTimeout(compositionEndTimer);
				}
				compositionEndTimer = timer;
			},
		);
		editor = new EmbeddedMarkdownSourceEditor(input.options.app, host, {
			value: input.displayValue,
			placeholder: input.options.placeholder,
			className: 'operon-compact-markdown-editor',
			file: resolveSourceFile(input.options.app, input.sourcePath),
			showLineNumbers: false,
			showActiveLine: false,
			ariaLabel: input.options.ariaLabel,
			ariaMultiline: input.options.textPolicy === 'task-note',
			additionalExtensions: [
				compactEditorSurfaceScopeExtension,
    ...(input.options.openLinksInLightbox ? [taskTextLinkEditorExtension(input.options.app, view => ({from: 0, to: view.state.doc.length, sourcePath: input.sourcePath}))] : []),
				compactMarkdownUnderlineExtension,
				eventExtension,
			],
			onChange: value => {
				if (!editor) return;
				input.callbacks.onInput(value, editor.selection);
			},
		});
	} catch (error) {
		if (compositionEndTimer !== null) {
			getOwnerWindow(host).clearTimeout(compositionEndTimer);
		}
		editor?.destroy();
		host.remove();
		throw error;
	}

	return {
		getValue: () => editor?.value ?? '',
		getSelection: () => editor?.selection ?? { anchor: 0, head: 0 },
		setValue: (value, selection) => editor?.setValue(value, selection),
		setSelection: selection => editor?.setSelection(selection),
		focus: (options?: FocusOptions) => editor?.focus(options),
		focusEnd: () => editor?.focusEnd(),
		selectAll: () => editor?.selectAll(),
		refreshLayout: () => editor?.refreshLayout(),
		destroy: () => {
			if (compositionEndTimer !== null) {
				getOwnerWindow(host).clearTimeout(compositionEndTimer);
				compositionEndTimer = null;
			}
			editor?.destroy();
			editor = null;
			host.remove();
		},
	};
}

function createEmbeddedEventExtension(
	getEditor: () => EmbeddedMarkdownSourceEditor | null,
	callbacks: CompactEditorBackendCallbacks,
	host: HTMLElement,
	clearCompositionEndTimer: () => void,
	setCompositionEndTimer: (timer: number) => void,
): Extension {
	return Prec.highest(EditorView.domEventHandlers({
		keydown: (event, view) => callbacks.onKeyDown(event, view),
		keyup: () => {
			callbacks.onSelectionChange();
			return false;
		},
		mouseup: () => {
			getOwnerWindow(host).setTimeout(() => callbacks.onSelectionChange(), 0);
			return false;
		},
		focus: () => {
			callbacks.onSelectionChange();
			return false;
		},
		compositionstart: () => {
			clearCompositionEndTimer();
			callbacks.onCompositionStart();
			return false;
		},
		compositionend: () => {
			const ownerWindow = getOwnerWindow(host);
			const timer = ownerWindow.setTimeout(() => {
				const editor = getEditor();
				if (!editor) return;
				callbacks.onCompositionEnd(editor.value, editor.selection);
			}, 0);
			setCompositionEndTimer(timer);
			return false;
		},
	}));
}

export function continueNoteBullet(event: KeyboardEvent, view?: EditorView): boolean {
	if (event.key !== 'Enter' || !event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
	const textarea = event.currentTarget as HTMLTextAreaElement;
	let line: string, from: number;
	if (view) {
		const { selection, doc } = view.state;
		if (selection.ranges.length !== 1 || !selection.main.empty) return false;
		const current = doc.lineAt(selection.main.head);
		if (current.to !== selection.main.head) return false;
		line = current.text;
		from = current.from;
	} else {
		const { value, selectionStart: pos, selectionEnd } = textarea;
		if (pos !== selectionEnd || (pos < value.length && value[pos] !== '\n')) return false;
		from = value.lastIndexOf('\n', pos - 1) + 1;
		line = value.slice(from, pos);
	}
	const prefix = /^[ \t]*[-+*][ \t]+(?=\S)(?!\[[^\]]\](?:\s|$))/u.exec(line)?.[0];
	if (!prefix || /^\s*(?:(?:-\s*){3,}|(?:\*\s*){3,})$/u.test(line)) return false;
	// The persisted note trims leading whitespace, so its first bullet is always top-level.
	const insert = '\n' + (from ? prefix : prefix.trimStart());
	if (view) {
		const { node } = view.domAtPos(view.state.selection.main.head - 1);
		if (node.parentElement?.closest('.HyperMD-codeblock')) return false;
		view.dispatch(view.state.replaceSelection(insert), { scrollIntoView: true, userEvent: 'input' });
	} else {
		const before = textarea.value.slice(0, textarea.selectionStart);
		if (/```|~~~/u.test(before)) {
			const end = before.split('\n').length;
			for (const block of iterateMarkdownFencedBlocks(before)) if (block.contentEndLine === end) return false;
		}
		textarea.setRangeText(insert, textarea.selectionStart, textarea.selectionEnd, 'end');
		textarea.dispatchEvent(new Event('input', { bubbles: true }));
	}
	event.preventDefault();
	event.stopPropagation();
	return true;
}

function createTextareaBackend(input: CompactEditorBackendInput): CompactEditorBackend {
	const editor = input.container.createEl('textarea', {
		cls: 'operon-compact-markdown-editor-fallback',
		attr: {
			rows: '1',
			spellcheck: 'true',
			placeholder: input.options.placeholder ?? '',
			'aria-multiline': input.options.textPolicy === 'task-note' ? 'true' : 'false',
			enterkeyhint: input.options.textPolicy === 'task-note' ? 'enter' : 'done',
		},
	});
	let compositionEndTimer: number | null = null;
	setAccessibleLabelWithoutTooltip(editor, input.options.ariaLabel);
	editor.value = input.displayValue;
	input.options.onTextareaLayout?.(editor);
	editor.addEventListener('input', () => {
		input.callbacks.onInput(editor.value, readTextareaSelection(editor));
		input.options.onTextareaLayout?.(editor);
	});
	for (const eventName of ['focus', 'click', 'mouseup', 'select', 'keyup'] as const) {
		editor.addEventListener(eventName, () => input.callbacks.onSelectionChange());
	}
	editor.addEventListener('compositionstart', () => {
		if (compositionEndTimer !== null) {
			getOwnerWindow(editor).clearTimeout(compositionEndTimer);
			compositionEndTimer = null;
		}
		input.callbacks.onCompositionStart();
	});
	editor.addEventListener('compositionend', () => {
		const ownerWindow = getOwnerWindow(editor);
		if (compositionEndTimer !== null) ownerWindow.clearTimeout(compositionEndTimer);
		compositionEndTimer = ownerWindow.setTimeout(() => {
			compositionEndTimer = null;
			input.callbacks.onCompositionEnd(editor.value, readTextareaSelection(editor));
		}, 0);
	});
	editor.addEventListener('keydown', event => input.callbacks.onKeyDown(event));

	return {
		getValue: () => editor.value,
		getSelection: () => readTextareaSelection(editor),
		setValue: (value, selection) => {
			editor.value = value;
			if (selection) {
				editor.setSelectionRange(selection.anchor, selection.head);
			}
			input.options.onTextareaLayout?.(editor);
		},
		setSelection: selection => editor.setSelectionRange(selection.anchor, selection.head),
		focus: (options?: FocusOptions) => editor.focus(options),
		focusEnd: () => {
			editor.focus();
			const end = editor.value.length;
			editor.setSelectionRange(end, end);
		},
		selectAll: () => {
			editor.focus();
			editor.select();
		},
		refreshLayout: () => input.options.onTextareaLayout?.(editor),
		destroy: () => {
			if (compositionEndTimer !== null) {
				getOwnerWindow(editor).clearTimeout(compositionEndTimer);
				compositionEndTimer = null;
			}
			editor.remove();
		},
	};
}

function readTextareaSelection(editor: HTMLTextAreaElement): CompactTextSelection {
	return {
		anchor: editor.selectionStart ?? 0,
		head: editor.selectionEnd ?? editor.selectionStart ?? 0,
	};
}

function resolveSourceFile(app: App, sourcePath: string): TFile | null {
	if (!sourcePath) return null;
	const source = app.vault.getAbstractFileByPath(sourcePath);
	return source instanceof TFile ? source : null;
}

function normalizeSourcePath(sourcePath: string | undefined): string {
	const trimmed = sourcePath?.trim() ?? '';
	return trimmed ? normalizePath(trimmed) : '';
}

function getLegacyKeyboardEventKeyCode(event: KeyboardEvent): number | undefined {
	return (event as unknown as { keyCode?: number }).keyCode;
}
