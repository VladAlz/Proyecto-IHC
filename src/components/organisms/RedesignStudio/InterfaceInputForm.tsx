import React, { useRef, useState } from 'react';
import { Code2, Image as ImageIcon, Sparkles, Trash2, Upload, Workflow } from 'lucide-react';
import { Button } from '../../atoms/Button/Button';
import { EvaluateInterfaceRequest, TargetType } from '../../../types';

interface Props {
  onSubmit: (req: EvaluateInterfaceRequest) => void;
  isLoading: boolean;
}

const ALLOWED_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

interface ImageSelection {
  dataUrl: string;
  name: string;
  sizeBytes: number;
  width?: number;
  height?: number;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function readImageFile(file: File): Promise<ImageSelection> {
  return new Promise((resolve, reject) => {
    const mime = file.type.toLowerCase();
    if (!ALLOWED_MIMES.has(mime)) {
      reject(new Error('Formato no permitido. Usa una imagen PNG, JPG/JPEG o WebP.'));
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      reject(new Error(`La imagen pesa ${formatBytes(file.size)} y supera el máximo de 5 MB.`));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer el archivo de imagen.'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new window.Image();
      img.onload = () =>
        resolve({
          dataUrl,
          name: file.name || 'captura-pegada.png',
          sizeBytes: file.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      img.onerror = () =>
        resolve({
          dataUrl,
          name: file.name || 'captura-pegada.png',
          sizeBytes: file.size,
        });
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/** Genera una captura PNG de muestra realista en cliente para probar en 1 clic */
function createSampleScreenshotDataUrl(): ImageSelection {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, 1280, 720);
    ctx.fillStyle = '#d1d5db';
    ctx.fillRect(0, 0, 1280, 56);
    ctx.fillStyle = '#6b7280';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Portal Genérico (Vista densa con bajo contraste)', 28, 34);
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(40, 84, 1200, 580);
    ctx.fillStyle = '#9ca3af';
    ctx.font = '13px sans-serif';
    ctx.fillText('Campos sin etiquetas visibles y botones reducidos', 64, 122);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(64, 148 + i * 54, 420, 34);
      ctx.strokeStyle = '#d1d5db';
      ctx.strokeRect(64, 148 + i * 54, 420, 34);
      ctx.fillStyle = '#9ca3af';
      ctx.fillText(`Campo ${i + 1} (solo placeholder)`, 76, 170 + i * 54);
    }
    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(64, 382, 92, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = '11px sans-serif';
    ctx.fillText('Enviar', 92, 399);
  }
  const dataUrl = canvas.toDataURL('image/png');
  return {
    dataUrl,
    name: 'captura-demo-interfaz.png',
    sizeBytes: Math.round((dataUrl.length * 3) / 4),
    width: 1280,
    height: 720,
  };
}

const GENERIC_EXAMPLES: { label: string; payload: EvaluateInterfaceRequest }[] = [
  {
    label: 'Portal de reservas (HTML con fallas)',
    payload: {
      title: 'Portal de Reservas de Citas',
      targetType: 'html',
      flowObjective: 'Completar la reserva de una cita seleccionando fecha, servicio y correo de confirmación',
      userProfile: 'Usuario general desde móvil y escritorio',
      observations: 'Los usuarios no distinguen qué campos son obligatorios y el botón de enviar no indica progreso.',
      sourceHtml: `<html>
  <head><title>Reservas Online</title></head>
  <body style="font-size: 11px;">
    <style>* { outline: none; }</style>
    <div>Sistema de reservas</div>
    <form>
      <input type="text" placeholder="Nombre" />
      <input type="email" placeholder="Correo" />
      <input type="date" />
      <button></button>
    </form>
    <a href="/terminos">clic aquí</a>
  </body>
</html>`,
    },
  },
  {
    label: 'Checkout de e-commerce (Flujo)',
    payload: {
      title: 'Checkout de Tienda Online',
      targetType: 'flow',
      flowObjective: 'Revisar el carrito, elegir envío y confirmar el pago sin cargos sorpresa',
      userProfile: 'Comprador recurrente',
      observations: 'El costo de envío aparece recién al final y si hay un error en la tarjeta se borran todos los datos del formulario.',
    },
  },
];

export const InterfaceInputForm: React.FC<Props> = ({ onSubmit, isLoading }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [targetType, setTargetType] = useState<TargetType>('image');
  const [title, setTitle] = useState('');
  const [sourceHtml, setSourceHtml] = useState('');
  const [image, setImage] = useState<ImageSelection | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [flowObjective, setFlowObjective] = useState('');
  const [testTasksText, setTestTasksText] = useState('');
  const [userProfile, setUserProfile] = useState('');
  const [observations, setObservations] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const applyExample = (ex: EvaluateInterfaceRequest) => {
    setTargetType(ex.targetType);
    setTitle(ex.title || '');
    setSourceHtml(ex.sourceHtml || '');
    setImage(null);
    setFlowObjective(ex.flowObjective);
    setTestTasksText((ex.testTasks || []).join('\n'));
    setUserProfile(ex.userProfile || '');
    setObservations(ex.observations || '');
    setErrors({});
  };

  const applyImageDemo = () => {
    const sample = createSampleScreenshotDataUrl();
    setTargetType('image');
    setTitle('Formulario de registro web (Captura)');
    setImage(sample);
    setFlowObjective('Completar el formulario de registro sin errores ni ambigüedad visual');
    setTestTasksText('Identificar qué campos son obligatorios\nLocalizar y activar el botón principal de envío');
    setUserProfile('Usuario nuevo en escritorio');
    setObservations('Se observa bajo contraste entre el botón y el fondo, campos compactos sin etiquetas visibles.');
    setErrors({});
  };

  const handleImageFile = async (file?: File | null) => {
    if (!file) return;
    try {
      const parsed = await readImageFile(file);
      setImage(parsed);
      setErrors((prev) => {
        const next = { ...prev };
        delete next.sourceImage;
        return next;
      });
    } catch (err) {
      setErrors((prev) => ({ ...prev, sourceImage: (err as Error).message }));
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imgItem = items.find((it) => it.type.startsWith('image/'));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (file) {
      e.preventDefault();
      await handleImageFile(file);
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) await handleImageFile(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErr: Record<string, string> = {};
    if (flowObjective.trim().length < 6) {
      nextErr.flowObjective = 'Describe el objetivo o flujo que el usuario debe completar (mín. 6 caracteres).';
    }
    if (targetType === 'html' && sourceHtml.trim().length < 15) {
      nextErr.sourceHtml = 'Pega el código HTML o fragmento de interfaz a inspeccionar.';
    }
    if (targetType === 'image' && !image) {
      nextErr.sourceImage = 'Sube, arrastra o pega (Ctrl+V) una captura de pantalla PNG, JPG o WebP.';
    }
    setErrors(nextErr);
    if (Object.keys(nextErr).length) return;

    const testTasks = testTasksText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 15);

    onSubmit({
      targetType,
      title: title.trim() || undefined,
      sourceHtml: targetType === 'html' ? sourceHtml.trim() : undefined,
      sourceImage: image?.dataUrl,
      imageName: image?.name,
      testTasks: testTasks.length ? testTasks : undefined,
      flowObjective: flowObjective.trim(),
      userProfile: userProfile.trim() || undefined,
      observations: observations.trim() || undefined,
    });
  };

  return (
    <form className="card stack" noValidate onSubmit={handleSubmit} onPaste={handlePaste} aria-labelledby="studio-input-title">
      <div className="card-header" style={{ marginBottom: 4 }}>
        <div>
          <h2 id="studio-input-title" className="card-title">
            1. Interfaz, captura o flujo a evaluar
          </h2>
          <p className="card-subtitle">
            Evalúa capturas de pantalla (PNG/JPG/WebP), código HTML o flujos de usuario.
          </p>
        </div>
        <div className="segmented" role="group" aria-label="Modo de entrada">
          <button type="button" aria-pressed={targetType === 'image'} onClick={() => setTargetType('image')}>
            <ImageIcon size={15} /> Imagen / Captura
          </button>
          <button type="button" aria-pressed={targetType === 'html'} onClick={() => setTargetType('html')}>
            <Code2 size={15} /> Código HTML
          </button>
          <button type="button" aria-pressed={targetType === 'flow'} onClick={() => setTargetType('flow')}>
            <Workflow size={15} /> Flujo / Descripción
          </button>
        </div>
      </div>

      <div className="row" style={{ gap: 8 }}>
        <span className="muted" style={{ fontSize: 13 }}>
          Probar con un ejemplo genérico:
        </span>
        <Button type="button" size="sm" variant="secondary" onClick={applyImageDemo}>
          Captura de interfaz (Imagen demo)
        </Button>
        {GENERIC_EXAMPLES.map((ex) => (
          <Button key={ex.label} type="button" size="sm" variant="secondary" onClick={() => applyExample(ex.payload)}>
            {ex.label}
          </Button>
        ))}
      </div>

      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="rs-title">Nombre del producto o pantalla</label>
          <input
            id="rs-title"
            className="control"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ej. Sistema de matrícula, Checkout, Portal ciudadano…"
          />
        </div>
        <div className="field">
          <label htmlFor="rs-profile">Perfil de usuario objetivo</label>
          <input
            id="rs-profile"
            className="control"
            value={userProfile}
            onChange={(e) => setUserProfile(e.target.value)}
            placeholder="Ej. Usuario primerizo en móvil / operador administrativo"
          />
        </div>
      </div>

      {targetType === 'html' && (
        <div className="field">
          <label htmlFor="rs-html">
            Código HTML o prototipo<span className="req">*</span>
          </label>
          <textarea
            id="rs-html"
            className="control"
            rows={7}
            style={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13 }}
            value={sourceHtml}
            onChange={(e) => setSourceHtml(e.target.value)}
            placeholder="<html>...</html>"
            aria-invalid={Boolean(errors.sourceHtml)}
          />
          {errors.sourceHtml && <span className="field-error">{errors.sourceHtml}</span>}
        </div>
      )}

      <div className="field">
        <label htmlFor="rs-image-file">
          {targetType === 'image' ? (
            <>
              Captura de pantalla o imagen de la interfaz<span className="req">*</span>
            </>
          ) : (
            'Captura de pantalla adjunta (opcional, mejora el análisis visual)'
          )}
        </label>
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          style={{
            border: `2px dashed ${errors.sourceImage ? '#b91c1c' : dragOver ? '#0e7490' : '#94a3b8'}`,
            borderRadius: 12,
            padding: 16,
            background: dragOver ? '#ecfeff' : '#f8fafc',
            transition: 'border-color 150ms ease, background 150ms ease',
          }}
        >
          <input
            ref={fileInputRef}
            id="rs-image-file"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => handleImageFile(e.target.files?.[0])}
            style={{ display: 'none' }}
          />
          {!image ? (
            <div className="row-between" style={{ gap: 12 }}>
              <div className="stack-sm" style={{ flex: 1 }}>
                <span className="strong small">
                  Arrastra una captura aquí, selecciona un archivo o pega con <kbd>Ctrl</kbd>+<kbd>V</kbd>
                </span>
                <span className="muted" style={{ fontSize: 13 }}>
                  Formatos admitidos: PNG, JPG/JPEG, WebP · Tamaño máximo: 5 MB
                </span>
              </div>
              <Button
                type="button"
                variant="secondary"
                leftIcon={<Upload size={16} />}
                onClick={() => fileInputRef.current?.click()}
              >
                Seleccionar imagen
              </Button>
            </div>
          ) : (
            <div className="row" style={{ gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <img
                src={image.dataUrl}
                alt={`Vista previa de ${image.name}`}
                style={{
                  width: 140,
                  height: 92,
                  objectFit: 'cover',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                }}
              />
              <div className="stack-sm" style={{ flex: 1, minWidth: 200 }}>
                <strong className="small">{image.name}</strong>
                <span className="muted" style={{ fontSize: 13 }}>
                  {formatBytes(image.sizeBytes)}
                  {image.width && image.height ? ` · ${image.width} × ${image.height} px` : ''}
                </span>
              </div>
              <div className="row">
                <Button type="button" size="sm" variant="secondary" onClick={() => fileInputRef.current?.click()}>
                  Cambiar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  leftIcon={<Trash2 size={14} />}
                  onClick={() => {
                    setImage(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                >
                  Quitar
                </Button>
              </div>
            </div>
          )}
        </div>
        {errors.sourceImage && (
          <span className="field-error" role="alert">
            {errors.sourceImage}
          </span>
        )}
      </div>

      <div className="field">
        <label htmlFor="rs-obj">
          Objetivo o flujo principal que el usuario debe lograr<span className="req">*</span>
        </label>
        <input
          id="rs-obj"
          className="control"
          value={flowObjective}
          onChange={(e) => setFlowObjective(e.target.value)}
          placeholder="Ej. Buscar un servicio, completar el formulario y recibir confirmación"
          aria-invalid={Boolean(errors.flowObjective)}
        />
        {errors.flowObjective && <span className="field-error">{errors.flowObjective}</span>}
      </div>

      <div className="grid grid-2">
        <div className="field">
          <label htmlFor="rs-tasks">Tareas de prueba a evaluar (opcional, una por línea)</label>
          <textarea
            id="rs-tasks"
            className="control"
            rows={3}
            value={testTasksText}
            onChange={(e) => setTestTasksText(e.target.value)}
            placeholder={'Ej.\nLocalizar el filtro de búsqueda\nCompletar el registro y confirmar'}
          />
        </div>
        <div className="field">
          <label htmlFor="rs-obs">Observaciones visuales o contexto adicional</label>
          <textarea
            id="rs-obs"
            className="control"
            rows={3}
            value={observations}
            onChange={(e) => setObservations(e.target.value)}
            placeholder="Ej. Botones muy pequeños en móvil, bajo contraste en subtítulos, demasiada densidad…"
          />
        </div>
      </div>

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <Button type="submit" size="lg" leftIcon={<Sparkles size={18} />} isLoading={isLoading}>
          Inspeccionar con IA (IHC)
        </Button>
      </div>
    </form>
  );
};
