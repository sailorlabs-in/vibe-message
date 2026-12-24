import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeviceTopic } from '@vibe-message/database';
import { Repository } from 'typeorm';

/**
 * Topic subscriptions of devices (SDK `subscribeToTopic`).
 * CONTRACT STUB: implemented by the SDK-device agent; `listAppTopics` is used by the
 * dashboard (GET /apps/:id/topics).
 */
@Injectable()
export class DeviceTopicsService {
  constructor(
    @InjectRepository(DeviceTopic)
    private readonly deviceTopicRepository: Repository<DeviceTopic>
  ) {}

  /** Every topic of the app with its number of active subscribed devices, by name. */
  async listAppTopics(_appId: number): Promise<{ topic: string; deviceCount: number }[]> {
    void this.deviceTopicRepository;
    return [];
  }

  /** Topics of each given device id. */
  async topicsByDevice(_deviceIds: number[]): Promise<Map<number, string[]>> {
    return new Map();
  }
}
