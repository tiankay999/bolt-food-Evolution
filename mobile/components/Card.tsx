import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';

interface CardProps {
  children: React.ReactNode;
  /** `elevated` uses the lighter #262626 surface (e.g. a card inside a card). */
  tone?: 'default' | 'elevated';
  padded?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Card({ children, tone = 'default', padded = true, onPress, style, accessibilityLabel }: CardProps) {
  const cardStyle = [
    styles.card,
    tone === 'elevated' && styles.elevated,
    padded && styles.padded,
    style,
  ];

  if (!onPress) return <View style={cardStyle}>{children}</View>;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [...cardStyle, pressed && styles.pressed]}>
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  elevated: { backgroundColor: colors.elevated },
  padded: { padding: spacing.lg },
  pressed: { opacity: 0.8 },
});
