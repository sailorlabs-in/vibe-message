import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DeviceToken, DeviceTopic } from '@vibe-message/database';

import { DeviceTopicsService } from './services/device-topics.service';
import { DevicesService } from './services/devices.service';

@Module({
  imports: [TypeOrmModule.forFeature([DeviceToken, DeviceTopic])],
  providers: [DevicesService, DeviceTopicsService],
  exports: [DevicesService, DeviceTopicsService],
})
export class DevicesModule {}
