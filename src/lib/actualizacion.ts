// Detecta cuando hay una versión nueva publicada en Netlify y la expone a la interfaz.
// Compara el identificador de esta compilación con /version.json (lo genera vite.config.ts).
// Revisa al entrar, cada 5 minutos y cada vez que la app vuelve a primer plano.
import { useSyncExternalStore } from 'react';

export interface VersionPublicada {
  version: string;
  id: string;
  build: string;
  cambios: string[];
}

export const VERSION_ACTUAL = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
const ID_ACTUAL = typeof __APP_ID_BUILD__ === 'string' ? __APP_ID_BUILD__ : 'dev';
const CADA_MS = 5 * 60_000;

let nueva: VersionPublicada | null = null;
const oyentes = new Set<() => void>();
const avisar = () => oyentes.forEach((f) => f());

export async function revisarVersion(): Promise<VersionPublicada | null> {
  if (!import.meta.env.PROD || nueva) return nueva;
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return null;
    const v = (await r.json()) as VersionPublicada;
    if (v?.id && v.id !== ID_ACTUAL) {
      nueva = { ...v, cambios: Array.isArray(v.cambios) ? v.cambios : [] };
      avisar();
    }
  } catch {
    /* sin conexión: se reintenta en la próxima revisión */
  }
  return nueva;
}

/** Fuerza el aviso (p. ej. cuando falla la carga de una pantalla porque sus archivos ya no existen tras publicar). */
function marcarDesconocida() {
  if (nueva) return;
  nueva = { version: '', id: 'desconocida', build: '', cambios: [] };
  avisar();
}

/** Recarga la app trayendo la versión nueva. */
export function actualizarApp() {
  window.location.reload();
}

if (typeof window !== 'undefined' && import.meta.env.PROD) {
  void revisarVersion();
  window.setInterval(() => void revisarVersion(), CADA_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void revisarVersion(); });
  window.addEventListener('focus', () => void revisarVersion());
  // Tras una publicación, las pantallas aún no abiertas pueden apuntar a archivos que ya no existen
  window.addEventListener('vite:preloadError', (e) => {
    e.preventDefault();
    marcarDesconocida();
    void revisarVersion();
  });
}

export function useNuevaVersion(): VersionPublicada | null {
  return useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    () => nueva,
    () => null,
  );
}
