import {
  AiFinding,
  AiRecommendation,
  AiUserStory,
  NIELSEN_HEURISTICS,
  Priority,
  Severity,
  UX_CATEGORIES,
} from '../ai/ai.types';
import {
  AiOutputError,
  normalizeCategory,
  normalizeHeuristic,
  normalizePriority,
  normalizeSeverity,
  parseJsonLoose,
} from '../ai/ai-normalizer';
import { MATRIX_CRITERIA, MatrixCriterion } from '../comparison/comparison.service';
import {
  AppliedChangeItem,
  DomAuditReport,
  DomAuditStrength,
  HeuristicMatrixRow,
  HeuristicStatus,
  IhcMatrixResult,
  ImageAuditReport,
  ImprovementTask,
  InterfaceEvaluationResult,
  StylePreset,
  TargetType,
} from './redesign.types';

export interface EvaluationPromptContext {
  title: string;
  targetType: TargetType;
  flowObjective: string;
  userProfile?: string;
  observations?: string;
  domAudit?: DomAuditReport;
  imageAudit?: ImageAuditReport;
  hasImage?: boolean;
  testTasks?: string[];
  rawHtmlSnippet?: string;
}

const FIBONACCI = [1, 2, 3, 5, 8, 13];
const str = (v: unknown, max = 600): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '';
const asArray = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const clampScore = (v: unknown, fallback = 3): number => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(5, Math.max(1, Math.round(n)));
};
const round1 = (n: number) => Math.round(n * 10) / 10;

export const EVALUATION_SYSTEM_PROMPT = `
Eres un ingeniero senior especialista en Interacción Humano-Computador (IHC), usabilidad (ISO 9241-11, ISO 9241-210),
las 10 heurísticas de Nielsen, leyes Gestalt, Ley de Fitts, principios de Norman y accesibilidad WCAG 2.1 AA.
Evalúas cualquier interfaz, prototipo HTML o flujo de usuario para identificar QUÉ FUNCIONA, QUÉ FALLA,
generar las matrices de evaluación IHC y proponer tareas concretas de mejora.

REGLAS ESTRICTAS:
1. Responde ÚNICAMENTE con un objeto JSON válido. Sin texto fuera del JSON y sin bloques \`\`\`.
2. Todo en español neutro, claro y accionable.
3. No asumas una única aplicación ni dominio fijo; adapta tu análisis exactamente al objetivo/flujo, HTML o imagen recibidos.
   NO inventes métricas, porcentajes, tiempos ni fallos que no estén respaldados por la evidencia recibida.
   Distingue claramente en cada hallazgo "origen_evidencia": usa "observado" cuando proviene directamente del DOM/imagen/observación del usuario, e "inferido_ihc" cuando es una inferencia heurística probable sobre el flujo.
4. "categoria" debe ser EXACTAMENTE una de: ${UX_CATEGORIES.join(' | ')}.
5. "heuristica" debe ser EXACTAMENTE una de: ${NIELSEN_HEURISTICS.join(' | ')}.
6. "severidad" es un entero: 1 Cosmético, 2 Menor, 3 Mayor, 4 Catastrófico.
7. "prioridad" es "Alta", "Media" o "Baja".
8. "matriz_ihc" evalúa del 1 al 5: clarity, learnability, efficiency, effectiveness, errorPrevention, satisfaction, y justifica cada criterio.
9. "matriz_heuristica" incluye las 10 heurísticas de Nielsen con estado ("cumple" | "parcial" | "falla"), puntaje (1-5) y observación concreta.
10. "tareas_mejora" incluye tareas técnicas y de diseño concretas con fase ("Análisis" | "Diseño" | "Desarrollo" | "Pruebas"), tipo ("Mejora" | "Nuevo" | "Error") y horas_estimadas (0.5 a 16).

ESQUEMA EXACTO:
{
  "resumen": "string (3-5 oraciones sobre qué funciona, qué falla y el impacto en el flujo)",
  "que_funciona": [
    { "aspecto": "string", "evidencia": "string", "principio_ihc": "string" }
  ],
  "hallazgos": [
    {
      "titulo": "string",
      "descripcion": "string",
      "categoria": "string",
      "heuristica": "string",
      "severidad": 3,
      "pantalla": "string",
      "evidencia": "string",
      "frecuencia": "string",
      "origen_evidencia": "observado"
    }
  ],
  "matriz_ihc": {
    "clarity": 3,
    "learnability": 3,
    "efficiency": 3,
    "effectiveness": 3,
    "errorPrevention": 3,
    "satisfaction": 3,
    "justificaciones": {
      "clarity": "string",
      "learnability": "string",
      "efficiency": "string",
      "effectiveness": "string",
      "errorPrevention": "string",
      "satisfaction": "string"
    }
  },
  "matriz_heuristica": [
    { "heuristica": "Nielsen #1: Visibilidad del estado del sistema", "estado": "parcial", "puntaje": 3, "observacion": "string" }
  ],
  "recomendaciones": [
    { "pantalla": "string", "recomendacion": "string", "fundamento": "string", "prioridad": "Alta" }
  ],
  "historias_usuario": [
    {
      "titulo": "Como ..., quiero ..., para ...",
      "criterio_aceptacion": "string",
      "prioridad": "Alta",
      "modulo": "UI",
      "valor_negocio": 8,
      "story_points": 3,
      "tareas": ["string"]
    }
  ],
  "tareas_mejora": [
    {
      "titulo": "string",
      "fase": "Diseño",
      "tipo": "Mejora",
      "horas_estimadas": 3,
      "prioridad": "Alta",
      "heuristica": "string",
      "hallazgo_idx": 0
    }
  ]
}
`.trim();

export function buildEvaluationPrompt(ctx: EvaluationPromptContext): string {
  const lines: string[] = [
    `Título: ${ctx.title}`,
    `Modo de entrada: ${ctx.targetType}`,
    `Objetivo / flujo a completar: ${ctx.flowObjective}`,
  ];
  if (ctx.userProfile) lines.push(`Perfil de usuario: ${ctx.userProfile}`);
  if (ctx.testTasks?.length) {
    lines.push('', 'Tareas de prueba a evaluar:');
    ctx.testTasks.forEach((t, idx) => lines.push(`${idx + 1}. ${t}`));
  }
  if (ctx.observations) lines.push(`Observaciones del evaluador:\n"""\n${ctx.observations.trim()}\n"""`);

  if (ctx.hasImage) {
    lines.push(
      '',
      'INSPECCIÓN VISUAL DE CAPTURA DE PANTALLA ADJUNTA:',
      'Analiza visualmente la imagen adjunta evaluando explícitamente lo que no se ve en código:',
      '- Jerarquía visual y foco de atención (Ley Figura-Fondo)',
      '- Contraste cromático y legibilidad tipográfica (WCAG 2.1 AA)',
      '- Densidad de información, alineación y espaciado (Leyes Gestalt: Proximidad, Semejanza, Cierre)',
      '- Consistencia visual de botones, tarjetas, iconos y etiquetas',
      '- Tamaño y afordancia de controles interactivos (Ley de Fitts ≥ 44px y Principios de Norman)',
      'Separa claramente en "que_funciona" los aciertos visuales y en "hallazgos" las fallas visuales detectadas en la captura.',
    );
  }

  if (ctx.imageAudit) {
    lines.push('', 'Metadatos técnicos de la captura de pantalla:');
    lines.push(
      JSON.stringify(
        {
          fileName: ctx.imageAudit.fileName,
          mimeType: ctx.imageAudit.mimeType,
          sizeBytes: ctx.imageAudit.sizeBytes,
          width: ctx.imageAudit.width,
          height: ctx.imageAudit.height,
          orientation: ctx.imageAudit.orientation,
          viewportHint: ctx.imageAudit.viewportHint,
        },
        null,
        2,
      ),
    );
  }

  if (ctx.domAudit) {
    lines.push('', 'Señales técnicas extraídas del HTML/DOM:');
    lines.push(
      JSON.stringify(
        {
          title: ctx.domAudit.title,
          lang: ctx.domAudit.lang,
          hasViewport: ctx.domAudit.hasViewport,
          hasSkipLink: ctx.domAudit.hasSkipLink,
          landmarks: ctx.domAudit.landmarks,
          headings: ctx.domAudit.headings.slice(0, 10),
          stats: ctx.domAudit.stats,
          extractedLabels: ctx.domAudit.extractedLabels.slice(0, 15),
          detectedStrengths: ctx.domAudit.strengths.map((s) => s.aspecto),
          detectedIssues: ctx.domAudit.issues.map((i) => `${i.titulo} (${i.evidencia})`),
        },
        null,
        2,
      ),
    );
  }

  if (ctx.rawHtmlSnippet) {
    lines.push('', 'Fragmento HTML de referencia:', '```html', ctx.rawHtmlSnippet.slice(0, 4500), '```');
  }

  lines.push('', 'Genera la evaluación IHC completa en formato JSON estricto.');
  return lines.join('\n');
}

