---
Notes: Route new and existing inline and file tasks to the right working and archive locations
Icon: route
Color: "#2563eb"
Updated: 2026-12-16T00:48:56+01:00
---

# Task Router

Task Router controls where new tasks are saved and how File Tasks move between working folders and archives. Its settings cover inline capture, Daily and Weekly Notes, parent placement, and destinations by pipeline.

Routing changes location, not identity. An Operon task keeps its `operonId`, fields, relationships, and history when an eligible File Task moves between configured folders.

## What Task Router controls

Task Router has six main sections:

- **Inline Task Default Save Location** chooses the normal destination for new inline tasks.
- **Daily and Weekly Notes** configures Operon management, filename formats, templates, and folders for those destinations.
- **Parent-Aware Inline Task Placement** controls parent-based placement during creation and the separate option for keeping existing inline tasks with their parent.
- **File Task Default Save Location** contains the fallback folder and **Pipeline locations** rules.
- **Parent-Aware File Task Placement** controls parent-based placement when no pipeline folder overrides it.
- **Archive finished/cancelled File Tasks** contains pipeline archive rules and the fallback archive folder.

**Daily and Weekly Notes** stays visible directly below **Inline Task Default Save Location**, whichever destination you select. Each management toggle reveals its own format, template, and folder settings. Choosing a destination does not turn management on automatically.

The separate **Daily and Weekly Notes as File Tasks** section under **Tasks → File Tasks** contains only the two toggles that make newly created Daily or Weekly Notes into Operon File Tasks. These control the note itself, not whether it can contain inline tasks. See [[DOCS-137 Daily and Weekly Notes|Daily and Weekly Notes]] for creation and parent behavior.

## Inline Task destinations

The default inline destination can be:

- **Daily Notes**: the note for the routed day.
- **Weekly Notes**: the note for the routed week.
- **Specific File**: one configured Markdown file.
- **Active File**: the note you are working in.
- **Ask Every Time**: choose the destination during creation.

Daily Notes is available when Operon manages Daily Notes or Obsidian's Core Daily Notes plugin is available. Weekly Notes requires Operon's Weekly Notes management to be enabled.

For **Daily Notes**, **Active File**, and **Ask Every Time**, enter a phrase in **Inline task heading keyword**. Operon adds the task under the first heading whose text contains that phrase, ignoring case. It skips YAML frontmatter and fenced code blocks and creates a level-two heading if it finds no match. **Weekly Notes** use the task's routed date for the heading. See [[DOCS-137 Daily and Weekly Notes#Where the inline task is placed|Where the inline task is placed]].

**Specific File** has its own **Inline task heading keyword**. Choose your target file, then pick how to group new tasks:

- **Under one heading:** Enter `Logs` without the `#` symbols. A heading such as `### Project Logs` already matches. If no heading contains `Logs`, Operon creates `## Logs`.
- **By date:** Leave the keyword empty. Operon uses a linked date heading in the active Core Daily Notes format, with `YYYY-MM-DD` as the fallback.

If frontmatter is unclosed, or a missing heading would have to be appended inside an unclosed code block, Operon stops the insertion instead of writing the task into metadata or code. Fix the note structure before retrying.

### Create from an Excalidraw drawing

Creating from Excalidraw uses the same destination and parent-placement rules. The drawing’s Markdown can be a target when selected or resolved by those rules; opening Task Creator from a drawing does not force it to be the destination. For example, a parent-placement rule may send a new inline task to its parent’s note while its card remains in the drawing. See [[DOCS-147 Excalidraw Task Cards|Excalidraw Task Cards]].

## Choosing with Ask Every Time

**Ask Every Time** opens a compact searchable picker before automatic parent placement. Its initial order is:

1. **Active File**, captured when creation starts.
2. **Parent Location**, when a parent is selected.
3. The last two different target files used.
4. Other used files, most frequently used first.
5. Unused Markdown files, alphabetically.

Missing targets are omitted. The same file and placement appears only once; different placements in one file can remain separate. Rows show file names, with long names shortened by an ellipsis. Hover for the destination context. Search matches file names and paths, ranking closer matches first and keeping the initial order for ties.

