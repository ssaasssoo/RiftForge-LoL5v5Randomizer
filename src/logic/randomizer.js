import { ROLE_IDS, ROLES } from '../data/champions.js';

const ROLE_LABEL_MAP = Object.fromEntries(ROLES.map((r) => [r.id, r.label]));

/**
 * Fisher-Yates shuffle returning a new array without mutating input.
 */
export function shuffleArray(items, rng = Math.random) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Parse bulk pasted player names (supports newline, comma, semicolon, Discord bullet/numbered lists).
 */
export function parseBulkPlayers(rawText) {
  if (!rawText || typeof rawText !== 'string') return [];
  return rawText
    .split(/[\r\n,;]+/)
    .map((line) => line.replace(/^\s*(?:\d+[.)]\s*|[-*•]\s*)/, '').trim())
    .filter(Boolean);
}

/**
 * Validate the 10-player roster and team/role lock constraints.
 */
export function validateSetup(players, options = {}) {
  const errors = [];
  const warnings = [];

  if (!Array.isArray(players) || players.length !== 10) {
    errors.push('Exactly 10 player slots are required for a 5v5 custom game.');
    return { valid: false, errors, warnings };
  }

  const trimmedNames = players.map((p) => (p.name || '').trim());
  const emptyIndices = [];
  trimmedNames.forEach((name, idx) => {
    if (!name) emptyIndices.push(idx + 1);
  });

  if (emptyIndices.length > 0) {
    errors.push(
      `Enter all 10 player names before generating (missing slot${emptyIndices.length > 1 ? 's' : ''}: ${emptyIndices.join(', ')}).`
    );
  }

  const seenNames = new Map();
  const duplicateNames = new Set();
  trimmedNames.forEach((name) => {
    if (!name) return;
    const key = name.toLowerCase();
    if (seenNames.has(key)) {
      duplicateNames.add(name);
    } else {
      seenNames.set(key, true);
    }
  });
  if (duplicateNames.size > 0) {
    warnings.push(`Duplicate player names detected: ${Array.from(duplicateNames).join(', ')}.`);
  }

  if (options.teamMode === 'shuffle') {
    const blueLocks = players.filter((p) => p.teamLock === 'BLUE').length;
    const redLocks = players.filter((p) => p.teamLock === 'RED').length;
    if (blueLocks > 5) {
      errors.push(`Too many players locked to Blue Team (${blueLocks}/5 max).`);
    }
    if (redLocks > 5) {
      errors.push(`Too many players locked to Red Team (${redLocks}/5 max).`);
    }
  }

  if (options.roleMode && options.roleMode !== 'none' && options.teamMode === 'keep') {
    const checkTeamRoleLocks = (teamPlayers, teamLabel) => {
      const used = new Set();
      for (const p of teamPlayers) {
        if (p.lockedRole && ROLE_IDS.includes(p.lockedRole)) {
          if (used.has(p.lockedRole)) {
            errors.push(`${teamLabel} has multiple players locked to ${ROLE_LABEL_MAP[p.lockedRole]}.`);
          }
          used.add(p.lockedRole);
        }
      }
    };
    checkTeamRoleLocks(players.slice(0, 5), 'Blue Team');
    checkTeamRoleLocks(players.slice(5, 10), 'Red Team');
  }

  return { valid: errors.length === 0, errors, warnings };
}

/**
 * Form 2 teams of 5 players each from the 10 user-provided players.
 * Supports shuffling (respecting optional team locks and avoiding duplicate role locks on the same team)
 * or keeping the current 1-5 (Blue) / 6-10 (Red) split.
 */
export function assignTeams(players, { teamMode = 'shuffle', roleMode = 'random', rng = Math.random } = {}) {
  const normalized = players.map((p, idx) => ({
    id: p.id || `p-${idx + 1}`,
    name: (p.name || '').trim(),
    teamLock: p.teamLock || 'AUTO',
    lockedRole: p.lockedRole || null,
  }));

  if (teamMode === 'keep') {
    return {
      blue: normalized.slice(0, 5),
      red: normalized.slice(5, 10),
    };
  }

  const blueLocked = normalized.filter((p) => p.teamLock === 'BLUE');
  const redLocked = normalized.filter((p) => p.teamLock === 'RED');
  const autoPool = shuffleArray(
    normalized.filter((p) => p.teamLock !== 'BLUE' && p.teamLock !== 'RED'),
    rng
  );

  if (blueLocked.length > 5 || redLocked.length > 5) {
    throw new Error('Cannot lock more than 5 players to a single team.');
  }

  const blue = [...blueLocked];
  const red = [...redLocked];

  // If roles are active, try to avoid placing two players with the same lockedRole on the same team
  const needsRoleSeparation = roleMode !== 'none';
  for (const player of autoPool) {
    const blueHasRoom = blue.length < 5;
    const redHasRoom = red.length < 5;

    if (!blueHasRoom) {
      red.push(player);
      continue;
    }
    if (!redHasRoom) {
      blue.push(player);
      continue;
    }

    if (needsRoleSeparation && player.lockedRole) {
      const blueConflict = blue.some((p) => p.lockedRole === player.lockedRole);
      const redConflict = red.some((p) => p.lockedRole === player.lockedRole);
      if (blueConflict && !redConflict) {
        red.push(player);
        continue;
      }
      if (redConflict && !blueConflict) {
        blue.push(player);
        continue;
      }
    }

    // Balance team sizes randomly when both have room
    if (blue.length < red.length) {
      blue.push(player);
    } else if (red.length < blue.length) {
      red.push(player);
    } else if (rng() < 0.5) {
      blue.push(player);
    } else {
      red.push(player);
    }
  }

  return { blue, red };
}

