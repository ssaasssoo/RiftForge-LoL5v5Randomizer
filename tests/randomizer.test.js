import test from 'node:test';
import assert from 'node:assert/strict';

import { CHAMPIONS, ROLE_IDS } from '../src/data/champions.js';
import {
  assignRolesToTeam,
  assignTeams,
  formatLobbyForDiscord,
  generateCustomMatch,
  parseBulkPlayers,
  rerollSingleChampion,
  rerollTeamChampions,
  rerollTeamRoles,
  validateSetup,
} from '../src/logic/randomizer.js';

function makePlayers(overrides = []) {
  return Array.from({ length: 10 }, (_, i) => ({
    id: `p-${i + 1}`,
    name: `Player${i + 1}`,
    teamLock: 'AUTO',
    lockedRole: null,
    ...(overrides[i] || {}),
  }));
}

function createSeededRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('champion dataset has unique IDs and full role coverage', () => {
  const ids = CHAMPIONS.map((c) => c.id);
  const uniqueIds = new Set(ids);
  assert.equal(uniqueIds.size, CHAMPIONS.length, 'Champion IDs must be unique');
  assert.ok(CHAMPIONS.length >= 170, `Expected at least 170 champions, got ${CHAMPIONS.length}`);

  for (const role of ROLE_IDS) {
    const roleChamps = CHAMPIONS.filter((c) => c.roles.includes(role));
    assert.ok(
      roleChamps.length >= 15,
      `Role ${role} should have plenty of tailored champions (found ${roleChamps.length})`
    );
  }
});

test('parseBulkPlayers cleans Discord lists and separators', () => {
  const raw = '1. Faker\n2) Caps\n- Chovy\n• Knight, ShowMaker; Ruler';
  const parsed = parseBulkPlayers(raw);
  assert.deepEqual(parsed, ['Faker', 'Caps', 'Chovy', 'Knight', 'ShowMaker', 'Ruler']);
});

test('validateSetup catches missing player names and overfilled team locks', () => {
  const missing = makePlayers([{ name: '' }, null, null, null, null, null, null, null, null, { name: '  ' }]);
  const res1 = validateSetup(missing);
  assert.equal(res1.valid, false);
  assert.match(res1.errors[0], /missing slots: 1, 10/i);

  const tooManyBlue = makePlayers(Array.from({ length: 6 }, () => ({ teamLock: 'BLUE' })));
  const res2 = validateSetup(tooManyBlue, { teamMode: 'shuffle' });
  assert.equal(res2.valid, false);
  assert.match(res2.errors[0], /Blue Team/i);
});

test('assignTeams forms two teams of 5 and honors BLUE/RED locks', () => {
  const players = makePlayers([
    { name: 'CaptainBlue', teamLock: 'BLUE' },
    { name: 'CaptainRed', teamLock: 'RED' },
  ]);
  const { blue, red } = assignTeams(players, {
    teamMode: 'shuffle',
    roleMode: 'random',
    rng: createSeededRng(7),
  });

  assert.equal(blue.length, 5);
  assert.equal(red.length, 5);
  assert.ok(blue.some((p) => p.name === 'CaptainBlue'));
  assert.ok(red.some((p) => p.name === 'CaptainRed'));

  const allNames = new Set([...blue, ...red].map((p) => p.name));
  assert.equal(allNames.size, 10);
});

test('assignTeams keep mode preserves slots 1-5 on Blue and 6-10 on Red', () => {
  const players = makePlayers();
  const { blue, red } = assignTeams(players, { teamMode: 'keep' });
  assert.deepEqual(
    blue.map((p) => p.name),
    ['Player1', 'Player2', 'Player3', 'Player4', 'Player5']
  );
  assert.deepEqual(
    red.map((p) => p.name),
    ['Player6', 'Player7', 'Player8', 'Player9', 'Player10']
  );
});

test('assignRolesToTeam assigns all 5 unique roles and honors lockedRole', () => {
  const team = makePlayers([{ lockedRole: 'JUNGLE' }, { lockedRole: 'SUPPORT' }]).slice(0, 5);
  const assigned = assignRolesToTeam(team, 'random', createSeededRng(11));

  assert.equal(assigned[0].role, 'JUNGLE');
  assert.equal(assigned[1].role, 'SUPPORT');
  const uniqueRoles = new Set(assigned.map((s) => s.role));
  assert.equal(uniqueRoles.size, 5);
});

