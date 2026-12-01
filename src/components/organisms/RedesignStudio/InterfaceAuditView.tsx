import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Database,
  ShieldAlert,
  Wand2,
  XCircle,
} from 'lucide-react';
import { Badge } from '../../atoms/Badge/Badge';
import { Button } from '../../atoms/Button/Button';
import { BarList } from '../../molecules/BarList/BarList';
import {
  AppVersion,
  ApplyEvaluationRequest,
  ApplyEvaluationResponse,
  InterfaceEvaluation,
  MATRIX_CRITERIA,
  SEVERITY_LABELS,
  Sprint,
  TeamMember,
} from '../../../types';
import { providerLabel } from '../../../utils/report';

interface Props {
  evaluation: InterfaceEvaluation;
  sprints: Sprint[];
  members: TeamMember[];
  selectedFindings: boolean[];
  selectedTasks: boolean[];
  selectedStories: boolean[];
  onToggleFinding: (idx: number) => void;
  onToggleTask: (idx: number) => void;
  onToggleStory: (idx: number) => void;
  onApply: (req: ApplyEvaluationRequest) => void;
  isApplying: boolean;
  applyResult: ApplyEvaluationResponse | null;
  onProceedToRedesign: () => void;
}

export const InterfaceAuditView: React.FC<Props> = ({
  evaluation,
  sprints,
  members,
  selectedFindings,
  selectedTasks,
  selectedStories,
  onToggleFinding,
  onToggleTask,
  onToggleStory,
  onApply,
  isApplying,
  applyResult,
  onProceedToRedesign,
}) => {
  const res = evaluation.evaluation;
  const dom = evaluation.domAudit;
  const imgAudit = evaluation.imageAudit;

  const defaultSprintId = sprints.find((s) => s.status === 'activo')?.id || sprints[0]?.id || '';
  const [sprintId, setSprintId] = useState(defaultSprintId);
  const [assignee, setAssignee] = useState(members[0]?.name || 'Por asignar');
  const [saveMatrix, setSaveMatrix] = useState(true);
  const [matrixVersion, setMatrixVersion] = useState<AppVersion>('v1');
  const [matrixEvaluator, setMatrixEvaluator] = useState(members[0]?.name || 'Equipo IHC');
  const [matrixTab, setMatrixTab] = useState<'ihc' | 'heuristics'>('ihc');

  const handleSaveToProject = () => {
    onApply({
      findingIndexes: selectedFindings.map((ok, i) => (ok ? i : -1)).filter((i) => i >= 0),
      storyIndexes: selectedStories.map((ok, i) => (ok ? i : -1)).filter((i) => i >= 0),
      taskIndexes: selectedTasks.map((ok, i) => (ok ? i : -1)).filter((i) => i >= 0),
      sprintId: sprintId || undefined,
      assignee: assignee.trim() || 'Por asignar',
      saveMatrix,
      matrixVersion,
      matrixEvaluator: matrixEvaluator.trim() || 'Equipo IHC',
    });
  };

  return (
    <div className="stack" style={{ gap: 20 }}>
      {/* Resumen ejecutivo + señales DOM */}
      <section className="card ai-surface stack" aria-labelledby="audit-summary-title">
        <div className="row-between">
          <div>
            <h2 id="audit-summary-title" className="card-title">
              2. Diagnóstico IHC: qué funciona y qué falla <span className="ai-chip">IA</span>
            </h2>
            <p className="card-subtitle">
              {evaluation.title} · {providerLabel(evaluation.meta.provider)} ({evaluation.meta.model}) ·{' '}
              {(evaluation.meta.durationMs / 1000).toFixed(1)} s
            </p>
          </div>
          <div className="row">
            <Badge variant="info">Matriz IHC: {res.matriz_ihc.overall}/5</Badge>
            <Button size="sm" leftIcon={<Wand2 size={15} />} onClick={onProceedToRedesign}>
              Construir interfaz mejorada
            </Button>
          </div>
        </div>

        {evaluation.meta.warnings.length > 0 && (
          <div className="alert alert-warning" role="note">
            <AlertTriangle size={18} aria-hidden="true" />
            <span className="small">{evaluation.meta.warnings.join(' · ')}</span>
          </div>
        )}

        <p style={{ fontSize: 15, lineHeight: 1.6 }}>{res.resumen}</p>

        {dom && (
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <Badge variant={dom.lang ? 'success' : 'warning'}>lang: {dom.lang || 'sin declarar'}</Badge>
            <Badge variant={dom.hasViewport ? 'success' : 'warning'}>viewport: {dom.hasViewport ? 'sí' : 'no'}</Badge>
            <Badge variant={dom.landmarks.includes('main') ? 'success' : 'warning'}>
              landmarks: {dom.landmarks.length ? dom.landmarks.join(', ') : 'ninguno'}
            </Badge>
            <Badge variant={dom.stats.inputsWithoutLabel === 0 ? 'success' : 'danger'}>
              inputs sin label: {dom.stats.inputsWithoutLabel}/{dom.stats.inputs}
            </Badge>
            <Badge variant={dom.stats.emptyButtons === 0 ? 'success' : 'danger'}>
              botones vacíos: {dom.stats.emptyButtons}
            </Badge>
            <Badge variant={dom.stats.ariaLiveRegions > 0 ? 'success' : 'warning'}>
              aria-live: {dom.stats.ariaLiveRegions}
            </Badge>
          </div>
        )}

        {evaluation.sourceImage && (
          <div
            className="row"
            style={{
              gap: 16,
              padding: 12,
              borderRadius: 10,
              background: '#ffffff',
              border: '1px solid #ddd6fe',
              alignItems: 'center',
            }}
          >
            <img
              src={evaluation.sourceImage}
              alt={`Captura evaluada de ${evaluation.title}`}
              style={{
                width: 180,
                height: 112,
                objectFit: 'contain',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
                background: '#f8fafc',
              }}
            />
            <div className="stack-sm" style={{ flex: 1 }}>
              <span className="strong small">Captura de pantalla evaluada</span>
              {imgAudit && (
                <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                  {imgAudit.fileName && <Badge variant="default">{imgAudit.fileName}</Badge>}
                  <Badge variant="info">{imgAudit.viewportHint}</Badge>
                  <Badge variant="default">{(imgAudit.sizeBytes / 1024).toFixed(1)} KB</Badge>
                  {imgAudit.aspectRatio && <Badge variant="default">{imgAudit.aspectRatio}</Badge>}
                </div>
              )}
              {evaluation.testTasks && evaluation.testTasks.length > 0 && (
                <div className="muted" style={{ fontSize: 13 }}>
                  <strong>Tareas evaluadas:</strong> {evaluation.testTasks.join(' · ')}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Qué funciona vs Qué falla */}
      <div className="grid grid-2" style={{ alignItems: 'start' }}>
        <section className="card stack" aria-labelledby="works-title">
          <div className="row-between">
            <h3 id="works-title" className="card-title" style={{ color: '#166534' }}>
              <CheckCircle2 size={18} aria-hidden="true" /> Qué funciona ({res.que_funciona.length})
            </h3>
            <Badge variant="success">Fortalezas</Badge>
          </div>
          {res.que_funciona.length === 0 ? (
            <p className="muted">No se detectaron fortalezas estructurales destacadas.</p>
          ) : (
            <ul className="stack-sm" style={{ listStyle: 'none' }}>
              {res.que_funciona.map((s, i) => (
                <li
                  key={i}
                  style={{
                    padding: 12,
                    borderRadius: 10,
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                  }}
                >
                  <div className="strong" style={{ color: '#14532d' }}>
                    {s.aspecto}
                  </div>
                  <div className="small" style={{ marginTop: 2 }}>
                    {s.evidencia}
                  </div>
                  <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                    Principio: {s.principio_ihc}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card stack" aria-labelledby="fails-title">
          <div className="row-between">
            <h3 id="fails-title" className="card-title" style={{ color: '#991b1b' }}>
              <ShieldAlert size={18} aria-hidden="true" /> Qué falla ({res.hallazgos.length})
            </h3>
            <span className="muted">Marca los que guardarás</span>
          </div>
          {res.hallazgos.map((h, i) => (
            <article
              key={i}
              style={{
                padding: 12,
                borderRadius: 10,
                background: '#fff7ed',
                border: '1px solid #fed7aa',
              }}
              className="stack-sm"
            >
              <div className="row-between">
                <label className="check strong">
                  <input type="checkbox" checked={selectedFindings[i] ?? false} onChange={() => onToggleFinding(i)} />
                  {h.titulo}
                </label>
                <div className="row" style={{ gap: 6 }}>
                  <Badge size="sm" variant={h.origen_evidencia === 'inferido_ihc' ? 'default' : 'info'}>
                    {h.origen_evidencia === 'inferido_ihc' ? 'Inferido IHC' : 'Observado'}
                  </Badge>
                  <Badge severity={h.severidad}>
                    {h.severidad} · {SEVERITY_LABELS[h.severidad]}
                  </Badge>
                </div>
              </div>
              <p className="small">{h.descripcion}</p>
              <div className="muted" style={{ fontSize: 12 }}>
                <strong>{h.categoria}</strong> · {h.heuristica} · Pantalla: {h.pantalla}
                {h.evidencia ? ` · Evidencia: ${h.evidencia}` : ''}
              </div>
            </article>
          ))}
        </section>
      </div>

      {/* Matrices de evaluación IHC y Heurísticas de Nielsen */}
      <section className="card stack" aria-labelledby="matrices-title">
        <div className="row-between">
          <div>
            <h3 id="matrices-title" className="card-title">
              <ClipboardCheck size={18} aria-hidden="true" /> Matrices de Evaluación IHC
            </h3>
            <p className="card-subtitle">Criterios de usabilidad (1–5) y cumplimiento de las 10 heurísticas de Nielsen.</p>
          </div>
          <div className="segmented" role="tablist" aria-label="Tipo de matriz">
            <button type="button" role="tab" aria-selected={matrixTab === 'ihc'} onClick={() => setMatrixTab('ihc')}>
              Matriz IHC (6 criterios)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={matrixTab === 'heuristics'}
              onClick={() => setMatrixTab('heuristics')}
            >
              10 Heurísticas de Nielsen
            </button>
          </div>
        </div>

        {matrixTab === 'ihc' ? (
          <div className="grid grid-2" style={{ alignItems: 'start' }}>
            <BarList
              ariaLabel="Puntajes de la matriz IHC"
              max={5}
              items={MATRIX_CRITERIA.map((c) => ({
                label: c.label,
                value: res.matriz_ihc[c.key],
                display: `${res.matriz_ihc[c.key]}/5`,
                color: res.matriz_ihc[c.key] >= 4 ? '#15803d' : res.matriz_ihc[c.key] === 3 ? '#b45309' : '#b91c1c',
              }))}
            />
            <ul className="stack-sm" style={{ listStyle: 'none' }}>
              {MATRIX_CRITERIA.map((c) => (
                <li key={c.key} className="small" style={{ borderBottom: '1px solid #f1f5f9', paddingBottom: 6 }}>
                  <strong>{c.label} ({res.matriz_ihc[c.key]}/5):</strong> {res.matriz_ihc.justificaciones[c.key]}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Heurística de Nielsen</th>
                  <th>Estado</th>
                  <th className="num">Puntaje</th>
                  <th>Observación</th>
                </tr>
              </thead>
              <tbody>
                {res.matriz_heuristica.map((row) => (
                  <tr key={row.heuristica}>
                    <td className="strong">{row.heuristica}</td>
                    <td>
                      <Badge variant={row.estado === 'cumple' ? 'success' : row.estado === 'parcial' ? 'warning' : 'danger'}>
                        {row.estado === 'cumple' ? (
                          <CheckCircle2 size={12} />
                        ) : row.estado === 'parcial' ? (
                          <AlertTriangle size={12} />
                        ) : (
                          <XCircle size={12} />
                        )}{' '}
                        {row.estado.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="num">{row.puntaje}/5</td>
                    <td>{row.observacion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Tareas de mejora e historias de usuario + Persistencia en el proyecto */}
      <section className="card stack" aria-labelledby="tasks-save-title">
        <div className="row-between">
          <div>
            <h3 id="tasks-save-title" className="card-title">
              3. Tareas de mejora, historias y guardado en el proyecto
            </h3>
            <p className="card-subtitle">
              Registra hallazgos en Hallazgos, historias y tareas en SCRUM y la matriz en Comparativa.
            </p>
          </div>
        </div>

        <div className="grid grid-2" style={{ alignItems: 'start' }}>
          <div className="stack-sm">
            <span className="strong small">Tareas concretas para Sprint ({res.tareas_mejora.length})</span>
            {res.tareas_mejora.map((t, i) => (
              <label
                key={i}
                className="check"
                style={{
                  alignItems: 'flex-start',
                  padding: 10,
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  background: '#ffffff',
                }}
              >
                <input type="checkbox" checked={selectedTasks[i] ?? false} onChange={() => onToggleTask(i)} />
                <div style={{ flex: 1 }}>
                  <div className="strong">{t.titulo}</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {t.fase} · {t.tipo} · {t.horas_estimadas} h · Prioridad {t.prioridad}
                  </div>
                </div>
              </label>
            ))}
          </div>

          <div className="stack-sm">
            <span className="strong small">Historias de usuario para Backlog ({res.historias_usuario.length})</span>
            {res.historias_usuario.map((h, i) => (
              <label
                key={i}
                className="check"
                style={{
                  alignItems: 'flex-start',
                  padding: 10,
                  border: '1px solid #e2e8f0',
                  borderRadius: 8,
                  background: '#ffffff',
                }}
              >
                <input type="checkbox" checked={selectedStories[i] ?? false} onChange={() => onToggleStory(i)} />
                <div style={{ flex: 1 }}>
                  <div className="strong">{h.titulo}</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    Prioridad {h.prioridad} · BV {h.valor_negocio} · SP {h.story_points}
                  </div>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div
          className="grid grid-4"
          style={{ padding: 14, background: '#f8fafc', borderRadius: 10, border: '1px solid #e2e8f0', alignItems: 'end' }}
        >
          <div className="field">
            <label htmlFor="ap-sprint">Sprint destino (tareas)</label>
            <select id="ap-sprint" className="control control-sm" value={sprintId} onChange={(e) => setSprintId(e.target.value)}>
              {sprints.map((s) => (
                <option key={s.id} value={s.id}>
                  Sprint {s.number} ({s.status})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="ap-assignee">Responsable</label>
            <input
              id="ap-assignee"
              className="control control-sm"
              list="ap-members-list"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
            />
            <datalist id="ap-members-list">
              {members.map((m) => (
                <option key={m.id} value={m.name} />
              ))}
            </datalist>
          </div>
          <div className="field">
            <label htmlFor="ap-mx-ver">Versión matriz</label>
            <select
              id="ap-mx-ver"
              className="control control-sm"
              value={matrixVersion}
              onChange={(e) => setMatrixVersion(e.target.value as AppVersion)}
            >
              <option value="v1">v1 · Inicial</option>
              <option value="v2">v2 · Rediseño</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="ap-mx-ev">Evaluador matriz</label>
            <input
              id="ap-mx-ev"
              className="control control-sm"
              value={matrixEvaluator}
              onChange={(e) => setMatrixEvaluator(e.target.value)}
            />
          </div>
        </div>

        <div className="row-between">
          <label className="check">
            <input type="checkbox" checked={saveMatrix} onChange={(e) => setSaveMatrix(e.target.checked)} />
            Guardar también la Matriz IHC (6 criterios) en Comparativa
          </label>
          <div className="row">
            <Button
              leftIcon={<Database size={16} />}
              onClick={handleSaveToProject}
              isLoading={isApplying}
              disabled={!selectedFindings.some(Boolean) && !selectedTasks.some(Boolean) && !selectedStories.some(Boolean)}
            >
              Guardar hallazgos, tareas y matriz
            </Button>
            <Button variant="secondary" leftIcon={<Wand2 size={16} />} onClick={onProceedToRedesign}>
              Construir interfaz mejorada
            </Button>
          </div>
        </div>

        {applyResult && (
          <div className="alert alert-success" role="status">
            <div className="stack-sm" style={{ flex: 1 }}>
              <strong>
                Guardado en el proyecto: {applyResult.findings.length} hallazgo(s), {applyResult.stories.length} historia(s),{' '}
                {applyResult.tasks.length} tarea(s) de sprint{applyResult.matrix ? ' y 1 matriz IHC' : ''}.
              </strong>
              <div className="row" style={{ gap: 12 }}>
                <Link to="/findings" className="strong small">
                  Ver en Hallazgos →
                </Link>
                <Link to="/scrum" className="strong small">
                  Ver en SCRUM →
                </Link>
                <Link to="/comparison" className="strong small">
                  Ver en Comparativa →
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
