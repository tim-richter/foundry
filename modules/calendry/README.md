# Calendry

Custom calendars for **Foundry VTT v14**, built on the core calendar. Calendry adds what core leaves out: a calendar editor, a date bar and month window, real-time advancement, events, moons and festival days. World time (seconds) stays the source of truth, so switching calendars re-reads the same moment under different rules instead of changing it.

Calendry is written from scratch. It was inspired by [Seasons & Stars](https://github.com/rayners/fvtt-seasons-and-stars) but shares no code with it.

**Requires Foundry v14** (verified on 14.371). It will not load on v13.

## What it does

- **Date bar.** A small draggable bar with the date, time of day, season and up to three moon phases. Players see it read-only (a world setting can hide it from them). The GM gets time controls: ±10 minutes to ±1 day, a custom step, and *Set date…*.
- **Month window.** A month grid with festival days, moon markers, and your events. Click a day for its details.
- **Real-time advancement.** The GM can let world time run at 1×, 10×, 60×, 10 min/s or 1 h/s. It only runs on the active GM's client, only while the game is unpaused, and it is off after every login.
- **Events.** Notes on a date, with an optional time, a colour, and repeating every N days, weeks, months or years (forever, N times, or until a date). They can be GM-only or visible to everyone, and can announce themselves with a toast when time reaches them.
- **Moons.** Any number per calendar, with any (fractional) cycle length. New and full moons are marked on the month grid.
- **Calendar editor.** GM-only. Build or change a calendar with a live preview. See below.

Eight calendars are built in:

| Calendar | Notes |
|---|---|
| **Gregorian** | With the real Moon |
| **Barovia (Curse of Strahd)** | Twelve 28-day months (Yinvar to Dekavr), the mists' two-week Moon; no weekday names are published, so they are numbered |
| **Calendar of Harptos** | Forgotten Realms: festival days, Selûne |
| **Golarion (Absalom Reckoning)** | Pathfinder: leap day at the end of Calistril every four years |
| **Eberron (Galifar Calendar)** | Twelve 28-day months |
| **Greyhawk (Common Year)** | Four festival weeks and twelve months, with Luna and Celene |
| **Exandria** | Critical Role: eleven months, 328 days |
| **Ember Reach** | A made-up example: 20-hour days, an 8-day week, a festival and two moons |

These follow published or wiki sources; each calendar's description says what is approximated or unknown (for example, Barovia has no published weekday names, Exandria's starting weekday is not published, and Eberron and Exandria have no moons yet). Use *Copy* in the Calendars window to adjust one for your table.

## Using it

Open the calendar from the **calendar** button in the scene controls. A second button shows or hides the date bar. GMs also get a **Calendars** button, which opens the calendar manager. The calendar window has the same button in its header.

### Choosing a calendar

Open **Calendars**, then press the check mark next to the calendar you want. Foundry asks to reload. Your world time does not change: the same number of seconds is simply read under the new calendar, so a date will change. Changing it mid-campaign is rarely what you want.

### The calendar editor

