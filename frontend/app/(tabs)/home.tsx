import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import { colors, font, radius, spacing } from '../../src/theme';

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [plan, setPlan] = useState<any>(null);
  const [tracker, setTracker] = useState<any>(null);
  const [nudge, setNudge] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const [u, p, t, n] = await Promise.all([
        api.me(), api.mealPlan(), api.trackerToday(), api.nudge(),
      ]);
      setUser(u); setPlan(p); setTracker(t); setNudge(n);
    } catch (e) {
      console.log('home load err', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const toggleMeal = async (meal: string) => {
    const key = `${meal}_done`;
    const next = !tracker[key];
    setTracker({ ...tracker, [key]: next });
    try {
      const updated = await api.setMeal(meal, next);
      setTracker(updated);
      const n = await api.nudge();
      setNudge(n);
    } catch (e) {}
  };

  if (loading) {
    return (
      <View style={styles.loading}><ActivityIndicator size="large" color={colors.primary} /></View>
    );
  }

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const mealsDone = [tracker?.breakfast_done, tracker?.lunch_done, tracker?.dinner_done].filter(Boolean).length;

  return (
    <SafeAreaView style={styles.c} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={styles.greet}>{greet},</Text>
          <Text style={styles.name}>{user?.name} 🌿</Text>
        </View>

        {nudge && (
          <View style={[styles.nudge, nudge.tone === 'warn' && styles.nudgeWarn, nudge.tone === 'cheer' && styles.nudgeCheer]} testID="smart-nudge">
            <Ionicons
              name={nudge.tone === 'warn' ? 'alert-circle' : nudge.tone === 'cheer' ? 'sparkles' : 'leaf'}
              size={18}
              color={nudge.tone === 'warn' ? colors.terracotta : colors.primary}
            />
            <Text style={styles.nudgeText}>{nudge.message}</Text>
          </View>
        )}

        <View style={styles.statsRow}>
          <StatCard label="Meals" value={`${mealsDone}/3`} icon="restaurant-outline" />
          <StatCard label="Water" value={`${tracker?.water_glasses ?? 0}`} icon="water-outline" />
          <StatCard label="Junk" value={tracker?.had_junk ? 'Yes' : 'No'} icon="fast-food-outline" warn={tracker?.had_junk} />
        </View>

        <Text style={styles.sectionLabel}>Today's plan</Text>

        <MealRow
          title="Breakfast"
          meal={plan?.breakfast}
          done={tracker?.breakfast_done}
          onToggle={() => toggleMeal('breakfast')}
          testID="meal-breakfast"
        />
        <MealRow
          title="Lunch"
          meal={plan?.lunch}
          done={tracker?.lunch_done}
          onToggle={() => toggleMeal('lunch')}
          testID="meal-lunch"
        />
        <MealRow
          title="Dinner"
          meal={plan?.dinner}
          done={tracker?.dinner_done}
          onToggle={() => toggleMeal('dinner')}
          testID="meal-dinner"
        />

        <View style={{ height: 110 }} />
      </ScrollView>

      <TouchableOpacity
        testID="button-eat-now"
        style={styles.fab}
        onPress={() => router.push('/decision')}
        activeOpacity={0.9}
      >
        <Ionicons name="flash" size={22} color="#fff" />
        <Text style={styles.fabText}>What should I eat now?</Text>
      </TouchableOpacity>
    </SafeAreaView>
  );
}

function StatCard({ label, value, icon, warn }: any) {
  return (
    <View style={[styles.stat, warn && { backgroundColor: '#FBEAE3' }]}>
      <Ionicons name={icon} size={18} color={warn ? colors.terracotta : colors.primary} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function MealRow({ title, meal, done, onToggle, testID }: any) {
  return (
    <View style={styles.mealRow} testID={testID}>
      <View style={{ flex: 1 }}>
        <Text style={styles.mealTitle}>{title}</Text>
        <Text style={styles.mealName} numberOfLines={1}>{meal?.name || '—'}</Text>
        {meal && (
          <View style={styles.benefitPill}>
            <Text style={styles.benefitText}>{meal.benefit} · {meal.est_calories} kcal</Text>
          </View>
        )}
      </View>
      <TouchableOpacity
        onPress={onToggle}
        style={[styles.check, done && styles.checkDone]}
        testID={`${testID}-toggle`}
        activeOpacity={0.8}
      >
        <Ionicons name={done ? 'checkmark' : 'ellipse-outline'} size={22} color={done ? '#fff' : colors.muted} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  loading: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xl },
  header: { marginBottom: spacing.lg },
  greet: { ...font.body, color: colors.muted },
  name: { ...font.h1, color: colors.heading, marginTop: 4 },

  nudge: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.primaryLight,
    padding: spacing.md, borderRadius: radius.input,
    marginBottom: spacing.lg,
  },
  nudgeWarn: { backgroundColor: '#FBEAE3' },
  nudgeCheer: { backgroundColor: colors.primaryLight },
  nudgeText: { flex: 1, color: colors.heading, fontSize: 14, lineHeight: 20 },

  statsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  stat: {
    flex: 1, backgroundColor: colors.card, borderRadius: radius.input,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border, alignItems: 'flex-start', gap: 4,
  },
  statValue: { fontSize: 22, fontWeight: '700', color: colors.heading, marginTop: 2 },
  statLabel: { ...font.sm, color: colors.muted },

  sectionLabel: { ...font.label, color: colors.muted, marginBottom: spacing.md },

  mealRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.sm,
  },
  mealTitle: { ...font.label, color: colors.muted, fontSize: 10 },
  mealName: { fontSize: 16, fontWeight: '600', color: colors.heading, marginTop: 4 },
  benefitPill: {
    alignSelf: 'flex-start', marginTop: 6,
    backgroundColor: colors.primaryLight, paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill,
  },
  benefitText: { fontSize: 11, color: colors.primaryHover, fontWeight: '600' },
  check: {
    width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  checkDone: { backgroundColor: colors.primary, borderColor: colors.primary },

  fab: {
    position: 'absolute', bottom: 24, left: spacing.lg, right: spacing.lg,
    height: 60, backgroundColor: colors.terracotta, borderRadius: radius.pill,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    shadowColor: colors.terracotta, shadowOpacity: 0.3, shadowRadius: 16, shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  fabText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
