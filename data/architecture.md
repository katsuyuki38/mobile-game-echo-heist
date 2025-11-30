# Backend/data architecture for the mobile game (Echo Heist)

## Services
- Auth & profile: account linking, device fingerprint; store control prefs and accessibility flags.
- Progression & inventory: tiers, mastery tracks, gadgets/traps, credits/chips/tickets; server is authoritative.
- Heist session: entry/exit, timer state, mutator seed, loot calculation; issues rewards only after validation.
- Ghost & trap service: store last attack path as compressed replay; validate trap coords/types against layout; distribute to attackers.
- Crew: membership, shared trap templates, crew milestones, weekend events.
- Payments/IAP: purchases, restore, server receipt validation; ads reward service with anti-duplication tokens.
- Telemetry & anti-cheat: replay integrity checksums, clock skew detection, anomaly scoring; event pipeline for gameplay/economy/social.
- Config/flags: live tuning for guard speed, timers, reward multipliers, drop tables, mutators.

## Client data model
- Cached state: profile, inventory, tickets, last runs, crew info, feature flags; signed snapshots with version.
- Offline tolerance: queue intent-based actions (start_heist, end_heist, place_trap, claim_reward) with idempotency keys; replay when online.
- Replay capture: record compressed input/positions; sign with monotonic timestamp and device nonce; include timing deltas for validation.

### Online/Offline policy
- Start heist: require network to obtain session_id/timer cap; cannot start offline (avoid ghost-only runs).
- In-run: if network drops, keep local capture; auto-pause after 5s drift. On resume, send delta; if expired, mark session invalid without rewards.
- End heist: if offline, stash replay+summary in encrypted queue; no provisional rewards shown. Retry with backoff until receipt arrives.
- Trap set: require network; if unavailable, keep prior defense active and queue new traps to apply later with layout/version recheck.
- Flags/config: short-lived cache; stale flags tolerated for UI but not for rewards—server authoritative on heist end.

### Sync sequences (text)
1) Start heist
   - Client → POST /heist/start (state_version) → Server returns session_id, timer_cap, flags.
   - Client caches session_id and flags_version; starts capture.

2) End heist (online)
   - Client captures replay → POST /heist/end (replay_blob, summary, idempotency_key, state_version).
   - Server re-simulates → returns receipt (rewards, new state_version, tickets), flags_version.
   - Client updates state, shows rewards, logs reward_issue event.

3) End heist (offline)
   - Client captures replay, enqueues payload encrypted with idempotency_key; shows "pending" without amounts.
   - Background/next online: send queued heist_end. On success, apply receipt and clear queue; if mismatch, mark session invalid and refund ticket if applicable.

4) Trap set
   - Client POST /trap/set (traps, replay_checksum, layout_version, state_version).
   - Server validates tiles/counts/layout → returns applied traps and new state_version.
   - If offline, defer; prior defense stays active.

5) Flags/config refresh
   - On app start and after any mutating call, server may return flags_version/expires_at; client refreshes when expired or on mismatch.

### Sync implementation notes (client)
- Intent queue: persist FIFO entries with {type, payload, state_version, idempotency_key, created_at}. Types: start_heist, end_heist, trap_set, ads_reward, telemetry_batch.
- State machine per intent: queued → sending → acked → done; on fatal error mark failed with reason.
- Backoff per intent type; max retries per 24h. On 409 (version mismatch), refetch snapshot then retry once. On 401, force reauth and halt queue.
- Idempotency: reuse idempotency_key on retries; server must treat duplicates as no-op but return latest receipt/state_version.
- Ordering: keep heist_end ahead of trap_set for same session_id. Telemetry batches can bypass ordering but respect size limits.
- Storage limits: cap queue size (e.g., 100 intents); drop oldest non-critical (telemetry P1/P2) first, never drop heist_end without marking failed+notifying user.

