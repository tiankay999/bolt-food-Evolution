import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { API_URL } from '@/api/config';
import { fetchOrder, loadPin } from '@/api/orders';
import { getToken } from '@/api/token';
import { AppText, Banner, Button, Header, PinBoxes } from '@/components';
import { useLoad } from '@/hooks/useLoad';
import { useOrderRoom } from '@/hooks/useOrderRoom';
import { colors, radius, spacing } from '@/theme/tokens';
import { minutesAway } from '@/utils/courierStatus';
import { formatClock } from '@/utils/time';

/**
 * "Order arriving" (FR-3.1 / 3.3): how far away the courier is, the delivery PIN, and the
 * photo fallback. When delivered, shows how it was proven (and the photo, if one was taken).
 */
export default function OrderArrivingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [now, setNow] = useState(0);

  const { data, error, reload } = useLoad(
    async (signal) => {
      const [order, pin, token] = await Promise.all([fetchOrder(id, signal), loadPin(id), getToken()]);
      const receivedAt = Date.now();
      setNow(receivedAt);
      return { order, pin, token, receivedAt, offset: new Date(order.serverTime).getTime() - receivedAt };
    },
    [id],
  );
  useOrderRoom(id, { onUpdate: () => void reload() });
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(t);
  }, []);

  const order = data?.order;
  const mins = order && data ? minutesAway(order, now || data.receivedAt, data.offset) : null;
  const name = order?.courier?.firstName ?? 'your courier';
  const delivered = order?.status === 'delivered';

  const headline =
    mins === null ? 'Your courier is on the way' : mins === 0 ? `${name} is at your door` : `Courier is ${mins} min away`;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Header title="Order arriving" />
      </View>

      {!order || !data ? (
        error ? (
          <View style={styles.pad}>
            <Banner tone="danger" title="Couldn't load your order" message={error} actionLabel="Retry" onAction={reload} />
          </View>
        ) : (
          <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />
        )
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {delivered ? (
            <View style={styles.hero}>
              <View style={[styles.heroIcon, { backgroundColor: `${colors.green}1F` }]}>
                <Ionicons name="checkmark-circle" size={40} color={colors.green} />
              </View>
              <Text style={styles.headline}>Delivered. Enjoy your meal!</Text>
              <AppText variant="small" style={styles.center}>
                {order.deliveredWith === 'photo' ? 'Proven with a photo at your door' : 'Confirmed with your PIN'}
                {order.deliveredAt ? ` at ${formatClock(new Date(new Date(order.deliveredAt).getTime() - data.offset))}` : ''}.
              </AppText>
            </View>
          ) : (
            <View style={styles.hero}>
              <View style={styles.statusPill} accessibilityLiveRegion="polite">
                <View style={styles.statusDot} />
                <Text style={styles.statusText}>{headline}</Text>
              </View>
              <DeliveryBag />
              {order.courier && (
                <AppText variant="small" style={styles.center}>
                  {order.courier.firstName} · {order.courier.vehicleModel} · {order.courier.plate}
                </AppText>
              )}
            </View>
          )}

          {/* PIN (FR-3.1) */}
          {!delivered && order.status !== 'cancelled' && (
            <View style={styles.pinBlock}>
              <Text style={styles.headline} accessibilityRole="header">
                Share this PIN with your courier
              </Text>
              {data.pin ? (
                <PinBoxes value={data.pin} />
              ) : (
                <Banner
                  tone="warning"
                  title="PIN not on this phone"
                  message="The PIN is only shown on the phone that placed the order. Your courier can take a photo instead."
                />
              )}
              <Text style={styles.explain}>
                {name === 'your courier' ? 'The courier' : name} will enter this code on their phone to confirm your order has been
                delivered. It works once, so only share it when you have your food.
              </Text>
            </View>
          )}

          {!delivered && order.status !== 'cancelled' && (
            <View style={styles.or} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View style={styles.orLine} />
              <Text style={styles.orText}>OR</Text>
              <View style={styles.orLine} />
            </View>
          )}

          {/* Photo proof (FR-3.3) */}
          {(!delivered || order.deliveredWith === 'photo') && order.status !== 'cancelled' && (
            <View style={styles.photoCard}>
              <View style={styles.photoHead}>
                <View style={styles.photoIcon}>
                  <Ionicons name="camera-outline" size={22} color={colors.green} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.photoTitle}>Photo proof of delivery</Text>
                  <Text style={styles.photoText}>
                    {delivered
                      ? `${name} left your order and took this photo at your door.`
                      : 'If you’re not home, the courier takes a photo at your door as proof. You’ll see it here.'}
                  </Text>
                </View>
              </View>
              {delivered && order.proofPhotoUrl && (
                <Image
                  source={{ uri: `${API_URL}${order.proofPhotoUrl}`, headers: { Authorization: `Bearer ${data.token}` } }}
                  style={styles.photo}
                  contentFit="cover"
                  accessibilityLabel="Proof of delivery photo"
                />
              )}
            </View>
          )}

          {delivered && <Button title="Back to your order" variant="outline" onPress={() => router.back()} />}

          <Pressable
            onPress={() =>
              order.complaint && order.complaint.status !== 'resolved'
                ? router.push({ pathname: '/complaint/[id]', params: { id: order.complaint.id } })
                : router.push({ pathname: '/report/[orderId]', params: { orderId: id, missing: '1' } })
            }
            accessibilityRole="link"
            hitSlop={8}
            style={styles.report}>
            <Text style={styles.reportMuted}>Order not delivered? </Text>
            <Text style={styles.reportLink}>Report issue</Text>
          </Pressable>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

/** The green Evolt delivery bag in a glowing circle (design: Order arriving). */
function DeliveryBag() {
  return (
    <View style={styles.bagGlow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.bagRing}>
        <View style={styles.bagHandle} />
        <View style={styles.bagBody}>
          <Text style={styles.bagText}>EVOLT</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  pad: { padding: spacing.lg },
  content: { padding: spacing.lg, gap: spacing.xl },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  hero: { alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  heroIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  headline: { color: colors.text, fontSize: 24, fontWeight: '700', textAlign: 'center' },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: `${colors.green}1F`,
    borderWidth: 1,
    borderColor: `${colors.green}59`,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green },
  statusText: { color: colors.green, fontSize: 14, fontWeight: '600' },
  bagGlow: {
    width: 196,
    height: 196,
    borderRadius: 98,
    backgroundColor: `${colors.green}14`,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.md,
  },
  bagRing: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: '#0E2A1D',
    borderWidth: 2,
    borderColor: `${colors.green}80`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bagHandle: {
    width: 40,
    height: 26,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 5,
    borderBottomWidth: 0,
    borderColor: colors.green,
    marginBottom: -4,
  },
  bagBody: {
    width: 76,
    height: 66,
    borderRadius: 14,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bagText: { color: colors.bg, fontSize: 15, fontWeight: '900', letterSpacing: 1 },
  pinBlock: { gap: spacing.md },
  explain: { color: colors.textSecondary, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  or: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xxl },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.textMuted },
  orText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  photoCard: { backgroundColor: colors.card, borderRadius: radius.card, padding: spacing.lg, gap: spacing.md },
  photoHead: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  photoIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: `${colors.green}26`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  photoText: { color: colors.textSecondary, fontSize: 13, lineHeight: 18, marginTop: 2 },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.card, backgroundColor: colors.elevated },
  report: { flexDirection: 'row', justifyContent: 'center', paddingVertical: spacing.sm },
  reportMuted: { color: colors.textSecondary, fontSize: 14 },
  reportLink: { color: colors.green, fontSize: 14, fontWeight: '600' },
});
