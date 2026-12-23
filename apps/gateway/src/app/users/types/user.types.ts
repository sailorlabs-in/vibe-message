import type { UserRole, UserStatus } from '@vibe-message/shared-constants';

/** A user as returned by the API: every column except `password_hash`. */
export interface UserResponse {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  app_limit: number | null;
  cron_job_limit: number | null;
  can_manage_retention: boolean;
  enterprise_key: string | null;
  enterprise_key_requested: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface UpdateUserStatusRequest {
  status: UserStatus;
}

export interface UpdateUserRoleRequest {
  role: UserRole;
}

export interface UpdateAppLimitRequest {
  appLimit: number | null;
}

export interface CreateWarningRequest {
  message: string;
}

export interface LicenseVerification {
  valid: boolean;
  ownerName?: string;
  ownerEmail?: string;
}
