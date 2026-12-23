import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RiCloseLine } from '@remixicon/react';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
import { cn } from '@/utils/cn';
import { IconButton } from './Button';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  /** Buttons row; rendered right-aligned at the bottom. */
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Set false while a request is running so Esc / backdrop do not close it. */
  dismissible?: boolean;
  /** Extra classes for the scrollable body. */
  bodyClassName?: string;
}

const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

/**
 * Portalled dialog. Enters with a short rise + fade (GSAP), exits faster, then unmounts.
 * Esc and backdrop click close it, focus moves inside on open and returns on close.
 */
export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissible = true,
  bodyClassName,
}) => {
  const [mounted, setMounted] = useState(open);
  const root = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) {
      lastFocus.current = document.activeElement as HTMLElement;
      setMounted(true);
    }
  }, [open]);

  // Enter / exit
  useGSAP(
    () => {
      if (!mounted || !root.current) {
        return;
      }
      const overlay = root.current.querySelector('[data-overlay]');
      const card = root.current.querySelector('[data-card]');
      const reduced = motion.reduced();
      if (open) {
        gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: reduced ? 0 : DUR.enter });
        gsap.fromTo(
          card,
          { opacity: 0, y: reduced ? 0 : 14, scale: reduced ? 1 : 0.985 },
          { opacity: 1, y: 0, scale: 1, duration: reduced ? 0 : DUR.enter, ease: EASE.out }
        );
        const focusable = card?.querySelector<HTMLElement>(
          'input:not([disabled]), textarea, select, button:not([data-close]), [href], [tabindex]:not([tabindex="-1"])'
        );
        (focusable ?? (card as HTMLElement | null))?.focus({ preventScroll: true });
      } else {
        const tl = gsap.timeline({
          onComplete: () => {
            setMounted(false);
            lastFocus.current?.focus?.({ preventScroll: true });
          },
        });
        tl.to(
          card,
          { opacity: 0, y: reduced ? 0 : 8, duration: reduced ? 0 : DUR.exit, ease: EASE.in },
          0
        );
        tl.to(overlay, { opacity: 0, duration: reduced ? 0 : DUR.exit }, 0);
      }
    },
    { dependencies: [open, mounted], scope: root }
  );

  // Esc + scroll lock
  useEffect(() => {
    if (!open) {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, dismissible, onClose]);

  if (!mounted) {
    return null;
  }

  return createPortal(
    <div
      ref={root}
      className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-6"
    >
      <div
        data-overlay
        className="absolute inset-0 bg-[rgb(var(--c-shadow)/0.45)] backdrop-blur-[2px]"
        onClick={() => dismissible && onClose()}
      />
      <div
        data-card
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
        tabIndex={-1}
        className={cn(
          'relative flex max-h-[92vh] w-full flex-col rounded-t-panel border border-line bg-surface shadow-pop outline-none sm:rounded-panel',
          widths[size]
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-ink">{title}</h2>
            {description && <p className="mt-1 text-sm text-ink-soft">{description}</p>}
          </div>
          <IconButton
            data-close
            label="Close"
            size="sm"
            onClick={onClose}
            disabled={!dismissible}
            className="-mr-1.5"
          >
            <RiCloseLine size={18} />
          </IconButton>
        </div>
        {children !== undefined && (
          <div className={cn('scrollbar-thin flex-1 overflow-y-auto px-5 py-5', bodyClassName)}>
            {children}
          </div>
        )}
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-canvas/60 px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
