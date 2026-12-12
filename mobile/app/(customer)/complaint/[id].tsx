import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/client';
import { fetchComplaint, sendComplaintMessage, setRefundMethod } from '@/api/complaints';
import { AppText, AuthImage, Banner, Card, Header, Money, StatusPill } from '@/components';
import { Composer } from '@/components/complaint/Composer';
import { STATUS_LABEL, STATUS_TONE } from '@/components/complaint/issueTypes';
import { RefundMethodPicker } from '@/components/complaint/RefundMethodPicker';
import { StatusTracker } from '@/components/complaint/StatusTracker';
import { Thread } from '@/components/complaint/Thread';
import { useComplaintRoom } from '@/hooks/useComplaintRoom';
import { useLoad } from '@/hooks/useLoad';
import { colors, radius, spacing } from '@/theme/tokens';
import type { ComplaintMessage } from '@/types/api';
import type { RefundMethod } from '@/types/domain';
import { formatMoney } from '@/utils/money';
import { formatClock } from '@/utils/time';

/**
 * Complaint detail (FR-4.3 – 4.6): status tracker, the report and photos, where the refund goes,
 * and the conversation with the rule-based bot, then a support agent after escalation.
 */
export default function ComplaintScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [incoming, setIncoming] = useState<ComplaintMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [savingMethod, setSavingMethod] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  const { data: c, error: loadError, reload } = useLoad(async (signal) => {
    const complaint = await fetchComplaint(id, signal);
    setIncoming([]);
    return complaint;
  }, [id]);

  useComplaintRoom(id, () => void reload(), (m) => setIncoming((list) => (list.some((x) => x.id === m.id) ? list : [...list, m])));

  const known = new Set(c?.messages.map((m) => m.id));
  const messages = [...(c?.messages ?? []), ...incoming.filter((m) => !known.has(m.id))];

  async function send(text: string) {
    setError(null);
    try {
      await sendComplaintMessage(id, text);
      await reload();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    }
  }

  async function chooseMethod(method: RefundMethod) {
    setSavingMethod(true);
    setError(null);
    try {
      await setRefundMethod(id, method);
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSavingMethod(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Header title="Your report" />
      </View>

      {!c ? (
        loadError ? (
          <View style={styles.pad}>
            <Banner tone="danger" title="Couldn't load your report" message={loadError} actionLabel="Retry" onAction={reload} />
          </View>
        ) : (
          <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />
        )
      ) : (
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView
            ref={scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
            {/* Status */}
            <Card style={styles.statusCard}>
              <View style={styles.statusHead}>
                <View style={styles.flex}>
                  <Text style={styles.title}>{c.typeLabel}</Text>
                  <AppText variant="small">
                    {c.order.restaurant.name} · reported {formatClock(c.createdAt)}
                  </AppText>
                </View>
                <StatusPill label={STATUS_LABEL[c.status]} tone={STATUS_TONE[c.status]} />
              </View>
              <StatusTracker timeline={c.timeline} status={c.status} />
            </Card>

            {/* Outcome */}
            {c.resolution && c.resolution.refundAmount > 0 && (
              <Banner
                tone="success"
                title={`${formatMoney(c.resolution.refundAmount)} refunded`}
                message={c.resolution.refundMethod === 'credit' ? 'Added to your Evolt credit.' : `To ${c.order.paymentLabel}.`}
              />
            )}
            {c.escalated && c.status !== 'resolved' && (
              <Banner
                tone="warning"
                icon="person-circle-outline"
                title="A support agent is handling this"
                message={c.escalationLabel ?? undefined}
              />
            )}

            {/* The report */}
            <View style={styles.section}>
              <AppText variant="caption" style={styles.caption}>
                YOUR REPORT
              </AppText>
              <Card style={styles.report}>
                <Text style={styles.description}>{c.description}</Text>
                {c.wholeOrderMissing && <AppText variant="small">The whole order didn&apos;t arrive.</AppText>}
                {c.photoUrls.length > 0 && (
                  <View style={styles.photos}>
                    {c.photoUrls.map((p, i) => (
                      <AuthImage key={p} path={p} style={styles.photo} label={`Your photo ${i + 1}`} />
                    ))}
                  </View>
                )}
                <View style={styles.orderRow}>
                  <AppText variant="small" style={styles.flex}>
                    Order total · {c.order.paymentLabel}
                  </AppText>
                  <Money value={c.order.total} style={styles.money} />
                </View>
              </Card>
            </View>

            {/* Refund method (FR-4.6) */}
            {c.status !== 'resolved' && !c.refundedAt && (
              <View style={styles.section}>
                <AppText variant="caption" style={styles.caption}>
                  IF YOU GET A REFUND, SEND IT TO
                </AppText>
                <RefundMethodPicker
                  value={c.refundMethod}
                  paymentLabel={c.order.paymentLabel}
                  onChange={chooseMethod}
                  disabled={!c.canChangeRefundMethod}
                  busy={savingMethod}
                />
              </View>
            )}

            {/* Conversation (FR-4.4 / 4.5) */}
            <View style={styles.section}>
              <AppText variant="caption" style={styles.caption}>
                {c.escalated ? 'CONVERSATION' : 'BOLT ASSISTANT'}
              </AppText>
              <Thread messages={messages} viewer="customer" />
              {!c.escalated && c.status !== 'resolved' && c.botExchangesLeft > 0 && (
                <AppText variant="small" style={styles.center}>
                  A support agent joins if the assistant can&apos;t fix it within {c.botExchangesLeft} more{' '}
                  {c.botExchangesLeft === 1 ? 'reply' : 'replies'}.
                </AppText>
              )}
            </View>

            {error && <Banner tone="danger" title={error} />}
          </ScrollView>

          {c.canMessage ? (
            <View style={styles.composer}>
              <Composer onSend={send} suggestions={c.suggestions} placeholder={c.escalated ? 'Message support' : 'Reply to the assistant'} />
            </View>
          ) : (
            <Text style={styles.closed}>This report is resolved. Report a new issue from the order if something else went wrong.</Text>
          )}
        </KeyboardAvoidingView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  pad: { padding: spacing.lg },
  content: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  center: { textAlign: 'center' },
  section: { gap: spacing.sm },
  caption: { letterSpacing: 0.5 },
  statusCard: { gap: spacing.lg },
  statusHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { color: colors.text, fontSize: 18, fontWeight: '700' },
  report: { gap: spacing.md },
  description: { color: colors.text, fontSize: 15, lineHeight: 21 },
  photos: { flexDirection: 'row', gap: spacing.sm },
  photo: { width: 88, height: 88, borderRadius: radius.card, backgroundColor: colors.elevated },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  money: { fontSize: 15 },
  composer: { padding: spacing.md, paddingBottom: spacing.sm, backgroundColor: colors.bg },
  closed: { color: colors.textMuted, fontSize: 13, textAlign: 'center', padding: spacing.lg },
});
