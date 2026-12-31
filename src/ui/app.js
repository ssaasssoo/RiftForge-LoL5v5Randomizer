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
import {
  fetchCloudSession,
  fetchProfile,
  formatAuthError,
  hasAuthCallbackParams,
  initAuth,
  isAvailable as isCloudAvailable,
  pushCloudSession,
  requestPasswordReset,
  signInWithPassword,
  signOut as signOutAccount,
  signUpWithPassword,
  updateDisplayName,
  updatePassword,
} from '../services/accountSync.js';
import { getChampionIconUrl, loadChampionCatalog } from '../services/ddragon.js';
import {
  activeNamespace,
  applyRestoredNamespaces,
  buildSnapshot,
  clearAllLeaderboardData,
  clearNamespace,
  createDefaultPlayers,
  downloadBackup,
  getSyncMeta,
  isPayloadWithinLimit,
  isSnapshotEmpty,
  listNamespaces,
  loadPersistedState,
  mergeSnapshots,
  parseBackupPayload,
  savePersistedState,
  setNamespace,
  setSyncMeta,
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
  account: {
    available: false,
    user: null,
    displayName: '',
    syncState: 'offline', // 'offline' | 'pending' | 'syncing' | 'synced' | 'error'
    lastSyncedAt: null,
    revision: 0,
    popoverOpen: false,
    mode: 'signin', // 'signin' | 'signup' | 'reset' | 'recovery' | 'profile'
  },
};

const els = {
  brandHomeBtn: document.getElementById('brandHomeBtn'),
  catalogStatusBadge: document.getElementById('catalogStatusBadge'),

  // Account popup
  accountMenuBtn: document.getElementById('accountMenuBtn'),
  accountTriggerIcon: document.getElementById('accountTriggerIcon'),
  accountTriggerInitials: document.getElementById('accountTriggerInitials'),
  accountSyncDot: document.getElementById('accountSyncDot'),
  accountBackdrop: document.getElementById('accountBackdrop'),
  accountPopover: document.getElementById('accountPopover'),
  accountPopoverTitle: document.getElementById('accountPopoverTitle'),
  closeAccountPopoverBtn: document.getElementById('closeAccountPopoverBtn'),
  accountSignedOutView: document.getElementById('accountSignedOutView'),
  accountTabSignInBtn: document.getElementById('accountTabSignInBtn'),
  accountTabSignUpBtn: document.getElementById('accountTabSignUpBtn'),
  accountAuthForm: document.getElementById('accountAuthForm'),
  accountDisplayNameField: document.getElementById('accountDisplayNameField'),
  accountSignupNameInput: document.getElementById('accountSignupNameInput'),
  accountEmailInput: document.getElementById('accountEmailInput'),
  accountPasswordInput: document.getElementById('accountPasswordInput'),
  accountTogglePasswordBtn: document.getElementById('accountTogglePasswordBtn'),
  accountConfirmPasswordField: document.getElementById('accountConfirmPasswordField'),
  accountConfirmPasswordInput: document.getElementById('accountConfirmPasswordInput'),
  accountAuthMessage: document.getElementById('accountAuthMessage'),
  accountSubmitBtn: document.getElementById('accountSubmitBtn'),
  accountForgotRow: document.getElementById('accountForgotRow'),
  accountForgotPasswordBtn: document.getElementById('accountForgotPasswordBtn'),
  accountResetView: document.getElementById('accountResetView'),
  accountResetForm: document.getElementById('accountResetForm'),
  accountResetEmailInput: document.getElementById('accountResetEmailInput'),
  accountResetMessage: document.getElementById('accountResetMessage'),
  accountResetSubmitBtn: document.getElementById('accountResetSubmitBtn'),
  accountBackToSignInBtn: document.getElementById('accountBackToSignInBtn'),
  accountRecoveryView: document.getElementById('accountRecoveryView'),
  accountRecoveryForm: document.getElementById('accountRecoveryForm'),
  accountNewPasswordInput: document.getElementById('accountNewPasswordInput'),
  accountNewPasswordConfirmInput: document.getElementById('accountNewPasswordConfirmInput'),
  accountRecoveryMessage: document.getElementById('accountRecoveryMessage'),
  accountRecoverySubmitBtn: document.getElementById('accountRecoverySubmitBtn'),
  accountSignedInView: document.getElementById('accountSignedInView'),
  accountProfileBadge: document.getElementById('accountProfileBadge'),
  accountUserEmail: document.getElementById('accountUserEmail'),
  accountProfileNameInput: document.getElementById('accountProfileNameInput'),
  accountSaveNameBtn: document.getElementById('accountSaveNameBtn'),
  accountSyncPill: document.getElementById('accountSyncPill'),
  accountLastSyncedText: document.getElementById('accountLastSyncedText'),
  accountSyncSummaryText: document.getElementById('accountSyncSummaryText'),
  accountSignedInMessage: document.getElementById('accountSignedInMessage'),
  accountSyncNowBtn: document.getElementById('accountSyncNowBtn'),
  accountSignOutBtn: document.getElementById('accountSignOutBtn'),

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
  renderAccountUI();
}
// Re-reads all state for that namespace and re-renders every page view.
function reloadFromNamespace(namespace, allNamespaces, { skipCloudSync = false } = {}) {
  const catalogIds = appState.catalog.map((c) => c.id);
  Object.assign(appState, loadPersistedState(catalogIds, namespace));
  // Merge any other lobbies the backup introduced into the namespace list so
  // future switches can reach them without re-importing the file.
  appState.allNamespaces = allNamespaces && allNamespaces.length
    ? allNamespaces
    : listNamespaces();
  if (skipCloudSync) {
    savePersistedState(appState);
  } else {
    persist();
  }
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
  updateNavBadges();
  renderAccountUI();
}

