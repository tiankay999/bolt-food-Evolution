import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import type { OrderView } from '@/types/api';
import { formatClock, formatCountdown } from '@/utils/time';
import { Button } from '../Button';
import { ProgressBar } from '../ProgressBar';

const WINDOW_SECONDS = 180;

interface Props {
  change: NonNullable<OrderView['branchChange']>;
  fromBranch: string;
  /** Device time (ms) when the window closes, already corrected for the server clock. */
  deadline: number;
  busy: 'accept' | 'cancel' | null;
  onAccept: () => void;
  onCancel: () => void;
  /** Called once when the countdown reaches 0 (the server auto-cancels). */
  onExpire: () => void;
}

/** FR-1.6: the order moves to another branch; accept or cancel within 3:00, otherwise it is cancelled with a full refund. */
export function BranchChangeModal({ change, fromBranch, deadline, busy, onAccept, onCancel, onExpire }: Props) {
  const [left, setLeft] = useState(change.secondsLeft);

  useEffect(() => {
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        clearInterval(id);
        onExpire();
      }
    }, 250);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadline]);

  const expired = left <= 0;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => undefined}>
      <View style={styles.backdrop}>
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.iconWrap}>
            <Ionicons name="swap-horizontal" size={26} color={colors.warning} />
          </View>
          <Text style={styles.title}>Your order is moving to another branch</Text>
          <Text style={styles.body}>
            {fromBranch} can&apos;t make your order. {change.toBranch.name} can, with a new arrival time of{' '}
            <Text style={styles.strong}>{formatClock(change.newEta)}</Text>.
          </Text>

          <Text
            style={[styles.countdown, left <= 30 && { color: colors.danger }]}
            accessibilityLabel={`${Math.floor(left / 60)} minutes ${left % 60} seconds left to decide`}
            accessibilityLiveRegion="polite">
            {formatCountdown(left)}
          </Text>
          <ProgressBar value={left / WINDOW_SECONDS} label="Time left to decide" />
          <Text style={styles.small}>
            {expired
              ? 'Time is up. Your order is being cancelled with a full refund.'
              : 'If you don’t answer in time, the order is cancelled and refunded in full.'}
          </Text>

          <View style={styles.buttons}>
            <Button
              title="Cancel order"
              variant="danger"
              onPress={onCancel}
              loading={busy === 'cancel'}
              disabled={expired || busy !== null}
              style={styles.flex}
            />
            <Button
              title="Accept"
              onPress={onAccept}
              loading={busy === 'accept'}
              disabled={expired || busy !== null}
              style={styles.flex}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', padding: spacing.lg },
  sheet: { backgroundColor: colors.card, borderRadius: radius.card * 1.5, padding: spacing.xl, gap: spacing.md },
  iconWrap: {
    alignSelf: 'center',
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: `${colors.warning}1F`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: colors.text, fontSize: 20, fontWeight: '700', textAlign: 'center' },
  body: { color: colors.textSecondary, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  strong: { color: colors.text, fontWeight: '700' },
  countdown: {
    color: colors.warning,
    fontSize: 48,
    fontWeight: '800',
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  small: { color: colors.textMuted, fontSize: 13, textAlign: 'center' },
  buttons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  flex: { flex: 1 },
});
