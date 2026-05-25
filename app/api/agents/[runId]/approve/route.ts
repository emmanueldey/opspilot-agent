import { NextResponse } from 'next/server';
import { z } from 'zod';
import {
  completeStep,
  decideApproval,
  getPendingApprovalForRun,
  getRun,
  listSteps,
  updateRunStatus,
} from '@/lib/agents/store';
import { continueAfterApproval } from '@/lib/agents/executor';
import { logAudit } from '@/lib/audit/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  decidedBy: z.string().min(1).default('demo-user'),
  reason: z.string().optional(),
});

export async function POST(
  req: Request,
  { params }: { params: { runId: string } },
) {
  const payload = await req.json().catch(() => ({}));
  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_body', detail: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const pending = getPendingApprovalForRun(params.runId);
  if (!pending) {
    return NextResponse.json(
      { error: 'no_pending_approval' },
      { status: 409 },
    );
  }

  const decided = decideApproval({
    approvalId: pending.id,
    decision: parsed.data.decision,
    decidedBy: parsed.data.decidedBy,
    reason: parsed.data.reason,
  });
  logAudit({
    runId: params.runId,
    actor: `user:${parsed.data.decidedBy}`,
    action: `approval.${parsed.data.decision}`,
    payload: {
      approvalId: decided.id,
      action: decided.action,
      reason: parsed.data.reason ?? null,
    },
  });

  if (parsed.data.decision === 'approved') {
    void continueAfterApproval(params.runId);
  } else {
    // Rejection terminates the run as failed. The approval step itself is
    // still `running` at this point — fail it explicitly so the timeline
    // shows the deny path instead of a dangling running badge.
    const run = getRun(params.runId);
    if (run) {
      const approvalStep = listSteps(params.runId).find(
        (s) => s.stepIndex === run.currentStepIndex,
      );
      if (approvalStep && approvalStep.status === 'running') {
        completeStep(
          approvalStep.id,
          { decided: true, decision: 'rejected' },
          'Rejected by human reviewer',
        );
      }
    }
    updateRunStatus(params.runId, 'failed', {
      summary: 'Action rejected by human reviewer.',
    });
  }
  return NextResponse.json({ approval: decided });
}
