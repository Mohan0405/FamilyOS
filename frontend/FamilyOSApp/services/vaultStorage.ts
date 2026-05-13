/**
 * Vault local storage for FamilyOSApp.
 * Uses expo-sqlite v15+ async API (openDatabaseAsync).
 *
 * Pattern: read from SQLite first → show instantly → sync Drive in background → upsert.
 */

import * as SQLite from 'expo-sqlite';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DriveFile } from './backendApi';

const DB_NAME        = 'familyos.db';
const LAST_SYNC_KEY  = 'lastSync_vault';

// Module-level db promise — opened once, reused everywhere
let _db: SQLite.SQLiteDatabase | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (_db) return _db;
  _db = await SQLite.openDatabaseAsync(DB_NAME);
  await _db.execAsync(`
    CREATE TABLE IF NOT EXISTS vault_docs (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT    NOT NULL,
      category      TEXT    NOT NULL DEFAULT 'Other',
      drive_file_id TEXT    UNIQUE NOT NULL,
      expiry_date   TEXT,
      status        TEXT    DEFAULT 'ok',
      mime_type     TEXT,
      modified_time TEXT,
      view_url      TEXT,
      synced_at     TEXT,
      created_at    TEXT    NOT NULL
    )
  `);
  // Migrations: silently ignored if columns already exist
  for (const col of ['mime_type', 'modified_time', 'view_url', 'synced_at']) {
    await _db.execAsync(`ALTER TABLE vault_docs ADD COLUMN ${col} TEXT`).catch(() => {});
  }
  return _db;
}

// ── Types ─────────────────────────────────────────────────────────────────

export interface LocalVaultDoc {
  id:            number;
  name:          string;
  category:      string;
  drive_file_id: string;
  expiry_date:   string | null;
  status:        string;
  mime_type:     string | null;
  modified_time: string | null;
  view_url:      string | null;
  synced_at:     string | null;
  created_at:    string;
}

// ── CRUD ──────────────────────────────────────────────────────────────────

/** Read all vault docs from SQLite. Returns [] if table is empty. */
export async function loadLocalDocs(): Promise<LocalVaultDoc[]> {
  const db = await getDb();
  return db.getAllAsync<LocalVaultDoc>(
    'SELECT * FROM vault_docs ORDER BY category, name'
  );
}

/**
 * Upsert Drive files returned by /vault/sync.
 * Updates name, category, mime_type, modified_time, view_url, synced_at
 * on conflict so stale rows are always refreshed.
 */
export async function upsertDocs(files: DriveFile[]): Promise<void> {
  if (files.length === 0) return;
  const db  = await getDb();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    for (const f of files) {
      await db.runAsync(
        `INSERT INTO vault_docs
           (name, category, drive_file_id, expiry_date, status,
            mime_type, modified_time, view_url, synced_at, created_at)
         VALUES (?, ?, ?, NULL, 'ok', ?, ?, ?, ?, ?)
         ON CONFLICT(drive_file_id) DO UPDATE SET
           name          = excluded.name,
           category      = excluded.category,
           mime_type     = excluded.mime_type,
           modified_time = excluded.modified_time,
           view_url      = excluded.view_url,
           synced_at     = excluded.synced_at`,
        [f.name, f.category, f.id,
         f.mimeType, f.modifiedTime, f.view_url, now, now]
      );
    }
  });
}

// ── Last sync timestamp ────────────────────────────────────────────────────

export async function getLastSync(): Promise<string | null> {
  return AsyncStorage.getItem(LAST_SYNC_KEY);
}

export async function setLastSync(): Promise<void> {
  await AsyncStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
}
