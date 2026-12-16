import { TFile, TFolder, type App } from 'obsidian';
import type { AutomationChangePlan, AutomationFieldChange } from '../core/automation-change-plan';
import type { FileTaskPropertyChange } from '../core/file-task-property-draft';
import { automationTypedListMapping, readAutomationTypedYamlList } from '../core/automation-action-fields';
import { isOperonExcludedPath } from '../core/operon-path-exclusions';
import { parseListValue } from '../core/parser';
import { parseDependencyIdList } from '../core/dependency-graph';
import { createInlinePropertyReadPlan, readParsedInlinePropertyProjection, type InlinePropertyChange } from '../core/inline-property-source';
import { isSupportedRawYamlPropertyValue } from '../core/raw-yaml-property';
import { parseTaskMediaReferenceList, serializeTaskMediaReferenceList } from '../core/task-media-reference';
import { readLosslessYamlListField } from '../core/yaml-fields';
import type { TaskWriter, TaskWriterExclusiveMutationPermit } from '../core/task-writer';
import type { IndexedTask, ParsedTask } from '../types/fields';
import type { OperonSettings } from '../types/settings';
import type { PinnedCache, PinnedCacheEntrySnapshot } from '../storage/pinned-cache';
import { applyVaultFileMove, isVaultMoveSourceCurrent, planVaultFileMoves, type PlannedVaultFileMove, type VaultFileMoveResult } from '../storage/vault-file-move';
import { executeTaskSourceRenameTransaction } from '../storage/task-source-rename-transaction';
import type { TableFilePropertyQueryContext } from '../ui/table/table-file-property';
import { executePluginUiConversionTransaction, type PluginUiConversionStep } from './plugin-ui-conversion-transaction';
import type { createAutomationSourceObserver } from './auto-automation-events';
import type { captureAutomationReadState } from './automation-read-state';
import { renderAutomationSource, type AutomationSourceUpdate } from './automation-source-render';
import type { AutomationMoveResult, AutomationWork, AutomationYamlSources } from './manual-automation-run';

import { generateRepeatSeriesId } from '../core/id-generator';
import { repeatSeriesEntriesEqual, type RepeatSeriesCreationBatchTransaction, type RepeatSeriesEntry, type RepeatSeriesStore } from '../storage/repeat-series-store';
import type { RecurrenceService } from './recurrence-service';

interface WritePorts {
	repeatStore: RepeatSeriesStore;
	recurrence: Pick<RecurrenceService, 'planSeriesEntry'>;
	seriesIds: Map<string, string>;
	asOf: string;
	app: App;
	yamlSources: AutomationYamlSources;
	writer: TaskWriter;
	pins: PinnedCache;
	settings: OperonSettings;
	native?: TableFilePropertyQueryContext;
	allTasks: IndexedTask[];
	readState: ReturnType<typeof captureAutomationReadState>;
	withSources<T>(paths: string[], allowed: () => boolean, operation: (current: () => boolean) => Promise<T>): Promise<T>;
	getTask(id: string): IndexedTask | undefined;
	indexed(file: TFile): boolean;
	validPath(path: string, absent: boolean, moving?: boolean): Promise<boolean>;
	buffersMatch(path: string, content: string): boolean;
	sync(path: string, before: string, after: string): boolean;
	permit(): TaskWriterExclusiveMutationPermit | undefined;
	refresh(paths: Set<string>, renamedFrom: ReadonlyMap<string, string>, committed: ReadonlyMap<TFile, string>): Promise<void>;
	/** Capture only writes this instance attempts, including conditional rollback. */
	observeSource?: ReturnType<typeof createAutomationSourceObserver>;
	moving?(file: TFile, to: string): () => void;
	observePin?(id: string, pinned: boolean, stamp: string): void;
}
interface Source {
	move?: PlannedVaultFileMove;
	exit?: boolean;
	file: TFile;
	path: string;
	destination: string;
	before: string;
	after: string;
}
type Pin = { expected: PinnedCacheEntrySnapshot; pinned: boolean };

