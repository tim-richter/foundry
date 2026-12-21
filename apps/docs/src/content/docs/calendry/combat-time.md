---
title: Combat Time
description: "Two world settings make combat advance world time:."
---

Two world settings make combat advance world time:

| Setting | Meaning |
|---|---|
| **Seconds per combat round** | Time that passes each new round (6 is usual). 0 = off. |
| **Seconds per combat turn** | Optional extra time for each turn within a round. 0 = off. |

They fill core's `CONFIG.time.roundTime` and `turnTime`. Core then advances the time as combat moves on, and winds it back when you step back. **Reload after changing them.**
