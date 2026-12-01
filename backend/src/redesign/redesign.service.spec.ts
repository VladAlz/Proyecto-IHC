import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AiService } from '../ai/ai.service';
import { AiAnalysis } from '../ai/entities/ai-analysis.entity';
import { GeminiProvider } from '../ai/providers/llm-providers';
import { ComparisonService } from '../comparison/comparison.service';
import { UsabilityFinding } from '../findings/entities/usability-finding.entity';
import { FindingsService } from '../findings/findings.service';
import { Sprint } from '../scrum/entities/sprint.entity';
import { ScrumService } from '../scrum/scrum.service';
import { InterfaceEvaluation } from './entities/interface-evaluation.entity';
import { RedesignService } from './redesign.service';

describe('RedesignService', () => {
  let service: RedesignService;
  const repoStore = new Map<string, InterfaceEvaluation>();

  const repo = {
    create: jest.fn((x) => x),
    save: jest.fn((x) => {
      const id = x.id || `ev-${repoStore.size + 1}`;
      const saved = { id, createdAt: new Date(), updatedAt: new Date(), ...x };
      repoStore.set(id, saved);
      return Promise.resolve(saved);
    }),
    find: jest.fn(() => Promise.resolve([...repoStore.values()])),
    findOne: jest.fn(({ where: { id } }) => Promise.resolve(repoStore.get(id) || null)),
    remove: jest.fn((x) => {
      repoStore.delete(x.id);
      return Promise.resolve(x);
    }),
  };

  const aiAnalysesRepo = { findOne: jest.fn() };
  const findingsRepo = { find: jest.fn() };
  const sprintsRepo = { find: jest.fn(() => Promise.resolve([{ id: 'sp-1', number: 1, status: 'activo' }])) };

  const aiService = { getProviderChain: jest.fn(() => []) };
  const findingsService = {
    createMany: jest.fn((rows) => Promise.resolve(rows.map((r, i) => ({ id: `f-${i + 1}`, ...r })))),
  };
  const scrumService = {
    createStory: jest.fn((s) => Promise.resolve({ id: `st-${Math.random()}`, code: 'HU-99', ...s })),
    createTask: jest.fn((t) => Promise.resolve({ id: `tk-${Math.random()}`, ...t })),
  };
  const comparisonService = {
    createEvaluation: jest.fn((m) => Promise.resolve({ id: 'mx-1', ...m })),
  };

  beforeEach(async () => {
    repoStore.clear();
    jest.clearAllMocks();
    aiService.getProviderChain.mockReturnValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RedesignService,
        { provide: getRepositoryToken(InterfaceEvaluation), useValue: repo },
        { provide: getRepositoryToken(AiAnalysis), useValue: aiAnalysesRepo },
        { provide: getRepositoryToken(UsabilityFinding), useValue: findingsRepo },
        { provide: getRepositoryToken(Sprint), useValue: sprintsRepo },
        { provide: AiService, useValue: aiService },
        { provide: FindingsService, useValue: findingsService },
        { provide: ScrumService, useValue: scrumService },
        { provide: ComparisonService, useValue: comparisonService },
      ],
    }).compile();

    service = module.get(RedesignService);
  });

  it('evalúa HTML arbitrario con motor local y genera qué funciona, qué falla, matrices y tareas', async () => {
    const ev = await service.evaluate({
      title: 'Reserva de citas clínicas',
      targetType: 'html',
      flowObjective: 'Reservar una cita seleccionando especialidad y fecha',
      sourceHtml: '<html lang="es"><body><form><input type="text" placeholder="Paciente" /><button></button></form></body></html>',
    });

    expect(ev.id).toBeDefined();
    expect(ev.meta.provider).toBe('local');
    expect(ev.evaluation.que_funciona.length).toBeGreaterThan(0);
    expect(ev.evaluation.hallazgos.length).toBeGreaterThan(0);
    expect(ev.evaluation.matriz_ihc.overall).toBeGreaterThanOrEqual(1);
    expect(ev.evaluation.matriz_heuristica).toHaveLength(10);
    expect(ev.evaluation.tareas_mejora.length).toBeGreaterThan(0);
  });

  it('usa proveedor LLM cuando está configurado y cae a local si falla', async () => {
    const mockProvider = {
      name: 'gemini',
      model: 'gemini-2.5-flash',
      complete: jest.fn().mockRejectedValueOnce(new Error('HTTP 500')),
    } as unknown as GeminiProvider;
    aiService.getProviderChain.mockReturnValue([mockProvider]);

    const ev = await service.evaluate({
      title: 'Checkout tienda',
      targetType: 'flow',
      flowObjective: 'Completar compra de productos en el carrito',
      observations: 'Los usuarios no ven el costo de envío hasta el final.',
    });

    expect(ev.meta.provider).toBe('local');
    expect(ev.meta.fallback).toBe(true);
    expect(ev.meta.warnings[0]).toContain('HTTP 500');
  });

  it('apply registra hallazgos, historias, tareas de sprint y matriz IHC', async () => {
    const ev = await service.evaluate({
      title: 'Registro de eventos',
      targetType: 'flow',
      flowObjective: 'Inscribirse a un taller académico',
      observations: 'El formulario no valida campos obligatorios antes de enviar.',
    });

    const applied = await service.apply(ev.id, {
      findingIndexes: [0],
      storyIndexes: [0],
      taskIndexes: [0],
      assignee: 'Boris Vinces',
      saveMatrix: true,
      matrixVersion: 'v1',
      matrixEvaluator: 'Equipo IHC',
    });

    expect(findingsService.createMany).toHaveBeenCalledTimes(1);
    expect(scrumService.createStory).toHaveBeenCalledTimes(1);
    expect(scrumService.createTask).toHaveBeenCalledWith(
      expect.objectContaining({ sprintId: 'sp-1', assignee: 'Boris Vinces' }),
    );
    expect(comparisonService.createEvaluation).toHaveBeenCalledWith(
      expect.objectContaining({ appVersion: 'v1', evaluator: 'Equipo IHC' }),
    );
    expect(applied.findings).toHaveLength(1);
    expect(applied.tasks).toHaveLength(1);
    expect(applied.matrix?.id).toBe('mx-1');
  });

  it('generateUi construye un prototipo HTML mejorado y accesible adaptado al flujo', async () => {
    const ev = await service.evaluate({
      title: 'Portal de reservas médicas',
      targetType: 'html',
      flowObjective: 'Agendar una consulta médica con confirmación',
      sourceHtml: '<html><body><form><input placeholder="Paciente"/><button></button></form></body></html>',
    });

    const updated = await service.generateUi(ev.id, {
      stylePreset: 'high-contrast',
      customInstructions: 'Destacar horario disponible',
    });

    expect(updated.generatedUi).toBeDefined();
    expect(updated.generatedUi?.version).toBe(1);
    expect(updated.generatedUi?.html).toContain('<!DOCTYPE html>');
    expect(updated.generatedUi?.html).toContain('Portal de reservas médicas');
    expect(updated.generatedUi?.html).toContain('aria-live="polite"');
    expect(updated.generatedUi?.html).toContain('Destacar horario disponible');
    expect(updated.generatedUi?.changesApplied.length).toBeGreaterThan(0);
  });

  it('generateUi usa respuesta LLM cuando devuelve JSON válido con HTML completo', async () => {
    const ev = await service.evaluate({
      title: 'Buscador de catálogo',
      targetType: 'flow',
      flowObjective: 'Filtrar productos por categoría y precio',
    });

    const llmHtml = '<!DOCTYPE html><html lang="es"><body><main><h1>Buscador de catálogo</h1><form><label for="q">Buscar</label><input id="q"/></form></main></body></html>';
    const mockProvider = {
      name: 'gemini',
      model: 'gemini-2.5-flash',
      complete: jest.fn().mockResolvedValueOnce(
        JSON.stringify({
          summary: 'Interfaz regenerada por Gemini',
          changesApplied: [{ hallazgo: 'Filtro oculto', cambio: 'Filtro en barra superior', principio_ihc: 'Nielsen #6', impacto: 'Más rápido' }],
          html: llmHtml,
        }),
      ),
    } as unknown as GeminiProvider;
    aiService.getProviderChain.mockReturnValue([mockProvider]);

    const updated = await service.generateUi(ev.id, { stylePreset: 'modern-clean' });
    expect(updated.generatedUi?.provider).toBe('gemini');
    expect(updated.generatedUi?.html).toBe(llmHtml);
  });

  it('evalúa captura de pantalla en modo image con motor local, guarda tareas/matriz y genera UI mejorada', async () => {
    const pngHeader = Buffer.alloc(32);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(pngHeader, 0);
    pngHeader.writeUInt32BE(13, 8);
    pngHeader.write('IHDR', 12, 'ascii');
    pngHeader.writeUInt32BE(1280, 16);
    pngHeader.writeUInt32BE(720, 20);
    const dataUrl = `data:image/png;base64,${pngHeader.toString('base64')}`;

    const ev = await service.evaluate({
      title: 'Panel de administración',
      targetType: 'image',
      sourceImage: dataUrl,
      imageName: 'panel-admin.png',
      flowObjective: 'Filtrar reportes mensuales y exportar resultados',
      testTasks: ['Buscar reporte de noviembre', 'Exportar tabla en CSV'],
      observations: 'Botones muy pequeños y bajo contraste en los filtros laterales.',
    });

    expect(ev.targetType).toBe('image');
    expect(ev.sourceImage).toBe(dataUrl);
    expect(ev.imageAudit?.width).toBe(1280);
    expect(ev.imageAudit?.height).toBe(720);
    expect(ev.testTasks).toHaveLength(2);
    expect(ev.evaluation.que_funciona.length).toBeGreaterThan(0);
    expect(ev.evaluation.hallazgos.length).toBeGreaterThanOrEqual(3);
    expect(ev.evaluation.hallazgos.some((h) => h.origen_evidencia === 'observado')).toBe(true);
    expect(ev.evaluation.hallazgos.some((h) => h.origen_evidencia === 'inferido_ihc')).toBe(true);
    expect(ev.evaluation.matriz_heuristica).toHaveLength(10);

    const applied = await service.apply(ev.id, {
      findingIndexes: [0],
      storyIndexes: [0],
      taskIndexes: [0],
      saveMatrix: true,
    });
    expect(applied.findings).toHaveLength(1);
    expect(applied.tasks).toHaveLength(1);
    expect(applied.matrix).toBeDefined();

    const redesigned = await service.generateUi(ev.id, { stylePreset: 'modern-clean' });
    expect(redesigned.generatedUi?.html).toContain('Panel de administración');
  });

  it('envía imágenes multimodales al proveedor LLM en evaluate y generateUi', async () => {
    const pngHeader = Buffer.alloc(32);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(pngHeader, 0);
    pngHeader.writeUInt32BE(13, 8);
    pngHeader.write('IHDR', 12, 'ascii');
    pngHeader.writeUInt32BE(390, 16);
    pngHeader.writeUInt32BE(844, 20);
    const dataUrl = `data:image/png;base64,${pngHeader.toString('base64')}`;

    const llmEvalJson = {
      resumen: 'Evaluación visual multimodal completada.',
      que_funciona: [{ aspecto: 'Encabezado legible', evidencia: 'Título centrado arriba', principio_ihc: 'Figura-Fondo' }],
      hallazgos: [
        {
          titulo: 'Botón primario con poco contraste',
          descripcion: 'Texto gris sobre fondo azul claro.',
          categoria: 'Jerarquía visual',
          heuristica: 'Nielsen #8: Diseño estético y minimalista',
          severidad: 3,
          pantalla: 'Captura móvil',
          evidencia: 'Zona inferior de la captura',
        },
      ],
      matriz_ihc: { clarity: 3, learnability: 4, efficiency: 3, effectiveness: 3, errorPrevention: 2, satisfaction: 3, justificaciones: {} },
      matriz_heuristica: [],
      recomendaciones: [{ pantalla: 'Captura móvil', recomendacion: 'Usar contraste ≥ 4.5:1', fundamento: 'WCAG AA', prioridad: 'Alta' }],
      historias_usuario: [],
      tareas_mejora: [{ titulo: 'Corregir contraste del CTA', fase: 'Diseño', tipo: 'Mejora', horas_estimadas: 2, prioridad: 'Alta', heuristica: 'Nielsen #8' }],
    };

    const completeMock = jest
      .fn()
      .mockResolvedValueOnce(JSON.stringify(llmEvalJson))
      .mockResolvedValueOnce(
        JSON.stringify({
          summary: 'UI reconstruida desde captura móvil',
          changesApplied: [{ hallazgo: 'Bajo contraste', cambio: 'CTA #4338ca', principio_ihc: 'WCAG AA', impacto: 'Mayor legibilidad' }],
          html: '<!DOCTYPE html><html lang="es"><body><main><h1>App Móvil</h1><button>Continuar</button></main></body></html>',
        }),
      );

    aiService.getProviderChain.mockReturnValue([
      { name: 'gemini', model: 'gemini-2.5-flash', complete: completeMock } as unknown as GeminiProvider,
    ]);

    const ev = await service.evaluate({
      title: 'App Móvil',
      targetType: 'image',
      sourceImage: dataUrl,
      flowObjective: 'Completar registro en móvil',
    });

    expect(ev.meta.provider).toBe('gemini');
    expect(completeMock).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        images: [{ mimeType: 'image/png', dataBase64: pngHeader.toString('base64') }],
      }),
    );

    const ui = await service.generateUi(ev.id, { stylePreset: 'high-contrast' });
    expect(ui.generatedUi?.provider).toBe('gemini');
    expect(completeMock).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        images: [{ mimeType: 'image/png', dataBase64: pngHeader.toString('base64') }],
      }),
    );
  });
});
