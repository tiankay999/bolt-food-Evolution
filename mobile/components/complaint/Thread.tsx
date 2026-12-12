import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';
import type { ComplaintMessage } from '@/types/api';
import { formatClock } from '@/utils/time';

const WHO: Record<string, string> = { bot: 'Evolt Assistant', agent: 'Support agent', customer: 'Customer', system: '' };

/** The complaint conversation: customer, the rule-based bot, a support agent, and system notes (refunds). */
export function Thread({ messages, viewer }: { messages: ComplaintMessage[]; viewer: 'customer' | 'agent' }) {
  return (
    <View style={styles.list}>
      {messages.map((m) => {
        if (m.senderRole === 'system') {
          return (
            <View key={m.id} style={styles.system}>
              <Ionicons name="information-circle" size={16} color={colors.green} />
              <Text style={styles.systemText}>{m.text}</Text>
            </View>
          );
        }
        const mine = m.senderRole === viewer;
        return (
          <View key={m.id} style={[styles.wrap, mine ? styles.right : styles.left]}>
            {!mine && (
              <View style={styles.who}>
                {m.senderRole === 'bot' && <Ionicons name="sparkles" size={12} color={colors.textSecondary} />}
                <Text style={styles.whoText}>{viewer === 'agent' && m.senderRole === 'customer' ? 'Customer' : WHO[m.senderRole]}</Text>
              </View>
            )}
            <View style={[styles.bubble, mine ? styles.mine : m.senderRole === 'bot' ? styles.bot : styles.theirs]}>
              <Text style={[styles.text, mine && { color: colors.onGreen }]}>{m.text}</Text>
              <Text style={[styles.time, mine && { color: `${colors.onGreen}99` }]}>{formatClock(m.createdAt)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  wrap: { maxWidth: '85%', gap: 2 },
  left: { alignSelf: 'flex-start' },
  right: { alignSelf: 'flex-end' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: spacing.xs },
  whoText: { color: colors.textSecondary, fontSize: 12 },
  bubble: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.card, gap: 2 },
  mine: { backgroundColor: colors.green, borderBottomRightRadius: 4 },
  theirs: { backgroundColor: colors.card, borderBottomLeftRadius: 4 },
  bot: { backgroundColor: colors.elevated, borderBottomLeftRadius: 4 },
  text: { color: colors.text, fontSize: 15, lineHeight: 20 },
  time: { color: colors.textMuted, fontSize: 11, alignSelf: 'flex-end' },
  system: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
    alignSelf: 'stretch',
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: `${colors.green}14`,
  },
  systemText: { flex: 1, color: colors.text, fontSize: 14, lineHeight: 19 },
});
