import React, { useMemo } from 'react';
import {
  View, Text, ScrollView, Pressable, StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme, type Theme } from '@/context/ThemeContext';
import { ThemeToggle } from '@/components/theme-toggle';

const RECEIPTS = [
  { store: 'Publix',    em: '🛒', date: 'Today, 11:42am', amt: '$87.43',  cat: 'Groceries' },
  { store: 'Costco',    em: '📦', date: 'Yesterday',      amt: '$134.20', cat: 'Household' },
  { store: 'Walgreens', em: '💊', date: 'Apr 28',         amt: '$23.50',  cat: 'Health'    },
  { store: 'Amazon',    em: '📬', date: 'Apr 26',         amt: '$67.99',  cat: 'Online'    },
];

const PANTRY_ITEMS = [
  { name: 'Milk',         sub: 'Last bought 8 days ago',  type: 'low'  as const, score: 82 },
  { name: 'Bread',        sub: '1 loaf remaining',        type: 'low'  as const, score: 44 },
  { name: 'Eggs',         sub: 'Restock in ~3 days',      type: 'soon' as const, score: 91 },
  { name: 'Doritos',      sub: 'Well stocked',            type: 'ok'   as const, score: 18 },
  { name: 'Greek Yogurt', sub: 'Plenty left',             type: 'ok'   as const, score: 88 },
];

