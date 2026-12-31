import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isPayloadWithinLimit,
  isSnapshotEmpty,
  MAX_SYNC_PAYLOAD_BYTES,
  mergeSnapshots,
  sanitizeNamespace,
} from '../src/state/store.js';

function makeSlice(overrides = {}) {
  return {
    language: 'en',
    players: Array.from({ length: 10 }, (_, idx) => ({
      id: `p-${idx + 1}`,
      name: '',
      teamLock: 'AUTO',
      lockedRole: null,
    })),
    settings: { gameMode: 'sr', teamMode: 'shuffle', roleMode: 'random', championMode: 'all', duplicateRule: 'unique_match', filterCustomByRole: false },
    customPoolIds: ['Ahri', 'Jinx'],
    poolPresets: [],
    currentMatch: null,
    matchHistory: [],
    recordedMatches: [],
    ...overrides,
  };
}

function makeSnapshot(namespaces, activeNamespace = 'default') {
  return {
    version: 1,
    format: 'RiftForge Session Backup',
    exportedAt: '2026-12-31T12:00:00.000Z',
    activeNamespace,
    namespaces,
  };
}

test('sanitizeNamespace blocks prototype keys, unsafe characters, and oversized names', () => {
  assert.equal(sanitizeNamespace('__proto__'), 'default');
  assert.equal(sanitizeNamespace('constructor'), 'default');
  assert.equal(sanitizeNamespace('prototype'), 'default');
  assert.equal(sanitizeNamespace('active_namespace'), 'default');
  assert.equal(sanitizeNamespace('cloud_meta'), 'default');
  assert.equal(sanitizeNamespace('  My Lobby!@# '), 'mylobby');
  assert.equal(sanitizeNamespace(''), 'default');
  assert.equal(sanitizeNamespace(null), 'default');
  assert.equal(sanitizeNamespace('a'.repeat(100)).length, 64);
});

test('isSnapshotEmpty distinguishes blank sessions from populated ones', () => {
  assert.equal(isSnapshotEmpty(null), true);
  assert.equal(isSnapshotEmpty(makeSnapshot({})), true);
  assert.equal(isSnapshotEmpty(makeSnapshot({ default: makeSlice() })), true);

  const withPlayer = makeSlice();
  withPlayer.players[0].name = 'Faker';
  assert.equal(isSnapshotEmpty(makeSnapshot({ default: withPlayer })), false);

  const withPreset = makeSlice({ poolPresets: [{ name: 'Mains', ids: ['Ahri'] }] });
  assert.equal(isSnapshotEmpty(makeSnapshot({ default: withPreset })), false);

  const withMatch = makeSlice({
    recordedMatches: [{ id: 'm1', recordedAt: '2026-12-31T12:00:00.000Z', winningTeam: 'BLUE', blue: ['A'], red: ['B'] }],
  });
  assert.equal(isSnapshotEmpty(makeSnapshot({ default: withMatch })), false);
});

test('mergeSnapshots preserves non-empty side when the other side is blank', () => {
  const blank = makeSnapshot({ default: makeSlice() });
  const populatedSlice = makeSlice({
    language: 'it',
    recordedMatches: [{ id: 'm1', recordedAt: '2026-12-31T12:00:00.000Z', winningTeam: 'BLUE', blue: ['A'], red: ['B'] }],
  });
  populatedSlice.players[0].name = 'Caps';
  const populated = makeSnapshot({ custom: populatedSlice }, 'custom');

  const mergedA = mergeSnapshots(blank, populated, { preferCloud: true });
  assert.equal(mergedA.activeNamespace, 'custom');
  assert.equal(mergedA.namespaces.custom.players[0].name, 'Caps');
  assert.equal(mergedA.namespaces.custom.recordedMatches.length, 1);

  const mergedB = mergeSnapshots(populated, blank, { preferCloud: true });
  assert.equal(mergedB.activeNamespace, 'custom');
  assert.equal(mergedB.namespaces.custom.players[0].name, 'Caps');
});

test('mergeSnapshots losslessly unions matches, history, presets, and namespaces', () => {
  const localSlice = makeSlice({
    language: 'it',
    poolPresets: [
      { name: 'Mages', ids: ['Ahri', 'Viktor'] },
      { name: 'LocalOnly', ids: ['Zed'] },
    ],
    matchHistory: [
      { id: 'h1', createdAt: '2026-12-30T10:00:00.000Z', blue: [], red: [] },
      { id: 'h2', createdAt: '2026-12-31T10:00:00.000Z', blue: [], red: [] },
    ],
    recordedMatches: [
      { id: 'r1', recordedAt: '2026-12-30T10:00:00.000Z', winningTeam: 'BLUE', blue: ['A'], red: ['B'] },
    ],
  });
  localSlice.players[0].name = 'LocalPlayer';

  const cloudSlice = makeSlice({
    language: 'en',
    poolPresets: [
      { name: 'mages', ids: ['Ahri', 'Syndra'] },
      { name: 'CloudOnly', ids: ['Jinx'] },
    ],
    matchHistory: [
      { id: 'h2', createdAt: '2026-12-31T10:00:00.000Z', blue: [], red: [] },
      { id: 'h3', createdAt: '2026-12-31T11:00:00.000Z', blue: [], red: [] },
    ],
    recordedMatches: [
      { id: 'r2', recordedAt: '2026-12-31T11:00:00.000Z', winningTeam: 'RED', blue: ['A'], red: ['B'] },
    ],
  });
  cloudSlice.players[0].name = 'CloudPlayer';

  const localSnap = makeSnapshot({ default: localSlice, 'local-lobby': makeSlice() }, 'default');
  const cloudSnap = makeSnapshot({ default: cloudSlice, 'cloud-lobby': makeSlice() }, 'cloud-lobby');

  const merged = mergeSnapshots(localSnap, cloudSnap, { preferCloud: true });
  assert.equal(merged.activeNamespace, 'cloud-lobby');
  assert.ok(merged.namespaces['local-lobby']);
  assert.ok(merged.namespaces['cloud-lobby']);
  assert.equal(merged.namespaces.default.players[0].name, 'CloudPlayer');
  assert.equal(merged.namespaces.default.language, 'en');
  assert.deepEqual(
    merged.namespaces.default.recordedMatches.map((m) => m.id),
    ['r2', 'r1']
  );
  assert.deepEqual(
    merged.namespaces.default.matchHistory.map((h) => h.id),
    ['h3', 'h2', 'h1']
  );
  assert.equal(merged.namespaces.default.poolPresets.length, 3);
  const mages = merged.namespaces.default.poolPresets.find((p) => p.name.toLowerCase() === 'mages');
  assert.deepEqual(mages.ids, ['Ahri', 'Syndra']);
});

test('isPayloadWithinLimit enforces the 480 KB client sync cap', () => {
  const small = makeSnapshot({ default: makeSlice() });
  assert.equal(isPayloadWithinLimit(small), true);

  const oversized = makeSnapshot({
    default: makeSlice({
      notes: 'x'.repeat(MAX_SYNC_PAYLOAD_BYTES + 1024),
    }),
  });
  assert.equal(isPayloadWithinLimit(oversized), false);
});
