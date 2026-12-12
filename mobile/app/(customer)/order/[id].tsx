import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/client';
import { cancelOrder, changeAddress, decideBranchChange, fetchOrder, loadPin } from '@/api/orders';
import { AppText, Banner, CallSheet, Card, FoodPhoto, Header, ListRow, Money, OptionSheet, ProgressBar, type IconName } from '@/components';
import { BranchChangeModal } from '@/components/order/BranchChangeModal';
import { CourierStrip } from '@/components/order/CourierStrip';
import { LiveLocationToggle } from '@/components/order/LiveLocationToggle';
import { OrderMap } from '@/components/order/OrderMap';
import { useLoad } from '@/hooks/useLoad';
import { useOrderRoom } from '@/hooks/useOrderRoom';
import { useAuth } from '@/store/auth';
import { colors, radius, spacing } from '@/theme/tokens';
import type { LatLng, OrderStatus } from '@/types/domain';
import { allergenList } from '@/utils/allergens';
import { confirm, notify } from '@/utils/confirm';
import { formatMoney } from '@/utils/money';
import { formatClock } from '@/utils/time';

const STATUS_TEXT: Record<OrderStatus, string> = {
  placed: 'Waiting for the restaurant to accept',
  accepted: 'Restaurant accepted your order',
  preparing: 'Preparing your food',
  ready: 'Food is ready, courier on the way to pick it up',
  picked_up: 'Your courier is on the way',
  arriving: 'Your courier is almost there',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};
const FLOW: OrderStatus[] = ['placed', 'accepted', 'preparing', 'ready', 'picked_up', 'arriving', 'delivered'];

/** Pushed by the server between re-fetches: newer than the last GET. */
interface Live {
  eta?: string;
  lateMinutes?: number;
  courier?: LatLng;
}

/**
 * "Your order" (FR-1 / FR-2): late banner with the updated ETA, live map, courier strip,
 * and MANAGE YOUR ORDER rows whose state comes from the server's rules (fix #3).
 */
