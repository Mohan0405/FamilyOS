/**
 * Web stub for vaultStorage — same public API, AsyncStorage instead of SQLite.
 * expo-sqlite has no web support; this file is selected automatically by Metro
 * when bundling for web (*.web.ts takes precedence over *.ts).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DriveFile } from './backendApi';

const DOCS_KEY      = 'vault_docs_cache';
const LAST_SYNC_KEY = 'lastSync_vault';

// Re-export the same type so vault.tsx compiles without changes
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

export async function loadLocalDocs(): Promise<LocalVaultDoc[]> {
  const raw = await AsyncStorage.getItem(DOCS_KEY);
  return raw ? (JSON.parse(raw) as LocalVaultDoc[]) : [];
}

export async function upsertDocs(files: DriveFile[]): Promise<void> {
  const existing = await loadLocalDocs();
  const now      = new Date().toISOString();
  const map      = new Map(existing.map(d => [d.drive_file_id, d]));

  files.forEach((f, i) => {
    const prev = map.get(f.id);
    map.set(f.id, {
      id:            prev?.id ?? Date.now() + i,
      name:          f.name,
      category:      f.category,
      drive_file_id: f.id,
      expiry_date:   null,
      status:        'ok',
      mime_type:     f.mimeType,
      modified_time: f.modifiedTime,
      view_url:      f.view_url,
      synced_at:     now,
      created_at:    prev?.created_at ?? now,
    });
  });

  await AsyncStorage.setItem(DOCS_KEY, JSON.stringify([...map.values()]));
}

export async function getLastSync(): Promise<string | null> {
  return AsyncStorage.getItem(LAST_SYNC_KEY);
}

export async function setLastSync(): Promise<void> {
  await AsyncStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
}
