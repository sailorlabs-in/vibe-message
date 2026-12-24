'use client';

import toast, { Toaster } from 'react-hot-toast';
import { usePushDemo } from '@/app/_lib/use-push-demo';
import type { ReceivedMessage } from '@/app/_lib/types';
import { ActivityLog } from './activity-log';
import { ConnectStep } from './connect-step';
import { DevicePanel } from './device-panel';
import { NotificationCard } from './notification-card';
import { PermissionStep } from './permission-step';
import { PreferencesStep } from './preferences-step';
import { RegisterStep } from './register-step';
import { SendStep } from './send-step';

/** In-app toast for a push that arrives while the page is visible (the SDK's onMessage). */
function showForegroundToast(message: ReceivedMessage) {
  toast.custom(
    (t) => (
      <button
        type="button"
        onClick={() => toast.dismiss(t.id)}
        aria-label={`Dismiss notification: ${message.title}`}
        className={`block w-[22rem] max-w-[calc(100vw-2rem)] rounded-[12px] text-left transition-[opacity,transform] duration-300 ease-out ${
          t.visible ? 'translate-y-0 opacity-100' : '-translate-y-2 opacity-0'
        }`}
      >
        <NotificationCard title={message.title} body={message.body} icon={message.icon} unread />
      </button>
    ),
    { duration: 5000, position: 'top-right' }
  );
}

const TOAST_STYLE = {
  background: 'rgb(var(--c-surface))',
  color: 'rgb(var(--c-ink))',
  border: '1px solid rgb(var(--c-line))',
  borderRadius: '10px',
  fontSize: '0.875rem',
  boxShadow:
    '0 12px 32px -12px rgb(var(--c-shadow) / 0.28), 0 2px 6px -2px rgb(var(--c-shadow) / 0.12)',
};

/** The interactive part of the page: the five steps and the live device panel. */
export function PushDemo() {
  const demo = usePushDemo({ onForegroundMessage: showForegroundToast });

  return (
    <>
      <Toaster position="top-right" toastOptions={{ style: TOAST_STYLE }} />
      <div className="grid gap-12 pb-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,23rem)]">
        <ol className="min-w-0" aria-label="Steps">
          <ConnectStep
            config={demo.config}
            dirty={demo.configDirty}
            onFieldChange={demo.setField}
            onSave={demo.save}
            onNewUserId={demo.newUserId}
          />
          <PermissionStep
            permission={demo.permission}
            support={demo.support}
            requesting={demo.requestingPermission}
            error={demo.errors.permission}
            onRequest={demo.requestPermission}
            installState={demo.installState}
            softAsking={demo.softAsking}
            canSoftAsk={Boolean(demo.config.appId && demo.config.publicKey)}
            onSoftAsk={demo.softAsk}
            onShowInstallGuide={demo.showInstallGuide}
          />
          <RegisterStep
            config={demo.config}
            isRegistered={demo.isRegistered}
            device={demo.device}
            earlierEndpoint={demo.earlierEndpoint}
            registering={demo.registering}
            clearing={demo.clearing}
            unregistering={demo.unregistering}
            error={demo.errors.register}
            onRegister={demo.registerDevice}
            onClear={demo.clearRegistration}
            onUnregister={demo.unregisterDevice}
          />
          <SendStep
            config={demo.config}
            isRegistered={demo.isRegistered}
            sending={demo.sending}
            lastSend={demo.lastSend}
            error={demo.errors.send}
            onSend={demo.send}
          />
          <PreferencesStep
            isRegistered={demo.isRegistered}
            topics={demo.topics}
            mutedUntil={demo.mutedUntil}
            busy={demo.prefsBusy}
            clicks={demo.clicks}
            sdkToasts={demo.sdkToasts}
            toastsNeedReRegister={demo.toastsNeedReRegister}
            error={demo.errors.prefs}
            onToggleTopic={demo.toggleTopic}
            onPause={demo.pause}
            onReloadTopics={() => demo.loadPreferences()}
            onToggleToasts={demo.setSdkToasts}
            onClearClicks={demo.clearClicks}
          />
        </ol>

        <aside
          aria-label="Live status"
          className="reveal min-w-0 space-y-4 lg:sticky lg:top-6 lg:self-start"
          style={{ '--i': 3 } as React.CSSProperties}
        >
          <DevicePanel
            permission={demo.permission}
            isRegistered={demo.isRegistered}
            hasEarlierSubscription={demo.earlierEndpoint !== null}
            userId={demo.config.userId}
            inbox={demo.inbox}
            onClearInbox={demo.clearInbox}
          />
          <ActivityLog logs={demo.logs} onClear={demo.clearLogs} />
        </aside>
      </div>
    </>
  );
}
