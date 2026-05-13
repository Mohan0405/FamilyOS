import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, ScrollView, Pressable, StyleSheet,
  ActivityIndicator, AppState, AppStateStatus, RefreshControl, Linking, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { ThemeToggle } from '@/components/theme-toggle';
import { useSecureAuth } from '@/hooks/use-secure-auth';
import { BackendAPI } from '@/services/backendApi';
import {
  loadLocalDocs, upsertDocs, getLastSync, setLastSync, type LocalVaultDoc,
} from '@/services/vaultStorage';

const TAX_FLAGS = [
  { dot: 'ok',   label: 'W2s uploaded ✓' },
  { dot: 'warn', label: 'Fidelity 1099 — not yet uploaded' },
  { dot: 'miss', label: 'Betterment 1099 — missing' },
  { dot: 'warn', label: 'India transfers — check FBAR if >$10K' },
];
const TRIPS = [
  { em: '✈️', dest: 'Chicago, IL', dates: 'May 15 – 18', days: '14 days' },
  { em: '🏖️', dest: 'Miami, FL',   dates: 'Jun 28 – Jul 2', days: '58 days' },
];
const SUBS = [
  { em: '📺', name: 'Netflix',        date: 'Renews May 8',  amt: '$22.99' },
  { em: '🎵', name: 'Spotify Family', date: 'Renews May 14', amt: '$16.99' },
  { em: '☁️', name: 'iCloud 2TB',    date: 'Renews May 1',  amt: '$9.99'  },
  { em: '🤖', name: 'Claude Pro',     date: 'Renews May 22', amt: '$20.00' },
];
const RETURNS = [
  { em: '🎧', name: 'Sony WH-1000XM5', sub: 'Ordered Apr 20', badge: '3 days left',  type: 'urg'  },
  { em: '👟', name: 'Nike Air Max',    sub: 'Ordered Apr 24', badge: '11 days left', type: 'warn' },
  { em: '📦', name: 'Instant Pot Lid', sub: 'Ordered Apr 28', badge: '26 days left', type: 'ok'   },
];
const CATEGORY_EMOJI: Record<string, string> = {
  Tax: '📄', Immigration: '🛂', Insurance: '🏥', Vehicle: '🚗', Education: '🎓', Other: '📁',
};

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60_000);
  if (m < 1)  return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

async function openDocument(driveFileId: string) {
  const url = `https://drive.google.com/file/d/${driveFileId}/view`;
  if (Platform.OS === 'web') window.open(url, '_blank');
  else await Linking.openURL(url);
}

// ── Vault doc card ─────────────────────────────────────────────────────────
function VaultDocCard({ doc }: { doc: LocalVaultDoc }) {
  const { theme: t } = useTheme();
  const s = useMemo(() => makeStyles(t), [t]);
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      onPress={() => openDocument(doc.drive_file_id)}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[s.vc, hovered && s.vcHovered, Platform.OS === 'web' && { cursor: 'pointer' } as any]}
    >
      {({ pressed }) => (
        <View style={{ opacity: pressed ? 0.7 : 1 }}>
          <View style={s.vcTop}>
            <Text style={{ fontSize: 22 }}>{CATEGORY_EMOJI[doc.category] ?? '📁'}</Text>
            <View style={s.stOk}><Text style={[s.vcStT, { color: t.green }]}>Drive</Text></View>
          </View>
          <Text style={s.vcN} numberOfLines={2}>{doc.name}</Text>
          <Text style={s.vcS}>{doc.category}</Text>
          <Text style={s.vcE}>{doc.modified_time ? relativeTime(doc.modified_time) : '—'}</Text>
        </View>
      )}
    </Pressable>
  );
}

// ── Lock screen ────────────────────────────────────────────────────────────
function LockScreen({ onAuth, busy }: { onAuth: () => void; busy: boolean }) {
  const { theme: t } = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 }}>
      <Text style={{ fontSize: 52, marginBottom: 20 }}>🔐</Text>
      <Text style={{ fontSize: 22, fontWeight: '800', color: t.text, marginBottom: 8 }}>Vault is Locked</Text>
      <Text style={{ fontSize: 14, color: t.text2, textAlign: 'center', lineHeight: 22, marginBottom: 32, fontWeight: '500' }}>
        Authenticate to access your documents, tax data, and subscriptions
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

