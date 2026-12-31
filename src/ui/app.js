import { CHAMPIONS, CHAMPION_TAGS, ROLES } from '../data/champions.js';
import { TRANSLATIONS, t } from '../i18n/translations.js';
import {
  deleteRecordedMatch,
  getLeaderboardRankings,
  recordMatchOutcome,
} from '../logic/leaderboard.js';
import {
  formatLobbyForDiscord,
  generateCustomMatch,
  parseBulkPlayers,
  rerollSingleChampion,
  rerollTeamChampions,
  rerollTeamRoles,
} from '../logic/randomizer.js';
import { getChampionIconUrl, loadChampionCatalog } from '../services/ddragon.js';
import {
  activeNamespace,
  applyRestoredNamespaces,
  clearAllLeaderboardData,
  clearNamespace,
  createDefaultPlayers,
  downloadBackup,
  fetchServerLeaderboard,
  listNamespaces,
  loadPersistedState,
  parseBackupPayload,
  savePersistedState,
  saveServerLeaderboard,
  setNamespace,
} from '../state/store.js';
import { createRoleIconElement, UI_ICONS } from './icons.js';

const ROLE_BY_ID = Object.fromEntries(ROLES.map((r) => [r.id, r]));
const PAGES = ['setup', 'lobby', 'pool', 'leaderboard', 'history', 'backup'];

const appState = {
  activePage: 'setup',
  catalog: [...CHAMPIONS],
  ddragonVersion: null,
  catalogSource: 'offline-built-in',
  ...loadPersistedState(CHAMPIONS.map((c) => c.id), activeNamespace()),
  poolFilters: {
    search: '',
    role: 'ALL',
    tag: 'ALL',
    selection: 'ALL',
  },
  leaderboardFilters: {
    search: '',
    sortBy: 'wins',
  },
};

const els = {
  brandHomeBtn: document.getElementById('brandHomeBtn'),
  catalogStatusBadge: document.getElementById('catalogStatusBadge'),

  // Setup page
  rosterTitle: document.getElementById('rosterTitle'),
  rosterSubtitle: document.getElementById('rosterSubtitle'),
  playerCountBadge: document.getElementById('playerCountBadge'),
  toggleBulkPasteBtn: document.getElementById('toggleBulkPasteBtn'),
  swapTeamsBtn: document.getElementById('swapTeamsBtn'),
  clearPlayersBtn: document.getElementById('clearPlayersBtn'),
  bulkPasteBox: document.getElementById('bulkPasteBox'),
  bulkPasteTextarea: document.getElementById('bulkPasteTextarea'),
  applyBulkPasteBtn: document.getElementById('applyBulkPasteBtn'),
  cancelBulkPasteBtn: document.getElementById('cancelBulkPasteBtn'),
  playerRowsContainer: document.getElementById('playerRowsContainer'),
  gameModeHint: document.getElementById('gameModeHint'),
  teamFormationLabel: document.getElementById('teamFormationLabel'),
  teamModeHint: document.getElementById('teamModeHint'),
  roleRandomizerGroup: document.getElementById('roleRandomizerGroup'),
  roleModeHint: document.getElementById('roleModeHint'),
  champModeRoleBtn: document.getElementById('champModeRoleBtn'),
  customPoolSummaryBox: document.getElementById('customPoolSummaryBox'),
  customPoolCountText: document.getElementById('customPoolCountText'),
  goToPoolPageBtn: document.getElementById('goToPoolPageBtn'),
  filterCustomByRoleLabel: document.getElementById('filterCustomByRoleLabel'),
  filterCustomByRoleCheckbox: document.getElementById('filterCustomByRoleCheckbox'),
  duplicateRuleGroup: document.getElementById('duplicateRuleGroup'),
  feedbackBanner: document.getElementById('feedbackBanner'),
  generateMatchBtn: document.getElementById('generateMatchBtn'),
  downloadBackupBtn: document.getElementById('downloadBackupBtn'),
  restoreBackupBtn: document.getElementById('restoreBackupBtn'),
  restoreBackupInput: document.getElementById('restoreBackupInput'),
  backupActiveLobby: document.getElementById('backupActiveLobby'),
  backupStats: document.getElementById('backupStats'),
  resetAllBtn: document.getElementById('resetAllBtn'),

  // Lobby page
  lobbyEmptyState: document.getElementById('lobbyEmptyState'),
  emptyGoToSetupBtn: document.getElementById('emptyGoToSetupBtn'),
  lobbyResultView: document.getElementById('lobbyResultView'),
  lobbyMetaBadges: document.getElementById('lobbyMetaBadges'),
  copyLobbyBtn: document.getElementById('copyLobbyBtn'),
  rerollAllBtn: document.getElementById('rerollAllBtn'),
  rerollBlueRolesBtn: document.getElementById('rerollBlueRolesBtn'),
  rerollBlueChampsBtn: document.getElementById('rerollBlueChampsBtn'),
  rerollRedRolesBtn: document.getElementById('rerollRedRolesBtn'),
  rerollRedChampsBtn: document.getElementById('rerollRedChampsBtn'),
  blueTeamList: document.getElementById('blueTeamList'),
  redTeamList: document.getElementById('redTeamList'),
  lobbyResultStatusText: document.getElementById('lobbyResultStatusText'),
  recordBlueWinBtn: document.getElementById('recordBlueWinBtn'),
  recordRedWinBtn: document.getElementById('recordRedWinBtn'),

  // Pool page
  poolPageSubtitle: document.getElementById('poolPageSubtitle'),
  useCustomPoolAndSetupBtn: document.getElementById('useCustomPoolAndSetupBtn'),
  poolSearchInput: document.getElementById('poolSearchInput'),
  poolSelectionFilter: document.getElementById('poolSelectionFilter'),
  poolRoleFilters: document.getElementById('poolRoleFilters'),
  poolTagFilters: document.getElementById('poolTagFilters'),
  poolSelectVisibleBtn: document.getElementById('poolSelectVisibleBtn'),
  poolDeselectVisibleBtn: document.getElementById('poolDeselectVisibleBtn'),
  poolSelectAllBtn: document.getElementById('poolSelectAllBtn'),
  poolClearAllBtn: document.getElementById('poolClearAllBtn'),
  poolInvertBtn: document.getElementById('poolInvertBtn'),
  poolPageWarning: document.getElementById('poolPageWarning'),
  presetNameInput: document.getElementById('presetNameInput'),
  savePresetBtn: document.getElementById('savePresetBtn'),
  presetList: document.getElementById('presetList'),
  exportPoolBtn: document.getElementById('exportPoolBtn'),
  toggleImportPoolBtn: document.getElementById('toggleImportPoolBtn'),
  importPoolBox: document.getElementById('importPoolBox'),
  importPoolTextarea: document.getElementById('importPoolTextarea'),
  applyImportPoolBtn: document.getElementById('applyImportPoolBtn'),
  cancelImportPoolBtn: document.getElementById('cancelImportPoolBtn'),
  poolChampionGrid: document.getElementById('poolChampionGrid'),

  // Leaderboard page
  toggleManualResultBtn: document.getElementById('toggleManualResultBtn'),
  resetLeaderboardBtn: document.getElementById('resetLeaderboardBtn'),
  manualResultBox: document.getElementById('manualResultBox'),
  manualBlueInput: document.getElementById('manualBlueInput'),
  manualRedInput: document.getElementById('manualRedInput'),
  manualOutcomeSelect: document.getElementById('manualOutcomeSelect'),
  submitManualResultBtn: document.getElementById('submitManualResultBtn'),
  cancelManualResultBtn: document.getElementById('cancelManualResultBtn'),
  leaderboardSummaryStrip: document.getElementById('leaderboardSummaryStrip'),
  leaderboardSearchInput: document.getElementById('leaderboardSearchInput'),
  leaderboardSortSelect: document.getElementById('leaderboardSortSelect'),
  leaderboardTableBody: document.getElementById('leaderboardTableBody'),
  recordedMatchesList: document.getElementById('recordedMatchesList'),

  // History page
  clearHistoryBtn: document.getElementById('clearHistoryBtn'),
  historyListContainer: document.getElementById('historyListContainer'),

  toast: document.getElementById('toast'),
};

