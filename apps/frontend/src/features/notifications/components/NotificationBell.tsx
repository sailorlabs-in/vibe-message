import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { InboxItem } from 'vibe-message';
import { useForegroundMessage, VibeInbox } from 'vibe-message/react';
import { useNotifications } from '../context/NotificationContext';
import { DashboardVibe } from './DashboardVibe';

const Inbox: React.FC<{ userHash: string; externalUserId: string }> = ({
  userHash,
  externalUserId,
}) => {
  const navigate = useNavigate();
  // The widget polls once a minute; a push that lands while the page is open reloads it now.
  const [received, setReceived] = useState(0);
  useForegroundMessage(() => setReceived((n) => n + 1));

  const open = (item: InboxItem) => {
    if (!item.click_action) {
      return;
    }
    let url: URL;
    try {
      url = new URL(item.click_action, window.location.origin);
    } catch {
      return;
    }
    if (url.origin === window.location.origin) {
      navigate(`${url.pathname}${url.search}${url.hash}`);
    } else if (url.protocol === 'https:' || url.protocol === 'http:') {
      window.open(url.href, '_blank', 'noopener');
    }
  };

  return (
    <VibeInbox
      key={received}
      userHash={userHash}
      externalUserId={externalUserId}
      emptyText="No alerts yet. Cron job failures and account updates show up here."
      onItemClick={open}
    />
  );
};

/** Bell with the unread count and the signed-in user's alerts. */
export const NotificationBell: React.FC<{ email: string }> = ({ email }) => {
  const { userHash } = useNotifications();
  if (!userHash) {
    return null;
  }
  return (
    <DashboardVibe>
      <Inbox userHash={userHash} externalUserId={email} />
    </DashboardVibe>
  );
};
