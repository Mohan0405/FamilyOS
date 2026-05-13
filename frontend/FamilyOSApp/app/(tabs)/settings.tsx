import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View, Text, ScrollView, Pressable, StyleSheet,
  ActivityIndicator, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { ThemeToggle } from '@/components/theme-toggle';
import { AlexaAPI, AlexaCreds, getServerUrl, type AlexaDevice } from '@/services/alexaApi';

type LoginPhase = 'idle' | 'starting' | 'waiting' | 'success' | 'error';
const POLL_MS = 2500;

export default function SettingsScreen() {
  const { theme: t } = useTheme();
  const s = useMemo(() => makeStyles(t), [t]);

  const [phase,       setPhase]      = useState<LoginPhase>('idle');
  const [errorMsg,    setErrorMsg]   = useState('');
  const [connected,   setConnected]  = useState(false);
  const [deviceCount, setDevCount]   = useState(0);
  const [devices,     setDevices]    = useState<Omit<AlexaDevice, 'on'>[]>([]);
  const [serverUrl,   setServerUrlS] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    (async () => {
      const url = await getServerUrl();
      setServerUrlS(url);
      await checkStatus();
    })();
    return () => stopPolling();
  }, []);

  const checkStatus = useCallback(async () => {
    try {
      const res = await AlexaAPI.status();
      setConnected(res.connected);
      setDevCount(res.deviceCount ?? 0);
      if (res.connected) { setPhase('success'); stopPolling(); loadDevices(); }
      return res;
    } catch { setConnected(false); return null; }
  }, []);

  const loadDevices = useCallback(async () => {
    try { const { devices: d } = await AlexaAPI.getDevices(); setDevices(d); } catch (_) {}
  }, []);

  const startPolling = useCallback(() => {
    stopPolling();
    pollRef.current = setInterval(async () => {
      const res = await checkStatus();
      if (res?.connected) stopPolling();
    }, POLL_MS);
  }, [checkStatus]);

  function stopPolling() {
    if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
  }

  const startBrowserLogin = useCallback(async () => {
    setPhase('starting'); setErrorMsg('');
    try { await AlexaAPI.startProxy(); setPhase('waiting'); startPolling(); }
    catch (e: any) { setPhase('error'); setErrorMsg(e.message ?? 'Could not start proxy.'); }
  }, [startPolling]);

  const disconnect = useCallback(async () => {
    stopPolling();
    try { await AlexaAPI.logout(); } catch (_) {}
    await AlexaCreds.clear();
    setConnected(false); setDevices([]); setDevCount(0); setPhase('idle'); setErrorMsg('');
  }, []);

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        <View style={s.hdr}>
          <View>
            <Text style={s.pageTitle}><Text style={{ color: t.gold, fontStyle: 'italic' }}>Settings</Text></Text>
            <Text style={s.serverUrl}>{serverUrl}</Text>
          </View>
          <ThemeToggle />
        </View>

        {/* CONNECTION BANNER */}
        <View style={[s.banner, connected ? s.bannerOk : s.bannerOff]}>
          <Text style={{ fontSize: 18 }}>{connected ? '🟢' : '🔴'}</Text>
          <View style={{ flex: 1 }}>
            <Text style={[s.bannerTitle, { color: connected ? t.green : t.red }]}>
              {connected ? 'Connected to Alexa' : 'Not connected'}
            </Text>
            <Text style={s.bannerSub}>
              {connected ? `${deviceCount} device${deviceCount !== 1 ? 's' : ''} ready` : 'Use Browser Login below'}
            </Text>
          </View>
          {connected && (
            <Pressable onPress={disconnect}>
              <Text style={[s.disconnectT, { color: t.red }]}>Disconnect</Text>
            </Pressable>
          )}
        </View>

        {/* BROWSER LOGIN */}
        {!connected && (
          <>
            <SecLabel text="ALEXA LOGIN" t={t} />
            <View style={s.loginCard}>
              <View style={s.infoBox}>
                <Text style={s.infoTitle}>Why browser login?</Text>
                <Text style={s.infoBody}>
                  Amazon blocks automated password logins as a security measure.
                  The browser login bypasses this by opening a real Amazon sign-in page on your Mac.
                </Text>
              </View>
              <View style={s.steps}>
                {[
                  { n: '1', t: 'Start the bridge on your Mac', d: 'cd backend-alexa\nnpm start' },
                  { n: '2', t: 'Tap the button below', d: 'A Safari window opens automatically on your Mac.' },
                  { n: '3', t: 'Sign in to Amazon', d: 'Use your normal Amazon account. Complete any 2FA if prompted.' },
                  { n: '4', t: 'Done — app auto-connects', d: 'This screen will update when login is complete.' },
                ].map(step => (
                  <View key={step.n} style={s.step}>
                    <View style={s.stepBadge}><Text style={s.stepBadgeT}>{step.n}</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={s.stepTitle}>{step.t}</Text>
                      <Text style={s.stepDetail}>{step.d}</Text>
                    </View>
                  </View>
                ))}
              </View>
              {phase === 'waiting' && (
                <View style={s.waitBox}>
                  <ActivityIndicator color={t.gold} style={{ marginBottom: 10 }} />
                  <Text style={s.waitTitle}>Waiting for browser login…</Text>
                  <Text style={s.waitSub}>Complete the Amazon sign-in in the browser on your Mac.</Text>
                </View>
              )}
              {phase === 'error' && errorMsg !== '' && (
                <View style={s.errorBox}>
                  <Text style={s.errorTitle}>⚠️  Could not connect</Text>
                  <Text style={s.errorBody}>{errorMsg}</Text>
                  <Text style={s.errorHint}>Make sure the bridge is running:{'\n'}cd backend-alexa && npm start</Text>
                </View>
              )}
              <Pressable
                style={({ pressed }) => [
                  s.loginBtn,
                  (phase === 'starting' || phase === 'waiting') && s.loginBtnBusy,
                  pressed && { opacity: 0.85 },
                ]}
                onPress={phase === 'waiting' ? checkStatus : startBrowserLogin}
                disabled={phase === 'starting'}
              >
                {phase === 'starting'
                  ? <ActivityIndicator color="#000" />
                  : <Text style={s.loginBtnT}>{phase === 'waiting' ? 'Check now' : '🌐  Open Browser Login on Mac'}</Text>
                }
              </Pressable>
              {phase === 'waiting' && (
                <Pressable style={s.cancelBtn} onPress={() => { stopPolling(); setPhase('idle'); }}>
                  <Text style={s.cancelBtnT}>Cancel</Text>
                </Pressable>
              )}
            </View>
          </>
        )}

        {/* DEVICES */}
        {devices.length > 0 && (
          <>
            <SecLabel text={`DISCOVERED DEVICES  (${devices.length})`} t={t} />
            <View style={s.devList}>
              {devices.map((d, i) => (
                <View key={d.id ?? i} style={[s.devRow, i < devices.length - 1 && s.devRowBorder]}>
                  <Text style={{ fontSize: 20, width: 32 }}>{d.emoji}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.devName} numberOfLines={1}>{d.name}</Text>
                    <Text style={s.devType}>{d.type}</Text>
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        {connected && (
          <>
            <SecLabel text="ACTIONS" t={t} />
            <View style={s.actionsCard}>
              <Pressable style={s.actionRow} onPress={loadDevices}>
                <Text style={s.actionT}>🔄  Refresh device list</Text>
              </Pressable>
              <View style={s.actionDivider} />
              <Pressable style={s.actionRow} onPress={disconnect}>
                <Text style={[s.actionT, { color: t.red }]}>🔓  Disconnect Alexa</Text>
              </Pressable>
            </View>
          </>
        )}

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
    serverUrl: { fontSize: 10, color: t.text3, marginTop: 4, letterSpacing: 0.3 },

    banner:      { marginHorizontal: 16, borderRadius: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1 },
    bannerOk:    { backgroundColor: t.greenSurface,  borderColor: t.greenBorder },
    bannerOff:   { backgroundColor: t.redSurface,    borderColor: t.redBorder   },
    bannerTitle: { fontSize: 13, fontWeight: '700' },
    bannerSub:   { fontSize: 11, color: t.text2, marginTop: 2, fontWeight: '500' },
    disconnectT: { fontSize: 11, fontWeight: '700' },

    loginCard: { marginHorizontal: 16, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 20, padding: 18, gap: 16 },
    infoBox:   { backgroundColor: t.blueSurface, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: t.blueBorder },
    infoTitle: { fontSize: 12, fontWeight: '700', color: t.blue, marginBottom: 6 },
    infoBody:  { fontSize: 12, color: t.text2, lineHeight: 18, fontWeight: '500' },

    steps:       { gap: 14 },
    step:        { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    stepBadge:   { width: 24, height: 24, borderRadius: 7, backgroundColor: t.surface3, justifyContent: 'center', alignItems: 'center', marginTop: 1 },
    stepBadgeT:  { fontSize: 11, fontWeight: '800', color: t.gold },
    stepTitle:   { fontSize: 13, fontWeight: '700', color: t.text },
    stepDetail:  { fontSize: 11, color: t.text2, marginTop: 3, lineHeight: 17, fontWeight: '500', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },

    waitBox:   { backgroundColor: t.goldSurface, borderRadius: 14, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: t.goldBorder },
    waitTitle: { fontSize: 13, fontWeight: '700', color: t.gold, marginBottom: 6 },
    waitSub:   { fontSize: 12, color: t.text2, textAlign: 'center', lineHeight: 18, fontWeight: '500' },

    errorBox:   { backgroundColor: t.redSurface, borderRadius: 12, padding: 12, borderWidth: 1, borderColor: t.redBorder },
    errorTitle: { fontSize: 12, fontWeight: '700', color: t.red, marginBottom: 4 },
    errorBody:  { fontSize: 12, color: t.text2, lineHeight: 18, fontWeight: '500' },
    errorHint:  { fontSize: 11, color: t.text3, marginTop: 8, lineHeight: 17, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },

    loginBtn:     { backgroundColor: t.gold, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
    loginBtnBusy: { backgroundColor: t.surface3 },
    loginBtnT:    { fontSize: 15, fontWeight: '800', color: '#000' },
    cancelBtn:    { alignItems: 'center', paddingVertical: 10 },
    cancelBtnT:   { fontSize: 13, color: t.text2 },

    devList:      { marginHorizontal: 16, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 20, overflow: 'hidden' },
    devRow:       { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 13 },
    devRowBorder: { borderBottomWidth: 1, borderBottomColor: t.border },
    devName:      { fontSize: 13, fontWeight: '600', color: t.text },
    devType:      { fontSize: 10, color: t.text3, textTransform: 'uppercase', letterSpacing: 1, marginTop: 2, fontWeight: '600' },

    actionsCard:   { marginHorizontal: 16, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 20, overflow: 'hidden' },
    actionRow:     { paddingHorizontal: 18, paddingVertical: 14 },
    actionT:       { fontSize: 14, fontWeight: '600', color: t.text },
    actionDivider: { height: 1, backgroundColor: t.border },
  });
}
