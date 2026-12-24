---
Notes: Command that re-scans the vault and rebuilds the Operon task index
Icon: refresh-cw
Color: "#475569"
Updated: 2026-12-24T11:01:04+01:00
---

# Rebuild full index

**Rebuild full index** re-scans eligible notes in your vault and rebuilds the Operon task index from scratch. Run it from anywhere; it does not depend on which note is open.

## How it works

- Running it shows a short "rebuilding" notice while Operon scans eligible sources again, respecting exclusions.
- When it finishes, a second notice reports how many tasks the fresh index holds.

The command scans all eligible Markdown notes even if nothing has changed. If the result matches the verified index on disk, Operon skips rewriting it. Rebuilding leaves your notes and tasks untouched. See [[DOCS-045 Markdown task storage|Markdown task storage]].

## When to use it

During a [[DOCS-054 Missing tasks#Recovery after a sync delay|temporary sync delay]], let Operon retry in the background. If parts of the index are still missing after those retries, Operon can scan your notes once and restore the parts it can verify.

If tasks or external edits are still missing after sync and recovery finish, check the source note, view filters, exclusions, and duplicate ID alerts. Run **Rebuild full index** if those checks don’t explain the problem. See [[DOCS-054 Missing tasks|Missing tasks]].

## Updating does not normally require this command

Vault Properties now share the main persistent index with canonical and mapped custom fields. On first startup without the new cache, Operon automatically builds it from current notes. A slower first opening can be normal; subsequent valid-cache openings reuse the snapshot and reconcile changes. Manually rebuilding after every update or restart adds work without helping a healthy index. See [[DOCS-046 Plugin data and state files|Plugin data and state files]].

## Rebuild is different from repair

A normal rebuild won’t overwrite an index that needs repair. Before confirming **Repair** in **Index diagnostics**, make sure sync has finished and the notes on this device are up to date. Repair rebuilds the index from those notes. It cannot restore lost task text. If repair fails, keep the recovery files intact.

## Related

- [[DOCS-001 Operon Docs MOC|Operon Docs MOC]]
- [[DOCS-092 Show index stats|Show index stats]]
