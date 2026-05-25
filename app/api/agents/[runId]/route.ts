import { NextResponse } from 'next/server';
import { getRun, listSteps, listApprovals, listLlmCalls, getPendingApprovalForRun } from '@/lib/agents/store';
import { getSlackProvider } from '@/lib/slack';
import { listAuditLogs } from '@/lib/audit/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: { runId: string } },
) {
  const run = getRun(params.runId);
  if (!run) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  const [steps, approvals, llmCalls, slackMessages, audit, pendingApproval] = await Promise.all([
    Promise.resolve(listSteps(run.id)),
    Promise.resolve(listApprovals(run.id)),
    Promise.resolve(listLlmCalls(run.id)),
    getSlackProvider().list(run.id),
    Promise.resolve(listAuditLogs({ runId: run.id, limit: 200 })),
    Promise.resolve(getPendingApprovalForRun(run.id)),
  ]);
  return NextResponse.json({
    run,
    steps,
    approvals,
    pendingApproval,
    llmCalls,
    slackMessages,
    audit,
  });
}
