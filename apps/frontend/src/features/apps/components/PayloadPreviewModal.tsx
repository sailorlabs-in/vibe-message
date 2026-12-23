import React, { useEffect, useState } from 'react';
import { RiLockLine, RiLockUnlockLine } from '@remixicon/react';
import {
  Badge,
  Button,
  CodeBlock,
  DescriptionList,
  Modal,
  NotificationCard,
  Segmented,
  Skeleton,
} from '@/components/ui';
import { isPayloadEncrypted } from '@/utils/crypto';
import { payloadClickUrl, useHistoryPayload } from './HistoryPayload';

interface PayloadPreviewModalProps {
  open: boolean;
  onClose: () => void;
  appId: string;
  notificationId: number | null;
  /** The row's stored payload_json, used to decrypt locally if the gateway call fails. */
  rawPayloadJson?: string;
  appName?: string;
}

type View = 'decrypted' | 'stored';

/** One notification's payload: how it looks on a device, its decrypted JSON and what is stored. */
export const PayloadPreviewModal: React.FC<PayloadPreviewModalProps> = ({
  open,
  onClose,
  appId,
  notificationId,
  rawPayloadJson = '',
  appName = 'App',
}) => {
  const [view, setView] = useState<View>('decrypted');
  const { data, loading, failed } = useHistoryPayload(appId, notificationId, rawPayloadJson, open);

  useEffect(() => {
    if (open) {
      setView('decrypted');
    }
  }, [open, notificationId]);

  const payload = data?.payload ?? {};
  const stored = data?.encrypted_payload || rawPayloadJson || '';
  const isEncrypted = data ? data.is_encrypted : isPayloadEncrypted(stored);
  const json = JSON.stringify(payload, null, 2);
  const clickUrl = payloadClickUrl(payload);

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Payload preview"
      description={
        notificationId ? `Notification #${notificationId}, decrypted for you only.` : undefined
      }
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {failed ? (
        <p className="text-sm text-ink-soft">
          The payload could not be loaded. Close this and try again in a moment.
        </p>
      ) : loading || !data ? (
        <div className="space-y-4" aria-busy="true" aria-label="Decrypting payload">
          <Skeleton className="h-[4.5rem] w-full rounded-[12px]" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-40 w-full rounded-panel" />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="rounded-panel bg-canvas p-4">
            {payload.silent ? (
              <p className="text-sm text-ink-soft">
                <span className="font-bold text-ink">Data-only push.</span> Nothing was shown on
                screen; the service worker received the data below.
              </p>
            ) : (
              <NotificationCard
                title={payload.title || 'Untitled notification'}
                body={payload.body}
                icon={payload.icon}
                image={payload.image}
                appName={appName}
                time="sent"
              />
            )}
          </div>

          <DescriptionList
            items={[
              {
                label: 'Stored as',
                value: isEncrypted ? (
                  <Badge tone="ok" dot>
                    <RiLockLine size={12} /> Encrypted at rest (AES)
                  </Badge>
                ) : (
                  <Badge tone="signal" dot>
                    <RiLockUnlockLine size={12} /> Legacy plain text
                  </Badge>
                ),
              },
              {
                label: 'Click action',
                value: clickUrl ? (
                  <span className="break-all font-mono text-xs">{clickUrl}</span>
                ) : (
                  <span className="text-ink-muted">None</span>
                ),
              },
            ]}
          />

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-ink-soft">
                {view === 'decrypted'
                  ? 'The payload as your devices receive it.'
                  : 'The value in notifications.payload_json. Only the gateway key can read it.'}
              </p>
              <Segmented
                label="Payload view"
                size="sm"
                value={view}
                onChange={setView}
                options={[
                  { value: 'decrypted', label: 'Decrypted JSON' },
                  { value: 'stored', label: 'Stored value' },
                ]}
              />
            </div>
            {view === 'decrypted' ? (
              <CodeBlock
                samples={{ label: 'payload.json', code: json, language: 'json' }}
                maxHeight={280}
              />
            ) : (
              <CodeBlock
                samples={{
                  label: isEncrypted ? 'ciphertext' : 'payload_json',
                  code: stored || 'No payload recorded',
                }}
                maxHeight={280}
                className="[&_pre]:whitespace-pre-wrap [&_pre]:break-all"
              />
            )}
          </div>
        </div>
      )}
    </Modal>
  );
};
