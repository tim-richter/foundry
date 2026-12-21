# Foundry plugins

Monorepo for my Foundry VTT modules (pnpm workspaces, no build step; Foundry v13).

```
modules/
  jukebox/        music library + synced player
  shopkeep/       GM-built shops; players buy and sell from their own purse
apps/storybook/   Storybook to preview module UIs without Foundry
apps/docs/        user guides (Astro + Starlight), published to GitHub Pages
scripts/          link / package / check / new-module
```

## Releasing

Calendry and its Simple Calendar compatibility module are released (they have a `manifest` URL in `module.json`). To release one, bump its `version`, update `download` to match (`pnpm run check` says what it should be) and push to master: `.github/workflows/release.yml` creates the GitHub release `<id>-v<version>` with the zip and `module.json`, then registers the version on foundryvtt.com if the repo secret `FOUNDRY_TOKEN_<ID>` (e.g. `FOUNDRY_TOKEN_CALENDRY_SIMPLE_CALENDAR`) holds the package's release token. The stable manifest URL is the raw `module.json` on master.

## Workflow

```sh
cp .env.example .env           # set FOUNDRY_DATA to your Foundry user-data dir
pnpm run link                  # symlink every module into Data/modules (edit live, reload Foundry)
pnpm run sync --watch          # Windows Foundry + WSL repo: copy into Data/modules (auto-detected)
pnpm run check                 # validate manifests + JS syntax
pnpm run package [id]          # dist/<id>-<version>.zip + manifest
pnpm run release --dry-run     # which modules have an unreleased version (CI does the real release)
pnpm run new my-mod "My Mod"   # scaffold another module
pnpm run storybook             # preview the UI at http://localhost:6006 (no Foundry needed)
pnpm run docs                  # user guides at http://localhost:4321/foundry/ (deployed to https://tim-richter.github.io/foundry/ on push to master)
pnpm --filter @foundry/storybook foundry-css   # one-off: copy Foundry's own CSS from your install so Storybook matches the real app (git-ignored)
pnpm --filter @foundry/storybook shot jukebox-player--playing out.png [folder=rock]   # headless screenshot of a story (Playwright; needs storybook running; `VIEW=1240x860 DSF=1` sets size/scale)
```

## Jukebox

Three mixer channels, all synced to every client:

| Channel | Behaviour |
|---|---|
| **Music** | one track at a time, queue, loop/shuffle, nested folders |
| **Atmosphere** | any number of looping beds, each with its own volume; click to toggle |
| **Soundboard** | pads: one-shots overlap, loop pads toggle; per-pad colour and volume |

- **Director (GM):** scene controls → sliders icon. A big window that pops out into its own browser window (allow popups; setting *Open the Director in its own window*). Tabs for the three channels, folder browsing with breadcrumbs, drag-to-move, filter box, a mixer with a fader per channel, a "playing now" list, and a transport bar. Drop files or whole folders anywhere on the panel to import into the current channel/folder.
- **Player (everyone):** small window with now-playing, queue and your own volume/mute.
- **Streaming:** files are served by Foundry; each client plays them locally from a shared server-time offset, so no extra server is needed. Loops use the browser's audio element, so MP3 loops can have a tiny gap — prefer OGG/WAV/FLAC for seamless beds.
- **Volumes:** effective volume = your master × GM channel fader × per-item volume.
- Uploads for Atmosphere/Soundboard go to `Data/jukebox/atmosphere/` and `/soundboard/`; *Scan* maps those folders back to their channel.
- Playback advances only while the GM is connected.

Public API: `game.modules.get("jukebox").api.engine` (`play(id)`, `press(id)`, `setMix(cat, 0-1)`, `debug()`, …).

## Shopkeep

Shops for the **dnd5e** system (it trades in dnd5e currency).

- **Layout (both windows):** banner with shop name + tagline and the shopkeeper's portrait/title/greeting; search, sort, rarity filter, max price and grid/list toggle; categories on the left (Weapons, Armor, Potions, Tools, Magical items, Sundries); rarity-coloured item cards in the middle; cart on the right.
- **Configure (GM):** scene controls → shop icon → wrench. Pick banner and portrait images and type the text straight onto the banner; set *Price %* and *Buys at %* (0 = shopkeeper never buys). Drag items from the Items directory or a compendium onto the grid. Rarity and category are guessed from the item and can be changed per entry, along with price (defaults to the item's own), stock limit (∞ by default) and a hide toggle. The door icon opens/closes a shop; **Show to players** opens it and pops the window up on every client.
- **Shop (players):** scene controls → coins icon. Add wares to the **Personal cart**, pick which character is buying and **Purchase items**. The people icon on a cart line moves it to the **Group cart**, which any player can edit; **Purchase for the group** splits the total evenly between the connected players' characters (the buyer covers the odd coppers) and the items go to the buyer. The **Sell to shop** category lists loose, unequipped inventory items at the shop's buy-back rate.
- **How trades run:** players can't edit world data, so each trade is sent over the module socket to the active GM's client, which validates (shop open, ownership, stock, funds) and applies it one at a time, all or nothing. **A GM must be online to trade.** Trades are announced in chat (world setting to disable). Change comes back in gp/sp/cp; bought items stack onto matching inventory items.
- Data lives in world settings `shopkeep.shops` and `shopkeep.groupCarts`. Public API: `game.modules.get("shopkeep").api` (`ShopApp.open(shopId)`, `ConfigApp.toggle()`).
- Storybook: `Shopkeep/Player shop` and `Shopkeep/GM configuration` stories run the real `ShopApp` / `ConfigApp` against fixture data (picker, browse, filters, carts, group cart, sell, empty/closed states). Purchases need a GM client, so the buy buttons only reach the "GM must be online" path there.
- Not covered: selling items back into shop stock, and the reference's *My orders / offers / requests* panels.
