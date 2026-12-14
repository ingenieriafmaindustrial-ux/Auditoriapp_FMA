import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';
import type { ISODate } from '../types';

export const hoyISO = (): ISODate => format(new Date(), 'yyyy-MM-dd');
export const ahoraISO = (): string => new Date().toISOString();
export const anioActual = (): number => new Date().getFullYear();

/** Primer año con auditorías registradas en la app. */
export const ANIO_INICIO = 2024;

/** Años disponibles para seleccionar: desde 2024 hasta el próximo año (descendente). */
export function aniosDisponibles(extra: number[] = []): number[] {
  const hasta = Math.max(anioActual() + 1, ...extra);
  const lista: number[] = [];
  for (let y = hasta; y >= ANIO_INICIO; y--) lista.push(y);
  return lista;
}

export function fmtFecha(d: string | null | undefined): string {
  if (!d) return '—';
  try {
    return format(parseISO(d), 'dd-MM-yyyy', { locale: es });
  } catch {
    return d;
  }
}

export function fmtFechaHora(d: string | null | undefined): string {
  if (!d) return '—';
  try {
    return format(parseISO(d), "dd-MM-yyyy HH:mm", { locale: es });
  } catch {
    return d;
  }
}

/** Días desde hoy hasta la fecha (negativo = vencida). */
export function diasHasta(d: ISODate): number {
  return differenceInCalendarDays(parseISO(d), new Date());
}

/** Suma días a una fecha ISO (YYYY-MM-DD) sin problemas de zona horaria. */
export function sumarDias(d: ISODate, dias: number): ISODate {
  const [y, m, dd] = d.split('-').map(Number);
  const f = new Date(Date.UTC(y, m - 1, dd + dias));
  return f.toISOString().slice(0, 10);
}

// ---------- Días hábiles (Chile) ----------
/** Feriados de fecha fija en Chile (MM-DD). Los feriados movibles de cada año se agregan en FERIADOS_EXTRA. */
const FERIADOS_FIJOS = ['01-01', '05-01', '05-21', '07-16', '08-15', '09-18', '09-19', '12-08', '12-25'];
/** Feriados movibles conocidos (yyyy-MM-dd). Agregar los de cada año nuevo. */
export const FERIADOS_EXTRA: ISODate[] = [
  // 2026
  '2026-06-29', '2026-10-12', '2026-10-31', '2026-11-01',
  // 2027
  '2027-06-21', '2027-06-28', '2027-10-11', '2027-10-31', '2027-11-01',
];

/** Viernes y Sábado Santo (a partir del Domingo de Pascua, algoritmo de Meeus). */
function semanaSanta(anio: number): ISODate[] {
  const a = anio % 19, b = Math.floor(anio / 100), c = anio % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  const pascua = new Date(anio, mes - 1, dia, 12);
  return [-2, -1].map((n) => format(new Date(pascua.getTime() + n * 86_400_000), 'yyyy-MM-dd'));
}

export function esFeriadoChile(d: ISODate): boolean {
  const f = d.slice(0, 10);
  return FERIADOS_FIJOS.includes(f.slice(5)) || FERIADOS_EXTRA.includes(f) || semanaSanta(Number(f.slice(0, 4))).includes(f);
}

export function esDiaHabil(d: ISODate): boolean {
  const dow = new Date(`${d.slice(0, 10)}T12:00:00`).getDay();
  return dow !== 0 && dow !== 6 && !esFeriadoChile(d);
}

/** Suma `n` días hábiles (lunes a viernes sin feriados) a una fecha. */
export function sumarDiasHabiles(d: ISODate, n: number): ISODate {
  let f = d.slice(0, 10);
  let quedan = n;
  while (quedan > 0) {
    f = sumarDias(f, 1);
    if (esDiaHabil(f)) quedan--;
  }
  return f;
}

/** Días hábiles desde hoy hasta `d` (0 si es hoy o ya pasó). */
export function diasHabilesHasta(d: ISODate): number {
  let f = hoyISO();
  let n = 0;
  while (f < d.slice(0, 10)) {
    f = sumarDias(f, 1);
    if (esDiaHabil(f)) n++;
  }
  return n;
}
