import { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  KeyboardAvoidingView, Platform, ScrollView, Alert, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { api, setToken } from '../src/api';
import { colors, font, radius, spacing } from '../src/theme';

export default function Auth() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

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
      else router.replace('/(tabs)/home');
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.c} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.hero}>
            <Text style={styles.brand}>Eat Smart</Text>
            <Text style={styles.tag}>Better food decisions. Without the overthinking.</Text>
          </View>

          <View style={styles.form}>
            <Text style={styles.title}>
              {mode === 'register' ? 'Create your account' : 'Welcome back'}
            </Text>

            {mode === 'register' && (
              <TextInput
                testID="auth-name"
                placeholder="Your name"
                placeholderTextColor={colors.muted}
                value={name}
                onChangeText={setName}
                style={styles.input}
                autoCapitalize="words"
              />
            )}
            <TextInput
              testID="auth-email"
              placeholder="Email"
              placeholderTextColor={colors.muted}
              value={email}
              onChangeText={setEmail}
              style={styles.input}
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <TextInput
              testID="auth-password"
              placeholder="Password"
              placeholderTextColor={colors.muted}
              value={password}
              onChangeText={setPassword}
              style={styles.input}
              secureTextEntry
            />

            <TouchableOpacity
              testID="auth-submit"
              onPress={submit}
              style={styles.primaryBtn}
              disabled={loading}
              activeOpacity={0.9}
            >
              {loading ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {mode === 'register' ? 'Create Account' : 'Sign In'}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              testID="auth-toggle-mode"
              onPress={() => setMode(mode === 'register' ? 'login' : 'register')}
              style={styles.linkBtn}
            >
              <Text style={styles.linkText}>
                {mode === 'register'
                  ? 'Already have an account? Sign in'
                  : "New here? Create an account"}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg },
  scroll: { flexGrow: 1, padding: spacing.lg, justifyContent: 'center' },
  hero: { marginBottom: spacing.xl },
  brand: { ...font.h1, fontSize: 40, color: colors.heading },
  tag: { ...font.bodyLg, color: colors.body, marginTop: spacing.sm, lineHeight: 24 },
  form: { gap: spacing.md },
  title: { ...font.h2, color: colors.heading, marginBottom: spacing.sm },
  input: {
    height: 56,
    backgroundColor: colors.bgSecondary,
    borderRadius: radius.input,
    paddingHorizontal: spacing.md,
    color: colors.heading,
    fontSize: 16,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  primaryBtn: {
    height: 56,
    backgroundColor: colors.primary,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
  primaryBtnText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  linkBtn: { alignItems: 'center', paddingVertical: spacing.md },
  linkText: { color: colors.primary, fontSize: 14, fontWeight: '600' },
});