**Parent Location** places the task after an inline parent's checkbox block, or under the configured heading inside a File Task parent. Other file choices use **Inline task heading** and keep the selected parent relationship. Cancelling leaves the Task Creator draft available. Explicit destinations, such as creating at the cursor, keep their own placement.

The order learns from successful new inline tasks created through Operon. Edits, moves, conversions, automatic recurrence, and Runtime/API operations do not count. See [[DOCS-046 Plugin data and state files|Plugin data and state files]] for the stored history.

## Parent-aware inline placement

A parent can override the normal inline destination:

- With an **inline parent**, Operon can place the new task below that parent, after its uninterrupted checkbox block.
- With a **File Task parent**, Operon can place the new task inside the parent note under the configured heading.
- With either rule left at **Default**, the task goes to the normal inline destination and still keeps its `parentTask` relationship.

These dropdowns control creation. **Ask Every Time** lets you choose the destination instead.

### Keep existing inline tasks with their parent

This separate toggle is off by default. When enabled, a direct edit through Operon moves the existing inline task if you add or change its parent, even within the same file. With the same parent, it moves only when the task is in a different file. Removing the parent does not move it.

Only the edited task and its own uninterrupted [[DOCS-017 Plain checkbox lists|checkbox block]] move; subtasks and their checkboxes stay where they are. An inline parent receives it after its own checkbox block. A File Task parent receives it under **Parent file heading keyword**: an empty value uses `Backlog`, and a missing heading is created as `##` at the end of the file.

This toggle works independently of the creation dropdowns. File watching, index refreshes, and indirect parent timestamp updates do not trigger further moves. See [[DOCS-016 Parent and sub-tasks|Parent and sub-tasks]].

## File Task destinations

**File Task Default Save Location** is the fallback folder for new File Tasks. Leave it empty to use the vault root.

