/// <reference types="vite/client" />

/** Fecha y hora de compilación (vite.config.ts → define). */
declare const __APP_BUILD__: string;
/** Número de versión (package.json). */
declare const __APP_VERSION__: string;
/** Identificador único de la compilación (compara con /version.json). */
declare const __APP_ID_BUILD__: string;

interface ImportMetaEnv {
  readonly VITE_FIREBASE_API_KEY: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN: string;
  readonly VITE_FIREBASE_PROJECT_ID: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID: string;
  readonly VITE_FIREBASE_APP_ID: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
