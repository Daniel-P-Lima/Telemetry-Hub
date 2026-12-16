/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the API as the browser sees it (see .env.example). */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
