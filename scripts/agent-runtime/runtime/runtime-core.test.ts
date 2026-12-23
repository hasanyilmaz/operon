import assert from 'node:assert/strict';
import { indexRecoveryErrorV1 } from '../../../src/agent-runtime/runtime/index-recovery';
import type { OperonSettings } from '../../../src/types/settings';
import {
	canonicalJsonV1,
	canonicalPlanHashV1,
	computeReceiptTargetDigestV1,
	sha256HexV1,
	toJsonValueV1,
} from '../../../src/agent-runtime/contracts/v1/canonical';
import { decodeCapabilityAdvertisementsV1 } from '../../../src/agent-runtime/contracts/v1/decode';
import {
	computeContextSettingsFingerprintV1,
	createAgentRuntimeSessionId,
	createOperonAgentRuntimeFacadeV1,
	hashProjectSerialSignatureV1,
	resolveRuntimeIdentityGraphSourceBeforeContentV1,
	reindexCommittedRuntimeTaskSourceWriteV1,
	resolveRuntimeIdentityGraphFreshCommitSettlementV1,
	reconcileRuntimeIdentityGraphSettlementV1,
	RuntimeCoherentReadCoordinatorV1,
	RuntimeLifecycleCoordinatorV1,
	RuntimeSettlementBarrierV1,
	RuntimeSettingsFreshnessCoordinatorV1,
	buildIdentityPlaceholderCreateEffectsV1,
	buildRuntimeIdentityGraphGroupResultsV1,
	compareRebuiltIdentityPlaceholderPlanV1,
	sealIdentityPlaceholderPreviewResultV1,
	settleRuntimeIdentityGraphPostflightV1,
	verifyRuntimeIdentityCreationEffectAfterStateV1,
	savedFilterQueryDigestV1,
	SealedIndexRevisionV1,
	SingleFlightRuntimeBarrierV1,
	type RuntimeRevisionSnapshotV1,
	type GraphTransactionJournalStepV1,
	type RuntimeIdentityGraphSourceSettlementProofV1,
	type UnsealedIdentityPlaceholderPreviewResultV1,
} from '../../../src/agent-runtime/runtime';
import {
	TaskWorkflowGatewayV1,
	admitTaskWorkflowApplyRequestExtensionV1,
	decodeTaskFilterQueryResultExtensionV1,
	decodeTaskWorkflowApplyRequestExtensionV1,
	decodeTaskWorkflowCliResultEnvelopeExtensionV1,
	decodeTaskWorkflowMutationResultExtensionV1,
	decodeTaskWorkflowPreviewResultExtensionV1,
	taskWorkflowTerminalAuditFieldsV1,
	type TaskWorkflowApplyRequestV1,
	type TaskWorkflowPreviewRequestV1,
} from '../../../src/agent-runtime/extensions/task-workflows-v1';

declare global {
	var __operonAgentRuntimeCoreTestRun: Promise<void> | undefined;
}

globalThis.__operonAgentRuntimeCoreTestRun = run();

async function run(): Promise<void> {
	testLifecycleAndAdmission();
	testIdentityGraphSourceBeforeContent();
	testIdentityGraphResultOrder();
	await testIdentityGraphModifiedTimeSettlement();
	await testTaskSourceWriteReindex();
	await testFrozenFacadeAndHealth();
	await testPeriodicFacadeCapabilityRouting();
	await testIdentityPlaceholderPreviewSealing();
	await testTaskWorkflowGatewayIsolation();
	await testHealthRevisionIsolationAndPerformance();
	testSettingsFingerprintBoundary();
	testSavedFilterQueryDigest();
	testSealedIndexRevision();
	assert.match(createAgentRuntimeSessionId(), /^runtime-[a-f0-9]{32}$/u);
	assert.equal(hashProjectSerialSignatureV1('project-serial-signature').length, 64);
	await testSingleFlightBarrier();
	await testRuntimeSettlementBarrier();
	await testCoherentReadRetry();
	await testCoherentReadJoinsActiveSettlement();
	await testCoherentReadRecoversRetryableFreshness();
	await testCoherentReadDetectsSettlementDuringProjection();
	await testCoherentReadSecondDrift();
	await testRecoveryReadInterruption();
	await testTransientReadSettlement();
	await testTransientReadSettlementBoundaries();
	await testSettledReadPreservesConsistencyAndDeadline();
	await testBestEffortDrift();
	await testBestEffortReadmitsAfterRefresh();
	await testProjectionIsolationAndPrivateErrors();
	await testDeadlineAndAbort();
	await testSettingsFreshnessCoordinator();
	console.log('Agent Runtime core tests passed');
}

function localDatetime(epochMs: number): string {
	const date = new Date(epochMs);
	return [
		String(date.getFullYear()).padStart(4, '0'),
		String(date.getMonth() + 1).padStart(2, '0'),
		String(date.getDate()).padStart(2, '0'),
	].join('-') + 'T' + [
		String(date.getHours()).padStart(2, '0'),
		String(date.getMinutes()).padStart(2, '0'),
		String(date.getSeconds()).padStart(2, '0'),
	].join(':');
}

function graphStep(
	resourceKey: string,
	afterContent: string | null,
	resourceKind: GraphTransactionJournalStepV1['resourceKind'] = 'task-source',
): GraphTransactionJournalStepV1 {
	return {
		stepId: `step-${resourceKey}`,
		groupId: 'group-1',
		resourceKind,
		resourceKey,
		operation: afterContent === null ? 'delete' : 'modify',
		before: { state: 'present', digest: sha256HexV1('before'), content: 'before' },
		after: afterContent === null
			? { state: 'absent', digest: sha256HexV1(`absent:${resourceKey}`), content: null }
			: { state: 'present', digest: sha256HexV1(afterContent), content: afterContent },
	};
}

function testIdentityGraphResultOrder(): void {
	const first = graphStep('First.md', 'first');
	const second = graphStep('Second.md', 'second');
	const series = graphStep('series-1', 'series', 'repeat-series');
	const internal = graphStep('definitions', '{}', 'inline-property-definitions');
	const groups = [
		{ groupId: 'group-1', order: 0, resources: [
			{ resourceKind: 'repeat-series' as const, resourceKey: series.resourceKey },
			{ resourceKind: 'task-source' as const, resourceKey: first.resourceKey },
		] },
		{ groupId: 'group-2', order: 1, resources: [{ resourceKind: 'task-source' as const, resourceKey: second.resourceKey }] },
	];
	const seriesRevision = sha256HexV1('series-store');
	const build = (...steps: GraphTransactionJournalStepV1[]) => buildRuntimeIdentityGraphGroupResultsV1(groups, steps, seriesRevision);
	assert.deepEqual(build(internal, second, first, series), [
		{ groupId: 'group-1', status: 'committed', resourceRevisions: [
			{ ...groups[0].resources[0], revision: seriesRevision },
			{ ...groups[0].resources[1], revision: first.after.digest },
		] },
		{ groupId: 'group-2', status: 'committed', resourceRevisions: [
			{ ...groups[1].resources[0], revision: second.after.digest },
		] },
	]);
	assert.equal(build(first, second), null, 'a missing series has no proof');
	assert.equal(build(first, second, series, graphStep('Extra.md', 'extra')), null, 'extra sources cannot be hidden');
	assert.equal(build(first, second, series, first), null, 'duplicate observations are ambiguous');
}