### Sync client pseudo (intent queue)
```pseudo
queue = persistent_queue(max_items=100)

function enqueue(intent):
  queue.push(intent)
  if online(): process_queue()

function process_queue():
  if queue.empty(): return
  intent = queue.peek()
  if should_block(intent): return  # e.g., needs auth

  resp = send(intent)
  if resp.success:
    queue.drop(intent)
    reset_backoff(intent.type)
    if resp.new_snapshot: save_snapshot(resp.new_snapshot)
    process_queue()  # tail recurse
  else:
    handle_error(intent, resp)

function handle_error(intent, resp):
  if resp.code == 401: trigger_reauth(); return
  if resp.code == 409: refresh_snapshot(); retry_once(intent); return
  if resp.retryable: schedule_retry(intent.type)
  else: mark_failed(intent, resp.error)

function schedule_retry(type):
  delay = backoff(type)
  timer.after(delay, process_queue)

function retry_once(intent):
  resp = send(intent)
  if resp.success: queue.drop(intent)
  else: mark_failed(intent, resp.error)
```

#### Intent storage options
- SQLite table `intent_queue`: columns (id PK, type TEXT, payload BLOB, state_version TEXT, idempotency_key TEXT, priority INT, status TEXT, attempts INT, created_at INT, updated_at INT). Index on status/priority/created_at.
- Flat-file JSON (per intent) + index file: simple but slower; ensure atomic writes (fsync) and checksum to detect corruption.
- Encryption at rest: OS keystore-backed key to encrypt payload BLOB/JSON; rotate key with app updates; include version to migrate.
- Integrity: store checksum per intent to detect partial writes; on corruption, drop intent and log fatal.

```sql
-- SQLite schema example
CREATE TABLE intent_queue (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  payload BLOB NOT NULL,
  state_version TEXT,
  idempotency_key TEXT,
  priority INTEGER DEFAULT 0,
  status TEXT NOT NULL,
  attempts INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  checksum TEXT NOT NULL,
  last_error TEXT
);
CREATE INDEX idx_intent_status_priority_created ON intent_queue(status, priority DESC, created_at ASC);
```

### Intent queue skeleton (TS-like, SQLite-backed)
```ts
type IntentType = "start_heist" | "end_heist" | "trap_set" | "ads_reward" | "telemetry_batch";

type IntentRow = {
  id: string;
  type: IntentType;
  payload: Uint8Array; // encrypted JSON
  state_version: string;
  idempotency_key: string;
  priority: number;
  status: "queued" | "sending" | "failed";
  attempts: number;
  created_at: number;
  updated_at: number;
  checksum: string;
};

class IntentQueue {
  db = openDB("intent_queue.db");

  enqueue(intent: Omit<IntentRow, "status" | "attempts" | "updated_at">) {
    this.db.insert({
      ...intent,
      status: "queued",
      attempts: 0,
      updated_at: intent.created_at,
      checksum: sha256(intent.payload),
    });
  }

  next(): IntentRow | null {
    return this.db.selectOne(
      "SELECT * FROM intent_queue WHERE status='queued' ORDER BY priority DESC, created_at ASC LIMIT 1"
    );
  }

  markSending(id: string) {
    this.db.update("intent_queue", { status: "sending", updated_at: now() }, { id });
  }

  markDone(id: string) {
    this.db.delete("intent_queue", { id });
  }

  markFailed(id: string, error: string) {
    this.db.update(
      "intent_queue",
      { status: "failed", attempts: sql("attempts+1"), updated_at: now(), last_error: error },
      { id }
    );
  }
}

class IntentProcessor {
  queue = new IntentQueue();

  tick() {
    const intent = this.queue.next();
    if (!intent) return;
    if (this.shouldBlock(intent)) return; // auth needed, etc.

    this.queue.markSending(intent.id);
    this.send(intent)
      .then((resp) => this.onSuccess(intent, resp))
      .catch((err) => this.onError(intent, err));
  }

  async send(intent: IntentRow) {
    switch (intent.type) {
      case "start_heist":
        return post("/v1/heist/start", intent.payload, { headers: this.commonHeaders() });
      case "end_heist":
        return post("/v1/heist/end", intent.payload, { headers: this.commonHeaders(), sign: true });
      case "trap_set":
        return post("/v1/trap/set", intent.payload, { headers: this.commonHeaders(), sign: true });
      case "ads_reward":
        return post("/v1/ads/reward", intent.payload, { headers: this.commonHeaders() });
      case "telemetry_batch":
        return post("/telemetry/batch", intent.payload, { headers: this.telemetryHeaders(), sign: true });
    }
  }

  commonHeaders() {
    return {
      "X-App-Build": buildId,
      "X-State-Version": currentStateVersion(),
      "X-Device": `${deviceModel}/${osVersion}`,
      "X-Flags-Version": flagsVersion,
    };
  }

  telemetryHeaders() {
    return {
      ...this.commonHeaders(),
      "X-Telemetry-Signature": signBatch(peekTelemetryRaw()),
    };
  }

  onSuccess(intent: IntentRow, resp: any) {
    if (resp.snapshot) saveSnapshot(resp.snapshot);
    this.queue.markDone(intent.id);
    this.tick();
  }

  onError(intent: IntentRow, err: HttpError) {
    if (err.code === 401) { triggerReauth(); return; }
    if (err.code === 409) { refreshSnapshot(); return this.retryOnce(intent); }
    if (err.retryable) return this.scheduleRetry(intent.type);
    this.queue.markFailed(intent.id, err.message);
  }

  retryOnce(intent: IntentRow) {
    this.send(intent)
      .then((resp) => this.onSuccess(intent, resp))
      .catch((err) => this.queue.markFailed(intent.id, err.message));
  }

  scheduleRetry(type: IntentType) {
    const delay = backoff(type);
    setTimeout(() => this.tick(), delay);
  }
}
```

