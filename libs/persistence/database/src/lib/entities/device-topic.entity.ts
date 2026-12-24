import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { DeviceToken } from './device-token.entity';

/** A device's subscription to a topic (SDK `subscribeToTopic`). */
@Entity('device_topics')
@Unique('UQ_device_topics_device_topic', ['device_token_id', 'topic'])
@Index('IDX_device_topics_app_topic', ['app_id', 'topic'])
export class DeviceTopic {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'device_token_id' })
  device_token_id!: number;

  @ManyToOne('DeviceToken', (device: any) => device.topics, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_token_id', foreignKeyConstraintName: 'FK_device_topics_device' })
  device!: DeviceToken;

  /** Denormalised from the device so topic queries need no join. */
  @Column({ name: 'app_id' })
  app_id!: number;

  @Column({ length: 64 })
  topic!: string;

  @CreateDateColumn({ name: 'created_at' })
  created_at!: Date;
}
