import { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors, radius, spacing } from './theme';

type Props = {
  visible: boolean;
  variant: 'positive' | 'supportive';
  title: string;
  body: string;
  accent?: string; // emoji or icon
  onClose: () => void;
};

const { width } = Dimensions.get('window');

export default function FeedbackOverlay({ visible, variant, title, body, accent, onClose }: Props) {
  const anim = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    if (visible) {
      try { Haptics.notificationAsync(variant === 'positive' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning); } catch {}
      Animated.parallel([
        Animated.timing(anim, { toValue: 1, duration: 260, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, friction: 6, tension: 80, useNativeDriver: true }),
      ]).start();
      const t = setTimeout(onClose, 2800);
      return () => clearTimeout(t);
    } else {
      anim.setValue(0);
      scale.setValue(0.8);
    }
  }, [visible]);

  if (!visible) return null;

  const bg = variant === 'positive'
    ? ['#0B1F17', '#1D4B38']
    : ['#0B1F17', '#2E2617'];
  const border = variant === 'positive' ? colors.primary : colors.warning;

  return (
    <Animated.View style={[StyleSheet.absoluteFillObject, styles.wrap, { opacity: anim }]} pointerEvents="box-none" testID="feedback-overlay">
      <TouchableOpacity style={StyleSheet.absoluteFillObject} activeOpacity={1} onPress={onClose} />
      <Animated.View style={[styles.card, { transform: [{ scale }], borderColor: border }]}>
        <View style={[styles.iconWrap, { backgroundColor: variant === 'positive' ? colors.primaryLight : 'rgba(255,216,121,0.15)' }]}>
          <Text style={styles.iconText}>{accent || (variant === 'positive' ? '🔥' : '👍')}</Text>
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
        <TouchableOpacity onPress={onClose} style={styles.okBtn} testID="feedback-close">
          <Ionicons name="checkmark" size={18} color={colors.bg} />
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)', zIndex: 100,
  },
  card: {
    width: Math.min(340, width - 40),
    backgroundColor: colors.card, borderRadius: 28,
    padding: spacing.lg, alignItems: 'center', gap: spacing.sm,
    borderWidth: 2,
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 20,
  },
  iconWrap: {
    width: 72, height: 72, borderRadius: 36,
    alignItems: 'center', justifyContent: 'center', marginTop: -4,
  },
  iconText: { fontSize: 38 },
  title: { fontSize: 20, fontWeight: '800', color: colors.heading, textAlign: 'center', marginTop: 4, letterSpacing: -0.3 },
  body: { fontSize: 14, color: colors.body, textAlign: 'center', lineHeight: 20 },
  okBtn: {
    marginTop: spacing.sm, width: 48, height: 48, borderRadius: 24,
    backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center',
  },
});