function buildUpdate(task: IndexedTask, changes: AutomationFieldChange[], content: string, ports: WritePorts, row?: ParsedTask): AutomationSourceUpdate | null {
	const { format, lineNumber, filePath } = task.primary;
	const update: AutomationSourceUpdate = { operonId: task.operonId, format, lineNumber, fieldValues: {}, expectedFieldValues: {} };
	const yaml: FileTaskPropertyChange[] = [];
	const inline: InlinePropertyChange[] = [];
	for (const { field, before, after } of changes) {
		if (field === 'pinned' || field === 'sourcePath' || field === 'description' && format === 'yaml') continue;
		if (field.startsWith('file.property:')) {
			const definition = ports.native?.fields.find(option => option.key === field);
			const cell = ports.native?.getCell(task, field);
			if (!definition || definition.readonly || !cell || cell.nativeState !== 'ready' || cell.readOnlyReason) return null;
			const type = definition.type;
			if (type !== 'text' && type !== 'number' && type !== 'checkbox' && type !== 'list' && type !== 'datetime' && type !== 'date') return null;
			const name = cell.sourceName ?? definition.propertyName;
			if (format === 'inline') {
				if (!cell.inlineExpected) return null;
				inline.push({ sourceName: name, type, expected: cell.inlineExpected, mutation: after === null ? { kind: 'remove' } : { kind: 'set', value: after } });
			} else {
				if (cell.present && !isSupportedRawYamlPropertyValue(cell.rawValue)) return null;
				yaml.push({ propertyName: name, nativeType: type,
					expected: { present: cell.present, value: isSupportedRawYamlPropertyValue(cell.rawValue) ? cell.rawValue : undefined }, remove: after === null, value: after });
			}
			continue;
		}
		const mapping = ports.settings.keyMappings.find(item => item.isSystem === false && item.canonicalKey === field);
		if (format === 'yaml' && Array.isArray(after) && automationTypedListMapping(field, ports.settings)) {
			const source = ports.yamlSources.get(filePath);
			if (!source) return null;
			const list = readAutomationTypedYamlList(source.frontmatter, field, ports.settings);
			if (typeof list === 'string' || JSON.stringify(list.members) !== JSON.stringify(before)) return null;
			(update.mappedYamlLists ??= []).push({ name: list.name, expected: list.expected, value: after });
			continue;
		}
		if (row && mapping) {
			const { keyMappings, inlinePropertyDefinitions } = ports.settings;
			const name = mapping.visiblePropertyName;
			const plan = createInlinePropertyReadPlan(name, mapping.type, keyMappings, inlinePropertyDefinitions);
			if (!plan.encoding) return null;
			if (plan.encoding === 'vault-v1') {
				const [property] = readParsedInlinePropertyProjection(row, { [name]: mapping.type }, keyMappings, inlinePropertyDefinitions, () => plan).properties;
				if (property.state === 'conflict' || property.state === 'unsupported') return null;
				const previous = property.present ? property.value : mapping.type === 'list' ? [] : null;
				if (JSON.stringify(previous) !== JSON.stringify(before)) return null;
				const source = row.fields.find(token => plan.aliases.has(token.sourceKey.toLowerCase()));
				inline.push({ sourceName: source?.sourceKey ?? name, type: mapping.type,
					expected: { present: property.present, rawValue: property.rawValue },
					mutation: after === null ? { kind: 'remove' } : { kind: 'set', value: after } });
				continue;
			}
		}
		const key = ['tags', 'checkbox', 'description'].includes(field) ? '_' + field : field;
		update.fieldValues[key] = Array.isArray(after) ? field === 'taskGallery' ? serializeTaskMediaReferenceList(after.map(String)) : after.join('; ') : String(after ?? '');
		if (Array.isArray(after) && field !== 'taskGallery' && JSON.stringify(parseListValue(update.fieldValues[key])) !== JSON.stringify(after)) return null;
		// YAML Effective Modified can come from the file stat. The source revision guards that case.
		if (field === 'datetimeModified' && format === 'yaml' || field === 'checkbox') continue;
		if (format === 'yaml' && field !== 'tags' && Array.isArray(before)) {
			const source = ports.yamlSources.get(filePath);
			if (!source) return null;
			const expected = readLosslessYamlListField(source.frontmatter, field, ports.settings.keyMappings);
			if (!expected.ok) return null;
			const members = field === 'taskGallery' ? parseTaskMediaReferenceList(expected.value) : parseListValue(expected.value);
			if (members.length !== before.length || members.some((member, index) => member !== before[index])) return null;
			update.expectedFieldValues![key] = expected.value;
		} else {
			update.expectedFieldValues![key] = field === 'tags' ? task.tags.join('; ') : field === 'description' ? task.description : task.fieldValues[field] ?? '';
		}
	}
	if (format === 'yaml') {
		const expected = ports.writer.prepareIndexedYamlExpectedFields(content, update.expectedFieldValues!, task);
		if (!expected) return null;
		update.expectedFieldValues = expected;
	}
	if (yaml.length) update.filePropertyDraft = { changes: yaml };
	if (inline.length) update.inlinePropertyDraft = inline;
	return update;
}

