/// <reference types="vite/client" />

/*
 * Vite's own ambient types, so `import.meta.env` is typed rather than `any`.
 * Declared narrowly: VITE_AGENT_URL is the one variable this app is allowed to
 * read, because it is the one that is not a secret. Adding a key here is the
 * moment to ask whether it belongs in a browser bundle at all.
 */
interface ImportMetaEnv {
  readonly VITE_AGENT_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
