import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { decryptNotificationPayload } from '@vibe-message/common';
import { NotificationLog } from '@vibe-message/database';
import { NotificationLogStatus, SdkLimits } from '@vibe-message/shared-constants';
import { Repository } from 'typeorm';

export interface InboxItemDto {
  notificationId: number;
  title: string;
  body?: string;
  icon?: string;
  image?: string;
  click_action?: string;
  data?: Record<string, any> | string;
  createdAt: Date;
  readAt: Date | null;
  clickedAt: Date | null;
}

export interface InboxPageDto {
  items: InboxItemDto[];
  unreadCount: number;
}

interface InboxRow {
  id: number;
  payload_json: string;
  created_at: Date;
  read_at: Date | null;
  clicked_at: Date | null;
}

/** Fields of the stored payload the inbox exposes (no actions, tags or transport hints). */
const DISPLAY_FIELDS = ['body', 'icon', 'image', 'click_action', 'data'] as const;

/**
 * Joins and filters shared by every inbox query: the user's logs (any device of
 * the app, active or not) on non-silent, non-cancelled notifications of the app,
 * ignoring logs the worker skipped (muted device, frequency cap).
 * Parameters: $1 app id, $2 external user id, $3 the SKIPPED status.
 */
const INBOX_SCOPE_SQL = `
  FROM notification_logs l
  INNER JOIN device_tokens d ON d.id = l.device_token_id
  INNER JOIN notifications n ON n.id = l.notification_id
  WHERE d.app_id = $1
    AND d.external_user_id = $2
    AND n.app_id = $1
    AND n.is_silent = false
    AND n.cancelled_at IS NULL
    AND l.status <> $3`;

/**
 * The in-app inbox of one external user: the app's non-silent notifications that
 * reached at least one of the user's devices.
 */
@Injectable()
export class InboxService {
  constructor(
    @InjectRepository(NotificationLog)
    private readonly notificationLogRepository: Repository<NotificationLog>
  ) {}

  async getInbox(
    appId: number,
    externalUserId: string,
    limit: number = SdkLimits.INBOX_DEFAULT_LIMIT,
    before?: number
  ): Promise<InboxPageDto> {
    const params: unknown[] = [appId, externalUserId, NotificationLogStatus.SKIPPED, limit];
    let cursorSql = '';
    if (before !== undefined) {
      params.push(before);
      cursorSql = 'AND n.id < $5';
    }

    const [rows, unreadCount] = await Promise.all([
      this.notificationLogRepository.query(
        `SELECT n.id, n.payload_json, n.created_at,
                MAX(l.read_at) AS read_at, MAX(l.clicked_at) AS clicked_at
         ${INBOX_SCOPE_SQL}
           ${cursorSql}
         GROUP BY n.id
         ORDER BY n.id DESC
         LIMIT $4`,
        params
      ) as Promise<InboxRow[]>,
      this.countUnread(appId, externalUserId),
    ]);

    return { items: rows.map((row) => this.toItem(row)), unreadCount };
  }

  /** `notificationIds` undefined = mark everything read. Returns the new unread count. */
  async markRead(
    appId: number,
    externalUserId: string,
    notificationIds?: number[]
  ): Promise<number> {
    if (notificationIds === undefined || notificationIds.length > 0) {
      const params: unknown[] = [appId, externalUserId, NotificationLogStatus.SKIPPED, new Date()];
      let idsSql = '';
      if (notificationIds !== undefined) {
        params.push(notificationIds);
        idsSql = 'AND l.notification_id = ANY($5::int[])';
      }

      await this.notificationLogRepository.query(
        `UPDATE notification_logs l
         SET read_at = $4
         FROM device_tokens d, notifications n
         WHERE d.id = l.device_token_id
           AND n.id = l.notification_id
           AND d.app_id = $1
           AND d.external_user_id = $2
           AND n.app_id = $1
           AND l.status <> $3
           AND l.read_at IS NULL
           ${idsSql}`,
        params
      );
    }

    return this.countUnread(appId, externalUserId);
  }

  /** Inbox notifications none of whose (non-skipped) user logs has been read. */
  private async countUnread(appId: number, externalUserId: string): Promise<number> {
    const [row] = (await this.notificationLogRepository.query(
      `SELECT COUNT(*)::int AS count FROM (
         SELECT n.id
         ${INBOX_SCOPE_SQL}
         GROUP BY n.id
         HAVING MAX(l.read_at) IS NULL
       ) unread`,
      [appId, externalUserId, NotificationLogStatus.SKIPPED]
    )) as Array<{ count: number }>;
    return Number(row?.count ?? 0);
  }

  private toItem(row: InboxRow): InboxItemDto {
    const payload = decryptNotificationPayload(row.payload_json) ?? {};
    const item: InboxItemDto = {
      notificationId: Number(row.id),
      title: typeof payload.title === 'string' ? payload.title : '',
      createdAt: row.created_at,
      readAt: row.read_at ?? null,
      clickedAt: row.clicked_at ?? null,
    };
    for (const field of DISPLAY_FIELDS) {
      if (payload[field] !== undefined && payload[field] !== null) {
        (item as unknown as Record<string, unknown>)[field] = payload[field];
      }
    }
    return item;
  }
}
