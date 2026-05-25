'use client';
import { useEffect, useRef } from 'react';
import type { SlackMessageRecord } from '@/lib/types';
import { formatTime } from '@/lib/client/format';

interface Props {
  messages: SlackMessageRecord[];
  channel?: string;
}

// Render a minimal Slack-like timeline so the demo shows what an operator
// would see in #incidents. Block Kit is intentionally not parsed; the mock
// provider stores the rendered text and a kind discriminator that we map
// to a coloured rail.
const KIND_RAIL: Record<SlackMessageRecord['kind'], string> = {
  info: 'bg-blue-500/60',
  approval: 'bg-amber-500/70',
  update: 'bg-slate-500/60',
  resolution: 'bg-emerald-500/70',
};

export function MockSlack({ messages, channel = '#incidents' }: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  const visible = channel ? messages.filter((m) => m.channel === channel) : messages;

  return (
    <div className="flex h-full flex-col rounded-lg border border-slate-800 bg-slate-950/60">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-emerald-400" />
          <div className="text-sm font-medium text-slate-100">{channel}</div>
          <span className="rounded-md bg-slate-800 px-1.5 py-0.5 text-[10px] uppercase tracking-wide text-slate-400">
            mock slack
          </span>
        </div>
        <div className="text-[11px] text-slate-500">{visible.length} msgs</div>
      </div>
      <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
        {visible.length === 0 && (
          <div className="py-6 text-center text-xs text-slate-500">
            Slack messages from the agent will appear here.
          </div>
        )}
        {visible.map((msg) => (
          <div key={msg.id} className="flex gap-3">
            <div className={`mt-1 size-9 shrink-0 rounded-md ${KIND_RAIL[msg.kind]} ring-1 ring-inset ring-slate-700`} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="text-sm font-semibold text-slate-100">opspilot-bot</span>
                <span className="rounded bg-slate-800 px-1 py-0.5 text-[9px] uppercase tracking-wide text-slate-500">app</span>
                <span className="text-[11px] text-slate-500">{formatTime(msg.createdAt)}</span>
              </div>
              <SlackText text={msg.text} />
              {msg.kind === 'approval' && (
                <div className="mt-2 flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-200">
                  <span>⏳</span>
                  <span>Awaiting approval in OpsPilot dashboard →</span>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// Slack-flavoured inline markup: *bold*, `code`, :emoji:. Just enough to
// render the canned scenario text faithfully; no nested parsing.
function SlackText({ text }: { text: string }) {
  const parts = text.split(/(\*[^*]+\*|`[^`]+`|:[a-z_]+:)/g);
  return (
    <p className="text-sm leading-relaxed text-slate-200">
      {parts.map((p, i) => {
        if (p.startsWith('*') && p.endsWith('*')) {
          return (
            <strong key={i} className="font-semibold text-slate-100">
              {p.slice(1, -1)}
            </strong>
          );
        }
        if (p.startsWith('`') && p.endsWith('`')) {
          return (
            <code key={i} className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[12px] text-slate-200">
              {p.slice(1, -1)}
            </code>
          );
        }
        if (/^:[a-z_]+:$/.test(p)) {
          return (
            <span key={i} className="mx-0.5 text-slate-400">
              {emoji(p)}
            </span>
          );
        }
        return <span key={i}>{p}</span>;
      })}
    </p>
  );
}

function emoji(code: string): string {
  switch (code) {
    case ':rotating_light:':
      return '🚨';
    case ':warning:':
      return '⚠️';
    case ':white_check_mark:':
      return '✅';
    default:
      return code;
  }
}
