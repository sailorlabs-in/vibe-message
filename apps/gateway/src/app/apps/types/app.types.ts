import type { App } from '@vibe-message/database';

/** The caller's effective role on an app. */
export type AppAccessRole = 'owner' | 'moderator' | 'viewer' | 'superadmin';

export interface AppWithStats extends App {
  device_count: number;
  notification_count: number;
  currentUserRole?: AppAccessRole;
}

export type ShareRole = 'moderator' | 'viewer';

export interface CreateAppRequest {
  name: string;
  description?: string;
}

export interface UpdateAppRequest {
  name?: string;
  description?: string;
  is_active?: boolean;
  retention_days?: number | null;
}

export interface AppMemberResponse {
  id: number;
  name: string;
  email: string;
  role: 'owner' | ShareRole;
  joined_at: Date;
}