async function testIdentityGraphModifiedTimeSettlement(): Promise<void> {
	const applyStartedAtEpochMs = Date.parse('2026-01-15T12:00:00.000Z');
	const settlementObservedAtEpochMs = applyStartedAtEpochMs + 120_000;
	const committedTimestamp = localDatetime(applyStartedAtEpochMs - 60_000);
	const observedTimestamp = localDatetime(applyStartedAtEpochMs + 60_000);
	const source = (timestamp: string, key = 'updated') => [
		'---',
		`${key}: ${timestamp}`,
		'operonId: op_1',
		'---',
		'- [ ] Test {{operonId:: op_1}}',
	].join('\n');
	const committed = source(committedTimestamp);
	const observed = source(observedTimestamp);
	const step = graphStep('Task.md', committed);
	const window = { applyStartedAtEpochMs, settlementObservedAtEpochMs };
	const settle = (
		steps: readonly GraphTransactionJournalStepV1[],
		observedByPath: Readonly<Record<string, GraphTransactionJournalStepV1['after']>>,
		keys: readonly string[] = ['updated'],
		settlementWindow = window,
	) => reconcileRuntimeIdentityGraphSettlementV1(
		steps,
		async candidate => observedByPath[candidate.resourceKey] ?? candidate.after,
		[],
		keys,
		settlementWindow,
	);
	const observedState = { state: 'present' as const, digest: sha256HexV1(observed), content: observed };
	assert.deepEqual(
		resolveRuntimeIdentityGraphFreshCommitSettlementV1('committed', applyStartedAtEpochMs),
		{ origin: 'fresh-commit', applyStartedAtEpochMs },
		'only a completed live commit produces reconciliation authority',
	);
	for (const incompleteStatus of ['failed', 'partial'] as const) {
		assert.equal(
			resolveRuntimeIdentityGraphFreshCommitSettlementV1(incompleteStatus, applyStartedAtEpochMs),
			null,
			`${incompleteStatus} graph execution cannot enable reconciliation`,
		);
	}
	assert.equal(
		resolveRuntimeIdentityGraphFreshCommitSettlementV1('committed', Number.NaN),
		null,
		'invalid timing evidence cannot enable reconciliation',
	);

	const exact = await settle([step], { 'Task.md': step.after });
	assert.equal(exact.ok, true);
	if (!exact.ok) throw new Error('Exact graph settlement unexpectedly failed.');
	assert.equal(exact.sourceProofs[0]?.reconciled, false);

	const reconciled = await settle([step], { 'Task.md': observedState });
	assert.equal(reconciled.ok, true);
	if (!reconciled.ok) throw new Error('Modified-time graph settlement unexpectedly failed.');
	assert.equal(reconciled.sourceProofs[0]?.reconciled, true);
	assert.equal(reconciled.sourceProofs[0]?.verificationContent, committed);
	assert.equal(reconciled.sourceProofs[0]?.observedContent, observed);
	assert.equal(reconciled.observedSteps[0]?.after.digest, sha256HexV1(observed));
	const freshPostflight = await settleRuntimeIdentityGraphPostflightV1(
		'fresh-commit', [step], async () => observedState, [], ['updated'], window,
	);
	assert.equal(freshPostflight.ok, true, 'only a fresh completed commit admits bounded reconciliation');
	for (const exactOrigin of ['recovery', 'compensation'] as const) {
		assert.equal((await settleRuntimeIdentityGraphPostflightV1(
			exactOrigin, [step], async () => observedState, [], ['updated'], window,
		)).ok, false, `${exactOrigin} remains byte-exact`);
		assert.equal((await settleRuntimeIdentityGraphPostflightV1(
			exactOrigin, [step], async () => step.after, [], ['updated'], window,
		)).ok, true, `${exactOrigin} accepts only the exact sealed state`);
	}
	const groupResults = buildRuntimeIdentityGraphGroupResultsV1(
		[{ groupId: 'group-1', order: 0, resources: [{ resourceKind: 'task-source', resourceKey: 'Task.md' }] }],
		reconciled.observedSteps,
		sha256HexV1('repeat-revision'),
	);
	assert.ok(groupResults);
	assert.equal(
		groupResults[0]?.resourceRevisions?.[0]?.revision,
		sha256HexV1(observed),
		'group results publish the revision actually observed on disk',
	);

	const secondCommitted = source(committedTimestamp, 'modification').replace('op_1', 'op_2');
	const secondObserved = source(observedTimestamp, 'modification').replace('op_1', 'op_2');
	const secondStep = graphStep('Second.md', secondCommitted);
	const multi = await settle([step, secondStep], {
		'Task.md': observedState,
		'Second.md': { state: 'present', digest: sha256HexV1(secondObserved), content: secondObserved },
	}, ['updated', 'modification', 'legacyModified']);
	assert.equal(multi.ok, true, 'multiple configured task sources settle independently');

	const rejectedContents = [
		source(observedTimestamp, 'unconfigured'),
		observed.replace('Test', 'Edited'),
		observed.replace('operonId: op_1', `operonId: op_2\nother: ${observedTimestamp}`),
		observed.replace('operonId: op_1', `updated: ${observedTimestamp}\noperonId: op_1`),
		observed.replace('operonId: op_1', `"updated": ${observedTimestamp}\noperonId: op_1`),
		observed.replace('operonId: op_1', `'updated': ${observedTimestamp}\noperonId: op_1`),
		observed.replace('operonId: op_1', `"\\x75pdated": ${observedTimestamp}\noperonId: op_1`),
		observed.replace('operonId: op_1', `updated : ${observedTimestamp}\noperonId: op_1`),
		observed.replace(`updated: ${observedTimestamp}`, `updated:${observedTimestamp}`),
		source('not-a-date'),
		source(localDatetime(applyStartedAtEpochMs - 120_000)),
		source(localDatetime(applyStartedAtEpochMs - 1_000)),
	];
	for (const rejected of rejectedContents) {
		assert.equal((await settle([step], {
			'Task.md': { state: 'present', digest: sha256HexV1(rejected), content: rejected },
		})).ok, false);
	}
	assert.equal((await settle([step], {
		'Task.md': observedState,
	}, ['updated'], {
		applyStartedAtEpochMs,
		settlementObservedAtEpochMs: applyStartedAtEpochMs + 300_001,
	})).ok, false, 'settlement windows over five minutes fail closed');
	assert.equal((await settle([step], {
		'Task.md': { ...observedState, digest: sha256HexV1('wrong') },
	})).ok, false, 'observed digests must describe the actual settled content');
	assert.equal((await settle([graphStep('Absent.md', null)], {
		'Absent.md': { state: 'present', digest: sha256HexV1(observed), content: observed },
	})).ok, false, 'absent after-state cannot use modified-time reconciliation');
	const repeatStep = graphStep('series-1', committed, 'repeat-series');
	assert.equal((await settle([repeatStep], {
		'series-1': observedState,
	})).ok, false, 'non-task graph resources remain byte-exact');
	assert.equal((await settle([step, { ...step, stepId: 'duplicate-step' }], {
		'Task.md': observedState,
	})).ok, false, 'duplicate source resources cannot create ambiguous proofs');

	const rendered = committed.split('\n')[4] ?? '';
	const effect = {
		itemRef: 'item-1',
		operonId: 'op_1',
		locator: { representation: 'inline' as const, filePath: 'Task.md', lineNumber: 4 },
		renderedTaskDigest: sha256HexV1(rendered),
		plannedSourceDigest: sha256HexV1(committed),
		expectedAbsence: true as const,
		resolvedParentOperonId: 'parent-1',
		resolvedRelatedOperonIds: ['related-1'],
		resolvedDependencies: [{ relation: 'blocks' as const, operonId: 'blocked-1' }],
		templateIdentityAllocations: [{ occurrence: 1, operonId: 'op_1' }],
	};
	const proof = reconciled.sourceProofs[0] as RuntimeIdentityGraphSourceSettlementProofV1;
	const indexed = {
		operonId: 'op_1',
		duplicate: false,
		filePath: 'Task.md',
		format: 'inline' as const,
		lineNumber: 4,
		fieldValues: {
			parentTask: 'parent-1',
			related: 'related-1',
			blocking: 'blocked-1',
		},
	};
	assert.equal(verifyRuntimeIdentityCreationEffectAfterStateV1(effect, indexed, proof), true);
	assert.equal(verifyRuntimeIdentityCreationEffectAfterStateV1(
		effect,
		{ ...indexed, lineNumber: 3 },
		proof,
	), false, 'reconciliation never relaxes the sealed inline line number');
	assert.equal(verifyRuntimeIdentityCreationEffectAfterStateV1(
		effect,
		indexed,
		{ ...proof, verificationContent: observed },
	), false, 'restored source digest remains sealed');
	assert.equal(verifyRuntimeIdentityCreationEffectAfterStateV1(
		effect,
		indexed,
		{ ...proof, reconciled: false },
	), false, 'restored content is admitted only by an explicit reconciliation proof');

	const fileEffect = {
		...effect,
		locator: { representation: 'file' as const, filePath: 'Task.md' },
		renderedTaskDigest: sha256HexV1(committed),
	};
	assert.equal(verifyRuntimeIdentityCreationEffectAfterStateV1(
		fileEffect,
		{ ...indexed, format: 'yaml', lineNumber: undefined },
		proof,
	), true, 'File Task verification uses restored byte-exact content');
	assert.equal(verifyRuntimeIdentityCreationEffectAfterStateV1(
		{ ...effect, repeatSeriesId: 'series-1' },
		indexed,
		proof,
		'op_2',
	), false, 'repeat-series authority remains exact');
}

function testIdentityGraphSourceBeforeContent(): void {
	const parentSeed = 'deterministic periodic seed';
	assert.deepEqual(
		resolveRuntimeIdentityGraphSourceBeforeContentV1('Periodic.md', undefined, parentSeed),
		{ ok: true, content: parentSeed },
		'parent content remains the fallback only when no sealed source group exists',
	);
	assert.deepEqual(
		resolveRuntimeIdentityGraphSourceBeforeContentV1(
			'Periodic.md',
			{ expectedState: 'absent', expectedContent: null },
			parentSeed,
		),
		{ ok: true, content: null },
		'an absent sealed source remains absent even when deterministic seed content exists',
	);
	assert.deepEqual(
		resolveRuntimeIdentityGraphSourceBeforeContentV1(
			'Periodic.md',
			{ expectedState: 'absent', expectedContent: 'non-authoritative seed' },
			parentSeed,
		),
		{ ok: true, content: null },
		'expectedState remains authoritative over non-null render seed content',
	);
	assert.deepEqual(
		resolveRuntimeIdentityGraphSourceBeforeContentV1(
			'Periodic.md',
			{ expectedState: 'present', expectedContent: 'existing periodic note' },
			null,
		),
		{ ok: true, content: 'existing periodic note' },
	);
	assert.deepEqual(
		resolveRuntimeIdentityGraphSourceBeforeContentV1(
			'Periodic.md',
			{ expectedState: 'present', expectedContent: null },
			null,
		),
		{ ok: false, reason: 'Present source group has no expected content: Periodic.md' },
		'a present sealed source without exact content fails closed',
	);
}

async function testTaskSourceWriteReindex(): Promise<void> {
	const events: string[] = [];
	const ports = {
		reindexKnownFile: async (file: { path: string }, content: string) => {
			events.push(`known:${file.path}:${content}`);
		},
		 reindexFilePath: async (filePath: string) => {
			events.push(`path:${filePath}`);
		},
		removeFilePath: async (filePath: string) => {
			events.push(`removed:${filePath}`);
		},
	};
	assert.equal(
		await reindexCommittedRuntimeTaskSourceWriteV1(
			{ file: { path: 'Created.md' }, committedContent: 'committed' },
			'Created.md',
			ports,
		),
		'known-file',
	);
	assert.deepEqual(events, ['known:Created.md:committed']);
	events.length = 0;
	assert.equal(
		await reindexCommittedRuntimeTaskSourceWriteV1(
			{ deleted: true },
			'Trashed.md',
			ports,
		),
		'removed',
	);
	assert.deepEqual(events, ['removed:Trashed.md']);
	events.length = 0;
	for (let index = 0; index < 32; index += 1) {
		await reindexCommittedRuntimeTaskSourceWriteV1(
			{ file: { path: `Source-${index}.md` }, committedContent: `content-${index}` },
			`Source-${index}.md`,
			ports,
		);
	}
	assert.equal(events.length, 32, 'a multi-source graph reindexes each committed source exactly once');
}

async function testPeriodicFacadeCapabilityRouting(): Promise<void> {
	const lifecycle = readyLifecycle();
	const available = new Set([
		'tasks.create.periodic-note.preview',
		'tasks.create.periodic-note.apply',
		'tasks.update.periodic-note.preview',
		'tasks.update.periodic-note.apply',
	]);
	let previewCalls = 0;
	const facade = createOperonAgentRuntimeFacadeV1(lifecycle, {
		persistencePhase: () => 'idle',
		revision: () => revision(1),
		capabilityAvailability: capability => available.has(capability)
			? { availability: 'available' }
			: { availability: 'unavailable' },
		previewTaskWorkflowMutation: async request => {
			previewCalls += 1;
			return {
				contractVersion: 1,
				requestId: request.requestId,
				kind: 'mutation-preview-result',
				ok: false,
				warnings: [],
				error: {
					contractVersion: 1,
					code: 'capability-unavailable',
					reason: 'periodic facade route proof',
					retryable: false,
					action: 'wait-and-retry',
				},
			};
		},
	});
	const createRequest: TaskWorkflowPreviewRequestV1 = {
		contractVersion: 1,
		requestId: 'periodic-facade-create',
		kind: 'mutation-preview',
		clientInstanceId: 'periodic-facade',
		idempotencyKey: 'periodic-facade-create-key',
		capability: 'tasks.create.periodic-note.preview',
		mutationKind: 'task.create',
		spec: {
			operation: 'create',
			items: [{
				itemRef: 'periodic-create',
				description: 'Periodic facade create',
				target: { representation: 'inline', mode: 'periodic-note', periodicKind: 'daily' },
				fields: [],
			}],
		},
		authorization: { basis: 'user-explicit-request' },
	};
	const updateRequest: TaskWorkflowPreviewRequestV1 = {
		contractVersion: 1,
		requestId: 'periodic-facade-update',
		kind: 'mutation-preview',
		clientInstanceId: 'periodic-facade',
		idempotencyKey: 'periodic-facade-update-key',
		capability: 'tasks.update.periodic-note.preview',
		mutationKind: 'task.update',
		spec: {
			operation: 'update-periodic-note',
			target: { operonId: 'abc1234', locator: { representation: 'inline', filePath: 'Tasks.md', lineNumber: 4 } },
			changes: [{ field: 'dateScheduled', valueType: 'date', value: '2099-06-22' }],
		},
		authorization: { basis: 'user-explicit-request' },
	};
	assert.equal((await facade.mutations.previewTaskWorkflow!(createRequest)).error?.reason, 'periodic facade route proof');
	assert.equal((await facade.mutations.previewTaskWorkflow!(updateRequest)).error?.reason, 'periodic facade route proof');
	assert.equal(previewCalls, 2);
	available.delete('tasks.update.periodic-note.preview');
	const denied = await facade.mutations.previewTaskWorkflow!(updateRequest);
	assert.equal(denied.error?.code, 'capability-unavailable');
	assert.equal(previewCalls, 2, 'denied exact periodic capability must not reach the provider');
}

