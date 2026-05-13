import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { FullAnalytics } from './monarchParser';

const KEY_API_KEY = 'claude_api_key';

const kv = {
  get: (k: string) =>
    Platform.OS === 'web'
      ? Promise.resolve(typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null)
      : SecureStore.getItemAsync(k),
  set: (k: string, v: string) =>
    Platform.OS === 'web'
      ? (typeof localStorage !== 'undefined' && localStorage.setItem(k, v), Promise.resolve())
      : SecureStore.setItemAsync(k, v),
  del: (k: string) =>
    Platform.OS === 'web'
      ? (typeof localStorage !== 'undefined' && localStorage.removeItem(k), Promise.resolve())
      : SecureStore.deleteItemAsync(k),
};

export async function getClaudeApiKey(): Promise<string | null> {
  return kv.get(KEY_API_KEY);
}
export async function setClaudeApiKey(key: string): Promise<void> {
  return kv.set(KEY_API_KEY, key.trim());
}
export async function clearClaudeApiKey(): Promise<void> {
  return kv.del(KEY_API_KEY);
}

function buildPrompt(a: FullAnalytics): string {
  const cats = a.byCategory.slice(0, 5)
    .map(c => `  ${c.name}: $${c.amount.toFixed(0)} (budget $${c.budget})`)
    .join('\n');
  const merchants = a.topMerchants.slice(0, 3)
    .map(m => `  ${m.name}: $${m.amount.toFixed(0)}`)
    .join('\n');
  return `Month: ${a.currentMonth}
Total spent: $${a.totalSpent.toFixed(0)} (prev month: $${a.totalSpentPrev.toFixed(0)}, ${a.momChange > 0 ? '+' : ''}${a.momChange.toFixed(1)}%)
Avg daily: $${a.avgDailySpend.toFixed(0)}, projected month-end: $${a.projectedMonthEnd.toFixed(0)}
Income this month: $${a.income.total.toFixed(0)}

Top categories:
${cats}

Top merchants:
${merchants}

Xoom transfers this month: ${a.xoom.monthlyTotal > 0 ? '$' + a.xoom.monthlyTotal.toFixed(0) : 'none detected'}`;
}

/** Calls Claude API. Returns insight text or null if no key/error. */
export async function getClaudeInsight(analytics: FullAnalytics): Promise<string | null> {
  const apiKey = await getClaudeApiKey();
  if (!apiKey) return null;

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method:  'POST',
      headers: {
        'Content-Type':       'application/json',
        'x-api-key':          apiKey,
        'anthropic-version':  '2023-06-01',
      },
      body: JSON.stringify({
        model:      'claude-haiku-4-5-20251001',
        max_tokens: 300,
        system:
          'You are a personal finance advisor for a family of 3 in Florida. ' +
          'Analyze these monthly spending stats and provide: top 3 observations, ' +
          'one saving opportunity, and any unusual patterns. ' +
          'Be friendly and concise, under 100 words total.',
        messages: [{ role: 'user', content: buildPrompt(analytics) }],
      }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({})) as any;
      throw new Error(err?.error?.message ?? `HTTP ${res.status}`);
    }

    const data = await res.json() as any;
    return data?.content?.[0]?.text ?? null;
  } catch (e: any) {
    console.warn('Claude insights error:', e.message);
    return null;
  }
}
