---
Notes: Set board-wide fallback sorting and per-column Kanban order
Icon: list-ordered
Color: "#0284c7"
Updated: 2026-12-21T13:27:34+01:00
---

# Kanban manual order

Inside a [[DOCS-030 Kanban overview|Kanban]] cell, cards can follow automatic rules or an order you set by hand. Every preset has a permanent **Board sorting** fallback, and selected status columns can have their own **Pipeline column sorting** override. This lets one board mix automatic columns with hand-arranged columns.

## Board sorting and column overrides

**Board sorting** supplies the mode and rules for every column that has no override. When the column property is **Status**, use **Pipeline column sorting** to choose a pipeline status and add an override for that column. These overrides do not apply to other column properties or to Status used only in rows; changing the axis does not delete the saved overrides. A new override starts as an independent copy of the current Board sorting; changing it does not change the fallback or another column. A status can be added only once, and removing its override immediately returns that column to Board sorting.

At either level, the order mode is:

- **Automatic**: Operon sorts the cards by rules you define, such as priority then due date. The order updates itself as tasks change.
- **Manual** keeps the order you save in each cell and ignores **Pinned**. In a cell you haven't arranged, the other sorting rules apply to all cards. In a cell you've arranged, those rules sort only the new cards that appear after the saved cards.

Automatic rules can use priority, dates, text, **Project Serial**, or **Pinned**. Each column uses its own mode and rules.

For example, set **Pinned** to **Pinned first** as the first rule and **Priority** as the second. In **Automatic** mode, pinned cards appear first and each group sorts by priority. In **Manual** mode, pinning a card never moves it. Cards you haven't placed sort by priority regardless of pin state. See [[DOCS-153 Kanban presets#Board sorting|Board sorting]].

## Setting a manual order

In a Manual column, drag a card up or down within a cell to save that cell's order. Switching to Manual alone doesn't create a saved order.

Moving to another cell applies its column and row property values. A Manual target keeps the insertion position you chose; an Automatic target re-sorts by its rules. With list properties, the source card can remain because the move adds membership. Its source order is retained while it still belongs there. See [[DOCS-074 Kanban swimlanes|Kanban swimlanes]].

The same insertion rule applies when you drag an existing task from [[DOCS-148 Canvas and Excalidraw Task Pool|Task Pool]]. For example, drop a task between the second and third cards in a Manual cell to place it there. If the task already belongs to that cell, you can move it to a different position without changing its fields. An Automatic cell follows its sorting rules regardless of drop position.

Dropping a value from [[DOCS-145 Canvas and Excalidraw Property Value Pool|Property Value Pool]] onto a card edits the field without setting a manual position. If the card stays in the same cell, its saved position is preserved.

Order belongs to the preset and the particular column-and-row intersection. It is not shared by every visible copy of a task. Changing axes does not apply one property's saved cell order to an unrelated property.

## When to use which

- **Automatic** suits boards where a rule already captures what matters, like priority or deadline. See [[DOCS-038 Task priorities|Task priorities]].
- **Manual** suits boards where the order is a judgment call: a plan of attack, a publishing sequence, a triage line.

You can mix both across different boards and across columns of the same board: automatic where a field decides and manual where you do.

## FAQ

**Does manual order survive reloads?** Yes. The order you set by dragging is kept with the board.

**Does reordering change task properties?** Reordering within the same cell does not. Moving between cells changes their axis properties; Status changes only when a target Status differs.

**Can one column be Manual while another is Automatic?** Yes, when columns use Status. Add a Pipeline column sorting override for the column that should differ. Columns without an override continue to use Board sorting.

## Settings

Operon settings for this live in **Settings → Operon → Views → Kanban** and in the Kanban preset's quick settings. **Board sorting** defines the fallback. **Pipeline column sorting** adds, edits, or removes overrides for individual pipeline statuses.

## Related

- [[DOCS-001 Operon Docs MOC|Operon Docs MOC]]
- [[DOCS-025 Filter View|Filter View]]
- [[DOCS-153 Kanban presets|Kanban presets]]
