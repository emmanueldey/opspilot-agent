import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db/client';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const row = getDb().prepare('SELECT 1 AS ok').get() as { ok: number } | undefined;
    if (row?.ok !== 1) throw new Error('db ping failed');
    return NextResponse.json({
      status: 'ok',
      mode: process.env.OPSPILOT_MODE ?? 'demo',
      uptimeSec: Math.floor(process.uptime()),
    });
  } catch (err) {
    return NextResponse.json(
      { status: 'degraded', error: err instanceof Error ? err.message : 'unknown' },
      { status: 503 },
    );
  }
}
