'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AgentRun } from '@/lib/types';
import { useRunStream } from '@/lib/client/useRunStream';
import { RunsSidebar } from './RunsSidebar';
import { StepTimeline } from './StepTimeline';
import { StepDetail } from './StepDetail';
import { ApprovalCard } from './ApprovalCard';
import { MockSlack } from './MockSlack';
import { AuditLog } from './AuditLog';
import { MetricsStrip } from './MetricsStrip';
import { RunStatusPill } from './StatusPill';

interface Props {
  initialRuns: AgentRun[];
}

export function Dashboard({ initialRuns }: Props) {
  const [runs, setRuns] = useState<AgentRun[]>(initialRuns);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(initialRuns[0]?.id ?? null);
  const [starting, setStarting] = useState(false);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);

  const snapshot = useRunStream(selectedRunId);

  // Keep the sidebar's run list in sync with stream events on the active run.
  useEffect(() => {
    if (!snapshot?.run) return;
    setRuns((prev) => {
      const idx = prev.findIndex((r) => r.id === snapshot.run.id);
      if (idx === -1) return [snapshot.run, ...prev];
      const next = prev.slice();
      next[idx] = snapshot.run;
      return next;
    });
  }, [snapshot?.run]);

  // Auto-focus the most recently started/running step so the detail pane
  // tracks the agent rather than getting stuck on step 1.
  useEffect(() => {
    if (!snapshot?.steps?.length) return;
    const running = snapshot.steps.find((s) => s.status === 'running');
    const latest = running ?? snapshot.steps[snapshot.steps.length - 1];
    setSelectedStepId((prev) => prev ?? latest.id);
  }, [snapshot?.steps]);

  const selectedStep = useMemo(
    () => snapshot?.steps.find((s) => s.id === selectedStepId) ?? null,
    [snapshot?.steps, selectedStepId],
  );
  const selectedLlmCall = useMemo(
    () => (selectedStep ? snapshot?.llmCalls.find((c) => c.stepId === selectedStep.id) ?? null : null),
    [snapshot?.llmCalls, selectedStep],
  );

  const startRun = useCallback(async () => {
    setStarting(true);
    try {
      const res = await fetch('/api/agents/execute', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ scenario: 'incident-triage' }),
      });
      const body = (await res.json()) as { run?: AgentRun; error?: string };
      if (!res.ok || !body.run) throw new Error(body.error ?? `HTTP ${res.status}`);
      setRuns((prev) => [body.run!, ...prev.filter((r) => r.id !== body.run!.id)]);
      setSelectedRunId(body.run.id);
      setSelectedStepId(null);
    } finally {
      setStarting(false);
    }
  }, []);

  return (
    <div className="grid h-[100dvh] grid-cols-[280px_minmax(0,1fr)_440px] bg-slate-950 text-slate-100">
      <RunsSidebar
        runs={runs}
        selectedRunId={selectedRunId}
        onSelect={(id) => {
          setSelectedRunId(id);
          setSelectedStepId(null);
        }}
        onStart={startRun}
        starting={starting}
      />

      <main className="flex h-full min-h-0 flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b border-slate-800 px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="flex size-8 items-center justify-center rounded-md bg-gradient-to-br from-indigo-500 to-violet-600 text-base font-bold shadow-lg shadow-indigo-500/20">
              O
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold tracking-tight">OpsPilot</span>
                <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-300">
                  demo
                </span>
              </div>
              <div className="text-[11px] text-slate-400">
                AI ops agents · human-approval gates · immutable audit · live cost tracking
              </div>
            </div>
          </div>
          {snapshot?.run && (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[11px] text-slate-500">current run</div>
                <div className="max-w-[360px] truncate text-sm text-slate-200">{snapshot.run.title}</div>
              </div>
              <RunStatusPill status={snapshot.run.status} />
            </div>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {!snapshot && (
            <EmptyState onStart={startRun} starting={starting} />
          )}
          {snapshot && (
            <div className="space-y-4">
              <MetricsStrip
                run={snapshot.run}
                steps={snapshot.steps}
                llmCalls={snapshot.llmCalls}
                approvals={snapshot.approvals}
                audit={snapshot.audit}
              />

              {snapshot.pendingApproval && (
                <ApprovalCard approval={snapshot.pendingApproval} runId={snapshot.run.id} />
              )}

              <div
                className={`grid gap-4 transition-all duration-300 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] ${
                  snapshot.pendingApproval
                    ? 'pointer-events-none opacity-40 blur-[1.5px] saturate-75'
                    : ''
                }`}
                aria-hidden={snapshot.pendingApproval ? true : undefined}
              >
                <section>
                  <SectionTitle title="execution timeline" subtitle="state machine · persisted per step" />
                  <StepTimeline
                    steps={snapshot.steps}
                    llmCalls={snapshot.llmCalls}
                    selectedStepId={selectedStepId}
                    onSelectStep={setSelectedStepId}
                  />
                </section>
                <section>
                  <SectionTitle title="step inspector" subtitle="inputs · outputs · llm cost" />
                  <StepDetail step={selectedStep} llmCall={selectedLlmCall} />
                </section>
              </div>

              <section>
                <SectionTitle
                  title="audit log"
                  subtitle="immutable · append-only · pii-scrubbed"
                />
                <AuditLog entries={snapshot.audit} />
              </section>
            </div>
          )}
        </div>
      </main>

      <aside className="flex h-full min-h-0 flex-col border-l border-slate-800 bg-slate-950/40 p-3">
        {snapshot ? (
          <MockSlack messages={snapshot.slackMessages} channel="#incidents" />
        ) : (
          <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-800 text-center text-xs text-slate-500">
            Mock Slack appears here once a run starts.
          </div>
        )}
      </aside>
    </div>
  );
}

function SectionTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-2 flex items-baseline justify-between">
      <h2 className="text-[11px] uppercase tracking-[0.2em] text-slate-400">{title}</h2>
      <span className="text-[10px] text-slate-500">{subtitle}</span>
    </div>
  );
}

