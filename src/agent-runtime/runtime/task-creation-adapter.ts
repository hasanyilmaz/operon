import { hasFileTaskDisplayTitleMapping } from '../../core/raw-yaml-property';
import { resolveInlineParentCheckboxPlacement, indentNewInlineSubtask } from '../../core/task-creator-target-resolver';
import { boundRuntimeTransactionIdV1 } from './transaction-identifiers';
import type {
	CreateFieldItemV1,
	CreateTaskItemV1,
	CreateTaskSpecV1,
	SealedCreateEffectV1,
} from '../contracts/v1/mutation';
import type {
	IdentityPlaceholderSealedCreateEffectV1,
	IdentityPlaceholderSealedPlanV1,
	PeriodicNoteCreateSealedPlanV1,
	TaskWorkflowPreviewResultV1,
} from '../extensions/task-workflows-v1/contracts';
import { decodeTaskWorkflowPreviewResultExtensionV1 } from '../extensions/task-workflows-v1/decode';
import {
	canonicalJsonV1,
	canonicalPlanHashV1,
	sha256HexV1,
	toJsonValueV1,
} from '../contracts/v1/canonical';
import type { DecodeResultV1 } from '../contracts/v1/decode';
import {
	normalizeInlineTaskParentFileHeadingKeyword,
	type OperonSettings,
} from '../../types/settings';
import type {
	CanonicalTaskCreationItem,
	DeterministicFileTaskTemplate,
	ExistingTaskCreationContext,
	InlineTaskCreationPlacement,
	PreparedCanonicalTaskCreationPlan,
	TaskCreationSourceSnapshot,
} from '../../core/task-creation-domain';
import {
	prepareCanonicalTaskCreation,
} from '../../core/task-creation-domain';
import {
	buildMergedFileTaskDraft,
	parseFrontmatterDocument,
} from '../../core/file-task-template-merge';
import { resolveFileTaskDefaults } from '../../core/file-task-defaults';
import {
	parseDependencyIdList,
	serializeDependencyIdList,
} from '../../core/dependency-graph';
import { parseTaskLine } from '../../core/parser';
import { buildReverseMapping } from '../../core/yaml-fields';
import { iterateMarkdownLinesOutsideFences } from '../../core/markdown-fenced-lines';
import { serializeTask } from '../../core/serializer';
import { tryPatchAggregateYamlFrontmatter } from '../../core/task-writer-yaml';
import { composeStatusValue } from '../../core/workflow-status-value';
import { canonicalizeLocalDatetime } from '../../core/local-time';
import { serializeTaskMediaReferenceList } from '../../core/task-media-reference';
import {
	isGeneralUpdateFieldV1,
	type FieldDescriptorV1,
} from '../contracts/v1/catalog';
import {
	canonicalizeAbsoluteReminderList,
	canonicalizeReminderRuleList,
	parseAbsoluteReminder,
	resolveReminderRule,
} from '../../core/reminder-rules';
import { parseRepeatRule, serializeRepeatRule } from '../../core/repeat-rule';
import { deriveTemporalTemplateFromTask } from '../../systems/recurrence-domain';
import {
	detectRepeatSeriesNamingConfig,
	type RepeatSeriesNamingConfig,
} from '../../systems/recurring-file-naming';
import type { RepeatTemporalTemplate } from '../../storage/repeat-series-store';
import { isBlankMarkdownBodyLine } from '../../core/markdown-body';

const ABSENT_SOURCE_PREFIX = 'operon-absent-source-v1:';

export type RuntimeTaskCreationSealedEffectV1 = SealedCreateEffectV1 & Partial<
	Pick<IdentityPlaceholderSealedCreateEffectV1, 'templateIdentityAllocations'>
>;

type SuccessfulTaskWorkflowPreviewResultV1 = Extract<
	TaskWorkflowPreviewResultV1,
	{ ok: true }
>;

export type SealedIdentityPlaceholderPreviewResultV1 = Omit<
	SuccessfulTaskWorkflowPreviewResultV1,
	'plan'
> & {
	plan: IdentityPlaceholderSealedPlanV1;
};

export type UnsealedIdentityPlaceholderPlanV1 = Omit<
	IdentityPlaceholderSealedPlanV1,
	'planHash'
>;

export type UnsealedIdentityPlaceholderPreviewResultV1 = Omit<
	SuccessfulTaskWorkflowPreviewResultV1,
	'plan'
> & {
	plan: UnsealedIdentityPlaceholderPlanV1;
};

export type UnsealedPeriodicNoteCreatePlanV1 = Omit<PeriodicNoteCreateSealedPlanV1, 'planHash'>;
export type UnsealedPeriodicNoteCreatePreviewResultV1 = Omit<
	SuccessfulTaskWorkflowPreviewResultV1,
	'plan'
> & { plan: UnsealedPeriodicNoteCreatePlanV1 };

export function sealPeriodicNoteCreatePreviewResultV1(
	candidate: UnsealedPeriodicNoteCreatePreviewResultV1,
): DecodeResultV1<TaskWorkflowPreviewResultV1 & { ok: true; plan: PeriodicNoteCreateSealedPlanV1 }> {
	try {
		const decoded = decodeTaskWorkflowPreviewResultExtensionV1({
			...candidate,
			plan: {
				...candidate.plan,
				planHash: canonicalPlanHashV1(toJsonValueV1(candidate.plan)),
			},
		});
		if (
			!decoded.ok
			|| !decoded.value.ok
			|| decoded.value.plan.capability !== 'tasks.create.periodic-note.preview'
		) {
			return decoded.ok
				? { ok: false, issues: [{ path: '/plan/capability', code: 'value', message: 'Periodic-note sealing produced the wrong preview result kind.' }] }
				: decoded;
		}
		return { ok: true, value: { ...decoded.value, plan: decoded.value.plan } };
	} catch {
		return { ok: false, issues: [{ path: '/plan/planHash', code: 'value', message: 'Periodic-note plan hash material is not canonical JSON.' }] };
	}
}

export function sealIdentityPlaceholderPreviewResultV1(
	candidate: UnsealedIdentityPlaceholderPreviewResultV1,
): DecodeResultV1<SealedIdentityPlaceholderPreviewResultV1> {
	try {
		const decoded = decodeTaskWorkflowPreviewResultExtensionV1({
			...candidate,
			plan: {
				...candidate.plan,
				planHash: canonicalPlanHashV1(toJsonValueV1(candidate.plan)),
			},
		});
		if (!decoded.ok) return decoded;
		if (
			!decoded.value.ok
			|| decoded.value.plan.mutationKind !== 'task.create'
			|| decoded.value.plan.capability !== 'tasks.create.identity-placeholders'
		) {
			return {
				ok: false,
				issues: [{
					path: '/plan/mutationKind',
					code: 'value',
					message: 'Identity-placeholder sealing produced the wrong preview result kind.',
				}],
			};
		}
		return {
			ok: true,
			value: {
				...decoded.value,
				plan: decoded.value.plan,
			},
		};
	} catch {
		return {
			ok: false,
			issues: [{
				path: '/plan/planHash',
				code: 'value',
				message: 'Identity-placeholder plan hash material is not canonical JSON.',
			}],
		};
	}
}

export function compareRebuiltIdentityPlaceholderPlanV1(
	candidate: UnsealedIdentityPlaceholderPreviewResultV1,
	expectedPlan: IdentityPlaceholderSealedPlanV1,
) {
	const decoded = sealIdentityPlaceholderPreviewResultV1(candidate);
	if (!decoded.ok || !decoded.value.ok) return { ok: false as const, decoded };
	return {
		ok: true as const,
		plan: decoded.value.plan,
		matches: canonicalJsonV1(toJsonValueV1(decoded.value.plan))
			=== canonicalJsonV1(toJsonValueV1(expectedPlan)),
	};
}

