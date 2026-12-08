import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchOrder, loadPin } from '@/api/orders';
import { AppText, Banner, Card, Header, Money } from '@/components';
import { useLoad } from '@/hooks/useLoad';
import { colors, radius, spacing } from '@/theme/tokens';
import type { OrderStatus } from '@/types/domain';
import { allergenList } from '@/utils/allergens';
import { formatClock } from '@/utils/time';

const STEPS: { status: OrderStatus; label: string }[] = [
  { status: 'placed', label: 'Order placed' },
  { status: 'accepted', label: 'Restaurant accepted' },
  { status: 'preparing', label: 'Preparing your food' },
  { status: 'ready', label: 'Ready for pick-up' },
  { status: 'picked_up', label: 'Courier picked it up' },
  { status: 'arriving', label: 'Arriving' },
  { status: 'delivered', label: 'Delivered' },
];

/**
 * Basic tracking screen: status, ETA, delivery PIN and summary.
 * Live updates, map, courier, chat, change address and cancel come with FR-1/FR-2.
 */
export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [refreshing, setRefreshing] = useState(false);
  const { data, error, reload: load } = useLoad(async () => {
    const [order, pin] = await Promise.all([fetchOrder(id), loadPin(id)]);
    return { order, pin };
  }, [id]);
  const order = data?.order ?? null;
  const pin = data?.pin ?? null;

  const back = () => router.replace('/orders');

  if (!order) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.pad}>
          <Header title="Your order" onBack={back} />
        </View>
        {error ? (
          <View style={styles.pad}>
            <Banner tone="danger" title="Couldn't load your order" message={error} actionLabel="Retry" onAction={load} />
          </View>
        ) : (
          <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />
        )}
      </SafeAreaView>
    );
  }

  const restaurant = typeof order.restaurantId === 'object' ? order.restaurantId : null;
  const cancelled = order.status === 'cancelled';
  const currentStep = STEPS.findIndex((s) => s.status === order.status);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.headerBar}>
        <Header title="Your order" onBack={back} />
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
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
        }>
        {order.status === 'placed' && (
          <Banner tone="success" title="Order placed" message={`${restaurant?.name ?? 'The restaurant'} has your order.`} />
        )}
        {cancelled && <Banner tone="danger" title="Order cancelled" />}

        {/* ETA */}
        {!cancelled && order.status !== 'delivered' && order.eta && (
          <Card style={styles.eta}>
            <AppText variant="small">Estimated arrival</AppText>
            <Text style={styles.etaTime}>{formatClock(order.eta)}</Text>
            <AppText variant="small">{restaurant?.name}</AppText>
          </Card>
        )}

        {/* Delivery PIN (FR-3.1) */}
        {pin && !cancelled && order.status !== 'delivered' && (
          <Card style={styles.pinCard}>
            <View style={styles.flex}>
              <AppText variant="caption">DELIVERY PIN</AppText>
              <AppText variant="small">Give this to your courier at the door.</AppText>
            </View>
            <Text style={styles.pin} accessibilityLabel={`Delivery PIN ${pin.split('').join(' ')}`}>
              {pin}
            </Text>
          </Card>
        )}

        {/* Status steps */}
        {!cancelled && (
          <Card style={styles.steps}>
            {STEPS.map((s, i) => {
              const done = i < currentStep;
              const current = i === currentStep;
              return (
                <View key={s.status} style={styles.step}>
                  <Ionicons
                    name={done ? 'checkmark-circle' : current ? 'radio-button-on' : 'ellipse-outline'}
                    size={20}
                    color={done || current ? colors.green : colors.textMuted}
                  />
                  <Text style={[styles.stepLabel, (done || current) && { color: colors.text }, current && styles.bold]}>
                    {s.label}
                  </Text>
                </View>
              );
            })}
          </Card>
        )}

        {order.customerAllergies.length > 0 && (
          <Banner
            tone="warning"
            icon="warning-outline"
            title={`Restaurant notified: ${allergenList(order.customerAllergies)} allergy`}
          />
        )}

        {/* Summary */}
        <View style={styles.section}>
          <AppText variant="caption" style={styles.caption}>
            ORDER SUMMARY
          </AppText>
          <Card style={styles.summary}>
            {order.items.map((it) => (
              <View key={it.id} style={styles.row}>
                <Text style={styles.qty}>{it.quantity}×</Text>
                <View style={styles.flex}>
                  <Text style={styles.itemName}>{it.name}</Text>
                  {it.customizations.map((c) => (
                    <Text key={c.ingredient} style={styles.detail}>
                      {c.action === 'remove' ? 'No ' : '+ '}
                      {c.ingredient}
                    </Text>
                  ))}
                </View>
                <Money value={it.lineTotal} style={styles.small} />
              </View>
            ))}
            <View style={styles.rule} />
            <View style={styles.row}>
              <AppText variant="bodyStrong" style={styles.flex}>
                Total paid
              </AppText>
              <Money value={order.pricing.total} />
            </View>
            <AppText variant="small">{order.paymentMethod.label}</AppText>
          </Card>
        </View>

        <Card style={styles.section}>
          <AppText variant="caption">DELIVER TO</AppText>
          <AppText variant="bodyStrong">{order.address.label}</AppText>
          {!!order.address.landmark && <AppText variant="small">“{order.address.landmark}”</AppText>}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: spacing.lg },
  headerBar: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  content: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  caption: { letterSpacing: 0.5 },
  eta: { alignItems: 'center', gap: spacing.xs },
  etaTime: { color: colors.text, fontSize: 36, fontWeight: '700', fontVariant: ['tabular-nums'] },
  pinCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderColor: `${colors.green}59` },
  pin: {
    color: colors.green,
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 6,
    fontVariant: ['tabular-nums'],
    backgroundColor: `${colors.green}1F`,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.button,
    overflow: 'hidden',
  },
  steps: { gap: spacing.md },
  step: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  stepLabel: { color: colors.textMuted, fontSize: 15 },
  bold: { fontWeight: '700' },
  summary: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  qty: { color: colors.textSecondary, fontSize: 15, width: 28 },
  itemName: { color: colors.text, fontSize: 15, fontWeight: '500' },
  detail: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  small: { fontSize: 15 },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.elevated },
});
