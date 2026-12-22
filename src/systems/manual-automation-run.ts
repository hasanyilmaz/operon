import { TFile, type Vault } from 'obsidian';
import type { AutomationChangePlan, AutomationPlanSnapshot, AutoTriggers, AutomationPlanOptions } from '../core/automation-change-plan';
import { automationRuleIdentity, automationRuleUsesNative, automationRuleVersion, currentAutomationRules, hasFileTaskMove, readAutomationRules, type AutomationRule, type AutomationRulesSettings } from '../core/automation-rules';
import { readFileTaskPropertyDocument } from '../core/file-task-property-draft';
import type { AutomationFileMoves, WaitingMove } from './automation-file-moves';
import type { OperonIndexer } from '../indexer/indexer';
import type { OperonStorage } from '../storage/operon-storage';

// Only independent actions can be planned without a workflow, dependency or repeat graph.
const localMoveFields = new Set(['tags', 'pinned', 'priority', 'description', 'note', 'taskIcon']);

export function selectMoveInputs(rules: readonly AutomationRule[], triggers: AutoTriggers | undefined,
	index: Pick<OperonIndexer, 'getTask' | 'secondary'>): Set<string> | undefined {
	if (!triggers) return;
	const ids = new Set<string>();
	let aggregates = false;
	for (const rule of rules) {
		const entries = triggers.get(rule.id);
		if (entries === 'all' || !hasFileTaskMove(rule)) return;
		for (const action of rule.actions) {
			if (action.operation === 'move') continue;
			if (!localMoveFields.has(action.field)) return;
			if (action.field !== 'pinned') aggregates = true;
		}
		for (const id of entries ?? []) ids.add(id);
	}
	// A native condition can depend on field types discovered in other files.
	if (rules.some(rule => rule.actions.length > 1) && rules.some(automationRuleUsesNative)) return;
	if (aggregates) {
		// Aggregate projection trims parent IDs. The secondary index retains the raw spelling.
		for (const id of ids) if (index.getTask(id)?.fieldValues.parentTask) return;
		for (const parent of index.secondary.byParent.keys()) if (ids.has(parent.trim())) return;
	}
	return ids;
}

export async function deactivateAutomationRules(storage: Pick<OperonStorage, 'getSettings' | 'saveAutomationRules'>, rules: AutomationRule[]): Promise<boolean> {
	const expected = storage.getSettings().automationRules;
	const current = readAutomationRules(expected);
	if (!rules.every(rule => JSON.stringify(current.rules.find(item => item.id === rule.id)) === JSON.stringify(rule))) return false;
	const ids = new Set(rules.map(rule => rule.id));
	await storage.saveAutomationRules(expected, { ...current, rules: current.rules.map(rule => ids.has(rule.id) ? { ...rule, active: false } : rule) });
	return true;
}

export type AutomationDecision = 'apply' | 'dismiss' | 'deactivate' | 'replan' | 'background';
export interface AutomationMoveResult {
	moved: number;
	failures: { path: string; kind: 'move' | 'fields' | 'unknown'; fields?: string[]; destination?: string; reason?: 'stale' | 'occupied' | 'folder' | 'invalid-path' }[];
}
export interface AutomationWork {
	/** Include source paths, exact before/after content and canonical pin entries. */
	identity: readonly string[];
	moveFiles?: readonly TFile[];
	/** Only for redrawing a pending dialog. The locked read always prepares new work. */
	movePreviewCurrent?(): boolean;
	apply(current: () => boolean, pauseGroup?: (ids: ReadonlySet<string>) => boolean): Promise<{ applied: number; uncertain: number; refreshPending?: boolean; moves?: AutomationMoveResult }>;
}
export interface AutoRunBatch {
	rules: Map<string, Set<string> | 'all'>;
	confirmAgain: boolean;
	held?: Map<string, WaitingMove>;
	retryUntil?: number;
	recheck?: Set<string>;
	hasMoves?: boolean;
	refreshApproval?: () => void;
}
interface AutomationYamlSource {
	content: string;
	frontmatter: Record<string, unknown>;
}
export type AutomationYamlSources = ReadonlyMap<string, AutomationYamlSource | null>;
export type ExplicitAutomationRequest = string | AutomationRule | { savedRuleId: string };

