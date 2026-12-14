import { useState } from 'react';
import { FileWarning } from 'lucide-react';
import { Button } from '../ui';
import { useData } from '../../context/DataContext';
import { useUsuario } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMensaje } from '../../lib/utils';
import { descargarAvisos } from '../../services/avisoReincidencia';
import type { Hallazgo } from '../../types';

/** Descarga el aviso Word de NC reincidente. Por defecto incluye las demás NC reincidentes de la misma área que aún no tienen aviso. */
export function AvisoReincidenciaBoton({ h, size = 'md' }: { h: Hallazgo; size?: 'sm' | 'md' }) {
  const u = useUsuario();
  const notify = useToast();
  const { mapa, hallazgos } = useData();
  const [cargando, setCargando] = useState(false);
  const hermanas = hallazgos.filter((x) => x.id !== h.id && x.areaId === h.areaId && x.tipo === 'NC' && !x.anulado && !x.historico && (x.estado === 'no_eficaz' || x.estado === 'sin_tratamiento') && !x.avisoReincidencia);

  async function descargar(lista: Hallazgo[]) {
    setCargando(true);
    try {
      await descargarAvisos(lista, mapa, u);
    } catch (e) {
      notify(errorMensaje(e), 'error');
    } finally {
      setCargando(false);
    }
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button size={size} variant="danger" icon={<FileWarning className="h-4 w-4" />} loading={cargando} onClick={() => descargar([h, ...hermanas])}>
        {hermanas.length ? `Descargar aviso del área (${hermanas.length + 1} NC)` : 'Descargar aviso de NC reincidente'}
      </Button>
      {hermanas.length > 0 && (
        <button type="button" className="text-xs font-semibold underline-offset-2 hover:underline" onClick={() => descargar([h])}>solo esta NC</button>
      )}
    </span>
  );
}
