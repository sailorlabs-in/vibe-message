import React from 'react';
import { Callout } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  M,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';

export const Dashboard: React.FC = () => (
  <DocSection id="dashboard">
    <Prose>
      <p>
        The dashboard is where you create apps, get their keys, send test notifications and read
        delivery logs. Everything it does goes through the same gateway as the SDK.
      </p>
    </Prose>

    <DocHeading id="dash-accounts" />
    <Prose>
      <p>
        Sign up with a name, an email and a password of at least 6 characters. On the hosted service
        a new account starts as <em>pending</em>:
      </p>
      <ul>
        <li>
          When email verification is on, you get a link that is valid for 24 hours. Opening it
          approves the account straight away. A new link can be sent from the pending screen.
        </li>
        <li>
          When email verification is off (no SMTP server, or turned off by the super admin), a super
          admin approves the account by hand.
        </li>
        <li>
          Pending accounts can sign in but only see the pending screen. Banned accounts cannot use
          any app or cron-job route.
        </li>
      </ul>
      <p>
        Your session lives in two httpOnly cookies the gateway sets when you sign in:{' '}
        <code>vm_at</code>, a short-lived access token, and <code>vm_rt</code>, a refresh token the
        dashboard trades for a new pair at <code>POST /api/auth/refresh</code> when the access token
        expires. Signing out calls <code>POST /api/auth/logout</code>, which clears both. Tick
        &ldquo;Keep me signed in&rdquo; to stay signed in after the browser closes. The session
        carries your role and status, so sign out and in again after you are approved or promoted.
        Self-hosted installs approve every sign-up at once and have no limits.
      </p>
      <p>
        Passwords never leave the browser in plain text. On sign-in, sign-up, password change and
        reset, the dashboard encrypts the password with RSA-OAEP (SHA-256) using the public key from{' '}
        <code>GET /api/crypto/public-key</code>.
      </p>
      <p>
        In Profile you can change your name, email and password, request an enterprise licence key
        and delete your account. A password reset link (when SMTP is set up) is valid for 15
        minutes.
      </p>
    </Prose>

    <DocHeading id="dash-apps" />
    <Prose>
      <p>
        An app is one website or product: its own keys, devices, history, drip campaign and members.
        Create one from the Apps page with a name and an optional description. The hosted service
        allows 5 apps per account unless a super admin changes your limit; reaching it returns{' '}
        <code>app.limit-reached</code>.
      </p>
      <ul>
        <li>
          <strong>Overview</strong> shows the keys, the number of active devices and of sent
          notifications.
        </li>
        <li>
          <strong>Settings</strong> edits the name and description, switches the app on or off and
          sets the retention period (with permission, see{' '}
          <DocLink to="limits-retention">retention</DocLink>).
        </li>
        <li>
          <strong>Switching an app off</strong> stops it at once: the SDK and{' '}
          <code>/push/send</code> answer <code>app.not-found</code> (404) until you switch it back
          on. Devices and history are kept, and notifications already queued are still delivered.
        </li>
        <li>
          <strong>Deleting an app</strong> (owner only) removes its devices, notifications, logs,
          drip campaign and members for good.
        </li>
      </ul>
    </Prose>

    <DocHeading id="dash-keys" />
    <SimpleTable
      caption="App credentials"
      headers={['Credential', 'Format', 'Where it goes']}
      rows={[
        [
          'App ID',
          <M key="f">app_ + 16 letters and digits</M>,
          'Client and server. Identifies the app in every request.',
        ],
        [
          'Public key',
          <M key="f">sk_ + 64 characters</M>,
          'Browser only, in initNotificationClient. Encrypts device registration.',
        ],
        [
          'Secret key',
          <M key="f">sk_ + 64 characters</M>,
          'Server only, in initServerClient. Encrypts sends; anyone holding it can send as your app.',
        ],
      ]}
    />
    <Prose>
      <p>
        Both keys start with <code>sk_</code>, so label them clearly in your environment variables.
        Every member of an app can read its keys, viewers included.
      </p>
      <p>
        <strong>Rotate secret key</strong> (owner only) replaces the secret key at once. Sends
        encrypted with the old key fail with <code>payload.invalid-encryption</code> from the next
        request, so update your servers right after rotating. The App ID and public key do not
        change, and registered devices are not affected. The public key cannot be rotated.
      </p>
    </Prose>

    <DocHeading id="dash-composer" />
    <Prose>
      <p>
        The Send tab builds a notification with a live preview and sends it through the same queue
        as the server SDK. Viewers cannot send.
      </p>
    </Prose>
    <SimpleTable
      caption="Composer fields"
      headers={['Field', 'Maps to']}
      rows={[
        [
          'Title, body',
          <>
            <M>notification.title</M>, <M>notification.body</M>
          </>,
        ],
        [
          'Icon, image',
          <>
            <M>notification.icon</M>, <M>notification.image</M>
          </>,
        ],
        ['Click action URL', <M key="m">notification.click_action</M>],
        ['Custom data', <M key="m">notification.data (JSON)</M>],
        ['Data-only (silent)', <M key="m">notification.silent: true</M>],
        [
          'Audience',
          <>
            All devices, or <M>targets.externalUserIds</M>
          </>,
        ],
        [
          'Delivery time',
          <>
            Now, or <M>scheduledAt</M> from a date and time in your browser&apos;s zone or UTC
          </>,
        ],
      ]}
    />

    <DocHeading id="dash-history" />
    <Prose>
      <ul>
        <li>
          <strong>History</strong> lists the latest 100 notifications that are due, newest first.
          Select one to see a log line per device: the user id, platform, status, time and error.
        </li>
        <li>
          <strong>Payload preview</strong> shows the stored ciphertext next to the decrypted
          payload.
        </li>
        <li>
          <strong>Scheduled</strong> lists notifications still waiting for their time; deleting one
          there cancels it.
        </li>
        <li>
          Owners and moderators can delete one notification or clear the whole history. Deleting
          also removes its logs. Old notifications are removed automatically after the{' '}
          <DocLink to="limits-retention">retention period</DocLink>.
        </li>
      </ul>
    </Prose>

    <DocHeading id="dash-subscribers" />
    <Prose>
      <p>
        The Subscribers tab lists the app&apos;s active devices: external user id, platform, and
        when each registered and last changed. Expired and unregistered devices are not shown. The
        platform is guessed from the push service in the endpoint:
      </p>
    </Prose>
    <SimpleTable
      caption="Platform detection"
      headers={['Endpoint contains', 'Shown as', 'Typical browsers']}
      rows={[
        [
          <M key="h">fcm.googleapis.com</M>,
          'Chrome/Android',
          'Chrome, Edge on Android, Brave, Opera, Samsung Internet',
        ],
        [<M key="h">apple.com</M>, 'Safari', 'Safari on macOS, iOS and iPadOS'],
        [<M key="h">mozilla.com</M>, 'Firefox', 'Firefox on every platform'],
        [<M key="h">windows.com</M>, 'Edge/Windows', 'Edge on Windows'],
        ['Anything else', 'Web Push', 'Other push services'],
      ]}
    />
    <Prose>
      <p>
        <strong>Clear subscribers</strong> (not viewers) deactivates every device of the app. They
        stop receiving notifications until each browser registers again.
      </p>
    </Prose>

    <DocHeading id="dash-system-notifications" />
    <Prose>
      <p>
        Vibe Message uses itself to reach its own users. A built-in app named{' '}
        <em>Admin Panel Notifications</em> exists on every installation; when you sign in and allow
        notifications, the dashboard registers your browser on it with your email as the external
        user id. You then get a push when:
      </p>
      <ul>
        <li>your account is approved or banned;</li>
        <li>a super admin sends you a warning or changes your app limit;</li>
        <li>one of your cron jobs fails and has failure alerts turned on.</li>
      </ul>
      <p>
        Account changes are also emailed when SMTP is set up. The built-in app cannot be edited,
        rotated or deleted.
      </p>
    </Prose>
    <Callout tone="signal" title="Reserved app name">
      The protection is based on the name: any app called exactly <M>Admin Panel Notifications</M>{' '}
      can no longer be edited, rotated or deleted, even by its owner. Pick another name for your own
      apps.
    </Callout>

    <DocHeading id="dash-admin" />
    <Prose>
      <p>Super admins get an Admin area and can open every app. From the users list they can:</p>
    </Prose>
    <SimpleTable
      caption="Super admin actions"
      headers={['Action', 'Effect', 'User is told']}
      rows={[
        ['Approve, ban', 'Sets the account status.', 'Email and push'],
        ['Promote to super admin', 'Sets the role; the user signs in again to get it.', 'No'],
        ['Send a warning', 'Stores the message on the account.', 'Email and push'],
        ['Set the app limit', 'Any number, or no limit.', 'Email and push'],
        ['Set the cron-job limit', 'Any number, or no limit.', 'No'],
        ['Allow retention changes', 'Lets the user change retention on their apps.', 'No'],
        ['Generate or revoke a licence key', 'For self-hosted installs (hosted only).', 'No'],
        [
          'Delete a user',
          'Removes the account and everything it owns. Super admins are protected.',
          'No',
        ],
        ['Wipe all devices', 'Deactivates every device of every app on the installation.', 'No'],
      ]}
    />
    <Prose>
      <p>
        System settings set the default retention, the SMTP server (used when none is set in the
        environment), and whether the login and sign-up screens offer password reset and email
        verification. Both are hidden automatically when no SMTP server is configured.
      </p>
    </Prose>
  </DocSection>
);
