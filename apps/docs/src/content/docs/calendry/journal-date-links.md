---
title: Journal Date Links
description: "Calendry adds two enrichers that work in any journal, item description or chat message."
---

Calendry adds two enrichers that work in any journal, item description or chat message.

## `@Date[…]`: a link to a day

```
@Date[1492-5-15]
@Date[1492-5-15]{the Feast of the Moon}
@Date[1492-5-15 18:30]
```

- Shows as a link. Clicking it opens the month window on that day.
- Its tooltip says how far away it is: *Today*, *Tomorrow*, *In 3 days*, *12 days ago*.
- With `{…}` it shows your text. Without it, it shows the date itself.
- Add a time after a space: `18:30`.

**Month numbers** count by position in the calendar's month list from 1, **festival months included**, exactly as numbered in the [Calendar Editor](../calendar-editor/). In Harptos, for example, Midwinter is month 2, so Alturiak is month 3.

You don't have to work this out: in the month window, the **link** button next to a day copies its `@Date[…]` for you.

## `@Now`: the current date

| Write | Shows |
|---|---|
| `@Now` | the date |
| `@Now[time]` | the time |
| `@Now[datetime]` | date and time |
| `@Now[weekday]` | the weekday |
| `@Now[season]` | the season |
| `@Now[year]` | the year |

Text is enriched when it's shown, so these are correct as of the moment the page opens. They don't tick while the page stays open.
