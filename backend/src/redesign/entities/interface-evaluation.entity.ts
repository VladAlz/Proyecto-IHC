import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DomAuditReport,
  EvaluationMeta,
  GeneratedUiPayload,
  ImageAuditReport,
  InterfaceEvaluationResult,
  TargetType,
} from '../redesign.types';

/** Evaluación integral IHC de una interfaz/flujo o captura arbitraria + prototipo HTML mejorado generado */
@Entity('interface_evaluations')
export class InterfaceEvaluation {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ example: 'Portal de reservas de citas' })
  @Column({ type: 'varchar', length: 255 })
  title: string;

  @ApiProperty({ enum: ['html', 'flow', 'image'] })
  @Column({ type: 'varchar', length: 20 })
  targetType: TargetType;

  @ApiProperty()
  @Column({ type: 'text' })
  flowObjective: string;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 200, nullable: true })
  userProfile?: string | null;

  @ApiPropertyOptional()
  @Column({ type: 'text', nullable: true })
  observations?: string | null;

  @ApiPropertyOptional()
  @Column({ type: 'text', nullable: true })
  sourceHtml?: string | null;

  @ApiPropertyOptional()
  @Column({ type: 'simple-json', nullable: true })
  domAudit?: DomAuditReport | null;

  @ApiPropertyOptional({ description: 'Imagen o captura de pantalla evaluada (data URL base64)' })
  @Column({ type: 'text', nullable: true })
  sourceImage?: string | null;

  @ApiPropertyOptional()
  @Column({ type: 'simple-json', nullable: true })
  imageAudit?: ImageAuditReport | null;

  @ApiPropertyOptional({ description: 'Tareas de prueba asociadas a la evaluación' })
  @Column({ type: 'simple-json', nullable: true })
  testTasks?: string[] | null;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  evaluation: InterfaceEvaluationResult;

  @ApiProperty()
  @Column({ type: 'simple-json' })
  meta: EvaluationMeta;

  @ApiPropertyOptional()
  @Column({ type: 'simple-json', nullable: true })
  generatedUi?: GeneratedUiPayload | null;

  @ApiPropertyOptional()
  @Column({ type: 'simple-json', nullable: true })
  appliedFindingIds?: string[] | null;

  @ApiPropertyOptional()
  @Column({ type: 'simple-json', nullable: true })
  appliedStoryIds?: string[] | null;

  @ApiPropertyOptional()
  @Column({ type: 'simple-json', nullable: true })
  appliedTaskIds?: string[] | null;

  @ApiPropertyOptional()
  @Column({ type: 'varchar', length: 64, nullable: true })
  appliedMatrixId?: string | null;

  @ApiProperty()
  @CreateDateColumn()
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn()
  updatedAt: Date;
}
