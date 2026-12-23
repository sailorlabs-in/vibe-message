import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeviceToken } from '@vibe-message/database';

import { DevicesService } from './services/devices.service';

@Module({
  imports: [TypeOrmModule.forFeature([DeviceToken])],
  providers: [DevicesService],
  exports: [DevicesService],
})
export class DevicesModule {}
