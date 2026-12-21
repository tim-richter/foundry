---
title: Importing from Simple Calendar
description: "In the Calendars window, Import JSON also accepts a Simple Calendar calendar: the object that SimpleCalendar.api.getCurrentCalendar() returns."
---

In the **Calendars** window, **Import JSON** also accepts a Simple Calendar calendar: the object that `SimpleCalendar.api.getCurrentCalendar()` returns.

To get it, in a world where Simple Calendar is still active, run in the console:

```js
copy(JSON.stringify(SimpleCalendar.api.getCurrentCalendar()))
```

Save the clipboard to a `.json` file and import it.

## What's converted

Months, weekdays, the leap rule, the clock, date formats, year prefix and postfix, seasons (including sunrise and sunset) and moons.

## What's approximate

Seasons are rounded to whole months, and moon phases are approximate. Rest days, year names, notes and the current date aren't carried over. Each of these is listed as a warning in the console.

The result opens in the [Calendar Editor](../calendar-editor/) so you can check it before saving.

> Simple Calendar documents no export file, so this reads its calendar data shape. It hasn't been tried against a real export yet. Please report anything that comes out wrong.

To keep modules that call Simple Calendar's API working, see [Simple Calendar Compatibility](../simple-calendar-compatibility/).