export function buildIdentityPlaceholderCreateEffectsV1(
	effects: readonly RuntimeTaskCreationSealedEffectV1[],
	finalSources: ReadonlyMap<string, { content: string | null; digest: string }>,
	keyMappings: OperonSettings['keyMappings'] = [],
): IdentityPlaceholderSealedCreateEffectV1[] {
	// A File Task's managed header may grow after the initial inline placement.
	// Keep the common case at one split per note. Only resolve identities on drift.
	const linesByPath = new Map<string, string[]>();
	const positions = new Map<string, Map<string, number>>();
	return effects.map(effect => {
		let locator = effect.locator;
		const { filePath } = locator;
		const source = finalSources.get(filePath);
		let renderedTaskDigest = effect.renderedTaskDigest;
		if (source?.content != null && locator.representation === 'inline') {
			let lines = linesByPath.get(filePath);
			if (!lines) {
				lines = source.content.split(/\r?\n/u);
				linesByPath.set(filePath, lines);
			}
			const line = lines[locator.lineNumber];
			if (line === undefined || sha256HexV1(line) !== renderedTaskDigest) {
				let index = positions.get(filePath);
				if (!index) {
					index = new Map();
					const reverse = buildReverseMapping(keyMappings);
					for (const [number, row] of iterateMarkdownLinesOutsideFences(source.content)) {
						if (!row.includes('{{') || (effects.length === 1 && !row.includes(effect.operonId))) continue;
						const id = parseTaskLine(row, number, filePath, keyMappings, reverse)?.operonId;
						if (id) index.set(id, index.has(id) ? -1 : number);
					}
					positions.set(filePath, index);
				}
				const lineNumber = index.get(effect.operonId);
				if (lineNumber === undefined || lineNumber < 0) throw new CreationAdapterError(
					'stale-source', 'The created task is missing or ambiguous in its final note.',
				);
				locator = { ...locator, lineNumber };
				renderedTaskDigest = sha256HexV1(lines[lineNumber]);
			}
		} else if (source?.content != null) {
			renderedTaskDigest = source.digest;
		}
		return {
			...effect,
			locator,
			templateIdentityAllocations: effect.templateIdentityAllocations?.map(
				allocation => ({ ...allocation }),
			) ?? [],
			plannedSourceDigest: source?.digest ?? effect.plannedSourceDigest,
			renderedTaskDigest,
		};
	});
}

const CONFIGURED_TEMPORAL_CREATION_FIELDS = new Set([
	'reminderDatetimes',
	'reminderRules',
	'repeat',
	'datetimeRepeatEnd',
]);

export interface RuntimeTaskCreationSourceV1 {
	filePath: string;
	content: string | null;
	seedContentWhenAbsent?: string;
}

export interface RuntimeTaskCreationExistingTaskV1 extends ExistingTaskCreationContext {
	duplicate: boolean;
	filePath: string;
	representation: 'inline' | 'file';
	lineNumber?: number;
}

export interface RuntimeTaskCreationParentTargetV1 {
	filePath: string;
	representation: 'inline' | 'file';
	lineNumber?: number;
}

export interface RuntimeConfiguredInlineTargetV1 {
	filePath: string;
	placement: InlineTaskCreationPlacement;
	defaultFields?: Readonly<Record<string, string>>;
	existingPeriodicNoteOnly?: 'daily' | 'weekly';
}

export interface RuntimeTaskCreationAdapterPortsV1 {
 /** Routed creation only; absent for every existing V1 executor. */
 prepareMaterial?: import('../../core/task-creation-domain').CanonicalCreationMaterializer;
 allowExactFilePath?: boolean;
 disableDefaultFileTemplate?: boolean;
	checkboxOwnership?: 'contiguous';
	fileTaskTitleCreation?: boolean;
	settings(): Readonly<OperonSettings>;
	listOperonIds(): ReadonlySet<string>;
	listDependencyGraphTasks(): readonly ExistingTaskCreationContext[];
	getExistingTask(operonId: string): RuntimeTaskCreationExistingTaskV1 | null;
	readSource(filePath: string): Promise<RuntimeTaskCreationSourceV1>;
	resolveConfiguredInlineTarget(
		parent: RuntimeTaskCreationParentTargetV1 | null,
		fields: readonly CreateFieldItemV1[],
	): Promise<RuntimeConfiguredInlineTargetV1>;
	resolveConfiguredFilePath(
		description: string,
		parent: RuntimeTaskCreationParentTargetV1 | null,
		finalFields?: Readonly<Record<string, string>>,
	): Promise<string>;
	readTemplate(templateId: string): Promise<DeterministicFileTaskTemplate | null>;
	creationFieldCatalog(): readonly FieldDescriptorV1[];
	resolveCoreTemplateVariables(
		content: string,
		context: { title: string; date: string; now: string },
	): string;
	generateOperonId(): string;
	listRepeatSeriesIds?(): ReadonlySet<string>;
	generateRepeatSeriesId?(usedIds: ReadonlySet<string>): string;
	repeatSeriesRevision?(): string;
	now(): string;
}

export interface RuntimeTaskCreationCompensationPortsV1<TStateTransaction> {
	rollbackState(transaction: TStateTransaction): Promise<boolean>;
	rollbackSource(): Promise<boolean>;
	reindexSource(): Promise<void>;
}

export async function compensateRuntimeTaskCreationFailureV1<TStateTransaction>(
	stateTransaction: TStateTransaction | null,
	ports: RuntimeTaskCreationCompensationPortsV1<TStateTransaction>,
): Promise<'failed' | 'outcome-unknown'> {
	if (stateTransaction !== null) {
		let stateRolledBack = false;
		try {
			stateRolledBack = await ports.rollbackState(stateTransaction);
		} catch {
			return 'outcome-unknown';
		}
		if (!stateRolledBack) return 'outcome-unknown';
	}
	try {
		if (!(await ports.rollbackSource())) return 'outcome-unknown';
		await ports.reindexSource();
		return 'failed';
	} catch {
		return 'outcome-unknown';
	}
}

export type RuntimeTaskCreationPreparationV1 =
	| {
		ok: true;
		plan: PreparedCanonicalTaskCreationPlan;
		createEffects: RuntimeTaskCreationSealedEffectV1[];
		parentResources: Array<{
			operonId: string;
			filePath: string;
			sourceRevision: string;
			sourceContent: string;
			format: 'inline' | 'yaml';
			lineNumber?: number;
		}>;
		dependencyResources: Array<{
			operonId: string;
			filePath: string;
			format: 'inline' | 'yaml';
			lineNumber?: number;
			additions: {
				blocking: string[];
				blockedBy: string[];
			};
			expectedModifiedAt: string;
		}>;
		sourceGroupGraph: {
			sourceOrder: string[];
			edges: Array<{
				fromFilePath: string;
				toFilePath: string;
				relation: 'parent' | 'related';
			}>;
			crossSourcePartialRisk: boolean;
		};
		recurrenceResources: Array<{
			itemRef: string;
			operonId: string;
			seriesId: string;
			filePath: string;
			sourceFormat: 'inline' | 'yaml';
			baseTitle: string | null;
			lastMaterializedTitle: string;
			naming: RepeatSeriesNamingConfig;
			baseTemporalTemplate: RepeatTemporalTemplate;
			revision: string;
		}>;
	}
	| {
		ok: false;
		code: 'invalid-request' | 'field-not-writable' | 'stale-source' | 'capability-unavailable';
		reason: string;
		details?: Record<string, string | number | boolean>;
	};

