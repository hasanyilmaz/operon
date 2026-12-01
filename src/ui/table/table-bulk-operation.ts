/** Result for each unique selected task, in the order submitted. */
export interface TableBulkOperationResult {
	readonly succeeded: readonly string[];
	readonly failed: readonly string[];
}

/**
 * Run mutations serially so that writers and task indexes are not raced against
 * themselves. A failed operation does not imply that earlier writes rolled back.
 */
export async function runTableBulkOperation(
	ids: Iterable<string>,
	mutate: (id: string) => Promise<boolean>,
): Promise<TableBulkOperationResult> {
	const succeeded: string[] = [];
	const failed: string[] = [];
	for (const id of new Set(ids)) {
		if (!id) continue;
		try {
			if (await mutate(id)) succeeded.push(id);
			else failed.push(id);
		} catch {
			failed.push(id);
		}
	}
	return { succeeded, failed };
}
