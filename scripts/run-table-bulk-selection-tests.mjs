import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = await mkdtemp(path.join(tmpdir(), 'operon-bulk-selection-'));
try {
	const outfile = path.join(dir, 'selection.mjs');
	await build({ entryPoints: [path.join(root, 'src/ui/table/table-bulk-selection.ts')], outfile, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent' });
	const { TableBulkSelection, selectedDescendantAncestorIds } = await import(pathToFileURL(outfile).href);
	const styles = await readFile(path.join(root, 'styles.css'), 'utf8');
	assert.match(styles, /\.operon-table-bulk-select-cell input\[type="checkbox"\]:indeterminate\s*\{[^}]*background-color:/);
	assert.match(styles, /\.operon-table-bulk-select-cell input\[type="checkbox"\]:indeterminate::after\s*\{[^}]*height:\s*2px;[^}]*mask-image:\s*none;/);
	const selection = new TableBulkSelection();
	assert.equal(selection.visibleState([]), 'none');
	selection.setVisible(['parent', 'child', 'child', ''], true);
	assert.deepEqual(selection.ids(), ['parent', 'child']);
	assert.equal(selection.visibleState(['child', 'child']), 'all');
	assert.equal(selection.visibleState(['parent', 'other']), 'some');
	selection.setVisible(['child', 'child'], false);
	assert.equal(selection.has('child'), false);
	assert.equal(selection.has('parent'), true);
	assert.equal(selection.visibleState(['child']), 'none');
	selection.set('hidden', true);
	selection.setVisible(['parent'], false);
	assert.deepEqual(selection.ids(), ['hidden']);
	selection.clear();
	assert.equal(selection.size, 0);
	const rows = [{ key: 'a', id: 'one' }, { key: 'b', id: 'two' }, { key: 'c', id: 'three' }, { key: 'd', id: 'two' }, { key: 'e', id: 'four' }];
	selection.selectRow(rows, 'b', true, false);
	selection.selectRow(rows, 'e', true, true);
	assert.deepEqual(selection.ids(), ['two', 'three', 'four']);
	selection.selectRow(rows, 'a', true, true);
	assert.equal(selection.has('one'), true);
	selection.selectRow(rows, 'c', false, false);
	selection.selectRow(rows, 'e', false, true);
	assert.deepEqual(selection.ids(), ['one']);
	selection.selectRow(rows, 'b', true, false);
	selection.selectRow(rows.filter(row => row.key !== 'b'), 'e', true, true);
	assert.deepEqual(selection.ids(), ['one', 'two', 'four']);
	selection.clear();
	selection.selectRow(rows, 'c', true, true);
	assert.deepEqual(selection.ids(), ['three']);
	selection.setVisible(['one'], true);
	selection.selectRow(rows, 'e', true, true);
	assert.deepEqual(selection.ids(), ['three', 'one', 'four']);
	const tree = [
		{ operonId: 'root', fieldValues: {} },
		{ operonId: 'branch', fieldValues: { parentTask: 'root' } },
		{ operonId: 'leaf', fieldValues: { parentTask: 'branch' } },
		{ operonId: 'loopA', fieldValues: { parentTask: 'loopB' } },
		{ operonId: 'loopB', fieldValues: { parentTask: 'loopA' } },
		{ operonId: 'missing', fieldValues: { parentTask: 'absent' } },
	];
	assert.deepEqual([...selectedDescendantAncestorIds(tree, ['leaf'])], ['branch', 'root']);
	assert.deepEqual([...selectedDescendantAncestorIds(tree, ['root'])], []);
	assert.deepEqual([...selectedDescendantAncestorIds(tree, ['loopA', 'missing'])], ['loopB']);
	assert.deepEqual([...selectedDescendantAncestorIds(tree, [])], []);
	const operationFile = path.join(dir, 'operation.mjs');
	await build({ entryPoints: [path.join(root, 'src/ui/table/table-bulk-operation.ts')], outfile: operationFile, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent' });
	const { runTableBulkOperation } = await import(pathToFileURL(operationFile).href);
	const calls = [];
	let active = false;
	const outcome = await runTableBulkOperation(['a', 'b', 'a', 'c', ''], async id => {
		assert.equal(active, false, 'operations must not overlap');
		active = true;
		calls.push(id);
		await Promise.resolve();
		active = false;
		if (id === 'c') throw new Error('test failure');
		return id !== 'b';
	});
	assert.deepEqual(calls, ['a', 'b', 'c']);
	assert.deepEqual(outcome, { succeeded: ['a'], failed: ['b', 'c'] });
	const planFile = path.join(dir, 'delete-plan.mjs');
	await build({ entryPoints: [path.join(root, 'src/ui/table/table-bulk-delete-plan.ts')], outfile: planFile, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent' });
	const { planTableBulkDelete } = await import(pathToFileURL(planFile).href);
	const tasks = [
		{ id: 'parent1', locator: { representation: 'file', filePath: 'a.md' }, parentId: null, duplicate: false },
		{ id: 'inline1', locator: { representation: 'inline', filePath: 'a.md', lineNumber: 5 }, parentId: 'parent1', duplicate: false },
		{ id: 'child01', locator: { representation: 'inline', filePath: 'b.md', lineNumber: 3 }, parentId: 'inline1', duplicate: false },
		{ id: 'child02', locator: { representation: 'inline', filePath: 'b.md', lineNumber: 4 }, parentId: 'parent1', duplicate: false },
	];
	assert.deepEqual(planTableBulkDelete(['parent1'], tasks), {
		selectedIds: ['parent1'], removedIds: ['inline1', 'parent1'], collateralIds: ['inline1'],
		orphanedIds: ['child01', 'child02'], dependencyIds: [], trashedFiles: ['a.md'],
	});
	assert.deepEqual(planTableBulkDelete(['inline1'], tasks), {
		selectedIds: ['inline1'], removedIds: ['inline1'], collateralIds: [],
		orphanedIds: ['child01'], dependencyIds: [], trashedFiles: [],
	});
	assert.deepEqual(planTableBulkDelete(['inline1'], tasks.map(task => task.id === 'child02' ? { ...task, blockedByIds: ['inline1'] } : task)).dependencyIds, ['child02']);
	assert.equal(planTableBulkDelete(['missing'], tasks), null);
	assert.equal(planTableBulkDelete(['parent1'], [...tasks, tasks[0]]), null);
	assert.equal(planTableBulkDelete(['parent1'], tasks.map(task => ({ ...task, duplicate: true }))), null);
	const parentFile = path.join(dir, 'parent.mjs');
	await build({ entryPoints: [path.join(root, 'src/ui/table/table-bulk-parent.ts')], outfile: parentFile, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent' });
	const { bulkParentCandidates } = await import(pathToFileURL(parentFile).href);
	const parentTasks = [
		{ operonId: 'parent1', fieldValues: {} },
		{ operonId: 'child01', fieldValues: { parentTask: 'parent1' } },
		{ operonId: 'child02', fieldValues: { parentTask: 'child01' } },
		{ operonId: 'other01', fieldValues: {} },
		{ operonId: 'cyclic1', fieldValues: { parentTask: 'cyclic2' } },
		{ operonId: 'cyclic2', fieldValues: { parentTask: 'cyclic1' } },
		{ operonId: 'missing', fieldValues: { parentTask: 'absent1' } },
	];
	assert.deepEqual(bulkParentCandidates(parentTasks, ['parent1']).map(task => task.operonId), ['other01']);
	const deleteFile = path.join(dir, 'delete.mjs');
	await build({ entryPoints: [path.join(root, 'src/ui/table/table-bulk-delete.ts')], outfile: deleteFile, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent' });
	const { executeTableBulkDelete } = await import(pathToFileURL(deleteFile).href);
	const confirmed = planTableBulkDelete(['parent1'], tasks);
	let current = structuredClone(tasks);
	const deletionCalls = [];
	const backend = {
		refreshAll: async () => true,
		snapshot: () => current,
		backup: async paths => new Map(paths.map(path => [path, `contents:${path}`])),
		refreshFile: async path => `contents:${path}`,
		deleteOne: async (id, content) => {
			deletionCalls.push([id, content]);
			current = current.filter(task => task.id !== id).map(task => task.parentId === id ? { ...task, parentId: null } : task);
			return true;
		},
	};
	assert.deepEqual(await executeTableBulkDelete(confirmed, backend), { outcome: 'committed', deletedIds: ['inline1', 'parent1'], remainingIds: [] });
	assert.deepEqual(deletionCalls, [['inline1', 'contents:a.md'], ['parent1', 'contents:a.md']]);
	assert.equal(current.find(task => task.id === 'child01').parentId, null);
	assert.equal(current.find(task => task.id === 'child02').parentId, null);
	current = structuredClone(tasks);
	current.push({ id: 'added01', locator: { representation: 'inline', filePath: 'a.md', lineNumber: 8 }, parentId: null, duplicate: false });
	deletionCalls.length = 0;
	assert.equal((await executeTableBulkDelete(confirmed, backend)).outcome, 'changed');
	assert.deepEqual(deletionCalls, []);
	current = structuredClone(tasks);
	assert.equal((await executeTableBulkDelete(confirmed, { ...backend, backup: async () => null })).outcome, 'changed');
	assert.deepEqual(deletionCalls, []);
	assert.equal((await executeTableBulkDelete(confirmed, { ...backend, refreshFile: async () => 'changed after backup' })).outcome, 'changed');
	assert.deepEqual(deletionCalls, []);
	current = structuredClone(tasks);
	const changedRelations = { ...backend, refreshFile: async path => {
		current = current.map(task => task.id === 'child02' ? { ...task, blockedByIds: ['inline1'] } : task);
		return `contents:${path}`;
	} };
	assert.equal((await executeTableBulkDelete(confirmed, changedRelations)).outcome, 'changed');
	assert.deepEqual(deletionCalls, []);
	current = structuredClone(tasks);
	const partialBackend = { ...backend, deleteOne: async (id, content) => id === 'parent1' ? false : backend.deleteOne(id, content) };
	assert.deepEqual(await executeTableBulkDelete(confirmed, partialBackend), { outcome: 'partial', deletedIds: ['inline1'], remainingIds: ['parent1'] });
	current = structuredClone(tasks);
	const racingBackend = { ...backend, refreshFile: async path => {
		if (current.every(task => task.id !== 'inline1')) current.push({ id: 'added01', locator: { representation: 'inline', filePath: path, lineNumber: 10 }, parentId: null, duplicate: false });
		return `contents:${path}`;
	} };
	assert.deepEqual(await executeTableBulkDelete(confirmed, racingBackend), { outcome: 'partial', deletedIds: ['inline1'], remainingIds: ['parent1'] });
	const modalFile = path.join(dir, 'modal.mjs');
	await build({ entryPoints: [path.join(root, 'src/ui/table/table-bulk-action-modal.ts')], outfile: modalFile, bundle: true, format: 'esm', platform: 'node', logLevel: 'silent', alias: { obsidian: path.join(root, 'scripts/test-support/obsidian.ts') } });
	const { TableBulkActionModal } = await import(pathToFileURL(modalFile).href);
	class Element {
		constructor(tag = '', options = {}) { this.tag = tag; this.children = []; this.events = {}; this.dataset = {}; this.attrs = options.attr ?? {}; this.value = options.value ?? ''; this.text = options.text ?? ''; this.disabled = false; }
		createEl(tag, options = {}) {
			const child = new Element(tag, options);
			if (this.tag === 'select' && this.children.length === 0) this.value = child.value;
			this.children.push(child); return child;
		}
		createDiv(options = {}) { return this.createEl('div', options); }
		addClass() {}
		setAttribute(name, value) { this.attrs[name] = value; }
		setText(text) { this.text = text; }
		empty() { this.children = []; }
		addEventListener(name, callback) { this.events[name] = callback; }
		dispatch(name, options = {}) { this.events[name]?.({ stopPropagation() {}, ...options }); }
	}
	const settings = { pipelines: [{ name: 'GTD', statuses: [{ label: 'Hecho' }] }], priorities: [{ label: 'Alta' }] };
	let applied = null, deleteRequested = false;
	const modal = new TableBulkActionModal({}, settings, parentTasks, ['parent1'], value => { applied = value; }, () => { deleteRequested = true; });
	modal.contentEl = new Element(); modal.titleEl = new Element(); modal.modalEl = new Element(); modal.open();
	let [fieldLabel, valueLabel, modalButtons] = modal.contentEl.children;
	const fieldSelect = fieldLabel.children[0];
	assert.equal(fieldSelect.value, 'status');
	assert.equal(valueLabel.children[0].children[0].value, 'GTD.Hecho');
	fieldSelect.value = 'parentTask'; fieldSelect.dispatch('change');
	let options = valueLabel.children[0].children[0].children;
	assert.deepEqual(options.map(option => option.value), ['', 'other01']);
	fieldSelect.value = 'dateDue'; fieldSelect.dispatch('change');
	valueLabel.children[0].children[0].value = '2027-01-03';
	modalButtons.children[1].dispatch('click');
	assert.deepEqual(applied, { dateDue: '2027-01-03' });
	modal.open(); [, , modalButtons] = modal.contentEl.children;
	modalButtons.children[0].dispatch('click'); assert.equal(deleteRequested, true);
	// Exercise the actual view methods with a small DOM adapter, including a
	// second representation of the same task and a virtualized visible range.
	const viewSource = await readFile(path.join(root, 'src/ui/table/operon-table-view.ts'), 'utf8');
	const ast = ts.createSourceFile('view.ts', viewSource, ts.ScriptTarget.Latest, true);
	const cls = ast.statements.find(node => ts.isClassDeclaration(node) && node.name?.text === 'OperonTableView');
	const compileMethod = async name => {
		const node = cls.members.find(member => member.name?.getText(ast) === name);
		assert.ok(node, name);
		const js = ts.transpileModule(`const TABLE_BULK_SELECT_COLUMN = '__bulkSelection'; const applyTableColumnGeometryClass = () => {}; const resolveTableVirtualRowKey = item => item.key; const t = (_category, key) => key; import { selectedDescendantAncestorIds } from '${pathToFileURL(outfile).href}'; export class Subject { ${node.getText(ast)} }`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
		const file = path.join(dir, `${name}.mjs`);
		await writeFile(file, js);
		return (await import(pathToFileURL(file).href)).Subject.prototype[name];
	};
	const renderHeader = await compileMethod('renderHeaderCell');
	const renderCell = await compileMethod('renderCell');
	const uiSelection = new TableBulkSelection();
	const subject = { bulkSelection: uiSelection, currentRenderState: { columnGeometry: { entries: [{}] } }, bulkVisibleIds: () => ['parent1', 'child01'], syncBulkSelection() { this.syncs = (this.syncs ?? 0) + 1; } };
	const header = new Element();
	renderHeader.call(subject, header, { key: '__bulkSelection', kind: 'admin' }, 0);
	const headerBox = header.children[0].children[0];
	headerBox.checked = true; headerBox.dispatch('change');
	assert.deepEqual(uiSelection.ids(), ['parent1', 'child01']);
	const row = new Element();
	renderCell.call(subject, row, { operonId: 'child01' }, { key: '__bulkSelection', kind: 'admin' }, subject.currentRenderState, 0, null, false);
	const rowBox = row.children[0].children[0];
	assert.equal(rowBox.checked, true);
	rowBox.checked = false; rowBox.dispatch('change');
	assert.deepEqual(uiSelection.ids(), ['parent1']);
	assert.equal(subject.syncs, 2);
	uiSelection.clear();
	subject.currentRenderState.items = [
		{ kind: 'task', key: 'first', task: { operonId: 'parent1' } },
		{ kind: 'group', key: 'group' },
		{ kind: 'task', key: 'middle', task: { operonId: 'child01' } },
		{ kind: 'parentContext', key: 'last', task: { operonId: 'child02' } },
	];
	const firstRow = new Element(); firstRow.dataset.operonRowIndex = '0';
	const lastRow = new Element(); lastRow.dataset.operonRowIndex = '3';
	renderCell.call(subject, firstRow, { operonId: 'parent1' }, { key: '__bulkSelection', kind: 'admin' }, subject.currentRenderState, 0, null, false);
	renderCell.call(subject, lastRow, { operonId: 'child02' }, { key: '__bulkSelection', kind: 'admin' }, subject.currentRenderState, 0, null, true);
	const firstBox = firstRow.children[0].children[0], lastBox = lastRow.children[0].children[0];
	firstBox.checked = true; firstBox.dispatch('click'); firstBox.dispatch('change');
	lastBox.checked = true; lastBox.dispatch('click', { shiftKey: true }); lastBox.dispatch('change');
	assert.deepEqual(uiSelection.ids(), ['parent1', 'child01', 'child02']);
	const syncSelection = await compileMethod('syncBulkSelection');
	const parentBox = { dataset: { bulkTaskId: 'root' }, closest: () => ({ dataset: { operonRowIndex: '0' } }) };
	const expandedBox = { dataset: { bulkTaskId: 'branch' }, closest: () => ({ dataset: { operonRowIndex: '1' } }) };
	const leafBox = { dataset: { bulkTaskId: 'leaf' }, closest: () => ({ dataset: { operonRowIndex: '2' } }) };
	const states = new TableBulkSelection(); states.set('leaf', true);
	const syncSubject = {
		bulkSelection: states, bulkActionBusy: false, indexer: { getAllTasks: () => tree }, bulkVisibleIds: () => [],
		currentRenderState: { items: [
			{ kind: 'task', task: { operonId: 'root' }, tree: { hasChildren: true, expanded: false } },
			{ kind: 'task', task: { operonId: 'branch' }, tree: { hasChildren: true, expanded: true } },
			{ kind: 'task', task: { operonId: 'leaf' }, tree: { hasChildren: false, expanded: false } },
		] },
		contentEl: { querySelectorAll: selector => selector === 'input[data-bulk-task-id]' ? [parentBox, expandedBox, leafBox] : [] },
	};
	syncSelection.call(syncSubject);
	assert.equal(parentBox.checked, false); assert.equal(parentBox.indeterminate, true);
	assert.equal(expandedBox.indeterminate, true); assert.equal(leafBox.checked, true);
	syncSubject.currentRenderState.items[0].tree.expanded = true;
	syncSelection.call(syncSubject); assert.equal(parentBox.indeterminate, true);
	syncSubject.currentRenderState.items[0].tree.hasChildren = false;
	syncSelection.call(syncSubject); assert.equal(parentBox.indeterminate, true);
	states.set('root', true); syncSelection.call(syncSubject);
	assert.equal(parentBox.checked, true); assert.equal(parentBox.indeterminate, false);
	states.set('root', false); syncSelection.call(syncSubject);
	assert.equal(parentBox.checked, false); assert.equal(parentBox.indeterminate, true);
	states.set('leaf', false); syncSelection.call(syncSubject);
	assert.equal(parentBox.checked, false); assert.equal(parentBox.indeterminate, false);
	console.log('Table bulk selection, view, modal, parent and guarded deletion tests passed.');
} finally {
	await rm(dir, { recursive: true, force: true });
}
