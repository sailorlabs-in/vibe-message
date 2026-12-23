import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DripCampaign, DripStep } from '@vibe-message/database';
import { ErrorCodes } from '@vibe-message/shared-constants';
import { DataSource, Repository } from 'typeorm';

import { CustomExceptionFactory } from '../../common/exceptions/custom-exception.factory';
import type { DripCampaignWithSteps, DripStepInput } from '../types/drip.types';

/**
 * Drip campaigns: an app has at most one active campaign, replaced as a whole
 * on save. The worker's minute scheduler sends the steps.
 */
@Injectable()
export class DripService {
  constructor(
    @InjectRepository(DripCampaign)
    private readonly campaignRepository: Repository<DripCampaign>,
    @InjectRepository(DripStep)
    private readonly stepRepository: Repository<DripStep>,
    private readonly dataSource: DataSource
  ) {}

  /**
   * The app's current campaign: the newest one, active or not. Saving deactivates every older
   * campaign, so the newest row is the one the dashboard edits; a campaign saved with the switch
   * off must still come back (with `is_active: false`) instead of disappearing.
   */
  async getDripCampaign(internalAppId: number): Promise<DripCampaignWithSteps | null> {
    const campaign = await this.campaignRepository.findOne({
      where: { app_id: internalAppId },
      order: { created_at: 'DESC' },
      relations: ['steps'],
    });
    if (!campaign) {
      return null;
    }

    campaign.steps.sort((a: DripStep, b: DripStep) => a.step_number - b.step_number);
    return campaign as DripCampaignWithSteps;
  }

  /** Deactivates the app's campaigns and stores a new one with its steps, atomically. */
  async saveDripCampaign(
    internalAppId: number,
    name: string,
    steps: DripStepInput[],
    isActive = true
  ): Promise<DripCampaignWithSteps> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      await queryRunner.manager.update(
        DripCampaign,
        { app_id: internalAppId },
        { is_active: false }
      );

      const newCampaign = this.campaignRepository.create({
        app_id: internalAppId,
        name,
        is_active: isActive,
      });
      const savedCampaign = await queryRunner.manager.save(newCampaign);

      const insertedSteps: DripStep[] = [];
      for (let i = 0; i < steps.length; i++) {
        const step = steps[i];
        const newStep = this.stepRepository.create({
          campaign_id: savedCampaign.id,
          step_number: i + 1,
          delay_days: step.dayDelay,
          notification_payload_json: JSON.stringify({ title: step.title, body: step.body }),
          scheduled_at_local_time: step.time.length === 5 ? `${step.time}:00` : step.time,
        });
        insertedSteps.push(await queryRunner.manager.save(newStep));
      }

      // Re-saving creates new step rows. Carry each device's sent history over by step number so
      // steps that already went out are not sent again.
      await queryRunner.query(
        `INSERT INTO drip_sent_logs (drip_step_id, device_token_id)
         SELECT DISTINCT ns.id, dsl.device_token_id
         FROM drip_sent_logs dsl
         JOIN drip_steps os ON os.id = dsl.drip_step_id
         JOIN drip_campaigns oc ON oc.id = os.campaign_id
         JOIN drip_steps ns ON ns.campaign_id = $1 AND ns.step_number = os.step_number
         WHERE oc.app_id = $2 AND oc.id <> $1
         ON CONFLICT DO NOTHING`,
        [savedCampaign.id, internalAppId]
      );

      await queryRunner.commitTransaction();

      return { ...savedCampaign, steps: insertedSteps } as DripCampaignWithSteps;
    } catch (err) {
      await queryRunner.rollbackTransaction();
      throw err;
    } finally {
      await queryRunner.release();
    }
  }

  async deactivateDripCampaign(internalAppId: number): Promise<void> {
    const result = await this.campaignRepository.update(
      { app_id: internalAppId, is_active: true },
      { is_active: false }
    );
    if (result.affected === 0) {
      throw CustomExceptionFactory.create(ErrorCodes.DRIP_CAMPAIGN_NOT_FOUND);
    }
  }
}
