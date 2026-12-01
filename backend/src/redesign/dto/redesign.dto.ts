import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StylePreset, TargetType } from '../redesign.types';

export class EvaluateInterfaceDto {
  @ApiPropertyOptional({ description: 'Título descriptivo de la evaluación' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  title?: string;

  @ApiProperty({ enum: ['html', 'flow', 'image'], description: 'Tipo de entrada a inspeccionar' })
  @IsIn(['html', 'flow', 'image'], { message: 'Selecciona el modo de entrada: html, flow o image' })
  targetType: TargetType;

  @ApiPropertyOptional({ description: 'Código HTML / prototipo pegado para auditoría' })
  @IsOptional()
  @IsString()
  @MaxLength(400000)
  sourceHtml?: string;

  @ApiPropertyOptional({ description: 'Captura de pantalla o imagen en formato Data URL base64 (PNG/JPEG/WebP)' })
  @IsOptional()
  @IsString()
  @MaxLength(9000000)
  sourceImage?: string;

  @ApiPropertyOptional({ description: 'Nombre del archivo de imagen subido' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  imageName?: string;

  @ApiPropertyOptional({ description: 'Tareas de prueba concretas a evaluar sobre la interfaz', type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(15)
  @IsString({ each: true })
  testTasks?: string[];

  @ApiProperty({ description: 'Objetivo o flujo de usuario a evaluar (cualquier dominio)' })
  @IsString()
  @IsNotEmpty({ message: 'Describe el objetivo o flujo que el usuario debe completar' })
  @MaxLength(4000)
  flowObjective: string;

  @ApiPropertyOptional({ description: 'Perfil de usuario objetivo' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  userProfile?: string;

  @ApiPropertyOptional({ description: 'Observaciones adicionales o contexto del evaluador' })
  @IsOptional()
  @IsString()
  @MaxLength(8000)
  observations?: string;
}

export class CreateFromFindingsDto {
  @ApiProperty({ description: 'Título de la sesión de rediseño' })
  @IsString()
  @IsNotEmpty({ message: 'Indica un título para la sesión de rediseño' })
  @MaxLength(255)
  title: string;

  @ApiProperty({ description: 'Objetivo o flujo a mejorar' })
  @IsString()
  @IsNotEmpty({ message: 'Describe el flujo u objetivo de la interfaz' })
  @MaxLength(4000)
  flowObjective: string;

  @ApiPropertyOptional({ description: 'Contexto adicional del producto o pantalla' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  context?: string;

  @ApiPropertyOptional({ description: 'IDs de hallazgos existentes a importar', type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  findingIds?: string[];

  @ApiPropertyOptional({ description: 'ID de un análisis previo del Asistente IA' })
  @IsOptional()
  @IsString()
  analysisId?: string;
}

export class ApplyEvaluationDto {
  @ApiPropertyOptional({ type: [Number], description: 'Índices de hallazgos a registrar' })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  findingIndexes?: number[];

  @ApiPropertyOptional({ type: [Number], description: 'Índices de historias de usuario a registrar' })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  storyIndexes?: number[];

  @ApiPropertyOptional({ type: [Number], description: 'Índices de tareas de mejora a crear en Sprint' })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  taskIndexes?: number[];

  @ApiPropertyOptional({ description: 'ID del sprint destino para las tareas' })
  @IsOptional()
  @IsString()
  sprintId?: string;

  @ApiPropertyOptional({ description: 'Responsable asignado a las tareas' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  assignee?: string;

  @ApiPropertyOptional({ description: 'Si true, guarda la matriz IHC en Comparativa' })
  @IsOptional()
  @IsBoolean()
  saveMatrix?: boolean;

  @ApiPropertyOptional({ enum: ['v1', 'v2'] })
  @IsOptional()
  @IsIn(['v1', 'v2'])
  matrixVersion?: 'v1' | 'v2';

  @ApiPropertyOptional({ description: 'Nombre del evaluador que registra la matriz' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  matrixEvaluator?: string;
}

export class GenerateRedesignDto {
  @ApiPropertyOptional({ type: [Number], description: 'Índices de hallazgos a resolver en la interfaz' })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  findingIndexes?: number[];

  @ApiPropertyOptional({ type: [Number], description: 'Índices de recomendaciones a aplicar' })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(0, { each: true })
  recommendationIndexes?: number[];

  @ApiPropertyOptional({ enum: ['modern-clean', 'high-contrast', 'compact-pro'] })
  @IsOptional()
  @IsIn(['modern-clean', 'high-contrast', 'compact-pro'])
  stylePreset?: StylePreset;

  @ApiPropertyOptional({ description: 'Instrucciones adicionales para personalizar el rediseño' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  customInstructions?: string;
}

export class UpdateGeneratedUiDto {
  @ApiProperty({ description: 'Código HTML editado de la interfaz generada' })
  @IsString()
  @IsNotEmpty({ message: 'El HTML no puede estar vacío' })
  @MaxLength(500000)
  html: string;

  @ApiPropertyOptional({ description: 'Resumen actualizado de los cambios' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string;
}
