import type { InstallGuideOptions, InstallState, Unmount } from '../types';
import { button, h, icon, isBrowser, leave, nextId, rootClass, trapFocus } from './dom';

const noop: Unmount = () => undefined;
let current: Unmount | null = null;

/** Platform / installed-app detection (iOS needs "Add to Home Screen" for push). */
export function getInstallState(): InstallState {
  if (!isBrowser() || typeof navigator === 'undefined') {
    return { platform: 'other', standalone: false, needsInstallForPush: false };
  }
  const ua = navigator.userAgent || '';
  // iPadOS 13+ reports itself as a Mac; touch support gives it away.
  const ios =
    /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
  const platform: InstallState['platform'] = ios
    ? 'ios'
    : /Android/i.test(ua)
      ? 'android'
      : /Mobi|Tablet|Silk|Kindle/i.test(ua)
        ? 'other'
        : 'desktop';
  const standalone =
    (typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return { platform, standalone, needsInstallForPush: ios && !standalone };
}

/** Bottom sheet with the "Add to Home Screen" steps for iOS Safari. No-op elsewhere. */
export function showInstallGuide(options: InstallGuideOptions = {}): Unmount {
  if (!getInstallState().needsInstallForPush) {
    return noop;
  }
  if (current) {
    current();
  }

  const layer = h('div', rootClass(options.theme, 'vm-layer vm-bottom vm-modal vm-flush'));
  const sheet = h('div', 'vm-card vm-sheet');
  const titleId = nextId('install-title');
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'true');
  sheet.setAttribute('aria-labelledby', titleId);

  const title = h('h2', 'vm-title', options.title || 'Add this app to your Home Screen');
  title.id = titleId;
  const msg = h(
    'p',
    'vm-desc',
    options.message || 'On iPhone and iPad, notifications only work from the Home Screen app.'
  );
  const steps = h('ol', 'vm-steps');
  const step = (n: number, parts: Array<string | SVGSVGElement>) => {
    const li = h('li');
    li.appendChild(h('span', 'vm-num', String(n)));
    const text = h('span');
    parts.forEach((p) => text.append(typeof p === 'string' ? document.createTextNode(p) : p));
    li.appendChild(text);
    steps.appendChild(li);
  };
  step(1, ['Tap the Share button ', icon('share', 18), ' in the browser toolbar.']);
  step(2, ['Scroll down and choose ', icon('add', 18), ' “Add to Home Screen”.']);
  step(3, ['Open the app from your Home Screen and turn on notifications.']);

  const ok = button('vm-btn vm-primary', 'Got it');
  const close = button('vm-x', undefined, 'Close');
  close.appendChild(icon('close', 18));
  sheet.append(title, msg, steps, ok, close);
  layer.appendChild(sheet);

  const previous = document.activeElement as HTMLElement | null;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      unmount();
    } else {
      trapFocus(sheet, e);
    }
  };
  let mounted = true;
  function unmount() {
    if (!mounted) {
      return;
    }
    mounted = false;
    if (current === unmount) {
      current = null;
    }
    document.removeEventListener('keydown', onKey, true);
    leave(layer);
    if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
      previous.focus();
    }
  }
  ok.onclick = close.onclick = unmount;
  layer.onclick = (e) => {
    if (e.target === layer) {
      unmount();
    }
  };
  document.addEventListener('keydown', onKey, true);
  document.body.appendChild(layer);
  ok.focus();
  current = unmount;
  return unmount;
}
