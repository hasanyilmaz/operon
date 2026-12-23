import assert from 'node:assert/strict';
import { EditorState, EditorSelection, RangeSet, type TransactionSpec } from '@codemirror/state';
import { Decoration, type EditorView } from '@codemirror/view';
import { plainCheckboxEditorRootField } from '../src/ui/plain-checkbox-popover';
import type { App } from 'obsidian';
import {
	continueNoteBullet,
	createCompactMarkdownEditorSurface,
	type CompactMarkdownEditorSurfaceDependencies,
} from '../src/ui/compact-markdown-editor-surface';
import {
	PLAIN_CHECKBOX_EDITOR_ROOT_LINE,
	getPlainCheckboxBaseIndent,
	getPlainCheckboxEditorIndent,
	projectPlainCheckboxEditorValue,
	unprojectPlainCheckboxEditorValue,
} from '../src/ui/plain-checkbox-editor-buffer';

let assertions = 0;

function equal<T>(actual: T, expected: T, message?: string): void {
	assert.equal(actual, expected, message);
	assertions += 1;
}

function deepEqual(actual: unknown, expected: unknown, message?: string): void {
	assert.deepEqual(actual, expected, message);
	assertions += 1;
}

async function run(): Promise<void> {
	const baseIndent = (...indents: string[]) => getPlainCheckboxBaseIndent(indents.map(indent => ({ indent })));
	equal(baseIndent(), '');
	equal(baseIndent('    '), '    ');
	equal(baseIndent('    ', '        ', '    '), '    ');
	equal(baseIndent('\t\t', '\t', '\t  '), '\t');
	equal(baseIndent('  ', ''), '');
	equal(baseIndent('    ', '\t', '        '), '    ');
	equal(baseIndent('\t\t', '  ', '    '), '  ');
	equal(baseIndent('  ', '    ', '        ', '    '), '  ');
	const indents = ['  ', '\t', '        ', '    '];
	const common = baseIndent(...indents);
	deepEqual(indents.map(indent => getPlainCheckboxEditorIndent(indent, common)), ['', '  ', '      ', '  ']);
	equal(getPlainCheckboxEditorIndent('\t\t', '\t'), '\t');
	equal(getPlainCheckboxEditorIndent('    ', '\t'), '');

	const indentedCheckboxes = '\t- [ ] First\n\t- [ ] Second\n- [ ] Third';
	const projectedCheckboxes = projectPlainCheckboxEditorValue(indentedCheckboxes);
	equal(projectedCheckboxes, `${PLAIN_CHECKBOX_EDITOR_ROOT_LINE}\n${indentedCheckboxes}`);
	equal(unprojectPlainCheckboxEditorValue(projectedCheckboxes), indentedCheckboxes);
	equal(projectPlainCheckboxEditorValue(projectedCheckboxes), projectedCheckboxes);
	equal(unprojectPlainCheckboxEditorValue(indentedCheckboxes), indentedCheckboxes);

	for (const indent of ['', '\t', '    ']) {
		const doc = projectPlainCheckboxEditorValue(indent + '- [x] First\n' + indent + '- [x] Second');
		const state = EditorState.create({ doc, extensions: [plainCheckboxEditorRootField] });
		equal(state.field(plainCheckboxEditorRootField).iter().to, state.doc.line(1).to,
			'the hidden root must leave the line break before the first checkbox intact');
		const starts = [state.doc.line(2).from, state.doc.line(3).from];
		const checked = Decoration.line({ class: 'HyperMD-task-line', attributes: { 'data-task': 'x' } });
		const visible: number[] = [];
		RangeSet.spans([state.field(plainCheckboxEditorRootField), Decoration.set(starts.map(pos => checked.range(pos)))], 0, doc.length, {
			span() {},
			point(from, _to, value) { if (value === checked) visible.push(from); },
		});
		deepEqual(visible, starts, 'the hidden root must preserve both checked line decorations');
	}

	let embeddedCalls = 0;
	let textareaCalls = 0;
	let destroyCalls = 0;
	let userChangeCalls = 0;
	let backendValue = '';
	let backendSelection = { anchor: 0, head: 0 };
	const backendInput = {
		current: null as Parameters<
			CompactMarkdownEditorSurfaceDependencies['createTextareaBackend']
		>[0] | null,
	};
	const dependencies: CompactMarkdownEditorSurfaceDependencies = {
		isPhone: () => true,
		createEmbeddedBackend: () => {
			embeddedCalls += 1;
			throw new Error('phone must not construct embedded editor');
		},
		createTextareaBackend: input => {
			textareaCalls += 1;
			backendInput.current = input;
			backendValue = input.displayValue;
			return {
				getValue: () => backendValue,
				getSelection: () => ({
					anchor: backendValue.length,
					head: backendValue.length,
				}),
				setValue: (value, selection) => {
					backendValue = value;
					if (selection) backendSelection = selection;
					input.callbacks.onInput(value, {
						anchor: value.length,
						head: value.length,
					});
				},
				setSelection: selection => {
					backendSelection = selection;
				},
				focus: () => undefined,
				focusEnd: () => undefined,
				selectAll: () => undefined,
				refreshLayout: () => undefined,
				destroy: () => {
					destroyCalls += 1;
				},
			};
		},
	};
	const container = {
		empty: () => undefined,
	} as unknown as HTMLElement;
	const surface = createCompactMarkdownEditorSurface(container, {
		app: {} as App,
		sourceValue: 'Legacy\nnote',
		sourcePath: 'Tasks.md',
		ariaLabel: 'Notes',
		onIntent: () => undefined,
		onUserChange: () => {
			userChangeCalls += 1;
		},
	}, dependencies);

	equal(embeddedCalls, 0);
	equal(textareaCalls, 1);
	equal(backendValue, 'Legacy note');
	equal(userChangeCalls, 0);
	deepEqual(surface.getCommit(), {
		shouldCommit: false,
		value: 'Legacy\nnote',
	});
	equal(surface.setSourceValue('External\nvalue'), 'applied');
	equal(backendValue, 'External value');
	equal(userChangeCalls, 0, 'programmatic backend callback must stay suppressed');

	assert.ok(backendInput.current);
	assertions += 1;
	backendInput.current.callbacks.onInput(
		'External\nvalue!',
		{ anchor: 15, head: 15 },
	);
	equal(backendValue, 'External value!');
	equal(userChangeCalls, 1);
	equal(surface.setSourceValue('Conflicting source'), 'conflict');
	deepEqual(surface.getCommit(), {
		shouldCommit: true,
		value: 'External value!',
	});

	surface.acceptCommittedValue('External value!');
	deepEqual(surface.getCommit(), {
		shouldCommit: false,
		value: 'External value!',
	});
	backendValue = 'External value! ';
	backendInput.current.callbacks.onInput(
		backendValue,
		{ anchor: backendValue.length, head: backendValue.length },
	);
	equal(backendValue, 'External value! ', 'trailing space must remain available for the next word');
	deepEqual(surface.getCommit(), {
		shouldCommit: false,
		value: 'External value!',
	});
	backendValue = 'External value! next';
	backendInput.current.callbacks.onInput(
		backendValue,
		{ anchor: backendValue.length, head: backendValue.length },
	);
	equal(backendValue, 'External value! next');
	deepEqual(surface.getCommit(), {
		shouldCommit: true,
		value: 'External value! next',
	});
	surface.acceptCommittedValue('External value! next');
	backendValue = 'External value! next ';
	backendInput.current.callbacks.onInput(
		backendValue,
		{ anchor: backendValue.length, head: backendValue.length },
	);
	backendInput.current.callbacks.onCompositionStart();
	backendValue = 'External value! next\n';
	backendInput.current.callbacks.onCompositionEnd(
		backendValue,
		{ anchor: backendValue.length, head: backendValue.length },
	);
	equal(backendValue, 'External value! next ');
	deepEqual(backendSelection, {
		anchor: 'External value! next '.length,
		head: 'External value! next '.length,
	});
	equal(userChangeCalls, 4, 'canonical-equivalent composition must stay clean');
	deepEqual(surface.getCommit(), {
		shouldCommit: false,
		value: 'External value! next',
	});
	surface.destroy();
	surface.destroy();
	equal(destroyCalls, 1);

	let emptyCalls = 0;
	textareaCalls = 0;
	const fallbackContainer = {
		empty: () => {
			emptyCalls += 1;
		},
	} as unknown as HTMLElement;
	const fallbackDependencies: CompactMarkdownEditorSurfaceDependencies = {
		isPhone: () => false,
		createEmbeddedBackend: () => {
			throw new Error('private API unavailable');
		},
		createTextareaBackend: input => {
			textareaCalls += 1;
			let value = input.displayValue;
			return {
				getValue: () => value,
				getSelection: () => ({ anchor: value.length, head: value.length }),
				setValue: nextValue => {
					value = nextValue;
				},
				setSelection: () => undefined,
				focus: () => undefined,
				focusEnd: () => undefined,
				selectAll: () => undefined,
				refreshLayout: () => undefined,
				destroy: () => undefined,
			};
		},
	};
	const fallbackSurface = createCompactMarkdownEditorSurface(fallbackContainer, {
		app: {} as App,
		sourceValue: 'Fallback',
		ariaLabel: 'Description',
		onIntent: () => undefined,
	}, fallbackDependencies);
	equal(textareaCalls, 1);
	assert.ok(emptyCalls >= 2, 'container must be cleaned before and after embedded failure');
	assertions += 1;
	deepEqual(fallbackSurface.getCommit(), {
		shouldCommit: false,
		value: 'Fallback',
	});
	fallbackSurface.destroy();

	let taskNoteValue = '';
	let taskNoteChanges = 0;
	let taskNoteOwnerKeydownCalls = 0;
	const taskNoteInput = {
		current: null as Parameters<CompactMarkdownEditorSurfaceDependencies['createTextareaBackend']>[0] | null,
	};
	const taskNoteSurface = createCompactMarkdownEditorSurface(container, {
		app: {} as App,
		sourceValue: 'First\nSecond',
		ariaLabel: 'Notes',
		textPolicy: 'task-note',
		onIntent: () => undefined,
		onKeyDown: event => {
			taskNoteOwnerKeydownCalls += 1;
			return event.key === 'Enter' && !event.shiftKey;
		},
		onUserChange: () => {
			taskNoteChanges += 1;
		},
	}, {
		isPhone: () => true,
		createEmbeddedBackend: () => {
			throw new Error('phone must not construct embedded editor');
		},
		createTextareaBackend: input => {
			taskNoteInput.current = input;
			taskNoteValue = input.displayValue;
			return {
				getValue: () => taskNoteValue,
				getSelection: () => ({ anchor: taskNoteValue.length, head: taskNoteValue.length }),
				setValue: value => {
					taskNoteValue = value;
				},
				setSelection: () => undefined,
				focus: () => undefined,
				focusEnd: () => undefined,
				selectAll: () => undefined,
				refreshLayout: () => undefined,
				destroy: () => undefined,
			};
		},
	});
	equal(taskNoteValue, 'First\nSecond', 'task notes must retain source line breaks in the editor');
	assert.ok(taskNoteInput.current);
	assertions += 1;
	let softBreakPrevented = false;
	let softBreakStopped = false;
	equal(taskNoteInput.current.callbacks.onKeyDown({
		key: 'Enter',
		shiftKey: true,
		metaKey: false,
		ctrlKey: false,
		isComposing: false,
		preventDefault: () => {
			softBreakPrevented = true;
		},
		stopPropagation: () => {
			softBreakStopped = true;
		},
	} as unknown as KeyboardEvent), false, 'Shift+Enter must be left to the native multiline editor');
	equal(softBreakPrevented, false);
	equal(softBreakStopped, false);
	taskNoteInput.current.callbacks.onInput('First\n\nSecond', { anchor: 13, head: 13 });
	equal(taskNoteValue, 'First\n\nSecond');
	equal(taskNoteChanges, 1);
	deepEqual(taskNoteSurface.getCommit(), {
		shouldCommit: true,
		value: 'First\n\nSecond',
	});
	const replacedTaskNote = taskNoteSurface.replaceRange?.(7, 13, 'Creator');
	equal(replacedTaskNote?.persistableValue, 'First\n\nCreator');
	equal(taskNoteValue, 'First\n\nCreator', 'Shared range replacement must update the active backend projection.');
	equal(taskNoteChanges, 2, 'Shared range replacement must report a normal user draft update.');
	taskNoteOwnerKeydownCalls = 0;
	taskNoteInput.current.callbacks.onCompositionStart();
	let imeEnterPrevented = false;
	equal(taskNoteInput.current.callbacks.onKeyDown({
		key: 'Enter',
		shiftKey: false,
		metaKey: false,
		ctrlKey: false,
		isComposing: false,
		preventDefault: () => { imeEnterPrevented = true; },
		stopPropagation: () => undefined,
	} as unknown as KeyboardEvent), false, 'IME composition must bypass an active Creator suggestion owner.');
	equal(taskNoteOwnerKeydownCalls, 0, 'IME Enter must not select a Creator suggestion.');
	equal(imeEnterPrevented, false, 'IME Enter must stay available to the native editor.');
	taskNoteInput.current.callbacks.onCompositionEnd(taskNoteValue, {
		anchor: taskNoteValue.length,
		head: taskNoteValue.length,
	});
	// The draft can end in whitespace that is deliberately absent from the saved note.
	for (const tail of ['\n', '\n  ', '\n  - ', ' ']) {
		const text = '- First row' + tail;
		taskNoteValue = text;
		taskNoteInput.current.callbacks.onInput(text, { anchor: text.length, head: text.length });
		taskNoteSurface.acceptCommittedValue(text.trim());
		equal(taskNoteValue, text);
		deepEqual(taskNoteSurface.getCommit(), { shouldCommit: false, value: text.trim() });
		equal(taskNoteSurface.setSourceValue(text.trim()), 'applied');
		equal(taskNoteValue, text);
	}
	taskNoteInput.current.callbacks.onCompositionStart();
	taskNoteValue += '仮';
	taskNoteSurface.acceptCommittedValue('- First row');
	equal(taskNoteValue, '- First row 仮');
	taskNoteInput.current.callbacks.onCompositionEnd(taskNoteValue, { anchor: 13, head: 13 });
	equal(taskNoteSurface.setSourceValue('External'), 'conflict');
	taskNoteSurface.acceptCommittedValue('External');
	equal(taskNoteValue, 'External');
	taskNoteSurface.destroy();

	let embeddedTaskNoteValue = '';
	let embeddedTextareaCalls = 0;
	const embeddedTaskNoteInput = {
		current: null as Parameters<CompactMarkdownEditorSurfaceDependencies['createEmbeddedBackend']>[0] | null,
	};
	const embeddedTaskNoteSurface = createCompactMarkdownEditorSurface(container, {
		app: {} as App,
		sourceValue: 'Embedded\nNote',
		onKeyDown: continueNoteBullet,
		ariaLabel: 'Notes',
		textPolicy: 'task-note',
		onIntent: () => undefined,
	}, {
		isPhone: () => false,
		createEmbeddedBackend: input => {
			embeddedTaskNoteInput.current = input;
			embeddedTaskNoteValue = input.displayValue;
			return {
				getValue: () => embeddedTaskNoteValue,
				getSelection: () => ({ anchor: embeddedTaskNoteValue.length, head: embeddedTaskNoteValue.length }),
				setValue: value => { embeddedTaskNoteValue = value; },
				setSelection: () => undefined,
				focus: () => undefined,
				focusEnd: () => undefined,
				selectAll: () => undefined,
				refreshLayout: () => undefined,
				destroy: () => undefined,
			};
		},
		createTextareaBackend: () => {
			embeddedTextareaCalls += 1;
			throw new Error('embedded task-note backend must not fall back');
		},
	});
	assert.ok(embeddedTaskNoteInput.current);
	assertions += 1;
	equal(embeddedTaskNoteInput.current.options.textPolicy, 'task-note');
	equal(embeddedTaskNoteInput.current.displayValue, 'Embedded\nNote');
	equal(embeddedTextareaCalls, 0);
	let embeddedSoftBreakPrevented = false;
	const plainView = { state: EditorState.create({ doc: 'Plain', selection: { anchor: 5 } }) } as EditorView;
	equal(embeddedTaskNoteInput.current.callbacks.onKeyDown({
		key: 'Enter',
		shiftKey: true,
		metaKey: false,
		ctrlKey: false,
		isComposing: false,
		preventDefault: () => { embeddedSoftBreakPrevented = true; },
		stopPropagation: () => undefined,
	} as unknown as KeyboardEvent, plainView), false);
	equal(embeddedSoftBreakPrevented, false);
	for (const [text, expected] of [
		['- First row', '\n- '], ['- Parent\n  * Child', '\n  * '], ['- Parent\n\t+ Child', '\n\t+ '], ['  - First', '\n- '],
		['Plain text', ''], ['- ', ''], ['- [ ] Task', ''], ['- - -', ''], ['1. Ordered', ''],
	]) {
		let state = EditorState.create({ doc: text, selection: EditorSelection.cursor(text.length) });
		const view = {
			state, domAtPos: () => ({ node: {} }),
			dispatch: (...specs: TransactionSpec[]) => { state = state.update(...specs).state; },
		} as unknown as EditorView;
		const key = { key: 'Enter', shiftKey: true, preventDefault() {}, stopPropagation() {} } as KeyboardEvent;
		equal(embeddedTaskNoteInput.current.callbacks.onKeyDown(key, view), !!expected, text);
		equal(state.doc.toString(), text + expected, text);
		equal(state.selection.main.head, text.length + expected.length, text);
	}
	embeddedTaskNoteSurface.destroy();

	console.log(`Compact Markdown editor surface tests passed: ${assertions} assertions`);
}

declare global {
	var __operonCompactMarkdownEditorSurfaceTestRun: Promise<void> | undefined;
}

globalThis.__operonCompactMarkdownEditorSurfaceTestRun = run();
