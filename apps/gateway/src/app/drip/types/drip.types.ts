import type { DripCampaign, DripStep } from '@vibe-message/database';

/** One step as sent by the dashboard drip editor. */
export interface DripStepInput {
  dayDelay: number;
  time: string; // "HH:MM" local time
  title: string;
  body: string;
}

export interface DripCampaignWithSteps extends DripCampaign {
  steps: DripStep[];
}
