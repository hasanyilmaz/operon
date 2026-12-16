---
Notes: Operon's context-aware commands
Icon: terminal
Color: "#475569"
Updated: 2026-12-16T00:43:10+01:00
---

# Command palette reference

Almost everything Operon does has a command in Obsidian's command palette. Open the palette and type `Operon` to see them. This page lists the commands by purpose.

Many commands are **context-aware**: the same command behaves differently depending on where you run it, such as on selected text, an empty line, an inline task, a normal note, a file task, or a task view. The descriptions below note when that matters.

This page is the index. The action commands link to a dedicated page with their full behavior; the view and feature commands link to the feature they open.

> **MEDIA-DOCS-022-1:** The command palette filtered to Operon, showing the available commands.

![MEDIA-DOCS-022-1 - Command palette filtered to Operon](https://raw.githubusercontent.com/hasanyilmaz/operon/main/docs/media/MEDIA-DOCS-022-1.png)

## Create tasks

- [[DOCS-084 Create New Operon Task|Create New Operon Task]]: opens the full [[DOCS-020 Task Creator|Task Creator]]. The safest starting point when you want Operon to guide you through the fields.
- [[DOCS-085 Create or edit inline task|Create or edit inline task]]: context-aware. On an empty line it creates a task; on plain text or a checkbox it converts or upgrades the line; on an existing task it opens the [[DOCS-021 Task Editor|Task Editor]].
- [[DOCS-086 Create file task|Create file task]]: creates a task that lives as its own note, optionally seeded from selected text or an inline task. See [[DOCS-013 File tasks|File tasks]].

- **Create task in Excalidraw**: with an editable drawing active, opens Task Creator and adds a card for the created task. See [[DOCS-147 Excalidraw Task Cards|Excalidraw Task Cards]].

## Create periodic notes

- **Create daily note**: opens today's Daily Note, creating it through Operon's existing Daily Note format, folder, and template flow when necessary. **Manage daily notes with Operon** must be enabled; otherwise the command makes no note and shows a short notice.
- **Create weekly note**: opens the current Weekly Note, creating it through Operon's existing Weekly Note flow when necessary. **Manage weekly notes with Operon** must be enabled; otherwise the command makes no note and shows a short notice.

These commands create or open the periodic note itself; they do not require an inline task and do not create one automatically. See [[DOCS-137 Daily and Weekly Notes|Daily and Weekly Notes]].

## Edit and convert

- **Open current file’s Task / Property Editor** opens the active Markdown file's matching editor by itself. Verified File Tasks use [[DOCS-021 Task Editor|Task Editor]], and regular notes use [[DOCS-154 Property Editor|Property Editor]].
- [[DOCS-087 Edit or convert to file task|Edit or convert to file task]]: edits the current file task, or converts a normal note into one.
- [[DOCS-088 Convert file task to inline task|Convert file task to inline task]]: collapses a file task back into a single inline task, then moves the old note to the Obsidian trash. See [[DOCS-019 Converting inline and file tasks|Converting inline and file tasks]].
- [[DOCS-135 Convert task to plain|Convert task to plain]]: picks an inline or file task with Task Finder, then removes its Operon identity while keeping a plain checkbox or normal note.
- **Convert Tasks emoji line to inline task**: migrates a line written in the Obsidian Tasks emoji format into an Operon inline task. See [[DOCS-049 Obsidian Tasks migration|Obsidian Tasks migration]].
- **Convert Selection to Operon Tasks**: turns selected list items, including plain bullets and numbered items, into tasks. See [[DOCS-023 Create tasks from selected text|Create tasks from selected text]].
- **Convert Checkboxes in Selection to Operon Tasks**: converts only supported checkbox and Tasks emoji lines in a selection, leaving other content unchanged. See [[DOCS-023 Create tasks from selected text|Create tasks from selected text]].

## Find and move

- **Task Finder**: search and jump to any task across the vault. See [[DOCS-027 Task Finder|Task Finder]].
- [[DOCS-089 Move an inline task here|Move an inline task here]]: picks a task with Task Finder and moves it to the current cursor line.
- [[DOCS-104 Add Task Wikilink Overlay|Add Task Wikilink Overlay]]: picks a task with Task Finder and inserts a link to it at the cursor, which renders as a [[DOCS-103 Task Wikilink Overlay|Task Wikilink Overlay]].

- **Add task to Canvas**: with an editable Canvas active, opens Task Finder to select an existing Inline Task or File Task and place its linked card on that Canvas. It does not create a new task. See [[DOCS-141 Canvas Task Cards|Canvas Task Cards]].

- **Add existing task to Excalidraw**: with an editable drawing active, opens Task Finder to select an existing task and add its card. This does not create a new task. See [[DOCS-147 Excalidraw Task Cards|Excalidraw Task Cards]].

## State and time

- [[DOCS-090 Toggle task completion|Toggle task completion]]: completes or reopens the task at the cursor.
- **Start/stop timer for task at cursor** uses the inline task on the cursor line or, elsewhere in a File Task note, the File Task itself. See [[DOCS-034 Time tracking|Time tracking]].
- **Start/stop timer** controls the shared TrackTime or FlowTime timer from any view. It starts an unassigned timer when idle or stops the active timer. An assigned timer saves its session to the task. See [[DOCS-034 Time tracking#Start and stop|Start and stop]].

## Open views and table embeds

Search for the view name and the preset name together. For example, **Open Kanban › Books › New Tab** opens a saved board named Books. Choose **Default** for the view’s usual opening behavior. On desktop, a Table preset backed by a `.table` file also offers **Lightbox**.

- **Open Filter › Default › New Tab**: filtered, saved task lists. See [[DOCS-025 Filter View|Filter View]].
- **Open Calendar › Default › New Tab**: scheduled and timed tasks on a calendar. See [[DOCS-028 Calendar overview|Calendar overview]].
- **Open mini calendar** opens the independent date sidebar or brings it forward. Select a day or week number to open its note. See [[DOCS-155 Mini Calendar|Mini Calendar]].
- **Open Kanban › Default › New Tab**: tasks as cards in workflow columns. See [[DOCS-030 Kanban overview|Kanban overview]].
- **Open Table › Default › New Tab**: tasks as rows and columns, like a spreadsheet. See [[DOCS-105 Table overview|Table overview]].
- **Insert Operon Table embed**: inserts the default Table preset's `operon-table` code block at the cursor in the active Markdown editor, or replaces the current selection. See [[DOCS-110 Embed a table in a note|Embed a table in a note]].
- **Toggle Pinned Tasks dock** / **Open Pinned Tasks**: the floating dock or the side panel of pinned tasks. See [[DOCS-032 Pinned Task Dock|Pinned Task Dock]].
- **Toggle status dock**: desktop-only; hides or shows the [[DOCS-152 Status Dock|Status Dock]] across windows without changing timers or breaks. It shares the saved **Show Status Dock** setting under **Interface → Status Dock → General Settings**, so the choice survives a restart.
- **Open upcoming tasks**: opens the Upcoming Tasks sidebar on the configured side, or brings the existing panel forward. See [[DOCS-140 Upcoming Tasks|Upcoming Tasks]].
- **Open Time Session History panel**: review and edit tracked sessions. See [[DOCS-053 Time session history|Time session history]].
- **Open FlowTime panel**: start a focused work session. See [[DOCS-035 FlowTime focus sessions|FlowTime focus sessions]].

Pool commands are available in their corresponding active Canvas or Excalidraw view:

- **Open Canvas Task Pool**: find existing tasks to add to the active Canvas. See [[DOCS-148 Canvas and Excalidraw Task Pool|Canvas and Excalidraw Task Pool]].
- **Open Canvas Property Value Pool**: find property values to apply to Canvas task cards or use in group rules. See [[DOCS-145 Canvas and Excalidraw Property Value Pool|Canvas and Excalidraw Property Value Pool]].

- **Open Excalidraw Task Pool**: find existing tasks to add to the active drawing. See [[DOCS-148 Canvas and Excalidraw Task Pool|Canvas and Excalidraw Task Pool]].
- **Open Excalidraw Property Pool**: find reusable values to apply to task cards in the active drawing. See [[DOCS-145 Canvas and Excalidraw Property Value Pool|Canvas and Excalidraw Property Value Pool]].

## Open or run an automation

Each saved rule adds two commands. For example, **Open automation › Weekly review** opens the rule editor. **Run automation › Weekly review** applies just that saved rule once, even in Auto mode or while inactive. Complete any missing action values, such as a destination folder, before running it.

**Ask before applying changes** counts tasks with field changes. **Ask before moving files** counts distinct files ready to move. If either setting requires approval, Operon shows one confirmation for the whole run. See [[DOCS-156 Automations#Confirmation and file limits|Confirmation and file limits]].

To copy a link to a command, open [[DOCS-157 URI Finder|URI Finder]] in **Settings → Operon → Core → General**.

## Maintenance

- [[DOCS-091 Rebuild full index|Rebuild full index]]: re-scans the vault for tasks. Use it when tasks are missing or a file was edited outside Obsidian. See [[DOCS-054 Missing tasks|Missing tasks]].
- **Reload Operon settings from storage**: reloads Operon settings from disk.
- [[DOCS-092 Show index stats|Show index stats]]: a quick count of total, open, due-today, and overdue tasks.
- **Open duplicate operonId manager**: resolves tasks that share the same `operonId`. See [[DOCS-055 Duplicate IDs|Duplicate IDs]].
- **Repair Task Wikilink Overlay Links**: scans the vault and repairs stale inline `[[File#-operonId]]` links so their overlays resolve again. See [[DOCS-103 Task Wikilink Overlay|Task Wikilink Overlay]].
- **Update External Calendars**: refreshes configured external calendar sources. See [[DOCS-048 External calendars|External calendars]].

## Related

- [[DOCS-001 Operon Docs MOC|Operon Docs MOC]]
- [[DOCS-042 Contextual menu actions|Contextual menu actions]]
- [[DOCS-004 Operon system map|Operon system map]]