#### Intent persistence sketch
```json
// queue entry example (end_heist)
{
  "id": "q_123",
  "type": "end_heist",
  "session_id": "s_abc",
  "payload": { "replay_blob": "...", "summary": {...} },
  "state_version": "p_42",
  "idempotency_key": "k_end_1",
  "priority": "P0",
  "status": "queued",
  "created_at": 1710002000,
  "attempts": 0,
  "last_error": null
}
```

#### Error surface (user-facing)
- start_heist: オフライン時は「接続が必要です」トーストのみ、チケット消費はされない。
- end_heist: 送信待ちの場合は「報酬は接続後に付与されます」と結果画面に表示。失敗してドロップした場合のみ明示のエラーを出し、サポートコードを記録。
- trap_set: オフライン時は前回防衛を維持し、「再接続後に適用」と表示。適用失敗は再生不可なら前回防衛にロールバック。
- ads_reward: 失敗時は「報酬未付与」表示し自動再試行、上限回数超過で諦めメッセージ。

### Server error mapping (draft)
- 400: validation_error — show inline hint; do not retry automatically.
- 401: auth_required — force reauth, halt queue; resume after auth.
- 403: forbidden/cheat_suspected — block flow, show support code; log integrity flag.
- 404: session_not_found — invalidate local session, refund ticket if consumed; prompt restart.
- 409: version_mismatch — fetch snapshot, retry once with new state_version.
- 429: rate_limited — backoff and retry; show lightweight toast if user-facing.
- 5xx: server_error — backoff and retry (bounded); user sees generic retry toast only after several failures.

### Telemetry send policy (draft)
- Batch: up to 50 events or 32KB; flush on background, session end, or every 10s.
- Ordering: maintain per-session ordering; non-session events can coalesce.
- Retry: exponential backoff (1s,2s,4s,8s, max 30s) with jitter; drop after 10 attempts or 24h, count drops.
- Offline: queue encrypted batches on device (cap ~1MB); drop oldest when full and emit drop counter on next connect.
- Priority: P0 flush immediately on regain; P1/P2 wait for batch/interval.
- Security: TLS; include build_id/device in headers; sign batches if feasible.
- Privacy: opt-out flag respected; honor OS tracking limits.

### Telemetry client pseudo
```pseudo
queue = persistent_queue(cap=1MB)

function enqueue(event):
  queue.push(event)
  if is_P0(event) and online(): flush_now()

function flush_now():
  batch = queue.take(limit_events=50, limit_bytes=32KB)
  if batch.empty(): return
  resp = post_json("/telemetry/batch", batch)
  if resp.success:
    queue.drop(batch)
    reset_backoff()
  else:
    schedule_retry()

function schedule_retry():
  delay = next_backoff_with_jitter()
  timer.after(delay, flush_now)

on_app_background or session_end or interval_10s:
  flush_now()

on_network_regain:
  flush_now()  # P0 will be at head if enqueued

queue_eviction:
  while queue.bytes > 1MB: queue.drop_oldest(); emit_drop_counter()
```

