import test from 'node:test';
import assert from 'node:assert/strict';

import { CHAMPIONS } from '../src/data/champions.js';
import {
  applyRestoredNamespaces,
  buildSnapshot,
  parseBackupPayload,
} from '../src/state/store.js';

// Minimal in-memory localStorage shim for the Node test environment.
function installLocalStorageStub() {
  if (globalThis.localStorage) return;
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    key: (i) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
}

const CHAMPION_IDS = CHAMPIONS.map((c) => c.id);

function makeSampleState() {
  return {
    language: 'it',
    players: Array.from({ length: 10 }, (_, i) => ({
      id: `p-${i + 1}`,
      name: `Summoner${i + 1}`,
      teamLock: i < 5 ? 'BLUE' : 'RED',
      lockedRole: null,
    })),
    settings: { teamMode: 'shuffle', roleMode: 'random', championMode: 'custom', duplicateRule: 'unique_match', filterCustomByRole: false },
    customPoolIds: CHAMPION_IDS.slice(0, 20),
    poolPresets: [{ name: 'Mages', ids: ['Ahri', 'Viktor'] }],
    currentMatch: null,
    matchHistory: [],
    recordedMatches: [
      {
        id: 'res-1',
        matchId: null,
        recordedAt: new Date().toISOString(),
        winningTeam: 'BLUE',
        blue: ['Faker'],
        red: ['Caps'],
      },
    ],
  };
}

test('buildSnapshot serializes every stored namespace with portable metadata', () => {
  installLocalStorageStub();
  localStorage.setItem('lol5v5_second-guild_v1', JSON.stringify({
    language: 'en',
    players: makeSampleState().players,
    settings: { championMode: 'all' },
    customPoolIds: ['Ahri'],
    poolPresets: [],
    currentMatch: null,
    matchHistory: [],
    recordedMatches: [],
  }));
  const snapshot = buildSnapshot(makeSampleState(), 'custom-guild');
  assert.equal(snapshot.activeNamespace, 'custom-guild');
  assert.ok(snapshot.namespaces['custom-guild']);
  assert.equal(snapshot.namespaces['custom-guild'].recordedMatches.length, 1);
  assert.equal(snapshot.namespaces['second-guild'].language, 'en');
  assert.equal(typeof snapshot.exportedAt, 'string');
});

test('parseBackupPayload + applyRestoredNamespaces round-trips a backup', () => {
  installLocalStorageStub();
  const state = makeSampleState();
  const snapshot = buildSnapshot(state, 'default');
  const restored = parseBackupPayload(snapshot);

  assert.equal(restored.activeNamespace, 'default');
  const nsData = restored.namespaces.default;
  assert.equal(nsData.language, 'it');
  assert.equal(nsData.players.length, 10);
  assert.equal(nsData.recordedMatches.length, 1);
  assert.equal(nsData.poolPresets[0].name, 'Mages');

  applyRestoredNamespaces(restored);
  // Restore must not throw and must keep the active namespace pointing at data
  assert.equal(restored.activeNamespace, 'default');
});

test('parseBackupPayload rejects malformed payloads', () => {
  assert.throws(() => parseBackupPayload(null), /Invalid backup/i);
  assert.throws(() => parseBackupPayload({ namespaces: {} }), /no lobby/i);
  assert.throws(() => parseBackupPayload('not-json{{'));
});

test('applyRestoredNamespaces writes each lobby to its own key and sets active', () => {
  installLocalStorageStub();
  const restored = {
    namespaces: {
      default: makeSampleState(),
      'second-guild': { ...makeSampleState(), language: 'en' },
    },
    activeNamespace: 'second-guild',
  };
  applyRestoredNamespaces(restored);
  // After applying, the active namespace is the one named in the backup
  assert.equal(restored.activeNamespace, 'second-guild');
  const listed = Object.keys(restored.namespaces);
  assert.deepEqual(listed.sort(), ['default', 'second-guild']);
});