async function testIdentityPlaceholderPreviewSealing(): Promise<void> {
	const request: Extract<TaskWorkflowPreviewRequestV1, { mutationKind: 'task.create' }> = {
		contractVersion: 1,
		requestId: '15315315-3153-4153-8153-153153153153',
		kind: 'mutation-preview',
		clientInstanceId: 'issue-153-regression',
		idempotencyKey: 'issue-153-file-create',
		capability: 'tasks.create.identity-placeholders',
		mutationKind: 'task.create',
		spec: {
			operation: 'create',
			items: [{
				itemRef: 'item-1',
				description: 'No-variable template',
				target: {
					representation: 'file',
					mode: 'configured-default',
					identityPlaceholderPolicy: 'resolve-operon-id-v1',
				},
				fields: [],
			}],
		},
		authorization: { basis: 'user-explicit-request' },
	};
	const baseCreateEffect = {
		itemRef: 'item-1',
		operonId: 'abc1234',
		locator: { representation: 'file' as const, filePath: 'Tasks/Issue 153.md' },
		renderedTaskDigest: '1'.repeat(64),
		plannedSourceDigest: '2'.repeat(64),
		expectedAbsence: true as const,
		resolvedRelatedOperonIds: [],
	};
	const createEffects = buildIdentityPlaceholderCreateEffectsV1(
		[baseCreateEffect],
		new Map([['Tasks/Issue 153.md', {
			content: '# No-variable template',
			digest: '6'.repeat(64),
		}]]),
	);
	const createEffect = createEffects[0]!;
	assert.deepEqual(createEffect.templateIdentityAllocations, []);
	const allocatedEffects = buildIdentityPlaceholderCreateEffectsV1(
		[{
			...baseCreateEffect,
			templateIdentityAllocations: [{ occurrence: 0, suffix: 'A', operonId: 'def5678' }],
		}],
		new Map(),
	);
	assert.deepEqual(allocatedEffects[0]?.templateIdentityAllocations, [
		{ occurrence: 0, suffix: 'A', operonId: 'def5678' },
	]);
	const targets = [{
		operonId: createEffect.operonId,
		locator: createEffect.locator,
		targetDigest: sha256HexV1(canonicalJsonV1(toJsonValueV1(createEffect))),
	}];
	const candidate: UnsealedIdentityPlaceholderPreviewResultV1 = {
		contractVersion: 1,
		requestId: request.requestId,
		kind: 'mutation-preview-result',
		ok: true,
		warnings: [],
		plan: {
			contractVersion: 1,
			planId: '15315315-3153-4153-8153-153153153154',
			clientInstanceId: request.clientInstanceId,
			correlationId: request.requestId,
			idempotencyKeyHash: sha256HexV1(request.idempotencyKey),
			receiptTargetDigest: computeReceiptTargetDigestV1(targets),
			capability: request.capability,
			mutationKind: request.mutationKind,
			createdAt: '2026-08-15T18:00:00.000Z',
			expiresAt: '2026-08-15T18:05:00.000Z',
			targets,
			contextRevision: {
				index: { sessionId: 'session-153', ramGeneration: 1, durable: { status: 'missing' } },
				settingsFingerprint: '3'.repeat(64),
				pinnedGeneration: 0,
				activeTrackerGeneration: 0,
				repeatSeriesRevision: 1,
				projectSerialGeneration: 0,
				projectSerialSignature: '4'.repeat(64),
			},
			affectedResources: [{
				resourceKind: 'task-source',
				resourceKey: 'Tasks/Issue 153.md',
				revision: '5'.repeat(64),
			}],
			atomicGroups: [{
				groupId: 'task-source:Tasks/Issue 153.md',
				order: 0,
				resources: [{ resourceKind: 'task-source', resourceKey: 'Tasks/Issue 153.md' }],
			}],
			predictedEffects: [{
				resourceKind: 'task-source',
				resourceKey: 'Tasks/Issue 153.md',
				action: 'create',
				summary: 'Create Operon task source Tasks/Issue 153.md.',
			}],
			riskLevel: 'routine',
			requiresConfirmation: false,
			requiredAcknowledgements: [],
			warnings: [],
			spec: request.spec,
			createEffects: [createEffect],
		},
	};

	assert.equal(decodeTaskWorkflowPreviewResultExtensionV1({
		...candidate,
		plan: { ...candidate.plan, planHash: '0'.repeat(64) },
	}).ok, false, 'the production decoder must continue rejecting the former placeholder hash');

	const sealed = sealIdentityPlaceholderPreviewResultV1(candidate);
	if (!sealed.ok || !sealed.value.ok) throw new Error(JSON.stringify(sealed));
	assert.match(sealed.value.plan.planHash, /^[a-f0-9]{64}$/u);
	assert.notEqual(sealed.value.plan.planHash, '0'.repeat(64));
	const { planHash: _sealedPlanHash, ...sealedPlanMaterial } = sealed.value.plan;
	assert.equal(
		sealed.value.plan.planHash,
		canonicalPlanHashV1(toJsonValueV1(sealedPlanMaterial)),
	);
	assert.deepEqual(sealed.value.plan.createEffects[0]?.templateIdentityAllocations, []);
	assert.equal(decodeTaskWorkflowPreviewResultExtensionV1(sealed.value).ok, true);
	assert.deepEqual(
		sealIdentityPlaceholderPreviewResultV1(candidate),
		sealed,
		'sealing the same canonical material must be deterministic',
	);
	const malformedCandidate = {
		...candidate,
		plan: { ...candidate.plan, createdAt: Number.NaN },
	} as unknown as UnsealedIdentityPlaceholderPreviewResultV1;
	assert.equal(sealIdentityPlaceholderPreviewResultV1(malformedCandidate).ok, false);

	const gateway = new TaskWorkflowGatewayV1({
		isReady: () => true,
		nowEpochMs: () => Date.parse(candidate.plan.createdAt),
		preview: async () => {
			const runtimeSealed = sealIdentityPlaceholderPreviewResultV1(candidate);
			if (!runtimeSealed.ok || !runtimeSealed.value.ok) throw new Error(JSON.stringify(runtimeSealed));
			return runtimeSealed.value;
		},
		apply: async () => { throw new Error('Apply is outside this preview regression.'); },
		hasSamePlanRecoveryEvidence: async () => false,
		auditDispatched: async () => {},
		auditCompleted: async () => {},
	});
	const gatewayResult = await gateway.preview(request);
	assert.equal(gatewayResult.ok, true);
	if (!gatewayResult.ok) throw new Error(JSON.stringify(gatewayResult));
	assert.equal(gatewayResult.requestId, request.requestId);
	assert.equal(gatewayResult.plan.capability, request.capability);
	assert.equal(gatewayResult.plan.mutationKind, request.mutationKind);

	const tampered = structuredClone(sealed.value);
	if (!tampered.ok) throw new Error('Expected a successful sealed fixture.');
	tampered.plan.createEffects[0]!.plannedSourceDigest = '9'.repeat(64);
	assert.equal(decodeTaskWorkflowPreviewResultExtensionV1(tampered).ok, false);

	const selfConsistentTamperedPlan = structuredClone(sealed.value.plan);
	selfConsistentTamperedPlan.createEffects[0]!.plannedSourceDigest = '8'.repeat(64);
	const { planHash: _tamperedPlanHash, ...tamperedPlanMaterial } = selfConsistentTamperedPlan;
	selfConsistentTamperedPlan.planHash = canonicalPlanHashV1(toJsonValueV1(tamperedPlanMaterial));
	assert.equal(decodeTaskWorkflowPreviewResultExtensionV1({
		...sealed.value,
		plan: selfConsistentTamperedPlan,
	}).ok, true, 'a self-consistent plan still requires authoritative apply-side comparison');
	const rebuilt = compareRebuiltIdentityPlaceholderPlanV1(candidate, selfConsistentTamperedPlan);
	assert.equal(rebuilt.ok, true);
	if (!rebuilt.ok) throw new Error(JSON.stringify(rebuilt));
	assert.equal(rebuilt.matches, false);
}

