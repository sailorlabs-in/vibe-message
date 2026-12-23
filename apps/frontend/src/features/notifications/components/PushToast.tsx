import React from 'react';
import toast from 'react-hot-toast';
import { RiCloseLine } from '@remixicon/react';
import { NotificationCard } from '@/components/ui/NotificationCard';
import { cn } from '@/utils/cn';

interface PushToastProps {
  toastId: string;
  visible: boolean;
  title: string;
  body?: string;
  icon?: string | null;
}

/**
 * A foreground push shown as a toast.
 *
 * Memoised on purpose: react-hot-toast watches every toast's DOM with a MutationObserver
 * and re-renders all toasts when it changes, and the Iconify icon rewrites its SVG on every
 * render. Without the memo the two feed each other forever and freeze the page once a toast
 * is closed. Keep the props primitive so re-renders from the Toaster stop here.
 */
export const PushToast = React.memo(function PushToast({
  toastId,
  visible,
  title,
  body,
  icon,
}: PushToastProps) {
  return (
    <div
      className={cn(
        'w-[22rem] max-w-[calc(100vw-2rem)] transition-opacity duration-200',
        visible ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
      )}
    >
      <NotificationCard
        title={title}
        body={body}
        icon={icon}
        appName="Vibe Message"
        time="now"
        unread
        trailing={
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => toast.dismiss(toastId)}
            className="inline-flex h-8 w-8 items-center justify-center rounded-control text-ink-muted hover:bg-raised hover:text-ink"
          >
            <RiCloseLine size={18} />
          </button>
        }
      />
    </div>
  );
});