export function normalizeInterfaceEvaluation(input: unknown): InterfaceEvaluationResult {
  if (!input || typeof input !== 'object') throw new AiOutputError('La evaluación no es un objeto JSON');
  const o = input as Record<string, unknown>;

  const que_funciona: DomAuditStrength[] = asArray(o.que_funciona ?? o.strengths)
    .map((s) =>
      typeof s === 'string'
        ? { aspecto: str(s, 180), evidencia: 'Identificado en la inspección.', principio_ihc: 'Buenas prácticas IHC' }
        : {
            aspecto: str(s?.aspecto ?? s?.aspect, 180),
            evidencia: str(s?.evidencia ?? s?.evidence, 300),
            principio_ihc: str(s?.principio_ihc ?? s?.principle, 180) || 'Usabilidad IHC',
          },
    )
    .filter((s) => s.aspecto)
    .slice(0, 8);

  const hallazgos: AiFinding[] = asArray(o.hallazgos ?? o.findings)
    .map((f) => {
      const rawOrigin = str(f?.origen_evidencia ?? f?.origin, 30).toLowerCase();
      const origen_evidencia: 'observado' | 'inferido_ihc' =
        rawOrigin === 'inferido_ihc' || rawOrigin === 'inferido' ? 'inferido_ihc' : 'observado';
      return {
        titulo: str(f?.titulo ?? f?.title, 160) || str(f?.descripcion, 120),
        descripcion: str(f?.descripcion ?? f?.description, 600) || str(f?.titulo, 160),
        categoria: normalizeCategory(f?.categoria ?? f?.category),
        heuristica: normalizeHeuristic(f?.heuristica ?? f?.heuristic),
        severidad: normalizeSeverity(f?.severidad ?? f?.severity),
        pantalla: str(f?.pantalla ?? f?.screen ?? f?.location, 160) || 'Flujo principal',
        evidencia: str(f?.evidencia ?? f?.evidence, 400),
        frecuencia: str(f?.frecuencia ?? f?.frequency, 30) || undefined,
        origen_evidencia,
      };
    })
    .filter((f) => f.titulo)
    .sort((a, b) => b.severidad - a.severidad)
    .slice(0, 8);

  const rawMatrix = (o.matriz_ihc && typeof o.matriz_ihc === 'object' ? o.matriz_ihc : {}) as Record<string, unknown>;
  const rawJust = (rawMatrix.justificaciones && typeof rawMatrix.justificaciones === 'object'
    ? rawMatrix.justificaciones
    : {}) as Record<string, unknown>;
  const justificaciones = {} as Record<MatrixCriterion, string>;
  const matrixScores = {} as Record<MatrixCriterion, number>;
  for (const key of MATRIX_CRITERIA) {
    matrixScores[key] = clampScore(rawMatrix[key], 3);
    justificaciones[key] = str(rawJust[key], 260) || 'Evaluación derivada de la inspección del flujo e interfaz.';
  }
  const overall = round1(MATRIX_CRITERIA.reduce((acc, k) => acc + matrixScores[k], 0) / MATRIX_CRITERIA.length);
  const matriz_ihc: IhcMatrixResult = { ...matrixScores, overall, justificaciones };

  const rawHeur = asArray(o.matriz_heuristica);
  const heurMap = new Map<string, HeuristicMatrixRow>();
  for (const row of rawHeur) {
    const hName = normalizeHeuristic(row?.heuristica ?? row?.heuristic);
    const puntaje = clampScore(row?.puntaje ?? row?.score, 3);
    const rawEst = String(row?.estado ?? '').toLowerCase();
    const estado: HeuristicStatus =
      rawEst === 'cumple' || rawEst === 'parcial' || rawEst === 'falla'
        ? (rawEst as HeuristicStatus)
        : puntaje >= 4
          ? 'cumple'
          : puntaje === 3
            ? 'parcial'
            : 'falla';
    heurMap.set(hName, {
      heuristica: hName,
      estado,
      puntaje,
      observacion: str(row?.observacion ?? row?.observation, 280) || 'Sin observaciones adicionales.',
    });
  }
  const matriz_heuristica: HeuristicMatrixRow[] = NIELSEN_HEURISTICS.map((h) => {
    if (heurMap.has(h)) return heurMap.get(h)!;
    const relatedFinding = hallazgos.find((f) => f.heuristica === h);
    if (relatedFinding) {
      const score = relatedFinding.severidad >= 3 ? 2 : 3;
      return {
        heuristica: h,
        estado: score <= 2 ? 'falla' : 'parcial',
        puntaje: score,
        observacion: relatedFinding.titulo,
      };
    }
    return {
      heuristica: h,
      estado: 'cumple',
      puntaje: 4,
      observacion: 'No se detectaron violaciones críticas en la evidencia analizada.',
    };
  });

  const recomendaciones: AiRecommendation[] = asArray(o.recomendaciones ?? o.recommendations)
    .map((r) => ({
      pantalla: str(r?.pantalla ?? r?.screen, 160) || 'Flujo principal',
      recomendacion: str(r?.recomendacion ?? r?.recommendation, 500),
      fundamento: str(r?.fundamento ?? r?.rationale, 240),
      prioridad: normalizePriority(r?.prioridad ?? r?.priority),
    }))
    .filter((r) => r.recomendacion)
    .slice(0, 8);

  const historias_usuario: AiUserStory[] = asArray(o.historias_usuario ?? o.stories)
    .map((h) => {
      const sp = parseInt(String(h?.story_points ?? 3), 10);
      const bv = parseInt(String(h?.valor_negocio ?? 6), 10);
      const target = Number.isFinite(sp) ? sp : 3;
      return {
        titulo: str(h?.titulo ?? h?.title, 400),
        criterio_aceptacion: str(h?.criterio_aceptacion ?? h?.acceptance_criteria, 800),
        prioridad: normalizePriority(h?.prioridad ?? h?.priority),
        modulo: str(h?.modulo ?? h?.module, 40) || 'UI',
        valor_negocio: Number.isFinite(bv) ? Math.min(10, Math.max(1, bv)) : 6,
        story_points: FIBONACCI.reduce((best, f) => (Math.abs(f - target) < Math.abs(best - target) ? f : best), 1),
        tareas: asArray(h?.tareas).map((t) => str(t, 200)).filter(Boolean).slice(0, 5),
      };
    })
    .filter((h) => h.titulo)
    .slice(0, 6);

  const VALID_PHASES = ['Análisis', 'Diseño', 'Desarrollo', 'Pruebas'];
  const VALID_TYPES = ['Nuevo', 'Mejora', 'Error'];
  const tareas_mejora: ImprovementTask[] = asArray(o.tareas_mejora ?? o.tasks)
    .map((t) => {
      const phaseRaw = str(t?.fase ?? t?.phase, 40);
      const typeRaw = str(t?.tipo ?? t?.type, 20);
      const hours = Number(t?.horas_estimadas ?? t?.estimatedHours ?? 2);
      return {
        titulo: str(t?.titulo ?? t?.title, 240),
        fase: VALID_PHASES.includes(phaseRaw) ? phaseRaw : 'Diseño',
        tipo: VALID_TYPES.includes(typeRaw) ? typeRaw : 'Mejora',
        horas_estimadas: Number.isFinite(hours) ? Math.min(24, Math.max(0.5, round1(hours))) : 2,
        prioridad: normalizePriority(t?.prioridad ?? t?.priority),
        heuristica: normalizeHeuristic(t?.heuristica ?? t?.heuristic),
        hallazgo_idx: typeof t?.hallazgo_idx === 'number' ? t.hallazgo_idx : undefined,
      };
    })
    .filter((t) => t.titulo)
    .slice(0, 10);

  if (!hallazgos.length && !que_funciona.length) {
    throw new AiOutputError('La respuesta del modelo no contiene hallazgos ni fortalezas evaluadas');
  }

  return {
    resumen:
      str(o.resumen ?? o.summary, 1500) ||
      `Se evaluó la interfaz detectando ${que_funciona.length} fortaleza(s) y ${hallazgos.length} hallazgo(s) IHC.`,
    que_funciona,
    hallazgos,
    matriz_ihc,
    matriz_heuristica,
    recomendaciones,
    historias_usuario,
    tareas_mejora,
  };
}

