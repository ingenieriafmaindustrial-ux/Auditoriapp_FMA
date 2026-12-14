import { useEffect, useMemo, useState } from 'react';
import { FileWarning } from 'lucide-react';
import { Button, EmptyState, Modal } from '../../components/ui';
import { useData } from '../../context/DataContext';
import { useUsuario } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { fmtFecha } from '../../lib/dates';
import { errorMensaje } from '../../lib/utils';
import { cerradoSinEficacia, plazoCorreccionCerrado } from '../../domain/hallazgoReglas';
import { descargarAvisos } from '../../services/avisoReincidencia';
import type { Hallazgo } from '../../types';

/** Junta varias NC reincidentes en un solo Word: una carta por área, cada una en su página. */
export function AvisosReincidenciaModal({ open, onClose, anio }: { open: boolean; onClose: () => void; anio: number | null }) {
  const u = useUsuario();
  const notify = useToast();
  const { hallazgos, mapa } = useData();
  const [sel, setSel] = useState<string[]>([]);
  const [cargando, setCargando] = useState(false);

  const lista = useMemo(
    () => hallazgos.filter((h) => !h.anulado && !h.historico && cerradoSinEficacia(h) && (anio === null || h.anio === anio)),
    [hallazgos, anio],
  );
  const grupos = useMemo(() => {
    const m = new Map<string, Hallazgo[]>();
    lista.forEach((h) => m.set(h.areaId, [...(m.get(h.areaId) ?? []), h]));
    return [...m.entries()]
      .map(([areaId, hs]) => ({ areaId, hs: hs.sort((a, b) => a.correlativo - b.correlativo) }))
      .sort((a, b) => (mapa.areas[a.areaId]?.nombre ?? '').localeCompare(mapa.areas[b.areaId]?.nombre ?? '', 'es'));
  }, [lista, mapa.areas]);

  // Por defecto: las que aún no tienen aviso
  useEffect(() => {
    if (open) setSel(lista.filter((h) => !h.avisoReincidencia).map((h) => h.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const elegidas = lista.filter((h) => sel.includes(h.id));
  const nAreas = new Set(elegidas.map((h) => h.areaId)).size;
  const alternar = (ids: string[], on: boolean) => setSel((s) => (on ? [...new Set([...s, ...ids])] : s.filter((x) => !ids.includes(x))));

  async function descargar() {
    setCargando(true);
    try {
      await descargarAvisos(elegidas, mapa, u);
      notify(`Aviso descargado: ${elegidas.length} NC en ${nAreas} área(s)`);
      onClose();
    } catch (e) {
      notify(errorMensaje(e), 'error');
    } finally {
      setCargando(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={`Avisos de NC reincidente${anio ? ` · ${anio}` : ''}`}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="danger" icon={<FileWarning className="h-4 w-4" />} loading={cargando} disabled={!elegidas.length} onClick={descargar}>
            Descargar Word ({elegidas.length} NC · {nAreas} área{nAreas === 1 ? '' : 's'})
          </Button>
        </>
      }
    >
      {grupos.length === 0 ? (
        <EmptyState title="Sin NC reincidentes">No hay hallazgos cerrados como no eficaces o sin tratamiento{anio ? ` en ${anio}` : ''}.</EmptyState>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-zinc-500">Se genera <b>un solo Word</b> con <b>una carta por área</b> (cada una en su propia página, lista para imprimir o enviar al encargado). Vienen marcadas las que aún no tienen aviso.</p>
          {grupos.map((g) => {
            const ids = g.hs.map((h) => h.id);
            const todas = ids.every((id) => sel.includes(id));
            return (
              <section key={g.areaId} className="overflow-hidden rounded-xl border border-zinc-200">
                <label className="flex cursor-pointer items-center gap-2 bg-zinc-50 px-3 py-2">
                  <input type="checkbox" className="accent-panel" checked={todas} onChange={(e) => alternar(ids, e.target.checked)} />
                  <b className="text-sm text-zinc-900">{mapa.areas[g.areaId]?.nombre ?? '—'}</b>
                  <span className="text-xs text-zinc-500">{mapa.sucursales[g.hs[0].sucursalId]?.nombre} · {mapa.areas[g.areaId]?.encargado || 'sin encargado'}</span>
                  <span className="ml-auto text-xs font-semibold text-zinc-600">{g.hs.length} NC</span>
                </label>
                <ul className="divide-y divide-zinc-100">
                  {g.hs.map((h) => {
                    const p = plazoCorreccionCerrado(h);
                    return (
                      <li key={h.id}>
                        <label className="flex cursor-pointer items-start gap-2 px-3 py-2 text-sm hover:bg-zinc-50">
                          <input type="checkbox" className="mt-1 accent-panel" checked={sel.includes(h.id)} onChange={(e) => alternar([h.id], e.target.checked)} />
                          <span className="min-w-0 flex-1">
                            <b>{mapa.auditorias[h.auditoriaId]?.codigo} #{h.correlativo}</b> · {h.estado === 'sin_tratamiento' ? 'sin tratamiento' : 'no eficaz'}
                            {p && <span className="text-xs text-zinc-500"> · plazo venció el {fmtFecha(p.fin)}</span>}
                            <span className="block truncate text-xs text-zinc-500">{h.descripcion}</span>
                          </span>
                          {h.avisoReincidencia && <span className="shrink-0 rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] text-zinc-600">Aviso {fmtFecha(h.avisoReincidencia.fecha.slice(0, 10))}</span>}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
