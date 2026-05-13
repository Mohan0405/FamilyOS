import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View, Text, ScrollView, Pressable, StyleSheet,
  ActivityIndicator, Alert, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { ThemeToggle } from '@/components/theme-toggle';
import { useSecureAuth } from '@/hooks/use-secure-auth';
import { pickCSVFile } from '@/services/monarchImport';
import { parseMonarchCSV, computeAnalytics, type FullAnalytics } from '@/services/monarchParser';
import {
  replaceTransactions, getAllTransactions,
  getLastImportMeta, setLastImportMeta,
  saveInsight, loadInsights,
} from '@/services/monarchStorage';
import { getClaudeInsight, getClaudeApiKey, setClaudeApiKey } from '@/services/claudeInsights';
import { scheduleWeeklyReminder } from '@/services/notificationService';

// ── Helpers ────────────────────────────────────────────────────────────────

function fmt(n: number): string { return '$' + Math.round(n).toLocaleString(); }

function relImport(iso: string): string {
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  return `${days} days ago`;
}

function monthLabel(ymStr: string): string {
  if (!ymStr) return '';
  const [y, m] = ymStr.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleString('default', { month: 'long', year: 'numeric' });
}

function daysChip(d: number, t: Theme) {
  if (d <= 5)  return { bg: t.redBadge,   color: t.red   };
  if (d <= 10) return { bg: t.goldBadge,  color: t.gold  };
  return             { bg: t.greenBadge,  color: t.green };
}

// ── Lock screen ────────────────────────────────────────────────────────────

function LockScreen({ onAuth, busy }: { onAuth: () => void; busy: boolean }) {
  const { theme: t } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 }}>
      <Text style={{ fontSize: 52, marginBottom: 20 }}>🔐</Text>
      <Text style={{ fontSize: 22, fontWeight: '800', color: t.text, marginBottom: 8 }}>Finance is Locked</Text>
      <Text style={{ fontSize: 14, color: t.text2, textAlign: 'center', lineHeight: 22, marginBottom: 32, fontWeight: '500' }}>
        Authenticate to view your financial data
      </Text>
      <Pressable
        style={({ pressed }) => [{ backgroundColor: t.blue, paddingHorizontal: 28, paddingVertical: 14, borderRadius: 16, opacity: pressed ? 0.75 : 1 }]}
        onPress={onAuth}
        disabled={busy}
      >
        <Text style={{ fontSize: 15, fontWeight: '800', color: '#fff' }}>
          {busy ? 'Verifying…' : '🪪  Face ID / Passcode'}
        </Text>
      </Pressable>
    </View>
  );
}

// ── Monarch import card ────────────────────────────────────────────────────

function MonarchImportCard({ lastImport, importCount, importing, onImport }: {
  lastImport: string | null; importCount: number; importing: boolean; onImport: () => void;
}) {
  const { theme: t } = useTheme();
  const s = useMemo(() => makeStyles(t), [t]);
  const daysOld  = lastImport ? Math.floor((Date.now() - new Date(lastImport).getTime()) / 86_400_000) : null;
  const needsSync = daysOld === null || daysOld >= 7;
  return (
    <View style={s.mcCard}>
      <View style={s.mcHd}>
        <View style={{ flex: 1 }}>
          <Text style={s.mcTitle}>📊 Monarch Export</Text>
          <Text style={s.mcSub}>
            {lastImport ? `Last sync: ${relImport(lastImport)} · ${importCount.toLocaleString()} transactions` : 'No data imported yet'}
          </Text>
        </View>
        {needsSync && (
          <View style={[s.mcBadge, { backgroundColor: t.goldBadge }]}>
            <Text style={[s.mcBadgeT, { color: t.gold }]}>{lastImport ? '⚠️ Stale' : 'New'}</Text>
          </View>
        )}
      </View>
      <Pressable
        style={({ pressed }) => [s.mcBtn, importing && s.mcBtnBusy, pressed && { opacity: 0.8 }]}
        onPress={onImport}
        disabled={importing}
      >
        {importing ? <ActivityIndicator color="#000" /> : <Text style={s.mcBtnT}>⬆️  Import Monarch CSV</Text>}
      </Pressable>
      <View style={s.mcHowTo}>
        <Text style={s.mcHowToT}>💡 Monarch Money → Transactions → Export → Download CSV → Import here</Text>
      </View>
    </View>
  );
}

