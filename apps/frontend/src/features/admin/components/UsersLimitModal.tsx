import React, { useEffect, useState } from 'react';
import type { User } from '@/store/api';
import { Button, Field, Input, Modal } from '@/components/ui';

export type LimitKind = 'app' | 'cron';

const COPY: Record<LimitKind, { title: string; label: string; noun: string; placeholder: string }> =
  {
    app: { title: 'Set app limit', label: 'Apps', noun: 'apps', placeholder: '5' },
    cron: { title: 'Set cron job limit', label: 'Cron jobs', noun: 'cron jobs', placeholder: '10' },
  };

interface UsersLimitModalProps {
  user: User | null;
  kind: LimitKind;
  open: boolean;
  saving: boolean;
  onClose: () => void;
  /** `null` means unlimited. */
  onSave: (limit: number | null) => void;
}

/** Edits a user's app or cron job limit. An empty value means unlimited. */
export const UsersLimitModal: React.FC<UsersLimitModalProps> = ({
  user,
  kind,
  open,
  saving,
  onClose,
  onSave,
}) => {
  const [value, setValue] = useState('');
  const current = kind === 'app' ? user?.app_limit : user?.cron_job_limit;
  const copy = COPY[kind];

  useEffect(() => {
    if (open) {
      setValue(current === null || current === undefined ? '' : String(current));
    }
  }, [open, current]);

  const trimmed = value.trim();
  const error =
    trimmed !== '' && !/^\d+$/.test(trimmed) ? 'Enter a whole number, 0 or more.' : undefined;
  const next = trimmed === '' ? null : parseInt(trimmed, 10);
  const unchanged = next === (current ?? null);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!error && !unchanged) {
      onSave(next);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!saving}
      size="sm"
      title={copy.title}
      description={user ? `For ${user.name} (${user.email})` : undefined}
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        <Field
          label={`Maximum ${copy.noun}`}
          error={error}
          hint={error ? undefined : 'Leave empty for unlimited.'}
        >
          {(p) => (
            <Input
              {...p}
              type="number"
              inputMode="numeric"
              min={0}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={`Unlimited, or e.g. ${copy.placeholder}`}
              className="tabular"
            />
          )}
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving} disabled={!!error || unchanged}>
            Save limit
          </Button>
        </div>
      </form>
    </Modal>
  );
};
