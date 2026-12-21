---
title: Troubleshooting
description: "Calendry doesn't load."
---

**Calendry doesn't load.**
It needs Foundry v14. It won't load on v13.

**The date bar is missing.**
Press the **calendar** toggle in the token controls. For players, check that the GM has **Show the date bar to players** on.

**The date changed after I switched calendars.**
That's expected. World time stays the same and is read under the new calendar's rules. Switch back, or use **Set date…** to put it where you want.

**I got a warning that Calendry fell back to Gregorian.**
The chosen calendar is invalid or missing (for example a deleted file or a disabled module). World time is untouched. Run `game.modules.get("calendry").api.diagnostics()` in the console to see why.

**Real time stopped.**
It's off after every login, it pauses while the game is paused, and it only runs on the active GM's client. `game.modules.get("calendry").api.realtimeStatus()` says why.

**Players can't add events or move the time.**
A GM must be connected: players' changes are saved by the GM's client. Also check **Players can add events** and **Who may change the time** in [Settings](../settings/).

**My events disappeared.**
Events belong to the calendar they were made on, so switching calendars hides them. Switch back to see them. Also check the **Calendry Events** journal entry still exists; don't delete it.

**An `@Date` link points at the wrong month.**
Month numbers count festival months too. Use the link button next to a day in the month window to copy the right one. See [Journal Date Links](../journal-date-links/).

**Scene darkness doesn't change.**
Tick **Follow the time of day** in the scene's Environment tab, make sure **Lock darkness** is off, and that a GM is connected.

**I changed a setting and nothing happened.**
Combat time settings and switching calendars need a reload. Updating the module (a changed `module.json`) needs a return to Setup and a relaunch of Foundry.
