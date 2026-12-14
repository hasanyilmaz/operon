import { TFolder, type Vault } from 'obsidian';

/** Callers validate the vault-relative path and retain ownership of the operation. */
export async function ensureVaultFolder(
	vault: Vault,
	folder: string,
	canMutate: () => boolean | Promise<boolean>,
): Promise<boolean> {
	if (!folder) return await canMutate();
	let path = '';
	for (const part of folder.split('/').filter(Boolean)) {
		path = path ? `${path}/${part}` : part;
		const existing = vault.getAbstractFileByPath(path);
		if (existing instanceof TFolder) continue;
		if (existing) throw new Error(`A file blocks the target folder: ${path}`);
		const permitted = canMutate();
		if (!(typeof permitted === 'boolean' ? permitted : await permitted)) return false;
		try {
			await vault.createFolder(path);
		} catch (error) {
			if (!(vault.getAbstractFileByPath(path) instanceof TFolder)) throw error;
		}
		if (!await canMutate()) return false;
	}
	return true;
}
