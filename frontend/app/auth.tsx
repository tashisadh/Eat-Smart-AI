import { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView, Alert, ActivityIndicator, Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api, setToken } from '../src/api';
import { colors, font, radius, spacing } from '../src/theme';

export default function Auth() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);

  const heroAnim = useRef(new Animated.Value(0)).current;
  const formAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.stagger(120, [
      Animated.timing(heroAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
      Animated.timing(formAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
    ]).start();
  }, []);

  const submit = async () => {
    if (!email || !password) return Alert.alert('Missing info', 'Email and password are required');
    if (mode === 'register' && !name) return Alert.alert('Missing info', 'Please enter your name');
    setLoading(true);
    try {
      const res = mode === 'register'
        ? await api.register(email.trim(), password, name.trim())
        : await api.login(email.trim(), password);
      await setToken(res.token);
      if (!res.user.onboarded) router.replace('/onboarding');
      else router.replace('/(tabs)/profile');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Something went wrong');
    } finally { setLoading(false); }
  };

  const tryDemo = () => {
    setMode('login');
    setEmail('demo@eatsmart.com');
    setPassword('Demo@12345');
  };

  return (
    <SafeAreaView style={styles.c} edges={['top', 'bottom']}>
      {/* Ambient glow orbs */}
      <View style={styles.orb1} pointerEvents="none">
        <LinearGradient
          colors={['rgba(142,228,175,0.35)', 'rgba(142,228,175,0)']}
          style={StyleSheet.absoluteFill}
          start={{ x: 0.5, y: 0.2 }}
          end={{ x: 0.5, y: 1 }}
        />
      </View>
      <View style={styles.orb2} pointerEvents="none">
        <LinearGradient
          colors={['rgba(201,246,107,0.20)', 'rgba(201,246,107,0)']}
          style={StyleSheet.absoluteFill}
        />
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Animated.View
            style={[
              styles.hero,
              {
                opacity: heroAnim,
                transform: [{ translateY: heroAnim.interpolate({ inputRange: [0, 1], outputRange: [-14, 0] }) }],
              },
            ]}
          >
            <View style={styles.logoWrap}>
              <LinearGradient
                colors={[colors.primary, '#C9F66B']}
                style={styles.logoGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Ionicons name="leaf" size={30} color={colors.bg} />
              </LinearGradient>
              <View style={styles.logoGlow} />
            </View>
            <Text style={styles.brand}>Eat Smart</Text>
            <Text style={styles.tag}>AI-powered nutrition.{'\n'}Every calorie counts.</Text>
          </Animated.View>

          <Animated.View
            style={[
              styles.card,
              {
                opacity: formAnim,
                transform: [{ translateY: formAnim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }],
              },
            ]}
          >
            {/* Tab switcher */}
            <View style={styles.tabs}>
              <TouchableOpacity
                testID="auth-tab-login"
                style={[styles.tab, mode === 'login' && styles.tabActive]}
                onPress={() => setMode('login')}
                activeOpacity={0.85}
              >
                <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>Sign in</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="auth-tab-register"
                style={[styles.tab, mode === 'register' && styles.tabActive]}
                onPress={() => setMode('register')}
                activeOpacity={0.85}
              >
                <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>Create account</Text>
              </TouchableOpacity>
            </View>

            {mode === 'register' && (
              <View style={styles.inputWrap}>
                <Ionicons name="person-outline" size={18} color={colors.muted} style={styles.inputIcon} />
                <TextInput
                  testID="auth-name" placeholder="Your name" placeholderTextColor={colors.muted}
                  value={name} onChangeText={setName} style={styles.input} autoCapitalize="words"
                />
              </View>
            )}
            <View style={styles.inputWrap}>
              <Ionicons name="mail-outline" size={18} color={colors.muted} style={styles.inputIcon} />
              <TextInput
                testID="auth-email" placeholder="Email" placeholderTextColor={colors.muted}
                value={email} onChangeText={setEmail} style={styles.input}
                autoCapitalize="none" keyboardType="email-address"
              />
            </View>
            <View style={styles.inputWrap}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.muted} style={styles.inputIcon} />
              <TextInput
                testID="auth-password" placeholder="Password" placeholderTextColor={colors.muted}
                value={password} onChangeText={setPassword}
                style={[styles.input, { paddingRight: 44 }]}
                secureTextEntry={!showPw}
              />
              <TouchableOpacity style={styles.eye} onPress={() => setShowPw(!showPw)}>
                <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.muted} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              testID="auth-submit" onPress={submit} disabled={loading} activeOpacity={0.9}
              style={styles.primaryBtnWrap}
            >
              <LinearGradient
                colors={[colors.primary, '#B9F0C8']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={styles.primaryBtn}
              >
                {loading ? <ActivityIndicator color={colors.bg} /> : (
                  <>
                    <Text style={styles.primaryBtnText}>
                      {mode === 'register' ? 'Create Account' : 'Sign In'}
                    </Text>
                    <Ionicons name="arrow-forward" size={18} color={colors.bg} />
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity testID="auth-demo" onPress={tryDemo} style={styles.demoBtn}>
              <Ionicons name="flash-outline" size={16} color={colors.accent} />
              <Text style={styles.demoText}>Try the demo account</Text>
            </TouchableOpacity>
          </Animated.View>

          <Text style={styles.footerText}>Backed by AI · Open Food Facts · Claude Sonnet</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg, overflow: 'hidden' },

  orb1: {
    position: 'absolute', top: -100, right: -80,
    width: 340, height: 340, borderRadius: 170,
    overflow: 'hidden',
  },
  orb2: {
    position: 'absolute', bottom: -120, left: -100,
    width: 280, height: 280, borderRadius: 140,
    overflow: 'hidden',
  },

  scroll: { flexGrow: 1, padding: spacing.lg, justifyContent: 'center' },
  hero: { alignItems: 'center', marginBottom: spacing.xl },
  logoWrap: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.md },
  logoGradient: {
    width: 72, height: 72, borderRadius: 22,
    alignItems: 'center', justifyContent: 'center', zIndex: 2,
  },
  logoGlow: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: colors.primary, opacity: 0.35, borderRadius: 42,
    transform: [{ scale: 1.15 }],
  },
  brand: { ...font.h1, fontSize: 38, color: colors.heading, letterSpacing: -1 },
  tag: { ...font.body, color: colors.body, marginTop: 6, textAlign: 'center', lineHeight: 22 },

  card: {
    backgroundColor: 'rgba(22, 61, 45, 0.55)',
    borderRadius: 28, padding: spacing.lg,
    borderWidth: 1, borderColor: 'rgba(142,228,175,0.18)',
  },
  tabs: {
    flexDirection: 'row', backgroundColor: 'rgba(11,31,23,0.6)',
    borderRadius: radius.pill, padding: 4, marginBottom: spacing.md,
  },
  tab: { flex: 1, paddingVertical: 10, borderRadius: radius.pill, alignItems: 'center' },
  tabActive: { backgroundColor: colors.primary },
  tabText: { color: colors.muted, fontWeight: '700', fontSize: 13 },
  tabTextActive: { color: colors.bg },

  inputWrap: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(11,31,23,0.55)',
    borderRadius: radius.input, borderWidth: 1, borderColor: colors.border,
    marginBottom: spacing.sm, paddingHorizontal: 14,
  },
  inputIcon: { marginRight: 10 },
  input: { flex: 1, height: 52, color: colors.heading, fontSize: 16 },
  eye: { position: 'absolute', right: 12, top: 0, bottom: 0, justifyContent: 'center', paddingHorizontal: 4 },

  primaryBtnWrap: { marginTop: spacing.sm, borderRadius: radius.button, overflow: 'hidden' },
  primaryBtn: {
    height: 54, alignItems: 'center', justifyContent: 'center',
    flexDirection: 'row', gap: 8,
  },
  primaryBtnText: { color: colors.bg, fontSize: 16, fontWeight: '800', letterSpacing: 0.2 },

  demoBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    marginTop: spacing.md, paddingVertical: 10,
  },
  demoText: { color: colors.accent, fontSize: 13, fontWeight: '600' },

  footerText: { ...font.sm, color: colors.muted, textAlign: 'center', marginTop: spacing.lg, fontSize: 11 },
});
