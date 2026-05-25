import { nanoid } from 'nanoid';
import { getDb, toJson, fromJson } from '@/lib/db/client';
import { publish } from '@/lib/events';
import { scrub } from './scrubber';
import type { AuditLogEntry } from '@/lib/types';

interface AuditLogRow {
  id: string;
  run_id: string | null;
  actor: string;
  action: string;
  payload: string;
  created_at: number;
}

function rowToEntry(row: AuditLogRow): AuditLogEntry {
  return {
    id: row.id,
    runId: row.run_id,
    actor: row.actor,
    action: row.action,
    payload: fromJson<unknown>(row.payload),
    createdAt: row.created_at,
  };
}

// Append-only by convention. No update/delete pathways exposed.
export function logAudit(params: {
  runId: string | null;
  actor: string;
  action: string;
  payload: unknown;
}): AuditLogEntry {
  const entry: AuditLogEntry = {
    id: nanoid(),
    runId: params.runId,
    actor: params.actor,
    action: params.action,
    payload: scrub(params.payload),
    createdAt: Date.now(),
  };
  getDb()
    .prepare(
      `INSERT INTO audit_logs (id, run_id, actor, action, payload, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      entry.id,
      entry.runId,
      entry.actor,
      entry.action,
      toJson(entry.payload),
      entry.createdAt,
    );
  if (entry.runId) publish(entry.runId, { type: 'audit', entry });
  return entry;
}

export function listAuditLogs(opts: {
  runId?: string;
  action?: string;
  limit?: number;
  offset?: number;
}): AuditLogEntry[] {
  const limit = Math.min(opts.limit ?? 100, 500);
  const offset = opts.offset ?? 0;
  const conditions: string[] = [];
  const params: (string | number)[] = [];
  if (opts.runId) {
    conditions.push('run_id = ?');
    params.push(opts.runId);
  }
  if (opts.action) {
    conditions.push('action = ?');
    params.push(opts.action);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = getDb()
    .prepare(
      `SELECT * FROM audit_logs ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...params, limit, offset) as AuditLogRow[];
  return rows.map(rowToEntry);
}
