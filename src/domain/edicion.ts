// Ediciones de ISO 14001 (2015 vigente en FMA; 2026 opcional por auditoría).
import type { Norma } from '../types';

export type Edicion14001 = '2015' | '2026';
export const EDICIONES_14001: Edicion14001[] = ['2015', '2026'];
/** Edición que usa FMA mientras la 2026 no entre en ejecución (y la de toda auditoría anterior a este campo). */
export const EDICION_14001_DEFECTO: Edicion14001 = '2015';

const ANIO_FIJO: Record<Norma, string> = { 'ISO 9001': '2015', 'ISO 14001': EDICION_14001_DEFECTO, 'ISO 45001': '2018' };

/** Edición ISO 14001 de una auditoría (las creadas antes de existir el campo son 2015). */
export const edicionDe = (a: { edicion14001?: Edicion14001 | null } | null | undefined): Edicion14001 => a?.edicion14001 ?? EDICION_14001_DEFECTO;

/** Edición de una cláusula del catálogo (solo ISO 14001 tiene dos; sin marca = 2015). */
export const edicionRequisito = (r: { norma: string; edicion?: string | null }): Edicion14001 | null =>
  r.norma === 'ISO 14001' ? ((r.edicion as Edicion14001) ?? EDICION_14001_DEFECTO) : null;

/** ¿La cláusula corresponde a la edición elegida? (9001 y 45001 siempre). */
export const requisitoEnEdicion = (r: { norma: string; edicion?: string | null }, ed: Edicion14001) =>
  r.norma !== 'ISO 14001' || edicionRequisito(r) === ed;

/** Año de la norma ("2015", "2018"...) según la edición de la auditoría. */
export const anioNorma = (n: Norma | string, ed: Edicion14001 = EDICION_14001_DEFECTO) => (n === 'ISO 14001' ? ed : ANIO_FIJO[n as Norma] ?? '');

/** "ISO 14001:2015" */
export const versionNorma = (n: Norma, ed: Edicion14001 = EDICION_14001_DEFECTO) => `${n}:${anioNorma(n, ed)}`;

/** Etiqueta corta de norma para un requisito: "ISO 14001:2015" solo cuando hay ediciones. */
export const normaConEdicion = (r: { norma: string; edicion?: string | null }) => {
  const ed = edicionRequisito(r);
  return ed ? `${r.norma}:${ed}` : r.norma;
};

/**
 * El asistente y su índice usan la numeración 2026. En una auditoría 2015 se traduce la cláusula
 * a su equivalente 2015 (null si no existe en esa edición).
 */
const DE_2026_A_2015: Record<string, string | null> = {
  '6.1.4': '6.1.1', // Riesgos y oportunidades → Generalidades (6.1)
  '6.1.5': '6.1.4', // Planificación de acciones
  '6.3': null, // Planificación de cambios: no existe en 2015
  '9.3.1': '9.3',
  '9.3.2': '9.3',
  '9.3.3': '9.3',
  '10.1': '10.3', // Mejora continua
};
export function clausulaEnEdicion(norma: string, clausula: string, ed: Edicion14001): string | null {
  if (norma !== 'ISO 14001' || ed === '2026') return clausula;
  return clausula in DE_2026_A_2015 ? DE_2026_A_2015[clausula] : clausula;
}
