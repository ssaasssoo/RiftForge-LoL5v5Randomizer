// Namespace-aware localStorage strategy.
//
// The whole app state (players, settings, leaderboard, history) is stored under
// a key derived from the active namespace. Switching namespaces switches the
// "lobby" — each lobby keeps its own leaderboard and match history, all fully
// offline in the browser.
const NS_KEY = 'lol5v5_active_namespace_v1';
const DEFAULT_NS = 'default';

function sanitizeNamespace(raw) {
  if (typeof raw !== 'string') return DEFAULT_NS;
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '');
  return clean || DEFAULT_NS;
}

export function activeNamespace() {
  try {
    const v = localStorage.getItem(NS_KEY);
    return sanitizeNamespace(v || DEFAULT_NS);
  } catch {
    return DEFAULT_NS;
  }
}

export function setNamespace(name) {
  const clean = sanitizeNamespace(name);
  try {
    localStorage.setItem(NS_KEY, clean);
  } catch {
    // ignore
  }
  return clean;
}

// Returns the list of namespaces that already have stored data.
export function listNamespaces() {
  const out = new Set([DEFAULT_NS, activeNamespace()]);
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith('lol5v5_') && key.endsWith('_v1')) {
        const ns = key.slice('lol5v5_'.length, -'_v1'.length);
        if (ns) out.add(sanitizeNamespace(ns));
      }
    }
  } catch {
    // ignore
  }
  return Array.from(out).filter((n) => n !== DEFAULT_NS || n === activeNamespace() || localStorage.getItem(`lol5v5_${DEFAULT_NS}_v1`));
}

function stateKey(ns) {
  return `lol5v5_${sanitizeNamespace(ns) || DEFAULT_NS}_v1`;
}

export function createDefaultPlayers() {
  return Array.from({ length: 10 }, (_, idx) => ({
    id: `p-${idx + 1}`,
    name: '',
    teamLock: 'AUTO',
    lockedRole: null,
  }));
}

export function createDefaultState(allChampionIds = []) {
  return {
    language: 'en',
    players: createDefaultPlayers(),
    settings: {
      gameMode: 'sr',
      teamMode: 'shuffle',
      roleMode: 'random',
      championMode: 'all',
      duplicateRule: 'unique_match',
      filterCustomByRole: false,
    },
    customPoolIds: [...allChampionIds],
    poolPresets: [],
    currentMatch: null,
    matchHistory: [],
    recordedMatches: [],
  };
}

export function loadPersistedState(allChampionIds = [], namespace = activeNamespace()) {
  const defaults = createDefaultState(allChampionIds);
  const ns = sanitizeNamespace(namespace) || DEFAULT_NS;
  const parsedRaw = readRawState(ns);
  return parsedRaw ? buildStateFromParsed(parsedRaw, allChampionIds) : defaults;
}

