import { Module } from '@nestjs/common';
import { IngestionModule } from '../ingestion/ingestion.module';
import { HealthController } from './health.controller';
import { IngestionHealthController } from './ingestion-health.controller';
import { IngestionHealthService } from './ingestion-health.service';

@Module({
  imports: [IngestionModule],
  controllers: [HealthController, IngestionHealthController],
  providers: [IngestionHealthService],
})
export class HealthModule {}
