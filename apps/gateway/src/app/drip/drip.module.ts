import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DripCampaign, DripSentLog, DripStep } from '@vibe-message/database';

import { DripService } from './services/drip.service';

@Module({
  imports: [TypeOrmModule.forFeature([DripCampaign, DripStep, DripSentLog])],
  providers: [DripService],
  exports: [DripService],
})
export class DripModule {}
