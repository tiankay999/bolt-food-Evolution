import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError, errorMessage } from '@/api/client';
import { confirmPickup, fetchCurrentDelivery, uploadProofPhoto, verifyDeliveryPin } from '@/api/staff';
import { AppText, Banner, Button, Card, PinKeypad, SignOutButton, StatusPill } from '@/components';
import { OrderMap } from '@/components/order/OrderMap';
import { useLoad } from '@/hooks/useLoad';
import { useOrderRoom } from '@/hooks/useOrderRoom';
import { useSocketEvent } from '@/hooks/useSocketEvent';
import { colors, radius, spacing } from '@/theme/tokens';
import type { CourierOrder } from '@/types/api';
import type { LatLng } from '@/types/domain';
import { confirm } from '@/utils/confirm';
import { formatClock } from '@/utils/time';

type StepState = 'done' | 'current' | 'todo';

/** Where the courier is in pickup → delivery. */
function stepsOf(o: CourierOrder): { title: string; detail: string; state: StepState }[] {
  const leg = o.tracking?.leg;
  const pickedUp = ['picked_up', 'arriving', 'delivered'].includes(o.status);
  const atDoor = leg === 'at_door' || o.status === 'delivered';
  const atBranch = pickedUp || leg === 'waiting';
  const state = (done: boolean, current: boolean): StepState => (done ? 'done' : current ? 'current' : 'todo');
  return [
    {
      title: `Go to ${o.restaurant.name}`,
      detail: o.branch.name,
      state: state(atBranch, leg === 'to_branch' || !leg),
    },
    {
      title: 'Pick up the order',
      detail: `${o.items.reduce((n, i) => n + i.quantity, 0)} items · ${o.status === 'ready' ? 'food is ready' : pickedUp ? 'collected' : 'kitchen is preparing'}`,
      state: state(pickedUp, atBranch && !pickedUp),
    },
    {
      title: `Deliver to ${o.customer.firstName}`,
      detail: o.address.label + (o.address.landmark ? ` · “${o.address.landmark}”` : ''),
      state: state(atDoor, pickedUp && !atDoor),
    },
    {
      title: 'Hand over',
      detail: 'Customer PIN, or a photo at the door',
      state: state(o.status === 'delivered', atDoor),
    },
  ];
}

