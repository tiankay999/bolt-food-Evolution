import { Text, type StyleProp, type TextStyle } from 'react-native';

import { colors, typography } from '@/theme/tokens';
import type { Pesewas } from '@/types/domain';
import { formatMoney } from '@/utils/money';

interface MoneyProps {
  /** Integer pesewas. 4000 → "GH¢40.00". */
  value: Pesewas;
  /** Show "+" on positive values (e.g. an added extra). Negative values always show "−". */
  signed?: boolean;
  /** Old price, struck through. */
  strike?: boolean;
  /** Green for discounts and credits. */
  positive?: boolean;
  style?: StyleProp<TextStyle>;
}

export function Money({ value, signed, strike, positive, style }: MoneyProps) {
  return (
    <Text
      style={[
        typography.bodyStrong,
        { fontVariant: ['tabular-nums'] },
        strike && { textDecorationLine: 'line-through', color: colors.textMuted, fontWeight: '400' },
        positive && { color: colors.green },
        style,
      ]}>
      {formatMoney(value, { signed })}
    </Text>
  );
}
