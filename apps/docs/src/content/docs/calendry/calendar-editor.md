---
title: Calendar Editor
description: "GM only."
---

GM only. Build a calendar or change one of your own, with a live preview.

## Opening it

In the **Calendars** window:

- **Blank calendar** starts from nothing.
- **From template…** starts from a built-in calendar (Gregorian, Harptos, Golarion, …).
- **Copy into a new calendar** copies any calendar in the list.
- **Edit** opens one of this world's calendars.

## Tabs

### General
Name, description and the length of a day: **hours per day**, **minutes per hour**, **seconds per minute**. World time counts seconds, so changing these changes how many seconds a day has. Each calendar can also set its own date format, time format and year prefix or postfix (format tokens are listed on [API and Hooks](../api-and-hooks/#date-formats)).

### Months
Months in order: name, short name, days, and **leap days** (days the month has in a leap year; leave empty for the same as normal). Tick **Festival** for days that sit between months, like Midwinter.

### Week
Weekday names, and **the year starts on**: which weekday the first day of year 0 falls on.

### Leap years
Tick **This calendar has leap years**, set the **first leap year**, and add a chain of rules. The first number is how often a leap year comes. Each further number is an exception to the one before. Gregorian is `4, 100, 400`: every 4 years, except every 100, but still every 400. Each rule must be a multiple of the one before. The tab previews the first few leap years.

### Seasons
Name and the months a season runs between. Seasons may wrap the end of the year. Each season can have an optional **sunrise** and **sunset**, like `6:30`, in the calendar's own hours:

- Each value holds in the middle of its season, and the days in between blend smoothly, so days lengthen and shorten a little each day.
- Blank means a quarter and three quarters of the day.
- The sky arc, the [New-Day Card](../new-day-card/) and [Scene Darkness](../scene-darkness/) use them.

### Moons
Name, **cycle** in days (may be fractional, like 29.53), **offset** (days from the start of day 0 to a new moon) and colour. Add as many as you like.

## Festival days

A festival day (also called intercalary) has a name but no weekday, and doesn't advance the week. Harptos's *Midwinter* and *Greengrass* are examples. A month with `0` days and `1` leap day is a festival that exists only in leap years (like Harptos's *Shieldmeet*).

## Saving

Problems are listed on the right and marked on the fields. **Save** is disabled until there are none. The preview appears once the calendar is valid.

If you edit the calendar that is **in use**, Calendry warns you first, and the change applies after a reload.

Your calendars are stored in the world. Export and import them as JSON from the Calendars window.
