import { clearWindowTimeout, setWindowTimeout, type WindowTimeoutHandle } from '../core/dom-compat';
import type { TriggerRead } from '../core/automation-change-plan';
import type { IndexedTaskDelta } from '../indexer/indexer';
import { TASK_DATA_TYPE_FIELD_KEY } from '../core/task-data-type';
import { PLAIN_CHECKBOXES_FILTER_FIELD_KEY } from '../core/plain-checkbox-filter';
import { decodeFilePropertyColumnKey, encodeFilePropertyColumnKey } from '../core/raw-yaml-property';
import { automationFilterNeedsGraph, automationTriggerFields, filterUsesLocalDay } from '../core/filter-evaluator';
import { sameWaitingRule, type AutoRunBatch } from './manual-automation-run';
import type { TFile } from 'obsidian';
import type { OperonIndexer } from '../indexer/indexer';
import type { AutomationFileMoves, WaitingMove } from './automation-file-moves';
import { automationRuleVersion, hasFileTaskMove, isFileTaskMove, type AutomationRule } from '../core/automation-rules';
import type { NativePropertyIndex } from '../indexer/native-property-index';
import type { IndexedTask } from '../types/fields';

interface TaskImage { core: string; native?: string; dates?: string; task: IndexedTask }

export function automationTaskImage(task: IndexedTask, properties: NativePropertyIndex, path = task.primary.filePath): TaskImage {
	const yaml = task.primary.format === 'yaml';
	const fields = Object.entries(task.fieldValues).filter(([key]) => !yaml || key !== 'datetimeCreated' && key !== 'datetimeModified');
	const row = properties.getTask(task);
	// Native values with a supported filter representation are scalars or flat lists.
	const values = [...row.properties].map(([key, prop]) => {
		const value = prop.value;
		const readable = value === null || typeof value !== 'object' || value instanceof Date
			|| Array.isArray(value) && value.every(v => v === null || typeof v !== 'object');
		return [key, readable ? value : null, prop.reason ?? null] as const;
	}).sort(([a], [b]) => a.localeCompare(b));
	return {
		task,
		core: JSON.stringify([path, task.primary.format, yaml ? path.split('/').pop()?.replace(/\.md$/iu, '') : task.description,
			task.checkbox, fields.sort(([a], [b]) => a.localeCompare(b)), [...task.tags].sort(), task.plainCheckboxProgress]),
		native: row.available ? JSON.stringify(values) : undefined,
		dates: yaml ? properties.storedTaskDates(task) : undefined,
	};
}

// Aggregate patches mutate fieldValues in place and publish only IDs. Reuse the
// serialized fields in the existing image instead of cloning every indexed task.
function observedTask(before: TaskImage, after: TaskImage): IndexedTask {
	if (before.task !== after.task || before.core === after.core) return before.task;
	const [, , , , fields] = JSON.parse(before.core) as [string, string, string, string, [string, string][]];
	return { ...before.task, fieldValues: Object.fromEntries(fields) };
}

function nativeValues(image: TaskImage): Map<string, string> {
	const fields = new Map<string, string>();
	const entries = image.native ? JSON.parse(image.native) as [string, unknown, unknown][] : [];
	for (const [name, value, reason] of entries) {
		const key = encodeFilePropertyColumnKey(name.toLowerCase());
		if (key) fields.set(key, JSON.stringify([value, reason]));
	}
	return fields;
}

function sameImage(a: TaskImage, b: TaskImage): boolean {
	return a.core === b.core && (a.native === undefined || b.native === undefined || a.native === b.native)
		&& (a.dates === undefined || b.dates === undefined || a.dates === b.dates);
}

