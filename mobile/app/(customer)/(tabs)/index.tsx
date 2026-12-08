import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchRestaurants } from '@/api/catalog';
import { AddressPicker, AppText, Banner, Card, CartBar, FoodPhoto, ListRow, Rating } from '@/components';
import { useDeliveryAddress } from '@/hooks/useDeliveryAddress';
import { useLoad } from '@/hooks/useLoad';
import { useAuth } from '@/store/auth';
import { colors, radius, spacing } from '@/theme/tokens';
import type { RestaurantSummary } from '@/types/api';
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
  const {
    data: restaurants,
    error,
    reload: load,
  } = useLoad(() => fetchRestaurants(lat !== undefined && lng !== undefined ? { lat, lng } : undefined), [lat, lng]);

  if (!user) return null;
  const firstName = user.name.split(' ')[0];

  const header = (
    <View style={styles.header}>
      <View style={styles.headerBlock}>
        <AppText variant="small">Deliver to</AppText>
        <Card padded={false}>
          <ListRow
            icon="location-outline"
            title={address?.label ?? 'Add a delivery address'}
            subtitle={address?.landmark || undefined}
            onPress={() => setPicking(true)}
          />
        </Card>
      </View>

      <AppText variant="title">Hi {firstName}, hungry?</AppText>

      {user.allergies.length > 0 && (
        <Banner
          tone="danger"
          icon="warning-outline"
          title={`Allergy: ${allergenList(user.allergies)}`}
          message="We flag dishes that contain these and tell the restaurant on every order."
        />
      )}

      {error && <Banner tone="danger" title="Couldn't load restaurants" message={error} actionLabel="Retry" onAction={load} />}

      <AppText variant="heading">Restaurants near you</AppText>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <FlatList
        data={restaurants ?? []}
        keyExtractor={(r) => r.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          !restaurants && !error ? <ActivityIndicator color={colors.green} style={styles.loading} /> : undefined
        }
        renderItem={({ item }) => <RestaurantCard r={item} />}
        contentContainerStyle={styles.list}
        ItemSeparatorComponent={() => <View style={{ height: spacing.lg }} />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.green}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
          />
        }
      />
      <View style={styles.cartBar}>
        <CartBar inTabs />
      </View>
      <AddressPicker visible={picking} onClose={() => setPicking(false)} />
    </SafeAreaView>
  );
}

function RestaurantCard({ r }: { r: RestaurantSummary }) {
  return (
    <Card padded={false} onPress={() => router.push(`/restaurant/${r.id}`)} accessibilityLabel={`${r.name}, ${r.cuisine}`}>
      <FoodPhoto uri={r.photo} cuisine={r.cuisine} style={styles.photo} emojiSize={56} />
      <View style={styles.cardBody}>
        <View style={styles.titleRow}>
          <AppText variant="bodyStrong" style={styles.flex} numberOfLines={1}>
            {r.name}
          </AppText>
          <Rating value={r.rating} />
        </View>
        <AppText variant="small" numberOfLines={1}>
          {r.cuisine} · {r.branch.name}
        </AppText>
        <AppText variant="small" style={styles.meta}>
          {formatEtaRange(r.etaMinutes.min, r.etaMinutes.max)} · {formatMoney(r.deliveryFee)} delivery · {r.branch.distanceKm} km
        </AppText>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  list: { padding: spacing.lg, paddingBottom: spacing.xxl },
  header: { gap: spacing.lg, marginBottom: spacing.lg },
  headerBlock: { gap: spacing.sm },
  loading: { marginTop: spacing.xl },
  photo: { height: 140, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card },
  cardBody: { padding: spacing.lg, gap: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  meta: { color: colors.text },
  cartBar: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
});
