import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('../', import.meta.url));
const { outputFiles } = await build({
	stdin: { resolveDir: root, contents: `
		export { TFile, TFolder } from 'obsidian';
		export { planVaultFileMoves, applyVaultFileMove } from './src/storage/vault-file-move';
	` },
	bundle: true, write: false, format: 'esm', platform: 'node',
	alias: { obsidian: root + 'scripts/test-support/obsidian.ts' },
});
const { TFile, TFolder, planVaultFileMoves, applyVaultFileMove } =
	await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

function fixture() {
	const nodes = new Map(), writes = [];
	let lookups = 0;
	function add(path) {
		const file = Object.assign(new TFile(path), { stat: { mtime: 1, size: 12 } });
		nodes.set(path, file);
		return file;
	}
	const vault = {
		configDir: 'Config',
		getAbstractFileByPath(path) { lookups++; return nodes.get(path) ?? null; },
		adapter: {
			exists: async path => nodes.has(path),
			stat: async path => nodes.has(path) ? { type: 'file', ...nodes.get(path).stat } : null,
		},
		async createFolder(path) {
			assert.ok(!nodes.has(path));
			writes.push(['folder', path]);
			nodes.set(path, new TFolder(path));
		},
	};
	const fileManager = {
		async renameFile(file, path) {
			assert.equal(nodes.get(file.path), file);
			assert.ok(!nodes.has(path));
			writes.push(['rename', file.path, path]);
			nodes.delete(file.path);
			file.path = path;
			nodes.set(path, file);
		},
	};
	const plan = requests => planVaultFileMoves(vault, requests.map(([file, destination]) => ({ file, destination })));
	const apply = (entry, current = () => true) => applyVaultFileMove({ vault, fileManager }, entry, current);
	return { nodes, writes, add, vault, fileManager, plan, apply, lookups: () => lookups };
}

test('preview is read-only and the same folder can receive different final names', async () => {
	const f = fixture();
	const a = f.add('A/Rapor.md'), b = f.add('B/Rapor.md');
	const plan = f.plan([[a, 'Arşiv/Rapor.md'], [b, 'Arşiv/Özet.md'], [a, 'Arşiv/Rapor.md']]);
	assert.deepEqual(plan.map(m => m.status), ['ready', 'ready']);
	assert.deepEqual(f.writes, []);
	for (const entry of plan) assert.equal((await f.apply(entry)).status, 'moved');
	assert.deepEqual(f.writes, [
		['folder', 'Arşiv'], ['rename', 'A/Rapor.md', 'Arşiv/Rapor.md'], ['rename', 'B/Rapor.md', 'Arşiv/Özet.md'],
	]);
	const [repeat] = f.plan([[a, 'Arşiv/Rapor.md']]);
	assert.equal(repeat.status, 'unchanged');
	assert.equal((await f.apply(repeat)).status, 'unchanged');
	assert.equal(f.writes.length, 3);
});

test('all owners of a shared final path are skipped in either order, independent files continue', async () => {
	for (const reverse of [false, true]) {
		const f = fixture();
		const a = f.add('A.md'), b = f.add('B.md'), c = f.add('C.md'), d = f.add('D.md');
		const requests = [[a, 'Out/Rapor.md'], [b, 'Out/Rapor.md'], [c, 'out/rapor.MD'], [d, 'Out/Other.md']];
		for (const move of f.plan(reverse ? requests.reverse() : requests)) {
			assert.equal((await f.apply(move)).status, move.file === d ? 'moved' : 'conflict');
		}
		assert.deepEqual(f.writes, [['folder', 'Out'], ['rename', 'D.md', 'Out/Other.md']]);
	}
});

test('conflicting requests still reserve every destination in either order', async () => {
	for (const reverse of [false, true]) {
		const f = fixture();
		const a = f.add('A.md'), b = f.add('B.md'), c = f.add('C.md');
		const requests = [[a, 'X.md'], [a, 'Y.md'], [b, 'Y.md'], [c, 'Z.md']];
		const entries = f.plan(reverse ? requests.reverse() : requests);
		assert.equal(entries.length, 3);
		for (const move of entries) {
			assert.equal((await f.apply(move)).status, move.file === c ? 'moved' : 'conflict');
		}
		assert.deepEqual(f.writes, [['rename', 'C.md', 'Z.md']]);
	}
});

test('occupied paths also block competing case variants and file/folder collisions', async () => {
	const f = fixture();
	f.add('Out/X.md');
	const requests = [
		[f.add('A.md'), 'Out/X.md'], [f.add('B.md'), 'out/x.MD'],
		[f.add('C.md'), 'New'], [f.add('D.md'), 'New/Child.md'],
	];
	for (const entries of [requests, requests.toReversed()]) {
		for (const move of f.plan(entries)) assert.ok(['occupied', 'conflict'].includes((await f.apply(move)).status));
	}
	assert.deepEqual(f.writes, []);
});

test('same name in different folders and opaque binary files require no content reads', async () => {
	const f = fixture();
	const a = f.add('A.jpg'), b = f.add('B.jpg');
	for (const move of f.plan([[a, 'One/Sub/Photo.jpg'], [b, 'Two/Photo.jpg']])) {
		assert.equal((await f.apply(move)).status, 'moved');
	}
	assert.equal(a.path, 'One/Sub/Photo.jpg');
	assert.equal(b.path, 'Two/Photo.jpg');
	assert.equal(f.writes.filter(([kind]) => kind === 'rename').length, 2);
});