interface TextRule {
  keywords: string[];
  finding: AiFinding;
  recommendation: AiRecommendation;
  task: Omit<ImprovementTask, 'hallazgo_idx'>;
}

const FLOW_TEXT_RULES: TextRule[] = [
  {
    keywords: ['formulario', 'registro', 'campo', 'valid', 'inscrip', 'cita', 'reserv', 'checkout', 'pago'],
    finding: {
      titulo: 'Validación reactiva tardía y baja prevención de errores en el flujo',
      descripcion: 'Los campos del flujo principal requieren validación temprana en línea y ayudas contextuales para evitar envíos fallidos.',
      categoria: 'Formularios y prevención de errores',
      heuristica: 'Nielsen #5: Prevención de errores',
      severidad: 3,
      pantalla: 'Flujo de captura principal',
      evidencia: 'Flujo basado en entrada de datos del usuario sin confirmación previa ni guía por campo.',
      frecuencia: 'Flujo crítico',
    },
    recommendation: {
      pantalla: 'Flujo de captura principal',
      recomendacion: 'Incorporar etiquetas persistentes sobre cada campo, formato de ejemplo, validación inline antes del envío y confirmación visible.',
      fundamento: 'Nielsen #5 (Prevención de errores), #9 y Ley de Proximidad (Gestalt).',
      prioridad: 'Alta',
    },
    task: {
      titulo: 'Implementar validación inline accesible y ayudas contextuales en formulario',
      fase: 'Desarrollo',
      tipo: 'Mejora',
      horas_estimadas: 3,
      prioridad: 'Alta',
      heuristica: 'Nielsen #5: Prevención de errores',
    },
  },
  {
    keywords: ['naveg', 'menú', 'menu', 'busc', 'filtr', 'encontr', 'paso', 'wizard', 'flujo'],
    finding: {
      titulo: 'Carga cognitiva y falta de orientación clara de progreso en el flujo',
      descripcion: 'El usuario necesita identificar en todo momento en qué paso se encuentra y cómo retroceder o buscar sin perder su avance.',
      categoria: 'Navegación',
      heuristica: 'Nielsen #6: Reconocimiento antes que recuerdo',
      severidad: 3,
      pantalla: 'Arquitectura de navegación',
      evidencia: 'Flujo con múltiples decisiones o navegación sin indicador persistente de paso.',
      frecuencia: 'Transversal',
    },
    recommendation: {
      pantalla: 'Arquitectura de navegación',
      recomendacion: 'Añadir barra de progreso/pasos visible, navegación clara con indicador activo (aria-current="page") y opción de volver atrás.',
      fundamento: 'Nielsen #3 (Control y libertad), #6 y Ley de Hick.',
      prioridad: 'Alta',
    },
    task: {
      titulo: 'Diseñar indicador de progreso y navegación semántica con retorno seguro',
      fase: 'Diseño',
      tipo: 'Mejora',
      horas_estimadas: 2.5,
      prioridad: 'Alta',
      heuristica: 'Nielsen #6: Reconocimiento antes que recuerdo',
    },
  },
  {
    keywords: ['feedback', 'carg', 'confirm', 'toast', 'notific', 'estado', 'error', 'lento', 'respuesta'],
    finding: {
      titulo: 'Ausencia de retroalimentación inmediata durante acciones clave',
      descripcion: 'No se comunica explícitamente el estado de procesamiento, confirmación o error recuperable tras ejecutar la acción principal.',
      categoria: 'Visibilidad y feedback',
      heuristica: 'Nielsen #1: Visibilidad del estado del sistema',
      severidad: 3,
      pantalla: 'Estado y notificaciones',
      evidencia: 'El flujo requiere confirmación explícita del resultado para cerrar el golfo de evaluación.',
      frecuencia: 'Cada envío',
    },
    recommendation: {
      pantalla: 'Estado y notificaciones',
      recomendacion: 'Agregar indicador de carga (<100 ms), banner de estado con role="status" / aria-live y mensajes de recuperación claros.',
      fundamento: 'Nielsen #1, #9 y Ciclo de Acción de Norman.',
      prioridad: 'Alta',
    },
    task: {
      titulo: 'Añadir estados de carga, éxito y error con aria-live en acciones principales',
      fase: 'Desarrollo',
      tipo: 'Mejora',
      horas_estimadas: 2,
      prioridad: 'Alta',
      heuristica: 'Nielsen #1: Visibilidad del estado del sistema',
    },
  },
  {
    keywords: ['contraste', 'visual', 'botón', 'boton', 'jerarqu', 'oculto', 'pequeñ', 'movil', 'móvil', 'responsive', 'accesib'],
    finding: {
      titulo: 'Jerarquía visual insuficiente y áreas de clic por debajo del umbral óptimo',
      descripcion: 'Las acciones primarias y secundarias compiten visualmente o presentan áreas táctiles pequeñas.',
      categoria: 'Jerarquía visual',
      heuristica: 'Nielsen #8: Diseño estético y minimalista',
      severidad: 2,
      pantalla: 'Jerarquía y controles',
      evidencia: 'Se requiere diferenciación clara entre acción primaria, secundaria y textos de apoyo.',
      frecuencia: 'Global',
    },
    recommendation: {
      pantalla: 'Jerarquía y controles',
      recomendacion: 'Garantizar contraste ≥ 4.5:1 (WCAG 2.1 AA), botones con altura mínima de 44 px y espaciado Gestalt coherente.',
      fundamento: 'Ley de Fitts, Gestalt (Figura-Fondo) y WCAG 2.1 AA.',
      prioridad: 'Media',
    },
    task: {
      titulo: 'Ajustar contraste WCAG AA, tipografía ≥14px y áreas táctiles ≥44px',
      fase: 'Diseño',
      tipo: 'Mejora',
      horas_estimadas: 2,
      prioridad: 'Media',
      heuristica: 'Nielsen #8: Diseño estético y minimalista',
    },
  },
];