// ── AI Insights card ───────────────────────────────────────────────────────

function InsightsCard({ insights, loading, apiKey, onSaveKey }: {
  insights: { ts: string; text: string }[]; loading: boolean; apiKey: string; onSaveKey: (k: string) => void;
}) {
  const { theme: t } = useTheme();
  const s = useMemo(() => makeStyles(t), [t]);
  const [editing, setEditing] = useState(false);
  const [draft,   setDraft]   = useState(apiKey);
  const latest = insights[0];
  return (
    <View style={s.icCard}>
      <View style={s.icHd}>
        <Text style={s.icTitle}>🤖 AI Finance Insights</Text>
        <Pressable onPress={() => setEditing(e => !e)}>
          <Text style={[s.icKeyBtn, { color: t.purple }]}>{apiKey ? '🔑 Key set' : '+ Add key'}</Text>
        </Pressable>
      </View>
      {editing && (
        <View style={s.icKeyRow}>
          <TextInput
            style={s.icKeyInput}
            value={draft}
            onChangeText={setDraft}
            placeholder="sk-ant-…"
            placeholderTextColor={t.text3}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable style={[s.icKeySave, { backgroundColor: t.purple }]} onPress={() => { onSaveKey(draft); setEditing(false); }}>
            <Text style={s.icKeySaveT}>Save</Text>
          </Pressable>
        </View>
      )}
      {loading && (
        <View style={s.icLoadRow}>
          <ActivityIndicator color={t.purple} size="small" />
          <Text style={[s.icLoadT, { color: t.text2 }]}>Analyzing with Claude…</Text>
        </View>
      )}
      {!loading && !latest && !apiKey && <Text style={[s.icPlaceholder, { color: t.text3 }]}>Add your Claude API key above to get personalized spending insights after each import.</Text>}
      {!loading && !latest && apiKey && <Text style={[s.icPlaceholder, { color: t.text3 }]}>Import a CSV to generate AI insights.</Text>}
      {!loading && latest && (
        <View style={{ gap: 8 }}>
          <Text style={[s.icInsightText, { color: t.text }]}>{latest.text}</Text>
          <Text style={[s.icInsightTs, { color: t.text3 }]}>{new Date(latest.ts).toLocaleDateString('default', { month: 'short', day: 'numeric' })}</Text>
        </View>
      )}
    </View>
  );
}

// ── Category bar ───────────────────────────────────────────────────────────

function CategoryBar({ name, amount, budget, M, t }: {
  name: string; amount: number; budget: number; M: (s: string) => string; t: Theme;
}) {
  const over  = amount > budget;
  const ratio = Math.min(amount / budget, 1.5);
  const color = over ? t.red : amount > budget * 0.8 ? t.gold : t.green;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
      <Text style={{ fontSize: 11, color: t.text2, width: 80, fontWeight: '500' }} numberOfLines={1}>{name}</Text>
      <View style={{ flex: 1, height: 5, backgroundColor: t.surface4, borderRadius: 3, overflow: 'hidden' }}>
        <View style={{ height: 5, width: `${Math.min(ratio, 1) * 100}%` as any, backgroundColor: color, borderRadius: 3 }} />
      </View>
      <Text style={{ fontSize: 11, fontWeight: '700', width: 54, textAlign: 'right', color }}>{M(fmt(amount))}</Text>
      <Text style={{ fontSize: 9, color: t.text3, width: 38, textAlign: 'right' }}>{M(`/${fmt(budget).slice(1)}`)}</Text>
    </View>
  );
}

// ── Main screen ────────────────────────────────────────────────────────────

