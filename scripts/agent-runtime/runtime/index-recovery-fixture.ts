import { randomUUID } from 'node:crypto';
import { createOperonAgentRuntimeFacadeV1 } from '../../../src/agent-runtime/runtime/facade';
import { indexRecoveryErrorV1 } from '../../../src/agent-runtime/runtime/index-recovery';
import { RuntimeLifecycleCoordinatorV1 } from '../../../src/agent-runtime/runtime/lifecycle';
import type { IndexRecoveryStatus } from '../../../src/indexer/indexer';

export function recoveryFixture() {
	const lifecycle = new RuntimeLifecycleCoordinatorV1();
	const release = lifecycle.beginSettling();
	lifecycle.markReady();
	release();
	const state = { status: 'recovering' as IndexRecoveryStatus, samples: 0 };
	const core = createOperonAgentRuntimeFacadeV1(lifecycle, {
		beforeHealth: async () => { state.samples++; },
		revision: () => undefined,
		persistencePhase: () => 'recovery-required',
		indexRecoveryStatus: () => state.status,
		capabilityAvailability: id => id === 'context.build' ? { availability: 'available' } : undefined,
		buildContext: async request => ({
			contractVersion: 1, requestId: request.requestId, kind: 'context-pack', ok: false,
			purpose: request.purpose, projection: request.projection, error: indexRecoveryErrorV1(state.status), warnings: [],
		}),
	});
	return { core, state };
}

export function creationRequest() {
	return {
		contractVersion: 1, requestId: randomUUID(), kind: 'context', purpose: 'creation',
		projection: 'creation-context', consistency: 'live-verified',
	} as const;
}
