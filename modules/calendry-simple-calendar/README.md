# Calendry: Simple Calendar compatibility

Lets modules written for [Simple Calendar](https://simplecalendar.info/)'s developer API (`SimpleCalendar.api` and `SimpleCalendar.Hooks`) run on [Calendry](../calendry/README.md). Install it next to Calendry (it requires it). It defines `SimpleCalendar` only when Simple Calendar itself isn't active, so don't run both: if the real one is on, this module does nothing.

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

Date formats use Simple Calendar's tokens (`DD MMMM YYYY`, `[literal text]`, ...). Dates follow its conventions: month and day are 0-based when passed in or returned, formatted text is 1-based, seconds are `seconds` in a date-time and `second` in `DateData`.

## What differs or is missing

- **One calendar.** Calendry runs one calendar at a time. Any `calendarId` other than the active one (or `"active"`) logs a warning and returns nothing. `getAllCalendars` returns only the active calendar.
- **Not supported** (each logs a warning and returns the "nothing" value, never fails silently): `configureCalendar`, `addSidebarButton`, `activateFullCalendarListeners`, `runMigration`, themes.
- **Notes** are Calendry events. A note returns the journal page, not a journal entry. Multi-day notes (only the start date is kept), categories, macros, reminders and per-user visibility are not supported: a note is visible to everyone only if `userVisibility` includes `"default"`, otherwise GM-only.
- **Sunrise, sunset and midday** are fixed at 25%, 75% and 50% of the day, not per season.
- **The clock.** `pauseClock` stops it. The status reports `paused` while the game is paused. Simple Calendar also pauses during combat; Calendry doesn't.
- **Intervals.** `timestampPlusInterval` moves years and months on the calendar (clamping the day to the end of a shorter month) and adds days and smaller units exactly. `secondsToInterval` uses a standard, non-leap year.
- **Seasons.** `startingMonth` and `startingDay` are Calendry's month numbers; no seasonal sunrise and sunset.
- **Module id.** Modules that test `game.modules.get("foundryvtt-simple-calendar")?.active` instead of the `SimpleCalendar` global won't see this module.

Simple Calendar's docs leave some types undefined (`DateTimeParts`, `DateData`), so those follow the documented examples. If a module you rely on needs something that is missing or different, it's easiest to add it in `scripts/sc-api.mjs`, which is plain JavaScript with tests.

## Development

```sh
pnpm --filter @foundry/calendry-simple-calendar test
```
