import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsISO8601,
  IsNotEmptyObject,
  IsObject,
  IsOptional,
} from 'class-validator';

import type { PushDeliveryOptions, PushTargets } from '@vibe-message/shared-constants';

import type { ShareRole } from '../../../apps/types/app.types';

export const ALLOWED_SHARE_ROLES = ['moderator', 'viewer'] as const;

export class ShareAppMemberDto {
  @ApiProperty()
  @IsEmail()
  email!: string;

  @ApiProperty({ enum: ALLOWED_SHARE_ROLES })
  @IsIn(ALLOWED_SHARE_ROLES)
  role!: ShareRole;
}

export class UpdateAppMemberRoleDto {
  @ApiProperty({ enum: ALLOWED_SHARE_ROLES })
  @IsIn(ALLOWED_SHARE_ROLES)
  role!: ShareRole;
}

export class SendDirectPushDto {
  @ApiProperty()
  @IsObject()
  @IsNotEmptyObject()
  notification!: Record<string, unknown>;

  @ApiPropertyOptional({
    description: 'All given filters AND together: externalUserIds, topics, properties.',
  })
  @IsOptional()
  @IsObject()
  targets?: PushTargets;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({}, { message: 'scheduledAt must be a valid ISO 8601 date string' })
  scheduledAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  silent?: boolean;

  @ApiPropertyOptional({ description: 'Delivery options: { ttl, urgency, collapseKey }' })
  @IsOptional()
  @IsObject()
  options?: PushDeliveryOptions;
}
