'use client';
import { useState } from 'react';
import type { ApprovalRecord } from '@/lib/types';

interface Props {
  approval: ApprovalRecord;
  runId: string;
}

export function ApprovalCard({ approval, runId }: Props) {
  const [submitting, setSubmitting] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function decide(decision: 'approved' | 'rejected') {
    setSubmitting(decision === 'approved' ? 'approve' : 'reject');
    setError(null);
    try {
      const res = await fetch(`/api/agents/${runId}/approve`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision, decidedBy: 'demo-user' }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `HTTP ${res.status}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit decision');
    } finally {
      setSubmitting(null);
    }
  }

  const isPending = approval.status === 'pending';

  const riskTone =
    approval.riskLevel === 'high'
      ? {
          border: 'border-rose-500/55',
          bg: 'bg-rose-500/[0.06]',
          glow: 'shadow-[0_0_44px_-12px_rgba(244,63,94,0.45)] ring-1 ring-rose-500/30',
          scoreText: 'text-rose-200',
          levelText: 'text-rose-300',
          scoreBox: 'border-rose-500/35 bg-rose-950/40',
        }
      : approval.riskLevel === 'medium'
        ? {
            border: 'border-amber-500/55',
            bg: 'bg-amber-500/[0.06]',
            glow: 'shadow-[0_0_44px_-12px_rgba(245,158,11,0.45)] ring-1 ring-amber-500/30',
            scoreText: 'text-amber-100',
            levelText: 'text-amber-300',
            scoreBox: 'border-amber-500/35 bg-amber-950/40',
          }
        : {
            border: 'border-emerald-500/55',
            bg: 'bg-emerald-500/[0.06]',
            glow: 'shadow-[0_0_32px_-12px_rgba(16,185,129,0.38)] ring-1 ring-emerald-500/25',
            scoreText: 'text-emerald-100',
            levelText: 'text-emerald-300',
            scoreBox: 'border-emerald-500/35 bg-emerald-950/40',
          };

  return (
    <div
      className={`relative overflow-hidden rounded-xl border-2 ${riskTone.border} ${riskTone.bg} ${
        isPending ? riskTone.glow : ''
      }`}
    >
      <div className="flex items-center justify-between border-b border-amber-500/30 bg-amber-500/10 px-5 py-3">
        <div className="flex items-center gap-2.5">
          <span className="relative flex size-6 items-center justify-center">
            {isPending && (
              <span className="absolute inset-0 animate-ping rounded-full bg-amber-400/60" />
            )}
            <span className="relative flex size-6 items-center justify-center rounded-full bg-amber-500/40 text-xs text-amber-100">
              ⏸
            </span>
          </span>
          <span className="text-xs font-semibold uppercase tracking-[0.22em] text-amber-200">
            human approval required · run paused
          </span>
        </div>
        <span className="text-[11px] text-amber-200/80">
          decision logged immutably · default timeout 1h
        </span>
      </div>
      <div className="p-6">
        <div className="flex items-start justify-between gap-5">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] uppercase tracking-wide text-slate-400">proposed action</div>
            <div className="mt-1.5 text-lg font-semibold leading-snug text-slate-100">
              {approval.action}
            </div>
            <div className="mt-1 text-xs text-slate-400">
              AI agent paused before executing a production action.
            </div>
          </div>
          <div
            className={`shrink-0 rounded-lg border-2 ${riskTone.scoreBox} px-5 py-3 text-right`}
          >
            <div className="text-[10px] uppercase tracking-wide text-slate-400">risk score</div>
            <div className={`text-5xl font-bold leading-none tabular-nums ${riskTone.scoreText}`}>
              {approval.riskScore}
              <span className="text-base font-medium text-slate-500">/100</span>
            </div>
            <div
              className={`mt-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] ${riskTone.levelText}`}
            >
              {approval.riskLevel} risk
            </div>
          </div>
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2">
          <div>
            <div className="mb-1.5 text-[10px] uppercase tracking-wide text-slate-500">
              why this is risky
            </div>
            <ul className="space-y-1 text-xs text-slate-300">
              {approval.riskReasons.map((r, i) => (
                <li key={i} className="flex gap-1.5">
                  <span className="text-rose-300">·</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="mb-1.5 text-[10px] uppercase tracking-wide text-slate-500">alternatives</div>
            <ul className="space-y-1 text-xs text-slate-300">
              {approval.alternatives.map((a, i) => (
                <li key={i} className="flex gap-1.5">
                  <span className="text-slate-500">·</span>
                  <span>{a}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 text-[10px] uppercase tracking-wide text-slate-500">payload</div>
          <pre className="overflow-x-auto rounded bg-slate-950/70 px-3 py-2 font-mono text-[11px] text-slate-300">
            {JSON.stringify(approval.payload, null, 2)}
          </pre>
        </div>

        {isPending && (
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => decide('approved')}
              disabled={submitting !== null}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-gradient-to-b from-emerald-400 to-emerald-600 px-6 py-3 text-base font-semibold text-emerald-950 shadow-md shadow-emerald-500/20 ring-1 ring-emerald-300/30 transition hover:from-emerald-300 hover:to-emerald-500 disabled:opacity-50"
            >
              {submitting === 'approve' ? 'Approving…' : '✓ Approve action'}
            </button>
            <button
              type="button"
              onClick={() => decide('rejected')}
              disabled={submitting !== null}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-md border-2 border-rose-500/50 bg-rose-950/30 px-6 py-3 text-base font-semibold text-rose-200 transition hover:border-rose-400 hover:bg-rose-950/50 hover:text-rose-100 disabled:opacity-50"
            >
              {submitting === 'reject' ? 'Rejecting…' : '✗ Reject'}
            </button>
          </div>
        )}
        {!isPending && (
          <div className="mt-4 text-xs text-slate-400">
            <span className="font-medium text-slate-200">
              {approval.status === 'approved' ? 'Approved' : 'Rejected'}
            </span>{' '}
            by {approval.decidedBy ?? 'unknown'} at{' '}
            {approval.decidedAt ? new Date(approval.decidedAt).toLocaleTimeString() : '—'}
          </div>
        )}
        {error && <div className="mt-2 text-xs text-rose-300">{error}</div>}
      </div>
    </div>
  );
}
