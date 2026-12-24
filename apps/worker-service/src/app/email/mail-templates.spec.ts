import type { MailTemplate } from '@vibe-message/queues';
import * as ejs from 'ejs';
import * as fs from 'fs';
import * as path from 'path';

import {
  CLOUD_MAIL_PALETTE,
  CLOUD_SITE_URL,
  SELF_HOSTED_MAIL_PALETTE,
} from './constants/mail-theme.constants';
import { buildMailLocals } from './utils/mail-theme.util';

/** Renders the real EJS templates (the mailer spec mocks ejs), so a broken template fails here, not in an inbox. */
const ASSETS_DIR = path.join(__dirname, '..', '..', 'assets');
const TEMPLATES_DIR = path.join(ASSETS_DIR, 'templates');

const XSS = '<script>alert(1)</script>';

const SAMPLES: Record<MailTemplate, Record<string, unknown>> = {
  'account-approved': { name: XSS },
  'account-banned': { name: XSS },
  'account-warning': { name: XSS, warningMessage: `Slow down ${XSS}` },
  'app-limit-updated': { name: XSS, oldLimit: 5, newLimit: null },
  'app-shared-access': {
    name: XSS,
    appName: XSS,
    role: 'viewer',
    ownerName: XSS,
    isUpdate: false,
  },
  'reset-password': { name: XSS, resetUrl: 'https://push.acme.com/reset-password?token=abc' },
  'verify-email': { name: XSS, verifyUrl: 'https://push.acme.com/verify-email?token=abc' },
};

const render = (
  template: MailTemplate,
  isSelfHosted: boolean,
  extra: Record<string, unknown> = {}
) =>
  ejs.renderFile(path.join(TEMPLATES_DIR, `${template}.ejs`), {
    ...SAMPLES[template],
    ...extra,
    ...buildMailLocals({ isSelfHosted, frontendUrl: 'https://push.acme.com' }),
  });

describe('email templates', () => {
  describe.each(Object.keys(SAMPLES) as MailTemplate[])('%s', (template) => {
    it('renders the cloud theme and escapes user input', async () => {
      const html = await render(template, false);
      expect(html).toContain(CLOUD_MAIL_PALETTE.primary);
      expect(html).toContain('src="cid:vibe-message-logo"');
      expect(html).not.toContain(XSS);
      expect(html).toContain('&lt;script&gt;');
      expect(html).not.toContain('Self-hosted');
    });

    it('renders the self-hosted theme with links to the install only', async () => {
      const html = await render(template, true);
      expect(html).toContain(SELF_HOSTED_MAIL_PALETTE.primary);
      expect(html).not.toContain(CLOUD_MAIL_PALETTE.primary);
      expect(html).toContain('Self-hosted');
      expect(html).toContain('src="cid:vibe-message-logo"');
      expect(html).not.toContain('sailorlabs');
    });
  });

  it('shows the role-specific permissions on app-shared-access', async () => {
    const moderator = await render('app-shared-access', false, {
      role: 'moderator',
      isUpdate: true,
    });
    expect(moderator).toContain('Moderator');
    expect(moderator).toContain('Rotate the secret key');
    expect(moderator).toContain('Access updated');

    const viewer = await render('app-shared-access', false);
    expect(viewer).toContain('Viewer');
    expect(viewer).toContain('Access granted');
  });

  it('prints Unlimited for a null app limit', async () => {
    const html = await render('app-limit-updated', false, { oldLimit: null, newLimit: 3 });
    expect(html).toMatch(/Unlimited[\s\S]*>3</);
  });
});

describe('buildMailLocals', () => {
  it('falls back to the cloud site when FRONTEND_URL is missing or local', () => {
    expect(buildMailLocals({ isSelfHosted: false }).brand.siteUrl).toBe(CLOUD_SITE_URL);
    expect(
      buildMailLocals({ isSelfHosted: false, frontendUrl: 'http://127.0.0.1:3200' }).brand.siteUrl
    ).toBe(CLOUD_SITE_URL);
  });

  it('keeps a public cloud FRONTEND_URL and strips trailing slashes', () => {
    const { brand } = buildMailLocals({
      isSelfHosted: false,
      frontendUrl: 'https://staging.example.com//',
    });
    expect(brand.siteUrl).toBe('https://staging.example.com');
    expect(brand.logoFile).toBe('logo.png');
  });

  it('keeps a self-hosted FRONTEND_URL even when it is local', () => {
    const { brand } = buildMailLocals({ isSelfHosted: true, frontendUrl: 'http://localhost:3201' });
    expect(brand.siteUrl).toBe('http://localhost:3201');
    expect(brand.logoFile).toBe('logo-self-hosted.png');
  });

  it('ships both inline logo files next to the templates', () => {
    for (const isSelfHosted of [false, true]) {
      const { brand } = buildMailLocals({ isSelfHosted });
      expect(brand.logoUrl).toBe('cid:vibe-message-logo');
      expect(fs.existsSync(path.join(ASSETS_DIR, 'email', brand.logoFile))).toBe(true);
    }
  });
});