### Telemetry client sample (TS-like skeleton)
```ts
type Event = { e: string; v: number; ts: number; payload: Record<string, any> };

class Telemetry {
  queue = new PersistentQueue<Event>({ maxBytes: 1_000_000 });
  timer?: ReturnType<typeof setTimeout>;

  enqueue(ev: Event) {
    this.queue.push(ev);
    if (isP0(ev) && online()) this.flush();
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
        this.schedule();
      })
      .catch((err) => this.handleError(err));
  }

  schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 10_000);
  }

  handleError(err: HttpError) {
    if (err.retryable) this.retryWithBackoff();
    else this.markDropped(err);
  }

  retryWithBackoff() {
    const delay = this.nextBackoff();
    setTimeout(() => this.flush(), delay);
  }

  onBackground() { this.flush(); }
  onForeground() { if (online()) this.flush(); }
  onNetworkRegain() { this.flush(); }

  headers() {
    return {
      "X-App-Build": buildId,
      "X-Device": `${deviceModel}/${osVersion}`,
      "X-Flags-Version": flagsVersion,
      "X-Signature": signBatch(this.queue.peekRaw()),
    };
  }
}
```

#### Telemetry signing (example)
```ts
function signBatch(raw: Uint8Array): string {
  const secret = getKeyFromKeystore();
  const digest = hmacSha256(raw, secret);
  return base64url(digest);
}
```
- Sign over raw batch bytes; include build_id and timestamp inside the batch to avoid replay.
- Rotate key per install or per app version; store keyid to allow server to choose verifier.

### Telemetry error handling (client/server contract)
- Client retries on retryable (429/5xx/timeouts/TLS) with capped backoff; counts drops when exceeding attempts/24h.
- Client does not retry on 400/schema_error; logs and drops. On 401, reauth; on 403/cheat_suspected, stop sending until cleared.
- Server responses include `retryable: true/false` hint and optional `drop_reason` to surface in logs.
- Server validates signature and schema; on signature failure return 403 and increment integrity counter.
- Server returns `flags_version`/`expires_at` in success to allow client refresh cadence.

## Sync & validation
- Versioned payloads with ETag-like state_version per player; conflicts resolved server-side, client refetches on mismatch.
- Heist end flow: client sends replay+summary; server re-simulates to verify hits/timers, then calculates rewards and emits signed receipt.
- Trap placement: server checks valid tiles, max count, overlap rules; persists with checksum tied to map layout version.
- Tickets: regen server-side; client displays hint only; idempotent consume to avoid double-spend.
- Ads rewards: server-side reward grant after verifying ad token; retry-safe.

## Storage
- Hot: player_state, inventory, crew_state, active flags, current replays/traps; low-latency KV/Doc store.
- Warm: telemetry events, replay blobs, audit logs; object storage with TTL for replays.
- Cold: seasonal archives, compliance logs; cheaper storage, periodic compaction/anonymization.

## Telemetry (Echo Heist)
- Tutorial: completion time, retries, control scheme.
- Run: entry route, mutator, time-to-relic, exfil success, alarm state, trap triggers (type/coord), disconnects.
- Economy: earn/spend per currency, rerolls, ads, IAP, crew rewards.
- Social: attack/defense win rates, crew participation, share/QR attribution.
- Integrity: replay checksum mismatch rate, clock skew, fraud flags.

### Telemetry priority (P0-P2)
- P0: tutorial completion/time, run summary (route, time, exfil, alarm, triggers), rewards issuance vs checksum match, currency earn/spend, tickets, IAP/ads outcomes, disconnects.
- P1: crew participation, trap type effectiveness, mutator impact, contracts progression, share/QR attribution.
- P2: cosmetic usage, UI affordance clicks, long-term mastery progression heatmaps.

