---
title: Installation
description: "Install Calendry in Foundry from its manifest URL, a release zip, or the repository."
---

## With the manifest URL

1. In Foundry's setup screen, open **Add-on Modules → Install Module**.
2. Paste this into **Manifest URL** and press **Install**:

   ```
   https://raw.githubusercontent.com/tim-richter/foundry/master/modules/calendry/module.json
   ```

3. Open your world and enable **Calendry** in **Manage Modules**.

Foundry checks the same URL for updates.

## From a release zip

Download `calendry-<version>.zip` from the [releases page](https://github.com/tim-richter/foundry/releases), unzip it into your Foundry user-data folder under `Data/modules/calendry/`, and restart Foundry.

## For development (live edits)

```sh
cp .env.example .env      # set FOUNDRY_DATA to your Foundry user-data folder
pnpm run link             # symlink every module into Data/modules
pnpm run sync --watch     # Windows Foundry with the repo in WSL: copies instead
```

Reload the browser to pick up changes. Changes to `module.json` need a return to Setup and a relaunch of Foundry.

## Optional companion

[Simple Calendar Compatibility](../simple-calendar-compatibility/) (`calendry-simple-calendar`) lets modules written for Simple Calendar's API run on Calendry. Install it next to Calendry if you use such modules, with the manifest URL `https://raw.githubusercontent.com/tim-richter/foundry/master/modules/calendry-simple-calendar/module.json`.

Next: [Getting Started](../getting-started/)
