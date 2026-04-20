import { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { colors, font, radius, spacing } from '../../src/theme';

export default function Insights() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const d = await api.insights();
      setData(d);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  if (loading || !data) return <View style={styles.loading}><ActivityIndicator size="large" color={colors.primary} /></View>;

  return (
    <SafeAreaView style={styles.c} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.h1}>This week</Text>
        <Text style={styles.sub}>Small wins. Compounding results.</Text>

        <View style={styles.scoreCard} testID="consistency-score">
          <Text style={styles.scoreLabel}>CONSISTENCY SCORE</Text>
          <View style={styles.scoreRow}>
            <Text style={styles.scoreValue}>{data.consistency_score}</Text>
            <Text style={styles.scoreMax}>/100</Text>
          </View>
          <View style={styles.scoreBar}>
            <View style={[styles.scoreFill, { width: `${data.consistency_score}%` }]} />
          </View>
        </View>

        <View style={styles.kpiRow}>
          <Kpi label="Calories saved" value={data.calories_saved.toLocaleString()} unit="kcal" icon="flame" color={colors.terracotta} testID="calories-saved" />
          <Kpi label="Streak" value={String(data.streak_days)} unit="days" icon="trophy" color={colors.warning} />
        </View>

        <View style={styles.kpiRow}>
          <Kpi label="Meals followed" value={`${data.meals_followed}/21`} icon="restaurant" color={colors.primary} />
          <Kpi label="Avg water" value={String(data.water_avg)} unit="glasses" icon="water" color={colors.primary} />
        </View>

        <Text style={styles.sectionLabel}>Daily breakdown</Text>
        <View style={styles.barChart}>
          {data.daily_breakdown.map((d: any, i: number) => (
            <View key={i} style={styles.barCol}>
              <View style={styles.barTrack}>
                <View style={[
                  styles.barFill,
                  { height: `${(d.meals_followed / 3) * 100}%`, backgroundColor: d.junk ? colors.terracotta : colors.primary },
                ]} />
              </View>
              <Text style={styles.barLabel}>{d.date.slice(5).replace('-', '/')}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Observations</Text>
        {data.observations.map((o: string, i: number) => (
          <View key={i} style={styles.obs}>
            <Ionicons name="leaf-outline" size={18} color={colors.primary} />
            <Text style={styles.obsText}>{o}</Text>
          </View>
        ))}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Kpi({ label, value, unit, icon, color, testID }: any) {
  return (
    <View style={styles.kpi} testID={testID}>
      <Ionicons name={icon} size={20} color={color} />
      <Text style={styles.kpiValue}>{value}</Text>
      {unit && <Text style={styles.kpiUnit}>{unit}</Text>}
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  loading: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xl },
  h1: { ...font.h1, color: colors.heading },
  sub: { ...font.body, color: colors.body, marginTop: 4, marginBottom: spacing.lg },

  scoreCard: {
    backgroundColor: colors.card, borderRadius: radius.card, padding: spacing.lg,
    borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md,
  },
  scoreLabel: { ...font.label, color: colors.muted, fontSize: 10 },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', marginTop: 4, marginBottom: spacing.md },
  scoreValue: { fontSize: 56, fontWeight: '700', color: colors.heading, letterSpacing: -2 },
  scoreMax: { fontSize: 20, color: colors.muted, marginLeft: 4 },
  scoreBar: { height: 8, backgroundColor: colors.bgSecondary, borderRadius: 4, overflow: 'hidden' },
  scoreFill: { height: '100%', backgroundColor: colors.primary },

  kpiRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  kpi: {
    flex: 1, backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: 4,
  },
  kpiValue: { fontSize: 24, fontWeight: '700', color: colors.heading, marginTop: 4 },
  kpiUnit: { ...font.sm, color: colors.muted, marginTop: -2 },
  kpiLabel: { ...font.sm, color: colors.muted, marginTop: 4 },

  sectionLabel: { ...font.label, color: colors.muted, marginTop: spacing.lg, marginBottom: spacing.md },

  barChart: {
    flexDirection: 'row', gap: spacing.sm, height: 140,
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border,
  },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  barTrack: {
    width: 24, height: 90, backgroundColor: colors.bgSecondary,
    borderRadius: 12, overflow: 'hidden', justifyContent: 'flex-end',
  },
  barFill: { width: '100%', borderRadius: 12 },
  barLabel: { fontSize: 10, color: colors.muted, marginTop: 6 },

  obs: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    backgroundColor: colors.card, borderRadius: radius.input,
    padding: spacing.md, marginBottom: spacing.sm, borderWidth: 1, borderColor: colors.border,
  },
  obsText: { flex: 1, color: colors.heading, fontSize: 14, lineHeight: 20 },
});
