import React, { useMemo } from 'react';
import {
  View, Text, ScrollView, Pressable, StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { ThemeToggle } from '@/components/theme-toggle';

type ColorKey = 'blue' | 'red' | 'purple' | 'green' | 'gold' | 'teal' | 'orange';

const HEALTH_P: { em: string; lbl: string; val: string; color: ColorKey }[] = [
  { em: '👟', lbl: 'Steps',    val: '8,432',  color: 'blue'   },
  { em: '❤️', lbl: 'Heart',    val: '68 bpm', color: 'red'    },
  { em: '😴', lbl: 'Sleep',    val: '7h 12m', color: 'purple' },
  { em: '🔥', lbl: 'Calories', val: '1,840',  color: 'orange' },
];
const HEALTH_M: { em: string; lbl: string; val: string; color: ColorKey }[] = [
  { em: '👟', lbl: 'Steps',    val: '11,204', color: 'blue'   },
  { em: '❤️', lbl: 'Heart',    val: '72 bpm', color: 'red'    },
  { em: '😴', lbl: 'Sleep',    val: '6h 45m', color: 'purple' },
  { em: '⚡', lbl: 'Body Bat', val: '74%',    color: 'green'  },
];

const GROWTH_DATA   = [38, 40, 42, 44, 46, 48];
const GROWTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
const maxG = Math.max(...GROWTH_DATA);

export default function HealthScreen() {
  const { theme: t } = useTheme();
  const s = useMemo(() => makeStyles(t), [t]);

  const col = (key: ColorKey) => t[key] as string;

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        <View style={s.hdr}>
          <Text style={s.pageTitle}>
            <Text style={{ color: t.gold, fontStyle: 'italic' }}>Health</Text>{' OS'}
          </Text>
          <ThemeToggle />
        </View>

        <SecLabel text="HEALTH TODAY" t={t} />
        <View style={s.health2}>
          {[{ person: 'Pooja', device: 'Garmin Watch', av: t.gold,  data: HEALTH_P },
            { person: 'Mohan', device: 'Apple Watch',  av: t.blue,  data: HEALTH_M }]
          .map(({ person, device, av, data }) => (
            <View key={person} style={s.hc}>
              <View style={s.hcHd}>
                <View style={[s.hcAv, { backgroundColor: av }]}>
                  <Text style={s.hcAvT}>{person[0]}</Text>
                </View>
                <Text style={s.hcName}>{person}</Text>
              </View>
              <Text style={s.hcDev}>{device}</Text>
              <View style={{ gap: 8 }}>
                {data.map(h => (
                  <View key={h.lbl} style={s.hcs}>
                    <Text style={s.hcsL}>{h.em} {h.lbl}</Text>
                    <Text style={[s.hcsV, { color: col(h.color) }]}>{h.val}</Text>
                  </View>
                ))}
              </View>
            </View>
          ))}
        </View>

        <SecLabel text="KID'S GROWTH TRACKER" t={t} />
        <View style={s.growthCard}>
          <View style={s.gHd}>
            <Text style={s.gTitle}>🧒 Growth Log</Text>
            <Pressable><Text style={[s.gAdd, { color: t.blue }]}>+ Log Entry</Text></Pressable>
          </View>

          <View style={s.gStats}>
            {[
              { val: '3\'9"',  lbl: 'Height', delta: '↑ +1" since Jan',    color: 'blue'   as ColorKey },
              { val: '49 lbs', lbl: 'Weight', delta: '↑ +2 lbs since Jan', color: 'green'  as ColorKey },
              { val: '6',      lbl: 'Entries', delta: 'since Jan 2026',     color: 'purple' as ColorKey },
            ].map(g => (
              <View key={g.lbl} style={s.gStat}>
                <Text style={[s.gVal, { color: col(g.color) }]}>{g.val}</Text>
                <Text style={s.gLbl}>{g.lbl}</Text>
                <Text style={[s.gDelta, { color: g.color === 'purple' ? t.text2 : t.green }]}>{g.delta}</Text>
              </View>
            ))}
          </View>

          <View style={s.gChart}>
            {GROWTH_DATA.map((v, i) => (
              <View
                key={i}
                style={[
                  s.gBar,
                  {
                    flex: 1,
                    height: (v / maxG) * 50,
                    backgroundColor: i === GROWTH_DATA.length - 1 ? t.blue : t.surface3,
                  },
                ]}
              />
            ))}
          </View>
          <View style={s.gChartLbl}>
            {GROWTH_LABELS.map(l => <Text key={l} style={s.gCl}>{l}</Text>)}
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

    hdr:       { paddingHorizontal: 20, paddingTop: 16, marginBottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    pageTitle: { fontSize: 32, color: t.text, lineHeight: 36 },

    health2: { flexDirection: 'row', gap: 10, paddingHorizontal: 16 },
    hc:      { flex: 1, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 20, padding: 15 },
    hcHd:    { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
    hcAv:    { width: 22, height: 22, borderRadius: 7, justifyContent: 'center', alignItems: 'center' },
    hcAvT:   { fontSize: 10, fontWeight: '900', color: '#000' },
    hcName:  { fontSize: 12, fontWeight: '700', color: t.text },
    hcDev:   { fontSize: 9, color: t.text3, letterSpacing: 1.5, textTransform: 'uppercase', marginBottom: 10, fontWeight: '600' },
    hcs:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    hcsL:    { fontSize: 10, color: t.text2, fontWeight: '500' },
    hcsV:    { fontSize: 12, fontWeight: '800' },

    growthCard: { marginHorizontal: 16, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 20, padding: 18 },
    gHd:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    gTitle:     { fontSize: 13, fontWeight: '800', color: t.text },
    gAdd:       { fontSize: 11, fontWeight: '700' },
    gStats:     { flexDirection: 'row', gap: 10, marginBottom: 14 },
    gStat:      { flex: 1, backgroundColor: t.surface2, borderRadius: 14, padding: 12, alignItems: 'center' },
    gVal:       { fontSize: 20, fontWeight: '900' },
    gLbl:       { fontSize: 9, color: t.text3, letterSpacing: 1.5, textTransform: 'uppercase', marginTop: 3, fontWeight: '700' },
    gDelta:     { fontSize: 10, marginTop: 4, fontWeight: '700' },
    gChart:     { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 50 },
    gBar:       { borderRadius: 4 },
    gChartLbl:  { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
    gCl:        { fontSize: 9, color: t.text3 },
  });
}
