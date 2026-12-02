import { ItemView, Notice, Platform, TFile, WorkspaceTabs, type App, type WorkspaceLeaf } from 'obsidian';
import { getCommunityPlugin } from '../core/obsidian-app';
import { getOwnerDocument, getOwnerWindow } from '../core/dom-compat';
import { findInlinePropertyTask } from '../core/inline-property-source';
import { t } from '../core/i18n';
import { isRecord } from '../core/unknown-value';
import type { IndexedTask } from '../types/fields';
import type { KeyMapping } from '../types/settings';
import { isExcalidrawTaskLink, readExcalidrawTaskView } from './excalidraw-task-bridge';
import { readExcalidrawMarkdownSections } from './excalidraw-markdown-source';
import { getLightboxOrigin, transferLightboxOpening } from './lightbox';
import { findLightboxOwnerLeaf, prepareLightboxTab } from './web-lightbox';

const pluginId = 'obsidian-excalidraw-plugin';
const viewType = 'excalidraw';
const sceneTimeoutMs = 5000;
const sceneCheckMs = 50;

export function findExcalidrawTaskSourceFile(app: App, task: IndexedTask): TFile | null {
 if (task.primary.format !== 'inline') return null;
 const plugin = getCommunityPlugin(app, pluginId);
 if (!isRecord(plugin) || plugin._loaded !== true) return null;
 const file = app.vault.getAbstractFileByPath(task.primary.filePath);
 if (!(file instanceof TFile) || file.extension !== 'md') return null;
 const drawing = /\.excalidraw\.md$/iu.test(file.path)
  || app.metadataCache.getFileCache(file)?.frontmatter?.['excalidraw-plugin'] !== undefined;
 return drawing ? file : null;
}

async function centerTaskCard(
 app: App, leaf: WorkspaceLeaf, file: TFile, taskId: string, isCurrent: () => boolean,
): Promise<void> {
 const nativeView = leaf.view;
 const doc = getOwnerDocument(nativeView.containerEl);
 const win = getOwnerWindow(nativeView.containerEl);
 const deadline = Date.now() + sceneTimeoutMs;
 let switchedAway = false;
 const subscription = app.workspace.on('active-leaf-change', active => { if (active !== leaf) switchedAway = true; });
 try {
  while (!switchedAway && nativeView.containerEl.isConnected && leaf.view === nativeView
   && nativeView.containerEl.ownerDocument === doc
   && app.workspace.getActiveViewOfType(ItemView) === nativeView && Date.now() < deadline) {
   const view = readExcalidrawTaskView(app, nativeView);
   if (view && view.file !== file) return;
   const api = view?.excalidrawAPI;
   if (view && api && view.isLoaded === true && !view.isClosingOrMigrating?.()) {
    const state = api.getAppState();
    if (state.width && state.height) {
     if (!isCurrent()) return;
     const matches = api.getSceneElements().filter(element => element.type === 'embeddable' && !element.isDeleted
      && isExcalidrawTaskLink(app, view, element.link, taskId));
     if (matches.length !== 1) return;
     const [element] = matches;
     const canSetViewport = typeof api.setViewport === 'function';
     if (!canSetViewport && typeof api.scrollToContent !== 'function') return;
     // Excalidraw may still schedule an initial fit after the canvas becomes visible.
     view.preventAutozoom?.();
     if (canSetViewport) api.setViewport?.({ target: element, fit: 'none' });
     else api.scrollToContent?.(element, { fitToContent: false });
     return;
    }
   }
   await new Promise<void>(resolve => { win.setTimeout(resolve, sceneCheckMs); });
  }
 } finally {
  app.workspace.offref(subscription);
 }
}

/** Return false when the task belongs on the regular Markdown source route. */
export async function openExcalidrawTaskSource(
 app: App, anchor: HTMLElement, task: IndexedTask, keyMappings: KeyMapping[], isCurrent: () => boolean,
 canOpen?: () => boolean,
): Promise<boolean> {
 const file = findExcalidrawTaskSourceFile(app, task);
 if (!file) return false;
 const path = file.path;
 const current = (): boolean => isCurrent() && file.path === path && app.vault.getAbstractFileByPath(path) === file;
 try {
  const content = await app.vault.read(file);
  if (!current() || canOpen?.() === false) return true;
  const body = content.slice(0, readExcalidrawMarkdownSections(content).bodyEnd);
  if (!findInlinePropertyTask(body, path, task.operonId, keyMappings)) {
   new Notice(t('notifications', 'excalidrawTaskUnavailable'));
   return true;
  }
  let destination: WorkspaceLeaf | undefined;
  const load = async (leaf: WorkspaceLeaf): Promise<void> => {
   destination = leaf;
   await leaf.setViewState({ type: viewType, state: { file: path }, active: false });
   await leaf.loadIfDeferred();
   if (!current() || canOpen?.() === false || leaf.view.getViewType() !== viewType) throw new Error('Drawing view unavailable');
  };
  if (Platform.isDesktopApp) {
   const doc = getOwnerDocument(anchor);
   const origin = getLightboxOrigin(anchor) ?? findLightboxOwnerLeaf(app, doc);
   const owner = origin ?? findLightboxOwnerLeaf(app, app.workspace.containerEl.ownerDocument);
   if (!owner) throw new Error('Drawing tab unavailable');
   const opened = await transferLightboxOpening(anchor, () => prepareLightboxTab(
    app, getOwnerDocument(owner.view.containerEl), load, 'tab', owner,
   ));
   if (!opened) return true;
  } else {
   const group = app.workspace.getMostRecentLeaf()?.parent;
   const owned = group instanceof WorkspaceTabs;
   const leaf = owned ? app.workspace.createLeafInParent(group, -1) : app.workspace.getLeaf('tab');
   try { await load(leaf); }
   catch (error) {
    if (owned) leaf.detach();
    throw error;
   }
   app.workspace.setActiveLeaf(leaf, { focus: true });
  }
  // Opening is useful even if the installed Excalidraw version cannot pan the scene.
  if (destination) void centerTaskCard(app, destination, file, task.operonId, current).catch(error => {
   console.debug('Operon: Excalidraw task centering unavailable', error);
  });
 } catch (error) {
  console.error('Operon: Excalidraw task source could not be opened', error);
  if (current() && canOpen?.() !== false) new Notice(t('notifications', 'excalidrawTaskUnavailable'));
 }
 return true;
}
