import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_TXNS         = 'monarch_transactions_json';
const KEY_LAST_IMPORT  = 'monarch_last_import';
const KEY_IMPORT_COUNT = 'monarch_import_count';
const KEY_INSIGHTS     = 'monarch_insights';

// ── Types (mirror native) ──────────────────────────────────────────────────

export interface Transaction {
  id?:        number;
  date:       string;
  merchant:   string;
  category:   string;
  account:    string;
  amount:     number;
  tags:       string;
  notes:      string;
  created_at: string;
}

// ── Transactions ───────────────────────────────────────────────────────────

export async function replaceTransactions(txns: Transaction[]): Promise<void> {
  const now     = new Date().toISOString();
  const stamped = txns.map((t, i) => ({ ...t, id: i + 1, created_at: now }));
  await AsyncStorage.setItem(KEY_TXNS, JSON.stringify(stamped));
}

export async function getAllTransactions(): Promise<Transaction[]> {
  const raw = await AsyncStorage.getItem(KEY_TXNS);
  return raw ? JSON.parse(raw) : [];
}

export async function getTransactionCount(): Promise<number> {
  const txns = await getAllTransactions();
  return txns.length;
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

// ── AI insights ────────────────────────────────────────────────────────────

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
