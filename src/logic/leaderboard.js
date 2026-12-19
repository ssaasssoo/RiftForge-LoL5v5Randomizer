export function normalizePlayerKey(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Convert (team, outcome) into the winning side ('BLUE' | 'RED').
 * Supports registering either a WIN or a LOSS for a given team.
 */
export function resolveWinningTeam(team, outcome = 'WIN') {
  const normalizedTeam = String(team || '').toUpperCase();
  const normalizedOutcome = String(outcome || '').toUpperCase();

  if (normalizedTeam !== 'BLUE' && normalizedTeam !== 'RED') {
    throw new Error('Team must be BLUE or RED.');
  }
  if (normalizedOutcome !== 'WIN' && normalizedOutcome !== 'LOSS') {
    throw new Error('Outcome must be WIN or LOSS.');
  }

  if (normalizedOutcome === 'WIN') return normalizedTeam;
  return normalizedTeam === 'BLUE' ? 'RED' : 'BLUE';
}

/**
 * Record a completed custom game result into the leaderboard log.
 * Appends a new entry each time so the same teams can play and record multiple games without rerolling.
 */
export function recordMatchOutcome(recordedMatches, { matchId, bluePlayers, redPlayers, team, outcome = 'WIN' }) {
  const winningTeam = resolveWinningTeam(team, outcome);

  const cleanBlue = (bluePlayers || []).map((n) => String(n || '').trim()).filter(Boolean);
  const cleanRed = (redPlayers || []).map((n) => String(n || '').trim()).filter(Boolean);

  if (cleanBlue.length === 0 || cleanRed.length === 0) {
    throw new Error('Both Blue Team and Red Team must have players to record a result.');
  }

  const entry = {
    id: `res-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    matchId: matchId || null,
    recordedAt: new Date().toISOString(),
    winningTeam,
    blue: cleanBlue,
    red: cleanRed,
  };

  const list = Array.isArray(recordedMatches) ? [...recordedMatches] : [];
  return { recordedMatches: [entry, ...list], entry };
}

/**
 * Remove a recorded match result by id so stats recalculate cleanly.
 */
export function deleteRecordedMatch(recordedMatches, resultId) {
  return (recordedMatches || []).filter((m) => m.id !== resultId);
}

/**
 * Aggregate case-insensitive player standings (wins, losses, games, winrate)
 * from all recorded match results.
 */
export function getLeaderboardRankings(recordedMatches, { sortBy = 'wins', search = '' } = {}) {
  const byKey = new Map();

  // Process oldest-to-newest so the canonical display name uses first seen casing
  // and lastPlayedAt ends up as the most recent timestamp.
  const chronological = [...(recordedMatches || [])].sort(
    (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
  );

  const ensurePlayer = (rawName, timestamp) => {
    const trimmed = String(rawName || '').trim().replace(/\s+/g, ' ');
    const key = normalizePlayerKey(trimmed);
    if (!key) return null;

    if (!byKey.has(key)) {
      byKey.set(key, {
        key,
        name: trimmed,
        wins: 0,
        losses: 0,
        games: 0,
        winrate: 0,
        lastPlayedAt: timestamp,
      });
    } else {
      const existing = byKey.get(key);
      existing.lastPlayedAt = timestamp;
    }
    return byKey.get(key);
  };

  for (const match of chronological) {
    const blueWon = match.winningTeam === 'BLUE';
    for (const pName of match.blue || []) {
      const p = ensurePlayer(pName, match.recordedAt);
      if (!p) continue;
      if (blueWon) p.wins += 1;
      else p.losses += 1;
      p.games += 1;
    }
    for (const pName of match.red || []) {
      const p = ensurePlayer(pName, match.recordedAt);
      if (!p) continue;
      if (!blueWon) p.wins += 1;
      else p.losses += 1;
      p.games += 1;
    }
  }

  const standings = Array.from(byKey.values()).map((p) => ({
    ...p,
    winrate: p.games > 0 ? Math.round((p.wins / p.games) * 1000) / 10 : 0,
  }));

  standings.sort((a, b) => {
    if (sortBy === 'winrate') {
      if (b.winrate !== a.winrate) return b.winrate - a.winrate;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.games - a.games || a.name.localeCompare(b.name);
    }
    if (sortBy === 'games') {
      if (b.games !== a.games) return b.games - a.games;
      if (b.wins !== a.wins) return b.wins - a.wins;
      return b.winrate - a.winrate || a.name.localeCompare(b.name);
    }
    // Default: rank by number of wins, then winrate
    if (b.wins !== a.wins) return b.wins - a.wins;
    if (b.winrate !== a.winrate) return b.winrate - a.winrate;
    if (b.games !== a.games) return b.games - a.games;
    return a.name.localeCompare(b.name);
  });

  const ranked = standings.map((entry, idx) => ({
    ...entry,
    rank: idx + 1,
  }));

  const q = normalizePlayerKey(search);
  if (!q) return ranked;
  return ranked.filter((entry) => entry.key.includes(q));
}