const VISUAL_IMAGE_RULES: TextRule[] = [
  {
    keywords: ['contraste', 'legib', 'texto', 'color', 'oscuro', 'claro', 'pequeñ'],
    finding: {
      titulo: 'Contraste cromático y jerarquía tipográfica insuficientes en elementos clave',
      descripcion: 'La captura presenta bajo contraste entre texto/controles secundarios y el fondo, dificultando la lectura rápida y el escaneo visual.',
      categoria: 'Jerarquía visual',
      heuristica: 'Nielsen #8: Diseño estético y minimalista',
      severidad: 3,
      pantalla: 'Captura visual · Jerarquía y contraste',
      evidencia: 'Inspección visual IHC: contraste por debajo del estándar WCAG 2.1 AA (4.5:1) y diferenciación débil de la acción primaria.',
      frecuencia: 'Captura evaluada',
    },
    recommendation: {
      pantalla: 'Captura visual · Jerarquía y contraste',
      recomendacion: 'Aplicar relación de contraste ≥ 4.5:1, tipografía base ≥ 15px, peso tipográfico marcado en encabezados y acento único para la acción principal.',
      fundamento: 'WCAG 2.1 AA (1.4.3 Contraste) y Ley Figura-Fondo (Gestalt).',
      prioridad: 'Alta',
    },
    task: {
      titulo: 'Ajustar paleta de contraste WCAG AA y escala tipográfica de encabezados',
      fase: 'Diseño',
      tipo: 'Mejora',
      horas_estimadas: 2.5,
      prioridad: 'Alta',
      heuristica: 'Nielsen #8: Diseño estético y minimalista',
    },
  },
  {
    keywords: ['densidad', 'satur', 'espaci', 'alinea', 'agrup', 'desorden', 'junto', 'márgen', 'margen'],
    finding: {
      titulo: 'Alta densidad de información y espaciado inconsistente entre bloques',
      descripcion: 'Los bloques y campos aparecen compactados sin suficiente separación visual, aumentando la carga cognitiva al buscar la acción del flujo.',
      categoria: 'Jerarquía visual',
      heuristica: 'Nielsen #8: Diseño estético y minimalista',
      severidad: 3,
      pantalla: 'Captura visual · Composición y espaciado',
      evidencia: 'Inspección visual IHC: baja separación entre grupos funcionales y alineación irregular (Leyes Gestalt de Proximidad).',
      frecuencia: 'Captura evaluada',
    },
    recommendation: {
      pantalla: 'Captura visual · Composición y espaciado',
      recomendacion: 'Reorganizar en tarjetas con espaciado mínimo de 16–24 px, alineación en grilla consistente y agrupación semántica por pasos.',
      fundamento: 'Leyes Gestalt (Proximidad y Región Común) y Ley de Miller (7±2).',
      prioridad: 'Alta',
    },
    task: {
      titulo: 'Reestructurar layout con grilla uniforme y agrupación por proximidad Gestalt',
      fase: 'Diseño',
      tipo: 'Mejora',
      horas_estimadas: 3,
      prioridad: 'Alta',
      heuristica: 'Nielsen #8: Diseño estético y minimalista',
    },
  },
  {
    keywords: ['botón', 'boton', 'pequeñ', 'clic', 'táctil', 'tactil', 'aford', 'enlace', 'control'],
    finding: {
      titulo: 'Controles interactivos pequeños o con baja afordancia visual',
      descripcion: 'Los botones, enlaces o entradas de la captura carecen de área táctil suficiente (≥ 44 px) o no comunican claramente que son accionables.',
      categoria: 'Accesibilidad',
      heuristica: 'Nielsen #4: Consistencia y estándares',
      severidad: 3,
      pantalla: 'Captura visual · Controles e interacción',
      evidencia: 'Inspección visual IHC: áreas de clic reducidas y baja diferenciación entre texto estático y controles.',
      frecuencia: 'Captura evaluada',
    },
    recommendation: {
      pantalla: 'Captura visual · Controles e interacción',
      recomendacion: 'Estandarizar botones e inputs con altura mínima de 44 px, bordes claros, estados hover/focus visibles y etiquetas persistentes.',
      fundamento: 'Ley de Fitts (T = a + b·log2(2D/W)) y Afordancia de Don Norman.',
      prioridad: 'Alta',
    },
    task: {
      titulo: 'Estandarizar controles con altura ≥44px, focus-visible y estados claros',
      fase: 'Desarrollo',
      tipo: 'Mejora',
      horas_estimadas: 2.5,
      prioridad: 'Alta',
      heuristica: 'Nielsen #4: Consistencia y estándares',
    },
  },
  {
    keywords: ['consisten', 'estilo', 'componente', 'icono', 'etiqueta', 'idioma', 'confus'],
    finding: {
      titulo: 'Inconsistencia visual entre componentes y etiquetas poco orientadas a la tarea',
      descripcion: 'Se observan variaciones de estilo en botones/campos o textos genéricos que obligan al usuario a recordar qué hace cada opción.',
      categoria: 'Consistencia',
      heuristica: 'Nielsen #6: Reconocimiento antes que recuerdo',
      severidad: 2,
      pantalla: 'Captura visual · Consistencia y microcopy',
      evidencia: 'Inspección visual IHC: disparidad de estilos entre controles equivalentes y etiquetas ambiguas.',
      frecuencia: 'Captura evaluada',
    },
    recommendation: {
      pantalla: 'Captura visual · Consistencia y microcopy',
      recomendacion: 'Unificar tokens de color/radio/tipografía y redactar botones y etiquetas con verbos orientados al objetivo del usuario.',
      fundamento: 'Nielsen #2, #4, #6 y Ley de Semejanza (Gestalt).',
      prioridad: 'Media',
    },
    task: {
      titulo: 'Unificar componentes visuales y reescribir microcopy orientado al usuario',
      fase: 'Diseño',
      tipo: 'Mejora',
      horas_estimadas: 2,
      prioridad: 'Media',
      heuristica: 'Nielsen #6: Reconocimiento antes que recuerdo',
    },
  },
];

