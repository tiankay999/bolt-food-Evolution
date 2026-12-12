import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchDishes, fetchRestaurants } from '@/api/catalog';
import { fetchOrders } from '@/api/orders';
import { AddressPicker, Banner, CartBar, FoodPhoto, Rating } from '@/components';
import { CATEGORIES } from '@/constants/categories';
import { useDeliveryAddress } from '@/hooks/useDeliveryAddress';
import { useLoad } from '@/hooks/useLoad';
import { useAuth } from '@/store/auth';
import { colors, radius, spacing } from '@/theme/tokens';
import type { DishResult, Order, RestaurantSummary } from '@/types/api';
import { allergenList } from '@/utils/allergens';
import { formatMoney } from '@/utils/money';
import { formatEtaRange } from '@/utils/time';

export default function HomeScreen() {
  const user = useAuth((s) => s.user);
  const address = useDeliveryAddress();
  const [refreshing, setRefreshing] = useState(false);
  const [picking, setPicking] = useState(false);

  const lat = address?.lat;
  const lng = address?.lng;
  const restaurants = useLoad(
    () => fetchRestaurants(lat !== undefined && lng !== undefined ? { lat, lng } : undefined),
    [lat, lng],
  );
  const dishes = useLoad((signal) => fetchDishes({ limit: 10 }, signal), []);
  const orders = useLoad(() => fetchOrders(), []);

  // A new order should show up under "Order again" when coming back to Home.
  const reloadOrders = orders.reload;
  useFocusEffect(
    useCallback(() => {
      reloadOrders();
    }, [reloadOrders]),
  );

  // One tile per restaurant the customer has had delivered, most recent first.
  const orderAgain = useMemo(() => {
    const seen = new Set<string>();
    const out: Exclude<Order['restaurantId'], string>[] = [];
    for (const o of orders.data ?? []) {
      const r = o.restaurantId;
      if (o.status !== 'delivered' || typeof r !== 'object' || seen.has(r.id)) continue;
      seen.add(r.id);
      out.push(r);
    }
    return out;
  }, [orders.data]);

  if (!user) return null;

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([restaurants.reload(), dishes.reload(), orders.reload()]);
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.green} onRefresh={refresh} />}>
        {/* Delivery address */}
        <Pressable
          onPress={() => setPicking(true)}
          accessibilityRole="button"
          accessibilityLabel={`Deliver to ${address?.label ?? 'no address yet'}. Change address`}
          style={({ pressed }) => [styles.addressRow, pressed && styles.pressed]}>
          <Ionicons name="location" size={22} color={colors.text} />
          <View style={styles.flex}>
            <View style={styles.addressLine}>
              <Text style={styles.addressLabel} numberOfLines={1}>
                {address?.label ?? 'Add a delivery address'}
              </Text>
              <Ionicons name="chevron-down" size={16} color={colors.text} />
            </View>
            <Text style={styles.addressCity} numberOfLines={1}>
              {address?.landmark || 'Accra'}
            </Text>
          </View>
        </Pressable>

        {/* Promo */}
        <View style={styles.promo}>
          <View style={styles.promoText}>
            <Text style={styles.promoTitle}>Hungry? It’s kind of a big deal.</Text>
            <Text style={styles.promoSub}>Free delivery on orders over GH¢100.</Text>
            {user.isStudent && <Text style={styles.promoTag}>Student 10% off · applied automatically</Text>}
          </View>
          <View style={styles.promoPhotos} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <FoodPhoto uri="/static/food/chicken-burger.jpg" style={[styles.promoPhoto, styles.promoPhotoA]} />
            <FoodPhoto uri="/static/food/jollof-chicken.jpg" style={[styles.promoPhoto, styles.promoPhotoB]} />
          </View>
        </View>

        {/* Search */}
        <Pressable
          onPress={() => router.push('/search')}
          accessibilityRole="search"
          accessibilityLabel="Search restaurants and dishes"
          style={({ pressed }) => [styles.search, pressed && styles.pressed]}>
          <Ionicons name="search" size={20} color={colors.textSecondary} />
          <Text style={styles.searchText}>Search restaurants and dishes</Text>
          <Ionicons name="options-outline" size={20} color={colors.text} />
        </Pressable>

        {user.allergies.length > 0 && (
          <Banner
            tone="danger"
            icon="warning-outline"
            title={`Allergy: ${allergenList(user.allergies)}`}
            message="We flag dishes that contain these and tell the restaurant on every order."
          />
        )}

        {/* Categories */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow} style={styles.bleed}>
          {CATEGORIES.map((c) => (
            <Pressable
              key={c.key}
              onPress={() => router.push({ pathname: '/search', params: { cuisine: c.cuisine } })}
              accessibilityRole="button"
              accessibilityLabel={`${c.label} restaurants`}
              style={({ pressed }) => [styles.category, pressed && styles.pressed]}>
              <FoodPhoto uri={c.photo} style={styles.categoryPhoto} />
              <Text style={styles.categoryLabel} numberOfLines={1}>
                {c.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Order again */}
        {orderAgain.length > 0 && (
          <Section title="Order again" onAll={() => router.push('/orders')}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow} style={styles.bleed}>
              {orderAgain.map((r) => (
                <Pressable
                  key={r.id}
                  onPress={() => router.push(`/restaurant/${r.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`Order again from ${r.name}`}
                  style={({ pressed }) => [styles.againTile, pressed && styles.pressed]}>
                  <FoodPhoto uri={r.photo} cuisine={r.cuisine} style={styles.againPhoto} />
                  <Text style={styles.tileName} numberOfLines={1}>
                    {r.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </Section>
        )}

        {/* Popular dishes */}
        <Section title="Popular dishes" onAll={() => router.push('/search')}>
          {dishes.error && (
            <Banner tone="danger" title="Couldn't load dishes" message={dishes.error} actionLabel="Retry" onAction={dishes.reload} />
          )}
          {!dishes.data && !dishes.error && <ActivityIndicator color={colors.green} />}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow} style={styles.bleed}>
            {(dishes.data ?? []).map((d) => (
              <DishCard key={d.id} dish={d} />
            ))}
          </ScrollView>
        </Section>

        {/* Restaurants */}
        <Section title="Restaurants near you">
          {restaurants.error && (
            <Banner
              tone="danger"
              title="Couldn't load restaurants"
              message={restaurants.error}
              actionLabel="Retry"
              onAction={restaurants.reload}
            />
          )}
          {!restaurants.data && !restaurants.error && <ActivityIndicator color={colors.green} />}
          <View style={styles.restaurantList}>
            {(restaurants.data ?? []).map((r) => (
              <RestaurantCard key={r.id} r={r} />
            ))}
          </View>
        </Section>
      </ScrollView>

      <View style={styles.cartBar}>
        <CartBar inTabs />
      </View>
      <AddressPicker visible={picking} onClose={() => setPicking(false)} />
    </SafeAreaView>
  );
}

function Section({ title, onAll, children }: { title: string; onAll?: () => void; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
        {onAll && (
          <Pressable onPress={onAll} hitSlop={8} accessibilityRole="button" accessibilityLabel={`See all: ${title}`} style={styles.allBtn}>
            <Text style={styles.allText}>All</Text>
            <Ionicons name="chevron-forward" size={14} color={colors.text} />
          </Pressable>
        )}
      </View>
      {children}
    </View>
  );
}

function DishCard({ dish }: { dish: DishResult }) {
  const flagged = dish.allergyWarnings.length > 0;
  return (
    <Pressable
      onPress={() => router.push(`/item/${dish.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${dish.name} from ${dish.restaurant.name}, ${formatMoney(dish.basePrice)}${flagged ? `, contains ${allergenList(dish.allergyWarnings)}` : ''}`}
      style={({ pressed }) => [styles.dish, pressed && styles.pressed]}>
      <View>
        <FoodPhoto uri={dish.photo} cuisine={dish.restaurant.cuisine} style={styles.dishPhoto} />
        {flagged && (
          <View style={styles.allergyTag}>
            <Ionicons name="warning" size={12} color="#fff" />
            <Text style={styles.allergyTagText}>{allergenList(dish.allergyWarnings)}</Text>
          </View>
        )}
      </View>
      <Text style={styles.tileName} numberOfLines={1}>
        {dish.name}
      </Text>
      <Text style={styles.dishMeta} numberOfLines={1}>
        {formatMoney(dish.basePrice)} · {dish.restaurant.name}
      </Text>
    </Pressable>
  );
}

function RestaurantCard({ r }: { r: RestaurantSummary }) {
  return (
    <Pressable
      onPress={() => router.push(`/restaurant/${r.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${r.name}, ${r.cuisine}, rated ${r.rating.toFixed(1)}, ${formatEtaRange(r.etaMinutes.min, r.etaMinutes.max)}`}
      style={({ pressed }) => [styles.restaurant, pressed && styles.pressed]}>
      <FoodPhoto uri={r.photo} cuisine={r.cuisine} style={styles.restaurantPhoto} emojiSize={56} />
      <View style={styles.etaPill}>
        <Text style={styles.etaText}>{formatEtaRange(r.etaMinutes.min, r.etaMinutes.max)}</Text>
      </View>
      <View style={styles.restaurantBody}>
        <View style={styles.titleRow}>
          <Text style={styles.restaurantName} numberOfLines={1}>
            {r.name}
          </Text>
          <Rating value={r.rating} />
        </View>
        <Text style={styles.restaurantMeta} numberOfLines={1}>
          {r.cuisine} · {formatMoney(r.deliveryFee)} delivery · {r.branch.distanceKm} km
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  bleed: { marginHorizontal: -spacing.lg },
  hRow: { paddingHorizontal: spacing.lg, gap: spacing.md },

  addressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  addressLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  addressLabel: { color: colors.text, fontSize: 17, fontWeight: '700', flexShrink: 1 },
  addressCity: { color: colors.textSecondary, fontSize: 13 },

  promo: {
    flexDirection: 'row',
    minHeight: 150,
    borderRadius: 20,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  promoText: { flex: 1, padding: spacing.lg, justifyContent: 'center', gap: spacing.sm },
  promoTitle: { color: colors.text, fontSize: 24, lineHeight: 28, fontWeight: '800', letterSpacing: -0.5 },
  promoSub: { color: colors.textSecondary, fontSize: 14 },
  promoTag: { color: colors.green, fontSize: 13, fontWeight: '600' },
  promoPhotos: { width: 130 },
  promoPhoto: { position: 'absolute', borderRadius: 16 },
  promoPhotoA: { width: 96, height: 96, top: 12, right: 12, transform: [{ rotate: '8deg' }] },
  promoPhotoB: { width: 84, height: 84, bottom: 10, right: 54, transform: [{ rotate: '-6deg' }] },

  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    height: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  searchText: { flex: 1, color: colors.textSecondary, fontSize: 16 },

  category: { width: 76, alignItems: 'center', gap: spacing.sm },
  categoryPhoto: { width: 68, height: 68, borderRadius: 34 },
  categoryLabel: { color: colors.text, fontSize: 13, fontWeight: '600' },

  section: { gap: spacing.md, marginTop: spacing.xs },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  allBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
  },
  allText: { color: colors.text, fontSize: 14, fontWeight: '600' },

  againTile: { width: 96, gap: spacing.xs },
  againPhoto: { width: 96, height: 96, borderRadius: radius.card },
  tileName: { color: colors.text, fontSize: 14, fontWeight: '600' },

  dish: { width: 168, gap: spacing.xs },
  dishPhoto: { width: 168, height: 120, borderRadius: radius.card },
  dishMeta: { color: colors.textSecondary, fontSize: 13 },
  allergyTag: {
    position: 'absolute',
    left: spacing.sm,
    top: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
  },
  allergyTagText: { color: '#fff', fontSize: 11, fontWeight: '700' },

  restaurantList: { gap: spacing.xl },
  restaurant: { gap: spacing.sm },
  restaurantPhoto: { height: 170, borderRadius: radius.card },
  etaPill: {
    position: 'absolute',
    right: spacing.sm,
    top: 170 - 36,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.bg,
  },
  etaText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  restaurantBody: { gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  restaurantName: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '700' },
  restaurantMeta: { color: colors.textSecondary, fontSize: 14 },

  cartBar: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
});
