/**
 * Alexa API client — talks to the local Node.js bridge (backend-alexa/server.js)
 * running on the same Mac as the Expo dev server.
 *
 * URL auto-detection: Expo's hostUri tells us the Mac's LAN IP.
 * On the Simulator / web, falls back to localhost.
 */

import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// ── Platform-safe key-value storage ─────────────────────────────────────────
// expo-secure-store ships an empty web stub — use localStorage on web instead.
const kv = {
  get: (key: string): Promise<string | null> =>
    Platform.OS === 'web'
      ? Promise.resolve(typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null)
      : SecureStore.getItemAsync(key),
  set: (key: string, val: string): Promise<void> =>
    Platform.OS === 'web'
      ? (typeof localStorage !== 'undefined' && localStorage.setItem(key, val), Promise.resolve())
      : SecureStore.setItemAsync(key, val),
  del: (key: string): Promise<void> =>
    Platform.OS === 'web'
      ? (typeof localStorage !== 'undefined' && localStorage.removeItem(key), Promise.resolve())
      : SecureStore.deleteItemAsync(key),
};

// ── URL resolution ──────────────────────────────────────────────────────────
const SECURE_KEY_SERVER_URL = 'ALEXA_SERVER_URL';
const DEFAULT_PORT           = 3001;

function defaultUrl(): string {
  // In Expo Go on a real device, hostUri = "192.168.x.x:8081"
  const hostUri = Constants.expoConfig?.hostUri ?? '';
  const ip      = hostUri.split(':')[0];
  const base    = ip && ip !== 'localhost' ? ip : 'localhost';
  return `http://${base}:${DEFAULT_PORT}`;
}

export async function getServerUrl(): Promise<string> {
  const stored = await kv.get(SECURE_KEY_SERVER_URL);
  return stored || defaultUrl();
}

export async function setServerUrl(url: string): Promise<void> {
  await kv.set(SECURE_KEY_SERVER_URL, url.replace(/\/$/, ''));
}

// ── HTTP helpers ────────────────────────────────────────────────────────────
async function req<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
  const base = await getServerUrl();
  const res  = await fetch(`${base}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((json as any).error ?? `HTTP ${res.status}`);
  return json as T;
}

// ── Types ───────────────────────────────────────────────────────────────────
export interface AlexaDevice {
  id:    string;
  name:  string;
  type:  string;
  emoji: string;
  on:    boolean;    // tracked client-side after initial load
}

// ── API surface ──────────────────────────────────────────────────────────────
export const AlexaAPI = {
  /** Check if the bridge is reachable and authenticated */
  status: () =>
    req<{ connected: boolean; proxyRunning: boolean; proxyUrl: string; deviceCount: number }>('GET', '/api/status'),

  /** Start the browser proxy login — then poll status() until connected */
  startProxy: () =>
    req<{ started: boolean; message: string }>('POST', '/api/proxy/start'),

  /** Clear server-side session and disconnect */
  logout: () =>
    req<{ success: boolean }>('POST', '/api/logout'),

  /** Authenticate with Amazon (one-time). Stores cookies server-side. */
  login: (email: string, password: string) =>
    req<{ success: boolean; deviceCount: number }>('POST', '/api/login', { email, password }),

  /** List all smart home devices from Alexa account */
  getDevices: () =>
    req<{ devices: Omit<AlexaDevice, 'on'>[] }>('GET', '/api/devices'),

  /** Query live power state for one device */
  getDeviceState: (id: string) =>
    req<{ on: boolean | null }>('GET', `/api/devices/${id}/state`),

  /** Turn a device on */
  turnOn: (id: string) =>
    req<{ success: boolean }>('POST', `/api/devices/${id}/on`),

  /** Turn a device off */
  turnOff: (id: string) =>
    req<{ success: boolean }>('POST', `/api/devices/${id}/off`),

  /** Toggle helper — returns new state */
  async toggle(id: string, currentlyOn: boolean): Promise<boolean> {
    if (currentlyOn) {
      await AlexaAPI.turnOff(id);
      return false;
    } else {
      await AlexaAPI.turnOn(id);
      return true;
    }
  },

  /** Roborock — start cleaning or return to dock */
  roborock: (action: 'start' | 'dock') =>
    req<{ success: boolean; method: string }>('POST', `/api/roborock/${action}`),
};

// ── Credential helpers (stored on-device in SecureStore) ─────────────────────
export const AlexaCreds = {
  save: async (email: string, password: string) => {
    await kv.set('AMAZON_EMAIL',    email);
    await kv.set('AMAZON_PASSWORD', password);
  },
  load: async (): Promise<{ email: string; password: string } | null> => {
    const email    = await kv.get('AMAZON_EMAIL');
    const password = await kv.get('AMAZON_PASSWORD');
    if (!email || !password) return null;
    return { email, password };
  },
  clear: async () => {
    await kv.del('AMAZON_EMAIL');
    await kv.del('AMAZON_PASSWORD');
  },
};
