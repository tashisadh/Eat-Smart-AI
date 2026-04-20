import { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { api } from '../../src/api';
import { colors, font, radius, spacing } from '../../src/theme';

export default function Tracker() {
  const [tracker, setTracker] = useState<any>(null);
  const [insights, setInsights] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    try {
      const [t, i] = await Promise.all([api.trackerToday(), api.insights()]);
      setTracker(t);
      setInsights(i);
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const toggleMeal = async (meal: string) => {
    const key = `${meal}_done`;
    const next = !tracker[key];
    setTracker({ ...tracker, [key]: next });
    Haptics.selectionAsync();
    const u = await api.setMeal(meal, next);
    setTracker(u);
  };

  const changeWater = async (delta: number) => {
    const newVal = Math.max(0, (tracker?.water_glasses || 0) + delta);
    setTracker({ ...tracker, water_glasses: newVal });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const u = await api.setWater(newVal);
    setTracker(u);
  };

  const toggleJunk = async () => {
    const next = !tracker.had_junk;
    setTracker({ ...tracker, had_junk: next });
    Haptics.selectionAsync();
    const u = await api.setJunk(next);
    setTracker(u);
  };

  if (loading) return <View style={styles.loading}><ActivityIndicator size="large" color={colors.primary} /></View>;

  const feedback = tracker.had_junk
    ? 'Had some junk? Balance tomorrow with a lighter plate.'
    : (tracker.breakfast_done && tracker.lunch_done && tracker.dinner_done)
    ? 'All three meals on point — you\'re building a streak.'
    : 'Log as you go. Tiny taps, big habits.';

  return (
    <SafeAreaView style={styles.c} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.h1}>Today</Text>
        <Text style={styles.sub}>Quick tap. Honest log. No guilt.</Text>

        <View style={styles.streakCard} testID="streak-card">
          <View style={{ flex: 1 }}>
            <Text style={styles.streakLabel}>STREAK</Text>
            <Text style={styles.streakValue}>{insights?.streak_days || 0} days</Text>
          </View>
          <Ionicons name="flame" size={40} color={colors.terracotta} />
        </View>

        <Text style={styles.sectionLabel}>Meals</Text>
        <View style={styles.mealsGrid}>
          <MealToggle label="Breakfast" active={tracker.breakfast_done} onPress={() => toggleMeal('breakfast')} testID="toggle-breakfast" />
          <MealToggle label="Lunch" active={tracker.lunch_done} onPress={() => toggleMeal('lunch')} testID="toggle-lunch" />
          <MealToggle label="Dinner" active={tracker.dinner_done} onPress={() => toggleMeal('dinner')} testID="toggle-dinner" />
        </View>

        <Text style={styles.sectionLabel}>Water</Text>
        <View style={styles.waterCard}>
          <TouchableOpacity onPress={() => changeWater(-1)} style={styles.waterBtn} testID="water-minus">
            <Ionicons name="remove" size={24} color={colors.heading} />
          </TouchableOpacity>
          <View style={styles.waterCount}>
            <Ionicons name="water" size={32} color={colors.primary} />
            <Text style={styles.waterValue} testID="water-count">{tracker.water_glasses}</Text>
            <Text style={styles.waterUnit}>glasses</Text>
          </View>
          <TouchableOpacity onPress={() => changeWater(1)} style={styles.waterBtnPrimary} testID="water-plus">
            <Ionicons name="add" size={24} color="#fff" />
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionLabel}>Junk food today?</Text>
        <TouchableOpacity
          testID="toggle-junk-food"
          style={[styles.junkCard, tracker.had_junk && styles.junkCardOn]}
          onPress={toggleJunk}
          activeOpacity={0.85}
        >
          <Ionicons name={tracker.had_junk ? 'fast-food' : 'leaf'} size={28} color={tracker.had_junk ? colors.terracotta : colors.primary} />
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <Text style={styles.junkLabel}>{tracker.had_junk ? 'Yes, I did' : 'No, stayed clean'}</Text>
            <Text style={styles.junkDesc}>Tap to toggle</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.feedback}>
          <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
          <Text style={styles.feedbackText}>{feedback}</Text>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function MealToggle({ label, active, onPress, testID }: any) {
  return (
    <TouchableOpacity
      testID={testID}
      style={[styles.mealPill, active && styles.mealPillOn]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <Ionicons name={active ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={active ? '#fff' : colors.muted} />
      <Text style={[styles.mealPillText, active && { color: '#fff' }]}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  loading: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xl },
  h1: { ...font.h1, color: colors.heading },
  sub: { ...font.body, color: colors.body, marginTop: 4, marginBottom: spacing.lg },

  streakCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.border, marginBottom: spacing.lg,
  },
  streakLabel: { ...font.label, color: colors.muted, fontSize: 10 },
  streakValue: { fontSize: 28, fontWeight: '700', color: colors.heading, marginTop: 4 },

  sectionLabel: { ...font.label, color: colors.muted, marginBottom: spacing.sm, marginTop: spacing.md },

  mealsGrid: { gap: spacing.sm },
  mealPill: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.card, borderRadius: radius.input,
    paddingHorizontal: spacing.lg, paddingVertical: 18,
    borderWidth: 1, borderColor: colors.border,
  },
  mealPillOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  mealPillText: { fontSize: 16, fontWeight: '600', color: colors.heading },

  waterCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border,
  },
  waterBtn: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: colors.bgSecondary,
    alignItems: 'center', justifyContent: 'center',
  },
  waterBtnPrimary: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  waterCount: { flex: 1, alignItems: 'center' },
  waterValue: { fontSize: 36, fontWeight: '700', color: colors.heading },
  waterUnit: { ...font.sm, color: colors.muted },

  junkCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.border,
  },
  junkCardOn: { backgroundColor: '#FBEAE3', borderColor: colors.terracotta },
  junkLabel: { fontSize: 16, fontWeight: '700', color: colors.heading },
  junkDesc: { ...font.sm, color: colors.muted, marginTop: 2 },

  feedback: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm,
    backgroundColor: colors.primaryLight,
    padding: spacing.md, borderRadius: radius.input, marginTop: spacing.lg,
  },
  feedbackText: { flex: 1, color: colors.heading, fontSize: 14, lineHeight: 20 },
});
