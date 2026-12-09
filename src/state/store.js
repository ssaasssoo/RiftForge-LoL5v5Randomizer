const STORAGE_KEY = 'lol5v5_custom_setup_state_v1';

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

export function loadPersistedState(allChampionIds = []) {
  const defaults = createDefaultState(allChampionIds);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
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

export function savePersistedState(state) {
  try {
    localStorage.setItem(
      STORAGE_KEY,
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

export async function fetchServerLeaderboard() {
  try {
    const res = await fetch('/api/leaderboard', { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data.recordedMatches) ? data.recordedMatches : null;
  } catch {
    return null;
  }
}

export async function saveServerLeaderboard(recordedMatches) {
  try {
    await fetch('/api/leaderboard', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ recordedMatches }),
      signal: AbortSignal.timeout(2500),
    });
  } catch {
    // Ignore when running purely from static file or offline
  }
}
