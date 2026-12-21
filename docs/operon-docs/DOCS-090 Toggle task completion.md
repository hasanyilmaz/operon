---
Notes: Command that flips the task at the cursor between open and done
Icon: circle-check
Color: "#475569"
Updated: 2026-12-21T12:41:11+01:00
---

# Toggle task completion

**Toggle task completion** completes an open task or reopens a finished or cancelled task at your cursor.

## How it works

Put the cursor on a task line and run **Toggle task completion**. For a task with a recognized [[DOCS-037 Pipelines and statuses|pipeline]] status, the command works in two directions.

- **Open → Finished** skips intermediate statuses and goes straight to the pipeline's Finished status.
- **Finished or Cancelled → Open** returns to the first open status in the pipeline. The command never selects Cancelled.

If the task has an `operonId`, Operon checks that it can identify the task before updating it. If the target is missing or ambiguous, the command leaves it unchanged. A readable inline task without an ID can be toggled directly on the current line.

If the status is absent or unrecognized, the command updates the checkbox and dates without assigning a new status. An ambiguous status or a missing required status in a recognized pipeline stops the change.

## What it changes

- **Completing** marks the checkbox done and sets **dateCompleted** to today. If the task carried a cancelled date, that is removed.
- **Reopening** returns the checkbox to open and clears both the completion and cancelled dates.

Tasks with an `operonId` keep their ID and follow the usual dependency, timer, and recurrence rules.

## When to use it

Use this command when you want to finish or reopen a task in one step. To advance through intermediate statuses, click the task icon with [[DOCS-099 State Icons#Task icon click action|Follow pipeline]] selected. The icon preference doesn't change the command.

## Related

- [[DOCS-001 Operon Docs MOC|Operon Docs MOC]]
- [[DOCS-052 Completed task review|Completed task review]]
