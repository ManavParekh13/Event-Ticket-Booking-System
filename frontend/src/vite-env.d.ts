/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API origin for production builds; empty in development where Vite proxies /api. */
  readonly VITE_API_URL?: string;
}
