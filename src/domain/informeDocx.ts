// Genera el informe Word con la estructura de la plantilla "Informe auditoria interno versión N°10 2024".
// Función pura (sin navegador) para poder probarla en Node.
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import type { InformeSnapshot } from '../types';
import { firmaBytes, firmaDe } from '../lib/firmas';
import { EDICION_14001_DEFECTO, versionNorma } from './edicion';
import { ESTADOS_HALLAZGO } from '../lib/constants';

export interface ImagenInforme {
  data: Uint8Array;
  ancho: number;
  alto: number;
}

const CONTENT = 8504; // A4 con márgenes de la plantilla (1701 twips)
const FONT = 'Calibri';
const GRIS = 'D9D9D9';
const borde = { style: BorderStyle.SINGLE, size: 4, color: '808080' };
const bordes = { top: borde, bottom: borde, left: borde, right: borde };
const ESTADO: Record<string, string> = ESTADOS_HALLAZGO;
const NORMA_TXT: Record<string, string> = { 'ISO 9001': 'ISO 9001:2015', 'ISO 14001': 'ISO 14001:2015', 'ISO 45001': 'ISO 45001:2018' };

const REV: Record<string, string> = { envio: 'Enviada a revisión', observacion: 'Devuelta con observaciones', aprobacion: 'Aprobada', emision: 'Aprobada y emitida', reapertura: 'Reabierta' };


const fecha = (d: string | null) => (d ? d.split('-').reverse().join('-') : '—');

function parrafos(texto: string, opts: { bold?: boolean; size?: number; italics?: boolean } = {}): Paragraph[] {
  const lineas = (texto || '—').split(/\r?\n/);
  return lineas.map((l) => new Paragraph({ spacing: { after: 40 }, children: [new TextRun({ text: l, font: FONT, size: opts.size ?? 20, bold: opts.bold, italics: opts.italics })] }));
}

/** Imagen de firma (PNG transparente) escalada a un alto dado, o null si la persona no tiene firma registrada. */
function imagenFirma(nombre: string | null | undefined, alto: number): ImageRun | null {
  const f = firmaDe(nombre);
  if (!f) return null;
  return new ImageRun({ type: 'png', data: firmaBytes(f), transformation: { width: Math.round((alto * f.ancho) / f.alto), height: alto } });
}

/** Nombre del auditor líder con su firma debajo (portada). */
function celdaLider(nombre: string, firma: ImageRun | null): string | Paragraph[] {
  if (!firma) return nombre;
  return [new Paragraph({ children: [new TextRun({ text: nombre, font: FONT })] }), new Paragraph({ spacing: { before: 40 }, children: [firma] })];
}

const normNombre = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Integrantes del equipo con su firma debajo (portada). La firma solo aparece si esa persona dio su V°B° en la app. */
function celdaEquipo(miembros: { nombre: string; firma: ImageRun | null }[]): string | Paragraph[] {
  if (!miembros.length) return '—';
  if (!miembros.some((m) => m.firma)) return miembros.map((m) => `- ${m.nombre}`).join('\n');
  return miembros.flatMap((m) => [
    new Paragraph({ spacing: { before: 40 }, children: [new TextRun({ text: `- ${m.nombre}`, font: FONT })] }),
    ...(m.firma ? [new Paragraph({ spacing: { after: 60 }, indent: { left: 200 }, children: [m.firma] })] : []),
  ]);
}

