/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_ORG_KEYS?: string;
  readonly VITE_TEST_PHASE?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