// ── Drive section ──────────────────────────────────────────────────────────
type DrivePhase = 'loading' | 'auth_pending' | 'ready' | 'error';

function DriveSection({ phase, docs, errorMsg, onSync }: {
  phase: DrivePhase; docs: LocalVaultDoc[]; errorMsg: string; onSync: () => void;
}) {
  const { theme: t } = useTheme();
  const s = useMemo(() => makeStyles(t), [t]);

  if (phase === 'loading' && docs.length === 0) {
    return (
      <View style={{ paddingVertical: 28, alignItems: 'center', gap: 10 }}>
        <ActivityIndicator color={t.gold} />
        <Text style={{ fontSize: 13, color: t.text2 }}>Loading vault…</Text>
      </View>
    );
  }
  if (phase === 'auth_pending' && docs.length === 0) {
    return (
      <View style={s.authCard}>
        <Text style={{ fontSize: 36, marginBottom: 12 }}>📂</Text>
        <Text style={s.authTitle}>Connect Google Drive</Text>
        <Text style={s.authSub}>A browser window just opened on your Mac.{'\n'}Sign in to Google, then tap Done.</Text>
        <Pressable style={({ pressed }) => [s.doneBtn, pressed && { opacity: 0.8 }]} onPress={onSync}>
          <Text style={s.doneBtnT}>✓  Done — Load Documents</Text>
        </Pressable>
        <Text style={s.authHint}>App will also refresh automatically when you return.</Text>
      </View>
    );
  }
  if (phase === 'error' && docs.length === 0) {
    return (
      <View style={s.errorCard}>
        <Text style={{ fontSize: 13, color: t.red, textAlign: 'center' }}>⚠️  {errorMsg || 'Could not reach backend'}</Text>
        <Pressable style={({ pressed }) => [s.retryBtn, pressed && { opacity: 0.75 }]} onPress={onSync}>
          <Text style={s.retryBtnT}>Retry</Text>
        </Pressable>
        <Text style={{ fontSize: 11, color: t.text3, textAlign: 'center' }}>Make sure the backend is running on port 8000.</Text>
      </View>
    );
  }
  return (
    <>
      {phase === 'auth_pending' && (
        <View style={s.authBanner}>
          <Text style={[s.authBannerT, { color: t.gold }]}>Complete Google sign-in on your Mac, then tap Retry.</Text>
          <Pressable onPress={onSync}><Text style={{ fontSize: 12, fontWeight: '700', color: t.gold, marginLeft: 12 }}>Retry</Text></Pressable>
        </View>
      )}
      <View style={s.vaultGrid}>
        {docs.map(doc => <VaultDocCard key={doc.drive_file_id} doc={doc} />)}
        {docs.length % 2 !== 0 && <View style={{ width: '47.5%' }} />}
      </View>
    </>
  );
}

