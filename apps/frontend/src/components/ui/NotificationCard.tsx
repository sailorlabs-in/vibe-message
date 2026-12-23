import React, { useEffect, useState } from 'react';
import { renderSolarOrCustom } from '@/utils/solarIcons';
import { cn } from '@/utils/cn';

export interface NotificationCardProps {
  title: string;
  body?: string;
  /** Solar icon id ("solar:bell-bing-bold"), emoji, or an image URL. */
  icon?: string | null;
  image?: string | null;
  appName?: string;
  /** e.g. "now", "2m ago", "09:00". */
  time?: string;
  /** Shows the amber unread dot. */
  unread?: boolean;
  /** desktop = macOS/Windows style banner, mobile = lock-screen style. */
  variant?: 'desktop' | 'mobile';
  className?: string;
  /** Trailing element, e.g. a delivery tick. */
  trailing?: React.ReactNode;
}

export const isIconUrl = (v?: string | null) => !!v && /^(https?:)?\/\/|^\/(?!\/)/i.test(v.trim());

/** Renders a Solar icon, emoji, or image URL (falling back to the bell icon if an image fails). */
export const NotificationIcon: React.FC<{
  icon?: string | null;
  fallbackClassName?: string;
}> = ({ icon, fallbackClassName = 'h-5 w-5 text-lg leading-none' }) => {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [icon]);

  const trimmed = icon?.trim() ?? '';
  if (isIconUrl(trimmed) && !failed) {
    return (
      <img
        src={trimmed}
        alt=""
        className="h-full w-full object-cover"
        onError={() => setFailed(true)}
      />
    );
  }
  const safeIcon = isIconUrl(trimmed) ? null : icon;
  return <>{renderSolarOrCustom(safeIcon, 'solar:bell-bing-bold', fallbackClassName)}</>;
};

/**
 * The product's hero object: a push notification as the end user sees it. Use it
 * wherever a payload is previewed (composer, history, payload preview, landing, docs)
 * so every preview looks the same.
 */
export const NotificationCard: React.FC<NotificationCardProps> = ({
  title,
  body,
  icon,
  image,
  appName = 'Vibe Message',
  time = 'now',
  unread,
  variant = 'desktop',
  className,
  trailing,
}) => (
  <div
    className={cn(
      'relative w-full overflow-hidden border text-left shadow-notif',
      variant === 'mobile'
        ? 'rounded-[18px] border-white/10 bg-[rgb(28_36_56/0.82)] text-white backdrop-blur-md'
        : 'rounded-[12px] border-line bg-surface text-ink',
      className
    )}
  >
    <div className="flex gap-3 p-3">
      <div
        data-icon
        className={cn(
          'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[9px]',
          variant === 'mobile' ? 'bg-white/10 text-[#ffb020]' : 'bg-primary-soft text-primary'
        )}
      >
        <NotificationIcon icon={icon} fallbackClassName="h-5 w-5 text-lg leading-none" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'truncate text-2xs font-semibold',
              variant === 'mobile' ? 'text-white/60' : 'text-ink-muted'
            )}
          >
            {appName}
          </span>
          <span
            className={cn(
              'ml-auto shrink-0 text-2xs',
              variant === 'mobile' ? 'text-white/50' : 'text-ink-muted'
            )}
          >
            {time}
          </span>
          {unread && (
            <span className="h-2 w-2 shrink-0 rounded-full bg-signal" aria-label="Unread" />
          )}
        </div>
        <p className="mt-0.5 truncate text-sm font-bold">{title || 'Notification title'}</p>
        {body && (
          <p
            className={cn(
              'line-clamp-2 text-xs leading-snug',
              variant === 'mobile' ? 'text-white/75' : 'text-ink-soft'
            )}
          >
            {body}
          </p>
        )}
      </div>
      {trailing && <div className="shrink-0 self-center">{trailing}</div>}
    </div>
    {image && (
      <img
        src={image}
        alt=""
        className="block max-h-40 w-full object-cover"
        onError={(e) => (e.currentTarget.style.display = 'none')}
      />
    )}
  </div>
);
