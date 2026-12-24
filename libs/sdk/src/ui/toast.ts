import type { NotificationPayload, ToastOptions } from '../types';
import { avatar, button, h, icon, isBrowser, leave, rootClass } from './dom';

const POS = { 'top-right': 'tr', 'top-left': 'tl', 'bottom-right': 'br', 'bottom-left': 'bl' };
const MAX_VISIBLE = 4;

function stack(position: keyof typeof POS): HTMLElement {
  const id = `vm-toasts-${POS[position]}`;
  let el = document.getElementById(id);
  if (!el) {
    el = h('div', `vm-toasts vm-${POS[position]}`);
    el.id = id;
    el.setAttribute('role', 'region');
    el.setAttribute('aria-label', 'Notifications');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  return el;
}

/** In-page toast for a foreground push. Clicking it calls `onClick` and closes it. */
export function showForegroundToast(
  payload: NotificationPayload,
  options: ToastOptions = {},
  onClick?: () => void
): void {
  if (!isBrowser() || !payload || !document.body) {
    return;
  }
  const position = options.position && POS[options.position] ? options.position : 'top-right';
  const duration = options.duration ?? 6000;
  const container = stack(position);
  const bottom = position.indexOf('bottom') === 0;

  const toast = h('div', rootClass(options.theme, 'vm-card vm-toast'));
  const main = button('vm-toast-main');
  const text = h('span', 'vm-body');
  text.appendChild(h('strong', 'vm-item-title', payload.title || 'New notification'));
  if (payload.body) {
    text.appendChild(h('span', 'vm-text', payload.body));
  }
  main.append(avatar(payload.icon, 20), text);
  const close = button('vm-x', undefined, 'Dismiss notification');
  close.appendChild(icon('close', 16));
  toast.append(main, close);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const dismiss = () => {
    if (timer) {
      clearTimeout(timer);
    }
    leave(toast);
  };
  const arm = () => {
    if (duration > 0) {
      timer = setTimeout(dismiss, duration);
    }
  };
  main.onclick = () => {
    dismiss();
    if (onClick) {
      onClick();
    }
  };
  close.onclick = dismiss;
  // Hovering or focusing a toast holds it on screen.
  const hold = () => {
    if (timer) {
      clearTimeout(timer);
    }
  };
  toast.addEventListener('mouseenter', hold);
  toast.addEventListener('focusin', hold);
  toast.addEventListener('mouseleave', arm);

  if (bottom) {
    container.appendChild(toast);
  } else {
    container.insertBefore(toast, container.firstChild);
  }
  const all = container.children;
  while (all.length > MAX_VISIBLE) {
    (bottom ? all[0] : all[all.length - 1]).remove();
  }
  arm();
}