// Stored rule objects may carry additional fields from older or imported settings.
export function isSavedAutomationRequest(request: ExplicitAutomationRequest | undefined): request is { savedRuleId: string } {
	return typeof request === 'object' && !('scope' in request) && 'savedRuleId' in request;
}

export interface AutomationRunPorts {
	fileMoves?: AutomationFileMoves;
	resume?: WaitingMove;
	waitForSavedRun(): Promise<'ready' | 'index-unavailable' | 'dismissed'>;
	validateSavedRule(rule: AutomationRule): 'condition' | 'action' | null;
	vault: Pick<Vault, 'getAbstractFileByPath' | 'read'>;
	settings(): AutomationRulesSettings;
	/** Optional replacement token. Without one, every guard reads and validates the settings. */
	settingsRevision?(): unknown;
	now(): string;
	plan(rules: AutomationRule[], confirmation: AutomationRulesSettings['confirmation'], asOf: string,
		triggers: AutoTriggers | undefined, getFrontmatter: AutomationPlanSnapshot['getFrontmatter'] | undefined, actionReferenceDay: string, moves?: AutomationPlanOptions): AutomationChangePlan;
	moveProtection?(): Promise<AutomationPlanOptions['protectedFile']>;
	moveRevision?(): string;
	updateApproval?(plan: AutomationChangePlan | null, rules: AutomationRule[]): void;
	planAutoIfNoChanges?(rules: readonly AutomationRule[], triggers: AutoTriggers): AutomationChangePlan | null;
	prepare(plan: AutomationChangePlan, sources: AutomationYamlSources, seriesIds: Map<string, string>, asOf: string): Promise<AutomationWork | 'index-pending' | 'source-conflict' | null>;
	confirm(plan: AutomationChangePlan, rules: AutomationRule[], batch?: AutoRunBatch): Promise<AutomationDecision>;
	deferIndexRetry?(batch: AutoRunBatch, confirmAgain: boolean): boolean;
	indexSettling?(): boolean;
	refreshBatch?(batch: AutoRunBatch): boolean | undefined;
	deferConfirmation?(batch: AutoRunBatch, alreadyShown: boolean): boolean;
	deactivate(rules: AutomationRule[]): Promise<boolean>;
	exclusive<T>(operation: () => Promise<T>): Promise<T>;
	available(): boolean;
}
export type ManualAutomationResult =
	| { status: 'dismissed' | 'deferred' | 'busy' | 'rule-changed' | 'save-failed' | 'index-unavailable' }
	| { status: 'invalid-rule'; reason: 'condition' | 'action' }
	| { status: 'rule-missing' }
	| { status: 'deactivated'; names: string[] }
	| { status: 'unavailable'; plan: AutomationChangePlan; reason?: 'index-pending' | 'source-conflict' }
	| { status: 'finished'; plan: AutomationChangePlan; moves?: AutomationMoveResult; applied: number; uncertain: number; refreshPending?: boolean };

/** Resolve only the YAML documents the planner consults, including related tasks discovered in a later pass. */
async function planWithYamlSources(vault: AutomationRunPorts['vault'], calculate: (read: AutomationPlanSnapshot['getFrontmatter']) => AutomationChangePlan) {
	const sources = new Map<string, AutomationYamlSource | null>();
	const missing = new Set<string>();
	for (;;) {
		const plan = calculate(task => {
			const path = task.primary.filePath;
			if (!sources.has(path)) missing.add(path);
			return sources.get(path)?.frontmatter ?? null;
		});
		if (!missing.size) return { plan, sources };
		for (const path of missing) {
			const file = vault.getAbstractFileByPath(path);
			const content = file instanceof TFile ? await vault.read(file) : '';
			const document = readFileTaskPropertyDocument(content);
			sources.set(path, document ? { content, frontmatter: document.frontmatter } : null);
		}
		missing.clear();
	}
}

function approvalRules(plan: AutomationChangePlan, rules: AutomationRule[]): AutomationRule[] {
	const ids = new Set(plan.changes.flatMap(change => change.origins.map(origin => origin.ruleId)));
	for (const move of plan.fileMoves ?? []) if (move.status === 'ready') ids.add(move.ruleId);
	return rules.filter(rule => ids.has(rule.id));
}