function sourceStep(s: Source, ports: WritePorts, current: () => boolean, ids: ReadonlySet<string>): PluginUiConversionStep {
	const { app, writer } = ports;
	const owns = (path: string) => s.file.path === path && app.vault.getAbstractFileByPath(path) === s.file;
	const matches = async (path: string, text: string) => owns(path) && ports.buffersMatch(path, text) && await writer.readTaskMarkdownSource(s.file) === text;
	let confirmAfter: (() => void) | undefined;
	const change = async (from: string, to: string, before: string, after: string, permitted: () => boolean) => {
		const acknowledged = !s.exit && (from !== to || before !== after)
			? await ports.observeSource?.(ids, s.file, to, after, s.move ? 'fields' : undefined) : undefined;
		if (to === s.destination && after === s.after) confirmAfter = acknowledged;
		else confirmAfter = undefined;
		const write = async () => {
			if (before === after) return await matches(to, before);
			const guard = () => permitted() && owns(to) && ports.buffersMatch(to, before);
			const result = await writer.applyExactMarkdownSourceMutation(to, before, after, guard, ports.permit(), 'plugin');
			if (result.outcome !== 'committed') throw new Error('Automation source write did not settle');
			return ports.sync(to, before, after);
		};
		if (from === to) {
			const committed = await write();
			if (committed) acknowledged?.();
			return committed;
		}
		const eligible = () => permitted() && !Object.values(app.metadataCache.resolvedLinks).some(links => links[from]);
		if (!await ports.validPath(to, true) || !await matches(from, before)) return false;
		const committed = await executeTaskSourceRenameTransaction({ previousPath: from, candidatePath: to, currentPath: () => s.file.path,
			owns, occupied: path => !!app.vault.getAbstractFileByPath(path), read: () => app.vault.read(s.file),
			rename: path => app.fileManager.renameFile(s.file, path), canCommit: eligible,
			validate: value => value === before, validateCommitted: value => value === after,
			commit: async rename => await rename() && await write() });
		if (committed) acknowledged?.();
		return committed;
	};
	return { isBefore: () => matches(s.path, s.before), isAfter: async () => {
		const exact = await matches(s.destination, s.after);
		if (exact) confirmAfter?.();
		return exact;
	},
		apply: () => change(s.path, s.destination, s.before, s.after, current),
		rollback: () => change(s.destination, s.path, s.after, s.before, () => true) };
}

type WriteGroup = { ids: Set<string>; sources: Source[]; pins: Map<string, Pin>; series: RepeatSeriesEntry[] };

type WriteState = ReturnType<WritePorts['readState']['watch']>;

