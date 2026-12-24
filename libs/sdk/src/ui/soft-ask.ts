import type { NotificationClient } from '../client';
import type { SoftAskOptions, SoftAskResult } from '../types';
import {
  appIdOf,
  avatar,
  button,
  h,
  icon,
  isBrowser,
  leave,
  lsGet,
  lsSet,
  nextId,
  rootClass,
  trapFocus,
} from './dom';

const DAY_MS = 86400000;

/** Promise form with the legacy callback fallback (older Safari). */
function requestPermission(): Promise<NotificationPermission> {
  return new Promise((resolve) => {
    const p = Notification.requestPermission(resolve);
    if (p) {
      p.then(resolve, () => resolve(Notification.permission));
    }
  });
}

/**
 * Pre-permission banner. Resolves with the user's choice; never shows when permission is not
 * 'default' or while inside the "ask again" window. Rejects only when "Allow" was granted but
 * registering the device then failed (a real integration error the caller should see).
 */
export async function showSoftAsk(
  client: NotificationClient,
  options: SoftAskOptions = {}
): Promise<SoftAskResult> {
  if (!isBrowser()) {
    return 'unsupported';
  }
  const state = client.getPermissionState();
  if (state !== 'default') {
    return state;
  }

  const key = `vibe-message:soft-ask:${appIdOf(client)}`;
  const last = Number(lsGet(key)) || 0;
  const days = options.askAgainAfterDays ?? 7;
  if (last && Date.now() - last < days * DAY_MS) {
    return 'later';
  }

  return new Promise<SoftAskResult>((resolve, reject) => {
    const position = options.position || 'top';
    const modal = position === 'center';
    const layer = h(
      'div',
      rootClass(options.theme, `vm-layer vm-${position}${modal ? ' vm-modal' : ''}`)
    );
    const card = h('div', 'vm-card vm-ask');
    const titleId = nextId('ask-title');
    const msgId = nextId('ask-msg');
    card.setAttribute('role', modal ? 'alertdialog' : 'dialog');
    card.setAttribute('aria-labelledby', titleId);
    card.setAttribute('aria-describedby', msgId);
    if (modal) {
      card.setAttribute('aria-modal', 'true');
    }

    const ico = avatar(options.icon);
    const body = h('div', 'vm-body');
    const title = h('h2', 'vm-title', options.title || 'Stay in the loop');
    title.id = titleId;
    const msg = h(
      'p',
      'vm-desc',
      options.message || 'Turn on notifications to hear about updates as they happen.'
    );
    msg.id = msgId;
    const actions = h('div', 'vm-actions');
    const later = button('vm-btn', options.laterText || 'Not now');
    const allow = button('vm-btn vm-primary', options.allowText || 'Allow notifications');
    const close = button('vm-x', undefined, 'Close');
    close.appendChild(icon('close', 18));
    actions.append(later, allow);
    body.append(title, msg, actions);
    card.append(ico, body, close);
    layer.appendChild(card);

    const previous = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finish('dismissed');
      } else if (modal) {
        trapFocus(card, e);
      }
    };

    let done = false;
    function finish(result: SoftAskResult, error?: unknown) {
      if (done) {
        return;
      }
      done = true;
      document.removeEventListener('keydown', onKey, true);
      leave(layer);
      if (result !== 'granted' && result !== 'denied') {
        lsSet(key, String(Date.now()));
      }
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) {
        previous.focus();
      }
      if (error) {
        reject(error);
      } else {
        resolve(result);
      }
    }

    later.onclick = () => finish('later');
    close.onclick = () => finish('dismissed');
    allow.onclick = () => {
      allow.disabled = later.disabled = true;
      // Ask inside the click handler so Safari keeps the user gesture; registerDevice then
      // finds permission already granted and skips its own prompt.
      requestPermission().then(async (permission) => {
        if (permission !== 'granted') {
          finish(permission === 'denied' ? 'denied' : 'dismissed');
          return;
        }
        if (!options.externalUserId) {
          finish('granted');
          return;
        }
        try {
          await client.registerDevice({
            externalUserId: options.externalUserId,
            serviceWorkerPath: options.serviceWorkerPath,
          });
          finish('granted');
        } catch (err) {
          finish('granted', err);
        }
      });
    };

    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(layer);
    later.focus();
  });
}