test('unsafe paths, folders as sources and occupied destinations never write', async () => {
	const f = fixture(), a = f.add('One.md');
	const folder = new TFolder('Folder');
	f.nodes.set(folder.path, folder);
	for (const bad of ['', '/x', 'A//x', '../B.md', 'A/../B.md', 'C:/B.md', 'con.md', 'Config/data.json']) {
		const [move] = f.plan([[a, bad]]);
		assert.equal(move.status, 'invalid-path', bad);
		assert.equal((await f.apply(move)).status, 'invalid-path');
	}
	for (const [file, target] of [[folder, 'B'], [f.add('../Bad.md'), 'OK.md'], [a, 'Folder'], [a, 'One.md/B.md']]) {
		const [move] = f.plan([[file, target]]);
		assert.notEqual(move.status, 'ready');
		assert.notEqual((await f.apply(move)).status, 'moved');
	}
	const existing = f.add('Two.md');
	const entries = f.plan([[a, 'Two.md'], [existing, 'Two.md']]);
	assert.deepEqual(entries.map(m => m.status), ['occupied', 'unchanged']);
	assert.deepEqual(f.writes, []);
});

test('an occupied target, replaced source or stale approval after preview prevents the move', async () => {
	for (const event of ['occupied', 'replaced', 'edited', 'cancelled', 'unindexed']) {
		const f = fixture(), a = f.add('A.md');
		const [move] = f.plan([[a, 'B.md']]);
		if (event === 'occupied') f.add('B.md');
		if (event === 'replaced') f.add('A.md');
		if (event === 'edited') a.stat.mtime++;
		if (event === 'unindexed') f.vault.adapter.exists = async path => path === 'B.md';
		const result = await f.apply(move, () => event !== 'cancelled');
		assert.equal(result.status, ({ replaced: 'stale', edited: 'stale', cancelled: 'cancelled' })[event] ?? 'occupied');
		assert.deepEqual(f.writes, []);
	}
});

test('unsafe targets and stale disk metadata block writes even when the index looks unchanged', async () => {
	const f = fixture(), a = f.add('A.md');
	const [move] = f.plan([[a, 'Out/B.md']]);
	for (const destination of ['Config/data.json', '../B.md']) {
		assert.equal((await f.apply({ ...move, destination })).status, 'invalid-path');
	}
	f.vault.configDir = 'Out';
	assert.equal((await f.apply(move)).status, 'invalid-path');
	f.vault.configDir = 'Config';
	for (const disk of [null, { type: 'file', mtime: 5, size: 12 }, { type: 'file', mtime: 1, size: 55 }]) {
		f.vault.adapter.stat = async () => disk;
		assert.equal((await f.apply(move)).status, 'stale');
	}
	assert.deepEqual(f.writes, []);
});

test('cancellation while checking the source cannot create a folder', async () => {
	const f = fixture();
	const [move] = f.plan([[f.add('A.md'), 'New/Name.md']]);
	let permitted = true;
	const request = f.apply(move, () => permitted);
	permitted = false;
	assert.equal((await request).status, 'cancelled');
	assert.deepEqual(f.writes, []);
});

test('recheck after awaited folder creation and immediately before the rename', async () => {
	for (const event of ['source', 'target', 'permission']) {
		const f = fixture(), a = f.add('A.md');
		const [move] = f.plan([[a, 'Sub/B.md']]);
		const create = f.vault.createFolder;
		let current = true;
		f.vault.createFolder = async path => {
			await create(path);
			if (event === 'source') f.add('A.md');
		};
		f.vault.adapter.exists = async path => {
			if (event === 'target') f.add(path);
			if (event === 'permission') current = false;
			return false;
		};
		assert.equal((await f.apply(move, () => current)).status,
			{ source: 'stale', target: 'occupied', permission: 'cancelled' }[event]);
		assert.deepEqual(f.writes, [['folder', 'Sub']]);
	}
});

test('a concurrent folder creator is harmless, a file in its place blocks the move', async () => {
	for (const isFolder of [true, false]) {
		const f = fixture(), a = f.add('A.md');
		const [move] = f.plan([[a, 'Out/A.md']]);
		f.vault.createFolder = async path => {
			f.nodes.set(path, isFolder ? new TFolder(path) : new TFile(path));
			throw Error('Already exists');
		};
		assert.equal((await f.apply(move)).status, isFolder ? 'moved' : 'failed');
		assert.equal(a.path, isFolder ? 'Out/A.md' : 'A.md');
	}
});

test('rename errors are classified by the observed file identity and never retried', async () => {
	for (const event of ['before', 'after', 'divergent', 'replacement']) {
		const f = fixture(), a = f.add('A.md');
		const [move] = f.plan([[a, 'B.md']]);
		const rename = f.fileManager.renameFile;
		let calls = 0;
		f.fileManager.renameFile = async (file, path) => {
			calls++;
			if (event !== 'before') await rename(file, event === 'divergent' ? 'Other.md' : path);
			if (event === 'replacement') f.add(path);
			throw Error('Rename rejected');
		};
		assert.equal((await f.apply(move)).status, { before: 'failed', after: 'moved' }[event] ?? 'uncertain');
		assert.equal(calls, 1);
	}
});

test('preview lookup count scales with candidates and never accesses the vault or link inventory', () => {
	const f = fixture();
	const requests = Array.from({ length: 10000 }, (_, i) => [f.add(i + '.md'), 'Out/' + i + '.md']);
	const plan = f.plan(requests);
	assert.equal(plan.length, requests.length);
	assert.ok(plan.every(move => move.status === 'ready'));
	assert.ok(f.lookups() <= 4 * requests.length);
	assert.deepEqual(f.writes, []);
});