// A confirmed move is final. Only the subsequent field transaction can roll back.
async function moveSource(source: Source, move: PlannedVaultFileMove, ids: Set<string>, ports: WritePorts, state: WriteState,
	current: () => boolean): Promise<VaultFileMoveResult['status'] | 'folder'> {
	const { file, path, destination, before } = source;
	try {
		if (!await ports.validPath(destination, true, true)) return 'invalid-path';
		if (await ports.writer.readTaskMarkdownSource(file) !== before) return 'stale';
		const exit = isOperonExcludedPath(destination, ports.settings);
		const acknowledge = await ports.observeSource?.(ids, file, destination, before, exit ? 'exit' : 'move');
		if (exit) state.ownExit(file, destination);
		const verifyLinks = await state.ownRename(file, destination, ports.app.metadataCache);
		state.ownPath(path);
		state.ownPath(destination);
		const finish = ports.moving?.(file, destination);
		const result = await applyVaultFileMove(ports.app, move, () => current() && ports.buffersMatch(path, before)).finally(finish);
		if (result.status === 'failed') {
			const folder = destination.substring(0, destination.lastIndexOf('/'));
			if (folder && !(ports.app.vault.getAbstractFileByPath(folder) instanceof TFolder)) return 'folder';
		}
		if (result.status === 'moved') {
			source.path = destination;
			source.exit = exit;
			state.sourceCommitted(file);
			acknowledge?.();
		}
		await verifyLinks();
		return result.status;
	} catch { return file.path === path ? 'failed' : 'uncertain'; }
}

async function commitGroup(group: WriteGroup, ports: WritePorts, state: WriteState, current: () => boolean, ownSeriesWrite: () => void) {
	const paths = group.sources.map(source => source.path);
	let entered = false;
	return ports.withSources(paths, current, async allowed => {
		const steps = group.sources.map(source => {
			const step = sourceStep(source, ports, allowed, group.ids);
			const recordCommit = (confirmed: boolean) => {
				if (confirmed) state.sourceCommitted(source.file);
				return confirmed;
			};
			return { ...step, isAfter: async () => recordCommit(await step.isAfter()), apply: async () => {
				if (source.path !== source.destination || source.before !== source.after) { state.ownPath(source.path); state.ownPath(source.destination); }
				return recordCommit(await step.apply());
			} };
		});
		if (group.series.length) {
			let receipt: RepeatSeriesCreationBatchTransaction | null = null;
			const store = ports.repeatStore;
			steps.push({
				isBefore: async () => group.series.every(entry => !store.getEntry(entry.seriesId)),
				isAfter: async () => !!receipt && receipt.entries.every(({ seriesId, createdEntry }) => {
					const actual = store.getEntry(seriesId);
					return !!actual && repeatSeriesEntriesEqual(actual, createdEntry);
				}),
				apply: async () => {
					receipt = await store.beginCreationBatchTransaction(group.series.map(entry => ({ ...entry, now: entry.createdAt })));
					if (receipt) ownSeriesWrite();
					return !!receipt;
				},
				rollback: async () => !!receipt && store.rollbackCreationBatchTransaction(receipt),
			});
		}
		if (group.pins.size) {
			const stamp = new Date().toISOString();
			const matches = (after: boolean) => ports.pins.canPersistCanonical() && [...group.pins].every(([id, pin]) => {
				const entry = ports.pins.getCanonicalEntry(id);
				return after ? entry?.updatedAt === stamp && entry.pinned === pin.pinned
					: entry?.updatedAt === pin.expected?.updatedAt && entry?.pinned === pin.expected?.pinned;
			});
			steps.push({ isBefore: () => Promise.resolve(matches(false)), isAfter: () => Promise.resolve(matches(true)), irreversible: true,
				apply: async () => {
					for (const [id, pin] of group.pins) {
						state.ownPin(id, pin.pinned);
						ports.observePin?.(id, pin.pinned, stamp);
					}
					await ports.pins.applyAutomationPins(group.pins, stamp, allowed); return true;
				}, rollback: () => Promise.resolve(false) });
		}
		entered = true;
		return executePluginUiConversionTransaction(steps, allowed, true);
	}).catch(() => entered ? 'outcome-unknown' : 'not-applied');
}

