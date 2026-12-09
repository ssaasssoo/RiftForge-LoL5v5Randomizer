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
  try {
    const raw = localStorage.getItem(stateKey(ns));
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);

    const players =
      Array.isArray(parsed.players) && parsed.players.length === 10
        ? parsed.players.map((p, idx) => ({
            id: p.id || `p-${idx + 1}`,
            name: typeof p.name === 'string' ? p.name : '',
            teamLock: ['AUTO', 'BLUE', 'RED'].includes(p.teamLock) ? p.teamLock : 'AUTO',
            lockedRole: p.lockedRole || null,
          }))
        : defaults.players;

    const settings = {
      ...defaults.settings,
      ...(parsed.settings || {}),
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
  } catch {
    return defaults;
  }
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
