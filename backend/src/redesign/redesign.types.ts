import { AiFinding, AiRecommendation, AiUserStory, Priority, Severity } from '../ai/ai.types';
import { MatrixCriterion } from '../comparison/comparison.service';

export type TargetType = 'html' | 'flow' | 'image';
export type StylePreset = 'modern-clean' | 'high-contrast' | 'compact-pro';

export type ImageOrientation = 'desktop-landscape' | 'mobile-portrait' | 'square' | 'unknown';

export interface ImageAuditReport {
  fileName?: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  aspectRatio?: string;
  orientation: ImageOrientation;
  viewportHint: string;
  strengths: DomAuditStrength[];
  issues: DomAuditIssue[];
}

export interface DomAuditStrength {
  aspecto: string;
  evidencia: string;
  principio_ihc: string;
}

export interface DomAuditIssue {
  titulo: string;
  descripcion: string;
  categoria: string;
  heuristica: string;
  severidad: Severity;
  pantalla: string;
  evidencia: string;
}

export interface DomAuditStats {
  forms: number;
  inputs: number;
  inputsWithoutLabel: number;
  buttons: number;
  emptyButtons: number;
  links: number;
  vagueLinks: number;
  images: number;
  imagesWithoutAlt: number;
  ariaLiveRegions: number;
  inlineSmallTextCount: number;
  outlineNoneCount: number;
}

export interface DomAuditReport {
  title?: string;
  lang?: string;
  hasViewport: boolean;
  hasSkipLink: boolean;
  landmarks: string[];
  headings: { level: number; text: string }[];
  stats: DomAuditStats;
  extractedLabels: string[];
  strengths: DomAuditStrength[];
  issues: DomAuditIssue[];
}

export interface IhcMatrixResult {
  clarity: number;
  learnability: number;
  efficiency: number;
  effectiveness: number;
  errorPrevention: number;
  satisfaction: number;
  overall: number;
  justificaciones: Record<MatrixCriterion, string>;
}

export type HeuristicStatus = 'cumple' | 'parcial' | 'falla';

export interface HeuristicMatrixRow {
  heuristica: string;
  estado: HeuristicStatus;
  puntaje: number;
  observacion: string;
}

export interface ImprovementTask {
  titulo: string;
  fase: string;
  tipo: string;
  horas_estimadas: number;
  prioridad: Priority;
  heuristica: string;
  hallazgo_idx?: number;
}

export interface InterfaceEvaluationResult {
  resumen: string;
  que_funciona: DomAuditStrength[];
  hallazgos: AiFinding[];
  matriz_ihc: IhcMatrixResult;
  matriz_heuristica: HeuristicMatrixRow[];
  recomendaciones: AiRecommendation[];
  historias_usuario: AiUserStory[];
  tareas_mejora: ImprovementTask[];
}

export interface AppliedChangeItem {
  hallazgo: string;
  cambio: string;
  principio_ihc: string;
  impacto: string;
}

export interface GeneratedUiPayload {
  version: number;
  summary: string;
  stylePreset: StylePreset;
  changesApplied: AppliedChangeItem[];
  html: string;
  provider: string;
  model: string;
  warnings: string[];
  generatedAt: string;
}

export interface EvaluationMeta {
  provider: string;
  model: string;
  fallback: boolean;
  durationMs: number;
  warnings: string[];
}
