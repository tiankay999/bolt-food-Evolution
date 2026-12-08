import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { fetchOrders } from '@/api/orders';
import { AppText, Banner, Card, ListRow, Screen } from '@/components';
import { colors, spacing } from '@/theme/tokens';
import type { Order } from '@/types/api';
import type { OrderStatus } from '@/types/domain';
import { formatMoney } from '@/utils/money';
import { formatClock } from '@/utils/time';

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

export default function OrdersScreen() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);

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

  return (
    <Screen title="Orders">
      {error && <Banner tone="danger" title="Couldn't load orders" message={error} actionLabel="Retry" onAction={load} />}
      {!orders && !error && <ActivityIndicator color={colors.green} />}

      {orders && orders.length === 0 && (
        <Card style={styles.empty}>
          <Ionicons name="receipt-outline" size={40} color={colors.textMuted} />
          <AppText variant="bodyStrong">No orders yet</AppText>
          <AppText variant="small" style={styles.center}>
            Your active and past orders will show here.
          </AppText>
        </Card>
      )}

      {active.length > 0 && <OrderGroup title="ACTIVE" orders={active} />}
      {past.length > 0 && <OrderGroup title="PAST" orders={past} />}
    </Screen>
  );
}

function OrderGroup({ title, orders }: { title: string; orders: Order[] }) {
  return (
    <View style={styles.group}>
      <AppText variant="caption" style={styles.caption}>
        {title}
      </AppText>
      <Card padded={false}>
        {orders.map((o) => {
          const name = typeof o.restaurantId === 'object' ? o.restaurantId.name : 'Order';
          const when = isActive(o) && o.eta ? `ETA ${formatClock(o.eta)}` : formatClock(o.createdAt);
          return (
            <ListRow
              key={o.id}
              icon={isActive(o) ? 'bicycle-outline' : 'receipt-outline'}
              iconColor={isActive(o) ? colors.green : undefined}
              title={name}
              subtitle={`${STATUS_LABEL[o.status]} · ${when}`}
              right={formatMoney(o.pricing.total)}
              onPress={() => router.push(`/order/${o.id}`)}
            />
          );
        })}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
  center: { textAlign: 'center' },
  group: { gap: spacing.sm },
  caption: { letterSpacing: 0.5 },
});
