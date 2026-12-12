import { Image } from 'expo-image';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { API_URL } from '@/api/config';
import { colors } from '@/theme/tokens';

/** Seeded photos are served by the API as relative paths (/static/food/…). */
export function photoUrl(uri?: string): string | undefined {
  if (!uri) return undefined;
  return uri.startsWith('/') ? `${API_URL}${uri}` : uri;
}

/** Emoji + tint per cuisine, used when an item has no photo. */
const PLACEHOLDERS: { match: RegExp; emoji: string; tint: string }[] = [
  { match: /chinese/i, emoji: '🥡', tint: '#3A1F1F' },
  { match: /chicken/i, emoji: '🍗', tint: '#3A2A14' },
  { match: /pizza/i, emoji: '🍕', tint: '#3A2414' },
  { match: /ghana|local/i, emoji: '🍲', tint: '#2E2A14' },
  { match: /student/i, emoji: '🍜', tint: '#14283A' },
  { match: /shawarma|grill/i, emoji: '🌯', tint: '#2A1F33' },
];

interface FoodPhotoProps {
  uri?: string;
  /** Picks the placeholder when there's no photo. */
  cuisine?: string;
  style?: StyleProp<ViewStyle>;
  emojiSize?: number;
}

/** A photo if the server has one, otherwise a tinted placeholder with a cuisine emoji. */
export function FoodPhoto({ uri, cuisine = '', style, emojiSize = 40 }: FoodPhotoProps) {
  const src = photoUrl(uri);
  if (src) {
    return (
      <Image
        source={{ uri: src }}
        style={[styles.base, style as object]}
        contentFit="cover"
        transition={150}
        cachePolicy="memory-disk"
        accessibilityIgnoresInvertColors
      />
    );
  }
  const p = PLACEHOLDERS.find((x) => x.match.test(cuisine)) ?? { emoji: '🍽️', tint: colors.elevated };
  return (
    <View style={[styles.base, styles.placeholder, { backgroundColor: p.tint }, style]} accessible={false}>
      <Text style={{ fontSize: emojiSize }}>{p.emoji}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: { backgroundColor: colors.elevated, overflow: 'hidden' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
});
