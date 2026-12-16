import { TFile, type MetadataCache, type Vault } from 'obsidian';
import { collectMarkdownProtectedRanges } from '../core/markdown-protected-ranges';
import type { OperonIndexer } from '../indexer/indexer';
import type { PinnedCache } from '../storage/pinned-cache';
import type { IndexedTask } from '../types/fields';
import type { AutomationFieldChange } from '../core/automation-change-plan';

// Only link destinations may change. Compare labels, anchors and all surrounding text exactly.
function onlyMovedLinks(before: string, after: string, referrer: string, source: string, file: TFile, cache: MetadataCache): boolean {
	const link = (token: string, target: string) => {
		const wiki = token.startsWith('[[');
		const parts = wiki ? /^(\[\[)([^\n#|\]]+)(.*\]\])$/u.exec(token)
			: /^(!?\[.*\]\(<?)([^\s#>]+)(.*\))$/u.exec(token);
		if (!parts) return;
		let path = parts[2];
		if (!wiki) {
			try { path = decodeURIComponent(path); } catch { return; }
		}
		const relative = path.startsWith('../') || path.startsWith('./');
		if (relative) {
			const folder = referrer.split('/').slice(0, -1);
			for (const segment of path.split('/')) {
				if (segment === '..') { if (!folder.pop()) return; }
				else if (segment !== '.') folder.push(segment);
			}
			path = folder.join('/');
		}
		const full = path.endsWith('.md') ? path : path + '.md';
		if (target === full && (relative || full.includes('/'))) return parts;
		if (relative || target !== full && !target.endsWith('/' + full)) return;
		// A short link may resolve to another file with the same basename.
		const resolved = cache.getFirstLinkpathDest(path, referrer);
		if (resolved === file || (target === source && !resolved)) return parts;
	};
	const original = before.split('\n'), updated = after.split('\n');
	if (original.length !== updated.length) return false;
	for (let i = 0; i < original.length; i++) {
		const a = original[i], b = updated[i];
		if (a === b) continue;
		if (!a.includes('[') || !b.includes('[')) return false;
		const oldRanges = collectMarkdownProtectedRanges(a), newRanges = collectMarkdownProtectedRanges(b);
		if (oldRanges.length !== newRanges.length) return false;
		let left = 0, right = 0;
		for (let j = 0; j < oldRanges.length; j++) {
			const old = oldRanges[j], next = newRanges[j];
			if (a.slice(left, old.from) !== b.slice(right, next.from)) return false;
			const oldToken = a.slice(old.from, old.to), newToken = b.slice(next.from, next.to);
			if (oldToken !== newToken) {
				const from = link(oldToken, source), to = link(newToken, file.path);
				if (!from || !to || from[1] !== to[1] || from[3] !== to[3]) return false;
			}
			left = old.to;
			right = next.to;
		}
		if (a.slice(left) !== b.slice(right)) return false;
	}
	return true;
}

// The secondary index lists one location per ID. Other copies may supply blocker edges.
function* indexedLinkSources(index: OperonIndexer, blockerPaths: ReadonlySet<string>) {
	const indexed = index.secondary.byFile;
	yield* indexed.keys();
	for (const path of blockerPaths) if (!indexed.has(path)) yield path;
}

/** Fence reads used by Scope, Target and domain projections, including tasks that receive no write. */
export function captureAutomationReadState(vault: Vault, index: OperonIndexer, pins: PinnedCache, tasks: IndexedTask[], changes: readonly AutomationFieldChange[], config: () => string, watchAuto = false) {
	const generation = index.getGeneration(), pinGeneration = pins.getGeneration(), configAtStart = config();
	const paths = new Set(tasks.map(task => task.primary.filePath));
	// Any duplicate copy can acquire an incoming blocker edge before the index settles.
	const blockerPaths = new Set(changes.some(change => change.field === 'status' || change.field === 'checkbox')
		? index.getAllDuplicateInstanceSnapshots().map(copy => copy.primary.filePath) : []);
	for (const path of blockerPaths) paths.add(path);
	const indexCurrent = () => index.getLiveReadAuthoritySnapshot().settled && index.getGeneration() === generation
		&& [...paths].every(path => { const file = vault.getAbstractFileByPath(path); return file instanceof TFile && index.isIndexedSourceCurrent(file); });
	const ready = () => indexCurrent() && pins.getGeneration() === pinGeneration && config() === configAtStart;
	return {
		indexCurrent, ready,
		watch(moves: ReadonlyMap<string, unknown>, acceptLinks: (note: TFile, before: string, after: string, moved: TFile) => Promise<boolean>) {
			let valid = ready(), pinRevision = pinGeneration;
			const blockerRevisions = new Map<TFile, { mtime: number; size: number }>();
			const rememberRevision = (file: TFile) => blockerRevisions.set(file, { mtime: file.stat.mtime, size: file.stat.size });
			for (const path of blockerPaths) {
				const file = vault.getAbstractFileByPath(path);
				if (file instanceof TFile) rememberRevision(file);
			}
			const writtenPaths = new Set<string>(), writing = new Set<string>(), allowedPins = new Map<string, boolean>();
			const exits = new Map<string, { file: TFile; destination: string }>();
			const initialPins = new Set(pins.getPinnedIds());
			const record = (path: string) => {
				if (path.toLowerCase().endsWith('.md') && !writing.has(path)) valid = false;
			};
			// Even a single targeted field update can cause Obsidian to edit an indexed referrer.
			const watchIndexedLinks = watchAuto || changes.length > 0;
			let incoming: Map<string, TFile[]> | undefined;
			let nativeLinkUpdate: ((file: TFile) => boolean) | undefined;
			const refs = [vault.on('modify', file => {
				if (!(file instanceof TFile) || !nativeLinkUpdate?.(file)) record(file.path);
			}), vault.on('delete', file => record(file.path)),
				vault.on('create', file => record(file.path)), vault.on('rename', (file, old) => { record(old); record(file.path); })];
			const off = index.subscribeIndexReconciliation(event => {
				if (event.kind === 'full' || event.affectedOperonIds.some(id => {
					const task = index.getTask(id);
					if (task) return !writtenPaths.has(task.primary.filePath);
					const exit = exits.get(id);
					return !exit || vault.getAbstractFileByPath(exit.destination) !== exit.file;
				})) valid = false;
			});
			return {
				current: () => {
					if (!valid || config() !== configAtStart) return false;
					for (const [file, revision] of blockerRevisions) {
						if (vault.getAbstractFileByPath(file.path) !== file || file.stat.mtime !== revision.mtime || file.stat.size !== revision.size) return false;
					}
					if (pinRevision !== pins.getGeneration()) {
						const actual = new Set(pins.getPinnedIds());
						for (const id of new Set([...actual, ...initialPins])) {
							if (actual.has(id) !== initialPins.has(id) && actual.has(id) !== allowedPins.get(id)) valid = false;
						}
						pinRevision = pins.getGeneration();
					}
					return valid;
				},
				// Build the reverse lookup once per batch from indexed inputs, never from a vault scan.
				ownRename: async (file: TFile, destination: string, cache: MetadataCache) => {
					const source = file.path;
					if (!incoming) {
						incoming = new Map();
						const candidates = watchIndexedLinks ? indexedLinkSources(index, blockerPaths) : paths;
						for (const path of candidates) {
							const links = cache.resolvedLinks[path];
							if (!links || (moves.size === 1 && !links[source])) continue;
							for (const target of moves.size === 1 ? [source] : Object.keys(links)) {
								if (!moves.has(target) || path === target || !links[target]) continue;
								const note = vault.getAbstractFileByPath(path);
								if (!(note instanceof TFile)) continue;
								const notes = incoming.get(target) ?? [];
								notes.push(note);
								incoming.set(target, notes);
							}
						}
					}
					const inputs = new Map<TFile, string>(), changed = new Set<TFile>();
					for (const note of incoming.get(source) ?? []) {
						try { inputs.set(note, await vault.read(note)); } catch { /* No exemption without a preimage. */ }
					}
					nativeLinkUpdate = note => {
						if (file.path !== destination) return false;
						if (inputs.has(note)) {
							changed.add(note);
							writtenPaths.add(note.path);
							return true;
						}
						const links = cache.resolvedLinks[note.path];
						if (paths.has(note.path) || (watchIndexedLinks && index.secondary.byFile.has(note.path)) || !links?.[source] && !links?.[destination]) return false;
						writtenPaths.add(note.path);
						return true;
					};
					return async () => {
						nativeLinkUpdate = undefined;
						for (const note of changed) {
							try {
								const before = inputs.get(note)!, after = await vault.read(note);
								if (file.path !== destination || !onlyMovedLinks(before, after, note.path, source, file, cache)
									|| !await acceptLinks(note, before, after, file)) valid = false;
								else if (blockerRevisions.has(note)) rememberRevision(note);
							} catch { valid = false; }
						}
					};
				},
				// Excluded destinations retire the source IDs during the rename event itself.
				ownExit: (file: TFile, destination: string) => {
					for (const id of index.getTaskIdsInFileSnapshot(file.path)) exits.set(id, { file, destination });
				},
				ownPath: (path: string) => { writtenPaths.add(path); writing.add(path); },
				sourceCommitted: (file: TFile) => { if (blockerRevisions.has(file)) rememberRevision(file); },
				settled: () => {
					nativeLinkUpdate = undefined;
					writing.clear();
					for (const [id, pinned] of allowedPins) { if (pinned) initialPins.add(id); else initialPins.delete(id); }
					allowedPins.clear();
				},
				ownPin: (id: string, pinned: boolean) => { allowedPins.set(id, pinned); },
				close: () => { for (const ref of refs) vault.offref(ref); off(); },
			};
		},
	};
}
