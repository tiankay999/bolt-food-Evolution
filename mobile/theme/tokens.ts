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
  greenDark: '#2BA370',
  danger: '#F56565',
  warning: '#F2994A',
  star: '#FFC107',
} as const;

/** Corner radius for cards and buttons. */
export const radius = {
  card: 14,
  button: 14,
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

export const frame = {
  width: 390,
  height: 844,
} as const;

export const tokens = { colors, radius, spacing, space, frame } as const;
export default tokens;
