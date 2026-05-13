import Papa from 'papaparse';
import type { Transaction } from './monarchStorage';

// ── CSV parsing ────────────────────────────────────────────────────────────

interface MonarchRow {
  Date:     string;
  Merchant: string;
  Category: string;
  Account:  string;
  Amount:   string;
  Tags:     string;
  Notes:    string;
}

function parseDate(raw: string): string {
  // handles MM/DD/YYYY and YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const [m, d, y] = raw.split('/');
  if (y && m && d) return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  return raw;
}

export function parseMonarchCSV(csvText: string): Transaction[] {
  const result = Papa.parse<MonarchRow>(csvText, {
    header:         true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const now = new Date().toISOString();
  return result.data
    .filter(r => r.Date && r.Amount)
    .map(r => ({
      date:       parseDate(r.Date.trim()),
      merchant:   (r.Merchant ?? '').trim(),
      category:   (r.Category ?? 'Other').trim(),
      account:    (r.Account  ?? '').trim(),
      amount:     parseFloat((r.Amount ?? '0').replace(/[^0-9.\-]/g, '')),
      tags:       (r.Tags  ?? '').trim(),
      notes:      (r.Notes ?? '').trim(),
      created_at: now,
    }))
    .filter(t => !isNaN(t.amount));
}

// ── Analytics ─────────────────────────────────────────────────────────────

export interface CategoryAmount  { name: string; amount: number; budget: number; percent: number }
export interface MerchantAmount  { name: string; amount: number; count: number }
export interface AccountSummary  {
  name: string; balance: number; count: number;
  largest: { merchant: string; amount: number }[];
}
export interface XoomSummary     {
  monthlyTotal: number; missingThisMonth: boolean;
  transfers: { date: string; amount: number }[];
}
export interface IncomeSummary   {
  total: number; paychecks: { date: string; amount: number; merchant: string }[];
  ratio: number; // income / total expenses
}
export interface FullAnalytics {
  hasData:          boolean;
  currentMonth:     string;       // YYYY-MM
  totalSpent:       number;
  totalSpentPrev:   number;
  momChange:        number;       // percent, positive = more spent
  avgDailySpend:    number;
  projectedMonthEnd:number;
  byCategory:       CategoryAmount[];
  topMerchants:     MerchantAmount[];
  accounts:         AccountSummary[];
  income:           IncomeSummary;
  xoom:             XoomSummary;
}

const BUDGETS: Record<string, number> = {
  'Groceries':         600,
  'Food & Drink':      600,
  'Dining Out':        400,
  'Restaurants':       400,
  'Shopping':          500,
  'Amazon':            300,
  'Entertainment':     200,
  'Gas & Fuel':        200,
  'Gas':               200,
  'Travel':            500,
  'Health & Medical':  200,
  'Personal Care':     150,
  'Utilities':         250,
  'Subscriptions':     150,
  'Other':             400,
};

function ym(date: string): string { return date.slice(0, 7); }

function prevMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function daysInMonth(ymStr: string): number {
  const [y, m] = ymStr.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

function dayOfMonth(): number { return new Date().getDate(); }

export function computeAnalytics(txns: Transaction[]): FullAnalytics {
  const empty: FullAnalytics = {
    hasData: false, currentMonth: '', totalSpent: 0, totalSpentPrev: 0,
    momChange: 0, avgDailySpend: 0, projectedMonthEnd: 0,
    byCategory: [], topMerchants: [], accounts: [],
    income: { total: 0, paychecks: [], ratio: 0 },
    xoom:   { monthlyTotal: 0, missingThisMonth: true, transfers: [] },
  };
  if (txns.length === 0) return empty;

  // Determine current month from most recent transaction date
  const dates = txns.map(t => t.date).sort().reverse();
  const curMo = ym(dates[0]);
  const preMo = prevMonth(curMo);

  const cur  = txns.filter(t => ym(t.date) === curMo);
  const prev = txns.filter(t => ym(t.date) === preMo);

  const expenses = (list: Transaction[]) => list.filter(t => t.amount < 0);
  const incomes  = (list: Transaction[]) => list.filter(t => t.amount > 0);
  const sum      = (list: Transaction[]) => list.reduce((s, t) => s + Math.abs(t.amount), 0);

  const totalSpent     = sum(expenses(cur));
  const totalSpentPrev = sum(expenses(prev));
  const momChange      = totalSpentPrev > 0
    ? ((totalSpent - totalSpentPrev) / totalSpentPrev) * 100 : 0;

  const daysDone    = Math.max(dayOfMonth(), 1);
  const totalDays   = daysInMonth(curMo);
  const avgDaily    = totalSpent / daysDone;
  const projected   = avgDaily * totalDays;

  // By category
  const catMap = new Map<string, number>();
  for (const t of expenses(cur)) {
    catMap.set(t.category, (catMap.get(t.category) ?? 0) + Math.abs(t.amount));
  }
  const byCategory: CategoryAmount[] = Array.from(catMap.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, amount]) => ({
      name, amount,
      budget:  BUDGETS[name] ?? BUDGETS['Other'],
      percent: totalSpent > 0 ? (amount / totalSpent) * 100 : 0,
    }));

  // Top 5 merchants
  const mMap = new Map<string, { amount: number; count: number }>();
  for (const t of expenses(cur)) {
    const e = mMap.get(t.merchant) ?? { amount: 0, count: 0 };
    e.amount += Math.abs(t.amount);
    e.count  += 1;
    mMap.set(t.merchant, e);
  }
  const topMerchants: MerchantAmount[] = Array.from(mMap.entries())
    .sort((a, b) => b[1].amount - a[1].amount)
    .slice(0, 5)
    .map(([name, v]) => ({ name, ...v }));

  // Accounts
  const accMap = new Map<string, { balance: number; count: number; txns: Transaction[] }>();
  for (const t of cur) {
    const e = accMap.get(t.account) ?? { balance: 0, count: 0, txns: [] };
    e.balance += t.amount;
    e.count   += 1;
    e.txns.push(t);
    accMap.set(t.account, e);
  }
  // largest 3 expenses this week
  const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
  const wkStr   = weekAgo.toISOString().slice(0, 10);
  const accounts: AccountSummary[] = Array.from(accMap.entries()).map(([name, v]) => ({
    name,
    balance: Math.abs(v.balance),
    count: v.count,
    largest: v.txns
      .filter(t => t.date >= wkStr && t.amount < 0)
      .sort((a, b) => a.amount - b.amount)
      .slice(0, 3)
      .map(t => ({ merchant: t.merchant, amount: Math.abs(t.amount) })),
  }));

  // Income
  const incTxns = incomes(cur);
  const totalIncome = incTxns.reduce((s, t) => s + t.amount, 0);
  const paychecks   = incTxns
    .filter(t => t.amount >= 500)
    .sort((a, b) => b.amount - a.amount)
    .map(t => ({ date: t.date, amount: t.amount, merchant: t.merchant }));

  // Xoom
  const xoomTxns = cur.filter(t =>
    t.merchant.toLowerCase().includes('xoom') ||
    t.notes.toLowerCase().includes('xoom')
  );
  const monthStr = `${curMo}-01`;
  const xoomMissing = xoomTxns.length === 0;
  const xoomTotal   = xoomTxns.reduce((s, t) => s + Math.abs(t.amount), 0);

  return {
    hasData: true,
    currentMonth: curMo,
    totalSpent,
    totalSpentPrev,
    momChange,
    avgDailySpend:     avgDaily,
    projectedMonthEnd: projected,
    byCategory,
    topMerchants,
    accounts,
    income: {
      total:     totalIncome,
      paychecks,
      ratio:     totalIncome > 0 ? totalSpent / totalIncome : 0,
    },
    xoom: {
      monthlyTotal: xoomTotal,
      missingThisMonth: xoomMissing,
      transfers: xoomTxns.map(t => ({ date: t.date, amount: Math.abs(t.amount) })),
    },
  };
}
