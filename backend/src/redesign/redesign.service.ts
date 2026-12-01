import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AiService } from '../ai/ai.service';
import { parseJsonLoose } from '../ai/ai-normalizer';
import { AiAnalysis } from '../ai/entities/ai-analysis.entity';
import { NIELSEN_HEURISTICS } from '../ai/ai.types';
import { LlmImageInput } from '../ai/providers/llm-providers';
import { ComparisonService } from '../comparison/comparison.service';
import { UsabilityFinding } from '../findings/entities/usability-finding.entity';
import { FindingsService } from '../findings/findings.service';
import { Sprint } from '../scrum/entities/sprint.entity';
import { ScrumService } from '../scrum/scrum.service';
import { inspectHtmlStructure } from './dom-inspector';
import { parseAndInspectImage, ParsedImageResult } from './image-inspector';
import {
  ApplyEvaluationDto,
  CreateFromFindingsDto,
  EvaluateInterfaceDto,
  GenerateRedesignDto,
  UpdateGeneratedUiDto,
} from './dto/redesign.dto';
import { InterfaceEvaluation } from './entities/interface-evaluation.entity';
import {
  buildEvaluationPrompt,
  buildLocalRedesignedUi,
  buildRedesignUiPrompt,
  EVALUATION_SYSTEM_PROMPT,
  EvaluationPromptContext,
  generateLocalInterfaceEvaluation,
  normalizeGeneratedUi,
  normalizeInterfaceEvaluation,
  REDESIGN_UI_SYSTEM_PROMPT,
} from './redesign-engine';
import { DomAuditReport, EvaluationMeta, InterfaceEvaluationResult, StylePreset } from './redesign.types';

@Injectable()
export class RedesignService {
  private readonly logger = new Logger(RedesignService.name);

  constructor(
    @InjectRepository(InterfaceEvaluation) private readonly repo: Repository<InterfaceEvaluation>,
    @InjectRepository(AiAnalysis) private readonly aiAnalysesRepo: Repository<AiAnalysis>,
    @InjectRepository(UsabilityFinding) private readonly findingsRepo: Repository<UsabilityFinding>,
    @InjectRepository(Sprint) private readonly sprintsRepo: Repository<Sprint>,
    private readonly aiService: AiService,
    private readonly findingsService: FindingsService,
    private readonly scrumService: ScrumService,
    private readonly comparisonService: ComparisonService,
  ) {}

  async evaluate(dto: EvaluateInterfaceDto): Promise<InterfaceEvaluation> {
    let htmlToInspect = dto.sourceHtml?.trim() || '';
    let domAudit: DomAuditReport | undefined;
    let parsedImage: ParsedImageResult | undefined;

    if (dto.targetType === 'image') {
      if (!dto.sourceImage?.trim()) {
        throw new BadRequestException('Sube, arrastra o pega una captura de pantalla para evaluar.');
      }
      parsedImage = parseAndInspectImage(dto.sourceImage, dto.imageName);
    } else if (dto.sourceImage?.trim()) {
      parsedImage = parseAndInspectImage(dto.sourceImage, dto.imageName);
    }

    if (dto.targetType === 'html') {
      if (!htmlToInspect) {
        throw new BadRequestException('Pega el código HTML o prototipo que deseas inspeccionar.');
      }
      domAudit = inspectHtmlStructure(htmlToInspect);
    }

    const cleanTasks = (dto.testTasks || []).map((t) => t.trim()).filter(Boolean).slice(0, 15);
    const derivedTitle =
      dto.title?.trim() ||
      domAudit?.title ||
      (dto.imageName ? dto.imageName.replace(/\.[^.]+$/, '') : undefined) ||
      dto.flowObjective.trim().slice(0, 80);

    const ctx: EvaluationPromptContext = {
      title: derivedTitle,
      targetType: dto.targetType,
      flowObjective: dto.flowObjective.trim(),
      userProfile: dto.userProfile?.trim(),
      observations: dto.observations?.trim(),
      domAudit,
      imageAudit: parsedImage?.audit,
      hasImage: Boolean(parsedImage),
      testTasks: cleanTasks.length ? cleanTasks : undefined,
      rawHtmlSnippet: htmlToInspect || undefined,
    };

    const images: LlmImageInput[] | undefined = parsedImage
      ? [{ mimeType: parsedImage.mimeType, dataBase64: parsedImage.dataBase64 }]
      : undefined;

    const { result, meta } = await this.runEvaluationWithChain(ctx, images);

    return this.repo.save(
      this.repo.create({
        title: derivedTitle,
        targetType: dto.targetType,
        flowObjective: dto.flowObjective.trim(),
        userProfile: dto.userProfile?.trim() || null,
        observations: dto.observations?.trim() || null,
        sourceHtml: htmlToInspect || null,
        domAudit: domAudit || null,
        sourceImage: parsedImage?.normalizedDataUrl || null,
        imageAudit: parsedImage?.audit || null,
        testTasks: cleanTasks.length ? cleanTasks : null,
        evaluation: result,
        meta,
      }),
    );
  }

