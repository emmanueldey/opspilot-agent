'use client';
import type { AgentRun, AgentRunStep, ApprovalRecord, AuditLogEntry, LlmCallRecord } from '@/lib/types';
import { formatCost, formatTokens } from '@/lib/client/format';

interface Props {
  run: AgentRun;
  steps: AgentRunStep[];
  llmCalls: LlmCallRecord[];
  approvals: ApprovalRecord[];
  audit: AuditLogEntry[];
}

// Five metrics, one per "pillar" the dashboard is selling, plus progress.
// Order is deliberate: cost → tokens (cost-detail) → approvals (HITL) →
// steps (progress) → audit (audit-trail). A first screenshot of this strip
// alone should imply the entire product story.
export function MetricsStrip({ run, steps, llmCalls, approvals, audit }: Props) {
  const totalCost = llmCalls.reduce((s, c) => s + c.costUsd, 0);
  const totalTokens = llmCalls.reduce((s, c) => s + c.tokensIn + c.tokensOut, 0);
  const completed = steps.filter((s) => s.status === 'completed').length;
  const approvalsCleared = approvals.filter((a) => a.status === 'approved').length;
  const approvalsTotal = approvals.length;

  const stepsPct = run.totalSteps > 0 ? Math.round((completed / run.totalSteps) * 100) : 0;

  const metrics: {
    label: string;
    value: string;
    hint: string;
    tone?: string;
    icon: string;
    iconTone: string;
    progress?: { pct: number; barTone: string };
    valueClass?: string;
  }[] = [
    {
      label: 'llm spend',
      value: formatCost(totalCost),
      hint: `${llmCalls.length} call${llmCalls.length === 1 ? '' : 's'} · live cost`,
      tone: 'text-indigo-200',
      icon: '◈',
      iconTone: 'text-indigo-400',
    },
    {
      label: 'tokens',
      value: formatTokens(totalTokens),
      hint: 'in + out',
      icon: '⌬',
      iconTone: 'text-sky-400',
    },
    {
      label: 'human approvals',
      value: approvalsTotal === 0 ? '0' : `${approvalsCleared}/${approvalsTotal}`,
      hint: approvalsTotal === 0 ? 'no gates triggered' : 'HITL gates cleared',
      tone: approvalsTotal > 0 ? 'text-amber-200' : undefined,
      icon: '✦',
      iconTone: 'text-amber-400',
    },
    {
      label: 'steps',
      value: `${completed}/${run.totalSteps}`,
      hint: `${stepsPct}% · state-machine progress`,
      tone: 'text-slate-50',
      icon: '◯',
      iconTone: 'text-blue-400',
      progress: { pct: stepsPct, barTone: 'bg-blue-400/80' },
      valueClass: 'text-xl',
    },
    {
      label: 'audit entries',
      value: String(audit.length),
      hint: 'append-only · immutable',
      tone: 'text-emerald-200',
      icon: '◉',
      iconTone: 'text-emerald-400',
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
      {metrics.map((m) => (
        <div
          key={m.label}
          className="rounded-md border border-slate-800 bg-slate-950/60 px-3 py-2"
        >
          <div className="flex items-center gap-1.5">
            <span className={`text-[11px] leading-none ${m.iconTone}`}>{m.icon}</span>
            <span className="text-[10px] uppercase tracking-wide text-slate-500">{m.label}</span>
          </div>
          <div
            className={`mt-0.5 font-semibold tabular-nums ${m.valueClass ?? 'text-lg'} ${
              m.tone ?? 'text-slate-100'
            }`}
          >
            {m.value}
          </div>
          {m.progress ? (
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-800/80">
              <div
                className={`h-full rounded-full transition-all duration-300 ${m.progress.barTone}`}
                style={{ width: `${m.progress.pct}%` }}
              />
            </div>
          ) : null}
          <div className="mt-0.5 text-[10px] text-slate-500">{m.hint}</div>
        </div>
      ))}
    </div>
  );
}
