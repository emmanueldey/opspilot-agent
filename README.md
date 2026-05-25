# OpsPilot

**AI agents that pause for human approval before production actions.**

A demoable AI agent operating system for ops teams. Multi-step LLM workflows
run as a deterministic state machine, with human-in-the-loop approval gates
on high-risk actions and an immutable audit trail behind every decision.

<!-- Swap the src to docs/hero-paused-approval.png once the real screenshot is recorded — see docs/README.md -->
<p align="center">
  <img src="docs/hero-paused-approval.svg" alt="OpsPilot dashboard with the AI agent paused for human approval before a production action — risk score, reasoning, and alternatives shown alongside Approve and Reject buttons" width="900">
</p>

<sub>Built with Next.js 14 · TypeScript (strict) · Tailwind · SQLite · Server-Sent Events</sub>

## At a glance

- **Human-in-the-loop by default.** The agent stops before any destructive
  action. The paused state surfaces a risk score, the reasons behind it, the
  alternatives the agent considered, and Approve / Reject buttons — all
  logged immutably before the run resumes.
- **Deterministic and resumable.** Every step is a database row with a
  guarded status transition. Crash mid-run and the executor resumes from the
  last completed step without re-running it.
- **Auditable by construction.** Every LLM call, tool execution, and approval
  decision is appended to a tamper-evident log with PII scrubbed before it
  lands. Live cost + token counts stream to the dashboard as the run
  progresses.

The repo ships in **demo mode**: Slack, OpenAI, and the ops executor are all
mocked behind the same provider interfaces the live adapters use, so
`npm install && npm run dev` is enough to see the full eight-step pipeline
pause for approval and stream events to the dashboard in real time.

## Demo narrative

> A PagerDuty-style alert fires — `prod-db-1` at 98% CPU for 8 minutes. The
> agent reads the alert, checks Jira for similar prior incidents, drafts a
> remediation, posts an initial status to `#incidents`, **pauses for human
> approval** before touching production, executes the fix once approved, and
> closes the loop with a resolution message — all of it streamed to the
> dashboard in real time and logged immutably.

Eight steps end-to-end. Three LLM calls. One Jira lookup and three Slack
posts. One human approval. Full audit trail.

## Run it

```bash
npm install
npm run dev
# open http://localhost:3000
```

Click **Start demo incident run** in the top-left. The dashboard will show:

- **Execution timeline** — every step persisted to SQLite with its kind
  (LLM, tool, approval), status, duration, and (for LLM steps) tokens + cost.
- **Step inspector** — full system + user prompts, response text, tool I/O
  as JSON.
- **Mock Slack `#incidents`** — the messages the agent would have posted to
  a real workspace, including the interactive approval prompt.
- **Audit log** — append-only stream of every LLM call, tool execution, and
  approval decision, with the actor (`agent` / `user:…` / `system`) tagged.

When the run hits the **approval gate** (~2 seconds in), an approval card
appears in the center pane with the risk score, the reasons, the
alternatives the agent considered, and Approve / Reject buttons. The run
resumes (or terminates as `failed`) the moment a decision is recorded.

## Architecture at a glance

```
app/                Next.js App Router (server components + route handlers)
  api/agents/execute        POST: start a run, returns runId
  api/agents/[runId]        GET:  full run snapshot
  api/agents/[runId]/approve POST: record approval decision, resume run
  api/agents/[runId]/stream GET:  Server-Sent Events stream of run events
  api/audit                 GET:  paginated, filterable audit log
  api/health                GET:  liveness + mode

lib/
  agents/
    executor.ts             Per-step async runner, persists state after each step,
                            pauses on approval, resumed by the approve handler
    state-machine.ts        Allowed-transitions table for the run lifecycle
    store.ts                Typed data-access layer for runs/steps/approvals/llm
    scenarios/              Scenario definitions (incident-triage shipped)
  llm/                      Provider interface + mock + OpenAI stub
  slack/                    Provider interface + mock + live-adapter stub
  tools/                    Type-safe tool registry (Zod input schemas)
    implementations/        jira_query · slack_post · execute_action · search_docs
  hitl/risk-scorer.ts       Configurable risk scoring (used when scenario omits one)
  audit/                    Append-only audit logger + PII scrubber
  events.ts                 In-process pubsub backing the SSE stream
  db/                       SQLite (Postgres-compatible schema) connection + migration

components/Dashboard/       Real-time UI: timeline, step inspector,
                            approval card, mock Slack, audit log, metrics
```

### Why these design choices

