import type { IndexedTask } from '../types/fields';
import type { OperonSettings } from '../types/settings';
import { fileTaskTerminalState, resolveFileTaskArchiveLocation, resolveFileTaskPipelineLocation } from '../core/file-task-pipeline-location';
import type { AutomationRule } from '../core/automation-rules';
import type { ExplicitAutomationRequest } from './manual-automation-run';
import type { TFile } from 'obsidian';

/** Only the inputs that can give Task Router a new reason to move this file. */
function routingReason(task: IndexedTask, settings: OperonSettings): string {
	const state = fileTaskTerminalState(task);
	const { pipelineId, kind, folder } = state
		? resolveFileTaskArchiveLocation(settings, task.fieldValues)
		: resolveFileTaskPipelineLocation(settings, task.fieldValues);
	return JSON.stringify([state, pipelineId, kind, folder]);
}

export interface WaitingMove {
	taskId: string;
	source: string;
	file: TFile;
	rules: Map<string, AutomationRule>;
	request?: ExplicitAutomationRequest;
}

interface MoveContext {
	task(id: string): IndexedTask | undefined;
	file(path: string): TFile | null;
	activeId(): string | null;
	settings(): OperonSettings;
	resume(move: WaitingMove): void;
}

/** One active tracker per user. Never persist a queued write or a past approval. */
export class AutomationFileMoves {
	private readonly decisions = new Map<string, string>();
	private readonly wholeFiles = new WeakMap<TFile, { from: string; to: string; ids: Set<string> }>();
	private readonly waiting = new Map<string | undefined, WaitingMove>();
	private closed = false;

	constructor(private readonly context: MoveContext) {}

	get isClosed(): boolean { return this.closed; }

	claim(task: IndexedTask): void {
		this.decisions.set(task.operonId, routingReason(task, this.context.settings()));
	}

	owns(task: IndexedTask): boolean {
		const previous = this.decisions.get(task.operonId);
		if (previous === undefined) return false;
		if (previous === routingReason(task, this.context.settings())) return true;
		// Indexed notifications can finish out of order. An old delta cannot revoke a newer decision.
		const current = this.context.task(task.operonId);
		if (current && current !== task && previous === routingReason(current, this.context.settings())) return true;
		this.decisions.delete(task.operonId);
		return false;
	}

	remove(id: string): void {
		this.decisions.delete(id);
		for (const [key, move] of this.waiting) if (move.taskId === id) this.waiting.delete(key);
	}

	/** FileManager maintains links for whole-file renames. Only skip the actual inline deltas once. */
	moving(file: TFile, to: string, ids: Iterable<string>): () => void {
		const inlineIds = new Set<string>();
		for (const id of ids) if (this.context.task(id)?.primary.format === 'inline') inlineIds.add(id);
		if (inlineIds.size) this.wholeFiles.set(file, { from: file.path, to, ids: inlineIds });
		return () => { if (file.path !== to) this.wholeFiles.delete(file); };
	}

	movedTogether(id: string, from: string, to: string): boolean {
		const file = this.context.file(to);
		if (!file) return false;
		const move = this.wholeFiles.get(file);
		if (move?.from !== from || move.to !== to || !move.ids.delete(id)) return false;
		if (!move.ids.size) this.wholeFiles.delete(file);
		return true;
	}

	renamed(file: TFile, from: string): void {
		for (const [key, move] of this.waiting) if (move.file === file) this.waiting.delete(key);
		const move = this.wholeFiles.get(file);
		if (move && (move.from !== from || move.to !== file.path)) this.wholeFiles.delete(file);
	}

	private activePath(): string | undefined {
		const id = this.context.activeId();
		return id ? this.context.task(id)?.primary.filePath : undefined;
	}

	current(move: WaitingMove): boolean {
		return !this.closed && move.file.path === move.source && this.context.file(move.source) === move.file
			&& this.context.task(move.taskId)?.primary.filePath === move.source;
	}

	/** Repeated reads share only the source identity. Arm the wait on the final accepted read. */
	observe(request: ExplicitAutomationRequest | undefined, held: Map<string, WaitingMove>) {
		const path = this.activePath();
		const rules = new Map<string, Map<string, AutomationRule>>();
		const paused = new Set<string>();
		const pause = (id: string, source: string) => {
			const file = this.context.file(source);
			if (!file) return;
			held.set(id, { taskId: id, source, file, request, rules: rules.get(id)! });
			paused.add(id);
		};
		return {
			matched: (task: IndexedTask, rule: AutomationRule) => {
				const id = task.operonId;
				const prior = held.get(id);
				if (prior && !this.current(prior)) return false;
				let matched = rules.get(id);
				if (!matched) {
					this.claim(task);
					matched = new Map();
					rules.set(id, matched);
				}
				matched.set(rule.id, rule);
				if (task.primary.filePath !== path) return true;
				pause(id, path);
				return false;
			},
			current: () => path === this.activePath() && !this.closed,
			// A timer can start after another independent file has already committed.
			pauseGroup: (ids: ReadonlySet<string>) => {
				const active = this.activePath();
				if (!active) return false;
				for (const id of ids) {
					if (rules.has(id) && this.context.task(id)?.primary.filePath === active) {
						pause(id, active);
						return true;
					}
				}
				return false;
			},
			finish: () => {
				if (!paused.size) return;
				const active = this.activePath();
				for (const id of paused) {
					const move = held.get(id)!;
					if (!this.current(move)) continue;
					// The tracker may have switched files while an independent write was in flight.
					if (move.source !== active) {
						this.context.resume(move);
						continue;
					}
					const key = request === undefined ? undefined : [...move.rules.keys()][0];
					const previous = this.waiting.get(key);
					if (previous?.file === move.file && request === undefined) {
						for (const [ruleId, rule] of previous.rules) if (!move.rules.has(ruleId)) move.rules.set(ruleId, rule);
					}
					this.waiting.set(key, move);
				}
			},
		};
	}

	timerChanged(external = false): void {
		if (!this.waiting.size) return;
		const path = this.activePath();
		for (const [key, move] of this.waiting) {
			if (move.source === path) continue;
			this.waiting.delete(key);
			if (!external && this.current(move)) this.context.resume(move);
		}
	}

	close(): void {
		this.closed = true;
		this.waiting.clear();
		this.decisions.clear();
	}
}