/**
 * Assign 5v5 roles to a team of 5 players.
 * `roleMode`: 'random' | 'standard' | 'none'
 */
export function assignRolesToTeam(teamPlayers, roleMode = 'random', rng = Math.random) {
  if (roleMode === 'none') {
    return teamPlayers.map((player) => ({
      ...player,
      role: null,
      champion: null,
    }));
  }

  const assignedRoles = new Array(teamPlayers.length).fill(null);
  const usedRoles = new Set();

  // First honor unique locked roles
  teamPlayers.forEach((player, idx) => {
    if (player.lockedRole && ROLE_IDS.includes(player.lockedRole) && !usedRoles.has(player.lockedRole)) {
      assignedRoles[idx] = player.lockedRole;
      usedRoles.add(player.lockedRole);
    }
  });

  const remainingRoles = ROLE_IDS.filter((r) => !usedRoles.has(r));
  const orderedRemaining =
    roleMode === 'standard' ? remainingRoles : shuffleArray(remainingRoles, rng);

  let cursor = 0;
  return teamPlayers.map((player, idx) => {
    const role = assignedRoles[idx] || orderedRemaining[cursor++];
    return {
      ...player,
      role,
      champion: null,
    };
  });
}

/**
 * Compute eligible champions for a given slot based on champion randomizer settings.
 */
export function getEligibleChampions(allChampions, options = {}, role = null) {
  const {
    championMode = 'all',
    customPoolIds = [],
    filterCustomByRole = false,
  } = options;

  if (championMode === 'none') {
    return [];
  }

  if (championMode === 'all') {
    return allChampions;
  }

  if (championMode === 'role') {
    if (!role) return allChampions;
    return allChampions.filter((c) => Array.isArray(c.roles) && c.roles.includes(role));
  }

  if (championMode === 'custom') {
    const poolSet = customPoolIds instanceof Set ? customPoolIds : new Set(customPoolIds);
    const customList = allChampions.filter((c) => poolSet.has(c.id));
    if (filterCustomByRole && role) {
      return customList.filter((c) => Array.isArray(c.roles) && c.roles.includes(role));
    }
    return customList;
  }

  return allChampions;
}

/**
 * Assign champions to both teams respecting champion mode, custom pool, role tailoring,
 * and duplicate champion rules ('unique_match' | 'unique_team' | 'allow_all').
 */
