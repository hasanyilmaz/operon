---
Notes: When a task is not showing in Operon's views, and how to fix it
Icon: search-x
Color: "#dc2626"
Updated: 2026-12-23T11:58:31+01:00
---

# Missing tasks

A task you expected is not in your filter, Calendar, or Kanban. The good news is that your task is almost certainly safe: tasks live in your Markdown, and the views are built from an index of them. "Missing" usually means the index or the view, not the task. Work through these in order.

## Is it indexed?

Run **Show index stats** to check the task totals. Open the source note and check its folder, the view’s filters, and any duplicate ID alerts. If the task still doesn’t appear after syncing and refreshing, see [[DOCS-091 Rebuild full index#When to use it|when to rebuild the index]].

### Recovery after a sync delay

A note and its index data can arrive at different times. If Operon says **The task index is recovering**, keep working in the source note. Operon retries in the background, even if a sync read stalls. If a retry was delayed while Obsidian was in the background, bring the window back into view so Operon can resume the check. Once sync catches up, try opening the editor again. You usually don’t need to restart Obsidian.

If Operon reports that it could not recover automatically, open **Operon: Index diagnostics** from the command palette. Check **Health** and **Health details** before deciding whether to [[DOCS-091 Rebuild full index#Rebuild is different from repair|rebuild or repair the index]].

## Did you just update Operon?

On first startup, if the cache is missing, Operon builds the task index from your notes, including Vault Properties. Rows may take longer to appear during this first scan. A normal update does not require manual reindexing.

When Operon opens with a verified index, you can keep editing tasks while the optional **Full reindex on startup** checks your notes in the background. Operon keeps edits made during the scan when it publishes the results.

Headers appearing before rows, or a loading state in a native-property table, do not by themselves identify the cause. Check index readiness and **Index diagnostics**. Invalid or unsupported persistent data can need guarded repair instead of an ordinary rebuild. See [[DOCS-046 Plugin data and state files|Plugin data and state files]].

## Is the note in an excluded folder?

Check the note’s current folder, especially if a [[DOCS-156 Automations#Move file to|Move file to]] rule recently archived it. If the destination is excluded, the File Task and all inline tasks in that note disappear from Operon’s index and views. Open the note in Obsidian to see them.

Rebuilding respects exclusions. To bring the tasks back into view, move the note to an indexed folder or remove the folder from **Excluded folders**.

## Is it actually a task?

Operon only shows lines it recognizes as tasks. A line that lost its `operonId`, or a checkbox that was never converted, is not an Operon task and will not appear. Open the line and convert or recreate it as a proper task. See [[DOCS-011 Inline tasks|Inline tasks]].

## Is it just filtered out?

A task can be indexed and present but hidden by the view you are looking at. A filter that excludes its status or date, or a Kanban axis whose selected values do not match it, will not show it. A Status axis also limits matches to its chosen pipeline. This is not a missing task; it is a view choice. Widen the filter or review the axis selections. See [[DOCS-025 Filter View|Filter View]] and [[DOCS-153 Kanban presets|Kanban presets]].

## Could it be a duplicate conflict?

If a task shares its `operonId` with another, Operon may block or confuse it until the conflict is resolved. Check for a duplicate alert and open the conflict manager. See [[DOCS-055 Duplicate IDs|Duplicate IDs]].

## FAQ

**Did I lose the task?** Almost never. Tasks are in your notes. Check the note directly; if the text is there, investigate recognition, filters, exclusions, identity, and index readiness before changing it.

**Rebuild did not bring it back. Now what?** Confirm the note is not in an excluded folder, and that the line is a real Operon task with an `operonId`.

**Why would a whole folder of tasks be missing?** That folder is probably excluded from the index.

## Settings

Excluded folders are set in **Settings → Operon → Tasks → File Tasks**. Tasks in those folders are intentionally kept out of Operon's index and views.

## Related

- [[DOCS-001 Operon Docs MOC|Operon Docs MOC]]
- [[DOCS-057 Operon FAQ|Operon FAQ]]