let toastTimer = null;

function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.add('hidden');
  }, 2600);
}

function showFeedback(message, type = 'error') {
  if (!message) {
    els.feedbackBanner.className = 'feedback-banner hidden';
    els.feedbackBanner.textContent = '';
    return;
  }
  els.feedbackBanner.className = `feedback-banner ${type}`;
  els.feedbackBanner.textContent = message;
}

function tr(key, params = {}) {
  return t(appState.language, key, params);
}

function getRoleLabel(roleId) {
  return TRANSLATIONS[appState.language]?.roleLabels?.[roleId] || ROLE_BY_ID[roleId]?.label || roleId;
}

function getRoleShort(roleId) {
  return TRANSLATIONS[appState.language]?.roleShorts?.[roleId] || ROLE_BY_ID[roleId]?.short || roleId;
}

function getTagLabel(tag) {
  return TRANSLATIONS[appState.language]?.tagLabels?.[tag] || tag;
}

function applyStaticTranslations() {
  document.documentElement.lang = appState.language;
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === appState.language);
  });

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = tr(el.dataset.i18n);
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = tr(el.dataset.i18nPlaceholder);
  });

  document.querySelectorAll('[data-i18n-title]').forEach((el) => {
    el.title = tr(el.dataset.i18nTitle);
  });
}

function setLanguage(lang) {
  appState.language = lang === 'it' ? 'it' : 'en';
  persist();
  applyStaticTranslations();
  renderCatalogStatus();
  renderPlayerRows();
  renderSettingsUI();
  renderMatchLobby();
  renderPoolFilterChips();
  renderPoolChampionGrid();
  renderLeaderboardPage();
  renderHistoryPage();
  renderBackupPage();
}
// Re-reads all state for that namespace and re-renders every page view.
function reloadFromNamespace(namespace, allNamespaces) {
  const catalogIds = appState.catalog.map((c) => c.id);
  Object.assign(appState, loadPersistedState(catalogIds, namespace));
  // Merge any other lobbies the backup introduced into the namespace list so
  // future switches can reach them without re-importing the file.
  appState.allNamespaces = allNamespaces && allNamespaces.length
    ? allNamespaces
    : listNamespaces();
  persist();
  applyStaticTranslations();
  renderCatalogStatus();
  renderPlayerRows();
  renderSettingsUI();
  renderMatchLobby();
  renderPoolFilterChips();
  renderPoolPresets();
  renderPoolChampionGrid();
  renderLeaderboardPage();
  renderHistoryPage();
  renderBackupPage();
}

function persist(syncLeaderboard = false) {
  savePersistedState(appState);
  if (syncLeaderboard) {
    saveServerLeaderboard(appState.recordedMatches);
  }
}

function navigateTo(pageName) {
  const target = PAGES.includes(pageName) ? pageName : 'setup';
  const changedPage = target !== appState.activePage;
  appState.activePage = target;
  if (window.location.hash !== `#/${target}`) {
    window.location.hash = `#/${target}`;
  }

  let activeTab = null;
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    const isActive = tab.dataset.page === target;
    tab.classList.toggle('active', isActive);
    if (isActive) activeTab = tab;
  });

  if (activeTab && typeof activeTab.scrollIntoView === 'function') {
    activeTab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }

  PAGES.forEach((p) => {
    const el = document.getElementById(`page-${p}`);
    if (el) el.classList.toggle('hidden', p !== target);
  });

  if (changedPage && typeof window.scrollTo === 'function') {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  if (target === 'pool') {
    renderPoolFilterChips();
    renderPoolPresets();
    renderPoolChampionGrid();
  } else if (target === 'leaderboard') {
    renderLeaderboardPage();
  } else if (target === 'history') {
    renderHistoryPage();
  } else if (target === 'lobby') {
    renderMatchLobby();
  } else if (target === 'backup') {
    renderBackupPage();
  }
}

// Dedicated Backup & Restore page: shows a live summary of the active lobby.
// Restore everything: keep the champion catalog untouched but wipe
// players, settings, custom pool, presets, match history, and recorded
// matches. Leaves the user on a clean blank state.
function handleResetAll() {
  // Wipe leaderboard data (recordedMatches + matchHistory) from EVERY stored
  // namespace so no lobby retains stale win/loss records.
  clearAllLeaderboardData();
  saveServerLeaderboard([]);

  const defaults = {
    players: createDefaultPlayers(),
    settings: {
      gameMode: 'sr',
      teamMode: 'shuffle',
      roleMode: 'random',
      championMode: 'all',
      duplicateRule: 'unique_match',
      filterCustomByRole: false,
    },
    customPoolIds: appState.catalog.map((c) => c.id),
    poolPresets: [],
    currentMatch: null,
    matchHistory: [],
    recordedMatches: [],
  };
  Object.assign(appState, defaults);
  persist(true);
  showToast(tr('toastResetAll'));
  // Brief pause so the toast is visible, then hard-refresh to a clean state.
  setTimeout(() => {
    window.location.reload();
  }, 800);
}

function renderBackupPage() {
  const ns = activeNamespace();
  const count = appState.recordedMatches.length;
  const historyCount = appState.matchHistory.length;
  const poolCount = appState.customPoolIds.length;

  const activeBadge = document.getElementById('backupActiveLobby');
  if (activeBadge) {
    activeBadge.textContent = tr('backupActiveLobby', { ns });
  }
  const summary = document.getElementById('backupStats');
  if (summary) {
    summary.replaceChildren(
      ...[
        { label: tr('statRecordedMatches'), value: `${count}` },
        { label: tr('statHistory'), value: `${historyCount}` },
        { label: tr('statPool'), value: `${poolCount}` },
      ].map((s) => {
        const box = document.createElement('div');
        box.className = 'summary-stat';
        const lbl = document.createElement('span');
        lbl.textContent = s.label;
        const val = document.createElement('strong');
        val.textContent = s.value;
        box.appendChild(lbl);
        box.appendChild(val);
        return box;
      })
    );
  }
}

function updateNavBadges() {
  // Nav badges were removed from the UI; kept as a no-op for backward compat.
  // The champion-pool count is shown on the pool page subtitle instead, and
  // leaderboard / history counts are rendered inside their respective pages.
}

