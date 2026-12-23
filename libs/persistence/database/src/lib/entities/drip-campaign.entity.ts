import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
} from 'typeorm';
import { App } from './app.entity';

@Entity('drip_campaigns')
export class DripCampaign {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'app_id' })
  app_id!: number;

  @ManyToOne('App', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'app_id' })
  app!: App;

  @Column({ length: 255 })
  name!: string;

  @Column({ name: 'is_active', default: true })
  is_active!: boolean;

  @CreateDateColumn({ name: 'created_at' })
  created_at!: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updated_at!: Date;

  @OneToMany('DripStep', (step: any) => step.campaign)
  steps!: any[];
}
