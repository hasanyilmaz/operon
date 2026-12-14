import { TFile, type Vault } from 'obsidian';
import type { AutomationChangePlan, AutomationPlanSnapshot, AutoTriggers } from '../core/automation-change-plan';
import { hasFileTaskMove, readAutomationRules, type AutomationRule, type AutomationRulesSettings } from '../core/automation-rules';
import { readFileTaskPropertyDocument } from '../core/file-task-property-draft';
import type { OperonStorage } from '../storage/operon-storage';

export async function deactivateAutomationRules(storage: Pick<OperonStorage, 'getSettings' | 'saveAutomationRules'>, rules: AutomationRule[]): Promise<boolean> {
	const expected = storage.getSettings().automationRules;
	const current = readAutomationRules(expected);
	if (!rules.every(rule => JSON.stringify(current.rules.find(item => item.id === rule.id)) === JSON.stringify(rule))) return false;
	const ids = new Set(rules.map(rule => rule.id));
	await storage.saveAutomationRules(expected, { ...current, rules: current.rules.map(rule => ids.has(rule.id) ? { ...rule, active: false } : rule) });
	return true;
}

export type AutomationDecision = 'apply' | 'dismiss' | 'deactivate' | 'replan' | 'background';
export interface AutomationWork {
	/** Include source paths, exact before/after content and canonical pin entries. */
	identity: readonly string[];
	apply(current: () => boolean): Promise<{ applied: number; uncertain: number; refreshPending?: boolean }>;
}
export interface AutoRunBatch {
	rules: Map<string, Set<string> | 'all'>;
	confirmAgain: boolean;
	retryUntil?: number;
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
	waitForSavedRun(): Promise<'ready' | 'index-unavailable' | 'dismissed'>;
	validateSavedRule(rule: AutomationRule): 'condition' | 'action' | null;
	vault: Pick<Vault, 'getAbstractFileByPath' | 'read'>;
	settings(): AutomationRulesSettings;
	now(): string;
	plan(rules: AutomationRule[], confirmation: AutomationRulesSettings['confirmation'], asOf: string,
		triggers: AutoTriggers | undefined, getFrontmatter: AutomationPlanSnapshot['getFrontmatter'] | undefined, actionReferenceDay: string): AutomationChangePlan;
	planAutoIfNoChanges?(rules: readonly AutomationRule[], triggers: AutoTriggers): AutomationChangePlan | null;
	prepare(plan: AutomationChangePlan, sources: AutomationYamlSources, seriesIds: Map<string, string>, asOf: string): Promise<AutomationWork | 'index-pending' | 'source-conflict' | null>;
	confirm(plan: AutomationChangePlan, rules: AutomationRule[], batch?: AutoRunBatch): Promise<AutomationDecision>;
	deferIndexRetry?(batch: AutoRunBatch, confirmAgain: boolean): boolean;
	indexSettling?(): boolean;
	refreshBatch?(batch: AutoRunBatch): void;
	deferConfirmation?(batch: AutoRunBatch, alreadyShown: boolean): boolean;
	deactivate(rules: AutomationRule[]): Promise<boolean>;
	exclusive<T>(operation: () => Promise<T>): Promise<T>;
	available(): boolean;
}
export type ManualAutomationResult =
	| { status: 'planned'; plan: AutomationChangePlan }
	| { status: 'dismissed' | 'deferred' | 'busy' | 'rule-changed' | 'save-failed' | 'index-unavailable' }
	| { status: 'invalid-rule'; reason: 'condition' | 'action' }
	| { status: 'rule-missing' }
	| { status: 'deactivated'; names: string[] }
	| { status: 'unavailable'; plan: AutomationChangePlan; reason?: 'index-pending' | 'source-conflict' }
	| { status: 'finished'; plan: AutomationChangePlan; movePlan?: AutomationChangePlan; applied: number; uncertain: number; refreshPending?: boolean };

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
		const triggers = batch?.rules;
		let asOf = ports.now();
		const actionReferenceDay = asOf.slice(0, 10);
		const seriesIds = new Map<string, string>(); // Stable across approval and the locked recheck.
		const read = async (allowEmptyProof = false) => {
			if (batch) ports.refreshBatch?.(batch);
			const settings = ports.settings();
			if (!ports.available()) return null;
			let rules: AutomationRule[];
			if (savedId !== undefined) {
				const rule = settings.rules.find(item => item.id === savedId);
				if (!rule) return { stop: { status: 'rule-missing' } as const };
				const reason = ports.validateSavedRule(rule);
				if (reason) return { stop: { status: 'invalid-rule', reason } as const };
				rules = [rule];
			} else {
				rules = draft ? [draft] : settings.rules.filter(item => item.active && (triggers
					? item.mode === 'auto' && triggers.has(item.id) : item.mode === 'manual' && item.id === selection));
			}
			if (!rules.length) return null;
			const now = ports.now();
			if (now.slice(0, 10) !== asOf.slice(0, 10)) asOf = now;
			// Plan the entire move rule separately. Even its tags and properties must never
			// enter prepare/apply alongside executable rules in the same Auto batch.
			const moveRules = rules.filter(hasFileTaskMove);
			let movePlan: AutomationChangePlan | undefined;
			if (moveRules.length) {
				// Use the same cached frontmatter as a draft. Only executable rules need source reads.
				movePlan = ports.plan(moveRules, settings.confirmation, asOf, triggers, undefined, actionReferenceDay);
				rules = rules.filter(rule => !hasFileTaskMove(rule));
				if (!rules.length) return { stop: { status: 'planned', plan: movePlan } as const };
			}
			if (allowEmptyProof && batch && !batch.confirmAgain && batch.retryUntil === undefined) {
				const plan = ports.planAutoIfNoChanges?.(rules, batch.rules);
				if (plan) return { stop: { status: 'finished', plan, applied: 0, uncertain: 0, ...(movePlan && { movePlan }) } as const };
			}
			let indexPending = false;
			const { plan, sources } = await planWithYamlSources(ports.vault, getFrontmatter => {
				const calculated = ports.plan(rules, settings.confirmation, asOf, triggers, getFrontmatter, actionReferenceDay);
				indexPending = calculated.issues.some(issue => issue.reason === 'index-unavailable') && ports.indexSettling?.() === true;
				return calculated;
			});
			const preparation = plan.affectedTaskCount ? await ports.prepare(plan, sources, seriesIds, asOf) : null;
			const reason = typeof preparation === 'string' ? preparation
				: indexPending ? 'index-pending' as const : undefined;
			const work = typeof preparation === 'object' ? preparation : null;
			return { rules, plan, work, reason, movePlan, policy: settings.confirmation, key: JSON.stringify([rules, plan, settings.confirmation]) };
		};
		let snapshot = await read(true);
		let askAgain = batch?.confirmAgain ?? false;
		for (;;) {
			if (batch && !batch.rules.size) return { status: 'dismissed' };
			if (!snapshot) return { status: 'rule-changed' };
			if (snapshot.stop) return snapshot.stop;
			const { rules, plan, work, key } = snapshot;
			if (snapshot.reason === 'index-pending' && batch && ports.deferIndexRetry?.(batch, askAgain)) return { status: 'deferred' };
			if (snapshot.reason) return { status: 'unavailable', plan, reason: snapshot.reason };
			if (plan.affectedTaskCount === 0) return { status: 'finished', plan, applied: 0, uncertain: 0, ...(snapshot.movePlan && { movePlan: snapshot.movePlan }) };
			if (plan.affectedTaskCount === null || !work) return { status: 'unavailable', plan };
			if (askAgain || plan.needsConfirmation) {
				const participating = new Set(plan.changes.flatMap(change => change.origins.map(origin => origin.ruleId)));
				const listed = rules.filter(rule => participating.has(rule.id));
				if (batch && ports.deferConfirmation?.(batch, askAgain)) return { status: 'deferred' };
				const decision = await ports.confirm(plan, listed, batch);
				if (decision === 'background') {
					if (batch && ports.deferConfirmation?.(batch, true)) return { status: 'deferred' };
					snapshot = await read(); askAgain = true; continue;
				}
				if (decision === 'dismiss') return { status: 'dismissed' };
				if (decision === 'replan') { snapshot = await read(); askAgain = true; continue; }
				if (decision === 'deactivate') {
					if (draft || savedId !== undefined) return { status: 'dismissed' };
					try {
						if (!ports.available() || !await ports.deactivate(listed)) return { status: 'rule-changed' };
						return { status: 'deactivated', names: listed.map(rule => rule.name) };
					}
					catch { return { status: 'save-failed' }; }
				}
			}
			const result = await ports.exclusive(async () => {
				const fresh = await read();
				if (!fresh?.work || fresh.key !== key || fresh.work.identity.length !== work.identity.length
					|| fresh.work.identity.some((value, index) => value !== work.identity[index])) return { fresh };
				const policy = fresh.policy;
				const savedRules = new Map(rules.map(rule => [rule.id, JSON.stringify(rule)]));
				const current = () => {
					try {
						const settings = ports.settings();
						return ports.available() && settings.confirmation === policy && ports.now().slice(0, 10) === asOf.slice(0, 10)
							&& (!!draft || rules.every(rule => (!triggers || triggers.has(rule.id)) && JSON.stringify(settings.rules.find(item => item.id === rule.id)) === savedRules.get(rule.id)));
					} catch { return false; }
				};
				if (!current()) return { fresh: await read() };
				const applied = await fresh.work.apply(current);
				return { outcome: { status: 'finished' as const, plan, ...applied, ...(fresh.movePlan && { movePlan: fresh.movePlan }) } };
			});
			if (result.outcome) return result.outcome;
			snapshot = result.fresh;
			askAgain = true;
		}
	}
}
