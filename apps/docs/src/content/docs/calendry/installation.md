---
title: Installation
description: "Calendry isn't listed in Foundry's package browser yet."
---

Calendry isn't listed in Foundry's package browser yet. Install it from this repository.

## From a release zip

1. In the repository, run `pnpm run package calendry`. This writes `dist/calendry-<version>.zip` and a manifest.
2. Unzip it into your Foundry user-data folder, under `Data/modules/calendry/`.
3. Restart Foundry, open your world, and enable **Calendry** in **Manage Modules**.

## For development (live edits)

```sh
cp .env.example .env        # set FOUNDRY_DATA to your Foundry user-data folder
pnpm run link                # symlink every module into Data/modules
pnpm run sync --watch     # Windows Foundry with the repo in WSL: copies instead
```

Reload the browser to pick up changes. Changes to `module.json` need a return to Setup and a relaunch of Foundry.

## Optional companion

[Simple Calendar Compatibility](../simple-calendar-compatibility/) (`calendry-simple-calendar`) lets modules written for Simple Calendar's API run on Calendry. Install it next to Calendry if you use such modules.

Next: [Getting Started](../getting-started/)
