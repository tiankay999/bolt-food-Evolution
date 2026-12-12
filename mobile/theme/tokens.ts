/**
 * Design tokens from the team's Figma screens.
 * Phone frame reference: 390×844. Dark theme only.
 */

export const colors = {
  bg: '#000000',
  card: '#1C1C1C',
  elevated: '#262626',

  text: '#FFFFFF',
  textSecondary: '#9E9E9E',
  textMuted: '#6B6B6B',

  green: '#34D186',
  /** Evolt brand green: onboarding background and logo. */
  brand: '#2BAE66',
  greenDark: '#2BA370',
  danger: '#F56565',
  warning: '#F2994A',
  star: '#FFC107',

  /** Text on a green button. */
  onGreen: '#000000',
} as const;

/** Corner radius for cards and buttons. */
export const radius = {
  card: 14,
  button: 14,
  pill: 999,
} as const;

/** Spacing scale: multiples of 4. Use space(n) for n × 4. */
export const space = (n: number): number => n * 4;

export const spacing = {
  xs: space(1), // 4
  sm: space(2), // 8
  md: space(3), // 12
  lg: space(4), // 16
  xl: space(6), // 24
  xxl: space(8), // 32
} as const;

export const typography = {
  title: { fontSize: 28, fontWeight: '700' as const, color: colors.text },
  heading: { fontSize: 20, fontWeight: '700' as const, color: colors.text },
  body: { fontSize: 16, fontWeight: '400' as const, color: colors.text },
  bodyStrong: { fontSize: 16, fontWeight: '600' as const, color: colors.text },
  small: { fontSize: 14, fontWeight: '400' as const, color: colors.textSecondary },
  caption: { fontSize: 12, fontWeight: '500' as const, color: colors.textMuted },
};

export const frame = {
  width: 390,
  height: 844,
} as const;

export const tokens = { colors, radius, spacing, space, typography, frame } as const;
export default tokens;
