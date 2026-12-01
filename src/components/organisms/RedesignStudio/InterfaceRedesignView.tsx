import React, { useEffect, useState } from 'react';
import { AlertTriangle, Code2, Copy, Eye, FileDown, Monitor, Save, Smartphone, SplitSquareVertical, Tablet, Wand2 } from 'lucide-react';
import { Badge } from '../../atoms/Badge/Badge';
import { Button } from '../../atoms/Button/Button';
import { useToast } from '../../molecules/Toast/Toast';
import { GenerateRedesignRequest, InterfaceEvaluation, StylePreset } from '../../../types';
import { downloadText, providerLabel, slug } from '../../../utils/report';

interface Props {
  evaluation: InterfaceEvaluation;
  selectedFindings: boolean[];
  onGenerate: (req: GenerateRedesignRequest) => void;
  isGenerating: boolean;
  onSaveCode: (html: string) => void;
  isSavingCode: boolean;
}

type ViewMode = 'preview' | 'compare' | 'code';
type ViewportSize = 'desktop' | 'tablet' | 'mobile';

const VIEWPORT_WIDTH: Record<ViewportSize, string> = {
  desktop: '100%',
  tablet: '768px',
  mobile: '375px',
};

export const InterfaceRedesignView: React.FC<Props> = ({
  evaluation,
  selectedFindings,
  onGenerate,
  isGenerating,
  onSaveCode,
  isSavingCode,
}) => {
  const toast = useToast();
  const ui = evaluation.generatedUi;

  const [stylePreset, setStylePreset] = useState<StylePreset>(ui?.stylePreset || 'modern-clean');
  const [customInstructions, setCustomInstructions] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('preview');
  const [viewport, setViewport] = useState<ViewportSize>('desktop');
  const [htmlDraft, setHtmlDraft] = useState(ui?.html || '');

  useEffect(() => {
    setHtmlDraft(evaluation.generatedUi?.html || '');
  }, [evaluation.id, evaluation.generatedUi?.html, evaluation.generatedUi?.version]);

  const handleGenerate = () => {
    const findingIndexes = selectedFindings.map((ok, i) => (ok ? i : -1)).filter((i) => i >= 0);
    onGenerate({
      findingIndexes: findingIndexes.length ? findingIndexes : undefined,
      recommendationIndexes: findingIndexes.length ? findingIndexes : undefined,
      stylePreset,
      customInstructions: customInstructions.trim() || undefined,
    });
  };

  return (
    <section className="card stack" aria-labelledby="redesign-builder-title">
      <div className="row-between">
        <div>
          <h2 id="redesign-builder-title" className="card-title">
            4. Constructor de Interfaz Mejorada <span className="ai-chip">IHC Builder</span>
          </h2>
          <p className="card-subtitle">
            Aplica automáticamente las mejoras evaluadas y genera un prototipo HTML5 + CSS + JS funcional y accesible.
          </p>
        </div>
        {ui && (
          <Badge variant="success">
            Versión v{ui.version} · {providerLabel(ui.provider)}
          </Badge>
        )}
      </div>

      <div className="grid grid-3" style={{ alignItems: 'end' }}>
        <div className="field">
          <label htmlFor="rd-style">Estilo visual IHC</label>
          <select
            id="rd-style"
            className="control"
            value={stylePreset}
            onChange={(e) => setStylePreset(e.target.value as StylePreset)}
          >
            <option value="modern-clean">Limpio y moderno (WCAG AA)</option>
            <option value="high-contrast">Alto contraste (WCAG AAA)</option>
            <option value="compact-pro">Compacto profesional</option>
          </select>
        </div>
        <div className="field" style={{ gridColumn: 'span 2' }}>
          <label htmlFor="rd-custom">Instrucciones adicionales para el rediseño (opcional)</label>
          <input
            id="rd-custom"
            className="control"
            value={customInstructions}
            onChange={(e) => setCustomInstructions(e.target.value)}
            placeholder="Ej. Priorizar flujo en 3 pasos, agregar resumen lateral y botón de confirmación visible"
          />
        </div>
      </div>

      <div className="row">
        <Button leftIcon={<Wand2 size={16} />} onClick={handleGenerate} isLoading={isGenerating}>
          {ui ? 'Regenerar interfaz mejorada' : 'Construir interfaz mejorada con IA'}
        </Button>
        {ui && (
          <>
            <Button
              variant="secondary"
              leftIcon={<Copy size={16} />}
              onClick={() =>
                navigator.clipboard.writeText(htmlDraft).then(
                  () => toast.success('Código HTML copiado al portapapeles'),
                  () => toast.error('No se pudo copiar al portapapeles'),
                )
              }
            >
              Copiar HTML
            </Button>
            <Button
              variant="secondary"
              leftIcon={<FileDown size={16} />}
              onClick={() => downloadText(`${slug(evaluation.title)}-redisenio-v${ui.version}.html`, htmlDraft, 'text/html;charset=utf-8')}
            >
              Descargar .html
            </Button>
          </>
        )}
      </div>

      {!ui ? (
        <div className="empty" style={{ border: '1px dashed #cbd5e1', borderRadius: 12 }}>
          Pulsa <strong>Construir interfaz mejorada con IA</strong> para generar una versión funcional adaptada a "{evaluation.title}" que corrige los hallazgos marcados.
        </div>
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          {ui.warnings.length > 0 && (
            <div className="alert alert-warning" role="note">
              <AlertTriangle size={18} aria-hidden="true" />
              <span className="small">{ui.warnings.join(' · ')}</span>
            </div>
          )}
          <div className="alert alert-info" role="note">
            <div className="stack-sm">
              <span className="small">{ui.summary}</span>
              <span className="muted" style={{ fontSize: 12 }}>
                Nota: este resultado es un prototipo funcional IHC generado a partir de los hallazgos seleccionados (no una clonación píxel a píxel de aplicaciones externas).
              </span>
            </div>
          </div>

          <div className="row-between">
            <div className="segmented" role="tablist" aria-label="Modo de visualización del prototipo">
              <button type="button" role="tab" aria-selected={viewMode === 'preview'} onClick={() => setViewMode('preview')}>
                <Eye size={15} /> Vista previa interactiva
              </button>
              {(evaluation.sourceImage || evaluation.sourceHtml) && (
                <button type="button" role="tab" aria-selected={viewMode === 'compare'} onClick={() => setViewMode('compare')}>
                  <SplitSquareVertical size={15} /> Antes / Después
                </button>
              )}
              <button type="button" role="tab" aria-selected={viewMode === 'code'} onClick={() => setViewMode('code')}>
                <Code2 size={15} /> Código HTML
              </button>
            </div>

            {viewMode === 'preview' && (
              <div className="segmented" role="group" aria-label="Tamaño de pantalla">
                <button type="button" aria-pressed={viewport === 'desktop'} onClick={() => setViewport('desktop')}>
                  <Monitor size={14} /> Escritorio
                </button>
                <button type="button" aria-pressed={viewport === 'tablet'} onClick={() => setViewport('tablet')}>
                  <Tablet size={14} /> 768px
                </button>
                <button type="button" aria-pressed={viewport === 'mobile'} onClick={() => setViewport('mobile')}>
                  <Smartphone size={14} /> 375px
                </button>
              </div>
            )}
          </div>

          {viewMode === 'preview' && (
            <div
              style={{
                background: '#e2e8f0',
                padding: 12,
                borderRadius: 12,
                display: 'flex',
                justifyContent: 'center',
                overflowX: 'auto',
              }}
            >
              <iframe
                title={`Vista previa rediseño ${evaluation.title}`}
                sandbox="allow-scripts"
                srcDoc={htmlDraft}
                style={{
                  width: VIEWPORT_WIDTH[viewport],
                  maxWidth: '100%',
                  height: 620,
                  border: '1px solid #94a3b8',
                  borderRadius: 10,
                  background: '#ffffff',
                }}
              />
            </div>
          )}

          {viewMode === 'compare' && (evaluation.sourceImage || evaluation.sourceHtml) && (
            <div className="grid grid-2">
              <div className="stack-sm">
                <Badge variant="danger">
                  {evaluation.sourceImage ? 'ANTES · Captura original evaluada' : 'ANTES · Interfaz original evaluada'}
                </Badge>
                {evaluation.sourceImage ? (
                  <div
                    style={{
                      width: '100%',
                      height: 520,
                      border: '1px solid #fca5a5',
                      borderRadius: 10,
                      background: '#f8fafc',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 12,
                      overflow: 'auto',
                    }}
                  >
                    <img
                      src={evaluation.sourceImage}
                      alt={`Captura original de ${evaluation.title}`}
                      style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain', borderRadius: 6 }}
                    />
                  </div>
                ) : (
                  <iframe
                    title="Interfaz original"
                    sandbox=""
                    srcDoc={evaluation.sourceHtml || ''}
                    style={{ width: '100%', height: 520, border: '1px solid #fca5a5', borderRadius: 10, background: '#fff' }}
                  />
                )}
              </div>
              <div className="stack-sm">
                <Badge variant="success">DESPUÉS · Rediseño mejorado IHC (v{ui.version})</Badge>
                <iframe
                  title="Interfaz mejorada"
                  sandbox="allow-scripts"
                  srcDoc={htmlDraft}
                  style={{ width: '100%', height: 520, border: '1px solid #86efac', borderRadius: 10, background: '#fff' }}
                />
              </div>
            </div>
          )}

          {viewMode === 'code' && (
            <div className="stack-sm">
              <textarea
                aria-label="Editor de código HTML generado"
                className="control"
                rows={18}
                style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13 }}
                value={htmlDraft}
                onChange={(e) => setHtmlDraft(e.target.value)}
              />
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <Button
                  leftIcon={<Save size={16} />}
                  isLoading={isSavingCode}
                  disabled={htmlDraft.trim() === ui.html.trim()}
                  onClick={() => onSaveCode(htmlDraft)}
                >
                  Guardar cambios en código
                </Button>
              </div>
            </div>
          )}

          <div className="stack-sm">
            <h3 className="card-title" style={{ fontSize: 16 }}>
              Cambios aplicados en esta versión ({ui.changesApplied.length})
            </h3>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Hallazgo resuelto</th>
                    <th>Cambio aplicado</th>
                    <th>Principio IHC</th>
                    <th>Impacto esperado</th>
                  </tr>
                </thead>
                <tbody>
                  {ui.changesApplied.map((c, idx) => (
                    <tr key={idx}>
                      <td className="strong">{c.hallazgo}</td>
                      <td>{c.cambio}</td>
                      <td>{c.principio_ihc}</td>
                      <td className="muted">{c.impacto}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