### Telemetry schema (P0 examples)
```json
// tutorial_complete
{ "e": "tut_complete", "v": 1, "ts": 1710001234, "session": "s_abc", "step": "T4", "time_ms": 120000, "control": "tap" }

// heist_end summary (after server re-sim)
{ "e": "heist_end", "v": 1, "ts": 1710002234, "session": "s_abc", "route": "vent", "mutator": "fog", "time_ms": 42000, "exfil": true, "alarm": "tripped", "triggers": ["spike","stun"], "disconnects": 0 }

// reward_issue
{ "e": "reward_issue", "v": 1, "ts": 1710002235, "session": "s_abc", "receipt": "r_555", "credits": 120, "chips": 5, "parts": 2, "tickets_left": 0, "integrity": "checksum_ok" }

// economy (earn/spend)
{ "e": "econ", "v": 1, "ts": 1710002235, "kind": "spend", "currency": "credits", "amount": 80, "sink": "craft", "item": "trap_stun" }
{ "e": "econ", "v": 1, "ts": 1710002235, "kind": "earn", "currency": "credits", "amount": 120, "source": "heist" }

// ads outcome
{ "e": "ad", "v": 1, "ts": 1710002236, "placement": "attack_ticket", "network": "iron", "outcome": "granted", "idemp": "k_ad_1" }

// disconnect
{ "e": "net", "v": 1, "ts": 1710002100, "session": "s_abc", "event": "disconnect", "duration_ms": 5000, "recovered": true }
```

### Telemetry P0 contract (fields)
- Common: `e` (event id), `v` (schema version), `ts` (unix sec), `session` (optional for non-session events), `device` (model/os/app_version), `country`, `build_id`.
- tut_complete: `step` (T0-T4), `time_ms`, `control` (tap/hold/controller), `retries` (int, optional).
- heist_end: `route`, `mutator`, `time_ms`, `exfil` (bool), `alarm` (state), `triggers` ([trap ids]), `disconnects` (int), `integrity` (checksum_ok/mismatch).
- reward_issue: `receipt`, `credits`, `chips`, `parts`, `tickets_left`, `integrity` (checksum_ok/mismatch), `state_version`.
- econ: `kind` (earn/spend), `currency`, `amount`, `source` or `sink`, `item` (optional), `state_version`.
- ad: `placement`, `network`, `outcome` (started/completed/granted/failed), `idemp` (idempotency key), `reward` (optional).
- net: `event` (disconnect/reconnect/timeout), `duration_ms`, `recovered` (bool), `latency_ms` (optional if measured).

### Telemetry pipeline (server, draft)
- Ingest: HTTPS batch endpoint → enqueue to stream (Kafka/PubSub/SQS) with partition by player_id/session for ordering.
- Validation: schema version check; drop/park unknown fields; P0 events must validate or count as ingestion error.
- Processing: fan-out to realtime counters (crash/ANR, econ velocity, integrity mismatches) and to warehouse sink.
- Storage: hot store for P0 (24–48h) to power dashboards; cold store in object storage; ETL to warehouse with daily compaction.
- Monitoring: ingestion failure rate alert, P0 lag alert, schema mismatch alert. Integrity mismatch rate → security dashboard.
- Privacy/PII: strip device identifiers beyond model/OS; follow consent flags; anonymize IPs where required.

## Security & anti-cheat
- All rewards issued server-side after re-sim; client cannot self-grant.
- Sign important payloads (replays, trap placements) with device-bound nonce; rate-limit and anomaly-score.
- Detect time tampering (NTP drift vs device), physics divergence, impossible inputs; quarantine accounts for review.

## Ops
- Feature flags and A/B hooks for timers, rewards, mutators; staged rollout per cohort.
- Schema/API versioning; contract tests for client/server payloads.
- Dashboards: crash/ANR, economy velocity, attack/defense balance, replay integrity errors.

## API sketch (contracts are WIP)
- `POST /v1/heist/start` — body: { entry_route, mutator_seed?, device_clock }; returns session_id, flags snapshot, timer cap. Logs clock skew hint.
- `POST /v1/heist/end` — body: { session_id, replay_blob, summary { time_to_relic, exits, alarm_state, triggers[] }, idempotency_key }.
  - Server re-simulates replay; on success returns signed receipt { rewards, new_state_version, tickets_left }.
