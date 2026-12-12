import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/client';
import { fetchOrders } from '@/api/orders';
import { AppText, Banner, FoodPhoto } from '@/components';
import { colors, radius, spacing } from '@/theme/tokens';
import type { Order } from '@/types/api';
import type { OrderStatus } from '@/types/domain';
import { formatMoney } from '@/utils/money';
import { reorder } from '@/utils/reorder';
import { formatClock, formatOrderDate } from '@/utils/time';

const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: 'Placed',
  accepted: 'Accepted',
  preparing: 'Preparing',
  ready: 'Ready for pick-up',
  picked_up: 'On the way',
  arriving: 'Arriving',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const isActive = (o: Order) => o.status !== 'delivered' && o.status !== 'cancelled';

type Row = { kind: 'header'; title: string } | { kind: 'order'; order: Order };

export default function OrdersScreen() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setOrders(await fetchOrders());
    } catch (err) {
      setError(errorMessage(err));
    }
  }, []);

  // Reload whenever the tab is opened, so a new order shows straight away.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const active = orders?.filter(isActive) ?? [];
  const past = orders?.filter((o) => !isActive(o)) ?? [];
  const rows: Row[] = [
    ...(active.length ? [{ kind: 'header', title: 'In progress' } as const, ...active.map((order) => ({ kind: 'order', order }) as const)] : []),
    ...(active.length && past.length ? [{ kind: 'header', title: 'Past orders' } as const] : []),
    ...past.map((order) => ({ kind: 'order', order }) as const),
  ];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <FlatList
        data={rows}
        keyExtractor={(r, i) => (r.kind === 'order' ? r.order.id : `h${i}`)}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              My orders
            </Text>
            {error && <Banner tone="danger" title="Couldn't load orders" message={error} actionLabel="Retry" onAction={load} />}
            {!orders && !error && <ActivityIndicator color={colors.green} style={styles.loading} />}
          </View>
        }
        ListEmptyComponent={orders ? <Empty /> : undefined}
        renderItem={({ item }) =>
          item.kind === 'header' ? (
            <AppText variant="caption" style={styles.section}>
              {item.title.toUpperCase()}
            </AppText>
          ) : (
            <OrderRow order={item.order} />
          )
        }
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
    </SafeAreaView>
  );
}

function OrderRow({ order }: { order: Order }) {
  const r = typeof order.restaurantId === 'object' ? order.restaurantId : null;
  const name = r?.name ?? 'Order';
  const active = isActive(order);
  const status = STATUS_LABEL[order.status];
  const when = active && order.eta ? `Arrives ~${formatClock(order.eta)}` : formatOrderDate(order.createdAt);

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => router.push(`/order/${order.id}`)}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${formatMoney(order.pricing.total)}, ${status}, ${when}`}
        style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}>
        <FoodPhoto uri={r?.photo} cuisine={r?.cuisine} style={styles.thumb} emojiSize={26} />
        <View style={styles.rowText}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.price}>{formatMoney(order.pricing.total)}</Text>
          <Text style={styles.meta} numberOfLines={1}>
            {when} ·{' '}
            <Text style={active ? styles.live : order.status === 'cancelled' ? styles.cancelled : undefined}>{status}</Text>
          </Text>
        </View>
      </Pressable>

      {active ? (
        <View style={styles.liveDot} accessibilityElementsHidden>
          <View style={styles.liveDotInner} />
        </View>
      ) : (
        <Pressable
          onPress={() => reorder(order)}
          accessibilityRole="button"
          accessibilityLabel={`Order again from ${name}`}
          hitSlop={8}
          style={({ pressed }) => [styles.again, pressed && styles.pressed]}>
          <Ionicons name="refresh" size={20} color={colors.text} />
        </Pressable>
      )}
    </View>
  );
}

function Empty() {
  return (
    <View style={styles.empty}>
      <Ionicons name="receipt-outline" size={44} color={colors.textMuted} />
      <AppText variant="bodyStrong">No orders yet</AppText>
      <AppText variant="small" style={styles.center}>
        When you order, it shows up here. Tap ↻ on a past order to order it again.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  list: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  header: { gap: spacing.lg, paddingTop: spacing.lg, marginBottom: spacing.sm },
  title: { color: colors.text, fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  loading: { marginTop: spacing.xl },
  section: { letterSpacing: 0.6, marginTop: spacing.lg, marginBottom: spacing.xs },

  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  pressed: { opacity: 0.7 },
  thumb: { width: 60, height: 60, borderRadius: 12 },
  rowText: { flex: 1, gap: 2 },
  name: { color: colors.text, fontSize: 16, fontWeight: '700' },
  price: { color: colors.text, fontSize: 14, fontWeight: '500' },
  meta: { color: colors.textSecondary, fontSize: 13 },
  live: { color: colors.green, fontWeight: '600' },
  cancelled: { color: colors.danger },
  again: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDot: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveDotInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green },

  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl * 2 },
  center: { textAlign: 'center' },
});
