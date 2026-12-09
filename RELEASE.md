# Release 1.0 — Rift Forge LoL 5v5 Randomizer

**Released:** 2026-12-09
**Version:** `1.0.0`
**Live site:** https://ssaasssoo.github.io/RiftForge-LoL5v5Randomizer
**Source:** https://github.com/ssaasssoo/RiftForge-LoL5v5Randomizer

---

## Overview

First public release of **Rift Forge**, a zero-dependency, browser-native tool for organizing League of Legends 5v5 custom games. It helps admins and event creators:

- Build balanced **Blue (5) vs Red (5)** rosters from 10 summoners.
- Randomize official LoL **roles** and **champions** across 3 champion modes.
- Keep a **persistent, case-insensitive leaderboard** of wins, losses, and winrates.
- Replay the last 15 generated lobbies from a dedicated **History** page.

The site is static, runs entirely client-side, and is hosted on **GitHub Pages** — no backend, no build step, no dependencies.

---

## What's New in 1.0

### Core Features

- **1. Setup** — 10-player roster editor with bulk-paste from Discord, team-lock pins (`Any / Blue / Red`), and per-player role locks.
- **2. Match Lobby** — Blue vs Red matchup view with single-player / team rerolls, one-click **Copy Lobby (Discord)**, and admin match-outcome recording.
- **3. Champion Pool** — full roster browser (173 built-in champions + live Data Dragon sync when online) with search, role/class filters, saved presets, and list import/export.
- **4. Leaderboard** — persistent per-player stats (Wins, Losses, Games, Winrate %) with a Global Power Rankings–style layout, manual result entry, and full reset.
- **5. History** — replay the last 15 generated lobbies, each with its settings badge row.

### Technical

- **Zero runtime dependencies** — plain ES modules, no bundler, no `npm install`.
- **Riot Data Dragon sync** — live champion portraits + patch-aware roster when online; graceful fallback to the 173-champ built-in dataset when offline.
- **Sitewide i18n (EN / IT)** — instant language toggle, all UI strings translated.
- **`localStorage` persistence** — players, settings, custom pools, presets, match history, and leaderboard survive across sessions.
- **Optional Node server** (`npm start`) — adds a small `/api/leaderboard` endpoint for cross-tab sync on a single machine; the static GitHub Pages build works without it.
- **14 unit tests** — `node --test` suite covering team formation, role randomization, champion pool constraints, rerolls, and leaderboard math.

---

## Links

| | |
| --- | --- |
| Live site | <https://ssaasssoo.github.io/RiftForge-LoL5v5Randomizer> |
| Source code | <https://github.com/ssaasssoo/RiftForge-LoL5v5Randomizer> |
| Run locally | `git clone` → `npm start` → `http://127.0.0.1:4173` |
| Run tests | `npm test` |

---

## Credits

Built **by Sasso**.