/** Courier home: the assigned order with route, steps, PIN keypad and proof photo (FR-2.3, FR-3.2, FR-3.3). */
export default function CourierHome() {
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState<'pickup' | 'photo' | null>(null);
  const [keypad, setKeypad] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger' | 'warning'; text: string } | null>(null);
  const [live, setLive] = useState<{ courier?: LatLng; customer?: LatLng | null }>({});

  const { data, error, reload } = useLoad(async (signal) => {
    const d = await fetchCurrentDelivery(signal);
    setLive({});
    return d;
  }, []);
  const order = data?.order ?? null;

  // New assignments and status changes arrive on this courier's room; positions on the order room.
  useSocketEvent('order:update', () => void reload(), () => void reload());
  useOrderRoom(order?.id, {
    onUpdate: () => void reload(),
    onCourier: (courier) => setLive((l) => ({ ...l, courier })),
    onCustomerLocation: (customer) => setLive((l) => ({ ...l, customer })),
  });
  useEffect(() => {
    const t = setInterval(() => void reload(), 20_000);
    return () => clearInterval(t);
  }, [reload]);

  async function pickup() {
    if (!order) return;
    setBusy('pickup');
    setNotice(null);
    try {
      await confirmPickup(order.id);
      await reload();
    } catch (err) {
      setNotice({ tone: 'danger', text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  async function submitPin(pin: string): Promise<string | null> {
    if (!order) return null;
    try {
      await verifyDeliveryPin(order.id, pin);
      setKeypad(false);
      setNotice({ tone: 'success', text: `Delivered to ${order.customer.firstName}. PIN confirmed.` });
      await reload();
      return null;
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'pin_locked' || err.code === 'pin_used')) {
        setKeypad(false);
        setNotice({ tone: 'warning', text: err.message });
        await reload();
      }
      return errorMessage(err);
    }
  }

  async function takePhoto() {
    if (!order) return;
    const ok = await confirm(
      'Take a proof photo?',
      `Use this only if ${order.customer.firstName} can't give you the PIN. Photograph the order at the door so the address is visible.`,
      'Open camera',
    );
    if (!ok) return;
    setNotice(null);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setNotice({ tone: 'danger', text: 'Camera permission is needed for the proof photo. You can allow it in Settings.' });
      return;
    }
    const shot = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (shot.canceled || !shot.assets[0]) return;
    setBusy('photo');
    try {
      await uploadProofPhoto(order.id, shot.assets[0]);
      setNotice({ tone: 'success', text: 'Photo uploaded. The order is delivered.' });
      await reload();
    } catch (err) {
      setNotice({ tone: 'danger', text: errorMessage(err) });
    } finally {
      setBusy(null);
    }
  }

  const handover = order && (order.status === 'picked_up' || order.status === 'arriving');

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <AppText variant="small">{data ? `${data.courier.vehicleModel} · ${data.courier.plate}` : 'Courier'}</AppText>
          <AppText variant="title">{data ? `Hi ${data.courier.firstName}` : 'Deliveries'}</AppText>
        </View>
        <SignOutButton />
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
        {error && <Banner tone="danger" title="Couldn't load your delivery" message={error} actionLabel="Retry" onAction={reload} />}
        {notice && <Banner tone={notice.tone} title={notice.text} />}
        {!data && !error && <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />}

        {data && !order && (
          <Card style={styles.empty}>
            <Ionicons name="bicycle-outline" size={40} color={colors.textMuted} />
            <AppText variant="heading">No delivery right now</AppText>
            <AppText variant="small" style={styles.center}>
              New orders appear here as soon as you&apos;re assigned, timed so the food is ready when you arrive.
            </AppText>
          </Card>
        )}

        {order?.status === 'delivered' && (
          <Card style={styles.empty}>
            <Ionicons name="checkmark-circle" size={44} color={colors.green} />
            <AppText variant="heading">Delivered</AppText>
            <AppText variant="small" style={styles.center}>
              {order.customer.firstName} · {order.address.label}
              {order.deliveredAt ? ` · ${formatClock(order.deliveredAt)}` : ''}
              {'\n'}
              {order.deliveredWith === 'photo' ? 'Proven with a photo' : 'Confirmed with the customer PIN'}
            </AppText>
          </Card>
        )}

        {order?.status === 'cancelled' && <Banner tone="danger" title="This order was cancelled" message={order.cancelReason ?? undefined} />}

        {order && order.status !== 'delivered' && order.status !== 'cancelled' && (
          <>
            <StatusPill
              label={
                handover
                  ? order.tracking?.leg === 'at_door'
                    ? `At ${order.customer.firstName}'s door`
                    : `Delivering to ${order.customer.firstName}`
                  : order.status === 'ready'
                    ? 'Food is ready for pick-up'
                    : 'Heading to the restaurant'
              }
              tone={handover ? 'green' : 'warning'}
            />

            <OrderMap
              branch={order.branch}
              home={order.address}
              courier={live.courier ?? order.courierLocation}
              customer={live.customer !== undefined ? live.customer : order.customerLocation}
              leg={order.tracking?.leg}
            />

            {/* Steps */}
            <Card style={styles.steps}>
              {stepsOf(order).map((s, i) => (
                <View key={s.title} style={styles.step}>
                  <View
                    style={[
                      styles.stepDot,
                      s.state === 'done' && { backgroundColor: colors.green, borderColor: colors.green },
                      s.state === 'current' && { borderColor: colors.green },
                    ]}>
                    {s.state === 'done' ? (
                      <Ionicons name="checkmark" size={14} color={colors.onGreen} />
                    ) : (
                      <Text style={[styles.stepNum, s.state === 'current' && { color: colors.green }]}>{i + 1}</Text>
                    )}
                  </View>
                  <View style={styles.flex}>
                    <Text style={[styles.stepTitle, s.state === 'todo' && { color: colors.textMuted }]}>{s.title}</Text>
                    <Text style={styles.stepDetail}>{s.detail}</Text>
                  </View>
                </View>
              ))}
            </Card>

            {order.status === 'ready' && (
              <Button title="Confirm pick-up" icon="bag-check" onPress={pickup} loading={busy === 'pickup'} disabled={!order.canPickUp} />
            )}

            {handover && (
              <View style={styles.handover}>
                <Button
                  title="Enter customer PIN"
                  icon="keypad"
                  onPress={() => setKeypad(true)}
                  disabled={order.pin.locked || busy !== null}
                />
                {order.pin.locked && (
                  <AppText variant="small" style={{ color: colors.warning }}>
                    Too many wrong PINs: use a proof photo instead.
                  </AppText>
                )}
                <Button
                  title="Take proof photo"
                  icon="camera"
                  variant="outline"
                  onPress={takePhoto}
                  loading={busy === 'photo'}
                  disabled={!order.canUploadProof || busy !== null}
                />
                <Button
                  title={`Chat with ${order.customer.firstName}`}
                  icon="chatbubble-ellipses-outline"
                  variant="outline"
                  onPress={() =>
                    router.push({ pathname: '/courier/chat/[id]', params: { id: order.id, title: `Chat with ${order.customer.firstName}` } })
                  }
                />
              </View>
            )}

            {/* Order */}
            <Card style={styles.items}>
              <AppText variant="caption">ORDER · {order.restaurant.name.toUpperCase()}</AppText>
              {order.items.map((i) => (
                <Text key={i.id} style={styles.item}>
                  {i.quantity}× {i.name}
                </Text>
              ))}
              {!!order.specialInstructions && <AppText variant="small">“{order.specialInstructions}”</AppText>}
            </Card>
          </>
        )}
      </ScrollView>

      {order && handover && (
        <PinKeypad
          visible={keypad}
          customerName={order.customer.firstName}
          attemptsLeft={order.pin.attemptsLeft}
          onSubmit={submitPin}
          onClose={() => setKeypad(false)}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  content: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
  steps: { gap: spacing.lg },
  step: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNum: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  stepTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  stepDetail: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  handover: { gap: spacing.sm },
  items: { gap: spacing.sm, borderRadius: radius.card },
  item: { color: colors.text, fontSize: 15 },
});