  private async runEvaluationWithChain(
    ctx: EvaluationPromptContext,
    images?: LlmImageInput[],
  ): Promise<{ result: InterfaceEvaluationResult; meta: EvaluationMeta }> {
    const started = Date.now();
    const warnings: string[] = [];
    const chain = this.aiService.getProviderChain();
    const prompt = buildEvaluationPrompt(ctx);

    for (const [index, provider] of chain.entries()) {
      try {
        const raw = await provider.complete({ system: EVALUATION_SYSTEM_PROMPT, user: prompt, images });
        const result = normalizeInterfaceEvaluation(parseJsonLoose(raw));
        return {
          result,
          meta: {
            provider: provider.name,
            model: provider.model,
            fallback: index > 0,
            durationMs: Date.now() - started,
            warnings,
          },
        };
      } catch (err) {
        const msg = `${provider.name}: ${(err as Error).message}`;
        this.logger.warn(`Proveedor IA en evaluación de interfaz falló → ${msg}`);
        warnings.push(msg);
      }
    }

    if (!chain.length) warnings.push('No hay API key configurada; se usó el motor heurístico IHC local.');
    return {
      result: generateLocalInterfaceEvaluation(ctx),
      meta: {
        provider: 'local',
        model: 'motor-heuristico-ihc',
        fallback: chain.length > 0,
        durationMs: Date.now() - started,
        warnings,
      },
    };
  }

