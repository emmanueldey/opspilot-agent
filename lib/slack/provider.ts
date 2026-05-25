import type { SlackMessageRecord } from '@/lib/types';

export interface SlackPostRequest {
  runId: string;
  channel: string;
  text: string;
  blocks?: unknown;
  kind: SlackMessageRecord['kind'];
  threadTs?: string | null;
  approvalId?: string | null;
}

export interface SlackProvider {
  readonly name: string;
  post(req: SlackPostRequest): Promise<SlackMessageRecord>;
  list(runId: string): Promise<SlackMessageRecord[]>;
}
