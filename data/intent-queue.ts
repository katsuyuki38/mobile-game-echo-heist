// Intent queue skeleton (SQLite-backed stub). Wire DB ops and HTTP client in real code.

type IntentType = "start_heist" | "end_heist" | "trap_set" | "ads_reward" | "telemetry_batch";

interface IntentRow {
  id: string;
  type: IntentType;
  payload: unknown; // encrypted JSON blob expected in real impl
  stateVersion?: string;
  idempotencyKey?: string;
  priority: number; // higher first
  status: "queued" | "sending" | "failed";
  attempts: number;
  createdAt: number;
  updatedAt: number;
  checksum?: string;
  lastError?: string;
}

interface HttpError extends Error {
  code?: number;
  retryable?: boolean;
}

interface IntentStore {
  next(): Promise<IntentRow | null>;
  insert(row: IntentRow): Promise<void>;
  update(id: string, patch: Partial<IntentRow>): Promise<void>;
  delete(id: string): Promise<void>;
}

interface IntentSender {
  send(intent: IntentRow): Promise<{ snapshot?: unknown }>;
}

class IntentQueue {
  constructor(private store: IntentStore, private sender: IntentSender) {}

  async enqueue(row: IntentRow) {
    await this.store.insert({ ...row, status: "queued", attempts: 0, updatedAt: row.createdAt });
    this.tick();
  }

  async tick() {
    const intent = await this.store.next();
    if (!intent) return;

    await this.store.update(intent.id, { status: "sending", updatedAt: Date.now() });

    try {
      const resp = await this.sender.send(intent);
      if (resp.snapshot) this.saveSnapshot(resp.snapshot);
      await this.store.delete(intent.id);
      this.tick();
    } catch (err) {
      await this.onError(intent, err as HttpError);
    }
  }

  private async onError(intent: IntentRow, err: HttpError) {
    if (err.code === 401) {
      this.triggerReauth();
      return;
    }
    if (err.code === 409) {
      await this.refreshSnapshot();
      return this.retryOnce(intent);
    }
    if (err.retryable || err.code === 429 || (err.code ?? 0) >= 500) {
      return this.scheduleRetry(intent.type);
    }

    await this.store.update(intent.id, {
      status: "failed",
      attempts: intent.attempts + 1,
      lastError: err.message,
      updatedAt: Date.now(),
    });
  }

  private async retryOnce(intent: IntentRow) {
    try {
      const resp = await this.sender.send(intent);
      if (resp.snapshot) this.saveSnapshot(resp.snapshot);
      await this.store.delete(intent.id);
      this.tick();
    } catch (err) {
      await this.store.update(intent.id, {
        status: "failed",
        attempts: intent.attempts + 1,
        lastError: (err as Error).message,
        updatedAt: Date.now(),
      });
    }
  }

  private scheduleRetry(type: IntentType) {
    const delay = this.backoff(type);
    setTimeout(() => this.tick(), delay);
  }

  // TODO: wire actual snapshot handling, auth, backoff, signing
  private saveSnapshot(_snapshot: unknown) {}
  private async refreshSnapshot() {}
  private triggerReauth() {}
  private backoff(_type: IntentType) { return 1000; }
}

export { IntentQueue, IntentType, IntentRow, IntentStore, IntentSender };