function celda(contenido: string | Paragraph[], ancho: number, o: { header?: boolean; bold?: boolean } = {}) {
  const children = typeof contenido === 'string' ? parrafos(contenido, { bold: o.header || o.bold }) : contenido;
  return new TableCell({
    borders: bordes,
    width: { size: ancho, type: WidthType.DXA },
    shading: o.header ? { fill: GRIS, type: ShadingType.CLEAR, color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    verticalAlign: VerticalAlign.CENTER,
    children,
  });
}

function tabla(columnas: { titulo: string; ancho: number }[], filas: (string | Paragraph[])[][]) {
  return new Table({
    width: { size: CONTENT, type: WidthType.DXA },
    columnWidths: columnas.map((c) => c.ancho),
    rows: [
      new TableRow({ tableHeader: true, children: columnas.map((c) => celda(c.titulo, c.ancho, { header: true })) }),
      ...(filas.length ? filas : [columnas.map(() => '—')]).map((f) => new TableRow({ cantSplit: true, children: f.map((v, i) => celda(v, columnas[i].ancho)) })),
    ],
  });
}

const h1 = (text: string, saltoPagina = false) =>
  new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: saltoPagina, spacing: { before: 240, after: 160 }, children: [new TextRun({ text, font: FONT, bold: true, size: 26 })] });

