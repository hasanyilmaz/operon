---
Notes: Set dates and times by typing them in words or picking from a calendar
Icon: calendar-days
Color: "#db2777"
Updated: 2026-12-21T12:41:11+01:00
---

# Date and time picker

The date picker is how you set a date field, and its best feature is that you can **type the date in plain words**. "next tuesday", "3 days from now", "tomorrow": Operon reads the phrase and offers the matching date, so you rarely reach for a calendar. The same picker, with a time added, sets the timed fields.

This picker serves two property types: **Date** fields (`dateDue`, `dateScheduled`, `dateStarted`, `dateCompleted`, `dateCancelled`) and **Date & time** fields (`datetimeStart`, `datetimeEnd`, `datetimeRepeatEnd`). See [[DOCS-012 Inline task syntax|Inline task syntax]] for the stored formats.

## Choose how task dates look

The **Date format** setting in **Settings → Operon → Core → General → Language & Formats**, directly below **Time format**, controls how supported task dates are displayed:

- **YYYY-MM-DD** — `2026-09-03`, the default.
- **DD/MM/YYYY** — `03/09/2026`.
- **MM/DD/YYYY** — `09/03/2026`.

This is a display preference, not a storage format. Task fields remain canonical ISO values such as `2026-09-03`, and changing the setting does not rewrite tasks, change Daily or Weekly Note filenames, or alter Calendar and Gantt headers. Date & time displays combine this preference with the separate 12-hour or 24-hour **Time format** setting.

The selected date in the picker input and the date shown beside suggestions such as **Today** and **Tomorrow** follow this setting. In the suggestion list, relative labels and weekday names use English when Korean is selected. The calendar grid uses Obsidian's language setting. Custom keys typed as **Date** or **Date & time** use the same display behavior; their saved values remain unchanged.

> **MEDIA-DOCS-063-1:** The date picker open, with a typed phrase and the matching date suggested below.