In **Calendars**, press **New calendar**, or the copy button on any calendar to start from that one (the built-in ones can't be edited directly). Tabs cover:

| Tab | What you set |
|---|---|
| General | Name, description, hours per day, minutes per hour, seconds per minute |
| Months | Name, days, extra days in leap years; tick **Festival** for days that sit outside the week |
| Week | Weekday names and which weekday the year starts on |
| Leap years | The first leap year and a chain of rules, such as 4, 100, 400 |
| Seasons | Name and the months it runs between (may wrap the year end) |
| Moons | Name, cycle in days, offset to the first new moon, colour |

The preview shows the calendar as you build it. Problems are listed on the right and marked on the fields. **Save** is disabled while there are errors. Your calendars are stored in the world, and can be exported and imported as JSON from the same window.

If you edit the calendar that is currently in use, Calendry warns you first. The change applies after a reload.

### Festival days

A festival day (also called intercalary) has a name but no weekday, and it does not advance the week. In Harptos, *Midwinter* and *Greengrass* are examples. A month with `0` days and `1` leap day is a festival that exists only in leap years.

## Sharing and adding calendars

A calendar is core's `CalendarConfig` plus a `calendry` block. See `calendars/ember-reach.json` for a complete example.

```json
"calendry": {
  "schemaVersion": 1,
  "intercalary": [11],
  "leap": { "start": 0, "rules": [6, 36] },
  "moons": [{ "name": "Cinder", "cycleDays": 28, "offsetDays": 3, "color": "#fb923c" }]
}
```

- `intercalary`: month ordinals that are festival days.
- `leap.rules`: each rule must be a multiple of the one before. The first is how often a leap year comes, and each later one is an exception to the one before it, then an exception to that.
- `moons[].offsetDays`: days from the start of day 0 to a new moon.

There are three ways to bring a calendar in:

1. **The editor**: export from the **Calendars** window and import it in another world.
2. **A file**: put a `.json` file in `Data/calendry/`. It appears as `file:<name>`.
3. **Another module**: listen for the `calendry.registerCalendars` hook, which receives the registry:

```js
Hooks.on("calendry.registerCalendars", registry => {
  registry.add({ id: "my-module.dark-sun", config: myConfig, source: "my-module" });
});
```

Use your module id as a prefix. An invalid or missing calendar never breaks the world: Calendry falls back to Gregorian and shows the GM a warning, and world time is untouched. `game.modules.get("calendry").api.diagnostics()` lists what was rejected and why.

## API and hooks

`game.modules.get("calendry").api` has:

| | |
|---|---|
| `registry` | `list()`, `get(id)`, `invalid()` |
| `setActiveCalendar(id)` | GM only; applies after a reload |
| `events` | `list()`, `save(...)`, `remove(id)` |
| `calendars` | `save(config, id?)`, `remove(id)`, `duplicate(id)` (GM only, for this world's own calendars) |
| `realtimeStatus()` | why time is or isn't advancing |
| `whenReady()` | resolves once the calendar is applied |
| `selfTest()`, `preview(id, year)`, `diagnostics()` | for checking a setup from the console |

Calendry reuses core's `updateWorldTime` hook and `game.time`. It adds only:

| Hook | When | Payload |
|---|---|---|
| `calendry.calendarReady` | the active calendar has been applied | `(calendar, { id, fellBack })` |
| `calendry.eventOccurs` | time passes an event (every client that can see it) | `{ id, uuid, name, time, day, color, html, event }` |
| `calendry.moonPhase` | time passes a new or full moon | `{ moon, kind: "new" \| "full", time, color }` |
| `calendry.registerCalendars` | calendars are being collected | `registry` |

`eventOccurs` and `moonPhase` fire only for forward movement, and not for jumps longer than 20,000 days, so a big jump doesn't set off thousands of them.

## Letting players move the time

World setting **Who may change the time** (default: Game Master only). Set to assistants or trusted players and they get the step buttons (±10 min, ±1 hour, ±1 day) on the date bar. Their clicks go over a socket to the active GM's client, which checks their role, caps each request at one day and moves the time; if no GM is connected they are told so. They don't get Set date, real-time controls or custom amounts. The socket doesn't say who sent a message, so the GM side trusts the user id in the request and checks that user's role and that they are connected: fine for a table of friends, not a defence against a hostile player with a modified client. Needs a relaunch of Foundry after updating the module (the manifest gained `socket`).

## Combat time

Two world settings, **Seconds per combat round** and **Seconds per combat turn** (both 0 = off), fill core's `CONFIG.time.roundTime` and `turnTime`. Core then advances world time as combat moves on, and winds it back when you step back. A reload is needed after changing them.

## Importing from Simple Calendar

In the Calendars window, **Import JSON** also accepts a Simple Calendar calendar (the object `SimpleCalendar.api.getCurrentCalendar()` returns). Months, weekdays, leap rule, clock, date formats, year prefix/postfix, seasons and moons are converted; anything inexact (seasons rounded to whole months, moon phases approximate, rest days, year names, notes, the current date) is listed as a warning in the console, and the result opens in the editor so you can check it before saving. Simple Calendar documents no export file, so this reads its calendar data shape and has not been tried against a real export.

## Companion modules

- **[Calendry: Simple Calendar compatibility](../calendry-simple-calendar/README.md)** lets modules written for Simple Calendar's API (`SimpleCalendar.api` and its hooks) run on Calendry.

For your own code, `api` also has `formatDate(time?, format?)`, `dateToWorldTime(date)`, `worldTimeToDate(time?)` and `advance(amount, unit)`. Dates follow core's convention (`month` and `dayOfMonth` are 0-based). Format strings use Simple Calendar's tokens (`YYYY`, `MMMM`, `DO`, `dddd`, `HH`, `h`, `A`, `[literal text]`); each calendar can set its own date format, time format and year prefix or postfix in the editor.

## Settings

World: **show the date bar to players**. Per device: **show the date bar**, **lock its position**, **show moons on it**. The active calendar and your own calendars are stored in hidden world settings; use the **Calendars** window to change them.

## Good to know

- Events are pages of a journal entry named *Calendry Events*, created on first use. GM-only events are pages with no player access. You can move or edit them with the normal journal tools, but don't delete the entry.
- Time controls are GM-only. A player can't write world time in Foundry, and Calendry doesn't relay requests through a GM.
- Messages from the editor's validation are in English. Everything else is localizable (`lang/en.json`).
- Changing `module.json` (for example when updating Calendry) needs a return to Setup and a relaunch. A browser refresh is enough for everything else.

## Development

No build step. Plain ES modules with JSDoc.

```sh
npm test -w @foundry/calendry   # Node's built-in test runner; pure logic, no Foundry needed
npm run check                   # manifests and syntax
npm run storybook               # preview the windows without Foundry
```

The calendar maths, registry, month view, events, moons, and editor model are pure modules tested in Node. The windows, settings and the `CalendarData` subclass need Foundry and were verified in v14.371.