function getChampionInitials(name) {
  const parts = String(name || '')
    .replace(/[^a-zA-Z0-9\s'-]/g, '')
    .split(/[\s'-]+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return '??';
}

function createChampionAvatar(champion, className = 'champ-avatar') {
  const wrap = document.createElement('div');
  wrap.className = className;

  const primaryTag = String(champion.tags?.[0] || '').toLowerCase();

  const applyFallback = () => {
    const initials = document.createElement('span');
    initials.className = 'champ-initials';
    initials.textContent = getChampionInitials(champion.name);
    wrap.classList.add('is-fallback');
    if (primaryTag) {
      wrap.dataset.tag = primaryTag;
    }
    wrap.replaceChildren(initials);
  };

  const iconUrl = getChampionIconUrl(champion, appState.ddragonVersion);
  if (iconUrl) {
    const img = document.createElement('img');
    img.src = iconUrl;
    img.alt = champion.name;
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', applyFallback, { once: true });
    wrap.appendChild(img);
  } else {
    applyFallback();
  }

  return wrap;
}

/* ---------------- PAGE 1: SETUP ---------------- */

function updatePlayerCountBadge() {
  const filled = appState.players.filter((p) => p.name.trim().length > 0).length;
  const isAram = appState.settings.gameMode === 'aram';
  els.playerCountBadge.textContent = `${filled} / 10`;
  els.playerCountBadge.classList.toggle('complete', isAram ? filled >= 2 : filled === 10);
}

function cycleTeamLock(current) {
  if (current === 'AUTO') return 'BLUE';
  if (current === 'BLUE') return 'RED';
  return 'AUTO';
}

function renderPlayerRows() {
  const container = els.playerRowsContainer;
  container.replaceChildren();

  const isKeepMode = appState.settings.teamMode === 'keep';
  const isAram = appState.settings.gameMode === 'aram';
  const rolesActive =
    !isAram && (appState.settings.roleMode !== 'none' || appState.settings.championMode === 'role');

  appState.players.forEach((player, idx) => {
    if (isKeepMode && idx === 0) {
      const label = document.createElement('div');
      label.className = 'player-group-label blue';
      label.textContent = tr('blueSlotsHeader');
      container.appendChild(label);
    } else if (isKeepMode && idx === 5) {
      const label = document.createElement('div');
      label.className = 'player-group-label red';
      label.textContent = tr('redSlotsHeader');
      container.appendChild(label);
    }

    const showTeamLock = !isKeepMode;
    const showRoleLock = rolesActive;

    const row = document.createElement('div');
    row.className = 'player-row';
    row.classList.toggle('has-team-lock', showTeamLock);
    row.classList.toggle('has-role-lock', showRoleLock);

    const num = document.createElement('span');
    num.className = 'slot-index';
    num.textContent = String(idx + 1).padStart(2, '0');

    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 28;
    input.value = player.name;
    input.placeholder = tr('summonerPlaceholder', { n: idx + 1 });
    input.setAttribute('aria-label', tr('summonerPlaceholder', { n: idx + 1 }));
    input.addEventListener('input', (e) => {
      appState.players[idx].name = e.target.value;
      updatePlayerCountBadge();
      showFeedback('');
      persist();
    });
    input.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        handleGenerateMatch();
      }
    });

    row.appendChild(num);
    row.appendChild(input);

    if (!isKeepMode) {
      const lockBtn = document.createElement('button');
      lockBtn.type = 'button';
      lockBtn.className = `team-lock-btn lock-${player.teamLock}`;
      lockBtn.textContent =
        player.teamLock === 'AUTO'
          ? tr('teamLockAny')
          : player.teamLock === 'BLUE'
          ? tr('teamLockBlue')
          : tr('teamLockRed');
      lockBtn.title = tr('teamLockTitle');
      lockBtn.addEventListener('click', () => {
        appState.players[idx].teamLock = cycleTeamLock(appState.players[idx].teamLock);
        persist();
        renderPlayerRows();
      });
      row.appendChild(lockBtn);
    }

    if (rolesActive) {
      const roleSelect = document.createElement('select');
      roleSelect.className = 'role-lock-select';
      roleSelect.setAttribute('aria-label', `Player ${idx + 1} role lock`);
      roleSelect.title = tr('roleLockTitle');

      const anyOpt = document.createElement('option');
      anyOpt.value = '';
      anyOpt.textContent = tr('roleLockAny');
      roleSelect.appendChild(anyOpt);

      for (const r of ROLES) {
        const opt = document.createElement('option');
        opt.value = r.id;
        opt.textContent = getRoleShort(r.id);
        roleSelect.appendChild(opt);
      }

      roleSelect.value = player.lockedRole || '';
      roleSelect.addEventListener('change', (e) => {
        appState.players[idx].lockedRole = e.target.value || null;
        persist();
      });
      row.appendChild(roleSelect);
    }

    container.appendChild(row);
  });

  updatePlayerCountBadge();
}

function renderSettingsUI() {
  const { gameMode, teamMode, roleMode, championMode, filterCustomByRole } = appState.settings;
  const isAram = gameMode === 'aram';

  document.querySelectorAll('[data-setting]').forEach((btn) => {
    const key = btn.dataset.setting;
    const val = btn.dataset.value;
    btn.classList.toggle('active', appState.settings[key] === val);
  });

  if (els.gameModeHint) {
    els.gameModeHint.textContent = isAram ? tr('hintGameModeARAM') : tr('hintGameModeSR');
  }
  if (els.rosterTitle) {
    els.rosterTitle.textContent = isAram ? tr('rosterTitleAram') : tr('rosterTitle');
  }
  if (els.rosterSubtitle) {
    els.rosterSubtitle.textContent = isAram ? tr('rosterSubtitleAram') : tr('rosterSubtitle');
  }
  if (els.teamFormationLabel) {
    els.teamFormationLabel.textContent = isAram
      ? tr('labelTeamFormationAram')
      : tr('labelTeamFormation');
  }
  if (els.generateMatchBtn) {
    els.generateMatchBtn.textContent = isAram
      ? tr('btnGenerateMatchAram')
      : tr('btnGenerateMatch');
  }

  els.teamModeHint.textContent = isAram
    ? teamMode === 'shuffle'
      ? tr('hintTeamShuffleAram')
      : tr('hintTeamKeepAram')
    : teamMode === 'shuffle'
    ? tr('hintTeamShuffle')
    : tr('hintTeamKeep');

  if (els.roleRandomizerGroup) {
    els.roleRandomizerGroup.classList.toggle('disabled', isAram);
    els.roleRandomizerGroup.setAttribute('aria-disabled', String(isAram));
  }
  document.querySelectorAll('[data-setting="roleMode"]').forEach((btn) => {
    btn.disabled = isAram;
  });

  if (els.champModeRoleBtn) {
    els.champModeRoleBtn.disabled = isAram;
  }

  if (isAram) {
    els.roleModeHint.textContent = tr('hintRoleDisabledAram');
  } else if (championMode === 'role' && roleMode === 'none') {
    els.roleModeHint.textContent = tr('hintRoleAuto');
  } else if (roleMode === 'random') {
    els.roleModeHint.textContent = tr('hintRoleRandom');
  } else if (roleMode === 'standard') {
    els.roleModeHint.textContent = tr('hintRoleStandard');
  } else {
    els.roleModeHint.textContent = tr('hintRoleOff');
  }

  els.customPoolSummaryBox.classList.toggle('highlighted', championMode === 'custom');
  els.customPoolCountText.textContent = tr('customPoolCount', {
    selected: appState.customPoolIds.length,
    total: appState.catalog.length,
  });

  const showCustomRoleCheckbox = !isAram && championMode === 'custom' && roleMode !== 'none';
  els.filterCustomByRoleLabel.classList.toggle('hidden', !showCustomRoleCheckbox);
  els.filterCustomByRoleCheckbox.checked = Boolean(filterCustomByRole);

  els.duplicateRuleGroup.classList.toggle('hidden', championMode === 'none');
  updatePlayerCountBadge();
  updateNavBadges();
}

function renderCatalogStatus() {
  if (appState.ddragonVersion) {
    els.catalogStatusBadge.textContent = tr('catalogLive', {
      version: appState.ddragonVersion,
      count: appState.catalog.length,
    });
  } else {
    els.catalogStatusBadge.textContent = tr('catalogOffline', {
      count: appState.catalog.length,
    });
  }
}

/* ---------------- PAGE 2: MATCH LOBBY ---------------- */

function buildTeamSlotCard(slot, teamKey, slotIndex, matchSettings) {
  const card = document.createElement('div');
  card.className = 'match-slot-card';

  const left = document.createElement('div');
  left.className = 'slot-player-info';

  const roleBadge = document.createElement('div');
  if (slot.role && ROLE_BY_ID[slot.role]) {
    roleBadge.className = 'role-badge';
    roleBadge.title = getRoleLabel(slot.role);
    roleBadge.appendChild(createRoleIconElement(slot.role, getRoleLabel(slot.role)));
  } else {
    roleBadge.className = 'role-badge no-role';
    roleBadge.textContent = `${slotIndex + 1}`;
  }

  const playerMeta = document.createElement('div');
  playerMeta.className = 'player-meta';

  if (slot.role) {
    const roleLabel = document.createElement('div');
    roleLabel.className = 'player-role-label';
    roleLabel.textContent = getRoleLabel(slot.role);
    playerMeta.appendChild(roleLabel);
  }

  const playerName = document.createElement('div');
  playerName.className = 'player-name';
  playerName.textContent = slot.name;
  playerMeta.appendChild(playerName);

  left.appendChild(roleBadge);
  left.appendChild(playerMeta);
  card.appendChild(left);

  if (slot.champion) {
    const right = document.createElement('div');
    right.className = 'slot-champion-block';

    const champText = document.createElement('div');
    champText.className = 'champ-text';

    const champName = document.createElement('div');
    champName.className = 'champ-name';
    champName.textContent = slot.champion.name;

    const champSub = document.createElement('div');
    champSub.className = 'champ-sub';
    champSub.textContent =
      slot.champion.tags && slot.champion.tags.length > 0
        ? slot.champion.tags.map(getTagLabel).join(' · ')
        : slot.champion.title;

    champText.appendChild(champName);
    champText.appendChild(champSub);

    const avatar = createChampionAvatar(slot.champion, 'champ-avatar');

    const rerollBtn = document.createElement('button');
    rerollBtn.type = 'button';
    rerollBtn.className = 'reroll-icon-btn';
    rerollBtn.innerHTML = UI_ICONS.reroll;
    rerollBtn.title = tr('rerollPlayerTitle', { name: slot.name });
    rerollBtn.setAttribute('aria-label', tr('rerollPlayerTitle', { name: slot.name }));
    rerollBtn.addEventListener('click', () => {
      try {
        const matchIsAram = appState.currentMatch.settings?.gameMode === 'aram';
        const matchChampMode =
          matchIsAram && appState.currentMatch.settings?.championMode === 'role'
            ? 'all'
            : appState.currentMatch.settings?.championMode || appState.settings.championMode;
        appState.currentMatch = rerollSingleChampion(
          appState.currentMatch,
          teamKey,
          slotIndex,
          appState.catalog,
          {
            championMode: matchChampMode,
            duplicateRule: appState.settings.duplicateRule,
            customPoolIds: appState.customPoolIds,
            filterCustomByRole: matchIsAram ? false : appState.settings.filterCustomByRole,
          }
        );
        persist();
        renderMatchLobby();
      } catch (err) {
        showToast(err.message);
      }
    });

    right.appendChild(champText);
    right.appendChild(avatar);
    if (matchSettings.championMode !== 'none') {
      right.appendChild(rerollBtn);
    }
    card.appendChild(right);
  }

  return card;
}

function renderMatchLobby() {
  const match = appState.currentMatch;
  if (!match) {
    els.lobbyEmptyState.classList.remove('hidden');
    els.lobbyResultView.classList.add('hidden');
    return;
  }

  els.lobbyEmptyState.classList.add('hidden');
  els.lobbyResultView.classList.remove('hidden');

  els.lobbyMetaBadges.replaceChildren();
  const modeNames = {
    all: tr('badgeAllChamps'),
    role: tr('badgeRoleChamps'),
    custom: tr('badgeCustomChamps', { count: appState.customPoolIds.length }),
    none: tr('badgeNoChamps'),
  };
  const roleNames = {
    random: tr('badgeRandomRoles'),
    standard: tr('badgeFixedRoles'),
    none: tr('badgeNoRoles'),
  };
  const teamNames = {
    shuffle: tr('badgeShuffledTeams'),
    keep: tr('badgeManualTeams'),
  };

  const gameModeBadge =
    match.settings?.gameMode === 'aram'
      ? tr('badgeGameModeARAM', { blue: match.blue.length, red: match.red.length })
      : tr('badgeGameModeSR');

  [
    gameModeBadge,
    teamNames[match.settings.teamMode],
    roleNames[match.settings.roleMode],
    modeNames[match.settings.championMode],
  ]
    .filter(Boolean)
    .forEach((label, idx) => {
      const badge = document.createElement('span');
      badge.className = idx === 0 ? 'meta-badge meta-badge-primary' : 'meta-badge';
      badge.textContent = label;
      els.lobbyMetaBadges.appendChild(badge);
    });

  const rolesEnabled = match.settings.roleMode !== 'none';
  const champsEnabled = match.settings.championMode !== 'none';

  els.rerollBlueRolesBtn.classList.toggle('hidden', !rolesEnabled);
  els.rerollRedRolesBtn.classList.toggle('hidden', !rolesEnabled);
  els.rerollBlueChampsBtn.classList.toggle('hidden', !champsEnabled);
  els.rerollRedChampsBtn.classList.toggle('hidden', !champsEnabled);

  els.blueTeamList.replaceChildren(
    ...match.blue.map((slot, idx) => buildTeamSlotCard(slot, 'blue', idx, match.settings))
  );
  els.redTeamList.replaceChildren(
    ...match.red.map((slot, idx) => buildTeamSlotCard(slot, 'red', idx, match.settings))
  );

  const lobbyResults = appState.recordedMatches.filter((m) => m.matchId === match.id);
  if (lobbyResults.length > 0) {
    // lobbyResults is newest-first (recordMatchOutcome prepends), so [0] is the latest game.
    const latest = lobbyResults[0];
    const plural =
      appState.language === 'it'
        ? lobbyResults.length > 1
          ? 'e'
          : 'a'
        : lobbyResults.length > 1
        ? 's'
        : '';
    const blueWins = lobbyResults.filter((m) => m.winningTeam === 'BLUE').length;
    const redWins = lobbyResults.length - blueWins;
    els.lobbyResultStatusText.textContent = tr('adminResultRecorded', {
      count: lobbyResults.length,
      plural,
      winner: latest.winningTeam === 'BLUE' ? tr('btnBlueWon') : tr('btnRedWon'),
      blueWins,
      redWins,
    });
  } else {
    els.lobbyResultStatusText.textContent = tr('adminResultDefault');
  }
}

function handleRecordActiveMatch(team) {
  const match = appState.currentMatch;
  if (!match) return;
  try {
    const { recordedMatches, entry } = recordMatchOutcome(appState.recordedMatches, {
      matchId: match.id,
      bluePlayers: match.blue.map((s) => s.name),
      redPlayers: match.red.map((s) => s.name),
      team,
      outcome: 'WIN',
    });
    appState.recordedMatches = recordedMatches;
    persist(true);
    updateNavBadges();
    renderMatchLobby();
    showToast(
      tr('toastRecordedWin', {
        winner: entry.winningTeam === 'BLUE' ? tr('btnBlueWon') : tr('btnRedWon'),
      })
    );
  } catch (err) {
    showToast(err.message);
  }
}

function handleGenerateMatch() {
  showFeedback('');
  try {
    const match = generateCustomMatch(
      {
        players: appState.players,
        gameMode: appState.settings.gameMode,
        teamMode: appState.settings.teamMode,
        roleMode: appState.settings.roleMode,
        championMode: appState.settings.championMode,
        duplicateRule: appState.settings.duplicateRule,
        customPoolIds: appState.customPoolIds,
        filterCustomByRole: appState.settings.filterCustomByRole,
      },
      appState.catalog
    );

    appState.currentMatch = match;
    appState.matchHistory = [match, ...appState.matchHistory].slice(0, 15);
    if (match.warnings && match.warnings.length > 0) {
      showFeedback(match.warnings[0], 'warning');
    }
    persist();
    renderSettingsUI();
    renderMatchLobby();
    navigateTo('lobby');
  } catch (err) {
    showFeedback(err.message, 'error');
  }
}

/* ---------------- PAGE 3: CUSTOM POOL PAGE ---------------- */

function getFilteredPoolChampions() {
  const { search, role, tag, selection } = appState.poolFilters;
  const query = search.trim().toLowerCase();
  const selectedSet = new Set(appState.customPoolIds);

  return appState.catalog.filter((champ) => {
    if (query) {
      const matchesText =
        champ.name.toLowerCase().includes(query) ||
        (champ.title && champ.title.toLowerCase().includes(query));
      if (!matchesText) return false;
    }
    if (role !== 'ALL' && !champ.roles.includes(role)) return false;
    if (tag !== 'ALL' && !champ.tags.includes(tag)) return false;
    if (selection === 'SELECTED' && !selectedSet.has(champ.id)) return false;
    if (selection === 'UNSELECTED' && selectedSet.has(champ.id)) return false;
    return true;
  });
}

function renderPoolFilterChips() {
  els.poolRoleFilters.replaceChildren();
  const roleOptions = [{ id: 'ALL', label: tr('filterAllRoles') }, ...ROLES];
  for (const r of roleOptions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `filter-chip${appState.poolFilters.role === r.id ? ' active' : ''}`;
    const labelText = r.id === 'ALL' ? r.label : getRoleLabel(r.id);
    if (r.id !== 'ALL') {
      const iconWrap = document.createElement('span');
      iconWrap.className = 'chip-icon';
      iconWrap.appendChild(createRoleIconElement(r.id, labelText));
      btn.appendChild(iconWrap);
    }
    const text = document.createElement('span');
    text.textContent = labelText;
    btn.appendChild(text);

    btn.addEventListener('click', () => {
      appState.poolFilters.role = r.id;
      renderPoolFilterChips();
      renderPoolChampionGrid();
    });
    els.poolRoleFilters.appendChild(btn);
  }

  els.poolTagFilters.replaceChildren();
  const tagOptions = ['ALL', ...CHAMPION_TAGS];
  for (const t of tagOptions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `filter-chip${appState.poolFilters.tag === t ? ' active' : ''}`;
    btn.textContent = t === 'ALL' ? tr('filterAllClasses') : getTagLabel(t);
    btn.addEventListener('click', () => {
      appState.poolFilters.tag = t;
      renderPoolFilterChips();
      renderPoolChampionGrid();
    });
    els.poolTagFilters.appendChild(btn);
  }
}

function renderPoolPresets() {
  els.presetList.replaceChildren();
  for (const preset of appState.poolPresets) {
    const pill = document.createElement('span');
    pill.className = 'preset-pill';

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.textContent = `${preset.name} (${preset.ids.length})`;
    loadBtn.title = 'Load this champion pool preset';
    loadBtn.addEventListener('click', () => {
      const validIds = new Set(appState.catalog.map((c) => c.id));
      appState.customPoolIds = preset.ids.filter((id) => validIds.has(id));
      persist();
      renderPoolChampionGrid();
      renderSettingsUI();
      showToast(tr('toastLoadedPreset', { name: preset.name }));
    });

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'preset-delete';
    delBtn.textContent = '×';
    delBtn.title = `Delete preset ${preset.name}`;
    delBtn.addEventListener('click', () => {
      appState.poolPresets = appState.poolPresets.filter((p) => p.name !== preset.name);
      persist();
      renderPoolPresets();
    });

    pill.appendChild(loadBtn);
    pill.appendChild(delBtn);
    els.presetList.appendChild(pill);
  }
}

function renderPoolChampionGrid() {
  const selectedSet = new Set(appState.customPoolIds);
  const filtered = getFilteredPoolChampions();

  if (els.poolPageSubtitle) {
    els.poolPageSubtitle.textContent = tr('poolPageSubtitle', {
      selected: selectedSet.size,
      total: appState.catalog.length,
    });
  }

  const isAram = appState.settings.gameMode === 'aram';
  const filledCount = appState.players.filter((p) => p.name.trim().length > 0).length;
  const activeCount = isAram ? Math.max(2, filledCount) : 10;
  const minNeeded =
    appState.settings.duplicateRule === 'unique_match'
      ? activeCount
      : appState.settings.duplicateRule === 'unique_team'
      ? Math.ceil(activeCount / 2)
      : 1;

  if (selectedSet.size < minNeeded) {
    els.poolPageWarning.textContent = tr('poolWarningMin', {
      min: minNeeded,
      selected: selectedSet.size,
    });
  } else {
    els.poolPageWarning.textContent = '';
  }

  els.poolChampionGrid.replaceChildren();
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.style.gridColumn = '1 / -1';
    empty.style.textAlign = 'center';
    empty.style.padding = '32px';
    empty.style.color = 'var(--text-secondary)';
    empty.textContent = tr('poolNoMatch');
    els.poolChampionGrid.appendChild(empty);
    return;
  }

  for (const champ of filtered) {
    const tile = document.createElement('button');
    tile.type = 'button';
    const isSelected = selectedSet.has(champ.id);
    tile.className = `champ-tile${isSelected ? ' selected' : ''}`;
    tile.setAttribute('aria-pressed', String(isSelected));

    const avatar = createChampionAvatar(champ, 'champ-tile-avatar');

    const info = document.createElement('div');
    info.className = 'champ-tile-info';

    const name = document.createElement('div');
    name.className = 'champ-tile-name';
    name.textContent = champ.name;

    const roles = document.createElement('div');
    roles.className = 'champ-tile-roles';
    roles.textContent = champ.roles.map(getRoleShort).join(' · ');

    info.appendChild(name);
    info.appendChild(roles);
    tile.appendChild(avatar);
    tile.appendChild(info);

    tile.addEventListener('click', () => {
      const next = new Set(appState.customPoolIds);
      if (next.has(champ.id)) next.delete(champ.id);
      else next.add(champ.id);
      appState.customPoolIds = Array.from(next);
      persist();
      renderPoolChampionGrid();
      renderSettingsUI();
    });

    els.poolChampionGrid.appendChild(tile);
  }
}

