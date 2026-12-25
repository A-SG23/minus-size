/// <reference types="vite/client" />

/*
 * Vite's own ambient types, so `import.meta.env` is typed rather than `any`.
 * Declared narrowly: only values that are public by design belong here. Adding
 * a key here is the moment to ask whether it belongs in a browser bundle at all.
 *
 *   VITE_AGENT_URL                  the agent's public address
 *   VITE_SUPABASE_URL               the Supabase project's public address
 *   VITE_SUPABASE_PUBLISHABLE_KEY   the publishable (anon) key, limited by RLS.
 *                                   NEVER the service-role or secret key.
 */
interface ImportMetaEnv {
  readonly VITE_AGENT_URL?: string
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
