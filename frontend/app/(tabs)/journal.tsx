import { useState, useCallback, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Modal, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import CircularProgress from '../../src/CircularProgress';
import FeedbackOverlay from '../../src/FeedbackOverlay';
import { colors, font, radius, spacing, scoreColor } from '../../src/theme';

const MEAL_TYPES = [
  { key: 'breakfast', label: 'Breakfast', icon: 'sunny-outline' },
  { key: 'lunch', label: 'Lunch', icon: 'restaurant-outline' },
  { key: 'snack', label: 'Snack', icon: 'cafe-outline' },
  { key: 'dinner', label: 'Dinner', icon: 'moon-outline' },
];

export default function Journal() {
  const router = useRouter();
  const params = useLocalSearchParams<any>();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [mealType, setMealType] = useState('lunch');
  const [adding, setAdding] = useState(false);
  const [user, setUser] = useState<any>(null);

  // Prefill & feedback state from Compare screen
  const [feedback, setFeedback] = useState<{ visible: boolean; variant: 'positive' | 'supportive'; title: string; body: string; accent?: string }>({ visible: false, variant: 'positive', title: '', body: '' });
  const [pendingContext, setPendingContext] = useState<any>(null);

  const load = async () => {
    try {
      const [d, u] = await Promise.all([api.journalList(), api.me()]);
      setData(d);
      setUser(u);
    } finally { setLoading(false); setRefreshing(false); }
  };

  // Detect prefill params from Compare -> open add sheet with prefilled food
  useEffect(() => {
    if (params?.prefill_name && typeof params.prefill_name === 'string') {
      const qty = (params.prefill_qty as string) || '';
      const nameText = params.prefill_name as string;
      setQuery(qty ? `${qty} ${nameText}` : nameText);
      const h = new Date().getHours();
      setMealType(h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 19 ? 'snack' : 'dinner');
      setPendingContext({
        food_a: {
          name: params.prefill_name, quantity_desc: params.prefill_qty,
          calories: parseInt(params.prefill_calories as string) || 0,
          protein_g: parseFloat(params.prefill_protein as string) || 0,
          carbs_g: parseFloat(params.prefill_carbs as string) || 0,
          fat_g: parseFloat(params.prefill_fat as string) || 0,
          score: parseInt(params.prefill_score as string) || 5,
          score_color: (params.prefill_color as string) || 'yellow',
          processed_level: (params.prefill_processed as string) || 'minimally',
        },
        rejected: {
          name: params.rejected_name,
          calories: parseInt(params.rejected_calories as string) || 0,
          score: parseInt(params.rejected_score as string) || 5,
        },
        is_winner: params.is_winner === '1',
      });
      setAddOpen(true);
      // Clear the params from the URL to avoid re-triggering
      router.setParams({
        prefill_name: undefined, prefill_qty: undefined, prefill_calories: undefined,
        prefill_protein: undefined, prefill_carbs: undefined, prefill_fat: undefined,
        prefill_score: undefined, prefill_color: undefined, prefill_processed: undefined,
        rejected_name: undefined, rejected_calories: undefined, rejected_score: undefined,
        is_winner: undefined,
      } as any);
    }
  }, [params?.prefill_name]);

  useFocusEffect(useCallback(() => { load(); }, []));

  const addEntry = async () => {
    if (!query.trim()) return Alert.alert('Missing', 'What did you eat?');
    setAdding(true);
    try {
      await api.journalAdd(query.trim(), mealType);

      // If this came from a compare flow, log the choice and show feedback
      if (pendingContext) {
        const chosen = pendingContext.food_a;
        const rejected = pendingContext.rejected;
        if (pendingContext.is_winner) {
          try {
            await api.logChoice(chosen, {
              name: rejected.name,
              quantity_desc: '',
              calories: rejected.calories,
              protein_g: 0, carbs_g: 0, fat_g: 0,
              processed_level: 'minimally',
              score: rejected.score,
              score_color: 'yellow',
            });
          } catch {}
          const saved = Math.max(0, (rejected.calories || 0) - (chosen.calories || 0));
          setFeedback({
            visible: true, variant: 'positive',
            title: saved > 0 ? `Nice, you saved ${saved} calories` : 'Solid pick',
            body: saved > 0
              ? `Instead of ${rejected.name}, you picked the smarter call. Keep compounding these wins.`
              : `${chosen.name} is on-goal. Great call — stay consistent.`,
            accent: '🔥',
          });
        } else {
          setFeedback({
            visible: true, variant: 'supportive',
            title: "That's okay",
            body: `Cheat days are part of the journey 👍  Balance it with a lighter next meal and you're back on track.`,
            accent: '🫶',
          });
        }
        setPendingContext(null);
      }

      setQuery('');
      setAddOpen(false);
      await load();
    } catch (e: any) { Alert.alert('Error', e.message); }
    finally { setAdding(false); }
  };

  const remove = async (id: string) => {
    try {
      await api.journalDelete(id);
      await load();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  if (loading) return <View style={styles.loading}><ActivityIndicator size="large" color={colors.primary} /></View>;

  const target = user?.daily_calorie_target || 2000;
  const consumed = data?.total_calories || 0;
  const pct = Math.min(100, Math.round((consumed / target) * 100));
  const remaining = Math.max(0, target - consumed);

  // Group entries by meal type
  const grouped: Record<string, any[]> = { breakfast: [], lunch: [], snack: [], dinner: [] };
  (data?.entries || []).forEach((e: any) => { (grouped[e.meal_type] ||= []).push(e); });

  return (
    <SafeAreaView style={styles.c} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.h1}>Journal</Text>
            <Text style={styles.sub}>Tap. Log. Done.</Text>
          </View>
          <TouchableOpacity testID="scan-btn" style={styles.scanBtn} onPress={() => router.push('/scanner')} activeOpacity={0.85}>
            <Ionicons name="barcode-outline" size={24} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity testID="add-entry-btn" style={styles.addBtn} onPress={() => setAddOpen(true)} activeOpacity={0.9}>
            <Ionicons name="add" size={26} color={colors.bg} />
          </TouchableOpacity>
        </View>

        {/* Calorie ring — animated SVG */}
        <View style={styles.calCard} testID="calorie-ring">
          <CircularProgress
            size={120}
            strokeWidth={10}
            progress={pct / 100}
            gradientColors={[colors.primary, '#C9F66B']}
            trackColor={colors.border}
          >
            <View style={styles.ringCenter}>
              <Text style={styles.ringValue}>{consumed}</Text>
              <Text style={styles.ringUnit}>kcal</Text>
            </View>
          </CircularProgress>
          <View style={styles.calInfo}>
            <Text style={styles.kLabel}>TODAY</Text>
            <Text style={styles.calBig}>{pct}%</Text>
            <Text style={styles.calSub}>of {target} kcal target</Text>
            <View style={styles.remainChip}>
              <Ionicons
                name={remaining > 0 ? 'flame-outline' : 'warning-outline'}
                size={13}
                color={remaining > 0 ? colors.primary : colors.error}
              />
              <Text style={[styles.remainText, { color: remaining > 0 ? colors.primary : colors.error }]}>
                {remaining > 0 ? `${remaining} kcal left` : `${Math.abs(remaining)} over`}
              </Text>
            </View>
          </View>
        </View>

        {/* Macro totals */}
        {data?.entries?.length > 0 && (
          <View style={styles.macroBar}>
            <MacroChip label="Protein" value={`${data.total_protein_g}g`} />
            <MacroChip label="Carbs" value={`${data.total_carbs_g}g`} />
            <MacroChip label="Fat" value={`${data.total_fat_g}g`} />
          </View>
        )}

        {MEAL_TYPES.map((mt) => {
          const items = grouped[mt.key] || [];
          if (items.length === 0) return null;
          return (
            <View key={mt.key} style={styles.mealSection} testID={`meal-section-${mt.key}`}>
              <View style={styles.mealHeader}>
                <Ionicons name={mt.icon as any} size={16} color={colors.primary} />
                <Text style={styles.mealTitle}>{mt.label}</Text>
                <Text style={styles.mealCount}>{items.length}</Text>
              </View>
              {items.map((e: any) => (
                <View key={e.id} style={styles.entry} testID={`entry-${e.id}`}>
                  <View style={[styles.scoreDot, { backgroundColor: scoreColor(e.score) }]}>
                    <Text style={styles.scoreDotText}>{e.score}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.entryName}>{e.name}</Text>
                    <Text style={styles.entryQty}>{e.quantity_desc} · {e.calories} kcal</Text>
                  </View>
                  <TouchableOpacity testID={`delete-${e.id}`} onPress={() => remove(e.id)} style={styles.delBtn}>
                    <Ionicons name="trash-outline" size={16} color={colors.muted} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          );
        })}

        {(data?.entries?.length || 0) === 0 && (
          <View style={styles.empty} testID="empty-journal">
            <Ionicons name="book-outline" size={48} color={colors.muted} />
            <Text style={styles.emptyTitle}>Nothing logged yet</Text>
            <Text style={styles.emptyDesc}>Tap the + button to log what you ate.</Text>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      <FeedbackOverlay
        visible={feedback.visible}
        variant={feedback.variant}
        title={feedback.title}
        body={feedback.body}
        accent={feedback.accent}
        onClose={() => setFeedback({ ...feedback, visible: false })}
      />

      <Modal visible={addOpen} transparent animationType="slide" onRequestClose={() => setAddOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end' }}>
          <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={() => setAddOpen(false)} />
          <View style={styles.sheet}>
            <View style={styles.grabber} />
            <Text style={styles.sheetTitle}>Log food</Text>
            <Text style={styles.fieldLabel}>What & how much?</Text>
            <TextInput
              testID="log-query" style={styles.logInput}
              placeholder='e.g. "2 rotis with dal" or "100g chicken curry"'
              placeholderTextColor={colors.muted}
              value={query} onChangeText={setQuery}
              multiline
            />
            <Text style={styles.fieldLabel}>Meal type</Text>
            <View style={styles.mealPills}>
              {MEAL_TYPES.map((mt) => (
                <TouchableOpacity
                  key={mt.key} testID={`meal-type-${mt.key}`}
                  style={[styles.mealPill, mealType === mt.key && styles.mealPillActive]}
                  onPress={() => setMealType(mt.key)}
                >
                  <Ionicons name={mt.icon as any} size={14} color={mealType === mt.key ? colors.bg : colors.primary} />
                  <Text style={[styles.mealPillText, mealType === mt.key && { color: colors.bg }]}>{mt.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity testID="log-submit" style={styles.submitBtn} onPress={addEntry} disabled={adding}>
              {adding ? <ActivityIndicator color={colors.bg} /> : <Text style={styles.submitText}>Ask AI & log</Text>}
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function MacroChip({ label, value }: any) {
  return (
    <View style={styles.macroChip}>
      <Text style={styles.macroChipVal}>{value}</Text>
      <Text style={styles.macroChipLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  loading: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xl },

  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.lg },
  h1: { ...font.h1, color: colors.heading },
  sub: { ...font.body, color: colors.body, marginTop: 2 },
  addBtn: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  scanBtn: {
    width: 52, height: 52, borderRadius: 26, backgroundColor: colors.card,
    borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', marginRight: 10,
  },

  calCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.lg,
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.border,
  },
  ringCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center', justifyContent: 'center',
  },
  ringValue: { fontSize: 22, fontWeight: '800', color: colors.heading },
  ringUnit: { fontSize: 10, color: colors.muted, marginTop: -4 },
  calInfo: { flex: 1 },
  remainChip: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    alignSelf: 'flex-start', marginTop: 8,
    backgroundColor: colors.primaryLight, paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: radius.pill,
  },
  remainText: { fontSize: 12, fontWeight: '700' },
  kLabel: { ...font.label, color: colors.primary, fontSize: 10 },
  calBig: { fontSize: 36, fontWeight: '800', color: colors.heading, letterSpacing: -1 },
  calSub: { ...font.sm, color: colors.muted, marginTop: 2 },

  macroBar: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  macroChip: {
    flex: 1, backgroundColor: colors.card, borderRadius: radius.input,
    padding: 10, alignItems: 'center', borderWidth: 1, borderColor: colors.border,
  },
  macroChipVal: { fontSize: 15, fontWeight: '700', color: colors.heading },
  macroChipLabel: { ...font.sm, color: colors.muted, fontSize: 11 },

  mealSection: { marginTop: spacing.lg },
  mealHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: spacing.sm },
  mealTitle: { ...font.label, color: colors.primary, fontSize: 11 },
  mealCount: { fontSize: 11, color: colors.muted, fontWeight: '600' },

  entry: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.card, borderRadius: radius.input,
    padding: spacing.md, marginBottom: spacing.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  scoreDot: {
    width: 40, height: 40, borderRadius: 20,
    alignItems: 'center', justifyContent: 'center',
  },
  scoreDotText: { fontSize: 15, fontWeight: '800', color: colors.bg },
  entryName: { fontSize: 15, fontWeight: '600', color: colors.heading },
  entryQty: { ...font.sm, color: colors.muted, marginTop: 2 },
  delBtn: {
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center',
  },

  empty: { alignItems: 'center', padding: spacing.xl * 1.5, gap: spacing.sm },
  emptyTitle: { ...font.h3, color: colors.heading, marginTop: spacing.md },
  emptyDesc: { ...font.body, color: colors.muted, textAlign: 'center' },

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
  logInput: {
    minHeight: 80, backgroundColor: colors.card, borderRadius: radius.input,
    padding: spacing.md, color: colors.heading, fontSize: 16,
    borderWidth: 1, borderColor: colors.border, textAlignVertical: 'top',
  },
  mealPills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  mealPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  mealPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  mealPillText: { fontSize: 13, fontWeight: '600', color: colors.heading },
  submitBtn: {
    height: 52, backgroundColor: colors.primary, borderRadius: radius.button,
    alignItems: 'center', justifyContent: 'center', marginTop: spacing.lg,
  },
  submitText: { color: colors.bg, fontSize: 16, fontWeight: '800' },
});
