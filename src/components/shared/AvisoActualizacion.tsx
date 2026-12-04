import { useState } from 'react';
import { RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '../ui';
import { VERSION_ACTUAL, actualizarApp, useNuevaVersion } from '../../lib/actualizacion';

/**
 * Aviso de nueva versión publicada: tarjeta central al entrar (o al detectarla) con el botón «Actualizar app».
 * «Terminar lo que estoy haciendo» la reduce a una franja fija arriba (para no perder un texto sin guardar);
 * la franja no se puede cerrar: la única salida es actualizar.
 */
export function AvisoActualizacion() {
  const nueva = useNuevaVersion();
  const [minimizado, setMinimizado] = useState(false);
  if (!nueva) return null;

  const etiqueta = nueva.version ? `versión ${nueva.version}` : 'nueva versión';

  if (minimizado)
    return (
      <div role="status" className="fixed inset-x-0 top-0 z-[90] flex flex-wrap items-center justify-center gap-3 bg-brand px-4 py-2 text-sm font-semibold text-ink shadow-lg" style={{ paddingTop: 'calc(0.5rem + env(safe-area-inset-top, 0px))' }}>
        <Sparkles className="h-4 w-4" /> Hay una {etiqueta} de la app. Guarda lo que estás haciendo y actualiza.
        <button type="button" onClick={actualizarApp} className="inline-flex items-center gap-1.5 rounded-full bg-ink px-3 py-1 text-xs font-bold text-brand hover:opacity-90">
          <RefreshCw className="h-3.5 w-3.5" /> Actualizar app
        </button>
      </div>
    );

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="aviso-act-titulo">
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-surface shadow-2xl ring-1 ring-black/10">
        <div className="flex items-center gap-3 bg-panel px-5 py-4 text-white">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand text-ink"><Sparkles className="h-6 w-6" /></span>
          <div>
            <h2 id="aviso-act-titulo" className="text-lg font-bold leading-tight">Nueva {etiqueta}</h2>
            <p className="text-xs text-zinc-300">Estás usando la versión {VERSION_ACTUAL}</p>
          </div>
        </div>
        <div className="space-y-4 px-5 py-5">
          <p className="text-[15px] font-semibold text-zinc-900">Se ha realizado una mejora en la app. Actualiza para continuar.</p>
          {nueva.cambios.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-zinc-500">Novedades</p>
              <ul className="space-y-1.5 text-sm text-zinc-700">
                {nueva.cambios.slice(0, 6).map((c) => (
                  <li key={c} className="flex gap-2"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />{c}</li>
                ))}
              </ul>
            </div>
          )}
          <Button variant="primary" className="w-full justify-center py-3 text-base" icon={<RefreshCw className="h-5 w-5" />} onClick={actualizarApp} autoFocus>
            Actualizar app
          </Button>
          <button type="button" onClick={() => setMinimizado(true)} className="block w-full text-center text-xs font-semibold text-zinc-500 underline-offset-2 hover:text-zinc-800 hover:underline">
            Estoy escribiendo algo: déjame guardarlo primero
          </button>
        </div>
      </div>
    </div>
  );
}
