import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/theme/tokens';

interface QuantityStepperProps {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  compact?: boolean;
}

/** − 2 + control. Going below `min` calls onChange(min - 1) so a caller can treat it as "remove". */
export function QuantityStepper({ value, onChange, min = 1, max = 20, compact }: QuantityStepperProps) {
  const size = compact ? 32 : 40;
  const btn = (icon: 'remove' | 'add', next: number, disabled: boolean, label: string) => (
    <Pressable
      onPress={() => onChange(next)}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.btn,
        { width: size, height: size, borderRadius: size / 2 },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}>
      <Ionicons name={icon} size={compact ? 16 : 20} color={colors.text} />
    </Pressable>
  );

  return (
    <View style={styles.row} accessibilityLabel={`Quantity ${value}`}>
      {btn('remove', value - 1, value - 1 < min - 1, 'Decrease quantity')}
      <Text style={[styles.value, compact && { minWidth: 20, fontSize: 15 }]}>{value}</Text>
      {btn('add', value + 1, value >= max, 'Increase quantity')}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  btn: { backgroundColor: colors.elevated, alignItems: 'center', justifyContent: 'center' },
  value: { color: colors.text, fontSize: 17, fontWeight: '600', minWidth: 24, textAlign: 'center' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.35 },
});
