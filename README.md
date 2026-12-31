<div align="center">

![Rift Forge Banner](assets/banner.svg)

# Rift Forge — LoL 5v5 Custom Game Setup & Randomizer

**Form balanced 5v5 lobbies, randomize Summoner's Rift roles and champions, customize your exact champion pool, and track persistent player winrates across sessions.**

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-0AC8B9?style=for-the-badge)](#quick-start)
[![Languages](https://img.shields.io/badge/i18n-EN%20%7C%20IT-C89B3C?style=for-the-badge)](#features)
[![Tests](https://img.shields.io/badge/Tests-18%20Passing-2EA043?style=for-the-badge)](#running-tests)

</div>

---

## Features

- **10-Player 5v5 Team Formation**
  - Enter all 10 summoners individually or bulk-paste a list directly from Discord.
  - **Shuffle Teams** randomly splits players into Blue (5) and Red (5), with optional `Any / Blue / Red` pins per player, or **Keep Slots** (`1–5` Blue vs `6–10` Red).
- **Role Randomizer**
  - Assigns official League of Legends roles (**Top**, **Jungle**, **Mid**, **Bot / ADC**, **Support**) with official position icons.
  - Supports **Randomize Roles**, **Fixed Order**, **Off**, and per-player role locks.
- **Champion Randomizer (3 Modes)**
  - **All Champions**: Picks from the full League of Legends roster (173 built-in champions, auto-synced with Riot Data Dragon live patches & portraits when online).
  - **Tailored to Role**: Picks champions suited to each player's assigned role.
  - **Custom Pool**: Full-page pool builder with search, role/class filters, saved presets, and list import/export—plus an optional toggle to also filter your custom pool by assigned role.
  - **Duplicate Rules & Rerolls**: Choose **No Duplicates**, **Allow Mirrors**, or **Allow All**, with single-player and per-team rerolls and one-click **Copy Lobby (Discord)**.
- **Persistent Case-Insensitive Leaderboard**
  - Record **Blue Team Won** or **Red Team Won** directly from the Match Lobby (supports recording multiple games for the same teams without rerolling) or manually on the Leaderboard page.
  - Tracks **Wins**, **Losses**, **Games Played**, and **Winrate %** with case-insensitive player matching (`"Faker"` = `"faker"`).
  - Persists locally in `localStorage` and syncs across browsers/devices when signed in via the top-right **Account** popup (powered by Supabase Auth + Postgres Row-Level Security).
- **Multi-Page UI & Sitewide i18n (`EN | IT`)**
  - Cleanly split across 6 pages (**Setup**, **Match Lobby**, **Champion Pool**, **Leaderboard**, **History**, **Backup & Restore**) with an instant **English / Italian** toggle and compact **Account & Cloud Sync** popup in the top-right header.
- **Backup & Restore Sessions**
  - Export your full session (players, settings, champion pool, pool presets, leaderboard, match history) to a portable JSON file and restore it on any machine — no format dependency, drop-in ready.

---

## Quick Start

Zero `npm install` needed — runs directly with Node.js:

```bash
git clone https://github.com/ssaasssoo/RiftForge-LoL5v5Randomizer.git
cd RiftForge-LoL5v5Randomizer
npm start
```

Then open **`http://127.0.0.1:4173`** in your browser.

---

## Running Tests

```bash
npm test
```

Runs the built-in `node --test` suite covering team formation, role randomization, champion pool constraints, rerolls, case-insensitive leaderboard calculations, session backup/restore round-trips, and cloud sync merge/validation logic.

---

## Project Structure

```text
├── assets/
│   ├── banner.svg             # Vector Hextech banner
│   ├── hero-stage.jpg         # Broadcast hero backdrop
│   ├── arena-versus.jpg       # Match lobby backdrop
│   └── riftforge-mark.svg     # Brand mark & favicon
├── src/
│   ├── config/supabaseConfig.js # Public Supabase URL & publishable key (RLS-protected)
│   ├── data/champions.js      # Built-in 173-champion roster & role mappings
│   ├── i18n/translations.js   # English & Italian sitewide translations
│   ├── logic/
│   │   ├── leaderboard.js     # Case-insensitive rankings & match outcome log
│   │   └── randomizer.js      # 5v5 team, role, and champion assignment engine
│   ├── services/
│   │   ├── accountSync.js     # Supabase PKCE auth & cross-device session sync
│   │   └── ddragon.js         # Riot Data Dragon live patch & portrait sync
│   ├── state/store.js         # localStorage & cloud merge persistence
│   └── ui/
│       ├── app.js             # Multi-page UI controller & account popup
│       └── icons.js           # Official LoL position icons & SVG fallbacks
├── tests/
│   ├── backup.test.js
│   ├── leaderboard.test.js
│   ├── randomizer.test.js
│   └── sync.test.js
├── index.html
├── styles.css
├── server.js                  # Zero-dependency hardened static dev server
└── package.json
```

---

## Credits

Built **by Sasso**.
