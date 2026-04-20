import { useState, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, Platform, TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { api } from '../src/api';
import { colors, font, radius, spacing, scoreColor } from '../src/theme';

const MEAL_TYPES = [
  { key: 'breakfast', label: 'Breakfast', icon: 'sunny-outline' },
  { key: 'lunch', label: 'Lunch', icon: 'restaurant-outline' },
  { key: 'snack', label: 'Snack', icon: 'cafe-outline' },
  { key: 'dinner', label: 'Dinner', icon: 'moon-outline' },
];

function currentMeal() {
  const h = new Date().getHours();
  if (h < 11) return 'breakfast';
  if (h < 16) return 'lunch';
  if (h < 19) return 'snack';
  return 'dinner';
}

export default function Scanner() {
  const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [food, setFood] = useState<any>(null);
  const [barcode, setBarcode] = useState<string>('');
  const [manualInput, setManualInput] = useState('');
  const [meal, setMeal] = useState(currentMeal());
  const [saving, setSaving] = useState(false);
  const scanLock = useRef(false);

  const handleScan = async (result: { data: string; type: string }) => {
    if (scanLock.current || scanned) return;
    const bc = (result.data || '').trim();
    if (!/^\d{6,14}$/.test(bc)) return; // only care about numeric barcodes
    scanLock.current = true;
    setScanned(true);
    setBarcode(bc);
    await lookup(bc);
  };

  const lookup = async (bc: string) => {
    setLookupLoading(true);
    try {
      const f = await api.barcodeFood(bc);
      setFood(f);
    } catch (e: any) {
      Alert.alert('Not found', e.message || 'Could not resolve this barcode', [
        { text: 'Try again', onPress: () => reset() },
        { text: 'Cancel', onPress: () => router.back() },
      ]);
    } finally { setLookupLoading(false); }
  };

  const reset = () => {
    setScanned(false);
    setFood(null);
    setBarcode('');
    scanLock.current = false;
  };

  const logIt = async () => {
    if (!food) return;
    setSaving(true);
    try {
      await api.journalAddDirect(food, meal);
      router.back();
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally { setSaving(false); }
  };

  const tryManual = async () => {
    const bc = manualInput.trim();
    if (!/^\d{6,14}$/.test(bc)) {
      return Alert.alert('Invalid', 'Enter a 6-14 digit barcode');
    }
    setScanned(true);
    setBarcode(bc);
    await lookup(bc);
  };

  // Web fallback — expo-camera not supported on web
  if (Platform.OS === 'web') {
    return (
      <SafeAreaView style={styles.c} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <TouchableOpacity testID="scanner-close" onPress={() => router.back()} style={styles.iconBtn}>
            <Ionicons name="close" size={22} color={colors.heading} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Scan barcode</Text>
          <View style={styles.iconBtn} />
        </View>

        <View style={styles.body}>
          {!food && !lookupLoading && (
            <View style={styles.manualCard}>
              <Ionicons name="barcode-outline" size={48} color={colors.primary} />
              <Text style={styles.manualTitle}>Enter barcode manually</Text>
              <Text style={styles.manualDesc}>Camera scanning is available on iOS/Android. On web, type the barcode below.</Text>
              <TextInput
                testID="scanner-manual-input"
                style={styles.input} keyboardType="numeric"
                placeholder="e.g. 3017620422003"
                placeholderTextColor={colors.muted}
                value={manualInput} onChangeText={setManualInput}
              />
              <TouchableOpacity testID="scanner-manual-submit" style={styles.primaryBtn} onPress={tryManual} disabled={lookupLoading}>
                <Text style={styles.primaryBtnText}>Look up</Text>
              </TouchableOpacity>
            </View>
          )}
          {lookupLoading && (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.lookupText}>Looking up {barcode}…</Text>
            </View>
          )}
          {food && <FoodPreview food={food} meal={meal} setMeal={setMeal} onLog={logIt} onRescan={reset} saving={saving} />}
        </View>
      </SafeAreaView>
    );
  }

  // Native (iOS/Android)
  if (!permission) {
    return <View style={styles.c}><ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 100 }} /></View>;
  }
  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.c} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <TouchableOpacity testID="scanner-close" onPress={() => router.back()} style={styles.iconBtn}>
            <Ionicons name="close" size={22} color={colors.heading} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Scan barcode</Text>
          <View style={styles.iconBtn} />
        </View>
        <View style={styles.center}>
          <Ionicons name="camera-outline" size={64} color={colors.muted} />
          <Text style={styles.permTitle}>Camera permission needed</Text>
          <Text style={styles.permDesc}>We use your camera to scan food barcodes. We never record.</Text>
          <TouchableOpacity testID="grant-camera" style={styles.primaryBtn} onPress={requestPermission}>
            <Text style={styles.primaryBtnText}>Allow camera</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.c} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity testID="scanner-close" onPress={() => router.back()} style={styles.iconBtn}>
          <Ionicons name="close" size={22} color={colors.heading} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Scan barcode</Text>
        <View style={styles.iconBtn} />
      </View>

      {!food && !lookupLoading ? (
        <View style={styles.cameraWrap}>
          <CameraView
            testID="camera-view"
            style={StyleSheet.absoluteFill}
            facing="back"
            onBarcodeScanned={scanned ? undefined : handleScan}
            barcodeScannerSettings={{
              barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'qr'],
            }}
          />
          <View style={styles.overlay}>
            <View style={styles.target} />
            <Text style={styles.hint}>Point at the barcode</Text>
          </View>
        </View>
      ) : (
        <View style={styles.body}>
          {lookupLoading && (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.lookupText}>Looking up {barcode}…</Text>
            </View>
          )}
          {food && <FoodPreview food={food} meal={meal} setMeal={setMeal} onLog={logIt} onRescan={reset} saving={saving} />}
        </View>
      )}
    </SafeAreaView>
  );
}

