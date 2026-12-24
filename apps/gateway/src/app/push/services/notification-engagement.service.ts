import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { NotificationLog } from '@vibe-message/database';
import type { NotificationEngagementEvent } from '@vibe-message/shared-constants';
import { Repository } from 'typeorm';

/**
 * Click and dismiss receipts reported by the service worker (`POST /sdk/track-event`).
 * CONTRACT STUB: implemented by the SDK-device agent.
 */
@Injectable()
export class NotificationEngagementService {
  constructor(
    @InjectRepository(NotificationLog)
    private readonly notificationLogRepository: Repository<NotificationLog>
  ) {}

  async recordEvent(
    _logId: number,
    _event: NotificationEngagementEvent,
    _action?: string
  ): Promise<void> {
    void this.notificationLogRepository;
  }
}