export function sameWaitingRule(move: WaitingMove, rule: AutomationRule): boolean {
	const previous = move.rules.get(rule.id);
	return !!previous && automationRuleVersion(previous) === automationRuleVersion(rule);
}

function sameWork(first: AutomationWork, second: AutomationWork): boolean {
	return first.identity.length === second.identity.length
		&& first.identity.every((value, i) => value === second.identity[i])
		&& first.moveFiles?.length === second.moveFiles?.length
		&& !first.moveFiles?.some((file, i) => file !== second.moveFiles?.[i]);
}

/** All entry points hold the same queue through confirmation, apply and the index refresh. */
export class AutomationRunner {
	private tail = Promise.resolve();
	private readonly pendingManualIds = new Set<string>();

	private enqueue<T>(operation: () => Promise<T>): Promise<T> {
		const result = this.tail.then(operation);
		this.tail = result.then(() => undefined, () => undefined);
		return result;
	}

	async run(request: ExplicitAutomationRequest, ports: AutomationRunPorts): Promise<ManualAutomationResult> {
		if (isSavedAutomationRequest(request)) {
			const { savedRuleId } = request;
			return this.enqueue(async () => {
				const status = await ports.waitForSavedRun();
				if (status !== 'ready') return { status };
				return this.runOnce({ savedRuleId }, ports);
			});
		}
		const selection = typeof request === 'string' ? request : structuredClone(request);
		const id = typeof selection === 'string' ? selection : selection.id;
		if (ports.resume) return this.enqueue(() => this.runOnce(selection, ports));
		if (this.pendingManualIds.has(id)) return { status: 'busy' };
		this.pendingManualIds.add(id);
		try { return await this.enqueue(() => this.runOnce(selection, ports)); }
		finally { this.pendingManualIds.delete(id); }
	}

	runAuto(take: () => Promise<AutoRunBatch>, ports: AutomationRunPorts): Promise<ManualAutomationResult> {
		return this.enqueue(async () => {
			const batch = await take();
			return batch.rules.size ? this.runOnce(undefined, ports, batch) : { status: 'dismissed' };
		});
	}