/** Shared files and changes with a common originating task must settle together. */
export async function prepareAutomationWork(plan: AutomationChangePlan, ports: WritePorts): Promise<AutomationWork | 'index-pending' | 'source-conflict' | null> {
	let seriesRevision = ports.repeatStore.getRevision();
	let usedSeries: Set<string> | undefined;
	const tasks = new Map<string, IndexedTask>();
	const byId = new Map<string, AutomationFieldChange[]>();
	const parent = new Map<string, string>();
	function root(path: string): string {
		let key = path;
		while (parent.has(key)) key = parent.get(key)!;
		if (key !== path) parent.set(path, key);
		return key;
	}
	const taskFor = (id: string) => {
		const task = tasks.get(id) ?? ports.getTask(id);
		if (task) tasks.set(id, task);
		return task;
	};
	for (const change of plan.changes) {
		const task = taskFor(change.taskId);
		if (!task) return null;
		const list = byId.get(change.taskId) ?? [];
		list.push(change);
		byId.set(change.taskId, list);
		for (const origin of change.origins) {
			const from = taskFor(origin.taskId);
			if (!from) return null;
			const a = root(from.primary.filePath), b = root(task.primary.filePath);
			if (a !== b) parent.set(a, b);
		}
	}
	const requests: { file: TFile; destination: string }[] = [];
	for (const move of plan.fileMoves ?? []) {
		if (move.status !== 'ready') continue;
		const task = taskFor(move.taskId);
		const file = ports.app.vault.getAbstractFileByPath(move.source);
		if (task?.primary.format !== 'yaml' || task.primary.filePath !== move.source || !(file instanceof TFile) || file.path !== move.source) return null;
		requests.push({ file, destination: move.destination });
	}
	const moves = new Map<string, PlannedVaultFileMove>();
	for (const move of planVaultFileMoves(ports.app.vault, requests)) {
		if (move.status !== 'ready') return null;
		moves.set(move.source, move);
	}
	if (moves.size !== requests.length) return null;
	// Status changes may depend on a blocker closing in the same reconciled graph.
	const transitions = new Set([...byId].filter(([, changes]) => changes.some(c => c.field === 'status' || c.field === 'checkbox')).map(([id]) => id));
	if (transitions.size) {
		const join = (blocker: IndexedTask, dependent: IndexedTask) => {
			if (!transitions.has(dependent.operonId) || !byId.has(blocker.operonId)) return;
			const a = root(blocker.primary.filePath), b = root(dependent.primary.filePath);
			if (a !== b) parent.set(a, b);
		};
		for (const task of ports.allTasks) {
			for (const id of parseDependencyIdList(task.fieldValues.blocking)) { const other = tasks.get(id); if (other) join(task, other); }
			if (transitions.has(task.operonId)) for (const id of parseDependencyIdList(task.fieldValues.blockedBy)) { const other = tasks.get(id); if (other) join(other, task); }
		}
	}
	const groups = new Map<string, WriteGroup>();
	const files = new Map<string, IndexedTask[]>();
	for (const task of tasks.values()) {
		const path = task.primary.filePath;
		const members = files.get(path) ?? [];
		members.push(task);
		files.set(path, members);
	}
	const identity: string[] = [];
	const render = (path: string, content: string, members: IndexedTask[]) => renderAutomationSource(path, content, members, ports.writer, ports.settings,
		(task, row) => buildUpdate(task, byId.get(task.operonId) ?? [], content, ports, row));
	const pending = moves.size ? new Map<TFile, Source>() : undefined;
	for (const [path, members] of files) {
		const key = root(path);
		const group = groups.get(key) ?? { ids: new Set<string>(), sources: [], pins: new Map<string, Pin>(), series: [] };
		groups.set(key, group);
		const file = ports.app.vault.getAbstractFileByPath(path);
		if (!(file instanceof TFile) || ports.writer.hasMarkdownSource(file) || !await ports.validPath(path, false)) return null;
		if (!ports.indexed(file)) return 'index-pending';
		const before = ports.yamlSources.get(path)?.content ?? await ports.app.vault.read(file);
		if (!ports.indexed(file)) return 'index-pending';
		if (!ports.buffersMatch(path, before)) return 'source-conflict';
		const move = moves.get(path);
		if (move) {
			if (move.file !== file) return null;
			identity.push(String(move.mtime), String(move.size));
		}
		let destination = move?.destination ?? path;
		for (const task of members) {
			const changes = byId.get(task.operonId) ?? [];
			if (changes.length || move && task.primary.format === 'yaml') group.ids.add(task.operonId);
			const rename = changes.find(c => c.field === 'sourcePath');
			if (rename) {
				if (move) return null;
				destination = String(rename.after);
				if (ports.app.vault.getAbstractFileByPath(destination) || !await ports.validPath(destination, true)) return null;
			}
			const pin = changes.find(c => c.field === 'pinned');
			if (pin) {
				const expected = ports.pins.getCanonicalEntry(task.operonId);
				if (!ports.pins.canPersistCanonical() || (expected?.pinned ?? false) !== pin.before || typeof pin.after !== 'boolean') return null;
				group.pins.set(task.operonId, { expected, pinned: pin.after });
				identity.push(JSON.stringify([task.operonId, expected, pin.after]));
			}
		}
		for (const task of members) {
			const changes = byId.get(task.operonId);
			const repeat = changes?.find(change => change.field === 'repeat' && change.after);
			if (!changes || !repeat || task.fieldValues.repeatSeriesId?.trim()) continue;
			if (!usedSeries) {
				usedSeries = ports.repeatStore.getAllSeriesIds();
				for (const indexed of ports.allTasks) if (indexed.fieldValues.repeatSeriesId) usedSeries.add(indexed.fieldValues.repeatSeriesId);
			}
			let seriesId = ports.seriesIds.get(task.operonId);
			if (!seriesId || usedSeries.has(seriesId)) {
				seriesId = generateRepeatSeriesId(usedSeries);
				ports.seriesIds.set(task.operonId, seriesId);
			}
			usedSeries.add(seriesId);
			const fields = { ...task.fieldValues };
			for (const change of changes) fields[change.field] = String(change.after ?? '');
			const addField = (field: string, value: string) => {
				changes.push({ ...repeat, field, before: task.fieldValues[field] || null, after: value, indirect: true });
				fields[field] = value;
			};
			addField('repeatSeriesId', seriesId);
			if (!fields.repeatOccurrenceDate && /^\d{4}-\d{2}-\d{2}$/u.test(fields.dateScheduled ?? '')) addField('repeatOccurrenceDate', fields.dateScheduled);
			const projected = { ...task, fieldValues: fields, description: fields.description ?? task.description,
				primary: { ...task.primary, filePath: destination } };
			group.series.push(ports.recurrence.planSeriesEntry(projected, seriesId, ports.asOf));
		}
		const after = render(path, before, members);
		if (after === null) return ports.readState.indexCurrent() ? 'source-conflict' : 'index-pending';
		const source = { file, path, destination, before, after, move };
		group.sources.push(source);
		pending?.set(file, source);
		identity.push(path, destination, before, after);
	}
	if (!ports.readState.ready()) return ports.readState.indexCurrent() ? null : 'index-pending';
	const moveFiles = moves.size ? requests.map(request => request.file) : undefined;
	const movePreviewCurrent = pending && !plan.changes.length ? () => {
		for (const { file, move, before } of pending.values()) {
			if (!move || !isVaultMoveSourceCurrent(ports.app.vault, move) || !ports.indexed(file)
				|| ports.writer.hasMarkdownSource(file) || !ports.buffersMatch(move.source, before)) return false;
		}
		return true;
	} : undefined;
	return { identity, moveFiles, movePreviewCurrent, apply: async (permitted, pauseGroup) => {
		const state = ports.readState.watch(moves, async (file, before, after, moved) => {
			// A later source in the batch can itself contain a backlink. Preserve that edit when rendering its fields.
			const source = pending?.get(file);
			if (source) {
				if (source.before !== before || !ports.buffersMatch(file.path, after)) return false;
				const path = source.move?.source ?? source.path;
				const rendered = render(path, after, files.get(path)!);
				if (rendered === null) return false;
				source.before = after;
				source.after = rendered;
				if (source.move) source.move = { ...source.move, mtime: file.stat.mtime, size: file.stat.size };
			}
			const acknowledge = await ports.observeSource?.(new Set(), file, file.path, after, { linkedFrom: moved });
			acknowledge?.();
			return true;
		});
		const current = () => permitted() && state.current() && ports.repeatStore.getRevision() === seriesRevision;
		let applied = 0, uncertain = 0;
		const result: AutomationMoveResult = { moved: 0, failures: [] };
		const affected = new Set<string>();
		const committed = new Map<TFile, string>();
		const renamedFrom = new Map<string, string>();
		const reportFields = (source: Source) => {
			const members = files.get(source.move?.source ?? source.path) ?? [];
			const fields = new Set<string>();
			for (const task of members) for (const { field } of byId.get(task.operonId) ?? []) {
				// The file name has already changed. Inline descriptions still need a content write.
				if (!source.move || task.primary.format !== 'yaml' || field !== 'description') fields.add(field);
			}
			if (fields.size || uncertain) result.failures.push({ path: source.path, kind: uncertain ? 'unknown' : 'fields', fields: [...fields] });
		};
		try {
			for (const group of groups.values()) {
				if (!current()) break;
				let paused = pauseGroup?.(group.ids) ?? false;
				if (paused) continue;
				const allowed = () => current() && !(paused ||= pauseGroup?.(group.ids) ?? false);
				let blocked = false;
				for (const source of group.sources) {
					const { path, destination, move } = source;
					if (!move) continue;
					const status = await moveSource(source, move, group.ids, ports, state, allowed);
					if (paused) { blocked = true; break; }
					if (status === 'moved') {
						renamedFrom.set(destination, path);
						affected.add(path);
						affected.add(destination);
						result.moved++;
						continue;
					}
					if (status === 'uncertain') {
						uncertain = group.ids.size;
						affected.add(path);
						affected.add(destination);
					}
					const reason = status === 'occupied' || status === 'stale' || status === 'folder' || status === 'invalid-path' ? status : undefined;
					result.failures.push({ path, destination, kind: uncertain ? 'unknown' : 'move', reason });
					blocked = true;
					break;
				}
				if (blocked) {
					if (!paused) for (const source of group.sources) if (source.move && source.path === source.destination) reportFields(source);
					if (uncertain || !current()) break;
					state.settled();
					continue;
				}
				const moveOnly = !group.pins.size && !group.series.length && group.sources.every(source => source.move && source.before === source.after);
				const outcome = moveOnly ? 'committed' : await commitGroup(group, ports, state, allowed, () => { seriesRevision++; });
				for (const source of group.sources) {
					affected.add(source.path);
					affected.add(source.destination);
					if (source.destination !== source.path) {
						if (source.file.path === source.destination) renamedFrom.set(source.destination, source.path);
						else if (source.file.path === source.path) renamedFrom.set(source.path, source.destination);
					}
				}
				if (outcome !== 'committed') {
					if (outcome === 'outcome-unknown') uncertain = group.ids.size;
					else if (paused && current()) {
						state.settled();
						continue;
					}
					if (!plan.fileMoves?.length) break;
					for (const source of group.sources) reportFields(source);
					if (uncertain || outcome === 'cancelled' || !current()) break;
					state.settled();
					continue;
				}
				for (const source of group.sources) {
					pending?.delete(source.file);
					if (source.path === source.destination && source.before !== source.after) committed.set(source.file, source.after);
				}
				applied += group.ids.size;
				state.settled();
			}
		} finally { state.close(); }
		const counts = { applied, uncertain, ...(plan.fileMoves?.length ? { moves: result } : {}) };
		if (affected.size) {
			try { await ports.refresh(affected, renamedFrom, committed); } catch { return { ...counts, refreshPending: true }; }
		}
		return counts;
	} };
}
