import {
	applySchedulingRules,
	SCHEDULING_KEYS,
	SchedulingKey,
} from './scheduling-rules';

export interface FieldRuleInput {
	current: Record<string, string>;
	patch: Record<string, string>;
	changedKeys: string[];
	preserveUnchangedSchedule?: boolean;
}

export interface FieldRuleResult {
	patch: Record<string, string>;
}

export function applyFieldRules(input: FieldRuleInput): FieldRuleResult {
	const { current, patch, changedKeys, preserveUnchangedSchedule } = input;
	const scheduling = (key: string): key is SchedulingKey => SCHEDULING_KEYS.has(key as SchedulingKey);
	const changed = changedKeys.filter(scheduling);
	const existing = !preserveUnchangedSchedule && (current.datetimeStart?.trim() || current.datetimeEnd?.trim() || current.dateScheduled?.trim());
	return changed.length || existing || Object.keys(patch).some(scheduling)
		? applySchedulingRules({ current, patch, changedKeys: changed })
		: { patch: { ...patch } };
}
