'use client';
import type { AgentRunStep, LlmCallRecord } from '@/lib/types';
import { formatCost, formatTokens, formatTime, durationMs } from '@/lib/client/format';

interface Props {
  step: AgentRunStep | null;
  llmCall: LlmCallRecord | null;
}

export function StepDetail({ step, llmCall }: Props) {
  if (!step) {
    return (
      <div className="rounded-lg border border-dashed border-slate-800 px-4 py-10 text-center text-sm text-slate-500">
        Select a step to inspect its inputs, outputs, and metrics.
      </div>
    );
  }
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/60">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div>
          <div className="text-[11px] uppercase tracking-wide text-slate-500">
            {step.kind.replace('_', ' ')} · step {step.stepIndex + 1}
          </div>
          <div className="text-sm text-slate-100">{step.title}</div>
        </div>
        <div className="text-right text-[11px] text-slate-500">
          {step.startedAt && <div>started {formatTime(step.startedAt)}</div>}
          {step.completedAt && (
            <div>
              done {formatTime(step.completedAt)} · {durationMs(step.startedAt, step.completedAt)}
            </div>
          )}
        </div>
      </div>

      {llmCall && (
        <div className="border-b border-slate-800 px-4 py-3">
          <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400">
            <span>
              <span className="text-slate-500">model</span>{' '}
              <span className="font-mono">{llmCall.model}</span>
            </span>
            <span>
              <span className="text-slate-500">tokens</span>{' '}
              <span className="font-mono">
                {formatTokens(llmCall.tokensIn)} in · {formatTokens(llmCall.tokensOut)} out
              </span>
            </span>
            <span>
              <span className="text-slate-500">cost</span>{' '}
              <span className="font-mono">{formatCost(llmCall.costUsd)}</span>
            </span>
            <span>
              <span className="text-slate-500">latency</span>{' '}
              <span className="font-mono">{llmCall.latencyMs}ms</span>
            </span>
          </div>
          <details className="group">
            <summary className="cursor-pointer text-[11px] uppercase tracking-wide text-slate-500 hover:text-slate-300">
              system prompt
            </summary>
            <pre className="mt-1 whitespace-pre-wrap rounded bg-slate-900/80 px-3 py-2 text-xs text-slate-400">
              {llmCall.systemPrompt}
            </pre>
          </details>
          <details className="mt-2 group">
            <summary className="cursor-pointer text-[11px] uppercase tracking-wide text-slate-500 hover:text-slate-300">
              user prompt
            </summary>
            <pre className="mt-1 whitespace-pre-wrap rounded bg-slate-900/80 px-3 py-2 text-xs text-slate-400">
              {llmCall.userPrompt}
            </pre>
          </details>
        </div>
      )}

      <div className="px-4 py-3">
        {step.status === 'failed' && step.error && (
          <div className="mb-3 rounded border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {step.error}
          </div>
        )}
        {step.kind === 'llm_call' && step.output != null ? (
          <ResponseBlock
            label="response"
            value={(step.output as { text?: string }).text ?? ''}
          />
        ) : null}
        {step.kind !== 'llm_call' ? (
          <>
            {step.input != null ? <JsonBlock label="input" value={step.input} /> : null}
            {step.output != null ? <JsonBlock label="output" value={step.output} /> : null}
          </>
        ) : null}
      </div>
    </div>
  );
}

function ResponseBlock({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="mb-1 text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className="whitespace-pre-wrap rounded bg-slate-900/80 px-3 py-2 text-sm leading-relaxed text-slate-200">
        {value}
      </div>
    </div>
  );
}

function JsonBlock({ label, value }: { label: string; value: unknown }) {
  return (
    <div className="mt-2 first:mt-0">
      <div className="mb-1 text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <pre className="overflow-x-auto rounded bg-slate-900/80 px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-300">
        {JSON.stringify(value, null, 2)}
      </pre>
    </div>
  );
}