export async function prepareRuntimeTaskCreationV1(
	requestId: string,
	spec: CreateTaskSpecV1,
	ports: RuntimeTaskCreationAdapterPortsV1,
	sealedIds?: ReadonlyMap<string, string>,
	effectiveAt?: string,
	activeItemRefs?: ReadonlySet<string>,
	sealedSeriesIds?: ReadonlyMap<string, string>,
	sealedTemplateIdentityAllocations?: ReadonlyMap<string, readonly {
		occurrence: number;
		suffix?: string;
		operonId: string;
	}[]>,
): Promise<RuntimeTaskCreationPreparationV1> {
	const settings = ports.settings();
	const creationFieldCatalog = [...ports.creationFieldCatalog()];
	const sourceSnapshots = new Map<string, Promise<RuntimeTaskCreationSourceV1>>();
	const preparedSourceSnapshots = new Map<string, Promise<TaskCreationSourceSnapshot>>();
	const readSource = async (filePath: string): Promise<RuntimeTaskCreationSourceV1> => {
		let pending = sourceSnapshots.get(filePath);
		if (!pending) {
			pending = ports.readSource(filePath).then(source => Object.freeze({
				filePath: source.filePath,
				content: source.content,
				...(source.content === null && source.seedContentWhenAbsent !== undefined
					? { seedContentWhenAbsent: source.seedContentWhenAbsent }
					: {}),
			}));
			sourceSnapshots.set(filePath, pending);
		}
		return await pending;
	};
	const readSourceSnapshot = async (filePath: string): Promise<TaskCreationSourceSnapshot> => {
		let pending = preparedSourceSnapshots.get(filePath);
		if (!pending) {
			pending = readSource(filePath).then(source => {
				if (source.filePath !== filePath) {
					throw new CreationAdapterError(
						'stale-source',
						'The canonical source path changed while preparing task creation.',
					);
				}
				return {
					filePath,
					content: source.content,
					revision: sourceRevisionForTaskCreationV1(filePath, source.content),
					...(source.content === null && source.seedContentWhenAbsent !== undefined
						? { seedContentWhenAbsent: source.seedContentWhenAbsent }
						: {}),
				};
			});
			preparedSourceSnapshots.set(filePath, pending);
		}
		return await pending;
	};
	const preparationPorts: RuntimeTaskCreationAdapterPortsV1 = {
		...ports,
		readSource,
		creationFieldCatalog: () => creationFieldCatalog,
	};
	const itemsForPreparation = activeItemRefs
		? spec.items
			.filter(item => activeItemRefs.has(item.itemRef))
			.map(item => rewriteCommittedLocalReferences(item, activeItemRefs, sealedIds))
		: spec.items;
	const existingTasks = new Map<string, ExistingTaskCreationContext>();
	const existingParentIds = new Set<string>();
	for (const item of itemsForPreparation) {
		for (const reference of [
			item.parent,
			...(item.related ?? []),
			...(item.dependencies ?? []).map(dependency => dependency.target),
		]) {
			if (!reference || reference.kind !== 'existing') continue;
			const task = ports.getExistingTask(reference.operonId);
			if (!task || task.duplicate) {
				return {
					ok: false,
					code: 'invalid-request',
					reason: `Existing task reference is missing or ambiguous: ${reference.operonId}`,
				};
			}
			existingTasks.set(reference.operonId, task);
		}
		if (item.parent?.kind === 'existing') existingParentIds.add(item.parent.operonId);
	}
	const hierarchyResourceIds = new Set(existingParentIds);
	for (const parentId of [...existingParentIds]) {
		let currentId = parentId;
		const visited = new Set<string>();
		while (currentId && !visited.has(currentId)) {
			visited.add(currentId);
			const current = ports.getExistingTask(currentId);
			if (!current || current.duplicate) {
				return {
					ok: false,
					code: 'stale-source',
					reason: `Existing parent hierarchy became unavailable: ${currentId}`,
				};
			}
			existingTasks.set(currentId, current);
			hierarchyResourceIds.add(currentId);
			currentId = (current.fieldValues['parentTask'] ?? '').trim();
		}
	}

	const itemsByRef = new Map(itemsForPreparation.map(item => [item.itemRef, item]));
	const allocatedSeriesIds = new Map<string, string>();
	const adaptedByRef = new Map<string, CanonicalTaskCreationItem>();
	try {
		while (adaptedByRef.size < itemsForPreparation.length) {
			let progressed = false;
			for (const item of itemsForPreparation) {
				if (adaptedByRef.has(item.itemRef)) continue;
				const localParent = item.parent?.kind === 'created'
					? adaptedByRef.get(item.parent.itemRef)
					: undefined;
				if (item.parent?.kind === 'created' && !localParent) continue;
				adaptedByRef.set(
					item.itemRef,
					await adaptCreateItem(
						item,
						settings,
						preparationPorts,
						localParent,
						readSourceSnapshot,
					),
				);
				progressed = true;
			}
			if (!progressed) {
				throw new CreationAdapterError(
					'invalid-request',
					'Create parent references are missing or cyclic.',
				);
			}
		}
	} catch (error) {
		return {
			ok: false,
			code: error instanceof CreationAdapterError ? error.code : 'invalid-request',
			reason: error instanceof Error ? error.message : 'Task creation input could not be resolved.',
		};
	}
	let items = itemsForPreparation.map(item => {
		const adapted = adaptedByRef.get(item.itemRef);
		if (!adapted || !itemsByRef.has(item.itemRef)) {
			throw new CreationAdapterError('invalid-request', 'Create item adaptation became incomplete.');
		}
		return adapted;
	});

	const prepareCanonical = (
		canonicalItems: readonly CanonicalTaskCreationItem[],
		ids: ReadonlyMap<string, string> | undefined,
		templateIdentityAllocations = sealedTemplateIdentityAllocations,
	) => {
		const sealedIdQueue = ids
			? [
				...itemsForPreparation.map(item => ids.get(item.itemRef) ?? ''),
				...sealedTemplateIdentityGenerationQueueV1(
					canonicalItems,
					templateIdentityAllocations,
				),
			]
			: [];
		let generatedIndex = 0;
		return prepareCanonicalTaskCreation({ requestId, items: canonicalItems }, {
			...(ports.prepareMaterial ? { prepareMaterial: ports.prepareMaterial } : {}),
			settings,
			now: effectiveAt ?? ports.now(),
			existingOperonIds: ports.listOperonIds(),
			existingTasks,
			dependencyGraphTasks: itemsForPreparation.some(item => (item.dependencies?.length ?? 0) > 0)
				? ports.listDependencyGraphTasks()
				: undefined,
			generateOperonId: () => (
				ids
					? sealedIdQueue[generatedIndex++] ?? ''
					: ports.generateOperonId()
			),
			resolveCoreTemplateVariables: (content, context) => (
				ports.resolveCoreTemplateVariables(content, context)
			),
			allowedFieldKeys: creationFieldCatalog
				.filter(isGeneralUpdateFieldV1)
				.map(field => field.canonicalKey)
				.concat('status', 'priority'),
		});
	};
	let result = prepareCanonical(items, sealedIds);
	if (!result.ok) {
		const fieldBlocker = result.blockers.find(blocker => blocker.code === 'field-not-allowed');
		return {
			ok: false,
			code: fieldBlocker ? 'field-not-writable' : 'invalid-request',
			reason: result.blockers.map(blocker => blocker.message).join(' '),
			details: {
				blockerCount: result.blockers.length,
			},
		};
	}
	const recurrenceItemRefs = result.plan.tasks
		.filter(task => !!parseRepeatRule(task.fieldValues['repeat']))
		.map(task => task.itemKey);
	if (recurrenceItemRefs.length > 0) {
		if (
			!ports.listRepeatSeriesIds
			|| !ports.generateRepeatSeriesId
			|| !ports.repeatSeriesRevision
		) {
			return {
				ok: false,
				code: 'field-not-writable',
				reason: 'Recurrence creation storage is unavailable.',
			};
		}
		const usedSeriesIds = new Set(ports.listRepeatSeriesIds());
		for (const itemRef of recurrenceItemRefs) {
			const seriesId = sealedSeriesIds
				? sealedSeriesIds.get(itemRef) ?? ''
				: ports.generateRepeatSeriesId(usedSeriesIds);
			if (!seriesId || usedSeriesIds.has(seriesId)) {
				return {
					ok: false,
					code: sealedSeriesIds ? 'stale-source' : 'invalid-request',
					reason: `Repeat series identity is unavailable or already exists for ${itemRef}.`,
				};
			}
			usedSeriesIds.add(seriesId);
			allocatedSeriesIds.set(itemRef, seriesId);
		}
		items = items.map(item => {
			const seriesId = allocatedSeriesIds.get(item.itemKey);
			return seriesId
				? {
					...item,
					runtimeFields: {
						...item.runtimeFields,
						repeatSeriesId: seriesId,
					},
				}
				: item;
		});
		const sealedTaskIds = new Map(result.plan.tasks.map(task => [task.itemKey, task.operonId]));
		result = prepareCanonical(items, sealedTaskIds);
		if (!result.ok) {
			const fieldBlocker = result.blockers.find(blocker => blocker.code === 'field-not-allowed');
			return {
				ok: false,
				code: fieldBlocker ? 'field-not-writable' : 'invalid-request',
				reason: result.blockers.map(blocker => blocker.message).join(' '),
				details: { blockerCount: result.blockers.length },
			};
		}
	}
	// Configured File Task targets depend on fields that are only known after the
	// deterministic template merge and recurrence identity allocation.  Rebuild
	// their source snapshots from those final fields without changing the public
	// Runtime V1 request shape.
	const finalTasksByItemRef = new Map(result.plan.tasks.map(task => [task.itemKey, task]));
	const reroutedByItemRef = new Map<string, CanonicalTaskCreationItem>();
	let didFinalizeConfiguredFileTarget = false;
	try {
		while (reroutedByItemRef.size < items.length) {
			let progressed = false;
			for (const canonicalItem of items) {
				if (reroutedByItemRef.has(canonicalItem.itemKey)) continue;
				const inputItem = itemsByRef.get(canonicalItem.itemKey);
				const finalTask = finalTasksByItemRef.get(canonicalItem.itemKey);
				if (!inputItem || !finalTask) {
					throw new CreationAdapterError('stale-source', 'Configured File Task routing became incomplete.');
				}
				let source = canonicalItem.target.source;
				let parent: RuntimeTaskCreationParentTargetV1 | null = null;
				if (inputItem.parent?.kind === 'existing') {
					const existingParent = ports.getExistingTask(inputItem.parent.operonId);
					if (!existingParent || existingParent.duplicate) {
						throw new CreationAdapterError(
							'stale-source',
							`Existing parent became unavailable while routing: ${inputItem.parent.operonId}`,
						);
					}
					parent = existingParent;
				} else if (inputItem.parent?.kind === 'created') {
					const localParent = reroutedByItemRef.get(inputItem.parent.itemRef);
					if (!localParent) continue;
					// An inline child placed inside its new parent shares that exact
					// snapshot. Follow it through final folder selection, including descendants.
					if (source === adaptedByRef.get(inputItem.parent.itemRef)?.target.source) {
						source = localParent.target.source;
					}
					parent = {
						filePath: localParent.target.source.filePath,
						representation: localParent.target.representation,
					};
				}
				if (
					canonicalItem.target.representation === 'file'
					&& inputItem.target.mode === 'configured-default'
				) {
					let finalPath: string;
					try {
						finalPath = await ports.resolveConfiguredFilePath(canonicalItem.description, parent, finalTask.fieldValues);
					} catch (error) {
						throw new CreationAdapterError('invalid-request', error instanceof Error ? error.message : 'Invalid configured File Task path.');
					}
					source = await readSourceSnapshot(finalPath);
					didFinalizeConfiguredFileTarget = true;
				}
				reroutedByItemRef.set(canonicalItem.itemKey, source === canonicalItem.target.source
					? canonicalItem
					: { ...canonicalItem, target: { ...canonicalItem.target, source } });
				progressed = true;
			}
			if (!progressed) {
				throw new CreationAdapterError('invalid-request', 'Create parent references are missing or cyclic.');
			}
		}
	} catch (error) {
		return {
			ok: false,
			code: error instanceof CreationAdapterError ? error.code : 'stale-source',
			reason: error instanceof Error ? error.message : 'Configured File Task routing could not be resolved.',
		};
	}
	if (didFinalizeConfiguredFileTarget) {
		items = items.map(item => reroutedByItemRef.get(item.itemKey) ?? item);
		const stableTaskIds = new Map(result.plan.tasks.map(task => [task.itemKey, task.operonId]));
		const stableTemplateIdentityAllocations = new Map(result.plan.tasks.flatMap(task => (
			task.templateIdentityAllocations
				? [[task.itemKey, task.templateIdentityAllocations] as const]
				: []
		)));
		result = prepareCanonical(items, stableTaskIds, stableTemplateIdentityAllocations);
		if (!result.ok) {
			const fieldBlocker = result.blockers.find(blocker => blocker.code === 'field-not-allowed');
			return {
				ok: false,
				code: fieldBlocker ? 'field-not-writable' : 'invalid-request',
				reason: result.blockers.map(blocker => blocker.message).join(' '),
				details: { blockerCount: result.blockers.length },
			};
		}
	}
	const effectiveNow = effectiveAt ?? ports.now();
	for (const task of result.plan.tasks) {
		const reminderDatetimes = splitTemporalList(task.fieldValues['reminderDatetimes']);
		for (const reminderDatetime of reminderDatetimes) {
			const parsed = parseAbsoluteReminder(reminderDatetime);
			if (!parsed.ok || parsed.value.epochMs <= new Date(effectiveNow).getTime()) {
				return {
					ok: false,
					code: 'invalid-request',
					reason: 'Absolute reminder datetimes must be valid and in the future.',
				};
			}
		}
		for (const reminderRule of splitTemporalList(task.fieldValues['reminderRules'])) {
			const resolution = resolveReminderRule(reminderRule, task.fieldValues);
			if (resolution.status !== 'resolved') {
				return {
					ok: false,
					code: 'invalid-request',
					reason: resolution.status === 'missing-anchor'
						? `Reminder rule requires a populated ${resolution.anchor} anchor.`
						: 'Reminder rule or its date anchor is invalid.',
				};
			}
		}
	}
	let parentResources: Extract<RuntimeTaskCreationPreparationV1, { ok: true }>['parentResources'] = [];
	for (const operonId of [...hierarchyResourceIds].sort()) {
		const task = ports.getExistingTask(operonId);
		if (!task || task.duplicate) {
			return {
				ok: false,
				code: 'stale-source',
				reason: `Existing parent became unavailable while preparing task creation: ${operonId}`,
			};
		}
		const source = await readSource(task.filePath);
		const parentSourceContent = source.content ?? source.seedContentWhenAbsent ?? null;
		if (parentSourceContent === null) {
			return {
				ok: false,
				code: 'stale-source',
				reason: `Existing parent source is unavailable: ${operonId}`,
			};
		}
		parentResources.push({
			operonId,
			filePath: task.filePath,
			sourceRevision: sourceRevisionForTaskCreationV1(task.filePath, source.content),
			sourceContent: parentSourceContent,
			format: task.representation === 'file' ? 'yaml' : 'inline',
			...(task.lineNumber === undefined ? {} : { lineNumber: task.lineNumber }),
		});
	}
	let plan = result.plan;
 if (ports.fileTaskTitleCreation) {
  // Rendering uses the human title; the committed file identity is its final basename.
  plan = { ...plan, tasks: plan.tasks.map(task => task.representation === 'file'
   ? { ...task, description: fileTaskBasename(task.filePath) } : task) };
 }
	let dependencyResources: Extract<
		RuntimeTaskCreationPreparationV1,
		{ ok: true }
	>['dependencyResources'] = [];
	try {
		plan = applyPreparedParentTimestampPatches(
			plan,
			parentResources,
			effectiveAt ?? ports.now(),
			settings.keyMappings,
		);
		const dependencyProjection = await applyPreparedDependencyPatches(
			plan,
			itemsForPreparation,
			preparationPorts,
			effectiveAt ?? ports.now(),
			settings,
		);
		plan = dependencyProjection.plan;
		dependencyResources = dependencyProjection.resources;
		parentResources = projectPreparedParentResourceLocators(
			plan,
			parentResources,
			settings.keyMappings,
		);
	} catch (error) {
		return {
			ok: false,
			code: error instanceof CreationAdapterError ? error.code : 'stale-source',
			reason: error instanceof Error ? error.message : 'Parent timestamp projection failed.',
		};
	}
	let sourceGroupGraph: Extract<
		RuntimeTaskCreationPreparationV1,
		{ ok: true }
	>['sourceGroupGraph'];
	try {
		sourceGroupGraph = buildCreationSourceGroupGraph(
			plan,
			itemsForPreparation,
			parentResources,
			preparationPorts,
		);
	} catch (error) {
		return {
			ok: false,
			code: error instanceof CreationAdapterError ? error.code : 'invalid-request',
			reason: error instanceof Error
				? error.message
				: 'Creation source groups could not be ordered safely.',
			...(error instanceof CreationAdapterError && error.code === 'capability-unavailable'
				? {
					details: {
						feature: 'cross-source-parent-related-order',
						requiredScope: 'acyclic-source-graph',
					},
				}
				: {}),
		};
	}
	const recurrenceRevision = allocatedSeriesIds.size > 0
		? ports.repeatSeriesRevision?.()
		: undefined;
	if (allocatedSeriesIds.size > 0 && !recurrenceRevision) {
		return {
			ok: false,
			code: 'stale-source',
			reason: 'Repeat series revision became unavailable during preparation.',
		};
	}
	const recurrenceResources = plan.tasks.flatMap(task => {
		const seriesId = allocatedSeriesIds.get(task.itemKey);
		const fileBaseName = task.filePath.split('/').pop()?.replace(/\.md$/iu, '') ?? task.description;
		const materializedTitle = task.representation === 'file' ? fileBaseName : task.description.trim();
		return seriesId ? [{
			itemRef: task.itemKey,
			operonId: task.operonId,
			seriesId,
			filePath: task.filePath,
			sourceFormat: task.representation === 'file' ? 'yaml' as const : 'inline' as const,
			baseTitle: task.representation === 'file'
				? fileBaseName.replace(/ - \d{4}-\d{2}-\d{2}(?: \(\d+\))?$/u, '').trim() || fileBaseName
				: null,
			lastMaterializedTitle: materializedTitle,
			naming: detectRepeatSeriesNamingConfig(materializedTitle),
			baseTemporalTemplate: deriveTemporalTemplateFromTask(task),
			revision: recurrenceRevision!,
		}] : [];
	});
	plan = {
		...plan,
		sourceGroups: plan.sourceGroups.map(group => ({
			...group,
			groupId: boundRuntimeTransactionIdV1(group.groupId),
		})),
	};
	return {
		ok: true,
		plan,
		createEffects: createSealedEffects(plan),
		parentResources,
		dependencyResources,
		sourceGroupGraph,
		recurrenceResources,
	};
}

