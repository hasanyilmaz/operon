import { TFile, TFolder, type App, type Vault } from 'obsidian';
import { isSafeVaultRelativePath, isVaultConfigPath } from '../core/vault-path-safety';
import { ensureVaultFolder } from './ensure-vault-folder';
import { renameCanonicalTableFileWithAcknowledgement } from './table-file-rename-acknowledgement';

export interface VaultFileMove {
	readonly file: TFile;
	/** Complete vault-relative path, including the final name and extension. */
	readonly destination: string;
}

type MoveBlock = 'invalid-path' | 'stale' | 'occupied' | 'conflict' | 'unchanged';
interface MoveEntry extends VaultFileMove {
	readonly source: string;
	readonly mtime: number;
	readonly size: number;
	status: 'ready' | MoveBlock;
}

export type PlannedVaultFileMove = Readonly<MoveEntry>;
export type VaultFileMoveResult =
	| { status: MoveBlock | 'cancelled' | 'moved' }
	| { status: 'failed' | 'uncertain'; error?: unknown };

function owns(vault: Vault, file: TFile, path: string): boolean {
	return file.path === path && vault.getAbstractFileByPath(path) === file;
}

function sameRevision(move: PlannedVaultFileMove, stat: TFile['stat']): boolean {
	return stat.mtime === move.mtime && stat.size === move.size;
}

export function isVaultMoveSourceCurrent(vault: Vault, move: PlannedVaultFileMove): boolean {
	return owns(vault, move.file, move.source) && sameRevision(move, move.file.stat);
}

function allowed(vault: Vault, { file, source, destination }: PlannedVaultFileMove): boolean {
	const valid = (path: string) => isSafeVaultRelativePath(path) && !isVaultConfigPath(path, vault.configDir);
	return file instanceof TFile && valid(source) && valid(destination);
}

function markConflict(move: MoveEntry): void {
	if (move.status === 'ready') move.status = 'conflict';
}

/** Inspect only the requested files and their ancestors. No writes or content reads. */
export function planVaultFileMoves(vault: Vault, requests: Iterable<VaultFileMove>): readonly PlannedVaultFileMove[] {
	const byFile = new Map<TFile, MoveEntry>();
	const destinations = new Map<string, MoveEntry>();
	for (const { file, destination } of requests) {
		const previous = byFile.get(file);
		if (previous?.destination === destination) continue;

		const source = file.path;
		const move: MoveEntry = {
			file, source, destination, mtime: file.stat?.mtime, size: file.stat?.size, status: 'ready',
		};
		// Record every target, even when the caller supplied conflicting requests for one source.
		if (previous) previous.status = move.status = 'conflict';
		else byFile.set(file, move);

		if (!allowed(vault, move)) {
			move.status = 'invalid-path';
			continue;
		}
		if (!owns(vault, file, source)) {
			move.status = 'stale';
			continue;
		}
		if (source === destination) move.status = 'unchanged';
		else if (vault.getAbstractFileByPath(destination)) move.status = 'occupied';

		const key = destination.toLowerCase();
		const other = destinations.get(key);
		if (other) {
			markConflict(other);
			markConflict(move);
		} else destinations.set(key, move);
	}

	// A folder required by one move cannot also become another move's file.
	for (const move of destinations.values()) {
		const path = move.destination;
		for (let i = path.indexOf('/'); i >= 0; i = path.indexOf('/', i + 1)) {
			const parent = path.slice(0, i);
			const other = destinations.get(parent.toLowerCase());
			if (other) {
				markConflict(other);
				markConflict(move);
			}
			if (move.status !== 'ready') continue;
			const node = vault.getAbstractFileByPath(parent);
			if (node && !(node instanceof TFolder)) move.status = 'occupied';
		}
	}
	return [...byFile.values()];
}

/** Apply one preflighted entry. The caller owns rule eligibility and the write permission. */
export async function applyVaultFileMove(
	app: Pick<App, 'vault' | 'fileManager'>,
	move: PlannedVaultFileMove,
	canCommit: () => boolean,
): Promise<VaultFileMoveResult> {
	const { vault } = app;
	const { file, source, destination, status } = move;
	if (status !== 'ready' && status !== 'unchanged') return { status };

	const blocked = () => {
		if (!canCommit()) return 'cancelled';
		if (!isVaultMoveSourceCurrent(vault, move)) return 'stale';
		if (source === destination) return 'unchanged';
		if (vault.getAbstractFileByPath(destination)) return 'occupied';
		return null;
	};
	const diskCurrent = async () => {
		const stat = await vault.adapter.stat(source);
		return stat?.type === 'file' && sameRevision(move, stat);
	};

	try {
		if (!allowed(vault, move)) return { status: 'invalid-path' };
		const initial = blocked();
		if (initial) return { status: initial };
		const folder = destination.substring(0, destination.lastIndexOf('/'));
		if (folder && !(vault.getAbstractFileByPath(folder) instanceof TFolder)) {
			if (!await diskCurrent()) return { status: 'stale' };
			if (!await ensureVaultFolder(vault, folder, () => !blocked())) {
				return { status: blocked() ?? 'cancelled' };
			}
		}

		// Sync or another writer can change disk state before the vault index catches up.
		const [current, occupied] = await Promise.all([diskCurrent(), vault.adapter.exists(destination)]);
		if (!current) return { status: 'stale' };
		if (occupied) return { status: 'occupied' };
		const lastCheck = blocked();
		if (lastCheck) return { status: lastCheck };
	} catch (error) {
		return { status: 'failed', error };
	}

	const result = await renameCanonicalTableFileWithAcknowledgement({
		previousPath: source, candidatePath: destination,
		renameCandidate: () => app.fileManager.renameFile(file, destination),
		getCurrentPath: () => file.path,
	});
	if (result.status === 'candidate' && owns(vault, file, destination)) return { status: 'moved' };
	if (result.status === 'previous' && owns(vault, file, source)) return { status: 'failed', error: result.renameError };
	return { status: 'uncertain', error: result.renameError };
}
