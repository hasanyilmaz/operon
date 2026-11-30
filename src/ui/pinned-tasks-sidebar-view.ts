import { ItemView, WorkspaceLeaf } from 'obsidian';
import { getPinnedTasksForDisplay } from '../core/pinned-task-query';
import { t } from '../core/i18n';
import type { OperonIndexer } from '../indexer/indexer';
import type { TimeTracker } from '../systems/time-tracker';
import type { PinnedCache } from '../storage/pinned-cache';
import type { ContextualMenuActionHandler } from '../core/contextual-menu-engine';
import type { OperonSettings } from '../types/settings';
import { bindPinnedTaskReorder, type PinnedTaskReorderController } from './pinned-task-reorder-interaction';
import { SidebarTaskRows } from './sidebar-task-rows';

export const PINNED_TASKS_SIDEBAR_VIEW_TYPE = 'operon-pinned-tasks-sidebar';

export interface PinnedTasksSidebarCallbacks {
	openTaskEditor: (operonId: string) => void;
	openTaskSource?: (operonId: string) => void | Promise<void>;
	cycleStatus: (operonId: string) => void | Promise<void>;
	onContextualAction?: ContextualMenuActionHandler;
	hasSubtasks?: (taskId: string) => boolean;
	toggleTimer: (taskId: string) => Promise<boolean>;
	replaceActiveManualOrder?: (orderedTaskIds: string[]) => Promise<void>;
}

export class PinnedTasksSidebarView extends ItemView {
	private readonly rows: SidebarTaskRows;
	private lastRenderSignature: string | null = null;
	private reorderController: PinnedTaskReorderController | null = null;

	constructor(
		leaf: WorkspaceLeaf,
		private indexer: OperonIndexer,
		private settings: OperonSettings,
		private timeTracker: TimeTracker,
		private callbacks: PinnedTasksSidebarCallbacks,
		private pinnedCache: PinnedCache,
	) {
		super(leaf);
		this.rows = new SidebarTaskRows(settings, 'pinnedTask', callbacks, id => indexer.getTask(id),
			id => pinnedCache.isPinned(id), id => timeTracker.isTimerRunning(id), id => pinnedCache.unpin(id));
	}

	getViewType(): string {
		return PINNED_TASKS_SIDEBAR_VIEW_TYPE;
	}

	getDisplayText(): string {
		return t('pinnedTasks', 'title');
	}

	getIcon(): string {
		return 'pin';
	}

	async onOpen(): Promise<void> {
		this.render();
	}

	async onClose(): Promise<void> {
		const reorderController = this.reorderController;
		this.reorderController = null;
		reorderController?.destroy();
	}

	markDirty(): void {
		this.lastRenderSignature = null;
	}

	render(): void {
		const container = this.contentEl;
		if (this.reorderController?.isActive()) return;
		const pinnedTasks = getPinnedTasksForDisplay(
			this.indexer,
			this.pinnedCache,
			this.settings.priorities,
			this.settings.pinnedTaskSortMode,
		);
		const activeTrackerId = this.timeTracker.getActiveOperonId();
		const signature = JSON.stringify([this.settings.language, pinnedTasks.map(task => task.operonId)]);
		if (signature === this.lastRenderSignature) {
			const rows = container.querySelectorAll<HTMLElement>('.operon-pinned-sidebar-row');
			pinnedTasks.forEach((task, index) => this.rows.update(rows[index], task, activeTrackerId));
			return;
		}
		this.lastRenderSignature = signature;

		const previousList = container.querySelector<HTMLElement>(':scope > .operon-pinned-sidebar-list');
		const previousListScrollLeft = previousList?.scrollLeft ?? 0;
		const previousListScrollTop = previousList?.scrollTop ?? 0;
		const previousReorderController = this.reorderController;
		this.reorderController = null;
		previousReorderController?.destroy();
		container.empty();
		container.addClass('operon-pinned-sidebar-view');

		if (pinnedTasks.length === 0) {
			container.createDiv({
				cls: 'operon-pinned-sidebar-empty',
				text: t('pinnedTasks', 'empty'),
			});
			return;
		}

		const list = container.createDiv('operon-pinned-sidebar-list');
		for (const task of pinnedTasks) {
			this.rows.create(list, task, activeTrackerId);
		}
		if (previousList) {
			const restoreScroll = (): void => {
				if (!list.isConnected || !container.contains(list)) return;
				list.scrollLeft = previousListScrollLeft;
				list.scrollTop = previousListScrollTop;
			};
			restoreScroll();
			const immediateScrollLeft = list.scrollLeft;
			const immediateScrollTop = list.scrollTop;
			list.ownerDocument.defaultView?.requestAnimationFrame(() => {
				if (!list.isConnected || !container.contains(list)) return;
				if (list.scrollLeft === immediateScrollLeft) list.scrollLeft = previousListScrollLeft;
				if (list.scrollTop === immediateScrollTop) list.scrollTop = previousListScrollTop;
			});
		}
		this.bindTaskReorder(list);
	}

	private isManualOrderEnabled(): boolean {
		return this.settings.pinnedTaskSortMode === 'manual'
			&& typeof this.callbacks.replaceActiveManualOrder === 'function';
	}

	private bindTaskReorder(list: HTMLElement): void {
		let controller: PinnedTaskReorderController;
		controller = bindPinnedTaskReorder(list, {
			itemSelector: '.operon-pinned-sidebar-row',
			getAxis: () => 'vertical',
			isEnabled: () => this.isManualOrderEnabled(),
			onCommit: async (orderedTaskIds) => {
				const replaceActiveManualOrder = this.callbacks.replaceActiveManualOrder;
				if (!replaceActiveManualOrder) return;
				await replaceActiveManualOrder(orderedTaskIds);
			},
			onSettled: () => {
				if (this.reorderController !== controller) return;
				this.markDirty();
				this.render();
			},
			enableTouch: true,
		});
		this.reorderController = controller;
	}

}
