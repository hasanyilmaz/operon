export interface OperonReleaseNote {
	version: string;
	date: string;
	title?: string;
	showOnUpdate?: boolean;
	bannerUrl?: boolean | string;
	youtubeUrl?: string;
	body: string;
}

const OPERON_RAW_GITHUB_BASE_URL = 'https://raw.githubusercontent.com/hasanyilmaz/operon/main';
const RELEASE_NOTE_LIMIT = 5;

export const OPERON_RELEASE_NOTES: OperonReleaseNote[] = [
	{
		version: "4.11.3",
		date: "2026-12-24",
		title: "Operon 4.11.3 — More Reliable Task Sync and Recovery",
		showOnUpdate: true,
		bannerUrl: false,
		body: "This hotfix improves how Operon recovers after sync interruptions and makes task creation, editing, and deletion more reliable across devices and integrations.\n\n### Index recovery\n\n- **Automatic recovery** handles file timestamp differences and changes outside tasks more reliably after a restart.\n- Operon can finish recovery in the background when delayed notes arrive.\n- **Index diagnostics** explains what is preventing recovery and when manual repair may be needed. Make sure your notes have finished syncing before using **Repair**.\n\n### Agent Runtime fixes\n\n- **CLI and Developer API** integrations can distinguish temporary index updates from ongoing recovery and situations that need your attention.\n- Task creation follows your configured **Task Router** destination and uses the correct date for Daily and Weekly Notes.\n- Subtasks can be deleted without unlinking them first. Parent totals update automatically.\n- Completed operations can be verified without repeating the change or creating duplicate tasks.\n\n### Other fixes\n\n- Recurring tasks save correctly in Daily and Weekly Notes.\n- File Tasks with numeric IDs or quoted timestamps are handled more reliably.\n- Inline tasks with repeated hashtags, mixed tag formats, and custom text fields are recognized correctly. Editing notes or tracking time preserves existing tag fields. ([#393](https://github.com/hasanyilmaz/operon/issues/393))\n\n### Updated Docs\n\n- [[DOCS-054 Missing tasks|Missing Tasks]]\n- [[DOCS-091 Rebuild full index|Rebuild Full Index]]\n- [[DOCS-124 Troubleshooting and recovery|Troubleshooting and Recovery]]\n- [[DOCS-137 Daily and Weekly Notes|Daily and Weekly Notes]]\n- [[DOCS-122 Changing tasks safely|Changing Tasks Safely]]\n- And 2 more updated docs.",
	},
	{
		version: "4.11.2",
		date: "2026-12-23",
		title: "Operon 4.11.2 — Smarter Automations, Faster Editing",
		showOnUpdate: true,
		bannerUrl: false,
		body: "Automations now respond more precisely to task changes. Editing tasks is faster, especially in large vaults, and you can add tasks to collapsed Kanban cells without expanding them.\n\n### Smarter Automations\n\n- **Auto rules now watch their triggers.** Changing a task’s Scheduled date won’t cause a rule that watches Type to scan your tasks.\n- **Only newly matching tasks are processed.** For example, completing the last blocker of a task can trigger a rule that watches for unblocked tasks.\n- **Fewer unnecessary notifications.** Background checks stay quiet when task data is temporarily unavailable. Operon still reports conflicting edits and failed saves.\n- Task counts remain available in the automation editor during index recovery when verified task data is available.\n\n### A note about existing Auto rules\n\nEntering a rule’s Scope alone no longer triggers an automatic run. The task must start matching the trigger group.\n\nCreating or enabling an Auto rule, or changing its conditions or actions, still checks existing matches once. You can also use **Run** whenever you want to apply a rule to all current matches.\n\n### Faster task editing\n\n- Edit tasks with fewer delays between consecutive changes, particularly in large vaults.\n- Keep working while the optional **Full reindex on startup** runs in the background when a verified index is available.\n- Operon handles synced index changes more efficiently and recovers more reliably from interrupted sync operations.\n\n### Quick Add in collapsed Kanban cells\n\n- **Desktop:** Hover over a collapsed column or swimlane cell and click **+**.\n- **Mobile:** Tap the cell, then tap **+**.\n- Create a new task or pick an existing one without expanding the board. ([#376](https://github.com/hasanyilmaz/operon/issues/376))\n\n### Checkboxes and Kanban previews\n\n- The **Checkboxes** popover hides shared indentation while preserving nested levels and the original Markdown indentation. Checked items follow your theme’s strikethrough setting. ([#383](https://github.com/hasanyilmaz/operon/issues/383))\n- Kanban note previews render bullet lists and checkboxes with their nesting intact. Completed items appear crossed out. ([#385](https://github.com/hasanyilmaz/operon/issues/385))\n\n### Agent Runtime fixes\n\n- Single and batch task edits correctly update parent time estimates and expand parent date ranges when enabled.\n- Saving time entries no longer causes unnecessary delays during index refreshes.\n- Saving notes in excluded folders no longer interrupts paginated task queries or Finder searches. ([#382](https://github.com/hasanyilmaz/operon/issues/382))\n\n### Updated Docs\n\n- [[DOCS-156 Automations|Automations]]\n- [[DOCS-030 Kanban overview|Kanban Overview]]\n- [[DOCS-100 Mobile Kanban|Mobile Kanban]]\n- [[DOCS-017 Plain checkbox lists|Plain Checkbox Lists]]\n- [[DOCS-122 Changing tasks safely|Changing Tasks Safely]]\n- And 4 more updated docs.",
	},
	{
		version: "4.11.1",
		date: "2026-12-21",
		title: "Operon 4.11.1 — Safer Task Editing",
		showOnUpdate: true,
		bannerUrl: false,
		body: "Edit a task in the Task Editor and its Markdown source at the same time. Operon can now save compatible changes together, help you resolve conflicts, and keep unfinished edits available during your session.\n\n### Safer editing and saving\n\n- **Keep working without unnecessary interruptions.** If you change a task's priority in the editor while editing its note in Markdown, Operon can save both changes together.\n- **Resolve conflicts directly in Task Editor.** Compare your draft with the current source and choose **Use source** or **Use draft**. Other independent changes can still save.\n- **Recover unfinished edits.** Reopen the same task during your current session to review unsaved changes. Choose **Save** or **Discard**.\n\nUnsaved drafts are kept in memory only. Save or copy anything you want to keep before restarting Obsidian or reloading Operon.\n\n### Pinned tasks in Kanban\n\n- In a Kanban preset, choose **Automatic** sorting and add **Pinned** as your first sort rule.\n- Choose **Pinned first** or **Unpinned first**. Add another rule, such as **Priority** or **Due date**, to sort tasks within each group.\n- Available in both **Board sorting** and **Pipeline column sorting**. Manual ordering stays unchanged.\n\n### Smoother writing\n\n- Press **Shift+Enter** at the end of a bullet in Task Editor or Property Editor notes to continue the list at the same level, including nested lists. ([#377](https://github.com/hasanyilmaz/operon/issues/377))\n- Autosave preserves your cursor position, trailing spaces, and new lines while you type.\n- Description and Notes fields have more balanced spacing.\n\n### Fixes\n\n- **Scheduled** is editable again when a mapped text property contains a valid date. **Due** and **Scheduled** date pickers open more reliably.\n- **Toggle task completion** correctly reopens completed tasks. **Cycle task state** skips cancellation when a pipeline has no Cancelled status. ([#370](https://github.com/hasanyilmaz/operon/issues/370))\n- Failed date changes on **recurring tasks** no longer retry unexpectedly or leave future occurrences on the wrong schedule.\n- **File Task** edits and parent task updates preserve unrelated properties, comments, and line endings.\n- **Tables** preserve newer time values and unrelated multiline properties during edits.\n- Closing a pop-out window no longer leaves editor saves stuck or interrupts paginated **Agent Runtime** queries. ([#374](https://github.com/hasanyilmaz/operon/issues/374))\n\n### Updated Docs\n\n- [[DOCS-021 Task Editor|Task Editor]]\n- [[DOCS-154 Property Editor|Property Editor]]\n- [[DOCS-153 Kanban presets|Kanban Presets]]\n- [[DOCS-031 Kanban manual order|Kanban Manual Order]]\n- [[DOCS-090 Toggle task completion|Toggle Task Completion]]\n- And 5 more updated docs.",
	},
	{
		version: "4.11.0",
		date: "2026-12-16",
		title: "Operon 4.11.0 — Move File Tasks with Automations",
		showOnUpdate: true,
		bannerUrl: "https://raw.githubusercontent.com/hasanyilmaz/operon/0effe75cf959249e9d020b04b776395c23f709af/docs/media/MEDIA-DOCS-156-4.png",
		body: "When you start watching a series, one rule can move its note to your **Watching** folder, add the **watching** tag, and remove **waiting**.\n\n### Move file to\n\n- In **Settings → Operon → Tasks → Automations**, choose **Add Rule**. Set your **Scope** and **Triggers**, then choose **Actions → Move file to** and pick a folder.\n- Each rule can include one move. All actions in that rule apply only to **File Tasks**. Inline tasks stay in their note and move with it.\n- **Preview before you activate.** Click the count beside **Run** to review existing matches. Saving an active Auto rule can move those files immediately. After that, the rule runs once each time a file starts matching.\n- **Ask before moving files** defaults to **5**. If six files are ready to move, Operon asks before moving any of them. Choose **Always ask** or set a limit from **1** to **10**.\n\n### Task Router\n\n- **Pipeline Locations** and **Archive pipeline locations** still work, but both will be retired in a future release. Use **Automations** for new rules. When the same change triggers both, Automations takes priority.\n\n### Fixes\n\n- **Task Editor** and **Property Editor** can open again after a temporary sync delay without restarting Obsidian. While the index recovers, you can keep working in the source note.\n- In **Lightbox**, you can now use **+** to convert a checkbox to an Operon task, including when you choose **Show Source** in **Task Editor**.\n- **Operon Notify** can sync reminders when your local time matches UTC, including during winter in the UK. This fixes the **Invalid snapshot** error.\n\n### Updated Docs\n\n- [[DOCS-156 Automations|Automations]]\n- [[DOCS-136 Task Router|Task Router]]\n- [[DOCS-013 File tasks|File Tasks]]\n- [[DOCS-052 Completed task review|Completed Task Review]]\n- [[DOCS-054 Missing tasks|Missing Tasks]]\n- And 8 more updated docs."
	},
	{
		version: "4.10.1",
		date: "2026-12-11",
		title: "Operon 4.10.1",
		showOnUpdate: true,
		body: "### Improved\n\n- **Status Dock** returns to its saved position when you reopen Obsidian. Focus the drag handle and press **Home** to reset it.\n\n### Fixes\n\n- **Automation previews** show task counts once indexing finishes.\n- **Mark as done** works on File Tasks edited outside Operon, so recurring tasks can create their next occurrence. ([#356](https://github.com/hasanyilmaz/operon/issues/356))\n- **Reading View** keeps Markdown tables and interactive fields in place when note properties change. ([#360](https://github.com/hasanyilmaz/operon/issues/360))\n- **Lightbox** preserves the formatting of the first Markdown heading after note properties.\n\n### Updated Docs\n\n- [[DOCS-152 Status Dock|Status Dock]]\n- [[DOCS-156 Automations|Automations]]\n- [[DOCS-116 Reminders|Reminders]]\n- [[DOCS-021 Task Editor|Task Editor]]\n- [[DOCS-041 Task chips display and behavior|Task Chips]]\n- [[DOCS-134 Backup and restore settings|Backup and Restore Settings]]",
	},
	{
		version: "4.10.0",
		date: "2026-12-04",
		title: "Operon 4.10.0 — Mini Calendar Compact Mode",
		showOnUpdate: true,
		bannerUrl: "operon-4-10-0-minicalendar-compact.png",
		body: "See a week of open tasks in the sidebar, check what’s due or finished, and jump from a task straight to its card in an Excalidraw drawing.\n\n### Mini Calendar, one week at a time\n\n- **Turn on Compact mode** from the Mini Calendar header or settings. It shows one week above its open tasks, ordered by their earliest scheduled or due date.\n- **Hover over a day or week number** to see its tasks. The selection stays in place when you move down to the list. On touch screens, tap once to select and tap again to open the note.\n- Use the arrows to browse weeks or **Go to today** to return to today’s tasks. The full view has a cleaner grid and highlights the current week in **Continuous weeks**.\n\n### Task activity and note shortcuts\n\n- **Colored dots** mark days and weeks with overdue, late, today’s, or planned tasks. The optional **Info bar** shows totals for the selected day or week, including finished tasks. **Late** flags open timed tasks whose start time has already passed today.\n- Choose separate **Daily click behavior** and **Weekly click behavior** settings. Both offer **Source File (New Tab)** to open the note directly in Obsidian.\n- Choose **Saturday** under **Core → General → Language & Formats → Week start**. Calendars, date pickers, weekly filters, Gantt, and Weekly Notes follow the Saturday–Friday week.\n\n### Task editing and source navigation\n\n- **Task Editor** and **Property Editor** use the matching controls for supported **Auto** properties, including lists, checkboxes, and dates. **Additional → Add Property** leaves out fields already available in another active section.\n- **Open Source** opens an inline task’s Excalidraw drawing in a new tab. When exactly one Operon task card matches, the drawing centers on it at the existing zoom.\n\n### Fixes\n\n- Both editors recognize space-separated date and time values used by **Obsidian 1.16**.\n- Fixed Task Editor freezing with **Style Manager** enabled. ([#335](https://github.com/hasanyilmaz/operon/issues/335))\n- `plan apply` confirms File Task creation on the first attempt when the template uses `datetimeCreated: {{datetime}}`. ([#337](https://github.com/hasanyilmaz/operon/issues/337))\n\n### Updated Docs\n\n- [[DOCS-155 Mini Calendar|Mini Calendar]]\n- [[DOCS-137 Daily and Weekly Notes|Daily and Weekly Notes]]\n- [[DOCS-021 Task Editor|Task Editor]]\n- [[DOCS-154 Property Editor|Property Editor]]\n- [[DOCS-147 Excalidraw Task Cards|Excalidraw Task Cards]]\n- And 13 more updated docs.",
	},
	{
		version: "4.9.0",
		date: "2026-11-26",
		title: "Operon 4.9.0 — Automations and URI Finder",
		showOnUpdate: true,
		bannerUrl: "operon-4-9-0-automations.png",
		body: "Set up rules for the updates you make repeatedly, and open your saved views or run a rule directly from a shortcut.\n\n### Task Automations\n\n- In **Settings → Tasks → Automations**, choose which tasks are in **Scope**, when their **Triggers** match, and which **Actions** to apply. For example, a review rule can add a tag, raise the priority, and set a reminder in one run.\n- New rules start **Inactive**. Choose **Run** to apply a rule once, even while it’s inactive. Set it to **Auto** and **Active** to have it run after relevant changes.\n- **Date and Datetime actions** can use a relative day or a fixed date. Choose **Tomorrow · 14:45** to use the day after each run at 14:45 local time. Choose a day from the calendar or type a full date to use that same date every time.\n- **Preview the tasks that will change.** In the confirmation window, select a rule’s count to inspect its tasks, or select the total to see every affected task once. Confirmation defaults to **Always ask**, with an optional threshold based on that total.\n\n### Command Palette and URI Finder\n\n- Open saved **Table, Calendar, Kanban, and Filter** presets from the Command Palette. Saved automation rules have separate **Open** and **Run** commands.\n- In **Core → General → URI Finder**, search for a command and copy its vault-specific link. For example, save the **Open Task Creator** link as a Raycast Quicklink to start a task in that vault directly from Raycast.\n\n### Weekly planning and date filters\n\n- Set **Week start** in **Core → General → Language & Formats**. Weekly notes and the **this week**, **last week**, and **next week** filters follow your choice. If your week starts on Sunday, Sunday and the following Monday belong to the same weekly note.\n- Use **week is** and **week is not** to include or exclude dates by the week number shown in Mini Calendar. For a specific date, the filter picker now accepts phrases like `next Tuesday` alongside quick picks and calendar selection.\n\n### Kanban and everyday improvements\n\n- **Kanban columns and swimlanes** support grouping and moving cards with all six **Auto** property types: Text, List, Number, Checkbox, Date, and Datetime. Custom fields enabled for swimlanes appear in the picker again. If the Operon and Obsidian types conflict, Kanban shows both.\n- In **Task Router → Specific File**, enter `Logs` to collect inline tasks under a matching heading. Operon creates `## Logs` if needed. Leave the field empty to keep date-based headings.\n- In **Mini Calendar’s Continuous weeks** view, hover over a day to see its date in the header and highlight its week. Move the pointer away to return to the focused day. The sidebar also resizes more smoothly.\n- Timer controls in **Pinned Tasks** and the **Status Dock** stay steady when you switch tasks while a session is being saved.\n\n### New Docs\n\n- [[DOCS-156 Automations|Automations]]\n- [[DOCS-157 URI Finder|URI Finder]]\n\n### Updated Docs\n\n- [[DOCS-022 Command palette reference|Command Palette Reference]]\n- [[DOCS-073 Filter conditions and operators|Filter Conditions and Operators]]\n- [[DOCS-137 Daily and Weekly Notes|Daily and Weekly Notes]]\n- [[DOCS-074 Kanban swimlanes|Kanban Swimlanes]]\n- [[DOCS-155 Mini Calendar|Mini Calendar]]\n- And 17 more updated docs.",
	},
	{
		version: "4.8.0",
		date: "2026-11-18",
		title: "Mini Calendar and a Shared Editor Layout",
		showOnUpdate: true,
		bannerUrl: "operon-4-8-0-mini-calendar.png",
		body: "Open daily and weekly notes from a new sidebar, use the same layout for tasks and note properties, and look back at what you finished on a specific day.\n\n### Mini Calendar\n\n- Run **Open mini calendar** to open an independent sidebar. Select a day or week number to open its note. Missing notes are created using your existing settings and templates.\n- **Continuous weeks** fills the sidebar with scrollable weeks. Jump back to today to center its week, or choose **Month** for a fixed grid. On desktop, **Click behavior** lets you open the source, its editor, or both. On mobile, notes open in the regular Obsidian file view.\n\n### Task Editor and Property Editor\n\n- Run **Open current file’s Task / Property Editor** to open the matching editor for the active Markdown file. You can also convert an eligible note to an Operon File Task in the same Lightbox.\n- Use **Sections and Order** to create and arrange sections, assign properties, reorder commands, and choose shared property icons. Both editors use the same property controls. Clearing a value keeps the empty field available for later.\n\n### Date filters for daily notes\n\nReuse one saved filter across daily notes. Add `dateCompleted: 2026-11-11` below `filterId` to show tasks completed on that day. The date applies only to that block, and your saved filter stays unchanged. ([#338](https://github.com/hasanyilmaz/operon/issues/338))\n\n### Timer and Status Dock\n\n- **Start/stop timer** starts an unassigned FlowTime or TrackTime timer when idle, or stops the running timer. Assigned sessions save to the task. Unassigned time is discarded when stopped.\n- Enable **Stop timer when Obsidian quits** under **Tasks → Tracker → Tracking behavior** to save your running task session when Obsidian exits normally on desktop. This is off by default. ([#339](https://github.com/hasanyilmaz/operon/issues/339))\n- **Cmd-click** a Status Dock task card on macOS, or **Ctrl-click** on Windows or Linux, to open its source in a new tab.\n\n### Fixes\n\n- Recurring **File Tasks** carry Custom Key values into the next occurrence, including properties mapped after the series began. Fields configured to clear on repeat still start empty.\n- Updated development dependencies to address security audit findings.\n\n### New Docs\n\n- [[DOCS-155 Mini Calendar|Mini Calendar]]\n\n### Updated Docs\n\n- [[DOCS-021 Task Editor|Task Editor]]\n- [[DOCS-154 Property Editor|Property Editor]]\n- [[DOCS-083 Embed a filter in a note|Embed a filter in a note]]\n- [[DOCS-034 Time tracking|Time tracking]]\n- [[DOCS-152 Status Dock|Status Dock]]\n- And 19 more updated docs.",
	},
	{
		version: "4.7.0",
		date: "2026-11-12",
		title: "Property Editor and FlowTime in Status Dock",
		showOnUpdate: true,
		bannerUrl: "operon-4-7-0-status-dock-timer-dial.png",
		body: "Edit note properties beside your source and control FlowTime directly from the Status Dock.\n\n### Edit note properties in Lightbox\n\n- Open **Property Editor** beside a regular Markdown note. Edit properties in file order with Operon’s pickers, or use **Add Property**. Changes save automatically, and Operon flags conflicting edits.\n- When Operon’s **Core Quick Switcher** integration is active, click a result or press Enter to open the source and its editor by default. File Tasks use **Task Editor**, and regular notes use **Property Editor**. Choose another behavior under **Settings → Interface → Workspace Tweaks → Lightbox**.\n\n### Make the Status Dock yours\n\n- **Status Dock** has its own settings page under **Interface**. Show, hide, and reorder sections. The dock remembers your visibility preference across restarts.\n- Click the timer to switch between **TrackTime** and **FlowTime**. Drag the optional dial to adjust the shared FlowTime target from the dock or sidebar. The configured countdown sound can play with the sidebar closed.\n- Turn on **Show seconds** to see two-digit seconds without shifting hours or minutes. **Task Creator** stays available while the timer runs, and you can choose whether creating a task starts tracking it.\n\n### Everyday improvements and fixes\n\n- General **Date** properties use Operon’s embedded calendar and follow your week-start and week-number preferences.\n- Reuse a deleted **custom key** with a different type when only empty YAML values remain. Property names and their order are preserved.\n- Saved folder filters follow moves and renames when the destination is unambiguous. ([#321](https://github.com/hasanyilmaz/operon/issues/321))\n- **Table and Base** titles stay visible in Lightbox, preventing gaps caused by hover animations in Tables.\n- Fixed unexpected stale-context errors between consecutive Runtime writes. ([#245](https://github.com/hasanyilmaz/operon/issues/245))\n\n### New Docs\n\n- [[DOCS-154 Property Editor|Property Editor]]\n\n### Updated Docs\n\n- [[DOCS-151 Lightbox|Lightbox]]\n- [[DOCS-152 Status Dock|Status Dock]]\n- [[DOCS-035 FlowTime focus sessions|FlowTime]]\n- [[DOCS-098 Workspace Tweaks|Workspace Tweaks]]\n- [[DOCS-063 Date and time picker|Date and Time Picker]]\n- And 12 more updated docs.",
	},
	{
		version: "4.6.0",
		date: "2026-11-08",
		title: "File Task Titles and Everyday Fixes",
		showOnUpdate: true,
		bannerUrl: false,
		body: "Give File Tasks readable titles, choose when filenames follow them, and open tasks from filters without losing your place.\n\n### File Task titles and filenames\n\n- Turn on **File Task display titles** under **Settings → Operon → Tasks → File Tasks → Display**. Operon shows the mapped title property when it has a value and falls back to the filename otherwise.\n- Choose **Same as title**, **kebab-case**, or **snake_case** for filenames. When you edit a title later, Operon can keep the filename, ask before renaming, or rename it automatically.\n\n### Everyday fixes\n\n- Click a filter task’s description to open Task Editor over the list. **Cmd/Ctrl-click** opens the source in a focused tab. The shortcut also works on supported File Task wikilinks and dependency links.\n- On touch screens, **Task Pool** keeps search reachable when the keyboard opens. Hidden ribbon buttons stay hidden after restarting Obsidian.\n- File Task creation and template merging preserve YAML text values, including quotes, line breaks, and text lists. Reading View also avoids unnecessary refreshes of unrelated notes.\n\n### Runtime V1 and Developer API\n\n- **The Runtime V1 contract now includes File Task display titles and filename rules.** Integrations can create titled File Tasks and edit existing titles while keeping their file paths.\n- **Read creation settings, then preview and apply one Inline or File Task.** Operon resolves the destination and template, including Daily and Weekly Notes.\n- Standalone CLI support will follow in a separate update.\n\n### Updated Docs\n\n- [[DOCS-013 File tasks|File Tasks]]\n- [[DOCS-025 Filter View|Filter View]]\n- [[DOCS-148 Canvas and Excalidraw Task Pool|Task Pool for Canvas, Excalidraw, and Kanban]]\n- [[DOCS-118 Operon Agent Runtime overview|Operon Agent Runtime Overview]]\n- [[DOCS-131 Developer API reads and typed mutations|Developer API Reads and Typed Mutations]]\n- And 19 more updated docs.",
	},
	{
		version: "4.5.0",
		date: "2026-11-05",
		title: "Kanban Pools and a Customizable Status Dock",
		showOnUpdate: true,
		bannerUrl: "operon-4-5-0-kanban-pools-and-status-dock.png",
		body: "Move tasks into Kanban cells from a searchable pool, make the Status Dock your own, and see timer changes from another device without restarting Obsidian.\n\n### Plan directly from your Kanban pools\n\n- **Drag existing tasks from Task Pool into a cell.** Preview the fields that will change before dropping. List fields keep their existing values, and Manual cells use the position you choose.\n- **Drag a value from Property Value Pool onto one task card.** Update fields such as priority or assignee, including fields used to group the board. The pool stays open for your next change.\n- **Use both pools with a mouse or a long press on touch screens.** Pin both panels to keep them open side by side.\n\n### Make the Status Dock yours\n\n- **Show, hide, and reorder seven sections** under **Workspace Tweaks → Status Dock**, with separate controls for Ongoing and Upcoming Tasks.\n- **Open Pinned Tasks, Modified Tasks, and Session History from the Dock.** Click a session’s duration to edit it, or start a new timer for its task.\n- **Move the Dock while a list stays open.** Controls wrap onto a second row in narrow windows, and empty lists hide their icons.\n\n### Keep tracking across devices\n\n- **Active timers refresh when synced changes arrive.** FlowTime, TrackTime, and the Status Dock can pick up starts, stops, and task switches without an Obsidian restart.\n\n### Korean support and everyday fixes\n\n- **Korean (한국어)** is available as a downloadable interface language. Use English phrases for natural-language date input with Korean selected. Thanks to the [Korean translation contributors](https://github.com/hasanyilmaz/operon/pull/295).\n- **Mobile quick-create starts higher** to leave more room for bottom navigation. Your saved position is kept. ([#311](https://github.com/hasanyilmaz/operon/issues/311))\n- **Filter grouping and sorting pickers stay within view** in themes that previously clipped them. ([#312](https://github.com/hasanyilmaz/operon/issues/312))\n- **Task Creator switches property pickers without an unexpected discard prompt** and writes canonical keys to new inline tasks. Deleted, unused custom key names can be reused even with Obsidian’s Outline panel open.\n\n### Updated Docs\n\n- [[DOCS-030 Kanban overview|Kanban Overview]]\n- [[DOCS-148 Canvas and Excalidraw Task Pool|Task Pool for Canvas, Excalidraw, and Kanban]]\n- [[DOCS-145 Canvas and Excalidraw Property Value Pool|Property Value Pool for Canvas, Excalidraw, and Kanban]]\n- [[DOCS-152 Status Dock|Status Dock]]\n- [[DOCS-034 Time tracking|Time Tracking]]\n- And 15 more updated docs.",
	},
	{
		version: "4.4.0",
		date: "2026-10-30",
		title: "Operon 4.4.0 — Kanban Boards, Extended",
		showOnUpdate: true,
		bannerUrl: "operon-4-4-0-kanban-boards-extended.png",
		body: "Plan with more flexible Kanban boards, review today’s work from the Status Dock, and find missed recurring tasks more easily.\n\n### Kanban rebuilt around your workflow\n\n- **Choose independent properties for columns and swimlanes**, including custom keys and supported vault properties.\n- **Select the values you want and arrange their order**, or leave the selection empty to show all values. Preview scoped and board task counts while configuring your preset.\n- **Set column width and cell height for each preset.** Adjust them directly from the board with floating **−/+ controls**, or choose **No swimlanes** for a classic layout.\n- **Moving into a list group preserves existing values.** Tasks can appear in several matching cells while totals count each task only once.\n- **Large boards stay responsive**, preserve cell scroll positions, and continue scrolling through the board when a cell reaches its edge. Empty cells no longer display zero counts.\n\n### More within reach in the Status Dock\n\n- **Open Overdue and Today task lists directly from the dock.** Icons appear only when matching tasks exist. Lists show up to ten complete cards, with the nearest dates and times closest to the dock.\n- **Hover over a task to reveal Play/Stop**, and manage it without closing the list.\n- **Review your last recorded session in a temporary card.** Click the duration to edit it; the ten-second timeout pauses during interaction.\n- **Play/Stop controls time tracking without opening FlowTime.**\n\n### Clearer recurring-task dates\n\n- **Task Occurrence Date** joins filter conditions, sorting, and Table columns, helping you find missed recurring tasks by their stored occurrence dates.\n- **Repeat chips display the task’s occurrence date**, with the recurrence rule in the tooltip. Date icons follow Scheduled date colors, and Table cells open the rule picker when clicked.\n- **Repeat reference date remains separate** and is now available for filter sorting.\n\n### Smoother task editing\n\n- **Task Creator keeps populated field icons visible**, making selected properties easier to review.\n- **Custom Text and List pickers show existing values consistently** in Task Creator and Task Editor.\n- **Notes and chip pickers preserve rendered inline tasks** instead of exposing raw metadata.\n- **Task Editor checkbox popovers accept typing reliably**, and recurring File Tasks complete correctly from contextual menus.\n\n### New Docs\n\n- [[DOCS-153 Kanban presets|Kanban Presets]]\n\n### Updated Docs\n\n- [[DOCS-074 Kanban swimlanes|Kanban Swimlanes]]\n- [[DOCS-152 Status Dock|Status Dock]]\n- [[DOCS-033 Recurring tasks|Recurring Tasks]]\n- [[DOCS-073 Filter conditions and operators|Filter Conditions and Operators]]\n- [[DOCS-106 Table columns|Table Columns]]\n- And 31 more updated docs.",
	},
	{
		version: '4.3.0',
		date: '2026-10-26',
		title: 'Operon 4.3.0 — Status Dock',
		showOnUpdate: true,
		bannerUrl: 'operon-4-3-0-status-dock.png',
		body: `
Keep tracking, ongoing tasks, and what comes next within reach, with a new desktop Status Dock and smoother everyday interactions.

### Meet the Status Dock

- **Track time and manage breaks from one compact dock.** See multiple ongoing calendar tasks, your next upcoming task, and duplicate-ID warnings together.
- **Start tracking from a task’s icon**, or use Task Finder and Task Creator to choose your next task.
- **Drag the dock wherever you need it.** Use **Toggle status dock** from the command palette to show or hide it. It returns to its visible, centered position when Obsidian restarts.
- **Choose what task names open:** the source, Task Editor, or both.

### Create tasks, then choose what opens

- **Set separate opening preferences for File and Inline Tasks.** Choose Do Not Open, a source lightbox, source with Task Editor, Task Editor alone, or a focused/background source tab.
- **FlowTime and the dock share the same break state**, even when the FlowTime panel is closed. Choose or create a different task during or after a break and start tracking it directly.

### Smoother everyday work

- **Faster startup** avoids redundant processing of unchanged files while preserving tasks created or edited during startup.
- **Kanban moves stay visually stable**, with immediate sorted placement and fewer unnecessary refreshes.
- **Separate-window controls and source lightboxes work more consistently**, including pickers, tooltips, and Table search.
- **Lightbox controls appear on hover as soon as content is ready.**
- **Excalidraw text conversion lives in the side toolbar**, appearing when eligible text is selected.
- **Deleted, unused custom key names can be reused with another property type**, while existing values remain protected.

### New Docs

- [[DOCS-152 Status Dock|Status Dock]]

### Updated Docs

- [[DOCS-020 Task Creator|Task Creator]]
- [[DOCS-034 Time tracking|Time Tracking]]
- [[DOCS-035 FlowTime focus sessions|FlowTime]]
- [[DOCS-140 Upcoming Tasks|Upcoming Tasks]]
- [[DOCS-151 Lightbox|Lightbox]]
- And 9 more updated docs.
`.trim(),
	},
	{
		version: '4.2.0',
		date: '2026-10-23',
		title: 'Operon 4.2.0 — Task Editor and Source Files',
		showOnUpdate: true,
		bannerUrl: 'operon-4-2-0-task-editor-and-source-files.png',
		body: `
Edit tasks and their source side by side, choose how results open, and move through your work with fewer interruptions.

### Tasks and sources, together

- **Work with Task Editor and native Markdown in one desktop workspace.** Show or hide either panel without losing drafts, and return from nested previews to where you left off.
- **Choose left or right placement**, with matching lightbox controls. File tasks open with their source by default; Inline tasks start with Task Editor alone.
- **Choose Task Finder result behavior separately for File and Inline tasks:** Source File Only, Source File + Task Editor, or Task Editor Only.
- **Open Task Editor more responsively**, with native source preparation only when needed and eligible recently closed Markdown views reused for reopening.

### Smoother everyday work

- **Task Creator closes as soon as a valid submission starts**, while creation continues in the background.
- **Start and stop a task's timer from the same contextual action.** Only the currently tracked task shows Stop Timer.
- **Lightbox controls follow your selected side**, and Escape closes only the top level while menus and pickers keep priority.
- **Color and Subtasks controls stay accessible in narrow editors.** The color palette keeps its full layout, and Stats opens the standard Subtasks window.

### Reliability and polish

- **Custom keys retain their configured icons**, deleted unused fields stay out of property pickers, and eligible deleted names can be reused while existing data remains protected.
- **Task Editor and native source edits stay synchronized**, avoiding false conflict warnings while protecting YAML, shared buffers, and newer drafts.
- **Rich task-chip and read-only Notes tooltips avoid clipping**, including in short Dynamic File Task Filters.
- **Routine automatic notifications are quieter**, while manual results and existing save-error diagnostics remain available.

### Updated Docs

- [[DOCS-021 Task Editor|Task Editor]]
- [[DOCS-027 Task Finder|Task Finder]]
- [[DOCS-151 Lightbox|Lightbox]]
- [[DOCS-040 Custom keys|Custom Keys]]
- [[DOCS-020 Task Creator|Task Creator]]
- And 9 more updated docs.
`.trim(),
	},
	{
		version: '4.1.0',
		date: '2026-10-20',
		title: 'Operon 4.1.0 — Task Sources, Lightboxed',
		showOnUpdate: true,
		bannerUrl: 'operon-4-1-0-task-sources-lightboxed.png',
		body: `
Open links and task sources without leaving your workspace, with more control over previews and smoother everyday editing.

### A shared desktop lightbox

- **Preview and edit Markdown, Bases, and Operon Tables**, alongside web pages, images, PDFs, videos, and embedded YouTube playback. Table presets and Gantt remain available.
- **Follow links through nested previews** while preserving previous views and unfinished Description/Note drafts. Open the current content in a new tab, to the right, or below.
- **Adjust width and height visually.** Your preferred size is remembered separately for each content type in the current vault.
- **Choose your background dimming** in Workspace Tweaks or with the Moon/Sun controls. New users start at 50%; nested previews deepen gradually up to 90%. Existing preferences are preserved.

### Links and sources, consistently

- **Click supported links to preview**, Cmd/Ctrl-click to open an Obsidian tab, or middle-click web links to use your system browser.
- **Reach task sources from more places**, including the contextual menu, Session History, and Canvas/Excalidraw task cards. New Source actions appear on hover or keyboard focus; optional Source chips remain available separately.
- **Inline sources open with the caret after the description**, without selecting the task text.

### Planning and editing improvements

- **Navigate Calendar months and years** with a new picker and Go to today.
- **Use vault-local ICS calendars** and filter tasks by their Repeat reference date.
- **Edit properties more comfortably** with clearer Status, Priority, Text, and Repeat pickers, more consistent Table editing, and compact mobile controls.

### Reliability fixes

- Fixed Task Creator repeat changes not appearing immediately, certain missing Outlook events, and delayed Calendar controls.
- Reduced misleading settings warnings and unnecessary save blocking caused by backup conflicts.
- Corrected Dynamic File Task Filter placement, nested Inline cursor positioning, and hover feedback after closing Task Editor.

### New Docs

- [[DOCS-151 Lightbox|Lightbox]]

### Updated Docs

- [[DOCS-041 Task chips display and behavior|Task Chips]]
- [[DOCS-098 Workspace Tweaks|Workspace Tweaks]]
- [[DOCS-021 Task Editor|Task Editor]]
- [[DOCS-112 Table cells display and behavior|Table Cells]]
- [[DOCS-053 Time session history|Session History]]
- [[DOCS-048 External calendars|External Calendars]]
`.trim(),
	},
	{
		version: '4.0.1',
		date: '2026-10-14',
		title: 'Operon 4.0.1 — Bug Fixes',
		showOnUpdate: true,
		bannerUrl: false,
		body: `
This update fixes calendar timing, custom properties, and task conversion.

### Fixed

- **Calendar times stay exact.** Clicking or tapping a task no longer rounds its saved time. Intentional dragging still uses 15-minute steps.
- **Resizing preserves the opposite edge.** Changing a task’s start or end no longer shifts the time you left untouched.
- **Custom key types sync automatically.** Missing Obsidian type assignments are filled when a new key is saved and for existing keys at startup. Explicitly different types are preserved.
- **New custom keys appear in Additional** before their first use in a note.
- **Deleted custom keys no longer leave empty placeholders in Task Creator.** Properties supplied by templates or user selections remain available.
- **Inline-to-file conversion preserves longer filenames**, without Operon’s previous 100-character truncation.

### Improved

- Resolved Obsidian’s CSS and source-code lint warnings while preserving appearance and keyboard focus behavior.

### Updated Docs

- [[DOCS-019 Converting inline and file tasks|Converting Inline and File Tasks]]
- [[DOCS-021 Task Editor|Task Editor]]
- [[DOCS-029 Calendar presets and time grid|Calendar Presets and Time Grid]]
- [[DOCS-040 Custom keys|Custom Keys]]
- [[DOCS-115 File task property columns|Vault Properties]]
`.trim(),
	},
	{
		version: '4.0.0',
		date: '2026-10-14',
		title: 'Operon 4.0.0 — Unity',
		showOnUpdate: true,
		bannerUrl: 'operon-4-0-0-unity.png',
		body: `
Tasks, properties, and templates now work together more consistently—from creation and editing to tables and everyday navigation.

### Unified properties and faster tables

- **Vault Properties** join canonical and custom fields in Task Editor and standalone and embedded Tables, with editors suited to each property type.
- **Tasks and Vault Properties now share the persistent index.** The first launch automatically rebuilds the index; later launches load them together. No manual reindex is required.
- **Tables preserve unchanged rows during property updates**, without dimming the whole table. Preset switching also reuses verified property data.

### Templates and task creation

- **Inline Tasks now support templates**, with separate File and Inline defaults and optional last-used template preferences.
- **Task Creator previews template properties before creation**, including empty fields. Your edits and removals remain protected when changing templates or task modes.
- **Bulk-convert Tasks emoji tasks from selected files or folders**, with scanning, progress, cancellation, and recovery support. Checkbox conversion can optionally open Creator for review.
- **A calmer Creator** combines compact controls, improved discard handling, and better cursor placement. Fresh installations and explicit settings resets use simpler chip defaults; existing preferences are preserved.

### A renewed Task Editor

- **Customize desktop sections**, finish tasks directly from the header, and edit sessions by clicking their duration. Checkbox property icons now reflect their values.
- **The desktop layout adapts to phones and tablets.** The previous phone layout remains available in Settings. File Body stays available on desktop and tablet.
- **Description, notes, Additional, and File Body** have clearer grouping, controls, and editing behavior.

### Everyday improvements

- **Six Obsidian highlight colors** work across task views, Edit session, and Session History, with native color selection in supported Markdown editors.
- **Nested filters** use hierarchical group numbers and calmer controls. **Daily and Weekly Notes** management now lives in Task Router, while file-task creation options remain in File Tasks.
- **Dense inline-task notes scroll more smoothly.** Date/time editing, task conversion, default-priority handling, and Calendar/Kanban behavior also receive reliability improvements.

### New Docs

- [[DOCS-149 Tasks bulk conversion|Tasks Bulk Conversion]]
- [[DOCS-150 Using inline task templates|Using Inline Task Templates]]

### Updated Docs

- [[DOCS-018 Task properties|Task Properties]]
- [[DOCS-020 Task Creator|Task Creator]]
- [[DOCS-021 Task Editor|Task Editor]]
- [[DOCS-039 Key mappings|Key Mappings]]
- [[DOCS-073 Filter conditions and operators|Filter Conditions and Operators]]
- [[DOCS-109 Table presets|Table Presets]]
- [[DOCS-137 Daily and Weekly Notes|Daily and Weekly Notes]]
- And 36 more updated docs.
`.trim(),
	},
	{
		version: '3.12.0',
		date: '2026-10-06',
		title: 'Operon 3.12.0 — Tasks Meet Excalidraw',
		showOnUpdate: true,
		bannerUrl: 'operon-3-12-0-excalidraw-integration.png',
		body: `
Bring your tasks into Excalidraw alongside sketches, handwritten notes, and connected ideas. Create and edit real Operon tasks without leaving your drawing.

### New

- **Excalidraw task cards** bring editable task fields, images, and automatic card sizing into your drawings while keeping tasks in their Markdown sources.
- **Task Pool and Property Value Pool** let you add existing tasks and drag property values onto cards, sharing your Canvas favorites and shortcuts.
- **Drawing and card shortcuts** give you quick access to Task Creator, pools, timers, pinning, Task Editor, and task sources.
- **Create tasks inside drawings**, or turn a drawing into a file task using Operon’s existing creation and parent rules.
- **Convert selected drawing text into a task.** Task Creator uses the first line as the description and the remaining lines as notes, with parent and inheritance settings visible before creation.
- **Create a task from an arrow’s free end.** The starting task is preselected as parent, and the new card connects to the existing arrow.
- **Edit parent–child and blocking relationships** from the center of a selected arrow. Relationship indicators remain visible when the arrow is not selected, including active and resolved blocker colors.

### Improved

- **Separate default card widths** for embedded cards, Canvas, and Excalidraw. New Excalidraw cards default to 375 px; existing drawing cards keep their sizes.
- **Canvas text conversion** is now available from a button below the selected card.
- **Property Pool status changes** follow file-task pipeline folder rules, including Undo and Redo.

### Fixed

- Table settings saves are no longer unnecessarily blocked after a rejected settings write, and save failures no longer produce duplicate notifications.
- Property Pool edits work correctly for file tasks outside their configured pipeline folders.
- Task Pool results refresh after task changes.
- Failed-write recovery no longer replaces newer saved content with an older backup.
- Settings respond more smoothly while preserving control alignment and multiline editor layouts.

### New Docs

- [[DOCS-147 Excalidraw Task Cards|Excalidraw Task Cards]]
- [[DOCS-148 Canvas and Excalidraw Task Pool|Canvas and Excalidraw Task Pool]]

### Updated Docs

- [[DOCS-145 Canvas and Excalidraw Property Value Pool|Canvas and Excalidraw Property Value Pool]]
- [[DOCS-141 Canvas Task Cards|Canvas Task Cards]]
- [[DOCS-142 Embedded Task Cards|Embedded Task Cards]]
- [[DOCS-023 Create tasks from selected text|Create tasks from selected text]]
- [[DOCS-041 Task chips display and behavior|Task chips display and behavior]]
- And 12 more updated docs.
`.trim(),
	},
	{
		version: '3.11.0',
		date: '2026-10-01',
		title: 'Operon 3.11.0 — Settings, Reorganized',
		showOnUpdate: true,
		bannerUrl: false,
		body: `
I have mixed feelings about Obsidian’s new approach to settings, and I still prefer parts of the old layout.

But it’s time to move on. Rather than maintain two interfaces, I’ve focused on making Operon’s new settings as clear and useful as possible. Starting with this release, the legacy settings interface will no longer be available.

### Improved

- **Settings throughout Operon** now have clearer headings and groups, contextual help links, and more consistent controls and spacing. Dependent options appear only when relevant, making pages easier to navigate on narrow and wide screens.
- **Settings search** has been expanded and reorganized, with over **600 separate search targets** in the default configuration. Find settings, actions, and configurable items more easily, and jump directly to the relevant control or section. Coverage varies with your configuration.

### Changed

- Operon now requires **Obsidian 1.13.7 or newer** and uses its native Settings pages and search. The legacy Settings interface for older Obsidian versions has been removed.

### Updated Docs

**57 documents** have been updated to reflect the revised Settings layout, navigation, and behavior.

- [[DOCS-043 Settings search|Settings search]]
- [[DOCS-008 Essential settings to configure first|Essential settings to configure first]]
- [[DOCS-039 Key mappings|Key mappings]]
- [[DOCS-042 Contextual menu actions|Contextual menu actions]]
- [[DOCS-134 Backup and restore settings|Backup and restore settings]]
- And 52 more updated docs.
`.trim(),
	},
	{
		version: '3.10.2',
		date: '2026-09-28',
		title: 'Operon 3.10.2 — Inline Tasks and Everyday Fixes',
		showOnUpdate: true,
		bannerUrl: false,
		body: `
This update improves inline task placement, checkbox ownership, and task pools, with fixes for conversions and Calendar interactions.

### New

- **Convert Checkboxes in Selection to Operon Tasks** converts normal and supported Tasks emoji checkboxes while leaving other selected content unchanged and preserving task hierarchy.
- **Pinned tasks** are now available in Calendar and Canvas Task Pools. Five equal icon buttons keep all categories in one compact row, and pinned tasks appear regardless of status.
- **Keep existing inline tasks with their parent** is a new Task Router option, off by default. Changing a task’s parent, or editing it in a different file from its parent, moves the task and its own checkboxes while leaving subtasks in place.
- **Developer API checkbox ownership operations** let integrations explicitly use the new behavior for filtering, creation, adoption, relocation, and Inline-to-File conversion. Existing integrations keep their current behavior.

### Improved

- **Ask Every Time** uses a compact searchable destination picker, prioritizing the active file, parent location, two recent destinations, and frequently used files.
- **Checkbox-to-task conversion** uses the owning inline task as parent and preserves indentation and parent–child relationships. New or moved subtasks are placed after the parent’s checkbox block.

### Changed

- **Inline checkbox ownership** now covers only the uninterrupted checkbox block immediately below the task, including nested checkboxes. A blank line, heading, other text, or another task ends ownership. File Task coverage stays unchanged, and existing notes are not rewritten.

### Fixed

- **Calendar task icons** follow your selected pipeline or completion cycle instead of opening Task Editor. A busy state prevents rapid clicks from displaying an unsaved task state.
- **Inline ↔ File conversion** no longer leaves duplicate task content or reports misleading failures. Templates using Operon ID placeholders preserve parent–child links.
- **Location Picker** right-click actions copy coordinates and save the default center or zoom without closing the picker. Saved defaults are used on the next opening.

### Updated Docs

- [[DOCS-017 Plain checkbox lists|Plain checkbox lists]]
- [[DOCS-136 Task Router|Task Router]]
- [[DOCS-023 Create tasks from selected text|Create tasks from selected text]]
- [[DOCS-095 Calendar Task Pool|Calendar Task Pool]]
- [[DOCS-141 Canvas Task Cards|Canvas Task Cards]]
- And 15 more updated docs.
`.trim(),
	},
	{
		version: '3.10.1',
		date: '2026-09-26',
		title: 'Operon 3.10.1 — Tracked Time and Smoother Tables',
		showOnUpdate: true,
		bannerUrl: 'operon-tracked-time-filter.png',
		body: `
Review recorded time by period, edit sessions directly in tables, and scroll more smoothly through detailed task lists.

### New

- **Tracked time** filters tasks by session start date and shows only the selected period’s records and durations across filtered views.

### Improved

- **Duration and Trackers** cells show readable session chips, compact totals, and hover breakdowns. Edit a session from its chip or add time from empty cell space.
- **Duration sessions** follow earliest-to-latest start time. The **Show total / Show sessions** toggle has its own section in the column menu.
- **Trackers filters** focus on record counts and presence checks. Existing saved text-matching conditions keep working.
- **Tables scroll more smoothly**, with improved **horizontal scrolling** in wide tables and smoother scrolling in embedded views with long time-tracking histories.
- **Startup preparation** does less work for unchanged presets and files without existing tasks.

### Updated Docs

- [[DOCS-073 Filter conditions and operators|Filter conditions and operators]]
- [[DOCS-034 Time tracking|Time tracking]]
- [[DOCS-106 Table columns|Table columns]]
- [[DOCS-112 Table cells display and behavior|Table cells: display and behavior]]
- [[DOCS-111 Export a table|Export a table]]
- And 7 more updated docs.
`.trim(),
	},
	{
		version: '3.10.0',
		date: '2026-09-23',
		title: 'Operon 3.10.0 — Canvas Planning and Calendar Weeks',
		showOnUpdate: true,
		bannerUrl: 'operon-3-10-0-canvas-property-value-pool.png',
		body: `
Bring more of your planning onto Canvas: find and apply property values, organize tasks with rule-based groups, and navigate your calendar in full weeks.

### New

- **Canvas Property Value Pool** lets you search and favorite property values, organize shortcuts, and drag values onto tasks with change previews and Undo/Redo. Includes dates, reminders, media, adjustable panel sizing, and tablet support.
- **Operon Groups** organize Canvas tasks using property rules. Create groups from the Value Pool, apply rules by moving tasks into groups, and extend list rules by dragging in values. Edit group titles manually and keep priority/status colors connected to Settings.
- **Automatic group routing** moves existing task cards into matching groups when their values change. Cards without a suitable destination appear in **Group Mismatches**.
- **Calendar week** brings optional full-week navigation to Time Grid and Time Tracker Grid on desktop and tablet, respecting your week start and weekend visibility settings.

### Improved

- Canvas responds more smoothly when updating tasks and panning across cards.
- Relationship controls explain unavailable actions in a tooltip before you click.

### Fixed

- Valid Canvas parent–child links are no longer incorrectly rejected.

### New Docs

- [[DOCS-145 Canvas Property Value Pool|Canvas Property Value Pool]]
- [[DOCS-146 Operon Groups in Canvas|Operon Groups in Canvas]]
- [[DOCS-144 Supporting Operon|Supporting Operon]]

### Updated Docs

- [[DOCS-141 Canvas Task Cards|Canvas Task Cards]]
- [[DOCS-022 Command palette reference|Command palette reference]]
- [[DOCS-016 Parent and sub-tasks|Parent and sub-tasks]]
- [[DOCS-029 Calendar presets and time grid|Calendar presets and time grid]]
- [[DOCS-060 Calendar layout toolbar and sidebar|Calendar layout toolbar and sidebar]]
- [[DOCS-096 Mobile Calendar|Mobile Calendar]]
- [[DOCS-037 Pipelines and statuses|Pipelines and statuses]]
- [[DOCS-038 Task priorities|Task priorities]]
- [[DOCS-134 Backup and restore settings|Backup and restore settings]]
- And 4 more updated guides and reference pages.
`.trim(),
	},
	{
		version: '3.9.3',
		date: '2026-09-20',
		title: 'Operon 3.9.3 — Integration and Recurring Task Fixes',
		showOnUpdate: true,
		bannerUrl: false,
		body: `
This update restores integration controls, fixes recurring File Tasks, and makes Task Editor more comfortable in narrow windows.

### Improved

- **Task Editor** shows task controls first in narrow windows. File content opens automatically alongside them when at least 480 px is available for its panel. Unsaved text is preserved when resizing.

### Fixed

- **Developer API integrations** can once again be approved, rejected, and revoked from General settings and Settings Search. Security audit controls are also restored, with a readable layout in Obsidian 1.13 and later.
- **Recurring File Tasks** complete correctly when YAML color or icon values differ in formatting from their indexed values.
- **Task Creator** waits for fresh indexing and repeat-series registration when creating recurring File Tasks and file subtasks. Incomplete follow-up work is reported without creating the file again.
`.trim(),
	},
	{
		version: '3.9.2',
		date: '2026-09-18',
		title: 'Operon 3.9.2 — Faster Tables and Everyday Fixes',
		showOnUpdate: true,
		bannerUrl: false,
		body: `
This update restores smooth Table performance and fixes several everyday interactions across task creation, editing, Calendar, and Kanban.

### Improved

- **Tables** switch, scroll, and refresh faster, including large task collections.

### Fixed

- **Table visuals** keep unchanged Assignee photos, hovered row styling, and active-cell borders steady during task saves and timer updates.
- **Task Creator** now follows Escape behavior when its command is repeated, protecting unsaved drafts and preventing disrupted keyboard input.
- **Task Editor** immediately reflects checkbox popover saves while preserving unsaved body edits. Checkbox context menus and submenus appear above the popover.
- **Calendar Task Pool** supports dragging directly without an extra focus click.
- **Kanban** keeps the quick-add button centered in scrolled cells and closes the hover context menu when clicking a status icon moves the card to another column.
`.trim(),
	},
	{
		version: '3.9.1',
		date: '2026-09-15',
		title: 'Operon 3.9.1 — Settings Protection',
		showOnUpdate: true,
		bannerUrl: false,
		body: `
This update adds safeguards for your settings and keeps cleared parent task dates under your control.

### New

- **Automatic settings backups** preserve your existing settings before startup changes on version transitions. Operon keeps up to two backups in the background.

### Changed

- **Parent date expansion** now adjusts only dates already set on the parent. Clearing a start or due date keeps that field empty, even when automatic expansion is enabled.

### Fixed

- **Settings protection** stops saves when existing settings cannot be read reliably, have changed externally, or cannot be verified after saving.

### Removed

- **General settings** no longer show developer integration and security audit controls.
`.trim(),
	},
	{
		version: '3.9.0',
		date: '2026-09-15',
		title: 'Operon 3.9.0 — A Smoother Everyday Workflow',
		showOnUpdate: true,
		bannerUrl: 'operon-3-9-0-inline-subtask-indentation.png',
		body: `
Small improvements across task creation, planning, navigation, and everyday interactions make Operon more consistent and comfortable to use.

### New

- **Assignee images** bring person-note photos into task chips and Tables. Choose the source property in General Chip Settings; the usual icon remains when an image is unavailable.
- **Parent linking inheritance** can fill empty properties and add missing list values when linking an existing task to a parent. It is optional and off by default, and existing values stay intact.
- **Copy task wikilink** in Task Editor copies a ready-to-use link to an Inline or File Task.

### Improved

- **Inline subtasks** created beneath an inline parent now use native Markdown indentation across Live Preview, Reading View, and Source Mode. Existing tasks are not automatically reformatted.
- **Task pickers** suggest values from the most recently created task, then the most recently modified task with a different eligible value, followed by the most widely used values. This applies to Parent Task, Assignees, Tags, Contexts, Task Type, and custom list/text fields only when search is empty.
- **Links chips** open web pages in a desktop lightbox; Command/Ctrl-click opens a Web Viewer tab. Detailed Table links include icons and truncate long labels, while empty cell space still opens the picker.
- **Task chips and Tables** keep unchanged content, assignee images, and hover borders steady during saves and timer updates. This includes inline tasks, filters, and Task Wikilink Overlay Chips.
- **Calendar** keeps grids, cards, hover time indicators, and Task Pool results steady during background updates, with more consistent scrolling and touch interactions on mobile.
- **Filter controls** offer searchable filter selection in Table and Kanban, while preserving the preset’s other settings.
- **Task Editor and Reading View** have clearer time controls and more consistent action-button states. Context menus give long labels more room, and Canvas Task Pool supports arrow-key navigation and Enter selection.
- **Settings Search** finds File Tasks, Inline Tasks, and Task Router sections, including Daily and Weekly Notes. Italian translation has also been improved.

### Fixed

- The last icon-only chip in filter rows expands on hover when space is available; tooltips remain available in narrow rows.
- Kanban scrollbars stay steady when moving cards or changing task status.
- Releasing a drag inside Calendar Task Pool no longer schedules the task on a hidden grid day.
- Pasted links no longer show unrelated picker suggestions, so Enter adds the intended link and label.

### New Docs

- [[DOCS-143 How to show assignee images|How to show assignee images]]

### Updated Docs

- [[DOCS-016 Parent and sub-tasks|Parent and sub-tasks]]
- [[DOCS-021 Task Editor|Task Editor]]
- [[DOCS-041 Task chips display and behavior|Task chips display and behavior]]
- [[DOCS-062 Field pickers overview|Field pickers overview]]
- [[DOCS-112 Table cells display and behavior|Table cells display and behavior]]
- And 8 more updated guides.
`.trim(),
	},
	{
		version: '3.8.0',
		date: '2026-09-12',
		title: 'Operon 3.8.0 — Canvas and Embedded Task Cards',
		showOnUpdate: true,
		bannerUrl: 'operon-3-8-0-canvas-task-cards.png',
		body: `
Bring your tasks onto Canvas and into your notes, with smoother planning and more reliable everyday actions.

### New

- **Canvas Task Cards** bring interactive tasks to Canvas. Find work in the Canvas Task Pool, turn text cards into tasks, and build parent–child and blocking relationships independently of arrow direction. Customize card images, fields, progress, and actions while keeping each card connected to its source task.
- **Embedded Task Cards** place interactive tasks inside your notes. Copy an embed from Task Editor, choose its layout and text wrapping, and work with the same task from your project notes and dashboards.
- **Regenerate ID** helps repair incompatible Inline and File Task IDs. Tasks remain visible, and attempting an action offers ID regeneration or Cancel.

### Improved

- **Calendar** opens on local today at your configured starting hour. Once open, it keeps your working position while you switch Task Pool groups or timed layouts. Use Today whenever you want to refocus.
- **Media Lightbox** no longer shows a redundant URL tooltip when opening task images.

### Fixed

- **Calendar Task Pool and grid** stay steady during task saves and moves, without list flickering or a brief jump to midnight.
- **Due lane** drops follow your pointer and update only the Due date when you drop on the lane.
- **Mobile task actions** work reliably when completing recurring tasks, deleting tasks, converting Inline and File Tasks or plain checkboxes, and updating Gantt dependency dates.
- **Reading mode** renders inline tasks more reliably and refreshes their content as the task index becomes ready or changes.
- **Embedded filters** continue updating after document refreshes.

### New Docs

- [[DOCS-141 Canvas Task Cards|Canvas Task Cards]]
- [[DOCS-142 Embedded Task Cards|Embedded Task Cards]]

### Updated Docs

- [[DOCS-029 Calendar presets and time grid|Calendar presets and time grid]]
- [[DOCS-095 Calendar Task Pool|Calendar Task Pool]]
- [[DOCS-015 Task identity and operonId|Task identity and ID repair]]
- [[DOCS-041 Task chips display and behavior|Task chips and card controls]]
- [[DOCS-042 Contextual menu actions|Contextual menu actions]]
- And 12 more updated docs.
`.trim(),
	},
	{
		version: '3.7.0',
		date: '2026-09-08',
		title: "Operon 3.7.0 \u2014 Upcoming Tasks and Countdowns",
		showOnUpdate: true,
		bannerUrl: 'operon-3-7-0-upcoming-tasks.png',
		body: `
### New

- **Upcoming Tasks sidebar** brings Scheduled and Due tasks into daily groups, with countdowns, tracking controls, and configurable colors and contextual menus.
- **Upcoming task status bar** shows the next timed task. Click to start tracking, open the Task Editor, or jump to the task. Choose whether expired countdowns stay at zero or continue with the next task.
- **Countdown columns** bring remaining time to tables and embeds. Choose Earlier date, Scheduled, or Due, switch between compact and detailed formats, and hover for a live countdown with seconds.
- **Task icon click action** lets you follow the pipeline or cycle through Open, Finished, and Cancelled. The existing pipeline behavior remains the default.

### Improved

- **Contextual menus** stay open and update as task statuses change, preventing blinking during saves.

### New Docs

- [[DOCS-140 Upcoming Tasks|Upcoming Tasks]]

### Updated Docs

- [[DOCS-099 State Icons|Task icon behavior, icons, and colors]]
- [[DOCS-042 Contextual menu actions|Contextual menu actions]]
- [[DOCS-103 Task Wikilink Overlay|Task Wikilink Overlay]]
- [[DOCS-106 Table columns|Table columns and Countdown targets]]
- [[DOCS-112 Table cells display and behavior|Table cells, countdown formats, and tooltips]]
- And 6 more updated docs.
`.trim(),
	},

];

