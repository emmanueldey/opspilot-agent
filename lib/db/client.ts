import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { SCHEMA_SQL } from './schema';

// Module-level singleton so hot-reload in `next dev` doesn't open multiple
// connections to the same file (which would lock the database).
declare global {
  // eslint-disable-next-line no-var
  var __opspilotDb: Database.Database | undefined;
}

function resolveDbPath(): string {
  const envPath = process.env.OPSPILOT_DB_PATH;
  if (envPath && envPath.trim().length > 0) return envPath;
  const dir = path.join(process.cwd(), '.opspilot');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return path.join(dir, 'demo.db');
}

function initDb(): Database.Database {
  const db = new Database(resolveDbPath());
  // WAL gives us concurrent readers + a single writer, which matches how the
  // SSE stream + executor will hit the DB at the same time.
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA_SQL);
  return db;
}

export function getDb(): Database.Database {
  if (!global.__opspilotDb) {
    global.__opspilotDb = initDb();
  }
  return global.__opspilotDb;
}

// JSON helpers — SQLite stores JSON as TEXT, Postgres has JSONB; the boundary
// is the same either way and we keep the rest of the codebase typed.
export function toJson(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export function fromJson<T>(raw: string | null | undefined): T | null {
  if (raw === null || raw === undefined) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
