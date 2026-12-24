import { AppMember } from './entities/app-member.entity';
import { App } from './entities/app.entity';
import { CronJobLog } from './entities/cron-job-log.entity';
import { CronJob } from './entities/cron-job.entity';
import { DeviceToken } from './entities/device-token.entity';
import { DeviceTopic } from './entities/device-topic.entity';
import { DripCampaign } from './entities/drip-campaign.entity';
import { DripSentLog } from './entities/drip-sent-log.entity';
import { DripStep } from './entities/drip-step.entity';
import { NotificationLog } from './entities/notification-log.entity';
import { Notification } from './entities/notification.entity';
import { SystemSettings } from './entities/system-settings.entity';
import { User } from './entities/user.entity';
import { Warning } from './entities/warning.entity';

/** Every entity of the schema, registered on the DataSource. */
export const entities = [
  User,
  App,
  AppMember,
  DeviceToken,
  DeviceTopic,
  Notification,
  NotificationLog,
  Warning,
  SystemSettings,
  DripCampaign,
  DripStep,
  DripSentLog,
  CronJob,
  CronJobLog,
];