/* ---------------- PAGE 4: LEADERBOARD ---------------- */

function renderLeaderboardPage() {
  const allStandings = getLeaderboardRankings(appState.recordedMatches, {
    sortBy: appState.leaderboardFilters.sortBy,
  });
  const filteredStandings = getLeaderboardRankings(appState.recordedMatches, {
    sortBy: appState.leaderboardFilters.sortBy,
    search: appState.leaderboardFilters.search,
  });

  // Summary strip
  els.leaderboardSummaryStrip.replaceChildren();
  const topPlayer = getLeaderboardRankings(appState.recordedMatches, { sortBy: 'wins' })[0];
  const summaryStats = [
    { label: tr('statRegisteredPlayers'), value: `${allStandings.length}` },
    { label: tr('statRecordedMatches'), value: `${appState.recordedMatches.length}` },
    {
      label: tr('statTopWinner'),
      value: topPlayer ? `${topPlayer.name} (${topPlayer.wins}W · ${topPlayer.winrate}%)` : '—',
    },
  ];
  for (const stat of summaryStats) {
    const box = document.createElement('div');
    box.className = 'summary-stat';
    const lbl = document.createElement('span');
    lbl.textContent = stat.label;
    const val = document.createElement('strong');
    val.textContent = stat.value;
    box.appendChild(lbl);
    box.appendChild(val);
    els.leaderboardSummaryStrip.appendChild(box);
  }

  // Table body
  els.leaderboardTableBody.replaceChildren();
  if (filteredStandings.length === 0) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.style.textAlign = 'center';
    td.style.color = 'var(--text-secondary)';
    td.style.padding = '28px';
    td.textContent =
      appState.recordedMatches.length === 0
        ? tr('leaderboardEmpty')
        : tr('leaderboardNoMatch');
    tr.appendChild(td);
    els.leaderboardTableBody.appendChild(tr);
  } else {
    for (const row of filteredStandings) {
      const tr = document.createElement('tr');

      const rankTd = document.createElement('td');
      rankTd.className = 'col-rank';
      const rankPill = document.createElement('span');
      rankPill.className = `rank-pill${row.rank <= 3 ? ` rank-${row.rank}` : ''}`;
      rankPill.textContent = `${row.rank}`;
      rankTd.appendChild(rankPill);

      const nameTd = document.createElement('td');
      nameTd.className = 'col-player';
      nameTd.textContent = row.name;

      const winsTd = document.createElement('td');
      winsTd.className = 'col-wins';
      winsTd.textContent = `${row.wins}`;

      const lossesTd = document.createElement('td');
      lossesTd.className = 'col-losses';
      lossesTd.textContent = `${row.losses}`;

      const gamesTd = document.createElement('td');
      gamesTd.className = 'col-games';
      gamesTd.textContent = `${row.games}`;

      const wrTd = document.createElement('td');
      wrTd.className = 'col-winrate';
      const wrWrap = document.createElement('div');
      wrWrap.className = 'winrate-cell';
      const wrBar = document.createElement('div');
      wrBar.className = 'winrate-bar';
      const wrFill = document.createElement('div');
      wrFill.className = 'winrate-fill';
      wrFill.style.width = `${row.winrate}%`;
      wrBar.appendChild(wrFill);

      const wrText = document.createElement('span');
      wrText.className = 'winrate-value';
      wrText.textContent = `${row.winrate}%`;

      wrWrap.appendChild(wrBar);
      wrWrap.appendChild(wrText);
      wrTd.appendChild(wrWrap);

      tr.appendChild(rankTd);
      tr.appendChild(nameTd);
      tr.appendChild(winsTd);
      tr.appendChild(lossesTd);
      tr.appendChild(gamesTd);
      tr.appendChild(wrTd);
      els.leaderboardTableBody.appendChild(tr);
    }
  }

  // Recorded match log
  els.recordedMatchesList.replaceChildren();
  if (appState.recordedMatches.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty-muted-text';
    empty.textContent = tr('matchLogEmpty');
    els.recordedMatchesList.appendChild(empty);
  } else {
    for (const m of appState.recordedMatches) {
      const item = document.createElement('div');
      item.className = 'recorded-match-item';

      const top = document.createElement('div');
      top.className = 'recorded-match-top';

      const leftMeta = document.createElement('div');
      leftMeta.className = 'match-log-meta';
      const winTag = document.createElement('span');
      winTag.className = `winner-tag winner-${m.winningTeam}`;
      winTag.textContent = m.winningTeam === 'BLUE' ? tr('btnBlueWon') : tr('btnRedWon');

      const dateSpan = document.createElement('span');
      dateSpan.className = 'match-log-date';
      dateSpan.textContent = new Date(m.recordedAt).toLocaleString();

      leftMeta.appendChild(winTag);
      leftMeta.appendChild(dateSpan);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-xs btn-danger-text';
      delBtn.textContent = tr('btnDelete');
      delBtn.addEventListener('click', () => {
        appState.recordedMatches = deleteRecordedMatch(appState.recordedMatches, m.id);
        persist(true);
        updateNavBadges();
        renderLeaderboardPage();
        renderMatchLobby();
        showToast(tr('toastRemovedMatch'));
      });

      top.appendChild(leftMeta);
      top.appendChild(delBtn);

      const bracket = document.createElement('div');
      bracket.className = 'recorded-match-bracket';

      const buildLogRow = (side, players, won) => {
        const rowEl = document.createElement('div');
        rowEl.className = `match-log-row team-${side}${won ? ' is-winner' : ''}`;

        const sideBar = document.createElement('span');
        sideBar.className = 'match-log-side';
        sideBar.textContent = side === 'blue' ? tr('teamLockBlue') : tr('teamLockRed');

        const namesEl = document.createElement('span');
        namesEl.className = 'match-log-players';
        namesEl.textContent = players.join(', ');

        const outcomeEl = document.createElement('span');
        outcomeEl.className = `match-log-result${won ? ' result-win' : ' result-loss'}`;
        outcomeEl.textContent = won ? tr('winShort') : tr('lossShort');

        rowEl.appendChild(sideBar);
        rowEl.appendChild(namesEl);
        rowEl.appendChild(outcomeEl);
        return rowEl;
      };

      bracket.appendChild(buildLogRow('blue', m.blue, m.winningTeam === 'BLUE'));
      bracket.appendChild(buildLogRow('red', m.red, m.winningTeam === 'RED'));

      item.appendChild(top);
      item.appendChild(bracket);
      els.recordedMatchesList.appendChild(item);
    }
  }
}

