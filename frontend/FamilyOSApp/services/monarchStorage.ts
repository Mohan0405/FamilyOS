import * as SQLite from 'expo-sqlite';
import AsyncStorage from '@react-native-async-storage/async-storage';

const DB_NAME            = 'familyos.db';
const KEY_LAST_IMPORT    = 'monarch_last_import';
const KEY_IMPORT_COUNT   = 'monarch_import_count';
const KEY_INSIGHTS       = 'monarch_insights';     // JSON array, last 4

let _db: SQLite.SQLiteDatabase | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (_db) return _db;
  _db = await SQLite.openDatabaseAsync(DB_NAME);
  await _db.execAsync(`
    CREATE TABLE IF NOT EXISTS monarch_transactions (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      date      TEXT NOT NULL,
      merchant  TEXT NOT NULL,
      category  TEXT NOT NULL DEFAULT 'Other',
      account   TEXT NOT NULL DEFAULT '',
      amount    REAL NOT NULL,
      tags      TEXT DEFAULT '',
      notes     TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_mt_date     ON monarch_transactions(date);
    CREATE INDEX IF NOT EXISTS idx_mt_category ON monarch_transactions(category);
    CREATE INDEX IF NOT EXISTS idx_mt_account  ON monarch_transactions(account);
  `);
  return _db;
}

// ── Types ──────────────────────────────────────────────────────────────────

export interface Transaction {
  id?:        number;
  date:       string;    // YYYY-MM-DD
  merchant:   string;
  category:   string;
  account:    string;
  amount:     number;    // negative = expense, positive = income
  tags:       string;
  notes:      string;
  created_at: string;
}

// ── Transactions ───────────────────────────────────────────────────────────

/** Replace all transactions (full reimport). */
export async function replaceTransactions(txns: Transaction[]): Promise<void> {
  const db  = await getDb();
  const now = new Date().toISOString();
  await db.withTransactionAsync(async () => {
    await db.execAsync('DELETE FROM monarch_transactions');
    for (const t of txns) {
      await db.runAsync(
        `INSERT INTO monarch_transactions
           (date, merchant, category, account, amount, tags, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [t.date, t.merchant, t.category, t.account,
         t.amount, t.tags ?? '', t.notes ?? '', now]
      );
    }
  });
}

export async function getAllTransactions(): Promise<Transaction[]> {
  const db = await getDb();
  return db.getAllAsync<Transaction>(
    'SELECT * FROM monarch_transactions ORDER BY date DESC'
  );
}

export async function getTransactionCount(): Promise<number> {
  const db = await getDb();
  const r  = await db.getFirstAsync<{ n: number }>(
    'SELECT COUNT(*) as n FROM monarch_transactions'
  );
  return r?.n ?? 0;
}

// ── Metadata ───────────────────────────────────────────────────────────────

export async function getLastImportMeta(): Promise<{ date: string | null; count: number }> {
  const [date, countStr] = await Promise.all([
    AsyncStorage.getItem(KEY_LAST_IMPORT),
    AsyncStorage.getItem(KEY_IMPORT_COUNT),
  ]);
  return { date, count: countStr ? parseInt(countStr, 10) : 0 };
}

export async function setLastImportMeta(date: string, count: number): Promise<void> {
  await AsyncStorage.multiSet([
    [KEY_LAST_IMPORT,  date],
    [KEY_IMPORT_COUNT, String(count)],
  ]);
}

// ── AI insights cache (last 4 weeks) ──────────────────────────────────────

export async function saveInsight(text: string): Promise<void> {
  const raw     = await AsyncStorage.getItem(KEY_INSIGHTS);
  const current = raw ? JSON.parse(raw) as { ts: string; text: string }[] : [];
  const updated = [{ ts: new Date().toISOString(), text }, ...current].slice(0, 4);
  await AsyncStorage.setItem(KEY_INSIGHTS, JSON.stringify(updated));
}

export async function loadInsights(): Promise<{ ts: string; text: string }[]> {
  const raw = await AsyncStorage.getItem(KEY_INSIGHTS);
  return raw ? JSON.parse(raw) : [];
}
