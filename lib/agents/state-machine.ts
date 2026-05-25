import type { RunStatus } from '@/lib/types';

// Permitted state transitions. Used as a guardrail before any UPDATE to
// `agent_runs.status`. Centralising the table makes it cheap to add new
// states later (e.g. `cancelled`, `escalated`) and audit every transition.
const TRANSITIONS: Record<RunStatus, RunStatus[]> = {
  queued: ['running', 'failed'],
  running: ['awaiting_approval', 'executing', 'completed', 'failed'],
  awaiting_approval: ['executing', 'failed'],
  executing: ['running', 'awaiting_approval', 'completed', 'failed'],
  completed: [],
  failed: [],
};

export function canTransition(from: RunStatus, to: RunStatus): boolean {
  return TRANSITIONS[from]?.includes(to) ?? false;
}

export function assertTransition(from: RunStatus, to: RunStatus): void {
  if (from === to) return;
  if (!canTransition(from, to)) {
    throw new Error(`Illegal state transition: ${from} -> ${to}`);
  }
}