export default function OrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const savedAddresses = useAuth((s) => s.user?.savedAddresses ?? []);
  const [refreshing, setRefreshing] = useState(false);
  const [live, setLive] = useState<Live>({});
  const [myLocation, setMyLocation] = useState<LatLng | null>(null);
  const [addressSheet, setAddressSheet] = useState(false);
  const [calling, setCalling] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  const { data, error, reload } = useLoad(
    async (signal) => {
      const [order, pin] = await Promise.all([fetchOrder(id, signal), loadPin(id)]);
      const receivedAt = Date.now();
      setLive({}); // the fresh order already includes everything pushed so far
      setNow(receivedAt);
      // Server clock minus phone clock, so countdowns don't depend on the phone's time.
      return { order, pin, receivedAt, clockOffset: new Date(order.serverTime).getTime() - receivedAt };
    },
    [id],
  );
  const order = data?.order ?? null;

  // Live updates over Socket.IO, plus a slow poll in case the socket is down.
  useOrderRoom(id, {
    onUpdate: () => void reload(),
    onEta: (eta, lateMinutes) => setLive((l) => ({ ...l, eta, lateMinutes })),
    onCourier: (courier) => setLive((l) => ({ ...l, courier })),
  });
  useEffect(() => {
    const poll = setInterval(() => void reload(), 30_000);
    const clock = setInterval(() => setNow(Date.now()), 15_000);
    return () => {
      clearInterval(poll);
      clearInterval(clock);
    };
  }, [reload]);

  // Re-check the free-cancel rule the moment it unlocks.
  const unlocksAt = order?.rules.freeCancel.unlocksAt;
  const offset = data?.clockOffset ?? 0;
  useEffect(() => {
    if (!unlocksAt) return;
    const wait = new Date(unlocksAt).getTime() - offset - Date.now() + 1000;
    if (wait > 24 * 3600_000) return;
    const t = setTimeout(() => void reload(), Math.max(0, wait));
    return () => clearTimeout(t);
  }, [unlocksAt, offset, reload]);

  const back = () => router.replace('/orders');

  if (!order || !data) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.pad}>
          <Header title="Your order" onBack={back} />
        </View>
        {error ? (
          <View style={styles.pad}>
            <Banner tone="danger" title="Couldn't load your order" message={error} actionLabel="Retry" onAction={reload} />
          </View>
        ) : (
          <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />
        )}
      </SafeAreaView>
    );
  }

  const active = order.status !== 'delivered' && order.status !== 'cancelled';
  const eta = live.eta ?? order.eta;
  const late = live.lateMinutes ?? order.lateMinutes;
  const courierAt = order.courier ? (live.courier ?? order.courierLocation) : null;
  const deviceNow = now || data.receivedAt;
  /** Server time → phone time, so "in N min" is right even if the phone clock is off. */
  const local = (iso: string) => new Date(new Date(iso).getTime() - offset);
  const minsLeft = eta ? Math.max(0, Math.round((local(eta).getTime() - deviceNow) / 60_000)) : null;
  const step = FLOW.indexOf(order.status);
  const withCourier = order.status === 'picked_up' || order.status === 'arriving';

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setActionError(null);
    try {
      await fn();
      await reload();
    } catch (err) {
      setActionError(errorMessage(err));
      await reload(); // the rule may have changed: show the current state
    } finally {
      setBusy(null);
    }
  }

  const { freeCancel, changeAddress: addressRule, chatRestaurant, chatCourier } = order.rules;

  // Fix #3: free cancel only when the rule holds; otherwise when it unlocks, or why not.
  let cancelSubtitle = freeCancel.reason ?? '';
  if (freeCancel.allowed) {
    cancelSubtitle = `Free — order is past ETA. Full refund of ${formatMoney(order.pricing.total)}`;
  } else if (freeCancel.unlocksAt) {
    const unlock = local(freeCancel.unlocksAt);
    const mins = Math.max(1, Math.ceil((unlock.getTime() - deviceNow) / 60_000));
    cancelSubtitle = `Free cancel unlocks at ${formatClock(unlock)} (in ${mins} min), 10 min after your promised time`;
  }

  const addressOptions = savedAddresses
    .map((a, i) => ({ a, key: String(i) }))
    .filter(({ a }) => a.lat !== order.address.lat || a.lng !== order.address.lng);

  async function onCancel() {
    const ok = await confirm(
      'Cancel this order?',
      `You'll get a full refund of ${formatMoney(order!.pricing.total)} to ${order!.paymentMethod.label}.`,
      'Cancel order',
      true,
    );
    if (ok) await run('cancel', () => cancelOrder(id));
  }

  async function onPickAddress(key: string) {
    const address = savedAddresses[Number(key)];
    if (!address) return;
    const ok = await confirm('Change delivery address?', `Deliver to ${address.label} instead?`, 'Change');
    if (ok) await run('address', () => changeAddress(id, { ...address, landmark: address.landmark ?? '' }));
  }

  const openChat = (thread: 'restaurant' | 'courier') =>
    router.push({
      pathname: '/chat/[id]',
      params: {
        id,
        thread,
        title: `Chat with ${thread === 'courier' ? (order.courier?.firstName ?? 'your courier') : order.restaurant.name}`,
      },
    });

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
              await reload();
              setRefreshing(false);
            }}
          />
        }>
        {/* FR-1.5: delay banner with the updated ETA */}
        {active && late > 0 && eta && (
          <View style={styles.lateBanner} accessibilityRole="alert">
            <View style={styles.lateIcon}>
              <Ionicons name="alert" size={20} color={colors.bg} />
            </View>
            <View style={styles.flex}>
              <Text style={styles.lateTitle}>Running {late} min late</Text>
              <Text style={styles.lateText}>
                {freeCancel.allowed
                  ? 'You can cancel this order free of charge'
                  : freeCancel.unlocksAt
                    ? `Free cancel unlocks at ${formatClock(local(freeCancel.unlocksAt))}`
                    : 'Sorry for the wait.'}
              </Text>
              <Text style={styles.lateEta}>Updated ETA: {formatClock(local(eta))}</Text>
            </View>
          </View>
        )}

        {order.status === 'cancelled' && (
          <Banner
            tone="danger"
            title="Order cancelled"
            message={
              order.refund
                ? `${order.cancelReason ?? ''} ${formatMoney(order.refund.amount)} refunded to ${order.paymentMethod.label}.`.trim()
                : order.cancelReason
            }
          />
        )}
        {order.status === 'delivered' && (
          <Banner
            tone="success"
            title="Delivered. Enjoy your meal!"
            message={order.deliveredWith === 'photo' ? 'Your courier left a photo at your door.' : 'Confirmed with your PIN.'}
            actionLabel="Details"
            onAction={() => router.push({ pathname: '/arriving/[id]', params: { id } })}
          />
        )}
        {actionError && <Banner tone="danger" title={actionError} />}

        {/* FR-4: report an issue within 24 h of delivery, or follow the report */}
        {order.status === 'delivered' && (
          <Card padded={false}>
            {order.complaint ? (
              <ListRow
                icon="chatbox-ellipses-outline"
                title="Your report"
                subtitle={order.complaint.status === 'resolved' ? 'Resolved' : order.complaint.status === 'under_review' ? 'Under review by support' : 'Received'}
                onPress={() => router.push({ pathname: '/complaint/[id]', params: { id: order.complaint!.id } })}
              />
            ) : (
              <ListRow
                icon="alert-circle-outline"
                title="Report an issue"
                subtitle={order.rules.complain.allowed ? 'Missing or wrong item, late, cold food, or other' : order.rules.complain.reason}
                disabled={!order.rules.complain.allowed}
                onPress={() => router.push({ pathname: '/report/[orderId]', params: { orderId: id } })}
              />
            )}
          </Card>
        )}

        {/* ETA + status */}
        {active && (
          <View style={styles.etaBlock}>
            <AppText variant="small">{order.status === 'arriving' ? 'Arriving now' : 'Estimated arrival'}</AppText>
            <View style={styles.etaRow}>
              <Text style={styles.etaTime}>{eta ? formatClock(local(eta)) : '—'}</Text>
              {minsLeft !== null && <Text style={styles.etaIn}>in {minsLeft} min</Text>}
            </View>
            <AppText variant="bodyStrong">{STATUS_TEXT[order.status]}</AppText>
            <ProgressBar value={(step + 1) / FLOW.length} label="Order progress" />
            <AppText variant="small">
              {order.restaurant.name} · {order.branch.name}
            </AppText>
          </View>
        )}

        {/* Map (FR-2.3) */}
        {active && (
          <OrderMap
            branch={order.branch}
            home={order.address}
            courier={courierAt}
            leg={order.tracking?.leg}
            customer={myLocation}
          />
        )}

        {/* Courier (FR-2.3 / FR-6.4) */}
        {active && order.courier && (
          <CourierStrip
            courier={order.courier}
            chatDisabled={!chatCourier.allowed}
            onCall={() => setCalling(true)}
            onOpen={() => router.push({ pathname: '/rider/[id]', params: { id } })}
            onChat={() => (chatCourier.allowed ? openChat('courier') : notify('Chat not open yet', chatCourier.reason))}
          />
        )}
        {active && !order.courier && step < FLOW.indexOf('picked_up') && (
          <Card style={styles.dispatch}>
            <Ionicons name="bicycle-outline" size={22} color={colors.textSecondary} />
            <AppText variant="small" style={styles.flex}>
              {order.dispatchAt
                ? `We'll send a courier around ${formatClock(local(order.dispatchAt))} so they arrive as your food is ready.`
                : 'We will send a courier as your food gets ready.'}
            </AppText>
          </Card>
        )}

        {/* Courier near: the PIN and photo screen (FR-3) */}
        {withCourier && (
          <Card
            style={styles.arriving}
            onPress={() => router.push({ pathname: '/arriving/[id]', params: { id } })}
            accessibilityLabel="Your courier is arriving. Show the delivery PIN">
            <Ionicons name="keypad" size={22} color={colors.onGreen} />
            <View style={styles.flex}>
              <Text style={styles.arrivingTitle}>
                {order.status === 'arriving' ? 'Your courier is almost there' : 'Your food is on the way'}
              </Text>
              <Text style={styles.arrivingText}>Show your delivery PIN</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.onGreen} />
          </Card>
        )}

        {/* Delivery PIN (FR-3.1) */}
        {data.pin && active && !withCourier && (
          <Card style={styles.pinCard}>
            <View style={styles.flex}>
              <AppText variant="caption">DELIVERY PIN</AppText>
              <AppText variant="small">Give this to your courier at the door.</AppText>
            </View>
            <Text style={styles.pin} accessibilityLabel={`Delivery PIN ${data.pin.split('').join(' ')}`}>
              {data.pin}
            </Text>
          </Card>
        )}

        {/* FR-2.4 */}
        {withCourier && <LiveLocationToggle orderId={id} onLocation={setMyLocation} />}

        {/* MANAGE YOUR ORDER */}
        {active && (
          <View style={styles.section}>
            <AppText variant="caption" style={styles.caption}>
              MANAGE YOUR ORDER
            </AppText>
            <ManageRow
              icon="chatbubble-outline"
              title="Chat with restaurant"
              subtitle={chatRestaurant.allowed ? 'Ask about your order status' : chatRestaurant.reason}
              disabled={!chatRestaurant.allowed}
              onPress={() => openChat('restaurant')}
            />
            <ManageRow
              icon="location-outline"
              title="Change delivery address"
              subtitle={addressRule.allowed ? 'Courier hasn’t arrived yet' : addressRule.reason}
              disabled={!addressRule.allowed || busy !== null}
              busy={busy === 'address'}
              onPress={() =>
                addressOptions.length ? setAddressSheet(true) : notify('No other saved addresses', 'Add one in Account.')
              }
            />
            <ManageRow
              icon="close"
              title="Cancel order"
              subtitle={cancelSubtitle}
              destructive
              disabled={!freeCancel.allowed || busy !== null}
              busy={busy === 'cancel'}
              onPress={onCancel}
            />
          </View>
        )}

        {order.customerAllergies.length > 0 && active && (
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
            <View style={styles.restaurantRow}>
              <FoodPhoto uri={order.restaurant.photo} cuisine={order.restaurant.cuisine} style={styles.restaurantPhoto} emojiSize={22} />
              <View style={styles.flex}>
                <Text style={styles.itemName}>{order.restaurant.name}</Text>
                <AppText variant="small">{order.branch.name}</AppText>
              </View>
            </View>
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
            <View style={styles.totalRow}>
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

      {order.courier && (
        <CallSheet
          visible={calling}
          name={order.courier.firstName}
          maskedPhone={order.courier.maskedPhone}
          onClose={() => setCalling(false)}
        />
      )}

      <OptionSheet
        visible={addressSheet}
        title="Deliver to"
        options={addressOptions.map(({ a, key }) => ({
          key,
          icon: 'location-outline',
          title: a.label,
          subtitle: a.landmark || undefined,
        }))}
        onSelect={onPickAddress}
        onClose={() => setAddressSheet(false)}
        footnote="Only while your courier is more than 1 km away."
      />

      {order.branchChange && active && (
        <BranchChangeModal
          key={order.branchChange.expiresAt}
          change={order.branchChange}
          fromBranch={order.branch.name}
          deadline={data.receivedAt + order.branchChange.secondsLeft * 1000}
          busy={busy === 'accept' ? 'accept' : busy === 'decline' ? 'cancel' : null}
          onAccept={() => run('accept', () => decideBranchChange(id, 'accept'))}
          onCancel={() => run('decline', () => decideBranchChange(id, 'cancel'))}
          onExpire={() => setTimeout(() => void reload(), 4000)}
        />
      )}
    </SafeAreaView>
  );
}

