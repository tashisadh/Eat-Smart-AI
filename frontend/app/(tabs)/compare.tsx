import { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput,
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
    setLoading(true); setResult(null); setLogged(false);
    try {
      const r = await api.compare(a.trim(), b.trim());
      setResult(r);
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally { setLoading(false); }
  };

  const reset = () => { setA(''); setB(''); setResult(null); setLogged(false); };

  const logChoice = async () => {
    if (!result || result.winner === 'tie') return;
    const chosen = result.winner === 'a' ? result.food_a : result.food_b;
    const rejected = result.winner === 'a' ? result.food_b : result.food_a;
    try {
      await api.logChoice(chosen, rejected);
      setLogged(true);
    } catch (e: any) { Alert.alert('Error', e.message); }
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
              <ResultCard food={result.food_a} isWinner={result.winner === 'a'} tag="A" testID="result-a" />
              <ResultCard food={result.food_b} isWinner={result.winner === 'b'} tag="B" testID="result-b" />

              {result.winner !== 'tie' && (
                <View style={styles.winnerBadge}>
                  <Ionicons name="trophy" size={18} color={colors.bg} />
                  <Text style={styles.winnerText}>
                    {result.winner === 'a' ? result.food_a.name : result.food_b.name} wins
                  </Text>
                </View>
              )}
              {result.winner === 'tie' && (
                <View style={[styles.winnerBadge, { backgroundColor: colors.warning }]}>
                  <Text style={[styles.winnerText, { color: colors.bg }]}>It's a tie</Text>
                </View>
              )}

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

              <View style={styles.actionRow}>
                <TouchableOpacity testID="log-choice-btn" style={styles.secondaryBtn} onPress={logChoice} disabled={logged || result.winner === 'tie'}>
                  <Ionicons name={logged ? 'checkmark-circle' : 'bookmark-outline'} size={18} color={colors.primary} />
                  <Text style={styles.secondaryBtnText}>{logged ? 'Choice logged' : 'Log this choice'}</Text>
                </TouchableOpacity>
                <TouchableOpacity testID="reset-btn" style={[styles.secondaryBtn, { flex: 0, paddingHorizontal: 16 }]} onPress={reset}>
                  <Ionicons name="refresh" size={18} color={colors.primary} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ResultCard({ food, isWinner, tag, testID }: any) {
  const sColor = scoreColor(food.score);
  return (
    <View style={[styles.resultCard, isWinner && styles.resultCardWin]} testID={testID}>
      <View style={styles.resultHeader}>
        <View style={[styles.tagPill, { backgroundColor: isWinner ? colors.primary : colors.card }]}>
          <Text style={[styles.tagText, { color: isWinner ? colors.bg : colors.body }]}>{tag}</Text>
        </View>
        {isWinner && <Ionicons name="star" size={18} color={colors.warning} />}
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
    </View>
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
  resultCardWin: { borderColor: colors.primary },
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