  async createFromExisting(dto: CreateFromFindingsDto): Promise<InterfaceEvaluation> {
    let evaluation: InterfaceEvaluationResult;
    let sourceWarnings: string[] = [];

    if (dto.analysisId) {
      const analysis = await this.aiAnalysesRepo.findOne({ where: { id: dto.analysisId } });
      if (!analysis) throw new NotFoundException(`Análisis "${dto.analysisId}" no encontrado`);
      const r = analysis.result;
      const base = generateLocalInterfaceEvaluation({
        title: dto.title,
        targetType: 'flow',
        flowObjective: dto.flowObjective,
        observations: dto.context,
      });
      evaluation = {
        ...base,
        resumen: r.resumen || base.resumen,
        hallazgos: r.hallazgos.length ? r.hallazgos : base.hallazgos,
        recomendaciones: r.recomendaciones.length ? r.recomendaciones : base.recomendaciones,
        historias_usuario: r.historias_usuario.length ? r.historias_usuario : base.historias_usuario,
        tareas_mejora: r.hallazgos.map((h, i) => ({
          titulo: `Corregir: ${h.titulo}`,
          fase: h.categoria === 'Jerarquía visual' ? 'Diseño' : 'Desarrollo',
          tipo: h.severidad >= 4 ? 'Error' : 'Mejora',
          horas_estimadas: h.severidad >= 3 ? 3 : 2,
          prioridad: h.severidad >= 3 ? 'Alta' : 'Media',
          heuristica: h.heuristica,
          hallazgo_idx: i,
        })),
      };
      sourceWarnings = [`Importado desde análisis IA "${analysis.title}".`];
    } else {
      const findings = dto.findingIds?.length
        ? await this.findingsRepo.find({ where: { id: In(dto.findingIds) } })
        : await this.findingsRepo.find({ order: { severity: 'DESC', createdAt: 'DESC' }, take: 8 });
      if (!findings.length) {
        throw new BadRequestException('No hay hallazgos registrados para importar al estudio de rediseño.');
      }
      const mappedFindings = findings.map((f) => ({
        titulo: `${f.location}: ${f.description.slice(0, 90)}`,
        descripcion: f.description,
        categoria: f.category,
        heuristica: f.heuristicViolated,
        severidad: Math.min(4, Math.max(1, f.severity)) as 1 | 2 | 3 | 4,
        pantalla: f.location,
        evidencia: f.evidence || 'Registrado en matriz de hallazgos',
        frecuencia: f.frequency || undefined,
      }));
      const base = generateLocalInterfaceEvaluation({
        title: dto.title,
        targetType: 'flow',
        flowObjective: dto.flowObjective,
        observations: dto.context,
      });
      evaluation = {
        ...base,
        resumen: `Evaluación importada con ${mappedFindings.length} hallazgo(s) registrados para "${dto.title}".`,
        hallazgos: mappedFindings,
        recomendaciones: findings.map((f) => ({
          pantalla: f.location,
          recomendacion: f.recommendation,
          fundamento: f.theoreticalBasis || f.heuristicViolated,
          prioridad: f.severity >= 3 ? 'Alta' : 'Media',
        })),
        matriz_heuristica: NIELSEN_HEURISTICS.map((h) => {
          const hit = mappedFindings.find((mf) => mf.heuristica === h);
          return hit
            ? { heuristica: h, estado: hit.severidad >= 3 ? 'falla' : 'parcial', puntaje: hit.severidad >= 3 ? 2 : 3, observacion: hit.titulo }
            : { heuristica: h, estado: 'cumple', puntaje: 4, observacion: 'Sin hallazgos activos.' };
        }),
        tareas_mejora: findings.map((f, i) => ({
          titulo: `Resolver hallazgo en ${f.location}: ${f.recommendation.slice(0, 90)}`,
          fase: 'Desarrollo',
          tipo: f.severity >= 4 ? 'Error' : 'Mejora',
          horas_estimadas: f.severity >= 3 ? 3 : 2,
          prioridad: f.severity >= 3 ? 'Alta' : 'Media',
          heuristica: f.heuristicViolated,
          hallazgo_idx: i,
        })),
      };
      sourceWarnings = [`Importado desde ${findings.length} hallazgo(s) de la matriz.`];
    }

    return this.repo.save(
      this.repo.create({
        title: dto.title.trim(),
        targetType: 'flow',
        flowObjective: dto.flowObjective.trim(),
        observations: dto.context?.trim() || null,
        evaluation,
        meta: {
          provider: 'local',
          model: 'importado-de-hallazgos',
          fallback: false,
          durationMs: 0,
          warnings: sourceWarnings,
        },
      }),
    );
  }

  list() {
    return this.repo.find({ order: { createdAt: 'DESC' }, take: 50 });
  }

