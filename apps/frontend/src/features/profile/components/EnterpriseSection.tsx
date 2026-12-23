import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { RiKeyLine, RiRefreshLine } from '@remixicon/react';
import { useAuth } from '@/context/AuthContext';
import {
  getApiErrorCode,
  getApiErrorMessage,
  isCancelledError,
  useGetMeQuery,
  useRequestEnterpriseKeyMutation,
  useShuffleEnterpriseKeyMutation,
} from '@/store/api';
import {
  Badge,
  Button,
  Callout,
  CodeBlock,
  ConfirmDialog,
  Panel,
  PanelBody,
  PanelHeader,
} from '@/components/ui';
import { PROFILE_ERROR_CODES } from '@/features/profile/utils/errorCodes';
import { LicenseKeyField } from './LicenseKeyField';
import { SectionFooter } from './SectionFooter';

const envSnippet = (key: string) => `IS_SELF_HOSTED=true
ENTERPRISE_KEY=${key}
DATABASE_URL=postgresql://user:pass@host:port/db
REDIS_HOST=redis-host
REDIS_PORT=6379`;

/** Cloud only: request, show and rotate the self-hosted license key. */
export const EnterpriseSection: React.FC = () => {
  const { user } = useAuth();
  // Refresh the user when the section opens, so a key issued since sign-in shows up.
  const { refetch: refetchMe } = useGetMeQuery();
  const [requestKey, { isLoading: requesting }] = useRequestEnterpriseKeyMutation();
  const [shuffleKey, { isLoading: rotating }] = useShuffleEnterpriseKeyMutation();
  const [rotateOpen, setRotateOpen] = useState(false);
  const [shown, setShown] = useState(false);

  const key = user?.enterprise_key;
  const requested = !!user?.enterprise_key_requested;

  const onRequest = async () => {
    try {
      await requestKey().unwrap();
      toast.success('Enterprise key requested');
    } catch (err) {
      if (!isCancelledError(err)) {
        toast.error(getApiErrorMessage(err, 'Could not request an enterprise key. Try again.'));
      }
    }
  };

  const onRotate = async () => {
    try {
      await shuffleKey().unwrap();
      setRotateOpen(false);
      // Decode the new key in place so it can be copied straight away.
      setShown(true);
      toast.success('License key rotated. Restart your self-hosted gateway with the new key.');
    } catch (err) {
      if (isCancelledError(err)) {
        return;
      }
      if (getApiErrorCode(err) === PROFILE_ERROR_CODES.LICENSE_KEY_NOT_ASSIGNED) {
        // The key was revoked meanwhile: pick up the current state.
        setRotateOpen(false);
        void refetchMe();
      }
      toast.error(getApiErrorMessage(err, 'Could not rotate the license key. Try again.'));
    }
  };

  return (
    <Panel>
      <PanelHeader
        title="Enterprise license"
        description="Run Vibe Message on your own servers. The self-hosted gateway checks this key every time it starts."
        actions={
          key ? (
            <Badge tone="ok" dot>
              Active
            </Badge>
          ) : requested ? (
            <Badge tone="signal" dot live>
              Requested
            </Badge>
          ) : undefined
        }
      />

      {!key && !requested && (
        <>
          <PanelBody>
            <p className="max-w-prose text-sm text-ink-soft">
              Request a key and a platform admin will review it. Once it is issued, it appears here
              with the environment variables you need for Docker or Kubernetes.
            </p>
          </PanelBody>
          <SectionFooter>
            <Button icon={<RiKeyLine size={16} />} onClick={onRequest} loading={requesting}>
              Request enterprise key
            </Button>
          </SectionFooter>
        </>
      )}

      {!key && requested && (
        <PanelBody>
          <Callout tone="signal" title="Your request is under review">
            A platform admin will issue your key. It shows up here as soon as it is approved.
          </Callout>
        </PanelBody>
      )}

      {key && (
        <>
          <PanelBody className="space-y-5">
            <LicenseKeyField
              value={key}
              shown={shown}
              onShownChange={setShown}
              hint="Keep it private. Anyone with this key can start a licensed install."
            />
            <CodeBlock
              title=".env"
              samples={{ label: '.env', code: envSnippet(key), language: 'env' }}
            />
          </PanelBody>
          <SectionFooter note="Rotating stops the current key at once. Restart self-hosted gateways with the new one.">
            <Button
              variant="secondary"
              icon={<RiRefreshLine size={16} />}
              onClick={() => setRotateOpen(true)}
            >
              Rotate key
            </Button>
          </SectionFooter>
        </>
      )}

      <ConfirmDialog
        open={rotateOpen}
        onClose={() => !rotating && setRotateOpen(false)}
        onConfirm={onRotate}
        loading={rotating}
        title="Rotate license key?"
        description="The current key stops working right away. Self-hosted gateways using it will refuse to start until you update ENTERPRISE_KEY and restart them."
        confirmLabel="Rotate key"
        variant="primary"
      />
    </Panel>
  );
};
