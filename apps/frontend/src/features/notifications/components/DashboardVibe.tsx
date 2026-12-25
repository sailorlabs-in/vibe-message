import React from 'react';
import { VibeProvider } from 'vibe-message/react';
import { useNotifications } from '../context/NotificationContext';

/**
 * Gives `vibe-message/react` widgets the dashboard's own client. Renders nothing until the
 * client is ready, so wrap only the widgets, never page content.
 */
export const DashboardVibe: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { client, options } = useNotifications();
  if (!client || !options) {
    return null;
  }
  return (
    <VibeProvider {...options} client={client}>
      {children}
    </VibeProvider>
  );
};