export function sealedTemplateIdentityGenerationQueueV1(
	items: readonly CanonicalTaskCreationItem[],
	allocationsByItem: ReadonlyMap<string, readonly {
		occurrence: number;
		suffix?: string;
		operonId: string;
	}[]> | undefined,
): string[] {
	if (!allocationsByItem) return [];
	const itemsByKey = new Map(items.map(item => [item.itemKey, item]));
	const orderedKeys = buildCanonicalParentFirstOrderV1(items, itemsByKey);
	return orderedKeys.flatMap(itemKey => {
		const seenSuffixes = new Set<string>();
		return [...(allocationsByItem.get(itemKey) ?? [])]
			.sort((left, right) => left.occurrence - right.occurrence)
			.flatMap(allocation => {
				if (allocation.suffix === undefined) return [allocation.operonId];
				if (seenSuffixes.has(allocation.suffix)) return [];
				seenSuffixes.add(allocation.suffix);
				return [allocation.operonId];
			});
	});
}

function buildCanonicalParentFirstOrderV1(
	items: readonly CanonicalTaskCreationItem[],
	itemsByKey: ReadonlyMap<string, CanonicalTaskCreationItem>,
): string[] {
	const visited = new Set<string>();
	const visiting = new Set<string>();
	const ordered: string[] = [];
	const visit = (itemKey: string): void => {
		if (visited.has(itemKey) || visiting.has(itemKey)) return;
		visiting.add(itemKey);
		const parent = itemsByKey.get(itemKey)?.parent;
		if (parent?.kind === 'local' && itemsByKey.has(parent.itemKey)) visit(parent.itemKey);
		visiting.delete(itemKey);
		visited.add(itemKey);
		ordered.push(itemKey);
	};
	for (const item of items) visit(item.itemKey);
	return ordered;
}

