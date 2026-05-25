import { NextResponse } from 'next/server';
import { listAuditLogs } from '@/lib/audit/logger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const runId = url.searchParams.get('runId') ?? undefined;
  const action = url.searchParams.get('action') ?? undefined;
  const limit = Number.parseInt(url.searchParams.get('limit') ?? '100', 10);
  const offset = Number.parseInt(url.searchParams.get('offset') ?? '0', 10);
  const entries = listAuditLogs({
    runId,
    action,
    limit: Number.isFinite(limit) ? limit : 100,
    offset: Number.isFinite(offset) ? offset : 0,
  });
  return NextResponse.json({ entries });
}
