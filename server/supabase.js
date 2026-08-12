import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || 'https://avowjxsrvcfpzcougayr.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImF2b3dqeHNydmNmcHpjb3VnYXlyIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MDM3OTE4OCwiZXhwIjoyMDk1OTU1MTg4fQ.brZwTPZ7Tw0OfIMVDBWurSZpbQmPT7JxZBOGS5-szvI';

export const supabase = createClient(supabaseUrl, supabaseKey);
