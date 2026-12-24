/** Topics the demo's preference panel and send options use. */
export const DEMO_TOPICS = [
  { topic: 'product-updates', label: 'Product updates', description: 'New features and changes' },
  { topic: 'offers', label: 'Offers', description: 'Discounts and promotions' },
  { topic: 'tips', label: 'Tips', description: 'Short how-tos' },
] as const;

/** Pause options in hours (client.mute). */
export const PAUSE_HOURS = [1, 8, 24] as const;
