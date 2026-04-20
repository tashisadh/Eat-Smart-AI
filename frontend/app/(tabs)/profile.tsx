import { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch,
  ActivityIndicator, Alert, Modal, TextInput, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, clearToken } from '../../src/api';
import { colors, font, radius, spacing } from '../../src/theme';

const DIET_OPTS = [
  { key: 'veg', label: 'Veg' },
  { key: 'non_veg', label: 'Non-Veg' },
  { key: 'eggetarian', label: 'Egg' },
  { key: 'vegan', label: 'Vegan' },
];
const GOAL_OPTS = [
  { key: 'weight_loss', label: 'Weight Loss' },
  { key: 'maintenance', label: 'Maintain' },
  { key: 'weight_gain', label: 'Weight Gain' },
];

export default function Profile() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const u = await api.me();
    setUser(u);
    setHeight(u.preferences.height_cm ? String(u.preferences.height_cm) : '');
    setWeight(u.preferences.weight_kg ? String(u.preferences.weight_kg) : '');
  };
  useFocusEffect(useCallback(() => { load(); }, []));

  const update = async (patch: any) => {
    try {
      const u = await api.updatePrefs(patch);
      setUser(u);
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const saveBody = async () => {
    const h = parseFloat(height); const w = parseFloat(weight);
    if (!h || !w) return Alert.alert('Invalid', 'Enter valid numbers');
    setSaving(true);
    try {
      const u = await api.updatePrefs({ height_cm: h, weight_kg: w });
      setUser(u);
      setEditOpen(false);
    } catch (e: any) { Alert.alert('Error', e.message); }
    finally { setSaving(false); }
  };

  const logout = async () => {
    await clearToken();
    router.replace('/auth');
  };

  if (!user) return <View style={styles.loading}><ActivityIndicator size="large" color={colors.primary} /></View>;

  const bmiColor = user.bmi == null ? colors.muted
    : user.bmi < 18.5 ? colors.warning
    : user.bmi < 25 ? colors.primary
    : user.bmi < 30 ? colors.warning
    : colors.error;

  return (
    <SafeAreaView style={styles.c} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.headerRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{user.name?.[0]?.toUpperCase() || '?'}</Text>
          </View>
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <Text style={styles.name} testID="profile-name">{user.name}</Text>
            <Text style={styles.email}>{user.email}</Text>
          </View>
        </View>

        <View style={styles.bmiCard} testID="profile-bmi">
          <View style={{ flex: 1 }}>
            <Text style={styles.kLabel}>YOUR BMI</Text>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 4 }}>
              <Text style={[styles.bmiVal, { color: bmiColor }]}>{user.bmi ?? '—'}</Text>
              {user.bmi && <Text style={styles.bmiCat}> · {user.bmi_category}</Text>}
            </View>
            <Text style={styles.targetLine}>
              Daily target · {user.daily_calorie_target ?? '—'} kcal
            </Text>
          </View>
          <TouchableOpacity testID="edit-body-btn" onPress={() => setEditOpen(true)} style={styles.editIcon}>
            <Ionicons name="create-outline" size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>

        <View style={styles.kpiRow}>
          <Kpi label="Height" value={user.preferences.height_cm ? `${user.preferences.height_cm} cm` : '—'} icon="resize-outline" />
          <Kpi label="Weight" value={user.preferences.weight_kg ? `${user.preferences.weight_kg} kg` : '—'} icon="barbell-outline" />
        </View>

        <Text style={styles.section}>Goal</Text>
        <Pills current={user.preferences.goal} opts={GOAL_OPTS} onChange={(v) => update({ goal: v })} prefix="goal" />

        <Text style={styles.section}>Diet</Text>
        <Pills current={user.preferences.diet} opts={DIET_OPTS} onChange={(v) => update({ diet: v })} prefix="diet" />

        <Text style={styles.section}>Notifications</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Daily reminders</Text>
          <Switch
            testID="notif-toggle"
            value={!!user.preferences.notifications}
            onValueChange={(v) => update({ notifications: v })}
            trackColor={{ true: colors.primary, false: colors.border }}
            thumbColor={colors.bg}
          />
        </View>

        <TouchableOpacity testID="btn-logout" style={styles.logoutBtn} onPress={logout} activeOpacity={0.85}>
          <Ionicons name="log-out-outline" size={20} color={colors.error} />
          <Text style={styles.logoutText}>Sign out</Text>
        </TouchableOpacity>

        <View style={{ height: 20 }} />
      </ScrollView>

      <Modal visible={editOpen} transparent animationType="slide" onRequestClose={() => setEditOpen(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1, justifyContent: 'flex-end' }}
        >
          <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setEditOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.grabber} />
            <Text style={styles.sheetTitle}>Update body stats</Text>
            <Text style={styles.fieldLabel}>Height (cm)</Text>
            <TextInput
              testID="edit-height" style={styles.input} keyboardType="numeric"
              value={height} onChangeText={setHeight}
              placeholder="170" placeholderTextColor={colors.muted}
            />
            <Text style={styles.fieldLabel}>Weight (kg)</Text>
            <TextInput
              testID="edit-weight" style={styles.input} keyboardType="numeric"
              value={weight} onChangeText={setWeight}
              placeholder="65" placeholderTextColor={colors.muted}
            />
            <TouchableOpacity testID="save-body-btn" style={styles.saveBtn} onPress={saveBody} disabled={saving}>
              {saving ? <ActivityIndicator color={colors.bg} /> : <Text style={styles.saveBtnText}>Save</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function Kpi({ label, value, icon }: any) {
  return (
    <View style={styles.kpi}>
      <Ionicons name={icon} size={18} color={colors.primary} />
      <Text style={styles.kpiVal}>{value}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

function Pills({ current, opts, onChange, prefix }: any) {
  return (
    <View style={styles.pills}>
      {opts.map((o: any) => {
        const active = current === o.key;
        return (
          <TouchableOpacity
            key={o.key} testID={`pref-${prefix}-${o.key}`}
            onPress={() => onChange(o.key)}
            style={[styles.pill, active && styles.pillActive]}
            activeOpacity={0.85}
          >
            <Text style={[styles.pillText, active && { color: colors.bg }]}>{o.label}</Text>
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

  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  avatar: {
    width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarText: { fontSize: 24, fontWeight: '800', color: colors.bg },
  name: { ...font.h2, color: colors.heading },
  email: { ...font.sm, color: colors.muted, marginTop: 2 },

  bmiCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.border,
    marginBottom: spacing.md,
  },
  kLabel: { ...font.label, color: colors.primary, fontSize: 10 },
  bmiVal: { fontSize: 40, fontWeight: '800', letterSpacing: -1 },
  bmiCat: { fontSize: 16, color: colors.body, fontWeight: '600' },
  targetLine: { ...font.sm, color: colors.muted, marginTop: 6 },
  editIcon: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: colors.primaryLight, alignItems: 'center', justifyContent: 'center',
  },

  kpiRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  kpi: {
    flex: 1, backgroundColor: colors.card, borderRadius: radius.input,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border, gap: 4,
  },
  kpiVal: { fontSize: 18, fontWeight: '700', color: colors.heading, marginTop: 2 },
  kpiLabel: { ...font.sm, color: colors.muted },

  section: { ...font.label, color: colors.muted, marginTop: spacing.lg, marginBottom: spacing.sm },

  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: {
    paddingHorizontal: 16, paddingVertical: 10, borderRadius: radius.pill,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillText: { fontSize: 14, fontWeight: '600', color: colors.heading },

  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.card, borderRadius: radius.input,
    paddingHorizontal: spacing.md, paddingVertical: 14,
    borderWidth: 1, borderColor: colors.border,
  },
  rowLabel: { fontSize: 15, color: colors.heading, fontWeight: '500' },

  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm,
    marginTop: spacing.xl, paddingVertical: 16,
    borderRadius: radius.button, borderWidth: 1, borderColor: colors.error,
  },
  logoutText: { color: colors.error, fontSize: 15, fontWeight: '700' },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: colors.bgSecondary,
    borderTopLeftRadius: 32, borderTopRightRadius: 32,
    padding: spacing.lg, paddingBottom: 40,
  },
  grabber: {
    width: 40, height: 4, backgroundColor: colors.border, borderRadius: 2,
    alignSelf: 'center', marginBottom: spacing.md,
  },
  sheetTitle: { ...font.h2, color: colors.heading, marginBottom: spacing.md },
  fieldLabel: { ...font.sm, color: colors.muted, marginTop: spacing.sm, marginBottom: 6, fontWeight: '600' },
  input: {
    height: 52, backgroundColor: colors.card, borderRadius: radius.input,
    paddingHorizontal: spacing.md, color: colors.heading, fontSize: 16,
    borderWidth: 1, borderColor: colors.border,
  },
  saveBtn: {
    height: 52, backgroundColor: colors.primary, borderRadius: radius.button,
    alignItems: 'center', justifyContent: 'center', marginTop: spacing.lg,
  },
  saveBtnText: { color: colors.bg, fontSize: 16, fontWeight: '800' },
});
