// Namespace-aware localStorage strategy + cross-device cloud sync helpers.
//
// The whole app state (players, settings, leaderboard, history) is stored under
// a key derived from the active namespace. Switching namespaces switches the
// "lobby" — each lobby keeps its own leaderboard and match history, all fully
// offline in the browser, and optionally synced to Supabase when signed in.
const NS_KEY = 'lol5v5_active_namespace_v1';
const CLOUD_META_KEY = 'lol5v5_cloud_meta_v1';
const DEFAULT_NS = 'default';
const RESERVED_NS_KEYS = new Set(['__proto__', 'constructor', 'prototype', 'active_namespace', 'cloud_meta']);

export const MAX_SYNC_PAYLOAD_BYTES = 480 * 1024;

export function sanitizeNamespace(raw) {
  if (typeof raw !== 'string') return DEFAULT_NS;
  const clean = raw.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '').slice(0, 64);
  if (!clean || RESERVED_NS_KEYS.has(clean)) return DEFAULT_NS;
  return clean;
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
      if (
        key &&
        key !== NS_KEY &&
        key !== CLOUD_META_KEY &&
        key.startsWith('lol5v5_') &&
        key.endsWith('_v1')
      ) {
        const ns = key.slice('lol5v5_'.length, -'_v1'.length);
        if (ns && !RESERVED_NS_KEYS.has(ns)) out.add(sanitizeNamespace(ns));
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

export function getSyncMeta() {
  try {
    const raw = localStorage.getItem(CLOUD_META_KEY);
    if (!raw) return { userId: null, revision: 0, updatedAt: null, dirty: false };
    const parsed = JSON.parse(raw);
    return {
      userId: typeof parsed?.userId === 'string' ? parsed.userId : null,
      revision: Number.isFinite(parsed?.revision) ? parsed.revision : 0,
      updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : null,
      dirty: Boolean(parsed?.dirty),
    };
  } catch {
    return { userId: null, revision: 0, updatedAt: null, dirty: false };
  }
}

export function setSyncMeta(partial = {}) {
  const next = {
    ...getSyncMeta(),
    ...partial,
  };
  try {
    localStorage.setItem(CLOUD_META_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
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

// Serializes a full session for download / restore / cloud sync. Includes the
// active namespace plus every other lobby stored in this browser, so a snapshot
// is self-contained and portable between devices.
export function buildSnapshot(state, namespace = activeNamespace()) {
  const active = sanitizeNamespace(namespace) || DEFAULT_NS;
  const namespaces = Object.create(null);
  for (const ns of new Set([...listNamespaces(), active])) {
    const cleanNs = sanitizeNamespace(ns);
    // The active state passed by the UI may include edits that have not yet
    // reached localStorage. Use it as the source of truth for that lobby.
    const stored = cleanNs === active ? state : readRawState(cleanNs);
    if (!stored || typeof stored !== 'object') continue;
    namespaces[cleanNs] = {
      language: stored.language === 'it' ? 'it' : 'en',
      players: stored.players,
      settings: stored.settings,
      customPoolIds: stored.customPoolIds,
      poolPresets: stored.poolPresets,
      currentMatch: stored.currentMatch,
      matchHistory: Array.isArray(stored.matchHistory) ? stored.matchHistory.slice(0, 15) : [],
      recordedMatches: Array.isArray(stored.recordedMatches) ? stored.recordedMatches : [],
    };
  }

  return {
    version: 1,
    format: 'RiftForge Session Backup',
    exportedAt: new Date().toISOString(),
    activeNamespace: active,
    namespaces: { ...namespaces },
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

function normalizeNamespaceSlice(raw) {
  const slice = raw && typeof raw === 'object' ? raw : {};
  return {
    language: slice.language === 'it' ? 'it' : 'en',
    players:
      Array.isArray(slice.players) && slice.players.length === 10
        ? slice.players.map((p, idx) => ({
            id: p && typeof p.id === 'string' ? p.id : `p-${idx + 1}`,
            name: p && typeof p.name === 'string' ? p.name.slice(0, 28) : '',
            teamLock: p && ['AUTO', 'BLUE', 'RED'].includes(p.teamLock) ? p.teamLock : 'AUTO',
            lockedRole: p && typeof p.lockedRole === 'string' ? p.lockedRole : null,
          }))
        : createDefaultPlayers(),
    settings: slice.settings && typeof slice.settings === 'object' ? { ...slice.settings } : {},
    customPoolIds: Array.isArray(slice.customPoolIds) ? slice.customPoolIds.filter((id) => typeof id === 'string') : [],
    poolPresets: Array.isArray(slice.poolPresets)
      ? slice.poolPresets
          .filter((p) => p && typeof p.name === 'string' && Array.isArray(p.ids))
          .map((p) => ({ name: p.name.slice(0, 60), ids: p.ids.filter((id) => typeof id === 'string') }))
      : [],
    currentMatch: slice.currentMatch && typeof slice.currentMatch === 'object' ? slice.currentMatch : null,
    matchHistory: Array.isArray(slice.matchHistory) ? slice.matchHistory.slice(0, 15) : [],
    recordedMatches: Array.isArray(slice.recordedMatches) ? slice.recordedMatches : [],
  };
}

// Normalizes and validates a restore source (parsed JSON or a File). Throws
// with a readable message when the payload is not a valid backup.
export function parseBackupPayload(payload) {
  const obj = typeof payload === 'string' ? JSON.parse(payload) : payload;
  if (!obj || typeof obj !== 'object') {
    throw new Error('Invalid backup file.');
  }
  const namespaces = obj.namespaces && typeof obj.namespaces === 'object' ? obj.namespaces : {};
  const rawNames = Object.keys(namespaces);
  if (rawNames.length === 0) {
    throw new Error('Backup contains no lobby data.');
  }

  const cleanMap = Object.create(null);
  for (const key of rawNames) {
    if (!Object.hasOwn(namespaces, key)) continue;
    const cleanKey = sanitizeNamespace(key);
    cleanMap[cleanKey] = normalizeNamespaceSlice(namespaces[key]);
  }

  const cleanNames = Object.keys(cleanMap);
  if (cleanNames.length === 0) {
    throw new Error('Backup contains no lobby data.');
  }

  const active = sanitizeNamespace(obj.activeNamespace);
  const resolvedActive = Object.hasOwn(cleanMap, active) ? active : cleanNames[0];
  return { namespaces: { ...cleanMap }, activeNamespace: resolvedActive };
}

export function applyRestoredNamespaces(restored) {
  if (!restored || typeof restored.namespaces !== 'object') return [];
  const nsSet = new Set([DEFAULT_NS, activeNamespace()]);
  for (const key of Object.keys(restored.namespaces)) {
    if (!Object.hasOwn(restored.namespaces, key)) continue;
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

function hasNamedPlayers(slice) {
  return Array.isArray(slice?.players) && slice.players.some((p) => typeof p?.name === 'string' && p.name.trim().length > 0);
}

export function isSnapshotEmpty(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || !snapshot.namespaces || typeof snapshot.namespaces !== 'object') {
    return true;
  }
  const keys = Object.keys(snapshot.namespaces);
  if (keys.length === 0) return true;
  for (const key of keys) {
    if (!Object.hasOwn(snapshot.namespaces, key)) continue;
    const slice = snapshot.namespaces[key];
    if (!slice || typeof slice !== 'object') continue;
    if (hasNamedPlayers(slice)) return false;
    if (Array.isArray(slice.recordedMatches) && slice.recordedMatches.length > 0) return false;
    if (Array.isArray(slice.matchHistory) && slice.matchHistory.length > 0) return false;
    if (Array.isArray(slice.poolPresets) && slice.poolPresets.length > 0) return false;
    if (slice.currentMatch) return false;
  }
  return true;
}

function mergeByIdSorted(primaryList, secondaryList, dateField, maxItems = Infinity) {
  const byId = new Map();
  for (const item of Array.isArray(secondaryList) ? secondaryList : []) {
    if (item && typeof item === 'object' && item.id) {
      byId.set(item.id, item);
    }
  }
  for (const item of Array.isArray(primaryList) ? primaryList : []) {
    if (item && typeof item === 'object' && item.id) {
      byId.set(item.id, item);
    }
  }
  const sorted = Array.from(byId.values()).sort((a, b) => {
    const tA = new Date(a?.[dateField] || 0).getTime() || 0;
    const tB = new Date(b?.[dateField] || 0).getTime() || 0;
    return tB - tA;
  });
  return Number.isFinite(maxItems) ? sorted.slice(0, maxItems) : sorted;
}

function mergePresets(primaryPresets, secondaryPresets) {
  const byName = new Map();
  for (const p of Array.isArray(secondaryPresets) ? secondaryPresets : []) {
    if (p && typeof p.name === 'string' && Array.isArray(p.ids)) {
      byName.set(p.name.trim().toLowerCase(), { name: p.name, ids: [...p.ids] });
    }
  }
  for (const p of Array.isArray(primaryPresets) ? primaryPresets : []) {
    if (p && typeof p.name === 'string' && Array.isArray(p.ids)) {
      byName.set(p.name.trim().toLowerCase(), { name: p.name, ids: [...p.ids] });
    }
  }
  return Array.from(byName.values());
}

function mergeNamespaceSlice(localSlice, cloudSlice, preferCloud) {
  const localNorm = normalizeNamespaceSlice(localSlice);
  const cloudNorm = normalizeNamespaceSlice(cloudSlice);
  const primary = preferCloud ? cloudNorm : localNorm;
  const secondary = preferCloud ? localNorm : cloudNorm;

  const players = hasNamedPlayers(primary)
    ? primary.players
    : hasNamedPlayers(secondary)
      ? secondary.players
      : primary.players;

  const customPoolIds = primary.customPoolIds.length > 0 ? primary.customPoolIds : secondary.customPoolIds;
  const currentMatch = primary.currentMatch || secondary.currentMatch || null;

  return {
    language: primary.language,
    players,
    settings: { ...secondary.settings, ...primary.settings },
    customPoolIds,
    poolPresets: mergePresets(primary.poolPresets, secondary.poolPresets),
    currentMatch,
    matchHistory: mergeByIdSorted(primary.matchHistory, secondary.matchHistory, 'createdAt', 15),
    recordedMatches: mergeByIdSorted(primary.recordedMatches, secondary.recordedMatches, 'recordedAt'),
  };
}

export function mergeSnapshots(localSnapshot, cloudSnapshot, { preferCloud = true } = {}) {
  const localEmpty = isSnapshotEmpty(localSnapshot);
  const cloudEmpty = isSnapshotEmpty(cloudSnapshot);

  if (cloudEmpty && !localEmpty) {
    const parsedLocal = parseBackupPayload(localSnapshot);
    return {
      version: 1,
      format: 'RiftForge Session Backup',
      exportedAt: new Date().toISOString(),
      activeNamespace: parsedLocal.activeNamespace,
      namespaces: parsedLocal.namespaces,
    };
  }

  if (localEmpty && !cloudEmpty) {
    const parsedCloud = parseBackupPayload(cloudSnapshot);
    return {
      version: 1,
      format: 'RiftForge Session Backup',
      exportedAt: new Date().toISOString(),
      activeNamespace: parsedCloud.activeNamespace,
      namespaces: parsedCloud.namespaces,
    };
  }

  const localNsObj = localSnapshot?.namespaces && typeof localSnapshot.namespaces === 'object' ? localSnapshot.namespaces : {};
  const cloudNsObj = cloudSnapshot?.namespaces && typeof cloudSnapshot.namespaces === 'object' ? cloudSnapshot.namespaces : {};

  const allKeys = new Set();
  for (const k of Object.keys(localNsObj)) {
    if (Object.hasOwn(localNsObj, k)) allKeys.add(sanitizeNamespace(k));
  }
  for (const k of Object.keys(cloudNsObj)) {
    if (Object.hasOwn(cloudNsObj, k)) allKeys.add(sanitizeNamespace(k));
  }
  if (allKeys.size === 0) allKeys.add(DEFAULT_NS);

  const findRaw = (obj, targetCleanKey) => {
    for (const k of Object.keys(obj)) {
      if (Object.hasOwn(obj, k) && sanitizeNamespace(k) === targetCleanKey) {
        return obj[k];
      }
    }
    return null;
  };

  const mergedNamespaces = Object.create(null);
  for (const ns of allKeys) {
    const localRaw = findRaw(localNsObj, ns);
    const cloudRaw = findRaw(cloudNsObj, ns);
    if (localRaw && cloudRaw) {
      mergedNamespaces[ns] = mergeNamespaceSlice(localRaw, cloudRaw, preferCloud);
    } else if (cloudRaw) {
      mergedNamespaces[ns] = normalizeNamespaceSlice(cloudRaw);
    } else if (localRaw) {
      mergedNamespaces[ns] = normalizeNamespaceSlice(localRaw);
    }
  }

  const preferredActive = sanitizeNamespace(
    preferCloud ? cloudSnapshot?.activeNamespace || localSnapshot?.activeNamespace : localSnapshot?.activeNamespace || cloudSnapshot?.activeNamespace
  );
  const finalKeys = Object.keys(mergedNamespaces);
  const resolvedActive = Object.hasOwn(mergedNamespaces, preferredActive) ? preferredActive : finalKeys[0] || DEFAULT_NS;

  return {
    version: 1,
    format: 'RiftForge Session Backup',
    exportedAt: new Date().toISOString(),
    activeNamespace: resolvedActive,
    namespaces: { ...mergedNamespaces },
  };
}

export function isPayloadWithinLimit(snapshot) {
  try {
    const serialized = JSON.stringify(snapshot);
    const bytes = new TextEncoder().encode(serialized).length;
    return bytes <= MAX_SYNC_PAYLOAD_BYTES;
  } catch {
    return false;
  }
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
