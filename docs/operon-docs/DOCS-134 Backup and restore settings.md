---
Notes: Export, preview, restore, and reset portable Operon settings
Icon: archive-restore
Color: "#0891b2"
Updated: 2026-12-16T00:43:10+01:00
---

# Back up and restore settings

Operon can export its portable settings as one JSON file and restore that file in another vault. Use it to move a configuration, test the same setup elsewhere, or keep a settings snapshot. This is a settings backup. It is not a backup of your tasks or vault files.

## Create a settings backup

Open **Settings → Operon → Core → Backup & Restore → Export Settings Backup**, then select **Download** on the **Download backup** row. Operon creates a file named like this:

```text
operon-settings-backup-20260811T093045Z.json
```

The timestamp uses UTC and includes seconds, so repeated backups are easy to distinguish. Downloading a backup reads the committed settings without changing the vault.

External Calendar sources and their URLs are included automatically. A private calendar URL can grant access to that calendar feed, so store the JSON file with the same care as the plugin data it represents.

## What the backup contains

The file contains portable Operon configuration. This includes general preferences, pipelines, priorities, user-facing key mapping overrides, custom keys, saved filters, Calendar and Kanban presets, applicable preset favorites, global Table and Gantt preferences, and External Calendar sources.

The **Automations** group includes saved rules, their [[DOCS-156 Automations#Move file to|Move file to]] destinations, and both confirmation settings. Restoring these settings does not copy the files.

Canvas pool preferences include panel width and visible rows, along with Property Value Pool shortcuts and favorites. Calendar presets retain their **Date range** choice of `Rolling days` or `Calendar week`.

Saved [[DOCS-151 Lightbox|Lightbox]] width and height preferences are also portable settings, separately for Markdown, Base, Table, Web, PDF, Image, Video, and YouTube. They are percentages for content profiles, distinct from the device-local interface positions excluded below. Restoring those settings can transfer the saved sizes to another vault.

The backup includes opening, layout, and tracking preferences:

- [[DOCS-021 Task Editor|Task Editor]] position, which also sets the control-rail side on other desktop lightboxes, and its separate File/Inline source-opening toggles.
- [[DOCS-027 Task Finder|Task Finder]] Result Behavior for File and Inline results. Restoring these choices does not merge them with the general Task Editor toggles.
- **Core Quick Switcher click behavior** under [[DOCS-098 Workspace Tweaks#Core Quick Switcher click behavior|Workspace Tweaks → Lightbox]].
- The phone's **Use mobile Task Editor on phones** choice and its compact toolbar preferences.
- The shared **Sections and Order** setup for Task Editor and Property Editor, including custom sections, property assignments, and command order. The backup also contains **Property Visibility & Order** preferences and icons assigned to unmapped Vault Properties.
- [[DOCS-155 Mini Calendar|Mini Calendar]] **View mode**, **Compact mode**, **Info bar**, **Daily click behavior**, and **Weekly click behavior**. The **General** group also includes **Week start**.
- [[DOCS-152 Status Dock|Status Dock]] visibility, section order, and click behavior.
- Task Creator and timer display preferences, along with the desktop **Stop timer when Obsidian quits** setting under Tracker.

An older backup with a single Mini Calendar click preference applies that choice to both daily and weekly notes when you restore it.

Restored opening preferences apply to new workspaces and subsequent Finder or Quick Switcher selections. An already open workspace keeps its position and opening choices. The backup includes saved preferences, but not open panels, unsaved drafts, selections, scroll positions, or undo history.

[[DOCS-040 Custom keys|Custom key]] definitions include their configured icons and visibility preferences. Retained property interpretation information may remain in the backup after a custom key is deleted, so existing inline values can still be understood. Keeping that information does not by itself put a deleted, unused field back into Creator or Additional. Restore still validates incompatible definitions and does not convert the values in your notes.

The retired **Show line numbers in Task Editor** and **Highlight active line in Task Editor** values are preserved for compatibility. Restoring them does not bring back the File Body panel or its Settings/Search controls, and they do not override the native Markdown editor's appearance.

Vault-specific paths and references can also appear in the backup. Operon does not assume that a folder, file, or other vault item from the source exists in the target. You review those references before restoring them.

The backup does not contain:

- Markdown notes or tasks
- `.canvas` files, including card and group layouts, connections, and group rule titles
- `.table` files, including each preset's columns, Task Tree expansion, and Gantt layout
- Table file bindings, order, default Table, initialized state, or Table favorites
- Working state such as pinned tasks, running timers, or Kanban manual order
- Device-local interface positions, including the saved **Status Dock** position, and Developer API grants
- Rebuildable runtime indexes and caches

The target vault keeps those excluded values when settings are restored. For the wider storage model, see [[DOCS-044 Where Operon stores data|Where Operon stores data]] and [[DOCS-114 Table files|Table files]].

## Preview and restore a backup

1. Open **Settings → Operon → Core → Backup & Restore → Restore Settings Backup**.
2. Select **Choose backup file** and open an Operon JSON backup.
3. Review the compatibility result and the Settings groups that would change.
4. For each required Vault reference decision, choose **Use backup value** or **Keep current value**.
5. Clear any Settings group you do not want to restore.
6. Read and select **I understand the recovery limits**.
7. Select **Restore selected settings**.

Operon validates the file and previews the result before writing settings. A malformed, unsupported, or oversized file is rejected without changing the target. A partially compatible backup identifies unsupported groups and preserves the current values for those groups.

## Keep or undo the restored settings

After a successful restore, Operon uses the restored settings immediately. Restored automation rules start **Inactive**. Review the destination folders and matching tasks before activating an Auto rule. Files that already match can move when you activate it.

Select **Keep restored settings** to finalize the restore, or **Undo restore** to return to the previous settings.

Undo is conditional and available only during the current Obsidian session. It is not a crash-safe disk rollback. If you close the result with `×` before deciding, the pending recovery remains available through **Resume recovery** on the Backup & Restore page.

If settings were committed but some Operon features could not refresh, the recovery screen identifies the affected areas. Use **Retry runtime refresh**, keep the restored settings, or undo the restore according to the actions shown for that recovery.

## Reset Operon settings

The **Reset Settings** section returns portable Operon settings to the current defaults. Operon shows a confirmation first. Confirming does not delete notes, tasks, or `.table` files, and it preserves the same target-owned state that restore excludes.

Reset also clears saved Lightbox size overrides, so subsequent previews use their content type's original default dimensions. It does not turn a personal size choice into a new default.

For new desktop openings, reset restores **Task Editor position → Right**, **Open source with file task editor → On**, and **Open source with inline task editor → Off**. Task Finder independently returns to **File task results → Source File + Task Editor** and **Inline task results → Task Editor Only**. Existing open workspaces keep their opening choices.

Reset does not provide session Undo. Download a backup first if you may want the current configuration again.

## Tips

> [!tip] Keep settings and vault backups together
> The JSON file protects portable Operon configuration. Your normal vault backup protects notes, tasks, `.table` files, and the rest of the vault. Keep both when you want a more complete recovery path. See [[DOCS-047 Sync conflict safety|Sync conflict safety]].

## FAQ

**Can I restore a backup created by an older Operon release?** Operon checks the backup before applying it. A supported older backup can be restored. If only part of it is compatible, the preview identifies that state and preserves unsupported groups. An unsupported file is rejected without changing settings.

**Does restoring settings overwrite my tasks?** No. Tasks remain in their Markdown files.

**Does the backup include Table presets or their Gantt layouts?** No. Table presets are `.table` vault files, and their Gantt and Task Tree state stays in those files. The settings backup includes file-independent Table preferences and global Gantt defaults and interaction choices. The target keeps its existing Table bindings, order, default, initialized state, and Table favorites.

**Why can I undo a restore but not a reset?** Restore creates a conditional undo tied to that restore during the current session. Reset is a separately confirmed return to current defaults and does not create session Undo.

**What happens if I close the restore result before choosing?** The recovery remains pending. Return to Backup & Restore and select **Resume recovery**.

## Settings

Controls live in **Settings → Operon → Core → Backup & Restore**, under **Export Settings Backup**, **Restore Settings Backup**, and **Reset Settings**. Pending restore recovery is available from the same page.

## Related

- [[DOCS-001 Operon Docs MOC|Operon Docs MOC]]
- [[DOCS-139 Gantt view|Gantt view]]
