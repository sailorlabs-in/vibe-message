import { SdkLimits } from '@vibe-message/shared-constants';
import type {
  NotificationPayload,
  PushDeliveryOptions,
  PushTargetsInput,
  PushUrgency,
  Subscriber,
} from '@/store/api';
import { isHttpUrl } from './PushUtils';

/** One action button row in the composer. */
export interface ActionDraft {
  /** Local list key only. */
  key: number;
  title: string;
  id: string;
  url: string;
}

/** One property filter row in the composer. */
export interface PropertyDraft {
  key: number;
  name: string;
  /** Comma separated: any of these values matches. */
  value: string;
}

export type TtlChoice = 'default' | '0' | '3600' | '86400' | '604800' | 'custom';

/** Everything behind the composer's "Advanced" sections. Defaults send nothing extra. */
export interface AdvancedDraft {
  actions: ActionDraft[];
  badge: string;
  tag: string;
  renotify: boolean;
  requireInteraction: boolean;
  ttl: TtlChoice;
  /** Seconds, when `ttl === 'custom'`. */
  ttlCustom: string;
  urgency: '' | PushUrgency;
  collapseKey: string;
  topics: string[];
  properties: PropertyDraft[];
}

export const emptyAdvanced = (): AdvancedDraft => ({
  actions: [],
  badge: '',
  tag: '',
  renotify: false,
  requireInteraction: false,
  ttl: 'default',
  ttlCustom: '',
  urgency: '',
  collapseKey: '',
  topics: [],
  properties: [],
});

export const TTL_OPTIONS: Array<{ value: TtlChoice; label: string }> = [
  { value: 'default', label: 'Default (4 weeks)' },
  { value: '0', label: 'Now or never (0 s)' },
  { value: '3600', label: '1 hour' },
  { value: '86400', label: '1 day' },
  { value: '604800', label: '1 week' },
  { value: 'custom', label: 'Custom' },
];

export const URGENCY_OPTIONS: Array<{ value: '' | PushUrgency; label: string }> = [
  { value: '', label: 'Normal (default)' },
  { value: 'very-low', label: 'Very low' },
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
];

/** Error keys of the advanced fields (`action-<key>-title`, `prop-<key>-name`, ...). */
export type AdvancedErrors = Record<string, string>;

export const isTopicName = (v: string) => SdkLimits.TOPIC_PATTERN.test(v);

/** Splits "a, b" into trimmed, non-empty values. */
export const splitValues = (v: string) =>
  v
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

const isUrlOrPath = (v: string) => isHttpUrl(v) || (v.startsWith('/') && !v.startsWith('//'));

/** How many advanced settings differ from the defaults, per section (for the "n set" hints). */
export function advancedCounts(d: AdvancedDraft) {
  return {
    buttons: d.actions.length,
    display: [d.badge.trim(), d.tag.trim(), d.requireInteraction].filter(Boolean).length,
    delivery: [d.ttl !== 'default', d.urgency !== '', d.collapseKey.trim()].filter(Boolean).length,
    audience: d.topics.length + d.properties.filter((p) => p.name.trim()).length,
  };
}

export interface AdvancedResult {
  errors: AdvancedErrors;
  /** Fields merged into `notification`. */
  notification: Partial<NotificationPayload>;
  /** Extra target filters (topics, properties). */
  targets: Pick<PushTargetsInput, 'topics' | 'properties'>;
  options?: PushDeliveryOptions;
}

/**
 * Validates the advanced draft with the same limits as the gateway (`SdkLimits`) and
 * builds the extra request fields. Visible-only fields are dropped for data-only pushes.
 */