export default function PantryScreen() {
  const { theme: t } = useTheme();
  const s = useMemo(() => makeStyles(t), [t]);

  const pantryBorderColor = { low: t.red, soon: t.gold, ok: t.green };
  const pantryBadge = {
    low:  { bg: t.redBadge,   color: t.red,   label: 'Restock' },
    soon: { bg: t.goldBadge,  color: t.gold,  label: 'Soon'    },
    ok:   { bg: t.greenBadge, color: t.green, label: 'Good'    },
  };
  const verdicts = [
    {
      badge: '✅ GO', bg: t.greenBadge, color: t.green,
      product: 'Kirkland Olive Oil · Costco',
      price: '$14.99 · Good price (avg $17)',
      reasons: ['Grocery budget: $180 remaining', 'Last bought 38 days ago — due for restock', 'Nutri-Score B · Healthy ✓'],
    },
    {
      badge: '🔴 NO', bg: t.redBadge, color: t.red,
      product: 'Nintendo Switch Game',
      price: '$69.99 · Entertainment',
      reasons: ['Entertainment over budget by $42', 'Chase due in 4 days — low buffer', 'Similar Amazon order 2 weeks ago'],
    },
  ];

  return (
    <SafeAreaView style={s.root} edges={['top']}>
      <ScrollView style={s.scroll} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>

        <View style={s.hdr}>
          <Text style={s.pageTitle}>
            <Text style={{ color: t.gold, fontStyle: 'italic' }}>Pantry</Text>{' OS'}
          </Text>
          <ThemeToggle />
        </View>

        <SecLabel text="AI PURCHASE ADVISOR" t={t} />
        <Pressable style={s.adv}>
          <Text style={{ fontSize: 30 }}>🛍️</Text>
          <Text style={s.advT}>Should I Buy This?</Text>
          <Text style={s.advS}>Scan a barcode, enter price, or snap a receipt.{'\n'}Claude checks budget, pantry & order history.</Text>
          <View style={s.advModes}>
            {['📸 Scan', '⌨️ Type', '🧾 Receipt'].map(m => (
              <View key={m} style={s.advMode}><Text style={s.advModeT}>{m}</Text></View>
            ))}
          </View>
        </Pressable>

        <View style={{ height: 10 }} />
        {verdicts.map((v, i) => (
          <View key={i} style={s.vcard}>
            <View style={[s.vbadge, { backgroundColor: v.bg }]}>
              <Text style={[s.vbadgeT, { color: v.color }]}>{v.badge}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.vp}>{v.product}</Text>
              <Text style={s.vpr}>{v.price}</Text>
              <View style={{ marginTop: 6, gap: 3 }}>
                {v.reasons.map(r => <Text key={r} style={s.vr}>· {r}</Text>)}
              </View>
            </View>
          </View>
        ))}

        <SecLabel text="RECEIPT SCANNER" t={t} />
        <Pressable style={s.scan}>
          <Text style={{ fontSize: 26 }}>📸</Text>
          <Text style={s.scanT}>Tap to Scan Receipt</Text>
          <Text style={s.scanS}>AI extracts store · items · prices · category{'\n'}Auto-updates pantry + nutrition scores</Text>
        </Pressable>

        <SecLabel text="RECENT RECEIPTS" t={t} />
        <View style={s.rxList}>
          {RECEIPTS.map((r, i) => (
            <View key={i} style={s.rx}>
              <View style={s.rxIc}><Text style={{ fontSize: 17 }}>{r.em}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.rxS}>{r.store}</Text>
                <Text style={s.rxD}>{r.date}</Text>
                <View style={s.rxCat}><Text style={s.rxCatT}>{r.cat}</Text></View>
              </View>
              <Text style={s.rxA}>{r.amt}</Text>
            </View>
          ))}
        </View>

        <SecLabel text="PANTRY · NUTRITION SCORES" t={t} />
        <View style={s.pantryScore}>
          <View style={s.psCircle}>
            <Text style={s.psNum}>67</Text>
            <Text style={s.psDen}>/100</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.psTitle}>Pantry Health Score</Text>
            <Text style={s.psSub}>High sodium dragging score.{'\n'}Swap white bread → +8 pts</Text>
          </View>
        </View>

        <View style={{ height: 8 }} />
        <View style={s.panList}>
          {PANTRY_ITEMS.map((p, i) => {
            const b = pantryBadge[p.type];
            const scoreColor = p.score >= 70 ? t.green : p.score >= 40 ? t.gold : t.red;
            return (
              <View key={i} style={[s.pan, { borderLeftColor: pantryBorderColor[p.type] }]}>
                <View style={{ flex: 1 }}>
                  <Text style={s.panName}>{p.name}</Text>
                  <Text style={s.panSub}>{p.sub}</Text>
                </View>
                <View style={s.panScore}>
                  <Text style={[s.panSN, { color: scoreColor }]}>{p.score}</Text>
                  <Text style={s.panSL}>score</Text>
                </View>
                <View style={[s.pbadge, { backgroundColor: b.bg }]}>
                  <Text style={[s.pbadgeT, { color: b.color }]}>{b.label}</Text>
                </View>
              </View>
            );
          })}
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

    adv:      { marginHorizontal: 16, backgroundColor: t.purpleSurface, borderWidth: 1.5, borderColor: t.purpleBorder, borderStyle: 'dashed', borderRadius: 22, padding: 20, alignItems: 'center' },
    advT:     { fontSize: 15, fontWeight: '900', color: t.purple, marginTop: 8 },
    advS:     { fontSize: 11, color: t.text2, marginTop: 5, lineHeight: 18, textAlign: 'center', fontWeight: '500' },
    advModes: { flexDirection: 'row', gap: 8, marginTop: 12 },
    advMode:  { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: t.purpleBadge, borderWidth: 1, borderColor: t.purpleBorder },
    advModeT: { fontSize: 10, fontWeight: '700', color: t.purple },

    vcard:   { marginHorizontal: 16, marginBottom: 8, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 16, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
    vbadge:  { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10, alignSelf: 'flex-start' },
    vbadgeT: { fontSize: 11, fontWeight: '900' },
    vp:      { fontSize: 13, fontWeight: '700', color: t.text },
    vpr:     { fontSize: 10, color: t.text2, marginTop: 2, fontWeight: '500' },
    vr:      { fontSize: 11, color: t.text2, fontWeight: '500' },

    scan:  { marginHorizontal: 16, backgroundColor: t.purpleSurface, borderWidth: 1.5, borderColor: t.purpleBorder, borderStyle: 'dashed', borderRadius: 22, padding: 20, alignItems: 'center' },
    scanT: { fontSize: 14, fontWeight: '800', color: t.purple, marginTop: 7 },
    scanS: { fontSize: 11, color: t.text2, marginTop: 4, lineHeight: 18, textAlign: 'center', fontWeight: '500' },

    rxList: { gap: 8, paddingHorizontal: 16 },
    rx:     { backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 15, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
    rxIc:   { width: 38, height: 38, backgroundColor: t.surface2, borderRadius: 11, justifyContent: 'center', alignItems: 'center' },
    rxS:    { fontSize: 13, fontWeight: '700', color: t.text },
    rxD:    { fontSize: 10, color: t.text2, marginTop: 2, fontWeight: '500' },
    rxCat:  { alignSelf: 'flex-start', marginTop: 3, backgroundColor: t.blueBadge, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 20 },
    rxCatT: { fontSize: 9, color: t.blue, fontWeight: '700' },
    rxA:    { fontSize: 15, fontWeight: '800', color: t.text },

    pantryScore: { marginHorizontal: 16, backgroundColor: t.surface1, borderWidth: 1, borderColor: t.border, borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 },
    psCircle:    { width: 56, height: 56, borderRadius: 16, backgroundColor: t.greenSurface, borderWidth: 2, borderColor: t.greenBorder, justifyContent: 'center', alignItems: 'center' },
    psNum:       { fontSize: 20, fontWeight: '900', color: t.green, lineHeight: 22 },
    psDen:       { fontSize: 9, color: t.text3 },
    psTitle:     { fontSize: 13, fontWeight: '700', color: t.text },
    psSub:       { fontSize: 11, color: t.text2, marginTop: 3, lineHeight: 18, fontWeight: '500' },

    panList:  { gap: 8, paddingHorizontal: 16 },
    pan:      { backgroundColor: t.surface1, borderRadius: 14, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderLeftWidth: 3 },
    panName:  { fontSize: 13, fontWeight: '700', color: t.text },
    panSub:   { fontSize: 10, color: t.text2, marginTop: 2, fontWeight: '500' },
    panScore: { backgroundColor: t.surface2, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 5, alignItems: 'center' },
    panSN:    { fontSize: 13, fontWeight: '900' },
    panSL:    { fontSize: 8, color: t.text3, letterSpacing: 1 },
    pbadge:   { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
    pbadgeT:  { fontSize: 9, fontWeight: '700' },
  });
}
