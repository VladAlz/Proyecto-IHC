import { AiAnalysis, AiAnalysisResult, InterfaceEvaluation, MATRIX_CRITERIA, SEVERITY_LABELS } from '../types';

const PROVIDER_LABEL: Record<string, string> = {
  gemini: 'Google Gemini',
  groq: 'Groq (Llama)',
  openrouter: 'OpenRouter',
  local: 'Motor heurístico local',
};

export const providerLabel = (p: string) => PROVIDER_LABEL[p] || p;

/**
 * Pipeline de exportación JSON → Markdown (para GitHub Issues, Notion u Obsidian).
 * Las historias usan listas de verificación "- [ ]" para que funcionen como checklist en GitHub.
 */
export function analysisToMarkdown(analysis: Pick<AiAnalysis, 'title' | 'meta' | 'createdAt' | 'edited'>, result: AiAnalysisResult): string {
  const lines: string[] = [];
  lines.push(`# ${analysis.title}`, '');
  lines.push(
    `> Generado el ${new Date(analysis.createdAt).toLocaleString('es-EC')} con **${providerLabel(analysis.meta.provider)}** (${analysis.meta.model})` +
      ` a partir de ${analysis.meta.sessions} sesión(es).${analysis.edited ? ' Revisado y editado por el equipo.' : ''}`,
    '',
  );
  lines.push('## Resumen', '', result.resumen, '');

  lines.push('## Hallazgos priorizados', '');
  if (!result.hallazgos.length) lines.push('_Sin hallazgos._', '');
  lines.push('| # | Severidad | Categoría | Pantalla | Hallazgo | Heurística | Frecuencia |', '|---|---|---|---|---|---|---|');
  result.hallazgos.forEach((h, i) => {
    const cell = (s?: string) => (s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
    lines.push(
      `| ${i + 1} | ${h.severidad} · ${SEVERITY_LABELS[h.severidad]} | ${cell(h.categoria)} | ${cell(h.pantalla)} | **${cell(h.titulo)}** — ${cell(h.descripcion)} | ${cell(h.heuristica)} | ${cell(h.frecuencia)} |`,
    );
  });
  lines.push('');
  result.hallazgos
    .filter((h) => h.evidencia)
    .forEach((h, i) => lines.push(`- **Evidencia ${i + 1} (${h.titulo}):** ${h.evidencia}`));
  lines.push('');

  lines.push('## Recomendaciones por pantalla', '');
  result.recomendaciones.forEach((r) => {
    lines.push(`- **[${r.prioridad}] ${r.pantalla}:** ${r.recomendacion}${r.fundamento ? ` _(Fundamento: ${r.fundamento})_` : ''}`);
  });
  lines.push('');

  lines.push('## Historias de usuario sugeridas', '');
  result.historias_usuario.forEach((h, i) => {
    lines.push(`### HU sugerida ${i + 1} · Prioridad ${h.prioridad} · Módulo ${h.modulo}`, '');
    lines.push(h.titulo, '');
    lines.push(`**Criterio de aceptación:** ${h.criterio_aceptacion}`, '');
    lines.push(`**Valor de negocio:** ${h.valor_negocio} · **Story points:** ${h.story_points}`, '');
    const tareas = h.tareas.map((t) => t.trim()).filter(Boolean);
    if (tareas.length) {
      lines.push('**Tareas:**');
      tareas.forEach((t) => lines.push(`- [ ] ${t}`));
      lines.push('');
    }
  });
  return lines.join('\n');
}

export function downloadText(filename: string, content: string, mime = 'text/markdown;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 60) || 'reporte';

/** CSV con BOM para que Excel abra correctamente las tildes */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + rows.map((r) => r.map(esc).join(';')).join('\r\n');
}

export function interfaceEvaluationToMarkdown(ev: InterfaceEvaluation): string {
  const r = ev.evaluation;
  const lines: string[] = [];
  lines.push(`# Evaluación y Rediseño IHC: ${ev.title}`, '');
  lines.push(
    `> Fecha: ${new Date(ev.createdAt).toLocaleString('es-EC')} · Modo: ${ev.targetType.toUpperCase()} · Motor: **${providerLabel(ev.meta.provider)}** (${ev.meta.model})`,
    '',
  );
  if (ev.imageAudit) {
    lines.push(
      `**Captura evaluada:** ${ev.imageAudit.fileName || 'Imagen adjunta'} (${ev.imageAudit.viewportHint}, ${Math.round(ev.imageAudit.sizeBytes / 1024)} KB)`,
      '',
    );
  }
  lines.push(`**Objetivo / flujo evaluado:** ${ev.flowObjective}`, '');
  if (ev.testTasks?.length) {
    lines.push('**Tareas de prueba:**');
    ev.testTasks.forEach((t, i) => lines.push(`${i + 1}. ${t}`));
    lines.push('');
  }
  lines.push('## Resumen ejecutivo', '', r.resumen, '');

  lines.push('## Qué funciona (Fortalezas IHC)', '');
  r.que_funciona.forEach((s) => lines.push(`- **${s.aspecto}** (${s.principio_ihc}): ${s.evidencia}`));
  lines.push('');

  lines.push('## Qué falla (Hallazgos priorizados)', '');
  r.hallazgos.forEach((h, i) => {
    const origen = h.origen_evidencia === 'inferido_ihc' ? 'Inferido IHC' : 'Observado';
    lines.push(
      `${i + 1}. **[Sev. ${h.severidad} · ${SEVERITY_LABELS[h.severidad]}] [${origen}] ${h.titulo}** — _${h.categoria}_ (${h.heuristica}) en \`${h.pantalla}\`: ${h.descripcion}${h.evidencia ? ` (Evidencia: ${h.evidencia})` : ''}`,
    );
  });
  lines.push('');

  lines.push(`## Matriz de Criterios IHC (Promedio: ${r.matriz_ihc.overall}/5)`, '');
  lines.push('| Criterio | Puntaje (1-5) | Justificación |', '|---|---|---|');
  MATRIX_CRITERIA.forEach((c) => {
    lines.push(`| ${c.label} | ${r.matriz_ihc[c.key]}/5 | ${r.matriz_ihc.justificaciones[c.key] || ''} |`);
  });
  lines.push('');

  lines.push('## Matriz de las 10 Heurísticas de Nielsen', '');
  lines.push('| Heurística | Estado | Puntaje | Observación |', '|---|---|---|---|');
  r.matriz_heuristica.forEach((row) => {
    lines.push(`| ${row.heuristica} | ${row.estado.toUpperCase()} | ${row.puntaje}/5 | ${row.observacion} |`);
  });
  lines.push('');

  lines.push('## Tareas de mejora sugeridas', '');
  r.tareas_mejora.forEach((t) => {
    lines.push(`- [ ] **[${t.prioridad} · ${t.fase}]** ${t.titulo} (${t.horas_estimadas} h · ${t.heuristica})`);
  });
  lines.push('');

  if (ev.generatedUi) {
    lines.push(`## Interfaz mejorada generada (v${ev.generatedUi.version})`, '');
    lines.push(ev.generatedUi.summary, '');
    ev.generatedUi.changesApplied.forEach((c) => {
      lines.push(`- **${c.hallazgo}** → ${c.cambio} _(${c.principio_ihc} · ${c.impacto})_`);
    });
    lines.push('');
  }
  return lines.join('\n');
}
