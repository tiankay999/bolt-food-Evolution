import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import type { IconName } from './Button';

type Tone = 'warning' | 'danger' | 'success';

const TONES: Record<Tone, { color: string; icon: IconName }> = {
  warning: { color: colors.warning, icon: 'time-outline' },
  danger: { color: colors.danger, icon: 'alert-circle' },
  success: { color: colors.green, icon: 'checkmark-circle' },
};

interface BannerProps {
  tone: Tone;
  title: string;
  message?: string;
  icon?: IconName;
  /** Optional link-style action on the right, e.g. "Retry". */
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Delay notices, allergy warnings, success confirmations. */
export function Banner({ tone, title, message, icon, actionLabel, onAction, style }: BannerProps) {
  const t = TONES[tone];

  return (
    <View
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      style={[styles.banner, { backgroundColor: `${t.color}1F`, borderColor: `${t.color}59` }, style]}>
      <Ionicons name={icon ?? t.icon} size={22} color={t.color} style={styles.icon} />
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {!!message && <Text style={styles.message}>{message}</Text>}
      </View>
      {actionLabel && onAction && (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text style={[styles.action, { color: t.color }]}>{actionLabel}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    borderWidth: 1,
  },
  icon: { marginTop: 1 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '600', color: colors.text },
  message: { fontSize: 14, color: colors.textSecondary },
  action: { fontSize: 15, fontWeight: '600', marginTop: 1 },
});
