# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Improved

- Operon can reuse a verified scan during index recovery and avoid repeated index writes when devices report different file times for the same tasks.
- **Index diagnostics** now explains when a recovery read timed out, part of the index is missing, or local notes differ from the index. **Repair** reminds you to finish syncing first.

### Fixed

- Fixed task creation staying unavailable after a restart when only text outside tasks or file times changed and all indexed task data still matched.
- Operon now notifies you once if the last automatic recovery check times out. If the matching notes arrive during that check, recovery can finish without waiting for you to switch back to Obsidian.
- Fixed misleading retry advice in the **CLI** and **Developer API**. They now tell you when Operon is recovering the task index automatically and when to check sync and open **Index diagnostics**.
- Fixed the **CLI** reporting an uncertain result after creating a task in a daily or weekly note. Checking the same plan now confirms a completed task without adding it again.
- Fixed **CLI** task creation rejecting your weekly note or using the wrong daily note. With plain `create`, Operon uses the scheduled date, then the start date, then the day you previewed the task. It links only a parent you specify.
- Fixed inline subtasks landing in a separate note when you create them together with a **File Task** and choose to save them inside it.
- Fixed the **CLI** and **Developer API** asking you to unlink a subtask before deleting it. One confirmation now removes the selected task and updates its parent totals when no other task depends on it.
- Fixed successful parent changes being reported as uncertain when saving a **File Task** changed the file time or moved the subtask to another line.
- Fixed **CLI** and **Developer API** reads failing when an inline task repeated a hashtag, mixed hashtags with tag fields or used custom text fields. ([#393](https://github.com/hasanyilmaz/operon/issues/393))
- Editing a note or tracking time now preserves inline tag fields, including those on parent tasks.
- Fixed the **CLI** and **Developer API** repeatedly asking you to retry when a **File Task** had an unquoted seven-digit `operonId` in YAML.

### Validation

- Passed 995 index sync checks and verified that four alternating device restarts caused no repeat index writes.
- Passed 5,381 local regression checks and verified recovery guidance in all 12 supported languages.
- Passed 41 native CLI transport tests and verified consistent recovery guidance across seven read operations.
- Passed 122 receipt and recovery tests. Each of 10 daily and weekly note scenarios produced one task write.
- Verified daily and weekly task creation in three time zones. A preview of 64 tasks in one note read that note once.
- Verified 12 parent and deletion scenarios in three time zones. Rechecking each completed plan caused no additional writes or index scans.
- Tested three tasks in Obsidian through the **CLI** and **Markdown**. Both workflows kept reminders intact during edits and restored the weekly note’s original task totals after deletion.
- Verified that queries over notes with 41 and 89 tasks completed in one attempt without reindexing unchanged notes.
- Verified that eight YAML task ID examples loaded on the first attempt and that replaying edits and time entries caused no duplicate writes.

## [4.11.2] - 2026-12-23

### Improved

- Add a task without expanding a **Kanban** column or swimlane. Hover over the cell on desktop or tap it on mobile, then select **+**. ([#376](https://github.com/hasanyilmaz/operon/issues/376))
- When Operon opens with a verified index, you can keep editing tasks while the optional full startup scan checks your notes.
- After you edit a task, Operon can check for synced changes without rereading the entire task index, reducing pauses between edits.
- Editing a task note now skips unnecessary timer and sidebar refreshes, so you can make consecutive edits with less delay.
- Operon prepares less index data when you edit a task, reducing pauses between changes in large vaults.
- **Agent task edits** finish faster. Operon reuses the latest scan of each updated note and checks again if its contents change during the save.
- **Auto** rules share checks for identical triggers and skip unrelated edits. For example, changing **Scheduled** no longer makes a rule that watches **Type** scan your tasks.

### Changed

- **Auto** acts only on tasks that start matching the trigger group and meet the rule’s **Scope**. This includes indirect changes, such as a task becoming unblocked when you finish its last blocker. Entering Scope alone no longer triggers a run.
- **Auto** checks existing matches once when you create an active rule, enable a rule, or save changes to its scope, triggers, or actions. Renaming a rule alone skips this check.
- When you open the vault, **Auto** checks current matches for relative date triggers, except in rules that move files. When the day changes, only newly matching tasks qualify, even if your device was asleep.

### Fixed

- Fixed an issue that could leave the task index stuck in recovery if a sync read stalled or a scheduled retry never ran.
- Saving a note in an excluded folder no longer interrupts agent searches or invalidates the next page of task results. ([#382](https://github.com/hasanyilmaz/operon/issues/382))
- Fixed a mobile **Kanban** issue where lifting your finger from **+** could hide the button before the task menu opened.
- Fixed a delay that could block further edits when an agent saved a time entry during an index refresh. Operon now checks only the related task hierarchy when calculating totals.
- Subtasks now count toward their parent's totals even if the parent ID has extra spaces around it in the note's properties.
- Fixed parent tasks keeping outdated time estimates and date ranges after an agent edited one or more subtasks. Date ranges expand only when automatic expansion is enabled.
- Fixed task counts showing **Could not calculate** in the automation editor while the task index was recovering, even when up-to-date task data was available.
- If the index is still updating a note needed for an **Auto** run, Operon waits and rechecks the affected tasks before making any changes.
- The **Checkboxes** popover hides shared indentation while keeping nested items aligned. Checking or renaming an item preserves the original tabs and spaces in your note. The first item also follows your theme’s strikethrough setting. ([#383](https://github.com/hasanyilmaz/operon/issues/383))
- Fixed **Kanban** note previews showing raw Markdown for bullet lists and checkboxes. Nested items keep their indentation, and checked items appear crossed out. ([#385](https://github.com/hasanyilmaz/operon/issues/385))

### Removed

- Removed unnecessary background **Auto** notices during task edits. Operon still alerts you to conflicting edits and failed saves.

### Validation

- Passed **5,378/5,378** local regression tests, **444/444** automation tests, and **242/242** Runtime mutation tests.
- Passed **712** index sync checks, including edits during startup scans and updates from another device.
- Passed **40/40** CLI transport tests and verified that task edit prechecks use the same read channel in development and production builds.

## [4.11.1] - 2026-12-21

### New

- In **Kanban** presets, use **Pinned** as the first rule in **Automatic** sorting to show pinned tasks first or last across the board or in individual pipeline columns. Other rules sort tasks within each group.

### Improved

- In all 12 languages, the **Cycle task state** setting now explains when the cycle skips Cancelled and how tasks return to the first open status.
- In **Task Editor** and **Property Editor** notes, press **Shift+Enter** at the end of a bullet to start another at the same level, including in nested lists. ([#377](https://github.com/hasanyilmaz/operon/issues/377))
- The **Task Editor** can save your changes alongside unsaved edits in an open Markdown note. If changes conflict, you can resolve them in the editor while unrelated fields still save. Unresolved edits stay available when you reopen the task during the same session.
- The **Task Editor** skips a vault-wide property scan when you remove only mapped properties.

### Fixed

- Fixed **Property Editor** saves getting stuck if you closed a Markdown pop-out while Obsidian was saving the note. The **Task Editor** also handles this case.
- Fixed a bug that could retry a rejected date change on a **recurring task** or leave future occurrences on the wrong schedule.
- Fixed **Task Editor** autosave removing a new line or trailing spaces while you were typing, which could move the cursor back to the previous line. ([#377](https://github.com/hasanyilmaz/operon/issues/377))
- Fixed **Agent Runtime** task queries and searches timing out after an Obsidian pop-out window closed when results spanned multiple pages. ([#374](https://github.com/hasanyilmaz/operon/issues/374))
- Fixed **Toggle task completion** getting stuck on Done or recording a cancellation when reopening a task. **Cycle task state** now skips cancellation when the pipeline has no Cancelled status. ([#370](https://github.com/hasanyilmaz/operon/issues/370))
- Fixed text sitting too close to the bottom of the **Task Editor**’s Description and Notes fields and the **Property Editor**’s Notes field.
- Fixed **Scheduled** appearing read-only in the **Task Editor** when a mapped text property held a valid date. If two properties map to Scheduled, the editor asks which one to keep.
- Fixed clicks on **Due** and **Scheduled** sometimes failing to open the date picker when the task refreshed.
- Fixed rapid edits in the **Task Editor** triggering false conflict warnings or overwriting newer property values.
- Fixed **File Task** edits and parent task updates that could change unrelated properties, comments, or line endings.
- Fixed **Tables** overwriting newer start or end times when moving a scheduled date. Editing a property also preserves multiline values in other fields.

### Validation

- Passed **5,353/5,353** local regression tests, **186/186** Task Editor tests, **672/672** Kanban tests, and **205/205** task status checks.
- Passed **216/216** text layout checks with the default Obsidian theme and Iridium, plus **24/24** task icon setting checks across 12 languages.

## [4.11.0] - 2026-12-16

### New

- The new **Move file to** action in **Automations** moves matching **File Tasks** to a folder you choose. For example, a single rule can archive completed tasks and update their properties. By default, Operon asks for confirmation before moving more than five files at once.

### Fixed

- Fixed an **Invalid snapshot** error that could prevent **Operon Notify** from syncing reminders when local time matched UTC, including in the UK during winter.
- Fixed an issue where the task index could fail to recover after a temporary sync delay. This could prevent notes from opening in the **Task Editor** or **Property Editor** until you restarted Obsidian.
- Fixed the **+** button so you can convert checkboxes to Operon tasks in **Lightbox**, including when you use **Show Source** in the **Task Editor**.

### Validation

- Passed **5,331/5,331** local regression tests.

## [4.10.1] - 2026-12-11

### Improved

- The **Status Dock** remembers where you move it and restores that position when Obsidian reopens. Focus the drag handle and press **Home** to return it to its default position.

### Fixed

- Fixed automation rule counters that sometimes stayed on **Could not calculate** after task indexing finished.
- Fixed **Mark as done** failing after a **File Task** was edited outside Operon, which could prevent the next occurrence in a recurring series. ([#356](https://github.com/hasanyilmaz/operon/issues/356))
- Fixed unnecessary **Reading View** redraws after note property changes, keeping Markdown tables and interactive fields in place. ([#360](https://github.com/hasanyilmaz/operon/issues/360))
- Fixed **Lightbox** rendering a Markdown heading immediately after note properties as body text.

### Security

- Updated the development dependencies `cross-spawn` to 7.1.2 and `minimatch` to 11.0.10 to address dependency audit findings.

### Validation

- Passed **5,326/5,326** local regression tests.

## [4.10.0] - 2026-12-04

### New

- The sidebar Mini Calendar’s **Compact mode** shows one week and its open tasks, ordered by their earliest scheduled or due date. Hover over a day or week number to update the header, task list, and Info bar. The selection stays active after the pointer leaves the grid. On touch screens, tap once to select and again to open the note. Use the arrows to browse weeks or **Go to today** to select today’s date. Compact mode is off by default. Toggle it in the header or Mini Calendar settings. Operon remembers the mode and keeps the header and Info bar in place when switching. Choose task row actions under **Action Visibility by Surface → Calendar → Sidebar Mini Calendar**.
- The **sidebar Mini Calendar** uses colored dots to mark overdue or late tasks, today’s tasks, and future scheduled tasks on days and week numbers. The **Info bar** shows totals for the displayed day or week, with finished tasks in the default pipeline’s completion color. Open timed tasks whose start time has passed today appear as **Late**. The Info bar is on by default and can be hidden in Mini Calendar settings.
- Choose **Saturday** under **Core → General → Language & Formats → Week start** to plan Saturday–Friday weeks in calendars, date pickers, Gantt, weekly filters, and weekly notes.

### Improved

- The full **sidebar Mini Calendar** removes idle cell borders and uses week numbers that are 15% smaller, with the underline removed. The outline marks today at rest and moves to the hovered day or week number. In **Continuous weeks**, the current week is brighter at rest. Hover over a day or week number to brighten its week, even across month boundaries. Hovering a week number shows its label in the header. The outline, header, and Info bar hold their preview across cell gaps. Leaving the grid restores the current week’s highlight without scrolling.
- Set separate **Daily click behavior** and **Weekly click behavior** in the **sidebar Mini Calendar** settings. Both offer **Source File (New Tab)** to open the note directly in an Obsidian tab. The previous single click setting applies to both on upgrade or when restoring an older settings backup.

- For tasks stored in an **Excalidraw** drawing, **Open Source** opens that drawing in a new tab. When it contains one matching Operon task card, the view centers on the card at its original zoom.

- Edit **Auto** properties in **Task Editor** and **Property Editor** with the matching picker for text, lists, numbers, checkboxes, dates, and datetimes. Both editors use your assigned property icons in search, rows, and headers. By default, checkbox headers show whether the value is checked, unchecked, or empty.

### Fixed

- Fixed **Task Editor** and **Property Editor** treating date and time values with a space separator as text or read-only, matching how **Obsidian 1.16** recognizes these values.
- **Additional → Add Property** now omits fields that are already available in another active section of **Task Editor** or **Property Editor**.
- `plan apply` now confirms **File Task** creation on the first attempt when the template uses `datetimeCreated: {{datetime}}`. ([#337](https://github.com/hasanyilmaz/operon/issues/337))
- Fixed a freeze when opening Task Editor with the **Style Manager** plugin enabled. ([#335](https://github.com/hasanyilmaz/operon/issues/335))

### Validation

- Passed **5,326/5,326** local regression tests.

## [4.9.0] - 2026-11-26

### New

- Build **automation rules** in **Settings → Tasks → Automations**. Use Scope and Triggers to choose the tasks, then select the Actions to apply. Rules start inactive. Choose **Run** for a one-time run, even on an inactive rule, or set a rule to **Auto** and **Active** to run it after relevant changes.
- Combine **automation actions** to set dates, manage reminders, update dependencies, or change recurrence in a single run. In **Date** and **Datetime** actions, relative suggestions such as **Tomorrow** resolve when the rule runs. For Datetime, the selected local time stays fixed. Picking a calendar day or typing a full date fixes the date for every run.
- **Automation previews and confirmations** show which tasks the actions will actually change. Confirmation defaults to **Always ask**, or you can set a threshold based on the number of distinct tasks. In the confirmation window, select a rule’s count or the overall total to preview those tasks in read-only mode.
- Open saved **Table, Calendar, Kanban, and Filter** presets from the Command Palette, or open and run saved automation rules. In **Core → General → URI Finder**, select a command and copy its vault-specific link to use in a note or an external launcher.
- Use **week is** and **week is not** to include or exclude dates and datetimes by the week number shown in the Mini Calendar (1–53).

### Improved

- **Kanban columns and swimlanes** support grouping and moving cards with all six **Auto** property types (Text, List, Number, Checkbox, Date, and Datetime).
- In **Task Router → Specific File**, enter a keyword such as `Logs` to add inline tasks under the first matching heading. Operon creates `## Logs` if no heading matches. Leave the keyword empty to keep grouping tasks by date.
- In **Filters**, enter a phrase such as `next Tuesday`, choose **Tomorrow**, or pick a calendar day to set a date condition.
- In the **Mini Calendar’s Continuous weeks** view, hover over a day to see its date in the header and highlight its week. When the pointer leaves, the calendar highlights the focused day again.

### Changed

- **Week start** is now in **Core → General → Language & Formats**. Weekly notes and the **this week**, **last week**, and **next week** filters follow this setting. With a Sunday start, Sunday opens the new week’s note, and tasks routed to that note still appear under their own day.

### Fixed

- Custom fields enabled for **Kanban swimlanes** appear in the picker again. If a custom field’s type conflicts with its assigned Obsidian property type, Kanban shows both types.
- Timer controls in **Pinned Tasks** and the **Status Dock** stay steady while a session is saved, including when switching from one task timer to another.
- In the **Mini Calendar’s Continuous weeks** view, compact sidebar tab icons respond smoothly to hovering, the calendar follows the pointer as you resize its panel, and the gaps above and below the calendar match.
- Creating a daily or weekly note from the **Mini Calendar** now opens the selected editor without a false task identity warning while indexing finishes.
- **Filters** now match timestamped tasks against the correct local calendar day. A task modified this morning appears under **Modified is today**, and **next month** and **last month** select the adjacent month even from the 31st.

### Validation

- Passed **268/268** focused automation tests and **5,317/5,317** local regression tests. Desktop checks verified task counts against actual changes to inline and file tasks, including bulk confirmation, conflicting actions, blocked tasks, and date-based rules.

## [4.8.0] - 2026-11-18

### New

- Reuse one saved filter across daily notes with **embedded filter dates**. Add a line such as `dateCompleted: 2026-11-11` below `filterId` to replace that field’s condition in the block, or add one if it’s missing. The saved filter stays unchanged. ([#338](https://github.com/hasanyilmaz/operon/issues/338))
- Added **Start/stop timer** to the command palette. Start FlowTime or TrackTime without assigning a task, or stop the running timer. Stopping a task timer saves its session to that task. Unassigned time is discarded when stopped.
- Use **Open mini calendar** to show a sidebar calendar with independent date navigation and quick access to daily and weekly notes. Missing notes use your existing note settings and templates. On desktop, **Settings → Calendar View → Mini Calendar → Click behavior** lets you open the source file, the matching **Task / Property Editor**, or both in a Lightbox. Mobile opens notes in the normal file view.
- **Mini Calendar** defaults to **Continuous weeks**, with scrollable weeks that fill the sidebar. Returning to today centers its week, and touch controls adapt on tablets and phones. The fixed header has balanced spacing, day and week numbers are centered in cells that scale with the panel width, and muted week numbers have no hover tooltip. The current month and centered week stay bright, with other days shown in a softer tone. Accented month labels replace the first day’s number. Choose **Month** under **View mode** for a fixed monthly layout.
- **Task Editor and Property Editor** share the same section layout across desktop, tablet, and phone. Use **Open current file’s Task / Property Editor** to open the active Markdown file’s matching editor in a Lightbox. The **Convert to Operon File Task** button has a neutral fill and border and converts eligible notes in the same Lightbox.
- Added **Stop timer when Obsidian quits** under **Tasks → Tracker → Tracking behavior**. Turn it on to save a running task’s FlowTime or TrackTime session at normal desktop exit. The setting is off by default. ([#339](https://github.com/hasanyilmaz/operon/issues/339))

### Improved

- **Cmd-click** a **Status Dock** task card on macOS, or **Ctrl-click** on Windows or Linux, to open its source file in a new tab. A regular click follows the dock's **Click behavior** setting.
- **Sections and Order** lets you create, hide, and reorder sections, remove eligible groups, assign and reorder properties, and reorder commands for both editors. Compact property rows have clearer controls and show mapped names and inline syntax, and the **Add Property** picker stays visible while scrolling. Property icons are shared across supported Operon views, including the icons for **Tags** and **Subtasks**. Changing a mapped icon here also updates **Key Mappings**.
- Both editors share **Notes** keyboard controls, section icon states, and **Add Property** names, type checks, and pickers. Fields mapped to **Contexts**, such as **Up**, accept legacy single links in the picker. Clearing a value preserves a blank, borderless row after reopening and keeps focus in place. The remove button appears on hover or keyboard focus. Native properties use their Obsidian type, fields without a declared type and values that cannot be edited safely stay read-only, and cancelling a new property picker leaves the note unchanged.

### Fixed

- Recurring **File Tasks** carry their **Custom Key** values into the next occurrence, even when a property is added to Custom Keys after the series starts. Properties configured to clear on repeat still start empty.

### Security

- Updated the development dependencies `fast-uri` to 3.1.9 and `minimatch` to 11.0.1 to address dependency audit findings.

### Validation

- Plugin checks, production build, and key Obsidian workflows passed, along with **5,315/5,315** local regression tests.

## [4.7.0] - 2026-11-12

### New

- Open **Property Editor** from **Show property editor** in a regular Markdown note’s Lightbox. Edit properties in file order with Operon’s pickers and **Add Property**. Autosave preserves unrelated edits and reports conflicts. The panel uses Task Editor’s layout preferences and keeps the note’s type.
- Added an optional **Time Tracker dial** to Status Dock, sized **0.5× to 1.5×** in 0.1× steps, with a soft backdrop for readability. Drag the dock or sidebar dial to adjust the shared FlowTime target. The dock dial centers over the running timer and hides while a task list or recent session card is open.
- The new **Lightbox** section under **Settings → Interface → Workspace Tweaks** groups background dimming and **Core Quick Switcher click behavior**. In Obsidian Desktop, click or press Enter to open the source Lightbox, the matching editor, or both. File Tasks use **Task Editor** and regular notes use **Property Editor**. **Source File + Task / Property Editor** is the default. Saved choices still apply, and **Use switcher default** restores Obsidian’s behavior. With Operon routing enabled, Tables and Bases open in the source Lightbox.

### Improved

- **Status Dock** has its own page below **Task Chips** in **Settings → Interface**. Use **General Settings** for visibility and click behavior and **Sections and Order** for layout. **Show Status Dock** and **Toggle status dock** share a preference that persists across restarts.
- **Task Creator** has its own section after Time Tracker by default and stays available while the timer runs. **Start timer when creating a task** controls automatic tracking. With it off, an unassigned timer prompts you to select a task.
- **Time Tracker**, **Ongoing Tasks**, and **Upcoming Tasks** show up to 35 characters per title. Dock sections wrap as needed and hidden sections collapse to keep spacing even.
- Switch between **TrackTime** and **FlowTime** from the dock timer, with the mode synced to the sidebar. Time Tracker groups Finder and break controls and centers elapsed time, remaining time, or overtime. **Show seconds** adds two-digit seconds without shifting hours or minutes.
- **Date** fields in Property Editor, Task Editor’s Additional section, and Operon Table use the built-in calendar with your week start and week number preferences. Selecting a day applies it immediately.

### Fixed

- Fixed unexpected `stale-context` errors between consecutive Runtime writes by letting pending index updates from each write finish before reporting success. ([#245](https://github.com/hasanyilmaz/operon/issues/245))
- Recreate a deleted **custom key** with a different type when only empty YAML values remain. Confirmed conversion preserves property names, order, and comments. **Clear** keeps its existing behavior and populated values remain protected.
- Saved folder filters follow unambiguous folder paths after a move or rename, keeping matching tasks visible. ([#321](https://github.com/hasanyilmaz/operon/issues/321))
- **FlowTime** plays the configured sound at the end of a work countdown, even with the sidebar closed.
- Fixed gaps caused by hover-animated titles in **Operon Table Lightboxes**. File titles stay visible in **Table and Base Lightboxes**.

### Validation

- Full local Plugin checks, production build, strict lint, release guard, and code review passed. Key workflows were verified in Obsidian.

## [4.6.0] - 2026-11-08

### New

- Added opt-in **File Task display titles** in Settings → Tasks → File Tasks, so tasks can show a readable title independently of their filename across task views, search, and the Canvas, Excalidraw, and Kanban Task Pools. Titles use the mapped `title` property and fall back to the filename when no valid title is available. ([#301](https://github.com/hasanyilmaz/operon/pull/301))
- Added **Same as title**, **kebab-case**, and **snake_case** filename formats for new File Tasks, with **Keep the filename**, **Ask**, or **Rename automatically** for later title edits. Display titles are off by default; enabling them or changing these settings does not rename existing files. Rename prompts preserve newer title edits made after saving.
- Added **File Task title support to Runtime and Developer API**, allowing integrations to read display titles, preview and create titled File Tasks, and edit existing titles while preserving their file paths.
- Added **settings-aware task creation to Runtime and Developer API**, so integrations can discover Inline Tasks, File Tasks, Task Router destinations, templates, and Daily/Weekly availability directly from Operon settings, then preview and create one task at a time. Operon resolves configured or explicit destinations, parent and pipeline placement, and Daily/Weekly note preparation. Previews show the target before anything is written; changed settings or sources require a fresh preview.
- Added **template-aware creation for integrations**, with the default template, a selected template, or no template, including native properties and explanations for skipped fields. Inline templates contribute properties without copying their note body. Failed creation can be recovered through the same operation; newly registered property definitions are retained and reported if task writes are rolled back.

These Runtime and Developer API additions do not include a standalone CLI update.

### Fixed

- Fixed **text-field editors** closing over newer edits made while an earlier save was still completing.
- Fixed **Task Pool layout on touch-capable devices** when the on-screen keyboard opens: the panel can move higher while its header and search stay in place and the task list remains scrollable. Very short viewports keep the focused search field accessible. Applies to Excalidraw, Canvas, and Kanban.
- Fixed hidden **Operon ribbon buttons** reappearing after restarting Obsidian, preserving visibility choices made in Obsidian’s ribbon menu. ([#324](https://github.com/hasanyilmaz/operon/issues/324))
- Fixed **File Task YAML text** being interpreted as numbers or booleans, or losing quotes, backslashes, line breaks, and text-list values during creation and template merging. Unrelated properties, field order, and note content are preserved. ([#300](https://github.com/hasanyilmaz/operon/issues/300), [#301](https://github.com/hasanyilmaz/operon/pull/301))
- Fixed **Runtime task reads** rejecting valid inline tasks when workflow status or completion/cancellation dates differ from the Markdown checkbox, and failing immediately while the RAM index briefly settles after changes. Reads now use the effective task status and wait briefly within the existing deadline and retry limits. ([#288](https://github.com/hasanyilmaz/operon/issues/288), [#289](https://github.com/hasanyilmaz/operon/pull/289), [#317](https://github.com/hasanyilmaz/operon/issues/317))
- Fixed **filter task descriptions** replacing the current view: normal desktop clicks now open Task Editor in a lightbox, while Cmd/Ctrl-click opens the source in a focused new tab. Embedded and dynamic filters follow the same behavior.
- Fixed **Cmd/Ctrl-click** being ignored by task-file wikilinks and dependency-link fallback paths in Reading View, Live Preview, and task cards, so these links open in a focused new source tab while ordinary clicks retain their existing behavior. ([#320](https://github.com/hasanyilmaz/operon/pull/320))
- Fixed **unnecessary refreshes** caused by unchanged Table presets with temporarily unavailable filter references, and full Reading View rerenders of notes with no Operon content. Updates for tasks, links, embeds, and lightboxes are preserved. ([#293](https://github.com/hasanyilmaz/operon/issues/293))

### Removed

- Removed the fixed **5 MB bundle-size warning** from development checks; bundle-size reporting and missing/unreadable-file checks remain in place.

### Validation

- Full local Plugin checks, production build, strict lint, release guard, and code review passed, with **5,312/5,312** local regression tests. Relationship timestamp regression checks are now timezone-independent. ([#299](https://github.com/hasanyilmaz/operon/issues/299))

## [4.5.0] - 2026-11-05

### New

- Added **Korean (한국어)** as a downloadable interface language. Natural-language date input uses English phrases when Korean is selected. ([#295](https://github.com/hasanyilmaz/operon/pull/295))
- Added **Status Dock Sections and Order** at the top of Workspace Tweaks, alongside click behavior and a documentation link. Seven sections can be independently enabled and reordered, including separate Ongoing and Upcoming Tasks controls. All sections start enabled; empty task lists hide their icons.
- Added **Pinned Tasks and Modified Tasks** to the Status Dock, following your active pinned group's sorting and Task Finder's recent-modification rules, with the first task closest to the Dock.
- Added **Session History** to the Status Dock using the existing History Days setting. Each session appears separately with its duration and task; click the duration to edit it or use Start Timer to track the task again.
- Added **Task Pool to Kanban** with shared search, favorites, pinning, and settings from Canvas and Excalidraw. Drag tasks into cells with a mouse or long-press touch to apply column and swimlane values, add list memberships, and choose their position in manual sorting. Drop tooltips preview changes and explain blocked targets.
- Added **Property Value Pool to Kanban** with the same shared pool controls and mouse/touch support. Drop values onto one task card to update its fields, including board grouping fields; the panel stays open with its search and selection intact. Both pools warn only when an updated task no longer matches the board filter.

### Improved

- **Status Dock** wraps onto a second row in narrow windows and keeps task lists open while being moved, including when Escape cancels the move. Task-name hover tooltips are removed, clickable controls use a pointer cursor, and the ten-second session card has no outer shadow.
- Aligned **Kanban's floating controls** with the toolbar Settings button for a cleaner right edge.
- **Embedded filters** no longer show an extra outline on hover in Live Preview.

### Fixed

- Fixed **active tracker indicators**, including FlowTime and Status Dock, staying out of date after changes arrive from another device; they now refresh without restarting Obsidian.
- Raised the **mobile Task Creator button's default position** to leave 20% of the viewport height below it, reducing overlap with bottom navigation. Saved positions stay unchanged; resetting uses the new default. ([#311](https://github.com/hasanyilmaz/operon/issues/311))
- Fixed **Filter Editor** Group by, Subgroup by, and Sort by pickers shifting or being clipped in some themes, keeping long option lists accessible. ([#312](https://github.com/hasanyilmaz/operon/issues/312))
- Fixed the **Outline panel** blocking reuse of a deleted, unused custom key with a different type while a note is open.
- Fixed **Task Creator** writing file-property aliases instead of canonical keys in new inline tasks, including inherited and template values.
- Fixed **Task Creator** sometimes showing a discard confirmation instead of opening the next property picker when switching from a custom field.

### Validation

- Full local Plugin checks, production build, release guard, code review, and manual UI checks passed, along with **5,292/5,292** local regression tests.

## [4.4.0] - 2026-10-30

### New

- Added **Overdue and Today task lists** to the Status Dock, using Task Finder scopes and appearing only when matching tasks exist. Lists show up to ten complete cards, with the nearest dates and times closest to the Dock, and stay open until dismissed. Hover to start or stop tracking; configure task actions under **Context Menu → Task Lists → Status Dock**.

- Added **Task Occurrence Date** as a filter condition, sorting option, and Table column to help find missed recurring tasks by their stored occurrence dates. Table cells use the repeat icon and open the recurrence rule picker when clicked. **Repeat reference date** remains available separately.

- **Kanban presets** can group columns and swimlanes by independent properties, including custom and native vault fields. Choose specific values in your preferred order or show all values, with unique task totals even when list values place a task in several cells.

- Added a **last-session card** above the Status Dock when a time session is recorded. Click its duration to edit the session or its task name to follow your Dock opening preference. The ten-second timeout pauses during interaction. Session and task-list cards share a fixed width, shortening names only when they exceed the available space.

### Improved

- Filter sorting now includes **Repeat reference date**, so recurring tasks can be ordered by their reference dates in ascending or descending order.

- **Kanban preset settings** separate scope, columns, and swimlanes, show scoped and board task totals, and offer **No swimlanes** without losing the previous selection. Consistent dropdowns provide fast property selection and value usage counts, including known values for planning empty groups. Unsupported saved configurations remain protected from incomplete edits.

- Large **Kanban boards** render only nearby cells while preserving each visited cell’s scroll position and active editing or drag operations; scrolling over an empty cell or past its contents continues through the board.

- **Kanban cell actions** apply destination fields together when moving, placing, or creating a task. Moving into a list group adds its value while preserving existing memberships.

- Hid zero counts in empty **Kanban cells** to reduce visual clutter while preserving row, column, and board totals.
- **Task Creator** keeps icons for fields with values visible on desktop, making selected properties easier to review while empty fields retain their hover behavior.

### Changed

- **Repeat chips** now display **Task Occurrence Date** in your chosen date format, with the rule in a **Recurrence Rule** tooltip and “No occurrence date” when no date is stored. Chip and Table occurrence-date icons use the same overdue and today colors as Scheduled dates.

- **Kanban Board layout** is now preset-specific: column widths range from 250 to 800 px and cell heights from 250 to 750 px, starting at 325 × 450 px when no dimensions are saved. Floating **−/+ controls** adjust and save the active preset’s dimensions while preserving scroll position and keyboard focus. Classic boards continue to fill the available height.

- **Status Dock play/stop** now starts and stops time tracking without automatically opening the FlowTime panel.

### Fixed

- Fixed **Task Editor checkbox popovers** not accepting text input, while preserving dragging and unsaved drafts.

- Fixed inline tasks revealing raw metadata when opening **Notes or chip pickers** in Live Preview, while preserving intentional source editing.

- Fixed custom **Text and List** pickers in **Task Creator and Task Editor** missing existing values. Suggestions now include inline and file property values from the shared pool while preserving list members and value types.

- Fixed **Mark as done** incorrectly reporting that a File Task had changed elsewhere when used from a context menu. Recurring File Tasks now complete and create their next occurrence while still protecting against real source changes and duplicate successors.

### Validation

- Full local Plugin checks, production build, release guard, code review, and manual UI checks passed, along with **56** picker/popover scenarios, **157** note checks, and **5,269/5,269** local regression tests.

## [4.3.0] - 2026-10-26

### New

- Added separate **after-creation opening preferences for File and Inline Tasks**, with six choices covering no opening, focused or background source tabs, source lightboxes, and Task Editor alone or alongside the source. The default is **Do Not Open**; Inline source views focus the new task’s line when opened.
- Added a draggable **desktop Status Dock** that keeps tracking, break controls, multiple ongoing calendar tasks, the next upcoming task, and duplicate-ID warnings together, with icon-based timer starts, Task Finder/Creator access, source/editor opening preferences, and a **Toggle status dock** command. The dock returns to its default visible, centered position when Obsidian restarts.

### Improved

- Moved **Excalidraw text-to-task conversion** into the side toolbar, where it appears only when eligible text is selected, keeping the drawing area clear.
- Made **lightbox controls** respond to hover as soon as content is ready, without an extra delay, while keeping keyboard access immediate.
- Improved **startup performance** by avoiding redundant processing of unchanged files, reducing workspace loading delays while preserving tasks created or edited during startup.
- **FlowTime breaks** stay in sync with the Status Dock even when the FlowTime panel is closed. Choose or create a different task during a break, after a break, or while a timer is unassigned, and start tracking it directly.

### Changed

- Replaced the desktop **Status bar click action** selector with the dock's shared **Click behavior** preference: open the source, Task Editor, or both from task names.

### Fixed

- Fixed **deleted custom key names** still failing to be recreated with a different property type because of unrelated open tabs or template frontmatter. Unused names can be reused as Text, List, or Number while existing values and dependencies remain protected.
- Fixed **separate-window interactions and source lightboxes** across task views, Task Editor, Task Creator, filters, pickers, and tooltips. Controls retain the correct window context, and Markdown, Bases, Table, and web previews open, move, and close consistently across windows, tabs, and splits.
- Fixed **Table search focus and text selection** during refreshes and window moves, without reclaiming focus after switching to another control.
- Fixed **Kanban drag and drop** causing cards to flicker or unrelated cells to refresh. Cards now move into the destination cell's sorted position immediately while unchanged cards stay stable.

### Removed

- Removed the desktop **Show active timer in status bar** toggle. Timer controls are part of the Status Dock; use **Toggle status dock** to show or hide the dock.
- Removed the desktop **When countdown ends** selector. Ongoing calendar tasks remain visible alongside the next upcoming task.
- Removed the desktop **Countdown display** selector. The dock shows seconds below one minute and uses minutes for longer durations.

### Validation

- Full local Plugin checks, production build, release guard, code review, and manual Obsidian restart checks passed, along with **5,262/5,262** local regression tests.

## [4.2.0] - 2026-10-23

### New

- Added a shared **desktop Task Editor workspace** with native Markdown and task fields in one working level. Show or hide either panel without losing drafts, and open nested workspaces while keeping previous levels visible underneath.
- Added **Layout and opening** settings for left/right Task Editor placement and separate File/Inline source-opening preferences. File tasks open with their source by default; Inline tasks start with the editor alone. Preferences apply to newly opened workspaces, and **Open Source** keeps its source-only opening.
- Added **Result Behavior** settings in Task Finder so File and Inline task results can independently open the source file, Task Editor, or both on desktop.

### Improved

- Reduced routine startup, background repair, Docs update, and task destination-history notifications while preserving manual results and existing save-error and recovery diagnostics.
- **Task context menus** show **Stop timer** for the task currently being tracked and **Start timer** for other tasks, so tracking can be started or stopped from the same action across supported views.
- **Task Creator** closes immediately after submitting an Inline or File task, while creation continues in the background and normal notifications remain available.
- **Markdown lightboxes** show the note body in Reading, Live Preview, and Source modes, hiding Properties/YAML while preserving metadata in the file and in ordinary Obsidian tabs. Dynamic File Task Filter remains available at the top or bottom of the body.
- **Task Editor and source editing** stay synchronized, preserving untouched source fields and newer drafts while unsaved Task Editor edits win same-field conflicts. Native Properties saves avoid false conflict warnings while retaining protections for task identity and moves, Additional properties, shared buffers, and YAML.
- Improved **Task Editor opening responsiveness** by preparing native Markdown only when needed and reusing eligible recently closed Markdown views for faster reopening. Panels appear together when ready, with fresh selection, scroll, and undo state for each new session.
- **Responsive workspaces** preserve saved Markdown sizes and keep Task Editor at the source's top alignment even when shown alone. Short editors fit their content, while long editors retain access to the last section through scrolling. The full-size color picker opens beyond narrow editor edges without changing its layout, and **Stats → Subtasks** opens the standard Subtasks window while preserving the editor draft.
- Unified **lightbox controls** with the selected left/right placement across Markdown, Bases, Tables, web pages, and media previews. Panel toggles sit below Close, height controls in the shared middle rail, and width controls below Markdown; transfer and dimming controls appear with the source. Panels and buttons use **6 px corners**, panel toggles use only Operon tooltips, and a 350 ms initial hover delay preserves immediate keyboard access. Actions stay unchanged, and open previews retain their position.
- Improved **lightbox Escape handling** so only the top level closes through its normal save checks. Menus, suggestions, and nested pickers keep priority, and hidden overlays no longer block closing.

### Fixed

- Fixed rich **task-chip and read-only Notes tooltips** being clipped by short Dynamic File Task Filters and other compact task surfaces, preserving their content and mouse/keyboard behavior.
- Fixed **custom key icons** being replaced by generic property icons in Task Creator, Task Editor, and Table fields, while preserving checkbox states and read-only indicators.
- Fixed **deleted custom key names** failing to be reused. Unused names can be recreated with another type, and displaying an empty Table column no longer blocks reuse; existing values and real dependencies remain protected.
- Fixed **deleted, unused custom fields** lingering in Task Editor’s Additional picker, while keeping active custom fields, normal Obsidian properties in use, and task, template, or draft values available.
- Fixed failed **custom key creation or deletion** leaving settings partly changed. Failed saves preserve the previous configuration and entered values for retrying without false duplicate-name errors, and validation feedback appears directly below **Add**.

### Removed

- Retired the legacy **Task Editor File Body** panel, its controls and previews, and the **Show line numbers** and **Highlight active line** options from Settings and Settings Search. Native Markdown provides the desktop source view; Description/Notes and checkbox popovers retain their shared Markdown editor, and existing saved settings remain compatible.

### Validation

- Local checks, build, release guard, focused regression tests, and manual UI checks passed.

## [4.1.0] - 2026-10-20

### New

- Added a shared **desktop lightbox** for web pages, media, and editable Markdown, Bases, and Operon Tables, with content-specific opening sizes, normal save behavior, and embedded YouTube playback. Table presets and Gantt remain available without changing your workspace tab layout.
- Added **nested previews** that preserve previous views and Description/Note drafts, with controls to close, open in a new tab, or split right or below. Unfinished drafts and failed saves stay protected; neutral controls appear over the dimmed background or on hover and remain accessible with Tab, without taking focus on opening.
- Added **Lightbox background dimming** in Interface → Workspace Tweaks, shared by desktop lightboxes, Task Creator, Finder, Editor, and standalone Dynamic Subtasks Filter modals. Choose 10–90%, starting at 50% for new users; existing preferences are preserved. Nested layers add 5 percentage points up to 90% and restore the previous level on closing. Moon/Sun controls save changes directly to Tweaks.
- Added **lightbox size controls** to adjust width and height from 40% to 90%. Your changes are remembered per vault for Markdown, Base, Table, web, PDF, images, video, and YouTube; untouched profiles keep their original sizes.
- Added optional **Source chips and actions**: chips show the source file and Inline task line across all six profiles and start hidden. Source actions start enabled in desktop Inline Tasks, Filter Tasks, Kanban, Task Wikilink Overlays, and Task Cards, appearing on hover or keyboard focus. Task Finder chips remain informational; mobile navigation is unchanged.
- Added a **year and month picker** to the desktop Calendar sidebar and toolbar, with date-format-aware buttons and **Go to today**; changing months preserves the focused day where possible.
- Added **Repeat reference date** columns and filters, including relative dates and empty values. Tables use your date format and the Repeat picker; saved changes update matching results.
- Added **vault-local ICS calendars** as read-only external sources that update when files change, alongside URL subscriptions.

### Improved

- Unified **desktop link opening** across supported task chips, Tables, descriptions, and Description/Note popovers: click to preview, Cmd/Ctrl-click for an Obsidian tab, and middle-click HTTP/HTTPS links for the system browser, even without Web Viewer. Other web previews require Web Viewer; local modifier-hover follows Page Preview preferences, and media keeps hover previews and single-click opening. Existing Parent/Type/Text/List wikilinks use the same flow; ordinary values and missing wikilinks keep their pickers, and Table editing remains available outside links.
- Unified **Open Source** navigation in the contextual menu, Session History, Source chips/actions, and Canvas/Excalidraw task-card controls. Desktop previews open the current source and Inline task line; supported Cmd/Ctrl actions retain new-tab navigation. Inline sources place the caret immediately after the description without selecting text, including in Task Editor File Body.
- **Project Serial chips** can be reordered, hidden, or shown as icons, remaining visible first by default and informational everywhere. On Obsidian 1.14+, Source and Project Serial settings stay distinct from same-named Custom Keys during search, reordering, and visibility changes.
- **Add subtask actions** now offer File and Inline subtasks for File tasks; Inline tasks keep the Inline action across all five profiles.
- **Mobile Task Creator** wraps property icons onto additional rows, keeping controls, template previews, and pickers accessible with the keyboard open.
- **Status chips** consistently open the picker with the current value selected for typing. **Status and Priority pickers** show configured colored icons, with dots as a fallback, and clearer hover feedback; checkbox and cycle commands retain their behavior.
- **Type, Custom Keys Text, and Vault Properties Text pickers** show the current value above an empty search field, making all suggestions available immediately; click the value to edit it.
- Made **Text property editing** consistent across standalone and embedded Tables, preserving long and multiline Inline/File values and save/conflict protections.
- **Operon task tag chips** now open the task's tag picker without changing normal Markdown tag behavior.
- Made **Repeat selections and Table cells** clearer, with readable repeat descriptions and consistent selection feedback; Table repeat cells open the Repeat picker.
- **Sync now** refreshes external calendars with fresh contents, including previously empty cached feeds.
- Made the **desktop-style Task Editor on phones** more compact, with consistent controls, single-line property values, and aligned headings.
- Made **Add/Edit session** dialogs more compact and consistent, with the task title shown for context and a clearer Add session action.

### Fixed

- Fixed **Inline task hover feedback** remaining active after closing Task Editor with the mouse, preserving genuine hover and keyboard focus.
- Distinguished **Daily and Weekly Notes** format and folder setting names to prevent duplicate-setting warnings without changing saved values.
- **Automatic settings backup conflicts**, including synchronization conflicts, no longer block settings saves or Table startup. Existing backups remain intact; automatic backup creation pauses with a console message while settings-file safety checks stay active.
- Fixed repeated **settings warnings** during startup and tab changes: saving pauses are reported once per cause, without implying Table corruption; genuine Table errors remain visible.
- Fixed **Task Creator repeat editing** so saved or cleared values update immediately, reference dates and Count settings survive Inline/File editing, and Cancel preserves the draft.
- Fixed certain **Outlook all-day yearly events** missing from URL and vault-local ICS calendars.
- Fixed **Dynamic File Task Filter** appearing inside Markdown table cells, while retaining it in Task Editor File Body and Markdown lightboxes; short Description/Note editors remain unaffected.
- Fixed **Calendar sidebar and toolbar actions** requiring another interaction to update; visibility and color changes now appear immediately.
- Fixed clicks on **nested inline task descriptions** placing the cursor at the start; Live Preview now uses the clicked position, including wrapped lines.

### Validation

- Full local Plugin checks, production build, release guard, and code review passed, along with **5,184/5,184** local regression tests.

## [4.0.1] - 2026-10-14

### Improved

- Resolved Obsidian’s CSS and source-code lint warnings while preserving existing appearance, hover interactions, and keyboard focus behavior.

### Fixed

- Fixed **Calendar** clicks, stationary presses, and small pointer movements rounding saved task times to a 15-minute interval. Intentional dragging still uses 15-minute steps.
- Fixed **Calendar resizing** changing the untouched start or end time. Only the dragged edge now snaps to 15-minute intervals.
- Fixed deleted **custom key** placeholders remaining visible in Task Creator, while preserving normal Obsidian properties supplied by templates or user selections.
- Removed Operon’s 100-character filename truncation when converting **Inline Tasks to File Tasks**, including filenames with duplicate-name suffixes.
- Fixed newly defined **custom keys** missing from Task Editor’s **Additional → Add existing property** picker before their first use in a note.
- Fixed **custom keys** remaining read-only because Obsidian had no explicit property type assigned. Existing custom keys now receive their selected type automatically when Operon starts, and new custom keys receive it when saved. Explicitly different Obsidian types are preserved.

### Validation

- Full local Plugin checks, production build, release guard, and code review passed, along with **5,071/5,071** local regression tests.

## [4.0.0] - 2026-10-14

### New

- Added **Obsidian’s six highlight colors** across task views, Edit session, and Session History descriptions, with native color selection in Task Editor, Task Creator, and Markdown text popovers.
- Added **Vault Properties** to the desktop Task Editor and main and embedded Tables for both File and Inline Tasks, with editors for Text, List, Number, Checkbox, Date, and Date & time values.
- Added **Inline Task templates** in Task Creator using the same template picker as File Tasks. Inline Tasks use supported template properties without copying the template body.
- Added **Default Inline Task Template** in Inline Tasks settings, including None and minimal pipeline templates, for Task Creator, quick creation, and supported checkbox and selection conversions.
- Added independent **Use last used template as default** options for File and Inline Tasks, both off by default. Successful creation through Task Creator can remember the template for subsequent creation and conversion; cancelling or failed creation leaves the default unchanged.
- Added an optional **Task Creator review step for checkbox conversion icons**, off by default, so users can review the source task and change its template or properties before converting.
- Added a **quick finish action** to Task Editor with the current status icon. It completes the task in one click and leaves already completed tasks unchanged.
- Added **Use mobile Task Editor on phones**, off by default. Phones use the desktop layout and its settings unless enabled; the existing mobile layout and its separate preferences remain available.
- Added desktop **Task Editor section customization** to rename, reorder, and hide sections while keeping Description available and mobile preferences separate.
- Added **active-line highlighting** for the Task Editor File Body, with editor commands for line numbers and workspace scrollbar visibility.

- Added **Tasks bulk conversion** in Settings → Tasks → Inline tasks: select files or folders, scan, and convert eligible Tasks emoji tasks with an inline confirmation. Progress, cancellation, results, and interrupted-conversion recovery stay in Settings. Template and excluded folders are skipped before reading their contents, and information preserved in task notes is distinguished from warnings and errors.

### Improved

- Made **nested filters** easier to scan with hierarchical group numbers, clearer scope lines, and quieter controls.

- Reorganized the desktop **Task Editor** into compact property groups with consistent task colors, expandable description and notes, clearer identity actions, and stable split-panel sizing.
- Unified custom and vault properties in **Additional**. Existing empty properties appear as header shortcuts.
- Made **Automatic and incompatible property warnings** clearer in Task Editor and Tables, including empty cells. Automatic properties remain selectable in Task Editor with a red shield icon and an explanation of why editing is unavailable. Read-only explanations take precedence over truncated-value tooltips.
- Included **Vault Properties in the persistent task index**, so tasks and their properties load together on subsequent launches. The first launch after upgrading automatically builds the new index; no manual reindex is required.
- Improved **Table preset switching** by reusing valid Vault Property snapshots when returning from a preset without Vault Properties, reducing repeated property preparation in standalone and embedded Tables.
- Improved **Table property updates** in standalone and embedded Tables by preserving unchanged rows without dimming the whole table; rows awaiting verified data remain temporarily unavailable for editing.
- Made **Task Creator** show the combined user, parent, surface, and template values before creation. Relevant hidden properties appear temporarily, and empty template fields remain available to fill. User edits and removals are preserved through template changes, File/Inline switches, and template-based creation and conversion. Previewed template dates remain fixed when saved.
- Reduced **Task Creator** visual clutter with compact spacing and one line per property icon when the controls are inactive. Icons expand during property interaction, and typing Template in the description offers a shortcut to the template picker.
- Made **Task Creator tooltips and property indicators** follow the current task color, falling back to the accent color and updating when templates or task modes change. Warning indicators retain their warning color.
- Made **prefilled Task Creator descriptions** place the cursor at the end on first opening across integrations, while preserving subsequent user cursor placement.
- Made **Task Creator discard confirmation** reflect user edits rather than automatically loaded defaults or File/Inline mode changes. Editing descriptions, notes, properties, or manually changing templates remains protected.
- Made **checkbox property icons** reflect their values in Task Editor and Task Creator, including existing custom-property chips in Task Editor: checked for true and an empty box for false. The default property-type icon is a dashed square; configured type icons remain unchanged.
- Made **Session durations** clickable in Task Editor, opening the same edit window as the pencil action.
- Adapted the **desktop Task Editor layout on phones and tablets** with larger touch targets, visible actions, wrapping values, and stacked property names in narrow panels. Tablet controls keep their size when switching between touch and trackpad input, and pickers follow the visible viewport.
- Made **Stats and Sessions** more compact and easier to scan, with time summaries, subtask counters, collapsible session lists, and clearer duration and weekday hints. Empty Stats sections stay hidden.
- Improved **File Body** source focus, cursor placement, and line-number background, alongside more consistent hover controls, date pickers, truncated-text hints, and theme compatibility.
- Made **template-based creation and conversion** preserve native value types, repeated list members, and source priorities. Bulk selection conversions within notes reuse template content and keep existing Operon tasks unchanged. Destination inheritance is applied in the same submission without an extra review step.

- Expanded **Tasks emoji conversion** with dependency linking within the conversion set and support for more recurrence patterns, preserving unsupported metadata in task notes. Tasks converted through Settings use the default Inline Task template while remaining independent, without inferred parent links or inherited parent fields; source emoji fields follow the configured conversion options.

- Improved **Live Preview and Reading Mode** responsiveness in notes with many inline tasks by reusing shared preparation, retaining unchanged rows and filters, and preparing note tooltips when opened. Hidden metadata and the top task filter now participate in editor height calculations for more stable scrolling.

- **Date/time and time-only pickers** now accept any minute while keeping quarter-hour suggestions initially. Typing a minute prefix offers matching minute choices, with keyboard navigation and highlighting following the visible suggestions.

- Opening an empty **Starts at** picker in Task Editor now fills in the task’s scheduled date and focuses the time field; the date remains editable.

### Changed

- Moved **Daily and Weekly Notes** management to Task Router; options to create these notes as File Tasks remain in File Tasks.
- Simplified **default task chips** for new installations and explicit settings resets, while preserving existing users’ preferences.

- Switching between **File and Inline** in Task Creator now loads the destination mode's default template. Manual template selection or clearing remains in effect until the mode changes.
- The **template shortcut suggestion** now always reads “Pick a Template”, while the bottom template control continues to show the selected template name.
- Renamed **Task Creator Toolbar** to **Task Creator Chips** in Settings to match the other Task Chips sections.
- **File Body** is unavailable in both phone Task Editor layouts; tablet and desktop access is preserved.
- **Inline template creation** omits empty property values and empty lists while preserving `0`, `false`, and lists containing an empty string. File Task template fields keep their existing behavior.
- Inline template creation skips **Automatic, Templater, nested unsupported, and file-only fields**, then reports skipped fields together after successful creation. Invalid template YAML stops creation without changing the task source.

### Fixed

- Fixed **date/time and time-only input editing** across deletion, text selection, pasting, and mobile keyboards, so time values can be edited consistently in both pickers.

- Fixed **Tasks emoji time conversion** adding a default duration when only a start time was specified. Supported time ranges now preserve their start, end, and duration across midnight, while invalid or ambiguous expressions are retained in task notes.

- Fixed **multilingual tags and protected Markdown text** losing characters or spacing during parsing and conversion, and kept code, frontmatter, and comments protected across task conversion commands.

- Fixed newly created subtasks ignoring the selected **default priority** when priority inheritance is disabled, while preserving the choice to use no default priority.

- Fixed desktop **Kanban without swimlanes** leaving unused space below its columns. Columns now fill the available panel height and scroll internally, while swimlane task limits remain unchanged.

- Fixed **Calendar week → 1 Day** preset changes retaining the previous weekly range until the view was reopened.

### Security

- Updated development-tool dependencies to address known security vulnerabilities.

### Validation

- Full local Plugin checks, production build, release guard, and code review passed, along with **4,960/4,960** local regression tests.

## [3.12.0] - 2026-10-06

### New

- Added **Excalidraw task cards** with native frames, automatic height, editable fields, and configurable task menus while keeping tasks in their Markdown sources. Changing the Stroke color updates the task color across its cards, and clicking an empty area of an active card opens Task Editor.

- Added **task shortcuts below selected Excalidraw cards** for the timer, pinning, Task Editor, and opening the task source, matching the actions available in Canvas.

- Added **Excalidraw drawing toolbar shortcuts** for Task Creator, Task Pool, and Property Pool, with accent-colored hover and active icons on a consistent background.

- Added **Excalidraw Task Pool** with shared Canvas search and task tabs, click, keyboard, or drag-and-drop card insertion, and a movable panel that follows each drawing’s light or dark mode.

- Added **Excalidraw Property Pool** to update existing task cards by dragging property values, with shared Canvas favorites and shortcuts and panels that follow each drawing’s light or dark mode.

- Added **inline tasks in Excalidraw Markdown**, using normal task creation and parent rules, with automatic task cards and task headings placed before drawing data.

- Added an **Excalidraw file task shortcut** that converts the drawing into an Operon file task or opens its dynamic filter, with a separate Task Editor shortcut for file task drawings.

- Convert selected **Excalidraw text** into an Operon task through Task Creator, with the first line as the description and remaining lines as notes. Parent and inheritance rules are shown before creation, and the new card keeps its position and connections.

- Create an Operon task from the **free end of a new Excalidraw arrow**, with the starting task preselected as parent in Task Creator and the new card automatically connected to the arrow.

- Added four **Excalidraw arrow relationship controls** for editing parent/child and blocking relationships with the same icons and rules as Canvas, directly from the center of a selected arrow.

- Added **Excalidraw arrow relationship indicators** that remain visible in the drawing editor without selecting an arrow, using Canvas icons and red or blue blocker colors. Their backgrounds match the drawing and cover the line beneath each icon.

### Improved

- Added **separate default widths** for embedded, Canvas, and Excalidraw task cards. New Excalidraw cards default to 375 px, while existing Canvas and Excalidraw cards keep their sizes.

- Convert a selected **Canvas text card** into an Operon task using a button centered below the card, replacing the right-click action while preserving Task Creator defaults, parent inheritance, and Canvas undo behavior.

- **Property Pool** status changes now follow File Task pipeline folder rules, with folder moves coordinated with Undo and Redo.

### Fixed

- Fixed **Table settings saves** being unnecessarily blocked after a rejected settings write, and prevented duplicate save-failure notifications.

- Fixed **Property Pool** edits being unnecessarily blocked for File Tasks placed outside their configured pipeline folders.

- Fixed **Task Pool** results remaining outdated after task changes.

- Prevented failed-write recovery from replacing newer saved content with an older backup.

- Improved **Settings** responsiveness while preserving control alignment and multiline editor layouts.

### Validation

- Full local Plugin checks, production build, release guard, and code review passed, along with **4,569/4,569** local regression tests.

## [3.11.0] - 2026-10-01

I have mixed feelings about Obsidian’s new approach to settings, and I still prefer parts of the old layout.

But it’s time to move on. Rather than maintain two interfaces, I’ve focused on making Operon’s new settings as clear and useful as possible. Starting with this release, the legacy settings interface will no longer be available.

### Improved

- Improved **Settings** throughout Operon with clearer headings and groups, contextual help links, and consistent controls and spacing. Dependent options appear only when relevant, making pages easier to navigate on narrow and wide screens.

- Expanded and reorganized **Settings search** with over **600 separate search targets** in the default configuration, making settings, actions, and configurable items easier to find. Results take you directly to the relevant control or section; coverage varies with your configuration.

### Changed

- Operon now requires **Obsidian 1.13.7 or newer** and uses its native Settings pages and search. Removed the legacy Settings interface for older Obsidian versions.

### Validation

- Local Plugin and Runtime checks, production build, and release guard passed, along with **3,806/3,806** local regression tests.

## [3.10.2] - 2026-09-28

### New

- Added **Convert Checkboxes in Selection to Operon Tasks** to convert normal and supported Tasks emoji checkboxes in mixed selections while leaving other content unchanged and preserving task ownership and hierarchy.

- Added **Pinned** to the Calendar and Canvas **Task Pools**, with five equal icon buttons in one compact row, tooltips, and accessible labels. Pinned tasks appear in any status while respecting Calendar preset filters and the Canvas search and insertion workflow; focused Canvas rows keep a neutral background and their selection border.

- Added **Keep existing inline tasks with their parent** in Task Router, off by default: changing an existing inline task’s parent, or editing it in a different file from its parent, moves the task and its own checkboxes to the parent’s location while leaving subtasks in place.

- Added opt-in **checkbox ownership operations** to the Developer API for filtering, creation, adoption, relocation, and Inline-to-File conversion, while preserving existing integrations.

### Improved

- **Ask Every Time** now uses a compact searchable picker for inline task destinations, prioritizing the active file, parent location, two recent destinations, and frequently used files. Clear file names and parent-aware placement make choosing a destination quicker.

- **Checkbox-to-task conversion** now uses the owning inline task as parent, preserves indentation, and builds parent–child relationships during bulk conversion. New or moved subtasks are placed after the parent’s checkbox block.

### Changed

- **Inline task checkboxes** now belong only to the uninterrupted checkbox block immediately below the task, including nested checkboxes; a blank line, heading, other text, or another task ends ownership. Lists, counts, filters, and checkbox-carrying moves and conversions use this scope; File Task coverage stays unchanged, and existing notes are not rewritten.

### Fixed

- Fixed **Calendar task icons** opening Task Editor instead of following your selected pipeline or completion cycle. Icons now show when an update is in progress, preventing rapid clicks from displaying an unsaved state.

- Fixed **Inline ↔ File conversion** leaving duplicate task content or reporting misleading failures; **Inline-to-File templates** now preserve parent–child links when using Operon ID placeholders.

- Fixed the **Location Picker** map’s right-click actions so copying coordinates and saving the default center or zoom keep the picker open; saved defaults are used the next time it opens.

### Validation

- Local Plugin and Runtime checks, production build, and release guard passed, along with **3,618/3,618** local regression tests and behavior/UI code review.

## [3.10.1] - 2026-09-26

Review recorded time by period, edit sessions directly in tables, and scroll more smoothly through detailed task lists.

### New

- Added the **Tracked time** filter condition to find tasks by time-entry start date and show only the selected period’s records and durations across filtered views.

### Improved

- Simplified **Trackers** filter conditions to record counts and presence checks, while keeping saved text-matching conditions working.
- Improved **Duration** and **Trackers** table cells with readable session chips, compact hover breakdowns, and direct time-entry editing; Duration chips retain their width, and Trackers blank areas open Add time.
- **Duration** sessions and compact hover details now follow earliest-to-latest start time, with the total/session toggle grouped separately below the column insertion options.
- Improved **Table** responsiveness and scrolling when displaying time-tracking columns with long histories, including embedded tables and period-filtered summaries.
- Improved **Table** wheel and trackpad scrolling to reduce lag in wide tables, with smoother horizontal scrolling in ungrouped tables, including embedded views.
- Reduced **startup preparation** work for unchanged table presets while preserving their settings and recovery checks.
- Reduced **startup processing** for files without existing tasks while continuing to detect newly added tasks.
- **Release-note banners** keep their original proportions, allowing taller images without cropping.

### Validation

- Local Plugin and Runtime checks, production build, and release guard passed, along with **3,568/3,568** local regression tests.

## [3.10.0] - 2026-09-23

### New

- Added **Canvas Property Value Pool** to search and favorite property values, organize shortcuts, and drag values onto tasks with change previews and Undo/Redo. Includes date shortcuts, reminders, media, configurable panel sizing, and tablet support.
- Added **Operon Groups** to create rule-based Canvas groups from Property Value Pool, apply group rules to tasks, and extend list rules by dragging in values. Groups support manual title editing, Undo/Redo, and shared priority/status colors.
- Added **automatic group routing** to move existing task cards into matching groups when their values change, with a Group Mismatches area for cards without a suitable destination.
- Added an optional **Calendar week** mode to Time Grid and Time Tracker Grid, with full-week navigation on desktop and tablet, your preferred week start, and weekend visibility controls.

### Improved

- Improved Canvas responsiveness when updating tasks and panning across cards.
- Canvas relationship controls now disable unavailable actions and explain the reason in a tooltip before you click.

### Fixed

- Fixed valid Canvas parent–child links being incorrectly rejected.

### Validation

- Local Plugin and Runtime checks, production build, and release guard passed, along with **3,184/3,184** local regression tests.

## [3.9.3] - 2026-09-20

### Improved

- Improved **Task Editor** in narrow windows by showing task controls first and automatically displaying file content alongside them when at least 480 px is available for the content panel. The panel remains accessible on demand in smaller windows, and resizing preserves unsaved text.

### Fixed

- Restored **Developer API** permission management and security audit controls in General settings and Settings Search, with a readable layout in Obsidian 1.13 and later.
- Fixed recurring file tasks failing to complete when their YAML color or icon values use a different spelling from the indexed values.
- Fixed new recurring file tasks and file subtasks sometimes missing their repeat-series record. Creation now waits for fresh indexing and verified series registration, and reports incomplete follow-up work without recreating the file.

### Validation

- Local Plugin and Runtime checks, production build, and release guard passed; the local regression suite passed **2,167/2,167** tests.
- Passed **64** settings-preservation tests, **66** version-backup tests, and **27** settings-backup UI tests.

## [3.9.2] - 2026-09-18

### Improved

- Improved Table switching, scrolling, and refresh performance for large task collections.

### Fixed

- Fixed the Kanban hover context menu remaining open after clicking a task’s status icon moved the card to another column.
- Fixed repeating the **Create New Operon Task** command disrupting keyboard input; it now follows Escape behavior, including protection for unsaved drafts.
- Fixed the Kanban quick-add button drifting away from the center in scrolled cells.
- Fixed checkbox editor context menus and submenus appearing behind the popover, while keeping the editor open during menu actions.
- Fixed checkbox popover saves not immediately appearing in the Task Editor file body, while protecting unsaved body drafts.
- Fixed Calendar Task Pool dragging requiring an extra click when focus was on another task or the search field.
- Fixed hovered Table row styling and active-cell border highlights briefly disappearing during task saves and timer refreshes.
- Fixed unchanged Assignee photos flashing during Table refreshes, including task status and timer updates, while preserving smooth scrolling and table switching.

### Validation

- Local Plugin and Runtime checks, production build, and release guard passed; the local regression suite passed **2,143/2,143** tests.

## [3.9.1] - 2026-09-15

### New

- Added automatic settings backups before startup changes on version transitions, retaining the two most recent copies.

### Changed

- Automatic parent date expansion now updates only dates already set on the parent. Empty or cleared start and due dates remain empty.

### Fixed

- Protected existing settings when loading fails, the settings file changes externally, or a save cannot be verified.

### Removed

- Removed developer integration and security audit controls from General settings.

### Validation

- Local Plugin and Runtime checks, production build, and release guard passed; the local regression suite passed **2,129/2,129** tests.

## [3.9.0] - 2026-09-15

### New

- Added **General Chip Settings** under Task Chips: choose an **Assignee image property** to show local or linked images from person notes in existing assignee chip icons. Chip sizes and interactions stay unchanged, and the usual icon remains when an image is missing or cannot load.

- Added optional **inheritance when linking a parent**: existing tasks can fill empty properties and add missing list values using the configured inheritance rules, while keeping their existing values and staying independent of later parent edits. The setting is off by default.

- Added **Copy task wikilink** to the **Task Editor** header, so you can copy a link to an Inline or File Task and paste it wherever you need it.

### Improved

- **Reading View inline task actions** keep Note and timer buttons neutral until hover or keyboard focus, matching Live Preview.

- New **inline subtasks** created beneath an inline parent now use native Markdown indentation, keeping child and grandchild levels consistent in Live Preview, Reading View, and Source Mode. Existing tasks are not automatically reformatted.

- **Settings Search** now finds sections in **File Tasks, Inline Tasks, and Task Router**, including separate Daily and Weekly Notes results, while preserving existing controls and save behavior.

- **Links chips** now open web pages in an Operon lightbox on desktop; Command/Ctrl-click opens a new Web Viewer tab. Detailed Table and embedded Table links include link icons and truncate long labels; empty cell space still opens the picker.

- **Table and embedded Table assignees** now show an icon or person image beside each name in detailed cells. Compact cells show the image for a single assignee, or the usual assignees icon with names in the tooltip for multiple people.

- **Table and embedded Table** keep unchanged cells, assignee images, and hover borders steady during task saves, including priority changes in another row. Changed values still update normally.

- **Task chips in Live Preview, Reading View, Filter View, and embedded filters** stay steady during task saves, status changes, and timer updates. Unchanged rows and chips remain in place, preserving focus, scrolling, and subtask expansion while actions use current task data. Inline task icons remain singular when cycling through statuses. **Task Wikilink Overlay Chips** also retain unchanged chips during saves in Live Preview and Reading View.

- **Parent Task, Assignees, Tags, Contexts, Task Type, and custom list/text pickers** now prioritize values from the most recently created task, then the most recently modified task with a different eligible value, followed by the most widely used values across indexed tasks. These suggestions appear only when search is empty; typing keeps the existing search behavior.

- **Table and Kanban filter buttons** now open the filter chooser with a click or tap; right-click opens the existing filter editor. Choosing a filter preserves the preset’s other settings.

- **Choose filter** now opens a compact searchable picker in preset settings, showing filter names without technical IDs and highlighting the current selection.

- **Task Editor** now shows only the time on filled Starts at and Ends at buttons. A compact bordered Δ button gives both time fields more room while preserving the Estimate input width; its icon-and-text placeholder truncates safely when space is limited.

- **Calendar preset saves** keep unchanged grids steady. Name, color, and filter changes update the affected controls and content; layout transitions preserve the intended scroll position and ignore callbacks from the previous view.

- **Mobile Calendar** keeps Agenda day groups, time grids, and unchanged cards steady during background saves. Completed tasks hide without resetting the view, while touch gestures, focus, and scroll position are preserved.

- **Desktop Calendar** keeps its grid and unchanged days steady during task and tracker updates, reindexing unchanged tasks, and background refreshes after dragging or editing. Task moves and failed-save recovery remain supported; All-day, Due, and Finished lanes update independently, while necessary redraws are preserved. Hover start/end times, duration labels, and guide lines also stay steady during background updates.

- **Calendar Task Pool** keeps its search field, scroll position, and unchanged rows steady during background updates. Switching pool modes updates the list without rebuilding the calendar grid.

- Added keyboard navigation to **Canvas Task Pool**: search selects the first result, arrow keys move through tasks, and Enter adds the selected task to Canvas.

- **Context menus** now expand with their content up to 280 px, truncating longer labels with an ellipsis instead of showing a horizontal scrollbar.

- Improved **Italian translation**.

### Fixed

- Fixed the last icon-only chip in filter task rows not expanding on hover when space is available. Tooltips remain available when the row is too narrow.

- Fixed **Kanban scrollbars** flickering when moving cards between columns or swimlanes and changing task status from the context menu.

- Fixed dragging and releasing a task inside **Calendar Task Pool** accidentally scheduling it on a hidden grid day and changing its list position.

- Fixed pasted links showing unrelated suggestions in link pickers, so Enter adds new links with their labels preserved.

### Validation

- Local checks, production build, and release guard passed; local regression suite passed **1,947/1,947** tests.

## [3.8.0] - 2026-09-12

This release brings your tasks onto Canvas and into your notes, with smoother Calendar planning and more reliable task actions across desktop and mobile.

### New

- Added **Canvas Task Cards** to create, find, and manage tasks directly on Canvas. Includes a searchable Task Pool, text-card conversion, task creation from arrows, parent–child and blocking relationships in either direction regardless of arrow direction, clear relationship tooltips and customizable icons, interactive task controls, synchronized colors, and content-fitting cards with touch support.
- Added **Embedded Task Cards** to display interactive tasks inside notes, with customizable images, metadata, progress, layout, and text wrapping. Copy ready-to-paste card embeds from Task Editor and keep each card connected to its source task.
- Added **Regenerate ID** for Inline and File Tasks with incompatible IDs. Tasks remain visible, while attempted actions offer Cancel or explicit ID regeneration with updates to matching references. Unrelated malformed file properties no longer block regeneration, and errors identify the affected file without exposing its contents.

### Improved

- Improved **Calendar** positioning: each newly opened pane starts on today using the configured initial hour, while Task Pool groups and calendar layout changes preserve the current vertical scroll position.
- Removed the redundant URL tooltip when opening task images in **Media Lightbox**.

### Fixed

- Fixed **Calendar Task Pool** flickering while moving or saving tasks, keeping unchanged rows and scroll position stable.
- Fixed **Calendar grid** briefly flashing at midnight before returning to its intended scroll position.
- Fixed **Due lane** drops being intercepted by hidden portions of the time grid. Dropping on the Due lane now changes only the Due date, while dropping on the visible time grid still schedules the task.
- Fixed recurring **Inline and File Tasks** failing to complete on mobile, including false “This task changed elsewhere” warnings.
- Fixed mobile **Task Editor deletion** and related task updates failing because they depended on desktop-only checks.
- Fixed **Inline Task and File Task conversions** failing on mobile.
- Fixed conversion to **plain Markdown checkboxes** failing on mobile.
- Fixed **Gantt dependency date updates** failing on mobile.
- Fixed **Reading mode inline tasks** resolving against incorrect source lines and remaining visible as raw task markup.
- Fixed earlier, closed code blocks preventing later inline tasks from rendering in **Reading mode**.
- Fixed **Reading mode** retaining outdated task content after the task index became ready or changed.
- Fixed **embedded filters** stopping updates after temporary removal from the document during view refreshes.

### Validation

- Passed local Plugin validation, strict lint, production build, release guard, and **1,872/1,872 local regression tests**.

## [3.7.0] - 2026-09-08

### New

- Added an **Upcoming Tasks sidebar** with daily Scheduled and Due groups, countdowns, tracking controls, and configurable settings and contextual menu actions.
- Added an **upcoming task status bar** with configurable click actions and a choice to keep expired countdowns at zero or continue to the next task.
- Added a read-only **Countdown** column to tables and embedded tables, with Scheduled/Due targets, compact and detailed formats, and live countdown tooltips.
- Added **Task icon click action** to choose between following the pipeline and cycling through Open, Finished, and Cancelled.

### Improved

- Kept **contextual menus** open and up to date while task icons and rows refresh, preventing blinking during status changes.

### Validation

- Passed local Plugin validation, production build, strict lint, locale checks, release guard, and **1,721/1,721 local regression tests**.

## [3.6.3] - 2026-09-04

This development cycle makes planning safer across touch devices and Calendar while adding clearer date presentation and more predictable File Task routing.

### New

- Added the **Date format** setting with `YYYY-MM-DD`, `DD/MM/YYYY`, and `MM/DD/YYYY` options. Supported task-date surfaces—including editors, task chips, filters, Tables, Calendar and Gantt details, date pickers, and parent-child summaries—now follow the selected display format without changing stored ISO values.
- Added **Create daily note** and **Create weekly note** commands. Each command uses Operon’s existing periodic-note creation flow when the corresponding management setting is enabled and shows a short notice when it is disabled.
- Added drag-and-drop editing to the Calendar **Due lane** across supported Calendar layouts. Tasks can be moved between due dates or transferred between the Due lane and Calendar grids while preserving independent Start, Scheduled, Due, and datetime values.

### Improved

- Improved touch and pen dragging across desktop-layout **Kanban**, **Calendar**, and **Gantt** surfaces. Long-press gestures now distinguish dragging from scrolling, sensitive Gantt actions use explicit controls, and existing mouse, trackpad, and native drag behavior remains unchanged.
- Improved the Gantt **Today** position so the timeline opens with approximately 20% of the visible range in the past and 80% in the future.

### Fixed

- Fixed File Task routing changes moving unrelated, manually positioned, unmatched, or unsafely configured tasks. Pipeline reconciliation is now scoped to the affected rules, cancels stale work, and safely resumes interrupted operations.
- Fixed completed File Tasks with an active timer not entering the normal archive queue after the timer was successfully stopped.
- Fixed Calendar completion of recurring Inline and File Tasks losing, skipping, or duplicating the next occurrence. Completion now waits for one verified successor, while successors hidden by the current Calendar filter remain stored without bypassing the filter.
- Fixed overdue `mode=done` recurring tasks inheriting stale offsets between their occurrence and scheduled dates. Their next occurrence now continues from the actual completion date while preserving time and duration.

### Validation

- Passed the complete local Plugin validation, strict lint, production build, Plugin Release Guard, Calendar and recurrence suites, Runtime and channel-parity checks, Index V8 suites, and the local Phase 5 regression suite with **1,621/1,621 checks**.

## [3.6.2] - 2026-09-02

This update makes everyday task editing more reliable across desktop and mobile, especially in Task Editor, Kanban, and Gantt, while adding more control over Inline Task to File Task conversion.

### New

- Added the **After converting an inline task** setting, allowing users to keep the existing File Task link or remove the original inline task from any source note after conversion.
- Added the opt-in **Move open blocked tasks with their blockers** Gantt setting. Moving a blocker can now shift every open task it blocks, including later tasks in the dependency chain, by the same number of days while leaving completed and cancelled tasks unchanged.
- Added direct dragging for Gantt **Start**, **Scheduled**, and **Due** date icons. Each icon can be moved to another day without changing the other task dates, while a normal click continues to open its date picker.

### Improved

- Improved mutation feedback for Task Editor and Kanban with specific messages for missing or externally changed sources, invalid task fields, stale boards, unapplied changes, uncertain outcomes, recovery needs, and completed changes whose related views are still refreshing.
- Improved Gantt bar readability by hiding enabled Start and Due date icons inside a task bar until hover or keyboard focus, while disabled date-icon settings continue to hide them completely.

### Fixed

- Fixed desktop and mobile **Mark done**, **Cancel**, checkbox, status-cycle, Task Editor save, and Kanban move actions depending on Runtime readiness. These everyday UI changes now use the same Plugin-native save path on both platforms.
- Fixed Task Editor terminal saves with an active timer writing the task twice. Timer totals and sessions are now included in the same single task write.
- Fixed Task Editor deletion failing on desktop or Android when related task sources were open or Runtime admission was unavailable. Open buffers are synchronized first, the target is removed once, and uncertain deletions are never retried automatically.
- Fixed deleted tasks leaving broken Operon-owned relationships. Direct children are detached, and the deleted task is removed from **Blocking** and **Blocked By** while user-managed **Related** values remain unchanged.
- Fixed successfully applied task changes being reported as save failures when a later reindex, aggregate update, timer cleanup, or view refresh needed recovery.
- Fixed direct Markdown task deletion or removal of a File Task’s `operonId` being missed during Operon’s internal-write suppression window, which could leave deleted tasks visible in Inbox and other views.
- Fixed multi-source Runtime mutations producing locale-dependent resource ordering that could cause a sealed plan to be rejected by its own admission checks.
- Fixed Task Editor replacing the first explicitly selected **Finish Date** with the current date when completing a task that previously had no finish date.
- Fixed long Gantt bar tooltips appearing over the Table pane or outside the visible timeline. Tooltips now follow the horizontal pointer position and remain inside the Gantt viewport.

### Validation

- Passed the complete local Plugin validation, focused desktop and mobile mutation, Task Editor save/delete, Kanban drop and scroll retention, raw-edit reindex, inline-to-File Task conversion, Gantt interaction, rendering, tooltip placement and dependency-cascade, settings persistence, locale, Runtime, Developer API, and Index V8 suites, plus the local Phase 5 regression suite with **1,586/1,586 checks**.

## [3.6.1] - 2026-08-31

### New

- Added **Open Mobile Calendar** and **Open Mobile Kanban** commands, allowing touch-screen users to open the mobile layouts directly without changing Operon’s existing automatic layout behavior.
- Added **Task Data Type** conditions to Filter Sets. Saved filters can now match Inline or File Tasks using `is` and `is not` across Operon’s shared filtering surfaces.
- Added **Plain Checkboxes** conditions to Filter Sets. Tasks can now be filtered by whether their associated plain Markdown checkboxes have open items, are all closed, or exist.

### Changed

- Renamed the existing **Checkbox** filter condition label to **Operon Task**, clearly separating Operon task status conditions from the new Plain Checkboxes conditions. Existing Filter Sets and stored condition identities remain unchanged.

### Fixed

- Fixed recoverable **Developer API grants** remaining suspended after an incomplete activation audit, consumer major-version change, or version regression. Users can now explicitly reapprove the intended capability scope, while stale or inconsistent approval attempts remain blocked.
- Fixed the context-menu **Mark done** action doing nothing on mobile. It now completes both Inline and File Tasks while preserving workflow status, completion metadata, active timer settlement, recurrence handling, parent progress, and view refreshes.

### Validation

- Passed the complete local Plugin validation, focused mobile command, filter, Developer API grant, and mobile Mark done tests, production build, strict lint, Runtime and Developer API suites, and the local Phase 5 regression suite with **1,574/1,574 checks**.

## [3.6.0] - 2026-08-29

### New

- Added a complete **Gantt view for Operon Tables** across workspace and embedded surfaces. It includes Day–Week and Week–Month timelines, daily-precision task bars and date markers, drag and resize scheduling, dependency connectors, linked-task creation from dependency ports, optional movement of open descendants with parent bars, off-screen date navigation, completed-task styling, floating timeline controls, direct split-view toggling, stable viewport retention, and virtualized high-performance scrolling.
- Added the **Task Tree column** to Operon Tables, providing expandable parent-child hierarchies while preserving the original Table results. Repeated contexts, orphaned relationships, cycles, row coloring, and workspace/embedded rendering remain deterministic and fail-safe.
- Added the opt-in **Automatically expand parent task date range** automation. Parent start dates can move earlier and due dates later when descendant Start, Scheduled, Due, or Completed dates extend beyond the existing range, without automatically shrinking user-defined project dates.

### Improved

- Improved **Calendar hidden-time controls** with native dropdowns using 30-minute intervals from 00:00 through the end of the day, while preserving existing custom quarter-hour values.
- Improved **Kanban drop performance** by settling affected cards, cells, counters, and swimlanes in place instead of rebuilding the entire board, preventing board-wide blinking and first-scroll lag after card moves.
- Improved desktop **Table scrolling without Gantt** by using the same responsive virtual-scroll transport as the split Gantt view, preventing blank or delayed rows during rapid scrolling while preserving the current position when Gantt is opened or closed.
- Standardized **Table column headers** so their icon, label, and sort indicator remain horizontally and vertically centered regardless of the alignment selected for data and summary cells.

### Fixed

- Fixed intermittent **Kanban card moves** failing, snapping back, or being overwritten during temporary index drift, overlapping operations, recurrence replacement, missing ancestor records, and manual-order settlement.
- Fixed **custom-list swimlane moves**, particularly No value → value transitions, being rejected because the selected custom field was incorrectly treated as unwritable.
- Fixed **Kanban viewport shifts** after task edits and card moves, keeping the visible swimlane and status area stable while the board refreshes.
- Fixed deleting a task from **Task Editor** leaving broken relationship IDs behind. Direct children now lose the deleted `parentTask` reference, while surviving tasks remove the deleted ID from Blocking and Blocked By.
- Fixed **Table search and Group/Sort interactions** losing focus during background rendering. Search now preserves its caret and selection while results update, and the Group/Sort popover remains open until explicitly dismissed.
- Fixed Operon recreating **Default table.table** after the last Table file was deleted or temporarily unavailable during a move. Default Table bootstrap now runs only for genuinely uninitialized profiles.
- Fixed tasks with active blockers rejecting **Scheduled Date planning**. Scheduled dates and the configured scheduled-status automation can now be saved while unrelated blocked workflow transitions remain protected.

### Validation

- Expanded and passed the local **Phase 5 regression suite with 1,568/1,568 checks**, including focused Gantt, Table interaction and bootstrap lifecycle, Kanban viewport and in-place drop settlement, task relationship cleanup, Calendar hidden-time controls, and strict lint validation.

## [3.5.3] - 2026-08-25

### New

- Added playable **video, PDF, and YouTube previews** to Task Image and Task Gallery hover surfaces, with a shared near-fullscreen lightbox for images, videos, PDFs, and YouTube content.
- Added support for **named Markdown media links** in Task Image and Task Gallery. User-assigned titles now appear on chips and preview headers while the underlying image, video, PDF, or YouTube target remains directly previewable and openable.

### Improved

- Improved completed sessions in the desktop **Calendar Time Tracker Grid** with a muted appearance and color-aware dashed borders, making tracked time easier to distinguish from planned tasks.
- Standardized **Task Image and Task Gallery hover previews** with a full-width clickable header, centered media title, left-aligned lightbox control, easier pointer movement between chip and preview, and consistent behavior across all supported media types.
- Preserved image double-click lightbox opening while removing redundant native title tooltips from media preview headers.

### Fixed

- Fixed **Kanban drag-and-drop on tablets and mobile devices** refreshing before the task write completed, which could show an error, discard the move, and return the card to its previous position.
- Fixed task edits causing the **Kanban viewport to shift or jump between swimlanes**. Task-driven refreshes now preserve the visible swimlane, status column, and their viewport positions while respecting new user scrolling.
- Fixed **Inline Task to File Task conversion** using stale editor content. Operon now saves and reindexes the active editor before converting the exact refreshed task.
- Fixed **Developer API Task Adoption** requests being rejected because their authorization basis did not match the existing Runtime V1 requirements.
- Fixed new **Runtime task-source creation** incorrectly treating planned or parent-derived content as an already existing source.
- Fixed multi-source Runtime workflows failing to resolve valid same-source task relationships or continuing with a stale graph index between committed writes.
- Fixed supported modified-time plugins causing newly committed Runtime task-source workflows to end with an uncertain settlement result.

### Security

- Hardened same-source relationship validation so duplicate, conflicting, padded, or otherwise invalid task identities cannot gain authority through stale index records.

### Validation

- Passed focused Calendar, Kanban, task conversion, media preview, TaskWriter, Developer API, and Runtime graph settlement suites, together with strict lint, production builds, bundle-size checks, the Plugin Release Guard, and the Phase 5 regression suite with 1,548/1,548 checks.

## [3.5.2] - 2026-08-23

### New

- Added **Pipeline column sorting** to Kanban presets. Individual pipeline columns can now use their own Automatic or Manual sorting configuration, while columns without an override continue to use Board sorting.
- Added **Project Serial sorting** to Kanban Board and Pipeline column rules. Serial prefixes sort alphabetically, assigned numbers sort numerically, and cards without a serial follow the selected First or Last placement.
- Added a lightweight **Task Image and Task Gallery lightbox** to media hover previews. Open it by double-clicking the image or using the zoom control, then zoom with a trackpad or `Ctrl`/`Cmd` plus the mouse wheel, pan the enlarged image, and close it with `Escape`, the backdrop, or the close control.

### Improved

- Improved **Kanban sorting settings** with native Automatic/Manual dropdowns, Table-style A–Z and Z–A direction controls, clearer Board and Pipeline column sections, consistent control alignment, stable scroll position while editing, and removable per-column sorting configurations.

### Changed

- Changed **Table preset storage** so valid `.table` files are now the single source of authority. Obsolete Settings-based preset data and legacy sidecar state are no longer converted or used, and Operon creates a fresh default `.table` preset when no valid Table files remain.

### Fixed

- Fixed stale, missing, or legacy **Table preset references** disabling healthy Table presets, Add Table Preset, and General Table Settings.
- Fixed **Kanban drag-and-drop** intermittently failing during status and swimlane transitions, including failures caused by unrelated property catalog state, temporary Runtime revision drift, or Kanban refreshes during an active drag.
- Fixed Kanban **Created date/time** and **Modified date/time** sorting comparing only the date portion, so tasks changed on the same day now sort correctly by their complete timestamps.
- Fixed Manual and Automatic sorting behavior when cards move between columns with different Board or Pipeline column sorting configurations.
- Fixed the **plain checkbox popover** displaying the first checkbox level as a code block when its first scoped checkbox was indented, for both Inline and File Tasks.
- Fixed local **Task Image and Task Gallery** hover previews opening in Obsidian’s framed Page Preview at their original size. Vault and HTTP images now share the same compact, consistently sized media preview across supported task chips and Tables.
- Fixed manually relocated **File Tasks** being moved back into their configured pipeline folders when routing had not changed. Automatic relocation now runs only after a real routing change, and an occupied exact destination no longer creates a numbered duplicate.

### Validation

- Passed the complete local Plugin validation, focused Table, Kanban, File Task routing, and plain checkbox popover regression suites, production build, Plugin Release Guard, and the Phase 5 regression suite with 1,542/1,542 checks.

## [3.5.1] - 2026-08-22

### Fixed

- Fixed legacy, missing, invalid, future, or conflicting **Table configurations** preventing Operon from loading or disabling Settings. Operon now keeps non-Table workflows available, repairs duplicate IDs by preserving the newest valid Table on the original ID, and retains every other valid Table as an independent configuration.

### Validation

- Passed the complete local Plugin validation, the Phase 5 regression suite with 1,537/1,537 checks, focused Table recovery suites, and formal W007 acceptance with successful startup, Settings access, and automatic duplicate recovery.

## [3.5.0] - 2026-08-21

### New

- Added a dedicated **Task Router** Settings area with configurable Inline Task destinations, heading placement, parent-aware routing, default and pipeline-specific File Task folders, delayed pipeline movement, pipeline-specific archives, and fallback routing.
- Added Operon-managed **Daily and Weekly Notes** with configurable formats, folders, templates, and task headings. Missing notes can be created from the configured template, eligible Operon containers establish parent-child relationships, existing plain Markdown notes remain unadopted, and scheduled-date changes realign periodic parents without physically moving the task.
- Added sealed **Daily and Weekly Note Runtime workflows** for previewing, applying, replaying, and recovering periodic task creation and scheduled-date updates through Runtime V1 and the Developer API while keeping settings, templates, Markdown writes, and registry state Plugin-owned.
- Added the canonical **Task Type** Text field for Inline and File Tasks, with creation and editing across New Operon Task, Task Editor, compact task surfaces, filters, Task Wikilink Overlay, Operon Tables, and Plugin Runtime V1. Task Type includes chip-based editing and an icon-and-border Table presentation with column color modes.
- Added canonical **Task Image** and **Task Gallery** fields for Inline and File Tasks. Task Image stores one Text reference, while Task Gallery preserves an ordered List of vault-relative paths, wikilinks or embeds, and HTTP/HTTPS URLs. Supported media provides compact labels, direct hover previews, click-to-open behavior, and optional Kanban card images using Task Image or the first or last gallery item.
- Added the read-only Table field **Task Data Type** for distinguishing Inline and File Tasks, replacing the former synthetic Task Type identity while keeping it separate from the new user-controlled Task Type field.

### Improved

- Improved **New Operon Task** with Live Preview-style Markdown editing for Task Description and Additional Task Notes, including multiline notes with Shift+Enter.
- Improved **Kanban swimlane labels** with centered expanded titles, counts positioned below the title, nested-tag wrapping at slash boundaries, and consistent single-line truncation when collapsed.

### Changed

- Enabled **Blocking** and **Blocked By** Workflow Pickers by default for new installations while preserving existing users’ saved visibility choices.

### Fixed

- Fixed deleted Table preset files or folders leaving stale **Missing file** entries in Settings, including cleanup of existing orphaned references without changing saved filters.
- Fixed **New Operon Task** template results repeating their information beneath every template name instead of using the dedicated information panel.

### Validation

- Passed the complete local Plugin validation, the Phase 5 regression suite with 1,537/1,537 checks, and the exact Plugin/CLI Windows pair workflow with zero skipped native or portable assertions.

## [3.4.0] - 2026-08-18

### New

- Added Brazilian Portuguese (`pt-BR`) localization, including a dedicated fail-closed natural-language date parser and downloadable locale pack.
- Added a configurable **default folder for new Operon Table files**, while preserving existing Table locations and allowing the vault root to be selected.
- Added a **default width for embedded Tables**, with 50%–250% choices and explicit `width:` values continuing to override the global setting.
- Added **multiline Task Notes editing** in Task Editor and the shared Notes pop-over: Shift+Enter inserts line breaks while inline tasks remain stored on one physical Markdown line.
- Added an opt-in **FlowTime completion sound** that uses the configured Reminder sound when a focus session or break reaches zero.
- Added the **Task Adoption Developer API** for companion plugins, with exact capability grants, opaque session-bound plans, durable same-plan recovery, and the existing fail-closed Runtime adoption path.

### Fixed

- Fixed incompatible legacy Table preset sidecar authority blocking startup when no usable `.table` file exists.
- Fixed `dateStarted`-only recurring tasks disappearing from the Calendar's All Day row when their materialized occurrence suppressed the corresponding projected occurrence.
- Fixed recurring task transitions being reported as successful before a unique open successor was verified in the index, preventing intermittent loss of timed Calendar recurrences after completion.
- Fixed identity-placeholder **File Task** apply stopping before its first source write because creation journals used invalid timestamp ordering.

### Validation

- Passed the complete Plugin validation and Phase 5 regression suite (1,527/1,527).

## [3.3.2] - 2026-08-16

Operon 3.3.2 restores Developer API management, repairs Runtime and legacy Table recovery paths, and removes process-launch capability from the Plugin. Windows Runtime users must update Operon and Operon CLI together.

### Improved

- Improved **Windows Runtime transport security**: the Plugin now keeps bootstrap credentials in memory, while Operon CLI 1.1.2 writes and verifies the owner-only descriptor. The Plugin no longer launches PowerShell or any external process.

### Fixed

- Restored the full **Developer API grant and audit controls** inside searchable Settings.
- Fixed Runtime **File Task creation with identity placeholders** by sealing preview and apply plans before strict validation.
- Prevented File Task description updates from implicitly renaming notes; unsupported rename attempts now fail closed without mutation.
- Prevented transition plans from scheduling **Project Serial settlement** when no Project Serial scopes are configured.
- Added backup-first recovery for eligible legacy **Table manifest v2** state when every declared preset is verified by a valid `.table` file; ambiguous state remains unchanged and fails closed.

### Validation

- Validated the Runtime, storage migration, Developer API Settings, Windows memory-bootstrap transport, production process-launch policy, production build, Plugin Release Guard, and exact paired Plugin/CLI Windows workflow.

## [3.3.1] - 2026-08-15

### New

- Added a **Convert task to plain** command that uses Task Finder to select an inline or File Task. Inline tasks can be converted to plain Markdown checkboxes after confirmation, while File Tasks provide a managed-property picker for removing Operon metadata without deleting the note.
- Added recursive **Copy Group** and **Paste Group** actions to the Filter Editor, allowing complete condition groups—including their logic, conditions, values, ordering, and nested groups—to be copied through the clipboard and inserted at the root or inside another group.

### Improved

- Simplified the Task Editor's **Add Inline Subtask** and **Add File Subtask** actions to compact icon buttons while preserving localized Operon tooltips and accessible labels.

### Validation

- Passed the complete candidate gate and the full Phase 5 regression suite (1,526/1,526).

## [3.3.0] - 2026-08-13

Operon 3.3.0 adds portable Backup & Restore and expands Table customization, context, editing, and visual feedback across workspace, embedded, sidebar, and mobile surfaces.

### New

- Added **Backup & Restore** in Core Settings, with portable JSON download, previewed restore and vault-reference choices, session recovery, reset to current defaults, and a linked **Back up and restore settings** guide. Vault content and `.table` files are preserved.
- Added a preset-wide **Table color mode**, allowing eligible visible columns to use Custom colors, No color, Task color, Priority color, or Status color while preserving supported per-column choices.
- Added contextual **parent task rows** for **Table Parent Task grouping**, including parent-scoped File Property values and consistent editing and focus behavior across workspace and embedded Tables.
- Added a **Notes action** to **Time Tracker Add/Edit Session dialogs**, allowing task notes to be opened and edited directly while adding or adjusting tracked-time sessions across supported task surfaces.

### Improved

- Improved **Table text editing** so filled generic text and File Property text cells open directly in the compact Text pop-over, while empty values retain their existing picker and candidate flow; clearing a File Property text value removes that property.
- Improved **Table list values** with readable wikilink labels, complete user-facing tooltips, bordered compact icons, stable ellipsis behavior, and unclipped detailed-chip glow.
- Improved eligible **File Property columns** with consistent per-column color accents, detailed and compact rendering, accessibility, picker ownership, and workspace and embedded Table parity.
- Improved **empty Table cells** by removing visible double-dash placeholders from body and summary cells while preserving click, keyboard, source, checkbox, and editing behavior.
- Improved **Checkbox Progress cells** so empty editable cells remain visually blank but can still open the checkbox pop-over by click or keyboard, with desktop Table pop-overs anchored to their owning cells.
- Improved **Parent ID cells** so empty values retain the parent picker, assigned parents open their Task Editor on click, and Command-click on macOS or Ctrl-click elsewhere opens the parent task source in a new tab; hover tooltips now explain the platform-specific shortcut.
- Standardized **Duration, Total Duration, Estimate, and Total Estimate cells** on the same neutral border and glow treatment used by other structured Table values.
- Improved **Table hover and focus feedback** with consistent bordered-control glow, desktop row-wide value highlighting without opening sibling tooltips, individual 1 px glow around detailed progress segments, and subtler 1 px active-row rails.
- Improved compact navigation surfaces: **Table toolbars in desktop sidebars** reveal starred preset shortcuts in a wrapping second row together with the hover or focus rail, Calendar and Filter sidebar toolbars use the same behavior, and mobile Tables retain a smaller always-accessible toolbar set.
- Improved the Table preset Settings tooltip so it includes the **selected preset name**.

### Fixed

- Fixed the **Task Color column** accepting incompatible color modes instead of always using the task's own color.
- Fixed generic text routing overriding the specialized **Status, Priority, Task Icon, and Task Color** pickers and their detailed or compact icon and color presentation.
- Fixed **Blocking and Blocked By columns** losing their dependency icons and semantic active or resolved colors.
- Fixed **date and datetime chips** gaining colored fills in non-default color modes; their fills remain neutral while borders, icons, and glow retain the selected accent.
- Fixed bordered Table values gaining a colored fill when a column used **No color**, or when its selected Task, Status, or Priority color source was empty; the fill now stays neutral while border and glow feedback remains available.
- Fixed colored Table values reverting to the generic accent border on hover; Task, Status, Priority, Random, date-state, and dependency colors now retain their own border semantics.
- Fixed compact **File Property list columns** bypassing the shared bordered icon, tooltip, accessibility, and picker behavior.
- Fixed bordered Table controls showing inconsistent, incomplete, or clipped glow across editable, readonly, disabled, detailed, and compact states.

### Validation

- Validated on Node 24.18.0 / npm 11.12.1 with the complete public `npm run check:local` gate, all six Backup & Restore suites (85 tests), focused Table and session suites, fresh 2,998-key and nine-pack i18n checks, production build, release guard, accepted-clean dependency audit, and persistence, Table, UI, and CSS review.

## [3.2.1] - 2026-08-09

Operon 3.2.1 is a Plugin-only patch release. Operon CLI remains at 1.1.0 and the Runtime contract remains at V1.

### Fixed

- Fixed legacy task-adoption receipts preventing mutation and task-workflow Gateway capabilities from becoming available after an update or live reload.
- Fixed Community Plugin Scorecard unsafe-value warnings in the File Task identity transaction path and added strict scorecard lint to the release validation path.

### Validation

- Validated on Node 24.18.0 / npm 11.12.1 with `npm run phase5:regression` passing 1,526/1,526 checks and `npm run check:candidate` passing the complete Plugin candidate suite; the release dependency audit reported 0 production and 0 development findings.

## [3.2.0] - 2026-08-09

Operon 3.2.0 pairs with Operon CLI 1.1.0 while keeping the Runtime contract at V1.

### New

- Added native **saved-filter evaluation** to the Runtime, Developer API, and CLI through `tasks.filter-query`, returning bounded, paginated task summaries with exact file or folder scope, freshness, provenance, and stale-cursor protection.
- Added safe **Markdown checkbox adoption** through the Runtime and `operon task adopt`, with sealed preview/apply behavior, exact source-line validation, replay protection, and explicit reopening for completed or cancelled checkboxes.
- Added opt-in **File Task identity placeholders** for task creation, allowing `{{operonId}}` and single-character suffixed IDs to preserve deterministic parent-child template relationships without changing existing templates that do not request the policy.

### Fixed

- Fixed active **modified-time frontmatter plugins** causing successful inline and File Task updates or transitions to be reported as `outcome-unknown`, while continuing to fail closed for unrelated source changes, unsafe property collisions, or unsupported timestamp writes.
- Fixed **Developer API consent** requests from secondary Obsidian windows opening outside their owning window or remaining pending indefinitely; UI failures and timeouts now resolve as bounded `unavailable` outcomes without weakening post-consent authorization checks.

### Validation

- Validated on Node 24.18.0 / npm 11.12.1 with `npm run phase5:regression` passing 1,526/1,526 checks and `npm run check:candidate` passing the complete Plugin candidate suite; the release dependency audit reported 0 production and 0 development findings, and the published Operon CLI 1.1.0 binding preserves Runtime V1 compatibility with its canonical 48-file package inventory.

## [3.1.1] - 2026-08-07

### New

- Added a responsive **Filter pop-over to Kanban**, allowing the selected preset filter to be edited or a new filter to be created and attached without leaving the board.

### Improved

- Improved **Filter pop-over consistency** across workspace Tables, embedded Tables, and Kanban with a shared lifecycle and visuals aligned with the full Filter editor.
- Improved completed-task date correction in the Calendar by allowing tasks in the **Finished row** to be dragged to another completion date.
- Improved Calendar **In Day time chips** so their background and border colors follow the task’s configured color instead of the interface accent.
- Standardized built-in and custom **datetime columns in Tables**: detailed cells show readable date and seconds, compact cells show hours and minutes, hover tooltips use the detailed format, and both modes respect the selected 12-hour or 24-hour preference with appropriate default column widths.
- Extended the **Table task contextual menu** to Task Type icons while preserving their existing click-to-open behavior.

### Fixed

- Fixed **Developer API capability grants** losing or ambiguously recovering durable state across plugin restarts, persistence failures, audit retention, and vault-specific startup reconciliation.
- Fixed **queued Developer API grant requests** being reported as persistence failures before durable storage completed, while avoiding redundant writes and audit transitions for semantically unchanged pending requests.
- Fixed confirmation-gated **Developer API mutations** failing before Runtime dispatch, allowing elevated and destructive applies to preserve their recovery proof and proceed after consent while targetless plans continue to fail closed.
- Fixed successful inline task updates through the **Agent Runtime, CLI, and Developer API** being reported as `outcome-unknown` when Obsidian advanced only the task’s `datetimeModified` metadata after the write, while preserving fail-closed verification and replay fencing for all other source changes.
- Fixed multi-day **Calendar All Day tasks** being unavailable for drag-and-drop while preserving their duration and the grabbed-day offset.
- Removed the redundant **“Go to Task” tooltip** from inline tasks in Reading Mode.

### Validation

- Validated with the complete local candidate check suite and 1,526/1,526 Phase 5 regression checks, including Developer API grant persistence and recovery, queued-request deduplication, IndexedDB security-audit retention, and release-freeze regression coverage; the exact Plugin 3.1.1 and CLI 1.0.9 Windows pair passed with zero skips, hosted CI and CodeQL passed for the bound candidate, and the release dependency audit reported 0 production and 0 development findings.

## [3.1.0] - 2026-08-05

Operon 3.1.0 adds Italian across the interface and strengthens Windows Runtime and CLI reliability while preserving the existing Runtime V1 contract. It is paired with Operon CLI 1.0.9.

### New

- Added **Italian localization**, including Settings language selection, translated interface text, Italian date parsing, repeat summaries, Calendar wording, task editing labels, and filter surfaces.

### Fixed

- Fixed **Windows CLI reads** falling back to unreliable one-shot paths by routing all 11 Runtime V1 read commands through the authenticated persistent transport while keeping mutations isolated.
- Fixed Runtime-resolved **configured-default File Task templates** being rejected by the canonical and CLI decoders.
- Fixed empty optional **File Task variables** remaining as unresolved placeholders while preserving configured status and priority defaults.
- Fixed **Table file-property editor** labels and conflict messages falling back to untranslated locale keys.

### Validation

- Validated with the complete local candidate check suite, 1,520/1,520 Phase 5 regression checks, Italian locale and date-parser coverage, the exact Plugin 3.1.0 and CLI 1.0.9 Windows pair with zero skips, the canonical 41-file CLI package and provenance checks, all Runtime V1 contract and historical freeze gates, and a clean release dependency audit with 0 production and 0 development findings.

## [3.0.2] - 2026-08-03

Operon 3.0.2 completes the standalone CLI repository separation while keeping Runtime V1 stable, cleans up plugin review warnings, and fixes highlighted Markdown in hover tooltips.

### Improved

- Improved **Community Plugin Scorecard compatibility** by removing avoidable plugin-source warnings without changing task or Runtime behavior.

### Changed

- Moved **Operon CLI source and release development** to the standalone [Operon CLI repository](https://github.com/hasanyilmaz/operon-cli), while preserving the `@stratejya/operon-cli` package name and Runtime V1 compatibility.

### Fixed

- Fixed highlighted Description and Notes text showing raw `==` markers in **Operon hover tooltips** instead of using the theme's highlight appearance.

### Validation

- Validated with the complete local check suite, 1,518 Phase 5 regression checks, published CLI 1.0.8 artifact and provenance verification, all 12 Runtime mutation families, and a clean dependency audit with 0 production and 0 development findings.

## [3.0.1] - 2026-08-01

### Fixed

- Fixed Public CLI and Developer API mutations on Windows incorrectly rejecting valid file and inline task paths inside the active vault.

### Validation

- Validated with 1,517 Phase 5 regression checks, the full Public V1 contract and package suites, strict lint, production build, release guard, a clean dependency audit, and clean-room CLI lifecycle and TypeScript consumer tests.

## [3.0.0] - 2026-07-31

Operon 3.0.0 introduces the first stable public contracts for the Agent Runtime, standalone CLI, and in-process Developer API, allowing people, agents, scripts, and other Obsidian plugins to work with live Operon tasks through the same capability-aware, recoverable foundation. This release also brings focused improvements to pinned tasks, dependency visibility, Markdown task fields, mobile reminders, Tables, and index housekeeping.

### New
- Added **Agent Runtime V1** with the live Property Catalog and Context Engine, providing source-verified task reads, indexed queries, relationship analysis, and sealed, recoverable operations for task creation, updates, lifecycle changes, reminders, recurrence, timers, source transitions, deletion, and multi-source task graphs.
- Added the standalone **Operon CLI 1.0** for people, agents, and scripts, combining guided setup, interactive and direct task workflows, human-readable results, machine-readable JSON and JSONL sessions, shell completion, compact and typed input, actionable transport diagnostics, resilient reads that reconnect safely after idle closure or plugin reload, and safe preview, apply, and recovery across supported task operations. macOS is supported, native Linux and Windows 11 launch as public-beta targets, and WSL remains unsupported.
- Added the typed in-process **Developer API V1** for Obsidian Desktop integrations, with Settings-managed capability grants, immutable task data, distributable TypeScript contracts, safe reads and writes, restart-safe recovery, integration guides, and a packaged consumer example.
- Added persistent **Pinned Task ordering** by Priority, Last modified, or Manual order across the Sidebar and every floating Dock layout, with desktop drag-and-drop, mobile long-press reordering, clear drop feedback, preserved scroll position, and clearer uncolored card surfaces.
- Added per-embed percentage widths for **Filter** and **Table** code blocks, allowing wide task surfaces to expand beyond the readable line while remaining centered and contained within the active Markdown pane.

### Improved
- Improved **dependency awareness** across task chips, Tables, Task Finder, Task Editor, and Task Creator with distinct active, resolved, and missing blocker states, plus filters for finding tasks that are actively blocked or actively blocking other work.
- Improved **Description and Notes** editing and presentation across Task Editor, Tables, Kanban, Calendar, filters, Reading Mode, pinned tasks, FlowTime, finders, overlays, and task pickers with compact Markdown-aware editing, consistent rendering, single-line storage, lossless legacy handling, and safer save behavior.
- Improved **index storage** to keep only the active verified snapshot and automatically remove superseded shards and Sync conflict artifacts, while preserving Markdown as the canonical recovery source.

### Changed
- Changed **Mobile notification snapshots** to update automatically on Obsidian Mobile through staged startup reconciliation, live reminder updates, and overwrite recovery instead of the previous desktop-only opt-in workflow.
- Moved the **Table files** documentation action to **General Table Settings**, while keeping duplicate-ID conflict resolution directly on affected presets.

### Fixed
- Fixed **Table column controls** so renamed headers refresh immediately across workspace and embedded Tables, and Add column left/right icons match the selected insertion side.
- Fixed URL fragments, Markdown link anchors, wikilink headings, and inline code containing `#` being misread as task tags, while preserving the original link when inline task fields are updated.
- Fixed prerelease version comparisons so identifiers follow deterministic Semantic Versioning precedence, including case-sensitive ordering.

### Removed
- Removed retired **V7 index** and legacy **Table preset migration** paths after their transition windows, while keeping current index recovery, file-backed Tables, missing-file handling, and duplicate-ID maintenance unchanged.

### Security
- Secured **Developer API access** with exact enabled-plugin identity checks, persisted least-capability grants, immediate revocation, version-safety checks, and privacy-redacted audit controls.
- Secured **CLI storage and transport** with owner-only, vault-bound channels across supported platforms, authenticated Windows named-pipe delivery, strict filesystem and identity validation, and fail-closed handling of unsafe or ambiguous dispatch state.
- Secured **task mutations** with plan-bound consent, exact Runtime and source revisions, vault-contained targets, durable receipts and transaction journals, reciprocal relationship and cycle validation, same-plan recovery, and fresh impact-bound confirmation for destructive conversion and deletion.

### Validation
- Validation passed: `npm run check:local` (1,513/1,513 Phase 5 checks), 99/99 CLI performance checks, live transport and reload acceptance, Public V1 freeze checks, and the release audit policy (0 production vulnerabilities; approved development-tool exception inventory unchanged).

## [2.6.0] - 2026-07-22

### New
- Added contextual **Fixed Reminder** and **Relative Reminder** actions to supported open-task menus, with common relative offsets kept visible for faster selection.
- Added an opt-in **Mobile notification snapshot** setting that keeps the next seven days of reminders ready for the standalone Operon Notify mobile app.
- Added a **Task Editor** action for completing open direct subtasks without leaving the parent task.

### Improved
- Improved **Pinned Tasks** in the floating Dock and Sidebar so descriptions use the full row width on desktop, controls appear on hover or keyboard focus, and mobile controls remain visible.
- Improved **release notes and Settings support actions** with clearer copy, consistent theme-aware styling, and a Sponsor-first layout.
- Improved **Settings documentation links** with accessible Operon tooltips that show each document number and full title.
- Improved **Filter and Table preset editors** with compact grouping rows, one-click Ascending/Descending controls, calmer selection states, and reliable searchable Table field pickers in separate Settings windows.
- Improved **inline task action rails** across Live Preview, Reading Mode, Filters, and Kanban with a consistent order, stable hover behavior, clearer Notes and timer access, and no hidden-field `+N` badges.
- Improved reminder navigation so in-app reminder titles and actions, and system notifications, open the task's source note; inline tasks also focus their exact task line.

### Fixed
- Fixed inconsistent colors between the **Notes** pop-over focus ring and border; both now follow the task color or Obsidian accent color together.
- Fixed **Filter editors** launched from Calendar, Kanban, and Table preset dialogs in a separate Obsidian Settings window, so their field, operator, grouping, and sorting pickers open reliably.
- Fixed recurring **File Tasks** showing obsolete projected Calendar occurrences after a “this and following” date change; a previewed repair command can safely correct affected File Tasks.

### Removed
- Retired the **Task Pool follows Calendar filter** setting; the Calendar grid and sidebar Task Pool now always share the active preset filter.

### Validation
- Validation passed: `npm run check:local` (1,493/1,493 Phase 5 checks) and `npm audit` (0 vulnerabilities).

## [2.5.0] - 2026-07-20

### New
- Added first-class **Reminders** with absolute **ReminderDatetimes** and dynamic **ReminderRules**, dedicated pickers and compact chips, recurring-rule carry-forward, timezone-safe scheduling and missed-reminder catch-up, clickable in-app or optional desktop notifications, optional pin-on-arrival automation, test controls, and vault audio or downloadable sound-pack choices.
- Added contextual documentation links (**54 links**) throughout **Core, Tasks, Views, Interface, and Mobile Settings** in Obsidian 1.13, placing broad overview guides beside their page titles while keeping narrower guides beside the relevant section headings; every link opens downloaded Operon Docs first and falls back to the matching web page.

### Improved
- Improved first-run reminder discoverability by showing **ReminderDatetimes** and **ReminderRules** in the Task Editor, inline tasks, and Filter task rows by default, while keeping denser Creator, Kanban, Task Finder, and Task Wikilink Overlay surfaces unchanged.
- Improved **Notes hover tooltips** so Markdown web links display as underlined link labels instead of raw URLs while remaining read-only and non-interactive.
- Reduced Operon's startup bundle by **1.02 MB (22.44%)** by keeping English built in and offering the other interface languages as verified, on-demand downloads that stay updated after installation.

### Changed
- Changed the default interface language to **English** and removed **Auto**; existing non-English choices are preserved and restored automatically after their language pack is available.

### Validation
- Validation passed: `npm run check:local` (1,461/1,461 Phase 5 checks).

## [2.4.0] - 2026-07-18

Operon now adapts more naturally to the way your vault already works. File Task property columns let you work with frontmatter properties that are not part of Operon’s own task model, without first turning them into Custom Keys or reshaping your existing notes.

Alongside that flexibility, this release improves the speed and stability of everyday interactions throughout Operon. Table, Kanban, and Task Finder searches respond more smoothly, while task saves and background updates do less unnecessary work.

### New
- Added editable **File task property columns** to Operon Table: unmanaged frontmatter properties in the current preset scope appear in a searchable column group, retain custom names and layout in presets and `.table` files, use typed text, list, number, date, datetime, and Table-aligned detailed or compact checkbox controls across workspace and embedded Tables without requiring Custom Keys, and support value search, typed sorting, grouping, subgrouping, and summaries; unavailable scoped properties keep their saved query rules until they return.
- Added **Convert to Operon File Task…** to eligible note context menus across File Explorer, tabs, Bases, links, and the editor, opening the shared template picker for the exact selected note without an extra confirmation step.
- Added an optional startup **release check**, enabled by default, that detects newer compatible GitHub releases and links users to Operon in Community Plugins.

### Improved
- Simplified the **Checkbox pop-over** header by removing redundant hover tooltips from its move and close icons while retaining accessible labels.
- Improved **Task Editor and timer saves** by coordinating task writes, ancestor timestamps, aggregate updates, and index refreshes in one save chain, reducing duplicate parent writes and stale intermediate views while preserving existing recent-activity behavior.
- Improved parent aggregate processing for deep hierarchies, same-file parents, bulk or external edits, and subtask reparenting by batching file and index updates, reusing subtree summaries, and ensuring each mutation has one authoritative aggregate refresh.
- Improved task and **File Task save responsiveness** by moving Project Serial reconciliation into coalesced background work and removing the fixed 500 ms reindex wait; failed YAML saves now stop safely before rename or body updates.
- Improved manual **Estimate reallocation** with stale-safe hierarchy checks, one consolidated index and aggregate pass, safe continuation after interrupted updates, protection against deducting the same increase twice, and preserved terminal auto-unpin and archive behavior.
- Reduced Operon's internal-write event suppression window from one second to 750 ms after live-vault testing, allowing external file changes to be recognized sooner while preserving protection against Operon's own write echoes, including queued writes.
- Improved **File Task template selection** with one minimal option per configured pipeline, so the selected pipeline's current first status is applied consistently across creation and conversion workflows.
- Expanded saved **Filters** with globally discovered File Task properties, typed conditions, raw checkbox and presence operators, and typed Filter View sorting and grouping across Filter, Table, Calendar, Kanban, Settings preview, and embedded surfaces; stale or type-changed rules remain saved and safely reactivate when compatible data returns.
- Improved **Operon Table search responsiveness** across workspace and embedded Tables by refreshing matching rows after 150 ms and deferred summaries after 75 ms, while continued typing cancels stale summary work before it can interrupt the next query.
- Improved **Kanban search responsiveness** by refreshing matching cards after 150 ms while preserving immediate clear and search-scope actions.
- Improved **Task Finder search responsiveness** by reusing task lookups and search documents while combining rapid typing into 40 ms updates, especially reducing repeated work when Finished tasks are included without changing matches or ranking.

### Changed
- Retired the **Task Editor autosave delay** setting; Task Editor changes now autosave automatically two seconds after the last edit, while closing the editor still saves pending changes immediately.

### Fixed
- Fixed **Checkbox Progress** so it opens the checkbox pop-over for open, completed, and cancelled tasks across detailed and compact Tables, Kanban cards, and task action menus, while Subtask Progress continues to open its subtask filter only for open tasks.
- Fixed long task descriptions in the **Dynamic File Task Filter** inside Task Editor File Body so they wrap within the available panel width instead of continuing beyond the visible editor area.
- Fixed starting a timer on a finished or cancelled subtask so same-file parent progress, task counts, and aggregate timestamps refresh together without duplicate ancestor writes.

### Validation
- Validation passed: `npm run check:local` (1,406/1,406 Phase 5 checks).

## [2.3.0] - 2026-07-16

This release rebuilds Operon's index system around a faster, optimized V8 structure, improving startup speed, reducing routine Sync writes, and providing safer index recovery by rebuilding from Markdown when needed.

### New
- Added **Index diagnostics** to the Command Palette, providing privacy-safe V8 health, validation, Markdown rebuild and repair, bounded cleanup, and legacy-cache retirement controls without exposing task content or source paths.
- Added **Project Serial Group** to saved Filter conditions and Table grouping, subgrouping, and sorting. Searchable multi-select groups support dynamic prefixes such as `Docs`; tasks group under shared prefixes such as `GIT` or `DOCS`, while sorting preserves numeric serial order within each group.

### Improved
- Improved Operon's index system with verified V8 sharded snapshots for faster startup, lower routine Sync writes, and safe Markdown-based recovery.
- Improved detailed **Operon Table links** so named Markdown links show their readable label, reveal their full URL and Cmd/Ctrl+Click shortcut on hover, and open in a new Obsidian Web Viewer tab without changing normal editing.
- Improved **Table grouping and status sorting**: collapse state updates immediately and persists with shared presets across Table tabs, embeds, and synced `.table` files without changing on A–Z or Z–A sorts; status groups follow the configured workflow order for A–Z and reverse it for Z–A.
- Improved Operon's bundled localization representation so all nine languages remain available offline while reducing the production plugin bundle by more than 500 KB.

### Fixed
- Fixed Kanban hover tooltips remaining visible after the board refreshed or its tab closed.

### Validation
- `npm run check:local` passed with 1,343/1,343 Phase 5 regression checks.

## [2.2.1] - 2026-07-14

### Improved
- Improved the production bundle encoding to UTF-8, reducing `main.js` below the 5 MB sync limit without changing plugin behavior.

### Validation
- Local validation passed `npm run check:local`, including strict linting, the production build, the release guard, and 1,338/1,338 Phase 5 regression checks; the UTF-8 `main.js` output measured 4,793,699 bytes, 679,995 bytes smaller than the previous build.

## [2.2.0] - 2026-07-14

This release turns Operon Table presets into portable vault files and makes favorite presets faster to reach across Table, Calendar, Kanban, and Filters, alongside smoother Table rendering and focused workflow fixes.

### New
- Added an **Operon Table ribbon action** that opens the default Table in a new tab with the same behavior as the existing command.
- Added persistent, independent **favorite presets** for Table, Calendar, Kanban, and saved Filters, with immediate favorite toggles across preset management cards and editors; stars now represent favorites only, while default preset badges use a neutral text label and remain separate.
- Added **Operon Table files** as portable, canonical `.table` preset sources: validated files open as file-backed Table views with the standard **Operon Table** header, restore with the workspace, participate in wikilinks and Page Preview, and keep malformed or duplicate-ID files read-only without rewriting them; new, duplicated, and related presets are created as files, edits sync across open Table surfaces with coalesced saves, and external file or name changes stay linked through stable preset IDs.
- Added preset-specific custom names to **Operon Table column headers** through a compact, anchored rename popover, while keeping the underlying task property unchanged and using the custom name in compact header tooltips.
- Added a configurable subtask auto-expand limit to **Filter View Behavior**, defaulting existing profiles to 10 or fewer so small task trees open automatically while larger trees remain available for manual expansion.

### Improved
- Improved **Operon Table toolbar controls** so Settings and Export use the same Operon hover feedback as the neighboring preset, grouping, and filter controls, with icon-only preset and Group & Sort controls, neutral outlined hover and open states, accent borders and icons without filled backgrounds for selected filters and grouping, and five duplicate search-scope shortcuts removed from outside the search box for a calmer, more compact header.
- Improved the **Operon Table toolbar** with centered favorite preset shortcuts across workspace, file-backed, and embedded Tables; narrow panes move the shortcuts to a second row while preserving the right-side control geometry and shrinking only the search field, the preset picker highlights an active non-favorite preset, and embedded Tables use the same title, favorites, Related Views, controls, ordering, export menu, and full preset management as the normal Leaf header.
- Improved **Calendar preset navigation** across the toolbar and desktop Sidebar with compact favorite-only shortcuts, a searchable keyboard-accessible picker for every preset beside the Calendars section toggle, and a calm accent state that keeps the active preset visible even when it is not a favorite, without letting long preset names consume toolbar space.
- Improved the **Kanban preset toolbar** so the centered shortcuts show only favorite presets, while a searchable Kanban picker keeps every preset available and highlights the active selection when it is not a favorite.
- Improved `.table` **Page Preview** into a fully editable Table surface: task and preset changes save to the canonical file and update other open surfaces immediately, while the full Leaf header provides the same preset switching, duplication, deletion, ordering, search, export, full preset management, and Related Views controls, including clear choices to create Table, Kanban, or Calendar views with or without the current filter.
- Improved **Operon Table file lifecycle** with Obsidian Trash deletion, moved-file rebinding, and read-only missing or ID-conflict states that preserve preset identity when a bound `.table` file is temporarily unavailable during sync.
- Improved **Operon Table file migration** so existing legacy presets move automatically into portable `.table` files with stable IDs and ordering, remain available throughout Table Settings, preset search, and existing `operon-table` embeds, can be recovered as independent Tables, resolve duplicate IDs by choosing the original file, and finalize with verified permanent backup cleanup; maintenance actions stay inside Table Settings instead of cluttering the Command Palette, recovery backups remain collapsed until requested, and empty blocked or failed counts stay hidden.
- Improved **Table column display switching** so double-clicking a column edge changes compact or detailed mode immediately without an intermediate stale refresh or successful-save flicker.
- Improved **Operon Table refresh stability** so timer updates, task creation, and other background index changes reuse the existing Table shell instead of visibly rebuilding the whole view.
- Improved **status renaming** so unused statuses save immediately without an unnecessary migration confirmation, while statuses used by tasks retain the existing review step.
- Improved **Operon Table** Date Time Start and Date Time End cells: detailed mode now separates the date and time with a space, while compact mode shows only hours and minutes without an icon and matches the detailed value's text scale.

### Fixed
- Fixed saved **Filter** field, operator, grouping, and sorting pickers not opening when Operon Settings is opened in a separate Obsidian window.
- Fixed Operon template variables such as `{{datetime}}` remaining literal when a Daily Note template explicitly creates a File Task with `{{operonId}}`, including Templater-created Daily Notes when automatic Daily Note File Task creation is disabled.
- Fixed numeric Custom Key **Kanban swimlanes** so values follow numerical order, such as 0, 1, 2, 10, while preserving distinct lane labels and placing empty values last.
- Fixed **Kanban column scroll position** so height-limited columns restore the visible-card anchor after pipeline-status or drag-and-drop moves, preserving scroll depth with or without swimlanes and preventing the remaining cards from shifting upward when the moved card leaves the lane.

### Validation
- Local validation passed `npm run check:local`, including strict linting, the production build, the release guard, and 1,338/1,338 Phase 5 regression checks.

## [2.1.0] - 2026-07-11

### New
- Added an **Operon Docs folder** setting in Core > General, so downloaded documentation can live in a chosen vault folder and safely move there when you confirm.
- Added Core Templates-compatible `{{title}}`, `{{date}}`, and `{{time}}` variables to Calendar-created Daily Notes, including configured date/time formats and Moment format overrides; file-task templates and pasted inline task lines now also support `{{time}}`.
- Added **Pipeline** to Operon Table Group & Sort as a derived grouping, subgrouping, and multi-sort option, so tables can organize tasks by pipeline without adding a duplicate task property or column.

### Improved
- Improved **Table Group & Sort** direction controls with compact A–Z/Z–A icon buttons that cycle on click and explain the active order with an Operon hover tooltip.
- Improved **Specific File** inline-task grouping to follow the enabled Core Daily Notes date format, while retaining `YYYY-MM-DD` when Daily Notes is unavailable.
- Improved **searchable field pickers** with calmer outlined option rows and clearer selected and keyboard-focus states, making Table and Filter choices easier to scan without changing how they work.
- Improved **workflow ordering** across Pipeline settings and Operon views: pipelines can be reordered independently from the selected default, while status pickers, Kanban, and Filter rows and groups follow the configured pipeline and status order, with unknown statuses placed after configured workflows.
- Improved **Pipeline lifecycle and data safety** by protecting the last pipeline, clearing deleted pipeline references from Kanban presets, restoring the previous order after failed saves, and backing up malformed taxonomy before recovery.
- Improved **Filter nested sorting performance** by building priority and workflow-order indexes only when needed and sharing them across expanded subtask trees.
- Improved **Calendar performance** across the task pool, picker, and time grids: sort keys are precomputed, lane models and buffered-window queries run once per render, grid lines use CSS layers, unchanged passive updates and running time-tracker ticks update in place, and layout scheduling avoids repeated measurements.
- Improved **Calendar** timed-task indicators on desktop and mobile so the persistent left edge, interaction glow, dashed guides, times, and duration follow the preset task color source; **No Color** keeps the task body neutral while using its priority color for these indicators. Mobile long-press and drag now use the same visual language, while hover-capable tablets retain pointer hover feedback. Removed the colored resize-rail lines and mobile perimeter border while preserving existing drag and resize behavior; dashed edges appear only during interaction, and the current-time marker uses a neutral bordered label with 6px corners.
- Improved **External calendars** sync efficiency: the requested sync window is now capped at 400 days within a session (trimming history first) instead of growing without bound after far navigations, coverage checks run on range changes or at most every 30 seconds instead of on every render, cached events are shared read-only instead of being cloned per render, and bookkeeping-only sync results no longer rewrite the whole cache file on disk.
- Improved **Calendar sidebar task pool search** performance: keystrokes now update the list through a 120 ms debounce, the per-task search text is cached and reused until the task actually changes, and the broad fuzzy pass over the full search text only runs when the task description did not already match; status clicks also skip collecting and ranking every task when the clicked task can no longer appear in the pool.
- Improved **pinned task ordering** performance by building the priority rank map once per sort instead of scanning the priority list inside the comparator.
- Improved **priority data safety** so a malformed or sync-conflicted priorities file is repaired on load: entries without a usable label are dropped, missing ids are backfilled, duplicate ids and case-only duplicate labels are made unique, and invalid colors fall back to a default, reverting to the built-in priorities only when nothing usable remains.
- Improved the **inline task priority chip** so it opens the shared priority picker (keyboard navigation, type-to-filter, Escape, and clear) instead of a separate basic dropdown, and made the picker measure its width in a single layout pass when it opens.
- Improved **priority matching consistency** so a task's priority value now matches its configured priority leniently (ignoring case and surrounding whitespace) across every surface — Filter, Kanban, and Table sorting, Kanban swimlanes, priority color, settings usage counts, rename migration, and pinned-task ordering — meaning a value like `s` now behaves the same as `S` everywhere instead of only in some views. Matching is locale-independent, Kanban lane keys and drop writeback keep the exact configured label, and the settings duplicate-label guard now treats case-only variants (for example `High` and `high`) as duplicates.

### Changed
- Changed newly created **Calendar presets** to default **Task color** to **No Color**, keeping new calendar layouts visually neutral until another color source is selected.

### Fixed
- Fixed **Task Editor** save and close safety so failed saves no longer retry indefinitely, Finished and Cancelled dates stay mutually exclusive, and unsaved drafts require confirmation before Escape, the close button, or the backdrop can discard them.
- Fixed **Task Editor** stability and responsiveness: malformed parent loops no longer block opening, while progress summaries, File Body layouts, estimate edits, and initial focus avoid unnecessary repeated work.
- Fixed **Task Editor** and **Task Creator** lifecycle efficiency so repeated openings, local refreshes, timer ticks, and note typing no longer leave stale tooltip listeners or rebuild unchanged controls.
- Fixed **repeat** and **datetime pickers** so recurrence summaries, count end dates, and 12-hour time selections stay current and accurate during keyboard and pointer navigation.
- Fixed **field picker** responsiveness: hovering updates only the active row, and floating pickers retain input focus without background polling.
- Fixed **Operon Table** task, note, and search inputs on phones so keyboard-driven viewport changes keep the focused input and nearby rows visible; standalone and embedded Tables now defer transient virtual redraws and preserve usable row space while the keyboard is open.
- Fixed mobile **list pickers** so swiping Parent, Tags, Contexts, custom list fields, and related task lists scrolls the options instead of immediately selecting a row; desktop mouse selection remains unchanged.
- Fixed **workflow terminal-role changes** so task state and parent aggregate statistics are fully reconciled when a status gains or loses Finished or Cancelled behavior.
- Fixed **pipeline and status identity resolution** for legacy dotted pipeline names and dotted status labels, preventing ambiguous values from being assigned to the wrong workflow during task actions, recurrence, Kanban, and status rendering.
- Fixed **interrupted pipeline rename migrations** with a durable recovery journal that resumes safe task updates after restart while preserving tasks changed elsewhere as conflicts instead of overwriting them.
- Fixed **recurring tasks** so the gap between scheduled and due dates is preserved on each new occurrence when a task has a due date but no start date, instead of the due date collapsing onto the scheduled date.
- Fixed **External calendars** sync reliability: failing sources now back off for 10 minutes, and navigating beyond the previously synced range refetches event data instead of accepting incomplete cached coverage.
- Fixed **External calendars** so recurring events from long-lived frequent series (for example a daily event started years ago) keep their occurrences visible in the calendar window, instead of the per-event occurrence cap being exhausted by pre-window occurrences.
- Fixed **Calendar** time grids on tablets and touchscreen desktops so swiping empty grid areas scrolls natively; slot selection now starts with a stationary long-press and a short tap creates a single slot, matching the mobile surface.
- Fixed **Calendar** arrow-key navigation so it no longer captures arrow keys while focus is in another pane such as the file explorer, search results, or a modal; body-level arrows still navigate the most recent calendar leaf.
- Fixed the **External calendars** edit modal so "Sync now" is disabled while the URL draft differs from the saved URL, instead of silently fetching the old address.
- Fixed **Calendar** optimistic drag-drop and status updates so items no longer snap back to their previous position when the underlying file write takes longer than the optimistic grace window; the patch is now held while the write is in flight and gets a fresh grace window afterwards.
- Fixed the **default priority** for new tasks so an intentionally empty default stays empty when you delete an unrelated priority, instead of silently adopting the first remaining priority and stamping it onto every new task, subtask, and file task.
- Fixed **priority rename** default-priority mapping so multi-operation renames (swaps and chained renames) resolve the configured default from its original value instead of chaining through intermediate results.
- Fixed the **demo / basics workspace** so its seeded tasks use your configured priorities by rank instead of hardcoded S–F labels, so a customized or renamed priority list still produces valid, colored demo tasks.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 1270/1270 Phase 5 regression checks.

## [2.0.1] - 2026-07-09

### New
- Added **Project Serial** as a readonly Operon Table column, so saved tables can show project serial identities with detailed chips, compact icons, search, grouping, sorting, and export support.
- Added **Settings support actions** for GitHub Sponsors and Buy Me a Coffee, making it easier to support ongoing Operon development.
- Added default-on **Calendar** and **Kanban** settings that let users turn off hover add buttons when they prefer less visual interruption while keeping other task creation paths available.

### Improved
- Improved the **release notes popup** with a coffee support button and a calmer release heading card.
- Improved **related-view launchers** so new Calendar, Kanban, and Table views created with a saved filter use that filter's name while still avoiding duplicate preset names.

### Fixed
- Fixed **Operon Table** Markdown export so task values with backslashes before pipe characters stay inside the intended table cell.
- Fixed **Operon Table** picker cells so the first click after activating a Table leaf from another pane opens the picker instead of being swallowed or disappearing.
- Fixed an Obsidian CSS compatibility warning in **Operon Table** admin headers.
- Fixed **Operon Table** editable cells, Table controls, and Operon controls across filters, pickers, popovers, settings, and modals showing accessibility labels or native Obsidian hover tooltips, so only Operon's own tooltips appear while accessible labels stay intact.
- Fixed **Kanban** card drops so post-drop refreshes preserve the board scroll position instead of jumping back to the top.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 1152/1152 Phase 5 regression checks.

## [2.0.0] - 2026-07-07

Operon 2 introduces **Operon Table**, a unified view for managing inline tasks and file tasks side by side. It gives you one configurable place to scan your tasks, adjust fields, build saved views, and embed the result in notes.

### New
- Added **Operon Table**, a new workspace view and embeddable note block for inline and file tasks, with saved presets, filter/search scopes, configurable columns, grouping and subgrouping, multi-sort, summaries, picker-backed cell editing, admin columns, exports, and compact chips/date accents.
- Added **Task Icon Color Source** in the renamed **Task Icon Fallbacks and Colors** settings section, so the main status-cycle task icon can use Status, Task, Priority, or No color instead of relying on a fixed fallback.
- Added **Kanban card progress tracks** for subtasks and plain checkboxes, with shared segmented bars, preset-aware colors, a subtask track between the task title and chips, default-on General Kanban Settings toggles, and tooltip details on each slim card bar.
- Added **Kanban note previews** with an off-by-default setting that shows compact two-line task notes on main cards.
- Added **Text Field Popovers** for quick Notes and Description editing from Kanban note previews and Operon Table text cells, including icon-only text cells.
- Added **Russian localization**, including Settings language selection, translated UI strings, Russian date parsing, repeat summaries, calendar wording, task editing labels, and filter surfaces.

### Improved
- Improved the **Filter editor** so nested condition groups show automatic serial numbers and a temporary expand/collapse control, making long grouped filters easier to scan without adding saved filter metadata.
- Improved **Filter field selection** with searchable grouped field pickers, so long field lists are easier to browse without changing existing filter rules.
- Improved **Calendar Task Pool** task row coloring so sidebar tasks follow the active Calendar preset's task color source, matching the grid for Task, Status, Priority, or No color modes.
- Improved the **Color Picker** so pasting or typing a HEX color into the existing search field previews that exact color and lets it be chosen without adding a separate input.
- Improved **Task Editor** geometry with tighter, more consistent corners across the modal, editor cards, controls, workflow fields, and the file-body panel.
- Improved **Calendar and Kanban** headings so planning view titles use the same calmer treatment, with a matching Kanban title icon for easier surface recognition.
- Improved **related view navigation** with desktop-only `external-link` menus placed beside the Operon Table, Calendar, and Kanban titles, so matching Filter, Calendar, Kanban, and Table presets can be opened or created from the same filter context, with Add New wording that calls out when the current filter will be inherited.
- Improved **Kanban performance and refresh stability** across large boards, pop-out windows, drag/drop updates, collapse state persistence, optimistic card moves, progress-track refreshes, status cycling, and tab title synchronization.
- Improved **Kanban search controls** with broader default task scopes, Task Finder-style help, a Recently Modified scope, and cleaner scope cleanup when boards close or move between windows.
- Improved **Keymapping** property editing so multiple property names can be changed from the same open settings page without only the first change persisting.
- Improved the **plain checkbox popover** so its outer frame stays neutral while inner focus and save actions use the task color when available, falling back to the standard accent color.

### Changed
- Retired automatic **Estimate Reallocation** from Relationships settings; estimate changes now stay manual through the Task Editor's Subtract Delta action.

### Fixed
- Fixed **file task conversion** so an existing `title` frontmatter property is preserved as user metadata instead of being dropped when a normal note is converted to a file task.
- Fixed **Task Editor** Escape handling so pressing Esc saves pending edits and closes the editor consistently across task surfaces, while keeping the editor open if the save is rejected.
- Fixed **Task Wikilink Overlay** cleanup so Reading View and Live Preview remove hover tooltip and contextual menu listeners when overlay controls are torn down, reducing memory growth during repeated rerenders.

### Validation
- Local validation passed `npm run check:local` and `git diff --check`, including strict linting, production build, release guard, and 1148/1148 Phase 5 regression checks.

## [1.9.1] - 2026-07-01

### Improved
- Improved **Obsidian Community scorecard validation** by aligning Operon's TypeScript standard library configuration with the APIs it already uses, clearing the local scorecard warning scan without changing plugin behavior.
- Added a dedicated **scorecard lint check** so future Obsidian scorecard warnings can be reproduced locally before release.

### Validation
- Local validation passed `npm run lint:scorecard:strict` and `npm run check:local`, including scorecard strict scanning, strict linting, production build, release guard, and 1032/1032 Phase 5 regression checks.

## [1.9.0] - 2026-07-01

This release turns Kanban into a more capable planning surface, not just a place to move cards between columns. Task Chips now bring key task context directly onto Kanban cards, while the board, headers, actions, and Calendar task visuals have been refined into a cleaner, more focused interface.

### New
- Added **Kanban Task Chips** to main Kanban cards, with configurable compact metadata, interactive desktop chips, read-only mobile chips, and Project Serial identity chips when available.
- Added a dedicated **Kanban Task Chips** settings surface, so Kanban cards can use their own chip visibility, ordering, and action-chip preferences.
- Added **Kanban Task Actions** for timer, pin, note, subtask, and checkbox actions, with note indicators shown by default when a task has notes.

### Improved
- Improved **Kanban cards and task chips** with calmer neutral surfaces, task-color border emphasis, outline-style chips, pinned-style task icons, trailing action chips, and a Stop state while a card timer is already running.
- Improved **Kanban column and swimlane headers** with transparent board structure, border-only axis highlighting, cleaner count buttons, and swimlane labels that hide wikilink brackets and wrap long names.
- Improved **Calendar desktop task visuals** with clearer task icon borders, calmer lane-label focus states, balanced all-day spacing, tighter timed-task corners, and consistent task edges across hover, focus, and editing states.
- Improved **contextual task menus** and **Task Editor** relationship cards so resting surfaces stay neutral and task-color emphasis appears only on hover or keyboard focus.

### Changed
- Changed **Calendar and Kanban preset color sources** so Accent color is no longer offered; existing Calendar Accent presets fall back to Task color, while existing Kanban Accent presets fall back to No color.
- Changed **Kanban Task Chips** so hidden-field overflow counts are no longer shown on desktop or mobile cards, reducing metadata noise on dense boards.

### Fixed
- Fixed **icon-only task chips** flickering near tight row edges by keeping them collapsed and showing their label in an Operon tooltip when there is not enough room to expand inline.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 1032/1032 Phase 5 regression checks.

## [1.8.0] - 2026-06-29

Inline and file-task wikilinks now share the same overlay controls, Task Finder can insert task links directly, source-opening behaves more like a browser across planning views, and Japanese localization opens Operon to another language workflow.

### New
- Added an **Add Task Wikilink Overlay** command that opens Task Finder and inserts a task link at the cursor, using normal file-task links for file tasks and `[[File#-operonId]]` links for inline tasks.
- Extended **Task Wikilink Overlay** to render inline task links written as `[[File#-operonId]]`, including embedded `![[File#-operonId]]` links, so Task Finder-inserted inline links can use the same overlay controls as file-task links.
- Added browser-style modifier-click source opening for materialized tasks in **Calendar**, **Kanban**, and **Pinned Tasks**: Cmd-click on macOS or Ctrl-click on Windows/Linux opens the task source in a new Obsidian tab while normal clicks still open Task Editor.
- Added **Japanese localization**, including Settings language selection, translated UI strings, Japanese date parsing, repeat summaries, calendar wording, task editing labels, and filter surfaces.

### Improved
- Improved **Calendar Task Pool** task rows with neutral default cards and task-color hover emphasis, reducing visual noise while keeping priority context available on interaction.
- Improved **Calendar Task Pool** status icons with pinned-style spacing, making the icon border feel less cramped while keeping the compact sidebar layout.

### Changed
- Renamed **File Task Overlay** settings to **Task Wikilink Overlay**, while migrating existing overlay chip and action preferences to the new setting names.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 1016/1016 Phase 5 regression checks.

## [1.7.1] - 2026-06-28

This release smooths a few busy edges after 1.7.0. Template variables are more useful for repeatable task creation, planning views have more room on desktop, docs auto-update timing is clearer, and inline task rows recover more cleanly after edits.

### New
- Added **Template Variables** for `{{status}}` and `{{priority}}`, so file task templates and pasted inline snippets can fill the current default workflow status and priority automatically.

### Improved
- Improved **Kanban, Calendar, and Filter View** on desktop by hiding Obsidian's duplicate native view header in the main workspace, giving planning and filtering surfaces more room while keeping Operon's own controls in place.
- Improved **Operon Docs auto-update** so it refreshes docs after Operon version updates instead of checking on every startup, matching the setting description more closely.
- Improved **Pinned Tasks** polish with clearer description hover color in dark themes and sidebar spacing that keeps the first pinned task from sitting tight against the top and left edges.
- Improved **Task Finder** search field styling so its border, background, and focus shadow match the calmer Task Creator description field.

### Changed
- Changed **Operon storage** to use canonical plugin storage only, removing the old vault-root `.operon` fallback and Settings cleanup prompt after multiple releases on the new storage layout.

### Fixed
- Fixed **inline task rendering** briefly showing raw `{{...}}` metadata after Task Editor saves, checkbox conversion, Tasks emoji conversion, or inline task creation, so updated task rows settle back into the rendered Operon view without requiring an extra click.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 993/993 Phase 5 regression checks.

## [1.7.0] - 2026-06-25

This update focuses on making Operon easier to understand and reuse inside a real vault. The official docs wiki can now be downloaded into `Operon/Docs` and kept aligned with your local settings, giving both humans and agents a clearer reference point for working with tasks, templates, and configured properties.

### New
- Added **Operon Docs download settings** in Core > General, so the official docs wiki can be downloaded or kept updated inside `Operon/Docs` with local property-name mapping.
- Added a **Calendar Task Pool filter toggle** so the sidebar Task Pool can follow the active Calendar preset filter; new installs enable it by default while existing users keep their current global-pool behavior unless they turn it on.
- Added **New File Task Creation Defaults** so Task Creator can optionally open in File Task mode and preselect a chosen file-task template without changing the inline-first default.
- Added **Template Placeholders** for Operon file task templates: `{{date}}`, `{{datetime}}`, `{{taskDescription}}`, `{{note}}`, `{{dateStarted}}`, `{{dateScheduled}}`, and `{{dateDue}}`, plus direct `{{date}}` and `{{datetime}}` resolution in pasted inline task snippets.

### Improved
- Improved **Priority** and **Pipeline** color controls in Settings so status and priority colors use Operon's searchable color picker instead of the native browser picker.

### Fixed
- Fixed **Convert to file** in Live Preview for inline tasks with carried-over checkboxes, so the source line updates atomically and no longer leaves a blank file-task label until the next click or refresh.
- Fixed Obsidian 1.6.5 CSS compatibility warning for file task overlay nested wikilinks while keeping their subtle dotted link affordance.
- Fixed **Convert to file** in Live Preview for task titles containing wikilinks, so the new file-task overlay label appears immediately without requiring a page refresh.

### Validation
- Local validation passed `npm run docs:sync-runtime:test`, `npm run check:local`, `npm run release:guard`, and `git diff --check`, including docs sync runtime tests, strict linting, production build, release guard, and 1042/1042 Phase 5 regression checks.

## [1.6.2] - 2026-06-23

This is a small workflow polish release for recurring tasks and file-task conversion. Recurring work is easier to scan directly from task rows, inline-to-file conversion preserves more checklist context, and file-task wikilinks render more cleanly across Live Preview and Reading View.

### New
- Added a **Recurrence compact chip** for recurring tasks, showing the recurrence summary in inline and filter task rows with a cleaner next-occurrence tooltip when available.
- Added **plain checkbox carryover for Convert to file**, so inline tasks can bring their scoped checkboxes into the new file task by default, with a File Task Conversion setting to keep the previous behavior when needed.

### Improved
- Improved **file task overlay** labels so nested wikilinks keep a lighter, consistent visual affordance without the heavy underline treatment.

### Fixed
- Fixed **Convert to file** in Live Preview so the new file-task link label refreshes immediately after conversion instead of appearing only after the next editor interaction.
- Fixed **Calendar Task Pool** scrolling on Windows desktop so long task pools no longer get trapped at the top of the sidebar.
- Fixed **file task overlays** so task titles that contain wikilinks render those inner links cleanly instead of letting nested wikilinks break the overlay label.
- Fixed **Reading View file task overlays** so recovering a nested wikilink artifact replaces only the broken link text and preserves surrounding paragraph text.

### Validation
- Local validation passed `npm run check:local` and `git diff --check`, including strict linting, production build, release guard, and 1025/1025 Phase 5 regression checks.

## [1.6.1] - 2026-06-21

Phone calendars have less room for theory.

The previous release brought external calendar and tracked-time columns into Time Tracker Grid. That made the **Day** view much more useful, especially when you want to compare planned work with what actually happened. But on a phone, the same extra context can become too tight too quickly.

This update adds a **2 Days** mobile Calendar mode and per-mode Calendar presets, so each view can have a different job. Day can stay focused on planned, external, and tracked time, while 2 Days or 3 Days can use a cleaner planning preset when you need more range and less detail.

### New
- Added a **2 Days** option to the mobile Calendar view cycle, giving Time Tracker Grid and dense mobile calendars a middle ground between Day and 3 Days.
- Added per-mode mobile Calendar preset settings, so Agenda, Day, 2 Days, and 3 Days can each open with their own chosen Calendar preset.
- Added mobile Calendar cycle toggles, so Agenda, Day, 2 Days, and 3 Days can be included or skipped while keeping at least one mobile mode available.
- Added **Convert to file** and **Convert to inline** contextual menu actions, making inline/file task conversion available directly from task surfaces, including existing Kanban and Time Session History menus after migration.
- Added **Pipeline descriptions** in settings, so each workflow can carry human-readable and agent-friendly guidance for task creation.
- Added **Priority descriptions** in settings, so each priority level can explain when humans and agents should use it during task creation and planning.

### Fixed
- Fixed **Calendar** background refreshes so Time Tracker Grid and sidebar state updates no longer steal focus while typing in notes, Task Creator, Task Finder, or Calendar search fields.
- Fixed **Log as tracked** so Calendar timed blocks keep their exact planned start and end times instead of snapping tracked sessions to the visible grid interval.
- Fixed **Mobile Calendar** timed task moves so dropped tasks persist, and kept the time grid from jumping after timed moves or slot-created tasks refresh.
- Fixed **Reading View inline task** styling so rendered task rows keep Live Preview-aligned spacing without using CSS flagged by Obsidian's compatibility checks.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 1003/1003 Phase 5 regression checks.

## [1.6.0] - 2026-06-19

Planning time and tracking time now sit closer together.

This release introduces **Time Tracker Grid**, a Calendar preset built for comparing planned work, external calendar blocks, and completed tracked time in the same day view. It also expands Operon's multilingual surface with Chinese localization and tightens several task creation, reading, and calendar interactions around the new planning workflow.

### New
- Added **Chinese localization** for Simplified and Traditional Chinese, including Settings language selection, translated UI strings, Chinese date parsing, repeat summaries, calendar wording, task editing labels, and filter surfaces.
- Added **Time Tracker Grid** as a Calendar preset for desktop and mobile Day/3 Days views, showing planned tasks, external calendar events, and tracked sessions in separate per-day lanes.
- Added **Time Tracker Grid** daily totals for planned, external, and completed tracked time, making it easier to compare what was planned with what was actually tracked.
- Added tracked-session editing directly from **Time Tracker Grid**, including session selection, move/resize editing, edit and delete modal access, stale-session feedback, and read-only handling for active or unassigned timers.
- Added **Log as tracked** actions for past planned blocks, so planned Calendar time can be recorded as tracked time without rewriting existing tracker history.
- Added mobile and future-day behavior for **Time Tracker Grid**, including contained narrow columns, lane headers, read-only external events, active timer visibility, and automatic hiding of tracked-time lanes on future dates.

### Improved
- Improved **Parent-Child task inheritance** so native task tags can be added as an optional inherited field, while seed tags from Calendar, Kanban, and Task Creator remain preserved.
- Improved **Calendar** and **Kanban** preset controls so Task color source selectors, buttons, and dropdowns use a more consistent compact style.
- Improved **Date Picker** result rows so ISO dates have a little more room and no longer truncate before the weekday column.
- Improved **Calendar** day highlighting with calmer today and weekend treatment while keeping today's day text and lane labels easy to spot.
- Improved **Task Creator** and **Task Editor** focus styling so description, note, and editor fields follow the task color when available.
- Improved the **Task Editor** Core controls so date/time, Estimate, and Subtract Delta controls follow the more compact Add Recurrence Rule height.
- Improved tracker session editing reliability across Calendar, Time Session History, and Task Editor with safer edits, clearer context, and cleaner recovery when persistence fails.

### Fixed
- Fixed **Reading View inline tasks** so Project Serial chips stay with metadata chips, stale indexes no longer expose raw `{{...}}` task fields, wikilink overlays stay stable, and rendered task rows keep normal Obsidian list spacing.
- Fixed first generated **when-done recurring inline tasks** keeping the previous start date when the source task only had a start date.
- Fixed **Calendar inline task creation** so choosing a parent task in Task Creator places the new task through the parent-aware flow before using the Calendar save target.
- Fixed **Calendar task status icons** so normal scheduled, timed, due, finished, and mobile task items can be clicked again while projected future occurrences and active tracker blocks remain read-only.

### Validation
- Local validation passed `npm run check:local`, `npm run release:guard`, and `git diff --check`, including strict linting, production build, release guard, and 997/997 Phase 5 regression checks.

## [1.5.0] - 2026-06-17

Some tasks stay small. Some become projects.

This release improves the second case. Operon now has better tools for seeing project structure, creating subtasks with the right context, and opening nested work without rebuilding your view by hand.

**Project Serials** add readable parent IDs to task trees. They make project relationships visible in the interface while keeping Operon's stable task IDs untouched.

**Selectable inheritance rules** make child tasks more predictable. You decide which parent fields should flow into new subtasks, and Status can either follow the parent pipeline or start from the default pipeline.

The contextual menu now understands more of the work around a task. **Subtasks**, **Create subtask**, **Checkboxes**, and especially **Dynamic Subtasks Filter** make it easier to open the right project layer from the task you are already looking at.

### New
- Added **Spanish localization**, including Settings language selection, translated UI strings, Spanish date parsing, calendar wording, task editing labels, and filter surfaces.
- Added **Project Serials** for parent task trees, showing read-only visual serial chips without changing real Operon task IDs; serial display refreshes when settings change, prefixes can be renamed inline, and numbers removed from the end of a series can be reused while middle gaps remain reserved.
- Added **Parent-Child task inheritance** as a separate Relationships section with compact single-line field rows and Workflow Picker-style field tokens, so child tasks can inherit only the parent fields you choose while Status can start from either the parent pipeline or the default pipeline.
- Added **Subtasks**, **Create subtask**, and **Checkboxes** contextual menu actions, with migration for existing custom menus so the new actions appear in the intended order where supported.
- Added **Dynamic Subtasks Filter** as a centered contextual window for tasks that already have subtasks, with its own auto-expand limit, open-only toggle, locked filter template, higher desktop placement, page-preview layering, and a single close button.

### Fixed
- Fixed **Calendar toolbar** controls picking up preset dropdown styling, so navigation icons stay centered and the preset selector keeps its compact chevron on hover.
- Fixed **Kanban contextual Checkboxes** opening with leftover hover-menu text or tooltip fragments visible behind the checkbox popover.

### Validation
- Local validation passed `npm run check:local`, `npm run release:guard`, `git diff --check`, and `npm audit`, including strict linting, production build, release guard, and 952/952 Phase 5 regression checks.

## [1.4.1] - 2026-06-15

This release is a compact visual consistency pass for Operon's busiest surfaces. It reduces theme-related button noise across editors, pickers, calendars, sidebars, and tracking controls while adding a couple of practical improvements to file-task creation and saved preset filters.

### Improved
- Improved **Create file task** so running it without selected text, a source line, or an inline task opens Task Creator in File mode instead of immediately creating a placeholder file task.
- Improved **Calendar** and **Kanban** preset filter controls with compact Create, Edit, Choose, and Clear actions, making saved filters easier to build and adjust from preset settings while keeping the preset panel easier to scan.

### Fixed
- Fixed Obsidian theme button backgrounds showing gray fills over Operon's newer transparent bordered styling across Task Editor, Calendar toolbar, sidebars, lane controls, pickers, tracking session controls, and the tracked session editor modal.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 927/927 Phase 5 regression checks.

## [1.4.0] - 2026-06-13

This update centers on the new **Color Picker** and **Color Palette** settings. Colors are now easier to find, compare, and adjust: searchable named colors, tone and hue controls, custom previews, copyable hex values, localized names, and a curated default palette make Operon's colors work for both quick search and manual tuning.

It also tightens the everyday interface surfaces where repeated task work happens: Calendar sidebars, Filter Builder, shared pickers, and the Task Editor.

### New
- Added a new **Color Picker** and **Color Palette** settings experience, with searchable named colors, tone and hue controls, custom color preview, copyable hex values, localized color names, and a curated default palette for Operon's 28 named colors.
- Added **Workspace Tweaks** settings for optional scrollbar hiding, Properties collapsing, and compact sidebar tab icons, so small Obsidian workspace refinements can be managed from Operon.
- Added a **Task Editor autosave delay** setting, so users can choose how quickly typing edits autosave after they pause while closing the editor still saves immediately.

### Improved
- Improved Calendar **Calendars** and **Task Pool** controls with a denser preset layout, a new **Finished Tasks** mode, clearer search feedback, remembered pool mode, and better keyboard behavior.
- Improved **Filter Builder** condition field selection with a searchable picker, making long canonical and custom key lists easier to scan.
- Improved Operon's **pickers** with bordered controls, clearer selected and hover states, and more consistent action styling across date, status, priority, repeat, list, relationship, estimate, icon, and custom field pickers.
- Improved the **Task Editor** with updated header controls, workflow fields, tracking sessions, duration summaries, description and notes sections, parent/subtask context, checkbox progress, localized progress labels, and a clearer dirty-state save indicator.

### Fixed
- Fixed **Task Editor file body** layout issues so file-body panels no longer start clipped or shifted when opened from file tasks or inline tasks.

### Validation
- Local validation passed `npm ci`, `npm run check:local`, and `npm audit`, including strict linting, production build, release guard, 926/926 Phase 5 regression checks, and 0 reported vulnerabilities.

## [1.3.0] - 2026-06-11

This release makes **Custom Keys** a much more powerful part of Operon. You can now define your own task keys in Settings and use them across the places where real task work happens: Task Editor, Task Creator, compact chips, filters, search, embedded filters, Kanban sorting, and Kanban swimlanes.

It also continues the calmer Operon interface direction from the previous release. Task editing, creation, picker controls, Pinned Tasks, FlowTime, Task Finder, and contextual menus now share more of the same compact, bordered, tool-like visual language.

### New
- Added **Custom Keys** management in Settings, giving user-defined task keys their own Core page with field types, icons, descriptions, usage indicators, ordering, and safer delete confirmation.
- Added support for **Custom Keys** across Task Editor, Task Creator, Live Preview field menus, compact task chips, Filter Builder, task search, embedded filter search, Kanban sorting, and Kanban swimlanes.
- Added dedicated **Custom Key pickers** for text, list, number, date, and datetime fields, so user-defined keys can be edited with controls that match their field type.
- Added **Custom Key suggestions** from existing vault frontmatter values, so text and list pickers can reuse values already present in matching properties, not only values indexed from Operon tasks.
- Added wikilink-aware **Custom Key** display, including plain labels, Page Preview support, and linked-note opening for wikilink-backed custom values where the chip is interactive.
- Added a **Kanban swimlane visibility** toggle for Custom Keys, so user-defined keys only appear as swimlane grouping options when explicitly enabled.
- Added a **mobile context menu auto-hide** setting so touch menus can close automatically after a user-defined delay.

### Improved
- Improved **Task Editor file body** spacing so heading collapse chevrons stay easier to see and click inside the embedded editor.
- Improved **Task Editor workflow pickers** with a compact icon rail, letting workflow fields open from field icons while existing values stay visible below.
- Improved **Task Editor workflow picker spacing** so the new icon rail is grouped more clearly with the Core section and has better separation from surrounding fields.
- Improved **New Operon Task** toolbar icons with hover tooltips that follow the selected task color or fall back to the accent color, making icon-only task fields easier to identify without changing the compact creator layout.
- Improved **New Operon Task**, **Task Finder**, **Kanban search scope**, **FlowTime**, **contextual task menus**, **Pinned Tasks**, and **plain checkbox list editor** controls with calmer bordered styling and clearer selected states.
- Improved **Time Session History** rows with hover-revealed secondary actions, finished-task replay buttons, softer finished-task borders, aligned task icons, centered task titles, calmer session counters, and clearer edit targets.
- Improved **Inline Tasks settings** spacing and active-row highlighting so conditional save-location fields feel cleaner and less crowded.
- Improved **Priority settings** with a bordered editor frame that matches Pipeline settings and keeps the Add Priority action visually grouped with the priority list.
- Improved **Settings Search** coverage for Location Map, Mobile Calendar, Mobile Kanban, Relationships, Recurrence, Tracker, and Pinned Dock settings in Obsidian 1.13.
- Improved table-like settings pages so State Icons, Task Finder, Context Menu, Task Editor, and Mobile Task Editor keep their stable native page rendering for custom rows, matrices, and picker lists.
- Improved **Recurrence settings** layout so YAML cleanup rules have clearer spacing, a cleaner section title, and a less crowded Add Property Cleanup Rule action.
- Improved task **note action** icons so Live Preview, Reading View, Filter rows, and file task overlays use the task color when available and fall back to the accent color.

### Changed
- Changed first-run **Pinned Tasks** defaults so pinned cards start without task-color tinting and active timer tasks are pinned automatically.
- Changed the new-user default for **Task Editor line numbers** to off, giving the file body panel a cleaner first-run editing view while keeping the setting available.

### Fixed
- Fixed **Pinned Tasks** sidebar mode so the floating dock hides immediately, stays hidden after restart, and the pinned tasks command opens the configured surface instead of reviving the dock.
- Fixed **Settings Search** subpages in Obsidian 1.13 so Keymapping, Interface, and Mobile settings open through stable native page shells instead of occasionally rendering blank or missing sections.
- Fixed **Kanban** optimistic card previews for multi-value swimlanes, so moving one tag, context, assignee, or Custom Key list value follows the same lane behavior as the saved write.

### Validation
- Local validation passed `npm run check:local` and `git diff --check`, including strict linting, production build, release guard, and 919/919 Phase 5 regression checks.

## [1.2.1] - 2026-06-09

I used this release to start tightening Operon's visual language. **Linear** has been one of the references in my head: calm, compact, structured, and very much a tool rather than a decorative app.

The first visible result is the new **task chip** direction, plus smaller polish passes across **Kanban**, **Calendar**, **filters**, **pickers**, and **menus**. Obsidian themes can make this tricky, so I am taking it gradually: a few elements per bump, tested against real workflows instead of chasing a huge redesign.

### Improved
- Refined Operon's **interface polish** across Task Chips settings, chips, pickers, Kanban, Calendar, Filter views, Task Creator, Task Finder, FlowTime, Time Session History, tooltips, and action menus with calmer colors, more structured corners, cleaner guide lines, better-aligned controls, consistent chip hover behavior, and focused subpages for dense chip settings.
- Improved **task contextual menus** on mobile with steadier long-press timing and shared behavior across task surfaces, so touch actions like **Unschedule** stay easier to reach.
- Improved **Dynamic File Task Filter** grouping and sorting so the current file task stays visible at the top, direct subtasks can be grouped below it, descendants stay nested under their parent, **Happens on** works as a sortable date field, and custom sort rules apply inside expanded subtask trees.

### Fixed
- Fixed remaining **Dynamic File Task Filter** and compact chip polish issues, including Live Preview width alignment after pane geometry changes, mobile Location Map chip previews, and duplicate compact chip CSS declarations.

### Validation
- Local validation passed `npm run check:local` and `git diff --check`, including strict linting, production build, release guard, and 887/887 Phase 5 regression checks.

## [1.2.0] - 2026-06-08

This release gives **normal markdown checkboxes** a clearer role inside Operon workflows. Lightweight checklists now show progress beside file tasks and inline tasks. The **mini editor** keeps small checklist work close without converting checkboxes into Operon tasks.

It also brings the **Operon Day Picker** into more date surfaces. Date picking should feel familiar wherever you are working in Operon.

### New
- Added the **Operon Day Picker** across date and datetime fields, so choosing dates feels the same whether you are editing a task, creating one, filtering, setting recurrence, or working directly in Live Preview, Reading View, and the Inline Task Bar.
- Added a lightweight **normal checkbox workflow** for file tasks and inline Operon tasks. Plain markdown checklists now show progress in task rows and overlays, and a small editor lets you add, review, complete, extend, pin, and save checkbox items while keeping them as ordinary markdown.

### Improved
- Improved **Date Picker** suggestions so upcoming dates are easier to reach first, typed dates do not repeat above the calendar, short entries like `22 d` and `22 m` still find useful matches, and past dates stay available when you ask for them.
- Improved **Filter rows** and **file task overlays** so Operon subtasks and plain checklist progress are easier to tell apart, with clearer chips, shorter tooltips, and per-surface **Open checkboxes** controls.

### Fixed
- Fixed **Task Finder** rows looking squeezed under themes with broad modal button styling, including Velocity.
- Fixed **Task Editor** file body chips looking uneven under themes with broad modal button styling, including Velocity.
- Fixed completed recurring task history continuing to show future projected entries in **Calendar** when there is no open task left in the series.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 879/879 Phase 5 regression checks.

## [1.1.7] - 2026-06-06

This release introduces **Location Map** support as a first-class part of Operon tasks, with map picking and chip previews powered by the **Obsidian Maps** plugin when it is enabled. Tasks can store `lat, lng` coordinates, use Places/Map/Manual picking, show map-backed previews, and connect more naturally to real-world places; smaller Calendar, Date Picker, Filter editing, and Repeat picker updates smooth the surrounding planning workflow.

### New
- Added **Location Map** support for the canonical `location` task field, with `lat, lng` coordinate storage, Places/Map/Manual picking in Task Creator and Task Editor, **Obsidian Maps**-powered chip previews, saved place markers, light-map settings, place-note visuals, and desktop preview controls for resizing, moving, and pinning maps.
- Added a **Calendar day title action** setting, so clicking or tapping day headers can either create/open the daily note or do nothing.

### Improved
- Improved **Calendar Time Grid** overlap and refresh handling so Operon tasks stay readable while external calendar events sit behind them as availability context, with stable scrolling, sidebar layout, and separated external-event stripes.
- Improved **Date Picker** suggestions so populated date and datetime fields keep the current value at the top while still showing quick choices like tomorrow, next week, and next weekend.
- Improved **Filter editing** with sidebar header access for adding filters and edit modal quick actions for copying embed code, duplicating filters, and removing the current filter without returning to the Settings list.

### Changed
- Changed the **Repeat picker** to use a Reference date for recurrence anchoring instead of treating that picker value as Scheduled Date, keeping user-facing Start Date, Scheduled Date, and Due Date fields separate from the recurrence engine.

### Fixed
- Fixed indented inline tasks losing their markdown indentation after updates from the **Task Editor**.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 845/845 Phase 5 regression checks.

## [1.1.6] - 2026-06-04

This release brings Operon into German and French, while also tightening language switching and Tasks emoji recurrence conversion so multilingual task workflows feel more native.

### New
- Added **German localization**, including explicit Settings language selection, translated UI strings, German repeat summaries, pinned task surfaces, Task Finder scopes, time tracking session terminology, filter materialization messages, and the pinned sidebar task editor label.
- Added **French localization**, including explicit Settings language selection, translated UI strings, French natural-language date parsing, Task Finder wording, time tracking session terminology, Kanban labels, and filter materialization messages.
- Added **Tasks emoji conversion** support for `🔁 every ...` recurrence rules, so supported recurrence syntax becomes Operon repeat fields in both single-line and selection conversion while unsupported syntax is still preserved in the leftovers note.

### Fixed
- Fixed the **Settings language selector** so changing languages saves safely without rebuilding the current Settings page into a blank screen.
- Fixed **Turkish Settings translations** so Core, Keymapping, Recurrence, Status Icons, and Task Chips use consistent Turkish wording.
- Fixed the update **release notes popup** showing only the newest unseen release; it now shows the latest five releases, matching the Settings release notes view.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 821/821 Phase 5 regression checks.

## [1.1.5] - 2026-06-03

This release makes Daily Note task capture smoother, gives Operon a built-in place to revisit recent updates, and makes pinned task state more reliable across old and new storage paths.

### New
- Added a release notes entry at the top of Operon Settings with a “See what's new” button and a recent-updates window, so users can review the latest Operon improvements, fixes, banners, and videos at any time.
- Added Daily Note defaults for new Operon inline tasks, letting users automatically fill Start Date and/or Scheduled Date from the note date while preserving explicit task dates.

### Improved
- Improved pinned task syncing by storing pin state in Operon's canonical plugin data package with legacy fallback, conflict-aware merges, and automatic tombstone cleanup.

### Fixed
- Fixed pinned tasks not auto-unpinning immediately after completion in some Task Editor and status update flows.
- Fixed pinned task migration so a malformed old state file no longer blocks importing valid legacy pinned cache data.
- Fixed Reading View inline task rendering so task metadata resolves from source lines more reliably, preventing raw `{{...}}` fields from leaking on desktop preview in edge cases.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 814/814 Phase 5 regression checks.

## [1.1.4] - 2026-06-02

### New
- Added Dynamic File Task Filter for YAML file tasks, showing an automatic filter surface with a customizable visible name, descendant-aware search, and subtask auto-expand limit at the top or bottom of the file body in Reading View and Live Preview without writing filter blocks into notes.
- Added a Task Editor setting to hide source line numbers in the file body panel, so users can keep the editor cleaner when line references are not needed.

### Improved
- Improved the Dynamic File Task Filter settings section by removing redundant intro copy and making the first setting description carry the essential context.
- Improved Calendar and Kanban task titles so normal wiki-links are clickable with Page Preview support while file-task links stay visually lightweight.
- Improved the Dynamic File Task Filter default icon to better distinguish the automatic file-task filter from ordinary saved filters.
- Improved the filter editor icon picker so saved filters and Dynamic File Task Filter use the same stable icon picker modal as pipeline and priority settings.
- Improved filter editor button feedback with accent hover states for add actions and a red hover state for Cancel.
- Improved the filter editor layout with aligned name, grouping, and sort controls, and gave Dynamic File Task Filter a sensible default sort preset users can change.
- Improved filter search results so flat search mode respects each filter's configured sort order, including embedded and Dynamic File Task Filter surfaces.

### Fixed
- Fixed file task overlay progress counts lingering after the last subtask was deleted.
- Fixed file task overlay double-check markers so they only appear when the linked task itself is complete and all descendants are complete.
- Fixed Kanban preset deletion in Settings leaving an empty native settings page instead of returning to the populated Kanban settings.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 785/785 Phase 5 regression checks.

## [1.1.3] - 2026-06-01

### Fixed
- Fixed remaining Self-hosted LiveSync status overlay interference in Operon custom views, including Kanban collapse controls and Calendar drag and drop.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 761/761 Phase 5 regression checks.

## [1.1.2] - 2026-06-01

### New
- Added a mobile Calendar Day and 3 Days all-day collapse button, so phone users can temporarily give the time grid more room without changing Calendar settings.

### Fixed
- Fixed mobile Calendar Day and 3 Days views stopping short of the bottom of the panel by sharing the Agenda layout's bottom clearance behavior.
- Fixed Operon custom views being disrupted by Self-hosted LiveSync's in-editor status overlay while keeping LiveSync sync behavior unchanged.
- Fixed the Task Editor status picker becoming unavailable after changing the status once.
- Fixed wiki-links in Filter view task titles rendering as plain text instead of Obsidian links with Page Preview support.
- Fixed file-task wiki-link overlays in Filter views and task rows so overlay chips, quick actions, status-colored icons, and escaped/code/embed-style wiki-links behave consistently.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 759/759 Phase 5 regression checks.

## [1.1.1] - 2026-05-31

### New
- Added a blocked-task dialog for dependency-blocked tasks, showing why a status change was prevented and offering quick actions for blocker tasks.
- Added Obsidian 1.13 Settings Search support for Operon settings while preserving the existing settings UI on older Obsidian versions.

### Improved
- Improved dependency handling so `blocking` and `blockedBy` stay synchronized, reject invalid self-links or cycles, repair missing inverse links after indexing, and appear consistently in chips, filters, Task Finder, file task overlays, and the mobile Task Editor.
- Improved Operon's settings experience with searchable native Settings pages, modal icon pickers, grouped sections, clearer wording, and consistent input styling across complex settings pages.
- Improved plugin storage handling by moving canonical settings, state, runtime, and cache data into Obsidian's plugin configuration area, with safer `data.json` reloads, legacy fallback, and manual `.operon` cleanup.
- Improved Calendar and Kanban preset editors with Save and Cancel actions, so draft changes can be reviewed or discarded consistently before updating views.
- Improved mobile Calendar Day and 3 Days empty-slot taps so they open the slot action dialog instead of jumping straight into Task Creator, matching desktop behavior and allowing task assignment or tracked-session creation first.
- Improved status and state icon controls with a more compact State Icons fallback dropdown and easier-to-scan status picker spacing.

### Changed
- Moved Operon's canonical plugin data from the legacy vault-root `.operon` folder into Obsidian's plugin configuration storage, leaving `.operon` as a read-only migration fallback.

### Fixed
- Fixed dependency blocking so active `blockedBy` predecessors prevent completion and workflow status changes from status cycling, checkbox completion, Task Editor saves, Live Preview updates, Kanban moves, and timer-start automation.
- Fixed dependency validation so multi-field edits, passive repairs, and Task Creator drafts reject invalid dependency graphs before writing files or inverse links.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 754/754 Phase 5 regression checks.

## [1.1.0] - 2026-05-30

### New
- Added a mobile-first Calendar surface with Agenda, Day, and 3 Days views, including touch creation, swipe navigation, drag/drop scheduling, external calendars, projected occurrences, and phone-focused controls.
- Added a mobile global quick-create button that opens Task Creator from phone screens, can be dragged to a remembered position, can optionally hide in Calendar or Kanban, and still stays out of modal and keyboard flows.
- Added a Pinned Tasks sidebar mode with a desktop display setting, keyboard-accessible task rows, desktop contextual quick actions, and mobile-first sidebar behavior, so pinned tasks remain easy to reach on touch screens without changing the existing floating dock state.
- Added delayed duplicate `operonId` alerts with a status bar indicator and Core settings for popup auto-open and alert delay, so automation-heavy workflows are not interrupted by immediate conflict popups.
- Added Kanban mobile layout controls for mobile mode, max width, swimlane rail visibility, rail width, and horizontal status snap defaults.

### Improved
- Improved Kanban mobile layout by keeping headers fixed and using compact swimlane rails to give narrow touch screens more usable board space.
- Improved Kanban mobile snap mode so dragging a card near the left or right edge advances to the adjacent status column.
- Improved Kanban mobile dragging so holding a card near the top or bottom edge scrolls through tall swimlane boards.
- Improved Kanban mobile card gestures so short swipes on a card scroll the cell or board on the intended axis, while long-press still starts card dragging with a visible drag preview.
- Improved Kanban mobile cell quick-add so tapping an empty cell reveals a smaller centered add button without changing desktop hover behavior.
- Improved Kanban mobile search controls so task finder icons wrap onto additional rows and the scope picker stays within the phone viewport instead of being clipped on narrow screens.
- Improved the Kanban search field by replacing the long placeholder with a compact scan-search icon.
- Improved the Kanban toolbar on phones by replacing crowded board buttons with a compact board selector.
- Improved Task Finder on phones with a compact full-width layout and horizontally scrollable scope buttons, making search easier to use when the mobile keyboard reduces screen space.
- Improved Task Creator on phones with a compact keyboard-aware layout, horizontally scrollable field toolbar, and shorter template action label.
- Improved Task Creator on phones so field pickers open in one consistent surface, creator actions stay directly below the toolbar, and the creator fills the available mobile panel area.
- Improved mobile Calendar Agenda with configurable past and future day windows, optional completed-item visibility, and Today refocus, making longer phone agendas predictable while keeping empty days stable and scannable.
- Improved mobile Calendar Day and 3 Days scroll behavior so task edits and refreshes keep the current time position, while Today still jumps to a useful current-time focus.
- Improved mobile Calendar Day and 3 Days swipe transitions with a small sliding day buffer, making adjacent day changes feel smoother on phones.
- Improved Mobile settings with a dedicated top-level tab and General, Task Editor, Calendar, and Kanban subtabs.
- Improved Mobile Task Editor settings so canonical toolbar fields show inline task tokens while non-canonical actions keep their plain keys.
- Improved Task Editor on phones with a compact description-first layout, fixed description/note/core controls, configurable core icon rail, full-width workflow selection rows, auto-closing mobile workflow pickers, and a modal-contained, layout-isolated picker surface that opens without disturbing the editor behind it.

### Changed
- Mobile Calendar now activates only on phones, preserving desktop Calendar behavior in narrow desktop sidebars.
- Duplicate `operonId` conflicts now default to a delayed notice and status bar alert instead of opening the duplicate manager immediately; the manager can still be opened manually or re-enabled for automatic opening.
- Kanban collapse rules now treat empty swimlanes according to visible tasks after auto-collapsed finished columns are ignored, matching what users see on the board.
- New Kanban presets now start with finished-column auto-collapse disabled, matching the first-board default while preserving existing preset choices.

### Fixed
- Fixed Operon Settings jumping back to the top after changing or reordering settings lower in the page.
- Fixed tapping Calendar time-grid tasks on touch devices so a short tap opens the task editor after the new long-press drag gesture.
- Fixed Calendar time-grid hour labels and the current-time marker so they follow the 12-hour or 24-hour time format setting.
- Fixed Kanban auto-collapse toggles sometimes not expanding auto-collapsed columns or swimlanes until another render happened.
- Fixed saved Kanban collapse state leaking across pipeline or swimlane grouping changes in the same preset.
- Fixed Kanban mobile layout controls not activating in the Obsidian mobile app when the coarse pointer media query is unavailable.
- Fixed Settings task and pipeline status icon pickers opening invisibly in themes that transform Obsidian settings modals.
- Fixed Task Creator floating pickers opening invisibly in themes that transform or clip Obsidian modals.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and 682/682 Phase 5 regression checks.

## [1.0.7] - 2026-05-27

### New
- Added a Completed copy option for When done recurring inline tasks, so users can replace the completed row with the next occurrence when past completed copies are not useful.
- Added Calendar touch controls for timed time-grid dragging, letting touch users enable task moves and tune long-press delay and cancel distance.

### Improved
- Improved Calendar touch dragging for timed tasks, so phone, tablet, and pen users can long-press a time-grid task and move it without changing desktop drag behavior.
- Improved Kanban on narrow touch screens by compacting swimlanes and hiding board chrome while scrolling, leaving desktop Kanban unchanged.
- Improved Calendar recurring previews so When done tasks can show future projected occurrences without backfilling overdue missed days, while matching the visual treatment of other projected timed tasks.
- Improved the Repeat picker completed-copy tooltips so they use Operon's standard hover tooltip structure and avoid covering the picker action buttons.

### Fixed
- Fixed the Calendar sidebar on phones so Calendars, Task Pool, and Finished Tasks remain reachable below the quick actions.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and the full Phase 5 regression suite at 660/660 checks.

## [1.0.6] - 2026-05-26

### New
- Added a command to convert selected list items into Operon inline tasks, including checkbox lines, Tasks emoji lines, bullets, numbered items, selected indentation-based subtask links, normal inline inheritance for top-level converted items, Tasks priority emoji handling that falls back to Operon's default priority when no priority emoji is present, and scheduled-date emoji handling that uses the configured scheduled status target.

### Improved
- Improved the Demo Workspace command reference for selection-to-task conversion, clarifying how indented selected lists become parent-child task trees.
- Improved Tasks emoji conversion so scheduled-date emoji metadata uses the configured scheduled status target in both single-line and selection conversion.

### Changed
- Demo Workspace files are now created in `Operon/Demo Workspace`, keeping bundled demo tasks separate from regular Operon task notes.

### Fixed
- Fixed Tasks emoji conversion leaving completed or cancelled emoji dates with a default workflow status; converted tasks now use the configured finished or cancelled status.
- Fixed file tasks created from selected text or a normal note line leaving Templater commands unprocessed; Operon now creates an empty target file first, runs Templater with that file as the creation context, and then writes the final file-task content before replacing the source text with the new file-task link.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and the full Phase 5 regression suite at 649/649 checks.

## [1.0.5] - 2026-05-25

### New
- Added Active File as an inline task default save location, so New Operon Task can write inline tasks into the currently active Markdown file using the configured heading keyword.
- Added Ask Every Time as an inline task default save location, so task creation surfaces can choose the target Markdown file at creation time without changing the default settings.
- Added optional auto-archiving for finished or cancelled file tasks, so completed file-task notes can move into a configured archive folder after a short safety delay.
- Added Task Editor workflow picker settings, including a Links picker row, so users can choose which workflow rows appear in the editor and reorder them without changing task metadata.
- Added a Calendar preset option and quick actions to hide future recurring occurrences, keeping planning views less crowded without hiding materialized tasks.
- Added a Calendar preset option and quick action to hide selected external calendars per preset, making crowded planning views easier to control without changing source selections.
- Added a Calendar quick action to cycle a preset's task color source from the toolbar or sidebar, with source-specific icons in the button and preset settings menus for faster visual tuning while planning.
- Added a Calendar quick action to update all external calendars from the toolbar or sidebar, so cached calendar events can be refreshed without opening settings.

### Improved
- Clarified Operon's vault, clipboard, and external calendar data behavior in the README, so users can understand Community Plugin scorecard disclosures more easily.

### Changed
- Moved external calendar visibility from source-level enablement to Calendar preset controls, while preserving previously disabled sources as hidden until they are selected in a preset.

### Fixed
- Fixed Kanban search clearing from the toolbar clear button leaving the board narrowed to the previous search results.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and the full Phase 5 regression suite at 642/642 checks.

## [1.0.4] - 2026-05-24

### New
- Added optional icons to pipeline statuses, so each workflow state can be prepared with its own visual marker in the pipeline settings.
- Added a fallback icon source setting for task state icons, allowing tasks without a taskIcon to use pipeline status icons before falling back to Open, Finished, or Cancelled icons.
- Added optional icons to priorities and a Priority icons fallback source, so tasks without a taskIcon can use priority-specific visuals before falling back to state icons.
- Added a File Task Migration tool, so existing notes can be converted into Operon file tasks by folder, tag, or property match with a review preview, live conversion progress, stale-scan protection, and a confirmation step.

### Improved
- Improved File Task settings organization by separating Daily notes from Excluded folders, making the daily-note task toggle read as its own section.

### Fixed
- Fixed Calendar inline task creation requiring the Daily Notes core plugin, so users who save inline tasks to a Specific File can create calendar tasks even when Daily Notes is disabled.
- Fixed user-owned `Related` frontmatter being hidden or treated as an Operon key mapping by retiring the unused related task-field mapping.

### Validation
- Local validation passed `npm run check:local`, including strict linting, production build, release guard, and the full Phase 5 regression suite at 619/619 checks.

## [1.0.3] - 2026-05-23

### New
- Added a Links task field, picker, and optional chips for storing and reusing multiple external web links on inline and file tasks, supporting raw URLs and named Markdown links.
- Added manual Kanban ordering per preset, so cards can keep a drag-defined order inside each board cell while new cards append naturally and duplicated presets preserve their saved order.
- Added Daily ToDo and Last Seven Days Open as default saved filters for new Operon setups, giving first-time users useful task views immediately.
- Added an Operon demo workspace for new users, with a first-run prompt and Settings button that create the Basics project with benefit notes on each task, a command reference note, a realistic setup project, reusable filters, and initialized parent totals without overwriting user edits.

### Improved
- Improved Tasks emoji line conversion so priority emojis now map into the user's ordered Operon priorities instead of being preserved only as leftover notes.
- Improved Calendar time grid scale settings with smaller 0.25x and 0.50x options for denser timed planning views.
- Improved Date Picker and DateTime Picker suggestions with compact aligned rows, making quick dates easier to scan without clipped bottom entries.
- Improved task chip customization with optional start and end time chips that show only the clock icon and time.
- Improved Kanban boards with No swimlane selected by hiding the unused swimlane column, giving status columns more room.
- Improved Kanban preset sorting controls with clearer spacing before the appearance settings, making the preset editor easier to scan.

### Changed
- Daily Notes targets now follow the date format configured in Obsidian's Daily Notes core plugin, including custom Moment-style formats such as dotted dates, nested year/month folders, and weekday names.
- Task Editor date fields now use canonical date labels and compact time-only datetime labels while keeping field icons visible after selection.

### Fixed
- Fixed Calendar navigation date buttons showing today's date while another date is focused, so they now display the focused date while still jumping back to today when clicked.
- Fixed Task Chips settings jumping back to the top after toggling chip visibility or display controls.
- Fixed No swimlane Kanban boards hiding cards when an old hidden swimlane collapse state was still saved.
- Fixed Kanban inline task creation ignoring the configured inline task save location, so Kanban-created inline tasks now respect Specific File and Daily Notes modes.
- Fixed numeric settings inputs snapping back while editing, so values such as Kanban expanded column width can be deleted and retyped normally before saving.

### Validation
- Local maintainer validation passed `npm run check:local`, including strict linting, production build, release guard, and the full Phase 5 regression suite at 595/595 checks.

## [1.0.2] - 2026-05-20

### Fixed
- Restored compact inline chip sizing after the Obsidian CSS lint-safe reset changes and added release guard coverage for the lint-sensitive CSS patterns that caused the regression.

## [1.0.1] - 2026-05-20

### Fixed
- Cleaned Obsidian CSS lint warnings by replacing broad resets, text-decoration subproperties, multicolumn-triggering gap declarations, `display: contents`, duplicate declarations, and duplicate selectors with release-safe CSS.
- Normalized the `LICENSE` file to the standard GPLv3 text so GitHub can recognize the repository license while keeping project metadata on `GPL-3.0-or-later`.

## [1.0.0] - 2026-05-20

### Added
- Initial public release of Operon, a task management system for humans and agents in Obsidian.
- Added inline task and file task workflows with configurable fields, priorities, pipelines, filters, and task creation defaults.
- Added Task Creator and Task Editor flows for creating, editing, scheduling, linking, and organizing tasks.
- Added Calendar and Kanban views for planning tasks across time-based and workflow-based surfaces.
- Added pinned tasks, contextual task actions, Live Preview controls, Reading View controls, and compact task metadata displays.
- Added recurrence support for materialized recurring tasks, repeat-series state, and recurring file-task behavior.
- Added time tracking, FlowTime, status bar controls, and session history.
- Added optional external calendar source support with cached calendar rendering.

### Reliability
- Strengthened task write safety around dependency updates, parent-child task links, YAML/file-task preservation, indentation-preserving inline writes, and duplicate `operonId` conflicts.
- Improved `.operon` persistence durability with malformed store recovery, safer queued writes, unload flushing, repeat-series serialization, and external calendar cache guards.
- Hardened Calendar, Kanban, Live Preview, and Reading View surfaces against stale callbacks, orphan floating panels, preview cleanup leaks, empty preset recovery, and compact layout clipping.
- Reworked settings organization into a primary tab and subtab structure with Obsidian-native controls, accessible card shells, and release-ready settings navigation.
- Added a final settings accessibility cleanup for tab keyboard semantics, Workflow editor control names, and Kanban sort-rule controls.
- Expanded i18n and release hygiene checks for command labels, Kanban labels, time history labels, locale parity, package metadata, release assets, and acceptance docs.

### Compatibility and optional integrations
- Requires Obsidian 1.7.2 or newer.
- Uses Obsidian Daily Notes configuration for Calendar inline task insertion and Daily Note parent workflows when enabled.
- Uses Obsidian's hover-link/Page Preview event flow for modifier-hover task and chip previews.
- Optionally integrates with Templater when file task or Daily Notes templates contain Templater syntax.
- Optionally uses Natural Language Dates (`nldates-obsidian`) for date picker parsing, with built-in fallback parsing when unavailable.
- Supports external calendar sources through ICS parsing via `ical.js`.

### Release validation
- Public validation passes with ESLint at 0 warnings and 0 errors.
- `npm run check:local` passes locally, including strict linting, production build, release guard, and Phase 5 regression validation.
- Local maintainer regression validation passes Phase 5 at 567/567.
- Release guard validates package, manifest, lockfile, release assets, acceptance docs, and audited raw-string surfaces.
- `npm audit` reports 0 vulnerabilities.
- `node --check main.js` passes for the generated runtime.
- Added `versions.json`, CI, CodeQL, and semver-tag release automation for community plugin submission.

### Notes
- This is Operon's first public release history entry.
- Earlier internal development history is intentionally not included in the public changelog.
- Community plugin release assets are limited to `main.js`, `manifest.json`, and `styles.css`.
