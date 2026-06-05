import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://avowjxsrvcfpzcougayr.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: true,
    // Use implicit flow so provider_token (GitHub/GitLab OAuth token) is always
    // available in both the SIGNED_IN event and subsequent getSession() calls.
    flowType: 'implicit',
  },
});
