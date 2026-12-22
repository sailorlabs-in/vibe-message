import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface ResponseEnvelope<T> {
  success: true;
  data: T;
  timestamp: string;
}

/**
 * Normalises successful responses without breaking existing clients:
 *
 * - a handler result that is already an envelope (an object with a boolean
 *   `success` key, e.g. `{ success: true, data }` or `{ success, message }`)
 *   is passed through unchanged, so it is never double-wrapped;
 * - anything else is wrapped as `{ success: true, data, timestamp }`.
 *
 * Keys listed in `redactKeys` (e.g. `password_hash`) are removed from the
 * payload at any depth, as a backstop so a secret column can never reach a
 * client even when a handler returns a raw entity.
 */
@Injectable()
export class ResponseInterceptor<T = unknown> implements NestInterceptor<T, unknown> {
  private readonly redactKeys: ReadonlySet<string>;

  constructor(redactKeys: readonly string[] = []) {
    this.redactKeys = new Set(redactKeys);
  }

  intercept(_context: ExecutionContext, next: CallHandler<T>): Observable<unknown> {
    return next.handle().pipe(
      map((data: T) => {
        const clean =
          this.redactKeys.size > 0 ? (redact(data, this.redactKeys, new WeakMap()) as T) : data;
        if (isEnvelope(clean)) {
          return clean;
        }
        const envelope: ResponseEnvelope<T> = {
          success: true,
          data: clean,
          timestamp: new Date().toISOString(),
        };
        return envelope;
      })
    );
  }
}

function isEnvelope(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { success?: unknown }).success === 'boolean'
  );
}

function redact(
  value: unknown,
  keys: ReadonlySet<string>,
  seen: WeakMap<object, unknown>
): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date || ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
    return value;
  }
  const known = seen.get(value);
  if (known !== undefined) {
    return known;
  }
  if (Array.isArray(value)) {
    const copy: unknown[] = [];
    seen.set(value, copy);
    for (const item of value) {
      copy.push(redact(item, keys, seen));
    }
    return copy;
  }
  // Leave objects that serialize themselves (toJSON), Maps, Sets and streams alone.
  if (
    typeof (value as { toJSON?: unknown }).toJSON === 'function' ||
    typeof (value as { pipe?: unknown }).pipe === 'function' ||
    value instanceof Map ||
    value instanceof Set
  ) {
    return value;
  }
  const copy: Record<string, unknown> = {};
  seen.set(value, copy);
  for (const [key, child] of Object.entries(value)) {
    if (!keys.has(key)) {
      copy[key] = redact(child, keys, seen);
    }
  }
  return copy;
}