function FoodPreview({ food, meal, setMeal, onLog, onRescan, saving }: any) {
  const sColor = scoreColor(food.score);
  return (
    <View style={styles.previewWrap} testID="scanner-preview">
      <View style={[styles.scoreBig, { borderColor: sColor }]}>
        <Text style={[styles.scoreBigNum, { color: sColor }]}>{food.score}</Text>
        <Text style={styles.scoreBigOut}>/10</Text>
      </View>
      <Text style={styles.previewName}>{food.name}</Text>
      <Text style={styles.previewQty}>{food.quantity_desc}</Text>
      <View style={styles.macros}>
        <Mac label="kcal" value={String(food.calories)} />
        <Mac label="P" value={`${food.protein_g}g`} />
        <Mac label="C" value={`${food.carbs_g}g`} />
        <Mac label="F" value={`${food.fat_g}g`} />
      </View>

      <Text style={styles.fieldLabel}>Meal type</Text>
      <View style={styles.mealPills}>
        {MEAL_TYPES.map((mt) => (
          <TouchableOpacity
            key={mt.key} testID={`scan-meal-${mt.key}`}
            style={[styles.mealPill, meal === mt.key && styles.mealPillActive]}
            onPress={() => setMeal(mt.key)}
          >
            <Ionicons name={mt.icon as any} size={14} color={meal === mt.key ? colors.bg : colors.primary} />
            <Text style={[styles.mealPillText, meal === mt.key && { color: colors.bg }]}>{mt.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity testID="scanner-log" style={styles.primaryBtn} onPress={onLog} disabled={saving}>
          {saving ? <ActivityIndicator color={colors.bg} /> : <Text style={styles.primaryBtnText}>Log this</Text>}
        </TouchableOpacity>
        <TouchableOpacity testID="scanner-rescan" style={styles.secondaryBtn} onPress={onRescan}>
          <Ionicons name="scan-outline" size={18} color={colors.primary} />
          <Text style={styles.secondaryBtnText}>Scan again</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function Mac({ label, value }: any) {
  return (
    <View style={styles.macChip}>
      <Text style={styles.macVal}>{value}</Text>
      <Text style={styles.macLbl}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  iconBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { ...font.h3, color: colors.heading },
  cameraWrap: { flex: 1, backgroundColor: '#000' },
  overlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  target: {
    width: 260, height: 160, borderRadius: 16,
    borderWidth: 3, borderColor: colors.primary,
    backgroundColor: 'transparent',
  },
  hint: { color: '#fff', marginTop: 16, fontSize: 14, fontWeight: '600' },

  body: { flex: 1, padding: spacing.lg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  lookupText: { color: colors.body, fontSize: 14 },
  permTitle: { ...font.h2, color: colors.heading, marginTop: spacing.md },
  permDesc: { ...font.body, color: colors.muted, textAlign: 'center', paddingHorizontal: spacing.lg },

  manualCard: { alignItems: 'center', gap: spacing.md, marginTop: spacing.xl, padding: spacing.lg, backgroundColor: colors.card, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border },
  manualTitle: { ...font.h3, color: colors.heading },
  manualDesc: { ...font.sm, color: colors.muted, textAlign: 'center', marginBottom: spacing.sm },
  input: {
    width: '100%', height: 52, backgroundColor: colors.bg, borderRadius: radius.input,
    paddingHorizontal: spacing.md, color: colors.heading, fontSize: 16,
    borderWidth: 1, borderColor: colors.border,
  },

  previewWrap: { alignItems: 'center', padding: spacing.md },
  scoreBig: { width: 110, height: 110, borderRadius: 55, borderWidth: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, marginTop: spacing.md },
  scoreBigNum: { fontSize: 44, fontWeight: '800', lineHeight: 48 },
  scoreBigOut: { fontSize: 13, color: colors.muted },
  previewName: { ...font.h2, color: colors.heading, marginTop: spacing.md, textAlign: 'center' },
  previewQty: { ...font.body, color: colors.muted, marginTop: 4 },
  macros: { flexDirection: 'row', gap: 8, marginTop: spacing.md, marginBottom: spacing.md },
  macChip: {
    minWidth: 70, paddingHorizontal: 10, paddingVertical: 8, borderRadius: radius.input,
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: 'center',
  },
  macVal: { fontSize: 15, fontWeight: '800', color: colors.heading },
  macLbl: { ...font.sm, color: colors.muted, fontSize: 11 },

  fieldLabel: { ...font.label, color: colors.muted, alignSelf: 'flex-start', marginTop: spacing.sm, marginBottom: 8 },
  mealPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignSelf: 'stretch' },
  mealPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  mealPillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  mealPillText: { fontSize: 13, fontWeight: '600', color: colors.heading },

  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.lg },
  primaryBtn: { height: 52, backgroundColor: colors.primary, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: colors.bg, fontSize: 16, fontWeight: '800' },
  secondaryBtn: { height: 48, backgroundColor: colors.card, borderRadius: radius.button, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, borderWidth: 1, borderColor: colors.border },
  secondaryBtnText: { color: colors.primary, fontSize: 14, fontWeight: '700' },
});