test('generateCustomMatch in Tailored to Role mode picks champions valid for each role', () => {
  const match = generateCustomMatch(
    {
      players: makePlayers(),
      teamMode: 'shuffle',
      roleMode: 'none', // Tailored to Role automatically enforces 5v5 roles
      championMode: 'role',
      duplicateRule: 'unique_match',
    },
    CHAMPIONS,
    createSeededRng(99)
  );

  const allSlots = [...match.blue, ...match.red];
  assert.equal(allSlots.length, 10);

  const champIds = new Set();
  for (const slot of allSlots) {
    assert.ok(ROLE_IDS.includes(slot.role), 'Role should be assigned');
    assert.ok(slot.champion, 'Champion should be assigned');
    assert.ok(
      slot.champion.roles.includes(slot.role),
      `${slot.champion.name} should be tailored for ${slot.role}`
    );
    champIds.add(slot.champion.id);
  }
  assert.equal(champIds.size, 10, 'All 10 champions should be unique');
});

test('generateCustomMatch in Custom Pool mode picks exclusively from customPoolIds', () => {
  const poolIds = [
    'Aatrox',
    'Ahri',
    'Amumu',
    'Ashe',
    'Braum',
    'Darius',
    'Ezreal',
    'LeeSin',
    'Lux',
    'Thresh',
    'Zed',
    'Jinx',
  ];
  const poolSet = new Set(poolIds);

  const match = generateCustomMatch(
    {
      players: makePlayers(),
      teamMode: 'shuffle',
      roleMode: 'random',
      championMode: 'custom',
      duplicateRule: 'unique_match',
      customPoolIds: poolIds,
      filterCustomByRole: true,
    },
    CHAMPIONS,
    createSeededRng(123)
  );

  for (const slot of [...match.blue, ...match.red]) {
    assert.ok(poolSet.has(slot.champion.id), `${slot.champion.name} must belong to custom pool`);
    assert.ok(slot.champion.roles.includes(slot.role), `${slot.champion.name} must fit ${slot.role}`);
  }
});

test('generateCustomMatch throws helpful error when custom pool is too small for unique_match', () => {
  const tinyPool = ['Ahri', 'Lux', 'Jinx'];
  assert.throws(
    () =>
      generateCustomMatch(
        {
          players: makePlayers(),
          teamMode: 'shuffle',
          roleMode: 'random',
          championMode: 'custom',
          duplicateRule: 'unique_match',
          customPoolIds: tinyPool,
        },
        CHAMPIONS,
        createSeededRng(5)
      ),
    /Custom Pool doesn't have enough unique champions/i
  );

  // Allowing duplicates succeeds with the tiny pool
  const matchAllowDupes = generateCustomMatch(
    {
      players: makePlayers(),
      teamMode: 'shuffle',
      roleMode: 'random',
      championMode: 'custom',
      duplicateRule: 'allow_all',
      customPoolIds: tinyPool,
    },
    CHAMPIONS,
    createSeededRng(5)
  );
  assert.equal(matchAllowDupes.blue.length, 5);
  assert.equal(matchAllowDupes.red.length, 5);
});

test('rerollSingleChampion, rerollTeamChampions, and rerollTeamRoles preserve constraints', () => {
  const rng = createSeededRng(77);
  let match = generateCustomMatch(
    {
      players: makePlayers(),
      teamMode: 'keep',
      roleMode: 'random',
      championMode: 'role',
      duplicateRule: 'unique_match',
    },
    CHAMPIONS,
    rng
  );

  const oldBlue0 = match.blue[0].champion.id;
  match = rerollSingleChampion(match, 'blue', 0, CHAMPIONS, {}, rng);
  assert.notEqual(match.blue[0].champion.id, oldBlue0);
  assert.ok(match.blue[0].champion.roles.includes(match.blue[0].role));
  assert.equal(new Set([...match.blue, ...match.red].map((s) => s.champion.id)).size, 10);

  match = rerollTeamChampions(match, 'red', CHAMPIONS, {}, rng);
  assert.equal(new Set([...match.blue, ...match.red].map((s) => s.champion.id)).size, 10);

  match = rerollTeamRoles(match, 'blue', CHAMPIONS, {}, rng);
  assert.equal(new Set(match.blue.map((s) => s.role)).size, 5);
  for (const s of match.blue) {
    assert.ok(s.champion.roles.includes(s.role));
  }

  const discordText = formatLobbyForDiscord(match);
  assert.match(discordText, /BLUE TEAM/);
  assert.match(discordText, /RED TEAM/);
  assert.match(discordText, /Player1/);
});

