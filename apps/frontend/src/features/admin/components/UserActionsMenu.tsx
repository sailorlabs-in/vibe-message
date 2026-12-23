import React from 'react';
import {
  RiAlertLine,
  RiApps2Line,
  RiCheckboxCircleLine,
  RiDeleteBinLine,
  RiHistoryLine,
  RiKeyLine,
  RiMore2Line,
  RiProhibitedLine,
  RiShieldStarLine,
  RiShieldUserLine,
  RiStackLine,
  RiTimerLine,
} from '@remixicon/react';
import type { User, UserRole } from '@/store/api';
import { IconButton, Menu, type MenuItem } from '@/components/ui';

export interface UserActionHandlers {
  onViewApps: (user: User) => void;
  onApprove: (user: User) => void;
  onBan: (user: User) => void;
  onUnban: (user: User) => void;
  onSetAppLimit: (user: User) => void;
  onSetCronJobLimit: (user: User) => void;
  onSendWarning: (user: User) => void;
  onToggleRetention: (user: User) => void;
  onChangeRole: (user: User, role: UserRole) => void;
  onIssueLicense: (user: User) => void;
  onRevokeLicense: (user: User) => void;
  onDelete: (user: User) => void;
}

interface UserActionsMenuProps extends UserActionHandlers {
  user: User;
  /** The signed-in super admin cannot ban, warn, demote or delete themselves. */
  isSelf: boolean;
  isSelfHosted: boolean;
  disabled?: boolean;
}

/** Per-row action menu on the Users screen. */
export const UserActionsMenu: React.FC<UserActionsMenuProps> = ({
  user,
  isSelf,
  isSelfHosted,
  disabled,
  ...on
}) => {
  const items: MenuItem[] = [
    {
      label: 'View apps',
      icon: <RiApps2Line size={16} />,
      onSelect: () => on.onViewApps(user),
    },
    {
      label: 'Approve',
      icon: <RiCheckboxCircleLine size={16} />,
      onSelect: () => on.onApprove(user),
      hidden: user.status !== 'PENDING',
      separated: true,
    },
    {
      label: 'Unban',
      icon: <RiCheckboxCircleLine size={16} />,
      onSelect: () => on.onUnban(user),
      hidden: user.status !== 'BANNED',
      disabled: isSelf,
      separated: true,
    },
    {
      label: 'Ban',
      icon: <RiProhibitedLine size={16} />,
      tone: 'danger',
      onSelect: () => on.onBan(user),
      hidden: user.status === 'BANNED',
      disabled: isSelf,
      separated: user.status !== 'PENDING',
    },
    {
      label: 'Set app limit',
      icon: <RiStackLine size={16} />,
      onSelect: () => on.onSetAppLimit(user),
      separated: true,
    },
    {
      label: 'Set cron job limit',
      icon: <RiTimerLine size={16} />,
      onSelect: () => on.onSetCronJobLimit(user),
    },
    {
      label: 'Send warning',
      icon: <RiAlertLine size={16} />,
      onSelect: () => on.onSendWarning(user),
      disabled: isSelf,
    },
    {
      label: user.can_manage_retention ? 'Revoke retention control' : 'Allow retention control',
      icon: <RiHistoryLine size={16} />,
      onSelect: () => on.onToggleRetention(user),
      hidden: user.role !== 'ADMIN',
      separated: true,
    },
    {
      label: user.role === 'SUPER_ADMIN' ? 'Remove super admin' : 'Make super admin',
      icon:
        user.role === 'SUPER_ADMIN' ? (
          <RiShieldUserLine size={16} />
        ) : (
          <RiShieldStarLine size={16} />
        ),
      onSelect: () => on.onChangeRole(user, user.role === 'SUPER_ADMIN' ? 'ADMIN' : 'SUPER_ADMIN'),
      disabled: isSelf,
      separated: user.role !== 'ADMIN',
    },
    {
      label: user.enterprise_key_requested ? 'Approve license' : 'Issue license',
      icon: <RiKeyLine size={16} />,
      onSelect: () => on.onIssueLicense(user),
      hidden: isSelfHosted || !!user.enterprise_key,
      separated: true,
    },
    {
      label: 'Revoke license',
      icon: <RiKeyLine size={16} />,
      tone: 'danger',
      onSelect: () => on.onRevokeLicense(user),
      hidden: isSelfHosted || !user.enterprise_key,
      separated: true,
    },
    {
      label: 'Delete user',
      icon: <RiDeleteBinLine size={16} />,
      tone: 'danger',
      onSelect: () => on.onDelete(user),
      disabled: isSelf,
      separated: true,
    },
  ];

  return (
    <Menu
      width={232}
      items={items}
      trigger={(p) => (
        <IconButton {...p} label={`Actions for ${user.name}`} size="sm" disabled={disabled}>
          <RiMore2Line size={18} />
        </IconButton>
      )}
    />
  );
};
