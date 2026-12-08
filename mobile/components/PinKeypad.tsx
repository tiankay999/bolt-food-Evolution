import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing } from '@/theme/tokens';
import { PinBoxes } from './PinBoxes';

interface Props {
  visible: boolean;
  customerName: string;
  attemptsLeft: number;
  /** Resolves to an error message, or null when the PIN was right. */
  onSubmit: (pin: string) => Promise<string | null>;
  onClose: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const;

/** Courier's "Enter customer PIN" keypad (FR-3.2). Submits on the 4th digit. */
export function PinKeypad({ visible, customerName, attemptsLeft, onSubmit, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function press(key: (typeof KEYS)[number]) {
    if (busy) return;
    setError(null);
    if (key === 'clear') return setPin('');
    if (key === 'back') return setPin((p) => p.slice(0, -1));
    const next = (pin + key).slice(0, 4);
    setPin(next);
    if (next.length === 4) {
      setBusy(true);
      const message = await onSubmit(next);
      setBusy(false);
      if (message) {
        setError(message);
        setPin('');
      }
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.handle} />
        <Text style={styles.title}>Enter customer PIN</Text>
        <Text style={styles.sub}>Ask {customerName} for the 4-digit PIN in their app.</Text>

        <PinBoxes value={pin} error={!!error} />
        <View style={styles.feedback}>
          {busy ? (
            <ActivityIndicator color={colors.green} />
          ) : error ? (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : (
            <Text style={styles.hint}>
              {attemptsLeft} {attemptsLeft === 1 ? 'try' : 'tries'} left
            </Text>
          )}
        </View>

        <View style={styles.grid}>
          {KEYS.map((k) => (
            <Pressable
              key={k}
              onPress={() => press(k)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={k === 'back' ? 'Delete' : k === 'clear' ? 'Clear' : k}
              style={({ pressed }) => [styles.key, pressed && { backgroundColor: colors.elevated }]}>
              {k === 'back' ? (
                <Ionicons name="backspace-outline" size={26} color={colors.text} />
              ) : (
                <Text style={k === 'clear' ? styles.keySmall : styles.keyText}>{k === 'clear' ? 'Clear' : k}</Text>
              )}
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.card * 1.5,
    borderTopRightRadius: radius.card * 1.5,
    padding: spacing.lg,
    gap: spacing.md,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.textMuted },
  title: { color: colors.text, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  sub: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },
  feedback: { minHeight: 22, alignItems: 'center', justifyContent: 'center' },
  error: { color: colors.danger, fontSize: 14, textAlign: 'center' },
  hint: { color: colors.textMuted, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  key: { width: '33.33%', height: 64, alignItems: 'center', justifyContent: 'center', borderRadius: radius.card },
  keyText: { color: colors.text, fontSize: 28, fontWeight: '500' },
  keySmall: { color: colors.textSecondary, fontSize: 16 },
});
