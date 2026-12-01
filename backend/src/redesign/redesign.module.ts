import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from '../ai/ai.module';
import { AiAnalysis } from '../ai/entities/ai-analysis.entity';
import { ComparisonModule } from '../comparison/comparison.module';
import { UsabilityFinding } from '../findings/entities/usability-finding.entity';
import { FindingsModule } from '../findings/findings.module';
import { Sprint } from '../scrum/entities/sprint.entity';
import { ScrumModule } from '../scrum/scrum.module';
import { InterfaceEvaluation } from './entities/interface-evaluation.entity';
import { RedesignController } from './redesign.controller';
import { RedesignService } from './redesign.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([InterfaceEvaluation, AiAnalysis, UsabilityFinding, Sprint]),
    AiModule,
    FindingsModule,
    ScrumModule,
    ComparisonModule,
  ],
  controllers: [RedesignController],
  providers: [RedesignService],
  exports: [RedesignService],
})
export class RedesignModule {}
