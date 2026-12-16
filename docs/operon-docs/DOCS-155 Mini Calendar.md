---
Notes: Browse dates, review task activity, and open daily and weekly notes from an independent sidebar
Icon: calendar-days
Color: "#0284c7"
Updated: 2026-12-16T00:47:56+01:00
---

# Mini Calendar

Mini Calendar is an independent Obsidian sidebar for browsing dates, reviewing task activity, and opening Daily and Weekly Notes. It keeps its own date selection as you navigate the main [[DOCS-028 Calendar overview|Operon Calendar]].

> **MEDIA-DOCS-155-1:** Full Mini Calendar in Continuous weeks mode with December 4 highlighted. Colored dots mark task activity on days and weeks, and the Info bar shows totals for December 4.

![MEDIA-DOCS-155-1 - Full Mini Calendar with December 4 highlighted, task dots, and daily totals](https://raw.githubusercontent.com/hasanyilmaz/operon/main/docs/media/MEDIA-DOCS-155-1.png)

## Open the sidebar

Run **Operon: Open mini calendar** from the command palette. A new panel opens in the left sidebar on today. Running the command again brings the existing panel forward on whichever side it occupies, at the date you were viewing.

## Browse dates

Under **Settings → Operon → Views → Calendar → Mini Calendar**, choose a **View mode** for the full calendar.

- **Continuous weeks** is the default. Scroll or swipe through weeks beneath the fixed day headings. A month label marks the first day of each month. Today's week is brighter at rest. Hover over a day or week number to brighten that row, even across a month boundary. Hovering a day shows its date in the header.
- **Month** shows a fixed monthly grid. Use the previous and next buttons to browse months.

In the full calendar, today's cell has an outline at rest. The outline moves to the hovered day or week number. Hover over a week number to show **Week 48**, for example, in the header. The header, outline, and Info bar hold their preview across the gaps between cells. Leaving the grid ends the preview without scrolling.

Select the **year** in the header to open the year and month picker. Select the date or week label beside it to **Go to today**. In Continuous weeks, this centers today's week.

Choose **Monday**, **Sunday**, or **Saturday** under **Settings → Operon → Core → General → Language & Formats → Week start**. Saturday gives you a Saturday–Friday row. To show or hide the week-number column, use **Calendar sidebar week numbers** under **Settings → Operon → Views → Calendar → Calendar Sidebar Settings**.

Use the sidebar’s week number in a date filter. For example, **Due → week is → 12** finds tasks due in W12 of any year. See [[DOCS-073 Filter conditions and operators#Filter by week|Filter by week]] for examples.

## Review open tasks in Compact mode

Use **Show compact week** in the header or turn on **Compact mode** in Mini Calendar settings. Compact mode is off by default, and Operon remembers your choice. Use **Show full calendar** to return to your saved View mode.

Compact mode shows one week, an open task list, and the Info bar when enabled. Use the previous and next buttons to move by one week. **Go to today** selects today's cell and shows today's list and totals.

> **MEDIA-DOCS-155-2:** Compact mode with Week 49 selected. The single week row sits above the open task list, and the Info bar shows totals for the week.

![MEDIA-DOCS-155-2 - Mini Calendar in Compact mode with Week 49 selected, open tasks, and weekly totals](https://raw.githubusercontent.com/hasanyilmaz/operon/main/docs/media/MEDIA-DOCS-155-2.png)

Hover over a day for its tasks or over a week number for the whole week. The header, highlighted cell, list, and Info bar follow the same selection and stay there when you move down to the list. On touch, tap a day or week number to select it.

The list shows each open task once, ordered by its earliest scheduled or due date. Today's list also includes open tasks due or scheduled today and timed tasks that start today, even when the task has an earlier date. Finished tasks appear in the Info bar totals.

Task rows follow the click behavior of the [[DOCS-032 Pinned Task Dock|Pinned Task sidebar]]. Select the task name to open Task Editor, or use Cmd/Ctrl-click to open the source in a tab. Use the Play/Stop button to control the timer. To choose the actions offered from the task icon, go to **Settings → Operon → Interface → Context Menu → Action Visibility by Surface → Calendar → Sidebar Mini Calendar**.

## Read the task dots and Info bar

A day or week number can show one red dot for **Overdue** or **Late**, one blue dot for **Today**, and one theme-accent dot for **Planned**. A dot indicates that the category has tasks. The Info bar shows the counts and a colored line with segments sized by those counts. **Info bar** is on by default. Turn it off in Mini Calendar settings to hide the line and counts while keeping the dots.

In the full calendar, the bar shows the week for the date in the header at rest. Hover over a day for that day's counts or over a week number for that week's totals. In Compact mode, the bar follows the selected day or week.

| Count | What it includes |
| --- | --- |
| **Finished** | Tasks completed on the displayed date or during the displayed week. The color comes from your default pipeline's finished status. |
| **Overdue** | Open tasks with a scheduled or due date before today, counted on the earlier overdue date. |
| **Late** | Open timed tasks whose start time today has passed. If the week already counts that task as Overdue, it stays in Overdue for the weekly summary. |
| **Today** | Open tasks due, scheduled, or started today, including today's timed tasks until their start time has passed. |
| **Planned** | Open tasks with a scheduled date after today. |

## Open a daily or weekly note

Click a **day** for its Daily Note or a **week number** for the Weekly Note for that row. In the full calendar, one tap opens the note on touch devices. In Compact mode, tap the same cell again after selecting it.

| Select | Settings used |
| --- | --- |
| A day | Operon's Daily Notes settings when **Manage daily notes with Operon** is on. Otherwise, the enabled Obsidian **Daily Notes** core plugin. |
| A week number | Operon's Weekly Notes settings. **Manage weekly notes with Operon** must be on. |

If the note is missing, Operon creates it using the applicable format, folder, and template. The configured **Create daily notes as an Operon task** or **Create weekly notes as an Operon task** preference applies to newly created notes. If the required note settings are unavailable, Mini Calendar shows a notice. See [[DOCS-137 Daily and Weekly Notes#Open a note from Mini Calendar|Daily and Weekly Notes]] for setup.

### Choose what opens

Under **Settings → Operon → Views → Calendar → Mini Calendar**, set **Daily click behavior** for days and **Weekly click behavior** for week numbers. Both settings offer the same choices.

| Option | Opens on desktop |
| --- | --- |
| **Source File Only** | The note in a Lightbox. |
| **Source File + Task / Property Editor** | The note alongside its matching editor. This is the default for both settings. |
| **Task / Property Editor Only** | The matching editor by itself. |
| **Source File (New Tab)** | The note directly in a new Obsidian tab. |

File Tasks use [[DOCS-021 Task Editor|Task Editor]]. Regular Markdown notes use [[DOCS-154 Property Editor|Property Editor]]. If Operon cannot verify which editor to use, it opens the source in [[DOCS-151 Lightbox|Lightbox]].

If you see **The task index is recovering**, you can work in the source note right away, even with **Task / Property Editor Only** selected. Once [[DOCS-054 Missing tasks#Recovery after a sync delay|recovery]] finishes, click the day or week number again to open the editor. Your click settings stay the same.

On phones and tablets running Obsidian Mobile, **Source File (New Tab)** opens a new tab. The other choices open the note in the normal Obsidian file view.

## Related

- [[DOCS-001 Operon Docs MOC|Operon Docs]]
- [[DOCS-028 Calendar overview|Calendar overview]]
- [[DOCS-060 Calendar layout toolbar and sidebar|Calendar layout: toolbar and sidebar]]
- [[DOCS-096 Mobile Calendar|Mobile Calendar]]
- [[DOCS-137 Daily and Weekly Notes|Daily and Weekly Notes]]
