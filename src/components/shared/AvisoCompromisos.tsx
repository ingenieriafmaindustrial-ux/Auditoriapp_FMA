import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellRing, CalendarClock, MapPin, Monitor, Users } from 'lucide-react';
import { Button, Modal } from '../ui';
import { useData } from '../../context/DataContext';
import { useUsuario } from '../../context/AuthContext';
import { MODALIDAD, TIPO_PROGRAMA, asignadoA, construirEventos, type EventoAuditoria } from '../../domain/programa';
import { hoyISO, sumarDias } from '../../lib/dates';

const MIN_ANTES = 30;

const leer = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento: se volverá a mostrar */ } };

/** Minutos que faltan para el inicio (null si no tiene hora o no es hoy). */
function minutosPara(e: EventoAuditoria, hoy: string): number | null {
  if (!e.hora || e.fecha !== hoy) return null;
  const [h, m] = e.hora.split(':').map(Number);
  const inicio = new Date();
  inicio.setHours(h, m, 0, 0);
  return Math.round((inicio.getTime() - Date.now()) / 60_000);
}

/**
 * Ventana emergente de compromisos del auditor (auditorías, seguimientos y mediciones de eficacia del programa):
 * · al entrar, una vez al día, con lo de hoy y mañana;
 * · con la app abierta, 30 minutos antes de cada actividad que tenga hora.
 */
export function AvisoCompromisos() {
  const u = useUsuario();
  const navigate = useNavigate();
  const { programa, auditorias, mapa, cargando } = useData();
  const [lista, setLista] = useState<EventoAuditoria[] | null>(null);
  const [modo, setModo] = useState<'dia' | 'pronto'>('dia');
  const [tick, setTick] = useState(0);

  const hoy = hoyISO();
  const manana = sumarDias(hoy, 1);
  const mios = useMemo(
    () => construirEventos(programa, auditorias).filter((e) => asignadoA(e, u) && e.estado !== 'realizada' && e.estado !== 'cancelada' && (e.fecha === hoy || e.fecha === manana)),
    [programa, auditorias, u, hoy, manana],
  );

  // Revisión cada minuto (para el aviso de 30 minutos antes)
  useEffect(() => {
    const t = window.setInterval(() => setTick((x) => x + 1), 60_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (cargando || lista) return;
    // 30 minutos antes
    const pronto = mios.filter((e) => {
      const m = minutosPara(e, hoy);
      return m !== null && m >= 0 && m <= MIN_ANTES && !leer(`fma-compromiso-30-${e.id}-${e.fecha}`);
    });
    if (pronto.length) {
      pronto.forEach((e) => guardar(`fma-compromiso-30-${e.id}-${e.fecha}`, '1'));
      setModo('pronto');
      setLista(pronto);
      return;
    }
    // Resumen diario al entrar
    const clave = `fma-compromisos-dia-${u.id}`;
    if (mios.length && leer(clave) !== hoy) {
      guardar(clave, hoy);
      setModo('dia');
      setLista(mios);
    }
  }, [cargando, mios, hoy, u.id, tick, lista]);

  if (!lista) return null;
  const cerrar = () => setLista(null);
  const minutos = modo === 'pronto' ? minutosPara(lista[0], hoy) : null;

  return (
    <Modal
      open
      onClose={cerrar}
      title={
        <span className="flex items-center gap-2">
          <BellRing className="h-5 w-5 text-brand" />
          {modo === 'pronto' ? `Comienza ${minutos !== null && minutos > 0 ? `en ${minutos} minuto(s)` : 'ahora'}` : 'Tus compromisos de hoy y mañana'}
        </span>
      }
      footer={<Button variant="primary" onClick={cerrar}>Entendido</Button>}
    >
      <ul className="space-y-2.5">
        {lista.map((e) => {
          const rol = e.liderId === u.auditorId ? (e.tipo === 'auditoria' ? 'Auditor líder' : 'Responsable') : 'Equipo';
          const otros = [e.liderId, ...e.equipoIds].filter((id) => id && id !== u.auditorId).map((id) => mapa.auditores[id]?.nombre).filter(Boolean);
          return (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => { cerrar(); navigate(`/calendario?ver=${e.id}`); }}
                className="w-full rounded-xl border border-zinc-200 p-3 text-left transition-colors hover:border-zinc-400 hover:bg-zinc-50"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-panel px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand">{TIPO_PROGRAMA[e.tipo].label}</span>
                  <b className="text-zinc-900">{mapa.areas[e.areaId]?.nombre ?? 'Área'}</b>
                  <span className="text-xs text-zinc-500">{mapa.sucursales[e.sucursalId]?.nombre}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-700">
                  <span className="flex items-center gap-1.5"><CalendarClock className="h-4 w-4 text-zinc-400" /><b>{e.fecha === hoy ? 'Hoy' : 'Mañana'}</b>{e.hora ? ` · ${e.hora} h` : ' · sin hora'}</span>
                  <span className="flex items-center gap-1.5">{e.modalidad === 'online' ? <Monitor className="h-4 w-4 text-zinc-400" /> : <MapPin className="h-4 w-4 text-zinc-400" />}{MODALIDAD[e.modalidad ?? 'presencial']}</span>
                  <span className="flex items-center gap-1.5"><Users className="h-4 w-4 text-zinc-400" />{rol}{otros.length ? ` · con ${otros.join(', ')}` : ''}</span>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-zinc-500">Toca una actividad para verla en el calendario.</p>
    </Modal>
  );
}
