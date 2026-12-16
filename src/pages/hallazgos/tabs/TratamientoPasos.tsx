import { useCallback, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CheckCircle2, Hourglass, RotateCcw, XCircle } from 'lucide-react';
import { reabrirOM } from '../../../services/hallazgos';
import { useUsuario } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { errorMensaje } from '../../../lib/utils';
import { Button } from '../../../components/ui';
import { cn } from '../../../lib/utils';
import TratamientoTab from './TratamientoTab';
import EficaciaTab from './EficaciaTab';
import type { Hallazgo } from '../../../types';
import { cerradoSinEficacia, estaCerrado, plazoCorreccion, ultimaVerificacion } from '../../../domain/hallazgoReglas';
import { AvisoReincidenciaBoton } from '../../../components/shared/AvisoReincidenciaBoton';
import { diasHabilesHasta, fmtFecha, fmtFechaHora } from '../../../lib/dates';
import { DIAS_HABILES_CORRECCION } from '../../../lib/constants';

type Paso = 1 | 2 | 3;

/**
 * Tratamiento del hallazgo paso a paso:
 * 1) corrección + causa raíz → guardar · 2) acciones correctivas → guardar · 3) verificación de eficacia → guardar y terminar.
 */
export default function TratamientoPasos({ h, editable, corregible = editable }: { h: Hallazgo; editable: boolean; /** Corregir verificaciones ya registradas. */ corregible?: boolean }) {
  const u = useUsuario();
  const notify = useToast();
  const nc = h.tipo === 'NC';
  const baseOk = !!h.correccion.trim() && !!h.analisisCausa?.causaRaiz?.trim();
  const accionesOk = h.acciones.length > 0 || (!nc && !!h.cierreSinAccion);
  const terminado = estaCerrado(h);
  const enPlazo = h.estado === 'plazo_correccion';
  const plazo = enPlazo ? plazoCorreccion(h) : null;
  const ultV = ultimaVerificacion(h);
  const accionNuevaEnPlazo = enPlazo && !!ultV && h.acciones.some((a) => a.creadoEn > ultV.creadoEn);

  // Se puede avanzar con los datos ya guardados (o libremente si solo se consulta)
  const puede: Record<Paso, boolean> = {
    1: true,
    2: !editable || !nc || baseOk || h.acciones.length > 0,
    // La verificación siempre está disponible: si el área no hizo nada, se marca NO EFICAZ (sin tratamiento)
    3: true,
  };
  const inicial: Paso = terminado ? 3 : enPlazo ? (accionNuevaEnPlazo ? 3 : 2) : !baseOk && nc && !h.acciones.length ? 1 : !accionesOk ? 2 : 3;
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
        : paso === 2 && !accionesOk ? 'Agrega al menos una acción correctiva antes de verificar (si el área no hizo nada, puedes ir igual al paso 3).'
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

      {enPlazo && plazo && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <Hourglass className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <b>En plazo de corrección</b> hasta el <b>{fmtFecha(plazo)}</b> ({diasHabilesHasta(plazo)} día(s) hábil(es) restante(s) de {DIAS_HABILES_CORRECCION}).
            {' '}{accionNuevaEnPlazo ? 'El área ya registró una nueva acción: verifica de nuevo en el paso 3.' : 'El área debe registrar una nueva acción correctiva (paso 2) y luego se verifica de nuevo (paso 3).'}
            {' '}Si vence sin verificación EFICAZ, se cierra como NO EFICAZ y queda <b>reincidente</b>.
            <span className="mt-2 flex flex-wrap items-center gap-2">
              <AvisoReincidenciaBoton h={h} size="sm" modo="plazo" />
              <span className="text-xs">Envíala al área para dejar constancia del plazo.</span>
            </span>
          </span>
        </div>
      )}

      {terminado && corregible && <p className="rounded-lg bg-zinc-100 px-3 py-2 text-xs text-zinc-600">Seguimiento cerrado: igual puedes corregirlo. Para editar, abre el paso 1 (corrección y causa raíz) o el paso 2 (acciones) en los botones de arriba; las verificaciones se editan con el lápiz del historial. Cada cambio queda en el historial y el estado se recalcula.</p>}
      {paso === 1 && <TratamientoTab h={h} editable={corregible} vista="base" onDirty={onDirty} />}
      {paso === 2 && <TratamientoTab h={h} editable={corregible} vista="acciones" onDirty={onDirty} />}
      {paso === 3 && (
        <>
          {(terminado || recienTerminado) && (h.estado === 'tratada' || (recienTerminado && !cerradoSinEficacia(h)) ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{ultimaVerificacion(h)?.resultado === 'eficaz' || recienTerminado
                ? <>Seguimiento cerrado: la verificación fue <b>EFICAZ</b> y el hallazgo quedó tratado.</>
                : <>Hallazgo histórico importado: figura como tratado, sin verificación de eficacia registrada en la app.</>}</span>
            </div>
          ) : !nc && h.cierreSinAccion ? (
            <div className="flex items-center gap-2 rounded-lg border border-zinc-300 bg-zinc-100 px-3 py-2 text-sm text-zinc-700">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>
                OM cerrada <b>SIN TRATAMIENTO</b> por decisión del área (registrada por {h.cierreSinAccion.usuarioNombre}): {h.cierreSinAccion.motivo}. No cuenta como eficaz.
                {corregible && (
                  <span className="mt-2 block">
                    <Button size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => reabrirOM(u, h.id).then(() => { notify('OM reabierta: ya puedes editarla'); setPaso(2); }).catch((e) => notify(errorMensaje(e), 'error'))}>Reabrir para editar</Button>
                  </span>
                )}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
              <XCircle className="h-4 w-4 shrink-0" />
              <span>
                Seguimiento cerrado como <b>{h.estado === 'sin_tratamiento' ? 'SIN TRATAMIENTO' : 'NO EFICAZ'}</b>
                {h.estado === 'sin_tratamiento' ? ' (el área no registró acciones)' : ' (las acciones no eliminaron la causa)'}.
                {nc ? (
                  <>
                    {' '}La NC queda <b>REINCIDENTE</b>: envía el aviso al área y en la próxima auditoría se levanta una NC con la cláusula 10.2.
                    <span className="mt-2 flex flex-wrap items-center gap-2">
                      <AvisoReincidenciaBoton h={h} size="sm" />
                      {h.avisoReincidencia && <span className="text-xs">Aviso descargado por {h.avisoReincidencia.usuarioNombre} · {fmtFechaHora(h.avisoReincidencia.fecha)}</span>}
                    </span>
                  </>
                ) : (
                  <> Al ser una oportunidad de mejora, no tiene plazo de corrección ni genera reincidencia.</>
                )}
              </span>
            </div>
          ))}
          <EficaciaTab
            h={h}
            editable={editable}
            corregible={corregible}
            terminar
            onRegistrada={(r) => {
              if (r === 'eficaz') setRecienTerminado(true);
              else if (!enPlazo && nc) setPaso(2); // NC, 1ª NO EFICAZ: se abre el plazo de corrección → el área define una nueva acción
            }}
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
