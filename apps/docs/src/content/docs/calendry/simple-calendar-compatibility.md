---
title: Simple Calendar Compatibility
description: "The companion module Calendry: Simple Calendar compatibility (calendry-simple-calendar) lets modules written for Simple Calendar's developer API (SimpleCalendar.api and SimpleCalendar.Hooks) run on Calendry."
---

The companion module **Calendry: Simple Calendar compatibility** (`calendry-simple-calendar`) lets modules written for Simple Calendar's developer API (`SimpleCalendar.api` and `SimpleCalendar.Hooks`) run on Calendry.

Install it next to Calendry (it requires it). It defines `SimpleCalendar` only when Simple Calendar itself isn't active, so **don't run both**: if the real one is on, this module does nothing.

## What works

| Area | Functions |
|---|---|
| Dates and times | `currentDateTime`, `currentDateTimeDisplay`, `timestamp`, `timestampToDate`, `timestampPlusInterval`, `dateToTimestamp`, `secondsToInterval`, `formatDateTime`, `formatTimestamp`, `chooseRandomDate` |
| Changing the date (GM) | `setDate`, `changeDate`, `advanceTimeToPreset` |
| Looking things up | `getCurrentCalendar`, `getAllCalendars`, `getCurrentDay` / `Month` / `Year` / `Weekday` / `Season`, `getAllMonths` / `Weekdays` / `Seasons` / `Moons`, `getTimeConfiguration`, `getLeapYearConfiguration` |
| Clock | `isPrimaryGM`, `startClock`, `stopClock`, `pauseClock`, `clockStatus` |
| Calendar window | `showCalendar`, `isOpen` |
| Notes (as Calendry events) | `addNote`, `removeNote`, `getNotes`, `getNotesForDay`, `searchNotes` |
| Enums | `api.PresetTimeOfDay`, `api.NoteRepeat` |
| Hooks | `simple-calendar-init`, `-ready`, `-primary-gm`, `-date-time-change` (with moons), `-clock-start-stop` |

Dates follow Simple Calendar's conventions: month and day are 0-based when passed in or returned, and 1-based in formatted text.

## What differs or is missing

- **One calendar.** Any `calendarId` other than the active one (or `"active"`) logs a warning and returns nothing.
- **Not supported:** `configureCalendar`, `addSidebarButton`, `activateFullCalendarListeners`, `runMigration`, themes. Each logs a warning.
- **Notes** are Calendry events and return the journal page. Multi-day notes (only the start date is kept), categories, macros, reminders and per-user visibility aren't supported.
- **Sunrise, sunset and midday** are fixed at 25%, 75% and 50% of the day.
- **The clock** doesn't pause during combat.
- **Module id checks.** Modules that test `game.modules.get("foundryvtt-simple-calendar")?.active` instead of the `SimpleCalendar` global won't see it.

Missing something a module needs? It's easiest to add in `modules/calendry-simple-calendar/scripts/sc-api.mjs`.
