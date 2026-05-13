/**
 * FamilyOS Local Storage
 * All data stored on device — no cloud DB needed.
 *
 * expo-sqlite (v15+) → structured data via openDatabaseSync
 * expo-secure-store  → sensitive data (tokens, keys)
 * AsyncStorage       → simple app state (preferences, last sync time)
 */

import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ── DATABASE SETUP ────────────────────────────────────────────────────────
// openDatabaseSync replaces the removed openDatabase in expo-sqlite v15+.
const db = SQLite.openDatabaseSync('familyos.db');

export const initDatabase = () => {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS receipts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store TEXT, amount REAL, category TEXT,
      date TEXT, items TEXT, created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS pantry (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE, quantity INTEGER DEFAULT 1,
      last_bought TEXT, nutrition_score INTEGER,
      nutri_score TEXT, barcode TEXT, created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS amazon_orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT UNIQUE, item_name TEXT,
      total_amount REAL, order_date TEXT,
      return_deadline TEXT, status TEXT, created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS trips (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      destination TEXT, type TEXT,
      start_date TEXT, end_date TEXT,
      confirmation_code TEXT UNIQUE,
      property_name TEXT, created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS growth_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      date TEXT, height_inches REAL,
      weight_lbs REAL, person TEXT DEFAULT 'child',
      created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS vault_docs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT, category TEXT,
      drive_file_id TEXT UNIQUE,
      expiry_date TEXT, status TEXT DEFAULT 'ok',
      mime_type TEXT, modified_time TEXT, view_url TEXT,
      synced_at TEXT, created_at TEXT
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      monarch_id TEXT UNIQUE, date TEXT,
      merchant TEXT, amount REAL,
      category TEXT, account TEXT,
      pending INTEGER DEFAULT 0, created_at TEXT
    );
  `);

  // Migrations for vault_docs: add new columns to pre-existing databases.
  // runSync silently throws if the column already exists — catch and ignore.
  for (const col of ['mime_type', 'modified_time', 'view_url', 'synced_at']) {
    try { db.runSync(`ALTER TABLE vault_docs ADD COLUMN ${col} TEXT`); }
    catch (_) {}
  }

  console.log('FamilyOS database initialized ✅');
};

// ── PANTRY ────────────────────────────────────────────────────────────────
export const Pantry = {
  getAll: () =>
    Promise.resolve(db.getAllSync('SELECT * FROM pantry ORDER BY last_bought DESC')),

  upsert: (item) => {
    db.runSync(
      `INSERT INTO pantry
         (name, quantity, last_bought, nutrition_score, nutri_score, barcode, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET
         quantity         = excluded.quantity,
         last_bought      = excluded.last_bought,
         nutrition_score  = excluded.nutrition_score,
         nutri_score      = excluded.nutri_score`,
      [item.name, item.quantity ?? 1, item.last_bought ?? new Date().toISOString(),
       item.nutrition_score, item.nutri_score, item.barcode, new Date().toISOString()]
    );
    return Promise.resolve();
  },

  delete: (id) => {
    db.runSync('DELETE FROM pantry WHERE id = ?', [id]);
    return Promise.resolve();
  },
};

// ── RECEIPTS ─────────────────────────────────────────────────────────────
export const Receipts = {
  save: (receipt) => {
    db.runSync(
      `INSERT INTO receipts (store, amount, category, date, items, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [receipt.store, receipt.total, receipt.category, receipt.date,
       JSON.stringify(receipt.items), new Date().toISOString()]
    );
    return Promise.resolve();
  },

  getRecent: (limit = 10) =>
    Promise.resolve(
      db.getAllSync('SELECT * FROM receipts ORDER BY date DESC LIMIT ?', [limit])
        .map(r => ({ ...r, items: JSON.parse(r.items ?? '[]') }))
    ),
};

// ── AMAZON ORDERS ─────────────────────────────────────────────────────────
export const AmazonOrders = {
  bulkUpsert: (orders) => {
    db.withTransactionSync(() => {
      for (const order of orders) {
        db.runSync(
          `INSERT INTO amazon_orders
             (order_id, item_name, total_amount, order_date, return_deadline, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(order_id) DO UPDATE SET status = excluded.status`,
          [order.order_id, order.items?.join(', '), order.total_amount,
           order.order_date, order.return_deadline, order.status, new Date().toISOString()]
        );
      }
    });
    return Promise.resolve(orders.length);
  },

  getAll: () =>
    Promise.resolve(db.getAllSync('SELECT * FROM amazon_orders ORDER BY order_date DESC')),
};

// ── GROWTH TRACKER ────────────────────────────────────────────────────────
export const GrowthLog = {
  add: (entry) => {
    db.runSync(
      `INSERT INTO growth_logs (date, height_inches, weight_lbs, person, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [entry.date, entry.height_inches, entry.weight_lbs,
       entry.person ?? 'child', new Date().toISOString()]
    );
    return Promise.resolve();
  },

  getAll: () =>
    Promise.resolve(db.getAllSync('SELECT * FROM growth_logs ORDER BY date ASC')),
};

// ── VAULT DOCS ────────────────────────────────────────────────────────────
export const VaultDocs = {
  /**
   * Upsert Drive files into vault_docs.
   * Accepts objects shaped like the backend /vault/sync response:
   *   { id, name, category, mimeType, modifiedTime, view_url }
   */
  bulkUpsert: (docs) => {
    const now = new Date().toISOString();
    db.withTransactionSync(() => {
      for (const doc of docs) {
        db.runSync(
          `INSERT INTO vault_docs
             (name, category, drive_file_id, expiry_date, status,
              mime_type, modified_time, view_url, synced_at, created_at)
           VALUES (?, ?, ?, ?, 'ok', ?, ?, ?, ?, ?)
           ON CONFLICT(drive_file_id) DO UPDATE SET
             name          = excluded.name,
             category      = excluded.category,
             mime_type     = excluded.mime_type,
             modified_time = excluded.modified_time,
             view_url      = excluded.view_url,
             synced_at     = excluded.synced_at`,
          [doc.name, doc.category, doc.id, null,
           doc.mimeType, doc.modifiedTime, doc.view_url ?? doc.webViewLink, now, now]
        );
      }
    });
    return Promise.resolve(docs.length);
  },

  getAll: () =>
    Promise.resolve(db.getAllSync('SELECT * FROM vault_docs ORDER BY category, name')),
};

// ── SECURE STORAGE (tokens, sensitive data) ──────────────────────────────
export const SecureStorage = {
  set:    (key, value) => SecureStore.setItemAsync(key, JSON.stringify(value)),
  get:    async (key) => {
    const val = await SecureStore.getItemAsync(key);
    return val ? JSON.parse(val) : null;
  },
  delete: (key) => SecureStore.deleteItemAsync(key),
};

// ── APP STATE (last sync times etc.) ─────────────────────────────────────
export const AppState = {
  set:         (key, value) => AsyncStorage.setItem(key, JSON.stringify(value)),
  get:         async (key) => {
    const val = await AsyncStorage.getItem(key);
    return val ? JSON.parse(val) : null;
  },
  setLastSync: (module) => AsyncStorage.setItem(`lastSync_${module}`, new Date().toISOString()),
  getLastSync: (module) => AsyncStorage.getItem(`lastSync_${module}`),
};
