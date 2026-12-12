import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchDishes, fetchRestaurants } from '@/api/catalog';
import { Banner, FoodPhoto, Rating } from '@/components';
import { CATEGORIES } from '@/constants/categories';
import { useDeliveryAddress } from '@/hooks/useDeliveryAddress';
import { useLoad } from '@/hooks/useLoad';
import { colors, radius, spacing } from '@/theme/tokens';
import type { DishResult, RestaurantSummary } from '@/types/api';
import { allergenList } from '@/utils/allergens';
import { formatMoney } from '@/utils/money';
import { formatEtaRange } from '@/utils/time';

type Tab = 'all' | 'restaurants' | 'dishes';
type Sort = 'recommended' | 'rating' | 'fastest' | 'fee';

const SORT_LABEL: Record<Sort, string> = {
  recommended: 'Sort',
  rating: 'Top rated',
  fastest: 'Fastest',
  fee: 'Lowest fee',
};
const SORT_ORDER: Sort[] = ['recommended', 'rating', 'fastest', 'fee'];

export default function SearchScreen() {
  const params = useLocalSearchParams<{ cuisine?: string }>();
  const address = useDeliveryAddress();

  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const [sort, setSort] = useState<Sort>('recommended');
  const [topRated, setTopRated] = useState(false);
  const [quick, setQuick] = useState(false);
  // The cuisine chip starts from Home's category tap and can be cleared here.
  const [cuisine, setCuisine] = useState<string | undefined>(params.cuisine);
  const [lastParam, setLastParam] = useState(params.cuisine);
  if (params.cuisine !== lastParam) {
    setLastParam(params.cuisine);
    setCuisine(params.cuisine);
  }

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const lat = address?.lat;
  const lng = address?.lng;
  const restaurants = useLoad(
    () => fetchRestaurants(lat !== undefined && lng !== undefined ? { lat, lng } : undefined),
    [lat, lng],
  );

  const searching = debounced.length > 0 || !!cuisine;
  const dishes = useLoad(
    (signal) => (searching ? fetchDishes({ q: debounced || undefined, cuisine, limit: 30 }, signal) : Promise.resolve([])),
    [debounced, cuisine, searching],
  );

  const matchedRestaurants = useMemo(() => {
    const q = debounced.toLowerCase();
    let list = (restaurants.data ?? []).filter(
      (r) =>
        (!cuisine || r.cuisine === cuisine) &&
        (!q || r.name.toLowerCase().includes(q) || r.cuisine.toLowerCase().includes(q) ||
          (dishes.data ?? []).some((d) => d.restaurant.id === r.id)),
    );
    if (topRated) list = list.filter((r) => r.rating >= 4.5);
    if (quick) list = list.filter((r) => r.etaMinutes.max <= 35);
    const sorted = [...list];
    if (sort === 'rating') sorted.sort((a, b) => b.rating - a.rating);
    if (sort === 'fastest') sorted.sort((a, b) => a.etaMinutes.min - b.etaMinutes.min);
    if (sort === 'fee') sorted.sort((a, b) => a.deliveryFee - b.deliveryFee);
    return sorted;
  }, [restaurants.data, dishes.data, debounced, cuisine, topRated, quick, sort]);

  const matchedDishes = useMemo(() => {
    let list = dishes.data ?? [];
    if (topRated) list = list.filter((d) => d.rating >= 4.5);
    if (sort === 'fee' || sort === 'fastest') return list;
    return sort === 'rating' ? [...list].sort((a, b) => b.rating - a.rating) : list;
  }, [dishes.data, topRated, sort]);

  const popular = useMemo(
    () => [...(restaurants.data ?? [])].sort((a, b) => b.rating - a.rating),
    [restaurants.data],
  );
  const cuisineLabel = CATEGORIES.find((c) => c.cuisine === cuisine)?.label ?? cuisine;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.top}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={20} color={colors.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search “jollof”"
            placeholderTextColor={colors.textSecondary}
            style={styles.input}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Search restaurants and dishes"
          />
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityRole="button" accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
            </Pressable>
          ) : (
            <Ionicons name="options-outline" size={20} color={colors.text} />
          )}
        </View>

        <View style={styles.tabs} accessibilityRole="tablist">
          {(['all', 'restaurants', 'dishes'] as Tab[]).map((t) => (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t }}
              style={[styles.tab, tab === t && styles.tabActive]}>
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t === 'all' ? 'All' : t === 'restaurants' ? 'Restaurants' : 'Dishes'}
              </Text>
            </Pressable>
          ))}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.bleed}>
          <Chip
            label={SORT_LABEL[sort]}
            icon="swap-vertical"
            active={sort !== 'recommended'}
            onPress={() => setSort(SORT_ORDER[(SORT_ORDER.indexOf(sort) + 1) % SORT_ORDER.length])}
          />
          <Chip label="Rating 4.5+" icon="star" active={topRated} onPress={() => setTopRated((v) => !v)} />
          <Chip label="Under 35 min" icon="time-outline" active={quick} onPress={() => setQuick((v) => !v)} />
          {cuisine && <Chip label={cuisineLabel ?? ''} icon="close" active onPress={() => setCuisine(undefined)} />}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {restaurants.error && (
          <Banner tone="danger" title="Couldn't load restaurants" message={restaurants.error} actionLabel="Retry" onAction={restaurants.reload} />
        )}

        {!searching ? (
          <>
            {tab !== 'dishes' && (
              <Section title="Popular places">
                {!restaurants.data && !restaurants.error && <ActivityIndicator color={colors.green} />}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow} style={styles.bleed}>
                  {popular.map((r) => (
                    <Pressable
                      key={r.id}
                      onPress={() => router.push(`/restaurant/${r.id}`)}
                      accessibilityRole="button"
                      accessibilityLabel={`${r.name}, rated ${r.rating.toFixed(1)}`}
                      style={({ pressed }) => [styles.place, pressed && styles.pressed]}>
                      <FoodPhoto uri={r.photo} cuisine={r.cuisine} style={styles.placePhoto} />
                      <Text style={styles.placeName} numberOfLines={2}>
                        {r.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              </Section>
            )}

            <Section title="Find some inspiration">
              <View style={styles.grid}>
                {CATEGORIES.map((c) => (
                  <Pressable
                    key={c.key}
                    onPress={() => setCuisine(c.cuisine)}
                    accessibilityRole="button"
                    accessibilityLabel={`${c.label} dishes`}
                    style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
                    <Text style={styles.tileLabel}>{c.label}</Text>
                    <FoodPhoto uri={c.photo} style={styles.tilePhoto} />
                  </Pressable>
                ))}
              </View>
            </Section>
          </>
        ) : (
          <>
            {tab !== 'dishes' && (
              <Section title={`Restaurants${matchedRestaurants.length ? ` · ${matchedRestaurants.length}` : ''}`}>
                {matchedRestaurants.length === 0 && restaurants.data && <Empty text="No restaurants match." />}
                {matchedRestaurants.map((r) => (
                  <RestaurantRow key={r.id} r={r} />
                ))}
              </Section>
            )}
            {tab !== 'restaurants' && (
              <Section title={`Dishes${matchedDishes.length ? ` · ${matchedDishes.length}` : ''}`}>
                {dishes.error && <Banner tone="danger" title="Couldn't search dishes" message={dishes.error} actionLabel="Retry" onAction={dishes.reload} />}
                {!dishes.data && !dishes.error && <ActivityIndicator color={colors.green} />}
                {dishes.data && matchedDishes.length === 0 && <Empty text={`No dishes match${debounced ? ` “${debounced}”` : ''}.`} />}
                {matchedDishes.map((d) => (
                  <DishRow key={d.id} dish={d} />
                ))}
              </Section>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Chip({ label, icon, active, onPress }: { label: string; icon: React.ComponentProps<typeof Ionicons>['name']; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && styles.chipActive]}>
      <Ionicons name={icon} size={14} color={active ? colors.bg : colors.text} />
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Empty({ text }: { text: string }) {
  return <Text style={styles.empty}>{text}</Text>;
}

function RestaurantRow({ r }: { r: RestaurantSummary }) {
  return (
    <Pressable
      onPress={() => router.push(`/restaurant/${r.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${r.name}, ${r.cuisine}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <FoodPhoto uri={r.photo} cuisine={r.cuisine} style={styles.rowPhoto} />
      <View style={styles.rowText}>
        <Text style={styles.rowName} numberOfLines={1}>
          {r.name}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {r.cuisine} · {formatEtaRange(r.etaMinutes.min, r.etaMinutes.max)}
        </Text>
        <View style={styles.rowLine}>
          <Rating value={r.rating} />
          <Text style={styles.rowMeta}>· {formatMoney(r.deliveryFee)} delivery</Text>
        </View>
      </View>
    </Pressable>
  );
}

function DishRow({ dish }: { dish: DishResult }) {
  const flagged = dish.allergyWarnings.length > 0;
  return (
    <Pressable
      onPress={() => router.push(`/item/${dish.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${dish.name} from ${dish.restaurant.name}, ${formatMoney(dish.basePrice)}`}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <FoodPhoto uri={dish.photo} cuisine={dish.restaurant.cuisine} style={styles.rowPhoto} />
      <View style={styles.rowText}>
        <Text style={styles.rowName} numberOfLines={1}>
          {dish.name}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {dish.restaurant.name}
        </Text>
        <Text style={styles.rowPrice}>{formatMoney(dish.basePrice)}</Text>
        {flagged && <Text style={styles.allergy}>Contains {allergenList(dish.allergyWarnings).toLowerCase()}</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  top: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.md },
  bleed: { marginHorizontal: -spacing.lg, flexGrow: 0 },
  pressed: { opacity: 0.75 },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.xl },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    height: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  input: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: 0 },

  tabs: { flexDirection: 'row', gap: spacing.sm },
  tab: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill },
  tabActive: { backgroundColor: colors.elevated },
  tabText: { color: colors.textSecondary, fontSize: 15, fontWeight: '600' },
  tabTextActive: { color: colors.text },

  chips: { paddingHorizontal: spacing.lg, gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.elevated,
  },
  chipActive: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  chipTextActive: { color: colors.bg },

  section: { gap: spacing.md },
  sectionTitle: { color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  hRow: { paddingHorizontal: spacing.lg, gap: spacing.md },

  place: { width: 92, gap: spacing.xs },
  placePhoto: { width: 92, height: 92, borderRadius: radius.card },
  placeName: { color: colors.text, fontSize: 13, fontWeight: '600' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: {
    width: '48%',
    flexGrow: 1,
    height: 96,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    overflow: 'hidden',
    padding: spacing.md,
  },
  tileLabel: { color: colors.text, fontSize: 16, fontWeight: '700', width: '60%' },
  tilePhoto: {
    position: 'absolute',
    right: -14,
    bottom: -14,
    width: 84,
    height: 84,
    borderRadius: 42,
    transform: [{ rotate: '-12deg' }],
  },

  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowPhoto: { width: 72, height: 72, borderRadius: radius.card },
  rowText: { flex: 1, gap: 2 },
  rowLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  rowName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  rowMeta: { color: colors.textSecondary, fontSize: 13 },
  rowPrice: { color: colors.text, fontSize: 14, fontWeight: '600' },
  allergy: { color: colors.danger, fontSize: 12, fontWeight: '600' },
  empty: { color: colors.textSecondary, fontSize: 14 },
});