function createSealedEffects(
	plan: PreparedCanonicalTaskCreationPlan,
): RuntimeTaskCreationSealedEffectV1[] {
	const sourceGroups = new Map(plan.sourceGroups.map(group => [group.filePath, group]));
	const plannedSourceDigests = new Map(plan.sourceGroups.map(group => [
		group.filePath,
		sha256HexV1(group.resultingContent),
	]));
	return plan.tasks.map(task => {
		const sourceGroup = sourceGroups.get(task.filePath);
		const plannedSourceDigest = plannedSourceDigests.get(task.filePath);
		if (!sourceGroup || !plannedSourceDigest) {
			throw new Error(`Prepared source group is missing for ${task.itemKey}.`);
		}
		return createSealedEffect(task, sourceGroup, plannedSourceDigest);
	});
}

function buildCreationSourceGroupGraph(
	plan: PreparedCanonicalTaskCreationPlan,
	items: readonly CreateTaskItemV1[],
	parentResources: Extract<RuntimeTaskCreationPreparationV1, { ok: true }>['parentResources'],
	ports: RuntimeTaskCreationAdapterPortsV1,
): Extract<RuntimeTaskCreationPreparationV1, { ok: true }>['sourceGroupGraph'] {
	const sourcePaths = new Set([
		...plan.sourceGroups.map(group => group.filePath),
		...parentResources.map(resource => resource.filePath),
	]);
	const tasksByRef = new Map(plan.tasks.map(task => [task.itemKey, task]));
	const parentSourceById = new Map(
		parentResources.map(resource => [resource.operonId, resource.filePath]),
	);
	const edges: Extract<
		RuntimeTaskCreationPreparationV1,
		{ ok: true }
	>['sourceGroupGraph']['edges'] = [];
	const edgeKeys = new Set<string>();
	const addEdge = (
		fromFilePath: string | undefined,
		toFilePath: string | undefined,
		relation: 'parent' | 'related',
	) => {
		if (!fromFilePath || !toFilePath || fromFilePath === toFilePath) return;
		sourcePaths.add(fromFilePath);
		sourcePaths.add(toFilePath);
		const key = `${fromFilePath}\0${toFilePath}\0${relation}`;
		if (edgeKeys.has(key)) return;
		edgeKeys.add(key);
		edges.push({ fromFilePath, toFilePath, relation });
	};
	const resolveReferenceSource = (
		reference: NonNullable<CreateTaskItemV1['parent']>,
	): string | undefined => (
		reference.kind === 'created'
			? tasksByRef.get(reference.itemRef)?.filePath
			: parentSourceById.get(reference.operonId)
				?? ports.getExistingTask(reference.operonId)?.filePath
	);
	for (const item of items) {
		const ownerPath = tasksByRef.get(item.itemRef)?.filePath;
		if (item.parent) {
			addEdge(resolveReferenceSource(item.parent), ownerPath, 'parent');
		}
		for (const related of item.related ?? []) {
			if (related.kind === 'created') {
				addEdge(resolveReferenceSource(related), ownerPath, 'related');
			}
		}
	}
	for (const parent of parentResources) {
		const ancestorId = (ports.getExistingTask(parent.operonId)?.fieldValues['parentTask'] ?? '').trim();
		if (ancestorId) {
			addEdge(parentSourceById.get(ancestorId), parent.filePath, 'parent');
		}
	}
	edges.sort((left, right) => (
		left.fromFilePath.localeCompare(right.fromFilePath)
			|| left.toFilePath.localeCompare(right.toFilePath)
			|| left.relation.localeCompare(right.relation)
	));

	const adjacency = new Map<string, Set<string>>(
		[...sourcePaths].map(filePath => [filePath, new Set<string>()]),
	);
	const indegree = new Map([...sourcePaths].map(filePath => [filePath, 0]));
	for (const edge of edges) {
		const targets = adjacency.get(edge.fromFilePath);
		if (!targets || targets.has(edge.toFilePath)) continue;
		targets.add(edge.toFilePath);
		indegree.set(edge.toFilePath, (indegree.get(edge.toFilePath) ?? 0) + 1);
	}
	const ready = [...sourcePaths]
		.filter(filePath => indegree.get(filePath) === 0)
		.sort((left, right) => left.localeCompare(right));
	const sourceOrder: string[] = [];
	while (ready.length > 0) {
		const filePath = ready.shift()!;
		sourceOrder.push(filePath);
		for (const target of [...(adjacency.get(filePath) ?? [])].sort()) {
			const nextIndegree = (indegree.get(target) ?? 0) - 1;
			indegree.set(target, nextIndegree);
			if (nextIndegree === 0) {
				ready.push(target);
				ready.sort((left, right) => left.localeCompare(right));
			}
		}
	}
	if (sourceOrder.length !== sourcePaths.size) {
		throw new CreationAdapterError(
			'capability-unavailable',
			'Cross-source parent or created-related graph contains a source-order cycle.',
		);
	}
	return {
		sourceOrder,
		edges,
		crossSourcePartialRisk: sourcePaths.size > 1,
	};
}

function applyPreparedParentTimestampPatches(
	plan: PreparedCanonicalTaskCreationPlan,
	parents: Extract<RuntimeTaskCreationPreparationV1, { ok: true }>['parentResources'],
	modifiedAt: string,
	keyMappings: Readonly<OperonSettings['keyMappings']>,
): PreparedCanonicalTaskCreationPlan {
	const sourceGroups = plan.sourceGroups.map(group => {
		let content = group.resultingContent;
		for (const parent of parents.filter(resource => resource.filePath === group.filePath)) {
			if (parent.format === 'yaml') {
				const patch = tryPatchAggregateYamlFrontmatter(
					content,
					parent.operonId,
					{ datetimeModified: modifiedAt },
					[...keyMappings],
				);
				if (!patch.ok) {
					throw new Error(`Existing File Task parent could not be projected: ${parent.operonId}`);
				}
				content = patch.content;
				continue;
			}
			const lines = content.split('\n');
			let lineNumber = parent.lineNumber ?? -1;
			let parsed = lineNumber >= 0
				? parseTaskLine(lines[lineNumber] ?? '', lineNumber, group.filePath, [...keyMappings])
				: null;
			if (parsed?.operonId !== parent.operonId) {
				lineNumber = lines.findIndex((line, index) => (
					parseTaskLine(line, index, group.filePath, [...keyMappings])?.operonId === parent.operonId
				));
				parsed = lineNumber >= 0
					? parseTaskLine(lines[lineNumber], lineNumber, group.filePath, [...keyMappings])
					: null;
			}
			if (!parsed || parsed.operonId !== parent.operonId) {
				throw new Error(`Existing inline parent could not be projected: ${parent.operonId}`);
			}
			const existing = parsed.fields.find(field => field.key === 'datetimeModified');
			if (existing) {
				existing.value = modifiedAt;
				existing.rawValue = modifiedAt;
			} else {
				parsed.fields.push({
					sourceKey: 'datetimeModified',
					key: 'datetimeModified',
					value: modifiedAt,
					rawValue: modifiedAt,
					type: 'datetime',
					isCanonical: true,
					containerRange: { from: 0, to: 0 },
					valueRange: { from: 0, to: 0 },
				});
			}
			lines[lineNumber] = serializeTask(parsed, [...keyMappings]);
			content = lines.join('\n');
		}
		return content === group.resultingContent ? group : { ...group, resultingContent: content };
	});
	return { ...plan, sourceGroups };
}

function projectPreparedParentResourceLocators(
	plan: PreparedCanonicalTaskCreationPlan,
	parents: Extract<RuntimeTaskCreationPreparationV1, { ok: true }>['parentResources'],
	keyMappings: Readonly<OperonSettings['keyMappings']>,
): Extract<RuntimeTaskCreationPreparationV1, { ok: true }>['parentResources'] {
	return parents.map(parent => {
		if (parent.format === 'yaml') return parent;
		const sourceGroup = plan.sourceGroups.find(group => group.filePath === parent.filePath);
		if (!sourceGroup) return parent;
		const lines = sourceGroup.resultingContent.split(/\r?\n/u);
		const lineNumber = lines.findIndex((line, index) => (
			parseTaskLine(line, index, parent.filePath, [...keyMappings])?.operonId
				=== parent.operonId
		));
		if (lineNumber < 0) {
			throw new Error(`Existing inline parent could not be projected: ${parent.operonId}`);
		}
		return { ...parent, lineNumber };
	});
}