async function testTaskWorkflowGatewayIsolation(): Promise<void> {
	const envelope = {
		contractVersion: 1,
		kind: 'cli-result',
		requestId: 'filter-envelope',
		command: 'tasks.filter-query',
		ok: true,
		transport: { channel: 'request-file', inputBytes: 1 },
		vaultIdentity: { expectedMatch: true },
		compatibility: { contractVersion: 1, compatible: true, runtimeApi: 1 },
		cliContract: 1,
		runtime: { appVersion: '1.13.3', plugin: { id: 'operon', version: '3.2.0', minAppVersion: '1.7.2' }, apiVersion: 1 },
		timing: { handlerMs: 1 },
		warnings: [],
		result: {
			contractVersion: 1,
			requestId: 'filter-envelope',
			kind: 'task-filter-query-result',
			ok: false,
			freshness: { source: 'live-runtime', coherence: 'verified', observedAt: '2026-08-09T00:00:00.000Z', settled: true },
			warnings: [],
			error: { contractVersion: 1, code: 'capability-unavailable', reason: 'Unavailable.', retryable: false, action: 'rediscover' },
		},
	} as const;
	const decodedEnvelope = decodeTaskWorkflowCliResultEnvelopeExtensionV1(envelope);
	assert.equal(decodedEnvelope.ok, true, decodedEnvelope.ok ? undefined : JSON.stringify(decodedEnvelope.issues));
	assert.equal(decodeTaskWorkflowCliResultEnvelopeExtensionV1({ ...envelope, result: { ...envelope.result, requestId: 'different-request' } }).ok, false);
	assert.equal(decodeTaskWorkflowCliResultEnvelopeExtensionV1({ ...envelope, result: { contractVersion: 1, requestId: 'filter-envelope', kind: 'mutation-preview-result', ok: false, warnings: [], error: envelope.result.error } }).ok, false);
	assert.equal(decodeTaskWorkflowCliResultEnvelopeExtensionV1({ ...envelope, transport: {} }).ok, false);
	assert.equal(decodeTaskWorkflowCliResultEnvelopeExtensionV1({
		...envelope,
		client: { planRef: 'plan-ref' },
		recovery: { required: true, planRef: 'plan-ref', action: 'recover-same-plan', mutationMayHaveApplied: true },
	}).ok, false);
	assert.equal(decodeTaskWorkflowCliResultEnvelopeExtensionV1({
		...envelope,
		result: {
			...envelope.result,
			error: { ...envelope.result.error, code: 'future-additive-error', retryable: false, action: 'do-not-retry' },
		},
	}).ok, true, 'unknown additive errors use the safe fallback policy');
	assert.equal(decodeTaskWorkflowCliResultEnvelopeExtensionV1({
		...envelope,
		result: { ...envelope.result, error: { ...envelope.result.error, retryable: true } },
	}).ok, false, 'known errors must retain their published retry policy');
	assert.equal(decodeTaskWorkflowCliResultEnvelopeExtensionV1({
		...envelope,
		result: { ...envelope.result, error: { ...envelope.result.error, reason: 'x'.repeat(2_049) } },
	}).ok, false, 'structured error reasons retain the frozen 2048-byte limit');
	const malformedTaskResult = decodeTaskFilterQueryResultExtensionV1({
		contractVersion: 1,
		requestId: 'filter-envelope',
		kind: 'task-filter-query-result',
		ok: true,
		freshness: { source: 'live-runtime', coherence: 'verified', observedAt: '2026-08-09T00:00:00.000Z', settled: true },
		warnings: [],
		contextRevision: {
			index: { sessionId: 'session-a', ramGeneration: 1, durable: { status: 'missing' } },
			settingsFingerprint: 'a'.repeat(64),
			pinnedGeneration: 0,
			activeTrackerGeneration: 0,
			repeatSeriesRevision: 0,
			projectSerialGeneration: 0,
			projectSerialSignature: 'b'.repeat(64),
		},
		tasks: [{}],
		page: { actualCount: 1, returnedCount: 1, truncated: false, asOf: '2026-08-09T00:00:00.000Z' },
		provenance: [],
		truncations: [],
	});
	assert.equal(malformedTaskResult.ok, false);
	assert.equal(!malformedTaskResult.ok && malformedTaskResult.issues.some(item => item.path.startsWith('/tasks/0/identity')), true);
	assert.deepEqual(taskWorkflowTerminalAuditFieldsV1({
		contractVersion: 1,
		requestId: 'audit-applied',
		kind: 'mutation-result',
		status: 'applied',
		mutationMayHaveApplied: true,
		retryAllowed: false,
		groupResults: [],
	}), { outcome: 'succeeded', errorCode: null });
	assert.deepEqual(taskWorkflowTerminalAuditFieldsV1({
		contractVersion: 1,
		requestId: 'audit-unknown',
		kind: 'mutation-result',
		status: 'outcome-unknown',
		mutationMayHaveApplied: true,
		retryAllowed: false,
		groupResults: [],
		ambiguitySource: 'group-outcome',
		error: {
			contractVersion: 1,
			code: 'outcome-unknown',
			reason: 'test',
			retryable: false,
			action: 'recover-same-plan',
		},
	}), { outcome: 'outcome-unknown', errorCode: 'outcome-unknown' });
	assert.deepEqual(taskWorkflowTerminalAuditFieldsV1({
		contractVersion: 1,
		requestId: 'audit-failed',
		kind: 'mutation-result',
		status: 'failed',
		mutationMayHaveApplied: false,
		retryAllowed: false,
		groupResults: [],
		error: {
			contractVersion: 1,
			code: 'stale-context',
			reason: 'test',
			retryable: false,
			action: 'refresh-state',
		},
	}), { outcome: 'failed', errorCode: 'stale-context' });
	let previewCalls = 0;
	let applyCalls = 0;
	let dispatchAudits = 0;
	let terminalAudits = 0;
	let nowEpochMs = Date.parse('2026-08-09T00:00:00.000Z');
	let recoveryEvidence: 'none' | 'receipt' | 'journal' = 'none';
	let previewOutputMode: 'valid' | 'invalid-output' | 'wrong-request' = 'valid';
	let applyMode: 'invalid-output' | 'wrong-request' | 'throw' | 'valid' = 'invalid-output';
	const dispatchedEvents: Array<'apply-dispatched' | 'recovery-dispatched'> = [];
	const completedEvents: Array<'apply-completed' | 'recovery-completed'> = [];
	const recoveryOnlyCalls: boolean[] = [];
	const terminalAuditResults: import('../../../src/agent-runtime/extensions/task-workflows-v1').TaskWorkflowMutationResultV1[] = [];
	const gateway = new TaskWorkflowGatewayV1({
		isReady: () => true,
		nowEpochMs: () => nowEpochMs,
		preview: async request => {
			previewCalls += 1;
			if (previewOutputMode === 'invalid-output') {
				return { contractVersion: 1, requestId: request.requestId, kind: 'mutation-preview-result', ok: true } as unknown as import('../../../src/agent-runtime/extensions/task-workflows-v1').TaskWorkflowPreviewResultV1;
			}
			return {
				contractVersion: 1,
				requestId: previewOutputMode === 'wrong-request' ? 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' : request.requestId,
				kind: 'mutation-preview-result',
				ok: false,
				warnings: [],
				error: {
					contractVersion: 1,
					code: 'capability-unavailable',
					reason: 'test',
					retryable: false,
					action: 'wait-and-retry',
				},
			};
		},
		hasSamePlanRecoveryEvidence: async () => recoveryEvidence !== 'none',
		apply: async (request, execution) => {
			applyCalls += 1;
			recoveryOnlyCalls.push(execution.recoveryOnly);
			await execution.dispatch(
				recoveryEvidence === 'journal' ? 'recovery-dispatched' : 'apply-dispatched',
			);
			if (applyMode === 'throw') throw new Error(request.requestId);
			if (applyMode === 'wrong-request') {
				return {
					contractVersion: 1,
					requestId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
					kind: 'mutation-result',
					status: 'failed',
					mutationMayHaveApplied: false,
					retryAllowed: false,
					groupResults: [],
					error: {
						contractVersion: 1,
						code: 'stale-context',
						reason: 'wrong request',
						retryable: false,
						action: 'refresh-state',
					},
				};
			}
			if (applyMode === 'valid') {
				const completedAt = '2026-08-09T00:03:00.000Z';
				const receipt = {
					contractVersion: 1 as const,
					vaultIdentityHash: 'a'.repeat(64),
					clientInstanceId: request.plan.clientInstanceId,
					idempotencyKeyHash: request.plan.idempotencyKeyHash,
					planHash: request.plan.planHash,
					mutationKind: request.plan.mutationKind,
					targetDigest: request.plan.receiptTargetDigest,
					terminalOutcome: recoveryEvidence === 'receipt'
						? 'already-applied' as const
						: 'applied' as const,
					effectiveAt: request.plan.createdAt,
					completedAt,
					expiresAt: '2026-08-10T00:03:00.000Z',
				};
				return recoveryEvidence === 'receipt'
					? {
						contractVersion: 1,
						requestId: request.requestId,
						kind: 'mutation-result',
						status: 'already-applied',
						mutationMayHaveApplied: true,
						retryAllowed: false,
						groupResults: [],
						receipt,
						postflight: { status: 'receipt-replay' as const },
					}
					: {
						contractVersion: 1,
						requestId: request.requestId,
						kind: 'mutation-result',
						status: 'applied',
						mutationMayHaveApplied: true,
						retryAllowed: false,
						groupResults: [{
							groupId: request.plan.atomicGroups[0]!.groupId,
							status: 'committed' as const,
							resourceRevisions: [{
								resourceKind: 'task-source' as const,
								resourceKey: 'Tasks/Task.md',
								revision: 'b'.repeat(64),
							}],
						}],
						receipt,
						postflight: {
							status: 'verified' as const,
							observedAt: completedAt,
							contextRevision: request.plan.contextRevision,
						},
					};
			}
			return { contractVersion: 1, requestId: request.requestId, kind: 'mutation-result', status: 'applied' } as unknown as import('../../../src/agent-runtime/extensions/task-workflows-v1').TaskWorkflowMutationResultV1;
		},
		auditDispatched: async (event) => {
			dispatchAudits += 1;
			dispatchedEvents.push(event);
		},
		auditCompleted: async (event, _request, result) => {
			terminalAudits += 1;
			completedEvents.push(event);
			terminalAuditResults.push(result);
		},
	});
	const preview: TaskWorkflowPreviewRequestV1 = {
		contractVersion: 1,
		requestId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
		kind: 'mutation-preview',
		clientInstanceId: 'runtime-test',
		idempotencyKey: 'identity-preview-0001',
		capability: 'tasks.create.identity-placeholders',
		mutationKind: 'task.create',
		spec: {
			operation: 'create',
			items: [{
				itemRef: 'item-1',
				description: 'Task',
				target: {
					representation: 'file',
					mode: 'configured-default',
					identityPlaceholderPolicy: 'resolve-operon-id-v1',
				},
				fields: [],
			}],
		},
		authorization: { basis: 'user-explicit-request' },
	};
	const previewResult = await gateway.preview(preview);
	assert.equal(previewResult.ok, false);
	assert.equal(previewCalls, 1);
	const confused = await gateway.preview({ ...preview, capability: 'tasks.create.preview' });
	assert.equal(confused.ok, false);
	assert.equal(confused.error.code, 'invalid-request');
	assert.equal(previewCalls, 1, 'cross-kind request must not reach extension execution');
	previewOutputMode = 'invalid-output';
	const invalidPreviewResult = await gateway.preview(preview);
	assert.equal(invalidPreviewResult.ok, false);
	assert.equal(invalidPreviewResult.error.code, 'internal-error');
	assert.equal(decodeTaskWorkflowPreviewResultExtensionV1(invalidPreviewResult).ok, true);
	previewOutputMode = 'wrong-request';
	const wrongRequestPreviewResult = await gateway.preview(preview);
	assert.equal(wrongRequestPreviewResult.ok, false);
	assert.equal(wrongRequestPreviewResult.requestId, preview.requestId);
	assert.equal(decodeTaskWorkflowPreviewResultExtensionV1(wrongRequestPreviewResult).ok, true);

	const applyPlan: TaskWorkflowApplyRequestV1['plan'] = {
			contractVersion: 1,
			planId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
			planHash: '',
			clientInstanceId: 'runtime-test',
			correlationId: preview.requestId,
			idempotencyKeyHash: sha256HexV1('identity-preview-0001'),
			receiptTargetDigest: '',
			capability: 'tasks.create.identity-placeholders' as const,
			mutationKind: 'task.create' as const,
			createdAt: '2026-08-08T23:57:30.000Z',
			expiresAt: '2026-08-09T00:02:30.000Z',
			targets: [{
				operonId: 'abc1234',
				locator: { representation: 'file', filePath: 'Tasks/Task.md' },
				targetDigest: 'd'.repeat(64),
			}],
			contextRevision: { ...revision(1).contextRevision, projectSerialSignature: '2'.repeat(64) },
			affectedResources: [{ resourceKind: 'task-source', resourceKey: 'Tasks/Task.md', revision: 'e'.repeat(64) }],
			atomicGroups: [{ groupId: 'task-source:Tasks/Task.md', order: 0, resources: [{ resourceKind: 'task-source', resourceKey: 'Tasks/Task.md' }] }],
			predictedEffects: [{ resourceKind: 'task-source', resourceKey: 'Tasks/Task.md', action: 'create', summary: 'Create task.' }],
			riskLevel: 'routine' as const,
			requiresConfirmation: false,
			requiredAcknowledgements: [],
			warnings: [],
			spec: preview.spec,
			createEffects: [{
				itemRef: 'item-1',
				operonId: 'abc1234',
				locator: { representation: 'file', filePath: 'Tasks/Task.md' },
				renderedTaskDigest: 'f'.repeat(64),
				plannedSourceDigest: '1'.repeat(64),
				expectedAbsence: true,
				templateIdentityAllocations: [{ occurrence: 0, operonId: 'def5678' }],
				resolvedRelatedOperonIds: [],
			}],
	};
	applyPlan.receiptTargetDigest = sha256HexV1(canonicalJsonV1(toJsonValueV1(applyPlan.targets)));
	const { planHash: _planHash, ...planMaterial } = applyPlan;
	applyPlan.planHash = sha256HexV1(canonicalJsonV1(toJsonValueV1(planMaterial)));
	const apply = {
		contractVersion: 1,
		requestId: preview.requestId,
		kind: 'mutation-apply',
		plan: applyPlan,
		authorization: { basis: 'user-explicit-request' },
		idempotencyKey: 'identity-preview-0001',
		acknowledgements: [],
	} satisfies TaskWorkflowApplyRequestV1;
	const decodedApply = decodeTaskWorkflowApplyRequestExtensionV1(apply);
	if (!decodedApply.ok) throw new Error(JSON.stringify(decodedApply.issues));
	assert.equal(decodeTaskWorkflowApplyRequestExtensionV1({ ...apply, idempotencyKey: 'different-key-0001' }).ok, false);
	assert.equal(decodeTaskWorkflowApplyRequestExtensionV1({ ...apply, plan: { ...apply.plan, expiresAt: 'not-a-date' } }).ok, false);
	assert.equal(decodeTaskWorkflowApplyRequestExtensionV1({ ...apply, acknowledgements: [{ code: 'not-required', planHash: apply.plan.planHash, targetDigest: apply.plan.targets[0].targetDigest, acknowledgedAt: apply.plan.createdAt }] }).ok, false);
	assert.equal(admitTaskWorkflowApplyRequestExtensionV1(apply, Date.parse(apply.plan.createdAt) - 1).ok, false);
	const applyResult = await gateway.apply(apply);
	assert.equal(applyCalls, 1);
	assert.equal(dispatchAudits, 1);
	assert.equal(terminalAudits, 1);
	assert.equal(applyResult.status, 'outcome-unknown');
	assert.equal(applyResult.mutationMayHaveApplied, true);
	assert.equal(decodeTaskWorkflowMutationResultExtensionV1(applyResult).ok, true);
	assert.equal(terminalAuditResults.at(-1)?.status, 'outcome-unknown');
	assert.equal(decodeTaskWorkflowMutationResultExtensionV1(terminalAuditResults.at(-1)).ok, true);
	applyMode = 'wrong-request';
	const wrongRequestApplyResult = await gateway.apply(apply);
	assert.equal(wrongRequestApplyResult.status, 'outcome-unknown');
	assert.equal(wrongRequestApplyResult.requestId, apply.requestId);
	assert.equal(decodeTaskWorkflowMutationResultExtensionV1(wrongRequestApplyResult).ok, true);
	assert.equal(terminalAuditResults.at(-1)?.requestId, apply.requestId);
	applyMode = 'throw';
	const thrownApplyResult = await gateway.apply(apply);
	assert.equal(thrownApplyResult.status, 'outcome-unknown');
	assert.equal(decodeTaskWorkflowMutationResultExtensionV1(thrownApplyResult).ok, true);
	assert.equal(applyCalls, 3);
	assert.equal(dispatchAudits, 3);
	assert.equal(terminalAudits, 3);
	assert.equal(terminalAuditResults.at(-1)?.status, 'outcome-unknown');

	applyMode = 'valid';
	const unexpiredRecovery = await gateway.recover(apply);
	assert.equal(unexpiredRecovery.status, 'applied');
	assert.equal(recoveryEvidence, 'none', 'unexpired host-authorized recovery does not require Gateway receipt or journal evidence');
	assert.equal(recoveryOnlyCalls.at(-1), false, 'unexpired recovery retains normal executor admission semantics');
	assert.equal(dispatchedEvents.at(-1), 'recovery-dispatched');
	assert.equal(completedEvents.at(-1), 'recovery-completed');

	nowEpochMs = Date.parse(apply.plan.expiresAt) + 1;
	const callsBeforeExpiredAdmission = applyCalls;
	const auditsBeforeExpiredAdmission = dispatchAudits + terminalAudits;
	const expired = await gateway.apply(apply);
	assert.equal(expired.status, 'failed');
	assert.equal(expired.mutationMayHaveApplied, false);
	assert.equal(expired.error?.code, 'plan-expired');
	assert.equal(applyCalls, callsBeforeExpiredAdmission, 'an expired plan without durable evidence cannot reach a writer');
	assert.equal(dispatchAudits + terminalAudits, auditsBeforeExpiredAdmission, 'a rejected expired plan does not create apply audit events');

	recoveryEvidence = 'receipt';
	applyMode = 'valid';
	const receiptReplay = await gateway.apply(apply);
	assert.equal(receiptReplay.status, 'already-applied');
	assert.equal(recoveryOnlyCalls.at(-1), true);
	assert.equal(dispatchedEvents.at(-1), 'apply-dispatched');
	assert.equal(completedEvents.at(-1), 'apply-completed');

	recoveryEvidence = 'journal';
	const journalRecovery = await gateway.apply(apply);
	assert.equal(journalRecovery.status, 'applied');
	assert.equal(recoveryOnlyCalls.at(-1), true);
	assert.equal(dispatchedEvents.at(-1), 'recovery-dispatched');
	assert.equal(completedEvents.at(-1), 'recovery-completed');
}

