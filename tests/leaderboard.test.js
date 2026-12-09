import test from 'node:test';
import assert from 'node:assert/strict';

import {
  deleteRecordedMatch,
  getLeaderboardRankings,
  normalizePlayerKey,
  recordMatchOutcome,
  resolveWinningTeam,
} from '../src/logic/leaderboard.js';

test('normalizePlayerKey is case-insensitive and trims extra whitespace', () => {
  assert.equal(normalizePlayerKey('Faker'), 'faker');
  assert.equal(normalizePlayerKey('  FAKER  '), 'faker');
  assert.equal(normalizePlayerKey('The   Shy'), 'the shy');
});

test('resolveWinningTeam handles both WIN and LOSS for Blue and Red', () => {
  assert.equal(resolveWinningTeam('BLUE', 'WIN'), 'BLUE');
  assert.equal(resolveWinningTeam('BLUE', 'LOSS'), 'RED');
  assert.equal(resolveWinningTeam('RED', 'WIN'), 'RED');
  assert.equal(resolveWinningTeam('RED', 'LOSS'), 'BLUE');
});

test('recordMatchOutcome merges case-insensitive player names and computes wins and winrate', () => {
  let log = [];

  // Match 1: Blue wins ("Faker" on Blue, "Caps" on Red)
  ({ recordedMatches: log } = recordMatchOutcome(log, {
    matchId: 'm1',
    bluePlayers: ['Faker', 'Oner', 'Zeus', 'Gumayusi', 'Keria'],
    redPlayers: ['Caps', 'Yike', 'BrokenBlade', 'HansSama', 'Mikyx'],
    team: 'BLUE',
    outcome: 'WIN',
  }));

  // Match 2: Red loses -> Blue wins, with lowercase "faker" and uppercase "CAPS"
  ({ recordedMatches: log } = recordMatchOutcome(log, {
    matchId: 'm2',
    bluePlayers: ['faker', 'Oner', 'Zeus', 'Gumayusi', 'Keria'],
    redPlayers: ['CAPS', 'Yike', 'BrokenBlade', 'HansSama', 'Mikyx'],
    team: 'RED',
    outcome: 'LOSS',
  }));

  // Match 3: "FAKER" on Red loses (so Faker is 2W-1L = 66.7%)
  ({ recordedMatches: log } = recordMatchOutcome(log, {
    matchId: 'm3',
    bluePlayers: ['Chovy', 'Canyon', 'Kiin', 'Peyz', 'Lehends'],
    redPlayers: ['FAKER', 'Oner', 'Zeus', 'Gumayusi', 'Keria'],
    team: 'BLUE',
    outcome: 'WIN',
  }));

  const rankings = getLeaderboardRankings(log, { sortBy: 'wins' });

  const faker = rankings.find((r) => r.key === 'faker');
  assert.ok(faker);
  assert.equal(faker.name, 'Faker');
  assert.equal(faker.wins, 2);
  assert.equal(faker.losses, 1);
  assert.equal(faker.games, 3);
  assert.equal(faker.winrate, 66.7);

  const caps = rankings.find((r) => r.key === 'caps');
  assert.ok(caps);
  assert.equal(caps.name, 'Caps');
  assert.equal(caps.wins, 0);
  assert.equal(caps.losses, 2);
  assert.equal(caps.winrate, 0);

  // Search preserves global rank
  const searchFaker = getLeaderboardRankings(log, { sortBy: 'wins', search: 'FAKER' });
  assert.equal(searchFaker.length, 1);
  assert.equal(searchFaker[0].rank, faker.rank);
});

test('recordMatchOutcome allows recording multiple wins for the same matchId and deleteRecordedMatch recalculates', () => {
  let log = [];
  const res1 = recordMatchOutcome(log, {
    matchId: 'm-repeat',
    bluePlayers: ['Alice'],
    redPlayers: ['Bob'],
    team: 'BLUE',
    outcome: 'WIN',
  });
  log = res1.recordedMatches;
  assert.equal(log.length, 1);

  // Same teams play another game without rerolling and Red wins
  const res2 = recordMatchOutcome(log, {
    matchId: 'm-repeat',
    bluePlayers: ['Alice'],
    redPlayers: ['Bob'],
    team: 'RED',
    outcome: 'WIN',
  });
  log = res2.recordedMatches;
  assert.equal(log.length, 2);

  let rankings = getLeaderboardRankings(log);
  const alice = rankings.find((r) => r.name === 'Alice');
  const bob = rankings.find((r) => r.name === 'Bob');
  assert.equal(alice.wins, 1);
  assert.equal(alice.losses, 1);
  assert.equal(alice.winrate, 50);
  assert.equal(bob.wins, 1);
  assert.equal(bob.losses, 1);

  // Delete one recorded match
  log = deleteRecordedMatch(log, res2.entry.id);
  rankings = getLeaderboardRankings(log);
  assert.equal(rankings.find((r) => r.name === 'Alice').wins, 1);
  assert.equal(rankings.find((r) => r.name === 'Bob').wins, 0);
});
