import { useState } from 'react';
import { FileWarning } from 'lucide-react';
import { Button } from '../ui';
import { useData } from '../../context/DataContext';
import { useUsuario } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { errorMensaje } from '../../lib/utils';
import { descargarAvisos } from '../../services/avisoReincidencia';
import type { Hallazgo } from '../../types';

/**
 * Descarga el Word para el área:
 * · modo "reincidencia": aviso de NC reincidente (plazo vencido sin eficacia);
 * · modo "plazo": notificación del plazo de corrección (tras la 1ª verificación NO EFICAZ).
 * Por defecto incluye las demás NC del área en la misma situación (una sola carta).
 */
export function AvisoReincidenciaBoton({ h, size = 'md', modo = 'reincidencia' }: { h: Hallazgo; size?: 'sm' | 'md'; modo?: 'reincidencia' | 'plazo' }) {
  const u = useUsuario();
  const notify = useToast();
  const { mapa, hallazgos } = useData();
  const [cargando, setCargando] = useState(false);
  const enSituacion = (x: Hallazgo) => (modo === 'plazo' ? x.estado === 'plazo_correccion' : (x.estado === 'no_eficaz' || x.estado === 'sin_tratamiento') && !x.avisoReincidencia);
  const hermanas = hallazgos.filter((x) => x.id !== h.id && x.areaId === h.areaId && x.tipo === 'NC' && !x.anulado && !x.historico && enSituacion(x));

  async function descargar(lista: Hallazgo[]) {
    setCargando(true);
    try {
      await descargarAvisos(lista, mapa, u, modo);
    } catch (e) {
      notify(errorMensaje(e), 'error');
    } finally {
      setCargando(false);
    }
  }

  const etiqueta = modo === 'plazo' ? 'notificación de plazo' : 'aviso';
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button size={size} variant={modo === 'plazo' ? 'secondary' : 'danger'} icon={<FileWarning className="h-4 w-4" />} loading={cargando} onClick={() => descargar([h, ...hermanas])}>
        {hermanas.length ? `Descargar ${etiqueta} del área (${hermanas.length + 1} NC)` : modo === 'plazo' ? 'Descargar notificación de plazo de corrección' : 'Descargar aviso de NC reincidente'}
      </Button>
      {hermanas.length > 0 && (
        <button type="button" className="text-xs font-semibold underline-offset-2 hover:underline" onClick={() => descargar([h])}>solo esta NC</button>
      )}
    </span>
  );
}