async function applyPreparedDependencyPatches(
	plan: PreparedCanonicalTaskCreationPlan,
	items: readonly CreateTaskItemV1[],
	ports: RuntimeTaskCreationAdapterPortsV1,
	modifiedAt: string,
	settings: Readonly<OperonSettings>,
): Promise<{
	plan: PreparedCanonicalTaskCreationPlan;
	resources: Extract<RuntimeTaskCreationPreparationV1, { ok: true }>['dependencyResources'];
}> {
	const createdIds = new Map(plan.tasks.map(task => [task.itemKey, task.operonId]));
	const patchesByTarget = new Map<string, { blocking: string[]; blockedBy: string[] }>();
	for (const item of items) {
		const ownerId = createdIds.get(item.itemRef);
		if (!ownerId) continue;
		for (const dependency of item.dependencies ?? []) {
			if (dependency.target.kind !== 'existing') continue;
			const targetId = dependency.target.operonId;
			const patch = patchesByTarget.get(targetId) ?? { blocking: [], blockedBy: [] };
			const field = dependency.relation === 'blocks' ? 'blockedBy' : 'blocking';
			if (!patch[field].includes(ownerId)) patch[field].push(ownerId);
			patchesByTarget.set(targetId, patch);
		}
	}
	if (patchesByTarget.size === 0) return { plan, resources: [] };

	const sourceGroups = new Map(plan.sourceGroups.map(group => [group.filePath, group]));
	const sourceCache = new Map<string, RuntimeTaskCreationSourceV1>();
	const resources: Extract<
		RuntimeTaskCreationPreparationV1,
		{ ok: true }
	>['dependencyResources'] = [];
	for (const [operonId, patch] of [...patchesByTarget.entries()].sort()) {
		const task = ports.getExistingTask(operonId);
		if (!task || task.duplicate) {
			throw new Error(`Dependency target became unavailable or ambiguous: ${operonId}`);
		}
		let source = sourceCache.get(task.filePath);
		if (!source) {
			source = await ports.readSource(task.filePath);
			if (source.filePath !== task.filePath || source.content === null) {
				throw new Error(`Dependency target source became unavailable: ${operonId}`);
			}
			sourceCache.set(task.filePath, source);
		}
		const existingGroup = sourceGroups.get(task.filePath);
		const sourceContent = source.content;
		if (sourceContent === null) {
			throw new Error(`Dependency target source became unavailable: ${operonId}`);
		}
		const startingContent = existingGroup?.resultingContent ?? sourceContent;
		const resultingContent = patchExistingDependencyTaskSource(
			startingContent,
			task,
			patch,
			modifiedAt,
			settings,
		);
		resources.push({
			operonId,
			filePath: task.filePath,
			format: task.representation === 'file' ? 'yaml' : 'inline',
			...(task.lineNumber === undefined ? {} : { lineNumber: task.lineNumber }),
			additions: {
				blocking: [...patch.blocking],
				blockedBy: [...patch.blockedBy],
			},
			expectedModifiedAt: modifiedAt,
		});
		sourceGroups.set(task.filePath, existingGroup
			? { ...existingGroup, resultingContent }
			: {
				groupId: `task-source:${task.filePath}`,
				filePath: task.filePath,
				expectedRevision: sourceRevisionForTaskCreationV1(task.filePath, source.content),
				expectedState: 'present',
				expectedContent: source.content,
				operation: 'update',
				resultingContent,
				taskItemKeys: [],
			});
	}
	return {
		plan: {
			...plan,
			sourceGroups: [...sourceGroups.values()].sort((left, right) => left.filePath.localeCompare(right.filePath)),
		},
		resources,
	};
}

function patchExistingDependencyTaskSource(
	content: string,
	task: RuntimeTaskCreationExistingTaskV1,
	additions: Readonly<{ blocking: readonly string[]; blockedBy: readonly string[] }>,
	modifiedAt: string,
	settings: Readonly<OperonSettings>,
): string {
	if (task.representation === 'file') {
		const document = parseFrontmatterDocument(content, [...settings.keyMappings]);
		if (!document.hasFrontmatter || document.managedFieldValues['operonId'] !== task.operonId) {
			throw new Error(`Dependency File Task could not be verified: ${task.operonId}`);
		}
		const nextFieldValues = { ...document.managedFieldValues };
		const fieldPresence = new Set(document.managedFieldPresence);
		for (const field of ['blocking', 'blockedBy'] as const) {
			if (additions[field].length === 0) continue;
			fieldPresence.add(field);
			nextFieldValues[field] = serializeDependencyIdList([
				...parseDependencyIdList(nextFieldValues[field]),
				...additions[field],
			]);
		}
		fieldPresence.add('datetimeModified');
		nextFieldValues['datetimeModified'] = modifiedAt;
		const defaults = resolveFileTaskDefaults({
			sourceFieldValues: nextFieldValues,
			templateFieldValues: {},
			existingOperonId: task.operonId,
			seedCreatedAt: nextFieldValues['datetimeCreated'] || modifiedAt,
			defaultPipelineName: settings.defaultPipelineName,
			defaultPriority: settings.defaultPriority,
			pipelines: settings.pipelines,
			now: modifiedAt,
			generateOperonId: () => task.operonId,
		});
		return buildMergedFileTaskDraft({
			source: {
				description: '',
				fieldValues: nextFieldValues,
				fieldPresence,
				explicitEmptyFieldKeys: new Set(
					[...document.managedFieldPresence].filter(
						key => (document.managedFieldValues[key] ?? '') === '',
					),
				),
				tags: [...document.tags],
				tagsPresent: document.tagsPresent,
				frontmatterDocument: document,
			},
			defaults,
			keyMappings: [...settings.keyMappings],
			bodyStrategy: 'preserve-source',
			preserveSourceKeyChoices: true,
		}).content;
	}

	const lines = content.split('\n');
	let lineNumber = task.lineNumber ?? -1;
	let parsed = lineNumber >= 0
		? parseTaskLine(lines[lineNumber] ?? '', lineNumber, task.filePath, [...settings.keyMappings])
		: null;
	if (parsed?.operonId !== task.operonId) {
		lineNumber = lines.findIndex((line, index) => (
			parseTaskLine(line, index, task.filePath, [...settings.keyMappings])?.operonId === task.operonId
		));
		parsed = lineNumber >= 0
			? parseTaskLine(lines[lineNumber], lineNumber, task.filePath, [...settings.keyMappings])
			: null;
	}
	if (!parsed || parsed.operonId !== task.operonId) {
		throw new Error(`Dependency inline task could not be verified: ${task.operonId}`);
	}
	for (const field of ['blocking', 'blockedBy', 'datetimeModified'] as const) {
		if (field !== 'datetimeModified' && additions[field].length === 0) continue;
		const currentValue = parsed.fields.find(candidate => candidate.key === field)?.value ?? '';
		const value = field === 'datetimeModified'
			? modifiedAt
			: serializeDependencyIdList([
				...parseDependencyIdList(currentValue),
				...additions[field],
			]);
		const existing = parsed.fields.find(candidate => candidate.key === field);
		if (existing) {
			existing.value = value;
			existing.rawValue = value;
		} else if (value) {
			parsed.fields.push({
				sourceKey: field,
				key: field,
				value,
				rawValue: value,
				type: field === 'datetimeModified' ? 'datetime' : 'list',
				isCanonical: true,
				containerRange: { from: 0, to: 0 },
				valueRange: { from: 0, to: 0 },
			});
		}
	}
	lines[lineNumber] = serializeTask(parsed, [...settings.keyMappings]);
	return lines.join('\n');
}

function rewriteCommittedLocalReferences(
	item: CreateTaskItemV1,
	activeItemRefs: ReadonlySet<string>,
	sealedIds?: ReadonlyMap<string, string>,
): CreateTaskItemV1 {
	const rewrite = (reference: NonNullable<CreateTaskItemV1['parent']>) => {
		if (reference.kind !== 'created' || activeItemRefs.has(reference.itemRef)) return reference;
		const operonId = sealedIds?.get(reference.itemRef);
		if (!operonId) throw new CreationAdapterError('stale-source', 'A committed local reference lost its sealed id.');
		return { kind: 'existing' as const, operonId };
	};
	return {
		...item,
		...(item.parent ? { parent: rewrite(item.parent) } : {}),
		...(item.related ? { related: item.related.map(rewrite) } : {}),
		...(item.dependencies
			? {
				dependencies: item.dependencies.map(dependency => ({
					...dependency,
					target: rewrite(dependency.target),
				})),
			}
			: {}),
	};
}

export function sourceRevisionForTaskCreationV1(
	filePath: string,
	content: string | null,
): string {
	return content === null
		? sha256HexV1(`${ABSENT_SOURCE_PREFIX}${filePath.normalize('NFC')}`)
		: sha256HexV1(content);
}

