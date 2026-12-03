import { doc, collection, writeBatch, updateDoc, getDocs, limit, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { SEED } from '../lib/constants';
import { ahoraISO } from '../lib/dates';
import { REQUISITOS_SEED } from '../data/requisitosSeed';
import { REQUISITOS_14001_2015 } from '../data/requisitos14001_2015';
import { COL, registrarBitacora } from './base';
import { normalizar } from '../lib/utils';
import type { Hallazgo, Requisito, Usuario } from '../types';

export type CatalogoSimple = 'sucursales' | 'areas';

export async function guardarItemCatalogo(
  usuario: Usuario,
  coleccion: 'sucursales' | 'areas' | 'auditores' | 'requisitos',
  id: string | null,
  data: Record<string, unknown>,
) {
  const batch = writeBatch(db);
  const ref = id ? doc(db, coleccion, id) : doc(collection(db, coleccion));
  batch.set(ref, { ...data, actualizadoEn: ahoraISO() }, { merge: true });
  registrarBitacora(batch, usuario, {
    entidad: 'catalogo',
    entidadId: ref.id,
    auditoriaId: null,
    participantes: [],
    accion: id ? 'editar' : 'crear',
    detalle: `${coleccion}: ${String(data.nombre ?? data.titulo ?? ref.id)}`,
  });
  await batch.commit();
  return ref.id;
}

export async function cambiarActivo(coleccion: string, id: string, activo: boolean) {
  await updateDoc(doc(db, coleccion, id), { activo, actualizadoEn: ahoraISO() });
}

export async function catalogosVacios(): Promise<boolean> {
  const snap = await getDocs(query(collection(db, COL.areas), limit(1)));
  return snap.empty;
}

/**
 * Carga inicial de sucursales, áreas, auditores y requisitos (plantilla v10 + normas).
 * Si el usuario que la ejecuta aún no está vinculado a un auditor y su nombre coincide
 * con uno del catálogo, lo vincula automáticamente.
 */
export async function cargarDatosIniciales(usuario: Usuario): Promise<{ auditorIdUsuario: string | null }> {
  const batch = writeBatch(db);
  const now = ahoraISO();
  SEED.sucursales.forEach((nombre) =>
    batch.set(doc(collection(db, COL.sucursales)), { nombre, activo: true, actualizadoEn: now }),
  );
  SEED.areas.forEach((nombre) =>
    batch.set(doc(collection(db, COL.areas)), { nombre, encargado: '', cargoEncargado: '', activo: true, actualizadoEn: now }),
  );
  let auditorIdUsuario: string | null = usuario.auditorId;
  const nombreUsuario = normalizar(usuario.nombre);
  SEED.auditores.forEach((nombre) => {
    const ref = doc(collection(db, COL.auditores));
    batch.set(ref, { nombre, cargo: '', sucursalId: null, areaOrigenId: null, activo: true, actualizadoEn: now });
    const n = normalizar(nombre);
    if (!auditorIdUsuario && (nombreUsuario === n || nombreUsuario.startsWith(n + ' '))) auditorIdUsuario = ref.id;
  });
  // ISO 14001 se carga en sus dos ediciones (2015 vigente en FMA; 2026 opcional por auditoría)
  REQUISITOS_14001_2015.forEach((r, orden) =>
    batch.set(doc(collection(db, COL.requisitos)), { ...r, edicion: '2015', orden, activo: true, actualizadoEn: now }),
  );
  REQUISITOS_SEED.forEach((r, orden) =>
    batch.set(doc(collection(db, COL.requisitos)), { ...r, ...(r.norma === 'ISO 14001' ? { edicion: '2026' } : {}), orden: 100 + orden, activo: true, actualizadoEn: now }),
  );
  if (auditorIdUsuario && auditorIdUsuario !== usuario.auditorId) {
    batch.update(doc(db, COL.usuarios, usuario.id), { auditorId: auditorIdUsuario, actualizadoEn: now });
  }
  registrarBitacora(batch, usuario, {
    entidad: 'sistema',
    entidadId: 'seed',
    auditoriaId: null,
    participantes: [],
    accion: 'crear',
    detalle: 'Carga de datos iniciales (sucursales, áreas, auditores, requisitos)',
  });
  await batch.commit(); // ~195 escrituras (< 500 por lote)
  return { auditorIdUsuario };
}

/** Elimina registros de catálogo (solo los que no tienen uso; la validación se hace antes en la UI). */
export async function eliminarItemsCatalogo(
  usuario: Usuario,
  coleccion: 'sucursales' | 'areas' | 'auditores' | 'requisitos',
  items: { id: string; etiqueta: string }[],
) {
  for (let i = 0; i < items.length; i += 200) {
    const batch = writeBatch(db);
    items.slice(i, i + 200).forEach((it) => {
      batch.delete(doc(db, coleccion, it.id));
      registrarBitacora(batch, usuario, {
        entidad: 'catalogo',
        entidadId: it.id,
        auditoriaId: null,
        participantes: [],
        accion: 'eliminar',
        detalle: `${coleccion}: ${it.etiqueta} eliminado`,
      });
    });
    await batch.commit();
  }
}

export async function desactivarItemsCatalogo(coleccion: string, ids: string[]) {
  const batch = writeBatch(db);
  ids.forEach((id) => batch.update(doc(db, coleccion, id), { activo: false, actualizadoEn: ahoraISO() }));
  await batch.commit();
}


/** ¿El catálogo ya tiene ISO 14001 separada en sus ediciones 2015 y 2026? */
export const ediciones14001Separadas = (reqs: Requisito[]) => {
  const iso = reqs.filter((r) => r.norma === 'ISO 14001');
  return !iso.length || (iso.every((r) => r.edicion) && iso.some((r) => r.edicion === '2026') && iso.some((r) => r.edicion === '2015'));
};

/**
 * Separa ISO 14001 en dos ediciones sin tocar hallazgos:
 * - Las cláusulas que ya existen quedan como 2015 (con su título 2015), porque todas las auditorías hechas son bajo 2015.
 *   Así los hallazgos existentes siguen apuntando a la misma cláusula, ahora con su título correcto.
 * - Las que solo existen en 2026 (6.1.5, 6.3, 9.3.x) quedan marcadas como 2026.
 * - Se crea el resto del catálogo 2026.
 * Devuelve los hallazgos que conviene revisar (citan una cláusula solo-2026, o 6.1.4 / 10.1, que cambian de significado).
 */
export async function separarEdiciones14001(usuario: Usuario, actuales: Requisito[], hallazgos: Hallazgo[], codigoAuditoria: (id: string) => string) {
  const t2015 = new Map(REQUISITOS_14001_2015.map((r, i) => [r.clausula, { titulo: r.titulo, orden: i }]));
  const seed2026 = REQUISITOS_SEED.map((r, i) => ({ ...r, orden: 100 + i })).filter((r) => r.norma === 'ISO 14001');
  const previos = actuales.filter((r) => r.norma === 'ISO 14001');
  const now = ahoraISO();
  const batch = writeBatch(db);
  let a2015 = 0, nuevos2026 = 0;
  const solo2026 = new Set<string>(); // ids de cláusulas existentes que pasan a 2026
  const hay2026 = new Set(previos.filter((p) => p.edicion === '2026').map((p) => p.clausula));

  previos.filter((p) => !p.edicion).forEach((p) => {
    const v = t2015.get(p.clausula);
    if (v) {
      batch.update(doc(db, COL.requisitos, p.id), { edicion: '2015', titulo: v.titulo, orden: v.orden, activo: true, actualizadoEn: now });
      a2015++;
    } else {
      const s = seed2026.find((x) => x.clausula === p.clausula);
      batch.update(doc(db, COL.requisitos, p.id), { edicion: '2026', ...(s ? { titulo: s.titulo, orden: s.orden, activo: true } : {}), actualizadoEn: now });
      solo2026.add(p.id);
      hay2026.add(p.clausula);
    }
  });
  // Cláusulas 2015 que no estaban en el catálogo
  const yaClaus = new Set(previos.filter((p) => p.edicion === '2015' || (!p.edicion && t2015.has(p.clausula))).map((p) => p.clausula));
  REQUISITOS_14001_2015.forEach((r, orden) => {
    if (!yaClaus.has(r.clausula)) batch.set(doc(collection(db, COL.requisitos)), { ...r, edicion: '2015', orden, activo: true, actualizadoEn: now });
  });
  seed2026.forEach((r) => {
    if (hay2026.has(r.clausula)) return;
    batch.set(doc(collection(db, COL.requisitos)), { ...r, edicion: '2026', activo: true, actualizadoEn: now });
    nuevos2026++;
  });

  const cambianSentido = new Set(previos.filter((p) => !p.edicion && ['6.1.4', '10.1'].includes(p.clausula)).map((p) => p.id));
  const revisar = hallazgos
    .filter((h) => !h.anulado && h.requisitoIds.some((id) => solo2026.has(id) || (!h.historico && cambianSentido.has(id))))
    .map((h) => `${codigoAuditoria(h.auditoriaId)} #${h.correlativo}`);

  registrarBitacora(batch, usuario, {
    entidad: 'sistema', entidadId: 'iso14001-ediciones', auditoriaId: null, participantes: [], accion: 'editar',
    detalle: `ISO 14001 separada en ediciones: ${a2015} cláusula(s) quedan como 2015 (auditorías existentes), ${nuevos2026} cláusula(s) 2026 creadas`,
  });
  await batch.commit();
  return { a2015, nuevos2026, revisar };
}
