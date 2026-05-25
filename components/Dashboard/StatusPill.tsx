import type { RunStatus, StepStatus } from '@/lib/types';

const RUN_STYLES: Record<RunStatus, string> = {
  queued: 'bg-slate-700/60 text-slate-300 ring-slate-600',
  running: 'bg-blue-500/15 text-blue-300 ring-blue-500/40',
  executing: 'bg-blue-500/15 text-blue-300 ring-blue-500/40',
  awaiting_approval: 'bg-amber-500/15 text-amber-300 ring-amber-500/40 animate-pulse',
  completed: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/40',
  failed: 'bg-rose-500/15 text-rose-300 ring-rose-500/40',
};

const STEP_STYLES: Record<StepStatus, string> = {
  pending: 'bg-slate-700/40 text-slate-400 ring-slate-600',
  running: 'bg-blue-500/15 text-blue-300 ring-blue-500/40',
  completed: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/40',
  failed: 'bg-rose-500/15 text-rose-300 ring-rose-500/40',
  skipped: 'bg-slate-700/40 text-slate-500 ring-slate-700',
};

export function RunStatusPill({ status }: { status: RunStatus }) {
  const isAwaiting = status === 'awaiting_approval';
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full ring-1 ring-inset font-medium ${
        isAwaiting
          ? 'px-3 py-1 text-[13px] tracking-wide'
          : 'px-2.5 py-0.5 text-xs'
      } ${RUN_STYLES[status]}`}
    >
      <span
        className={`rounded-full bg-current opacity-80 ${isAwaiting ? 'size-2' : 'size-1.5'}`}
      />
      {status.replace('_', ' ')}
    </span>
  );
}

export function StepStatusPill({ status }: { status: StepStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wide font-medium ring-1 ring-inset ${STEP_STYLES[status]}`}
    >
      {status}
    </span>
  );
}
