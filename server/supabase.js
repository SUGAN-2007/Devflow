import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || 'https://avowjxsrvcfpzcougayr.supabase.co';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseKey) {
  console.warn('WARNING: SUPABASE_SERVICE_ROLE_KEY is not set in process.env!');
}

export const supabase = createClient(supabaseUrl, supabaseKey || '');
