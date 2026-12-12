import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchRestaurant } from '@/api/catalog';
import { Banner, CartBar, FoodPhoto, Header, Money, Rating } from '@/components';
import { useDeliveryAddress } from '@/hooks/useDeliveryAddress';
import { useLoad } from '@/hooks/useLoad';
import { colors, radius, spacing } from '@/theme/tokens';
import type { MenuItem } from '@/types/api';
import { allergenList } from '@/utils/allergens';
import { formatMoney } from '@/utils/money';
import { formatEtaRange } from '@/utils/time';

const HERO_HEIGHT = 230;

export default function RestaurantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const address = useDeliveryAddress();
  const insets = useSafeAreaInsets();
  const listRef = useRef<SectionList<MenuItem>>(null);
  const [activeSection, setActiveSection] = useState(0);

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

  const jumpTo = (index: number) => {
    setActiveSection(index);
    listRef.current?.scrollToLocation({ sectionIndex: index, itemIndex: 0, viewOffset: 56, animated: true });
  };

  if (!r) {
    return (
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <View style={styles.pad}>
          <Header />
        </View>
        {error && (
          <View style={styles.pad}>
            <Banner tone="danger" title="Couldn't load the menu" message={error} actionLabel="Retry" onAction={load} />
          </View>
        )}
        {!error && <ActivityIndicator color={colors.green} style={styles.loading} />}
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.safe}>
      <SectionList
        ref={listRef}
        sections={sections}
        keyExtractor={(m) => m.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={styles.list}
        onScrollToIndexFailed={() => {}}
        ListHeaderComponent={
          <View>
            <FoodPhoto uri={r.photo} cuisine={r.cuisine} style={styles.hero} emojiSize={80} />
            <View style={styles.info}>
              <Text style={styles.name} accessibilityRole="header">
                {r.name}
              </Text>
              <View style={styles.metaRow}>
                <Rating value={r.rating} />
                <Text style={styles.meta}>· {r.cuisine}</Text>
              </View>
              <View style={styles.facts}>
                <Fact icon="time-outline" label={formatEtaRange(r.etaMinutes.min, r.etaMinutes.max)} />
                <Fact icon="bicycle-outline" label={`${formatMoney(r.deliveryFee)} delivery`} />
                <Fact icon="location-outline" label={`${r.branch.distanceKm} km`} />
              </View>
              <Text style={styles.branch}>{r.branch.name} branch</Text>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {sections.map((s, i) => (
                <Pressable
                  key={s.title}
                  onPress={() => jumpTo(i)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: i === activeSection }}
                  style={[styles.chip, i === activeSection && styles.chipActive]}>
                  <Text style={[styles.chipText, i === activeSection && styles.chipTextActive]}>
                    {s.title} · {s.data.length}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        }
        renderSectionHeader={({ section }) => (
          <Text style={styles.sectionTitle} accessibilityRole="header">
            {section.title}
          </Text>
        )}
        renderItem={({ item }) => <MenuRow item={item} cuisine={r.cuisine} />}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />

      {/* Floating back button over the photo */}
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        accessibilityRole="button"
        accessibilityLabel="Back"
        hitSlop={8}
        style={[styles.back, { top: insets.top + spacing.sm }]}>
        <Ionicons name="chevron-back" size={22} color={colors.text} />
      </Pressable>

      <CartBar />
    </View>
  );
}

function Fact({ icon, label }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string }) {
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={15} color={colors.textSecondary} />
      <Text style={styles.factText}>{label}</Text>
    </View>
  );
}

function MenuRow({ item, cuisine }: { item: MenuItem; cuisine: string }) {
  const flagged = item.allergyWarnings.length > 0;
  return (
    <Pressable
      onPress={() => router.push(`/item/${item.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${item.name}, ${formatMoney(item.basePrice)}${flagged ? `, contains ${allergenList(item.allergyWarnings)}` : ''}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.rowText}>
        <Text style={styles.rowName}>{item.name}</Text>
        {!!item.description && (
          <Text style={styles.rowDesc} numberOfLines={2}>
            {item.description}
          </Text>
        )}
        <View style={styles.priceRow}>
          <Money value={item.basePrice} style={styles.rowPrice} />
          {item.ratingCount > 0 && <Rating value={item.rating} count={item.ratingCount} />}
        </View>
        {flagged && (
          <View style={styles.allergyPill}>
            <Ionicons name="warning" size={12} color={colors.danger} />
            <Text style={styles.allergyText}>Contains {allergenList(item.allergyWarnings).toLowerCase()}</Text>
          </View>
        )}
      </View>
      <View>
        <FoodPhoto uri={item.photo} cuisine={cuisine} style={styles.thumb} emojiSize={28} />
        <View style={styles.addBadge}>
          <Ionicons name="add" size={20} color={colors.onGreen} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: spacing.lg },
  loading: { marginTop: spacing.xxl },
  list: { paddingBottom: spacing.xxl },
  pressed: { opacity: 0.75 },

  hero: { height: HERO_HEIGHT, width: '100%' },
  back: {
    position: 'absolute',
    left: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#000000B3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { padding: spacing.lg, gap: spacing.sm },
  name: { color: colors.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  meta: { color: colors.textSecondary, fontSize: 14 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  factText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  branch: { color: colors.textMuted, fontSize: 13 },

  chips: { paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.sm },
  chip: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.card },
  chipActive: { backgroundColor: colors.text },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  chipTextActive: { color: colors.bg },

  sectionTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  separator: { height: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg },
  rowText: { flex: 1, gap: spacing.xs },
  rowName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  rowDesc: { color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowPrice: { fontSize: 15 },
  allergyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    backgroundColor: `${colors.danger}26`,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  allergyText: { color: colors.danger, fontSize: 12, fontWeight: '600' },
  thumb: { width: 104, height: 104, borderRadius: radius.card },
  addBadge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
