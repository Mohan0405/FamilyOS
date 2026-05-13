/**
 * HTTP client for the Python FastAPI backend (port 8000).
 * URL auto-detected from Expo's hostUri — same Mac, different port.
 */
import Constants from 'expo-constants';

function getBaseUrl(): string {
  // In Expo Go on a real device, hostUri = "192.168.x.x:8081"
  const hostUri = Constants.expoConfig?.hostUri ?? '';
  const ip      = hostUri.split(':')[0];
  const host    = ip && ip !== 'localhost' ? ip : 'localhost';
  return `http://${host}:8000`;
}

async function get<T>(path: string): Promise<T> {
  const res  = await fetch(`${getBaseUrl()}${path}`);
  const json = await res.json().catch(() => ({}));
  return json as T;
}

// ── Types ─────────────────────────────────────────────────────────────────

export interface DriveFile {
  id:           string;
  name:         string;
  mimeType:     string;
  modifiedTime: string;
  category:     string;
  view_url:     string;
}

export type VaultSyncResponse =
  | { auth_required: true;  auth_url: string; message: string }
  | { auth_required?: false; docs: DriveFile[]; count: number };

// ── API ────────────────────────────────────────────────────────────────────

export const BackendAPI = {
  vaultSync: () => get<VaultSyncResponse>('/vault/sync'),
};
