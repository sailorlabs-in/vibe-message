import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { NotificationLog } from '@vibe-message/database';
import type { NotificationEngagementEvent } from '@vibe-message/shared-constants';
import { Repository } from 'typeorm';

/** Click and dismiss receipts reported by the service worker (`POST /sdk/track-event`). */
@Injectable()
export class NotificationEngagementService {
  constructor(
    @InjectRepository(NotificationLog)
    private readonly notificationLogRepository: Repository<NotificationLog>
  ) {}

  /**
   * Records a click or dismiss on one log. Only the first click / first dismiss is kept.
   * A click also marks the log read and promotes PENDING/SENT to DELIVERED (a click
   * proves delivery even when the delivery receipt was lost). Each update is a single
   * conditional statement, so concurrent receipts never overwrite each other.
   * An unknown log id is a no-op, like `POST /sdk/track`.
   */
  async recordEvent(
    logId: number,
    event: NotificationEngagementEvent,
    action?: string
  ): Promise<void> {
    const now = new Date();

    if (event === 'DISMISSED') {
      await this.notificationLogRepository
        .createQueryBuilder()
        .update(NotificationLog)
        .set({ dismissed_at: now })
        .where('id = :logId', { logId })
        .andWhere('dismissed_at IS NULL')
        .execute();
      return;
    }

    // SET expressions all read the row as it was before this UPDATE.
    await this.notificationLogRepository
      .createQueryBuilder()
      .update(NotificationLog)
      .set({
        clicked_at: () => 'COALESCE(clicked_at, CAST(:now AS timestamp))',
        clicked_action: () =>
          'CASE WHEN clicked_at IS NULL THEN CAST(:action AS varchar) ELSE clicked_action END',
        read_at: () => 'COALESCE(read_at, CAST(:now AS timestamp))',
        status: () => "CASE WHEN status IN ('PENDING', 'SENT') THEN 'DELIVERED' ELSE status END",
        delivered_at: () =>
          "CASE WHEN status IN ('PENDING', 'SENT') THEN COALESCE(delivered_at, CAST(:now AS timestamp)) ELSE delivered_at END",
      })
      .where('id = :logId', { logId })
      .andWhere('(clicked_at IS NULL OR read_at IS NULL OR status IN (:...promotable))')
      .setParameters({ now, action: action ?? null, promotable: ['PENDING', 'SENT'] })
      .execute();
  }
}
