import { NextResponse } from 'next/server';
import { listRuns, costTotalsByDay } from '@/lib/agents/store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const runs = listRuns(20);
  const costByDay = costTotalsByDay(7);
  return NextResponse.json({ runs, costByDay });
}
