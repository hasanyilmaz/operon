import { getTaskIconActionLabel } from '../core/task-icon-action';
import { getTaskDisplayTitle } from '../core/task-display-title';
import { setIcon } from 'obsidian';
import { asyncHandler } from '../core/async-action';
import { t } from '../core/i18n';
import { resolveTaskColorSourceForTask, resolveTaskStatusIconColorForTask } from '../core/task-color-source';
import { IndexedTask } from '../types/fields';
import { OperonSettings, resolveTaskDisplayIcon } from '../types/settings';
import { setAccessibleLabelWithoutTooltip } from './accessibility-label';
import { bindTaskContextualHoverMenu } from './contextual-hover-menu';
import { isTaskSourceOpenModifierClick } from './task-source-open-modifier';
import { renderCompactTaskMarkdown } from './compact-task-markdown-renderer';
import type { PinnedTasksSidebarCallbacks } from './pinned-tasks-sidebar-view';

let sidebarSequence = 0;

export class SidebarTaskRows {
	private readonly instance = ++sidebarSequence;

	constructor(
		private readonly settings: OperonSettings,
		private readonly surface: 'pinnedTask' | 'sidebarMiniCalendar',
		private readonly callbacks: PinnedTasksSidebarCallbacks,
		private readonly getTask: (id: string) => IndexedTask | undefined,
		private readonly isPinned: (id: string) => boolean,
		private readonly isTracking: (id: string) => boolean,
		private readonly unpin?: (id: string) => Promise<unknown>,
	) {}

	create(container: HTMLElement, task: IndexedTask, activeTrackerId: string | null): HTMLElement {
		const row = container.createDiv('operon-pinned-sidebar-row');
		row.dataset.operonPinnedTaskId = task.operonId;
		row.addEventListener('click', (event) => {
			if (isTaskSourceOpenModifierClick(event) && this.callbacks.openTaskSource) {
				event.preventDefault();
				event.stopPropagation();
				void Promise.resolve(this.callbacks.openTaskSource(task.operonId)).catch(error => {
					console.error('Operon: failed to open pinned sidebar task source', error);
				});
				return;
			}
			this.callbacks.openTaskEditor(task.operonId);
		});

		const statusBtn = row.createEl('button', {
			cls: `operon-pinned-status operon-pinned-sidebar-status operon-checkbox-${task.checkbox}`,
			attr: { type: 'button' },
		});
		statusBtn.addEventListener('click', asyncHandler('pinned sidebar status cycle failed', async (event) => {
			event.stopPropagation();
			await this.callbacks.cycleStatus(task.operonId);
		}));
		if (this.callbacks.onContextualAction) {
			bindTaskContextualHoverMenu(statusBtn, {
				surface: this.surface,
				menuKey: this.surface === 'sidebarMiniCalendar' ? `mini-calendar-${this.instance}:${task.operonId}` : undefined,
				taskId: task.operonId,
				getTask: () => this.getTask(task.operonId) ?? task,
				getSettings: () => this.settings,
				onAction: this.callbacks.onContextualAction,
				isPinned: () => this.isPinned(task.operonId),
				isTracking: () => this.isTracking(task.operonId),
				hasSubtasks: this.callbacks.hasSubtasks ? () => this.callbacks.hasSubtasks?.(task.operonId) === true : undefined,
			});
		}

		const description = row.createSpan('operon-pinned-sidebar-desc');
		description.setAttribute('role', 'button');
		description.setAttribute('tabindex', '0');
		description.addEventListener('keydown', (event: KeyboardEvent) => {
			if (event.key !== 'Enter' && event.key !== ' ') return;
			event.preventDefault();
			event.stopPropagation();
			this.callbacks.openTaskEditor(task.operonId);
		});

		const actions = row.createDiv('operon-pinned-sidebar-actions');
		if (this.unpin) {
			const unpinBtn = actions.createEl('button', {
				cls: 'operon-pinned-sidebar-action operon-pinned-sidebar-unpin',
				attr: { type: 'button' },
			});
			setIcon(unpinBtn, 'pin-off');
			setAccessibleLabelWithoutTooltip(unpinBtn, t('contextMenu', 'unpinTask'));
			unpinBtn.addEventListener('click', asyncHandler('pinned sidebar unpin failed', async (event) => {
				event.stopPropagation();
				await this.unpin?.(task.operonId);
			}));
		}

		const timerBtn = actions.createEl('button', {
			cls: 'operon-pinned-sidebar-action operon-pinned-sidebar-timer',
			attr: { type: 'button' },
		});
		this.update(row, task, activeTrackerId);
		timerBtn.addEventListener('click', asyncHandler('pinned sidebar timer toggle failed', async (event) => {
			event.stopPropagation();
			await this.callbacks.toggleTimer(task.operonId);
		}));
		return row;
	}

	update(row: HTMLElement, task: IndexedTask, activeTrackerId: string | null): void {
		row.draggable = this.surface === 'pinnedTask' && this.settings.pinnedTaskSortMode === 'manual' && !!this.callbacks.replaceActiveManualOrder;
		const title = getTaskDisplayTitle(task, this.settings.fileTaskDisplayTitleEnabled) || t('pinnedTasks', 'untitledTask');
		if (row.dataset.title !== title) {
			row.dataset.title = title;
			const description = row.querySelector<HTMLElement>('.operon-pinned-sidebar-desc')!;
			description.empty();
			renderCompactTaskMarkdown(description, { value: title, mode: 'visual-only' });
			setAccessibleLabelWithoutTooltip(description, t('tooltips', 'openTaskEditor'));
		}
		const icon = resolveTaskDisplayIcon(this.settings, task.fieldValues, task.checkbox);
		const iconColor = resolveTaskStatusIconColorForTask(task, this.settings) ?? '';
		const label = getTaskIconActionLabel(this.settings, task.checkbox);
		const status = JSON.stringify([task.checkbox, icon, iconColor, label]);
		if (row.dataset.status !== status) {
			row.dataset.status = status;
			const button = row.querySelector<HTMLButtonElement>('.operon-pinned-sidebar-status')!;
			button.className = `operon-pinned-status operon-pinned-sidebar-status operon-checkbox-${task.checkbox}`;
			button.style.color = iconColor;
			button.querySelector('svg')?.remove();
			setIcon(button, icon);
			setAccessibleLabelWithoutTooltip(button, label);
		}
		const color = resolveTaskColorSourceForTask(task, this.settings.pinnedDockColorSource, this.settings);
		const border = this.settings.pinnedDockColorSource === 'noColor' ? 'var(--background-modifier-border)' : color ?? '';
		if (row.dataset.border !== border) {
			row.dataset.border = border;
			row.style.setProperty('--operon-card-color', border);
			row.style.setProperty('--operon-pinned-sidebar-row-bg', color ? `color-mix(in srgb, ${color} 5%, transparent)` : '');
			row.style.setProperty('--operon-pinned-sidebar-row-hover-border', color ?? '');
		}
		const tracking = task.operonId === activeTrackerId;
		if (row.dataset.tracking !== String(tracking)) {
			row.dataset.tracking = String(tracking);
			row.toggleClass('operon-pinned-sidebar-row--tracking', tracking);
			const button = row.querySelector<HTMLButtonElement>('.operon-pinned-sidebar-timer')!;
			button.toggleClass('is-active', tracking);
			button.querySelector('svg')?.remove();
			setIcon(button, tracking ? 'square' : 'play');
			setAccessibleLabelWithoutTooltip(button, t('tooltips', tracking ? 'stopTimer' : 'startTimer'));
		}
	}

}