function testLifecycleAndAdmission(): void {
	const startupSettlementLifecycle = new RuntimeLifecycleCoordinatorV1();
	const releaseStartup = startupSettlementLifecycle.beginSettling();
	startupSettlementLifecycle.markCacheReady();
	assert.equal(startupSettlementLifecycle.getPhase(), 'settling');
	releaseStartup();
	assert.equal(startupSettlementLifecycle.getPhase(), 'cache-ready');

	const cachedStartupLifecycle = new RuntimeLifecycleCoordinatorV1();
	const releaseCachedStartup = cachedStartupLifecycle.beginSettling({
		preservesBestEffortCache: true,
	});
	cachedStartupLifecycle.markCacheReady();
	assert.equal(cachedStartupLifecycle.getPhase(), 'cache-ready');
	const cachedAdmission = cachedStartupLifecycle.admitRead('best-effort');
	assert.equal(cachedAdmission.ok, true);
	assert.equal(cachedAdmission.warnings[0]?.code, 'runtime-not-settled');
	const releaseBlockingSettlement = cachedStartupLifecycle.beginSettling();
	assert.equal(cachedStartupLifecycle.getPhase(), 'settling');
	releaseBlockingSettlement();
	assert.equal(cachedStartupLifecycle.getPhase(), 'cache-ready');
	releaseCachedStartup();

	const lifecycle = new RuntimeLifecycleCoordinatorV1();
	assert.equal(lifecycle.getPhase(), 'booting');
	assert.equal(lifecycle.admitRead('live-verified').ok, false);
	lifecycle.markCacheReady();
	assert.equal(lifecycle.getPhase(), 'cache-ready');
	assert.equal(lifecycle.getRetryAfterMs(), 500);
	assert.equal(lifecycle.admitRead('best-effort').ok, true);
	assert.equal(lifecycle.admitRead('live-verified').error?.code, 'live-settling');

	const releaseA = lifecycle.beginSettling();
	const releaseB = lifecycle.beginSettling();
	lifecycle.markReady();
	assert.equal(lifecycle.getPhase(), 'settling');
	releaseA();
	assert.equal(lifecycle.getPhase(), 'settling');
	releaseA();
	releaseB();
	assert.equal(lifecycle.getPhase(), 'ready');
	assert.equal(lifecycle.getRetryAfterMs(), undefined);
	assert.equal(lifecycle.admitWrite().ok, true);

	lifecycle.beginUnloading();
	assert.equal(lifecycle.getPhase(), 'unloading');
	assert.equal(lifecycle.getRetryAfterMs(), undefined);
	assert.equal(lifecycle.admitRead('best-effort').ok, false);
	assert.equal(lifecycle.admitWrite().ok, false);
	lifecycle.markReady();
	assert.equal(lifecycle.getPhase(), 'unloading');

	const failedStartup = new RuntimeLifecycleCoordinatorV1();
	failedStartup.recordError({
		contractVersion: 1,
		code: 'internal-error',
		reason: 'Synthetic startup freshness failure.',
		retryable: true,
		action: 'report-bug',
	});
	const releaseFailedStartup = failedStartup.beginSettling();
	failedStartup.markReady();
	releaseFailedStartup();
	assert.equal(failedStartup.getLastError()?.code, 'internal-error');
	assert.equal(failedStartup.admitRead('live-verified').ok, false);
	assert.equal(failedStartup.admitRead('best-effort').ok, false);
	assert.equal(failedStartup.admitWrite().ok, false);

	const componentErrors = new RuntimeLifecycleCoordinatorV1();
	componentErrors.recordError({
		contractVersion: 1,
		code: 'internal-error',
		reason: 'Component A failed.',
		retryable: true,
		action: 'report-bug',
	}, 'component-a');
	componentErrors.recordError({
		contractVersion: 1,
		code: 'live-settling',
		reason: 'Component B failed.',
		retryable: true,
		action: 'wait-and-retry',
	}, 'component-b');
	assert.equal(componentErrors.hasError('component-a'), true);
	componentErrors.clearError('component-a');
	assert.equal(componentErrors.hasError('component-a'), false);
	assert.equal(componentErrors.getLastError()?.reason, 'Component B failed.');

	const illegalTransition = new RuntimeLifecycleCoordinatorV1();
	illegalTransition.markReady();
	assert.equal(illegalTransition.getPhase(), 'booting');
	assert.equal(illegalTransition.getLastError()?.retryable, false);
}

