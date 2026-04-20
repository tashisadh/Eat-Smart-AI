import { useEffect } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { api, getToken, clearToken } from '../src/api';
import { colors } from '../src/theme';

export default function Index() {
  const router = useRouter();

  useEffect(() => {
    (async () => {
      const t = await getToken();
      if (!t) {
        router.replace('/auth');
        return;
      }
      try {
        const me = await api.me();
        if (!me.onboarded) router.replace('/onboarding');
        else router.replace('/(tabs)/home');
      } catch {
        await clearToken();
        router.replace('/auth');
      }
    })();
  }, []);

  return (
    <View style={styles.c} testID="splash-screen">
      <ActivityIndicator size="large" color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  c: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
});
