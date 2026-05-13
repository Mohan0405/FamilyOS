/**
 * FamilyOS API Service
 * All calls go to the Python FastAPI backend running on your Mac.
 * Frontend receives data and stores locally via expo-sqlite + expo-secure-store.
 */

const BASE_URL = __DEV__
  ? 'http://localhost:8000'   // Mac running python main.py
  : 'http://YOUR_PROD_URL';

const get = async (path) => {
  const res = await fetch(`${BASE_URL}${path}`);
  if (!res.ok) throw new Error(`API error ${res.status}: ${path}`);
  return res.json();
};

const post = async (path, body, isFormData = false) => {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: isFormData ? {} : { 'Content-Type': 'application/json' },
    body: isFormData ? body : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API error ${res.status}: ${path}`);
  return res.json();
};

export const API = {
  ping: () => get('/ping'),

  // Finance — Monarch
  getCreditCards:   () => get('/finance/credit-cards'),
  getSpending:      (month) => get(`/finance/spending?month=${month || ''}`),
  getBudgets:       () => get('/finance/budgets'),
  getTransactions:  (days = 1) => get(`/finance/transactions?days_back=${days}`),
  getLoanOptimizer: (extra, debts) => post('/finance/loan-optimizer', { extra_payment: extra, debts }),

  // Receipts — Claude Vision
  scanReceipt:      (formData) => post('/receipts/scan', formData, true),

  // Pantry — Open Food Facts
  lookupItem:       (name, barcode) => post('/pantry/lookup', { name, barcode }),
  scorePantry:      (items) => post('/pantry/score', { items }),

  // Amazon — Gmail parsing
  syncAmazon:       () => get('/amazon/sync'),
  getExpiringReturns: (orders, days = 7) => post('/amazon/returns/expiring', { orders, days }),

  // Vault — Google Drive
  syncVault:        () => get('/vault/sync'),

  // Travel — Gmail parsing
  syncTrips:        () => get('/travel/sync'),
};