async function testFrozenFacadeAndHealth(): Promise<void> {
	const lifecycle = new RuntimeLifecycleCoordinatorV1();
	let beforeHealthCalls = 0;
	const facade = createOperonAgentRuntimeFacadeV1(lifecycle, {
		beforeHealth: async () => {
			beforeHealthCalls += 1;
		},
		persistencePhase: () => 'idle',
		revision: () => undefined,
		transportDiagnostics: () => ({
			endpointKind: 'unix-domain-socket',
			securityBackend: 'posix-mode',
			persistentTransportAvailable: false,
			failureReason: 'persistent-read-server-starting',
		}),
	});
	assert.equal(Object.isFrozen(facade), true);
	assert.equal(Object.isFrozen(facade.system), true);
	assert.equal(Object.isFrozen(facade.catalog), true);
	assert.equal(facade.hasCapability('system.health'), true);
	assert.equal(facade.hasCapability('tasks.read'), false);
	assert.equal(facade.hasCapability('not-real'), false);
	const booting = await facade.system.health();
	assert.equal(beforeHealthCalls, 1);
	assert.equal(booting.lifecyclePhase, 'booting');
	assert.equal(booting.freshness.coherence, 'unverified');
	assert.equal(booting.retryAfterMs, 250);
	assert.equal(booting.admission.reads, false);
	assert.equal(
		facade.system.capabilities().find(item => item.id === 'tasks.read')?.availability,
		'contract-only',
	);
	const advertisedCapabilities = facade.system.capabilities();
	assert.deepEqual(
		advertisedCapabilities.filter(item => item.id.startsWith('tasks.adopt') || item.id.includes('identity-placeholders') || item.id === 'tasks.filter-query').map(item => item.id),
		['tasks.filter-query', 'tasks.create.identity-placeholders', 'tasks.adopt.preview', 'tasks.adopt.apply'],
	);
	assert.equal(decodeCapabilityAdvertisementsV1(advertisedCapabilities).ok, true, 'old V1 decoders must tolerate additive advertisement ids');
	const gatedCatalog = await facade.catalog.snapshot({
		contractVersion: 1,
		requestId: 'catalog-gated-001',
		kind: 'catalog',
		consistency: 'live-verified',
	});
	assert.equal(gatedCatalog.ok, false);
	assert.equal(gatedCatalog.ok ? undefined : gatedCatalog.error.code, 'capability-unavailable');
	const releaseStartup = lifecycle.beginSettling();
	lifecycle.markReady();
	releaseStartup();
	const ready = await facade.system.health();
	assert.equal(ready.lifecyclePhase, 'ready');
	assert.equal(ready.admission.reads, true);
	assert.equal(ready.admission.writes, true);
	assert.equal(ready.retryAfterMs, undefined);
	assert.deepEqual((await facade.system.diagnostics()).transport, {
		endpointKind: 'unix-domain-socket',
		securityBackend: 'posix-mode',
		persistentTransportAvailable: false,
		failureReason: 'persistent-read-server-starting',
	});
	lifecycle.recordError({
		contractVersion: 1,
		code: 'internal-error',
		reason: 'Synthetic fatal health state.',
		retryable: false,
		action: 'report-bug',
	});
	const failed = await facade.system.health();
	assert.equal(failed.ok, false);
	assert.equal(failed.freshness.coherence, 'unverified');
	assert.equal(failed.freshness.settled, false);
	lifecycle.clearError();
	const recovered = await facade.system.health();
	assert.equal(recovered.ok, true);
	assert.equal(recovered.freshness.coherence, 'verified');
	const beforeUnloadHealthCalls = beforeHealthCalls;
	lifecycle.beginUnloading();
	const unloading = await facade.system.health();
	assert.equal(unloading.lifecyclePhase, 'unloading');
	assert.equal(beforeHealthCalls, beforeUnloadHealthCalls);
	assert.equal(facade.hasCapability('system.health'), true);
	assert.equal(facade.hasCapability('system.capabilities'), false);

	const failingLifecycle = new RuntimeLifecycleCoordinatorV1();
	const failingFacade = createOperonAgentRuntimeFacadeV1(failingLifecycle, {
		beforeHealth: async () => {
			throw new Error('synthetic refresh failure');
		},
		persistencePhase: () => {
			throw new Error('synthetic persistence failure');
		},
		revision: async () => {
			throw new Error('synthetic revision failure');
		},
	});
	const degraded = await failingFacade.system.health();
	assert.equal(degraded.ok, false);
	assert.equal(degraded.lifecyclePhase, 'booting');
	assert.equal(degraded.v8PersistencePhase, 'recovery-required');
	assert.deepEqual(degraded.warnings, [], 'A failed health sample is not evidence of recovery');

	let healthReads = 0;
	let finishRecovery = false;
	let recovery: 'recovering' | 'review-required' | undefined = 'recovering';
	const recovering = createOperonAgentRuntimeFacadeV1(readyLifecycle(), {
		beforeHealth: async () => { healthReads++; },
		persistencePhase: () => recovery === 'review-required' ? 'recovery-required' : 'idle',
		indexRecoveryStatus: () => recovery,
		revision: () => {
			const snapshot = revision(1);
			if (recovery) snapshot.contextRevision.index.durable = { status: 'recovery-required' };
			if (finishRecovery) queueMicrotask(() => { recovery = undefined; });
			return snapshot;
		},
	});
	for (recovery of ['recovering', 'review-required', undefined] as const) {
		const sampled = await recovering.system.health();
		assert.ok(sampled.ok && sampled.admission.reads && sampled.admission.writes);
		assert.equal(sampled.retryAfterMs, undefined);
		assert.equal(sampled.freshness.coherence, recovery ? 'unverified' : 'verified');
		assert.equal(sampled.freshness.settled, !recovery);
		assert.deepEqual(sampled.warnings.map(item => item.code), recovery ? [`index-${recovery}`] : []);
		const diagnostics = await recovering.system.diagnostics(sampled);
		assert.deepEqual(diagnostics.warnings, sampled.warnings);
		assert.deepEqual(diagnostics.health, sampled);
	}
	assert.equal(healthReads, 3);
	await recovering.system.diagnostics();
	assert.equal(healthReads, 4, 'Standalone diagnostics must sample current health');

	recovery = 'recovering';
	finishRecovery = true;
	const finishing = await recovering.system.health();
	assert.equal(finishing.contextRevision?.index.durable.status, 'recovery-required');
	assert.equal(finishing.warnings[0]?.code, 'index-recovering', 'A synchronous health sample cannot span two index states');
	assert.equal((await recovering.system.health()).freshness.coherence, 'verified');

	const catalogLifecycle = readyLifecycle();
	let catalogCalls = 0;
	const availableCatalogFacade = createOperonAgentRuntimeFacadeV1(catalogLifecycle, {
		persistencePhase: () => 'idle',
		revision: () => revision(1),
		capabilityAvailability: capability => capability === 'catalog.read'
			? { availability: 'available' }
			: undefined,
		catalogSnapshot: async request => {
			catalogCalls += 1;
			return {
				contractVersion: 1,
				requestId: request.requestId,
				kind: 'catalog-result',
				ok: false,
				freshness: {
					source: 'live-runtime',
					coherence: 'verified',
					observedAt: '2026-07-23T12:00:00.000Z',
					settled: true,
				},
				warnings: [],
				error: {
					contractVersion: 1,
					code: 'projection-too-broad',
					reason: 'Synthetic catalog provider result.',
					retryable: false,
					action: 'narrow-request',
				},
			};
		},
	});
	assert.equal(availableCatalogFacade.hasCapability('catalog.read'), true);
	const catalogResult = await availableCatalogFacade.catalog.snapshot({
		contractVersion: 1,
		requestId: 'catalog-available-001',
		kind: 'catalog',
		consistency: 'live-verified',
	});
	assert.equal(catalogCalls, 1);
	assert.equal(catalogResult.requestId, 'catalog-available-001');
	const invalidCatalog = await availableCatalogFacade.catalog.snapshot({
		contractVersion: 1,
		requestId: 'invalid request id',
		kind: 'catalog',
		consistency: 'live-verified',
	});
	assert.equal(invalidCatalog.ok, false);
	assert.equal(invalidCatalog.ok ? undefined : invalidCatalog.error.code, 'invalid-request');
	assert.match(invalidCatalog.requestId, /^catalog-[A-Za-z0-9-]+$/u);
	assert.equal(catalogCalls, 1);
}

async function testHealthRevisionIsolationAndPerformance(): Promise<void> {
	const lifecycle = readyLifecycle();
	const sharedRevision = revision(3);
	const facade = createOperonAgentRuntimeFacadeV1(lifecycle, {
		persistencePhase: () => 'rebasing',
		revision: () => sharedRevision,
	});
	const first = await facade.system.health();
	assert.equal(first.ok, true);
	assert.equal(first.v8PersistencePhase, 'rebasing');
	assert.equal(first.freshness.coherence, 'verified');
	assert.equal(first.contextRevision?.index.ramGeneration, 3);
	if (first.contextRevision) first.contextRevision.index.ramGeneration = 99;
	assert.equal(sharedRevision.contextRevision.index.ramGeneration, 3);

	const timings: number[] = [];
	for (let index = 0; index < 50; index++) {
		const startedAt = performance.now();
		await facade.system.health();
		timings.push(performance.now() - startedAt);
	}
	timings.sort((left, right) => left - right);
	assert.ok(timings[Math.floor(timings.length * 0.95)]! < 25);
}

function testSettingsFingerprintBoundary(): void {
	const settings = createSettingsFixture();
	const baseline = computeContextSettingsFingerprintV1(settings);
	const uiOnly = {
		...settings,
		inlineRowWidth: 999,
		language: 'tr',
		reminderNoticeDurationSeconds: 60,
		reminderSoundFilePath: 'Sounds/notice.mp3',
	} as OperonSettings;
	assert.equal(computeContextSettingsFingerprintV1(uiOnly), baseline);

	const descriptionChange = createSettingsFixture();
	descriptionChange.pipelines[0].description = 'Changed agent guidance';
	assert.notEqual(computeContextSettingsFingerprintV1(descriptionChange), baseline);

	const customDescriptionChange = createSettingsFixture();
	customDescriptionChange.keyMappings[0].description = 'Changed custom field meaning';
	assert.notEqual(computeContextSettingsFingerprintV1(customDescriptionChange), baseline);

	const creationChange = createSettingsFixture();
	creationChange.fileTasksFolder = 'Another Tasks';
	assert.notEqual(computeContextSettingsFingerprintV1(creationChange), baseline);

	for (const [key, value] of [
		['manageDailyNotesWithOperon', true],
		['dailyNoteFormat', 'YYYY/MM/DD'],
		['dailyNoteTemplate', 'Templates/Runtime Daily.md'],
		['dailyNoteFolder', 'Runtime/Daily'],
	] as const) {
		const dailyCreationChange = createSettingsFixture();
		Object.assign(dailyCreationChange, { [key]: value });
		assert.notEqual(
			computeContextSettingsFingerprintV1(dailyCreationChange),
			baseline,
			`Runtime configured Daily target setting must invalidate the fingerprint: ${key}`,
		);
	}

	const policyChange = createSettingsFixture();
	policyChange.trackerSplitSessionsAtMidnight = true;
	assert.notEqual(computeContextSettingsFingerprintV1(policyChange), baseline);

	const reorderedExclusions = createSettingsFixture();
	reorderedExclusions.excludedFolders = [...reorderedExclusions.excludedFolders].reverse();
	assert.equal(computeContextSettingsFingerprintV1(reorderedExclusions), baseline);
}

function testSealedIndexRevision(): void {
	const sealed = new SealedIndexRevisionV1('session-a', { status: 'missing' });
	sealed.updateRamGeneration(3);
	sealed.sealDurableRevision({
		status: 'available',
		snapshotId: 'a'.repeat(64),
		committedAt: '2026-07-23T10:00:00.000Z',
	});
	assert.deepEqual(sealed.snapshot(), {
		sessionId: 'session-a',
		ramGeneration: 3,
		durable: {
			status: 'available',
			snapshotId: 'a'.repeat(64),
			committedAt: '2026-07-23T10:00:00.000Z',
		},
	});
	assert.throws(() => sealed.updateRamGeneration(2), /cannot move backwards/u);
}

async function testSingleFlightBarrier(): Promise<void> {
	const barrier = new SingleFlightRuntimeBarrierV1();
	let calls = 0;
	let release: (() => void) | undefined;
	const operation = (): Promise<void> => {
		calls += 1;
		return new Promise(resolve => {
			release = resolve;
		});
	};
	const first = barrier.run(operation);
	const second = barrier.run(operation);
	assert.equal(calls, 1);
	release?.();
	await Promise.all([first, second]);
	await barrier.run(async () => {
		calls += 1;
	});
	assert.equal(calls, 2);
}

async function testRuntimeSettlementBarrier(): Promise<void> {
	const lifecycle = readyLifecycle();
	const barrier = new RuntimeSettlementBarrierV1(
		lifecycle,
		'synthetic-component',
		'Synthetic component could not settle.',
	);
	barrier.ensure();
	const failedRun = barrier.current();
	assert.ok(failedRun);
	assert.equal(lifecycle.getPhase(), 'settling');
	barrier.settleIfIdle(false);
	assert.equal(barrier.current(), failedRun);
	barrier.recordFailure(new Error('/Users/private-vault/secret'));
	barrier.settleIfIdle(true);
	await assert.rejects(failedRun);
	assert.equal(lifecycle.hasError('synthetic-component'), true);
	assert.equal(lifecycle.getLastError()?.reason, 'Synthetic component could not settle.');

	barrier.ensure();
	const recoveredRun = barrier.current();
	assert.ok(recoveredRun);
	barrier.settleIfIdle(true);
	await recoveredRun;
	assert.equal(lifecycle.hasError('synthetic-component'), false);
	assert.equal(lifecycle.getPhase(), 'ready');

	barrier.ensure();
	const cancelledRun = barrier.current();
	assert.ok(cancelledRun);
	barrier.cancel(new Error('cancelled'));
	await assert.rejects(cancelledRun);
	assert.equal(barrier.current(), null);
}

