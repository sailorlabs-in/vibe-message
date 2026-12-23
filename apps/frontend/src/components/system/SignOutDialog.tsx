import React, { useState } from 'react';
import { ConfirmDialog } from '@/components/ui';

interface SignOutDialogProps {
  open: boolean;
  onClose: () => void;
  /** Ends the session (POST /auth/logout) and navigates away. */
  onConfirm: () => Promise<void>;
}

/** Asks before signing out, so a stray click on the sign-out button does not end the session. */
export const SignOutDialog: React.FC<SignOutDialogProps> = ({ open, onClose, onConfirm }) => {
  const [signingOut, setSigningOut] = useState(false);

  const confirm = async () => {
    setSigningOut(true);
    try {
      await onConfirm();
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onClose={() => !signingOut && onClose()}
      onConfirm={confirm}
      loading={signingOut}
      variant="primary"
      title="Sign out?"
      description="You will need your email and password to sign in again on this browser."
      confirmLabel="Sign out"
    />
  );
};
