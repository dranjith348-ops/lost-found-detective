import { createClient } from '@supabase/supabase-js';

// Only the public anon key lives in the browser. All privileged work happens on the backend.
export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL ?? 'http://localhost:54321',
  import.meta.env.VITE_SUPABASE_ANON_KEY ?? 'anon-key-not-set',
);