/** The move and its companion edits share one observation window, scoped to this work plan. */
export function createAutomationSourceObserver(index: OperonIndexer, events: AutoAutomationEvents | undefined,
	moves: AutomationFileMoves, moveIds: ReadonlySet<string>) {
	const starts = new WeakMap<TFile, number>();
	return async (ids: ReadonlySet<string>, file: TFile, path: string, content: string, phase?: 'move' | 'exit' | 'fields' | { linkedFrom: TFile }) => {
		const claim = (!phase || phase === 'fields') && moveIds.size > 0;
		if (!events?.watching && !claim) return () => {};
		const linked = typeof phase === 'object' ? starts.get(phase.linkedFrom) : undefined;
		const since = events?.watching ? starts.get(file) ?? linked ?? events.beginSource() : undefined;
		if (phase === 'exit') {
			const retiring = index.getTaskIdsInFileSnapshot(file.path).map(id => index.getTask(id));
			return () => {
				if (since === undefined) return;
				starts.set(file, since);
				for (const task of retiring) if (task) events?.ownExit(task, since);
			};
		}
		const projected = await index.projectAutomationSource(file, content);
		try {
			const members = [...projected.tasks].filter(task => phase || ids.has(task.operonId));
			const expected = since === undefined ? [] : members.map(task =>
				[task.operonId, automationTaskImage(task, projected.native, path)] as const);
			return () => {
				if (claim) for (const task of members) if (moveIds.has(task.operonId)) moves.claim(task, true);
				if (since === undefined) return;
				if (phase) starts.set(file, since);
				for (const [id, image] of expected) events?.ownSource(id, image, since);
			};
		} finally { projected.native.dispose(); }
	};
}

interface Change { resume?: WaitingMove; silent?: boolean; removed?: number; source?: { before?: TaskImage; sequence: number }; pin?: boolean }
interface Pin { pinned: boolean; updatedAt: string }
interface IndexWait extends AutoRunBatch { paths: Set<string>; notified: boolean }
interface TriggerWatch {
	rule: AutomationRule;
	graph: boolean;
	day: string;
	empty: boolean;
	matched?: Set<string>;
}

interface EventPorts {
	configDir: string;
	triggers(rules: AutomationRule[], ids: ReadonlySet<string> | undefined, day: string, restore?: IndexedTask[]): TriggerRead;
	moveMatches(rule: AutomationRule, ids: ReadonlySet<string> | undefined, day: string, restore?: IndexedTask[]): ReadonlyMap<string, boolean | undefined>;
	taskIds(): Iterable<string>;
	image(id: string): TaskImage | undefined;
	pins(): string[];
	pin(id: string): Pin | null;
	settled(): boolean;
	settle(): Promise<void>;
	currentPath(id: string): string | undefined;
	sourceCurrent(path: string): boolean;
	today(): string;
	foreground(): boolean;
	run(take: () => Promise<AutoRunBatch>): Promise<unknown>;
	error(error: unknown): void;
}

/** Per-plugin, in-memory observation. Settings and initial hydration only establish a baseline. */
export class AutoAutomationEvents {
	private readonly rules = new Map<string, string>();
	private watchesNative = false;
	private readonly byField = new Map<string, Set<string>>();
	private readonly watches = new Map<string, TriggerWatch>();
	private readonly moves = new Map<string, TriggerWatch>();
	// A synchronous Router pass asks once per task, but all graph filters read the same inputs.
	private readonly routerMatches = new Map<TriggerWatch, { day: string; results: ReadonlyMap<string, boolean | undefined> }>();
	private readonly known = new Map<string, TaskImage>();
	private pins = new Set<string>();
	private pending = new Map<string, Map<string, Change>>();
	private inFlight?: AutoRunBatch;
	private retry?: AutoRunBatch & { retryUntil: number };
	private readonly waiting = new Set<IndexWait>();
	private awaitingSettlement = false;
	private retryTimer?: WindowTimeoutHandle;
	private retryReady = false;
	private dayRules = new Set<string>();
	private readonly pendingFullScope = new Set<string>();
	private observedDay?: string;
	private deferred: AutoRunBatch = { rules: new Map(), confirmAgain: false };
	private readonly ownSources = new Map<string, { image: TaskImage; since: number } | { exit: IndexedTask; since: number }>();
	private readonly ownPins = new Map<string, Pin>();
	private readonly activating = new Map<string, Set<string>>();
	private sequence = 0;
	private scheduled = false;
	private refreshingApproval = false;
	private disposed = false;

	constructor(private readonly ports: EventPorts) {}