function createSealedEffect(
	task: PreparedCanonicalTaskCreationPlan['tasks'][number],
	sourceGroup: PreparedCanonicalTaskCreationPlan['sourceGroups'][number],
	plannedSourceDigest: string,
): RuntimeTaskCreationSealedEffectV1 {
	const locator = task.representation === 'inline'
		? {
			representation: 'inline' as const,
			filePath: task.filePath,
			lineNumber: task.lineNumber ?? 0,
		}
		: {
			representation: 'file' as const,
			filePath: task.filePath,
		};
	const renderedTask = task.representation === 'inline'
		? task.renderedTaskLine ?? ''
		: task.renderedFileContent ?? '';
	return {
		itemRef: task.itemKey,
		operonId: task.operonId,
		...(task.fieldValues['repeatSeriesId']
			? { repeatSeriesId: task.fieldValues['repeatSeriesId'] }
			: {}),
		locator,
		renderedTaskDigest: sha256HexV1(renderedTask),
		plannedSourceDigest,
		...(sourceGroup.expectedState === 'absent'
			? { expectedAbsence: true as const }
			: { targetBeforeDigest: sourceGroup.expectedRevision }),
		...(task.template
			? {
				templateId: task.template.templateId,
				templateDigest: task.template.revision,
			}
			: {}),
		...(task.templateIdentityAllocations === undefined
			? {}
			: { templateIdentityAllocations: task.templateIdentityAllocations.map(allocation => ({ ...allocation })) }),
		...(task.parentOperonId ? { resolvedParentOperonId: task.parentOperonId } : {}),
		resolvedRelatedOperonIds: [...task.relatedOperonIds],
		...(task.resolvedDependencies.length > 0
			? {
				resolvedDependencies: task.resolvedDependencies.map(dependency => ({ ...dependency })),
			}
			: {}),
		...(task.bodyMarkdown === undefined
			? {}
			: {
				bodyMarkdownSummary: {
					utf8Bytes: new TextEncoder().encode(task.bodyMarkdown).byteLength,
					sha256: sha256HexV1(task.bodyMarkdown),
				},
			}),
	};
}

async function adaptCreateItem(
	item: CreateTaskItemV1,
	settings: Readonly<OperonSettings>,
	ports: RuntimeTaskCreationAdapterPortsV1,
	localParent: CanonicalTaskCreationItem | undefined,
	readSourceSnapshot: (filePath: string) => Promise<TaskCreationSourceSnapshot>,
): Promise<CanonicalTaskCreationItem> {
	const representation = item.target.representation
		?? (settings.taskCreatorDefaultToFileTask ? 'file' : 'inline');
	if (item.bodyMarkdown !== undefined && item.target.representation !== 'file') {
		throw new CreationAdapterError(
			'invalid-request',
			'bodyMarkdown requires an explicitly selected File Task representation.',
		);
	}
	const existingParent = item.parent?.kind === 'existing'
		? ports.getExistingTask(item.parent.operonId)
		: null;
	const localParentTarget: RuntimeTaskCreationParentTargetV1 | null = localParent
		? {
			filePath: localParent.target.source.filePath,
			representation: localParent.target.representation,
		}
		: null;
	const resolvedParent = existingParent ?? localParentTarget;
	const useConfiguredInline = item.target.mode === 'configured-default' && representation === 'inline';
	const localPlacement = useConfiguredInline && localParent ? resolveLocalParentInlineTarget(localParent, settings) : null;
	const configuredInline = useConfiguredInline
		? localPlacement ?? await ports.resolveConfiguredInlineTarget(resolvedParent, item.fields)
		: null;
	const exactInlineLine = item.target.mode === 'exact-path'
		&& item.target.representation === 'inline'
		? item.target.lineNumber
		: undefined;
	const fieldCatalog = ports.creationFieldCatalog();
	const configuredFields = splitConfiguredCreationFields(
		configuredInline?.defaultFields,
		fieldCatalog,
	);
	const adaptedFields = adaptFields(item.fields, fieldCatalog);
	const fields = {
		...configuredFields.fields,
		...adaptedFields.fields,
	};
	const runtimeFields = {
		...configuredFields.runtimeFields,
		...adaptedFields.runtimeFields,
	};
	if (ports.fileTaskTitleCreation) {
		if (representation !== 'file' || !hasFileTaskDisplayTitleMapping(settings.keyMappings)) {
			throw new CreationAdapterError('field-not-writable', 'File Task title creation requires an unambiguous system title mapping.');
		}
		runtimeFields['fileTaskDisplayTitle'] = item.description;
	}
	if (item.statusId) fields['status'] = resolveStatusValue(item.statusId, settings);
	if (item.priorityId) fields['priority'] = resolvePriorityValue(item.priorityId, settings);
	const templateId = representation === 'file'
		? ('templateId' in item.target ? item.target.templateId : undefined) ?? (
			item.target.mode === 'configured-default' && !ports.disableDefaultFileTemplate
				? settings.taskCreatorDefaultFileTemplateId ?? undefined
				: undefined
		)
		: undefined;
	let template: DeterministicFileTaskTemplate | undefined;
	if (templateId) {
		const resolved = await ports.readTemplate(templateId);
		if (!resolved) {
			throw new CreationAdapterError('invalid-request', `File task template is unavailable: ${templateId}`);
		}
		template = resolved;
	}
	const filePath = item.target.mode === 'exact-path'
		? item.target.filePath
		: representation === 'inline'
			? configuredInline?.filePath ?? ''
			: `__operon_runtime_preview__/${item.itemRef}.md`;
	if (representation === 'file' && item.target.mode === 'exact-path' && !ports.fileTaskTitleCreation && !ports.allowExactFilePath) {
		const canonicalDescriptionPath = await ports.resolveConfiguredFilePath(item.description, resolvedParent, fields);
		if (fileTaskBasename(canonicalDescriptionPath) !== fileTaskBasename(filePath)) {
			throw new CreationAdapterError(
				'invalid-request',
				'An exact File Task target filename must match the canonical task description filename.',
			);
		}
	}
	// A configured file location can depend on deterministic template fields and
	// recurrence values that are not available yet. Do not reject an occupied
	// provisional fallback before final routing; the caller snapshots the final
	// path and revalidates it after those fields are resolved.
	const deferConfiguredFileSource = representation === 'file' && item.target.mode === 'configured-default';
	const snapshot = deferConfiguredFileSource
		// Each configured-default item gets its own zero-write preview source. Two
		// equal descriptions can then derive different template/pipeline targets
		// without a provisional cross-item collision; final paths are re-snapshotted
		// and collision-checked below with stable IDs.
		? {
			filePath,
			content: null,
			revision: sourceRevisionForTaskCreationV1(filePath, null),
		}
		: localPlacement && localParent
			? localParent.target.source
			: await readSourceSnapshot(filePath);
	if (snapshot.content === null && configuredInline?.existingPeriodicNoteOnly) {
		throw new CreationAdapterError(
			'invalid-request',
			item.parent
				? `Create ${filePath} first to keep the specified parent.`
				: `Create ${filePath} first, or preview --periodic-note ${configuredInline.existingPeriodicNoteOnly} and verify the note and automatic parent.`,
		);
	}
	if (exactInlineLine !== undefined && (snapshot.content === null || !isBlankMarkdownBodyLine(snapshot.content, exactInlineLine))) {
		throw new CreationAdapterError('stale-source', 'The exact inline line is not a current blank-body placement candidate.');
	}
	let placement = configuredInline?.placement ?? (exactInlineLine === undefined ? { kind: 'append' as const } : { kind: 'before-line' as const, lineNumber: exactInlineLine });
	let inlineIndent: string | undefined;
	if (ports.checkboxOwnership === 'contiguous' && configuredInline && settings.inlineTaskParentInlineTargetMode === 'below-parent' && resolvedParent?.representation === 'inline') {
		if (existingParent && snapshot.content !== null) {
			const resolved = resolveInlineParentCheckboxPlacement({ content: snapshot.content, filePath, operonId: existingParent.operonId, keyMappings: settings.keyMappings });
			if (!resolved) throw new CreationAdapterError('stale-source', 'The configured inline parent is unavailable or ambiguous.');
			placement = { kind: 'after-line', lineNumber: resolved.insertionLineNumber - 1 };
			inlineIndent = indentNewInlineSubtask(snapshot.content.split('\n')[resolved.parentLineNumber], '').match(/^[ \t]*/u)?.[0] ?? '';
		} else if (localParent?.target.representation === 'inline') {
			inlineIndent = (localParent.target.inlineIndent ?? '') + '    ';
		}
	}
	return {
		itemKey: item.itemRef,
		description: item.description,
		target: representation === 'inline'
			? {
				representation: 'inline',
					source: snapshot,
					placement,
					...(inlineIndent === undefined ? {} : { inlineIndent }),
				allowCreateFile: item.target.mode === 'configured-default',
			}
			: {
				representation: 'file',
				source: snapshot,
				...(template ? { template } : {}),
				...((item.target as { identityPlaceholderPolicy?: unknown }).identityPlaceholderPolicy === 'resolve-operon-id-v1'
					? { identityPlaceholderPolicy: 'resolve-operon-id-v1' as const }
					: {}),
			},
		fields,
		...(Object.keys(runtimeFields).length > 0
			? {
				runtimeFields,
			}
			: {}),
		...(item.tags === undefined ? {} : { tags: [...item.tags] }),
		...(item.parent ? { parent: adaptReference(item.parent) } : {}),
		...(item.related ? { related: item.related.map(adaptReference) } : {}),
		...(item.dependencies
			? {
				dependencies: item.dependencies.map(dependency => ({
					relation: dependency.relation,
					target: adaptReference(dependency.target),
				})),
			}
			: {}),
		...(item.bodyMarkdown === undefined ? {} : { bodyMarkdown: item.bodyMarkdown }),
	};
}

