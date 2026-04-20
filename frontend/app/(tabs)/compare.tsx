import { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../../src/api';
import CircularProgress from '../../src/CircularProgress';
import TypingText from '../../src/TypingText';
import { colors, font, radius, spacing, scoreColor } from '../../src/theme';

const PRESETS = [
  { a: '80g Maggi noodles', b: '2 rotis with dal' },
  { a: '100g paneer', b: '100g tofu' },
  { a: '1 cup white rice', b: '1 cup brown rice' },
  { a: 'Cold drink 330ml', b: 'Buttermilk 250ml' },
];

export default function Compare() {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [logged, setLogged] = useState(false);

  const compare = async () => {
    if (!a.trim() || !b.trim()) return Alert.alert('Missing', 'Enter both foods with quantity (e.g., "80g Maggi" vs "2 rotis")');
    setLoading(true); setResult(null);
    try {
      const r = await api.compare(a.trim(), b.trim());
      setResult(r);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally { setLoading(false); }
  };

  const reset = () => { setA(''); setB(''); setResult(null); };

  const pickOption = (opt: 'a' | 'b') => {
    if (!result) return;
    const chosen = opt === 'a' ? result.food_a : result.food_b;
    const rejected = opt === 'a' ? result.food_b : result.food_a;
    const isWinner = result.winner === opt;
    router.push({
      pathname: '/(tabs)/journal',
      params: {
        prefill_name: chosen.name,
        prefill_qty: chosen.quantity_desc,
        prefill_calories: String(chosen.calories),
        prefill_protein: String(chosen.protein_g),
        prefill_carbs: String(chosen.carbs_g),
        prefill_fat: String(chosen.fat_g),
        prefill_score: String(chosen.score),
        prefill_color: chosen.score_color,
        prefill_processed: chosen.processed_level,
        rejected_name: rejected.name,
        rejected_calories: String(rejected.calories),
        rejected_score: String(rejected.score),
        is_winner: isWinner ? '1' : '0',
      },
    });
  };

  return (
    <SafeAreaView style={styles.c} edges={['top']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.h1}>Compare</Text>
          <Text style={styles.sub}>Two foods. One smarter call.</Text>

          <View style={styles.inputCard}>
            <Text style={styles.inputLabel}>Option A</Text>
            <TextInput
              testID="compare-food-a" style={styles.input}
              placeholder="e.g. 80g Maggi noodles"
              placeholderTextColor={colors.muted}
              value={a} onChangeText={setA}
            />
          </View>

          <View style={styles.vsRow}>
            <View style={styles.vsLine} />
            <View style={styles.vsCircle}><Text style={styles.vsText}>VS</Text></View>
            <View style={styles.vsLine} />
          </View>

          <View style={styles.inputCard}>
            <Text style={styles.inputLabel}>Option B</Text>
            <TextInput
              testID="compare-food-b" style={styles.input}
              placeholder="e.g. 2 rotis with dal"
              placeholderTextColor={colors.muted}
              value={b} onChangeText={setB}
            />
          </View>

          {/* Quick presets */}
          {!result && (
            <View style={styles.presetsWrap}>
              <Text style={styles.presetsLabel}>QUICK COMPARISONS</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {PRESETS.map((p, i) => (
                  <TouchableOpacity
                    key={i}
                    testID={`preset-${i}`}
                    style={styles.preset}
                    onPress={() => { setA(p.a); setB(p.b); }}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.presetText} numberOfLines={1}>{p.a.split(' ').slice(0, 2).join(' ')} vs {p.b.split(' ').slice(0, 2).join(' ')}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          )}

          <TouchableOpacity
            testID="compare-btn" style={styles.primaryBtn}
            onPress={compare} disabled={loading} activeOpacity={0.9}
          >
            {loading ? <ActivityIndicator color={colors.bg} /> : (
              <>
                <Ionicons name="flash" size={20} color={colors.bg} />
                <Text style={styles.primaryBtnText}>Compare with AI</Text>
              </>
            )}
          </TouchableOpacity>

          {result && (
            <View style={styles.resultsWrap} testID="compare-results">
              <ResultCard food={result.food_a} isWinner={result.winner === 'a'} tag="A" testID="result-a" onPick={() => pickOption('a')} />
              <ResultCard food={result.food_b} isWinner={result.winner === 'b'} tag="B" testID="result-b" onPick={() => pickOption('b')} />

              {/* AI Recommendation */}
              {(result.ai_reasoning || result.ai_suggestion) && (
                <View style={styles.aiCard} testID="ai-recommendation">
                  <View style={styles.aiHeader}>
                    <View style={styles.aiBadge}>
                      <Ionicons name="sparkles" size={12} color={colors.bg} />
                      <Text style={styles.aiBadgeText}>AI RECOMMENDATION</Text>
                    </View>
                    {result.ai_source && result.ai_source.includes('fallback') && (
                      <Text style={styles.aiFallback}>basic logic</Text>
                    )}
                    {result.ai_source && result.ai_source.includes('cache') && (
                      <Text style={styles.aiFallback}>cached</Text>
                    )}
                  </View>
                  {result.ai_reasoning && (
                    <TypingText
                      testID="ai-reasoning"
                      text={result.ai_reasoning}
                      style={styles.aiReasoning}
                      speedMs={14}
                    />
                  )}
                  {result.ai_suggestion && (
                    <View style={styles.aiTip} testID="ai-suggestion">
                      <Ionicons name="bulb-outline" size={16} color={colors.accent} />
                      <TypingText
                        text={result.ai_suggestion}
                        style={styles.aiTipText}
                        speedMs={14}
                        startDelayMs={Math.min(1800, (result.ai_reasoning?.length || 0) * 14 + 200)}
                      />
                    </View>
                  )}
                </View>
              )}

              <Text style={styles.tapHint}>Tap a card to log what you'll eat →</Text>

              <TouchableOpacity testID="reset-btn" style={styles.resetBtn} onPress={reset}>
                <Ionicons name="refresh" size={16} color={colors.muted} />
                <Text style={styles.resetText}>Start over</Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ResultCard({ food, isWinner, tag, testID, onPick }: any) {
  const sColor = scoreColor(food.score);
  return (
    <TouchableOpacity
      testID={testID}
      style={[styles.resultCard, isWinner && styles.resultCardWin]}
      onPress={onPick}
      activeOpacity={0.9}
    >
      {isWinner && (
        <View style={styles.bestBadge}>
          <Ionicons name="star" size={11} color={colors.bg} />
          <Text style={styles.bestBadgeText}>BEST CHOICE</Text>
        </View>
      )}
      <View style={styles.resultHeader}>
        <View style={[styles.tagPill, { backgroundColor: isWinner ? colors.primary : colors.bgSecondary }]}>
          <Text style={[styles.tagText, { color: isWinner ? colors.bg : colors.body }]}>{tag}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={isWinner ? colors.primary : colors.muted} />
      </View>
      <Text style={styles.foodName}>{food.name}</Text>
      <Text style={styles.foodQty}>{food.quantity_desc}</Text>

      <View style={styles.scoreRow}>
        <CircularProgress
          size={80}
          strokeWidth={6}
          progress={food.score / 10}
          color={sColor}
          trackColor={colors.border}
        >
          <View style={styles.scoreCenter}>
            <Text style={[styles.scoreNum, { color: sColor }]}>{food.score}</Text>
            <Text style={styles.scoreTotal}>/10</Text>
          </View>
        </CircularProgress>
        <View style={styles.macroCol}>
          <Macro label="kcal" value={String(food.calories)} />
          <Macro label="Protein" value={`${food.protein_g}g`} />
          <Macro label="Carbs" value={`${food.carbs_g}g`} />
          <Macro label="Fat" value={`${food.fat_g}g`} />
        </View>
      </View>
      <View style={[styles.pickHint, isWinner && { backgroundColor: colors.primary }]}>
        <Text style={[styles.pickHintText, isWinner && { color: colors.bg }]}>
          {isWinner ? "I'll eat this" : 'Choose anyway'}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

function Macro({ label, value }: any) {
  return (
    <View style={styles.macro}>
      <Text style={styles.macroLabel}>{label}</Text>
      <Text style={styles.macroValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: spacing.lg, paddingBottom: spacing.xl },
  h1: { ...font.h1, color: colors.heading },
  sub: { ...font.body, color: colors.body, marginTop: 4, marginBottom: spacing.lg },

  inputCard: {
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border,
  },
  inputLabel: { ...font.label, color: colors.primary, fontSize: 10, marginBottom: 8 },
  input: { fontSize: 17, color: colors.heading, padding: 0, minHeight: 28 },

  vsRow: { flexDirection: 'row', alignItems: 'center', marginVertical: spacing.md },
  vsLine: { flex: 1, height: 1, backgroundColor: colors.border },
  vsCircle: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryLight,
    alignItems: 'center', justifyContent: 'center', marginHorizontal: 12,
  },
  vsText: { ...font.label, color: colors.primary, fontSize: 11 },

  primaryBtn: {
    marginTop: spacing.lg, height: 56, backgroundColor: colors.primary,
    borderRadius: radius.button, alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row', gap: 10,
  },
  primaryBtnText: { color: colors.bg, fontSize: 17, fontWeight: '800' },

  resultsWrap: { marginTop: spacing.xl, gap: spacing.md },
  resultCard: {
    backgroundColor: colors.card, borderRadius: radius.card, padding: spacing.lg,
    borderWidth: 2, borderColor: colors.border,
  },
  resultCardWin: {
    borderColor: colors.primary,
    shadowColor: colors.primary, shadowOpacity: 0.35, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 10,
  },
  bestBadge: {
    position: 'absolute', top: -10, right: 16,
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.primary,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill,
    zIndex: 2,
  },
  bestBadgeText: { color: colors.bg, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  pickHint: {
    marginTop: spacing.md, paddingVertical: 10,
    backgroundColor: colors.bgSecondary, borderRadius: radius.pill,
    alignItems: 'center',
  },
  pickHintText: { fontSize: 13, fontWeight: '700', color: colors.muted },

  tapHint: { ...font.sm, color: colors.muted, textAlign: 'center', marginTop: 4, fontStyle: 'italic' },
  resetBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 12, marginTop: spacing.sm,
  },
  resetText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  tagPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.pill },
  tagText: { fontSize: 12, fontWeight: '800' },

  foodName: { fontSize: 20, fontWeight: '700', color: colors.heading },
  foodQty: { ...font.sm, color: colors.muted, marginTop: 2 },

  scoreRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.md, gap: spacing.md },
  scoreCenter: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  scoreNum: { fontSize: 26, fontWeight: '800', lineHeight: 30 },
  scoreTotal: { fontSize: 10, color: colors.muted, marginTop: -2 },

  presetsWrap: { marginTop: spacing.md },
  presetsLabel: { ...font.label, color: colors.muted, fontSize: 10, marginBottom: 8 },
  preset: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border,
  },
  presetText: { color: colors.heading, fontSize: 12, fontWeight: '600' },

  macroCol: { flex: 1, gap: 6 },
  macro: { flexDirection: 'row', justifyContent: 'space-between' },
  macroLabel: { ...font.sm, color: colors.muted },
  macroValue: { ...font.body, color: colors.heading, fontWeight: '600' },

  winnerBadge: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.primary, paddingVertical: 14, borderRadius: radius.pill,
  },
  winnerText: { color: colors.bg, fontSize: 15, fontWeight: '800' },

  aiCard: {
    backgroundColor: 'rgba(22,61,45,0.8)', borderRadius: radius.card,
    padding: spacing.md, borderWidth: 1, borderColor: 'rgba(142,228,175,0.25)',
    gap: spacing.sm,
  },
  aiHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  aiBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: colors.accent, paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill,
  },
  aiBadgeText: { color: colors.bg, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  aiFallback: { color: colors.muted, fontSize: 10, fontStyle: 'italic' },
  aiReasoning: { color: colors.heading, fontSize: 14, lineHeight: 20, fontWeight: '500' },
  aiTip: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: colors.primaryLight, padding: 10, borderRadius: radius.input,
  },
  aiTipText: { flex: 1, color: colors.heading, fontSize: 13, lineHeight: 18 },

  actionRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  secondaryBtn: {
    flex: 1, height: 52, backgroundColor: colors.card, borderRadius: radius.button,
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8,
    borderWidth: 1, borderColor: colors.border,
  },
  secondaryBtnText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
});
