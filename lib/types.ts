// Core domain types for OpsPilot. Shared by DB layer, agent executor, and UI.
// All timestamps are unix milliseconds (number) to keep the SQLite/Postgres
// representation identical.

export type RunStatus =
  | 'queued'
  | 'running'
  | 'awaiting_approval'
  | 'executing'
  | 'completed'
  | 'failed';

export type StepStatus = 'pending' | 'running' | 'completed' | 'failed' | 'skipped';

export type StepKind = 'llm_call' | 'tool_execution' | 'approval';

export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'timed_out';

export type RiskLevel = 'low' | 'medium' | 'high';

export interface AgentRun {
  id: string;
  scenario: string;
  title: string;
  status: RunStatus;
  currentStepIndex: number;
  totalSteps: number;
  summary: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface AgentRunStep {
  id: string;
  runId: string;
  stepIndex: number;
  kind: StepKind;
  title: string;
  status: StepStatus;
  input: unknown;
  output: unknown;
  error: string | null;
  startedAt: number | null;
  completedAt: number | null;
}

export interface LlmCallRecord {
  id: string;
  runId: string;
  stepId: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  response: string;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
  latencyMs: number;
  createdAt: number;
}

export interface ToolExecutionRecord {
  id: string;
  runId: string;
  stepId: string;
  toolName: string;
  input: unknown;
  output: unknown;
  durationMs: number;
  status: 'success' | 'error';
  errorMessage: string | null;
  createdAt: number;
}

export interface ApprovalRecord {
  id: string;
  runId: string;
  stepId: string;
  action: string;
  payload: unknown;
  riskScore: number;
  riskLevel: RiskLevel;
  riskReasons: string[];
  alternatives: string[];
  status: ApprovalStatus;
  requestedAt: number;
  decidedAt: number | null;
  decidedBy: string | null;
  decisionReason: string | null;
}

export interface AuditLogEntry {
  id: string;
  runId: string | null;
  actor: string;
  action: string;
  payload: unknown;
  createdAt: number;
}

export interface SlackMessageRecord {
  id: string;
  runId: string;
  channel: string;
  threadTs: string | null;
  kind: 'info' | 'approval' | 'update' | 'resolution';
  text: string;
  blocks: unknown;
  approvalId: string | null;
  createdAt: number;
}

// Stream event payloads. Emitted by executor, consumed by SSE clients.
export type RunEvent =
  | { type: 'run_state'; run: AgentRun }
  | { type: 'step_started'; step: AgentRunStep }
  | { type: 'step_completed'; step: AgentRunStep }
  | { type: 'llm_call'; record: LlmCallRecord }
  | { type: 'tool_execution'; record: ToolExecutionRecord }
  | { type: 'approval_requested'; approval: ApprovalRecord }
  | { type: 'approval_decided'; approval: ApprovalRecord }
  | { type: 'slack_message'; message: SlackMessageRecord }
  | { type: 'audit'; entry: AuditLogEntry };