export function getLatestReleaseNotes(limit = RELEASE_NOTE_LIMIT): OperonReleaseNote[] {
	return OPERON_RELEASE_NOTES.slice(0, Math.max(0, limit));
}

export function getReleaseNotesForManualView(): OperonReleaseNote[] {
	return getLatestReleaseNotes();
}

export function getReleaseNotesForUpdate(lastShownVersion: string, currentVersion: string): OperonReleaseNote[] {
	if (!currentVersion) return [];
	const normalizedLastShown = lastShownVersion.trim();
	if (normalizedLastShown === currentVersion) return [];

	const candidates = OPERON_RELEASE_NOTES.filter(note =>
		compareVersions(note.version, currentVersion) <= 0
		&& note.showOnUpdate !== false);

	return candidates.slice(0, RELEASE_NOTE_LIMIT);
}

export function compareVersions(v1: string, v2: string): number {
	const parts1 = v1.split('.').map(part => Number.parseInt(part, 10));
	const parts2 = v2.split('.').map(part => Number.parseInt(part, 10));
	const length = Math.max(parts1.length, parts2.length);
	for (let i = 0; i < length; i += 1) {
		const a = Number.isFinite(parts1[i]) ? parts1[i] : 0;
		const b = Number.isFinite(parts2[i]) ? parts2[i] : 0;
		if (a > b) return 1;
		if (a < b) return -1;
	}
	return 0;
}

export function getReleaseBannerUrl(bannerUrl: boolean | string | undefined, version: string): string | null {
	if (!bannerUrl) return null;
	const rawSource = bannerUrl === true
		? `operon-${version.replace(/\./g, '-')}`
		: bannerUrl.trim();
	if (!rawSource) return null;
	if (/^https?:\/\//iu.test(rawSource)) return rawSource;
	const source = /\.[A-Za-z0-9]+$/u.test(rawSource) ? rawSource : `${rawSource}.jpg`;
	return `${OPERON_RAW_GITHUB_BASE_URL}/images/version-banners/${source}`;
}
