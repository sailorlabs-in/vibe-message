import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { App } from './app.entity';
import { User } from './user.entity';

@Entity('notifications')
export class Notification {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'app_id' })
  app_id!: number;

  @ManyToOne('App', (app: any) => app.notifications, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'app_id' })
  app!: App;

  @Column({ name: 'payload_json', type: 'text' })
  payload_json!: string;

  @Column({ name: 'is_silent', default: false })
  is_silent!: boolean;

  @Column({ name: 'scheduled_at', type: 'timestamp', nullable: true })
  scheduled_at!: Date | null;

  @Column({ name: 'target_user_ids', type: 'text', nullable: true })
  target_user_ids!: string | null;

  @Column({ name: 'dispatched_at', type: 'timestamp', nullable: true })
  dispatched_at!: Date | null;

  /** JSON array of topics; only devices subscribed to one of them receive the push. */
  @Column({ name: 'target_topics', type: 'text', nullable: true })
  target_topics!: string | null;

  /** JSON object of property filters (see `PushTargets.properties`). */
  @Column({ name: 'target_properties', type: 'text', nullable: true })
  target_properties!: string | null;

  /** JSON `PushDeliveryOptions` (ttl, urgency, collapseKey). */
  @Column({ name: 'options_json', type: 'text', nullable: true })
  options_json!: string | null;

  /** Set when a scheduled notification was cancelled before it was sent. */
  @Column({ name: 'cancelled_at', type: 'timestamp', nullable: true })
  cancelled_at!: Date | null;

  @Column({ name: 'created_by', type: 'int', nullable: true })
  created_by!: number | null;

  @ManyToOne('User')
  @JoinColumn({ name: 'created_by' })
  creator!: User;

  @CreateDateColumn({ name: 'created_at' })
  created_at!: Date;

  @OneToMany('NotificationLog', (log: any) => log.notification)
  logs!: any[];
}
