import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../config/supabaseConfig.js';
import { isPayloadWithinLimit, sanitizeNamespace } from '../state/store.js';

let cachedClient = null;
let authSubscription = null;

export function isCloudConfigured() {
  return Boolean(
    SUPABASE_URL &&
    SUPABASE_PUBLISHABLE_KEY &&
    SUPABASE_URL.startsWith('https://') &&
    SUPABASE_PUBLISHABLE_KEY.startsWith('sb_publishable_')
  );
}

export function getClient() {
  if (cachedClient) return cachedClient;
  if (!isCloudConfigured()) return null;
  const sdk = typeof window !== 'undefined' ? window.supabase : null;
  if (!sdk || typeof sdk.createClient !== 'function') return null;

  cachedClient = sdk.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: true,
      persistSession: true,
      autoRefreshToken: true,
      storageKey: 'riftforge_sb_auth_v1',
    },
  });
  return cachedClient;
}

export function isAvailable() {
  return Boolean(getClient());
}

export function getAuthRedirectUrl() {
  if (typeof window === 'undefined' || !window.location) return undefined;
  return `${window.location.origin}${window.location.pathname}`;
}

export function hasAuthCallbackParams() {
  if (typeof window === 'undefined' || !window.location) return false;
  const search = new URLSearchParams(window.location.search || '');
  if (search.has('code') || search.has('error') || search.has('error_description')) {
    return true;
  }
  const hash = window.location.hash || '';
  return (
    hash.includes('access_token=') ||
    hash.includes('refresh_token=') ||
    hash.includes('type=recovery') ||
    hash.includes('error_description=')
  );
}

function cleanAuthUrlParams() {
  if (typeof window === 'undefined' || !window.history || !window.location) return;
  try {
    const url = new URL(window.location.href);
    let mutated = false;
    for (const key of ['code', 'error', 'error_code', 'error_description', 'type']) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        mutated = true;
      }
    }
    const cleanHash =
      url.hash &&
      (url.hash.includes('access_token=') ||
        url.hash.includes('refresh_token=') ||
        url.hash.includes('type=recovery') ||
        url.hash.includes('error_description='))
        ? ''
        : url.hash;
    if (cleanHash !== url.hash) {
      url.hash = cleanHash;
      mutated = true;
    }
    if (mutated) {
      window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {
    // Ignore history API errors in restricted environments
  }
}

export async function initAuth({ onAuthChange } = {}) {
  const client = getClient();
  if (!client) {
    return { available: false, session: null, recovery: false };
  }

  let recoveryDetected = false;

  if (authSubscription) {
    authSubscription.unsubscribe();
    authSubscription = null;
  }

  const { data: subData } = client.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      recoveryDetected = true;
    }
    if (event === 'SIGNED_IN' || event === 'PASSWORD_RECOVERY' || event === 'INITIAL_SESSION') {
      cleanAuthUrlParams();
    }
    if (typeof onAuthChange === 'function') {
      onAuthChange(event, session);
    }
  });
  authSubscription = subData?.subscription || null;

  const { data, error } = await client.auth.getSession();
  if (!error) {
    cleanAuthUrlParams();
  }

  return {
    available: true,
    session: data?.session || null,
    recovery: recoveryDetected,
    error: error || null,
  };
}

export async function signInWithPassword(email, password) {
  const client = getClient();
  if (!client) throw new Error('CLOUD_UNAVAILABLE');
  const { data, error } = await client.auth.signInWithPassword({
    email: String(email || '').trim().toLowerCase(),
    password: String(password || ''),
  });
  if (error) throw error;
  return data;
}

export async function signUpWithPassword(email, password, displayName = '') {
  const client = getClient();
  if (!client) throw new Error('CLOUD_UNAVAILABLE');
  const cleanName = String(displayName || '').trim().slice(0, 40);
  const { data, error } = await client.auth.signUp({
    email: String(email || '').trim().toLowerCase(),
    password: String(password || ''),
    options: {
      emailRedirectTo: getAuthRedirectUrl(),
      data: cleanName ? { display_name: cleanName } : undefined,
    },
  });
  if (error) throw error;
  return data;
}

