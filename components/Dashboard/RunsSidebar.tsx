'use client';
import type { AgentRun } from '@/lib/types';
import { RunStatusPill } from './StatusPill';
import { formatRelative } from '@/lib/client/format';

interface Props {
  runs: AgentRun[];
  selectedRunId: string | null;
  onSelect(runId: string): void;
  onStart(): void;
  starting: boolean;
}

export function RunsSidebar({ runs, selectedRunId, onSelect, onStart, starting }: Props) {
  return (
    <aside className="flex h-full flex-col border-r border-slate-800 bg-slate-950/40">
      <div className="border-b border-slate-800 p-3">
        <button
          type="button"
          onClick={onStart}
          disabled={starting}
          className="w-full rounded-md bg-gradient-to-b from-indigo-500 to-indigo-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-indigo-400 hover:to-indigo-500 disabled:opacity-50"
        >
          {starting ? 'Starting…' : '+ Start demo incident run'}
        </button>
        <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
          Spins up a fresh agent run against a canned PagerDuty-style alert. No external services touched in demo mode.
        </p>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        <div className="px-1 py-1 text-[10px] uppercase tracking-wide text-slate-500">recent runs</div>
        {runs.length === 0 && (
          <div className="px-2 py-4 text-xs text-slate-500">No runs yet — click the button above.</div>
        )}
        <ul className="space-y-1">
          {runs.map((run) => {
            const active = run.id === selectedRunId;
            return (
              <li key={run.id}>
                <button
                  type="button"
                  onClick={() => onSelect(run.id)}
                  className={`block w-full rounded-md px-2 py-2 text-left transition hover:bg-slate-900/80 ${
                    active ? 'bg-slate-900 ring-1 ring-inset ring-slate-700' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm text-slate-200">{run.title}</span>
                    <RunStatusPill status={run.status} />
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                    <span>step {run.currentStepIndex}/{run.totalSteps}</span>
                    <span>·</span>
                    <span>{formatRelative(run.createdAt)}</span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
