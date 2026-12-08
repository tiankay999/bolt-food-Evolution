import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { fetchOrders, runDemo, type DemoAction } from '@/api/orders';
import { AppText, Banner, Button, Card, Header, ListRow, OptionSheet, Screen } from '@/components';
import type { IconName } from '@/components';
import { useLoad } from '@/hooks/useLoad';
import { colors, spacing } from '@/theme/tokens';
import { formatClock } from '@/utils/time';

interface Control {
  key: string;
  action: DemoAction;
  body?: Record<string, unknown>;
  icon: IconName;
  title: string;
  subtitle: string;
}

const CONTROLS: Control[] = [
  {
    key: 'late',
    action: 'make-late',
    body: { minutes: 20 },
    icon: 'time-outline',
    title: 'Make the order late',
    subtitle: 'Kitchen or ride +20 min. Shows the orange banner; free cancel stays locked with its unlock time.',
  },
  {
    key: 'late-past',
    action: 'make-late',
    body: { minutes: 5, pastGrace: true },
    icon: 'hourglass-outline',
    title: 'Late past the 10-min grace',
    subtitle: 'Moves the promised time back so free cancel unlocks (FR-1.3).',
  },
  {
    key: 'branch',
    action: 'branch-change',
    icon: 'swap-horizontal',
    title: 'Trigger a branch change',
    subtitle: 'Opens the 3:00 accept/cancel window (FR-1.6). Before the food is ready only.',
  },
  {
    key: 'courier',
    action: 'assign-courier',
    icon: 'bicycle-outline',
    title: 'Assign a courier now',
    subtitle: 'Skips the planned dispatch time (FR-2.2). Goes to courier@demo.com first, so the courier app shows it.',
  },
  {
    key: 'arrive',
    action: 'arrive',
    icon: 'home-outline',
    title: 'Arrive at the door',
    subtitle: 'Food picked up and courier at your address: courier chat opens, address locks.',
  },
];

/** Profile → Demo controls: drive an active order for the class demo. */
export default function DemoScreen() {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const { data: orders, error, reload } = useLoad(
    async () => (await fetchOrders()).filter((o) => o.status !== 'delivered' && o.status !== 'cancelled'),
    [],
  );
  const order = orders?.find((o) => o.id === selectedId) ?? orders?.[0] ?? null;
  const name = (o: NonNullable<typeof order>) => (typeof o.restaurantId === 'object' ? o.restaurantId.name : 'Order');

  async function run(c: Control) {
    if (!order) return;
    setBusy(c.key);
    setNotice(null);
    try {
      const updated = await runDemo(order.id, c.action, c.body);
      setNotice({
        tone: 'success',
        text: `${c.title}: done. Status ${updated.status.replace('_', ' ')}${updated.eta ? `, ETA ${formatClock(updated.eta)}` : ''}.`,
      });
      await reload();
    } catch (err) {
      setNotice({ tone: 'danger', text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <Header title="Demo controls" />
      <AppText variant="small">
        For the class demo only. Each control changes the real order on the server, so the order screen updates live.
      </AppText>

      {error && <Banner tone="danger" title="Couldn't load your orders" message={error} actionLabel="Retry" onAction={reload} />}
      {!orders && !error && <ActivityIndicator color={colors.green} />}

      {orders && !order && (
        <Banner tone="warning" title="No active order" message="Place an order first, then come back here." />
      )}

      {order && (
        <>
          <Card padded={false}>
            <ListRow
              icon="receipt-outline"
              title={name(order)}
              subtitle={`${order.status.replace('_', ' ')} · placed ${formatClock(order.createdAt)}${orders!.length > 1 ? ' · tap to switch' : ''}`}
              onPress={orders!.length > 1 ? () => setPicker(true) : undefined}
            />
          </Card>

          {notice && <Banner tone={notice.tone} title={notice.text} />}

          <Card padded={false}>
            {CONTROLS.map((c) => (
              <ListRow
                key={c.key}
                icon={c.icon}
                title={c.title}
                subtitle={c.subtitle}
                disabled={busy !== null}
                chevron={false}
                right={busy === c.key ? <ActivityIndicator color={colors.green} /> : undefined}
                onPress={() => run(c)}
              />
            ))}
          </Card>

          <View style={styles.open}>
            <Button title="Open the order" icon="navigate" onPress={() => router.push(`/order/${order.id}`)} />
          </View>
        </>
      )}

      <OptionSheet
        visible={picker}
        title="Which order?"
        selectedKey={order?.id}
        options={(orders ?? []).map((o) => ({
          key: o.id,
          icon: 'receipt-outline',
          title: name(o),
          subtitle: `${o.status.replace('_', ' ')} · ${formatClock(o.createdAt)}`,
        }))}
        onSelect={setSelectedId}
        onClose={() => setPicker(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  open: { marginTop: spacing.sm },
});
