// Secrets come from environment variables. On Cloud Run, mount them from
// Secret Manager with --set-secrets (see README). Nothing is hard-coded.
function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required environment variable: ${name}`);
  return v;
}

export const config = {
  port: Number(process.env.PORT ?? 8080),
  supabaseUrl: () => required('SUPABASE_URL'),
  supabaseServiceKey: () => required('SUPABASE_SERVICE_ROLE_KEY'),
  geminiApiKey: () => process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-2.0-flash',
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  demoMode: process.env.DEMO_MODE === 'true',
};
