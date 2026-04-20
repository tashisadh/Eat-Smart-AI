import { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import CircularProgress from '../../src/CircularProgress';
import { colors, font, radius, spacing } from '../../src/theme';

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function Insights() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try { setData(await api.insights()); } finally { setLoading(false); setRefreshing(false); }
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  if (loading || !data) return <View style={styles.loading}><ActivityIndicator size="large" color={colors.primary} /></View>;

  const maxCal = Math.max(...data.daily.map((d: any) => d.calories), data.target_calories);

  // Star count for calories saved: 1 star per 300 kcal saved, max 5
  const starCount = Math.min(5, Math.floor((data.calories_saved || 0) / 300));

  return (
    <SafeAreaView style={styles.c} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
      >
        <Text style={styles.h1}>Insights</Text>
        <Text style={styles.sub}>7 days · trends · wins</Text>

        {/* Today progress — circular ring */}
        <View style={styles.heroCard} testID="today-hero">
          <CircularProgress
            size={130}
            strokeWidth={12}
            progress={data.today_progress_pct / 100}
            gradientColors={[colors.primary, '#C9F66B']}
            trackColor={colors.border}
          >
            <View style={styles.heroRingCenter}>
              <Text style={styles.heroRingPct}>{data.today_progress_pct}%</Text>
              <Text style={styles.heroRingSub}>of goal</Text>
            </View>
          </CircularProgress>
          <View style={styles.heroInfo}>
            <Text style={styles.kLabel}>TODAY · CALORIES</Text>
            <Text style={styles.heroValue}>{data.today_calories}</Text>
            <Text style={styles.heroTarget}>of {data.target_calories} target</Text>
          </View>
        </View>

        {/* Calories saved — star badge */}
        <View style={styles.savedCard} testID="calories-saved-card">
          <View style={styles.starBadge}>
            <Ionicons name="star" size={28} color={colors.warning} />
          </View>
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <Text style={styles.kLabel}>CALORIES SAVED</Text>
            <Text style={styles.savedValue}>{data.calories_saved}</Text>
            <Text style={styles.savedDesc}>this week with Eat Smart</Text>
            <View style={styles.starsRow}>
              {[0, 1, 2, 3, 4].map((i) => (
                <Ionicons
                  key={i}
                  name={i < starCount ? 'star' : 'star-outline'}
                  size={16}
                  color={i < starCount ? colors.warning : colors.muted}
                />
              ))}
            </View>
          </View>
        </View>

        {/* KPI row */}
        <View style={styles.kpiRow}>
          <Kpi label="Consistency" value={`${data.consistency_score}%`} icon="trending-up" />
          <Kpi label="Week total" value={`${(data.total_week_calories / 1000).toFixed(1)}k`} unit="kcal" icon="flame-outline" />
        </View>

        {/* Daily bar chart */}
        <Text style={styles.section}>Daily calories</Text>
        <View style={styles.chart} testID="daily-chart">
          {data.daily.map((d: any, i: number) => {
            const h = (d.calories / Math.max(1, maxCal)) * 100;
            const date = new Date(d.date);
            const day = DOW[date.getDay()];
            const over = d.calories > data.target_calories * 1.1;
            return (
              <View key={i} style={styles.barCol}>
                <View style={styles.barTrack}>
                  <View style={[
                    styles.barFill,
                    { height: `${Math.max(4, h)}%`, backgroundColor: over ? colors.error : colors.primary },
                  ]} />
                </View>
                <Text style={styles.barDay}>{day}</Text>
              </View>
            );
          })}
        </View>
        <View style={styles.targetLine}>
          <View style={[styles.dot, { backgroundColor: colors.primary }]} />
          <Text style={styles.targetLineText}>Target · {data.target_calories} kcal</Text>
        </View>

        {/* Observations */}
        <Text style={styles.section}>Observations</Text>
        {data.observations.map((o: string, i: number) => (
          <View key={i} style={styles.obs} testID={`obs-${i}`}>
            <Ionicons name="leaf-outline" size={18} color={colors.primary} />
            <Text style={styles.obsText}>{o}</Text>
          </View>
        ))}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Kpi({ label, value, unit, icon }: any) {
  return (
    <View style={styles.kpi}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
        <Text style={styles.kpiVal}>{value}</Text>
        {unit && <Text style={styles.kpiUnit}>{unit}</Text>}
      </View>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  loading: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xl },
  h1: { ...font.h1, color: colors.heading },
  sub: { ...font.body, color: colors.body, marginTop: 2, marginBottom: spacing.lg },

  kLabel: { ...font.label, color: colors.primary, fontSize: 10 },

  heroCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.border,
  },
  heroInfo: { flex: 1 },
  heroRingCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center', justifyContent: 'center',
  },
  heroRingPct: { fontSize: 26, fontWeight: '800', color: colors.heading, letterSpacing: -0.5 },
  heroRingSub: { fontSize: 10, color: colors.muted, marginTop: -2 },
  heroValue: { fontSize: 34, fontWeight: '800', color: colors.heading, letterSpacing: -1, marginTop: 4 },
  heroTarget: { ...font.sm, color: colors.muted, marginTop: 2 },

  savedCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.border,
    marginTop: spacing.md,
  },
  starBadge: {
    width: 60, height: 60, borderRadius: 30,
    backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  savedValue: { fontSize: 32, fontWeight: '800', color: colors.heading, letterSpacing: -1, marginTop: 2 },
  savedDesc: { ...font.sm, color: colors.muted, marginBottom: 6 },
  starsRow: { flexDirection: 'row', gap: 3 },

  kpiRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  kpi: {
    flex: 1, backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: 4,
  },
  kpiVal: { fontSize: 22, fontWeight: '800', color: colors.heading, marginTop: 4 },
  kpiUnit: { ...font.sm, color: colors.muted },
  kpiLabel: { ...font.sm, color: colors.muted },

  section: { ...font.label, color: colors.muted, marginTop: spacing.lg, marginBottom: spacing.sm },

  chart: {
    flexDirection: 'row', gap: spacing.sm, height: 140,
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border,
  },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  barTrack: {
    width: '100%', height: 90, backgroundColor: colors.bg,
    borderRadius: 8, overflow: 'hidden', justifyContent: 'flex-end',
  },
  barFill: { width: '100%', borderRadius: 8 },
  barDay: { fontSize: 11, color: colors.muted, marginTop: 6, fontWeight: '600' },

  targetLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  targetLineText: { ...font.sm, color: colors.muted },

  obs: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    backgroundColor: colors.card, borderRadius: radius.input,
    padding: spacing.md, marginBottom: spacing.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  obsText: { flex: 1, color: colors.heading, fontSize: 14, lineHeight: 20 },
});
