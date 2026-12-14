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
	/** Other targets in the same indivisible field transaction, never independent files. */
	related?: WaitingMove[];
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
	private readonly pendingReasons = new Map<string, string>();
	private readonly wholeFiles = new WeakMap<TFile, { from: string; to: string; ids: Set<string> }>();
	private readonly waiting = new Map<string | undefined, WaitingMove>();
	private closed = false;

	constructor(private readonly context: MoveContext) {}

	get isClosed(): boolean { return this.closed; }

	claim(task: IndexedTask, companion = false): void {
		const id = task.operonId, reason = routingReason(task, this.context.settings());
		const previous = this.decisions.get(id);
		// During refresh a path-only delta may still carry the pre-write status.
		if (companion && previous && previous !== reason) this.pendingReasons.set(id, previous);
		this.decisions.set(id, reason);
	}

	owns(task: IndexedTask): boolean {
		const previous = this.decisions.get(task.operonId);
		if (previous === undefined) return false;
		const reason = routingReason(task, this.context.settings());
		if (previous === reason || this.pendingReasons.get(task.operonId) === reason) return true;
		// Indexed notifications can finish out of order. An old delta cannot revoke a newer decision.
		const current = this.context.task(task.operonId);
		if (current && current !== task && previous === routingReason(current, this.context.settings())) return true;
		this.decisions.delete(task.operonId);
		return false;
	}

	remove(id: string): void {
		this.decisions.delete(id);
		this.pendingReasons.delete(id);
		for (const [key, move] of this.waiting) if (move.taskId === id || move.related?.some(peer => peer.taskId === id)) this.waiting.delete(key);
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
		for (const [key, move] of this.waiting) if (move.file === file || move.related?.some(peer => peer.file === file)) this.waiting.delete(key);
		const move = this.wholeFiles.get(file);
		if (move && (move.from !== from || move.to !== file.path)) this.wholeFiles.delete(file);
	}

	private activePath(): string | undefined {
		const id = this.context.activeId();
		return id ? this.context.task(id)?.primary.filePath : undefined;
	}

	current(move: WaitingMove): boolean {
		const sameFile = (entry: WaitingMove) => entry.file.path === entry.source && this.context.file(entry.source) === entry.file
			&& this.context.task(entry.taskId)?.primary.filePath === entry.source;
		return !this.closed && sameFile(move) && (!move.related || move.related.every(sameFile));
	}

	/** Repeated reads share only the source identity. Arm the wait on the final accepted read. */
	observe(request: ExplicitAutomationRequest | undefined, held: Map<string, WaitingMove>) {
		const path = this.activePath();
		const matches = new Map<string, WaitingMove>();
		const paused = new Set<string>();
		// FileManager may have completed the rename before the index sees the new path.
		const atCurrentPath = (match: WaitingMove) => ({ ...match, source: match.file.path });
		const pause = (match: WaitingMove, group?: ReadonlySet<string>) => {
			const move = atCurrentPath(match);
			if (group && group.size > 1) for (const id of group) {
				const peer = matches.get(id);
				if (peer && peer !== match) (move.related ??= []).push(atCurrentPath(peer));
			}
			held.set(match.taskId, move);
			paused.add(match.taskId);
		};
		return {
			matched: (task: IndexedTask, rule: AutomationRule) => {
				const id = task.operonId;
				const prior = held.get(id);
				if (prior && !this.current(prior)) return false;
				let match = matches.get(id);
				if (!match) {
					this.claim(task);
					const source = task.primary.filePath;
					const file = this.context.file(source);
					if (!file) return true; // Let the planner report the missing source.
					match = { taskId: id, source, file, request, rules: new Map() };
					matches.set(id, match);
				}
				match.rules.set(rule.id, rule);
				if (match.source !== path) return true;
				pause(match);
				return false;
			},
			current: () => path === this.activePath() && !this.closed,
			// Check both sides of a confirmed move, including a timer on an inline child.
			pauseGroup: (ids: ReadonlySet<string>) => {
				const active = this.activePath();
				if (!active) return false;
				for (const id of ids) {
					const match = matches.get(id);
					if (match && (match.source === active || match.file.path === active)) {
						pause(match, ids);
						return true;
					}
				}
				return false;
			},
			finish: () => {
				this.pendingReasons.clear();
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
		this.pendingReasons.clear();
	}
}
