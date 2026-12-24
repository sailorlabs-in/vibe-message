#!/usr/bin/env node
/**
 * vibe-message CLI (Node 18+, no dependencies beyond the SDK's own).
 *
 *   npx vibe-message init [--dir <dir>] [--force]
 *   npx vibe-message test --user <id> [--title] [--body] [--url] [--app-id] [--secret-key] [--base-url]
 *   npx vibe-message doctor [--dir <dir>] [--base-url]
 */

const fs = require('fs');
const path = require('path');

const SW_FILE_NAME = 'push-sw.js';
const SW_VERSION_MARKER = 'vibe-message-sw v1.2.0';
const LEGACY_SW_MARKER = '// Service Worker for Vibe Message';
const DEFAULT_BASE_URL = 'https://vibemessage.sailorlabs.in/api';
const PUBLIC_DIR_CANDIDATES = ['public', 'out', 'dist', 'static', '.'];

const USAGE = `vibe-message: web push notifications CLI

Usage:
  npx vibe-message <command> [options]

Commands:
  init      Write the service worker (${SW_FILE_NAME}) into your public folder
              --dir <dir>        Folder to write to (default: auto-detect public/, out/, dist/, static/ or .)
              --force            Overwrite an existing, different ${SW_FILE_NAME}
  test      Send a test push to one user through POST /push/send
              --user <id>        External user id to target (required)
              --title <text>     Notification title (default: "Vibe Message test")
              --body <text>      Notification body
              --url <url>        URL opened on click
              --app-id <id>      App id            (env VIBE_APP_ID)
              --secret-key <sk>  App secret key    (env VIBE_SECRET_KEY)
              --base-url <url>   Gateway API base  (env VIBE_BASE_URL, default ${DEFAULT_BASE_URL})
  doctor    Check the service worker, the gateway and your setup
              --dir <dir>        Folder holding ${SW_FILE_NAME} (default: auto-detect)
              --base-url <url>   Gateway API base  (env VIBE_BASE_URL, default ${DEFAULT_BASE_URL})
  help      Show this help

Options:
  -h, --help     Show this help
  -v, --version  Print the CLI version
`;

/**
 * Tiny argument parser: `--key value`, `--key=value`, bare `--flag` (true) and positionals.
 * A `--key` followed by another `--option` (or nothing) is treated as a boolean flag.
 */
