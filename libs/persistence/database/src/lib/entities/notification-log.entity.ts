import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Notification } from './notification.entity';
import { DeviceToken } from './device-token.entity';

@Entity('notification_logs')
export class NotificationLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'notification_id' })
  notification_id!: number;

  @ManyToOne('Notification', (notif: any) => notif.logs, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'notification_id' })
  notification!: Notification;

  @Column({ name: 'device_token_id' })
  device_token_id!: number;

  @ManyToOne('DeviceToken', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_token_id' })
  device_token!: DeviceToken;

  @Column({ type: 'varchar', length: 20 })
  status!: 'PENDING' | 'SENT' | 'FAILED' | 'DELIVERED' | 'SKIPPED';

  @Column({ name: 'error_message', type: 'text', nullable: true })
  error_message!: string | null;

  @Column({ name: 'sent_at', type: 'timestamp', nullable: true })
  sent_at!: Date | null;

  @Column({ name: 'delivered_at', type: 'timestamp', nullable: true })
  delivered_at!: Date | null;

  @Column({ name: 'clicked_at', type: 'timestamp', nullable: true })
  clicked_at!: Date | null;

  /** Action button id when a button (not the body) was clicked. */
  @Column({ name: 'clicked_action', type: 'varchar', length: 64, nullable: true })
  clicked_action!: string | null;

  @Column({ name: 'dismissed_at', type: 'timestamp', nullable: true })
  dismissed_at!: Date | null;

  /** Marked read in the in-app inbox. */
  @Column({ name: 'read_at', type: 'timestamp', nullable: true })
  read_at!: Date | null;
}
