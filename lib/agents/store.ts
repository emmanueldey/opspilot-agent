import { nanoid } from 'nanoid';
import { getDb, toJson, fromJson } from '@/lib/db/client';
import { publish } from '@/lib/events';
import { assertTransition } from './state-machine';
import type {
  AgentRun,
  AgentRunStep,
  ApprovalRecord,
  ApprovalStatus,
  LlmCallRecord,
  RunStatus,
  StepKind,
  StepStatus,
} from '@/lib/types';

interface RunRow {
  id: string;
  scenario: string;
  title: string;
  status: RunStatus;
  current_step_index: number;
  total_steps: number;
  summary: string | null;
  created_at: number;
  updated_at: number;
}

interface StepRow {
  id: string;
  run_id: string;
  step_index: number;
  kind: StepKind;
  title: string;
  status: StepStatus;
  input: string | null;
  output: string | null;
  error: string | null;
  started_at: number | null;
  completed_at: number | null;
}

interface ApprovalRow {
  id: string;
  run_id: string;
  step_id: string;
  action: string;
  payload: string;
  risk_score: number;
  risk_level: 'low' | 'medium' | 'high';
  risk_reasons: string;
  alternatives: string;
  status: ApprovalStatus;
  requested_at: number;
  decided_at: number | null;
  decided_by: string | null;
  decision_reason: string | null;
}

interface LlmRow {
  id: string;
  run_id: string;
  step_id: string;
  model: string;
  system_prompt: string;
  user_prompt: string;
  response: string;
  tokens_in: number;
  tokens_out: number;
  cost_usd: number;
  latency_ms: number;
  created_at: number;
}

