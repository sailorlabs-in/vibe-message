import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DeviceTopic } from '@vibe-message/database';
import { ErrorCodes, SdkLimits } from '@vibe-message/shared-constants';
import { Repository } from 'typeorm';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';

/**
 * Topic subscriptions of devices (SDK `subscribeToTopic`). `listAppTopics` and
 * `topicsByDevice` also feed the dashboard (GET /apps/:id/topics, subscribers list).
 */
@Injectable()
export class DeviceTopicsService {
  constructor(
    @InjectRepository(DeviceTopic)
    private readonly deviceTopicRepository: Repository<DeviceTopic>
  ) {}

  /**
   * Unsubscribes then subscribes the given devices (all of the same app) in one
   * transaction, and returns their resulting topics (sorted, de-duplicated). Fails and
   * changes nothing when a device would exceed `MAX_TOPICS_PER_DEVICE`.
   */
  async updateTopics(
    appId: number,
    deviceIds: number[],
    subscribe: string[],
    unsubscribe: string[]
  ): Promise<string[]> {
    if (subscribe.length === 0 && unsubscribe.length === 0) {
      return this.listTopics(deviceIds);
    }

    await this.deviceTopicRepository.manager.transaction(async (manager) => {
      if (unsubscribe.length > 0) {
        await manager
          .createQueryBuilder()
          .delete()
          .from(DeviceTopic)
          .where('device_token_id IN (:...deviceIds)', { deviceIds })
          .andWhere('topic IN (:...unsubscribe)', { unsubscribe })
          .execute();
      }

      if (subscribe.length > 0) {
        const rows = deviceIds.flatMap((deviceId) =>
          subscribe.map((topic) => ({ device_token_id: deviceId, app_id: appId, topic }))
        );
        await manager
          .createQueryBuilder()
          .insert()
          .into(DeviceTopic)
          .values(rows)
          .orIgnore()
          .execute();

        const overLimit = await manager
          .createQueryBuilder(DeviceTopic, 't')
          .select('t.device_token_id', 'deviceId')
          .where('t.device_token_id IN (:...deviceIds)', { deviceIds })
          .groupBy('t.device_token_id')
          .having('COUNT(*) > :max', { max: SdkLimits.MAX_TOPICS_PER_DEVICE })
          .getRawOne();
        if (overLimit) {
          throw CustomExceptionFactory.create(
            ErrorCodes.VALIDATION_ERROR,
            `A device can be subscribed to at most ${SdkLimits.MAX_TOPICS_PER_DEVICE} topics`
          );
        }
      }
    });

    return this.listTopics(deviceIds);
  }

  /** Distinct topics of the given devices, sorted. */
  async listTopics(deviceIds: number[]): Promise<string[]> {
    if (deviceIds.length === 0) {
      return [];
    }
    const rows = await this.deviceTopicRepository
      .createQueryBuilder('t')
      .select('DISTINCT t.topic', 'topic')
      .where('t.device_token_id IN (:...deviceIds)', { deviceIds })
      .orderBy('t.topic', 'ASC')
      .getRawMany<{ topic: string }>();
    return rows.map((row) => row.topic);
  }

  /** Every topic of the app with its number of active subscribed devices, by name. */
  async listAppTopics(appId: number): Promise<{ topic: string; deviceCount: number }[]> {
    const rows = await this.deviceTopicRepository
      .createQueryBuilder('t')
      .innerJoin('t.device', 'dt', 'dt.is_active = true')
      .select('t.topic', 'topic')
      .addSelect('COUNT(DISTINCT t.device_token_id)', 'deviceCount')
      .where('t.app_id = :appId', { appId })
      .groupBy('t.topic')
      .orderBy('t.topic', 'ASC')
      .getRawMany<{ topic: string; deviceCount: string | number }>();
    return rows.map((row) => ({ topic: row.topic, deviceCount: Number(row.deviceCount) }));
  }

  /** Topics of each given device id (sorted; devices without topics map to []). */
  async topicsByDevice(deviceIds: number[]): Promise<Map<number, string[]>> {
    const result = new Map<number, string[]>(deviceIds.map((id) => [id, []]));
    if (deviceIds.length === 0) {
      return result;
    }
    const rows = await this.deviceTopicRepository
      .createQueryBuilder('t')
      .select('t.device_token_id', 'deviceId')
      .addSelect('t.topic', 'topic')
      .where('t.device_token_id IN (:...deviceIds)', { deviceIds })
      .orderBy('t.topic', 'ASC')
      .getRawMany<{ deviceId: number; topic: string }>();
    for (const row of rows) {
      const id = Number(row.deviceId);
      const list = result.get(id) ?? [];
      list.push(row.topic);
      result.set(id, list);
    }
    return result;
  }
}