	configure(rules: readonly AutomationRule[]): void {
		if (this.disposed) return;
		this.routerMatches.clear();
		// A save after midnight must not retroactively enroll a newly enabled rule.
		if (this.observedDay !== undefined) this.observeDay();
		const previouslyEnabled = this.watching;
		const next = new Map<string, string>();
		for (const rule of rules) {
			if (!rule.active || rule.mode !== 'auto') continue;
			// A restored rule may target this vault's configuration directory.
			const move = rule.actions.find(action => action.operation === 'move');
			if (move && !isFileTaskMove(move, false, this.ports.configDir)) continue;
			next.set(rule.id, automationRuleVersion(rule));
		}
		for (const [id, version] of this.rules) if (next.get(id) !== version) {
			this.moves.delete(id);
			this.watches.delete(id);
			this.pending.delete(id);
			this.retry?.rules.delete(id);
			for (const wait of this.waiting) {
				wait.rules.delete(id);
				if (!wait.rules.size) this.waiting.delete(wait);
			}
			this.inFlight?.rules.delete(id);
			this.pendingFullScope.delete(id);
			this.deferred.rules.delete(id);
			this.activating.delete(id);
		}
		if (!this.ports.settled()) for (const [id, version] of next) if (this.rules.get(id) !== version) {
			// A file edited before activation may still be in the indexer's debounce queue.
			const paths = new Set<string>();
			this.activating.set(id, paths);
			void this.ports.settle().then(() => {
				if (this.activating.get(id) === paths) this.activating.delete(id);
			}).catch(error => this.ports.error(error));
		}
		if (!this.retry?.rules.size) this.clearRetry();
		if (!this.deferred.rules.size) this.deferred.confirmAgain = false;
		const watchedPins = this.byField.has('pinned');
		this.byField.clear();
		this.watchesNative = false;
		this.dayRules.clear();
		const added: TriggerWatch[] = [];
		for (const rule of rules) {
			if (!next.has(rule.id)) continue;
			const fields = automationTriggerFields(rule.target);
			const move = hasFileTaskMove(rule);
			const day = filterUsesLocalDay(rule.target);
			if (day) this.dayRules.add(rule.id);
			// A move is eligible only for a File Task. Empty triggers still allow explicit saves.
			if (move && fields.size) fields.add(TASK_DATA_TYPE_FIELD_KEY);
			for (const field of fields) {
				const native = decodeFilePropertyColumnKey(field);
				if (native) this.watchesNative = true;
				const key = native ? encodeFilePropertyColumnKey(native.toLowerCase()) ?? field : field;
				let users = this.byField.get(key);
				if (!users) this.byField.set(key, users = new Set());
				users.add(rule.id);
			}
			if (!fields.size && !move) continue;
			const existing = this.watches.get(rule.id);
			if (existing) { existing.rule = rule; continue; }
			const graph = automationFilterNeedsGraph(rule.target);
			const watch: TriggerWatch = { rule, graph, empty: !fields.size, day: this.ports.today() };
			// Ordinary fields use the index delta, without scanning existing tasks for every new rule.
			if (fields.size && (move || graph || day || fields.has('pinned') || fields.has('folders')
				|| [...fields].some(field => field.startsWith('file.property:')))) {
				watch.matched = new Set();
				added.push(watch);
			}
			this.watches.set(rule.id, watch);
			if (move) this.moves.set(rule.id, watch);
		}
		this.rules.clear();
		for (const [id, version] of next) this.rules.set(id, version);
		if (!next.size) this.clear();
		else if (!this.watching) {
			this.known.clear();
			this.ownSources.clear();
			this.pins.clear();
			this.ownPins.clear();
		} else if (!previouslyEnabled) {
			for (const id of this.ports.taskIds()) {
				const image = this.ports.image(id);
				if (image) this.known.set(id, image);
			}
		}
		if (this.watching && (!previouslyEnabled || !watchedPins && this.byField.has('pinned'))) this.pins = new Set(this.ports.pins());
		this.seed(added);
		this.schedule();
	}

	private seed(states: TriggerWatch[]): void {
		if (!states.length) return;
		const today = this.ports.today();
		const read = this.ports.triggers(states.map(state => state.rule), undefined, today);
		for (const { rule, matched } of states) {
			if (!matched) continue;
			matched.clear();
			const move = this.moves.has(rule.id);
			for (const [id, value] of read(rule).matches) {
				// Unknown initial values cannot prove a new match on hydration.
				if (value !== false && (!move || this.known.get(id)?.task.primary.format === 'yaml')) matched.add(id);
			}
		}
	}