export function assignChampionsToMatch(blueSlots, redSlots, allChampions, options = {}, rng = Math.random) {
  const {
    championMode = 'all',
    duplicateRule = 'unique_match',
    customPoolIds = [],
    filterCustomByRole = false,
  } = options;

  if (championMode === 'none') {
    return {
      blue: blueSlots.map((s) => ({ ...s, champion: null })),
      red: redSlots.map((s) => ({ ...s, champion: null })),
    };
  }

  if (championMode === 'custom') {
    const poolSize = customPoolIds instanceof Set ? customPoolIds.size : customPoolIds.length;
    if (poolSize === 0) {
      throw new Error('Your Custom Champion Pool is empty. Open "Customize Pool" and select champions first.');
    }
  }

  const nextBlue = blueSlots.map((s) => ({ ...s, champion: null }));
  const nextRed = redSlots.map((s) => ({ ...s, champion: null }));

  const assignGroup = (slots, forbiddenIds = new Set()) => {
    const usedIds = new Set(forbiddenIds);

    // Order slots by fewest eligible candidates first (MRV) so constrained roles get priority
    const indexed = slots.map((slot, index) => ({
      slot,
      index,
      candidates: getEligibleChampions(
        allChampions,
        { championMode, customPoolIds, filterCustomByRole },
        slot.role
      ),
    }));

    indexed.sort((a, b) => a.candidates.length - b.candidates.length);

    const results = new Array(slots.length);

    for (const item of indexed) {
      let available =
        duplicateRule === 'allow_all'
          ? item.candidates
          : item.candidates.filter((c) => !usedIds.has(c.id));

      if (available.length === 0) {
        const roleLabel = item.slot.role ? ROLE_LABEL_MAP[item.slot.role] : 'player';
        if (championMode === 'custom') {
          if (filterCustomByRole && item.slot.role) {
            throw new Error(
              `Not enough champions in your Custom Pool for ${roleLabel} without duplicates. Add more ${roleLabel} champions, turn off "Filter custom pool by role", or allow duplicates.`
            );
          }
          throw new Error(
            `Custom Pool doesn't have enough unique champions (${duplicateRule === 'unique_match' ? '10' : '5'} needed). Add more champions or allow duplicates.`
          );
        }
        throw new Error(
          `Not enough unique champions available for ${roleLabel}. Try allowing mirror matchups or expanding the pool.`
        );
      }

      const picked = available[Math.floor(rng() * available.length)];
      if (duplicateRule !== 'allow_all') {
        usedIds.add(picked.id);
      }
      results[item.index] = { ...item.slot, champion: picked };
    }

    return results;
  };

  if (duplicateRule === 'unique_match') {
    // Combine all 10 slots so MRV handles tight role pools across both teams simultaneously
    const combined = [
      ...nextBlue.map((slot, idx) => ({ team: 'blue', idx, slot })),
      ...nextRed.map((slot, idx) => ({ team: 'red', idx, slot })),
    ];

    const assignedCombined = assignGroup(
      combined.map((entry) => entry.slot),
      new Set()
    );

    const outBlue = new Array(5);
    const outRed = new Array(5);
    combined.forEach((entry, i) => {
      if (entry.team === 'blue') outBlue[entry.idx] = assignedCombined[i];
      else outRed[entry.idx] = assignedCombined[i];
    });

    return { blue: outBlue, red: outRed };
  }

  return {
    blue: assignGroup(nextBlue, new Set()),
    red: assignGroup(nextRed, new Set()),
  };
}

/**
 * Generate a complete 5v5 custom match setup.
 */
export function generateCustomMatch(config, allChampions, rng = Math.random) {
  const {
    players,
    teamMode = 'shuffle',
    roleMode = 'random',
    championMode = 'all',
    duplicateRule = 'unique_match',
    customPoolIds = [],
    filterCustomByRole = false,
  } = config;

  // If championMode is 'role' (Tailored to Role) and roleMode was 'none', automatically use 'random' roles
  const effectiveRoleMode =
    championMode === 'role' && roleMode === 'none' ? 'random' : roleMode;

  const validation = validateSetup(players, { teamMode, roleMode: effectiveRoleMode });
  if (!validation.valid) {
    throw new Error(validation.errors[0]);
  }

  const { blue, red } = assignTeams(players, {
    teamMode,
    roleMode: effectiveRoleMode,
    rng,
  });

  const blueWithRoles = assignRolesToTeam(blue, effectiveRoleMode, rng);
  const redWithRoles = assignRolesToTeam(red, effectiveRoleMode, rng);

  const matchWithChamps = assignChampionsToMatch(
    blueWithRoles,
    redWithRoles,
    allChampions,
    {
      championMode,
      duplicateRule,
      customPoolIds,
      filterCustomByRole,
    },
    rng
  );

  return {
    id: `match-${Date.now()}-${Math.floor(rng() * 10000)}`,
    createdAt: new Date().toISOString(),
    warnings: validation.warnings,
    settings: {
      teamMode,
      roleMode: effectiveRoleMode,
      championMode,
      duplicateRule,
      filterCustomByRole,
    },
    blue: matchWithChamps.blue,
    red: matchWithChamps.red,
  };
}

/**
 * Re-roll a single player's champion in an existing match without changing teams or roles.
 */
