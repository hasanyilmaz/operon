---
Notes: Task fields, native Markdown alongside the editor, and automatic saving
Icon: square-pen
Color: "#ea580c"
Updated: 2026-12-21T13:27:34+01:00
---

# Task Editor

The Task Editor is where you view and change a task's structured fields without editing Markdown by hand. Inline and File tasks share the structured editing workflow. On desktop, an existing Markdown task can open its native source alongside those fields in one workspace.

> **MEDIA-DOCS-021-1:** The Task Editor open on a task, showing its fields and, for a file task, the Markdown body.

![MEDIA-DOCS-021-1 - Task Editor fields and Markdown body](https://raw.githubusercontent.com/hasanyilmaz/operon/main/docs/media/MEDIA-DOCS-021-1.png)

## How to open it

- On an existing inline task, run **Create or edit inline task**.
- With a File Task active, run **Open current file’s Task / Property Editor** to open its editor by itself. For a regular Markdown note, the same command opens [[DOCS-154 Property Editor|Property Editor]].
- To edit a File Task or convert a note, run **Edit or convert to file task**.
- From any Operon surface, open a task's contextual menu and choose **Open editor**. See [[DOCS-042 Contextual menu actions|Contextual menu actions]].

From a [[DOCS-141 Canvas Task Cards|Canvas Task Card]], select the card and use **Open editor**, or choose it from the task icon's contextual menu. From an [[DOCS-142 Embedded Task Cards|Embedded Task Card]] in a note, click the task title.

The same command that creates an inline task also edits one, so the editor is never more than a keystroke away from the task.

> **MEDIA-DOCS-021-2:** Opening the Task Editor from a task's contextual menu with Open editor.

![MEDIA-DOCS-021-2 - Open Task Editor from contextual menu](https://raw.githubusercontent.com/hasanyilmaz/operon/main/docs/media/MEDIA-DOCS-021-2.png)

## What you can change

The Task Editor exposes the canonical fields as proper controls:

- Status and priority.
- Dates: due, scheduled, started, and timed start/end blocks.
- Parent task and dependencies.
- Recurrence. See [[DOCS-033 Recurring tasks|Recurring tasks]].
- Reminders, both kinds. See [[DOCS-116 Reminders|Reminders]].
- Pinning. See [[DOCS-032 Pinned Task Dock|Pinned Task Dock]].
- Time tracking, including session history. See [[DOCS-034 Time tracking|Time tracking]].
- Icon, color, and a Note that can contain multiple lines.
- Task Type as a user-managed Text classification.
- Task Image as one media reference and Task Gallery as an ordered list. See [[DOCS-138 Task images and galleries|Task images and galleries]].

The editor can also **Show checkboxes** for the task's [[DOCS-017 Plain checkbox lists|plain checklist]]. Description, Notes, and the checkbox popover keep their own editing controls; they are separate from the native source panel described below.

The editor's Date and Date & time controls follow **Settings → Operon → Core → General → Language & Formats → Date format** for their visible date part, while timed values also follow the separate **Time format** setting. This does not change the value passed to the picker or written back to Markdown; task dates remain canonical ISO values. See [[DOCS-063 Date and time picker|Date and time picker]].

> **MEDIA-DOCS-021-3:** The Task Editor on a file task, the fields beside the Markdown body.

![MEDIA-DOCS-021-3 - Task Editor file task layout](https://raw.githubusercontent.com/hasanyilmaz/operon/main/docs/media/MEDIA-DOCS-021-3.png)

## Native Markdown alongside the editor

For existing Markdown tasks on desktop, the Task Editor and source share one [[DOCS-151 Lightbox|lightbox]] level. By default, a File task opens both panels and an Inline task opens only the Task Editor. **Show source** adds the source to an editor-only workspace. Inline source opening goes to the selected task's current position.

For a Markdown task, **Open Source** starts with only Markdown, independently of the editor's opening preferences. A **Show task editor** button appears when that source has a suitable task context. The editor does not open automatically as you browse until you choose that button. Task Finder can choose a different starting combination for its own results; see [[DOCS-027 Task Finder|Task Finder]].

When both panels are visible, **Hide source** and **Hide task editor** let you work with just one. Hiding a panel keeps its draft and scroll position in the same workspace; showing it again resumes that panel. You cannot hide the last visible panel. Source size and tab/split controls are available only while the source is visible.

The source is Obsidian's native Markdown view, with Reading, Live Preview, and Source modes. The lightbox shows the body while hiding Properties and a closed opening YAML block. The YAML stays in the file, and File task field edits can still update it. Inline task field edits update the task's own line. To edit the frontmatter directly, open the file in a normal Obsidian tab. See [[DOCS-151 Lightbox|Lightbox]] for source positioning, controls, and save protection.

The panels start at the same top edge. The editor fits its content up to its available height, then scrolls internally. When shown alone, it stays on the selected side and keeps the top position determined by the source height preference instead of centering itself vertically. In a window too narrow for both panels, the source hides temporarily and returns when space permits. This does not change the saved source size or your panel visibility choice.

If you navigate the source to another File task, the enabled editor follows that task. A normal note hides the editor; returning to a File task shows it again unless you hid it yourself. Moving to a heading or switching Markdown mode within an Inline task's source keeps the selected task. Operon follows task identity rather than choosing a different task from its line number or position in a list.

Opening another task editor or supported preview from this workspace creates a new level above it. The previous level remains visible but cannot receive input until you return. The two panels together count as one level for [[DOCS-098 Workspace Tweaks|Background dimming]]. Closing the upper level restores the previous workspace and focus.

This shared source-and-editor workspace is desktop-only. Phones, tablets, new-task forms, special recurrence-instance editors, and Excalidraw task sources keep their existing editing routes. The retired File Body panel is no longer part of the Task Editor.

## Sections and property rows

Task Editor and [[DOCS-154 Property Editor|Property Editor]] share a desktop-style section layout. Open **Settings → Operon → Interface → Task Editor → Sections and Order** to arrange it. The layout also applies to tablets and phones using the desktop-style editor.

- Use **Add section**, a section's name field, its visibility toggle, and the arrows to build and arrange the layout.
- Use **Add Property** inside a section to assign a supported field. Selecting a field assigned elsewhere moves it to this section. Use the arrows to order fields and **Remove property from section** to return a field to Additional.
- You can remove the default Overview, Planning, Activity, and Connections groups, or a custom section. Its properties return to **Additional**. The layout changes how fields appear and leaves the stored properties intact.
- Reorder the actions in **Commands**. Each editor shows the actions available for the current item.
- Select a property icon to change it. Built-in mappings and Custom Keys share the icon in their settings. An unmapped Vault Property has its own icon in supported Operon views. See [[DOCS-039 Key mappings#Field icon|Field icon]].

Reopen the editor to see the new layout. **Property Visibility & Order** still controls the configured picker rows.

Open an editable property's name or value to use its control. With a mouse, hover styling identifies the target. On touch, action and clear controls stay accessible. Clearing a value keeps an existing empty property visible after saving and reopening. The separate **Remove property** control appears on hover or keyboard focus for an eligible empty field and removes the property itself.

Text and List property controls reuse the shared suggestion pool from task chips and Tables, including values used only on Inline Tasks and compatible frontmatter values. A field does not need a current value to offer existing choices. Opening the picker again uses the current available pool; type conflicts and unavailable sources remain protected. See [[DOCS-070 Custom field pickers|Custom field pickers]].

### Additional properties

**Additional** exposes supported Vault Properties on the current task alongside the mapped fields. It also works in the desktop-style phone layout. Choose **Add Property** to find a field and enter its first value. Fields already available in another active section stay in that section, even when empty. For example, use the **Assignees** control in **Activity** when it is available there. Closing the picker without entering a value leaves the task unchanged.

**Add existing property** lists eligible custom keys enabled for the editor even before they have been used in a note, alongside supported Vault Properties used in the vault. Existing properties and draft values remain in the editor. A leftover type declaration alone does not bring an unused deleted custom key back into the picker. See [[DOCS-040 Custom keys|Custom keys]].

For a Vault Property left on **Auto**, Task Editor can choose the appropriate control using the field's mapping or source values. Supported types include Text, List, Number, Checkbox, Date, and Date & time. For example, an Auto list opens in the List picker. Explicit type conflicts and unsupported values remain protected. See [[DOCS-115 File task property columns#Types and read-only states|Vault Property types and read-only states]].

An assigned property icon appears in the search result, property row, and header shortcut. The property type supplies the default icon. For a native Checkbox header shortcut, the default icon shows a checked box for **true**, an empty box for **false**, and a dashed box for an unset value.

For a File Task, **Scheduled** can open the date picker even when Obsidian lists the mapped property as Text. If the note contains two names for the field, review both values before choosing which property to keep. See [[DOCS-063 Date and time picker#Reviewing Scheduled in Task Editor|Reviewing Scheduled in Task Editor]].

## Finish the current task

In the desktop-style layout, the action immediately before the Description copy controls completes the current task. Its icon follows the current pipeline status icon when one is configured, otherwise the task-state fallback; it uses the editor's action styling. The tooltip says **Click to finish** until completion. Clicking a completed task again does nothing—it does not reopen it or cycle statuses.

This uses the normal completion rules, including applicable workflow and recurrence behavior. It is separate from opening the status picker to choose an arbitrary status.

## Sessions in the editor

The **Sessions** section shows recorded time ranges. In the desktop-style layout, click or tap either a session's duration or its pencil to open the same **Edit session** window. With a mouse, the duration has an underline on hover; touch does not require that hover first. See [[DOCS-053 Time session history|Time session history]] for corrections and other entry points.

The desktop-style Sessions header uses a **clock-plus** button for **Add session**, with a tooltip and accessible label. It opens the existing time-range dialog with the task title for context; Start and End controls edit the same saved time range. The compact mobile layout keeps its own labeled action.

## Phone and tablet layouts

Phones use the desktop-style editor by default. To use the existing compact mobile editor instead, enable **Mobile → Task Editor → Use mobile Task Editor on phones**. The choice applies when the next editor opens; an already open editor keeps its layout. The compact layout retains its own mobile toolbar and workflow preferences.

Tablets always use the desktop-style layout. Its touch controls stay the same size when a mouse or trackpad is attached. On phone and tablet, property names move above values when the main editing panel is 420 px wide or narrower; a wider panel uses two columns. This follows the available panel width, including a tablet's split view. Neither device uses the desktop native source-and-editor workspace or the retired File Body panel. Task-property editing, Description/Notes, and the checkbox popover remain available. See [[DOCS-101 Mobile General|Mobile General]] for the device comparison.

## Copy a task wikilink

Use **Copy task wikilink**, the **file-box** button at the left of the header's copy controls, to copy a link to the current task. Paste it wherever you want to refer to that task. It copies a link, not a new task or a Task Card embed.

A File Task uses a normal note link. An Inline Task adds its Operon ID to the source note's name, using the Task Wikilink Overlay link format:

```md
[[Project plan]]
[[Daily notes#-abc1234]]
```

The first example links to a File Task named `Project plan`. The second links to the inline task with ID `abc1234` in `Daily notes`. Operon copies the current task's actual note name and ID for you.

## Copy a task card into a note

Use **Copy task card embed**, beside Copy operonId, to copy a ready-to-paste block for the current task. Paste it into a note to display an interactive card in Live Preview and Reading view. The block includes the existing task ID and current card layout options; it does not create another task.

The task must be indexed with a valid, unique ID. The original Copy operonId control still copies only the ID. For local width, alignment, text wrapping, and visibility options, see [[DOCS-142 Embedded Task Cards|Embedded Task Cards]].

## Parent and subtask cards

When a task has a parent, its own direct subtasks, or both, the editor shows them as small cards near the top, above the fields, so you can see the immediate family without leaving the task you opened. See [[DOCS-016 Parent and sub-tasks|Parent and sub-tasks]].

- A **parent card** is navigation only. Click it to open the parent's own editor; there is nothing to complete from here.
- A **subtask card** for an open subtask offers a **complete** action on hover or keyboard focus, so you can check off a direct subtask without leaving the parent task's editor. A finished or cancelled subtask's card has no such action.

Date chips shown on these parent and subtask cards use the same General **Date format** as the editor fields. Their urgency color and the task data behind them still use the original canonical date, so changing the display format does not change scheduling or date comparisons.

This shows only **direct** parent and children. For a task's whole subtree, run **Subtasks** from its contextual menu to open the [[DOCS-059 Dynamic Subtasks Filter|Dynamic Subtasks Filter]] instead.

## Remove a task without broken relationships

The Task Editor's **Remove** action deletes the selected task and cleans references to it as one guarded operation. The confirmation names how many surviving direct subtasks will become root tasks before you continue.

- Each surviving direct child's `parentTask` field is cleared; the child's other fields and identity stay unchanged.
- A grandchild remains attached to its own direct parent, so only the deleted level of the tree is detached.
- Surviving tasks remove the deleted id from their **Blocking** and **Blocked By** fields.
- Removing an inline task leaves its source line empty. Removing a file task uses Obsidian's trash behavior; tasks that disappear with that file do not need a separate relationship rewrite.

Operon stops before deleting anything when it cannot safely match the current task and affected sources, including duplicate identities or changes made after the confirmation was prepared. Review the task and try again after resolving the conflict rather than expecting a partial cleanup.

## Reminder rows

Reminders get their own rows, one for **ReminderDatetimes** and one for **ReminderRules**, and they behave a little differently from a single-value field. Each reminder on the task appears as its own chip in the row, so a task with three reminders shows three chips rather than one crowded value.

- **Add** one from the row's own control, which opens the picker for that kind of reminder.
- **Edit or remove** one by clicking its chip, which reopens the same picker loaded with that reminder.
- The **ReminderRules** control is **disabled when the task has no date a rule could attach to**, since there would be nothing for an offset to count back from. Give the task a due, scheduled, or start date, or a timed block, and it becomes available.

Both reminder rows are **visible by default on a fresh setup**. Older setups or saved visibility preferences can keep them hidden. To show, hide, or reorder the rows, go to **Settings → Operon → Interface → Task Editor → Property Visibility & Order**. Hiding a row never changes the reminders stored on a task. See [[DOCS-116 Reminders|Reminders]].

## Saving is automatic

Task Editor autosaves two seconds after your last edit. Closing the editor normally triggers an immediate save attempt. If you reopen a draft and close it again without making changes, Operon keeps the draft in memory without retrying the save.

If you edit the open Markdown note too, Operon can save compatible changes together, even before Obsidian writes the note to disk. For example, you can add a paragraph to the note while changing the task's priority in Task Editor. Fields you haven't edited refresh from the source without triggering another save.

### Resolving conflicting edits

If you choose one priority in Task Editor and a different one in the source before the save, Operon pauses the priority change. Independent edits, such as a change to **Notes**, can still save. Fields that depend on each other may need to be resolved together.

Compare **Source** (the current value in the note) with **Draft** (your edit). Choose **Use source** to drop your edit or **Use draft** to apply it. If Operon can't safely apply the draft, that option is unavailable. For a date that needs another review, open **Scheduled** again.

### Reopening an unsaved draft

On desktop, Operon checks for pending edits before you navigate to another note or move the source to a tab or split, even if the Task Editor panel is hidden. You can continue with unsaved task edits if Operon can keep them in memory. The workspace stays open if Operon can neither save nor retain those edits, or if it can't confirm that the Markdown note was saved.

After closing the editor or navigating away, reopen the same task in the same session to recover a draft. Operon restores the draft if it can match the task to the same file and task ID. Review any conflicts, then choose **Save** to retry or **Discard** to drop the remaining edits. Resolve or copy anything you want to keep before reloading Operon or restarting Obsidian.

Operon checks the task's identity even after a move or rename. If the task is missing, the match is ambiguous, or open copies disagree, Operon stops the write to protect the source.

## Description and Notes

**Description** is the task's one-line title. Use **Notes** for multiline details. While you type, autosave keeps the cursor in place and leaves temporary spaces and a new blank line intact.

In **Notes**, press **Shift+Enter** for a line break. At the end of a nonempty bullet starting with `-`, `*`, or `+`, the shortcut starts another bullet with the same marker and indentation, including in nested lists. For example, after `- Pack lunch`, the next line starts with a dash and a space.

In the middle of a line, with text selected, or on an empty bullet, a numbered item, or a checkbox, **Shift+Enter** adds no bullet. Pasting preserves multiple lines and intentional blank lines. **Enter** keeps its usual action for the editor. On phones, it inserts a space.

For a File Task with display titles enabled, editing the title saves the mapped frontmatter property. The **When the display title changes** setting controls whether the filename stays as it is, Operon offers a rename, or the file is renamed automatically. See [[DOCS-013 File tasks#Display title and filename|File Task display settings]].

For an inline task, those visual line breaks are stored as `\n` escapes inside the `note` field, keeping the entire task on one physical Markdown line. A literal `\n` is written as `\\n`. See [[DOCS-012 Inline task syntax|Inline task syntax]] for the on-disk form and [[DOCS-113 Text field editor popover|Text field editor popover]] for the shared compact editor.

Default and six-color highlights retain their source Markdown. In the Live Preview-style editor, editing a colored highlight exposes Obsidian's color control where supported, rather than hiding it as a read-only display would. Phone textareas can edit the source syntax directly. See [[DOCS-113 Text field editor popover|Text field editor popover]] for the color markers and examples.

## Why edit here instead of in Markdown

You can always edit the raw `{{key:: value}}` text, and Operon will read it. But the Task Editor is safer: it writes fields in the right format, keeps `operonId` intact, and updates rollups and links for you. Hand-editing is best for quick text tweaks; the editor is best for anything structural. See [[DOCS-015 Task identity and operonId|Task identity and operonId]].

## FAQ

**Is the editor different for inline and file tasks?** Both use structured fields. On desktop, File tasks open with their native source by default, while Inline tasks start with only the editor. You can change these starting choices independently. Phone and tablet editing does not include this shared source panel.

**Will editing here change my Markdown?** Yes. The Task Editor writes back to the task's Markdown, inline line or file frontmatter, so your notes stay the source of truth.

**Do I need to save before closing the Task Editor?** Normally, no. If you return to an unsaved draft, choose **Save** to retry. Closing it again without making changes keeps it only for the current session.

**Why can I not add a reminder rule to this task?** A rule counts back from one of the task's dates, and this task has none yet. Add a due, scheduled, or start date, or a timed block, first.

**I do not see reminder rows in the editor.** Both reminder rows are enabled on a fresh setup. Older setups or saved visibility choices can keep them hidden. Check **Property Visibility & Order** under **Settings → Operon → Interface → Task Editor**.

**Can I write a multiline description?** No. The Description remains the task's one-line title. Use Notes for line breaks, paragraphs, and pasted multiline detail.

**What happens to children and dependencies when I remove a task?** Surviving direct children become root tasks, deeper descendants stay linked to their own direct parent, and surviving Blocking and Blocked By fields drop the deleted id.

## Settings

Open **Settings → Operon → Interface → Task Editor**. **Layout and opening** appears before **Sections and Order**:

| Setting | Choices | Default |
|---|---|---|
| Task Editor position | Right / Left | Right |
| Open source with file task editor | On / Off | On |
| Open source with inline task editor | On / Off | Off |

These preferences apply to newly opened desktop workspaces. Open levels keep their position and starting preferences; changing a setting does not rearrange them. Turning a source-opening option off starts with only the editor, and **Show source** remains available. The position preference also mirrors the controls on other desktop lightboxes. It does not reverse actions such as **Open to the right**.

**Sections and Order** sets the shared desktop-style sections, property assignments, command order, and property icons. **Property Visibility & Order**, previously called Workflow Pickers, controls configured picker visibility and ordering. The old **File Body**, **Show line numbers in Task Editor**, and **Highlight active line in Task Editor** controls are no longer offered; the source uses Obsidian's native editor preferences and theme styling.

The phone layout selector and compact layout preferences are under **Mobile → Task Editor**. Selecting one layout does not overwrite the other's preferences. The desktop **Layout and opening** options do not change phone or tablet editing.

## Related

- [[DOCS-001 Operon Docs MOC|Operon Docs MOC]]
- [[DOCS-020 Task Creator|Task Creator]]
- [[DOCS-151 Lightbox|Lightbox]]
- [[DOCS-012 Inline task syntax|Inline task syntax]]
- [[DOCS-116 Reminders|Reminders]]
- [[DOCS-016 Parent and sub-tasks|Parent and sub-tasks]]
- [[DOCS-059 Dynamic Subtasks Filter|Dynamic Subtasks Filter]]
- [[DOCS-138 Task images and galleries|Task images and galleries]]