	private observeDay(): void {
		const today = this.ports.today();
		if (this.observedDay === today) return;
		const initial = this.observedDay === undefined;
		this.observedDay = today;
		this.routerMatches.clear();
		for (const id of this.dayRules) {
			if (initial && !this.moves.has(id)) this.pendingFullScope.add(id);
			else if (this.watches.get(id)?.day !== today && !this.pending.has(id)) this.pending.set(id, new Map());
		}
	}

	requestSavedRule(rule: AutomationRule): void {
		if (this.disposed || this.rules.get(rule.id) !== automationRuleVersion(rule)) return;
		this.pendingFullScope.add(rule.id);
		this.schedule();
	}

	/** A Router write may arrive before the automatic batch gets its turn in the runner. */
	pendingMove(id: string): boolean {
		for (const [ruleId, state] of this.moves) {
			const changes = this.pending.get(ruleId);
			const change = changes?.get(id);
			const fresh = !state.matched?.has(id) && (change?.source || change?.pin !== undefined || state.graph && changes?.size);
			if (!fresh && !change?.resume && !this.pendingFullScope.has(ruleId)
				&& ![this.inFlight, this.retry, this.deferred, ...this.waiting].some(batch => {
					const ids = batch?.rules.get(ruleId);
					return ids === 'all' || ids?.has(id);
				})) continue;
			const day = this.ports.today();
			if (!state.graph && !automationFilterNeedsGraph(state.rule.scope)) {
				if (this.ports.moveMatches(state.rule, new Set([id]), day).get(id)) return true;
				continue;
			}
			let matches = this.routerMatches.get(state);
			if (matches?.day !== day) {
				matches = { day, results: this.ports.moveMatches(state.rule, undefined, day) };
				if (!this.routerMatches.size) queueMicrotask(() => this.routerMatches.clear());
				this.routerMatches.set(state, matches);
			}
			if (matches.results.get(id)) return true;
		}
		return false;
	}

	/** Rejoin the normal Auto batch, including any open approval, without widening the scope. */
	resumeMove(move: WaitingMove): void {
		for (const entry of [move, ...move.related ?? []]) for (const id of entry.rules.keys()) {
			const rule = this.moves.get(id)?.rule;
			if (!rule || !sameWaitingRule(entry, rule)) continue;
			const changes = this.pending.get(id) ?? new Map<string, Change>();
			changes.set(entry.taskId, { ...changes.get(entry.taskId), resume: entry });
			this.pending.set(id, changes);
		}
		this.schedule();
	}

	timerChanged(): void {
		if (this.inFlight?.hasMoves) this.inFlight.refreshApproval?.();
	}

	wake(): void {
		if (this.disposed) return;
		this.observeDay();
		this.schedule();
	}

	/** Include signals received while awaiting approval in the same conflict and confirmation calculation. */
	refreshBatch(batch: AutoRunBatch): boolean {
		if (this.disposed || this.inFlight !== batch) return false;
		this.observeDay();
		const merge = this.pending.size > 0 && this.ports.settled();
		const refreshed = merge || this.pendingFullScope.size > 0;
		if (merge) this.mergeTaskChanges(batch);
		for (const id of this.pendingFullScope) batch.rules.set(id, 'all');
		this.pendingFullScope.clear();
		return refreshed;
	}

