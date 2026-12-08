import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/theme/tokens';
import type { IconName } from './Button';

interface ListRowProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  iconColor?: string;
  /** Text or element shown on the right, before the chevron (e.g. a price or a badge). */
  right?: React.ReactNode;
  onPress?: () => void;
  /** Defaults to true when the row is pressable. */
  chevron?: boolean;
  destructive?: boolean;
  /** Shown but not pressable; put the reason in `subtitle`. */
  disabled?: boolean;
}

/**
 * Icon + title/subtitle + optional right value + chevron.
 * Stack rows inside a <Card padded={false}>. There are no full-width dividers (Figma fix #6).
 */
export function ListRow({ title, subtitle, icon, iconColor, right, onPress, chevron, destructive, disabled = false }: ListRowProps) {
  const pressable = !!onPress && !disabled;
  const showChevron = chevron ?? pressable;
  const titleColor = disabled ? colors.textMuted : destructive ? colors.danger : colors.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={!pressable}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={onPress ? { disabled } : undefined}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {icon && (
        <View style={styles.iconWrap}>
          <Ionicons
            name={icon}
            size={20}
            color={disabled ? colors.textMuted : (iconColor ?? (destructive ? colors.danger : colors.text))}
          />
        </View>
      )}
      <View style={styles.text}>
        <Text style={[styles.title, { color: titleColor }]} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        )}
      </View>
      {typeof right === 'string' ? <Text style={styles.right}>{right}</Text> : right}
      {showChevron && <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 56,
  },
  pressed: { backgroundColor: colors.elevated },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '500' },
  subtitle: { fontSize: 13, color: colors.textSecondary },
  right: { fontSize: 15, color: colors.textSecondary },
});
