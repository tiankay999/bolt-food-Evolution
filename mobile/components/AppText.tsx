import { Text, type TextProps } from 'react-native';

import { typography } from '@/theme/tokens';

type Variant = keyof typeof typography;

/** Text with a typography token applied. */
export function AppText({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  return <Text {...rest} style={[typography[variant], style]} />;
}