export function generateLocalInterfaceEvaluation(ctx: EvaluationPromptContext): InterfaceEvaluationResult {
  const combined = `${ctx.title} ${ctx.flowObjective} ${ctx.observations || ''} ${(ctx.testTasks || []).join(' ')}`.toLowerCase();
  const que_funciona: DomAuditStrength[] = [
    ...(ctx.domAudit?.strengths || []),
    ...(ctx.imageAudit?.strengths || []),
  ];
  const hallazgos: AiFinding[] = [];
  const recomendaciones: AiRecommendation[] = [];
  const tareas_mejora: ImprovementTask[] = [];

  const pushAuditIssues = (issues: NonNullable<EvaluationPromptContext['domAudit']>['issues'], sourceLabel: string) => {
    for (const iss of issues) {
      hallazgos.push({
        titulo: iss.titulo,
        descripcion: iss.descripcion,
        categoria: iss.categoria,
        heuristica: iss.heuristica,
        severidad: iss.severidad,
        pantalla: iss.pantalla,
        evidencia: iss.evidencia,
        frecuencia: sourceLabel,
        origen_evidencia: 'observado',
      });
      const idx = hallazgos.length - 1;
      recomendaciones.push({
        pantalla: iss.pantalla,
        recomendacion: `Corregir "${iss.titulo.toLowerCase()}" aplicando estándares WCAG 2.1 AA y ${iss.heuristica}.`,
        fundamento: `${iss.heuristica} y diseño centrado en el usuario (ISO 9241-210).`,
        prioridad: iss.severidad >= 3 ? 'Alta' : 'Media',
      });
      tareas_mejora.push({
        titulo: `Resolver: ${iss.titulo}`,
        fase: iss.categoria === 'Jerarquía visual' ? 'Diseño' : 'Desarrollo',
        tipo: iss.severidad >= 4 ? 'Error' : 'Mejora',
        horas_estimadas: iss.severidad >= 3 ? 3 : 1.5,
        prioridad: iss.severidad >= 3 ? 'Alta' : 'Media',
        heuristica: iss.heuristica,
        hallazgo_idx: idx,
      });
    }
  };

  if (ctx.domAudit?.issues.length) pushAuditIssues(ctx.domAudit.issues, 'Auditoría DOM');
  if (ctx.imageAudit?.issues.length) pushAuditIssues(ctx.imageAudit.issues, 'Auditoría de captura');

  const obsLower = (ctx.observations || '').toLowerCase();
  if (ctx.hasImage || ctx.targetType === 'image') {
    for (const rule of VISUAL_IMAGE_RULES) {
      if (hallazgos.length >= 6) break;
      const observedInNotes = rule.keywords.some((k) => obsLower.includes(k));
      const hit = rule.keywords.some((k) => combined.includes(k));
      const alreadySameTitle = hallazgos.some((h) => h.titulo === rule.finding.titulo);
      if ((hit || hallazgos.length < 4) && !alreadySameTitle) {
        hallazgos.push({
          ...rule.finding,
          origen_evidencia: observedInNotes ? 'observado' : 'inferido_ihc',
          evidencia: observedInNotes
            ? `Reportado en observaciones del evaluador sobre la captura (${ctx.imageAudit?.viewportHint || 'imagen'}).`
            : `Criterio heurístico visual IHC sugerido para revisar en la captura (${ctx.imageAudit?.viewportHint || 'imagen'}).`,
        });
        const idx = hallazgos.length - 1;
        recomendaciones.push({ ...rule.recommendation });
        tareas_mejora.push({ ...rule.task, hallazgo_idx: idx });
      }
    }
  }

  for (const rule of FLOW_TEXT_RULES) {
    if (hallazgos.length >= 6) break;
    const observedInNotes = rule.keywords.some((k) => obsLower.includes(k));
    const hit = rule.keywords.some((k) => combined.includes(k));
    const alreadySimilar = hallazgos.some((h) => h.categoria === rule.finding.categoria);
    if ((hit || hallazgos.length < 3) && !alreadySimilar) {
      hallazgos.push({
        ...rule.finding,
        origen_evidencia: observedInNotes ? 'observado' : 'inferido_ihc',
      });
      const idx = hallazgos.length - 1;
      recomendaciones.push({ ...rule.recommendation });
      tareas_mejora.push({ ...rule.task, hallazgo_idx: idx });
    }
  }

  if (!que_funciona.length) {
    que_funciona.push(
      {
        aspecto: 'Propósito funcional identificable',
        evidencia: `El flujo persigue un objetivo concreto: "${ctx.flowObjective.slice(0, 120)}".`,
        principio_ihc: 'Nielsen #2: Correspondencia con el mundo real',
      },
      {
        aspecto: 'Alcance acotado para mejora iterativa',
        evidencia: 'Los pasos principales permiten aplicar validación temprana y retroalimentación directa.',
        principio_ihc: 'ISO 9241-210 Diseño Centrado en el Usuario',
      },
    );
  }

  // Calcular matriz IHC (1-5) de manera coherente con los hallazgos detectados
  const penaltyByCat = (cats: string[]) => {
    const matched = hallazgos.filter((h) => cats.includes(h.categoria));
    const maxSev = matched.reduce((m, h) => Math.max(m, h.severidad), 0);
    return Math.min(3, Math.floor((maxSev + matched.length) / 2));
  };

  const baseScore = 5;
  const clarity = Math.max(1, baseScore - penaltyByCat(['Jerarquía visual', 'Contenido y lenguaje']));
  const learnability = Math.max(1, baseScore - penaltyByCat(['Navegación', 'Contenido y lenguaje']));
  const efficiency = Math.max(1, baseScore - penaltyByCat(['Eficiencia', 'Navegación']));
  const effectiveness = Math.max(1, baseScore - penaltyByCat(['Formularios y prevención de errores', 'Accesibilidad']));
  const errorPrevention = Math.max(1, baseScore - penaltyByCat(['Formularios y prevención de errores', 'Visibilidad y feedback']));
  const satisfaction = Math.max(1, Math.round((clarity + learnability + efficiency + effectiveness + errorPrevention) / 5));
  const overall = round1((clarity + learnability + efficiency + effectiveness + errorPrevention + satisfaction) / 6);

  const matriz_ihc: IhcMatrixResult = {
    clarity,
    learnability,
    efficiency,
    effectiveness,
    errorPrevention,
    satisfaction,
    overall,
    justificaciones: {
      clarity: clarity >= 4 ? 'Estructura comprensible sin ambigüedad visual.' : 'Requiere mayor jerarquía visual y contraste en acciones clave.',
      learnability: learnability >= 4 ? 'Curva de aprendizaje baja para nuevos usuarios.' : 'Mejorar orientación de navegación y reconocimiento de opciones.',
      efficiency: efficiency >= 4 ? 'Flujo directo con pocos pasos.' : 'Reducir pasos innecesarios y mejorar accesos directos/responsive.',
      effectiveness: effectiveness >= 4 ? 'Permite completar el objetivo con precisión.' : 'Barreras de accesibilidad o etiquetas faltantes afectan la finalización.',
      errorPrevention: errorPrevention >= 4 ? 'Buena prevención de fallos.' : 'Faltan validaciones tempranas y feedback de estado explícito.',
      satisfaction: satisfaction >= 4 ? 'Experiencia general positiva.' : 'La fricción detectada reduce la satisfacción percibida.',
    },
  };

  const matriz_heuristica: HeuristicMatrixRow[] = NIELSEN_HEURISTICS.map((h) => {
    const found = hallazgos.find((f) => f.heuristica === h);
    if (!found) {
      return {
        heuristica: h,
        estado: 'cumple',
        puntaje: 4,
        observacion: 'Sin violaciones detectadas en la inspección actual.',
      };
    }
    const puntaje = found.severidad >= 4 ? 1 : found.severidad === 3 ? 2 : 3;
    return {
      heuristica: h,
      estado: puntaje <= 2 ? 'falla' : 'parcial',
      puntaje,
      observacion: `${found.titulo} (${found.pantalla})`,
    };
  });

  const historias_usuario: AiUserStory[] = hallazgos.slice(0, 4).map((f, i) => ({
    titulo: `Como ${ctx.userProfile || 'usuario'}, quiero ${recomendaciones[i]?.recomendacion.slice(0, 95) || 'una interfaz clara'}, para completar "${ctx.flowObjective.slice(0, 80)}" sin errores`,
    criterio_aceptacion: `Dado que realizo el flujo en ${f.pantalla}, cuando interactúo con los controles principales, entonces no ocurre "${f.titulo}" y recibo confirmación visible.`,
    prioridad: f.severidad >= 3 ? 'Alta' : 'Media',
    modulo: 'UI',
    valor_negocio: Math.min(10, 4 + f.severidad),
    story_points: f.severidad >= 4 ? 5 : 3,
    tareas: tareas_mejora[i] ? [tareas_mejora[i].titulo, 'Validar con prueba de usabilidad y WCAG AA'] : ['Aplicar mejora y validar'],
  }));

  const resumen =
    `Inspección de "${ctx.title}" orientada al flujo "${ctx.flowObjective.slice(0, 120)}". ` +
    `Se identificaron ${que_funciona.length} aspecto(s) positivo(s) y ${hallazgos.length} problema(s) de usabilidad/accesibilidad ` +
    `(promedio matriz IHC: ${overall}/5). ` +
    (hallazgos[0] ? `Prioridad principal: resolver "${hallazgos[0].titulo}" en ${hallazgos[0].pantalla}.` : '');

  return {
    resumen,
    que_funciona,
    hallazgos,
    matriz_ihc,
    matriz_heuristica,
    recomendaciones,
    historias_usuario,
    tareas_mejora,
  };
}

// ============================================================================
// Constructor / Generador de Interfaz Mejorada (LLM + Fallback Local)
// ============================================================================

export interface BuildRedesignPromptInput {
  title: string;
  flowObjective: string;
  userProfile?: string;
  stylePreset: StylePreset;
  customInstructions?: string;
  domAudit?: DomAuditReport;
  imageAudit?: ImageAuditReport;
  testTasks?: string[];
  selectedFindings: AiFinding[];
  selectedRecommendations: AiRecommendation[];
}

export const REDESIGN_UI_SYSTEM_PROMPT = `
Eres un arquitecto frontend e ingeniero especialista en Interacción Humano-Computador (IHC).
Tu tarea es CONSTRUIR un prototipo funcional HTML5 + CSS + JavaScript limpio y autocontenido
que resuelva los hallazgos de usabilidad seleccionados en la evaluación (sin prometer clonación píxel a píxel de sistemas externos complejos).

REGLAS ESTRICTAS:
1. Responde ÚNICAMENTE con un objeto JSON válido: { "summary": "...", "changesApplied": [...], "html": "<!DOCTYPE html>..." }.
2. "html" debe ser un documento HTML5 completo y autocontenido (CSS dentro de <style>, JS dentro de <script>, sin CDNs externos obligatorios).
3. Adapta el diseño, los textos, la navegación, los campos y las acciones 100% al objetivo/flujo y señales del dominio evaluado.
4. Aplica rigurosamente IHC y WCAG 2.1 AA:
   - Atributo lang="es", <meta name="viewport">, enlace "Saltar al contenido", landmarks (<header>, <nav>, <main>, <footer>), único <h1>.
   - Botones y controles con min-height: 44px (Ley de Fitts), foco visible (:focus-visible con outline de 3px), contraste ≥ 4.5:1.
   - Etiquetas <label for="..."> persistentes, ayudas contextuales, validación en tiempo real en JS, botón de deshacer/limpiar (Nielsen #3).
   - Feedback de estado con aria-live="polite" / role="status" y simulación interactiva funcional del flujo principal.
   - Incluye un botón discreto en la barra superior llamado "Inspección IHC" que al activarse muestre/oculte badges explicando qué heurística resuelve cada sección.
5. "changesApplied" es un arreglo de { "hallazgo": "...", "cambio": "...", "principio_ihc": "...", "impacto": "..." }.
`.trim();

