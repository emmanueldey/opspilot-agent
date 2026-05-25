'use client';
import { useEffect, useReducer } from 'react';
import type {
  AgentRun,
  AgentRunStep,
  ApprovalRecord,
  AuditLogEntry,
  LlmCallRecord,
  RunEvent,
  SlackMessageRecord,
} from '@/lib/types';

export interface RunSnapshot {
  run: AgentRun;
  steps: AgentRunStep[];
  approvals: ApprovalRecord[];
  pendingApproval: ApprovalRecord | null;
  llmCalls: LlmCallRecord[];
  slackMessages: SlackMessageRecord[];
  audit: AuditLogEntry[];
}

type State = RunSnapshot | null;

type Action =
  | { type: 'reset' }
  | { type: 'snapshot'; snapshot: RunSnapshot }
  | { type: 'event'; event: RunEvent };

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const idx = list.findIndex((x) => x.id === item.id);
  if (idx === -1) return [...list, item];
  const next = list.slice();
  next[idx] = item;
  return next;
}

function reducer(state: State, action: Action): State {
  if (action.type === 'reset') return null;
  if (action.type === 'snapshot') return action.snapshot;
  if (!state) return state;
  const event = action.event;
  switch (event.type) {
    case 'run_state':
      return { ...state, run: event.run };
    case 'step_started':
    case 'step_completed':
      return { ...state, steps: upsertById(state.steps, event.step) };
    case 'llm_call':
      return { ...state, llmCalls: upsertById(state.llmCalls, event.record) };
    case 'tool_execution':
      // Tool executions are surfaced via the step's output payload — the
      // raw record is also useful for the audit timeline so we mirror it
      // there via the audit log entries that the executor emits.
      return state;
    case 'approval_requested':
      return {
        ...state,
        approvals: upsertById(state.approvals, event.approval),
        pendingApproval: event.approval,
      };
    case 'approval_decided':
      return {
        ...state,
        approvals: upsertById(state.approvals, event.approval),
        pendingApproval: null,
      };
    case 'slack_message':
      return { ...state, slackMessages: upsertById(state.slackMessages, event.message) };
    case 'audit':
      return { ...state, audit: [event.entry, ...state.audit].slice(0, 200) };
    default:
      return state;
  }
}

export function useRunStream(runId: string | null): State {
  const [state, dispatch] = useReducer(reducer, null);

  useEffect(() => {
    if (!runId) {
      dispatch({ type: 'reset' });
      return;
    }
    const source = new EventSource(`/api/agents/${runId}/stream`);
    source.onmessage = (msg) => {
      try {
        const payload = JSON.parse(msg.data) as
          | { type: 'snapshot'; data: RunSnapshot }
          | RunEvent;
        if ('type' in payload && payload.type === 'snapshot') {
          dispatch({ type: 'snapshot', snapshot: payload.data });
        } else {
          dispatch({ type: 'event', event: payload as RunEvent });
        }
      } catch {
        // ignore malformed payloads
      }
    };
    source.onerror = () => {
      // EventSource auto-reconnects; nothing actionable here for the demo.
    };
    return () => source.close();
  }, [runId]);

  return state;
}
