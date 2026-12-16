---
Notes: Look back at finished work and keep completed tasks tidy
Icon: list-checks
Color: "#4f46e5"
Updated: 2026-12-16T00:43:10+01:00
---

# Completed task review

Finishing a task is not quite the end of it. Completed work is worth reviewing (what got done this week, what a project actually delivered) and worth tidying, so done tasks do not clutter the views you use for active work. Operon records when each task finished and gives you a few ways to look back and clean up.

## What gets recorded

When a task reaches a finished status, Operon sets its `dateCompleted`; a cancelled task gets `dateCancelled` instead. These dates are what make review possible: they let you ask "what did I complete, and when," rather than just "what is left." See [[DOCS-037 Pipelines and statuses|Pipelines and statuses]].

## Ways to look back

Completed work shows up across the surfaces you already use:

- **Filter View**: build a filter for finished tasks, or for tasks completed in a date range, to get a clean list of what got done. This is the everyday review surface. See [[DOCS-025 Filter View|Filter View]].
- **Calendar**: completed tasks appear on their `dateCompleted`, and the Calendar sidebar Task Pool has a **Finished** mode, so you can see done work in time. See [[DOCS-028 Calendar overview|Calendar overview]] and [[DOCS-060 Calendar layout toolbar and sidebar|Calendar layout: toolbar and sidebar]].
- **Task Finder**: turn on **Include finished tasks** to search work you have already closed. See [[DOCS-027 Task Finder|Task Finder]].

For reviewing the time you spent, rather than the tasks you closed, see [[DOCS-053 Time session history|Time session history]].

## Keeping completed work tidy

Finished tasks do not have to pile up in your active space:

- **Archive by pipeline.** [[DOCS-136 Task Router|Task Router]] can move finished or cancelled [[DOCS-013 File tasks|File Tasks]] to a pipeline archive or a fallback folder after about five seconds.
- **Archive by condition.** Use [[DOCS-156 Automations#Archive finished project files|a rule in Automations]] to archive only the tasks you finish in a particular folder. You can also tag them in the same rule.
- **Auto-unpin finished tasks.** The [[DOCS-032 Pinned Task Dock|Pinned Task Dock]] can drop a task automatically when it reaches a finished or cancelled state, so your pinned set stays current.

Task Router waits for an active timer on the File Task to stop successfully before queuing it for archiving. A **Move file to** action also waits for a timer on an inline task inside the file. Operon rechecks the rule when the timer stops.

Archiving moves the note and preserves the task’s history and tracked time.

## FAQ

**How do I list everything I finished this week?** In Filter View, set the completion date (`dateCompleted`) to **this week**. The week begins on the day you chose under **Settings → Operon → Core → General → Language & Formats → Week start**.

**Do completed tasks get deleted?** No. They are kept, and file tasks can be archived to a folder rather than removed.

**Where do archived File Tasks go?** If an automation chooses a folder for the same change, it takes priority. Otherwise, Task Router uses the matching pipeline archive, then the fallback archive. Without either destination, the file stays in place.

**Why is a finished File Task still in its working folder?** Check for an active timer, a pending confirmation, or a file with the same name at the destination. If you cancelled an automation move, Task Router skips that change too.

## Settings

Set pipeline and fallback archives under **Settings → Operon → Tasks → Task Router → Archive finished/cancelled File Tasks**. Set up conditional moves under **Settings → Operon → Tasks → Automations**. **Auto-unpin finished tasks** is under **Interface → Pinned Dock → Automatic Pinning**.

## Related

- [[DOCS-001 Operon Docs MOC|Operon Docs MOC]]
- [[DOCS-136 Task Router|Task Router]]