export function buildRedesignUiPrompt(input: BuildRedesignPromptInput): string {
  return [
    `Interfaz / Proyecto: ${input.title}`,
    `Objetivo del flujo: ${input.flowObjective}`,
    input.userProfile ? `Perfil de usuario: ${input.userProfile}` : '',
    `Estilo visual solicitado: ${input.stylePreset}`,
    input.customInstructions ? `Instrucciones adicionales: ${input.customInstructions}` : '',
    input.imageAudit
      ? `Captura de pantalla adjunta: ${input.imageAudit.viewportHint} (${input.imageAudit.mimeType}). Reconstruye una versión visualmente superior corrigiendo jerarquía, contraste, espaciado y controles.`
      : '',
    input.testTasks?.length ? `Tareas de prueba a soportar en el prototipo:\n- ${input.testTasks.join('\n- ')}` : '',
    input.domAudit?.extractedLabels?.length
      ? `Etiquetas/elementos reales detectados en el sitio original: ${input.domAudit.extractedLabels.join(', ')}`
      : '',
    '',
    'Hallazgos prioritarios a corregir:',
    ...input.selectedFindings.map((f, i) => `${i + 1}. [Sev ${f.severidad}] ${f.titulo} (${f.heuristica}) en ${f.pantalla}: ${f.descripcion}`),
    '',
    'Recomendaciones IHC a aplicar:',
    ...input.selectedRecommendations.map((r, i) => `${i + 1}. [${r.prioridad}] ${r.pantalla}: ${r.recomendacion} (${r.fundamento})`),
    '',
    'Genera el JSON con { summary, changesApplied, html }.',
  ]
    .filter(Boolean)
    .join('\n');
}

export function normalizeGeneratedUi(
  raw: unknown,
  fallbackBuilder: () => { summary: string; changesApplied: AppliedChangeItem[]; html: string },
): { summary: string; changesApplied: AppliedChangeItem[]; html: string } {
  if (!raw || typeof raw !== 'object') {
    throw new AiOutputError('La respuesta del generador de interfaz no es JSON válido');
  }
  const o = raw as Record<string, unknown>;
  const html = typeof o.html === 'string' ? o.html.trim() : '';
  if (!html || html.length < 80 || (!/<html/i.test(html) && !/<body/i.test(html))) {
    throw new AiOutputError('El modelo no devolvió un documento HTML completo');
  }
  const fallback = fallbackBuilder();
  const changesApplied: AppliedChangeItem[] = asArray(o.changesApplied)
    .map((c) => ({
      hallazgo: str(c?.hallazgo, 180),
      cambio: str(c?.cambio, 320),
      principio_ihc: str(c?.principio_ihc, 180) || 'Heurísticas de Nielsen / WCAG 2.1 AA',
      impacto: str(c?.impacto, 220) || 'Mejora eficacia, eficiencia y satisfacción.',
    }))
    .filter((c) => c.hallazgo || c.cambio);

  return {
    summary: str(o.summary, 1000) || fallback.summary,
    changesApplied: changesApplied.length ? changesApplied : fallback.changesApplied,
    html,
  };
}

const escHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface DomainField {
  id: string;
  label: string;
  type: 'text' | 'email' | 'date' | 'number' | 'select' | 'textarea';
  placeholder?: string;
  help: string;
  required?: boolean;
  options?: string[];
}

function inferDomainFields(input: BuildRedesignPromptInput): {
  navItems: string[];
  steps: string[];
  fields: DomainField[];
  ctaLabel: string;
} {
  const labels = input.domAudit?.extractedLabels || [];
  const txt = `${input.title} ${input.flowObjective} ${labels.join(' ')}`.toLowerCase();

  const navItems = labels
    .filter((l) => l.length >= 3 && l.length <= 24 && l !== input.domAudit?.title)
    .slice(0, 4);
  if (navItems.length < 2) {
    navItems.splice(0, navItems.length, 'Inicio', 'Flujo principal', 'Resumen', 'Ayuda');
  }

  if (/reserv|cita|turno|agenda|m[eé]dic/.test(txt)) {
    return {
      navItems,
      steps: ['1. Datos del solicitante', '2. Fecha y servicio', '3. Confirmación'],
      ctaLabel: 'Confirmar reserva',
      fields: [
        { id: 'f-name', label: 'Nombre completo', type: 'text', placeholder: 'Ej. Andrea López', help: 'Tal como aparece en tu identificación.', required: true },
        { id: 'f-email', label: 'Correo de confirmación', type: 'email', placeholder: 'correo@ejemplo.com', help: 'Enviaremos el comprobante y recordatorio.', required: true },
        { id: 'f-service', label: 'Servicio o especialidad', type: 'select', options: ['Atención general', 'Asesoría especializada', 'Seguimiento'], help: 'Selecciona el tipo de cita requerida.', required: true },
        { id: 'f-date', label: 'Fecha preferida', type: 'date', help: 'Horarios disponibles de lunes a viernes.', required: true },
      ],
    };
  }

  if (/compra[rs]?|checkout|\bpag(?:o|ar)\b|carrito|pedido|tienda|producto/.test(txt)) {
    return {
      navItems,
      steps: ['1. Revisión de pedido', '2. Envío y pago', '3. Confirmación'],
      ctaLabel: 'Finalizar compra segura',
      fields: [
        { id: 'f-name', label: 'Destinatario', type: 'text', placeholder: 'Nombre y apellido', help: 'Persona que recibe el pedido.', required: true },
        { id: 'f-email', label: 'Correo para factura', type: 'email', placeholder: 'cliente@correo.com', help: 'Recibirás el código de seguimiento.', required: true },
        { id: 'f-method', label: 'Método de entrega', type: 'select', options: ['Envío estándar (24-48h)', 'Envío express', 'Retiro en punto'], help: 'Sin costos ocultos; calculado antes de confirmar.', required: true },
        { id: 'f-notes', label: 'Instrucciones de entrega (opcional)', type: 'textarea', placeholder: 'Referencia o horario preferido', help: 'Ayuda al repartidor a ubicar tu dirección.', required: false },
      ],
    };
  }

  if (/tr[aá]mite|solicitud|ciudadan|inscripc|certificad/.test(txt)) {
    return {
      navItems,
      steps: ['1. Datos del solicitante', '2. Detalle de solicitud', '3. Comprobante'],
      ctaLabel: 'Enviar solicitud y generar comprobante',
      fields: [
        { id: 'f-name', label: 'Nombre completo del solicitante', type: 'text', placeholder: 'Ej. María Fernanda Castro', help: 'Ingresa nombres y apellidos tal como figuran en tu documento.', required: true },
        { id: 'f-email', label: 'Correo electrónico de notificación', type: 'email', placeholder: 'nombre@correo.com', help: 'Recibirás aquí el comprobante y el número de seguimiento.', required: true },
        { id: 'f-proc', label: 'Tipo de solicitud o trámite', type: 'select', options: ['Solicitud ordinaria', 'Renovación / actualización', 'Emisión de certificado'], help: 'Selecciona la gestión que deseas realizar.', required: true },
        { id: 'f-notes', label: 'Observaciones o referencia (opcional)', type: 'textarea', placeholder: 'Detalles adicionales para la atención de tu trámite', help: 'Campo opcional con confirmación inmediata.', required: false },
      ],
    };
  }

  if (/busc|filtr|cat[aá]logo|reporte|dashboard|consulta/.test(txt)) {
    return {
      navItems,
      steps: ['1. Criterios de búsqueda', '2. Resultados filtrados', '3. Exportación'],
      ctaLabel: 'Aplicar búsqueda y mostrar resultados',
      fields: [
        { id: 'f-query', label: 'Término o palabra clave', type: 'text', placeholder: 'Ej. informe trimestral, estado activo…', help: 'Filtra en tiempo real sin recargar la página.', required: true },
        { id: 'f-cat', label: 'Categoría', type: 'select', options: ['Todas las categorías', 'Activos', 'Pendientes', 'Completados'], help: 'Acota los resultados según su estado.', required: true },
        { id: 'f-range', label: 'Cantidad máxima de resultados', type: 'number', placeholder: '20', help: 'Entre 5 y 100 registros por vista.', required: false },
        { id: 'f-notes', label: 'Notas del reporte (opcional)', type: 'textarea', placeholder: 'Observación para adjuntar al exportar', help: 'Se incluirá en la cabecera del resumen.', required: false },
      ],
    };
  }

  return {
    navItems,
    steps: ['1. Contexto y datos', '2. Validación previa', '3. Confirmación'],
    ctaLabel: 'Completar acción principal',
    fields: [
      { id: 'f-title', label: 'Nombre o identificador', type: 'text', placeholder: 'Ej. Registro principal', help: 'Usa un nombre descriptivo para reconocerlo luego (Nielsen #6).', required: true },
      { id: 'f-email', label: 'Correo de contacto', type: 'email', placeholder: 'usuario@dominio.com', help: 'Validación en tiempo real antes de enviar (Nielsen #5).', required: true },
      { id: 'f-option', label: 'Opción del flujo', type: 'select', options: ['Flujo estándar recomendado', 'Flujo rápido asistido', 'Revisión detallada'], help: 'Ajusta el nivel de guía visual mostrado.', required: true },
      { id: 'f-notes', label: 'Detalles adicionales', type: 'textarea', placeholder: 'Describe lo necesario para completar la tarea…', help: 'Opcional. Puedes limpiar o deshacer en cualquier momento.', required: false },
    ],
  };
}

