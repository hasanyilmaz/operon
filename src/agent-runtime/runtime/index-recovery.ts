import type { IndexRecoveryStatus } from '../../indexer/indexer';
import { structuredErrorV1, type FreshnessV1, type StructuredErrorV1 } from '../contracts/v1/primitives';

export function indexRecoveryErrorV1(status: IndexRecoveryStatus): StructuredErrorV1 {
	return status === 'recovering'
		? structuredErrorV1('index-recovering', 'Operon is recovering the task index automatically. Do not retry this request.')
		: structuredErrorV1('index-review-required', 'Check that sync has finished, then open Index diagnostics to review the task index.');
}

export function indexFailureFreshnessV1(freshness: FreshnessV1, error?: StructuredErrorV1): FreshnessV1 {
	return error?.code === 'index-recovering' || error?.code === 'index-review-required'
		? { ...freshness, coherence: 'unverified', settled: false }
		: freshness;
}