function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '-h') {
      flags.help = true;
    } else if (arg === '-v') {
      flags.version = true;
    } else if (arg.startsWith('--')) {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

/** A flag's string value, or undefined when missing or given without a value. */
function stringFlag(flags, name) {
  const value = flags[name];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function readPackageVersion() {
  try {
    return require(path.join(__dirname, '..', 'package.json')).version;
  } catch {
    return 'unknown';
  }
}

/** The folder the service worker belongs in: `--dir`, else the first public-looking folder. */
function resolveTargetDir(dirFlag) {
  if (dirFlag) {
    return path.resolve(process.cwd(), dirFlag);
  }
  let found = '.';
  for (const dir of PUBLIC_DIR_CANDIDATES) {
    const fullPath = path.join(process.cwd(), dir);
    if (fs.existsSync(fullPath) && fs.statSync(fullPath).isDirectory()) {
      if (dir === 'public') {
        found = dir;
        break;
      }
      if (found === '.') {
        found = dir;
      }
    }
  }
  return path.resolve(process.cwd(), found);
}

function isLegacyVibeServiceWorker(content) {
  return content.includes(LEGACY_SW_MARKER) && !content.includes(SW_VERSION_MARKER);
}

function normalizeBaseUrl(url) {
  return url.replace(/\/+$/, '');
}

// ---------------------------------------------------------------------------
// init
// ---------------------------------------------------------------------------

function runInit(flags) {
  const { swContent } = require('./sw-template');
  const dirFlag = stringFlag(flags, 'dir');
  if (flags.dir === true) {
    console.error('✗ --dir needs a folder, e.g. --dir public');
    return 1;
  }
  const targetDir = resolveTargetDir(dirFlag);
  const targetPath = path.join(targetDir, SW_FILE_NAME);

  console.log('Initializing the Vibe Message service worker...');

  try {
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
      console.log(`Created folder ${targetDir}`);
    }

    if (fs.existsSync(targetPath)) {
      const existing = fs.readFileSync(targetPath, 'utf8');
      if (existing === swContent) {
        console.log(`✓ ${targetPath} is already up to date (${SW_VERSION_MARKER}).`);
        return 0;
      }
      if (flags.force === true) {
        fs.writeFileSync(targetPath, swContent);
        console.log(`✓ Overwrote ${targetPath} (--force).`);
        return 0;
      }
      if (isLegacyVibeServiceWorker(existing)) {
        fs.writeFileSync(targetPath, swContent);
        console.log(
          `✓ Upgraded an older Vibe Message service worker at ${targetPath} to ${SW_VERSION_MARKER}.`
        );
        return 0;
      }
      console.error(
        `✗ ${targetPath} already exists and differs from the generated service worker.`
      );
      console.error('  It may hold your own changes. Run again with --force to overwrite it,');
      console.error('  or use --dir to write it somewhere else.');
      return 1;
    }

    fs.writeFileSync(targetPath, swContent);
    console.log(`✓ Created the service worker at ${targetPath}`);
    console.log(
      'You are all set to receive push notifications. Run `npx vibe-message doctor` to check your setup.'
    );
    return 0;
  } catch (error) {
    console.error(`✗ Failed to write the service worker: ${error.message}`);
    return 1;
  }
}

// ---------------------------------------------------------------------------
// test
// ---------------------------------------------------------------------------

async function runTest(flags) {
  const user = stringFlag(flags, 'user');
  const appId = stringFlag(flags, 'app-id') || process.env.VIBE_APP_ID;
  const secretKey = stringFlag(flags, 'secret-key') || process.env.VIBE_SECRET_KEY;
  const baseUrl = normalizeBaseUrl(
    stringFlag(flags, 'base-url') || process.env.VIBE_BASE_URL || DEFAULT_BASE_URL
  );

  const missing = [];
  if (!user) {
    missing.push('--user <externalUserId>');
  }
  if (!appId) {
    missing.push('--app-id <appId> (or VIBE_APP_ID)');
  }
  if (!secretKey) {
    missing.push('--secret-key <secretKey> (or VIBE_SECRET_KEY)');
  }
  if (missing.length > 0) {
    console.error(`✗ Missing ${missing.join(', ')}`);
    console.error(
      '  Example: npx vibe-message test --user user-42 --app-id app_xxx --secret-key sk_xxx'
    );
    return 1;
  }

  const CryptoJS = require('crypto-js');
  const notification = { title: stringFlag(flags, 'title') || 'Vibe Message test' };
  const body = stringFlag(flags, 'body') || 'If you can read this, push notifications work.';
  notification.body = body;
  const url = stringFlag(flags, 'url');
  if (url) {
    notification.click_action = url;
  }

  const payload = CryptoJS.AES.encrypt(
    JSON.stringify({ notification, targets: { externalUserIds: [user] } }),
    secretKey
  ).toString();

  console.log(`Sending a test push to "${user}" via ${baseUrl}/push/send ...`);

  let response;
  try {
    response = await fetch(`${baseUrl}/push/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appId, payload }),
    });
  } catch (error) {
    console.error(`✗ Could not reach ${baseUrl}: ${describeFetchError(error)}`);
    return 1;
  }

  let result = null;
  try {
    result = await response.json();
  } catch {
    result = null;
  }

  if (!response.ok || !result || result.success !== true) {
    const code = result && result.errorCode ? ` [${result.errorCode}]` : '';
    const message = (result && result.message) || `HTTP ${response.status}`;
    console.error(`✗ Push rejected (HTTP ${response.status})${code}: ${message}`);
    if (response.status === 401 || response.status === 403) {
      console.error('  Check the app id and secret key, and that the app is active.');
    }
    return 1;
  }

  const data = result.data || {};
  console.log(
    `✓ Notification ${data.notificationId} created: ${data.sent ?? 0} sent, ${data.failed ?? 0} failed.`
  );
  if (data.message) {
    console.log(`  ${data.message}`);
  }
  if (!data.sent) {
    console.log(
      '  No device received it yet. Make sure this user registered a browser (registerDevice / login).'
    );
  }
  return 0;
}

function describeFetchError(error) {
  const cause = error && error.cause;
  if (cause && (cause.code || cause.message)) {
    return cause.code || cause.message;
  }
  return error && error.message ? error.message : String(error);
}

// ---------------------------------------------------------------------------
// doctor
// ---------------------------------------------------------------------------

async function runDoctor(flags) {
  const baseUrl = normalizeBaseUrl(
    stringFlag(flags, 'base-url') || process.env.VIBE_BASE_URL || DEFAULT_BASE_URL
  );
  const targetDir = resolveTargetDir(stringFlag(flags, 'dir'));
  const swPath = path.join(targetDir, SW_FILE_NAME);
  let failures = 0;

  const ok = (message) => console.log(`✓ ${message}`);
  const warn = (message) => console.log(`! ${message}`);
  const fail = (message) => {
    failures++;
    console.log(`✗ ${message}`);
  };

  console.log(`Vibe Message doctor (CLI ${readPackageVersion()})\n`);

  // 1. Service worker file and version.
  if (!fs.existsSync(swPath)) {
    fail(
      `Service worker not found at ${swPath}. Run \`npx vibe-message init${stringFlag(flags, 'dir') ? ` --dir ${stringFlag(flags, 'dir')}` : ''}\`.`
    );
  } else {
    const content = fs.readFileSync(swPath, 'utf8');
    if (content.includes(SW_VERSION_MARKER)) {
      ok(`Service worker ${swPath} is current (${SW_VERSION_MARKER}).`);
    } else if (content.includes(LEGACY_SW_MARKER)) {
      fail(
        `Service worker ${swPath} is an older Vibe Message version. Run \`npx vibe-message init\` to upgrade it.`
      );
    } else {
      warn(
        `${swPath} exists but is not a Vibe Message service worker (no "${SW_VERSION_MARKER}" header).`
      );
    }
  }

  // 2. Gateway reachability and VAPID key.
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let response;
    try {
      response = await fetch(`${baseUrl}/sdk/vapid-public-key`, { signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
    let body = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    if (response.ok && body && body.success && body.data && body.data.publicKey) {
      ok(`Gateway ${baseUrl} is reachable and serves a VAPID public key.`);
    } else {
      fail(
        `Gateway ${baseUrl}/sdk/vapid-public-key answered HTTP ${response.status} without a VAPID key. Check --base-url (it should end in /api).`
      );
    }
  } catch (error) {
    const reason =
      error && error.name === 'AbortError' ? 'timed out after 10 s' : describeFetchError(error);
    fail(`Could not reach ${baseUrl}/sdk/vapid-public-key: ${reason}`);
  }

  // 3. HTTPS requirement.
  warn(
    'Web push needs a secure context: serve your site over HTTPS (http://localhost is allowed in development).'
  );
  try {
    const gateway = new URL(baseUrl);
    const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(gateway.hostname);
    if (gateway.protocol !== 'https:' && !isLocal) {
      warn(
        `The gateway URL ${baseUrl} is not HTTPS; browsers on HTTPS pages will block calls to it.`
      );
    }
  } catch {
    fail(`--base-url "${baseUrl}" is not a valid URL.`);
  }

  // 4. package.json dependency.
  const pkgPath = path.join(process.cwd(), 'package.json');
  if (!fs.existsSync(pkgPath)) {
    warn(`No package.json in ${process.cwd()}; skipped the dependency check.`);
  } else {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      const range =
        (pkg.dependencies && pkg.dependencies['vibe-message']) ||
        (pkg.devDependencies && pkg.devDependencies['vibe-message']);
      if (!range) {
        fail('package.json does not list "vibe-message". Run `npm install vibe-message`.');
      } else if (/(^|[^\d])1\.[01]\./.test(range) || /^[~^]?0\./.test(range)) {
        warn(
          `package.json pins vibe-message ${range}; 1.2 adds topics, inbox and delivery options. Consider upgrading.`
        );
      } else {
        ok(`package.json depends on vibe-message ${range}.`);
      }
    } catch (error) {
      fail(`Could not read package.json: ${error.message}`);
    }
  }

  console.log(failures > 0 ? `\n${failures} problem(s) found.` : '\nAll checks passed.');
  return failures > 0 ? 1 : 0;
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const command = positionals[0];

  if (flags.version && !command) {
    console.log(readPackageVersion());
    return 0;
  }
  if (flags.help || command === 'help') {
    console.log(USAGE);
    return 0;
  }

  switch (command) {
    case 'init':
      return runInit(flags);
    case 'test':
      return runTest(flags);
    case 'doctor':
      return runDoctor(flags);
    default:
      if (command) {
        console.error(`Unknown command: ${command}\n`);
      }
      console.error(USAGE);
      return 1;
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    console.error(`✗ ${error && error.message ? error.message : error}`);
    process.exitCode = 1;
  }
);
