import { nanoid } from 'nanoid';
import { getDb, toJson, fromJson } from '@/lib/db/client';
import { publish } from '@/lib/events';
import type { SlackMessageRecord } from '@/lib/types';
import type { SlackPostRequest, SlackProvider } from './provider';

interface SlackRow {
  id: string;
  run_id: string;
  channel: string;
  thread_ts: string | null;
  kind: SlackMessageRecord['kind'];
  text: string;
  blocks: string | null;
  approval_id: string | null;
  created_at: number;
}

function rowToRecord(row: SlackRow): SlackMessageRecord {
  return {
    id: row.id,
    runId: row.run_id,
    channel: row.channel,
    threadTs: row.thread_ts,
    kind: row.kind,
    text: row.text,
    blocks: fromJson<unknown>(row.blocks),
    approvalId: row.approval_id,
    createdAt: row.created_at,
  };
}

// Records "sent" messages to the DB and emits a stream event so the UI's
// mock-Slack panel can render them as if they came from a real workspace.
export class MockSlackProvider implements SlackProvider {
  readonly name = 'mock';

  async post(req: SlackPostRequest): Promise<SlackMessageRecord> {
    const record: SlackMessageRecord = {
      id: nanoid(),
      runId: req.runId,
      channel: req.channel,
      threadTs: req.threadTs ?? null,
      kind: req.kind,
      text: req.text,
      blocks: req.blocks ?? null,
      approvalId: req.approvalId ?? null,
      createdAt: Date.now(),
    };
    getDb()
      .prepare(
        `INSERT INTO slack_messages (id, run_id, channel, thread_ts, kind, text, blocks, approval_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        record.id,
        record.runId,
        record.channel,
        record.threadTs,
        record.kind,
        record.text,
        record.blocks ? toJson(record.blocks) : null,
        record.approvalId,
        record.createdAt,
      );
    publish(req.runId, { type: 'slack_message', message: record });
    return record;
  }

  async list(runId: string): Promise<SlackMessageRecord[]> {
    const rows = getDb()
      .prepare(
        `SELECT * FROM slack_messages WHERE run_id = ? ORDER BY created_at ASC`,
      )
      .all(runId) as SlackRow[];
    return rows.map(rowToRecord);
  }
}
