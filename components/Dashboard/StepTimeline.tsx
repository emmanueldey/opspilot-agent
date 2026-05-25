'use client';
import type { AgentRunStep, LlmCallRecord } from '@/lib/types';
import { StepStatusPill } from './StatusPill';
import { durationMs, formatCost, formatTokens } from '@/lib/client/format';

interface Props {
  steps: AgentRunStep[];
  llmCalls: LlmCallRecord[];
  selectedStepId: string | null;
  onSelectStep(stepId: string): void;
}

function kindIcon(kind: AgentRunStep['kind']): string {
  switch (kind) {
    case 'llm_call':
      return '◇';
    case 'tool_execution':
      return '▣';
    case 'approval':
      return '✦';
  }
}

export function StepTimeline({ steps, llmCalls, selectedStepId, onSelectStep }: Props) {
  return (
    <ol className="relative space-y-2">
      <div className="absolute left-[14px] top-2 bottom-2 w-px bg-slate-800" aria-hidden />
      {steps.map((step) => {
        const llm = llmCalls.find((c) => c.stepId === step.id);
        const isActive = step.id === selectedStepId;
        return (
          <li key={step.id}>
            <button
              type="button"
              onClick={() => onSelectStep(step.id)}
              className={`group relative flex w-full items-start gap-3 rounded-lg border border-transparent px-2 py-2 text-left transition hover:border-slate-700 hover:bg-slate-900/60 ${
                isActive ? 'border-slate-700 bg-slate-900/80' : ''
              }`}
            >
              <span
                className={`relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border border-slate-700 bg-slate-950 text-[13px] ${
                  step.status === 'running'
                    ? 'text-blue-300 ring-2 ring-blue-500/40 animate-pulse'
                    : step.status === 'completed'
                      ? 'text-emerald-300'
                      : step.status === 'failed'
                        ? 'text-rose-300'
                        : 'text-slate-500'
                }`}
              >
                {kindIcon(step.kind)}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500">
                    Step {step.stepIndex + 1}
                  </span>
                  <StepStatusPill status={step.status} />
                </div>
                <p className="mt-0.5 truncate text-sm text-slate-200">{step.title}</p>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                  <span className="uppercase tracking-wide">{step.kind.replace('_', ' ')}</span>
                  <span>{durationMs(step.startedAt, step.completedAt)}</span>
                  {llm && (
                    <>
                      <span>{llm.model}</span>
                      <span>{formatTokens(llm.tokensIn + llm.tokensOut)} tok</span>
                      <span>{formatCost(llm.costUsd)}</span>
                    </>
                  )}
                </div>
              </div>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
