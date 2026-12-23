import React, { useEffect, useState } from 'react';
import type { User } from '@/store/api';
import { Button, Field, Modal, Textarea } from '@/components/ui';

interface UsersWarningModalProps {
  user: User | null;
  open: boolean;
  sending: boolean;
  onClose: () => void;
  onSend: (message: string) => void;
}

/** Sends a warning that is stored, emailed and pushed to the user. */
export const UsersWarningModal: React.FC<UsersWarningModalProps> = ({
  user,
  open,
  sending,
  onClose,
  onSend,
}) => {
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (open) {
      setMessage('');
    }
  }, [open]);

  const trimmed = message.trim();

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmed) {
      onSend(trimmed);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!sending}
      title="Send warning"
      description={
        user
          ? `${user.name} gets it by email and as a push notification in the dashboard.`
          : undefined
      }
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field label="Message">
          {(p) => (
            <Textarea
              {...p}
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Say what needs to change and by when."
            />
          )}
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Cancel
          </Button>
          <Button type="submit" loading={sending} disabled={!trimmed}>
            Send warning
          </Button>
        </div>
      </form>
    </Modal>
  );
};
