import { useCallback, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '../../../components/ui';
import { cn } from '../../../lib/utils';
import TratamientoTab from './TratamientoTab';
import EficaciaTab from './EficaciaTab';
import type { Hallazgo } from '../../../types';
import { estaCerrado } from '../../../domain/hallazgoReglas';

type Paso = 1 | 2 | 3;

/**
 * Tratamiento del hallazgo paso a paso:
 * 1) corrección + causa raíz → guardar · 2) acciones correctivas → guardar · 3) verificación de eficacia → guardar y terminar.
 */
export default function TratamientoPasos({ h, editable }: { h: Hallazgo; editable: boolean }) {
  const nc = h.tipo === 'NC';
  const baseOk = !!h.correccion.trim() && !!h.analisisCausa?.causaRaiz?.trim();
  const accionesOk = h.acciones.length > 0 || (!nc && !!h.cierreSinAccion);
  const terminado = estaCerrado(h);

  // Se puede avanzar con los datos ya guardados (o libremente si solo se consulta)
  const puede: Record<Paso, boolean> = {
    1: true,
    2: !editable || !nc || baseOk || h.acciones.length > 0,
    3: !editable || accionesOk || h.verificaciones.length > 0,
  };
  const inicial: Paso = terminado ? 3 : !baseOk && nc && !h.acciones.length ? 1 : !accionesOk ? 2 : 3;
  const [paso, setPaso] = useState<Paso>(inicial);
  const [dirty, setDirty] = useState(false);
  const [recienTerminado, setRecienTerminado] = useState(false);
  const onDirty = useCallback((d: boolean) => setDirty(d), []);

  const pasos: { n: Paso; titulo: string; ok: boolean }[] = [
    { n: 1, titulo: nc ? 'Corrección y causa raíz' : 'Respuesta del área', ok: baseOk },
    { n: 2, titulo: nc ? 'Acciones correctivas' : 'Acciones de mejora', ok: accionesOk },
    { n: 3, titulo: 'Verificación de eficacia', ok: terminado },
  ];
  const ir = (n: Paso) => { if (puede[n] && !dirty) setPaso(n); };
  const siguiente = (paso + 1) as Paso;
  const motivoBloqueo =
    dirty ? 'Guarda los cambios (botón Guardar) para continuar.'
      : paso === 1 && !puede[2] ? 'Guarda la corrección y la causa raíz para pasar a las acciones correctivas.'
        : paso === 2 && !puede[3] ? 'Agrega al menos una acción correctiva para pasar a la verificación de eficacia.'
          : null;

  return (
    <div className="space-y-4">
      {/* Indicador de pasos */}
      <ol className="grid grid-cols-3 gap-2" aria-label="Pasos del tratamiento">
        {pasos.map((p) => {
          const actual = p.n === paso;
          const habil = puede[p.n] && !dirty;
          return (
            <li key={p.n}>
              <button
                type="button"
                onClick={() => ir(p.n)}
                disabled={!habil && !actual}
                aria-current={actual ? 'step' : undefined}
                className={cn(
                  'flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors disabled:cursor-not-allowed',
                  actual ? 'border-panel bg-panel text-white shadow-sm' : p.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100' : 'border-zinc-200 bg-surface text-zinc-500 hover:bg-zinc-50 disabled:opacity-60',
                )}
              >
                <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold', actual ? 'bg-white text-panel' : p.ok ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-600')}>
                  {p.ok && !actual ? <Check className="h-3.5 w-3.5" /> : p.n}
                </span>
                <span className="min-w-0 text-xs font-semibold leading-tight sm:text-sm">{p.titulo}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {paso === 1 && <TratamientoTab h={h} editable={editable} vista="base" onDirty={onDirty} />}
      {paso === 2 && <TratamientoTab h={h} editable={editable} vista="acciones" onDirty={onDirty} />}
      {paso === 3 && (
        <>
          {(terminado || recienTerminado) && (h.estado === 'tratada' || (recienTerminado && !terminado) ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> <span>Seguimiento cerrado: la verificación fue <b>EFICAZ</b> y el hallazgo quedó tratado.</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>
                Seguimiento cerrado como <b>{h.estado === 'sin_tratamiento' ? 'SIN TRATAMIENTO' : 'NO EFICAZ'}</b>
                {h.estado === 'sin_tratamiento' ? ' (el área no registró acciones)' : ' (las acciones no eliminaron la causa)'}.
                Queda pendiente para la próxima auditoría del área; si persiste, levanta una NC nueva con la cláusula 10.2.
              </span>
            </div>
          ))}
          <EficaciaTab
            h={h}
            editable={editable}
            terminar
            onRegistrada={(r) => { if (r === 'eficaz') setRecienTerminado(true); }}
          />
        </>
      )}

      {/* Navegación */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3">
        {paso > 1 ? (
          <Button icon={<ArrowLeft className="h-4 w-4" />} disabled={dirty} onClick={() => ir((paso - 1) as Paso)}>Anterior</Button>
        ) : <span />}
        {paso < 3 && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {motivoBloqueo && editable && <span className="text-xs text-zinc-500">{motivoBloqueo}</span>}
            <Button variant="primary" disabled={!puede[siguiente] || dirty} onClick={() => ir(siguiente)}>
              Siguiente: {pasos[paso].titulo} <ArrowRight className="ml-1 inline h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
