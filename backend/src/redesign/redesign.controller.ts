import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ApplyEvaluationDto,
  CreateFromFindingsDto,
  EvaluateInterfaceDto,
  GenerateRedesignDto,
  UpdateGeneratedUiDto,
} from './dto/redesign.dto';
import { RedesignService } from './redesign.service';

@ApiTags('Evaluación y Rediseño de Interfaz')
@Controller('redesign')
export class RedesignController {
  constructor(private readonly redesignService: RedesignService) {}

  @Post('evaluate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Evaluar cualquier captura de pantalla, código HTML o flujo con criterios IHC (qué funciona, qué falla, matrices y tareas)',
  })
  @ApiResponse({ status: 200, description: 'Evaluación generada y guardada' })
  evaluate(@Body() dto: EvaluateInterfaceDto) {
    return this.redesignService.evaluate(dto);
  }

  @Post('from-existing')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Crear una sesión de rediseño desde un análisis IA o hallazgos existentes' })
  createFromExisting(@Body() dto: CreateFromFindingsDto) {
    return this.redesignService.createFromExisting(dto);
  }

  @Get('evaluations')
  @ApiOperation({ summary: 'Historial de evaluaciones y rediseños de interfaz' })
  list() {
    return this.redesignService.list();
  }

  @Get('evaluations/:id')
  @ApiOperation({ summary: 'Detalle de una evaluación y su interfaz generada' })
  get(@Param('id') id: string) {
    return this.redesignService.get(id);
  }

  @Delete('evaluations/:id')
  remove(@Param('id') id: string) {
    return this.redesignService.remove(id);
  }

  @Post('evaluations/:id/apply')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Guardar hallazgos, historias, tareas de sprint y matriz IHC en el proyecto' })
  apply(@Param('id') id: string, @Body() dto: ApplyEvaluationDto) {
    return this.redesignService.apply(id, dto);
  }

  @Post('evaluations/:id/generate-ui')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Construir/generar una interfaz HTML mejorada a partir de lo evaluado' })
  generateUi(@Param('id') id: string, @Body() dto: GenerateRedesignDto) {
    return this.redesignService.generateUi(id, dto);
  }

  @Patch('evaluations/:id/ui')
  @ApiOperation({ summary: 'Guardar edición manual del HTML generado' })
  updateUi(@Param('id') id: string, @Body() dto: UpdateGeneratedUiDto) {
    return this.redesignService.updateUi(id, dto);
  }
}