let cloudPushTimer = null;
let cloudPushInFlight = false;
let cloudPushQueued = false;
let cloudLastPullCheckMs = 0;

function getDisplayInitials(name, email) {
  const source = String(name || '').trim() || String(email || '').split('@')[0] || 'RF';
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function setAccountMessage(el, text, type = 'info') {
  if (!el) return;
  if (!text) {
    el.textContent = '';
    el.className = 'account-message hidden';
    return;
  }
  el.textContent = text;
  el.className = `account-message is-${type}`;
}

function clearAllAccountMessages() {
  setAccountMessage(els.accountAuthMessage, '');
  setAccountMessage(els.accountResetMessage, '');
  setAccountMessage(els.accountRecoveryMessage, '');
  setAccountMessage(els.accountSignedInMessage, '');
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

function renderAccountUI() {
  const { user, displayName, syncState, lastSyncedAt, popoverOpen, mode, available } = appState.account;
  const isSignedIn = Boolean(user);

  if (els.accountMenuBtn) {
    els.accountMenuBtn.classList.toggle('is-open', popoverOpen);
    els.accountMenuBtn.classList.toggle('is-signed-in', isSignedIn);
    els.accountMenuBtn.setAttribute('aria-expanded', String(popoverOpen));
    els.accountMenuBtn.setAttribute('aria-label', tr('accountBtnTitle'));
    els.accountMenuBtn.title = isSignedIn
      ? `${displayName || user.email} · ${tr('accountBtnTitle')}`
      : tr('accountBtnTitle');
  }

  if (els.closeAccountPopoverBtn) {
    els.closeAccountPopoverBtn.setAttribute('aria-label', tr('accountCloseAria'));
  }

  if (els.accountTriggerIcon && els.accountTriggerInitials && els.accountSyncDot) {
    els.accountTriggerIcon.classList.toggle('hidden', isSignedIn);
    els.accountTriggerInitials.classList.toggle('hidden', !isSignedIn);
    els.accountSyncDot.classList.toggle('hidden', !isSignedIn);
    if (isSignedIn) {
      els.accountTriggerInitials.textContent = getDisplayInitials(displayName, user.email);
      els.accountSyncDot.className = `account-sync-dot is-${syncState}`;
    }
  }

  if (els.accountTogglePasswordBtn && els.accountPasswordInput) {
    const isHidden = els.accountPasswordInput.type === 'password';
    els.accountTogglePasswordBtn.setAttribute(
      'aria-label',
      tr(isHidden ? 'accountShowPassword' : 'accountHidePassword')
    );
  }

  const effectiveMode =
    mode === 'recovery' ? 'recovery' : isSignedIn ? 'profile' : mode === 'profile' ? 'signin' : mode;

  if (els.accountPopoverTitle) {
    const titleKey =
      effectiveMode === 'signup'
        ? 'accountPopupSignUpTitle'
        : effectiveMode === 'reset'
          ? 'accountPopupResetTitle'
          : effectiveMode === 'recovery'
            ? 'accountPopupRecoveryTitle'
            : effectiveMode === 'profile'
              ? 'accountPopupSignedInTitle'
              : 'accountPopupSignInTitle';
    els.accountPopoverTitle.textContent = tr(titleKey);
  }

  if (els.accountSignedOutView) {
    els.accountSignedOutView.classList.toggle('hidden', !(effectiveMode === 'signin' || effectiveMode === 'signup'));
  }
  if (els.accountResetView) {
    els.accountResetView.classList.toggle('hidden', effectiveMode !== 'reset');
  }
  if (els.accountRecoveryView) {
    els.accountRecoveryView.classList.toggle('hidden', effectiveMode !== 'recovery');
  }
  if (els.accountSignedInView) {
    els.accountSignedInView.classList.toggle('hidden', effectiveMode !== 'profile');
  }

  const isSignUp = effectiveMode === 'signup';
  if (els.accountTabSignInBtn) {
    els.accountTabSignInBtn.classList.toggle('active', !isSignUp);
    els.accountTabSignInBtn.setAttribute('aria-selected', String(!isSignUp));
  }
  if (els.accountTabSignUpBtn) {
    els.accountTabSignUpBtn.classList.toggle('active', isSignUp);
    els.accountTabSignUpBtn.setAttribute('aria-selected', String(isSignUp));
  }
  if (els.accountDisplayNameField) {
    els.accountDisplayNameField.classList.toggle('hidden', !isSignUp);
  }
  if (els.accountConfirmPasswordField) {
    els.accountConfirmPasswordField.classList.toggle('hidden', !isSignUp);
  }
  if (els.accountForgotRow) {
    els.accountForgotRow.classList.toggle('hidden', isSignUp);
  }
  if (els.accountPasswordInput) {
    els.accountPasswordInput.autocomplete = isSignUp ? 'new-password' : 'current-password';
  }
  if (els.accountSubmitBtn) {
    els.accountSubmitBtn.textContent = tr(isSignUp ? 'accountBtnSignUp' : 'accountBtnSignIn');
  }

  if (!available && !isSignedIn && (effectiveMode === 'signin' || effectiveMode === 'signup')) {
    setAccountMessage(els.accountAuthMessage, tr('accountOfflineHint'), 'info');
  }

  if (isSignedIn && effectiveMode === 'profile') {
    const initials = getDisplayInitials(displayName, user.email);
    if (els.accountProfileBadge) els.accountProfileBadge.textContent = initials;
    if (els.accountUserEmail) els.accountUserEmail.textContent = user.email || '';
    if (els.accountProfileNameInput && document.activeElement !== els.accountProfileNameInput) {
      els.accountProfileNameInput.value = displayName || '';
    }
    if (els.accountSyncPill) {
      const labelMap = {
        synced: 'accountSyncSynced',
        syncing: 'accountSyncSyncing',
        pending: 'accountSyncPending',
        offline: 'accountSyncOffline',
        error: 'accountSyncError',
      };
      els.accountSyncPill.className = `account-sync-pill is-${syncState}`;
      els.accountSyncPill.textContent = tr(labelMap[syncState] || 'accountSyncOffline');
    }
    if (els.accountLastSyncedText) {
      els.accountLastSyncedText.textContent = lastSyncedAt
        ? tr('accountLastSyncedAt', { time: new Date(lastSyncedAt).toLocaleString() })
        : tr('accountLastSyncedNever');
    }
    if (els.accountSyncSummaryText) {
      els.accountSyncSummaryText.textContent = tr('accountSyncSummary', {
        lobbies: listNamespaces().length,
        matches: appState.recordedMatches.length,
      });
    }
  }
}

function setAccountPopoverOpen(open, nextMode) {
  appState.account.popoverOpen = Boolean(open);
  if (nextMode) {
    appState.account.mode = nextMode;
  } else if (open) {
    if (appState.account.mode !== 'recovery') {
      appState.account.mode = appState.account.user ? 'profile' : 'signin';
    }
  }

  if (els.accountBackdrop) {
    els.accountBackdrop.classList.toggle('hidden', !appState.account.popoverOpen);
  }
  if (els.accountPopover) {
    els.accountPopover.classList.toggle('hidden', !appState.account.popoverOpen);
  }

  renderAccountUI();

  if (appState.account.popoverOpen) {
    setTimeout(() => {
      if (appState.account.mode === 'signin' || appState.account.mode === 'signup') {
        els.accountEmailInput?.focus();
      } else if (appState.account.mode === 'reset') {
        els.accountResetEmailInput?.focus();
      } else if (appState.account.mode === 'recovery') {
        els.accountNewPasswordInput?.focus();
      }
    }, 30);
  }
}

function scheduleCloudPush(delayMs = 1200) {
  if (!appState.account.user || !appState.account.available) return;
  setSyncMeta({ userId: appState.account.user.id, dirty: true });
  appState.account.syncState = 'pending';
  renderAccountUI();
  clearTimeout(cloudPushTimer);
  cloudPushTimer = setTimeout(() => {
    cloudPushTimer = null;
    pushCurrentStateToCloud({ quiet: true });
  }, delayMs);
}

async function pushCurrentStateToCloud({ quiet = false } = {}) {
  const user = appState.account.user;
  if (!user || !appState.account.available) return false;
  if (cloudPushInFlight) {
    cloudPushQueued = true;
    return false;
  }

  clearTimeout(cloudPushTimer);
  cloudPushTimer = null;

  const snapshot = buildSnapshot(appState, activeNamespace());
  if (!isPayloadWithinLimit(snapshot)) {
    appState.account.syncState = 'error';
    renderAccountUI();
    if (!quiet) showToast(tr('toastSyncTooLarge'));
    return false;
  }

  cloudPushInFlight = true;
  appState.account.syncState = 'syncing';
  renderAccountUI();

  try {
    const res = await pushCloudSession(user.id, snapshot);
    appState.account.syncState = 'synced';
    appState.account.revision = res?.revision || appState.account.revision;
    appState.account.lastSyncedAt = res?.updated_at || new Date().toISOString();
    setSyncMeta({
      userId: user.id,
      revision: appState.account.revision,
      updatedAt: appState.account.lastSyncedAt,
      dirty: false,
    });
    renderAccountUI();
    if (!quiet) showToast(tr('toastSyncedNow'));
    return true;
  } catch (err) {
    appState.account.syncState = navigator.onLine === false ? 'offline' : 'error';
    setSyncMeta({ userId: user.id, dirty: true });
    renderAccountUI();
    if (els.accountSignedInView && !els.accountSignedInView.classList.contains('hidden')) {
      setAccountMessage(els.accountSignedInMessage, formatAuthError(err, appState.language), 'error');
    }
    if (!quiet) showToast(tr('toastSyncFailed'));
    return false;
  } finally {
    cloudPushInFlight = false;
    if (cloudPushQueued && appState.account.user) {
      cloudPushQueued = false;
      pushCurrentStateToCloud({ quiet: true });
    }
  }
}

async function hydrateFromCloud({ isInitialSignIn = false, quiet = true } = {}) {
  const user = appState.account.user;
  if (!user || !appState.account.available) return;

  appState.account.syncState = 'syncing';
  renderAccountUI();

  try {
    const [profile, cloudRow] = await Promise.all([
      fetchProfile(user.id).catch(() => null),
      fetchCloudSession(user.id),
    ]);

    if (profile && typeof profile.display_name === 'string') {
      appState.account.displayName = profile.display_name;
    } else if (!appState.account.displayName) {
      appState.account.displayName =
        user.user_metadata?.display_name || String(user.email || '').split('@')[0] || '';
    }

    const localSnapshot = buildSnapshot(appState, activeNamespace());
    const cloudSnapshot = cloudRow?.payload || null;
    const meta = getSyncMeta();
    const sameAccountLocal = meta.userId === user.id;

    if (!cloudSnapshot || isSnapshotEmpty(cloudSnapshot)) {
      if (!isSnapshotEmpty(localSnapshot)) {
        await pushCurrentStateToCloud({ quiet: true });
      } else {
        appState.account.syncState = 'synced';
        appState.account.revision = cloudRow?.revision || 0;
        appState.account.lastSyncedAt = cloudRow?.updated_at || null;
        setSyncMeta({ userId: user.id, revision: appState.account.revision, updatedAt: appState.account.lastSyncedAt, dirty: false });
      }
      renderAccountUI();
      return;
    }

    // If this browser already holds unsynced local edits for this account,
    // prefer local scalar fields while still unioning matches/history/presets.
    const preferCloud = !(sameAccountLocal && meta.dirty);
    const merged = mergeSnapshots(localSnapshot, cloudSnapshot, { preferCloud });
    const restoredNs = applyRestoredNamespaces(merged);
    setNamespace(merged.activeNamespace);
    reloadFromNamespace(merged.activeNamespace, restoredNs, { skipCloudSync: true });

    appState.account.revision = cloudRow.revision || 0;
    appState.account.lastSyncedAt = cloudRow.updated_at || new Date().toISOString();

    const cloudStr = JSON.stringify(cloudSnapshot.namespaces || {});
    const mergedStr = JSON.stringify(merged.namespaces || {});
    const needsPushBack = (sameAccountLocal && meta.dirty) || (!isSnapshotEmpty(localSnapshot) && cloudStr !== mergedStr);

    if (needsPushBack) {
      await pushCurrentStateToCloud({ quiet: true });
    } else {
      appState.account.syncState = 'synced';
      setSyncMeta({
        userId: user.id,
        revision: appState.account.revision,
        updatedAt: appState.account.lastSyncedAt,
        dirty: false,
      });
      if (!quiet && !isInitialSignIn) {
        showToast(tr('toastSyncPulled'));
      }
    }
    renderAccountUI();
  } catch (err) {
    appState.account.syncState = navigator.onLine === false ? 'offline' : 'error';
    renderAccountUI();
    if (!quiet) {
      setAccountMessage(els.accountSignedInMessage, formatAuthError(err, appState.language), 'error');
    }
  }
}

async function checkCloudUpdatesIfStale() {
  const user = appState.account.user;
  if (!user || !appState.account.available || cloudPushInFlight || cloudPushTimer) return;
  const now = Date.now();
  if (now - cloudLastPullCheckMs < 15000) return;
  cloudLastPullCheckMs = now;

  try {
    const cloudRow = await fetchCloudSession(user.id);
    if (!cloudRow) return;
    if (cloudRow.revision > (appState.account.revision || 0)) {
      await hydrateFromCloud({ isInitialSignIn: false, quiet: false });
    }
  } catch {
    // Silent background check failure
  }
}

function persist() {
  savePersistedState(appState);
  if (appState.account.user && appState.account.available) {
    scheduleCloudPush(1200);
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
async function handleResetAll() {
  // Wipe leaderboard data (recordedMatches + matchHistory) from EVERY stored
  // namespace so no lobby retains stale win/loss records.
  clearAllLeaderboardData();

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
  savePersistedState(appState);

  if (appState.account.user && appState.account.available) {
    await pushCurrentStateToCloud({ quiet: true });
  }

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
      reloadFromNamespace(restored.activeNamespace, restoredNs, { skipCloudSync: true });
      if (appState.account.user && appState.account.available) {
        await pushCurrentStateToCloud({ quiet: true });
      }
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

  wireAccountEvents();
}

function wireAccountEvents() {
  if (els.accountMenuBtn) {
    els.accountMenuBtn.addEventListener('click', () => {
      if (appState.account.popoverOpen) {
        setAccountPopoverOpen(false);
      } else {
        clearAllAccountMessages();
        setAccountPopoverOpen(true);
      }
    });
  }

  if (els.closeAccountPopoverBtn) {
    els.closeAccountPopoverBtn.addEventListener('click', () => setAccountPopoverOpen(false));
  }

  if (els.accountBackdrop) {
    els.accountBackdrop.addEventListener('click', () => setAccountPopoverOpen(false));
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && appState.account.popoverOpen) {
      setAccountPopoverOpen(false);
    }
  });

  document.querySelectorAll('[data-auth-mode]').forEach((tab) => {
    tab.addEventListener('click', () => {
      clearAllAccountMessages();
      appState.account.mode = tab.dataset.authMode === 'signup' ? 'signup' : 'signin';
      renderAccountUI();
    });
  });

  if (els.accountTogglePasswordBtn && els.accountPasswordInput) {
    els.accountTogglePasswordBtn.addEventListener('click', () => {
      els.accountPasswordInput.type =
        els.accountPasswordInput.type === 'password' ? 'text' : 'password';
      renderAccountUI();
    });
  }

  if (els.accountForgotPasswordBtn) {
    els.accountForgotPasswordBtn.addEventListener('click', () => {
      clearAllAccountMessages();
      if (els.accountResetEmailInput && els.accountEmailInput?.value) {
        els.accountResetEmailInput.value = els.accountEmailInput.value.trim();
      }
      appState.account.mode = 'reset';
      renderAccountUI();
      els.accountResetEmailInput?.focus();
    });
  }

  if (els.accountBackToSignInBtn) {
    els.accountBackToSignInBtn.addEventListener('click', () => {
      clearAllAccountMessages();
      appState.account.mode = 'signin';
      renderAccountUI();
      els.accountEmailInput?.focus();
    });
  }

  if (els.accountAuthForm) {
    els.accountAuthForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAllAccountMessages();

      const isSignUp = appState.account.mode === 'signup';
      const email = String(els.accountEmailInput?.value || '').trim().toLowerCase();
      const password = String(els.accountPasswordInput?.value || '');
      const confirmPassword = String(els.accountConfirmPasswordInput?.value || '');
      const displayName = String(els.accountSignupNameInput?.value || '').trim().slice(0, 40);

      if (!isValidEmail(email)) {
        setAccountMessage(els.accountAuthMessage, tr('accountInvalidEmail'), 'error');
        return;
      }
      if (password.length < 8) {
        setAccountMessage(els.accountAuthMessage, tr('accountPasswordTooShort'), 'error');
        return;
      }
      if (isSignUp && password !== confirmPassword) {
        setAccountMessage(els.accountAuthMessage, tr('accountPasswordMismatch'), 'error');
        return;
      }
      if (!isCloudAvailable()) {
        appState.account.available = false;
        setAccountMessage(els.accountAuthMessage, tr('accountOfflineHint'), 'error');
        return;
      }

      appState.account.available = true;
      els.accountSubmitBtn.disabled = true;
      els.accountSubmitBtn.textContent = tr('accountWorking');

      try {
        if (isSignUp) {
          const data = await signUpWithPassword(email, password, displayName);
          if (data?.session?.user) {
            appState.account.user = data.session.user;
            appState.account.displayName = displayName || data.session.user.user_metadata?.display_name || '';
            appState.account.mode = 'profile';
            els.accountAuthForm.reset();
            await hydrateFromCloud({ isInitialSignIn: true, quiet: true });
            showToast(tr('toastSignedIn'));
          } else {
            setAccountMessage(els.accountAuthMessage, tr('accountCheckEmailConfirm'), 'success');
            if (els.accountPasswordInput) els.accountPasswordInput.value = '';
            if (els.accountConfirmPasswordInput) els.accountConfirmPasswordInput.value = '';
          }
        } else {
          const data = await signInWithPassword(email, password);
          if (data?.session?.user) {
            appState.account.user = data.session.user;
            appState.account.mode = 'profile';
            els.accountAuthForm.reset();
            await hydrateFromCloud({ isInitialSignIn: true, quiet: true });
            showToast(tr('toastSignedIn'));
          }
        }
      } catch (err) {
        setAccountMessage(els.accountAuthMessage, formatAuthError(err, appState.language), 'error');
      } finally {
        els.accountSubmitBtn.disabled = false;
        renderAccountUI();
      }
    });
  }

  if (els.accountResetForm) {
    els.accountResetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAllAccountMessages();
      const email = String(els.accountResetEmailInput?.value || '').trim().toLowerCase();
      if (!isValidEmail(email)) {
        setAccountMessage(els.accountResetMessage, tr('accountInvalidEmail'), 'error');
        return;
      }
      if (!isCloudAvailable()) {
        setAccountMessage(els.accountResetMessage, tr('accountOfflineHint'), 'error');
        return;
      }

      els.accountResetSubmitBtn.disabled = true;
      els.accountResetSubmitBtn.textContent = tr('accountWorking');
      try {
        await requestPasswordReset(email);
      } catch {
        // Keep message generic to avoid account enumeration
      } finally {
        els.accountResetSubmitBtn.disabled = false;
        els.accountResetSubmitBtn.textContent = tr('accountBtnSendReset');
        setAccountMessage(els.accountResetMessage, tr('accountResetSent'), 'success');
      }
    });
  }

  if (els.accountRecoveryForm) {
    els.accountRecoveryForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      clearAllAccountMessages();
      const newPwd = String(els.accountNewPasswordInput?.value || '');
      const confirmPwd = String(els.accountNewPasswordConfirmInput?.value || '');

      if (newPwd.length < 8) {
        setAccountMessage(els.accountRecoveryMessage, tr('accountPasswordTooShort'), 'error');
        return;
      }
      if (newPwd !== confirmPwd) {
        setAccountMessage(els.accountRecoveryMessage, tr('accountPasswordMismatch'), 'error');
        return;
      }

      els.accountRecoverySubmitBtn.disabled = true;
      els.accountRecoverySubmitBtn.textContent = tr('accountWorking');
      try {
        await updatePassword(newPwd);
        els.accountRecoveryForm.reset();
        appState.account.mode = appState.account.user ? 'profile' : 'signin';
        setAccountMessage(
          appState.account.user ? els.accountSignedInMessage : els.accountAuthMessage,
          tr('accountPasswordUpdated'),
          'success'
        );
        showToast(tr('toastPasswordUpdated'));
      } catch (err) {
        setAccountMessage(els.accountRecoveryMessage, formatAuthError(err, appState.language), 'error');
      } finally {
        els.accountRecoverySubmitBtn.disabled = false;
        els.accountRecoverySubmitBtn.textContent = tr('accountBtnUpdatePassword');
        renderAccountUI();
      }
    });
  }

  if (els.accountSaveNameBtn && els.accountProfileNameInput) {
    els.accountSaveNameBtn.addEventListener('click', async () => {
      if (!appState.account.user) return;
      clearAllAccountMessages();
      const nextName = String(els.accountProfileNameInput.value || '').trim().slice(0, 40);
      els.accountSaveNameBtn.disabled = true;
      try {
        const updated = await updateDisplayName(appState.account.user.id, nextName);
        appState.account.displayName = updated?.display_name ?? nextName;
        setAccountMessage(els.accountSignedInMessage, tr('accountProfileSaved'), 'success');
        renderAccountUI();
      } catch (err) {
        setAccountMessage(els.accountSignedInMessage, formatAuthError(err, appState.language), 'error');
      } finally {
        els.accountSaveNameBtn.disabled = false;
      }
    });
  }

  if (els.accountSyncNowBtn) {
    els.accountSyncNowBtn.addEventListener('click', async () => {
      clearAllAccountMessages();
      if (!appState.account.user) return;
      els.accountSyncNowBtn.disabled = true;
      try {
        const ok = await pushCurrentStateToCloud({ quiet: false });
        if (ok) {
          await hydrateFromCloud({ isInitialSignIn: false, quiet: true });
        }
      } finally {
        els.accountSyncNowBtn.disabled = false;
      }
    });
  }

  if (els.accountSignOutBtn) {
    els.accountSignOutBtn.addEventListener('click', async () => {
      clearAllAccountMessages();
      els.accountSignOutBtn.disabled = true;
      try {
        if (cloudPushTimer) {
          await pushCurrentStateToCloud({ quiet: true });
        }
        await signOutAccount();
        clearTimeout(cloudPushTimer);
        cloudPushTimer = null;
        appState.account.user = null;
        appState.account.displayName = '';
        appState.account.syncState = 'offline';
        appState.account.revision = 0;
        appState.account.lastSyncedAt = null;
        appState.account.mode = 'signin';
        setSyncMeta({ userId: null, revision: 0, updatedAt: null, dirty: false });
        showToast(tr('toastSignedOut'));
      } catch (err) {
        setAccountMessage(els.accountSignedInMessage, formatAuthError(err, appState.language), 'error');
      } finally {
        els.accountSignOutBtn.disabled = false;
        renderAccountUI();
      }
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (!appState.account.user || !appState.account.available) return;
    if (document.visibilityState === 'hidden') {
      if (cloudPushTimer) {
        pushCurrentStateToCloud({ quiet: true });
      }
    } else if (document.visibilityState === 'visible') {
      checkCloudUpdatesIfStale();
    }
  });
}

