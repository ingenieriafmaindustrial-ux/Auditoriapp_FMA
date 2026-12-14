import { useState } from 'react';
import { CalendarCheck2, Pencil, Save, Trash2 } from 'lucide-react';
import { Alerta, Button, Card, ErrorList, Field, Input, Modal, Select, Textarea } from '../../../components/ui';
import { NivelBadge } from '../../../components/shared/Badges';
import { useData } from '../../../context/DataContext';
import { useUsuario } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { fmtFecha, hoyISO, sumarDiasHabiles } from '../../../lib/dates';
import { DIAS_HABILES_CORRECCION } from '../../../lib/constants';
import { cn, errorMensaje } from '../../../lib/utils';
import { validarVerificacion, estaCerrado } from '../../../domain/hallazgoReglas';
import { agregarVerificacion, editarVerificacion, eliminarVerificacion } from '../../../services/hallazgos';
import { marcarRealizado } from '../../../services/programa';
import { tipoDe } from '../../../domain/programa';
import { ventanaEficacia } from '../../../domain/eficacia';
import { esGestor } from '../../../domain/permisos';
import type { Hallazgo, ResultadoEficacia, Verificacion } from '../../../types';

export default function EficaciaTab({ h, editable, corregible = editable, terminar, onRegistrada }: {
  h: Hallazgo;
  editable: boolean;
  /** Permite corregir o eliminar verificaciones ya registradas (aunque el seguimiento esté cerrado). */
  corregible?: boolean;
  /** En el paso a paso: el botón dice «Guardar y terminar». */
  terminar?: boolean;
  onRegistrada?: (r: ResultadoEficacia) => void;
}) {
  const u = useUsuario();
  const notify = useToast();
  const { auditorias, hallazgos, programa, mapa } = useData();
  const [fecha, setFecha] = useState(hoyISO());
  const [resultado, setResultado] = useState<ResultadoEficacia | null>(null);
  const [analisis, setAnalisis] = useState('');
  const [auditoriaId, setAuditoriaId] = useState(h.auditoriaId);
  const [errores, setErrores] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [editando, setEditando] = useState<Verificacion | null>(null);
  const [errEdit, setErrEdit] = useState<string[]>([]);
  const puedeCorregir = (v: Verificacion) => corregible && (esGestor(u.rol) || v.creadoPor === u.id);

  const verifs = [...h.verificaciones].sort((a, b) => (a.creadoEn < b.creadoEn ? 1 : -1));
  const puedeVerificar = editable && !estaCerrado(h) && !(h.tipo === 'OM' && h.cierreSinAccion);
  // Medición de eficacia programada para el área en el año del hallazgo (Calendario)
  const revision = programa.find((p) => tipoDe(p) === 'eficacia' && !p.cancelado && p.areaId === h.areaId && p.anio === h.anio) ?? null;
  const opcionesAuditoria = auditorias.filter((a) => a.id === h.auditoriaId || (a.auditoriaAnteriorId === h.auditoriaId && a.estado !== 'anulada'));

  async function registrar() {
    const e = validarVerificacion(h, { fecha, analisis, resultado });
    if (!resultado) e.push('Seleccione el resultado: eficaz o no eficaz.');
    setErrores(e);
    if (e.length || !resultado) return;
    if (resultado === 'no_eficaz') {
      const msg = h.tipo === 'OM'
        ? 'La oportunidad de mejora se cerrará como NO EFICAZ (las OM no tienen plazo de corrección ni generan reincidencia). ¿Confirmas?'
        : h.estado === 'plazo_correccion'
        ? 'Segunda verificación NO EFICAZ dentro del plazo de corrección: el seguimiento se cerrará ahora y la NC quedará REINCIDENTE. ¿Confirmas?'
        : `El área tendrá ${DIAS_HABILES_CORRECCION} días hábiles para corregir (hasta el ${fmtFecha(sumarDiasHabiles(fecha, DIAS_HABILES_CORRECCION))}). Si al vencer no hay una verificación EFICAZ, se cerrará como NO EFICAZ y quedará REINCIDENTE. ¿Confirmas?`;
      if (!window.confirm(msg)) return;
    }
    setLoading(true);
    try {
      await agregarVerificacion(u, h.id, { fecha, resultado, analisis: analisis.trim(), auditoriaId, auditorId: u.auditorId });
      notify(resultado === 'eficaz' ? 'Verificación registrada: hallazgo tratado' : h.tipo === 'OM' ? 'OM cerrada como no eficaz' : h.estado === 'plazo_correccion' ? 'NO eficaz: seguimiento cerrado, NC reincidente' : `NO eficaz: plazo de corrección de ${DIAS_HABILES_CORRECCION} días hábiles`);
      setAnalisis('');
      setResultado(null);
      onRegistrada?.(resultado);
      // Si con esta verificación el área no deja hallazgos sin revisar en la ventana, la revisión programada queda realizada
      if (revision && !revision.realizadoEn && esGestor(u.rol)) {
        const desde = ventanaEficacia(h.anio).desde;
        const faltan = hallazgos.filter((x) => x.id !== h.id && x.areaId === h.areaId && x.anio === h.anio && !x.anulado && !estaCerrado(x) && !x.verificaciones.some((v) => v.fecha >= desde));
        if (!faltan.length) await marcarRealizado(revision, fecha).then(() => notify('Medición de eficacia del área marcada como realizada')).catch(() => undefined);
      }
    } catch (err) {
      setErrores([errorMensaje(err)]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 text-sm text-zinc-600">Nivel de importancia del hallazgo: <NivelBadge nivel={h.nivel} /></p>

      {puedeVerificar && (
        <Card title="Registrar verificación de eficacia">
          <p className="mb-3 flex items-center gap-2 text-xs text-zinc-600">
            <CalendarCheck2 className="h-4 w-4 text-zinc-500" />
            {revision ? (
              <span>Revisión programada del área: <b>{new Date(`${revision.fecha}T12:00:00`).toLocaleDateString('es-CL', { weekday: 'long' })} {fmtFecha(revision.fecha)}{revision.hora ? ` · ${revision.hora} h` : ''}{revision.modalidad === 'online' ? ' · On-line' : ''}</b> · {mapa.auditores[revision.auditorLiderId]?.nombre ?? '—'}{revision.realizadoEn ? ' · realizada' : ''}</span>
            ) : (
              <span>El área aún no tiene medición de eficacia programada (Calendario → Programar eficacia).</span>
            )}
          </p>
          {h.acciones.some((a) => !a.implementada) && <div className="mb-3"><Alerta tipo="info">Hay acciones que el área aún no marca como implementadas. Puedes verificar igual: registra en el análisis lo que constataste en terreno.</Alerta></div>}
          {h.acciones.length === 0 && <div className="mb-3"><Alerta tipo="warn">El área no registró acciones: solo puedes registrar <b>NO EFICAZ</b>. {h.tipo === 'NC' ? <>Se abrirá el plazo de corrección y, si al vencer no hay solución, se cerrará como <b>sin tratamiento</b>.</> : <>La OM se cerrará como <b>sin tratamiento</b>.</>}</Alerta></div>}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Fecha de verificación">
              <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
            </Field>
            <Field label="Verificado en auditoría">
              <Select value={auditoriaId} onChange={(e) => setAuditoriaId(e.target.value)} options={opcionesAuditoria.map((a) => ({ value: a.id, label: a.codigo }))} />
            </Field>
            <Field label="Resultado">
              <div className="grid grid-cols-2 gap-1.5">
                {(['eficaz', 'no_eficaz'] as ResultadoEficacia[]).map((r) => (
                  <button key={r} type="button" onClick={() => setResultado(r)} className={cn('rounded-md border px-2 py-2 text-xs font-bold', resultado === r ? (r === 'eficaz' ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-red-600 bg-red-600 text-white') : 'border-zinc-200 text-zinc-500')}>
                    {r === 'eficaz' ? 'EFICAZ' : 'NO EFICAZ'}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Análisis de eficacia" className="sm:col-span-3" hint="Qué impacto han tenido las acciones: evidencia de que el problema no se repite.">
              <Textarea rows={4} value={analisis} onChange={(e) => setAnalisis(e.target.value)} />
            </Field>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <ErrorList errores={errores} />
            <Button variant="primary" icon={<Save className="h-4 w-4" />} loading={loading} onClick={registrar} className="ml-auto">{terminar ? 'Guardar y terminar' : 'Registrar verificación'}</Button>
          </div>
        </Card>
      )}

      <Card title={`Historial de verificaciones (${verifs.length})`}>
        {verifs.length === 0 ? (
          <p className="text-sm text-zinc-500">Aún no se ha verificado la eficacia.</p>
        ) : (
          <ul className="space-y-3">
            {verifs.map((v) => (
              <li key={v.id} className={cn('rounded-lg border-l-4 bg-zinc-50 p-3', v.resultado === 'eficaz' ? 'border-emerald-600' : 'border-red-600')}>
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <b className={v.resultado === 'eficaz' ? 'text-emerald-700' : 'text-red-700'}>{v.resultado === 'eficaz' ? 'EFICAZ' : 'NO EFICAZ'}</b>
                  <span>{fmtFecha(v.fecha)}</span>
                  {v.auditoriaId && <span>· Auditoría {mapa.auditorias[v.auditoriaId]?.codigo}</span>}
                  {v.auditorId && <span>· {mapa.auditores[v.auditorId]?.nombre}</span>}
                  {puedeCorregir(v) && (
                    <span className="ml-auto flex">
                      <button type="button" aria-label="Editar verificación" title="Editar" className="p-1.5 text-zinc-500 hover:text-zinc-900" onClick={() => { setErrEdit([]); setEditando({ ...v }); }}><Pencil className="h-4 w-4" /></button>
                      <button type="button" aria-label="Eliminar verificación" title="Eliminar" className="p-1.5 text-zinc-400 hover:text-red-600" onClick={() => confirm('¿Eliminar esta verificación? El estado del hallazgo se recalculará.') && eliminarVerificacion(u, h.id, v.id).then(() => notify('Verificación eliminada')).catch((e) => notify(errorMensaje(e), 'error'))}><Trash2 className="h-4 w-4" /></button>
                    </span>
                  )}
                </div>
                <p className="mt-1 whitespace-pre-line text-sm">{v.analisis}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal
        open={!!editando}
        onClose={() => setEditando(null)}
        title="Editar verificación de eficacia"
        footer={
          <>
            <Button onClick={() => setEditando(null)}>Cancelar</Button>
            <Button variant="primary" icon={<Save className="h-4 w-4" />} onClick={async () => {
              if (!editando) return;
              const e = validarVerificacion({ ...h, acciones: h.acciones }, { fecha: editando.fecha, analisis: editando.analisis, resultado: editando.resultado });
              setErrEdit(e);
              if (e.length) return;
              try {
                await editarVerificacion(u, h.id, editando.id, { fecha: editando.fecha, resultado: editando.resultado, analisis: editando.analisis.trim() });
                notify('Verificación corregida');
                setEditando(null);
              } catch (err) { setErrEdit([errorMensaje(err)]); }
            }}>Guardar cambios</Button>
          </>
        }
      >
        {editando && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Fecha de verificación">
                <Input type="date" value={editando.fecha} onChange={(e) => setEditando({ ...editando, fecha: e.target.value })} />
              </Field>
              <Field label="Resultado">
                <div className="grid grid-cols-2 gap-1.5">
                  {(['eficaz', 'no_eficaz'] as ResultadoEficacia[]).map((r) => (
                    <button key={r} type="button" onClick={() => setEditando({ ...editando, resultado: r })} className={cn('rounded-md border px-2 py-2 text-xs font-bold', editando.resultado === r ? (r === 'eficaz' ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-red-600 bg-red-600 text-white') : 'border-zinc-200 text-zinc-500')}>
                      {r === 'eficaz' ? 'EFICAZ' : 'NO EFICAZ'}
                    </button>
                  ))}
                </div>
              </Field>
            </div>
            <Field label="Análisis de eficacia">
              <Textarea rows={4} value={editando.analisis} onChange={(e) => setEditando({ ...editando, analisis: e.target.value })} />
            </Field>
            <p className="text-xs text-zinc-500">El cambio queda en el historial del hallazgo y el estado se recalcula.</p>
            <ErrorList errores={errEdit} />
          </div>
        )}
      </Modal>
    </div>
  );
}
