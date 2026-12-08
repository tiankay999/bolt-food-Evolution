import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchOrder } from '@/api/orders';
import { Banner, Button, CallSheet, Header, StatusPill } from '@/components';
import { LiveLocationToggle } from '@/components/order/LiveLocationToggle';
import { useLoad } from '@/hooks/useLoad';
import { useOrderRoom } from '@/hooks/useOrderRoom';
import { colors, radius, spacing } from '@/theme/tokens';
import { courierStatus } from '@/utils/courierStatus';
import { notify } from '@/utils/confirm';

const VEHICLE_ICON = { motorbike: 'bicycle', bicycle: 'bicycle', car: 'car' } as const;
const VEHICLE_LABEL = { motorbike: 'Motorbike', bicycle: 'Bicycle', car: 'Car' } as const;

/**
 * "Your courier" (FR-6.4): first name, photo, rating, vehicle + plate and a masked number only.
 * Fix #4: rating sits on its own line above the vehicle card; the plate badge stays inside it.
 */
export default function YourCourierScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [calling, setCalling] = useState(false);
  const { data: order, error, reload } = useLoad((signal) => fetchOrder(id, signal), [id]);
  useOrderRoom(id, { onUpdate: () => void reload() });

  const courier = order?.courier ?? null;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Header title="Your courier" />
      </View>

      {!order ? (
        error ? (
          <View style={styles.pad}>
            <Banner tone="danger" title="Couldn't load your courier" message={error} actionLabel="Retry" onAction={reload} />
          </View>
        ) : (
          <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />
        )
      ) : !courier ? (
        <View style={styles.pad}>
          <Banner tone="warning" title="No courier yet" message="We'll show your courier here as soon as one is assigned." />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <StatusPill {...courierStatus(order)} />

          {/* Identity */}
          <View style={styles.identity}>
            {courier.photo ? (
              <Image source={courier.photo} style={styles.avatar} accessibilityLabel={`Photo of ${courier.firstName}`} />
            ) : (
              <View style={[styles.avatar, styles.initials]}>
                <Text style={styles.initialsText}>{courier.firstName.slice(0, 2).toUpperCase()}</Text>
              </View>
            )}
            <Text style={styles.name}>{courier.firstName}</Text>
            <View style={styles.rating}>
              <Ionicons name="star" size={15} color={colors.star} />
              <Text style={styles.ratingText}>
                {courier.rating.toFixed(1)} · {courier.deliveries.toLocaleString()} deliveries
              </Text>
            </View>
          </View>

          {/* Vehicle card */}
          <View style={styles.vehicle}>
            <View style={styles.vehicleIcon}>
              <Ionicons name={VEHICLE_ICON[courier.vehicleType]} size={24} color={colors.green} />
            </View>
            <View style={styles.vehicleText}>
              <Text style={styles.vehicleModel} numberOfLines={1}>
                {courier.vehicleModel}
              </Text>
              <Text style={styles.vehicleType}>{VEHICLE_LABEL[courier.vehicleType]}</Text>
            </View>
            <View style={styles.plate} accessibilityLabel={`Number plate ${courier.plate}`}>
              <Text style={styles.plateText} numberOfLines={1} adjustsFontSizeToFit>
                {courier.plate}
              </Text>
            </View>
          </View>

          {/* Call + chat */}
          <View style={styles.actions}>
            <Button title="Call" icon="call" variant="outline" onPress={() => setCalling(true)} style={styles.flex} />
            <Button
              title="Chat"
              icon="chatbubble-ellipses"
              onPress={() =>
                order.rules.chatCourier.allowed
                  ? router.push({ pathname: '/chat/[id]', params: { id, thread: 'courier', title: `Chat with ${courier.firstName}` } })
                  : notify('Chat opens at pick-up', order.rules.chatCourier.reason)
              }
              style={styles.flex}
            />
          </View>

          <View style={styles.privacy}>
            <Ionicons name="lock-closed" size={16} color={colors.textSecondary} />
            <Text style={styles.privacyText}>
              Your number is kept private. Calls and chats go through {courier.maskedPhone}, so {courier.firstName} never
              sees your real number, and you never see theirs.
            </Text>
          </View>

          {/* FR-2.4 */}
          {order.status !== 'delivered' && order.status !== 'cancelled' && (
            <LiveLocationToggle
              key={order.status === 'picked_up' || order.status === 'arriving' ? 'on' : 'off'}
              orderId={id}
              disabledReason={
                order.status === 'picked_up' || order.status === 'arriving'
                  ? undefined
                  : 'You can share your live location once your food is picked up.'
              }
            />
          )}

          <Pressable
            onPress={() =>
              order.rules.complain.allowed
                ? router.push({ pathname: '/report/[orderId]', params: { orderId: id, type: 'other' } })
                : notify('Report this rider', order.rules.complain.reason ?? 'You can report an issue once the order is delivered.')
            }
            accessibilityRole="link"
            hitSlop={8}
            style={styles.report}>
            <Ionicons name="flag-outline" size={16} color={colors.danger} />
            <Text style={styles.reportText}>Report this rider</Text>
          </Pressable>
        </ScrollView>
      )}

      {courier && (
        <CallSheet visible={calling} name={courier.firstName} maskedPhone={courier.maskedPhone} onClose={() => setCalling(false)} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  pad: { padding: spacing.lg },
  content: { padding: spacing.lg, gap: spacing.lg },
  flex: { flex: 1 },
  identity: { alignItems: 'center', gap: spacing.xs },
  avatar: { width: 96, height: 96, borderRadius: 48, marginBottom: spacing.sm },
  initials: { backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  initialsText: { color: colors.onGreen, fontSize: 34, fontWeight: '700' },
  name: { color: colors.text, fontSize: 26, fontWeight: '700' },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ratingText: { color: colors.textSecondary, fontSize: 15 },
  vehicle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  vehicleIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: `${colors.green}1F`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicleText: { flex: 1, minWidth: 0, gap: 2 },
  vehicleModel: { color: colors.text, fontSize: 16, fontWeight: '600' },
  vehicleType: { color: colors.textSecondary, fontSize: 13 },
  plate: {
    flexShrink: 1,
    maxWidth: '45%',
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.textMuted,
  },
  plateText: { color: colors.text, fontSize: 13, fontWeight: '700', letterSpacing: 1, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: spacing.sm },
  privacy: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start', paddingHorizontal: spacing.xs },
  privacyText: { flex: 1, color: colors.textSecondary, fontSize: 13, lineHeight: 18 },
  report: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: spacing.sm },
  reportText: { color: colors.danger, fontSize: 15, fontWeight: '600' },
});
