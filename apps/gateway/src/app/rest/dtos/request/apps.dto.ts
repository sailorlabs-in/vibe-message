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

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  targets?: { externalUserIds?: string[] };

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({}, { message: 'scheduledAt must be a valid ISO 8601 date string' })
  scheduledAt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  silent?: boolean;
}
