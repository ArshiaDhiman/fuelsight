import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EiaClient } from './eia.client';
import { IngestionService } from './ingestion.service';
import { PriceObservation } from './entities/price-observation.entity';
import { IngestionRun } from './entities/ingestion-run.entity';

@Module({
  imports: [
    HttpModule,
    TypeOrmModule.forFeature([PriceObservation, IngestionRun]),
  ],
  providers: [EiaClient, IngestionService],
  exports: [IngestionService, TypeOrmModule],
})
export class IngestionModule {}
