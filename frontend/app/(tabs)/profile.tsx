import { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, clearToken } from '../../src/api';
import { colors, font, radius, spacing } from '../../src/theme';

const GOAL_OPTS = [
  { key: 'fat_loss', label: 'Fat Loss' },
  { key: 'muscle_gain', label: 'Muscle Gain' },
  { key: 'maintenance', label: 'Maintenance' },
];
const DIET_OPTS = [
  { key: 'veg', label: 'Veg' },
  { key: 'non_veg', label: 'Non-Veg' },
  { key: 'vegan', label: 'Vegan' },
  { key: 'jain', label: 'Jain' },
  { key: 'eggetarian', label: 'Eggetarian' },
];
const BUDGET_OPTS = [
  { key: 'low', label: 'Low' },
  { key: 'medium', label: 'Medium' },
  { key: 'high', label: 'High' },
];

export default function Profile() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);

  const load = async () => setUser(await api.me());
  useFocusEffect(useCallback(() => { load(); }, []));

  const update = async (patch: any) => {
    const u = await api.updatePrefs(patch);
    setUser(u);
  };

  const logout = async () => {
    await clearToken();
    router.replace('/auth');
  };

  if (!user) return <View style={styles.loading}><ActivityIndicator size="large" color={colors.primary} /></View>;

  return (
    <SafeAreaView style={styles.c} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user.name?.[0]?.toUpperCase() || '?'}</Text>
          </View>
          <Text style={styles.name}>{user.name}</Text>
          <Text style={styles.email}>{user.email}</Text>
        </View>

        <Text style={styles.sectionLabel}>Goal</Text>
        <Pills current={user.preferences.goal} opts={GOAL_OPTS} onChange={(v) => update({ goal: v })} prefix="goal" />

        <Text style={styles.sectionLabel}>Diet</Text>
        <Pills current={user.preferences.diet} opts={DIET_OPTS} onChange={(v) => update({ diet: v })} prefix="diet" />

        <Text style={styles.sectionLabel}>Budget</Text>
        <Pills current={user.preferences.budget} opts={BUDGET_OPTS} onChange={(v) => update({ budget: v })} prefix="budget" />

        <Text style={styles.sectionLabel}>Notifications</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Daily reminders</Text>
          <Switch
            testID="notif-toggle"
            value={!!user.preferences.notifications}
            onValueChange={(v) => update({ notifications: v })}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor="#fff"
          />
        </View>

        <TouchableOpacity testID="btn-logout" style={styles.logoutBtn} onPress={logout} activeOpacity={0.85}>
          <Ionicons name="log-out-outline" size={20} color={colors.terracotta} />
          <Text style={styles.logoutText}>Sign out</Text>
        </TouchableOpacity>

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Pills({ current, opts, onChange, prefix }: any) {
  return (
    <View style={styles.pills}>
      {opts.map((o: any) => {
        const active = current === o.key;
        return (
          <TouchableOpacity
            key={o.key}
            testID={`pref-${prefix}-${o.key}`}
            onPress={() => onChange(o.key)}
            style={[styles.pill, active && styles.pillActive]}
            activeOpacity={0.85}
          >
            <Text style={[styles.pillText, active && { color: '#fff' }]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  loading: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xl },

  profileHeader: { alignItems: 'center', marginTop: spacing.sm, marginBottom: spacing.xl },
  avatar: {
    width: 80, height: 80, borderRadius: 40, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 32, fontWeight: '700', color: '#fff' },
  name: { ...font.h2, color: colors.heading, marginTop: spacing.md },
  email: { ...font.body, color: colors.muted, marginTop: 2 },

  sectionLabel: { ...font.label, color: colors.muted, marginTop: spacing.lg, marginBottom: spacing.sm },

  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: {
    paddingHorizontal: 16, paddingVertical: 10,
    borderRadius: radius.pill, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.border,
  },
  pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillText: { fontSize: 14, fontWeight: '600', color: colors.heading },

  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.card, borderRadius: radius.input,
    paddingHorizontal: spacing.md, paddingVertical: 14, borderWidth: 1, borderColor: colors.border,
  },
  rowLabel: { fontSize: 15, color: colors.heading, fontWeight: '500' },

  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    marginTop: spacing.xl, paddingVertical: 16,
    borderRadius: radius.button, borderWidth: 1, borderColor: colors.terracotta,
  },
  logoutText: { color: colors.terracotta, fontSize: 15, fontWeight: '700' },
});
