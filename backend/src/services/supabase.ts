import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { config } from '../config';

let admin: SupabaseClient | null = null;

/** Service-role client. Server-side only; never exposed to the browser. */
export function db(): SupabaseClient {
  if (!admin) {
    admin = createClient(config.supabaseUrl(), config.supabaseServiceKey(), {
      auth: { persistSession: false },
    });
  }
  return admin;
}
