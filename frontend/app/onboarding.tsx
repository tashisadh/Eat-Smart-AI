import { useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator,
  TextInput, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '../src/api';
import { colors, font, radius, spacing } from '../src/theme';

type Step = 'body' | 'diet' | 'goal' | 'summary';

const DIETS = [
  { key: 'veg', label: 'Vegetarian', icon: 'leaf' },
  { key: 'non_veg', label: 'Non-Veg', icon: 'restaurant' },
  { key: 'eggetarian', label: 'Eggetarian', icon: 'egg' },
  { key: 'vegan', label: 'Vegan', icon: 'flower' },
];
const GOALS = [
  { key: 'weight_loss', label: 'Weight Loss', desc: 'Lose weight, feel lighter' },
  { key: 'maintenance', label: 'Maintenance', desc: 'Stay balanced, eat well' },
  { key: 'weight_gain', label: 'Weight Gain', desc: 'Build muscle & mass' },
];

function computeBmi(h: string, w: string) {
  const hn = parseFloat(h); const wn = parseFloat(w);
  if (!hn || !wn || hn <= 0) return null;
  const bmi = wn / ((hn / 100) ** 2);
  let cat = 'Underweight';
  if (bmi >= 30) cat = 'Obese';
  else if (bmi >= 25) cat = 'Overweight';
  else if (bmi >= 18.5) cat = 'Healthy';
  return { bmi: Math.round(bmi * 10) / 10, cat };
}

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('body');
  const [height, setHeight] = useState('');
  const [weight, setWeight] = useState('');
  const [diet, setDiet] = useState('');
  const [goal, setGoal] = useState('');
  const [saving, setSaving] = useState(false);

  const bmiResult = useMemo(() => computeBmi(height, weight), [height, weight]);

  const next = async () => {
    if (step === 'body') {
      if (!bmiResult) return Alert.alert('Missing info', 'Please enter valid height and weight');
      setStep('diet');
    } else if (step === 'diet' && diet) setStep('goal');
    else if (step === 'goal' && goal) setStep('summary');
    else if (step === 'summary') {
      setSaving(true);
      try {
        await api.updatePrefs({
          height_cm: parseFloat(height),
          weight_kg: parseFloat(weight),
          diet,
          goal,
        });
        router.replace('/(tabs)/profile');
      } catch (e: any) {
        Alert.alert('Error', e.message || 'Could not save');
      } finally { setSaving(false); }
    }
  };

  const stepIdx = step === 'body' ? 1 : step === 'diet' ? 2 : step === 'goal' ? 3 : 4;
  const canContinue = step === 'body' ? !!bmiResult : step === 'diet' ? !!diet : step === 'goal' ? !!goal : true;

  return (
    <SafeAreaView style={styles.c} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.header}>
          <Text style={styles.stepLabel}>Step {stepIdx} of 4</Text>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${(stepIdx / 4) * 100}%` }]} />
          </View>
        </View>

        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {step === 'body' && (
            <>
              <Text style={styles.title}>Your body, your baseline</Text>
              <Text style={styles.sub}>We'll use this to calculate your BMI and daily targets.</Text>
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Height (cm)</Text>
                <TextInput
                  testID="onb-height" style={styles.input} keyboardType="numeric"
                  placeholder="e.g. 170" placeholderTextColor={colors.muted}
                  value={height} onChangeText={setHeight}
                />
              </View>
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Weight (kg)</Text>
                <TextInput
                  testID="onb-weight" style={styles.input} keyboardType="numeric"
                  placeholder="e.g. 65" placeholderTextColor={colors.muted}
                  value={weight} onChangeText={setWeight}
                />
              </View>
              {bmiResult && (
                <View style={styles.bmiPreview} testID="bmi-preview">
                  <Text style={styles.bmiLabel}>BMI</Text>
                  <Text style={styles.bmiValue}>{bmiResult.bmi}</Text>
                  <View style={styles.bmiChip}><Text style={styles.bmiChipText}>{bmiResult.cat}</Text></View>
                </View>
              )}
            </>
          )}

          {step === 'diet' && (
            <>
              <Text style={styles.title}>Your diet preference?</Text>
              <Text style={styles.sub}>We'll respect this in every suggestion.</Text>
              <View style={styles.grid}>
                {DIETS.map((d) => (
                  <TouchableOpacity
                    key={d.key} testID={`onb-diet-${d.key}`}
                    style={[styles.optCard, diet === d.key && styles.optCardActive]}
                    onPress={() => setDiet(d.key)} activeOpacity={0.85}
                  >
                    <Ionicons name={d.icon as any} size={24} color={diet === d.key ? colors.bg : colors.primary} />
                    <Text style={[styles.optLabel, diet === d.key && styles.optLabelActive]}>{d.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {step === 'goal' && (
            <>
              <Text style={styles.title}>What's your goal?</Text>
              <Text style={styles.sub}>We'll tune your daily calorie target to match.</Text>
              <View style={{ gap: spacing.md }}>
                {GOALS.map((g) => (
                  <TouchableOpacity
                    key={g.key} testID={`onb-goal-${g.key}`}
                    style={[styles.goalCard, goal === g.key && styles.optCardActive]}
                    onPress={() => setGoal(g.key)} activeOpacity={0.85}
                  >
                    <Text style={[styles.goalLabel, goal === g.key && styles.optLabelActive]}>{g.label}</Text>
                    <Text style={[styles.goalDesc, goal === g.key && { color: colors.bg }]}>{g.desc}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {step === 'summary' && (
            <>
              <Text style={styles.title}>You're all set</Text>
              <Text style={styles.sub}>Review your profile.</Text>
              <View style={styles.summaryCard} testID="onb-summary">
                <View style={styles.bmiBig}>
                  <Text style={styles.bmiBigLabel}>BMI</Text>
                  <Text style={styles.bmiBigValue}>{bmiResult?.bmi}</Text>
                  <Text style={styles.bmiBigCat}>{bmiResult?.cat}</Text>
                </View>
                <Row label="Height" value={`${height} cm`} />
                <Row label="Weight" value={`${weight} kg`} />
                <Row label="Diet" value={DIETS.find((d) => d.key === diet)?.label || diet} />
                <Row label="Goal" value={GOALS.find((g) => g.key === goal)?.label || goal} />
              </View>
            </>
          )}
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity
            testID="onb-next"
            style={[styles.primaryBtn, !canContinue && styles.disabledBtn]}
            disabled={!canContinue || saving} onPress={next} activeOpacity={0.9}
          >
            {saving ? <ActivityIndicator color={colors.bg} /> : (
              <Text style={styles.primaryBtnText}>
                {step === 'summary' ? 'Start Eating Smart' : 'Continue'}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Row({ label, value }: any) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  stepLabel: { ...font.label, color: colors.muted, marginBottom: spacing.sm },
  progressBar: { height: 6, backgroundColor: colors.card, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.primary },
  scroll: { padding: spacing.lg, paddingTop: spacing.sm },
  title: { ...font.h1, color: colors.heading, marginTop: spacing.md },
  sub: { ...font.bodyLg, color: colors.body, marginTop: spacing.sm, marginBottom: spacing.lg },

  field: { marginBottom: spacing.md },
  fieldLabel: { ...font.sm, color: colors.muted, marginBottom: 6, fontWeight: '600' },
  input: {
    height: 56, backgroundColor: colors.card, borderRadius: radius.input,
    paddingHorizontal: spacing.md, color: colors.heading, fontSize: 17,
    borderWidth: 1, borderColor: colors.border,
  },

  bmiPreview: {
    marginTop: spacing.md, backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.lg, borderWidth: 1, borderColor: colors.primaryDark,
    alignItems: 'center',
  },
  bmiLabel: { ...font.label, color: colors.primary },
  bmiValue: { fontSize: 48, fontWeight: '800', color: colors.heading, marginTop: 4, letterSpacing: -1 },
  bmiChip: { marginTop: 8, backgroundColor: colors.primaryLight, paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill },
  bmiChipText: { color: colors.primary, fontSize: 13, fontWeight: '700' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  optCard: {
    flex: 1, minWidth: '45%', backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.lg, borderWidth: 2, borderColor: colors.border,
    alignItems: 'flex-start', gap: 10,
  },
  optCardActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  optLabel: { fontSize: 16, fontWeight: '700', color: colors.heading },
  optLabelActive: { color: colors.bg },

  goalCard: {
    backgroundColor: colors.card, borderRadius: radius.card,
    padding: spacing.lg, borderWidth: 2, borderColor: colors.border,
  },
  goalLabel: { fontSize: 18, fontWeight: '700', color: colors.heading },
  goalDesc: { ...font.body, color: colors.body, marginTop: 4 },

  summaryCard: {
    backgroundColor: colors.card, borderRadius: radius.card, padding: spacing.lg,
    borderWidth: 1, borderColor: colors.border, gap: spacing.sm,
  },
  bmiBig: { alignItems: 'center', marginBottom: spacing.md, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.border },
  bmiBigLabel: { ...font.label, color: colors.primary },
  bmiBigValue: { fontSize: 56, fontWeight: '800', color: colors.heading, marginTop: 4, letterSpacing: -2 },
  bmiBigCat: { color: colors.primary, fontWeight: '600' },

  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 },
  rowLabel: { ...font.body, color: colors.muted },
  rowValue: { ...font.body, color: colors.heading, fontWeight: '600' },

  footer: { padding: spacing.lg },
  primaryBtn: {
    height: 56, backgroundColor: colors.primary, borderRadius: radius.button,
    alignItems: 'center', justifyContent: 'center',
  },
  disabledBtn: { backgroundColor: colors.border, opacity: 0.6 },
  primaryBtnText: { color: colors.bg, fontSize: 17, fontWeight: '800' },
});