async function init() {
  applyStaticTranslations();
  renderCatalogStatus();
  renderPlayerRows();
  renderSettingsUI();
  renderMatchLobby();
  renderAccountUI();
  wireEvents();

  const authCallbackPending = hasAuthCallbackParams();
  if (!authCallbackPending) {
    const initialPage = window.location.hash.replace(/^#\//, '');
    navigateTo(PAGES.includes(initialPage) ? initialPage : 'setup');
  }

  // Initialize Supabase auth (gracefully stays offline if SDK/network unavailable)
  try {
    const authInit = await initAuth({
      onAuthChange: (event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          appState.account.user = session?.user || appState.account.user;
          setAccountPopoverOpen(true, 'recovery');
          return;
        }
        if (event === 'SIGNED_OUT') {
          appState.account.user = null;
          appState.account.displayName = '';
          appState.account.syncState = 'offline';
          appState.account.mode = 'signin';
          renderAccountUI();
        }
      },
    });
    appState.account.available = authInit.available;
    if (authInit.recovery) {
      appState.account.user = authInit.session?.user || null;
      setAccountPopoverOpen(true, 'recovery');
    } else if (authInit.session?.user) {
      appState.account.user = authInit.session.user;
      appState.account.mode = 'profile';
      const meta = getSyncMeta();
      if (meta.userId === authInit.session.user.id) {
        appState.account.revision = meta.revision;
        appState.account.lastSyncedAt = meta.updatedAt;
      }
      renderAccountUI();
      hydrateFromCloud({ isInitialSignIn: true, quiet: true });
    } else {
      renderAccountUI();
    }
  } catch {
    appState.account.available = false;
    renderAccountUI();
  } finally {
    if (authCallbackPending) {
      navigateTo('setup');
    }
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