![MEDIA-DOCS-063-1 - Date picker typed phrase suggestion](https://raw.githubusercontent.com/hasanyilmaz/operon/main/docs/media/MEDIA-DOCS-063-1.png)

## Type the date in words

Open the picker and start typing. As you type, it suggests dates that match. The examples below use English. With Korean (**한국어**) selected, enter English date phrases such as **tomorrow** or **next Tuesday**. For the other supported interface languages, use phrases in the selected language.

- **Named days**: `today`, `tomorrow`, `yesterday`.
- **Weekdays**: `next tuesday`, and the coming weekday by name.
- **Relative offsets**: a number and a unit, like `3 days from now` or `2 weeks ago`. You can shorten the unit to its first letters, so `3 d`, `3 w`, and `3 m` stand for days, weeks, and months. Both directions are offered, future and past, so you pick the one you mean.
- **Just a number**: type only `3` and Operon offers 3 days, 3 weeks, and 3 months, in both directions, so you can choose the unit from the list.
- **Day and month**: type the **day first**, then a month name, like `3 march`. A partial month name matches too, so `3 m` also suggests calendar dates whose month starts with m, such as March 3 and May 3. Operon picks the next upcoming occurrence within the coming year. The number always leads: `3 aug` works, but `aug 3` does not.
- **Explicit dates**: an ISO date such as `2026-05-31`.

In every typed form except a full ISO date, **the number comes first**. You write the count or the day, then the unit or month name, so it is always `3 days`, `3 m`, or `3 aug`, never `aug 3`. The date shown beside the suggestion follows your **Date format**, but what you type stays number-first.

The suggestions are intentionally broad while you are still typing, so a short query can surface several readings at once. Typing `3 m`, for example, offers **3 months from now** and **3 months ago** as offsets, plus **March 3** and **May 3** as calendar dates, since both months begin with m. Keep typing to narrow it: `3 march` settles on the single date.

The placeholder itself reminds you of the idea: "Type a date like next tuesday." Pick a suggestion to set the field.

## Dates in filters and Automation Actions

In a filter, choosing **Tomorrow** for **date is** saves a specific date. For example, if you choose it on November 22, 2026, the condition will continue to match November 23. **Scope** and **Triggers** in an automation use the same filter behavior.

In **Automation Actions**, choosing **Tomorrow** saves a relative day. A rule that runs on November 22 sets November 23. Running it on November 23 sets November 24. For a Date & time action, **Tomorrow · 14:45** (or **Tomorrow · 2:45 PM** in 12-hour format) keeps that local time on the calculated day. To set the same date on every run, pick a calendar day or type a full date such as `2026-11-23`.

## Brazilian Portuguese dates

When the interface language is **Brazilian Portuguese** (`pt-BR`), the picker uses its own Portuguese grammar. Verified examples include `Hoje`, `Amanhã`, `terça-feira`, `daqui a 3 dias`, `15 agosto`, and `15/08/2026`. Accents and letter case in supported Portuguese words are accepted, and `15 de agosto` is also valid.

This grammar fails closed. An unrecognized English phrase such as `next Tuesday` or `august 15`, and incomplete or unsupported Portuguese such as `há 3 sem`, produces no date suggestion. Operon does not fall back to English parsing or `nldates` for `pt-BR`; that avoids silently interpreting a phrase from the wrong language.

## Or pick from the calendar

If you would rather see the month, the picker also shows a calendar grid. Move by month or year, click a day, and use **Today** to jump to the current day or **Clear** to empty the field. Typing and clicking are two ways into the same control; use whichever is faster for the date you want.

For a supported Vault Property of type **Date**, the calendar appears inside the picker in [[DOCS-154 Property Editor|Property Editor]], [[DOCS-021 Task Editor#Additional properties|Task Editor Additional]], and [[DOCS-115 File task property columns|Operon Table]]. Set the grid’s first day under **Settings → Operon → Core → General → Language & Formats → Week start**. Week numbers follow **Calendar sidebar week numbers** under **Settings → Operon → Views → Calendar → Calendar Sidebar Settings**. Selecting a day applies the value immediately and uses that surface’s normal save behavior.

> **MEDIA-DOCS-063-2:** The calendar grid in the date picker, with Today and Clear actions.

![MEDIA-DOCS-063-2 - Date picker calendar grid](https://raw.githubusercontent.com/hasanyilmaz/operon/main/docs/media/MEDIA-DOCS-063-2.png)

## Adding a time

For a **Date & time** field, the picker also takes a time, so you set both the day and the moment. This is what turns a task into a timed block on the [[DOCS-028 Calendar overview|Calendar]]. One pairing rule applies: an end time (`datetimeEnd`) only makes sense once a start (`datetimeStart`) is set, so Operon asks for the start first.

## Editing the time input

The time-only and Date & time pickers support editing at the caret, replacing selected text, Backspace/Delete, and pasting a time. You can correct part of a time instead of clearing and retyping the whole value. The same input handling supports phone keyboard edits and composition; choose or confirm a valid value to apply it.

## In Task Editor on phones and tablets

In the desktop-style phone layout, the picker opens on the editor's compact surface. On tablets, a wide editing panel keeps the picker anchored to its control; at 420 px or narrower it uses the compact surface. Picker space follows the visible viewport and its host, including the on-screen keyboard. Scrolling the list is navigation, not a selection.

The calendar keeps seven day columns on narrow screens. Day widths can shrink to fit while their touch height stays at least 44 CSS px. Other independent picker actions retain the larger touch targets. Opening or closing a picker does not deliberately move the Description caret or force focus back into its text field. Keyboard-triggered pickers can return focus to the triggering control.

These desktop-style touch adaptations are separate from the existing compact mobile Task Editor, which remains available through **Use mobile Task Editor on phones**. See [[DOCS-101 Mobile General|Mobile General]] for the layout choice.

## Removing a date

A date field can be emptied. When a field already has a value, the picker offers to remove it, which clears the field rather than setting a new date. This is how you unschedule or drop a deadline from the editor.

## Reviewing Scheduled in Task Editor

Open **Scheduled** to pick a day. An empty field or a single date such as `2026-12-05` opens directly when the mapping is clear, even if Obsidian lists the property as Text.

- **A value includes a time or other text.** Review the original value before confirming. Choosing a day replaces the entire value, including the time or text. Clearing it removes the whole value.
- **Two property names appear.** For example, a File Task may contain both `scheduled` and `dateScheduled`. Select the property to keep and check which one will be removed. Confirming keeps the selected name and its exact value. Open **Scheduled** again to change the date.
- **The date or mapping changed during review.** Reopen **Scheduled** to check the latest value before trying again.

If Operon reports an ambiguous mapping, check [[DOCS-039 Key mappings#Scheduled in Task Editor|Key mappings]]. If Operon can't safely edit the source, inspect the note for duplicate keys or unsupported values such as a list.

These review options apply to **Scheduled**. If **Due** has two property names or contains a time or other text, review the source note before using the date picker.

## FAQ

**Do I have to use a calendar?** No. Typing a phrase like "next friday" is usually faster, and the calendar is there when you want it.

**What date phrases work?** Named days (today, tomorrow), weekdays (next tuesday), offsets (3 days from now, 2 weeks ago), a bare number for a quick offset (3), and a day with a month name written number-first (3 march). Use the date picker language. With the Korean interface, type the English phrases shown here.

**Why doesn't `aug 3` work?** The day always comes before the month, so write `3 aug`, not `aug 3`. Operon reads a typed date number-first; the separate Date format setting controls only how the resolved date is shown.

**Does Date format change what Operon saves?** No. It changes supported task-date labels, picker inputs, and suggestion dates only. Operon still saves task dates as canonical ISO values.

**Why does `3 m` show months and calendar dates together?** While you type, Operon reads a short query both ways: `3 m` as an offset (3 months) and as a day with a month starting with m (March 3, May 3). Type more, such as `3 march`, to narrow it to one.

**Which Portuguese date phrases work?** With Brazilian Portuguese selected, use complete Portuguese forms such as `Hoje`, `Amanhã`, `terça-feira`, `daqui a 3 dias`, `15 agosto`, or `15/08/2026`. Unsupported or partial phrases are rejected instead of being interpreted through English.

**Why can't I set an end time?** A timed end needs a start first. Set `datetimeStart`, then the end.

## Related

- [[DOCS-001 Operon Docs MOC|Operon Docs MOC]]
- [[DOCS-064 Recurrence picker|Recurrence picker]]
- [[DOCS-070 Custom field pickers|Custom field pickers]]