// ── Main screen ────────────────────────────────────────────────────────────
export default function VaultScreen() {
  const { theme: t } = useTheme();
  const s = useMemo(() => makeStyles(t), [t]);
  const { isAuthenticated, isAuthenticating, authenticate } = useSecureAuth();

  const [docs,       setDocs]       = useState<LocalVaultDoc[]>([]);
  const [phase,      setPhase]      = useState<DrivePhase>('loading');
  const [isSyncing,  setIsSyncing]  = useState(false);
  const [lastSync,   setLastSyncTs] = useState<string | null>(null);
  const [errorMsg,   setErrorMsg]   = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const appStateRef = useRef(AppState.currentState);
  const syncLock    = useRef(false);

  const loadFromCache = useCallback(async () => {
    const [cached, ts] = await Promise.all([loadLocalDocs(), getLastSync()]);
    setDocs(cached); setLastSyncTs(ts); return cached;
  }, []);

  const syncDrive = useCallback(async (isRefresh = false) => {
    if (syncLock.current) return;
    syncLock.current = true;
    isRefresh ? setRefreshing(true) : setIsSyncing(true);
    setErrorMsg('');
    try {
      const res = await BackendAPI.vaultSync();
      if ('auth_required' in res && res.auth_required) { setPhase('auth_pending'); return; }
      if ('docs' in res) {
        await upsertDocs(res.docs); await setLastSync();
        const [fresh, ts] = await Promise.all([loadLocalDocs(), getLastSync()]);
        setDocs(fresh); setLastSyncTs(ts); setPhase('ready');
      }
    } catch (e: any) {
      setErrorMsg(e.message ?? 'Backend unreachable');
      setPhase(p => p === 'loading' ? 'error' : p);
    } finally {
      syncLock.current = false; setIsSyncing(false); setRefreshing(false);
    }
  }, []);

  const handleRefresh = useCallback(() => syncDrive(true), [syncDrive]);
  const initVault = useCallback(async () => {
    const cached = await loadFromCache();
    if (cached.length > 0) setPhase('ready');
    await syncDrive();
  }, [loadFromCache, syncDrive]);

  useFocusEffect(useCallback(() => { if (!isAuthenticated) authenticate(); }, [isAuthenticated, authenticate]));
  useEffect(() => { if (isAuthenticated) initVault(); }, [isAuthenticated]); // eslint-disable-line

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (appStateRef.current.match(/inactive|background/) && next === 'active' && phase === 'auth_pending') syncDrive();
      appStateRef.current = next;
    });
    return () => sub.remove();
  }, [phase, syncDrive]);

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={s.root} edges={['top']}>
        <LockScreen onAuth={authenticate} busy={isAuthenticating} />
      </SafeAreaView>
    );
  }

  const flagDot: Record<string, string> = { ok: t.green, warn: t.gold, miss: t.red };
  const retBadge = (type: string) => {
    if (type === 'urg')  return { bg: t.redBadge,   color: t.red  };
    if (type === 'warn') return { bg: t.goldBadge,  color: t.gold };
    return                      { bg: t.greenBadge, color: t.green };
  };

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={t.gold} />}
      >
        <View style={s.hdr}>
          <Text style={s.pageTitle}>
            <Text style={{ color: t.gold, fontStyle: 'italic' }}>Vault</Text>{' OS'}
          </Text>
          <ThemeToggle />
        </View>

        {/* DOCUMENT VAULT */}
        <View style={s.secRow}>
          <Text style={s.secLbl}>DOCUMENT VAULT · GOOGLE DRIVE</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {isSyncing && <ActivityIndicator size="small" color={t.text3} style={{ marginRight: 6 }} />}
            {lastSync && !isSyncing && <Text style={s.syncTs}>Synced {relativeTime(lastSync)}</Text>}
          </View>
        </View>
        <DriveSection phase={phase} docs={docs} errorMsg={errorMsg} onSync={handleRefresh} />

        {/* TAX ASSISTANT */}
        <SecLabel text="TAX ASSISTANT · 2025" t={t} />
        <View style={s.taxCard}>
          <View style={s.taxHd}>
            <View>
              <Text style={s.taxTitle}>🧾 Tax Estimator</Text>
              <Text style={s.taxYear}>Upload docs to Drive → we read everything</Text>
            </View>
            <View style={s.taxBadge}><Text style={s.taxBadgeT}>~Est.</Text></View>
          </View>
          <View style={{ gap: 8, marginBottom: 14 }}>
            {[['💼 Pooja W2','$XXX,XXX'],['💼 Mohan W2','$XXX,XXX'],['📈 Dividends','$X,XXX'],['🏦 Interest','$XXX']].map(([lbl,val]) => (
              <View key={lbl} style={s.taxRow}>
                <Text style={s.taxLbl}>{lbl}</Text>
                <Text style={s.taxVal}>{val}</Text>
              </View>
            ))}
            <View style={s.taxDivider} />
            <View style={s.taxRow}>
              <Text style={[s.taxLbl, { color: t.text, fontWeight: '700' }]}>Total Withheld</Text>
              <Text style={[s.taxVal, { color: t.blue }]}>$XX,XXX</Text>
            </View>
          </View>
          <View style={s.taxResult}>
            <Text style={s.trLbl}>ESTIMATED REFUND</Text>
            <Text style={s.trAmt}>+$X,XXX</Text>
            <Text style={s.trSub}>Upload docs to Drive for real estimate</Text>
          </View>
          <View style={{ gap: 6, marginTop: 12 }}>
            {TAX_FLAGS.map((f, i) => (
              <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: flagDot[f.dot] }} />
                <Text style={{ fontSize: 11, color: t.text2, fontWeight: '500' }}>{f.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* TRIPS */}
        <SecLabel text="UPCOMING TRIPS" t={t} />
        <View style={s.tripList}>
          {TRIPS.map((trip, i) => (
            <View key={i} style={s.trip}>
              <Text style={{ fontSize: 30 }}>{trip.em}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.tripN}>{trip.dest}</Text>
                <Text style={s.tripD}>{trip.dates}</Text>
              </View>
              <View style={s.tripBadge}><Text style={s.tripBadgeT}>{trip.days}</Text></View>
            </View>
          ))}
        </View>

        {/* RETURNS */}
        <SecLabel text="AMAZON RETURN TRACKER" t={t} />
        <View style={s.retList}>
          {RETURNS.map((r, i) => {
            const b = retBadge(r.type);
            return (
              <View key={i} style={s.ret}>
                <Text style={{ fontSize: 22 }}>{r.em}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.retName}>{r.name}</Text>
                  <Text style={s.retSub}>{r.sub}</Text>
                </View>
                <View style={[s.retBadge, { backgroundColor: b.bg }]}>
                  <Text style={[s.retBadgeT, { color: b.color }]}>{r.badge}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* SUBSCRIPTIONS */}
        <SecLabel text="SUBSCRIPTIONS · RENEWING SOON" t={t} />
        <View style={s.subList}>
          {SUBS.map((sub, i) => (
            <View key={i} style={s.sub}>
              <Text style={{ fontSize: 20, width: 34, textAlign: 'center' }}>{sub.em}</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.subN}>{sub.name}</Text>
                <Text style={s.subD}>{sub.date}</Text>
              </View>
              <Text style={s.subA}>{sub.amt}</Text>
            </View>
          ))}
        </View>

        {/* XOOM */}
        <SecLabel text="INDIA TRANSFER · XOOM" t={t} />
        <View style={s.xoom}>
          <Text style={{ fontSize: 26 }}>🇮🇳</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.xoomT}>Monthly Family Transfer</Text>
            <Text style={s.xoomS}>Reminder on 1st of every month</Text>
          </View>
          <View style={s.xoomBadge}><Text style={s.xoomBadgeT}>🔔 Today</Text></View>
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
    hdr:     { paddingHorizontal: 20, paddingTop: 16, marginBottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    pageTitle:{ fontSize: 32, color: t.text, lineHeight: 36 },

    secRow:  { paddingHorizontal: 16, paddingTop: 20, marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    secLbl:  { fontSize: 9, letterSpacing: 3, textTransform: 'uppercase', color: t.text3, fontWeight: '700' },
    syncTs:  { fontSize: 9, color: t.text3, letterSpacing: 0.5 },

    vaultGrid:  { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 },
    vc:         { width: '47.5%', backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 18, padding: 14 },
    vcHovered:  { backgroundColor: t.surface3, borderColor: t.border2 },
    vcTop:      { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 9 },
    stOk:       { backgroundColor: t.greenBadge, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 20, alignSelf: 'flex-start' },
    vcStT:      { fontSize: 9, fontWeight: '700' },
    vcN:        { fontSize: 12, fontWeight: '700', color: t.text },
    vcS:        { fontSize: 10, color: t.text2, marginTop: 2, fontWeight: '500' },
    vcE:        { fontSize: 10, color: t.text3, marginTop: 6 },

    authCard:   { marginHorizontal: 16, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 20, padding: 24, alignItems: 'center', gap: 8 },
    authTitle:  { fontSize: 17, fontWeight: '800', color: t.text },
    authSub:    { fontSize: 13, color: t.text2, textAlign: 'center', lineHeight: 20, fontWeight: '500' },
    authHint:   { fontSize: 11, color: t.text3, textAlign: 'center', lineHeight: 17 },
    doneBtn:    { backgroundColor: t.green, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 14, width: '100%', alignItems: 'center' },
    doneBtnT:   { fontSize: 15, fontWeight: '800', color: '#000' },
    authBanner: { marginHorizontal: 16, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: t.goldSurface, borderWidth: 1, borderColor: t.goldBorder, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
    authBannerT:{ fontSize: 12, flex: 1 },
    errorCard:  { marginHorizontal: 16, backgroundColor: t.redSurface, borderWidth: 1, borderColor: t.redBorder, borderRadius: 16, padding: 16, alignItems: 'center', gap: 10 },
    retryBtn:   { backgroundColor: t.surface3, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12 },
    retryBtnT:  { fontSize: 13, color: t.text, fontWeight: '700' },

    taxCard:   { marginHorizontal: 16, backgroundColor: t.blueSurface, borderWidth: 1, borderColor: t.blueBorder, borderRadius: 20, padding: 18 },
    taxHd:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 },
    taxTitle:  { fontSize: 13, fontWeight: '800', color: t.text },
    taxYear:   { fontSize: 10, color: t.text2, marginTop: 3, fontWeight: '500' },
    taxBadge:  { backgroundColor: t.greenBadge, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
    taxBadgeT: { fontSize: 11, fontWeight: '700', color: t.green },
    taxRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    taxLbl:    { fontSize: 11, color: t.text2, fontWeight: '500' },
    taxVal:    { fontSize: 12, fontWeight: '700', color: t.text },
    taxDivider:{ height: 1, backgroundColor: t.border, marginVertical: 4 },
    taxResult: { backgroundColor: t.greenSurface, borderWidth: 1, borderColor: t.greenBorder, borderRadius: 14, padding: 14, alignItems: 'center' },
    trLbl:     { fontSize: 10, color: t.text2, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 6, fontWeight: '600' },
    trAmt:     { fontSize: 28, fontWeight: '900', color: t.green, letterSpacing: -1 },
    trSub:     { fontSize: 10, color: t.text3, marginTop: 4 },

    tripList:    { gap: 10, paddingHorizontal: 16 },
    trip:        { backgroundColor: t.tealSurface, borderWidth: 1, borderColor: t.tealBorder, borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
    tripN:       { fontSize: 14, fontWeight: '800', color: t.text },
    tripD:       { fontSize: 11, color: t.text2, marginTop: 3, fontWeight: '500' },
    tripBadge:   { backgroundColor: t.tealBorder, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
    tripBadgeT:  { fontSize: 10, color: t.teal, fontWeight: '700' },

    retList:    { gap: 8, paddingHorizontal: 16 },
    ret:        { backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 15, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 12 },
    retName:    { fontSize: 13, fontWeight: '700', color: t.text },
    retSub:     { fontSize: 10, color: t.text2, marginTop: 2, fontWeight: '500' },
    retBadge:   { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
    retBadgeT:  { fontSize: 10, fontWeight: '700' },

    subList: { gap: 8, paddingHorizontal: 16 },
    sub:     { backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
    subN:    { fontSize: 13, fontWeight: '700', color: t.text },
    subD:    { fontSize: 10, color: t.text2, marginTop: 2, fontWeight: '500' },
    subA:    { fontSize: 14, fontWeight: '800', color: t.text },

    xoom:       { marginHorizontal: 16, backgroundColor: t.tealSurface, borderWidth: 1, borderColor: t.tealBorder, borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
    xoomT:      { fontSize: 13, fontWeight: '800', color: t.text },
    xoomS:      { fontSize: 11, color: t.text2, marginTop: 3, fontWeight: '500' },
    xoomBadge:  { backgroundColor: t.tealBorder, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
    xoomBadgeT: { fontSize: 10, color: t.teal, fontWeight: '700' },
  });
}
