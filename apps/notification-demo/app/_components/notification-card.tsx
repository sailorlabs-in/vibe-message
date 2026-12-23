'use client';

import { useState, type ReactNode } from 'react';
import { SolarIcon } from '@/lib/solarIcons';
import { cn } from '@/app/_lib/cn';

export interface NotificationCardProps {
  title: string;
  body?: string;
  /** Image URL (absolute or site-relative). Falls back to the bell. */
  icon?: string;
  appName?: string;
  time?: string;
  unread?: boolean;
  /** desktop = OS banner on the page's surface, mobile = translucent lock-screen card. */
  variant?: 'desktop' | 'mobile';
  trailing?: ReactNode;
  className?: string;
}

const isImage = (v?: string) => !!v && /^(https?:)?\/|^data:image\//i.test(v.trim());

/**
 * A push notification as the end user sees it. Same look as the dashboard's
 * NotificationCard, so payload previews match across the product.
 */
export function NotificationCard({
  title,
  body,
  icon,
  appName = 'Vibe Message demo',
  time = 'now',
  unread,
  variant = 'desktop',
  trailing,
  className,
}: NotificationCardProps) {
  const [iconFailed, setIconFailed] = useState(false);
  const mobile = variant === 'mobile';
  const showImage = isImage(icon) && !iconFailed;

  return (
    <div
      className={cn(
        'relative w-full min-w-0 overflow-hidden border text-left shadow-notif',
        mobile
          ? 'rounded-[18px] border-white/10 bg-[rgb(36_46_70/0.9)] text-white backdrop-blur-md'
          : 'rounded-[12px] border-line bg-surface text-ink',
        className
      )}
    >
      <div className="flex gap-3 p-3">
        <div
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[9px]',
            mobile ? 'bg-white/10 text-[#ffb020]' : 'bg-primary-soft text-primary'
          )}
        >
          {showImage ? (
            <img
              src={icon}
              alt=""
              className="h-full w-full object-cover"
              onError={() => setIconFailed(true)}
            />
          ) : (
            <SolarIcon icon="solar:bell-bing-bold" className="h-5 w-5" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'truncate text-2xs font-semibold',
                mobile ? 'text-white/70' : 'text-ink-muted'
              )}
            >
              {appName}
            </span>
            <span
              className={cn(
                'ml-auto shrink-0 text-2xs tabular',
                mobile ? 'text-white/65' : 'text-ink-muted'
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
                'line-clamp-2 break-words text-xs leading-snug',
                mobile ? 'text-white/80' : 'text-ink-soft'
              )}
            >
              {body}
            </p>
          )}
        </div>
        {trailing && <div className="shrink-0 self-center">{trailing}</div>}
      </div>
    </div>
  );
}
