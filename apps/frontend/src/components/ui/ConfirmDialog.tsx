import React from 'react';
import { Button } from './Button';
import { Modal } from './Modal';

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  loading?: boolean;
  title: string;
  description: React.ReactNode;
  /** Name the action exactly, e.g. "Delete app", "Rotate secret". Never "Confirm" or "OK". */
  confirmLabel: string;
  variant?: 'danger' | 'primary';
  /** Optional extra content (e.g. a "type the name to confirm" input). */
  children?: React.ReactNode;
  confirmDisabled?: boolean;
}

/** Asks before an irreversible or disruptive action. */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  loading,
  title,
  description,
  confirmLabel,
  variant = 'danger',
  children,
  confirmDisabled,
}) => (
  <Modal
    open={open}
    onClose={onClose}
    dismissible={!loading}
    size="sm"
    title={title}
    footer={
      <>
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button variant={variant} onClick={onConfirm} loading={loading} disabled={confirmDisabled}>
          {confirmLabel}
        </Button>
      </>
    }
  >
    <div className="space-y-4 text-sm text-ink-soft">
      <div>{description}</div>
      {children}
    </div>
  </Modal>
);
