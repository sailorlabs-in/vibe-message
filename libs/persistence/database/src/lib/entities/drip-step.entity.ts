import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { DripCampaign } from './drip-campaign.entity';

@Entity('drip_steps')
export class DripStep {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'campaign_id' })
  campaign_id!: number;

  @ManyToOne('DripCampaign', (campaign: any) => campaign.steps, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'campaign_id' })
  campaign!: DripCampaign;

  @Column({ name: 'step_number' })
  step_number!: number;

  @Column({ name: 'delay_days', default: 0 })
  delay_days!: number;

  @Column({ name: 'notification_payload_json', type: 'text' })
  notification_payload_json!: string;

  @Column({ name: 'scheduled_at_local_time', type: 'time', nullable: true })
  scheduled_at_local_time!: string | null;

  @CreateDateColumn({ name: 'created_at' })
  created_at!: Date;
}
