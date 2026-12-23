import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, Unique } from 'typeorm';
import { DeviceToken } from './device-token.entity';
import { DripStep } from './drip-step.entity';

@Entity('drip_sent_logs')
@Unique(['drip_step_id', 'device_token_id'])
export class DripSentLog {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'drip_step_id' })
  drip_step_id!: number;

  @ManyToOne('DripStep', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'drip_step_id' })
  drip_step!: DripStep;

  @Column({ name: 'device_token_id' })
  device_token_id!: number;

  @ManyToOne('DeviceToken', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'device_token_id' })
  device_token!: DeviceToken;

  @Column({
    name: 'sent_at',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP',
  })
  sent_at!: Date;
}