export function buildLocalRedesignedUi(input: BuildRedesignPromptInput): {
  summary: string;
  changesApplied: AppliedChangeItem[];
  html: string;
} {
  const palette =
    input.stylePreset === 'high-contrast'
      ? {
          bg: '#ffffff',
          surface: '#f8fafc',
          text: '#09090b',
          muted: '#27272a',
          primary: '#0037a4',
          primaryHover: '#002570',
          border: '#18181b',
          accentSoft: '#e0e7ff',
          success: '#065f46',
          successBg: '#ecfdf5',
          danger: '#991b1b',
        }
      : input.stylePreset === 'compact-pro'
        ? {
            bg: '#f1f5f9',
            surface: '#ffffff',
            text: '#0f172a',
            muted: '#475569',
            primary: '#0f766e',
            primaryHover: '#115e59',
            border: '#cbd5e1',
            accentSoft: '#ccfbf1',
            success: '#15803d',
            successBg: '#f0fdf4',
            danger: '#b91c1c',
          }
        : {
            bg: '#f8fafc',
            surface: '#ffffff',
            text: '#0f172a',
            muted: '#475569',
            primary: '#4338ca',
            primaryHover: '#3730a3',
            border: '#cbd5e1',
            accentSoft: '#eef2ff',
            success: '#166534',
            successBg: '#f0fdf4',
            danger: '#b91c1c',
          };

  const domain = inferDomainFields(input);
  const changesApplied: AppliedChangeItem[] = input.selectedFindings.map((f, i) => {
    const rec = input.selectedRecommendations[i];
    return {
      hallazgo: f.titulo,
      cambio: rec?.recomendacion || `Se corrigió en ${f.pantalla} aplicando controles accesibles, validación temprana y contraste WCAG AA.`,
      principio_ihc: f.heuristica,
      impacto: `Reduce errores y carga cognitiva en ${f.pantalla}.`,
    };
  });

  if (!changesApplied.length) {
    changesApplied.push({
      hallazgo: 'Estructura y accesibilidad base',
      cambio: 'Se incorporaron landmarks HTML5, skip-link, labels persistentes, botones ≥44px, validación inline y región aria-live.',
      principio_ihc: 'Nielsen #1, #5, #6 y WCAG 2.1 AA',
      impacto: 'Flujo completo operable con teclado y con retroalimentación inmediata.',
    });
  }

  const fieldsHtml = domain.fields
    .map((f) => {
      const reqMark = f.required ? '<span aria-hidden="true" style="color:var(--danger)"> *</span>' : '';
      const reqAttr = f.required ? 'required aria-required="true"' : '';
      let control = '';
      if (f.type === 'select') {
        control = `<select id="${f.id}" name="${f.id}" class="ctrl" ${reqAttr} aria-describedby="${f.id}-help ${f.id}-err">
          ${(f.options || []).map((opt) => `<option value="${escHtml(opt)}">${escHtml(opt)}</option>`).join('')}
        </select>`;
      } else if (f.type === 'textarea') {
        control = `<textarea id="${f.id}" name="${f.id}" class="ctrl" rows="3" placeholder="${escHtml(f.placeholder || '')}" ${reqAttr} aria-describedby="${f.id}-help ${f.id}-err"></textarea>`;
      } else {
        control = `<input id="${f.id}" name="${f.id}" type="${f.type}" class="ctrl" placeholder="${escHtml(f.placeholder || '')}" ${reqAttr} aria-describedby="${f.id}-help ${f.id}-err" />`;
      }
      return `<div class="field">
        <label for="${f.id}">${escHtml(f.label)}${reqMark}</label>
        ${control}
        <span id="${f.id}-help" class="help">${escHtml(f.help)}</span>
        <span id="${f.id}-err" class="err" role="alert" hidden></span>
      </div>`;
    })
    .join('\n');

  const navHtml = domain.navItems
    .map(
      (item, idx) =>
        `<li><a href="#main-flow" class="nav-link${idx === 1 ? ' active' : ''}" ${idx === 1 ? 'aria-current="page"' : ''}>${escHtml(item)}</a></li>`,
    )
    .join('');

  const stepsHtml = domain.steps
    .map(
      (s, idx) =>
        `<li class="step${idx === 0 ? ' is-current' : ''}" data-step="${idx}"><span class="step-num">${idx + 1}</span><span>${escHtml(s.replace(/^\d+\.\s*/, ''))}</span></li>`,
    )
    .join('');

  const customNote = input.customInstructions?.trim()
    ? `<div class="ihc-note" data-ihc-badge><strong>Personalización aplicada:</strong> ${escHtml(input.customInstructions.trim())}</div>`
    : '';

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escHtml(input.title)} — Prototipo Mejorado IHC</title>
  <style>
    :root {
      --bg: ${palette.bg};
      --surface: ${palette.surface};
      --text: ${palette.text};
      --muted: ${palette.muted};
      --primary: ${palette.primary};
      --primary-hover: ${palette.primaryHover};
      --border: ${palette.border};
      --accent-soft: ${palette.accentSoft};
      --success: ${palette.success};
      --success-bg: ${palette.successBg};
      --danger: ${palette.danger};
    }
    * { box-sizing: border-box; }
    body {
      margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: var(--bg); color: var(--text); line-height: 1.5; font-size: 16px;
    }
    :focus-visible { outline: 3px solid var(--primary); outline-offset: 2px; }
    .skip-link {
      position: absolute; left: -9999px; top: 8px; z-index: 100;
      background: var(--primary); color: #fff; padding: 10px 16px; border-radius: 8px; text-decoration: none; font-weight: 700;
    }
    .skip-link:focus { left: 16px; }
    header {
      background: var(--surface); border-bottom: 2px solid var(--border); padding: 14px 24px;
    }
    .header-inner {
      max-width: 1040px; margin: 0 auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
    }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 18px; }
    .brand-dot {
      width: 34px; height: 34px; border-radius: 10px; background: var(--primary); color: #fff;
      display: inline-flex; align-items: center; justify-content: center; font-size: 14px;
    }
    nav ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
    .nav-link {
      display: inline-flex; align-items: center; min-height: 44px; padding: 0 14px; border-radius: 999px;
      text-decoration: none; color: var(--text); font-weight: 600; font-size: 14px;
    }
    .nav-link:hover { background: var(--accent-soft); }
    .nav-link.active { background: var(--primary); color: #fff; }
    .ihc-toggle {
      min-height: 44px; padding: 0 14px; border-radius: 8px; border: 1px solid var(--border);
      background: var(--accent-soft); color: var(--primary); font-weight: 700; cursor: pointer; font-size: 13px;
    }
    main { max-width: 1040px; margin: 24px auto; padding: 0 20px 40px; display: grid; gap: 20px; }
    .hero {
      background: var(--surface); border: 1px solid var(--border); border-left: 6px solid var(--primary);
      border-radius: 14px; padding: 20px 24px;
    }
    .hero h1 { margin: 0 0 6px; font-size: 26px; line-height: 1.2; }
    .hero p { margin: 0; color: var(--muted); font-size: 15px; }
    .steps {
      list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px;
    }
    .step {
      background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 10px 14px;
      display: flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 600; color: var(--muted);
    }
    .step.is-current { border-color: var(--primary); background: var(--accent-soft); color: var(--text); }
    .step.is-done { border-color: var(--success); background: var(--success-bg); color: var(--success); }
    .step-num {
      width: 28px; height: 28px; border-radius: 999px; background: var(--border); color: var(--text);
      display: inline-flex; align-items: center; justify-content: center; font-weight: 800; font-size: 13px; flex-shrink: 0;
    }
    .step.is-current .step-num { background: var(--primary); color: #fff; }
    .step.is-done .step-num { background: var(--success); color: #fff; }
    .workspace { display: grid; grid-template-columns: minmax(0, 1.8fr) minmax(240px, 1fr); gap: 20px; align-items: start; }
    @media (max-width: 760px) { .workspace { grid-template-columns: 1fr; } }
    .card {
      background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 22px;
    }
    .card h2 { margin: 0 0 14px; font-size: 19px; }
    .field { display: flex; flex-direction: column; gap: 6px; margin-bottom: 16px; }
    .field label { font-weight: 700; font-size: 14px; }
    .ctrl {
      width: 100%; min-height: 44px; padding: 10px 12px; font-size: 15px; color: var(--text);
      background: var(--surface); border: 1.5px solid var(--border); border-radius: 8px;
    }
    .ctrl[aria-invalid="true"] { border-color: var(--danger); }
    .help { font-size: 13px; color: var(--muted); }
    .err { font-size: 13px; color: var(--danger); font-weight: 600; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
    .btn {
      min-height: 44px; padding: 0 20px; border-radius: 8px; font-size: 15px; font-weight: 700;
      cursor: pointer; border: 1.5px solid transparent; display: inline-flex; align-items: center; justify-content: center; gap: 8px;
    }
    .btn-primary { background: var(--primary); color: #fff; }
    .btn-primary:hover { background: var(--primary-hover); }
    .btn-secondary { background: var(--surface); color: var(--text); border-color: var(--border); }
    .status-box {
      margin-top: 16px; padding: 14px 16px; border-radius: 10px; font-size: 14px; font-weight: 600;
      background: var(--success-bg); border: 1px solid var(--success); color: var(--success);
    }
    .ihc-note {
      margin-top: 10px; padding: 8px 12px; border-radius: 8px; background: var(--accent-soft);
      border-left: 4px solid var(--primary); font-size: 13px; color: var(--text);
    }
    body:not(.show-ihc) [data-ihc-badge] { display: none; }
    footer {
      border-top: 1px solid var(--border); background: var(--surface); padding: 16px 24px;
      text-align: center; font-size: 13px; color: var(--muted);
    }
    .checklist { margin: 0; padding-left: 18px; display: grid; gap: 8px; font-size: 14px; }
  </style>
</head>
<body>
  <a href="#main-flow" class="skip-link">Saltar al contenido principal</a>
  <header>
    <div class="header-inner">
      <div class="brand">
        <span class="brand-dot" aria-hidden="true">UX</span>
        <span>${escHtml(input.title)}</span>
      </div>
      <nav aria-label="Navegación principal">
        <ul>${navHtml}</ul>
      </nav>
      <button type="button" class="ihc-toggle" id="toggle-ihc" aria-pressed="false">Inspección IHC</button>
    </div>
  </header>

  <main id="main-flow" tabindex="-1">
    <section class="hero">
      <h1>${escHtml(input.title)}</h1>
      <p>Objetivo optimizado: ${escHtml(input.flowObjective)}</p>
      <div class="ihc-note" data-ihc-badge>
        <strong>Nielsen #1 &amp; #8 + WCAG 2.1 AA:</strong> Encabezado H1 único, jerarquía clara, skip-link y navegación con áreas táctiles ≥ 44 px (Ley de Fitts).
      </div>
      ${customNote}
    </section>

    <ol class="steps" aria-label="Progreso del flujo" id="flow-steps">${stepsHtml}</ol>

    <div class="workspace">
      <section class="card" aria-labelledby="form-heading">
        <h2 id="form-heading">Flujo principal guiado</h2>
        <div class="ihc-note" data-ihc-badge style="margin-bottom:14px">
          <strong>Nielsen #5 &amp; #9:</strong> Etiquetas &lt;label&gt; persistentes, ayudas junto al campo y validación en tiempo real antes de enviar.
        </div>
        <form id="ihc-form" novalidate>
          ${fieldsHtml}
          <div class="actions">
            <button type="submit" class="btn btn-primary" id="submit-btn">${escHtml(domain.ctaLabel)}</button>
            <button type="button" class="btn btn-secondary" id="reset-btn">Limpiar / Deshacer</button>
          </div>
          <div id="live-status" class="status-box" role="status" aria-live="polite" hidden></div>
        </form>
      </section>

      <aside class="card" aria-labelledby="aside-heading">
        <h2 id="aside-heading">Mejoras IHC aplicadas</h2>
        <ul class="checklist">
          ${changesApplied
            .slice(0, 5)
            .map((c) => `<li><strong>${escHtml(c.principio_ihc)}:</strong> ${escHtml(c.cambio)}</li>`)
            .join('')}
        </ul>
        <div class="ihc-note" data-ihc-badge>
          <strong>Nielsen #3 &amp; #10:</strong> Botón de reinicio seguro y resumen visible de ayuda contextual sin salir del flujo.
        </div>
      </aside>
    </div>
  </main>

  <footer>
    Prototipo rediseñado conforme a ISO 9241-11, ISO 9241-210, Heurísticas de Nielsen y WCAG 2.1 AA.
  </footer>

  <script>
    (function () {
      const form = document.getElementById('ihc-form');
      const statusBox = document.getElementById('live-status');
      const resetBtn = document.getElementById('reset-btn');
      const submitBtn = document.getElementById('submit-btn');
      const toggleIhc = document.getElementById('toggle-ihc');
      const steps = Array.from(document.querySelectorAll('#flow-steps .step'));

      toggleIhc.addEventListener('click', function () {
        const active = document.body.classList.toggle('show-ihc');
        toggleIhc.setAttribute('aria-pressed', String(active));
      });

      function validateField(el) {
        const err = document.getElementById(el.id + '-err');
        if (!err) return true;
        let msg = '';
        const val = (el.value || '').trim();
        if (el.hasAttribute('required') && !val) {
          msg = 'Este campo es obligatorio para continuar.';
        } else if (el.type === 'email' && val && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(val)) {
          msg = 'Ingresa un correo con formato válido (ej. nombre@dominio.com).';
        }
        el.setAttribute('aria-invalid', msg ? 'true' : 'false');
        err.textContent = msg;
        err.hidden = !msg;
        return !msg;
      }

      const controls = Array.from(form.querySelectorAll('.ctrl'));
      controls.forEach(function (ctrl) {
        ctrl.addEventListener('blur', function () { validateField(ctrl); });
        ctrl.addEventListener('input', function () {
          if (ctrl.getAttribute('aria-invalid') === 'true') validateField(ctrl);
          if (steps[1]) steps[1].classList.add('is-current');
        });
      });

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        const valid = controls.map(validateField).every(Boolean);
        if (!valid) {
          statusBox.hidden = false;
          statusBox.style.background = '#fef2f2';
          statusBox.style.borderColor = '#b91c1c';
          statusBox.style.color = '#991b1b';
          statusBox.textContent = 'Revisa los campos marcados antes de confirmar.';
          const firstBad = controls.find(function (c) { return c.getAttribute('aria-invalid') === 'true'; });
          if (firstBad) firstBad.focus();
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = 'Procesando…';
        setTimeout(function () {
          submitBtn.disabled = false;
          submitBtn.textContent = ${JSON.stringify(domain.ctaLabel)};
          steps.forEach(function (s) { s.classList.remove('is-current'); s.classList.add('is-done'); });
          statusBox.hidden = false;
          statusBox.style.background = 'var(--success-bg)';
          statusBox.style.borderColor = 'var(--success)';
          statusBox.style.color = 'var(--success)';
          statusBox.textContent = '✓ Flujo completado correctamente con validación previa y confirmación accesible.';
        }, 250);
      });

      resetBtn.addEventListener('click', function () {
        form.reset();
        controls.forEach(function (c) {
          c.setAttribute('aria-invalid', 'false');
          const err = document.getElementById(c.id + '-err');
          if (err) { err.textContent = ''; err.hidden = true; }
        });
        steps.forEach(function (s, idx) {
          s.classList.remove('is-done');
          s.classList.toggle('is-current', idx === 0);
        });
        statusBox.hidden = true;
      });
    })();
  </script>
</body>
</html>`;

  return {
    summary: `Interfaz reconstruida para "${input.title}" resolviendo ${changesApplied.length} punto(s) de fricción IHC con estructura semántica, validación en tiempo real y accesibilidad WCAG 2.1 AA.`,
    changesApplied,
    html,
  };
}
