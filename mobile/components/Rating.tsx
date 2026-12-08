import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/theme/tokens';

export function Rating({ value, count }: { value: number; count?: number }) {
  return (
    <View style={styles.row} accessibilityLabel={`Rated ${value.toFixed(1)} out of 5${count ? `, ${count} ratings` : ''}`}>
      <Ionicons name="star" size={14} color={colors.star} />
      <Text style={styles.value}>{value.toFixed(1)}</Text>
      {count !== undefined && <Text style={styles.count}>({count})</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  value: { color: colors.text, fontSize: 14, fontWeight: '600' },
  count: { color: colors.textSecondary, fontSize: 14 },
});
