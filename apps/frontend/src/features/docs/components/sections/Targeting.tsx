import React from 'react';
import { Callout, CodeBlock } from '@/components/ui';
import {
  DocHeading,
  DocLink,
  DocSection,
  M,
  Prose,
  SimpleTable,
} from '@/features/docs/components/DocBlocks';

/** SDK 1.2: topics, device properties, targeting rules and mute. */
export const Targeting: React.FC = () => (
  <DocSection id="targeting">
    <Prose>
      <p>
        Topics and properties describe a device; your server then sends to the devices that match
        instead of listing user ids. Mute lets a reader pause pushes without revoking permission.
      </p>
      <p>
        These calls apply to this browser’s device when its subscription is known, otherwise to
        every device of the user. They need a known user (from <code>registerDevice</code> or{' '}
        <code>login</code>) and throw an <code>Error</code> otherwise. Each takes an optional last
        argument <code>{'{ externalUserId?, allDevices? }'}</code>.
      </p>
    </Prose>

    <DocHeading id="tgt-topics" />
    <CodeBlock
      samples={{
        label: 'topics.ts',
        language: 'ts',
        code: `await client.subscribeToTopic('offers');
await client.subscribeToTopic(['product-updates', 'tips']);
await client.unsubscribeFromTopic('tips');

const topics = await client.getTopics(); // ['offers', 'product-updates']`,
      }}
    />
    <Prose>
      <p>
        A topic is 1 to 64 characters of letters, digits and <code>_ . ~ % -</code>. A device can
        follow up to 100. The app’s Subscribers tab shows each device’s topics, and the composer can
        send to a topic.
      </p>
    </Prose>

    <DocHeading id="tgt-properties" />
    <CodeBlock
      samples={{
        label: 'properties.ts',
        language: 'ts',
        code: `await client.setProperties({ plan: 'pro', locale: 'en-IN', beta: true }); // merges
await client.setProperties({ plan: 'pro' }, { replace: true }); // replaces all
await client.clearProperties(['beta']);`,
      }}
    />
    <Prose>
      <p>
        Up to 50 keys (1 to 64 characters of letters, digits and <code>_ . -</code>). Values are
        strings up to 256 characters, numbers or booleans.
      </p>
    </Prose>

    <DocHeading id="tgt-server" />
    <CodeBlock
      samples={{
        label: 'send.ts',
        language: 'ts',
        code: `await vibe.notification({
  notificationData: { title: 'Spring sale: 30% off Pro' },
  topics: ['offers'],
  properties: { plan: ['free', 'trial'], locale: 'en-IN' },
});`,
      }}
    />
    <SimpleTable
      caption="How filters combine"
      headers={['Filter', 'A device matches when']}
      codeColumn={0}
      rows={[
        ['externalUsers', 'Its user id is one of the list.'],
        ['topics', 'It follows at least one of the topics.'],
        [
          'properties',
          <>
            Every key matches. An array value means any of those values (<M>plan</M> is free or
            trial above).
          </>,
        ],
      ]}
    />
    <Prose>
      <p>
        Filters you give are combined with AND, and only active devices count. No filter at all
        still means every device of the app. The same fields exist in the{' '}
        <DocLink to="api-send">REST API</DocLink> as <code>targets.topics</code> and{' '}
        <code>targets.properties</code>.
      </p>
    </Prose>

    <DocHeading id="tgt-mute" />
    <CodeBlock
      samples={{
        label: 'mute.ts',
        language: 'ts',
        code: `await client.mute(8);                                   // hours
await client.mute(new Date('2026-12-31T09:00:00Z'));   // or until a date
await client.unmute();`,
      }}
    />
    <Callout title="Muted devices are skipped, not queued">
      While muted, a device gets a <M>SKIPPED</M> log with <M>DEVICE_MUTED</M> instead of the push.
      At most 30 days ahead. The <DocLink to="ui-preferences">preference center</DocLink> offers
      this as pause buttons.
    </Callout>
  </DocSection>
);
