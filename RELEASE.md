# Rift Forge — Release Changelog

**Built by Sasso** · [Live site](https://ssaasssoo.github.io/RiftForge-LoL5v5Randomizer) · [Source](https://github.com/ssaasssoo/RiftForge-LoL5v5Randomizer)

---

## [Unreleased]

**Theme:** Smaller/odd-sized custom teams (ARAM mode) and full mobile optimization.

### Added

- **Game Mode selector (Summoner's Rift vs ARAM):**
  - **Summoner's Rift (5v5)** preserves the classic 10-player setup with lane roles and locks.
  - **ARAM (2–10)** grays out and disables role-randomizer controls and **Tailored to Role**, hides role-lock dropdowns, and supports smaller and **odd-sized teams** (teams differ by 1 player when odd, e.g. `3v2`, `4v3`).
  - Added EN/IT translations, mode badges in Match Lobby & History, ARAM Discord copy formatting, dynamic custom-pool minimums, and 4 new randomizer tests (**22 passing tests**).
- **Dynamic mobile-optimized layout** (single page, no separate mobile site):
  - Compact single-row mobile topbar with horizontally scrollable nav tabs and automatic active-tab scroll-into-view.
  - Side-by-side / 2-column grids for Randomizer Settings options on phones (including 2×2 **Champion Randomizer** tiles and balanced 3-option segmented rows).
  - Adaptive roster rows (0, 1, or 2 lock controls), stacked mobile Match Lobby cards, 2-column Champion Pool grid with scrollable filter chips, compact Leaderboard table (no forced horizontal bar overflow), `16px` inputs to avoid iOS auto-zoom, larger touch targets, `viewport-fit=cover` safe-area padding, and `theme-color`.

### Changed

- **Generalized "5v5" copy to "custom game"** across the UI, footer, and EN/IT translations wherever text applies to both Summoner's Rift and ARAM.
- Include `riot.txt` in the GitHub Pages release artifact so Riot's domain verification URL resolves.

---

## [1.1.0] — 2026-12-15

**Theme:** Session management, quality-of-life fixes, and layout polish.

### Added

- **Backup & Restore page** (new 6th tab, `#/backup`):
  - **Download Backup** exports the entire session (players, settings, custom pool, pool presets,
    match history, recorded leaderboard) to a portable JSON file.
  - **Restore Backup** reads a backup file and restores all stored lobbies on top of current
    data (with input validation and a localized error on malformed files).
  - Live summary strip (recorded matches, history entries, pool size) and the active-lobby name.
- **Reset Everything** (danger zone on the Backup page): wipes the leaderboard log and match
  history across *all* stored lobbies, resets the active lobby to a blank state (roster,
  settings, full champion pool), clears the server leaderboard, then **auto-reloads the page**
  after a short toast. The champion database itself is left untouched.
- **EN / IT language toggle** across the whole site, including the new Backup & Restore and
  Reset strings (top-right `EN | IT` pill in the header).

### Changed

- **Match recording is now multi-game per lobby**: the same Blue vs Red teams can record
  several games in a row without re-randomizing. The Match Lobby status now shows a running
  `Blue X · Red Y` score, and the History page shows a compact `XB–YR` aggregate instead of a
  single "winner".
- **Removed redundant "team lost" buttons** — only **Blue Team Won** / **Red Team Won** remain
  (a win for one side implies the loss for the other), in both the live lobby panel and the
  manual-result form.
- **Custom Pool grid** champion tiles now use a small fixed-size avatar so champion names are
  no longer cut off.

### Fixed

- **Session no longer resets on page refresh.** `savePersistedState` was writing the
  backup-file shape to `localStorage` instead of the flat state the loader expects; it now
  persists a flat object, so all data (players, settings, pool, presets, leaderboard, history)
  survives a refresh.
- **Backup & Restore panel positioned correctly.** An orphan `</div>` (left when the card moved
  off the Setup page) was closing the Setup grid early and nesting every later section inside
  it — that's why the panel appeared far down the page. The stray tag was removed and all page
  sections were verified to be independent siblings.
- **Backup & Restore restore button** now uses a real `<button>` that triggers the hidden file
  input, instead of a `<label>` wrapper that could fail to open the file picker.

### Technical

- New store helpers: `buildSnapshot`, `downloadBackup`, `parseBackupPayload`,
  `applyRestoredNamespaces`, `clearAllLeaderboardData` (`src/state/store.js`).
- `handleResetAll` + auto-reload and `reloadFromNamespace` wired into the app lifecycle
  (`src/ui/app.js`).
- New `tests/backup.test.js` (4 tests) covering snapshot shape, round-trip restore, malformed
  input rejection, and multi-lobby writes. **Full suite: 18 passing tests.**

---

## [1.0.0] — 2026-12-09

**Theme:** First public release.

### Added

- **5-page interface** (Setup · Match Lobby · Champion Pool · Leaderboard · History) with a
  dark "black-blue" esports broadcast theme and a Hextech SVG banner.
- **1. Setup** — 10-player roster editor with bulk-paste from Discord, `Any / Blue / Red`
  team-lock pins, and per-player role locks.
- **2. Match Lobby** — Blue vs Red matchup view with single-player / team / whole-match
  rerolls, one-click **Copy Lobby (Discord)**, and admin match-outcome recording.
- **3. Champion Pool** — 173 built-in champions + live Data Dragon sync when online, with
  search, role/class filters, saved presets, and list import/export.
- **4. Leaderboard** — persistent, case-insensitive per-player stats (Wins, Losses, Games,
  Winrate %) with a Power-Rankings-style layout, manual result entry, and full reset.
- **5. History** — replay the last 15 generated lobbies.
- **Role & champion randomizers** — team shuffling (shuffle or keep 1–5/6–10), role modes
  (random / fixed / off), and champion modes (all / tailored-to-role / custom pool / off) with
  duplicate rules (no dupes / mirrors / allow all).
- **README.md** with badges, feature overview, quick start, and project structure.

### Technical

- **Zero runtime dependencies** — plain ES modules, no bundler, no `npm install`.
- **Riot Data Dragon sync** — live portraits + patch-aware roster when online; graceful
  fallback to the built-in dataset when offline.
- **`localStorage` persistence** — full session survives across browser sessions.
- **Optional Node server** (`npm start`) — small `/api/leaderboard` endpoint for cross-tab
  sync; the static GitHub Pages build works without it.
- **GitHub Pages deployment** workflow (`.github/workflows/deploy-pages.yml`).
- **Unit tests** — `node --test` suite (randomizer + leaderboard).

---

## Release process (for the maintainer)

1. Update the `[Unreleased]` section above as work lands, then move it under a new version
   heading with the current date and a short "Theme:" line.
2. Bump `version` in `package.json` to match.
3. Confirm `npm test` is green and smoke-test the app locally (`npm start`).
4. Commit + push to `main` (GitHub Pages auto-deploys on push).
5. Create the GitHub **Release** using the notes from this file, and tag it `v1.x.y`.

> The **live code** is the top-level `src/`, `index.html`, `styles.css`, `server.js`. The
> `backup/` directory is a stale snapshot from earlier development — do not edit it.
