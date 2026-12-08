import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import type { CourierProfile } from '@/types/api';
import type { IconName } from '../Button';

const VEHICLE: Record<CourierProfile['vehicleType'], string> = {
  motorbike: 'Motorbike',
  bicycle: 'Bicycle',
  car: 'Car',
};

function RoundButton({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={4}
      style={({ pressed }) => [styles.round, disabled && styles.roundDisabled, pressed && { opacity: 0.7 }]}>
      <Ionicons name={icon} size={20} color={disabled ? colors.textMuted : colors.green} />
    </Pressable>
  );
}

/**
 * Courier photo/initials, rating, vehicle and plate, with call and chat buttons.
 * Fix #4: the rating sits on its own line and the plate badge wraps inside the card.
 */
export function CourierStrip({
  courier,
  onCall,
  onChat,
  onOpen,
  chatDisabled,
}: {
  courier: CourierProfile;
  onCall: () => void;
  onChat: () => void;
  /** Tap on the courier opens the full "Your courier" screen. */
  onOpen?: () => void;
  chatDisabled?: boolean;
}) {
  return (
    <View style={styles.card}>
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={`Your courier ${courier.firstName}, see details`}
        style={({ pressed }) => [styles.open, pressed && { opacity: 0.7 }]}>
        {courier.photo ? (
          <Image source={courier.photo} style={styles.avatar} accessibilityLabel={`Photo of ${courier.firstName}`} />
        ) : (
          <View style={[styles.avatar, styles.initials]}>
            <Text style={styles.initialsText}>{courier.firstName.slice(0, 2).toUpperCase()}</Text>
          </View>
        )}

        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {courier.firstName}
          </Text>
          <View style={styles.ratingRow}>
            <Ionicons name="star" size={13} color={colors.star} />
            <Text style={styles.meta} numberOfLines={1}>
              {courier.rating.toFixed(1)} · {courier.deliveries.toLocaleString()} deliveries
            </Text>
          </View>
          <Text style={styles.meta} numberOfLines={1}>
            {courier.vehicleModel} · {VEHICLE[courier.vehicleType]}
          </Text>
          <View style={styles.plate}>
            <Text style={styles.plateText} numberOfLines={1}>
              {courier.plate}
            </Text>
          </View>
        </View>
      </Pressable>

      <View style={styles.actions}>
        <RoundButton icon="call" label={`Call ${courier.firstName}`} onPress={onCall} />
        <RoundButton icon="chatbubble-ellipses" label={`Chat with ${courier.firstName}`} onPress={onChat} disabled={chatDisabled} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  open: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  initials: { backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  initialsText: { color: colors.onGreen, fontSize: 18, fontWeight: '700' },
  info: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: colors.text, fontSize: 17, fontWeight: '700' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  meta: { color: colors.textSecondary, fontSize: 13, flexShrink: 1 },
  plate: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    marginTop: 2,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.elevated,
    borderWidth: 1,
    borderColor: colors.textMuted,
  },
  plateText: { color: colors.text, fontSize: 12, fontWeight: '700', letterSpacing: 1, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: spacing.sm },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: `${colors.green}1F`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundDisabled: { backgroundColor: colors.elevated },
});