async function testCoherentReadRetry(): Promise<void> {
	const lifecycle = readyLifecycle();
	let generation = 1;
	let reads = 0;
	let settles = 0;
	const coordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
		...runtimeTimingPorts(),
		refreshSettings: async () => undefined,
		settle: async () => {
			settles += 1;
		},
		sampleRevision: () => revision(generation),
	});
	const result = await coordinator.execute({
		minimumConsistency: 'live-verified',
		read: async () => {
			reads += 1;
			if (reads === 1) generation += 1;
			return `value-${reads}`;
		},
	});
	assert.equal(result.ok, true);
	if (!result.ok) return;
	assert.equal(result.attempts, 2);
	assert.equal(result.value, 'value-2');
	assert.equal(result.revision.contextRevision.index.ramGeneration, 2);
	assert.equal(settles, 2);
}

async function testCoherentReadJoinsActiveSettlement(): Promise<void> {
	const lifecycle = readyLifecycle();
	const release = lifecycle.beginSettling();
	const coordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
		...runtimeTimingPorts(),
		refreshSettings: async () => undefined,
		settle: async () => {
			release();
		},
		sampleRevision: () => revision(1),
	});
	const result = await coordinator.execute({
		minimumConsistency: 'live-verified',
		read: async () => 'settled',
	});
	assert.equal(result.ok, true);
	if (result.ok) assert.equal(result.value, 'settled');
}

async function testCoherentReadRecoversRetryableFreshness(): Promise<void> {
	const lifecycle = readyLifecycle();
	lifecycle.recordError({
		contractVersion: 1,
		code: 'internal-error',
		reason: 'Canonical settings were temporarily unreadable.',
		retryable: true,
		action: 'report-bug',
	}, 'settings-freshness');
	const coordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
		...runtimeTimingPorts(),
		refreshSettings: async () => {
			lifecycle.clearError('settings-freshness');
		},
		settle: async () => undefined,
		sampleRevision: () => revision(1),
	});
	const result = await coordinator.execute({
		minimumConsistency: 'live-verified',
		read: async () => 'recovered-without-health',
	});
	assert.equal(result.ok, true);
	if (result.ok) assert.equal(result.value, 'recovered-without-health');
}

async function testCoherentReadDetectsSettlementDuringProjection(): Promise<void> {
	const lifecycle = readyLifecycle();
	const settlement = { release: undefined as (() => void) | undefined };
	let reads = 0;
	const coordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
		...runtimeTimingPorts(),
		refreshSettings: async () => undefined,
		settle: async () => {
			settlement.release?.();
			settlement.release = undefined;
		},
		sampleRevision: () => revision(1),
	});
	const result = await coordinator.execute({
		minimumConsistency: 'live-verified',
		read: async () => {
			reads += 1;
			if (reads === 1) settlement.release = lifecycle.beginSettling();
			return `projection-${reads}`;
		},
	});
	assert.equal(result.ok, true);
	if (result.ok) {
		assert.equal(result.value, 'projection-2');
		assert.equal(result.attempts, 2);
	}
}

async function testCoherentReadSecondDrift(): Promise<void> {
	const lifecycle = readyLifecycle();
	let generation = 1;
	const coordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
		...runtimeTimingPorts(),
		refreshSettings: async () => undefined,
		settle: async () => undefined,
		sampleRevision: () => revision(generation),
	});
	const result = await coordinator.execute({
		minimumConsistency: 'live-verified',
		read: async () => {
			generation += 1;
			return 'discarded';
		},
	});
	assert.equal(result.ok, false);
	if (result.ok) return;
	assert.equal(result.error.code, 'live-settling');
	assert.equal(result.attempts, 2);
	assert.equal(result.warnings[0]?.code, 'runtime-revision-drift');
}

async function testRecoveryReadInterruption(): Promise<void> {
	for (const consistency of ['live-verified', 'best-effort'] as const) {
		for (const timing of ['before', 'during', 'second'] as const) {
			let reads = 0;
			let waits = 0;
			const coordinator = new RuntimeCoherentReadCoordinatorV1(readyLifecycle(), {
				...runtimeTimingPorts(),
				refreshSettings: async () => undefined,
				settle: async () => { waits++; },
				sampleRevision: () => revision(reads + 1),
			});
			const error = indexRecoveryErrorV1('recovering');
			const result = await coordinator.execute({
				minimumConsistency: consistency,
				readInterruption: () => {
					if (timing === 'second') return waits <= (consistency === 'live-verified' ? 1 : 0) ? 'settling' : error;
					return timing === 'before' || reads ? error : undefined;
				},
				read: async () => { reads++; return 'stale'; },
			});
			assert.ok(!result.ok);
			assert.deepEqual(result.error, error);
			assert.equal(reads, timing === 'during' ? 1 : 0);
			assert.equal(waits, Number(timing !== 'before' && consistency === 'live-verified') + Number(timing === 'second'));
		}
	}
}

async function testTransientReadSettlement(): Promise<void> {
	for (const consistency of ['best-effort', 'live-verified'] as const) {
		for (const timing of ['before', 'during', 'repeated'] as const) {
			let settling = timing !== 'during';
			let reads = 0;
			let waits = 0;
			const coordinator = new RuntimeCoherentReadCoordinatorV1(readyLifecycle(), {
				...runtimeTimingPorts(),
				refreshSettings: async () => undefined,
				settle: async () => {
					waits += 1;
					// A new event can arrive just after the verified pre-read barrier.
					if (consistency === 'best-effort' || waits > 1) settling = timing === 'repeated';
				},
				sampleRevision: () => revision(1),
			});
			const result = await coordinator.execute({
				minimumConsistency: consistency,
				readInterruption: () => settling ? 'settling' : undefined,
				read: async () => {
					reads += 1;
					if (timing === 'during' && reads === 1) settling = true;
					return `snapshot-${reads}`;
				},
			});
			assert.equal(result.attempts, 2, `${consistency}/${timing}`);
			assert.equal(waits, consistency === 'best-effort' ? 1 : 2);
			if (timing === 'repeated') {
				assert.equal(reads, 0, 'Never project partially settled RAM');
				assert.ok(!result.ok);
				assert.equal(result.error.code, 'live-settling');
				assert.equal(result.warnings.some(warning => warning.code === 'runtime-revision-drift'), false);
			} else {
				assert.ok(result.ok);
				assert.equal(result.value, timing === 'during' ? 'snapshot-2' : 'snapshot-1');
				assert.equal(reads, timing === 'during' ? 2 : 1);
			}
		}
	}
}

async function testTransientReadSettlementBoundaries(): Promise<void> {
	for (const mode of ['fallback', 'deadline', 'abort', 'unload'] as const) {
		const lifecycle = readyLifecycle();
		const controller = new AbortController();
		const timers = new Set<ReturnType<typeof setTimeout>>();
		const scheduledDelays: number[] = [];
		let reads = 0;
		let waits = 0;
		const coordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
			...runtimeTimingPorts(),
			setTimer: (callback, delay) => {
				scheduledDelays.push(delay);
				const handle = setTimeout(callback, delay);
				timers.add(handle);
				return handle;
			},
			clearTimer: handle => {
				clearTimeout(handle as ReturnType<typeof setTimeout>);
				timers.delete(handle as ReturnType<typeof setTimeout>);
			},
			refreshSettings: async () => undefined,
			settle: async () => {
				waits += 1;
				if (mode === 'unload') { lifecycle.beginUnloading(); return; }
				if (mode === 'abort') queueMicrotask(() => controller.abort());
				await new Promise<void>(() => undefined);
			},
			sampleRevision: () => revision(1),
		});
		const startedAt = Date.now();
		const result = await coordinator.execute({
			minimumConsistency: 'best-effort',
			...(mode === 'deadline' ? { deadlineAtMs: startedAt + 50 } : {}),
			signal: controller.signal,
			readInterruption: () => 'settling',
			read: async () => { reads += 1; return 'must not run'; },
		});
		assert.ok(!result.ok);
		assert.equal(result.error.code, mode === 'abort' ? 'invalid-request' : mode === 'unload' ? 'capability-unavailable' : 'live-settling');
		assert.equal(waits, 1);
		assert.equal(reads, 0);
		assert.equal(timers.size, 0, 'Every deadline/abort path clears its timer');
		assert.ok(scheduledDelays.length > 0);
		assert.ok(scheduledDelays.every(delay => delay <= (mode === 'deadline' ? 50 : 1_000)), 'Earlier caller deadline wins over the fallback cap');
		assert.ok(Date.now() - startedAt < 3_000, 'Missing caller deadline must still bound settlement');
	}
	console.log('Transient read settlement regressions passed: 10 scenarios');
}

async function testSettledReadPreservesConsistencyAndDeadline(): Promise<void> {
	for (const mode of ['revision-drift', 'caller-deadline', 'no-deadline'] as const) {
		let now = 0;
		let generation = 1;
		let settling = true;
		const coordinator = new RuntimeCoherentReadCoordinatorV1(readyLifecycle(), {
			...runtimeTimingPorts(), now: () => now,
			refreshSettings: async () => undefined,
			settle: async () => { settling = false; },
			sampleRevision: () => revision(generation),
		});
		const result = await coordinator.execute({
			minimumConsistency: 'best-effort',
			...(mode === 'caller-deadline' ? { deadlineAtMs: 10_000 } : {}),
			readInterruption: () => settling ? 'settling' : undefined,
			read: async () => {
				if (mode === 'revision-drift') generation += 1;
				else now = 1_500; // The new settlement budget must not shorten projection time.
				return 'settled-snapshot';
			},
		});
		assert.ok(result.ok, JSON.stringify(result));
		assert.equal(result.attempts, 2);
		assert.equal(result.value, 'settled-snapshot');
		assert.equal(result.warnings.some(warning => warning.code === 'runtime-revision-drift'), mode === 'revision-drift');
	}
	console.log('Settled read semantics regressions passed: 3 scenarios');
}

async function testBestEffortDrift(): Promise<void> {
	const lifecycle = new RuntimeLifecycleCoordinatorV1();
	lifecycle.markCacheReady();
	let generation = 1;
	const coordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
		...runtimeTimingPorts(),
		refreshSettings: async () => undefined,
		settle: async () => {
			throw new Error('best effort must not settle');
		},
		sampleRevision: () => revision(generation),
	});
	const result = await coordinator.execute({
		minimumConsistency: 'best-effort',
		read: async () => {
			generation += 1;
			return 'best-effort-value';
		},
	});
	assert.equal(result.ok, true);
	if (!result.ok) return;
	assert.equal(result.attempts, 1);
	assert.equal(result.warnings.some(item => item.code === 'runtime-not-settled'), true);
	assert.equal(result.warnings.some(item => item.code === 'runtime-revision-drift'), true);
}

async function testBestEffortReadmitsAfterRefresh(): Promise<void> {
	const lifecycle = readyLifecycle();
	const settlement = { release: undefined as (() => void) | undefined };
	const coordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
		...runtimeTimingPorts(),
		refreshSettings: async () => {
			settlement.release = lifecycle.beginSettling();
		},
		settle: async () => undefined,
		sampleRevision: () => revision(1),
	});
	const result = await coordinator.execute({
		minimumConsistency: 'best-effort',
		read: async () => 'best-effort-after-refresh',
	});
	assert.equal(result.ok, false);
	if (!result.ok) assert.equal(result.error.code, 'live-settling');
	settlement.release?.();
}