	/** Retain trigger identities only. All scope, target and source reads are repeated before approval. */
	deferIndexRetry(batch: AutoRunBatch, confirmAgain: boolean, pending: () => Set<string>): boolean {
		if (this.disposed || this.inFlight !== batch || !batch.rules.size) return false;
		const rules = new Map(batch.rules);
		for (const id of batch.recheck ?? []) rules.delete(id);
		if (!rules.size) return false;
		const now = Date.now();
		const retryUntil = batch.retryUntil ?? now + 5000;
		if (now >= retryUntil) {
			const wait = { rules, held: batch.held, confirmAgain, paths: pending(), notified: true };
			for (const previous of this.waiting) {
				if (previous.paths.size !== wait.paths.size || [...previous.paths].some(path => !wait.paths.has(path))) continue;
				this.mergeTriggers(wait, previous);
				this.waiting.delete(previous);
			}
			this.waiting.add(wait);
			// A scan may already have finished between the failed preparation and registration.
			this.wakeWaiting();
			return true;
		}
		this.retry = { rules, held: batch.held, confirmAgain, retryUntil };
		this.armRetry(batch.retryUntil === undefined ? 350 : retryUntil - now);
		return true;
	}

	private wakeWaiting(sources?: ReadonlySet<string>): void {
		let relevant = false;
		for (const wait of this.waiting) {
			if (!sources) wait.notified = true;
			else for (const path of sources) if (wait.paths.has(path)) { wait.notified = true; break; }
			relevant ||= wait.notified;
		}
		if (!relevant || this.awaitingSettlement) return;
		if (!this.ports.settled()) {
			this.awaitingSettlement = true;
			void this.ports.settle().then(() => {
				this.awaitingSettlement = false;
				if (this.waiting.size && this.ports.settled()) this.schedule();
			}).catch(error => this.ports.error(error));
		} else this.schedule();
	}

	private ready(wait: IndexWait): boolean {
		if (!wait.notified) return false;
		for (const path of wait.paths) if (!this.ports.sourceCurrent(path)) {
			wait.notified = false;
			return false;
		}
		return true;
	}

	private armRetry(delay: number): void {
		clearWindowTimeout(this.retryTimer);
		this.retryTimer = setWindowTimeout(() => {
			this.retryReady = true;
			this.schedule();
		}, delay);
	}

	private clearRetry(): void {
		clearWindowTimeout(this.retryTimer);
		this.retryTimer = undefined;
		this.retry = undefined;
		this.retryReady = false;
	}

	deferConfirmation(batch: AutoRunBatch, alreadyShown: boolean): boolean {
		if (this.disposed || this.inFlight !== batch || this.ports.foreground()
			|| (!batch.hasMoves && ![...batch.rules].some(([id, ids]) => ids === 'all' || this.dayRules.has(id)))) return false;
		// Retain trigger identities only. The runner rebuilds both the plan and physical work on return.
		this.deferred = { rules: new Map(batch.rules), held: batch.held, recheck: batch.recheck, confirmAgain: alreadyShown || batch.confirmAgain };
		return true;
	}

	get watching(): boolean { return this.byField.size > 0; }

	fileChanged(path: string): void {
		for (const paths of this.activating.values()) paths.add(path);
	}

	/** The sequence separates user edits already pending from later echoes of this write. */
	beginSource(): number { return ++this.sequence; }
	ownSource(id: string, image: TaskImage, since: number): void {
		if (this.watching) this.ownSources.set(id, { image, since });
	}
	ownExit(exit: IndexedTask, since: number): void {
		if (this.watching) this.ownSources.set(exit.operonId, { exit, since });
	}
	ownPin(id: string, pinned: boolean, updatedAt: string): void {
		if (this.byField.has('pinned') || this.pending.size) this.ownPins.set(id, { pinned, updatedAt });
	}

	/** A full rebuild can change field mappings or admit existing folders. It establishes current membership. */
	rebase(): void {
		if (!this.watching) { if (this.waiting.size) this.wakeWaiting(); return; }
		this.reconcile(new Set([...this.known.keys(), ...this.ports.taskIds()]), true);
		this.pending.clear();
		this.seed([...this.watches.values()].filter(state => state.matched));
	}

