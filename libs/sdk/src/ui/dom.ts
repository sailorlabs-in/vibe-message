/** Small DOM helpers shared by the widgets. Nothing here touches `window` at import time. */
import { injectStyles } from './styles';

export type Theme = 'light' | 'dark' | 'auto' | undefined;

export const isBrowser = (): boolean =>
  typeof window !== 'undefined' && typeof document !== 'undefined';

/** Creates an element; text is always set through textContent (never parsed as HTML). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) {
    el.className = className;
  }
  if (text !== undefined) {
    el.textContent = text;
  }
  return el;
}

export function button(className: string, text?: string, label?: string): HTMLButtonElement {
  const b = h('button', className, text);
  b.type = 'button';
  if (label) {
    b.setAttribute('aria-label', label);
  }
  return b;
}

/** Root class list for a themed widget (also injects the shared stylesheet). */
export function rootClass(theme: Theme, extra: string): string {
  injectStyles();
  return `vm-root ${theme === 'dark' ? 'vm-dark' : theme === 'light' ? '' : 'vm-auto'} ${extra}`;
}

const ICONS: Record<string, string[]> = {
  bell: ['M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9', 'M10.3 21a1.94 1.94 0 0 0 3.4 0'],
  close: ['M18 6 6 18', 'M6 6l12 12'],
  share: ['M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8', 'M16 6l-4-4-4 4', 'M12 2v13'],
  add: [
    'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    'M12 8v8',
    'M8 12h8',
  ],
};

/** Inline stroke icon (decorative, hidden from assistive tech). */
export function icon(name: keyof typeof ICONS | string, size = 20): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const attrs: Record<string, string> = {
    viewBox: '0 0 24 24',
    width: String(size),
    height: String(size),
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
  };
  Object.keys(attrs).forEach((k) => svg.setAttribute(k, attrs[k]));
  (ICONS[name] || []).forEach((d) => {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.appendChild(p);
  });
  return svg;
}

/** Only http(s) and same-document relative URLs are allowed (blocks `javascript:` and friends). */
export function safeUrl(url?: string): string | null {
  if (!url || !isBrowser()) {
    return null;
  }
  try {
    const u = new URL(url, window.location.href);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

export function openUrl(url?: string): void {
  const safe = safeUrl(url);
  if (!safe) {
    return;
  }
  if (new URL(safe).origin === window.location.origin) {
    window.location.assign(safe);
  } else {
    window.open(safe, '_blank', 'noopener');
  }
}

/** Image element for a notification icon, or null when the URL is unusable. */
export function img(url: string | undefined, className: string): HTMLImageElement | null {
  const src = safeUrl(url);
  if (!src) {
    return null;
  }
  const el = h('img', className);
  el.src = src;
  el.alt = '';
  el.decoding = 'async';
  return el;
}

/** Notification icon, or a bell in an accent-tinted tile when there is none. */
export function avatar(url: string | undefined, size = 22): HTMLElement {
  const i = img(url, 'vm-ico');
  if (i) {
    return i;
  }
  const tile = h('span', 'vm-ico');
  tile.appendChild(icon('bell', size));
  return tile;
}

export function reducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Plays the exit animation, then removes the element. */
export function leave(el: HTMLElement): void {
  if (reducedMotion()) {
    el.remove();
    return;
  }
  el.classList.add('vm-out');
  setTimeout(() => el.remove(), 160);
}

const FOCUSABLE =
  'button:not([disabled]),a[href],input:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Keeps Tab / Shift+Tab inside `root` (modal dialogs only). */
export function trapFocus(root: HTMLElement, e: KeyboardEvent): void {
  if (e.key !== 'Tab') {
    return;
  }
  const items = root.querySelectorAll<HTMLElement>(FOCUSABLE);
  if (!items.length) {
    return;
  }
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

export const lsGet = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const lsSet = (key: string, value: string | null): void => {
  try {
    if (value === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    /* storage disabled (private mode, quota): the widget still works, it just forgets */
  }
};

/** Reads the client's app id (public getter if present, else the field). */
export function appIdOf(client: unknown): string {
  const c = client as { getAppId?: () => string; appId?: string };
  return (typeof c.getAppId === 'function' ? c.getAppId() : c.appId) || 'default';
}

let uid = 0;
export const nextId = (prefix: string): string => `vm-${prefix}-${++uid}`;

export function relativeTime(iso: string): string {
  const t = new Date(iso).getTime();
  if (isNaN(t)) {
    return '';
  }
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) {
    return 'Just now';
  }
  if (s < 3600) {
    return `${Math.floor(s / 60)} min ago`;
  }
  if (s < 86400) {
    return `${Math.floor(s / 3600)} h ago`;
  }
  if (s < 7 * 86400) {
    return `${Math.floor(s / 86400)} d ago`;
  }
  return new Date(t).toLocaleDateString();
}
