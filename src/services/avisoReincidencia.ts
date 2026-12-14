// Arma y descarga el aviso de NC reincidente a partir de los hallazgos: agrupa por área (una carta por área).
import { DIAS_HABILES_CORRECCION } from '../lib/constants';
import { hoyISO } from '../lib/dates';
import { plazoCorreccionCerrado } from '../domain/hallazgoReglas';
import { normaConEdicion } from '../domain/edicion';
import { esGestor } from '../domain/permisos';
import { descargarAvisoReincidencia } from './informeExport';
import { marcarAvisoReincidencia } from './hallazgos';
import type { AvisoArea, NcReincidente } from '../domain/informeDocx';
import type { Area, Auditor, Auditoria, Hallazgo, Requisito, Sucursal, Usuario } from '../types';

interface Mapa {
  auditorias: Record<string, Auditoria>;
  areas: Record<string, Area>;
  sucursales: Record<string, Sucursal>;
  auditores: Record<string, Auditor>;
  requisitos: Record<string, Requisito>;
}

function ncDe(h: Hallazgo, m: Mapa): NcReincidente {
  const plazo = plazoCorreccionCerrado(h);
  const nombre = (id: string | null | undefined) => (id ? m.auditores[id]?.nombre ?? '—' : '—');
  return {
    codigo: m.auditorias[h.auditoriaId]?.codigo ?? '—',
    correlativo: h.correlativo,
    tipo: h.tipo,
    nivel: h.nivel,
    requisitos: h.requisitoIds.map((id) => m.requisitos[id]).filter(Boolean).map((r) => `${normaConEdicion(r)} · ${r.clausula} ${r.titulo}`),
    descripcion: h.descripcion,
    correccion: h.correccion,
    causaRaiz: h.analisisCausa?.causaRaiz ?? '',
    acciones: h.acciones.map((x) => ({ descripcion: x.descripcion, responsable: x.responsable, fechaCompromiso: x.fechaCompromiso, implementada: x.implementada, fechaImplementacion: x.fechaImplementacion })),
    verificaciones: [...h.verificaciones].sort((x, y) => (x.creadoEn < y.creadoEn ? -1 : 1)).map((v) => ({ fecha: v.fecha, resultado: v.resultado, analisis: v.analisis, auditor: nombre(v.auditorId) })),
    inicioPlazo: plazo?.inicio ?? '',
    finPlazo: plazo?.fin ?? '',
    sinTratamiento: h.estado === 'sin_tratamiento',
  };
}

/** Descarga un solo Word con una carta por área. Si lo descarga un gestor, deja constancia en cada hallazgo. */
export async function descargarAvisos(hs: Hallazgo[], m: Mapa, u: Usuario, modo: 'reincidencia' | 'plazo' = 'reincidencia') {
  const porArea = new Map<string, Hallazgo[]>();
  hs.forEach((h) => porArea.set(h.areaId, [...(porArea.get(h.areaId) ?? []), h]));
  const areas: AvisoArea[] = [...porArea.entries()]
    .map(([areaId, lista]) => {
      const ar = m.areas[areaId];
      return {
        area: ar?.nombre ?? '—',
        sucursal: m.sucursales[lista[0].sucursalId]?.nombre ?? '',
        encargado: ar?.encargado ? `${ar.encargado}${ar.cargoEncargado ? `, ${ar.cargoEncargado}` : ''}` : '',
        hallazgos: [...lista].sort((a, b) => (m.auditorias[a.auditoriaId]?.codigo ?? '').localeCompare(m.auditorias[b.auditoriaId]?.codigo ?? '') || a.correlativo - b.correlativo).map((h) => ncDe(h, m)),
      };
    })
    .sort((a, b) => a.sucursal.localeCompare(b.sucursal, 'es') || a.area.localeCompare(b.area, 'es'));
  // El líder firma: el de la auditoría más reciente entre las seleccionadas
  const lider = [...hs].map((h) => m.auditorias[h.auditoriaId]).filter(Boolean).sort((a, b) => b.anio - a.anio || b.numero - a.numero)[0];
  await descargarAvisoReincidencia({
    areas,
    diasHabiles: DIAS_HABILES_CORRECCION,
    auditorLider: lider ? m.auditores[lider.auditorLiderId]?.nombre ?? '—' : '—',
    emitidoPor: u.nombre,
    fechaEmision: hoyISO(),
    modo,
  });
  if (modo === 'reincidencia' && esGestor(u.rol)) await Promise.all(hs.filter((h) => !h.avisoReincidencia).map((h) => marcarAvisoReincidencia(u, h.id).catch(() => undefined)));
}
