import { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import CircularProgress from '../../src/CircularProgress';
import { colors, font, radius, spacing } from '../../src/theme';

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [insights, setInsights] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const load = async () => {
    try {
      const [u, i] = await Promise.all([api.me(), api.insights()]);
      setUser(u); setInsights(i);
    } finally { setLoading(false); setRefreshing(false); }
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  if (loading || !user || !insights) {
    return <View style={styles.loading}><ActivityIndicator size="large" color={colors.primary} /></View>;
  }

  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const pct = insights.today_progress_pct;
  const topObservation = insights.observations?.[0];

  return (
    <SafeAreaView style={styles.c} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* Greeting */}
        <View style={styles.header}>
          <Text style={styles.greet}>{greet},</Text>
          <Text style={styles.name} testID="home-name">{user.name.split(' ')[0]} <Text style={{ fontSize: 28 }}>🌿</Text></Text>
        </View>

        {/* Hero CTA */}
        <TouchableOpacity
          testID="hero-cta"
          activeOpacity={0.9}
          onPress={() => router.push('/(tabs)/compare')}
          style={styles.heroWrap}
        >
          <LinearGradient
            colors={['#7CCEA0', '#8EE4AF', '#C9F66B']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hero}
          >
            <View style={styles.heroBadge}>
              <Ionicons name="sparkles" size={12} color={colors.bg} />
              <Text style={styles.heroBadgeText}>AI · POWERED</Text>
            </View>
            <Text style={styles.heroTitle}>What should I eat?</Text>
            <Text style={styles.heroSub}>Compare two options. Get a smart call in seconds.</Text>
            <View style={styles.heroFooter}>
              <Text style={styles.heroCta}>Start a comparison</Text>
              <View style={styles.heroArrow}>
                <Ionicons name="arrow-forward" size={20} color={colors.bg} />
              </View>
            </View>
          </LinearGradient>
        </TouchableOpacity>

        {/* Stats row */}
        <View style={styles.statsRow}>
          {/* Calories consumed */}
          <View style={styles.statCard} testID="stat-consumed">
            <Text style={styles.kLabel}>CONSUMED TODAY</Text>
            <View style={styles.statBody}>
              <CircularProgress
                size={64}
                strokeWidth={6}
                progress={pct / 100}
                gradientColors={[colors.primary, '#C9F66B']}
                trackColor={colors.border}
              >
                <View style={styles.ringC}>
                  <Text style={styles.ringP}>{pct}%</Text>
                </View>
              </CircularProgress>
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={styles.bigValue}>{insights.today_calories}</Text>
                <Text style={styles.smallMuted}>of {insights.target_calories} kcal</Text>
              </View>
            </View>
          </View>

          {/* Calories saved */}
          <View style={styles.statCard} testID="stat-saved">
            <Text style={styles.kLabel}>SAVED THIS WEEK</Text>
            <View style={styles.statBody}>
              <View style={styles.starWrap}>
                <Ionicons name="flame" size={32} color={colors.warning} />
              </View>
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={styles.bigValue}>{insights.calories_saved}</Text>
                <Text style={styles.smallMuted}>kcal with AI picks</Text>
              </View>
            </View>
          </View>
        </View>

        {/* AI insight */}
        {topObservation && (
          <View style={styles.aiInsight} testID="ai-insight">
            <View style={styles.aiIconWrap}>
              <Ionicons name="bulb" size={16} color={colors.bg} />
            </View>
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.aiLabel}>AI INSIGHT</Text>
              <Text style={styles.aiText}>{topObservation}</Text>
            </View>
          </View>
        )}

        {/* Shortcut actions */}
        <Text style={styles.sectionLabel}>Quick actions</Text>
        <View style={styles.shortcutsRow}>
          <Shortcut
            testID="sc-journal"
            icon="add-circle"
            title="Log meal"
            subtitle="Track what you ate"
            onPress={() => router.push('/(tabs)/journal')}
          />
          <Shortcut
            testID="sc-scan"
            icon="barcode"
            title="Scan barcode"
            subtitle="Any packaged item"
            onPress={() => router.push('/scanner')}
          />
        </View>
        <View style={styles.shortcutsRow}>
          <Shortcut
            testID="sc-insights"
            icon="stats-chart"
            title="See insights"
            subtitle="Your weekly patterns"
            onPress={() => router.push('/(tabs)/insights')}
          />
          <Shortcut
            testID="sc-profile"
            icon="person-circle"
            title="Profile"
            subtitle={`BMI ${user.bmi ?? '—'}`}
            onPress={() => router.push('/(tabs)/profile')}
          />
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Shortcut({ icon, title, subtitle, onPress, testID }: any) {
  return (
    <TouchableOpacity testID={testID} style={styles.shortcut} onPress={onPress} activeOpacity={0.85}>
      <Ionicons name={icon} size={22} color={colors.primary} />
      <Text style={styles.shortcutTitle}>{title}</Text>
      <Text style={styles.shortcutSub}>{subtitle}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  loading: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xl },

  header: { marginBottom: spacing.lg },
  greet: { ...font.body, color: colors.muted },
  name: { ...font.h1, color: colors.heading, marginTop: 4, letterSpacing: -0.5 },

  heroWrap: {
    borderRadius: 28, overflow: 'hidden',
    shadowColor: colors.primary, shadowOpacity: 0.4, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 10,
  },
  hero: { padding: spacing.lg, minHeight: 180, justifyContent: 'space-between' },
  heroBadge: {
    alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(11,31,23,0.2)', paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: radius.pill,
  },
  heroBadgeText: { color: colors.bg, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  heroTitle: { fontSize: 36, fontWeight: '800', color: colors.bg, letterSpacing: -1, marginTop: spacing.md },
  heroSub: { fontSize: 15, color: 'rgba(11,31,23,0.75)', marginTop: 6, fontWeight: '500' },
  heroFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.lg },
  heroCta: { color: colors.bg, fontSize: 15, fontWeight: '800' },
  heroArrow: {
    width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(11,31,23,0.18)',
    alignItems: 'center', justifyContent: 'center',
  },

  statsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  statCard: {
    flex: 1, backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border, minHeight: 110,
  },
  statBody: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  ringC: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  ringP: { fontSize: 13, fontWeight: '800', color: colors.heading },
  starWrap: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center',
  },
  kLabel: { ...font.label, color: colors.primary, fontSize: 9 },
  bigValue: { fontSize: 24, fontWeight: '800', color: colors.heading, letterSpacing: -0.5 },
  smallMuted: { ...font.sm, color: colors.muted },

  aiInsight: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(142,228,175,0.08)', borderRadius: radius.card,
    padding: spacing.md, borderWidth: 1, borderColor: 'rgba(142,228,175,0.25)',
    marginTop: spacing.md,
  },
  aiIconWrap: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
  },
  aiLabel: { ...font.label, color: colors.accent, fontSize: 9, marginBottom: 2 },
  aiText: { color: colors.heading, fontSize: 14, lineHeight: 20 },

  sectionLabel: { ...font.label, color: colors.muted, marginTop: spacing.xl, marginBottom: spacing.sm },
  shortcutsRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  shortcut: {
    flex: 1, backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: 4,
  },
  shortcutTitle: { fontSize: 15, fontWeight: '700', color: colors.heading, marginTop: 4 },
  shortcutSub: { ...font.sm, color: colors.muted },
});