/* ---------------- PAGE 5: HISTORY ---------------- */

function renderHistoryPage() {
  els.historyListContainer.replaceChildren();
  if (appState.matchHistory.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'card empty-history-card';
    const text = document.createElement('p');
    text.className = 'empty-muted-text';
    text.textContent = tr('historyEmpty');
    empty.appendChild(text);
    els.historyListContainer.appendChild(empty);
    return;
  }

  appState.matchHistory.forEach((entry) => {
    const item = document.createElement('article');
    item.className = 'history-item';

    const openEntry = () => {
      appState.currentMatch = entry;
      persist();
      renderMatchLobby();
      navigateTo('lobby');
      showToast(tr('toastRestoredLobby'));
    };

    const timeStr = new Date(entry.createdAt).toLocaleString();
    // A lobby can have multiple recorded games (same matchId), so aggregate them.
    const recordedForEntry = appState.recordedMatches.filter((m) => m.matchId === entry.id);
    const blueWins = recordedForEntry.filter((m) => m.winningTeam === 'BLUE').length;
    const redWins = recordedForEntry.length - blueWins;
    const hasScore = recordedForEntry.length > 0;
    const modeTag =
      entry.settings?.gameMode === 'aram'
        ? `ARAM ${entry.blue.length}v${entry.red.length}`
        : '5v5';

    const cardMain = document.createElement('div');
    cardMain.className = 'history-card-main';

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'history-play-btn';
    playBtn.setAttribute('aria-label', tr('btnOpenInLobby'));
    playBtn.title = tr('btnOpenInLobby');
    playBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>`;
    playBtn.addEventListener('click', openEntry);

    const matchup = document.createElement('div');
    matchup.className = 'history-matchup';

    const blueSide = document.createElement('div');
    blueSide.className = 'history-side history-side-blue';
    const blueLabel = document.createElement('span');
    blueLabel.className = 'history-side-label';
    blueLabel.textContent = tr('blueTeamTitle');
    const blueNames = document.createElement('span');
    blueNames.className = 'history-side-names';
    blueNames.textContent = entry.blue.map((s) => s.name).join(', ');
    blueSide.appendChild(blueLabel);
    blueSide.appendChild(blueNames);

    const scorePill = document.createElement('div');
    scorePill.className = `history-score-pill${hasScore ? ' has-score' : ''}`;
    scorePill.textContent = hasScore ? `${blueWins} – ${redWins}` : 'VS';

    const redSide = document.createElement('div');
    redSide.className = 'history-side history-side-red';
    const redLabel = document.createElement('span');
    redLabel.className = 'history-side-label';
    redLabel.textContent = tr('redTeamTitle');
    const redNames = document.createElement('span');
    redNames.className = 'history-side-names';
    redNames.textContent = entry.red.map((s) => s.name).join(', ');
    redSide.appendChild(redLabel);
    redSide.appendChild(redNames);

    matchup.appendChild(blueSide);
    matchup.appendChild(scorePill);
    matchup.appendChild(redSide);

    const loadBtn = document.createElement('button');
    loadBtn.type = 'button';
    loadBtn.className = 'btn btn-secondary btn-xs history-open-btn';
    loadBtn.textContent = tr('btnOpenInLobby');
    loadBtn.addEventListener('click', openEntry);

    cardMain.appendChild(playBtn);
    cardMain.appendChild(matchup);
    cardMain.appendChild(loadBtn);

    const footer = document.createElement('div');
    footer.className = 'history-card-footer';

    const footerLeft = document.createElement('span');
    footerLeft.className = 'history-footer-meta';
    footerLeft.textContent = `${timeStr} · ${modeTag} · ${entry.settings.championMode.toUpperCase()}`;

    const footerRight = document.createElement('span');
    footerRight.className = 'history-footer-format';
    footerRight.textContent = hasScore
      ? tr('historyScoreLabel', {
          blue: blueWins,
          red: redWins,
          count: recordedForEntry.length,
        }).replace(/^\s*·\s*/, '')
      : modeTag;

    footer.appendChild(footerLeft);
    footer.appendChild(footerRight);

    item.appendChild(cardMain);
    item.appendChild(footer);
    els.historyListContainer.appendChild(item);
  });
}

/* ---------------- EVENT WIRING ---------------- */

function wireEvents() {
  // Brand home button
  if (els.brandHomeBtn) {
    els.brandHomeBtn.addEventListener('click', () => navigateTo('setup'));
  }

  // Language switcher
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
  });

  // Navigation tabs
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => navigateTo(tab.dataset.page));
  });

  window.addEventListener('hashchange', () => {
    const page = window.location.hash.replace(/^#\//, '');
    if (PAGES.includes(page) && page !== appState.activePage) {
      navigateTo(page);
    }
  });

  els.goToPoolPageBtn.addEventListener('click', () => navigateTo('pool'));
  els.emptyGoToSetupBtn.addEventListener('click', () => navigateTo('setup'));

  // Roster toolbar
  els.toggleBulkPasteBtn.addEventListener('click', () => {
    els.bulkPasteBox.classList.toggle('hidden');
    if (!els.bulkPasteBox.classList.contains('hidden')) {
      els.bulkPasteTextarea.focus();
    }
  });

  // Backup & restore (Setup page)
  els.downloadBackupBtn.addEventListener('click', () => {
    const filename = downloadBackup(appState, activeNamespace());
    showToast(tr('toastBackupDownloaded', { ns: activeNamespace() }));
  });

  els.restoreBackupBtn.addEventListener('click', () => {
    els.restoreBackupInput.click();
  });

  els.restoreBackupInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseBackupPayload(text);
      const restoredNs = applyRestoredNamespaces(restored);
      setNamespace(restored.activeNamespace);
      reloadFromNamespace(restored.activeNamespace, restoredNs);
      showToast(tr('toastRestored', { count: restoredNs.length }));
    } catch (err) {
      showToast(tr('toastRestoreInvalid'));
    }
  });

  els.resetAllBtn.addEventListener('click', () => {
    const ns = activeNamespace();
    const confirmed = window.confirm(tr('resetAllConfirm', { ns }));
    if (!confirmed) return;
    handleResetAll();
  });
  els.cancelBulkPasteBtn.addEventListener('click', () => {
    els.bulkPasteBox.classList.add('hidden');
  });

  els.applyBulkPasteBtn.addEventListener('click', () => {
    const parsed = parseBulkPlayers(els.bulkPasteTextarea.value);
    if (parsed.length === 0) {
      showToast(tr('toastNoNamesPasted'));
      return;
    }
    for (let i = 0; i < 10; i += 1) {
      if (parsed[i] !== undefined) {
        appState.players[i].name = parsed[i].slice(0, 28);
      }
    }
    els.bulkPasteBox.classList.add('hidden');
    els.bulkPasteTextarea.value = '';
    showFeedback('');
    persist();
    renderPlayerRows();
    showToast(tr('toastFilledSlots', { count: Math.min(parsed.length, 10) }));
  });

  els.swapTeamsBtn.addEventListener('click', () => {
    const firstFive = appState.players.slice(0, 5);
    const secondFive = appState.players.slice(5, 10);
    appState.players = [...secondFive, ...firstFive];
    persist();
    renderPlayerRows();
    showToast(tr('toastSwappedSlots'));
  });

  els.clearPlayersBtn.addEventListener('click', () => {
    appState.players = createDefaultPlayers();
    showFeedback('');
    persist();
    renderPlayerRows();
  });

  // Settings
  document.querySelectorAll('[data-setting]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      const key = btn.dataset.setting;
      const val = btn.dataset.value;
      appState.settings[key] = val;
      if (key === 'gameMode' && val === 'aram' && appState.settings.championMode === 'role') {
        appState.settings.championMode = 'all';
      }
      showFeedback('');
      persist();
      renderSettingsUI();
      renderPlayerRows();
    });
  });

  els.filterCustomByRoleCheckbox.addEventListener('change', (e) => {
    appState.settings.filterCustomByRole = e.target.checked;
    persist();
  });

  // Generate & rerolls
  els.generateMatchBtn.addEventListener('click', handleGenerateMatch);
  els.rerollAllBtn.addEventListener('click', handleGenerateMatch);

  const handleTeamChampReroll = (teamKey) => {
    if (!appState.currentMatch) return;
    try {
      const matchIsAram = appState.currentMatch.settings?.gameMode === 'aram';
      const matchChampMode =
        matchIsAram && appState.currentMatch.settings?.championMode === 'role'
          ? 'all'
          : appState.currentMatch.settings?.championMode || appState.settings.championMode;
      appState.currentMatch = rerollTeamChampions(
        appState.currentMatch,
        teamKey,
        appState.catalog,
        {
          championMode: matchChampMode,
          duplicateRule: appState.settings.duplicateRule,
          customPoolIds: appState.customPoolIds,
          filterCustomByRole: matchIsAram ? false : appState.settings.filterCustomByRole,
        }
      );
      persist();
      renderMatchLobby();
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleTeamRoleReroll = (teamKey) => {
    if (!appState.currentMatch) return;
    try {
      appState.currentMatch = rerollTeamRoles(
        appState.currentMatch,
        teamKey,
        appState.catalog,
        {
          championMode: appState.settings.championMode,
          duplicateRule: appState.settings.duplicateRule,
          customPoolIds: appState.customPoolIds,
          filterCustomByRole: appState.settings.filterCustomByRole,
        }
      );
      persist();
      renderMatchLobby();
    } catch (err) {
      showToast(err.message);
    }
  };

  els.rerollBlueChampsBtn.addEventListener('click', () => handleTeamChampReroll('blue'));
  els.rerollRedChampsBtn.addEventListener('click', () => handleTeamChampReroll('red'));
  els.rerollBlueRolesBtn.addEventListener('click', () => handleTeamRoleReroll('blue'));
  els.rerollRedRolesBtn.addEventListener('click', () => handleTeamRoleReroll('red'));

  // Admin match outcome buttons on Lobby page
  els.recordBlueWinBtn.addEventListener('click', () => handleRecordActiveMatch('BLUE'));
  els.recordRedWinBtn.addEventListener('click', () => handleRecordActiveMatch('RED'));

  // Copy lobby
  els.copyLobbyBtn.addEventListener('click', async () => {
    if (!appState.currentMatch) return;
    const text = formatLobbyForDiscord(appState.currentMatch);
    try {
      await navigator.clipboard.writeText(text);
      showToast(tr('toastCopiedLobby'));
    } catch {
      showToast(tr('toastClipboardBlocked'));
    }
  });

  // Pool page events
  els.useCustomPoolAndSetupBtn.addEventListener('click', () => {
    appState.settings.championMode = 'custom';
    persist();
    renderSettingsUI();
    renderPlayerRows();
    navigateTo('setup');
    showToast(tr('toastCustomPoolActive', { count: appState.customPoolIds.length }));
  });

  els.poolSearchInput.addEventListener('input', (e) => {
    appState.poolFilters.search = e.target.value;
    renderPoolChampionGrid();
  });

  els.poolSelectionFilter.addEventListener('change', (e) => {
    appState.poolFilters.selection = e.target.value;
    renderPoolChampionGrid();
  });

  els.poolSelectVisibleBtn.addEventListener('click', () => {
    const next = new Set(appState.customPoolIds);
    for (const c of getFilteredPoolChampions()) next.add(c.id);
    appState.customPoolIds = Array.from(next);
    persist();
    renderPoolChampionGrid();
    renderSettingsUI();
  });

  els.poolDeselectVisibleBtn.addEventListener('click', () => {
    const next = new Set(appState.customPoolIds);
    for (const c of getFilteredPoolChampions()) next.delete(c.id);
    appState.customPoolIds = Array.from(next);
    persist();
    renderPoolChampionGrid();
    renderSettingsUI();
  });

  els.poolSelectAllBtn.addEventListener('click', () => {
    appState.customPoolIds = appState.catalog.map((c) => c.id);
    persist();
    renderPoolChampionGrid();
    renderSettingsUI();
  });

  els.poolClearAllBtn.addEventListener('click', () => {
    appState.customPoolIds = [];
    persist();
    renderPoolChampionGrid();
    renderSettingsUI();
  });

  els.poolInvertBtn.addEventListener('click', () => {
    const current = new Set(appState.customPoolIds);
    appState.customPoolIds = appState.catalog.filter((c) => !current.has(c.id)).map((c) => c.id);
    persist();
    renderPoolChampionGrid();
    renderSettingsUI();
  });

  els.savePresetBtn.addEventListener('click', () => {
    const name = els.presetNameInput.value.trim();
    if (!name) {
      showToast(tr('toastEnterPresetName'));
      return;
    }
    const existingIdx = appState.poolPresets.findIndex(
      (p) => p.name.toLowerCase() === name.toLowerCase()
    );
    const entry = { name, ids: [...appState.customPoolIds] };
    if (existingIdx >= 0) appState.poolPresets[existingIdx] = entry;
    else appState.poolPresets.push(entry);
    els.presetNameInput.value = '';
    persist();
    renderPoolPresets();
    showToast(tr('toastSavedPreset', { name }));
  });

  els.exportPoolBtn.addEventListener('click', async () => {
    const selectedSet = new Set(appState.customPoolIds);
    const names = appState.catalog
      .filter((c) => selectedSet.has(c.id))
      .map((c) => c.name)
      .join(', ');
    try {
      await navigator.clipboard.writeText(names);
      showToast(tr('toastCopiedPool', { count: selectedSet.size }));
    } catch {
      showToast(tr('toastClipboardBlocked'));
    }
  });

  els.toggleImportPoolBtn.addEventListener('click', () => {
    els.importPoolBox.classList.toggle('hidden');
  });

  els.cancelImportPoolBtn.addEventListener('click', () => {
    els.importPoolBox.classList.add('hidden');
  });

  els.applyImportPoolBtn.addEventListener('click', () => {
    const tokens = parseBulkPlayers(els.importPoolTextarea.value);
    if (tokens.length === 0) {
      showToast(tr('toastPasteChampNames'));
      return;
    }
    const normalize = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const byKey = new Map();
    for (const c of appState.catalog) {
      byKey.set(normalize(c.name), c.id);
      byKey.set(normalize(c.id), c.id);
    }

    const matchedIds = new Set();
    for (const token of tokens) {
      const hit = byKey.get(normalize(token));
      if (hit) matchedIds.add(hit);
    }

    if (matchedIds.size === 0) {
      showToast(tr('toastNoMatchingChamps'));
      return;
    }

    appState.customPoolIds = Array.from(matchedIds);
    els.importPoolBox.classList.add('hidden');
    els.importPoolTextarea.value = '';
    persist();
    renderPoolChampionGrid();
    renderSettingsUI();
    showToast(tr('toastImportedChamps', { count: matchedIds.size }));
  });

  // Leaderboard page events
  els.toggleManualResultBtn.addEventListener('click', () => {
    els.manualResultBox.classList.toggle('hidden');
  });

  els.cancelManualResultBtn.addEventListener('click', () => {
    els.manualResultBox.classList.add('hidden');
  });

  els.submitManualResultBtn.addEventListener('click', () => {
    const bluePlayers = parseBulkPlayers(els.manualBlueInput.value);
    const redPlayers = parseBulkPlayers(els.manualRedInput.value);
    const [team, outcome] = els.manualOutcomeSelect.value.split(':');
    try {
      const { recordedMatches, entry } = recordMatchOutcome(appState.recordedMatches, {
        bluePlayers,
        redPlayers,
        team,
        outcome,
      });
      appState.recordedMatches = recordedMatches;
      els.manualBlueInput.value = '';
      els.manualRedInput.value = '';
      els.manualResultBox.classList.add('hidden');
      persist(true);
      updateNavBadges();
      renderLeaderboardPage();
      showToast(
        tr('toastRecordedWin', {
          winner: entry.winningTeam === 'BLUE' ? tr('btnBlueWon') : tr('btnRedWon'),
        })
      );
    } catch (err) {
      showToast(err.message);
    }
  });

  els.resetLeaderboardBtn.addEventListener('click', () => {
    if (appState.recordedMatches.length === 0) return;
    appState.recordedMatches = [];
    persist(true);
    updateNavBadges();
    renderLeaderboardPage();
    renderMatchLobby();
    showToast(tr('toastLeaderboardReset'));
  });

  els.leaderboardSearchInput.addEventListener('input', (e) => {
    appState.leaderboardFilters.search = e.target.value;
    renderLeaderboardPage();
  });

  els.leaderboardSortSelect.addEventListener('change', (e) => {
    appState.leaderboardFilters.sortBy = e.target.value;
    renderLeaderboardPage();
  });

  // History page
  els.clearHistoryBtn.addEventListener('click', () => {
    appState.matchHistory = [];
    persist();
    updateNavBadges();
    renderHistoryPage();
  });
}

async function init() {
  applyStaticTranslations();
  renderCatalogStatus();
  renderPlayerRows();
  renderSettingsUI();
  renderMatchLobby();
  wireEvents();

  const initialPage = window.location.hash.replace(/^#\//, '');
  navigateTo(PAGES.includes(initialPage) ? initialPage : 'setup');

  // Sync leaderboard from server if running via `npm start`
  const serverMatches = await fetchServerLeaderboard();
  if (serverMatches && serverMatches.length > 0) {
    const mergedById = new Map();
    for (const m of [...serverMatches, ...appState.recordedMatches]) {
      mergedById.set(m.id, m);
    }
    appState.recordedMatches = Array.from(mergedById.values()).sort(
      (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime()
    );
    persist(false);
    updateNavBadges();
    if (appState.activePage === 'leaderboard') renderLeaderboardPage();
    if (appState.activePage === 'lobby') renderMatchLobby();
  }

  const loaded = await loadChampionCatalog();
  if (loaded && loaded.champions.length > 0) {
    const previousCatalogCount = appState.catalog.length;
    const hadFullPool = appState.customPoolIds.length === previousCatalogCount;

    appState.catalog = loaded.champions;
    appState.ddragonVersion = loaded.version;
    appState.catalogSource = loaded.source;

    if (hadFullPool) {
      appState.customPoolIds = loaded.champions.map((c) => c.id);
    }

    renderCatalogStatus();
    renderSettingsUI();
    renderMatchLobby();
    if (appState.activePage === 'pool') {
      renderPoolChampionGrid();
    }
  }
}

init();
