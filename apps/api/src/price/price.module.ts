import { Module } from '@nestjs/common';
import { IngestionModule } from '../ingestion/ingestion.module';
import { PriceController } from './price.controller';
import { PriceService } from './price.service';

@Module({
  imports: [IngestionModule],
  controllers: [PriceController],
  providers: [PriceService],
})
export class PriceModule {}