function EmptyState({ onStart, starting }: { onStart(): void; starting: boolean }) {
  const pillars: { title: string; body: string; icon: string }[] = [
    {
      title: 'Human-in-the-loop approvals',
      body: 'Destructive actions pause for an explicit human OK. Risk score, reasons, and alternatives are surfaced inline.',
      icon: '✦',
    },
    {
      title: 'Immutable audit trail',
      body: 'Every LLM call, tool execution, and approval decision is logged append-only with PII scrubbed before persistence.',
      icon: '◉',
    },
    {
      title: 'Live cost tracking',
      body: 'Token counts and per-call USD spend stream to the dashboard as the agent runs — no waiting for a billing dump.',
      icon: '◇',
    },
  ];
  return (
    <div className="mx-auto mt-10 max-w-2xl">
      <div className="rounded-xl border border-slate-800 bg-slate-950/40 p-8">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 text-base font-bold shadow-lg shadow-indigo-500/20">
            O
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-100">
              An AI agent operating system for ops teams
            </h1>
            <p className="text-sm text-slate-400">
              Multi-step LLM workflows run as a deterministic state machine, with the gates that
              make them safe to deploy in production.
            </p>
          </div>
        </div>

        <ul className="mt-6 grid gap-3 sm:grid-cols-3">
          {pillars.map((p) => (
            <li
              key={p.title}
              className="rounded-lg border border-slate-800 bg-slate-900/40 p-3"
            >
              <div className="text-base text-indigo-300">{p.icon}</div>
              <div className="mt-1.5 text-[13px] font-semibold text-slate-100">{p.title}</div>
              <div className="mt-1 text-[11px] leading-snug text-slate-400">{p.body}</div>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex items-center justify-between rounded-md border border-slate-800 bg-slate-900/50 px-4 py-3">
          <div>
            <div className="text-sm font-medium text-slate-100">Run the incident-triage demo</div>
            <div className="text-[11px] text-slate-500">
              8 steps · 3 LLM calls · 1 human-approval gate · ~5 seconds
            </div>
          </div>
          <button
            type="button"
            onClick={onStart}
            disabled={starting}
            className="inline-flex items-center gap-1.5 rounded-md bg-gradient-to-b from-indigo-500 to-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:from-indigo-400 hover:to-indigo-500 disabled:opacity-50"
          >
            {starting ? 'Starting…' : 'Start run →'}
          </button>
        </div>
      </div>
    </div>
  );
}
