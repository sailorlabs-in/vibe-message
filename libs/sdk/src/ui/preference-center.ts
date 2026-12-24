import type { NotificationClient } from '../client';
import type { PreferenceCenterOptions, Unmount } from '../types';
import { appIdOf, button, h, isBrowser, lsGet, lsSet, nextId, rootClass } from './dom';

const PAUSES = [1, 8, 24];

const errorText = (err: unknown, fallback: string): string =>
  err instanceof Error && err.message ? err.message : fallback;

/** Topic toggles + optional pause buttons rendered into `container`. */
export function mountPreferenceCenter(
  client: NotificationClient,
  container: HTMLElement,
  options: PreferenceCenterOptions
): Unmount {
  if (!isBrowser() || !container) {
    return () => undefined;
  }
  const appId = appIdOf(client);
  const savedKey = `vibe-message:prefs-saved:${appId}`;
  const muteKey = `vibe-message:muted-until:${appId}`;
  const categories = options.categories || [];
  let alive = true;
  let topics: string[] = [];

  const root = h('section', rootClass(options.theme, 'vm-card vm-prefs'));
  const titleId = nextId('prefs-title');
  root.setAttribute('aria-labelledby', titleId);
  const title = h('h2', 'vm-title', options.title || 'Notification preferences');
  title.id = titleId;
  const rows = h('div', 'vm-rows');
  const status = h('div', 'vm-status');
  status.setAttribute('role', 'status');
  root.append(title, rows);

  const say = (text: string, isError = false) => {
    status.textContent = text;
    status.className = `vm-status${isError ? ' vm-err' : ''}`;
  };
  const emit = () => {
    if (options.onChange) {
      options.onChange(topics.slice());
    }
  };

  const inputs: HTMLInputElement[] = categories.map((cat) => {
    const row = h('div', 'vm-row');
    const id = nextId('pref');
    const label = h('label');
    label.htmlFor = id;
    label.appendChild(h('span', 'vm-label', cat.label));
    if (cat.description) {
      label.appendChild(h('span', 'vm-desc', cat.description));
    }
    const input = h('input', 'vm-switch');
    input.type = 'checkbox';
    input.id = id;
    input.disabled = true;
    input.onchange = async () => {
      const on = input.checked;
      input.disabled = true;
      try {
        const next = on
          ? await client.subscribeToTopic(cat.topic)
          : await client.unsubscribeFromTopic(cat.topic);
        if (!alive) {
          return;
        }
        topics = next;
        lsSet(savedKey, '1');
        say('Saved');
        emit();
      } catch (err) {
        if (!alive) {
          return;
        }
        input.checked = !on;
        say(errorText(err, 'Could not save. Try again.'), true);
      } finally {
        if (alive) {
          input.disabled = false;
        }
      }
    };
    row.append(label, input);
    rows.appendChild(row);
    return input;
  });

  // ── Pause (mute) controls ──
  if (options.allowPause !== false) {
    const row = h('div', 'vm-row vm-pause');
    row.setAttribute('role', 'group');
    const groupId = nextId('pause');
    row.setAttribute('aria-labelledby', groupId);
    const label = h('span', 'vm-label', 'Pause all notifications');
    label.id = groupId;
    const pausedText = h('span', 'vm-desc');
    const chips = h('div', 'vm-chips');
    const btns = PAUSES.map((hours) =>
      button('vm-btn vm-sm', `${hours} h`, `Pause for ${hours} hours`)
    );
    const resume = button('vm-btn vm-sm', 'Resume');
    chips.append(...btns, resume);
    row.append(label, pausedText, chips);
    rows.appendChild(row);

    const render = (until: string | null) => {
      const t = until ? new Date(until).getTime() : 0;
      const paused = t > Date.now();
      lsSet(muteKey, paused ? until : null);
      pausedText.textContent = paused
        ? `Paused until ${new Date(t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`
        : '';
      resume.hidden = !paused;
    };
    const run = async (action: () => Promise<string | null>) => {
      const all = btns.concat(resume);
      all.forEach((b) => (b.disabled = true));
      try {
        const mutedUntil = await action();
        if (alive) {
          render(mutedUntil);
        }
      } catch (err) {
        if (alive) {
          say(errorText(err, 'Could not update. Try again.'), true);
        }
      } finally {
        if (alive) {
          all.forEach((b) => (b.disabled = false));
        }
      }
    };
    btns.forEach((b, i) => (b.onclick = () => run(() => client.mute(PAUSES[i]))));
    resume.onclick = () => run(() => client.unmute());
    render(lsGet(muteKey));
  }
  root.appendChild(status);
  container.appendChild(root);

  // ── Initial state ──
  say('Loading…');
  (async () => {
    try {
      topics = await client.getTopics();
      if (!alive) {
        return;
      }
      if (!lsGet(savedKey)) {
        // First visit: subscribe the defaultOn categories so the switches tell the truth.
        const missing = categories
          .filter((c) => c.defaultOn && topics.indexOf(c.topic) < 0)
          .map((c) => c.topic);
        if (missing.length) {
          topics = await client.subscribeToTopic(missing);
          if (!alive) {
            return;
          }
          emit();
        }
        lsSet(savedKey, '1');
      }
      categories.forEach((c, i) => (inputs[i].checked = topics.indexOf(c.topic) >= 0));
      inputs.forEach((i) => (i.disabled = false));
      say('');
    } catch (err) {
      if (alive) {
        say(errorText(err, 'Could not load your preferences.'), true);
      }
    }
  })();

  return () => {
    alive = false;
    root.remove();
  };
}