async function testProjectionIsolationAndPrivateErrors(): Promise<void> {
	const lifecycle = readyLifecycle();
	const internal = { nested: { count: 1 } };
	const isolatedCoordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
		...runtimeTimingPorts(),
		refreshSettings: async () => undefined,
		settle: async () => undefined,
		sampleRevision: () => revision(1),
	});
	const isolated = await isolatedCoordinator.execute({
		minimumConsistency: 'live-verified',
		read: async () => internal,
	});
	assert.equal(isolated.ok, true);
	if (isolated.ok) isolated.value.nested.count = 99;
	assert.equal(internal.nested.count, 1);

	const failingCoordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
		...runtimeTimingPorts(),
		refreshSettings: async () => undefined,
		settle: async () => {
			throw new Error('/Users/private-vault/Task secret');
		},
		sampleRevision: () => revision(1),
	});
	const failed = await failingCoordinator.execute({
		minimumConsistency: 'live-verified',
		read: async () => 'never',
	});
	assert.equal(failed.ok, false);
	if (!failed.ok) {
		assert.equal(failed.error.reason, 'Runtime freshness coordination failed.');
		assert.equal(failed.error.retryable, false);
		assert.equal(failed.error.action, 'report-bug');
		assert.equal(JSON.stringify(failed).includes('/Users/private-vault'), false);
		assert.equal(JSON.stringify(failed).includes('Task secret'), false);
	}
}

function testSavedFilterQueryDigest(): void {
	const filter = {
		id: 'fs_runtime_digest',
		name: 'Runtime digest',
		rootGroup: { id: 'group', logic: 'all' as const, children: [] },
		sorts: [],
		subgroupBy: undefined,
		subgroupOrder: undefined,
		matchLogic: 'all' as const,
		conditions: [],
		groupBy: undefined,
		groupOrder: undefined,
	};
	const compact = {
		id: filter.id,
		name: filter.name,
		rootGroup: filter.rootGroup,
		sorts: filter.sorts,
		matchLogic: filter.matchLogic,
		conditions: filter.conditions,
	};
	const weekDigests = (['monday', 'sunday', 'saturday'] as const).map(weekStart =>
		savedFilterQueryDigestV1(filter, undefined, weekStart));
	assert.equal(new Set(weekDigests).size, 3, 'prepared saved-filter queries distinguish each week-start preference');
	assert.equal(savedFilterQueryDigestV1(filter, undefined), savedFilterQueryDigestV1(compact, undefined));
	assert.notEqual(
		savedFilterQueryDigestV1(filter, undefined),
		savedFilterQueryDigestV1(filter, { kind: 'folder-tree', path: 'Stage7' }),
	);
}

async function testDeadlineAndAbort(): Promise<void> {
	const lifecycle = readyLifecycle();
	const coordinator = new RuntimeCoherentReadCoordinatorV1(lifecycle, {
		...runtimeTimingPorts(),
		refreshSettings: async () => undefined,
		settle: async () => undefined,
		sampleRevision: () => revision(1),
	});
	const expired = await coordinator.execute({
		minimumConsistency: 'live-verified',
		deadlineAtMs: Date.now() - 1,
		read: async () => 'never',
	});
	assert.equal(expired.ok, false);
	if (!expired.ok) assert.equal(expired.error.code, 'live-settling');

	const controller = new AbortController();
	controller.abort();
	const aborted = await coordinator.execute({
		minimumConsistency: 'live-verified',
		signal: controller.signal,
		read: async () => 'never',
	});
	assert.equal(aborted.ok, false);
	if (!aborted.ok) assert.equal(aborted.error.code, 'invalid-request');

	const duringRead = new AbortController();
	const pending = coordinator.execute({
		minimumConsistency: 'live-verified',
		deadlineAtMs: Date.now() + 1_000,
		signal: duringRead.signal,
		read: async () => new Promise<string>(() => undefined),
	});
	duringRead.abort();
	const cancelled = await pending;
	assert.equal(cancelled.ok, false);
	if (!cancelled.ok) assert.equal(cancelled.error.code, 'invalid-request');
}

async function testSettingsFreshnessCoordinator(): Promise<void> {
	let fingerprint = 'a';
	let reloads = 0;
	const stable = new RuntimeSettingsFreshnessCoordinatorV1({
		statFingerprint: async () => fingerprint,
		reload: async () => {
			reloads += 1;
			return { ok: true };
		},
	});
	assert.deepEqual(await stable.prime(), { ok: true, changed: false, reloadCount: 0 });
	assert.deepEqual(await stable.refresh(), { ok: true, changed: false, reloadCount: 0 });
	fingerprint = 'b';
	assert.deepEqual(await stable.refresh(), { ok: true, changed: true, reloadCount: 1 });
	assert.equal(reloads, 1);

	let driftingFingerprint = 'a';
	let driftReloads = 0;
	const oneFollowUp = new RuntimeSettingsFreshnessCoordinatorV1({
		statFingerprint: async () => driftingFingerprint,
		reload: async () => {
			driftReloads += 1;
			if (driftReloads === 1) driftingFingerprint = 'c';
			return { ok: true };
		},
	});
	await oneFollowUp.prime();
	driftingFingerprint = 'b';
	assert.deepEqual(await oneFollowUp.refresh(), { ok: true, changed: true, reloadCount: 2 });
	assert.equal(driftReloads, 2);

	let unstableFingerprint = 'a';
	let unstableReloads = 0;
	const unstable = new RuntimeSettingsFreshnessCoordinatorV1({
		statFingerprint: async () => unstableFingerprint,
		reload: async () => {
			unstableReloads += 1;
			unstableFingerprint = unstableReloads === 1 ? 'c' : 'd';
			return { ok: true };
		},
	});
	await unstable.prime();
	unstableFingerprint = 'b';
	const failed = await unstable.refresh();
	assert.equal(failed.ok, false);
	if (!failed.ok) {
		assert.equal(failed.error.code, 'live-settling');
		assert.equal(JSON.stringify(failed).includes('/Users/'), false);
	}
	assert.equal(unstableReloads, 2);

	let sharedFingerprint = 'a';
	let sharedReloads = 0;
	let releaseReload: (() => void) | undefined;
	const shared = new RuntimeSettingsFreshnessCoordinatorV1({
		statFingerprint: async () => sharedFingerprint,
		reload: async () => {
			sharedReloads += 1;
			await new Promise<void>(resolve => {
				releaseReload = resolve;
			});
			return { ok: true };
		},
	});
	await shared.prime();
	sharedFingerprint = 'b';
	const callers = Array.from({ length: 30 }, () => shared.refresh());
	await Promise.resolve();
	assert.equal(sharedReloads, 1);
	releaseReload?.();
	const results = await Promise.all(callers);
	assert.equal(results.length, 30);
	assert.equal(results.every(result => (
		result.ok && result.changed && result.reloadCount === 1
	)), true);
}

function readyLifecycle(): RuntimeLifecycleCoordinatorV1 {
	const lifecycle = new RuntimeLifecycleCoordinatorV1();
	const releaseStartup = lifecycle.beginSettling();
	lifecycle.markReady();
	releaseStartup();
	return lifecycle;
}

function runtimeTimingPorts(): {
	now(): number;
	setTimer(callback: () => void, delayMs: number): ReturnType<typeof setTimeout>;
	clearTimer(handle: unknown): void;
} {
	return {
		now: () => Date.now(),
		setTimer: (callback, delayMs) => setTimeout(callback, delayMs),
		clearTimer: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
	};
}

function revision(generation: number): RuntimeRevisionSnapshotV1 {
	return {
		contextRevision: {
			index: {
				sessionId: 'session-a',
				ramGeneration: generation,
				durable: { status: 'missing' },
			},
			settingsFingerprint: 'b'.repeat(64),
			pinnedGeneration: 0,
			activeTrackerGeneration: 0,
			repeatSeriesRevision: 1,
			projectSerialGeneration: 0,
			projectSerialSignature: '',
		},
		packageRevision: 'package-a',
	};
}

function createSettingsFixture(): OperonSettings {
	return {
		defaultPipelineName: 'Project',
		defaultPriority: 'A',
		pipelines: [{
			id: 'pl_project',
			name: 'Project',
			description: 'Project guidance',
			statuses: [{
				id: 'st_open',
				label: 'Open',
				color: '#111111',
				isFinished: false,
				isCancelled: false,
				isScheduledTarget: true,
				isTrackingTarget: false,
				propertyMapping: null,
			}],
		}],
		priorities: [{
			id: 'pr_a',
			label: 'A',
			color: '#ff0000',
			description: 'Important',
		}],
		keyMappings: [{
			canonicalKey: 'Customer',
			visiblePropertyName: 'Customer',
			type: 'text',
			sync: 'auto',
			enabled: true,
			isSystem: false,
			description: 'Customer name',
		}],
		excludedFolders: ['Archive', 'Templates'],
		filterSets: [],
		projectSerialScopes: [],
		taskDescriptionRequired: true,
		assigneesRequired: false,
		fileTasksFolder: 'Tasks',
		inlineTaskSaveMode: 'daily-notes',
		inlineTaskUseDailyNote: true,
		inlineTaskTargetFile: '',
		inlineTaskHeading: 'Tasks',
		fileTaskParentInlineTargetMode: 'default',
		fileTaskParentFileTargetMode: 'same-folder',
		inlineToFileTaskMovePlainCheckboxes: true,
		inlineTaskParentInlineTargetMode: 'below-parent',
		inlineTaskParentFileTargetMode: 'inside-parent-file',
		inlineTaskParentFileHeadingKeyword: 'Tasks',
		inlineTaskDailyNoteAddStartDate: true,
		inlineTaskDailyNoteAddScheduledDate: false,
		calendarInlineTaskHeading: 'Tasks',
		autoParentFileTask: true,
		autoParentLinkedFileSubtasks: true,
		childTaskInheritanceFields: ['status', 'priority'],
		childTaskInheritanceStatusPipelineSource: 'parent',
		taskCreatorDefaultToFileTask: false,
		taskCreatorDefaultFileTemplateId: null,
		fileTaskTemplateFolder: 'Templates',
		createDailyNotesAsOperonTask: false,
		defaultEstimateMinutes: 30,
		autoCompleteParentWhenAllChildrenTerminal: true,
		cascadeCancelToDescendants: false,
		newOccurrencePosition: 'below',
		fileTaskAutoArchiveEnabled: true,
		fileTaskArchiveFolder: 'Archive',
		fileTaskArchiveDelaySeconds: 5,
		fileTaskArchiveOnlyFromFileTasksFolder: true,
		fileRepeatDestination: 'same-folder',
		fileRepeatCustomFolder: '',
		estimateAutoReallocation: false,
		trackerSplitSessionsAtMidnight: false,
		reminderCatchUpWindowMinutes: 60,
		reminderAutoPinDueTasks: false,
		pinnedDockAutoPin: false,
		pinnedDockAutoUnpinFinished: true,
		inlineRowWidth: 720,
		language: 'en',
		reminderNoticeDurationSeconds: 15,
		reminderSoundFilePath: '',
	} as unknown as OperonSettings;
}
