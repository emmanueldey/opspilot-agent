import { subscribe } from '@/lib/events';
import { getRun, listSteps, listApprovals, listLlmCalls, getPendingApprovalForRun } from '@/lib/agents/store';
import { getSlackProvider } from '@/lib/slack';
import { listAuditLogs } from '@/lib/audit/logger';
import type { RunEvent } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Server-Sent Events stream. Each `data: ...\n\n` block is one JSON-encoded
// RunEvent. The initial snapshot lets the client paint state before any
// new events arrive, so refreshes mid-run still show the full timeline.
export async function GET(
  req: Request,
  { params }: { params: { runId: string } },
) {
  const run = getRun(params.runId);
  if (!run) {
    return new Response('not_found', { status: 404 });
  }
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: RunEvent | { type: 'snapshot'; data: unknown }) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
      };

      // Initial snapshot.
      const slack = getSlackProvider();
      const [steps, approvals, llmCalls, slackMessages, audit, pending] = await Promise.all([
        Promise.resolve(listSteps(run.id)),
        Promise.resolve(listApprovals(run.id)),
        Promise.resolve(listLlmCalls(run.id)),
        slack.list(run.id),
        Promise.resolve(listAuditLogs({ runId: run.id, limit: 200 })),
        Promise.resolve(getPendingApprovalForRun(run.id)),
      ]);
      send({
        type: 'snapshot',
        data: { run, steps, approvals, pendingApproval: pending, llmCalls, slackMessages, audit },
      });

      const unsubscribe = subscribe(run.id, (event) => {
        try {
          send(event);
        } catch {
          // Client disconnected; cleanup runs via the abort handler.
        }
      });

      // Heartbeat keeps proxies from closing idle connections. 15s is well
      // under common 60s idle timeouts and matches Vercel's default.
      const heartbeat = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: heartbeat\n\n`));
        } catch {
          /* noop */
        }
      }, 15_000);

      const close = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };

      req.signal.addEventListener('abort', close);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
