import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { RiSmartphoneLine } from '@remixicon/react';
import {
  getApiErrorMessage,
  isCancelledError,
  useUnregisterAllSystemDevicesMutation,
} from '@/store/api';
import {
  Button,
  ConfirmDialog,
  Field,
  Input,
  Kbd,
  Panel,
  PanelBody,
  PanelHeader,
} from '@/components/ui';
import { cn } from '@/utils/cn';

const PHRASE = 'unregister all devices';

/**
 * Super admin only: deletes every registered device of every app on the installation.
 * Guarded by a typed confirmation phrase.
 */
export const DeviceWipePanel: React.FC<{ className?: string }> = ({ className }) => {
  const [unregisterAll, { isLoading: running }] = useUnregisterAllSystemDevicesMutation();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');

  const close = () => {
    if (running) {
      return;
    }
    setOpen(false);
    setTyped('');
  };

  const onConfirm = async () => {
    try {
      // Invalidates every cached subscriber list and app (device counts) on success.
      await unregisterAll().unwrap();
      setOpen(false);
      setTyped('');
      toast.success('All devices unregistered');
    } catch (err) {
      if (!isCancelledError(err)) {
        toast.error(getApiErrorMessage(err, 'Could not unregister the devices. Try again.'));
      }
    }
  };

  return (
    <Panel className={cn('border-bad/30', className)}>
      <PanelHeader
        title="Unregister all devices"
        description="Removes every registered device from every app on this installation."
        actions={
          <Button
            variant="danger"
            size="sm"
            icon={<RiSmartphoneLine size={16} />}
            onClick={() => setOpen(true)}
          >
            Unregister all devices
          </Button>
        }
      />
      <PanelBody className="py-4">
        <p className="max-w-prose text-sm text-ink-soft">
          Use this only to recover from a broken VAPID key or a compromised installation. Nobody
          receives notifications again until their site re-registers the browser through the SDK.
        </p>
      </PanelBody>

      <ConfirmDialog
        open={open}
        onClose={close}
        onConfirm={onConfirm}
        loading={running}
        title="Unregister every device?"
        description="Every app of every user loses all of its devices. Pushes, scheduled notifications and drip campaigns reach nobody until browsers register again. This cannot be undone."
        confirmLabel="Unregister all devices"
        confirmDisabled={typed.trim().toLowerCase() !== PHRASE}
      >
        <Field
          label={
            <>
              Type <Kbd>{PHRASE}</Kbd> to confirm
            </>
          }
        >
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
