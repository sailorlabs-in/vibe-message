import { Controller } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

/**
 * In-app inbox for SDK clients: `POST /sdk/inbox`, `POST /sdk/inbox/read`.
 * CONTRACT STUB: implemented by the inbox agent.
 */
@ApiTags('External Notifications APIs')
@Controller('sdk')
export class SdkInboxController {}