	reconcile(ids: Iterable<string>, baseline = false, source?: string | readonly string[], deltas?: readonly IndexedTaskDelta[]): void {
		if (!this.watching && !this.waiting.size && !this.inFlight?.hasMoves) return;
		this.routerMatches.clear();
		const sequence = ++this.sequence;
		// A successful scan can have no task IDs, including a formerly unreadable empty file.
		const sources = this.waiting.size && !baseline ? new Set(typeof source === 'string' ? [source] : source) : undefined;
		const changes = new Map(deltas?.map(delta => [delta.after?.operonId ?? delta.before?.operonId, delta]));
		for (const id of ids) {
			if (sources && !source) {
				const path = this.ports.currentPath(id);
				if (path) sources.add(path);
			}
			if (!this.watching) continue;
			const before = this.known.get(id), next = this.ports.image(id);
			if (!next) {
				this.known.delete(id);
				this.ownPins.delete(id);
				if (!baseline && before) {
					this.record(this.watches.keys(), id, change => {
						change.removed = sequence;
						change.source ??= { before, sequence };
					}, true);
				} else this.ownSources.delete(id);
				continue;
			}
			const after = { ...next, native: next.native ?? before?.native, dates: next.dates ?? before?.dates };
			this.known.set(id, after);
			if (baseline) continue;
			const delta = changes.get(id);
			if (!before) {
				// Identity-only notifications can restore an existing task after a duplicate or hydration.
				this.record(this.watches.keys(), id, change => {
					if (!change.source && !delta?.after) change.silent = true;
					change.source ??= { sequence };
				}, true);
				continue;
			}
			const current = delta?.after ?? after.task;
			const previous = delta?.before ?? observedTask(before, after);
			const affected = new Set<string>();
			const changed = (field: string) => {
				for (const rule of this.byField.get(field) ?? []) affected.add(rule);
			};
			if (before.core !== after.core) {
				if (previous.primary.filePath !== current.primary.filePath) changed('folders');
				if (previous.primary.format !== current.primary.format) changed(TASK_DATA_TYPE_FIELD_KEY);
				if (previous.description !== current.description) changed('description');
				if (previous.checkbox !== current.checkbox) changed('checkbox');
				if (previous.tags.length !== current.tags.length || previous.tags.some((tag, i) => tag !== current.tags[i])) changed('tags');
				if (this.byField.has(PLAIN_CHECKBOXES_FILTER_FIELD_KEY)
					&& JSON.stringify(previous.plainCheckboxProgress) !== JSON.stringify(current.plainCheckboxProgress)) changed(PLAIN_CHECKBOXES_FILTER_FIELD_KEY);
				for (const key in previous.fieldValues) if (previous.fieldValues[key] !== current.fieldValues[key]) changed(key);
				for (const key in current.fieldValues) if (!(key in previous.fieldValues)) changed(key);
			}
			if (before.dates && after.dates && before.dates !== after.dates) {
				const old = JSON.parse(before.dates) as unknown[], fresh = JSON.parse(after.dates) as unknown[];
				if (old[0] !== fresh[0]) changed('datetimeCreated');
				if (old[1] !== fresh[1]) changed('datetimeModified');
			}
			if (this.watchesNative && before.native !== after.native) {
				if (before.native === undefined) {
					// Hydration can establish a known absence without publishing any property keys.
					for (const key of this.byField.keys()) if (key.startsWith('file.property:')) changed(key);
				} else {
					const old = nativeValues(before), fresh = nativeValues(after);
					for (const [key, value] of old) if (fresh.get(key) !== value) changed(key);
					for (const key of fresh.keys()) if (!old.has(key)) changed(key);
				}
			}
			if (affected.size) this.record(affected, id, change => {
				if (sameImage(before, after)) change.silent = true;
				else change.source ??= { before: { ...before, task: previous }, sequence };
			}, true);
			else if (!this.pending.size) this.ownSources.delete(id);
		}
		// Source identity or destination occupancy can invalidate an open move preview.
		if (!baseline && this.inFlight?.hasMoves) this.schedule(true);
		if (this.waiting.size) this.wakeWaiting(sources);
		if (this.retry && this.ports.settled()) this.armRetry(Math.min(100, Math.max(0, this.retry.retryUntil - Date.now())));
	}

	pinsChanged(): void {
		if (!this.watching) return;
		this.routerMatches.clear();
		const rules = this.byField.get('pinned');
		if (!rules && !this.ownPins.size) return;
		const after = new Set(this.ports.pins());
		for (const id of new Set([...this.pins, ...after])) {
			const before = this.pins.has(id);
			if (before === after.has(id) || !this.known.has(id)) continue;
			if (rules) this.record(rules, id, change => { change.pin ??= before; });
			// A pending dependency move must also recognize a simultaneous pin written by Auto.
			if (this.ownPins.has(id)) {
				for (const [key, changes] of this.pending) {
					if (!this.watches.get(key)?.graph) continue;
					const change = changes.get(id) ?? {};
					change.pin ??= before;
					changes.set(id, change);
				}
				if (!this.pending.size) this.ownPins.delete(id);
			}
		}
		this.pins = after;
	}