- **Deterministic state machine, not a bare loop.** Every step is its own
  database row (`agent_run_steps`). State transitions are guarded by an
  explicit table in `lib/agents/state-machine.ts`. Crash mid-run and the
  executor can resume from `currentStepIndex` without re-running completed
  steps.

- **Provider interfaces for every external service.** `LlmProvider`,
  `SlackProvider`, and the `ToolDefinition` registry all expose typed
  contracts. Demo mode swaps in mock implementations behind the same
  interfaces, so flipping `OPSPILOT_MODE=live` is the only change required
  to wire real services — no executor changes.

- **Server-Sent Events over WebSockets.** SSE is one-way (server → client),
  which matches the dashboard's needs exactly, survives HTTP load balancers
  without sticky sessions, and ships in every browser without extra
  libraries. The `lib/events.ts` pubsub can be swapped for Redis pubsub or
  Postgres `LISTEN/NOTIFY` for multi-replica deploys.

- **Append-only audit log with PII scrubbing.** `audit_logs` has no UPDATE
  or DELETE pathway in code; the scrubber masks emails, phone numbers, SSNs,
  bearer tokens, and known API-key prefixes before payloads are persisted.

- **Idempotent approval decisions.** The approve handler returns the
  existing decision if called twice (e.g. double-clicked button), so the
  state machine never sees a contradicting transition.

## Switching to live mode

Each external service is one file behind an interface:

| Service | Mock                             | Live (stub)                       |
| ------- | -------------------------------- | --------------------------------- |
| LLM     | `lib/llm/mock.ts`                | `lib/llm/openai.ts`               |
| Slack   | `lib/slack/mock.ts`              | `lib/slack/client.ts`             |
| Jira    | `lib/tools/implementations/jira-query.ts` (`mockOutput`) | same file, replace mock branch    |
| Ops     | `lib/tools/implementations/execute-action.ts`            | same file, replace mock branch    |

To activate:

1. Install the SDK (`openai`, `@slack/web-api`, etc.)
2. Implement the `complete` / `post` methods in the stub files
3. Set `OPSPILOT_MODE=live` and the relevant credentials (see `.env.example`)

The executor doesn't know which provider is wired up.

## Swapping SQLite for Postgres

The schema in `lib/db/schema.ts` is written in a Postgres-compatible subset
of SQL — the same DDL works on either backend. To migrate:

1. Replace `better-sqlite3` with `pg` in `package.json`
2. Update `lib/db/client.ts` to use a `pg.Pool` (max 20, 30s idle timeout)
3. Convert the synchronous `db.prepare(…).run/get/all` call sites in
   `lib/agents/store.ts`, `lib/audit/logger.ts`, `lib/slack/mock.ts`, and
   `lib/tools/registry.ts` to `await pool.query(…)`
4. Done — no schema changes, no application-logic changes

## Production polish (intentionally deferred)

What this build does **not** include yet, in priority order:

- Rate limiting middleware (token bucket, per-user + per-route)
- Vector search backing for `search_docs`
- Approval timeouts that flip stalled approvals to `timed_out`
- Multi-replica SSE backing (Redis / pg LISTEN-NOTIFY)
- Serverless-compatible background work — `next dev` and `next start` run a
  persistent Node process where fire-and-forget executor work survives the
  HTTP response; serverless deploys would need a queue (Inngest, Cloud Tasks,
  SQS) instead of the current `setImmediate`-style hand-off.

Each is a 1–2-day add and well-trodden ground; the demo focuses on the
parts that are easy to get wrong (deterministic state, HITL gate semantics,
audit trail completeness).

## Stack

- Next.js 14 (App Router) + TypeScript (strict) + Tailwind
- SQLite via `better-sqlite3` (Postgres-shaped schema)
- Server-Sent Events for live dashboard updates
- Zod for tool-input validation
- `nanoid` for IDs

## Project layout

```
opspilot/
├── app/                    Next.js routes (UI + API)
├── components/Dashboard/   Client components
├── lib/                    All non-UI logic
│   ├── agents/             Executor, state machine, scenarios
│   ├── audit/              Append-only logger + PII scrubber
│   ├── client/             Browser-only helpers (SSE hook, formatters)
│   ├── db/                 SQLite client + schema
│   ├── events.ts           In-process pubsub for SSE
│   ├── hitl/               Risk scoring
│   ├── llm/                Provider interface + mock + OpenAI stub
│   ├── slack/              Provider interface + mock + Slack stub
│   ├── tools/              Tool registry + implementations
│   └── types.ts            Shared domain types
└── .env.example
```
