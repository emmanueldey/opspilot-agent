# Deploying OpsPilot

The demo build runs against a persistent Node process: `better-sqlite3` is a
native sync module, the executor uses fire-and-forget (`void withLock(…)`)
that keeps running after the HTTP response, and the SSE pubsub is an
in-process `Map`. Each of those breaks differently on a serverless host.

This doc is the migration plan for getting OpsPilot onto a public URL. Pick
one of the paths below.

## Path comparison

| Path                       | Code changes  | Setup time | Cost      | Best for                                |
| -------------------------- | ------------- | ---------- | --------- | --------------------------------------- |
| **Railway / Fly / Render** | None          | ~15 min    | ~$5/mo    | Ship today. Single persistent Node box. |
| **Vercel + Turso (inline streaming)** | ~3–4 hrs of refactor   | ~1 hr      | Free tier covers demo | Production-correct, serverless-native. Matches the Next.js story end-to-end. |
| **Vercel + Turso + Inngest** | ~5–6 hrs   | ~1.5 hr    | Free tier | Multi-tenant or long-running real workloads. Overkill for the demo, right for "real" work. |

Sections below detail each path. **Recommended for the portfolio demo:
Railway** (15 minutes, zero code risk) **or Vercel + Turso with inline
streaming** if you want the Next-native story.

---

## Path A — Railway (escape hatch, ships today)

No code changes. Railway runs a persistent Node container, so SQLite,
`void withLock(…)`, and in-process SSE all keep working.

```bash
# 1. push to GitHub if not already
gh repo create opspilot --public --source=. --push

# 2. Railway CLI
brew install railway
railway login
railway init             # link to a new project
railway up               # deploys
railway domain           # gets a https://<name>.up.railway.app URL
```

That's it. Railway detects Next.js, runs `npm run build && npm start`. The
SQLite file lives on Railway's persistent volume — runs survive restarts.

Fly and Render are equivalent (Fly needs a `Dockerfile` + `fly.toml`; Render
needs a `render.yaml` or web-service config). Same architecture, same cost.

---

## Path B — Vercel + Turso + inline streaming (recommended Vercel path)

The whole migration breaks into four atomic PRs. Do them in order; each one
keeps the dev server working end-to-end.

### PR 1 — Swap the DB driver (the load-bearing change)

**Why:** `better-sqlite3` is a native module that can't run on Vercel Edge or
in serverless cold starts cleanly. Turso uses libSQL (a SQLite fork) over
HTTP — the SQL is identical, the API becomes async.

**Files to change (5):**

- [lib/db/client.ts](lib/db/client.ts) — replace the better-sqlite3 connection with libSQL
- [lib/agents/store.ts](lib/agents/store.ts) — 17 prepared-statement call sites
- [lib/audit/logger.ts](lib/audit/logger.ts) — 2 call sites
- [lib/slack/mock.ts](lib/slack/mock.ts) — 2 call sites
- [lib/tools/registry.ts](lib/tools/registry.ts) — 3 call sites
- [lib/db/schema.ts](lib/db/schema.ts) — schema runs at startup; convert the migration call to async too

**Install:**

```bash
npm uninstall better-sqlite3 @types/better-sqlite3
npm install @libsql/client
```

**New `lib/db/client.ts` shape:**

```ts
import { createClient, type Client } from '@libsql/client';

let _client: Client | null = null;

export function getDb(): Client {
  if (_client) return _client;
  const url = process.env.TURSO_DATABASE_URL ?? 'file:./opspilot.db';
  const authToken = process.env.TURSO_AUTH_TOKEN;
  _client = createClient({ url, authToken });
  return _client;
}

export function toJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export function fromJson<T>(raw: string | null | undefined): T | null {
  if (raw == null) return null;
  try { return JSON.parse(raw) as T; } catch { return null; }
}
```

Note `file:./opspilot.db` keeps local dev identical — libSQL is SQLite,
so the on-disk format is compatible with the existing `opspilot.db`.

**Call-site conversion pattern** — every `db.prepare(sql).run(args)` becomes
`await db.execute({ sql, args: [...] })`. Example from `store.ts`:

```ts
// before
export function getRun(runId: string): AgentRun | null {
  const row = getDb().prepare(`SELECT * FROM agent_runs WHERE id = ?`).get(runId) as RunRow | undefined;
  return row ? rowToRun(row) : null;
}

// after
export async function getRun(runId: string): Promise<AgentRun | null> {
  const { rows } = await getDb().execute({
    sql: `SELECT * FROM agent_runs WHERE id = ?`,
    args: [runId],
  });
  return rows[0] ? rowToRun(rows[0] as unknown as RunRow) : null;
}
```

Every function in `store.ts` returns a `Promise<…>` after this PR.

**Verification:** `npm run build` must pass. Run the demo locally against
`file:./opspilot.db` end-to-end before merging.

### PR 2 — Ripple async upstream

Every caller of a now-async store/logger/registry function becomes async.
Affected files:

