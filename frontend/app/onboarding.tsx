import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { api } from '../src/api';
import { colors, font, radius, spacing } from '../src/theme';

type Step = 'goal' | 'diet' | 'budget';

const GOALS = [
  { key: 'fat_loss', label: 'Fat Loss', desc: 'Lose weight, feel lighter' },
  { key: 'muscle_gain', label: 'Muscle Gain', desc: 'Build strength & mass' },
  { key: 'maintenance', label: 'Maintenance', desc: 'Stay balanced, eat well' },
];
const DIETS = [
  { key: 'veg', label: 'Vegetarian', desc: 'No meat, eggs okay' },
  { key: 'non_veg', label: 'Non-Vegetarian', desc: 'Everything on the table' },
  { key: 'vegan', label: 'Vegan', desc: 'Plant-based only' },
  { key: 'jain', label: 'Jain', desc: 'No root vegetables' },
  { key: 'eggetarian', label: 'Eggetarian', desc: 'Veg + eggs' },
];
const BUDGETS = [
  { key: 'low', label: 'Low', desc: 'Budget-friendly ingredients' },
  { key: 'medium', label: 'Medium', desc: 'Balanced choices' },
  { key: 'high', label: 'High', desc: 'Premium options' },
];

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState<Step>('goal');
  const [goal, setGoal] = useState('');
  const [diet, setDiet] = useState('');
  const [budget, setBudget] = useState('');
  const [saving, setSaving] = useState(false);

  const next = async () => {
    if (step === 'goal' && goal) setStep('diet');
    else if (step === 'diet' && diet) setStep('budget');
    else if (step === 'budget' && budget) {
      setSaving(true);
      try {
        await api.updatePrefs({ goal, diet, budget });
        router.replace('/(tabs)/home');
      } catch (e: any) {
        Alert.alert('Error', e.message || 'Could not save');
      } finally {
        setSaving(false);
      }
    }
  };

  const items = step === 'goal' ? GOALS : step === 'diet' ? DIETS : BUDGETS;
  const selected = step === 'goal' ? goal : step === 'diet' ? diet : budget;
  const setSel = step === 'goal' ? setGoal : step === 'diet' ? setDiet : setBudget;
  const stepNum = step === 'goal' ? 1 : step === 'diet' ? 2 : 3;
  const title = step === 'goal' ? "What's your goal?" : step === 'diet' ? 'Your diet preference?' : 'Your budget level?';
  const subtitle = step === 'goal' ? 'We\'ll tailor every suggestion to this.' : step === 'diet' ? 'Only meals you love, always.' : 'Suggestions that fit your wallet.';

  return (
    <SafeAreaView style={styles.c} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.stepLabel}>Step {stepNum} of 3</Text>
        <View style={styles.progressBar}>
          <View style={[styles.progressFill, { width: `${(stepNum / 3) * 100}%` }]} />
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.sub}>{subtitle}</Text>

        <View style={styles.options}>
          {items.map((it) => (
            <TouchableOpacity
              key={it.key}
              testID={`onboard-${step}-${it.key}`}
              style={[styles.optCard, selected === it.key && styles.optCardActive]}
              onPress={() => setSel(it.key)}
              activeOpacity={0.85}
            >
              <Text style={[styles.optLabel, selected === it.key && styles.optLabelActive]}>{it.label}</Text>
              <Text style={[styles.optDesc, selected === it.key && styles.optDescActive]}>{it.desc}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          testID="onboard-next"
          style={[styles.primaryBtn, !selected && styles.disabledBtn]}
          disabled={!selected || saving}
          onPress={next}
          activeOpacity={0.9}
        >
          {saving ? <ActivityIndicator color="#fff" /> : (
            <Text style={styles.primaryBtnText}>
              {step === 'budget' ? 'Start Eating Smart' : 'Continue'}
            </Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.sm },
  stepLabel: { ...font.label, color: colors.muted, marginBottom: spacing.sm },
  progressBar: { height: 6, backgroundColor: colors.bgSecondary, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.primary },
  scroll: { padding: spacing.lg, paddingTop: spacing.sm },
  title: { ...font.h1, color: colors.heading, marginTop: spacing.md },
  sub: { ...font.bodyLg, color: colors.body, marginTop: spacing.sm, marginBottom: spacing.xl },
  options: { gap: spacing.md },
  optCard: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: spacing.lg,
    borderWidth: 2,
    borderColor: colors.border,
  },
  optCardActive: { borderColor: colors.primary, backgroundColor: colors.primaryLight },
  optLabel: { fontSize: 18, fontWeight: '700', color: colors.heading },
  optLabelActive: { color: colors.heading },
  optDesc: { ...font.body, color: colors.body, marginTop: 4 },
  optDescActive: { color: colors.body },
  footer: { padding: spacing.lg },
  primaryBtn: {
    height: 56, backgroundColor: colors.primary, borderRadius: radius.button,
    alignItems: 'center', justifyContent: 'center',
  },
  disabledBtn: { backgroundColor: colors.muted, opacity: 0.5 },
  primaryBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
});
