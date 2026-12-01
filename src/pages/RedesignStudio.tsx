import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { FileDown, History, Plus, Trash2 } from 'lucide-react';
import { Badge } from '../components/atoms/Badge/Badge';
import { Button } from '../components/atoms/Button/Button';
import { PageHeader } from '../components/molecules/PageState/PageState';
import { InterfaceAuditView } from '../components/organisms/RedesignStudio/InterfaceAuditView';
import { InterfaceInputForm } from '../components/organisms/RedesignStudio/InterfaceInputForm';
import { InterfaceRedesignView } from '../components/organisms/RedesignStudio/InterfaceRedesignView';
import {
  SCRUM_DEPENDENTS,
  keys,
  useAiStatus,
  useApiMutation,
  useInterfaceEvaluations,
  useMembers,
  useSprints,
} from '../hooks/useApi';
import { api } from '../services/api';
import {
  ApplyEvaluationRequest,
  ApplyEvaluationResponse,
  EvaluateInterfaceRequest,
  GenerateRedesignRequest,
  InterfaceEvaluation,
} from '../types';
import { downloadText, interfaceEvaluationToMarkdown, providerLabel, slug } from '../utils/report';

export const RedesignStudioPage: React.FC = () => {
  const location = useLocation();
  const routeEvalId = (location.state as { evaluationId?: string } | null)?.evaluationId;

  const evaluations = useInterfaceEvaluations();
  const sprints = useSprints();
  const members = useMembers();
  const aiStatus = useAiStatus();

  const [current, setCurrent] = useState<InterfaceEvaluation | null>(null);
  const [selectedFindings, setSelectedFindings] = useState<boolean[]>([]);
  const [selectedTasks, setSelectedTasks] = useState<boolean[]>([]);
  const [selectedStories, setSelectedStories] = useState<boolean[]>([]);
  const [applyResult, setApplyResult] = useState<ApplyEvaluationResponse | null>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const loadEvaluation = (ev: InterfaceEvaluation, targetStep?: 2 | 3) => {
    setCurrent(ev);
    setSelectedFindings(ev.evaluation.hallazgos.map(() => true));
    setSelectedTasks(ev.evaluation.tareas_mejora.map(() => true));
    setSelectedStories(ev.evaluation.historias_usuario.map(() => true));
    setApplyResult(null);
    setStep(targetStep ?? (ev.generatedUi ? 3 : 2));
  };

  useEffect(() => {
    if (!routeEvalId || !evaluations.data?.length) return;
    const match = evaluations.data.find((e) => e.id === routeEvalId);
    if (match && current?.id !== match.id) {
      loadEvaluation(match);
    }
  }, [routeEvalId, evaluations.data]);

  const evaluateMut = useApiMutation((req: EvaluateInterfaceRequest) => api.evaluateInterface(req), {
    invalidate: [keys.interfaceEvaluations],
    success: (ev) => `Inspección IHC completada (${ev.evaluation.hallazgos.length} hallazgos, matriz ${ev.evaluation.matriz_ihc.overall}/5)`,
  });

  const applyMut = useApiMutation(
    (req: ApplyEvaluationRequest) => api.applyInterfaceEvaluation(current!.id, req),
    {
      invalidate: [...SCRUM_DEPENDENTS, keys.findings, keys.comparison, keys.matrix, keys.interfaceEvaluations],
      success: (res) =>
        `Guardado: ${res.findings.length} hallazgo(s), ${res.tasks.length} tarea(s), ${res.stories.length} historia(s)${res.matrix ? ' y matriz IHC' : ''}`,
    },
  );

  const generateUiMut = useApiMutation(
    (req: GenerateRedesignRequest) => api.generateRedesignedUi(current!.id, req),
    {
      invalidate: [keys.interfaceEvaluations],
      success: (ev) => `Interfaz mejorada v${ev.generatedUi?.version ?? 1} construida correctamente`,
    },
  );

  const saveCodeMut = useApiMutation(
    (html: string) => api.updateRedesignedUi(current!.id, { html }),
    {
      invalidate: [keys.interfaceEvaluations],
      success: 'Código HTML actualizado',
    },
  );

  const removeMut = useApiMutation((id: string) => api.deleteInterfaceEvaluation(id), {
    invalidate: [keys.interfaceEvaluations],
    success: 'Evaluación eliminada del historial',
  });

  const handleEvaluate = (req: EvaluateInterfaceRequest) => {
    evaluateMut.mutate(req, {
      onSuccess: (ev) => {
        loadEvaluation(ev, 2);
      },
    });
  };

  const handleApply = (req: ApplyEvaluationRequest) => {
    applyMut.mutate(req, {
      onSuccess: (res) => {
        setCurrent(res.evaluation);
        setApplyResult(res);
      },
    });
  };

  const handleGenerateUi = (req: GenerateRedesignRequest) => {
    generateUiMut.mutate(req, {
      onSuccess: (ev) => {
        setCurrent(ev);
        setStep(3);
      },
    });
  };

  const handleSaveCode = (html: string) => {
    saveCodeMut.mutate(html, {
      onSuccess: (ev) => {
        setCurrent(ev);
      },
    });
  };

  return (
    <div className="page">
      <PageHeader
        module="redesign"
        title="Evaluar y Rediseñar Interfaz"
        description="Inspecciona capturas de pantalla, código HTML o flujos con criterios IHC, guarda hallazgos/tareas/matrices y construye la interfaz mejorada."
        actions={
          <div className="row">
            {aiStatus.data && (
              <span className="muted">
                IA: <strong>{providerLabel(aiStatus.data.primary)}</strong>
              </span>
            )}
            {current && (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<FileDown size={15} />}
                  onClick={() => downloadText(`${slug(current.title)}-ihc.md`, interfaceEvaluationToMarkdown(current))}
                >
                  Exportar .md
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Plus size={15} />}
                  onClick={() => {
                    setCurrent(null);
                    setApplyResult(null);
                    setStep(1);
                  }}
                >
                  Nueva evaluación
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Stepper del ciclo completo */}
      <ol className="stepper card" style={{ padding: '14px 18px' }} aria-label="Flujo de evaluación y rediseño">
        <li className={current ? 'done' : undefined} aria-current={step === 1 ? 'step' : undefined}>
          <button
            type="button"
            className="btn-ghost"
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, font: 'inherit', color: 'inherit' }}
            onClick={() => setStep(1)}
          >
            <span className="step-dot">1</span>
            <span>Entrada (Imagen / HTML / Flujo)</span>
          </button>
        </li>
        <li className={applyResult ? 'done' : undefined} aria-current={step === 2 ? 'step' : undefined}>
          <button
            type="button"
            disabled={!current}
            style={{ border: 'none', background: 'transparent', cursor: current ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: 8, font: 'inherit', color: 'inherit', opacity: current ? 1 : 0.5 }}
            onClick={() => current && setStep(2)}
          >
            <span className="step-dot">2</span>
            <span>Diagnóstico IHC, Matrices y Tareas</span>
          </button>
        </li>
        <li className={current?.generatedUi ? 'done' : undefined} aria-current={step === 3 ? 'step' : undefined}>
          <button
            type="button"
            disabled={!current}
            style={{ border: 'none', background: 'transparent', cursor: current ? 'pointer' : 'not-allowed', display: 'inline-flex', alignItems: 'center', gap: 8, font: 'inherit', color: 'inherit', opacity: current ? 1 : 0.5 }}
            onClick={() => current && setStep(3)}
          >
            <span className="step-dot">3</span>
            <span>Interfaz Mejorada Generada</span>
          </button>
        </li>
      </ol>

      <div className="grid layout-main-aside">
        <div className="stack" style={{ gap: 20 }}>
          {step === 1 && <InterfaceInputForm onSubmit={handleEvaluate} isLoading={evaluateMut.isPending} />}

          {step === 2 && current && (
            <InterfaceAuditView
              evaluation={current}
              sprints={sprints.data ?? []}
              members={members.data ?? []}
              selectedFindings={selectedFindings}
              selectedTasks={selectedTasks}
              selectedStories={selectedStories}
              onToggleFinding={(idx) =>
                setSelectedFindings((prev) => prev.map((v, i) => (i === idx ? !v : v)))
              }
              onToggleTask={(idx) => setSelectedTasks((prev) => prev.map((v, i) => (i === idx ? !v : v)))}
              onToggleStory={(idx) => setSelectedStories((prev) => prev.map((v, i) => (i === idx ? !v : v)))}
              onApply={handleApply}
              isApplying={applyMut.isPending}
              applyResult={applyResult}
              onProceedToRedesign={() => setStep(3)}
            />
          )}

          {step === 3 && current && (
            <InterfaceRedesignView
              evaluation={current}
              selectedFindings={selectedFindings}
              onGenerate={handleGenerateUi}
              isGenerating={generateUiMut.isPending}
              onSaveCode={handleSaveCode}
              isSavingCode={saveCodeMut.isPending}
            />
          )}
        </div>

        <aside className="card stack" aria-labelledby="rs-history-title">
          <h2 id="rs-history-title" className="card-title">
            <History size={18} aria-hidden="true" /> Evaluaciones guardadas
          </h2>
          {evaluations.data?.length ? (
            <ul className="stack-sm" style={{ listStyle: 'none', maxHeight: 540, overflowY: 'auto' }}>
              {evaluations.data.map((ev) => (
                <li
                  key={ev.id}
                  className="row-between"
                  style={{ gap: 6, flexWrap: 'nowrap', borderBottom: '1px solid #f1f5f9', paddingBottom: 8 }}
                >
                  <button
                    type="button"
                    onClick={() => loadEvaluation(ev)}
                    style={{
                      textAlign: 'left',
                      background: current?.id === ev.id ? '#ecfeff' : 'transparent',
                      border: 'none',
                      borderRadius: 6,
                      padding: '6px 8px',
                      cursor: 'pointer',
                      flex: 1,
                      minHeight: 44,
                    }}
                  >
                    <span className="strong small" style={{ display: 'block' }}>
                      {ev.title}
                    </span>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {ev.targetType.toUpperCase()} · IHC {ev.evaluation.matriz_ihc.overall}/5
                      {ev.generatedUi ? ` · UI v${ev.generatedUi.version}` : ''}
                    </span>
                    {ev.generatedUi && (
                      <div style={{ marginTop: 4 }}>
                        <Badge size="sm" variant="success">
                          Prototipo listo
                        </Badge>
                      </div>
                    )}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Eliminar ${ev.title}`}
                    onClick={() => {
                      if (!confirm('¿Eliminar esta evaluación del historial?')) return;
                      removeMut.mutate(ev.id);
                      if (current?.id === ev.id) {
                        setCurrent(null);
                        setStep(1);
                      }
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Aquí aparecerán las interfaces evaluadas y los prototipos rediseñados.</p>
          )}
        </aside>
      </div>
    </div>
  );
};