export function construirDocumentoInforme(s: InformeSnapshot, logo: Uint8Array | null, imagenes: Record<string, ImagenInforme>): Document {
  // ---------- Encabezado ----------
  const header = new Header({
    children: [
      new Table({
        width: { size: CONTENT, type: WidthType.DXA },
        columnWidths: [1600, 4904, 2000],
        rows: [
          new TableRow({
            children: [
              new TableCell({ borders: bordes, width: { size: 1600, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: logo ? [new ImageRun({ type: 'png', data: logo, transformation: { width: 60, height: 60 } })] : [new TextRun({ text: 'FMA', bold: true, font: FONT })] })] }),
              new TableCell({ borders: bordes, width: { size: 4904, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'INFORME DE AUDITORÍA INTERNA', bold: true, font: FONT, size: 26 })] })] }),
              new TableCell({
                borders: bordes,
                width: { size: 2000, type: WidthType.DXA },
                verticalAlign: VerticalAlign.CENTER,
                children: [
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Versión 11/2026', font: FONT, size: 18 })] }),
                  new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'Informe', font: FONT, size: 16, color: '555555' })] }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const footer = new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [new TextRun({ font: FONT, size: 16, children: ['Auditoría ', s.codigo, ' · Página ', PageNumber.CURRENT, ' de ', PageNumber.TOTAL_PAGES] })],
      }),
    ],
  });

  // ---------- Portada / metadata ----------
  // La firma del líder solo se estampa cuando el informe ya fue aprobado por él en la app.
  const apLider = s.aprobaciones.find((x) => x.rol === 'auditor_lider');
  const nombreLider = apLider?.nombre ?? s.auditorLider;
  // Equipo en el orden de la auditoría; cada integrante firma con su propio V°B° (el líder ya firma arriba)
  const apEquipo = s.aprobaciones.filter((x) => x.rol === 'equipo');
  const equipo = s.equipo.map((nombre) => {
    const esLider = normNombre(nombre) === normNombre(s.auditorLider);
    const ap = esLider ? undefined : apEquipo.find((x) => normNombre(x.nombre) === normNombre(nombre));
    return { nombre, esLider, ap };
  });
  const meta: [string, string | Paragraph[]][] = [
    ['Auditoría Nº', s.codigo],
    ['Sucursal', s.sucursal],
    ['Objetivos de la Auditoría', s.objetivos],
    ['Alcance', s.alcance],
    ['Normas de Referencia', s.normas.map((n) => versionNorma(n, s.edicion14001 ?? EDICION_14001_DEFECTO)).join('\n')],
    ['Auditor Líder', celdaLider(s.auditorLider, apLider ? imagenFirma(nombreLider, 42) : null)],
    ['Equipo Auditor', celdaEquipo(equipo.map((m) => ({ nombre: m.nombre, firma: m.ap ? imagenFirma(m.ap.nombre, 36) : null })))],
    ['Área auditada', s.area],
    ['Fecha de Realización', fecha(s.fechaRealizacion)],
    ['N° de No Conformidades', String(s.totalNC)],
    ['N° de Oportunidades de mejora', String(s.totalOM)],
  ];
  const tablaMeta = new Table({
    width: { size: CONTENT, type: WidthType.DXA },
    columnWidths: [2800, 5704],
    rows: meta.map(([k, v]) => new TableRow({ cantSplit: true, children: [celda(k, 2800, { header: true }), celda(v, 5704)] })),
  });

  const apJefe = s.aprobaciones.find((x) => x.rol === 'jefe_area');
  const firma = (titulo: string, nombre: string, fechaAp?: string, img?: ImageRun | null) => [
    img
      ? new Paragraph({ spacing: { before: 120 }, alignment: AlignmentType.CENTER, children: [img] })
      : new Paragraph({ spacing: { before: 600 }, alignment: AlignmentType.CENTER, children: [] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: '______________________', font: FONT })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: titulo, bold: true, font: FONT, size: 18 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: nombre || ' ', font: FONT, size: 18 })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: fechaAp ? `Aprobado en app: ${fecha(fechaAp.slice(0, 10))}` : ' ', font: FONT, size: 14, color: '555555' })] }),
  ];
  const tablaFirmas = new Table({
    width: { size: CONTENT, type: WidthType.DXA },
    columnWidths: [2835, 2835, 2834],
    rows: [
      new TableRow({ children: [new TableCell({ columnSpan: 3, borders: bordes, shading: { fill: GRIS, type: ShadingType.CLEAR, color: 'auto' }, children: parrafos('Aprobación del documento', { bold: true }) })] }),
      new TableRow({
        children: [
          new TableCell({ borders: bordes, width: { size: 2835, type: WidthType.DXA }, children: firma('Auditor Líder', nombreLider, apLider?.fecha, apLider ? imagenFirma(nombreLider, 48) : null) }),
          new TableCell({
            borders: bordes,
            width: { size: 2835, type: WidthType.DXA },
            children: equipo.filter((m) => !m.esLider).length
              ? equipo.filter((m) => !m.esLider).flatMap((m) => firma('Equipo auditor', m.nombre, m.ap?.fecha, m.ap ? imagenFirma(m.ap.nombre, 40) : null))
              : firma('Equipo auditor', '—'),
          }),
          new TableCell({ borders: bordes, width: { size: 2834, type: WidthType.DXA }, children: firma('Jefe de área / Encargado de área', apJefe?.nombre ?? s.auditados, apJefe?.fecha) }),
        ],
      }),
    ],
  });

  // ---------- Secciones ----------
  const resultados = tabla(
    [{ titulo: 'Id', ancho: 600 }, { titulo: 'NC / O.M.', ancho: 1000 }, { titulo: 'Requisito / Norma', ancho: 1800 }, { titulo: 'Descripción del Hallazgo', ancho: 5104 }],
    s.hallazgos.map((h) => [String(h.correlativo), h.tipo, h.requisitos.join('\n') || '—', h.descripcion]),
  );

  const seguimiento = tabla(
    [{ titulo: 'Id', ancho: 600 }, { titulo: 'NC / O.M.', ancho: 1000 }, { titulo: 'Corrección del hallazgo (Cómo solucionó la evidencia)', ancho: 3200 }, { titulo: 'Acción correctiva (Qué acción se implementará de forma definitiva)', ancho: 3704 }],
    s.hallazgos.map((h) => [
      String(h.correlativo),
      h.tipo,
      h.correccion || '—',
      [
        ...(h.causaRaiz ? parrafos(`Causa raíz: ${h.causaRaiz}`, { italics: true, size: 18 }) : []),
        ...(h.acciones.length ? h.acciones.flatMap((a) => parrafos(`• ${a}`)) : parrafos('—')),
      ],
    ]),
  );

  const eficacia = tabla(
    [{ titulo: 'Id', ancho: 600 }, { titulo: 'NC / O.M.', ancho: 1000 }, { titulo: 'Fecha de realización', ancho: 1400 }, { titulo: 'Nivel de importancia', ancho: 1300 }, { titulo: 'Análisis de eficacia (Qué impacto han tenido las acciones correctivas)', ancho: 4204 }],
    s.hallazgos.map((h) => [
      String(h.correlativo),
      h.tipo,
      fecha(h.verificacionFecha),
      h.nivel,
      h.verificacionResultado
        ? [...parrafos(h.verificacionResultado === 'eficaz' ? 'EFICAZ' : 'NO EFICAZ', { bold: true }), ...parrafos(h.verificacionAnalisis), ...parrafos(`Estado: ${ESTADO[h.estado] ?? h.estado}`, { size: 16, italics: true })]
        : parrafos(`Eficacia por verificar · Estado: ${ESTADO[h.estado] ?? h.estado}`, { italics: true }),
    ]),
  );

  const fotos = s.evidencias.filter((e) => imagenes[e.id]);
  const evidencia = fotos.length
    ? new Table({
        width: { size: CONTENT, type: WidthType.DXA },
        columnWidths: [4252, 4252],
        rows: fotos.map((e) => {
          const img = imagenes[e.id];
          const maxW = 260;
          const w = img.ancho ? Math.min(maxW, img.ancho) : maxW;
          const hgt = img.ancho && img.alto ? Math.round((w * img.alto) / img.ancho) : Math.round(maxW * 0.75);
          return new TableRow({
            cantSplit: true,
            children: [
              new TableCell({ borders: bordes, width: { size: 4252, type: WidthType.DXA }, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: 'jpg', data: img.data, transformation: { width: w, height: Math.min(hgt, 340) } })] })] }),
              celda([...(e.hallazgoCorrelativo ? parrafos(`Hallazgo Id ${e.hallazgoCorrelativo}`, { bold: true }) : []), ...parrafos(e.descripcion || 'Sin descripción')], 4252),
            ],
          });
        }),
      })
    : new Paragraph({ children: [new TextRun({ text: 'Sin evidencia fotográfica registrada.', font: FONT, italics: true, size: 20 })] });

  return new Document({
    creator: 'FMA AuditoriAPP',
    title: `Informe de auditoría interna ${s.codigo}`,
    features: { updateFields: true },
    styles: {
      default: { document: { run: { font: FONT, size: 20 } } },
      paragraphStyles: [
        { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: FONT, size: 26, bold: true, color: '000000' }, paragraph: { spacing: { before: 240, after: 160 }, outlineLevel: 0 } },
      ],
    },
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, right: 1701, bottom: 1417, left: 1701, header: 708, footer: 708 } } },
        headers: { default: header },
        footers: { default: footer },
        children: [
          new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 240 }, children: [new TextRun({ text: 'INFORME DE AUDITORÍA INTERNA FMA', bold: true, font: FONT, size: 28 })] }),
          tablaMeta,
          new Paragraph({ text: '' }),
          tablaFirmas,
          new Paragraph({ children: [new PageBreak()] }),
          new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: 'Índice', bold: true, font: FONT, size: 28 })] }),
          new TableOfContents('Índice', { hyperlink: true, headingStyleRange: '1-1' }),
          h1('RESULTADOS DE LA AUDITORÍA', true),
          resultados,
          h1('NOTAS'),
          ...parrafos(s.notas || 'Sin notas.'),
          h1('RESULTADOS DEL SEGUIMIENTO DE AUDITORÍA', true),
          seguimiento,
          h1('VERIFICACIÓN DE EFICACIA', true),
          eficacia,
          h1('CONTROL DE REVISIONES', true),
          tabla(
            [{ titulo: 'N°', ancho: 500 }, { titulo: 'Fecha', ancho: 1400 }, { titulo: 'Revisión', ancho: 1900 }, { titulo: 'Responsable', ancho: 1800 }, { titulo: 'Comentario', ancho: 2904 }],
            (s.revisiones ?? []).map((r, i) => [String(i + 1), r.fecha.slice(0, 10).split('-').reverse().join('-'), `${REV[r.tipo] ?? r.tipo}${r.version ? ` v${r.version}` : ''}`, r.usuarioNombre, r.comentario || '—']),
          ),
          h1('EVIDENCIA FOTOGRÁFICA', true),
          evidencia,
        ],
      },
    ],
  });
}

