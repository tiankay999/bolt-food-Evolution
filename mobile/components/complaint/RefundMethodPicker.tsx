import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import type { RefundMethod } from '@/types/domain';

/** FR-4.6: where a refund goes. Original payment method by default; Bolt credit is the customer's choice. */
export function RefundMethodPicker({
  value,
  paymentLabel,
  onChange,
  disabled,
  busy,
}: {
  value: RefundMethod;
  paymentLabel: string;
  onChange: (m: RefundMethod) => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const options: { key: RefundMethod; title: string; subtitle: string; icon: 'card-outline' | 'wallet-outline' }[] = [
    { key: 'original', title: 'Original payment method', subtitle: `${paymentLabel} · default`, icon: 'card-outline' },
    { key: 'credit', title: 'Evolt credit', subtitle: 'Instant, for your next order', icon: 'wallet-outline' },
  ];
  return (
    <View style={styles.list} accessibilityRole="radiogroup">
      {options.map((o) => {
        const selected = o.key === value;
        return (
          <Pressable
            key={o.key}
            onPress={() => onChange(o.key)}
            disabled={disabled || busy || selected}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled }}
            style={({ pressed }) => [styles.option, selected && styles.selected, pressed && { opacity: 0.8 }, disabled && !selected && { opacity: 0.5 }]}>
            <Ionicons name={o.icon} size={22} color={colors.text} />
            <View style={styles.text}>
              <Text style={styles.title}>{o.title}</Text>
              <Text style={styles.subtitle}>{o.subtitle}</Text>
            </View>
            {busy && !selected ? (
              <ActivityIndicator color={colors.green} />
            ) : (
              <Ionicons name={selected ? 'radio-button-on' : 'radio-button-off'} size={22} color={selected ? colors.green : colors.textMuted} />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.card,
  },
  selected: { borderColor: colors.green },
  text: { flex: 1, gap: 2 },
  title: { color: colors.text, fontSize: 16, fontWeight: '500' },
  subtitle: { color: colors.textSecondary, fontSize: 13 },
});
