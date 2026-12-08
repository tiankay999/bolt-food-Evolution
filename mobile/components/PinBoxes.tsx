import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';

/** Four PIN boxes. With `value` they show digits; empty boxes show the next one to fill. */
export function PinBoxes({ value, length = 4, error = false, size = 'large' }: {
  value: string;
  length?: number;
  error?: boolean;
  size?: 'large' | 'medium';
}) {
  const box = size === 'large' ? styles.large : styles.medium;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={value ? `PIN ${value.split('').join(' ')}` : `${length} digit PIN, empty`}>
      {Array.from({ length }, (_, i) => {
        const filled = i < value.length;
        const next = i === value.length;
        return (
          <View
            key={i}
            style={[
              styles.box,
              box,
              filled && styles.filled,
              next && styles.next,
              error && { borderColor: colors.danger },
            ]}>
            <Text style={[styles.digit, size === 'medium' && { fontSize: 26 }]}>{value[i] ?? ''}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'center', gap: spacing.md },
  box: {
    borderRadius: radius.card,
    backgroundColor: colors.card,
    borderWidth: 2,
    borderColor: colors.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { width: 64, height: 76 },
  medium: { width: 54, height: 64 },
  filled: { borderColor: `${colors.green}99` },
  next: { borderColor: colors.textMuted },
  digit: { color: colors.text, fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'] },
});
