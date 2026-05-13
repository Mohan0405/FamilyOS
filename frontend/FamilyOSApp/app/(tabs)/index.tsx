import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, ScrollView, Pressable, StyleSheet,
  RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { ThemeToggle } from '@/components/theme-toggle';
import { AlexaAPI, type AlexaDevice } from '@/services/alexaApi';

// ── Toggle ─────────────────────────────────────────────────────────────────
function Toggle({ on, onPress, disabled }: { on: boolean; onPress: () => void; disabled?: boolean }) {
  const { theme: t } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[tog.track, { backgroundColor: on ? t.gold : t.surface4 }]}
      disabled={disabled}
    >
      <View style={[tog.dot, on && tog.dotOn]} />
    </Pressable>
  );
}
const tog = StyleSheet.create({
  track:  { width: 30, height: 17, borderRadius: 9, justifyContent: 'center' },
  dot:    { position: 'absolute', top: 2, left: 2, width: 13, height: 13, backgroundColor: 'rgba(255,255,255,0.9)', borderRadius: 7 },
  dotOn:  { left: 15 },
});

// ── Main ────────────────────────────────────────────────────────────────────
export default function HomeScreen() {
  const { theme: t } = useTheme();
  const s = useMemo(() => makeStyles(t), [t]);

  const [devices,     setDevices]    = useState<AlexaDevice[]>([]);
  const [loading,     setLoading]    = useState(true);
  const [refreshing,  setRefreshing] = useState(false);
  const [error,       setError]      = useState<string | null>(null);
  const [roboOn,      setRoboOn]     = useState(false);
  const [roboLoading, setRoboLoading]= useState(false);
  const pending = useRef<Set<string>>(new Set());
  const [, forceUpdate] = useState(0);

  const fetchDevices = useCallback(async (isRefresh = false) => {
    isRefresh ? setRefreshing(true) : setLoading(true);
    setError(null);
    try {
      const { devices: raw } = await AlexaAPI.getDevices();
      setDevices(raw.map(d => ({ ...d, on: false })));
    } catch (e: any) {
      setError(e.message ?? 'Could not reach Alexa bridge');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { fetchDevices(); }, [fetchDevices]);

  const toggle = useCallback(async (id: string) => {
    const idx = devices.findIndex(d => d.id === id);
    if (idx === -1) return;
    const was = devices[idx].on;
    setDevices(prev => prev.map(d => d.id === id ? { ...d, on: !was } : d));
    pending.current.add(id);
    forceUpdate(n => n + 1);
    try {
      await AlexaAPI.toggle(id, was);
    } catch {
      setDevices(prev => prev.map(d => d.id === id ? { ...d, on: was } : d));
    } finally {
      pending.current.delete(id);
      forceUpdate(n => n + 1);
    }
  }, [devices]);

  const handleRoborock = useCallback(async () => {
    setRoboLoading(true);
    try {
      await AlexaAPI.roborock(roboOn ? 'dock' : 'start');
      setRoboOn(!roboOn);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setRoboLoading(false);
    }
  }, [roboOn]);

  const renderGrid = () => {
    if (loading) return (
      <View style={s.loadWrap}>
        <ActivityIndicator size="large" color={t.gold} />
        <Text style={s.loadT}>Loading Alexa devices…</Text>
      </View>
    );
    if (error) return (
      <View style={s.errWrap}>
        <Text style={s.errIco}>📡</Text>
        <Text style={s.errT}>Alexa bridge unreachable</Text>
        <Text style={s.errS}>{error}</Text>
        <Pressable style={s.retryBtn} onPress={() => fetchDevices()}>
          <Text style={s.retryT}>Retry</Text>
        </Pressable>
        <Text style={s.errHint}>cd backend-alexa && npm start</Text>
      </View>
    );
    if (devices.length === 0) return (
      <View style={s.emptyWrap}>
        <Text style={{ fontSize: 32 }}>🏠</Text>
        <Text style={s.emptyT}>No devices found</Text>
        <Text style={s.emptyS}>Go to Settings → Connect to Alexa</Text>
      </View>
    );
    return (
      <View style={s.devGrid}>
        {devices.map(d => (
          <View key={d.id} style={[s.dc, d.on && s.dcOn]}>
            <View style={s.dcTop}>
              <Text style={{ fontSize: 22 }}>{d.emoji}</Text>
              <Toggle on={d.on} onPress={() => toggle(d.id)} disabled={pending.current.has(d.id)} />
            </View>
            <Text style={s.dcName} numberOfLines={1}>{d.name}</Text>
            <Text style={[s.dcVal, d.on && { color: t.gold }]}>
              {pending.current.has(d.id) ? 'Updating…' : d.on ? 'On' : 'Off'}
            </Text>
          </View>
        ))}
      </View>
    );
  };

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => fetchDevices(true)} tintColor={t.gold} />}
      >
        {/* HEADER */}
        <View style={s.hdr}>
          <View>
            <Text style={s.eyebrow}>FRIDAY · MAY 1, 2026</Text>
            <Text style={s.wordmark}>
              <Text style={{ color: t.gold, fontStyle: 'italic' }}>Family</Text>{' OS'}
            </Text>
            <Text style={s.tagline}>Pooja & Mohan · Home</Text>
          </View>
          <View style={s.hdrRight}>
            <ThemeToggle />
            <View style={s.iconBtn}>
              <Text style={{ fontSize: 17 }}>🔔</Text>
              <View style={s.ndot} />
            </View>
            <View style={s.avs}>
              <View style={[s.av, { backgroundColor: t.gold }]}><Text style={s.avT}>P</Text></View>
              <View style={[s.av, { backgroundColor: t.blue, marginLeft: -10 }]}><Text style={s.avT}>M</Text></View>
            </View>
          </View>
        </View>

        {/* WEATHER + TESLA */}
        <View style={s.top2}>
          <View style={s.wx}>
            <View style={s.wxTop}>
              <View>
                <Text style={s.wxDeg}>83°</Text>
                <Text style={s.wxDesc}>Partly cloudy · Humid</Text>
                <Text style={s.wxLoc}>FLORIDA · HOME</Text>
              </View>
              <Text style={{ fontSize: 28 }}>⛅</Text>
            </View>
            <View style={s.wxPills}>
              {['H: 88°', 'L: 74°', 'Rain 20%'].map(p => (
                <View key={p} style={s.wxPill}><Text style={s.wxPillT}>{p}</Text></View>
              ))}
            </View>
          </View>
          <View style={s.tsl}>
            <Text style={s.tslIc}>🚗</Text>
            <Text style={s.tslLbl}>TESLA</Text>
            <Text style={s.tslPct}>78%</Text>
            <Text style={s.tslSub}>Charging · Home</Text>
            <View style={s.bat}><View style={[s.batF, { width: '78%' }]} /></View>
          </View>
        </View>

        {/* SMART HOME */}
        <View style={s.sec}>
          <View style={s.secRow}>
            <Text style={s.secLbl}>
              SMART HOME · ALEXA
              {!loading && devices.length > 0 && <Text style={{ color: t.text2, letterSpacing: 0 }}> ({devices.length})</Text>}
            </Text>
            <Pressable onPress={() => fetchDevices(true)}>
              <Text style={[s.secAction, { color: t.blue }]}>Refresh</Text>
            </Pressable>
          </View>
        </View>

        {renderGrid()}

        {/* ROBOROCK */}
        <View style={s.robo}>
          <Text style={{ fontSize: 34 }}>🤖</Text>
          <View style={{ flex: 1 }}>
            <Text style={s.roboName}>Roborock Vacuum</Text>
            <Text style={s.roboSub}>
              {roboLoading ? 'Sending command…' : roboOn ? 'Cleaning · Living Room' : 'Docked · Ready'}
            </Text>
          </View>
          <View style={{ gap: 6 }}>
            <Pressable style={[s.rbGo, roboLoading && { opacity: 0.5 }]} onPress={handleRoborock} disabled={roboLoading}>
              <Text style={s.rbGoT}>{roboOn ? '⏸ Pause' : '▶ Start'}</Text>
            </Pressable>
            <Pressable
              style={[s.rbDock, roboLoading && { opacity: 0.5 }]}
              disabled={roboLoading}
              onPress={async () => {
                setRoboLoading(true);
                try { await AlexaAPI.roborock('dock'); setRoboOn(false); }
                catch (e: any) { setError(e.message); }
                finally { setRoboLoading(false); }
              }}
            >
              <Text style={s.rbDockT}>⬇ Dock</Text>
            </Pressable>
          </View>
        </View>

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function makeStyles(t: Theme) {
  return StyleSheet.create({
    root:    { flex: 1, backgroundColor: t.bg },
    scroll:  { flex: 1 },
    content: { paddingBottom: 20 },

    hdr:      { paddingHorizontal: 20, paddingTop: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
    eyebrow:  { fontSize: 10, letterSpacing: 3, textTransform: 'uppercase', color: t.text3, fontWeight: '600', marginBottom: 6 },
    wordmark: { fontSize: 32, color: t.text, lineHeight: 36 },
    tagline:  { fontSize: 11, color: t.text2, marginTop: 5, letterSpacing: 0.3, fontWeight: '500' },
    hdrRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    iconBtn:  { width: 40, height: 40, borderRadius: 12, backgroundColor: t.surface2, borderWidth: 1, borderColor: t.border2, justifyContent: 'center', alignItems: 'center' },
    ndot:     { position: 'absolute', top: 8, right: 8, width: 6, height: 6, backgroundColor: t.red, borderRadius: 3 },
    avs:      { flexDirection: 'row' },
    av:       { width: 40, height: 40, borderRadius: 12, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: t.bg },
    avT:      { fontSize: 13, fontWeight: '900', color: '#000' },

    top2:    { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
    wx:      { flex: 1.6, backgroundColor: t.blueSurface, borderWidth: 1, borderColor: t.blueBorder, borderRadius: 22, padding: 18 },
    wxTop:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    wxDeg:   { fontSize: 36, fontWeight: '900', color: t.blue, lineHeight: 40, letterSpacing: -2 },
    wxDesc:  { fontSize: 11, color: t.text2, marginTop: 8, fontWeight: '500' },
    wxLoc:   { fontSize: 9, color: t.text3, letterSpacing: 1.5, textTransform: 'uppercase', marginTop: 2, fontWeight: '600' },
    wxPills: { flexDirection: 'row', gap: 6, marginTop: 10 },
    wxPill:  { backgroundColor: t.blueBadge, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
    wxPillT: { fontSize: 10, color: t.blue, fontWeight: '600' },
    tsl:     { flex: 1, backgroundColor: t.greenSurface, borderWidth: 1, borderColor: t.greenBorder, borderRadius: 22, padding: 16, justifyContent: 'space-between' },
    tslIc:   { fontSize: 14, position: 'absolute', top: 14, right: 14 },
    tslLbl:  { fontSize: 9, color: t.text3, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 8, fontWeight: '700' },
    tslPct:  { fontSize: 30, fontWeight: '900', color: t.green, letterSpacing: -2, lineHeight: 32 },
    tslSub:  { fontSize: 10, color: t.text2, marginTop: 4, fontWeight: '500' },
    bat:     { height: 3, backgroundColor: t.surface4, borderRadius: 2, marginTop: 12, overflow: 'hidden' },
    batF:    { height: 3, backgroundColor: t.green, borderRadius: 2 },

    sec:       { paddingHorizontal: 16, paddingTop: 20 },
    secRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    secLbl:    { fontSize: 9, letterSpacing: 3, textTransform: 'uppercase', color: t.text3, fontWeight: '700' },
    secAction: { fontSize: 11, fontWeight: '600' },

    loadWrap: { paddingVertical: 32, alignItems: 'center', gap: 12 },
    loadT:    { fontSize: 13, color: t.text2, fontWeight: '500' },
    errWrap:  { marginHorizontal: 16, backgroundColor: t.surface1, borderRadius: 20, padding: 24, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: t.border },
    errIco:   { fontSize: 32 },
    errT:     { fontSize: 14, fontWeight: '700', color: t.text },
    errS:     { fontSize: 12, color: t.red, textAlign: 'center', lineHeight: 18, fontWeight: '500' },
    retryBtn: { marginTop: 8, backgroundColor: t.blue, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12 },
    retryT:   { fontSize: 13, fontWeight: '700', color: '#fff' },
    errHint:  { fontSize: 10, color: t.text3, textAlign: 'center', marginTop: 6, lineHeight: 16 },
    emptyWrap:{ paddingVertical: 28, alignItems: 'center', gap: 6 },
    emptyT:   { fontSize: 14, fontWeight: '700', color: t.text2 },
    emptyS:   { fontSize: 12, color: t.text3 },

    devGrid:  { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 16 },
    dc:       { width: '47.5%', backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 20, padding: 15 },
    dcOn:     { backgroundColor: t.goldSurface, borderColor: t.goldBorder },
    dcTop:    { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
    dcName:   { fontSize: 12, fontWeight: '700', color: t.text },
    dcVal:    { fontSize: 10, color: t.text2, marginTop: 3, fontWeight: '500' },

    robo:     { marginHorizontal: 16, marginTop: 10, backgroundColor: t.tealSurface, borderWidth: 1, borderColor: t.tealBorder, borderRadius: 20, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
    roboName: { fontSize: 13, fontWeight: '800', color: t.text },
    roboSub:  { fontSize: 11, color: t.text2, marginTop: 2, fontWeight: '500' },
    rbGo:     { backgroundColor: t.teal, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 11 },
    rbGoT:    { fontSize: 11, fontWeight: '800', color: '#000' },
    rbDock:   { backgroundColor: t.surface3, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 11 },
    rbDockT:  { fontSize: 11, fontWeight: '700', color: t.text2 },
  });
}
