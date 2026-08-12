import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://avowjxsrvcfpzcougayr.supabase.co';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF2b3dqeHNydmNmcHpjb3VnYXlyIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MDM3OTE4OCwiZXhwIjoyMDk1OTU1MTg4fQ.brZwTPZ7Tw0OfIMVDBWurSZpbQmPT7JxZBOGS5-szvI';

if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_ANON_KEY) {
  console.warn('VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is not set in Client/.env. Falling back to default configuration.');
}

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