	private record(rules: Iterable<string>, id: string, update: (change: Change) => void, source = false): void {
		for (const rule of rules) {
			if (this.watches.get(rule)?.empty) continue;
			const paths = this.activating.get(rule);
			const activating = source && paths && !paths.has(this.ports.currentPath(id) ?? '');
			if (activating && !this.watches.get(rule)?.matched) continue;
			const changes = this.pending.get(rule) ?? new Map<string, Change>();
			const change = changes.get(id) ?? {};
			update(change);
			if (activating) change.silent = true;
			changes.set(id, change);
			this.pending.set(rule, changes);
		}
		this.schedule();
	}

	private schedule(refreshMove = false): void {
		if (this.disposed) return;
		const batch = this.inFlight;
		if (batch?.refreshApproval && !this.refreshingApproval && (refreshMove || this.pending.size || this.pendingFullScope.size)
			&& (batch.hasMoves || [...this.pending.keys(), ...this.pendingFullScope].some(id => this.moves.has(id)))) {
			this.refreshingApproval = true;
			void this.ports.settle().finally(() => { this.refreshingApproval = false; }).then(() => {
				if (!this.disposed && batch === this.inFlight) batch.refreshApproval?.();
			}).catch(error => this.ports.error(error));
		}
		if (this.scheduled) return;
		if (!this.retryReady && !this.pending.size && !this.pendingFullScope.size && !(this.deferred.rules.size && this.ports.foreground())
			&& !(this.waiting.size && this.ports.settled() && [...this.waiting].some(wait => this.ready(wait)))) return;
		this.scheduled = true;
		void this.ports.run(async () => {
			if (!this.retry) await this.ports.settle();
			const batch = this.take();
			this.inFlight = batch;
			this.refreshBatch(batch);
			return batch;
		}).catch(error => { this.ports.error(error); }).finally(() => {
			this.inFlight = undefined;
			this.scheduled = false;
			this.schedule();
		});
	}

	private mergeTriggers(batch: AutoRunBatch, other: AutoRunBatch): void {
		for (const [id, triggers] of other.rules) {
			const existing = batch.rules.get(id);
			batch.rules.set(id, existing === 'all' || triggers === 'all' ? 'all' : new Set([...existing ?? [], ...triggers]));
		}
		for (const [id, move] of other.held ?? []) (batch.held ??= new Map()).set(id, move);
		batch.confirmAgain ||= other.confirmAgain;
	}

	private take(): AutoRunBatch {
		const batch = this.deferred;
		this.deferred = { rules: new Map(), confirmAgain: false };
		if (!this.retryReady && this.waiting.size && this.ports.settled()) for (const wait of this.waiting) {
			if (!this.ready(wait)) continue;
			this.waiting.delete(wait);
			for (const id of wait.rules.keys()) (batch.recheck ??= new Set()).add(id);
			this.mergeTriggers(batch, wait);
		}
		if (this.retry && (this.retryReady || !batch.recheck)) {
			this.mergeTriggers(batch, this.retry);
			batch.retryUntil = this.retry.retryUntil;
			this.clearRetry();
		}
		this.mergeTaskChanges(batch);
		return batch;
	}

