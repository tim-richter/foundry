---
title: API and Hooks
description: "const api = game.modules.get('calendry').api;."
---

```js
const api = game.modules.get("calendry").api;
```

## API

| Member | |
|---|---|
| `registry` | `list()`, `get(id)`, `invalid()` |
| `setActiveCalendar(id)` | GM only; applies after a reload |
| `events` | `list()`, `save(...)`, `remove(id)` |
| `calendars` | `save(config, id?)`, `remove(id)`, `duplicate(id)` (GM only; this world's own calendars) |
| `realtimeStatus()` | Why time is or isn't advancing |
| `whenReady()` | Resolves once the calendar is applied |
| `formatDate(time?, format?)` | Format world time as text |
| `dateToWorldTime(date)` / `worldTimeToDate(time?)` | Convert between dates and seconds |
| `advance(amount, unit)` | Move world time |
| `selfTest()`, `preview(id, year)`, `diagnostics()` | Check a setup from the console |

Dates follow core's convention: `month` and `dayOfMonth` are **0-based**.

```js
await api.whenReady();
api.formatDate(game.time.worldTime, "dddd, DO MMMM YYYY");
await api.advance(8, "hour");     // GM
```

## Date formats

Format strings use Simple Calendar's tokens: `YYYY`, `MMMM`, `DO`, `dddd`, `HH`, `h`, `A`, and `[literal text]`. Each calendar can set its own date and time format and year prefix or postfix in the [Calendar Editor](../calendar-editor/).

## Hooks

Calendry reuses core's `updateWorldTime` hook and `game.time`, and adds:

| Hook | When | Payload |
|---|---|---|
| `calendry.calendarReady` | The active calendar has been applied | `(calendar, { id, fellBack })` |
| `calendry.eventOccurs` | Time passes an event (on every client that can see it) | `{ id, uuid, name, time, day, color, html, event }` |
| `calendry.moonPhase` | Time passes a new or full moon | `{ moon, kind: "new" \| "full", time, color }` |
| `calendry.registerCalendars` | Calendars are being collected | `registry` |

`eventOccurs` and `moonPhase` fire only for forward movement, and not for jumps longer than 20,000 days.

```js
Hooks.on("calendry.moonPhase", ({ moon, kind }) => {
  if (kind === "full") ui.notifications.info(`${moon.name} is full tonight.`);
});
```
