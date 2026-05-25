import { getLlmProvider } from '@/lib/llm';
import { getSlackProvider } from '@/lib/slack';
import { getToolRegistry } from '@/lib/tools/registry';
import { logAudit } from '@/lib/audit/logger';
import { scenarios } from './scenarios/incident-triage';
import {
  completeStep,
  createApproval,
  createRun,
  createStep,
  getPendingApprovalForRun,
  getRun,
  listSteps,
  recordLlmCall,
  startStep,
  updateRunStatus,
} from './store';
import type { ScenarioStep } from './scenarios/types';
import type { AgentRun } from '@/lib/types';

// Per-runId mutex prevents two concurrent executors (e.g. an approval webhook
// firing while the original run is still finalising) from racing on the same
// row. Demo-scoped — a real deploy would replace this with row-level locks
// or an idempotency token in the workflow engine.
const inflight = new Map<string, Promise<void>>();

function withLock<T>(runId: string, fn: () => Promise<T>): Promise<T> {
  const prior = inflight.get(runId) ?? Promise.resolve();
  const next = prior.then(fn);
  inflight.set(
    runId,
    next.then(
      () => undefined,
      () => undefined,
    ),
  );
  return next;
}

export function startRun(scenarioId: string): AgentRun {
  const scenario = scenarios[scenarioId];
  if (!scenario) throw new Error(`Unknown scenario: ${scenarioId}`);
  const run = createRun({
    scenario: scenario.id,
    title: scenario.title,
    totalSteps: scenario.steps.length,
  });
  logAudit({
    runId: run.id,
    actor: 'system',
    action: 'run.created',
    payload: { scenario: scenario.id, title: scenario.title },
  });
  // Fire-and-forget so the HTTP handler can return immediately.
  void withLock(run.id, () => executeFrom(run.id, 0));
  return run;
}

export async function resumeRun(runId: string): Promise<void> {
  const run = getRun(runId);
  if (!run) throw new Error(`Run not found: ${runId}`);
  await withLock(runId, () => executeFrom(runId, run.currentStepIndex));
}

async function executeFrom(runId: string, startIndex: number): Promise<void> {
  const run = getRun(runId);
  if (!run) return;
  const scenario = scenarios[run.scenario];
  if (!scenario) return;

  if (run.status === 'completed' || run.status === 'failed') return;

  if (run.status === 'queued') {
    updateRunStatus(runId, 'running', { currentStepIndex: startIndex });
  } else if (run.status === 'awaiting_approval') {
    updateRunStatus(runId, 'executing', { currentStepIndex: startIndex });
  }

  for (let i = startIndex; i < scenario.steps.length; i++) {
    const spec = scenario.steps[i];
    try {
      const proceed = await runStep(runId, i, spec);
      if (!proceed) return; // paused on approval
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logAudit({
        runId,
        actor: 'system',
        action: 'run.failed',
        payload: { stepIndex: i, error: msg },
      });
      updateRunStatus(runId, 'failed', { currentStepIndex: i, summary: msg });
      return;
    }
  }

  updateRunStatus(runId, 'completed', {
    currentStepIndex: scenario.steps.length,
    summary: 'Incident triaged and resolved end-to-end.',
  });
  logAudit({
    runId,
    actor: 'system',
    action: 'run.completed',
    payload: { totalSteps: scenario.steps.length },
  });
}

// Returns true if the executor should continue to the next step,
// false if the run paused (e.g. waiting for approval).
async function runStep(
  runId: string,
  index: number,
  spec: ScenarioStep,
): Promise<boolean> {
  // Reuse an existing step row if we're resuming after an approval — the
  // approval step's row was created on the first pass.
  const existing = listSteps(runId).find((s) => s.stepIndex === index);
  const step =
    existing && existing.status !== 'completed'
      ? existing
      : existing
        ? existing
        : createStep({ runId, stepIndex: index, kind: spec.kind, title: spec.title });

  if (step.status === 'completed') {
    return true;
  }

  if (spec.kind === 'llm_call') {
    startStep(step.id, { systemPrompt: spec.systemPrompt, userPrompt: spec.userPrompt, model: spec.model });
    const llm = getLlmProvider();
    const res = await llm.complete({
      model: spec.model,
      systemPrompt: spec.systemPrompt,
      userPrompt: spec.userPrompt,
      mockResponse: spec.mockResponse,
    });
    recordLlmCall({
      runId,
      stepId: step.id,
      model: res.model,
      systemPrompt: spec.systemPrompt,
      userPrompt: spec.userPrompt,
      response: res.text,
      tokensIn: res.tokensIn,
      tokensOut: res.tokensOut,
      costUsd: res.costUsd,
      latencyMs: res.latencyMs,
    });
    completeStep(step.id, { text: res.text, model: res.model, tokensIn: res.tokensIn, tokensOut: res.tokensOut });
    logAudit({
      runId,
      actor: 'agent',
      action: 'llm.call',
      payload: { model: res.model, tokensIn: res.tokensIn, tokensOut: res.tokensOut, costUsd: res.costUsd },
    });
    updateRunStatus(runId, 'running', { currentStepIndex: index + 1 });
    return true;
  }

  if (spec.kind === 'tool_execution') {
    startStep(step.id, { toolName: spec.toolName, input: spec.input });
    const registry = getToolRegistry();
    const exec = await registry.invoke(spec.toolName, spec.input, {
      runId,
      stepId: step.id,
      mockOutput: spec.mockOutput,
    });
    completeStep(step.id, exec.output);
    logAudit({
      runId,
      actor: 'agent',
      action: 'tool.execute',
      payload: { tool: spec.toolName, status: exec.status, durationMs: exec.durationMs },
    });
    updateRunStatus(runId, 'running', { currentStepIndex: index + 1 });
    return true;
  }

  // approval
  startStep(step.id, { action: spec.action, payload: spec.payload });
  const approval = createApproval({
    runId,
    stepId: step.id,
    action: spec.action,
    payload: spec.payload,
    riskScore: spec.riskScore,
    riskLevel: spec.riskLevel,
    riskReasons: spec.riskReasons,
    alternatives: spec.alternatives,
    status: 'pending',
  });
  // Mirror the approval as a Slack message so the mock-Slack panel shows
  // the same prompt a real on-call would see.
  await getSlackProvider().post({
    runId,
    channel: spec.slack.channel,
    kind: 'approval',
    text: spec.slack.text,
    approvalId: approval.id,
  });
  logAudit({
    runId,
    actor: 'agent',
    action: 'approval.requested',
    payload: { approvalId: approval.id, action: spec.action, riskScore: spec.riskScore },
  });
  updateRunStatus(runId, 'awaiting_approval', { currentStepIndex: index });
  return false;
}

// Called by the approval API after recording the decision.
export async function continueAfterApproval(runId: string): Promise<void> {
  const run = getRun(runId);
  if (!run) throw new Error(`Run not found: ${runId}`);
  if (run.status !== 'awaiting_approval') return;
  const pending = getPendingApprovalForRun(runId);
  if (pending) return; // still pending (shouldn't happen post-decide)

  // Mark the approval step completed so the executor advances.
  const approvalStep = listSteps(runId).find((s) => s.stepIndex === run.currentStepIndex);
  if (approvalStep && approvalStep.status !== 'completed') {
    completeStep(approvalStep.id, { decided: true });
  }
  await withLock(runId, () => executeFrom(runId, run.currentStepIndex + 1));
}
