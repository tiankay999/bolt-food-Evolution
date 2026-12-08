import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchRestaurant } from '@/api/catalog';
import { AppText, Banner, CartBar, FoodPhoto, Header, Money, Rating } from '@/components';
import { useDeliveryAddress } from '@/hooks/useDeliveryAddress';
import { useLoad } from '@/hooks/useLoad';
import { colors, radius, spacing } from '@/theme/tokens';
import type { MenuItem } from '@/types/api';
import { allergenList } from '@/utils/allergens';
import { formatMoney } from '@/utils/money';
import { formatEtaRange } from '@/utils/time';

export default function RestaurantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const address = useDeliveryAddress();

  const lat = address?.lat;
  const lng = address?.lng;
  const {
    data,
    error,
    reload: load,
  } = useLoad(() => fetchRestaurant(id, lat !== undefined && lng !== undefined ? { lat, lng } : undefined), [id, lat, lng]);

  // Group the menu by category, keeping the server's order.
  const sections = useMemo(() => {
    const groups = new Map<string, MenuItem[]>();
    for (const item of data?.menu ?? []) groups.set(item.category, [...(groups.get(item.category) ?? []), item]);
    return [...groups].map(([title, items]) => ({ title, data: items }));
  }, [data]);

  const r = data?.restaurant;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.headerBar}>
        <Header title={r?.name} />
      </View>

      {error && (
        <View style={styles.pad}>
          <Banner tone="danger" title="Couldn't load the menu" message={error} actionLabel="Retry" onAction={load} />
        </View>
      )}
      {!data && !error && <ActivityIndicator color={colors.green} style={styles.loading} />}

      {r && (
        <SectionList
          sections={sections}
          keyExtractor={(m) => m.id}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <View style={styles.hero}>
              <FoodPhoto uri={r.photo} cuisine={r.cuisine} style={styles.photo} emojiSize={72} />
              <View style={styles.heroText}>
                <AppText variant="title">{r.name}</AppText>
                <View style={styles.metaRow}>
                  <Rating value={r.rating} />
                  <AppText variant="small">· {r.cuisine}</AppText>
                </View>
                <AppText variant="small">
                  {r.branch.name} · {r.branch.distanceKm} km
                </AppText>
                <AppText variant="small" style={{ color: colors.text }}>
                  {formatEtaRange(r.etaMinutes.min, r.etaMinutes.max)} · {formatMoney(r.deliveryFee)} delivery
                </AppText>
              </View>
            </View>
          }
          renderSectionHeader={({ section }) => (
            <AppText variant="heading" style={styles.sectionTitle}>
              {section.title}
            </AppText>
          )}
          renderItem={({ item }) => <MenuRow item={item} cuisine={r.cuisine} />}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        />
      )}

      <CartBar />
    </SafeAreaView>
  );
}

function MenuRow({ item, cuisine }: { item: MenuItem; cuisine: string }) {
  const flagged = item.allergyWarnings.length > 0;
  return (
    <Pressable
      onPress={() => router.push(`/item/${item.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${formatMoney(item.basePrice)}${flagged ? `, contains ${allergenList(item.allergyWarnings)}` : ''}`}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}>
      <View style={styles.rowText}>
        <Text style={styles.rowName}>{item.name}</Text>
        {!!item.description && (
          <Text style={styles.rowDesc} numberOfLines={2}>
            {item.description}
          </Text>
        )}
        <Money value={item.basePrice} style={styles.rowPrice} />
        {flagged && (
          <View style={styles.allergyPill}>
            <Text style={styles.allergyText}>Contains {allergenList(item.allergyWarnings).toLowerCase()}</Text>
          </View>
        )}
      </View>
      <FoodPhoto uri={item.photo} cuisine={cuisine} style={styles.thumb} emojiSize={28} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  headerBar: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  pad: { padding: spacing.lg },
  loading: { marginTop: spacing.xxl },
  list: { padding: spacing.lg, paddingTop: 0, paddingBottom: spacing.xxl },
  hero: { gap: spacing.lg, marginBottom: spacing.sm },
  photo: { height: 160, borderRadius: radius.card },
  heroText: { gap: spacing.xs },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  sectionTitle: { marginTop: spacing.xl, marginBottom: spacing.md },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.card,
  },
  rowText: { flex: 1, gap: spacing.xs },
  rowName: { color: colors.text, fontSize: 16, fontWeight: '600' },
  rowDesc: { color: colors.textSecondary, fontSize: 13 },
  rowPrice: { fontSize: 15 },
  allergyPill: {
    alignSelf: 'flex-start',
    backgroundColor: `${colors.danger}26`,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  allergyText: { color: colors.danger, fontSize: 12, fontWeight: '600' },
  thumb: { width: 88, height: 88, borderRadius: radius.card },
});