// ---------- Plan de auditoría (para enviar al área antes de auditar) ----------
export interface DatosPlanDoc {
  codigo: string;
  anio: number;
  objetivos: string;
  alcance: string;
  sucursal: string;
  area: string;
  fechaPlanificada: string | null;
  auditorLider: string;
  equipo: string[];
  auditados: string;
  normas: string[];
  puntos: { titulo: string; grupo: string; requisitos: string[]; referencia: string | null }[];
}

export function construirDocumentoPlan(p: DatosPlanDoc, logo: Uint8Array | null): Document {
  const header = new Header({
    children: [
      new Table({
        width: { size: CONTENT, type: WidthType.DXA },
        columnWidths: [1600, 4904, 2000],
        rows: [
          new TableRow({
            children: [
              new TableCell({ borders: bordes, width: { size: 1600, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: logo ? [new ImageRun({ type: 'png', data: logo, transformation: { width: 60, height: 60 } })] : [new TextRun({ text: 'FMA', bold: true, font: FONT })] })] }),
              new TableCell({ borders: bordes, width: { size: 4904, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'PLAN DE AUDITORÍA INTERNO', bold: true, font: FONT, size: 26 })] })] }),
              new TableCell({ borders: bordes, width: { size: 2000, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Auditoría ${p.codigo}`, font: FONT, size: 18 })] })] }),
            ],
          }),
        ],
      }),
    ],
  });
  const meta: [string, string | Paragraph[]][] = [
    ['Año', String(p.anio)],
    ['Auditoría N°', p.codigo],
    ['Objetivo', p.objetivos],
    ['Alcance', p.alcance],
    ['Lugar de realización', `${p.area} · ${p.sucursal}`],
    ['Fecha planificada', fecha(p.fechaPlanificada)],
    ['Normas de referencia', p.normas.map((n) => NORMA_TXT[n] ?? n).join(' · ')],
    ['Equipo auditor', [`Auditor líder: ${p.auditorLider}`, ...p.equipo.filter((e) => e !== p.auditorLider).map((e) => `Auditor: ${e}`)].join('\n')],
    ...(firmaDe(p.auditorLider) ? [['Firma auditor líder', [new Paragraph({ children: [imagenFirma(p.auditorLider, 42)!] })]] as [string, Paragraph[]]] : []),
    ['Auditado (jefe / encargado)', p.auditados || '—'],
  ];
  const tablaMeta = new Table({
    width: { size: CONTENT, type: WidthType.DXA },
    columnWidths: [2600, 5904],
    rows: meta.map(([k, v]) => new TableRow({ cantSplit: true, children: [celda(k, 2600, { header: true }), celda(v, 5904)] })),
  });
  // Mismo formato que los planes FMA: puntos en el orden del documento del área
  const requisitosCelda = p.puntos.flatMap((x) => parrafos(x.titulo, { size: 18 }));
  const plan = new Table({
    width: { size: CONTENT, type: WidthType.DXA },
    columnWidths: [1800, 4904, 1800],
    rows: [
      new TableRow({ tableHeader: true, children: [celda('Proceso a auditar', 1800, { header: true }), celda('Requisitos a auditar', 4904, { header: true }), celda('Auditor(es)', 1800, { header: true })] }),
      new TableRow({ children: [celda(p.area.toUpperCase(), 1800, { bold: true }), celda(requisitosCelda.length ? requisitosCelda : parrafos('—'), 4904), celda([p.auditorLider, ...p.equipo.filter((e) => e !== p.auditorLider)].join('\n'), 1800)] }),
      new TableRow({ children: [new TableCell({ columnSpan: 3, borders: bordes, shading: { fill: GRIS, type: ShadingType.CLEAR, color: 'auto' }, children: parrafos('Trabajo de auditores', { bold: true }) })] }),
      new TableRow({ children: [new TableCell({ columnSpan: 3, borders: bordes, shading: { fill: GRIS, type: ShadingType.CLEAR, color: 'auto' }, children: parrafos('Reunión de cierre parcial de auditoría', { bold: true }) })] }),
    ],
  });
  return new Document({
    creator: 'FMA AuditoriAPP',
    title: `Plan de auditoría ${p.codigo}`,
    styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    sections: [
      {
        properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, right: 1701, bottom: 1417, left: 1701, header: 708, footer: 708 } } },
        headers: { default: header },
        children: [tablaMeta, new Paragraph({ text: '' }), plan],
      },
    ],
  });
}

// ---------- Aviso de NC reincidente (v1.4.0) ----------
/** Una NC reincidente dentro del aviso. */
export interface NcReincidente {
  codigo: string;
  correlativo: number;
  tipo: 'NC' | 'OM';
  nivel: string;
  requisitos: string[];
  descripcion: string;
  correccion: string;
  causaRaiz: string;
  acciones: { descripcion: string; responsable: string; fechaCompromiso: string; implementada: boolean; fechaImplementacion: string | null }[];
  verificaciones: { fecha: string; resultado: 'eficaz' | 'no_eficaz'; analisis: string; auditor: string }[];
  inicioPlazo: string;
  finPlazo: string;
  sinTratamiento: boolean;
}

/** Aviso para un área: una carta con todas sus NC reincidentes. */
export interface AvisoArea {
  area: string;
  sucursal: string;
  encargado: string;
  hallazgos: NcReincidente[];
}

export interface DatosAvisos {
  areas: AvisoArea[];
  diasHabiles: number;
  auditorLider: string;
  emitidoPor: string;
  fechaEmision: string;
  /** reincidencia: plazo vencido sin eficacia (por defecto). plazo: notifica el inicio del plazo de corrección. */
  modo?: 'reincidencia' | 'plazo';
}

function seccionArea(av: AvisoArea, d: DatosAvisos): (Paragraph | Table)[] {
  const titulo = (t: string, nivel = 22) => new Paragraph({ spacing: { before: 240, after: 100 }, keepNext: true, children: [new TextRun({ text: t, bold: true, font: FONT, size: nivel })] });
  const n = av.hallazgos.length;
  const varias = n > 1;
  const listado = av.hallazgos.map((h) => `${h.codigo} #${h.correlativo}`).join(', ');
  const resumen = new Table({
    width: { size: CONTENT, type: WidthType.DXA },
    columnWidths: [1500, 3404, 2000, 1600],
    rows: [
      new TableRow({ tableHeader: true, children: [celda('Hallazgo', 1500, { header: true }), celda('Requisito(s)', 3404, { header: true }), celda('Plazo de corrección', 2000, { header: true }), celda(d.modo === 'plazo' ? 'Vence' : 'Resultado', 1600, { header: true })] }),
      ...av.hallazgos.map((h) => new TableRow({ cantSplit: true, children: [
        celda(`${h.codigo} #${h.correlativo}\n${h.tipo} · ${h.nivel}`, 1500),
        celda(h.requisitos.join('\n') || '—', 3404),
        celda(`${fecha(h.inicioPlazo)} al ${fecha(h.finPlazo)}`, 2000),
        celda(d.modo === 'plazo' ? fecha(h.finPlazo) : h.sinTratamiento ? 'Sin tratamiento' : 'No eficaz', 1600),
      ] })),
    ],
  });

  const detalle = av.hallazgos.flatMap((h, i) => {
    const acciones = h.acciones.length
      ? tabla(
          [{ titulo: 'Acción informada por el área', ancho: 3904 }, { titulo: 'Responsable', ancho: 1800 }, { titulo: 'Compromiso', ancho: 1300 }, { titulo: 'Situación', ancho: 1500 }],
          h.acciones.map((a) => [a.descripcion, a.responsable, fecha(a.fechaCompromiso), a.implementada ? `Implementada ${fecha(a.fechaImplementacion)}` : 'No implementada']),
        )
      : new Paragraph({ children: [new TextRun({ text: 'El área no registró acciones correctivas.', italics: true, font: FONT })] });
    const verifs = tabla(
      [{ titulo: 'Fecha', ancho: 1200 }, { titulo: 'Resultado', ancho: 1300 }, { titulo: 'Análisis de eficacia', ancho: 4204 }, { titulo: 'Auditor', ancho: 1800 }],
      h.verificaciones.map((v) => [fecha(v.fecha), v.resultado === 'eficaz' ? 'EFICAZ' : 'NO EFICAZ', v.analisis, v.auditor]),
    );
    return [
      titulo(`${i + 2}. Hallazgo ${h.codigo} #${h.correlativo} · ${h.tipo === 'NC' ? 'No conformidad' : 'Oportunidad de mejora'}`),
      new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: 'Descripción', bold: true, font: FONT })] }),
      ...parrafos(h.descripcion),
      new Paragraph({ spacing: { before: 120, after: 60 }, children: [new TextRun({ text: 'Tratamiento informado por el área', bold: true, font: FONT })] }),
      ...parrafos(`Corrección: ${h.correccion || '—'}`),
      ...parrafos(`Causa raíz: ${h.causaRaiz || '—'}`),
      acciones,
      new Paragraph({ spacing: { before: 120, after: 60 }, keepNext: true, children: [new TextRun({ text: 'Verificaciones de eficacia', bold: true, font: FONT })] }),
      verifs,
    ];
  });

  const conclusionPlazo = `La verificación de eficacia constató que las acciones del área no eliminaron la causa de ${varias ? `los ${n} hallazgos indicados` : 'el hallazgo indicado'}. Se otorga${varias ? ' a cada uno' : ''} un plazo de ${d.diasHabiles} días hábiles, contados desde la fecha de verificación, para corregir y dar solución, registrando una nueva acción correctiva con su responsable y fecha de implementación. Si al vencer el plazo no existe una verificación eficaz, ${varias ? 'los hallazgos se cerrarán' : 'el hallazgo se cerrará'} como NO EFICAZ y se ${varias ? 'declararán' : 'declarará'} NO CONFORMIDAD REINCIDENTE, levantándose una No Conformidad contra la cláusula 10.2 (No conformidad y acción correctiva) en la próxima auditoría del área.`;
  const conclusionReinc = `Habiéndose verificado que las acciones del área no eliminaron la causa de ${varias ? `los ${n} hallazgos indicados` : 'el hallazgo indicado'}, se otorgó${varias ? ' a cada uno' : ''} un plazo de ${d.diasHabiles} días hábiles para corregir y dar solución. Vencido dicho plazo sin una verificación eficaz, ${varias ? 'los hallazgos se cierran' : 'el hallazgo se cierra'} como NO EFICAZ (o sin tratamiento, cuando el área no registró acciones) y se ${varias ? 'declaran' : 'declara'} NO CONFORMIDAD REINCIDENTE. En la próxima auditoría del área se levantará una No Conformidad contra la cláusula 10.2 (No conformidad y acción correctiva) de las normas aplicables, y se verificará nuevamente su tratamiento.`;
  const firmaImg = imagenFirma(d.auditorLider, 48);

  return [
    new Paragraph({ spacing: { before: 240, after: 160 }, alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `${av.sucursal || 'Santiago'}, ${fecha(d.fechaEmision)}`, font: FONT })] }),
    new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: `Señor(a) ${av.encargado || 'encargado(a) del área'}`, font: FONT })] }),
    new Paragraph({ spacing: { after: 60 }, children: [new TextRun({ text: `Área ${av.area} · ${av.sucursal}`, bold: true, font: FONT })] }),
    new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: varias
      ? (d.modo === 'plazo'
        ? `Por medio del presente se informa que ${n} hallazgos de auditoría interna del área ${av.area} (${listado}) fueron verificados como NO EFICACES y se otorga un plazo de corrección.`
        : `Por medio del presente se informa el cierre del seguimiento de ${n} hallazgos de auditoría interna del área ${av.area} (${listado}) y su condición de reincidentes.`)
      : (d.modo === 'plazo'
        ? `Por medio del presente se informa que el hallazgo ${listado} de auditoría interna del área ${av.area} fue verificado como NO EFICAZ y se otorga un plazo de corrección.`
        : `Por medio del presente se informa el cierre del seguimiento del hallazgo ${listado} de auditoría interna del área ${av.area} y su condición de reincidente.`), font: FONT })] }),
    titulo('1. Resumen'),
    resumen,
    ...detalle,
    titulo(`${n + 2}. ${d.modo === 'plazo' ? 'Plazo de corrección' : 'Conclusión'}`),
    ...parrafos(d.modo === 'plazo' ? conclusionPlazo : conclusionReinc),
    firmaImg ? new Paragraph({ spacing: { before: 360 }, alignment: AlignmentType.CENTER, keepNext: true, children: [firmaImg] }) : new Paragraph({ spacing: { before: 720 }, keepNext: true, children: [] }),
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, children: [new TextRun({ text: '______________________________', font: FONT })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, children: [new TextRun({ text: d.auditorLider, bold: true, font: FONT })] }),
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, children: [new TextRun({ text: 'Auditor líder · Sistema de Gestión Integrado', font: FONT, size: 18 })] }),
    new Paragraph({ spacing: { before: 200 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Emitido por ${d.emitidoPor} el ${fecha(d.fechaEmision)} desde FMA AuditoriAPP`, font: FONT, size: 16, color: '555555' })] }),
  ];
}

/**
 * Aviso de NC reincidente: una carta por área (cada una en su propia página) con todas sus NC
 * cerradas sin eficacia tras el plazo de corrección.
 */
export function construirAvisoReincidencia(d: DatosAvisos, logo: Uint8Array | null): Document {
  const header = new Header({
    children: [
      new Table({
        width: { size: CONTENT, type: WidthType.DXA },
        columnWidths: [1600, 4904, 2000],
        rows: [
          new TableRow({
            children: [
              new TableCell({ borders: bordes, width: { size: 1600, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: logo ? [new ImageRun({ type: 'png', data: logo, transformation: { width: 60, height: 60 } })] : [new TextRun({ text: 'FMA', bold: true, font: FONT })] })] }),
              new TableCell({ borders: bordes, width: { size: 4904, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: d.modo === 'plazo' ? 'NOTIFICACIÓN DE PLAZO DE CORRECCIÓN' : 'AVISO DE NO CONFORMIDAD REINCIDENTE', bold: true, font: FONT, size: 26 })] })] }),
              new TableCell({ borders: bordes, width: { size: 2000, type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER, children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: `Emitido ${fecha(d.fechaEmision)}`, font: FONT, size: 18 })] })] }),
            ],
          }),
        ],
      }),
    ],
  });
  const total = d.areas.reduce((a, x) => a + x.hallazgos.length, 0);
  return new Document({
    creator: 'FMA AuditoriAPP',
    title: d.modo === 'plazo' ? `Notificación de plazo de corrección (${total})` : `Aviso de NC reincidente (${total})`,
    styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    // Una sección por área: cada carta parte en una página nueva y se puede imprimir o enviar por separado
    sections: d.areas.map((av) => ({
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, right: 1701, bottom: 1417, left: 1701, header: 708, footer: 708 } } },
      headers: { default: header },
      children: seccionArea(av, d),
    })),
  });
}
