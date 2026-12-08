import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Red when selected (used for allergies). Default green. */
  tone?: 'green' | 'danger';
  disabled?: boolean;
}

/** Multi-select chip. */
export function Chip({ label, selected, onPress, tone = 'green', disabled }: ChipProps) {
  const color = tone === 'danger' ? colors.danger : colors.green;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled }}
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.chip,
        selected && { backgroundColor: `${color}26`, borderColor: color },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}>
      {selected && <Ionicons name="checkmark" size={14} color={color} />}
      <Text style={[styles.label, selected && { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    height: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.elevated,
    backgroundColor: colors.card,
  },
  label: { color: colors.text, fontSize: 14, fontWeight: '500' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
});