> [!note] Pipeline Locations will be retired soon
> Existing rules still work. For new File Task moves, open **Settings → Operon → Tasks → Automations**, choose **Add Rule**, and select [[DOCS-156 Automations#Move file to|Move file to]] under **Actions**.

**Pipeline Locations** can map each pipeline to its own folder. A matching pipeline folder takes priority over parent-aware placement and the default File Task folder. This keeps, for example, Project and Personal File Tasks in different working areas without changing how they are created.

When an eligible open File Task changes to a pipeline with a valid location rule, Task Router normally moves it to that folder after about five seconds. The delay lets the task update and index settle before the file move. If the pipeline is missing, unknown, ambiguous, unconfigured, or mapped to an unsafe destination, Task Router leaves the file in place. The default creation folder does not apply here. To use the vault root in a pipeline location rule, save the folder field empty. In Automations, select **/ · Vault root** explicitly.

## When an automation also moves the file

If you’re replacing a pipeline rule, check **Scope** and **Triggers** in Automations. Click the count beside **Run** to review the files before activating the rule. [[DOCS-156 Automations#When files move automatically|Existing matches can move as soon as you save]].

When an automation chooses a destination for the same change, it takes priority over both pipeline and archive routing. Task Router skips that change even if you cancel the move, the file is already in the chosen folder, or the destination is occupied.

Task Router can act again when you switch pipelines, change the relevant routing destination, or finish, cancel, or reopen the task.

## What happens when routing settings change

Pipeline-location reconciliation is scoped to the rule you actually changed:

- Adding a valid pipeline rule, or changing its target folder, moves only eligible open File Tasks that resolve to that pipeline.
- Reordering rules does not move files.
- Removing a rule leaves existing files where they are.
- Changing **File Task Default Save Location** affects newly created File Tasks and notes converted afterward when **Move converted notes to their pipeline location** is enabled; it does not reorganize existing File Tasks.
- An incomplete, unresolved, or unsafe rule produces no move and does not redirect the task to a fallback.

If Operon cannot safely resolve the requested move, it postpones that scoped reconciliation instead of moving files. Once the safety checks recover, the same affected pipeline scope can continue without turning into a vault-wide relocation.

## Converted notes

Converting a plain note into an Operon File Task normally keeps the note where it is. Turn on **Move converted notes to their pipeline location** when converted notes should move after about five seconds to their matching pipeline folder, or to the default File Task folder when no pipeline rule matches.

This option is separate from conversion itself. Conversion preserves the note's content and establishes task identity; routing decides whether its file location should then change. See [[DOCS-019 Converting inline and file tasks|Converting inline and file tasks]].

File Task recurrence destinations are also separate from existing-file reconciliation. Changing **File occurrence destination** affects newly created occurrences only; it does not relocate current open occurrences. See [[DOCS-033 Recurring tasks|Recurring tasks]].

## Parent-aware File Task placement

When no pipeline folder overrides it, a parent can influence where a new File Task is created:

- An inline parent can place the File Task in the parent's folder.
- A File Task parent can place it in the parent's folder.
- **Default** uses the configured File Task folder instead.

The relationship is independent of the chosen folder. A task may keep its parent even when routing uses a pipeline or default destination.

## Archive finished/cancelled File Tasks

> [!note] Archive pipeline locations will be retired soon
> Existing pipeline archives still work. For new archive rules, use [[DOCS-156 Automations#Move file to|Move file to]] in **Automations**. See [[DOCS-156 Automations#Archive finished project files|Archive finished project files]] for an example.

Finished and cancelled File Tasks can move out of working folders without being deleted.

- A **pipeline archive location** is the first choice for a terminal task in that pipeline.
- The **fallback archive folder** is used when no pipeline archive rule matches.
- Leaving the fallback empty keeps unmatched terminal tasks in place.

Task Router normally archives eligible files after about five seconds. It creates safe missing folders when possible and skips occupied or unsafe destinations. A [[DOCS-156 Automations#Rule priority and Task Router|move action in Automations]] takes priority for the same change.

## Example setup

An existing Task Router setup might send `Project` tasks to `20 Projects/Tasks` and `Personal` tasks to `40 Areas/Tasks`, with `File Tasks` as the default folder for new tasks in other pipelines.

When a task finishes, Task Router uses the matching pipeline archive if one exists. Otherwise, it uses the fallback archive. If that field is empty, the file stays in place. These rules apply when no automation has already chosen a destination for the same change.

## FAQ

**Does changing a pipeline location move every task immediately?** No. Only eligible open File Tasks that resolve to the newly added or changed pipeline rule move, after about five seconds. Inline tasks and tasks belonging to other pipelines stay where they are.

**Does changing the default File Task folder reorganize existing tasks?** No. It changes later File Task creation and the fallback for notes converted afterward when movement is enabled.

**Does a pipeline folder remove the parent relationship?** No. It overrides physical placement, not the relationship.

**Are converted notes always moved?** No. **Move converted notes to their pipeline location** controls Task Router’s handling of conversions. A separate automation can move a converted note once it qualifies as a File Task.

**Are archived tasks deleted?** No. Their Markdown files move; their task identity and data stay intact.

**What happens when a destination is unsafe or occupied?** Operon leaves the task in place and reports the problem instead of selecting another path silently.

## Settings

These settings live in **Settings → Operon → Tasks → Task Router**, in the six sections listed above. Configure note management, formats, templates, and folders under **Daily and Weekly Notes**. The two note-as-task toggles remain under **Settings → Operon → Tasks → File Tasks → Daily and Weekly Notes as File Tasks**.

In Settings Search, use `daily`, `daily note`, `daily notes`, `weekly`, `weekly note`, or `weekly notes` to find the corresponding management and note-as-task settings.

Integrations can read the creation policy and preview one task using these settings. Operon resolves the destination and placement. See [[DOCS-131 Developer API reads and typed mutations#File Task titles and settings-based creation|settings-based creation]].

## Related

- [[DOCS-001 Operon Docs MOC|Operon Docs MOC]]
- [[DOCS-011 Inline tasks|Inline tasks]]
- [[DOCS-013 File tasks|File tasks]]
- [[DOCS-016 Parent and sub-tasks|Parent and sub-tasks]]
- [[DOCS-019 Converting inline and file tasks|Converting inline and file tasks]]
- [[DOCS-037 Pipelines and statuses|Pipelines and statuses]]
- [[DOCS-052 Completed task review|Completed task review]]
- [[DOCS-137 Daily and Weekly Notes|Daily and Weekly Notes]]
- [[DOCS-156 Automations#Move file to|Move file to]]