function rowToRun(r: RunRow): AgentRun {
  return {
    id: r.id,
    scenario: r.scenario,
    title: r.title,
    status: r.status,
    currentStepIndex: r.current_step_index,
    totalSteps: r.total_steps,
    summary: r.summary,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function rowToStep(r: StepRow): AgentRunStep {
  return {
    id: r.id,
    runId: r.run_id,
    stepIndex: r.step_index,
    kind: r.kind,
    title: r.title,
    status: r.status,
    input: fromJson<unknown>(r.input),
    output: fromJson<unknown>(r.output),
    error: r.error,
    startedAt: r.started_at,
    completedAt: r.completed_at,
  };
}

function rowToApproval(r: ApprovalRow): ApprovalRecord {
  return {
    id: r.id,
    runId: r.run_id,
    stepId: r.step_id,
    action: r.action,
    payload: fromJson<unknown>(r.payload),
    riskScore: r.risk_score,
    riskLevel: r.risk_level,
    riskReasons: (fromJson<string[]>(r.risk_reasons) ?? []),
    alternatives: (fromJson<string[]>(r.alternatives) ?? []),
    status: r.status,
    requestedAt: r.requested_at,
    decidedAt: r.decided_at,
    decidedBy: r.decided_by,
    decisionReason: r.decision_reason,
  };
}

function rowToLlm(r: LlmRow): LlmCallRecord {
  return {
    id: r.id,
    runId: r.run_id,
    stepId: r.step_id,
    model: r.model,
    systemPrompt: r.system_prompt,
    userPrompt: r.user_prompt,
    response: r.response,
    tokensIn: r.tokens_in,
    tokensOut: r.tokens_out,
    costUsd: r.cost_usd,
    latencyMs: r.latency_ms,
    createdAt: r.created_at,
  };
}

export function createRun(input: {
  scenario: string;
  title: string;
  totalSteps: number;
}): AgentRun {
  const now = Date.now();
  const run: AgentRun = {
    id: nanoid(),
    scenario: input.scenario,
    title: input.title,
    status: 'queued',
    currentStepIndex: 0,
    totalSteps: input.totalSteps,
    summary: null,
    createdAt: now,
    updatedAt: now,
  };
  getDb()
    .prepare(
      `INSERT INTO agent_runs (id, scenario, title, status, current_step_index, total_steps, summary, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      run.id,
      run.scenario,
      run.title,
      run.status,
      run.currentStepIndex,
      run.totalSteps,
      run.summary,
      run.createdAt,
      run.updatedAt,
    );
  publish(run.id, { type: 'run_state', run });
  return run;
}

export function getRun(runId: string): AgentRun | null {
  const row = getDb()
    .prepare(`SELECT * FROM agent_runs WHERE id = ?`)
    .get(runId) as RunRow | undefined;
  return row ? rowToRun(row) : null;
}

export function listRuns(limit = 20): AgentRun[] {
  const rows = getDb()
    .prepare(`SELECT * FROM agent_runs ORDER BY created_at DESC LIMIT ?`)
    .all(limit) as RunRow[];
  return rows.map(rowToRun);
}

export function updateRunStatus(
  runId: string,
  to: RunStatus,
  patch: Partial<Pick<AgentRun, 'currentStepIndex' | 'summary'>> = {},
): AgentRun {
  const current = getRun(runId);
  if (!current) throw new Error(`Run not found: ${runId}`);
  assertTransition(current.status, to);
  const now = Date.now();
  const next: AgentRun = {
    ...current,
    status: to,
    currentStepIndex: patch.currentStepIndex ?? current.currentStepIndex,
    summary: patch.summary ?? current.summary,
    updatedAt: now,
  };
  getDb()
    .prepare(
      `UPDATE agent_runs
         SET status = ?, current_step_index = ?, summary = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(next.status, next.currentStepIndex, next.summary, next.updatedAt, next.id);
  publish(runId, { type: 'run_state', run: next });
  return next;
}

export function createStep(input: {
  runId: string;
  stepIndex: number;
  kind: StepKind;
  title: string;
}): AgentRunStep {
  const step: AgentRunStep = {
    id: nanoid(),
    runId: input.runId,
    stepIndex: input.stepIndex,
    kind: input.kind,
    title: input.title,
    status: 'pending',
    input: null,
    output: null,
    error: null,
    startedAt: null,
    completedAt: null,
  };
  getDb()
    .prepare(
      `INSERT INTO agent_run_steps (id, run_id, step_index, kind, title, status, input, output, error, started_at, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(step.id, step.runId, step.stepIndex, step.kind, step.title, step.status, null, null, null, null, null);
  return step;
}

export function startStep(stepId: string, input: unknown): AgentRunStep {
  const now = Date.now();
  getDb()
    .prepare(
      `UPDATE agent_run_steps SET status = 'running', input = ?, started_at = ? WHERE id = ?`,
    )
    .run(toJson(input), now, stepId);
  const step = getStep(stepId);
  if (!step) throw new Error(`Step not found: ${stepId}`);
  publish(step.runId, { type: 'step_started', step });
  return step;
}

export function completeStep(
  stepId: string,
  output: unknown,
  error: string | null = null,
): AgentRunStep {
  const now = Date.now();
  const status: StepStatus = error ? 'failed' : 'completed';
  getDb()
    .prepare(
      `UPDATE agent_run_steps SET status = ?, output = ?, error = ?, completed_at = ? WHERE id = ?`,
    )
    .run(status, toJson(output), error, now, stepId);
  const step = getStep(stepId);
  if (!step) throw new Error(`Step not found: ${stepId}`);
  publish(step.runId, { type: 'step_completed', step });
  return step;
}

export function getStep(stepId: string): AgentRunStep | null {
  const row = getDb()
    .prepare(`SELECT * FROM agent_run_steps WHERE id = ?`)
    .get(stepId) as StepRow | undefined;
  return row ? rowToStep(row) : null;
}

export function listSteps(runId: string): AgentRunStep[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM agent_run_steps WHERE run_id = ? ORDER BY step_index ASC`,
    )
    .all(runId) as StepRow[];
  return rows.map(rowToStep);
}

export function createApproval(input: Omit<ApprovalRecord, 'id' | 'requestedAt' | 'decidedAt' | 'decidedBy' | 'decisionReason'>): ApprovalRecord {
  const approval: ApprovalRecord = {
    ...input,
    id: nanoid(),
    requestedAt: Date.now(),
    decidedAt: null,
    decidedBy: null,
    decisionReason: null,
  };
  getDb()
    .prepare(
      `INSERT INTO approvals (id, run_id, step_id, action, payload, risk_score, risk_level, risk_reasons, alternatives, status, requested_at, decided_at, decided_by, decision_reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      approval.id,
      approval.runId,
      approval.stepId,
      approval.action,
      toJson(approval.payload),
      approval.riskScore,
      approval.riskLevel,
      toJson(approval.riskReasons),
      toJson(approval.alternatives),
      approval.status,
      approval.requestedAt,
      approval.decidedAt,
      approval.decidedBy,
      approval.decisionReason,
    );
  publish(approval.runId, { type: 'approval_requested', approval });
  return approval;
}

export function getApproval(approvalId: string): ApprovalRecord | null {
  const row = getDb()
    .prepare(`SELECT * FROM approvals WHERE id = ?`)
    .get(approvalId) as ApprovalRow | undefined;
  return row ? rowToApproval(row) : null;
}

export function getPendingApprovalForRun(runId: string): ApprovalRecord | null {
  const row = getDb()
    .prepare(
      `SELECT * FROM approvals WHERE run_id = ? AND status = 'pending' ORDER BY requested_at DESC LIMIT 1`,
    )
    .get(runId) as ApprovalRow | undefined;
  return row ? rowToApproval(row) : null;
}

export function listApprovals(runId: string): ApprovalRecord[] {
  const rows = getDb()
    .prepare(`SELECT * FROM approvals WHERE run_id = ? ORDER BY requested_at ASC`)
    .all(runId) as ApprovalRow[];
  return rows.map(rowToApproval);
}

export function decideApproval(input: {
  approvalId: string;
  decision: 'approved' | 'rejected';
  decidedBy: string;
  reason?: string;
}): ApprovalRecord {
  const approval = getApproval(input.approvalId);
  if (!approval) throw new Error(`Approval not found: ${input.approvalId}`);
  if (approval.status !== 'pending') {
    // Idempotent: re-deciding returns the existing decision rather than
    // throwing, so double-clicks in the UI are safe.
    return approval;
  }
  const now = Date.now();
  const next: ApprovalRecord = {
    ...approval,
    status: input.decision,
    decidedAt: now,
    decidedBy: input.decidedBy,
    decisionReason: input.reason ?? null,
  };
  getDb()
    .prepare(
      `UPDATE approvals
         SET status = ?, decided_at = ?, decided_by = ?, decision_reason = ?
       WHERE id = ?`,
    )
    .run(next.status, next.decidedAt, next.decidedBy, next.decisionReason, next.id);
  publish(approval.runId, { type: 'approval_decided', approval: next });
  return next;
}

export function recordLlmCall(input: Omit<LlmCallRecord, 'id' | 'createdAt'>): LlmCallRecord {
  const record: LlmCallRecord = {
    ...input,
    id: nanoid(),
    createdAt: Date.now(),
  };
  getDb()
    .prepare(
      `INSERT INTO llm_calls (id, run_id, step_id, model, system_prompt, user_prompt, response, tokens_in, tokens_out, cost_usd, latency_ms, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      record.id,
      record.runId,
      record.stepId,
      record.model,
      record.systemPrompt,
      record.userPrompt,
      record.response,
      record.tokensIn,
      record.tokensOut,
      record.costUsd,
      record.latencyMs,
      record.createdAt,
    );
  publish(record.runId, { type: 'llm_call', record });
  return record;
}

export function listLlmCalls(runId: string): LlmCallRecord[] {
  const rows = getDb()
    .prepare(`SELECT * FROM llm_calls WHERE run_id = ? ORDER BY created_at ASC`)
    .all(runId) as LlmRow[];
  return rows.map(rowToLlm);
}

export function costTotalsByDay(days = 7): { day: string; costUsd: number; calls: number }[] {
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  const rows = getDb()
    .prepare(
      `SELECT
         strftime('%Y-%m-%d', created_at / 1000, 'unixepoch') AS day,
         SUM(cost_usd) AS cost,
         COUNT(*) AS calls
       FROM llm_calls
       WHERE created_at >= ?
       GROUP BY day
       ORDER BY day ASC`,
    )
    .all(since) as { day: string; cost: number; calls: number }[];
  return rows.map((r) => ({ day: r.day, costUsd: r.cost ?? 0, calls: r.calls }));
}