export default function FinanceScreen() {
  const { theme: t } = useTheme();
  const s = useMemo(() => makeStyles(t), [t]);
  const { isAuthenticated, isAuthenticating, authenticate } = useSecureAuth();

  const [extra,       setExtra]      = useState(300);
  const [analytics,   setAnalytics]  = useState<FullAnalytics | null>(null);
  const [lastImport,  setLastImport] = useState<string | null>(null);
  const [importCount, setImportCnt]  = useState(0);
  const [importing,   setImporting]  = useState(false);
  const [insights,    setInsights]   = useState<{ ts: string; text: string }[]>([]);
  const [loadingAI,   setLoadingAI]  = useState(false);
  const [apiKey,      setApiKeyState]= useState('');

  useFocusEffect(useCallback(() => { if (!isAuthenticated) authenticate(); }, [isAuthenticated, authenticate]));

  useEffect(() => {
    if (!isAuthenticated) return;
    (async () => {
      const [meta, txns, ins, key] = await Promise.all([
        getLastImportMeta(), getAllTransactions(), loadInsights(), getClaudeApiKey(),
      ]);
      setLastImport(meta.date); setImportCnt(meta.count);
      setAnalytics(computeAnalytics(txns));
      setInsights(ins); setApiKeyState(key ?? '');
    })();
  }, [isAuthenticated]);

  const handleImport = useCallback(async () => {
    setImporting(true);
    try {
      const csv = await pickCSVFile();
      if (!csv) { setImporting(false); return; }
      const txns = parseMonarchCSV(csv);
      if (txns.length === 0) {
        Alert.alert('Parse error', 'No transactions found. Make sure this is a Monarch Money CSV export.');
        setImporting(false); return;
      }
      await replaceTransactions(txns);
      const now = new Date().toISOString();
      await setLastImportMeta(now, txns.length);
      const a = computeAnalytics(txns);
      setAnalytics(a); setLastImport(now); setImportCnt(txns.length);
      scheduleWeeklyReminder(0).catch(() => {});
      const key = await getClaudeApiKey();
      if (key) {
        setLoadingAI(true);
        const insight = await getClaudeInsight(a).catch(() => null);
        if (insight) { await saveInsight(insight); setInsights(await loadInsights()); }
        setLoadingAI(false);
      }
    } catch (e: any) {
      Alert.alert('Import failed', e.message ?? 'Unknown error');
    } finally { setImporting(false); }
  }, []);

  const handleSaveApiKey = useCallback(async (key: string) => {
    await setClaudeApiKey(key); setApiKeyState(key);
  }, []);

  const M = (v: string) => isAuthenticated ? v : '$●●●●';

  const a = analytics;
  const hasData = a?.hasData ?? false;
  const mo = hasData ? monthLabel(a!.currentMonth) : 'May 2026';

  const ccCards = hasData && a!.accounts.length > 0
    ? a!.accounts.slice(0, 4).map((acc, i) => ({
        em:   ['🏦','💳','🃏','💰'][i % 4], name: acc.name || 'Account',
        due:  '—', days: 15, amt: fmt(acc.balance), auto: i < 2,
        col:  [t.blue, t.gold, t.teal, t.green][i % 4],
      }))
    : [
        { em: '🏦', name: 'Chase Sapphire', due: 'May 5',  days: 4,  amt: '$2,140', auto: true,  col: t.blue  },
        { em: '💳', name: 'JPMorgan Flex',  due: 'May 12', days: 11, amt: '$834',   auto: true,  col: t.gold  },
        { em: '🃏', name: 'Amex Gold',      due: 'May 18', days: 17, amt: '$1,205', auto: false, col: t.teal  },
      ];

  const totalDebt = hasData ? a!.accounts.reduce((s, acc) => s + acc.balance, 0) : 2140 + 1205 + 834;
  const months    = Math.round(totalDebt / (extra + 150));
  const saved     = Math.round(extra * months * 0.18);

  if (!isAuthenticated) {
    return <SafeAreaView style={s.root} edges={['top']}><LockScreen onAuth={authenticate} busy={isAuthenticating} /></SafeAreaView>;
  }

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        <View style={s.hdr}>
          <View>
            <Text style={s.pageTitle}><Text style={{ color: t.gold, fontStyle: 'italic' }}>Finance</Text>{' OS'}</Text>
            <Text style={s.pageDate}>{mo}</Text>
          </View>
          <ThemeToggle />
        </View>

        {/* SPENDING SUMMARY */}
        <SecLabel text={`SPENDING · ${mo.toUpperCase()}`} t={t} />
        <View style={s.fin3}>
          {[
            hasData
              ? { lbl: 'Total',  val: fmt(a!.totalSpent), sub: `proj. ${fmt(a!.projectedMonthEnd)}`, delta: `${a!.momChange >= 0 ? '↑' : '↓'} ${Math.abs(a!.momChange).toFixed(0)}% last mo`, dc: a!.momChange > 0 ? t.red : t.green, vc: t.text }
              : { lbl: 'Total',  val: '$3,842', sub: 'of $5,000', delta: '↑ 8% Apr', dc: t.red, vc: t.text },
            hasData && a!.byCategory[0]
              ? { lbl: a!.byCategory[0].name, val: fmt(a!.byCategory[0].amount), sub: `budget ${fmt(a!.byCategory[0].budget)}`, delta: a!.byCategory[0].amount > a!.byCategory[0].budget ? 'Over budget' : 'On track', dc: a!.byCategory[0].amount > a!.byCategory[0].budget ? t.red : t.green, vc: t.gold }
              : { lbl: 'Grocery', val: '$487', sub: '4 trips', delta: '↓ 3% Apr', dc: t.green, vc: t.gold },
            hasData && a!.byCategory[1]
              ? { lbl: a!.byCategory[1].name, val: fmt(a!.byCategory[1].amount), sub: `${a!.byCategory[1].percent.toFixed(0)}% of spend`, delta: `avg $${a!.avgDailySpend.toFixed(0)}/day`, dc: t.blue, vc: t.blue }
              : { lbl: 'Amazon', val: '$312', sub: '7 orders', delta: '↑ 12% Apr', dc: t.red, vc: t.blue },
          ].map(f => (
            <View key={f.lbl} style={s.fcard}>
              <Text style={s.fcL}>{f.lbl}</Text>
              <Text style={[s.fcV, { color: f.vc }]}>{M(f.val)}</Text>
              <Text style={s.fcS}>{f.sub}</Text>
              <Text style={[s.fcD, { color: f.dc }]}>{f.delta}</Text>
            </View>
          ))}
        </View>

        {/* MONARCH IMPORT */}
        <SecLabel text="MONARCH MONEY SYNC" t={t} />
        <MonarchImportCard lastImport={lastImport} importCount={importCount} importing={importing} onImport={handleImport} />

        {/* AI INSIGHTS */}
        <SecLabel text="AI INSIGHTS · CLAUDE" t={t} />
        <InsightsCard insights={insights} loading={loadingAI} apiKey={apiKey} onSaveKey={handleSaveApiKey} />

        {/* CATEGORY BREAKDOWN */}
        {hasData && a!.byCategory.length > 0 && (
          <>
            <SecLabel text="BUDGET VS ACTUALS" t={t} />
            <View style={s.catCard}>
              {a!.byCategory.slice(0, 8).map(c => (
                <CategoryBar key={c.name} name={c.name} amount={c.amount} budget={c.budget} M={M} t={t} />
              ))}
            </View>
          </>
        )}

        {/* TOP MERCHANTS */}
        {hasData && a!.topMerchants.length > 0 && (
          <>
            <SecLabel text="TOP MERCHANTS · THIS MONTH" t={t} />
            <View style={s.mList}>
              {a!.topMerchants.map((m, i) => (
                <View key={m.name} style={[s.mRow, i < a!.topMerchants.length - 1 && s.mBorder]}>
                  <View style={s.mRank}><Text style={[s.mRankT, { color: t.gold }]}>{i + 1}</Text></View>
                  <Text style={s.mName} numberOfLines={1}>{m.name}</Text>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={s.mAmt}>{M(fmt(m.amount))}</Text>
                    <Text style={s.mCnt}>{m.count} transactions</Text>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        {/* INCOME */}
        {hasData && a!.income.total > 0 && (
          <>
            <SecLabel text="INCOME · THIS MONTH" t={t} />
            <View style={s.incCard}>
              <View style={s.incRow}><Text style={s.incLbl}>Total income</Text><Text style={[s.incAmt, { color: t.green }]}>{M(fmt(a!.income.total))}</Text></View>
              <View style={s.incRow}><Text style={s.incLbl}>Total expenses</Text><Text style={[s.incAmt, { color: t.red }]}>{M(fmt(a!.totalSpent))}</Text></View>
              <View style={s.incDivider} />
              <View style={s.incRow}>
                <Text style={s.incLbl}>Savings rate</Text>
                <Text style={[s.incAmt, { color: t.green }]}>
                  {a!.income.total > 0 ? `${Math.max(0, ((a!.income.total - a!.totalSpent) / a!.income.total) * 100).toFixed(1)}%` : '—'}
                </Text>
              </View>
              {a!.income.paychecks.length > 0 && (
                <View style={{ gap: 8, marginTop: 8 }}>
                  {a!.income.paychecks.slice(0, 3).map((p, i) => (
                    <View key={i} style={[s.paycheck, { backgroundColor: t.greenBadge }]}>
                      <Text style={{ fontSize: 18 }}>💼</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={s.paycheckN}>{p.merchant || 'Paycheck'}</Text>
                        <Text style={s.paycheckD}>{p.date}</Text>
                      </View>
                      <Text style={[s.paycheckAmt, { color: t.green }]}>{M(fmt(p.amount))}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </>
        )}

        {/* XOOM */}
        <SecLabel text="INDIA TRANSFER · XOOM" t={t} />
        <View style={s.xoom}>
          <Text style={{ fontSize: 26 }}>🇮🇳</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.xoomT}>Monthly Family Transfer</Text>
            <Text style={s.xoomS}>
              {hasData ? (a!.xoom.monthlyTotal > 0 ? `${fmt(a!.xoom.monthlyTotal)} sent · ${a!.xoom.transfers.length} transfer${a!.xoom.transfers.length !== 1 ? 's' : ''}` : 'No transfer detected this month') : 'Reminder on 1st of every month'}
            </Text>
          </View>
          <View style={[s.xoomBadge, hasData && a!.xoom.missingThisMonth && { backgroundColor: t.redBadge }]}>
            <Text style={[s.xoomBadgeT, hasData && a!.xoom.missingThisMonth && { color: t.red }]}>
              {hasData && a!.xoom.missingThisMonth ? '⚠️ Missing' : '🔔 Active'}
            </Text>
          </View>
        </View>

        {/* CREDIT CARDS */}
        <SecLabel text={hasData ? 'CREDIT CARDS · FROM CSV' : 'CREDIT CARDS · MONARCH'} t={t} />
        <View style={s.ccList}>
          {ccCards.map((c, i) => {
            const chip = daysChip(c.days, t);
            return (
              <View key={i} style={s.cc}>
                <View style={[s.ccIco, { backgroundColor: c.col + '22' }]}>
                  <Text style={{ fontSize: 18 }}>{c.em}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.ccN} numberOfLines={1}>{c.name}</Text>
                  <Text style={s.ccD}>{c.due !== '—' ? `Due ${c.due}` : 'From CSV'}</Text>
                  <View style={[s.tag, { backgroundColor: c.auto ? t.greenBadge : t.redBadge }]}>
                    <Text style={[s.tagT, { color: c.auto ? t.green : t.red }]}>{c.auto ? 'AutoPay ON' : 'AutoPay OFF'}</Text>
                  </View>
                </View>
                <View style={s.ccR}>
                  <Text style={[s.ccA, { color: c.col }]}>{M(c.amt)}</Text>
                  {c.due !== '—' && (
                    <View style={[s.dchip, { backgroundColor: chip.bg }]}>
                      <Text style={[s.dchipT, { color: chip.color }]}>{c.days}d left</Text>
                    </View>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        {/* LOAN OPTIMIZER */}
        <SecLabel text="LOAN PAYOFF OPTIMIZER" t={t} />
        <View style={s.loanCard}>
          <Text style={s.loanTitle}>🧮 Debt Payoff Planner</Text>
          <View style={{ gap: 10, marginBottom: 16 }}>
            {ccCards.map((c, i) => (
              <View key={i} style={s.loanRow}>
                <Text style={s.lrName} numberOfLines={1}>{c.name}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={s.lrAmt}>{M(c.amt)}</Text>
                  <View style={[s.lrApr, { backgroundColor: t.redBadge }]}>
                    <Text style={[s.lrAprT, { color: t.red }]}>{[19.9, 17.9, 24.9][i % 3]}%</Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
          <View style={s.sliderRow}>
            <View style={s.sliderLblRow}>
              <Text style={s.sliderLblT}>Extra payment / month</Text>
              <Text style={[s.sliderLblT, { color: t.gold, fontWeight: '700' }]}>${extra}</Text>
            </View>
            <View style={s.extraCtrl}>
              <Pressable style={s.extraBtn} onPress={() => setExtra(e => Math.max(0, e - 50))}>
                <Text style={s.extraBtnT}>−</Text>
              </Pressable>
              <View style={s.extraTrack}>
                <View style={[s.extraFill, { width: `${(extra / 1000) * 100}%` as any, backgroundColor: t.gold }]} />
              </View>
              <Pressable style={s.extraBtn} onPress={() => setExtra(e => Math.min(1000, e + 50))}>
                <Text style={s.extraBtnT}>+</Text>
              </Pressable>
            </View>
          </View>
          <View style={s.loanResult}>
            <Text style={s.lrHead}>💡 Avalanche strategy recommended</Text>
            <View style={s.lrStats}>
              {[
                { val: `${months}mo`, lbl: 'DEBT FREE',  col: t.green },
                { val: `$${saved.toLocaleString()}`, lbl: 'INT. SAVED', col: t.green },
                { val: M(fmt(totalDebt)), lbl: 'TOTAL DEBT', col: t.gold  },
              ].map(r => (
                <View key={r.lbl} style={s.lrs}>
                  <Text style={[s.lrsV, { color: r.col }]}>{r.val}</Text>
                  <Text style={s.lrsL}>{r.lbl}</Text>
                </View>
              ))}
            </View>
          </View>
        </View>

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function SecLabel({ text, t }: { text: string; t: Theme }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 20, marginBottom: 12 }}>
      <Text style={{ fontSize: 9, letterSpacing: 3, textTransform: 'uppercase', color: t.text3, fontWeight: '700' }}>
        {text}
      </Text>
    </View>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    root:    { flex: 1, backgroundColor: t.bg },
    scroll:  { flex: 1 },
    content: { paddingBottom: 20 },

    hdr:       { paddingHorizontal: 20, paddingTop: 16, marginBottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    pageTitle: { fontSize: 32, color: t.text, lineHeight: 36 },
    pageDate:  { fontSize: 11, color: t.text2, marginTop: 4, fontWeight: '500' },

    fin3:  { flexDirection: 'row', gap: 8, paddingHorizontal: 16 },
    fcard: { flex: 1, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 18, padding: 14 },
    fcL:   { fontSize: 9, color: t.text3, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 6, fontWeight: '700' },
    fcV:   { fontSize: 20, fontWeight: '900', letterSpacing: -0.5 },
    fcS:   { fontSize: 10, color: t.text2, marginTop: 3, fontWeight: '500' },
    fcD:   { fontSize: 10, marginTop: 5, fontWeight: '700' },

    mcCard:   { marginHorizontal: 16, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 20, padding: 18, gap: 14 },
    mcHd:     { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
    mcTitle:  { fontSize: 14, fontWeight: '800', color: t.text },
    mcSub:    { fontSize: 11, color: t.text2, marginTop: 3, fontWeight: '500' },
    mcBadge:  { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, alignSelf: 'flex-start' },
    mcBadgeT: { fontSize: 10, fontWeight: '700' },
    mcBtn:    { backgroundColor: t.gold, borderRadius: 14, paddingVertical: 13, alignItems: 'center' },
    mcBtnBusy:{ backgroundColor: t.surface3 },
    mcBtnT:   { fontSize: 14, fontWeight: '800', color: '#000' },
    mcHowTo:  { backgroundColor: t.blueSurface, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: t.blueBorder },
    mcHowToT: { fontSize: 11, color: t.text2, lineHeight: 17, fontWeight: '500' },

    icCard:       { marginHorizontal: 16, backgroundColor: t.purpleSurface, borderWidth: 1, borderColor: t.purpleBorder, borderRadius: 20, padding: 18, gap: 12 },
    icHd:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    icTitle:      { fontSize: 14, fontWeight: '800', color: t.text },
    icKeyBtn:     { fontSize: 11, fontWeight: '700' },
    icKeyRow:     { flexDirection: 'row', gap: 8, alignItems: 'center' },
    icKeyInput:   { flex: 1, backgroundColor: t.surface3, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 12, color: t.text, borderWidth: 1, borderColor: t.border2 },
    icKeySave:    { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10 },
    icKeySaveT:   { fontSize: 12, fontWeight: '700', color: '#fff' },
    icLoadRow:    { flexDirection: 'row', alignItems: 'center', gap: 10 },
    icLoadT:      { fontSize: 12 },
    icPlaceholder:{ fontSize: 12, lineHeight: 18 },
    icInsightText:{ fontSize: 13, lineHeight: 20 },
    icInsightTs:  { fontSize: 10 },

    catCard: { marginHorizontal: 16, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 20, padding: 16 },

    mList:   { marginHorizontal: 16, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 20, overflow: 'hidden' },
    mRow:    { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
    mBorder: { borderBottomWidth: 1, borderBottomColor: t.border },
    mRank:   { width: 22, height: 22, borderRadius: 6, backgroundColor: t.surface3, justifyContent: 'center', alignItems: 'center' },
    mRankT:  { fontSize: 10, fontWeight: '800' },
    mName:   { flex: 1, fontSize: 13, fontWeight: '600', color: t.text },
    mAmt:    { fontSize: 13, fontWeight: '700', color: t.text },
    mCnt:    { fontSize: 10, color: t.text3, marginTop: 2 },

    incCard:    { marginHorizontal: 16, backgroundColor: t.greenSurface, borderWidth: 1, borderColor: t.greenBorder, borderRadius: 20, padding: 16, gap: 8 },
    incRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    incLbl:     { fontSize: 12, color: t.text2, fontWeight: '500' },
    incAmt:     { fontSize: 14, fontWeight: '800' },
    incDivider: { height: 1, backgroundColor: t.greenBorder, marginVertical: 2 },
    paycheck:   { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, padding: 10 },
    paycheckN:  { fontSize: 12, fontWeight: '700', color: t.text },
    paycheckD:  { fontSize: 10, color: t.text3, marginTop: 2 },
    paycheckAmt:{ fontSize: 13, fontWeight: '800' },

    xoom:       { marginHorizontal: 16, backgroundColor: t.tealSurface, borderWidth: 1, borderColor: t.tealBorder, borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
    xoomT:      { fontSize: 13, fontWeight: '800', color: t.text },
    xoomS:      { fontSize: 11, color: t.text2, marginTop: 3, fontWeight: '500' },
    xoomBadge:  { backgroundColor: t.tealBorder, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
    xoomBadgeT: { fontSize: 10, color: t.teal, fontWeight: '700' },

    ccList: { gap: 9, paddingHorizontal: 16 },
    cc:     { backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 },
    ccIco:  { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    ccN:    { fontSize: 13, fontWeight: '700', color: t.text },
    ccD:    { fontSize: 10, color: t.text2, marginTop: 2, fontWeight: '500' },
    tag:    { alignSelf: 'flex-start', marginTop: 4, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 20 },
    tagT:   { fontSize: 9, fontWeight: '700', letterSpacing: 0.3 },
    ccR:    { alignItems: 'flex-end' },
    ccA:    { fontSize: 15, fontWeight: '800' },
    dchip:  { marginTop: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20 },
    dchipT: { fontSize: 9, fontWeight: '700' },

    loanCard:    { marginHorizontal: 16, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 20, padding: 18 },
    loanTitle:   { fontSize: 13, fontWeight: '800', color: t.text, marginBottom: 14 },
    loanRow:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    lrName:      { fontSize: 12, color: t.text2, flex: 1, fontWeight: '500' },
    lrAmt:       { fontSize: 13, fontWeight: '700', color: t.text },
    lrApr:       { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 20 },
    lrAprT:      { fontSize: 10, fontWeight: '700' },
    sliderRow:   { marginTop: 10, marginBottom: 14 },
    sliderLblRow:{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
    sliderLblT:  { fontSize: 11, color: t.text2, fontWeight: '500' },
    extraCtrl:   { flexDirection: 'row', alignItems: 'center', gap: 10 },
    extraBtn:    { width: 32, height: 32, backgroundColor: t.surface3, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
    extraBtnT:   { fontSize: 18, color: t.text, fontWeight: '700', lineHeight: 22 },
    extraTrack:  { flex: 1, height: 4, backgroundColor: t.surface4, borderRadius: 2, overflow: 'hidden' },
    extraFill:   { height: 4, borderRadius: 2 },
    loanResult:  { backgroundColor: t.greenSurface, borderWidth: 1, borderColor: t.greenBorder, borderRadius: 14, padding: 14 },
    lrHead:      { fontSize: 11, color: t.text2, marginBottom: 8, fontWeight: '500' },
    lrStats:     { flexDirection: 'row', gap: 14 },
    lrs:         { flex: 1 },
    lrsV:        { fontSize: 16, fontWeight: '900' },
    lrsL:        { fontSize: 9, color: t.text3, textTransform: 'uppercase', letterSpacing: 1.5, marginTop: 2, fontWeight: '700' },
  });
}
