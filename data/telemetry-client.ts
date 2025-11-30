// Telemetry client skeleton with batching, backoff, and signing hooks.

type Event = { e: string; v: number; ts: number; payload: Record<string, any> };

interface Queue {
  push(ev: Event): void;
  take(opts: { maxEvents: number; maxBytes: number }): Event[];
  drop(count: number): void;
  bytes(): number;
  dropOldest(): void;
  peekRaw(): Uint8Array;
}

interface HttpError extends Error {
  code?: number;
  retryable?: boolean;
}

export class TelemetryClient {
  constructor(private queue: Queue) {}

  private timer?: ReturnType<typeof setTimeout>;
  private backoffMs = 1000;
  private dropLimitMs = 24 * 60 * 60 * 1000;
  private attempts = 0;

  enqueue(ev: Event) {
    this.queue.push(ev);
    if (this.isP0(ev) && this.online()) this.flush();
  }

  flush() {
    const batch = this.queue.take({ maxEvents: 50, maxBytes: 32 * 1024 });
    if (!batch.length) return;

    post("/telemetry/batch", batch, {
      headers: this.headers(),
      sign: true,
    })
      .then(() => {
        this.queue.drop(batch.length);
        this.resetBackoff();
        this.attempts = 0;
        this.schedule();
      })
      .catch((err) => this.handleError(err as HttpError));
  }

  private schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 10_000);
  }

  private handleError(err: HttpError) {
    if (err.code === 401) return this.triggerReauth();
    if (err.code === 403) return this.pauseOnForbidden();
    if (err.retryable || err.code === 429 || (err.code ?? 0) >= 500) return this.retry();
    this.markDropped(err);
  }

  private retry() {
    this.attempts += 1;
    if (this.attempts >= 10) return this.dropOldest("attempts_exceeded");

    const delay = this.nextBackoff();
    setTimeout(() => this.flush(), delay);
  }

  private nextBackoff() {
    const d = this.backoffMs;
    this.backoffMs = Math.min(this.backoffMs * 2, 30_000);
    return d + Math.floor(Math.random() * 250);
  }

  private resetBackoff() {
    this.backoffMs = 1000;
  }

  private headers() {
    return {
      "X-App-Build": buildId,
      "X-Device": `${deviceModel}/${osVersion}`,
      "X-Flags-Version": flagsVersion,
      "X-Signature": this.signBatch(this.queue.peekRaw()),
    };
  }

  private signBatch(raw: Uint8Array): string {
    const secret = getKeyFromKeystore();
    const digest = hmacSha256(raw, secret);
    return base64url(digest);
  }

  // Stubs to implement in app code
  private online() { return true; }
  private isP0(_ev: Event) { return true; }
  private triggerReauth() {}
  private pauseOnForbidden() {}
  private markDropped(_err: HttpError) {}

  private dropOldest(reason: string) {
    if (this.queue.bytes() === 0) return;
    this.queue.dropOldest();
    this.markDropped({ message: reason });
  }
}

// External HTTP client stub
function post(_url: string, _body: unknown, _opts: unknown): Promise<void> {
  return Promise.resolve();
}

// External crypto stubs
function getKeyFromKeystore(): Uint8Array { return new Uint8Array(); }
function hmacSha256(_raw: Uint8Array, _key: Uint8Array): Uint8Array { return new Uint8Array(); }
function base64url(_raw: Uint8Array): string { return ""; }
declare const buildId: string;
declare const deviceModel: string;
declare const osVersion: string;
declare const flagsVersion: string;
