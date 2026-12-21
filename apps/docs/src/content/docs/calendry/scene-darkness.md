---
title: Scene Darkness
description: "Calendry can keep a scene's darkness in step with the time of day."
---

Calendry can keep a scene's darkness in step with the time of day. It's off unless you turn it on for a scene.

## Turning it on

1. Open the scene's configuration, **Environment** tab.
2. Tick **Follow the time of day**.
3. Optionally set **Night darkness**: how dark it gets in the middle of the night (default 0.85).

## What happens

- Darkness is **0 by day** and the night darkness at night, fading through dawn and dusk.
- If the calendar has moons, the brightest one lightens the night by up to **0.15** at full moon.
- Lights with a darkness range (lanterns, streetlights) switch on at dusk and off at dawn by themselves.
- Scenes with **Lock darkness** are never touched.

Dawn and dusk come from the calendar's season sunrise and sunset (see [Calendar Editor](../calendar-editor/#seasons)).

## Details

- The active GM's client does the updates, so a GM must be connected.
- Changes come in steps of 0.02, at most every 1.5 seconds, so real-time mode doesn't flood the server.
