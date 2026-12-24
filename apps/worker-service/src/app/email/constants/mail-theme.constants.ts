/**
 * Email colours. They mirror the frontend's light "Dispatch" tokens
 * (apps/frontend/src/styles/index.css) as hex, because email clients do not support
 * CSS variables. Keep the two in step when the frontend palette changes.
 */
export interface MailPalette {
  canvas: string;
  surface: string;
  raised: string;
  line: string;
  lineStrong: string;
  ink: string;
  inkSoft: string;
  inkMuted: string;
  primary: string;
  primarySoft: string;
  primaryFg: string;
  signal: string;
  signalSoft: string;
  signalInk: string;
  ok: string;
  okSoft: string;
  bad: string;
  badSoft: string;
  rail: string;
  railFg: string;
  railMuted: string;
  railHover: string;
  railLine: string;
}

/** Cloud install: cobalt primary on an ink-navy rail. */
export const CLOUD_MAIL_PALETTE: MailPalette = {
  canvas: '#F4F5F1',
  surface: '#FFFFFF',
  raised: '#ECEEE8',
  line: '#DEE1D9',
  lineStrong: '#C4C9BF',
  ink: '#13203A',
  inkSoft: '#475269',
  inkMuted: '#768092',
  primary: '#2F54EB',
  primarySoft: '#E4E9FD',
  primaryFg: '#FFFFFF',
  signal: '#FFB020',
  signalSoft: '#FFF0CF',
  signalInk: '#965C00',
  ok: '#1F9D6B',
  okSoft: '#DCF3E8',
  bad: '#D64545',
  badSoft: '#FBE4E2',
  rail: '#13203A',
  railFg: '#ECF0F7',
  railMuted: '#92A0BA',
  railHover: '#213050',
  railLine: '#283758',
};

/** Self-hosted install: the frontend's `.self-hosted` swap (deep teal primary and rail). */
export const SELF_HOSTED_MAIL_PALETTE: MailPalette = {
  ...CLOUD_MAIL_PALETTE,
  primary: '#0E8072',
  primarySoft: '#D6F0EB',
  rail: '#0C2C2C',
  railHover: '#16403F',
  railLine: '#1E4A48',
};

export const MAIL_BRAND_NAME = 'Vibe Message';

/** Canonical cloud site, used when the configured frontend URL is not reachable from an inbox. */
export const CLOUD_SITE_URL = 'https://vibemessage.sailorlabs.in';

/**
 * The logo travels inside each mail as an inline (CID) attachment, so it shows without
 * hosting and in clients that block remote images. Files live in src/assets/email/.
 */
export const MAIL_LOGO_CID = 'vibe-message-logo';
export const MAIL_LOGO_FILE = 'logo.png';
export const MAIL_SELF_HOSTED_LOGO_FILE = 'logo-self-hosted.png';