/** One rounded card per action, with a tinted icon square (Figma "MANAGE YOUR ORDER"). */
function ManageRow({
  icon,
  title,
  subtitle,
  onPress,
  disabled,
  destructive,
  busy,
}: {
  icon: IconName;
  title: string;
  subtitle?: string;
  onPress: () => void;
  disabled?: boolean;
  destructive?: boolean;
  busy?: boolean;
}) {
  const tint = destructive ? colors.danger : colors.green;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      style={({ pressed }) => [styles.manage, disabled && styles.manageDisabled, pressed && styles.pressed]}>
      <View style={[styles.manageIcon, { backgroundColor: `${tint}26` }]}>
        <Ionicons name={icon} size={20} color={tint} />
      </View>
      <View style={styles.flex}>
        <Text style={[styles.manageTitle, destructive && { color: colors.danger }]}>{title}</Text>
        {!!subtitle && <Text style={styles.manageSub}>{subtitle}</Text>}
      </View>
      {busy ? <ActivityIndicator color={tint} /> : <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />}
    </Pressable>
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
  lateBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: '#2A1B0F',
    borderWidth: 1,
    borderColor: `${colors.warning}66`,
  },
  lateIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.warning,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lateTitle: { color: colors.warning, fontSize: 16, fontWeight: '700' },
  lateText: { color: colors.text, fontSize: 14, marginTop: 2 },
  lateEta: { color: colors.green, fontSize: 14, fontWeight: '600', marginTop: spacing.xs },
  pressed: { opacity: 0.75 },
  manage: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  manageDisabled: { opacity: 0.55 },
  manageIcon: { width: 40, height: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  manageTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  manageSub: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  restaurantRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  restaurantPhoto: { width: 44, height: 44, borderRadius: 10 },
  etaBlock: { gap: spacing.sm },
  etaRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  etaTime: { color: colors.text, fontSize: 36, fontWeight: '700', fontVariant: ['tabular-nums'] },
  etaIn: { color: colors.textSecondary, fontSize: 16 },
  arriving: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: colors.green },
  arrivingTitle: { color: colors.onGreen, fontSize: 16, fontWeight: '700' },
  arrivingText: { color: colors.onGreen, fontSize: 14, marginTop: 2 },
  dispatch: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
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
  summary: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  // Fix #6: spacing instead of a divider line before the total.
  totalRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xs },
  qty: { color: colors.textSecondary, fontSize: 15, width: 28 },
  itemName: { color: colors.text, fontSize: 15, fontWeight: '500' },
  detail: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  small: { fontSize: 15 },
});
