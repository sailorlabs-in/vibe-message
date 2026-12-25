import React from 'react';
import { VibeSoftAsk } from 'vibe-message/react';
import { useNotifications } from '../context/NotificationContext';
import { DashboardVibe } from './DashboardVibe';

/**
 * Offers notifications before the browser's own prompt, whose "Block" cannot be undone from
 * the page. Shows only while the browser has not been asked, at most every two weeks.
 */
export const NotificationPrompt: React.FC = () => {
  const { permissionStatus, registerBrowser, refreshPermission } = useNotifications();
  // Once the browser has an answer the soft ask resolves with it at once, which would register
  // this browser again on every load.
  if (permissionStatus !== 'default') {
    return null;
  }
  return (
    <DashboardVibe>
      <VibeSoftAsk
        position="bottom"
        title="Know when a cron job fails"
        message="Get cron job failures and account updates in this browser, even when the dashboard is closed."
        allowText="Allow notifications"
        askAgainAfterDays={14}
        onResult={(result) => {
          if (result === 'granted') {
            void registerBrowser();
          } else {
            refreshPermission();
          }
        }}
      />
    </DashboardVibe>
  );
};
