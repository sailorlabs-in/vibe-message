import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { RiDeleteBinLine } from '@remixicon/react';
import { useAuth } from '@/context/AuthContext';
import {
  getApiErrorCode,
  getApiErrorMessage,
  isCancelledError,
  useDeleteAccountMutation,
} from '@/store/api';
import {
  Button,
  ConfirmDialog,
  Field,
  Input,
  Panel,
  PanelBody,
  PanelHeader,
} from '@/components/ui';
import { PROFILE_ERROR_CODES } from '@/features/profile/utils/errorCodes';
import { SectionFooter } from './SectionFooter';

/** Self-service account deletion (not offered to super admins). */
export const DangerSection: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [deleteAccount, { isLoading: deleting }] = useDeleteAccountMutation();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');

  const expected = user?.email ?? '';
  const confirmed = !!expected && typed.trim().toLowerCase() === expected.toLowerCase();

  const close = () => {
    if (deleting) {
      return;
    }
    setOpen(false);
    setTyped('');
  };

  const onDelete = async () => {
    try {
      // On success the mutation ends the session (cookies cleared, API cache reset).
      await deleteAccount().unwrap();
      toast.success('Account deleted');
      navigate('/', { replace: true });
    } catch (err) {
      if (isCancelledError(err)) {
        return;
      }
      if (getApiErrorCode(err) === PROFILE_ERROR_CODES.SUPER_ADMIN_SELF_DELETE) {
        setOpen(false);
        setTyped('');
      }
      toast.error(getApiErrorMessage(err, 'Could not delete your account. Try again.'));
    }
  };

  return (
    <Panel className="border-bad/30">
      <PanelHeader
        title="Delete account"
        description="Removes your account, your apps, their devices, notification history and API keys."
      />
      <PanelBody>
        <p className="max-w-prose text-sm text-ink-soft">
          This cannot be undone. Integrations that use your apps&apos; keys stop working at once,
          and devices registered to your apps stop receiving notifications.
        </p>
      </PanelBody>
      <SectionFooter>
        <Button variant="danger" icon={<RiDeleteBinLine size={16} />} onClick={() => setOpen(true)}>
          Delete account
        </Button>
      </SectionFooter>

      <ConfirmDialog
        open={open}
        onClose={close}
        onConfirm={onDelete}
        loading={deleting}
        title="Delete your account?"
        description="Every app you own is deleted with it. Apps shared with you stay with their owners."
        confirmLabel="Delete account"
        confirmDisabled={!confirmed}
      >
        <Field label={<>Type {expected ? <strong>{expected}</strong> : 'your email'} to confirm</>}>
          {(p) => (
            <Input
              {...p}
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
          )}
        </Field>
      </ConfirmDialog>
    </Panel>
  );
};
