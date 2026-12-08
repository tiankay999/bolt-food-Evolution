import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme/tokens';
import type { ComplaintDetail } from '@/types/api';
import { formatClock } from '@/utils/time';

/** received → under review → resolved (FR-4.3), with the time each step happened. */
export function StatusTracker({ timeline, status }: Pick<ComplaintDetail, 'timeline' | 'status'>) {
  const steps = [
    { key: 'received', label: 'Received', at: timeline.received, hint: 'We have your report' },
    { key: 'under_review', label: 'Under review', at: timeline.underReview, hint: 'A support agent is on it' },
    { key: 'resolved', label: 'Resolved', at: timeline.resolved, hint: 'Closed with a decision' },
  ];
  const current = steps.findIndex((s) => s.key === status);

  return (
    <View style={styles.row} accessibilityRole="progressbar" accessibilityLabel={`Report status: ${steps[current].label}`}>
      {steps.map((s, i) => {
        const done = i <= current;
        return (
          <View key={s.key} style={styles.step}>
            <View style={styles.markRow}>
              <View style={[styles.connector, i === 0 && styles.hidden, i <= current && styles.connectorOn]} />
              <View style={[styles.dot, done && styles.dotOn]}>
                {done ? (
                  <Ionicons name="checkmark" size={14} color={colors.onGreen} />
                ) : (
                  <Text style={styles.num}>{i + 1}</Text>
                )}
              </View>
              <View style={[styles.connector, i === steps.length - 1 && styles.hidden, i < current && styles.connectorOn]} />
            </View>
            <Text style={[styles.label, !done && { color: colors.textMuted }]}>{s.label}</Text>
            <Text style={styles.time}>{s.at ? formatClock(s.at) : i === current + 1 ? s.hint : ' '}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: 4 },
  markRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
  connector: { flex: 1, height: 2, backgroundColor: colors.elevated },
  connectorOn: { backgroundColor: colors.green },
  hidden: { opacity: 0 },
  dot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotOn: { backgroundColor: colors.green, borderColor: colors.green },
  num: { color: colors.textMuted, fontSize: 12, fontWeight: '700' },
  label: { color: colors.text, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  time: { color: colors.textSecondary, fontSize: 11, textAlign: 'center', paddingHorizontal: 2 },
});
