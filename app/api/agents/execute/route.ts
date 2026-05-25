import { NextResponse } from 'next/server';
import { z } from 'zod';
import { startRun } from '@/lib/agents/executor';
import { scenarios } from '@/lib/agents/scenarios/incident-triage';

// Node runtime is required for better-sqlite3 (native module) and for
// long-lived background work after the response is sent.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  scenario: z.string().default('incident-triage'),
});

export async function POST(req: Request) {
  let payload: unknown;
  try {
    payload = await req.json();
  } catch {
    payload = {};
  }
  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_body', detail: parsed.error.flatten() },
      { status: 400 },
    );
  }
  if (!scenarios[parsed.data.scenario]) {
    return NextResponse.json(
      { error: 'unknown_scenario', detail: `No scenario registered with id "${parsed.data.scenario}"` },
      { status: 404 },
    );
  }
  const run = startRun(parsed.data.scenario);
  return NextResponse.json({ run }, { status: 202 });
}

export async function GET() {
  return NextResponse.json({
    scenarios: Object.values(scenarios).map((s) => ({
      id: s.id,
      title: s.title,
      description: s.description,
      steps: s.steps.length,
    })),
  });
}