  async get(id: string): Promise<InterfaceEvaluation> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Evaluación de interfaz "${id}" no encontrada`);
    return row;
  }

  async remove(id: string) {
    const row = await this.get(id);
    await this.repo.remove(row);
    return { success: true, id };
  }

  async apply(id: string, dto: ApplyEvaluationDto) {
    const ev = await this.get(id);
    const res = ev.evaluation;

    const fIndexes = dto.findingIndexes ?? res.hallazgos.map((_, i) => i);
    const sIndexes = dto.storyIndexes ?? res.historias_usuario.map((_, i) => i);
    const tIndexes = dto.taskIndexes ?? res.tareas_mejora.map((_, i) => i);

    const selectedFindings = fIndexes.map((idx) => res.hallazgos[idx]).filter(Boolean);
    const createdFindings = selectedFindings.length
      ? await this.findingsService.createMany(
          selectedFindings.map((f, pos) => {
            const origIdx = fIndexes[pos];
            const rec = res.recomendaciones[origIdx];
            return {
              severity: f.severidad,
              heuristicViolated: f.heuristica,
              category: f.categoria,
              location: f.pantalla || ev.title,
              description: f.descripcion || f.titulo,
              evidence: f.evidencia,
              frequency: f.frecuencia,
              recommendation: rec?.recomendacion || `Corregir ${f.titulo}`,
              theoreticalBasis: rec?.fundamento || f.heuristica,
              source: ev.meta.provider === 'local' ? ('heuristica' as const) : ('ia' as const),
              status: 'pendiente' as const,
            };
          }),
        )
      : [];

    const createdStories = [];
    for (const sIdx of sIndexes) {
      const s = res.historias_usuario[sIdx];
      if (!s) continue;
      const linkedFindingPos = fIndexes.indexOf(sIdx);
      const linkedFinding = linkedFindingPos >= 0 ? createdFindings[linkedFindingPos] : createdFindings[0];
      const criteria = s.tareas?.length
        ? `${s.criterio_aceptacion}\n\nTareas:\n${s.tareas.map((t) => `- ${t}`).join('\n')}`
        : s.criterio_aceptacion;
      createdStories.push(
        await this.scrumService.createStory({
          title: s.titulo,
          acceptanceCriteria: criteria,
          priority: s.prioridad,
          module: s.modulo || 'UI',
          businessValue: s.valor_negocio ?? 6,
          storyPoints: s.story_points ?? 3,
          source: linkedFinding ? 'hallazgo' : 'ia',
          findingId: linkedFinding?.id ?? null,
        }),
      );
    }

    const createdTasks = [];
    if (tIndexes.length) {
      let targetSprintId = dto.sprintId;
      if (!targetSprintId) {
        const sprints = await this.sprintsRepo.find({ order: { number: 'ASC' } });
        const active = sprints.find((sp) => sp.status === 'activo') || sprints[0];
        targetSprintId = active?.id;
      }
      if (targetSprintId) {
        for (const tIdx of tIndexes) {
          const t = res.tareas_mejora[tIdx];
          if (!t) continue;
          const story = createdStories[tIdx] || createdStories[0];
          createdTasks.push(
            await this.scrumService.createTask({
              sprintId: targetSprintId,
              storyId: story?.id ?? null,
              title: t.titulo,
              assignee: dto.assignee?.trim() || 'Por asignar',
              phase: (['Análisis', 'Diseño', 'Desarrollo', 'Pruebas', 'Documentación'].includes(t.fase)
                ? t.fase
                : 'Desarrollo') as any,
              type: (['Nuevo', 'Mejora', 'Error'].includes(t.tipo) ? t.tipo : 'Mejora') as any,
              estimatedHours: t.horas_estimadas || 2,
              status: 'pendiente',
              comment: `Generada desde evaluación "${ev.title}" (${t.heuristica})`,
            }),
          );
        }
      }
    }

    let createdMatrix = null;
    if (dto.saveMatrix !== false) {
      const m = res.matriz_ihc;
      createdMatrix = await this.comparisonService.createEvaluation({
        appVersion: dto.matrixVersion || 'v1',
        evaluator: dto.matrixEvaluator?.trim() || `Evaluación IA (${ev.title.slice(0, 40)})`,
        clarity: m.clarity,
        learnability: m.learnability,
        efficiency: m.efficiency,
        effectiveness: m.effectiveness,
        errorPrevention: m.errorPrevention,
        satisfaction: m.satisfaction,
        notes: `Promedio ${m.overall}/5 · ${ev.flowObjective.slice(0, 140)}`,
      });
    }

    ev.appliedFindingIds = [...(ev.appliedFindingIds || []), ...createdFindings.map((f) => f.id)];
    ev.appliedStoryIds = [...(ev.appliedStoryIds || []), ...createdStories.map((s) => s.id)];
    ev.appliedTaskIds = [...(ev.appliedTaskIds || []), ...createdTasks.map((t) => t.id)];
    if (createdMatrix) ev.appliedMatrixId = createdMatrix.id;
    const saved = await this.repo.save(ev);

    return {
      evaluation: saved,
      findings: createdFindings,
      stories: createdStories,
      tasks: createdTasks,
      matrix: createdMatrix,
    };
  }

  async generateUi(id: string, dto: GenerateRedesignDto): Promise<InterfaceEvaluation> {
    const ev = await this.get(id);
    const res = ev.evaluation;
    const stylePreset: StylePreset = dto.stylePreset || 'modern-clean';

    const selectedFindings = (dto.findingIndexes?.length
      ? dto.findingIndexes.map((idx) => res.hallazgos[idx]).filter(Boolean)
      : res.hallazgos);
    const selectedRecommendations = (dto.recommendationIndexes?.length
      ? dto.recommendationIndexes.map((idx) => res.recomendaciones[idx]).filter(Boolean)
      : res.recomendaciones);

    const input = {
      title: ev.title,
      flowObjective: ev.flowObjective,
      userProfile: ev.userProfile || undefined,
      stylePreset,
      customInstructions: dto.customInstructions?.trim(),
      domAudit: ev.domAudit || undefined,
      imageAudit: ev.imageAudit || undefined,
      testTasks: ev.testTasks || undefined,
      selectedFindings,
      selectedRecommendations,
    };

    let images: LlmImageInput[] | undefined;
    if (ev.sourceImage) {
      try {
        const parsed = parseAndInspectImage(ev.sourceImage, ev.imageAudit?.fileName);
        images = [{ mimeType: parsed.mimeType, dataBase64: parsed.dataBase64 }];
      } catch {
        images = undefined;
      }
    }

    const fallbackBuilder = () => buildLocalRedesignedUi(input);
    const chain = this.aiService.getProviderChain();
    const warnings: string[] = [];
    let chosen = fallbackBuilder();
    let providerUsed = 'local';
    let modelUsed = 'constructor-ihc-local';

    if (chain.length) {
      const userPrompt = buildRedesignUiPrompt(input);
      for (const provider of chain) {
        try {
          const raw = await provider.complete({
            system: REDESIGN_UI_SYSTEM_PROMPT,
            user: userPrompt,
            temperature: 0.35,
            images,
          });
          chosen = normalizeGeneratedUi(parseJsonLoose(raw), fallbackBuilder);
          providerUsed = provider.name;
          modelUsed = provider.model;
          break;
        } catch (err) {
          const msg = `${provider.name}: ${(err as Error).message}`;
          this.logger.warn(`Constructor UI falló con ${msg}`);
          warnings.push(msg);
        }
      }
    } else {
      warnings.push('No hay API key configurada; interfaz generada con el constructor IHC local.');
    }

    ev.generatedUi = {
      version: (ev.generatedUi?.version || 0) + 1,
      summary: chosen.summary,
      stylePreset,
      changesApplied: chosen.changesApplied,
      html: chosen.html,
      provider: providerUsed,
      model: modelUsed,
      warnings,
      generatedAt: new Date().toISOString(),
    };

    return this.repo.save(ev);
  }

  async updateUi(id: string, dto: UpdateGeneratedUiDto): Promise<InterfaceEvaluation> {
    const ev = await this.get(id);
    if (!ev.generatedUi) {
      throw new BadRequestException('Primero genera la interfaz mejorada antes de editar su código.');
    }
    ev.generatedUi = {
      ...ev.generatedUi,
      version: ev.generatedUi.version + 1,
      html: dto.html,
      summary: dto.summary?.trim() || ev.generatedUi.summary,
      generatedAt: new Date().toISOString(),
    };
    return this.repo.save(ev);
  }
}
