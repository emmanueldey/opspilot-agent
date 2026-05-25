'use client';
import type { AuditLogEntry } from '@/lib/types';
import { formatTime } from '@/lib/client/format';

interface Props {
  entries: AuditLogEntry[];
}

export function AuditLog({ entries }: Props) {
  if (entries.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-slate-800 px-4 py-6 text-center text-xs text-slate-500">
        Audit entries will stream in as the agent runs.
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-lg border border-slate-800">
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-900/60 text-[10px] uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-1.5 font-medium">time</th>
            <th className="px-3 py-1.5 font-medium">actor</th>
            <th className="px-3 py-1.5 font-medium">action</th>
            <th className="px-3 py-1.5 font-medium">payload</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70 bg-slate-950/40">
          {entries.map((e) => (
            <tr key={e.id} className="text-slate-300">
              <td className="whitespace-nowrap px-3 py-1.5 font-mono text-slate-500">
                {formatTime(e.createdAt)}
              </td>
              <td className="whitespace-nowrap px-3 py-1.5">
                <ActorBadge actor={e.actor} />
              </td>
              <td className="whitespace-nowrap px-3 py-1.5 font-mono text-slate-200">{e.action}</td>
              <td className="px-3 py-1.5 font-mono text-[11px] text-slate-500">
                <span className="line-clamp-1 max-w-[420px]">
                  {JSON.stringify(e.payload)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ActorBadge({ actor }: { actor: string }) {
  const tone = actor.startsWith('user:')
    ? 'bg-amber-500/15 text-amber-300'
    : actor === 'agent'
      ? 'bg-blue-500/15 text-blue-300'
      : 'bg-slate-700/60 text-slate-300';
  return <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${tone}`}>{actor}</span>;
}
