// Regla de programación de la medición de eficacia (cierre del ciclo anual de hallazgos).
//  · Ventana: noviembre y diciembre del año de la auditoría (aviso si se sale).
//  · Se recomiendan lunes y jueves (aviso, no bloquea). Se pueden programar varias revisiones el mismo día
//    y en la misma semana (cambio pedido por el equipo, 12-2026).
//  · Aviso si un mismo auditor queda con dos actividades el mismo día a la misma hora.
//  · Se omiten los feriados fijos de la ventana al proponer fechas.
// Funciones puras: se prueban sin Firebase.
import { tipoDe } from './programa';
import type { Area, Auditoria, Hallazgo, ISODate, ProgramaItem } from '../types';
import { estaCerrado } from './hallazgoReglas';

export const MES_INICIO_EFICACIA = 11; // noviembre (1-12)
export const DIAS_EFICACIA = [1, 4] as const; // lunes, jueves (recomendados)
/** Feriados fijos de Chile dentro de la ventana (MM-DD). */
export const FERIADOS_VENTANA = ['11-01', '12-08', '12-25'];

const dia = (f: ISODate) => new Date(`${f.slice(0, 10)}T12:00:00`).getDay();
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Lunes de la semana de una fecha (clave de semana). */
export function lunesDe(f: ISODate): ISODate {
  const d = new Date(`${f.slice(0, 10)}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return iso(d);
}

export const ventanaEficacia = (anio: number) => ({ desde: `${anio}-${String(MES_INICIO_EFICACIA).padStart(2, '0')}-01`, hasta: `${anio}-12-31` });
export const enVentana = (f: ISODate) => {
  const v = ventanaEficacia(Number(f.slice(0, 4)));
  return f >= v.desde && f <= v.hasta;
};
export const esFeriado = (f: ISODate) => FERIADOS_VENTANA.includes(f.slice(5, 10));
export const esDiaEficacia = (f: ISODate) => (DIAS_EFICACIA as readonly number[]).includes(dia(f)) && !esFeriado(f);

const vigentes = (programa: ProgramaItem[], excluirId?: string) => programa.filter((p) => !p.cancelado && p.id !== excluirId);

/** Bloqueos (errores) y advertencias de una medición de eficacia en una fecha. */
export function reglaEficacia(
  fecha: ISODate,
  programa: ProgramaItem[],
  excluirId?: string,
  ctx: { hora?: string | null; auditores?: string[] } = {},
): { errores: string[]; avisos: string[] } {
  const errores: string[] = [];
  const avisos: string[] = [];
  if (!fecha) return { errores, avisos };
  const mismoDia = vigentes(programa, excluirId).filter((p) => p.fecha === fecha);
  const ids = (ctx.auditores ?? []).filter(Boolean);
  if (ctx.hora && ids.length) {
    const choque = mismoDia.filter((p) => p.hora === ctx.hora && [p.auditorLiderId, ...p.equipoIds].some((x) => ids.includes(x)));
    if (choque.length) avisos.push(`Un auditor ya tiene otra actividad ese día a las ${ctx.hora} h.`);
  }
  if (!enVentana(fecha)) avisos.push('La medición de eficacia se programa en noviembre o diciembre.');
  if (esFeriado(fecha)) avisos.push('La fecha es feriado.');
  else if (!(DIAS_EFICACIA as readonly number[]).includes(dia(fecha))) avisos.push('Se recomienda revisar los lunes y jueves.');
  return { errores, avisos };
}

/** Lunes y jueves (no feriados) de la ventana desde `desde`; primero los días sin otras actividades. */
export function cuposEficacia(anio: number, programa: ProgramaItem[], desde: ISODate): ISODate[] {
  const v = ventanaEficacia(anio);
  const inicio = desde > v.desde ? desde : v.desde;
  const ocupados = new Set(vigentes(programa).map((p) => p.fecha));
  const libres: ISODate[] = [];
  const conActividad: ISODate[] = [];
  const d = new Date(`${inicio}T12:00:00`);
  while (iso(d) <= v.hasta) {
    const f = iso(d);
    if (esDiaEficacia(f)) (ocupados.has(f) ? conActividad : libres).push(f);
    d.setDate(d.getDate() + 1);
  }
  return [...libres, ...conActividad.sort()];
}

export interface PropuestaEficacia {
  areaId: string;
  sucursalId: string;
  fecha: ISODate | null;
  liderId: string;
  hallazgos: Hallazgo[];
  nc: number;
  om: number;
}

/** Hallazgos del año que todavía esperan la medición de eficacia. */
export const pendientesEficacia = (hallazgos: Hallazgo[], anio: number) => hallazgos.filter((h) => h.anio === anio && !h.anulado && !estaCerrado(h));

/**
 * Una revisión por área (cubre todos sus hallazgos pendientes del año), propuesta en lunes/jueves.
 * Omite áreas que ya tienen su medición de eficacia programada. Agrupa por sucursal para ordenar los traslados.
 */
export function proponerEficacia(p: { anio: number; hallazgos: Hallazgo[]; auditorias: Auditoria[]; programa: ProgramaItem[]; areas: Record<string, Area>; nombreSucursal: (id: string) => string; desde: ISODate }): PropuestaEficacia[] {
  const yaProgramadas = new Set(vigentes(p.programa).filter((x) => tipoDe(x) === 'eficacia' && x.anio === p.anio).map((x) => x.areaId));
  const grupos = new Map<string, Hallazgo[]>();
  pendientesEficacia(p.hallazgos, p.anio)
    .filter((h) => !yaProgramadas.has(h.areaId))
    .forEach((h) => grupos.set(h.areaId, [...(grupos.get(h.areaId) ?? []), h]));
  const lista = [...grupos.entries()].map(([areaId, hs]) => {
    const auds = p.auditorias.filter((a) => a.areaId === areaId && a.anio === p.anio && a.estado !== 'anulada').sort((a, b) => b.numero - a.numero);
    return {
      areaId,
      sucursalId: p.areas[areaId]?.sucursalId ?? auds[0]?.sucursalId ?? '',
      fecha: null as ISODate | null,
      liderId: auds[0]?.auditorLiderId ?? '',
      hallazgos: [...hs].sort((a, b) => a.correlativo - b.correlativo),
      nc: hs.filter((h) => h.tipo === 'NC').length,
      om: hs.filter((h) => h.tipo === 'OM').length,
    };
  });
  lista.sort((a, b) => p.nombreSucursal(a.sucursalId).localeCompare(p.nombreSucursal(b.sucursalId), 'es') || b.nc - a.nc || b.hallazgos.length - a.hallazgos.length);
  // Una revisión por día disponible; si hay más áreas que días, se comparten días (ahora está permitido)
  const cupos = cuposEficacia(p.anio, p.programa, p.desde);
  lista.forEach((x, i) => (x.fecha = cupos.length ? cupos[i % cupos.length] : null));
  return lista;
}
