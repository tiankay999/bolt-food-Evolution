import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import type { IconName } from '../Button';
import type { MapPoints } from './routePoints';

/**
 * react-native-maps has no web version. On web we draw the same points on a plain
 * schematic, so the courier still visibly moves between the restaurant and home.
 */
export function OrderMap({ branch, home, courier, customer, height = 220 }: MapPoints & { height?: number }) {
  const pts = [branch, home, ...(courier ? [courier] : []), ...(customer ? [customer] : [])];
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const pos = (p: { lat: number; lng: number }) => ({
    left: `${10 + ((p.lng - minLng) / (maxLng - minLng || 1)) * 80}%` as const,
    top: `${10 + ((maxLat - p.lat) / (maxLat - minLat || 1)) * 80}%` as const,
  });

  const dot = (p: { lat: number; lng: number }, icon: IconName, color: string, key: string) => (
    <View key={key} style={[styles.pin, pos(p), { backgroundColor: color }]}>
      <Ionicons name={icon} size={14} color={colors.onGreen} />
    </View>
  );

  return (
    <View style={[styles.wrap, { height }]} accessibilityLabel="Route from the restaurant to you">
      {dot(branch, 'restaurant', colors.warning, 'b')}
      {dot(home, 'home', colors.text, 'h')}
      {customer && dot(customer, 'navigate', '#3B82F6', 'c')}
      {courier && dot(courier, 'bicycle', colors.green, 'k')}
      <Text style={styles.note}>Live map on the phone app</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.card, backgroundColor: colors.card, overflow: 'hidden' },
  pin: {
    position: 'absolute',
    width: 28,
    height: 28,
    marginLeft: -14,
    marginTop: -14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { position: 'absolute', bottom: spacing.sm, right: spacing.md, color: colors.textMuted, fontSize: 12 },
});