test('validateSetup in ARAM mode supports 2–10 players with gaps and enforces mode-specific locks', () => {
  // Rejects fewer than 2 players
  const onePlayer = makePlayers([
    { name: 'Solo' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
  ]);
  const resTooFew = validateSetup(onePlayer, { gameMode: 'aram', teamMode: 'shuffle' });
  assert.equal(resTooFew.valid, false);
  assert.match(resTooFew.errors[0], /at least 2 player/i);

  // Accepts odd count with gaps and ignores duplicate role locks
  const fiveWithGaps = makePlayers([
    { name: 'A', lockedRole: 'MID' },
    { name: '' },
    { name: 'B', lockedRole: 'MID' },
    { name: 'C' },
    { name: '' },
    { name: 'D', lockedRole: 'MID' },
    { name: '' },
    { name: 'E' },
    { name: '' },
    { name: '' },
  ]);
  const resFive = validateSetup(fiveWithGaps, { gameMode: 'aram', teamMode: 'keep' });
  assert.equal(resFive.valid, true);

  // Enforces Math.ceil(N/2) team lock cap in shuffle mode (5 players => max 3 per side)
  const overLocked = makePlayers([
    { name: 'A', teamLock: 'BLUE' },
    { name: 'B', teamLock: 'BLUE' },
    { name: 'C', teamLock: 'BLUE' },
    { name: 'D', teamLock: 'BLUE' },
    { name: 'E' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
  ]);
  const resOverLocked = validateSetup(overLocked, { gameMode: 'aram', teamMode: 'shuffle' });
  assert.equal(resOverLocked.valid, false);
  assert.match(resOverLocked.errors[0], /3 max for 5 players/i);

  // Keep mode requires at least 1 player per side
  const onlyBlue = makePlayers([
    { name: 'A' },
    { name: 'B' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
    { name: '' },
  ]);
  const resOnlyBlue = validateSetup(onlyBlue, { gameMode: 'aram', teamMode: 'keep' });
  assert.equal(resOnlyBlue.valid, false);
  assert.match(resOnlyBlue.errors[0], /at least 1 player/i);
});

test('assignTeams in ARAM mode forms smaller even/odd teams and honors locks', () => {
  // 2 players => 1v1
  const two = makePlayers([
    { name: 'P1' },
    { name: 'P2' },
    ...Array.from({ length: 8 }, () => ({ name: '' })),
  ]);
  const m2 = assignTeams(two, { gameMode: 'aram', teamMode: 'shuffle', rng: createSeededRng(1) });
  assert.equal(m2.blue.length, 1);
  assert.equal(m2.red.length, 1);

  // 6 players => 3v3
  const six = makePlayers([
    ...Array.from({ length: 6 }, (_, i) => ({ name: `P${i + 1}` })),
    ...Array.from({ length: 4 }, () => ({ name: '' })),
  ]);
  const m6 = assignTeams(six, { gameMode: 'aram', teamMode: 'shuffle', rng: createSeededRng(2) });
  assert.equal(m6.blue.length, 3);
  assert.equal(m6.red.length, 3);

  // 5 players => 3v2 or 2v3 (difference of 1)
  const five = makePlayers([
    ...Array.from({ length: 5 }, (_, i) => ({ name: `P${i + 1}` })),
    ...Array.from({ length: 5 }, () => ({ name: '' })),
  ]);
  const m5 = assignTeams(five, { gameMode: 'aram', teamMode: 'shuffle', rng: createSeededRng(3) });
  assert.equal(m5.blue.length + m5.red.length, 5);
  assert.equal(Math.abs(m5.blue.length - m5.red.length), 1);

  // 7 players => 4v3 or 3v4
  const seven = makePlayers([
    ...Array.from({ length: 7 }, (_, i) => ({ name: `P${i + 1}` })),
    ...Array.from({ length: 3 }, () => ({ name: '' })),
  ]);
  const m7 = assignTeams(seven, { gameMode: 'aram', teamMode: 'shuffle', rng: createSeededRng(4) });
  assert.equal(m7.blue.length + m7.red.length, 7);
  assert.equal(Math.abs(m7.blue.length - m7.red.length), 1);

  // 5 players with 3 locked RED => 2v3
  const lockedRed = makePlayers([
    { name: 'R1', teamLock: 'RED' },
    { name: 'R2', teamLock: 'RED' },
    { name: 'R3', teamLock: 'RED' },
    { name: 'A1' },
    { name: 'A2' },
    ...Array.from({ length: 5 }, () => ({ name: '' })),
  ]);
  const mLocked = assignTeams(lockedRed, {
    gameMode: 'aram',
    teamMode: 'shuffle',
    rng: createSeededRng(5),
  });
  assert.equal(mLocked.blue.length, 2);
  assert.equal(mLocked.red.length, 3);
  assert.ok(mLocked.red.some((p) => p.name === 'R1'));
  assert.ok(mLocked.red.some((p) => p.name === 'R2'));
  assert.ok(mLocked.red.some((p) => p.name === 'R3'));

  // Keep mode with uneven filled slots (3 blue, 2 red)
  const keepOdd = makePlayers([
    { name: 'B1' },
    { name: 'B2' },
    { name: 'B3' },
    { name: '' },
    { name: '' },
    { name: 'R1' },
    { name: 'R2' },
    { name: '' },
    { name: '' },
    { name: '' },
  ]);
  const mKeep = assignTeams(keepOdd, { gameMode: 'aram', teamMode: 'keep' });
  assert.deepEqual(mKeep.blue.map((p) => p.name), ['B1', 'B2', 'B3']);
  assert.deepEqual(mKeep.red.map((p) => p.name), ['R1', 'R2']);
});

test('generateCustomMatch in ARAM mode disables roles, handles odd teams, rerolls, and formats Discord output', () => {
  const rng = createSeededRng(88);
  const sevenPlayers = makePlayers([
    ...Array.from({ length: 7 }, (_, i) => ({ name: `Aram${i + 1}`, lockedRole: 'TOP' })),
    ...Array.from({ length: 3 }, () => ({ name: '' })),
  ]);

  let match = generateCustomMatch(
    {
      players: sevenPlayers,
      gameMode: 'aram',
      teamMode: 'shuffle',
      roleMode: 'random',
      championMode: 'role', // Should fall back to 'all'
      duplicateRule: 'unique_match',
      filterCustomByRole: true,
    },
    CHAMPIONS,
    rng
  );

  assert.equal(match.settings.gameMode, 'aram');
  assert.equal(match.settings.roleMode, 'none');
  assert.equal(match.settings.championMode, 'all');
  assert.equal(match.settings.filterCustomByRole, false);

  const allSlots = [...match.blue, ...match.red];
  assert.equal(allSlots.length, 7);
  assert.equal(Math.abs(match.blue.length - match.red.length), 1);
  assert.ok(allSlots.every((s) => s && s.role === null && s.champion));
  assert.equal(new Set(allSlots.map((s) => s.champion.id)).size, 7);

  // Reroll role is a no-op in ARAM
  const beforeRoleReroll = match;
  assert.equal(rerollTeamRoles(match, 'blue', CHAMPIONS, {}, rng), beforeRoleReroll);

  // Reroll single and team champions preserve uniqueness and team size
  const oldChampId = match.blue[0].champion.id;
  match = rerollSingleChampion(match, 'blue', 0, CHAMPIONS, {}, rng);
  assert.notEqual(match.blue[0].champion.id, oldChampId);
  assert.equal(new Set([...match.blue, ...match.red].map((s) => s.champion.id)).size, 7);

  match = rerollTeamChampions(match, 'red', CHAMPIONS, {}, rng);
  assert.equal(new Set([...match.blue, ...match.red].map((s) => s.champion.id)).size, 7);

  const discordText = formatLobbyForDiscord(match);
  assert.match(discordText, new RegExp(`ARAM CUSTOM LOBBY \\(${match.blue.length}v${match.red.length}\\)`));

  // Custom pool error message uses actual ARAM player count instead of hardcoded 10
  assert.throws(
    () =>
      generateCustomMatch(
        {
          players: sevenPlayers,
          gameMode: 'aram',
          teamMode: 'shuffle',
          championMode: 'custom',
          duplicateRule: 'unique_match',
          customPoolIds: ['Ahri', 'Lux', 'Jinx'],
        },
        CHAMPIONS,
        rng
      ),
    /7 needed/i
  );
});

test('Summoner Rift mode still requires all 10 players', () => {
  const ninePlayers = makePlayers([
    ...Array.from({ length: 9 }, (_, i) => ({ name: `SR${i + 1}` })),
    { name: '' },
  ]);
  const res = validateSetup(ninePlayers, { gameMode: 'sr', teamMode: 'shuffle' });
  assert.equal(res.valid, false);
  assert.match(res.errors[0], /all 10 player names/i);
});
