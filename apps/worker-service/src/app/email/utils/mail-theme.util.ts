import {
  CLOUD_MAIL_PALETTE,
  CLOUD_SITE_URL,
  MAIL_BRAND_NAME,
  MAIL_LOGO_CID,
  MAIL_LOGO_FILE,
  MAIL_SELF_HOSTED_LOGO_FILE,
  SELF_HOSTED_MAIL_PALETTE,
} from '../constants/mail-theme.constants';
import type { MailPalette } from '../constants/mail-theme.constants';

export interface MailBrand {
  name: string;
  isSelfHosted: boolean;
  /** Public URL of this install's dashboard, without a trailing slash. */
  siteUrl: string;
  /** `cid:` reference to the inline logo attachment. */
  logoUrl: string;
  /** File in src/assets/email/ the mailer attaches under that cid. */
  logoFile: string;
  /** Host shown in the footer, e.g. `push.acme.com`. */
  siteHost: string;
  /** Who to contact in copy: the cloud team, or the install's own administrator. */
  support: string;
  year: number;
}

/** Locals every template receives on top of its own data (see partials/). */
export interface MailLocals {
  theme: MailPalette;
  brand: MailBrand;
}

const LOCAL_HOST = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/i;

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url.replace(/^https?:\/\//, '');
  }
}

/**
 * Picks the palette, logo and links for the install sending the mail. Cloud mails fall back
 * to the cloud site when FRONTEND_URL is missing or local, so links still work from an inbox.
 * Self-hosted mails always point at their own install.
 */
export function buildMailLocals(options: {
  isSelfHosted: boolean;
  frontendUrl?: string;
  now?: Date;
}): MailLocals {
  const { isSelfHosted } = options;
  const configured = (options.frontendUrl ?? '').trim().replace(/\/+$/, '');
  const usable = configured !== '' && !LOCAL_HOST.test(hostOf(configured));

  const siteUrl = isSelfHosted
    ? configured || CLOUD_SITE_URL
    : usable
      ? configured
      : CLOUD_SITE_URL;

  return {
    theme: isSelfHosted ? SELF_HOSTED_MAIL_PALETTE : CLOUD_MAIL_PALETTE,
    brand: {
      name: MAIL_BRAND_NAME,
      isSelfHosted,
      siteUrl,
      logoUrl: `cid:${MAIL_LOGO_CID}`,
      logoFile: isSelfHosted ? MAIL_SELF_HOSTED_LOGO_FILE : MAIL_LOGO_FILE,
      siteHost: hostOf(siteUrl),
      support: isSelfHosted ? 'your administrator' : `${MAIL_BRAND_NAME} support`,
      year: (options.now ?? new Date()).getFullYear(),
    },
  };
}