export async function requestPasswordReset(email) {
  const client = getClient();
  if (!client) throw new Error('CLOUD_UNAVAILABLE');
  const { data, error } = await client.auth.resetPasswordForEmail(
    String(email || '').trim().toLowerCase(),
    { redirectTo: getAuthRedirectUrl() }
  );
  if (error) throw error;
  return data;
}

export async function updatePassword(newPassword) {
  const client = getClient();
  if (!client) throw new Error('CLOUD_UNAVAILABLE');
  const { data, error } = await client.auth.updateUser({
    password: String(newPassword || ''),
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const client = getClient();
  if (!client) return;
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function fetchProfile(userId) {
  const client = getClient();
  if (!client || !userId) return null;
  const { data, error } = await client
    .from('profiles')
    .select('id, display_name, updated_at')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function updateDisplayName(userId, displayName) {
  const client = getClient();
  if (!client || !userId) throw new Error('CLOUD_UNAVAILABLE');
  const cleanName = String(displayName || '').trim().slice(0, 40);
  const { data, error } = await client
    .from('profiles')
    .upsert({ id: userId, display_name: cleanName }, { onConflict: 'id' })
    .select('id, display_name, updated_at')
    .single();
  if (error) throw error;
  return data;
}

export async function fetchCloudSession(userId) {
  const client = getClient();
  if (!client || !userId) return null;
  const { data, error } = await client
    .from('user_sessions')
    .select('active_namespace, payload, schema_version, revision, updated_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

export async function pushCloudSession(userId, snapshot) {
  const client = getClient();
  if (!client || !userId) throw new Error('CLOUD_UNAVAILABLE');
  if (!isPayloadWithinLimit(snapshot)) {
    throw new Error('PAYLOAD_TOO_LARGE');
  }
  const activeNs = sanitizeNamespace(snapshot?.activeNamespace);
  const { data, error } = await client
    .from('user_sessions')
    .upsert(
      {
        user_id: userId,
        active_namespace: activeNs,
        payload: snapshot,
        schema_version: 1,
      },
      { onConflict: 'user_id' }
    )
    .select('revision, updated_at')
    .single();
  if (error) throw error;
  return data;
}

export function formatAuthError(err, lang = 'en') {
  const isIt = lang === 'it';
  const msg = String(err?.message || err || '').toLowerCase();
  const code = String(err?.code || '').toLowerCase();

  if (msg.includes('cloud_unavailable') || msg.includes('failed to fetch') || msg.includes('network')) {
    return isIt
      ? 'Servizio cloud non raggiungibile al momento. Puoi continuare offline.'
      : 'Cloud sync is currently unreachable. You can keep using Rift Forge offline.';
  }
  if (msg.includes('payload_too_large')) {
    return isIt
      ? 'La sessione supera il limite massimo di 480 KB per la sincronizzazione.'
      : 'Session exceeds the 480 KB cloud sync size limit.';
  }
  if (msg.includes('rate limit') || code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || code === 'p0001') {
    return isIt
      ? 'Troppi tentativi in poco tempo. Attendi un minuto e riprova.'
      : 'Too many requests. Please wait a moment and try again.';
  }
  if (msg.includes('invalid login credentials') || code === 'invalid_credentials') {
    return isIt
      ? 'Email o password non validi.'
      : 'Invalid email or password.';
  }
  if (msg.includes('email not confirmed') || code === 'email_not_confirmed') {
    return isIt
      ? 'Conferma prima il tuo indirizzo email dal link che ti abbiamo inviato.'
      : 'Please confirm your email address using the link we sent before signing in.';
  }
  if (msg.includes('user already registered') || code === 'user_already_exists') {
    return isIt
      ? 'Esiste già un account con questa email. Prova ad accedere.'
      : 'An account with this email already exists. Try signing in instead.';
  }
  if (msg.includes('password') && (msg.includes('weak') || msg.includes('least') || msg.includes('short'))) {
    return isIt
      ? 'La password deve avere almeno 8 caratteri.'
      : 'Password must be at least 8 characters long.';
  }
  if (msg.includes('same password') || code === 'same_password') {
    return isIt
      ? 'Scegli una nuova password diversa da quella precedente.'
      : 'Please choose a new password different from your current one.';
  }
  return isIt
    ? 'Operazione non riuscita. Verifica i dati e riprova.'
    : 'Action could not be completed. Please check your details and try again.';
}
