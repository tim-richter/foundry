---
title: Date Bar and Time Controls
description: "A small bar you can drag anywhere."
---

## The date bar

A small bar you can drag anywhere. It shows:

- the **date** and **time of day**
- the **season**
- up to **three moon phases** (the month window lists them all)
- a small **sky arc**: the sun crosses it by day, the first moon (in its current phase) by night, with dawn and dusk colours

Hover the bar for the time of day (Dawn, Morning, Midday, Afternoon, Dusk, Evening, Night) and a countdown to sunrise or sunset. Sunrise and sunset come from the calendar's seasons (see [Calendar Editor](../calendar-editor/#seasons)).

Click the date, or the calendar button, to open the [month window](../month-window-and-events/).

### Showing and hiding it

- The **calendar** toggle in the token controls shows or hides it on your screen.
- **Lock the date bar position** hides the drag handle so it can't be moved by accident.
- **Show moons** and **Show the sky** can be turned off per device.
- The GM can hide it from all players with the world setting **Show the date bar to players**.

All of these are on the [Settings](../settings/) page.

## Time controls (GM)

The GM's date bar has:

| Control | What it does |
|---|---|
| Step buttons | Move time by ±10 minutes, ±1 hour or ±1 day |
| Custom step | Move by any number of seconds, minutes, hours or days |
| **Set date…** | Jump to an exact year, month, day, hour and minute |
| **Run time in real time** | Let time run by itself (see below) |

### Real-time advancement

Speeds: **1× (real time)**, **10×**, **1 min / sec**, **10 min / sec**, **1 hour / sec**.

- It runs only on the active GM's client, so a GM must be connected.
- It runs only while the game is **unpaused**.
- It is **off after every login**, so time never runs on by accident.

## Letting players move the time

World setting **Who may change the time**:

- Game Master only (default)
- Assistant Game Masters and the Game Master
- Trusted players, assistants and the Game Master

Players who are allowed get the step buttons (±10 min, ±1 hour, ±1 day). They don't get Set date, real time or custom amounts. Their clicks go to the active GM's client, which checks their role and caps each request at one day. If no GM is connected, they're told so.

This is fine for a table of friends. It isn't a defence against a player with a modified client.
