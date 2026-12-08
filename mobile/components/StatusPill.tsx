import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';

/** Small rounded status label with a dot, e.g. "● On the way to you". */
export function StatusPill({ label, tone = 'green' }: { label: string; tone?: 'green' | 'warning' | 'danger' | 'muted' }) {
  const color = { green: colors.green, warning: colors.warning, danger: colors.danger, muted: colors.textSecondary }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: `${color}1F` }]} accessibilityLabel={`Status: ${label}`}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  text: { fontSize: 13, fontWeight: '600' },
});
