// Public Supabase client configuration for Rift Forge.
//
// SECURITY NOTE:
// Only the public Project URL and the modern Publishable API Key (sb_publishable_...)
// belong in client-side browser code. Publishable keys are intentionally public and
// cannot bypass Postgres Row-Level Security (RLS) or least-privilege table grants.
// NEVER place a secret key (sb_secret_...), legacy service_role key, database password,
// or management token in this repository.

export const SUPABASE_URL = 'https://oxtdnshpegomtxvkqfws.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_sWHSBkW0JMF1A_Cj3kzOtg_HrA94aWV';