function resolveLocalParentInlineTarget(
	parent: CanonicalTaskCreationItem,
	settings: Readonly<OperonSettings>,
): RuntimeConfiguredInlineTargetV1 | null {
	if (
		parent.target.representation === 'inline'
		&& settings.inlineTaskParentInlineTargetMode === 'below-parent'
	) {
		return {
			filePath: parent.target.source.filePath,
			placement: { kind: 'after-item', itemKey: parent.itemKey },
		};
	}
	if (
		parent.target.representation === 'file'
		&& settings.inlineTaskParentFileTargetMode === 'inside-parent-file'
	) {
		return {
			filePath: parent.target.source.filePath,
			placement: {
				kind: 'under-heading',
				headingKeyword: normalizeInlineTaskParentFileHeadingKeyword(
					settings.inlineTaskParentFileHeadingKeyword,
				),
			},
		};
	}
	return null;
}

function fileTaskBasename(filePath: string): string {
	const name = filePath.slice(filePath.lastIndexOf('/') + 1);
	return name.toLowerCase().endsWith('.md') ? name.slice(0, -3).normalize('NFC') : name.normalize('NFC');
}

function adaptReference(reference: CreateTaskItemV1['parent']) {
	if (!reference) throw new CreationAdapterError('invalid-request', 'Task reference is missing.');
	return reference.kind === 'existing'
		? { kind: 'existing' as const, operonId: reference.operonId }
		: { kind: 'local' as const, itemKey: reference.itemRef };
}

function adaptFields(
	items: CreateFieldItemV1[],
	catalog: readonly FieldDescriptorV1[],
): { fields: Record<string, string>; runtimeFields: Record<string, string> } {
	const fields: Record<string, string> = {};
	const runtimeFields: Record<string, string> = {};
	if (items.length === 0) return { fields, runtimeFields };
	const descriptors = new Map(catalog.map(descriptor => [descriptor.canonicalKey, descriptor]));
	for (const item of items) {
		switch (item.kind) {
			case 'text':
				assertBuiltInCreateFieldAvailability(item.field, 'text', catalog);
				fields[item.field] = item.value;
				break;
			case 'date':
				fields[item.field] = item.value;
				break;
			case 'datetime':
				fields[item.field] = canonicalizeLocalDatetime(item.value);
				break;
			case 'number':
				fields[item.field] = String(item.value);
				break;
			case 'list':
				assertBuiltInCreateFieldAvailability(item.field, 'list', catalog);
				fields[item.field] = item.field === 'taskGallery'
					? serializeTaskMediaReferenceList(item.value)
					: item.value.join('; ');
				break;
			case 'custom':
				{
					const descriptor = descriptors.get(item.field);
					if (
						!descriptor
						|| descriptor.source !== 'custom'
						|| !isGeneralUpdateFieldV1(descriptor)
						|| descriptor.valueType !== item.valueType
					) {
						throw new CreationAdapterError(
							'field-not-writable',
							`Custom field is unavailable or has a different live type: ${item.field}`,
						);
					}
				}
				fields[item.field] = item.valueType === 'datetime'
					? canonicalizeLocalDatetime(String(item.value))
					: Array.isArray(item.value)
						? item.value.join('; ')
						: String(item.value);
				break;
			case 'reminder-datetimes': {
				const canonical = canonicalizeAbsoluteReminderList(item.values);
				if (canonical.items.some(result => !result.ok)) {
					throw new CreationAdapterError('invalid-request', 'Absolute reminder datetime is invalid.');
				}
				const values = canonical.items.flatMap(result => (
					result.ok ? [result.value.localDatetime] : []
				));
				if (new Set(values).size !== values.length) {
					throw new CreationAdapterError(
						'invalid-request',
						'Absolute reminder datetimes cannot contain canonical duplicates.',
					);
				}
				runtimeFields['reminderDatetimes'] = values.join('; ');
				break;
			}
			case 'reminder-rules': {
				const canonical = canonicalizeReminderRuleList(item.values);
				if (canonical.items.some(result => !result.ok)) {
					throw new CreationAdapterError('invalid-request', 'Reminder rule is invalid.');
				}
				const values = canonical.items.flatMap(result => (
					result.ok ? [result.value.canonical] : []
				));
				if (new Set(values).size !== values.length) {
					throw new CreationAdapterError(
						'invalid-request',
						'Reminder rules cannot contain canonical duplicates.',
					);
				}
				runtimeFields['reminderRules'] = values.join('; ');
				break;
			}
			case 'recurrence': {
				const rule = parseRepeatRule(item.rule);
				if (!rule) {
					throw new CreationAdapterError('invalid-request', 'Recurrence rule is invalid.');
				}
				runtimeFields['repeat'] = serializeRepeatRule(rule);
				if (item.endDatetime) {
					const end = parseAbsoluteReminder(item.endDatetime);
					if (!end.ok) {
						throw new CreationAdapterError('invalid-request', 'Recurrence end datetime is invalid.');
					}
					runtimeFields['datetimeRepeatEnd'] = end.value.localDatetime;
				}
				break;
			}
		}
	}
	return { fields, runtimeFields };
}

function assertBuiltInCreateFieldAvailability(
	field: string,
	valueType: FieldDescriptorV1['valueType'],
	catalog: readonly FieldDescriptorV1[],
): void {
	if (!['taskType', 'taskImage', 'taskGallery'].includes(field)) return;
	const descriptor = catalog.find(candidate => candidate.canonicalKey === field);
	if (
		!descriptor
		|| descriptor.source !== 'built-in'
		|| !isGeneralUpdateFieldV1(descriptor)
		|| descriptor.valueType !== valueType
		|| descriptor.mutationClass !== 'general-update'
		|| descriptor.mutationOwner !== 'tasks.update'
	) {
		throw new CreationAdapterError(
			'field-not-writable',
			`Built-in field is unavailable or has a different live type: ${field}`,
		);
	}
}

function splitConfiguredCreationFields(
	defaultFields: Readonly<Record<string, string>> | undefined,
	catalog: readonly FieldDescriptorV1[],
): { fields: Record<string, string>; runtimeFields: Record<string, string> } {
	const fields: Record<string, string> = {};
	const runtimeFields: Record<string, string> = {};
	const datetimeFields = new Set(catalog
		.filter(descriptor => descriptor.valueType === 'datetime')
		.map(descriptor => descriptor.canonicalKey));
	for (const [field, value] of Object.entries(defaultFields ?? {})) {
		if (CONFIGURED_TEMPORAL_CREATION_FIELDS.has(field)) {
			runtimeFields[field] = field === 'datetimeRepeatEnd'
				? canonicalizeLocalDatetime(value)
				: value;
		} else {
			fields[field] = datetimeFields.has(field)
				? canonicalizeLocalDatetime(value)
				: value;
		}
	}
	return { fields, runtimeFields };
}

function splitTemporalList(value: string | undefined): string[] {
	return (value ?? '').split(';').map(item => item.trim()).filter(Boolean);
}

export function resolveStatusValue(statusId: string, settings: Readonly<OperonSettings>): string {
	const matches = settings.pipelines.flatMap(pipeline => (
		pipeline.statuses
			.filter(status => status.id === statusId)
			.map(status => composeStatusValue(pipeline.name, status.label))
	));
	if (matches.length !== 1) {
		throw new CreationAdapterError('invalid-request', `Status stable ID is missing or ambiguous: ${statusId}`);
	}
	return matches[0];
}

export function resolvePriorityValue(priorityId: string, settings: Readonly<OperonSettings>): string {
	const matches = settings.priorities.filter(priority => priority.id === priorityId);
	if (matches.length !== 1) {
		throw new CreationAdapterError('invalid-request', `Priority stable ID is missing or ambiguous: ${priorityId}`);
	}
	return matches[0].label;
}

export class CreationAdapterError extends Error {
	constructor(
		readonly code: 'invalid-request' | 'field-not-writable' | 'stale-source' | 'capability-unavailable',
		message: string,
	) {
		super(message);
		this.name = 'CreationAdapterError';
	}
}