export function rerollSingleChampion(match, teamKey, slotIndex, allChampions, options = {}, rng = Math.random) {
  const {
    championMode = match.settings?.championMode || 'all',
    duplicateRule = match.settings?.duplicateRule || 'unique_match',
    customPoolIds = [],
    filterCustomByRole = match.settings?.filterCustomByRole || false,
  } = options;

  if (championMode === 'none') return match;

  const targetTeam = teamKey === 'blue' ? match.blue : match.red;
  const targetSlot = targetTeam[slotIndex];
  if (!targetSlot) return match;

  const candidates = getEligibleChampions(
    allChampions,
    { championMode, customPoolIds, filterCustomByRole },
    targetSlot.role
  );

  const usedIds = new Set();
  if (duplicateRule === 'unique_match') {
    for (const s of [...match.blue, ...match.red]) {
      if (s.champion) usedIds.add(s.champion.id);
    }
  } else if (duplicateRule === 'unique_team') {
    for (const s of targetTeam) {
      if (s.champion) usedIds.add(s.champion.id);
    }
  }

  // Exclude used champions and try to avoid picking the exact same champion again
  const currentId = targetSlot.champion?.id;
  let available =
    duplicateRule === 'allow_all'
      ? candidates.filter((c) => c.id !== currentId)
      : candidates.filter((c) => !usedIds.has(c.id));

  if (available.length === 0 && duplicateRule === 'allow_all' && candidates.length > 0) {
    available = candidates;
  }

  if (available.length === 0) {
    throw new Error('No other eligible champions are left to reroll for this slot.');
  }

  const picked = available[Math.floor(rng() * available.length)];
  const updatedTeam = targetTeam.map((s, idx) => (idx === slotIndex ? { ...s, champion: picked } : s));

  return {
    ...match,
    [teamKey]: updatedTeam,
  };
}

/**
 * Re-roll all 5 champions for one team while respecting match-level uniqueness against the opposing team.
 */
export function rerollTeamChampions(match, teamKey, allChampions, options = {}, rng = Math.random) {
  const {
    championMode = match.settings?.championMode || 'all',
    duplicateRule = match.settings?.duplicateRule || 'unique_match',
    customPoolIds = [],
    filterCustomByRole = match.settings?.filterCustomByRole || false,
  } = options;

  if (championMode === 'none') return match;

  const targetTeam = teamKey === 'blue' ? match.blue : match.red;
  const otherTeam = teamKey === 'blue' ? match.red : match.blue;

  const forbidden = new Set();
  if (duplicateRule === 'unique_match') {
    for (const s of otherTeam) {
      if (s.champion) forbidden.add(s.champion.id);
    }
  }

  const used = new Set(forbidden);
  const indexed = targetTeam.map((slot, idx) => ({
    slot,
    idx,
    candidates: getEligibleChampions(
      allChampions,
      { championMode, customPoolIds, filterCustomByRole },
      slot.role
    ),
  }));
  indexed.sort((a, b) => a.candidates.length - b.candidates.length);

  const updated = new Array(targetTeam.length);
  for (const item of indexed) {
    const available =
      duplicateRule === 'allow_all'
        ? item.candidates
        : item.candidates.filter((c) => !used.has(c.id));

    if (available.length === 0) {
      throw new Error('Not enough eligible champions remaining to reroll this team.');
    }
    const picked = available[Math.floor(rng() * available.length)];
    if (duplicateRule !== 'allow_all') used.add(picked.id);
    updated[item.idx] = { ...item.slot, champion: picked };
  }

  return {
    ...match,
    [teamKey]: updated,
  };
}

/**
 * Re-roll roles for one team (and re-roll that team's champions if role-tailored mode is active).
 */
export function rerollTeamRoles(match, teamKey, allChampions, options = {}, rng = Math.random) {
  const roleMode = match.settings?.roleMode === 'none' ? 'random' : match.settings?.roleMode || 'random';
  const targetTeam = teamKey === 'blue' ? match.blue : match.red;
  const existingChamps = targetTeam.map((s) => s.champion);

  const rerolledRoles = assignRolesToTeam(targetTeam, roleMode, rng);
  const champMode = options.championMode ?? match.settings?.championMode ?? 'all';
  const filterCustomByRole = options.filterCustomByRole ?? match.settings?.filterCustomByRole ?? false;

  const needsChampReassign =
    champMode === 'role' || (champMode === 'custom' && filterCustomByRole);

  if (!needsChampReassign) {
    return {
      ...match,
      [teamKey]: rerolledRoles.map((s, idx) => ({ ...s, champion: existingChamps[idx] })),
    };
  }

  const intermediate = {
    ...match,
    [teamKey]: rerolledRoles,
  };
  return rerollTeamChampions(intermediate, teamKey, allChampions, options, rng);
}

/**
 * Format the generated 5v5 lobby cleanly for Discord or chat copy-paste.
 */
export function formatLobbyForDiscord(match) {
  if (!match) return '';

  const formatSlot = (slot) => {
    const rolePart = slot.role ? `[${ROLE_LABEL_MAP[slot.role] || slot.role}] ` : '';
    const champPart = slot.champion ? ` — ${slot.champion.name}` : '';
    return `• ${rolePart}**${slot.name}**${champPart}`;
  };

  return [
    '⚔️ **LEAGUE OF LEGENDS 5v5 CUSTOM LOBBY** ⚔️',
    '',
    '🟦 **BLUE TEAM**',
    ...match.blue.map(formatSlot),
    '',
    '🟥 **RED TEAM**',
    ...match.red.map(formatSlot),
  ].join('\n');
}