- [lib/agents/executor.ts](lib/agents/executor.ts) — internal functions become `async`; `startRun` returns `Promise<AgentRun>`
- [app/api/agents/execute/route.ts](app/api/agents/execute/route.ts) — `await startRun(...)`
- [app/api/agents/[runId]/approve/route.ts](app/api/agents/[runId]/approve/route.ts) — await `decideApproval`, `listSteps`, `completeStep`, `updateRunStatus`
- [app/api/agents/[runId]/route.ts](app/api/agents/[runId]/route.ts) — the `Promise.all` already exists; just await each store call inside
- [app/api/agents/[runId]/stream/route.ts](app/api/agents/[runId]/stream/route.ts) — initial snapshot fetch becomes await
- [app/api/runs/route.ts](app/api/runs/route.ts) — `await listRuns(20)`
- [app/api/audit/route.ts](app/api/audit/route.ts) — await the logger queries
- [app/page.tsx](app/page.tsx) — make the component `async` and `await listRuns(20)`

**Verification:** `npx tsc --noEmit` is the safety net — TypeScript catches every missed `await` as a `Promise<AgentRun>` not assignable to `AgentRun` error.

### PR 3 — Executor pattern: collapse execute + stream

**Why:** `void withLock(run.id, () => executeFrom(run.id, 0))` in
[lib/agents/executor.ts:55](lib/agents/executor.ts#L55) is fire-and-forget. On Vercel the function
shuts down when the response is sent, killing the executor mid-run.

**The fix:** replace the separate `POST /api/agents/execute` (returns 202) +
`GET /api/agents/[runId]/stream` (subscribes to pubsub) split with a single
streaming endpoint:

```ts
// app/api/agents/execute/route.ts (new shape)
export async function POST(req: Request) {
  // ... validate body, create the run row ...
  const run = await createRun({ scenarioId, ... });

  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();
      const emit = (event: RunEvent) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };
      // Subscribe to the in-process bus AND drive the executor in the same handler.
      const unsubscribe = subscribe(run.id, emit);
      try {
        await executeFrom(run.id, 0);  // runs to completion OR awaiting_approval
      } finally {
        unsubscribe();
        controller.close();
      }
    },
  });
  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    },
  });
}
```

The approval flow becomes: client POSTs to `/api/agents/[runId]/approve`,
which opens a new streaming response that continues the executor from
`currentStepIndex + 1`. Same pattern.

**Client side:** [lib/client/useRunStream.ts](lib/client/useRunStream.ts) needs to point at the new
execute endpoint when starting a run, and at the approve endpoint after a
decision. The SSE consumer code itself is unchanged.

**Vercel function settings:** add to `app/api/agents/execute/route.ts`:

```ts
export const maxDuration = 60; // seconds; Pro plan allows 300
```

The full incident-triage demo is ~4–5 seconds, well within 60s.

**Delete:** the separate stream route can stay for the snapshot-on-load use
case (when the user picks an existing run from the sidebar), but its pubsub
subscription becomes redundant for live runs.

### PR 4 — Env, config, README

- Add to `.env.example`:
  ```
  TURSO_DATABASE_URL=libsql://<your-db>-<you>.turso.io
  TURSO_AUTH_TOKEN=eyJh…
  ```
- Add to README under "Run it": Turso setup is optional; absent env vars fall back to `file:./opspilot.db`.
- `next.config.mjs`: nothing to add (libSQL is pure JS).

---

## Platform setup (only you can do these)

### Turso

```bash
brew install tursodatabase/tap/turso
turso auth signup
turso db create opspilot
turso db show opspilot --url       # → TURSO_DATABASE_URL
turso db tokens create opspilot    # → TURSO_AUTH_TOKEN
```

Then run the schema migration against the remote DB:

```bash
TURSO_DATABASE_URL=… TURSO_AUTH_TOKEN=… npx tsx lib/db/schema.ts
```

(or whatever your migration entry point ends up being after PR 1)

### Vercel

```bash
gh repo create opspilot --public --source=. --push
npm i -g vercel
vercel link
vercel env add TURSO_DATABASE_URL production
vercel env add TURSO_AUTH_TOKEN production
vercel --prod
```

---

## Pre-deploy checklist

- [ ] `npx tsc --noEmit` clean
- [ ] `npm run build` clean
- [ ] Full demo runs locally against `file:./opspilot.db` (PR 1+2 done)
- [ ] Full demo runs locally against the live Turso URL
- [ ] Streaming endpoint smoke test: `curl -N` against `/api/agents/execute` shows live SSE events
- [ ] Approve flow works end-to-end on the deployed URL
- [ ] Reject flow leaves the step as `failed`, not `running` (already fixed)
- [ ] `await listRuns(20)` in `app/page.tsx` — no hydration mismatch
- [ ] README hero image path resolves (`docs/hero-paused-approval.png`)

---

## Known limits this migration accepts

- **SSE pubsub is still in-process.** Single-region Vercel deploys mostly
  keep execute + stream on the same warm instance, so this works for the
  demo. For multi-region or high-concurrency, swap `lib/events.ts` for Vercel
  KV pub/sub or Postgres `LISTEN/NOTIFY`.
- **Approval timeout daemon is still missing.** A pending approval with no
  decision stays `pending` forever. A Vercel Cron job hitting an `/api/cron/expire-approvals`
  endpoint every 5 minutes is the standard fix.
- **No background work outside the request lifecycle.** All execution
  happens inside a streaming response. If a future scenario needs to run for
  >60s, that's when Path C (Inngest) becomes the right answer.

Each is a 1–2 day add and explicitly out of scope for the demo.
