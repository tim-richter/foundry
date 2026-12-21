---
title: Sharing and Adding Calendars
description: "There are three ways to bring in a calendar."
---

There are three ways to bring in a calendar.

## 1. Export and import

In the **Calendars** window, **Export as JSON** on any calendar, then **Import JSON** in another world.

## 2. A file

Put a `.json` file in `Data/calendry/`. It appears in the Calendars window as `file:<name>`.

## 3. Another module

Listen for the `calendry.registerCalendars` hook:

```js
Hooks.on("calendry.registerCalendars", registry => {
  registry.add({ id: "my-module.dark-sun", config: myConfig, source: "my-module" });
});
```

Prefix the id with your module id.

## The file format

A calendar is core's `CalendarConfig` plus a `calendry` block. `modules/calendry/calendars/ember-reach.json` is a complete example.

```json
"calendry": {
  "schemaVersion": 1,
  "intercalary": [11],
  "leap": { "start": 0, "rules": [6, 36] },
  "moons": [{ "name": "Cinder", "cycleDays": 28, "offsetDays": 3, "color": "#fb923c" }]
}
```

| Key | Meaning |
|---|---|
| `intercalary` | Month ordinals that are festival days |
| `leap.start` | First leap year |
| `leap.rules` | Each rule a multiple of the one before: the first is how often, each later one an exception to the one before |
| `moons[].cycleDays` | Days per cycle, may be fractional |
| `moons[].offsetDays` | Days from the start of day 0 to a new moon |

## If a calendar is broken

An invalid or missing calendar never breaks the world. Calendry falls back to Gregorian, shows the GM a warning, and leaves world time untouched. Run this in the console to see what was rejected and why:

```js
game.modules.get("calendry").api.diagnostics()
```
