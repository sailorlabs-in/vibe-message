import { getApiErrorCode } from '@/store/api';
import type { AppWithStats, User } from '@/types';

/** The built-in app that delivers dashboard alerts. The gateway refuses edits, rotation and deletion. */
export const INTERNAL_APP_NAME = 'Admin Panel Notifications';

export const APP_TABS = [
  'overview',
  'members',
  'subscribers',
  'push',
  'drip',
  'history',
  'scheduled',
] as const;

export type AppDetailsTab = (typeof APP_TABS)[number];

export const isAppDetailsTab = (v: string | null): v is AppDetailsTab =>
  v !== null && (APP_TABS as readonly string[]).includes(v);

export type AppRole = NonNullable<AppWithStats['currentUserRole']>;

export const ROLE_LABEL: Record<AppRole, string> = {
  owner: 'Owner',
  moderator: 'Moderator',
  viewer: 'Viewer',
  superadmin: 'Super admin',
};

export interface AppPermissions {
  role: AppWithStats['currentUserRole'];
  isInternal: boolean;
  isViewer: boolean;
  /** Owner or super admin. */
  isOwnerOrSuper: boolean;
  /** Name, description and active state. */
  canEdit: boolean;
  canChangeRetention: boolean;
  canRotate: boolean;
  canDelete: boolean;
  /** Remove all devices, clear notifications, send pushes. */
  canOperate: boolean;
  canManageMembers: boolean;
}

/** Mirrors the gateway's rules in apps.service.ts so controls match what the API allows. */
export function getAppPermissions(app: AppWithStats, user: User | null): AppPermissions {
  const role = app.currentUserRole;
  const isInternal = app.name === INTERNAL_APP_NAME;
  const isViewer = role === 'viewer';
  const isOwnerOrSuper = role === 'owner' || role === 'superadmin';
  const canEdit = !isInternal && !isViewer;
  const hasRetentionGrant = user?.role === 'SUPER_ADMIN' || !!user?.can_manage_retention;
  return {
    role,
    isInternal,
    isViewer,
    isOwnerOrSuper,
    canEdit,
    canChangeRetention: canEdit && hasRetentionGrant,
    canRotate: isOwnerOrSuper && !isInternal,
    canDelete: isOwnerOrSuper && !isInternal,
    canOperate: !isViewer,
    canManageMembers: isOwnerOrSuper,
  };
}

/** The app no longer exists (deleted, or a bad id in the URL). */
export function isAppGoneError(error: unknown): boolean {
  const code = getApiErrorCode(error);
  return code === 'app.not-found' || code === 'common.not-found';
}

/** The caller's access to the app changed (role lowered, removed, or the app is protected). */
export function isAppAccessError(error: unknown): boolean {
  const code = getApiErrorCode(error);
  return (
    code === 'app.permission-denied' ||
    code === 'app.viewer-forbidden' ||
    code === 'app.internal-protected'
  );
}

export function formatDateTime(value?: string | null): string {
  if (!value) {
    return 'Unknown';
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) {
    return 'Unknown';
  }
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(value?: string | null): string {
  if (!value) {
    return 'Unknown';
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? 'Unknown'
    : d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}
