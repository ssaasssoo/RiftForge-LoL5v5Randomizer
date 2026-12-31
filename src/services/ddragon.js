import { CHAMPIONS, ROLE_IDS } from '../data/champions.js';

const VERSIONS_URL = 'https://ddragon.leagueoflegends.com/api/versions.json';
const CACHE_KEY = 'lol5v5_ddragon_cache_v1';
const CACHE_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
export const FALLBACK_DDRAGON_VERSION = '16.24.1';

const TAG_TO_FALLBACK_ROLES = {
  Fighter: ['TOP', 'JUNGLE'],
  Tank: ['TOP', 'SUPPORT', 'JUNGLE'],
  Mage: ['MID', 'SUPPORT'],
  Assassin: ['MID', 'JUNGLE'],
  Marksman: ['ADC'],
  Support: ['SUPPORT'],
};

function inferRolesFromTags(tags = []) {
  const roleSet = new Set();
  for (const tag of tags) {
    const inferred = TAG_TO_FALLBACK_ROLES[tag] || [];
    for (const r of inferred) roleSet.add(r);
  }
  return roleSet.size > 0 ? Array.from(roleSet) : [...ROLE_IDS];
}

export function getChampionIconUrl(champion, version) {
  if (!champion) return null;
  const resolvedVersion = version || FALLBACK_DDRAGON_VERSION;
  if (champion.imageFull) {
    return `https://ddragon.leagueoflegends.com/cdn/${resolvedVersion}/img/champion/${champion.imageFull}`;
  }
  return `https://ddragon.leagueoflegends.com/cdn/${resolvedVersion}/img/champion/${champion.id}.png`;
}

export function mergeWithDataDragon(builtInList, ddragonData, version) {
  const builtInById = new Map(builtInList.map((c) => [c.id.toLowerCase(), c]));
  const merged = new Map();

  for (const champ of builtInList) {
    merged.set(champ.id.toLowerCase(), { ...champ, version });
  }

  if (ddragonData && typeof ddragonData === 'object') {
    for (const [id, entry] of Object.entries(ddragonData)) {
      const key = id.toLowerCase();
      const existing = builtInById.get(key);
      if (existing) {
        merged.set(key, {
          ...existing,
          name: entry.name || existing.name,
          title: entry.title || existing.title,
          tags: Array.isArray(entry.tags) && entry.tags.length > 0 ? entry.tags : existing.tags,
          imageFull: entry.image?.full || `${existing.id}.png`,
          version,
        });
      } else {
        // Automatically include future Riot champions added after local dataset
        merged.set(key, {
          id: entry.id || id,
          name: entry.name || id,
          title: entry.title || '',
          tags: Array.isArray(entry.tags) ? entry.tags : [],
          roles: inferRolesFromTags(entry.tags),
          imageFull: entry.image?.full || `${id}.png`,
          version,
        });
      }
    }
  }

  return Array.from(merged.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadChampionCatalog() {
  try {
    const cachedRaw = localStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (
        cached &&
        cached.version &&
        cached.data &&
        Date.now() - cached.fetchedAt < CACHE_TTL_MS
      ) {
        return {
          version: cached.version,
          source: 'ddragon-cache',
          champions: mergeWithDataDragon(CHAMPIONS, cached.data, cached.version),
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }

  try {
    const versionsRes = await fetch(VERSIONS_URL, { signal: AbortSignal.timeout(4500) });
    if (!versionsRes.ok) throw new Error(`Versions HTTP ${versionsRes.status}`);
    const versions = await versionsRes.json();
    const latestVersion = Array.isArray(versions) && versions[0];
    if (!latestVersion) throw new Error('Empty versions list');

    const champUrl = `https://ddragon.leagueoflegends.com/cdn/${latestVersion}/data/en_US/champion.json`;
    const champRes = await fetch(champUrl, { signal: AbortSignal.timeout(6000) });
    if (!champRes.ok) throw new Error(`Champion JSON HTTP ${champRes.status}`);
    const champJson = await champRes.json();

    try {
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          version: latestVersion,
          fetchedAt: Date.now(),
          data: champJson.data,
        })
      );
    } catch {
      // Ignore quota errors
    }

    return {
      version: latestVersion,
      source: 'ddragon-live',
      champions: mergeWithDataDragon(CHAMPIONS, champJson.data, latestVersion),
    };
  } catch {
    return {
      version: null,
      source: 'offline-built-in',
      champions: CHAMPIONS.map((c) => ({ ...c })),
    };
  }
}