	private triggerEntries(state: TriggerWatch, changes: Map<string, Change>, triggers: Set<string>, read: TriggerRead, day: string): Set<string> {
		const dayChanged = this.dayRules.has(state.rule.id) && state.day !== day;
		const move = this.moves.has(state.rule.id);
		let removed = false;
		let exits: IndexedTask[] | undefined;
		for (const [id, change] of changes) if (change.removed && !this.known.has(id)) {
			state.matched?.delete(id);
			const own = this.ownSources.get(id);
			if (own && 'exit' in own && change.removed > own.since) (exits ??= []).push(own.exit);
			else removed = true;
		}
		// A blocker or ancestor can change another task's match. Only these filters
		// need the full in-memory graph. Ordinary rules use the changed IDs alone.
		const related = state.graph && (triggers.size > 0 || removed);
		const entries = new Set<string>();
		let independent: ReadonlyMap<string, boolean | undefined> | undefined;
		const { matches, previous } = read(state.rule, dayChanged || state.graph ? undefined : changes.keys());
		for (const [id, value] of matches) {
			const change = changes.get(id);
			if (!change && !dayChanged && !state.graph) continue;
			if (value === undefined) continue;
			const match = value && (!move || change?.resume || this.known.get(id)?.task.primary.format === 'yaml');
			const before = change?.source?.before;
			const was = state.matched ? state.matched.has(id) : before ? previous(before.task) : false;
			if (!match) {
				state.matched?.delete(id);
				continue;
			}
			state.matched?.add(id);
			if (change?.resume && this.ports.currentPath(id) === change.resume.source) entries.add(id);
			else if (was === false && !change?.silent) {
				if (triggers.has(id) || dayChanged) entries.add(id);
				else if (related) {
					// Excluded destinations disappear from the graph. Suppress edges caused by our own move.
					if (exits) independent ??= this.ports.triggers([state.rule], undefined, day, exits)(state.rule).matches;
					if (!independent || independent.get(id)) entries.add(id);
				}
			}
		}
		state.day = day;
		return entries;
	}

	private mergeTaskChanges(batch: AutoRunBatch): void {
		if (!this.pending.size) return;
		const day = this.ports.today();
		const rules: AutomationRule[] = [], ids = new Set<string>();
		let full = false;
		for (const [key, changes] of this.pending) {
			const state = this.watches.get(key);
			if (!state) continue;
			rules.push(state.rule);
			full ||= state.graph || (this.dayRules.has(key) && state.day !== day);
			for (const id of changes.keys()) ids.add(id);
		}
		const read = this.ports.triggers(rules, full ? undefined : ids, day);
		const observedSources = new Set<string>(), observedPins = new Set<string>();
		for (const [rule, changes] of this.pending) {
			let triggers = new Set<string>();
			for (const [id, change] of changes) {
				const image = this.known.get(id) ?? (change.resume ? this.ports.image(id) : undefined);
				if (!image) {
					if (change.removed) observedSources.add(id);
					continue;
				}
				if (change.resume) (batch.held ??= new Map()).set(id, change.resume);
				if (change.source) {
					observedSources.add(id);
					const own = this.ownSources.get(id);
					const echo = own && 'image' in own && change.source.sequence > own.since && sameImage(own.image, image);
					if (echo) change.silent = true;
					else if (!change.source.before || !sameImage(change.source.before, image)) triggers.add(id);
				}
				if (change.pin !== undefined) {
					observedPins.add(id);
					const actual = this.ports.pin(id), own = this.ownPins.get(id);
					if (change.pin !== this.pins.has(id)) {
						if (own && own.updatedAt === actual?.updatedAt && own.pinned === actual.pinned) change.silent = true;
						else triggers.add(id);
					}
				}
			}
			const state = this.watches.get(rule);
			if (!state) continue;
			triggers = this.triggerEntries(state, changes, triggers, read, day);
			const previous = batch.rules.get(rule);
			if (triggers.size && previous !== 'all') batch.rules.set(rule, new Set([...previous ?? [], ...triggers]));
		}
		for (const id of observedSources) this.ownSources.delete(id);
		for (const id of observedPins) this.ownPins.delete(id);
		this.pending.clear();
	}

	private clear(): void {
		this.clearRetry();
		this.waiting.clear();
		this.pending.clear(); this.known.clear(); this.pins.clear(); this.moves.clear(); this.byField.clear(); this.watches.clear();
		this.ownSources.clear(); this.ownPins.clear(); this.activating.clear();
		this.pendingFullScope.clear(); this.deferred = { rules: new Map(), confirmAgain: false };
	}
	dispose(): void {
		this.disposed = true;
		this.rules.clear(); this.dayRules.clear(); this.inFlight?.rules.clear(); this.clear();
	}
}
