/**
 * Error thrown by SDK calls that reach the Vibe Message gateway.
 * `code` is the gateway's `errorCode` (for example `app.not-found`), `status` the HTTP status.
 */
export class VibeMessageError extends Error {
  readonly code?: string;
  readonly status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = 'VibeMessageError';
    this.code = code;
    this.status = status;
    // Keep `instanceof` working when the SDK is compiled down to ES5 by a consumer's bundler.
    Object.setPrototypeOf(this, VibeMessageError.prototype);
  }
}