function readRawState(ns) {
  try {
    const raw = localStorage.getItem(stateKey(ns));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function buildStateFromParsed(parsed, allChampionIds = []) {
  const defaults = createDefaultState(allChampionIds);

  const players =
    Array.isArray(parsed.players) && parsed.players.length === 10
      ? parsed.players.map((p, idx) => ({
          id: p.id || `p-${idx + 1}`,
          name: typeof p.name === 'string' ? p.name : '',
          teamLock: ['AUTO', 'BLUE', 'RED'].includes(p.teamLock) ? p.teamLock : 'AUTO',
          lockedRole: p.lockedRole || null,
        }))
      : defaults.players;

  const rawSettings = parsed.settings || {};
  const settings = {
    ...defaults.settings,
    ...rawSettings,
    gameMode: rawSettings.gameMode === 'aram' ? 'aram' : 'sr',
  };

  const validIdSet = new Set(allChampionIds);
  const customPoolIds = Array.isArray(parsed.customPoolIds)
    ? parsed.customPoolIds.filter((id) => validIdSet.has(id))
    : defaults.customPoolIds;

  const poolPresets = Array.isArray(parsed.poolPresets) ? parsed.poolPresets : [];
  const matchHistory = Array.isArray(parsed.matchHistory) ? parsed.matchHistory.slice(0, 15) : [];
  const recordedMatches = Array.isArray(parsed.recordedMatches) ? parsed.recordedMatches : [];
  const language = parsed.language === 'it' ? 'it' : 'en';

  return {
    language,
    players,
    settings,
    customPoolIds,
    poolPresets,
    currentMatch: parsed.currentMatch || null,
    matchHistory,
    recordedMatches,
  };
}

export function savePersistedState(state, namespace = activeNamespace()) {
  const ns = sanitizeNamespace(namespace) || DEFAULT_NS;
  try {
    localStorage.setItem(
      stateKey(ns),
      JSON.stringify({
        language: state.language,
        players: state.players,
        settings: state.settings,
        customPoolIds: state.customPoolIds,
        poolPresets: state.poolPresets,
        currentMatch: state.currentMatch,
        matchHistory: state.matchHistory.slice(0, 15),
        recordedMatches: state.recordedMatches,
      })
    );
  } catch {
    // Ignore storage quota errors
  }
}

// Serializes a full session for download / restore. Includes the active
// namespace plus every other lobby stored in this browser, so a backup file
// is self-contained and portable between machines.
export function buildSnapshot(state, namespace = activeNamespace()) {
  const active = sanitizeNamespace(namespace) || DEFAULT_NS;
  const namespaces = {};
  for (const ns of new Set([...listNamespaces(), active])) {
    // The active state passed by the UI may include edits that have not yet
    // reached localStorage. Use it as the source of truth for that lobby.
    const stored = ns === active ? state : readRawState(ns);
    if (!stored || typeof stored !== 'object') continue;
    namespaces[ns] = {
      language: stored.language,
      players: stored.players,
      settings: stored.settings,
      customPoolIds: stored.customPoolIds,
      poolPresets: stored.poolPresets,
      currentMatch: stored.currentMatch,
      matchHistory: stored.matchHistory,
      recordedMatches: stored.recordedMatches,
    };
  }

  return {
    version: 1,
    format: 'RiftForge Session Backup',
    exportedAt: new Date().toISOString(),
    activeNamespace: active,
    namespaces,
  };
}

export function downloadBackup(state, namespace = activeNamespace()) {
  const snapshot = buildSnapshot(state, namespace);
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
    type: 'application/json',
  });
  const ns = sanitizeNamespace(namespace) || DEFAULT_NS;
  const date = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `riftforge-backup-${ns}-${date}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(a.href);
  return a.download;
}

// Normalizes and validates a restore source (parsed JSON or a File). Throws
// with a readable message when the payload is not a valid backup.
export function parseBackupPayload(payload) {
  const obj = typeof payload === 'string' ? JSON.parse(payload) : payload;
  if (!obj || typeof obj !== 'object') {
    throw new Error('Invalid backup file.');
  }
  const namespaces = obj.namespaces && typeof obj.namespaces === 'object' ? obj.namespaces : {};
  const names = Object.keys(namespaces);
  if (names.length === 0) {
    throw new Error('Backup contains no lobby data.');
  }

  const cleanNamespaces = {};
  for (const key of names) {
    const raw = namespaces[key] || {};
    cleanNamespaces[sanitizeNamespace(key)] = {
      language: raw.language === 'it' ? 'it' : 'en',
      players:
        Array.isArray(raw.players) && raw.players.length === 10
          ? raw.players.map((p, idx) => ({
              id: p.id || `p-${idx + 1}`,
              name: typeof p.name === 'string' ? p.name : '',
              teamLock: ['AUTO', 'BLUE', 'RED'].includes(p.teamLock) ? p.teamLock : 'AUTO',
              lockedRole: p.lockedRole || null,
            }))
          : createDefaultPlayers(),
      settings: raw.settings && typeof raw.settings === 'object' ? raw.settings : {},
      customPoolIds: Array.isArray(raw.customPoolIds) ? raw.customPoolIds : [],
      poolPresets: Array.isArray(raw.poolPresets) ? raw.poolPresets : [],
      currentMatch: raw.currentMatch || null,
      matchHistory: Array.isArray(raw.matchHistory) ? raw.matchHistory : [],
      recordedMatches: Array.isArray(raw.recordedMatches) ? raw.recordedMatches : [],
    };
  }

  const active = sanitizeNamespace(obj.activeNamespace);
  const activeNamespace = cleanNamespaces[active] ? active : names[0];
  return { namespaces: cleanNamespaces, activeNamespace };
}

export function applyRestoredNamespaces(restored) {
  if (!restored || typeof restored.namespaces !== 'object') return [];
  const nsSet = new Set([DEFAULT_NS, activeNamespace()]);
  for (const key of Object.keys(restored.namespaces)) {
    const clean = sanitizeNamespace(key) || DEFAULT_NS;
    const raw = restored.namespaces[key];
    localStorage.setItem(stateKey(clean), JSON.stringify(raw));
    nsSet.add(clean);
  }
  if (restored.activeNamespace) {
    setNamespace(restored.activeNamespace);
  }
  return Array.from(nsSet);
}

// Wipes recordedMatches (leaderboard log) and matchHistory from EVERY
// stored namespace, so a reset truly clears all leaderboard data.
export function clearAllLeaderboardData() {
  for (const ns of listNamespaces()) {
    try {
      const raw = localStorage.getItem(stateKey(ns));
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        parsed.recordedMatches = [];
        parsed.matchHistory = [];
        localStorage.setItem(stateKey(ns), JSON.stringify(parsed));
      }
    } catch {
      // ignore
    }
  }
}

// Wipes only the active namespace's slice (leaves other lobbies untouched).
export function clearNamespace(namespace = activeNamespace()) {
  const ns = sanitizeNamespace(namespace) || DEFAULT_NS;
  try {
    localStorage.removeItem(stateKey(ns));
  } catch {
    // ignore
  }
}

// Server sync (only useful when running via `npm start` / node server.js).
// On GitHub Pages these fetches fail silently and the app stays fully
// localStorage-driven.
export async function fetchServerLeaderboard() {
  try {
    const ns = activeNamespace();
    const res = await fetch(`/api/leaderboard?ns=${encodeURIComponent(ns)}`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.recordedMatches) ? data.recordedMatches : null;
  } catch {
    return null;
  }
}

export async function saveServerLeaderboard(recordedMatches) {
  try {
    const ns = activeNamespace();
    await fetch(`/api/leaderboard?ns=${encodeURIComponent(ns)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recordedMatches }),
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    // Ignore when running purely from static file or offline
  }
}
