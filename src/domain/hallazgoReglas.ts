// Reglas de negocio de hallazgos (RN-03 a RN-07). Funciones puras: fáciles de probar.
import { DIAS_ALERTA_VENCIMIENTO, DIAS_HABILES_CORRECCION, PLAZO_SEGUIMIENTO_DIAS } from '../lib/constants';
import { diasHasta, hoyISO, sumarDias, sumarDiasHabiles } from '../lib/dates';
import { MARCA_PENDIENTE } from './asistente/redaccion';
import type { Accion, EstadoHallazgo, Hallazgo, ISODate, Verificacion } from '../types';

export function ultimaVerificacion(h: Pick<Hallazgo, 'verificaciones'>): Verificacion | null {
  if (!h.verificaciones.length) return null;
  return [...h.verificaciones].sort((a, b) => (a.creadoEn < b.creadoEn ? 1 : -1))[0];
}

/** Verificaciones NO EFICAZ posteriores a la última EFICAZ, de la más antigua a la más reciente. */
function noEficacesVigentes(h: Pick<Hallazgo, 'verificaciones'>): Verificacion[] {
  const v = [...h.verificaciones].sort((a, b) => (a.creadoEn < b.creadoEn ? -1 : 1));
  const iEf = v.map((x) => x.resultado).lastIndexOf('eficaz');
  return v.slice(iEf + 1).filter((x) => x.resultado === 'no_eficaz');
}

/**
 * Plazo de corrección: tras la primera verificación NO EFICAZ el área tiene DIAS_HABILES_CORRECCION días hábiles
 * (desde la fecha de esa verificación) para corregir. Null si la última verificación no es NO EFICAZ.
 */
export function plazoCorreccion(h: Pick<Hallazgo, 'verificaciones'>): ISODate | null {
  const ult = ultimaVerificacion(h);
  if (ult?.resultado !== 'no_eficaz') return null;
  const primera = noEficacesVigentes(h)[0];
  return primera ? sumarDiasHabiles(primera.fecha, DIAS_HABILES_CORRECCION) : null;
}

/** Inicio y fin del plazo de corrección del ciclo actual (también después de cerrado). */
export function plazoCorreccionCerrado(h: Pick<Hallazgo, 'verificaciones'>): { inicio: ISODate; fin: ISODate } | null {
  const primera = noEficacesVigentes(h)[0];
  return primera ? { inicio: primera.fecha, fin: sumarDiasHabiles(primera.fecha, DIAS_HABILES_CORRECCION) } : null;
}

/** Estado derivado: nunca se elige a mano (RN, sección 5.2). Depende de la fecha por el plazo de corrección. */
export function calcularEstado(
  h: Pick<Hallazgo, 'acciones' | 'verificaciones' | 'cierreSinAccion' | 'tipo'> & { historico?: boolean },
  hoy: ISODate = hoyISO(),
): EstadoHallazgo {
  if (h.historico) return 'tratada'; // histórico importado: sin seguimiento, fuera de alertas
  // OM cerrada sin acción (decisión justificada del área): no hubo tratamiento, no cuenta como eficaz
  if (h.tipo === 'OM' && h.cierreSinAccion) return 'sin_tratamiento';
  const ult = ultimaVerificacion(h);
  if (ult?.resultado === 'eficaz') return 'tratada';
  if (ult?.resultado === 'no_eficaz') {
    // NC, 1ª NO EFICAZ: plazo de corrección. Al vencer, o con una 2ª NO EFICAZ, se cierra: NC reincidente.
    // OM: no es incumplimiento, se cierra de inmediato (sin plazo de corrección ni reincidencia).
    const plazo = plazoCorreccion(h);
    if (h.tipo === 'NC' && noEficacesVigentes(h).length === 1 && plazo && hoy <= plazo) return 'plazo_correccion';
    return h.acciones.length ? 'no_eficaz' : 'sin_tratamiento';
  }
  if (h.acciones.length === 0) return 'no_tratada';
  return 'en_seguimiento';
}

/** Estados que cierran el seguimiento (salen de alertas y de "abiertos"). */
export const ESTADOS_CERRADOS: EstadoHallazgo[] = ['tratada', 'no_eficaz', 'sin_tratamiento'];
export const estaCerrado = (h: Pick<Hallazgo, 'estado'>) => ESTADOS_CERRADOS.includes(h.estado);
/** Cerrado sin eficacia = NC reincidente: se notifica al área y se levanta NC (10.2) en la próxima auditoría. */
export const cerradoSinEficacia = (h: Pick<Hallazgo, 'estado'>) => h.estado === 'no_eficaz' || h.estado === 'sin_tratamiento';
/** Solo las NC cerradas sin eficacia son reincidentes (las OM se cierran sin aviso ni NC 10.2). */
export const esReincidente = (h: Pick<Hallazgo, 'estado' | 'tipo'>) => h.tipo === 'NC' && cerradoSinEficacia(h);

export type SemaforoPlazo = 'vencido' | 'proximo' | 'ok' | 'sin_fecha' | 'cerrado';

type ConPlazo = Pick<Hallazgo, 'fechaLimite' | 'estado' | 'anulado'> & { tipo?: Hallazgo['tipo']; fechaDeteccion?: ISODate; verificaciones?: Verificacion[] };

/**
 * Regla de seguimiento: el área tiene PLAZO_SEGUIMIENTO_DIAS (3 semanas) desde la auditoría
 * (fecha de detección) para dar cumplimiento a sus NC. Si la NC tiene fecha límite explícita, manda esa.
 */