- `POST /v1/trap/set` — body: { session_id, traps[{ type, coord, rotation }], replay_checksum, layout_version } → validates and stores defense imprint.
- `GET /v1/targets` — query: { district, heat } → returns candidate vaults, mutator, recommended loadout hints.
- `POST /v1/tickets/consume` — idempotent consume before attack; server-side regen schedule returned in headers.
- `POST /v1/ads/reward` — body: { ad_network, placement_id, token, context } → server verifies token, grants reward.
- `POST /v1/crew/template/apply` — body: { template_id, session_id, trap_overrides? } → returns applied trap set.
- `POST /v1/telemetry/batch` — body: { events: [{ type, ts, payload, session_id }], device_clock } → batches with size/field limits.

### Payload notes
- All mutating calls carry `state_version`; on mismatch server returns new snapshot, client retries with fresh intent.
- `idempotency_key` required on heist end, ticket consume, ads reward, purchases.
- `replay_blob` signed client-side with device nonce; server replays with authoritative physics; checksum stored for integrity metrics.
- Responses include `flags_version` and `expires_at` for cache invalidation; client holds short-lived cache.

### Sample payloads (WIP)

Start heist
```json
// POST /v1/heist/start
{
  "entry_route": "vent",
  "mutator_seed": 19283,
  "device_clock": 1710001234,
  "state_version": "p_42"
}

// Response
{
  "session_id": "s_abc",
  "timer_cap_sec": 90,
  "flags_version": "f_10",
  "flags_expires_at": 1710004834,
  "tickets": { "remaining": 1, "next_regen_at": 1710003000 },
  "snapshot": { "inventory": { "gadgets": ["emp","decoy"] } }
}
```

End heist
```json
// POST /v1/heist/end
{
  "session_id": "s_abc",
  "idempotency_key": "k_123",
  "replay_blob": "base64...",
  "summary": {
    "time_to_relic_ms": 42000,
    "exfil": true,
    "alarm_state": "tripped",
    "triggers": [ { "type": "spike", "coord": [12,8] } ]
  },
  "state_version": "p_42"
}

// Response (after re-sim)
{
  "receipt": {
    "id": "r_555",
    "rewards": { "credits": 120, "chips": 5, "parts": 2 },
    "state_version": "p_43",
    "tickets": { "remaining": 0, "next_regen_at": 1710003000 }
  },
  "flags_version": "f_10",
  "flags_expires_at": 1710004834
}
```

Set traps
```json
// POST /v1/trap/set
{
  "session_id": "s_abc",
  "traps": [
    { "type": "spike", "coord": [10,6], "rotation": 90 },
    { "type": "stun", "coord": [14,7], "rotation": 0 }
  ],
  "replay_checksum": "c_af2",
  "layout_version": "map_v2",
  "state_version": "p_43"
}

// Response
{
  "status": "ok",
  "applied": 2,
  "trap_ids": ["t_1", "t_2"],
  "state_version": "p_44"
}
```

Get targets
```json
// GET /v1/targets?district=bronze&heat=120

// Response
{
  "mutator": { "id": "fog", "seed": 19283 },
  "targets": [
    {
      "vault_id": "v_77",
      "heat": 118,
      "estimated_time_sec": 70,
      "recommended_loadout": ["emp", "decoy"],
      "rewards_hint": { "credits": "med", "chips": "low" }
    },
    {
      "vault_id": "v_88",
      "heat": 125,
      "estimated_time_sec": 80,
      "recommended_loadout": ["stun", "decoy"],
      "rewards_hint": { "credits": "high", "chips": "med" }
    }
  ],
  "flags_version": "f_10",
  "flags_expires_at": 1710004834
}
```

Ads reward
```json
// POST /v1/ads/reward
{
  "ad_network": "iron",
  "placement_id": "attack_ticket",
  "token": "signed-token",
  "context": { "session_id": "s_abc" },
  "idempotency_key": "k_ad_1",
  "state_version": "p_44"
}

// Response
{
  "status": "granted",
  "rewards": { "tickets": 1 },
  "state_version": "p_45",
  "flags_version": "f_10",
  "flags_expires_at": 1710004834
}
```
