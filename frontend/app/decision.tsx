import { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Image, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../src/api';
import { colors, font, radius, spacing } from '../src/theme';

const IMGS: Record<string, string[]> = {
  breakfast: [
    'https://images.pexels.com/photos/13428093/pexels-photo-13428093.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
    'https://images.pexels.com/photos/8108199/pexels-photo-8108199.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
    'https://images.pexels.com/photos/15795823/pexels-photo-15795823.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
  ],
  lunch: [
    'https://images.pexels.com/photos/19870646/pexels-photo-19870646.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
    'https://images.pexels.com/photos/15795823/pexels-photo-15795823.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
    'https://images.unsplash.com/photo-1762631383588-7c9df7e91e64?crop=entropy&cs=srgb&fm=jpg&h=650&w=940',
  ],
  dinner: [
    'https://images.unsplash.com/photo-1762631383588-7c9df7e91e64?crop=entropy&cs=srgb&fm=jpg&h=650&w=940',
    'https://images.pexels.com/photos/19870646/pexels-photo-19870646.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
    'https://images.pexels.com/photos/15795823/pexels-photo-15795823.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940',
  ],
};

export default function Decision() {
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const d = await api.suggest();
      setData(d);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const showAnother = async () => {
    setRefreshing(true);
    try {
      const d = await api.suggest(data?.meal_type);
      setData(d);
    } finally {
      setRefreshing(false);
    }
  };

  const pickMeal = async (meal_type: string) => {
    // Mark that meal done in tracker
    try {
      await api.setMeal(meal_type === 'snack' ? 'lunch' : meal_type, true);
    } catch {}
    router.back();
  };

  useEffect(() => { load(); }, []);

  if (loading) return <View style={styles.loading}><ActivityIndicator size="large" color={colors.primary} /></View>;

  const images = IMGS[data?.meal_type] || IMGS.lunch;

  return (
    <SafeAreaView style={styles.c} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity testID="decision-close" onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="close" size={24} color={colors.heading} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Eat Now</Text>
        <TouchableOpacity testID="decision-refresh" onPress={showAnother} style={styles.iconBtn} disabled={refreshing}>
          {refreshing ? <ActivityIndicator size="small" color={colors.primary} /> : <Ionicons name="refresh" size={22} color={colors.heading} />}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.kicker}>For your {data.meal_type}</Text>
        <Text style={styles.title}>Pick one. Eat with intention.</Text>

        {data.options.map((m: any, i: number) => (
          <View key={i} style={styles.card} testID={`meal-option-${i}`}>
            <Image source={{ uri: images[i % images.length] }} style={styles.cardImg} />
            <View style={styles.cardBody}>
              <View style={styles.benefitPill}>
                <Text style={styles.benefitText}>{m.benefit}</Text>
              </View>
              <Text style={styles.mealName}>{m.name}</Text>
              <Text style={styles.mealDesc} numberOfLines={2}>{m.short_desc}</Text>
              <View style={styles.metaRow}>
                <View style={styles.meta}>
                  <Ionicons name="flame-outline" size={14} color={colors.muted} />
                  <Text style={styles.metaText}>{m.est_calories} kcal</Text>
                </View>
                <View style={styles.meta}>
                  <Ionicons name="time-outline" size={14} color={colors.muted} />
                  <Text style={styles.metaText}>{m.prep_time_min} min</Text>
                </View>
              </View>
              <TouchableOpacity
                testID={`meal-pick-${i}`}
                style={styles.pickBtn}
                onPress={() => pickMeal(data.meal_type)}
                activeOpacity={0.9}
              >
                <Text style={styles.pickBtnText}>I'll eat this</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}

        <View style={styles.mindful} testID="mindful-prompt">
          <Ionicons name="leaf" size={16} color={colors.primary} />
          <Text style={styles.mindfulText}>{data.mindful_prompt}</Text>
        </View>

        <TouchableOpacity
          testID="show-another"
          style={styles.secondaryBtn}
          onPress={showAnother}
          disabled={refreshing}
          activeOpacity={0.85}
        >
          <Ionicons name="shuffle" size={18} color={colors.heading} />
          <Text style={styles.secondaryBtnText}>Show me other options</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  loading: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
  },
  iconBtn: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.bgSecondary,
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { ...font.h3, color: colors.heading },

  scroll: { padding: spacing.lg },
  kicker: { ...font.label, color: colors.muted, marginBottom: 4 },
  title: { ...font.h2, color: colors.heading, marginBottom: spacing.lg },

  card: {
    backgroundColor: colors.card, borderRadius: radius.card,
    borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md, overflow: 'hidden',
  },
  cardImg: { width: '100%', height: 160, backgroundColor: colors.bgSecondary },
  cardBody: { padding: spacing.md },
  benefitPill: {
    alignSelf: 'flex-start', backgroundColor: colors.primary,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill,
  },
  benefitText: { color: '#fff', fontSize: 11, fontWeight: '700', letterSpacing: 0.5 },
  mealName: { fontSize: 20, fontWeight: '700', color: colors.heading, marginTop: spacing.sm },
  mealDesc: { ...font.body, color: colors.body, marginTop: 4, lineHeight: 20 },
  metaRow: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.sm },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { ...font.sm, color: colors.muted },
  pickBtn: {
    marginTop: spacing.md, height: 48, backgroundColor: colors.terracotta,
    borderRadius: radius.button, alignItems: 'center', justifyContent: 'center',
  },
  pickBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },

  mindful: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm,
    backgroundColor: colors.primaryLight, padding: spacing.md, borderRadius: radius.input, marginVertical: spacing.md,
  },
  mindfulText: { flex: 1, color: colors.heading, fontSize: 13, fontStyle: 'italic' },

  secondaryBtn: {
    height: 52, backgroundColor: colors.bgSecondary, borderRadius: radius.button,
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: spacing.sm,
    marginTop: spacing.sm,
  },
  secondaryBtnText: { color: colors.heading, fontSize: 15, fontWeight: '600' },
});
