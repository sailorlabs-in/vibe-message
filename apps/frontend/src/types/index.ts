export type UserRole = 'SUPER_ADMIN' | 'ADMIN';
export type UserStatus = 'PENDING' | 'APPROVED' | 'BANNED';

export interface User {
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
  created_at: string;
  updated_at: string;
}

/** `data` of POST /auth/login and /auth/signup. The session itself arrives as httpOnly cookies. */
export interface AuthResponse {
  user: User;
}

export interface App {
  id: number;
  user_id: number;
  name: string;
  description: string | null;
  public_app_id: string;
  public_key: string;
  secret_key: string;
  is_active: boolean;
  retention_days: number | null;
  /** Quiet hours start, 'HH:MM' in each subscriber's local time. Both null = off. */
  quiet_hours_start?: string | null;
  /** Quiet hours end, 'HH:MM' (may be earlier than the start: the window wraps midnight). */
  quiet_hours_end?: string | null;
  /** Most visible pushes one device gets per local day; null = no cap. */
  frequency_cap_per_day?: number | null;
  created_at: string;
  updated_at: string;
}

export interface AppWithStats extends App {
  device_count: number;
  notification_count: number;
  currentUserRole?: 'owner' | 'moderator' | 'viewer' | 'superadmin';
}

export interface AppMember {
  id: number;
  name: string;
  email: string;
  role: 'owner' | 'moderator' | 'viewer';
  joined_at: string;
}

export interface Warning {
  id: number;
  user_id: number;
  message: string;
  created_by: number;
  created_at: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
}
