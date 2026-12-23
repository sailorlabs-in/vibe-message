import React, { useEffect, useRef, useState } from 'react';
import { RiLockLine, RiLockUnlockLine, RiRefreshLine } from '@remixicon/react';
import {
  Badge,
  Button,
  Callout,
  CodeBlock,
  DescriptionList,
  DispatchLoader,
  Modal,
  NotificationCard,
  Segmented,
} from '@/components/ui';
import { gsap, useGSAP, DUR, EASE, motion } from '@/lib/gsap';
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
  const { data, loading, failed, retry } = useHistoryPayload(
    appId,
    notificationId,
    rawPayloadJson,
    open
  );
  const body = useRef<HTMLDivElement>(null);
  const ready = !!data && !loading;

  // Decrypted: the card drops in and the details follow.
  useGSAP(
    () => {
      if (!ready || !body.current || motion.reduced()) {
        return;
      }
      const q = gsap.utils.selector(body);
      gsap
        .timeline({ defaults: { ease: EASE.out } })
        .fromTo(
          q('[data-reveal="card"]'),
          { autoAlpha: 0, y: -12, scale: 0.97 },
          { autoAlpha: 1, y: 0, scale: 1, duration: 0.42, ease: EASE.spring }
        )
        .fromTo(
          q('[data-reveal="rest"]'),
          { autoAlpha: 0, y: 10 },
          { autoAlpha: 1, y: 0, duration: DUR.enter, stagger: 0.07 },
          '<0.12'
        );
    },
    { scope: body, dependencies: [ready, notificationId] }
  );

  // Decrypted ↔ stored: the code block slides across.
  const prevView = useRef(view);
  useGSAP(
    () => {
      if (prevView.current === view) {
        return;
      }
      const from = view === 'stored' ? 14 : -14;
      prevView.current = view;
      if (!body.current || motion.reduced()) {
        return;
      }
      gsap.fromTo(
        gsap.utils.selector(body)('[data-code]'),
        { autoAlpha: 0, x: from },
        { autoAlpha: 1, x: 0, duration: DUR.enter, ease: EASE.out }
      );
    },
    { scope: body, dependencies: [view] }
  );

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
        <Callout
          tone="bad"
          title="The payload could not be loaded"
          action={
            <Button
              variant="secondary"
              size="sm"
              icon={<RiRefreshLine size={16} />}
              onClick={retry}
            >
              Retry
            </Button>
          }
        >
          The gateway did not return it and the dashboard could not decrypt it locally.
        </Callout>
      ) : loading || !data ? (
        <div className="flex min-h-[18rem] items-center justify-center" aria-busy="true">
          <DispatchLoader size="sm" label="Decrypting payload" />
        </div>
      ) : (
        <div ref={body} className="space-y-5">
          <div data-reveal="card" className="rounded-panel bg-canvas p-4">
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

          <div data-reveal="rest">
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
          </div>

          <div data-reveal="rest" className="space-y-3">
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
            {/* Clip box for the sideways slide. */}
            <div className="overflow-hidden rounded-panel">
              <div data-code>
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
          </div>
        </div>
      )}
    </Modal>
  );
};