	private async runOnce(selection: ExplicitAutomationRequest | undefined, ports: AutomationRunPorts, batch?: AutoRunBatch): Promise<ManualAutomationResult> {
		const savedId = isSavedAutomationRequest(selection) ? selection.savedRuleId : undefined;
		const draft = typeof selection === 'object' && !isSavedAutomationRequest(selection) ? selection : undefined;
		const resumed = ports.resume;
		const held = batch ? (batch.held ??= new Map<string, WaitingMove>()) : new Map<string, WaitingMove>();
		const resumedIds = resumed && new Set([resumed.taskId, ...resumed.related?.map(peer => peer.taskId) ?? []]);
		const triggers = batch?.rules ?? (resumed && resumedIds ? new Map([...resumed.rules.keys()].map(id => [id, resumedIds])) : undefined);
		let asOf = ports.now();
		const actionReferenceDay = asOf.slice(0, 10);
		const seriesIds = new Map<string, string>(); // Stable across approval and the locked recheck.
		const read = async (allowEmptyProof = false, preview?: { key: string; work: AutomationWork }) => {
			if (batch) ports.refreshBatch?.(batch);
			const settings = ports.settings();
			if (!ports.available() || resumed && !ports.fileMoves?.current(resumed)) return null;
			let rules: AutomationRule[];
			if (savedId !== undefined) {
				const rule = settings.rules.find(item => item.id === savedId);
				if (!rule) return { stop: { status: 'rule-missing' } as const };
				const reason = ports.validateSavedRule(rule);
				if (reason) return { stop: { status: 'invalid-rule', reason } as const };
				rules = [rule];
			} else {
				rules = draft ? [draft] : settings.rules.filter(item => item.active && (batch
					? item.mode === 'auto' && batch.rules.has(item.id) : item.mode === 'manual' && item.id === selection));
			}
			if (!rules.length || resumed && !rules.every(rule => sameWaitingRule(resumed, rule))) return null;
			const now = ports.now();
			if (now.slice(0, 10) !== asOf.slice(0, 10)) asOf = now;
			const hasMoves = rules.some(hasFileTaskMove);
			if (batch) batch.hasMoves = hasMoves;
			if (!hasMoves && allowEmptyProof && batch && !batch.confirmAgain && !batch.recheck && batch.retryUntil === undefined) {
				const plan = ports.planAutoIfNoChanges?.(rules, batch.rules);
				if (plan) return { stop: { status: 'finished', plan, applied: 0, uncertain: 0 } as const };
			}
			const protectedFile = hasMoves ? await ports.moveProtection?.() : undefined;
			const revision = hasMoves ? ports.moveRevision?.() : undefined;
			const observation = hasMoves ? ports.fileMoves?.observe(selection, held) : undefined;
			let indexPending = false;
			const { plan, sources } = await planWithYamlSources(ports.vault, getFrontmatter => {
				const calculated = ports.plan(rules, settings.confirmation, asOf, triggers, getFrontmatter, actionReferenceDay,
					hasMoves || batch?.recheck ? { confirmation: settings.moveConfirmation, protectedFile, admitMove: observation?.matched, recheck: batch?.recheck } : undefined);
				indexPending = calculated.issues.some(issue => issue.reason === 'index-unavailable') && ports.indexSettling?.() === true;
				return calculated;
			});
			const limit = hasMoves ? settings.moveConfirmation : undefined;
			const key = JSON.stringify([hasMoves ? rules.map(automationRuleIdentity) : rules, plan, settings.confirmation, limit]);
			const preparation = preview?.key === key && preview.work.movePreviewCurrent?.()
				? preview.work : plan.affectedTaskCount ? await ports.prepare(plan, sources, seriesIds, asOf) : null;
			if (hasMoves && (revision !== ports.moveRevision?.() || ports.indexSettling?.())) indexPending = true;
			const reason = typeof preparation === 'string' ? preparation : indexPending ? 'index-pending' as const : undefined;
			const work = !reason && typeof preparation === 'object' ? preparation : null;
			return { rules, plan, work, reason, hasMoves, observation, policy: settings.confirmation, limit, key };
		};
		let snapshot = await read(true);
		let askAgain = batch?.confirmAgain ?? false;
		for (;;) {
			if (batch && !batch.rules.size) return { status: 'dismissed' };
			if (!snapshot) return { status: 'rule-changed' };
			if (snapshot.stop) return snapshot.stop;
			const { plan } = snapshot;
			if (snapshot.reason === 'index-pending' && batch && ports.deferIndexRetry?.(batch, askAgain)) return { status: 'deferred' };
			if (snapshot.reason) return { status: 'unavailable', plan, reason: snapshot.reason };
			if (plan.affectedTaskCount === 0) {
				snapshot.observation?.finish();
				return { status: 'finished', plan, applied: 0, uncertain: 0 };
			}
			if (plan.affectedTaskCount === null || !snapshot.work) return { status: 'unavailable', plan };
			if (askAgain || plan.needsConfirmation) {
				if (batch && ports.deferConfirmation?.(batch, askAgain || snapshot.hasMoves)) return { status: 'deferred' };
				let listed = approvalRules(plan, snapshot.rules);
				// Replan serially while the user is deciding. The exclusive mutation lock
				// is acquired only after approval, with a second identity check below.
				let active = true;
				let dirty = false;
				let recheck = false;
				let empty: AutomationChangePlan | undefined;
				let updating: Promise<void> | undefined;
				const refresh = async () => {
					while (active && dirty) {
						dirty = false;
						const fresh = await read(false, snapshot?.work ? { key: snapshot.key, work: snapshot.work } : undefined);
						if (!active || dirty) continue;
						if (!fresh?.work || !fresh.plan.affectedTaskCount || fresh.reason) {
							if (fresh?.plan?.affectedTaskCount === 0 && !fresh.reason) {
								empty = fresh.plan;
								snapshot = fresh;
							}
							else recheck = !!fresh;
							ports.updateApproval?.(null, []);
							return;
						}
						if (snapshot?.work && fresh.key === snapshot.key && sameWork(snapshot.work, fresh.work)) continue;
						// The rule may have been renamed while the expanded batch was being prepared.
						const current = currentAutomationRules(approvalRules(fresh.plan, fresh.rules), ports.settings().rules);
						if (!current) {
							recheck = true;
							ports.updateApproval?.(null, []);
							return;
						}
						listed = current;
						ports.updateApproval?.(fresh.plan, listed);
						snapshot = fresh;
					}
				};
				if (batch && ports.updateApproval) batch.refreshApproval = () => {
					dirty = true;
					updating ??= refresh().catch(() => {
						if (active) {
							recheck = true;
							ports.updateApproval?.(null, []);
						}
					}).finally(() => {
						updating = undefined;
						if (dirty && active) batch.refreshApproval?.();
					});
				};
				let decision: AutomationDecision;
				try { decision = await ports.confirm(plan, listed, batch); }
				finally {
					active = false;
					if (batch) delete batch.refreshApproval;
					await updating;
				}
				askAgain = true;
				if (decision === 'background') {
					if (batch && ports.deferConfirmation?.(batch, true)) return { status: 'deferred' };
					snapshot = await read(); continue;
				}
				if (decision === 'dismiss' && empty) {
					snapshot.observation?.finish();
					return { status: 'finished', plan: empty, applied: 0, uncertain: 0 };
				}
				if (decision === 'dismiss' && !recheck) return { status: 'dismissed' };
				if (decision === 'replan' || recheck) { snapshot = await read(); continue; }
				if (decision === 'deactivate') {
					if (draft || savedId !== undefined) return { status: 'dismissed' };
					try {
						if (!ports.available()) return { status: 'rule-changed' };
						const current = currentAutomationRules(listed, ports.settings().rules);
						if (!current || !await ports.deactivate(current)) return { status: 'rule-changed' };
						return { status: 'deactivated', names: current.map(rule => rule.name) };
					}
					catch { return { status: 'save-failed' }; }
				}
			}
			const { rules, work, key } = snapshot;
			if (!work) return { status: 'unavailable', plan: snapshot.plan };
			const result = await ports.exclusive(async () => {
				const fresh = await read();
				if (!fresh?.work || fresh.key !== key || !sameWork(work, fresh.work)) return { fresh };
				// A sixth file can enter while the locked preparation of the first five awaits I/O.
				if (batch && fresh.hasMoves && ports.refreshBatch?.(batch)) return { fresh: await read() };
				const policy = fresh.policy;
				const savedRules = new Map(rules.map(rule => [rule.id, automationRuleVersion(rule)]));
				let checkedRevision: unknown;
				const current = () => {
					try {
						if (!ports.available() || ports.now().slice(0, 10) !== asOf.slice(0, 10)) return false;
						// Auto can withdraw an in-flight trigger independently of a settings write.
						if (!draft && triggers && rules.some(rule => !triggers.has(rule.id))) return false;
						const revision = ports.settingsRevision?.();
						if (revision !== undefined && checkedRevision === revision
							&& (!batch || !fresh.hasMoves || batch.rules.size === rules.length)) return true;
						const settings = ports.settings();
						if (batch && triggers && fresh.hasMoves) {
							const active = settings.rules.filter(rule => triggers.has(rule.id));
							if (active.length !== rules.length || active.some((rule, index) => rule.id !== rules[index].id)) return false;
						}
						if (settings.confirmation !== policy || fresh.hasMoves && settings.moveConfirmation !== fresh.limit) return false;
						if (!draft && rules.some(rule =>
							automationRuleVersion(settings.rules.find(item => item.id === rule.id)) !== savedRules.get(rule.id))) return false;
						checkedRevision = revision;
						return true;
					} catch { return false; }
				};
				if (!current() || fresh.observation && !fresh.observation.current()) return { fresh: await read() };
				const applied = await fresh.work.apply(current, fresh.observation?.pauseGroup);
				fresh.observation?.finish();
				return { outcome: { status: 'finished' as const, plan: fresh.plan, ...applied } };
			});
			if (result.outcome) return result.outcome;
			// Legacy runs ask again after drift. A move below both limits that
			// never showed a dialog can still proceed automatically after a refresh.
			askAgain ||= !snapshot.hasMoves;
			snapshot = result.fresh;
		}
	}
}
