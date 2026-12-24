import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { NotificationLog } from '@vibe-message/database';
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

/**
 * The in-app inbox of one external user: the app's non-silent notifications that
 * reached at least one of the user's devices. CONTRACT STUB: implemented by the inbox agent.
 */
@Injectable()
export class InboxService {
  constructor(
    @InjectRepository(NotificationLog)
    private readonly notificationLogRepository: Repository<NotificationLog>
  ) {}

  async getInbox(
    _appId: number,
    _externalUserId: string,
    _limit = 20,
    _before?: number
  ): Promise<InboxPageDto> {
    void this.notificationLogRepository;
    return { items: [], unreadCount: 0 };
  }

  /** `notificationIds` undefined = mark everything read. Returns the new unread count. */
  async markRead(
    _appId: number,
    _externalUserId: string,
    _notificationIds?: number[]
  ): Promise<number> {
    return 0;
  }
}
