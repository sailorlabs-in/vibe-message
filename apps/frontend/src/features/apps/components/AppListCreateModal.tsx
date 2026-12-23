import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Button, Callout, Field, Input, Modal, Textarea } from '@/components/ui';
import {
  getApiErrorCode,
  getApiErrorMessage,
  getApiFieldErrors,
  isCancelledError,
  useCreateAppMutation,
  type App,
} from '@/store/api';

/** Gateway error code when the user owns as many apps as their limit allows. */
const APP_LIMIT_REACHED = 'app.limit-reached';

interface AppListCreateModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (app: App) => void;
  /** Called when the server says the app limit is reached (e.g. the limit was lowered). */
  onLimitReached?: () => void;
  /** Set when the user's app limit is used up; the form explains it instead of failing. */
  limit: number | null;
  limitReached: boolean;
}

export const AppListCreateModal: React.FC<AppListCreateModalProps> = ({
  open,
  onClose,
  onCreated,
  onLimitReached,
  limit,
  limitReached,
}) => {
  const [createApp, { isLoading: saving }] = useCreateAppMutation();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [descriptionError, setDescriptionError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName('');
      setDescription('');
      setNameError(null);
      setDescriptionError(null);
      setError(null);
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNameError('Give the app a name.');
      return;
    }
    setNameError(null);
    setDescriptionError(null);
    setError(null);
    try {
      const app = await createApp({
        name: name.trim(),
        description: description.trim() || undefined,
      }).unwrap();
      toast.success('App created');
      onCreated(app);
      onClose();
    } catch (err) {
      if (isCancelledError(err)) {
        return;
      }
      const message = getApiErrorMessage(err, 'Could not create the app. Try again.');
      const fields = getApiFieldErrors(err);
      if (getApiErrorCode(err) === APP_LIMIT_REACHED && onLimitReached) {
        // The form switches to its "App limit reached" notice.
        onLimitReached();
      } else if (fields.name || fields.description) {
        setNameError(fields.name ?? null);
        setDescriptionError(fields.description ?? null);
      } else {
        setError(message);
      }
    }
  };

  const formId = 'app-create-form';

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!saving}
      title="Create app"
      description="You get an app ID, a public key for the browser SDK and a secret key for your server."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={saving} disabled={limitReached}>
            Create app
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit} noValidate className="space-y-5">
        {limitReached && (
          <Callout tone="signal" title="App limit reached">
            You are using {limit !== null ? `all ${limit}` : 'all your'} apps. Delete one you no
            longer need, or ask a super admin to raise your limit.
          </Callout>
        )}
        {error && <Callout tone="bad">{error}</Callout>}
        <Field label="Name" error={nameError}>
          {(p) => (
            <Input
              {...p}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Acme storefront"
              maxLength={255}
              disabled={limitReached}
            />
          )}
        </Field>
        <Field
          label="Description"
          error={descriptionError}
          aside="Optional"
          hint="Only you and people you share the app with see this."
        >
          {(p) => (
            <Textarea
              {...p}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Order updates and price alerts for the web shop"
              rows={3}
              disabled={limitReached}
            />
          )}
        </Field>
      </form>
    </Modal>
  );
};