export function buildAdvanced(d: AdvancedDraft, silent: boolean): AdvancedResult {
  const errors: AdvancedErrors = {};
  const notification: Partial<NotificationPayload> = {};
  const targets: AdvancedResult['targets'] = {};

  if (!silent) {
    if (d.actions.length > SdkLimits.MAX_ACTIONS) {
      errors.actions = `Browsers show at most ${SdkLimits.MAX_ACTIONS} buttons.`;
    }
    const seen = new Set<string>();
    const actions = d.actions.map((a) => {
      const title = a.title.trim();
      const id = a.id.trim();
      const url = a.url.trim();
      if (!title) {
        errors[`action-${a.key}-title`] = 'Enter the button label';
      }
      if (!id) {
        errors[`action-${a.key}-id`] = 'Enter an action id';
      } else if (!SdkLimits.ACTION_ID_PATTERN.test(id)) {
        errors[`action-${a.key}-id`] = 'Use 1–64 letters, digits, _ . : or -';
      } else if (seen.has(id)) {
        errors[`action-${a.key}-id`] = 'Each button needs its own id';
      }
      seen.add(id);
      if (url && !isUrlOrPath(url)) {
        errors[`action-${a.key}-url`] = 'Enter a full URL (https://…) or a path that starts with /';
      }
      return { action: id, title, ...(url ? { url } : {}) };
    });
    if (actions.length) {
      notification.actions = actions;
    }

    const badge = d.badge.trim();
    if (badge) {
      if (!isUrlOrPath(badge)) {
        errors.badge = 'Enter a full URL (https://…) or a path that starts with /';
      }
      notification.badge = badge;
    }
    const tag = d.tag.trim();
    if (tag) {
      notification.tag = tag;
      if (d.renotify) {
        notification.renotify = true;
      }
    }
    if (d.requireInteraction) {
      notification.requireInteraction = true;
    }
  }

  const options: PushDeliveryOptions = {};
  if (d.ttl === 'custom') {
    const raw = d.ttlCustom.trim();
    const n = Number(raw);
    if (!raw || !Number.isInteger(n) || n < 0 || n > SdkLimits.MAX_TTL_SECONDS) {
      errors.ttl = `Enter whole seconds from 0 to ${SdkLimits.MAX_TTL_SECONDS.toLocaleString()} (4 weeks)`;
    } else {
      options.ttl = n;
    }
  } else if (d.ttl !== 'default') {
    options.ttl = Number(d.ttl);
  }
  if (d.urgency) {
    options.urgency = d.urgency;
  }
  const collapseKey = d.collapseKey.trim();
  if (collapseKey) {
    if (!SdkLimits.COLLAPSE_KEY_PATTERN.test(collapseKey)) {
      errors.collapseKey = 'Use 1–32 letters, digits, _ or -';
    }
    options.collapseKey = collapseKey;
  }

  if (d.topics.length > SdkLimits.MAX_TOPICS_PER_REQUEST) {
    errors.topics = `Pick at most ${SdkLimits.MAX_TOPICS_PER_REQUEST} topics`;
  } else if (d.topics.some((t) => !isTopicName(t))) {
    errors.topics = 'Topic names use 1–64 letters, digits, _ . ~ % or -';
  }
  if (d.topics.length) {
    targets.topics = d.topics;
  }

  const rows = d.properties.filter((p) => p.name.trim() || p.value.trim());
  if (rows.length > SdkLimits.MAX_PROPERTIES_PER_DEVICE) {
    errors.properties = `Use at most ${SdkLimits.MAX_PROPERTIES_PER_DEVICE} property filters`;
  }
  const properties: NonNullable<PushTargetsInput['properties']> = {};
  rows.forEach((p) => {
    const name = p.name.trim();
    const values = splitValues(p.value);
    if (!SdkLimits.PROPERTY_KEY_PATTERN.test(name)) {
      errors[`prop-${p.key}-name`] = name
        ? 'Use 1–64 letters, digits, _ . or -'
        : 'Enter the property name';
    } else if (name in properties) {
      errors[`prop-${p.key}-name`] = 'This property is already filtered';
    }
    if (values.length === 0) {
      errors[`prop-${p.key}-value`] = 'Enter a value';
    } else if (values.some((v) => v.length > SdkLimits.MAX_PROPERTY_STRING_LENGTH)) {
      errors[`prop-${p.key}-value`] =
        `Values are at most ${SdkLimits.MAX_PROPERTY_STRING_LENGTH} characters`;
    }
    properties[name] = values.length === 1 ? values[0] : values;
  });
  if (rows.length) {
    targets.properties = properties;
  }

  return {
    errors,
    notification,
    targets,
    options: Object.keys(options).length ? options : undefined,
  };
}

/**
 * Same AND semantics as the worker: any of the user ids, any of the topics, every
 * property (an array means any of its values; compared as text).
 */
export function matchesAudience(
  device: Subscriber,
  userIds: Set<string> | null,
  topics: string[],
  properties: PropertyDraft[]
): boolean {
  if (userIds && !userIds.has(device.external_user_id)) {
    return false;
  }
  if (topics.length) {
    const own = new Set(device.topics ?? []);
    if (!topics.some((t) => own.has(t))) {
      return false;
    }
  }
  for (const p of properties) {
    const name = p.name.trim();
    const values = splitValues(p.value);
    if (!name || values.length === 0) {
      continue;
    }
    const actual = device.properties?.[name];
    if (actual === undefined || actual === null || !values.includes(String(actual))) {
      return false;
    }
  }
  return true;
}
