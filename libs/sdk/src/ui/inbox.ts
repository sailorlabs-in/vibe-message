import type { NotificationClient } from '../client';
import type { InboxItem, InboxWidgetOptions, Unmount } from '../types';
import { button, h, icon, img, isBrowser, nextId, openUrl, relativeTime, rootClass } from './dom';

/** Bell button with unread badge and a popover list of inbox items. */
export function mountInbox(
  client: NotificationClient,
  container: HTMLElement,
  options: InboxWidgetOptions
): Unmount {
  if (!isBrowser() || !container) {
    return () => undefined;
  }
  const auth = { userHash: options.userHash, externalUserId: options.externalUserId };
  const pollMs = options.pollInterval ?? 60000;
  const heading = options.title || 'Notifications';
  let items: InboxItem[] = [];
  let unread = 0;
  let state: 'loading' | 'ready' | 'error' = 'loading';
  let alive = true;
  let open = false;
  let timer: ReturnType<typeof setInterval> | undefined;
  let lastSig = '';

  const wrap = h('div', 'vm-inbox');
  rootClass(options.theme, ''); // injects the stylesheet
  const bell = button('vm-bell');
  bell.appendChild(icon('bell', 22));
  const badge = h('span', 'vm-badge');
  badge.setAttribute('aria-hidden', 'true');
  bell.appendChild(badge);

  const pop = h('div', rootClass(options.theme, 'vm-card vm-pop'));
  const popId = nextId('inbox');
  const titleId = nextId('inbox-title');
  pop.id = popId;
  pop.hidden = true;
  pop.tabIndex = -1;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-labelledby', titleId);
  bell.setAttribute('aria-haspopup', 'dialog');
  bell.setAttribute('aria-controls', popId);
  bell.setAttribute('aria-expanded', 'false');

  const head = h('div', 'vm-head');
  const title = h('h2', 'vm-title', heading);
  title.id = titleId;
  const markAll = button('vm-link', 'Mark all read');
  head.append(title, markAll);
  const content = h('div', 'vm-list');
  content.setAttribute('aria-live', 'polite');
  pop.append(head, content);
  wrap.append(bell, pop);
  container.appendChild(wrap);

  function renderBadge() {
    badge.textContent = unread > 99 ? '99+' : String(unread);
    badge.hidden = unread === 0;
    bell.setAttribute('aria-label', unread ? `${heading}, ${unread} unread` : heading);
    markAll.disabled = unread === 0;
  }

  function renderList() {
    content.textContent = '';
    if (state !== 'ready' || !items.length) {
      const msg = h(
        'div',
        `vm-empty${state === 'error' ? ' vm-err' : ''}`,
        state === 'loading'
          ? 'Loading…'
          : state === 'error'
            ? 'Could not load notifications.'
            : options.emptyText || "You're all caught up."
      );
      if (state === 'error') {
        const retry = button('vm-link', 'Try again');
        retry.onclick = () => load(true);
        msg.append(h('br'), retry);
      }
      content.appendChild(msg);
      return;
    }
    const ul = h('ul');
    items.forEach((item) => {
      const li = h('li');
      const row = button(`vm-item${item.readAt ? ' vm-read' : ''}`);
      const body = h('span', 'vm-body');
      body.appendChild(h('span', 'vm-item-title', item.title));
      if (item.body) {
        body.appendChild(h('span', 'vm-text', item.body));
      }
      const time = h('time', 'vm-time', relativeTime(item.createdAt));
      time.dateTime = item.createdAt;
      body.appendChild(time);
      const dot = h('span', 'vm-dot');
      if (!item.readAt) {
        dot.setAttribute('role', 'img');
        dot.setAttribute('aria-label', 'Unread');
      }
      const pic = img(item.icon, 'vm-ico');
      row.append(dot);
      if (pic) {
        row.append(pic);
      }
      row.append(body);
      row.onclick = () => select(item);
      li.appendChild(row);
      ul.appendChild(li);
    });
    content.appendChild(ul);
  }

  async function load(showLoading = false) {
    if (showLoading) {
      state = 'loading';
      renderList();
    }
    try {
      const page = await client.getInbox({ ...auth, limit: 20 });
      if (!alive) {
        return;
      }
      const sig = JSON.stringify(page);
      // Unchanged poll: keep the DOM (and the keyboard focus inside it) as it is.
      if (sig === lastSig && state === 'ready') {
        return;
      }
      lastSig = sig;
      items = page.items || [];
      unread = page.unreadCount || 0;
      state = 'ready';
    } catch {
      if (!alive) {
        return;
      }
      // Keep showing the last good list on a failed background poll.
      if (state !== 'ready') {
        state = 'error';
      }
    }
    renderBadge();
    renderList();
  }

  async function markRead(ids?: number[]) {
    const now = new Date().toISOString();
    items.forEach((i) => {
      if (!i.readAt && (!ids || ids.indexOf(i.notificationId) >= 0)) {
        i.readAt = now;
      }
    });
    unread = ids ? Math.max(0, unread - ids.length) : 0;
    lastSig = '';
    renderBadge();
    renderList();
    try {
      const res = await client.markInboxRead(ids ? { ...auth, notificationIds: ids } : auth);
      if (alive) {
        unread = res.unreadCount;
        renderBadge();
      }
    } catch {
      if (alive) {
        load();
      } // resync with the server
    }
  }

  function select(item: InboxItem) {
    if (!item.readAt) {
      markRead([item.notificationId]);
    }
    if (options.onItemClick) {
      options.onItemClick(item);
    } else {
      openUrl(item.click_action);
    }
  }

  function setOpen(next: boolean) {
    open = next;
    pop.hidden = !next;
    bell.setAttribute('aria-expanded', String(next));
    if (!next) {
      return;
    }
    pop.classList.remove('vm-left');
    if (pop.getBoundingClientRect().left < 8) {
      pop.classList.add('vm-left');
    }
    load(state !== 'ready');
    ((pop.querySelector('.vm-item') as HTMLElement | null) || pop).focus();
  }

  bell.onclick = () => setOpen(!open);
  markAll.onclick = () => markRead();
  const onDocPointer = (e: Event) => {
    if (open && !wrap.contains(e.target as Node)) {
      setOpen(false);
    }
  };
  const onKey = (e: KeyboardEvent) => {
    if (open && e.key === 'Escape') {
      setOpen(false);
      bell.focus();
    }
  };
  const onVisible = () => {
    if (!document.hidden) {
      load();
    }
  };
  document.addEventListener('pointerdown', onDocPointer);
  document.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisible);
  if (pollMs > 0) {
    timer = setInterval(() => {
      if (!document.hidden) {
        load();
      }
    }, pollMs);
  }

  renderBadge();
  load(true);

  return () => {
    alive = false;
    if (timer) {
      clearInterval(timer);
    }
    document.removeEventListener('pointerdown', onDocPointer);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('visibilitychange', onVisible);
    wrap.remove();
  };
}
