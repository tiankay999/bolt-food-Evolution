import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme/tokens';
import type { IconName } from './Button';
import { formatCountdown } from '@/utils/time';

interface Props {
  visible: boolean;
  name: string;
  /** The proxy number: the only number either side ever sees (NFR-S3). */
  maskedPhone: string;
  onClose: () => void;
}

/**
 * Mock in-app call (FR-6.4). The call goes "through" the masked proxy number, so the
 * customer and courier never see each other's real phone number. No real call is made.
 */
export function CallSheet({ visible, name, maskedPhone, onClose }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      {visible && <Call name={name} maskedPhone={maskedPhone} onClose={onClose} bottom={insets.bottom} top={insets.top} />}
    </Modal>
  );
}

function Call({ name, maskedPhone, onClose, bottom, top }: Omit<Props, 'visible'> & { bottom: number; top: number }) {
  const [seconds, setSeconds] = useState(-3); // "Calling…" for 3 s, then connected
  const [muted, setMuted] = useState(false);
  const [speaker, setSpeaker] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, []);

  const connected = seconds >= 0;

  return (
    <View style={[styles.screen, { paddingTop: top + spacing.xxl, paddingBottom: bottom + spacing.xl }]}>
      <View style={styles.top}>
        <View style={styles.avatar}>
          <Text style={styles.initials}>{name.slice(0, 2).toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.status} accessibilityLiveRegion="polite">
          {connected ? formatCountdown(seconds) : 'Calling…'}
        </Text>
        <View style={styles.privacy}>
          <Ionicons name="shield-checkmark" size={14} color={colors.green} />
          <Text style={styles.privacyText}>Via private number {maskedPhone}</Text>
        </View>
        <Text style={styles.demo}>Demo call: no real call is made.</Text>
      </View>

      <View style={styles.controls}>
        <Control icon={muted ? 'mic-off' : 'mic'} label={muted ? 'Unmute' : 'Mute'} active={muted} onPress={() => setMuted(!muted)} />
        <Control icon="volume-high" label="Speaker" active={speaker} onPress={() => setSpeaker(!speaker)} />
      </View>

      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="End call"
        style={({ pressed }) => [styles.end, pressed && { opacity: 0.8 }]}>
        <Ionicons name="call" size={30} color={colors.text} style={{ transform: [{ rotate: '135deg' }] }} />
      </Pressable>
    </View>
  );
}

function Control({ icon, label, active, onPress }: { icon: IconName; label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: active }}
      style={styles.control}>
      <View style={[styles.controlCircle, active && { backgroundColor: colors.text }]}>
        <Ionicons name={icon} size={24} color={active ? colors.bg : colors.text} />
      </View>
      <Text style={styles.controlLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0B0B0B', alignItems: 'center', justifyContent: 'space-between' },
  top: { alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  initials: { color: colors.onGreen, fontSize: 34, fontWeight: '700' },
  name: { color: colors.text, fontSize: 28, fontWeight: '700' },
  status: { color: colors.textSecondary, fontSize: 17, fontVariant: ['tabular-nums'] },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: spacing.sm },
  privacyText: { color: colors.textSecondary, fontSize: 14 },
  demo: { color: colors.textMuted, fontSize: 12 },
  controls: { flexDirection: 'row', gap: spacing.xxl },
  control: { alignItems: 'center', gap: spacing.sm },
  controlCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlLabel: { color: colors.textSecondary, fontSize: 13 },
  end: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