export function plazoEfectivo(h: ConPlazo): ISODate | null {
  // En plazo de corrección manda ese plazo (también para OM)
  if (h.estado === 'plazo_correccion' && h.verificaciones) return plazoCorreccion({ verificaciones: h.verificaciones });
  if (h.tipo === 'OM') return null;
  if (h.fechaLimite) return h.fechaLimite;
  return h.fechaDeteccion ? sumarDias(h.fechaDeteccion.slice(0, 10), PLAZO_SEGUIMIENTO_DIAS) : null;
}

export function semaforoPlazo(h: ConPlazo): SemaforoPlazo {
  if (h.anulado || estaCerrado(h)) return 'cerrado';
  if (h.tipo === 'OM' && h.estado !== 'plazo_correccion') return 'sin_fecha'; // las OM no tienen plazo: las define el área
  const limite = plazoEfectivo(h);
  if (!limite) return 'sin_fecha';
  const d = diasHasta(limite);
  if (d < 0) return 'vencido';
  if (d <= DIAS_ALERTA_VENCIMIENTO) return 'proximo';
  return 'ok';
}

/** Normas con más de una cláusula elegida (regla FMA: una NC lleva una sola cláusula por norma). */
export function normasRepetidas(requisitoIds: string[], req: Record<string, { norma: string }>): string[] {
  const n = new Map<string, number>();
  requisitoIds.forEach((id) => { const x = req[id]?.norma; if (x) n.set(x, (n.get(x) ?? 0) + 1); });
  return [...n].filter(([, c]) => c > 1).map(([k]) => k);
}

/** RN-03: datos mínimos del hallazgo. */
export function validarHallazgoBase(h: {
  tipo: 'NC' | 'OM';
  requisitoIds: string[];
  descripcion: string;
  nivel: string;
  fechaDeteccion: string;
  fechaLimite: string | null;
}, req?: Record<string, { norma: string }>): string[] {
  const e: string[] = [];
  if (h.tipo === 'NC' && !h.requisitoIds.length) e.push('Una No Conformidad debe indicar al menos un requisito de norma.');
  if (h.tipo === 'NC' && req) {
    const rep = normasRepetidas(h.requisitoIds, req);
    if (rep.length) e.push(`Una No Conformidad no puede tener más de una cláusula de la misma norma (${rep.join(', ')}). Sí puede citar normas distintas.`);
  }
  if (h.descripcion.trim().length < 10) e.push('La descripción debe tener al menos 10 caracteres.');
  if (MARCA_PENDIENTE.test(h.descripcion)) e.push('Completa los campos entre [corchetes] de la redacción propuesta antes de guardar.');
  if (!h.nivel) e.push('Debe indicar el nivel.');
  if (!h.fechaDeteccion) e.push('Debe indicar la fecha de detección.');
  if (h.fechaLimite && h.fechaDeteccion && h.fechaLimite < h.fechaDeteccion)
    e.push('La fecha límite no puede ser anterior a la fecha de detección.');
  return e;
}

/**
 * RN-04 (flexibilizada): el análisis de causa es responsabilidad del área.
 * No bloquea el registro de acciones; solo advierte si falta en una NC (ISO 10.2).
 */
export function requisitosParaAccion(_h: Pick<Hallazgo, 'tipo' | 'correccion' | 'analisisCausa'>): string[] {
  void _h;
  return [];
}

export function advertenciasTratamiento(h: Pick<Hallazgo, 'tipo' | 'correccion' | 'analisisCausa'>): string[] {
  if (h.tipo === 'OM') return [];
  const w: string[] = [];
  if (!h.correccion.trim()) w.push('corrección inmediata');
  if (!h.analisisCausa?.causaRaiz?.trim()) w.push('causa raíz informada por el área');
  return w;
}

export function validarAccion(a: Pick<Accion, 'descripcion' | 'responsable' | 'fechaCompromiso' | 'implementada' | 'fechaImplementacion'>): string[] {
  const e: string[] = [];
  if (a.descripcion.trim().length < 5) e.push('Describa la acción.');
  if (!a.responsable.trim()) e.push('Indique el responsable.');
  if (!a.fechaCompromiso) e.push('Indique la fecha de compromiso.');
  if (a.implementada && !a.fechaImplementacion) e.push('Indique la fecha de implementación.');
  return e;
}

/** RN-06: condiciones para verificar eficacia. */
export function validarVerificacion(
  h: Pick<Hallazgo, 'acciones' | 'tipo'>,
  v: { fecha: ISODate; analisis: string; resultado?: 'eficaz' | 'no_eficaz' | null },
): string[] {
  const e: string[] = [];
  // Sin acciones solo cabe NO EFICAZ (cierre "sin tratamiento" al vencer el plazo de corrección)
  if (h.acciones.length === 0 && v.resultado !== 'no_eficaz') e.push('El área no registró acciones: solo puedes marcar NO EFICAZ (quedará como sin tratamiento al vencer el plazo).');
  // Las acciones son compromiso del área: no se aprueban ni bloquean la verificación.
  const ultimaImpl = h.acciones
    .map((a) => a.fechaImplementacion)
    .filter((f): f is string => Boolean(f))
    .sort()
    .pop();
  if (!v.fecha) e.push('Indique la fecha de verificación.');
  else if (ultimaImpl && v.fecha < ultimaImpl)
    e.push('La verificación no puede ser anterior a la última implementación.');
  if (v.analisis.trim().length < 10) e.push('Describa el análisis de eficacia (mín. 10 caracteres).');
  return e;
}

/** RN-07: tras una verificación no eficaz se exige una acción nueva. */
export function requiereNuevaAccion(h: Pick<Hallazgo, 'acciones' | 'verificaciones'>): boolean {
  const ult = ultimaVerificacion(h);
  if (!ult || ult.resultado !== 'no_eficaz') return false;
  return !h.acciones.some((a) => a.creadoEn > ult.creadoEn);
}
