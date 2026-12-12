import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/client';
import { fetchComplaint, refundComplaint, resolveComplaint, sendComplaintMessage } from '@/api/complaints';
import { AppText, AuthImage, Banner, Button, Card, Header, Money, StatusPill } from '@/components';
import { Composer } from '@/components/complaint/Composer';
import { STATUS_LABEL, STATUS_TONE } from '@/components/complaint/issueTypes';
import { StatusTracker } from '@/components/complaint/StatusTracker';
import { Thread } from '@/components/complaint/Thread';
import { useComplaintRoom } from '@/hooks/useComplaintRoom';
import { useLoad } from '@/hooks/useLoad';
import { colors, radius, spacing } from '@/theme/tokens';
import type { ComplaintDetail, ComplaintMessage } from '@/types/api';
import { confirm } from '@/utils/confirm';
import { formatMoney } from '@/utils/money';
import { formatClock } from '@/utils/time';

/** Agent view of one complaint: the evidence, the order, the conversation, and Refund + Resolve (FR-4.5 / 4.6). */
export default function AgentComplaintScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [incoming, setIncoming] = useState<ComplaintMessage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'refund' | 'resolve' | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);

  const { data: c, error: loadError, reload } = useLoad(async (signal) => {
    const complaint = await fetchComplaint(id, signal);
    setIncoming([]);
    return complaint;
  }, [id]);
  useComplaintRoom(id, () => void reload(), (m) => setIncoming((l) => (l.some((x) => x.id === m.id) ? l : [...l, m])));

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

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Header title="Report" />
      </View>

      {!c ? (
        loadError ? (
          <View style={styles.pad}>
            <Banner tone="danger" title="Couldn't load the report" message={loadError} actionLabel="Retry" onAction={reload} />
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
            onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}>
            <Card style={styles.block}>
              <View style={styles.head}>
                <View style={styles.flex}>
                  <Text style={styles.title}>{c.typeLabel}</Text>
                  <AppText variant="small">
                    {c.customer?.name} · {c.order.restaurant.name}
                  </AppText>
                </View>
                <StatusPill label={STATUS_LABEL[c.status]} tone={STATUS_TONE[c.status]} />
              </View>
              {c.escalationLabel && (
                <Text style={[styles.reason, (c.escalationReason === 'missing_order' || c.escalationReason === 'payment_dispute') && { color: colors.danger }]}>
                  Escalated: {c.escalationLabel}
                </Text>
              )}
              <StatusTracker timeline={c.timeline} status={c.status} />
            </Card>

            {/* Evidence */}
            <View style={styles.section}>
              <AppText variant="caption" style={styles.caption}>
                CUSTOMER&apos;S REPORT
              </AppText>
              <Card style={styles.block}>
                <Text style={styles.desc}>{c.description}</Text>
                {c.wholeOrderMissing && <Text style={styles.flag}>Customer says the whole order never arrived.</Text>}
                {c.photoUrls.length > 0 ? (
                  <View style={styles.photos}>
                    {c.photoUrls.map((p, i) => (
                      <Pressable key={p} onPress={() => setViewing(p)} accessibilityRole="imagebutton" accessibilityLabel={`Open photo ${i + 1}`}>
                        <AuthImage path={p} style={styles.photo} label={`Customer photo ${i + 1}`} />
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <AppText variant="small">No photos attached.</AppText>
                )}
              </Card>
            </View>

            {/* Order */}
            <View style={styles.section}>
              <AppText variant="caption" style={styles.caption}>
                ORDER
              </AppText>
              <Card style={styles.block}>
                {c.order.items.map((i) => (
                  <View key={i.name} style={styles.line}>
                    <Text style={styles.lineText}>
                      {i.quantity}× {i.name}
                    </Text>
                    <Money value={i.lineTotal} style={styles.small} />
                  </View>
                ))}
                <View style={styles.line}>
                  <Text style={styles.total}>Total paid</Text>
                  <Money value={c.order.total} />
                </View>
                <AppText variant="small">
                  {c.order.paymentLabel}
                  {c.order.deliveredAt
                    ? ` · delivered ${formatClock(c.order.deliveredAt)} with ${c.order.deliveredWith === 'photo' ? 'a proof photo' : 'the PIN'}`
                    : ''}
                </AppText>
                <AppText variant="small">
                  Refund goes to:{' '}
                  <Text style={styles.strong}>{c.refundMethod === 'credit' ? 'Evolt credit (customer’s choice)' : `${c.order.paymentLabel} (default)`}</Text>
                </AppText>
              </Card>
            </View>

            {c.resolution && c.resolution.refundAmount > 0 && (
              <Banner
                tone="success"
                title={`${formatMoney(c.resolution.refundAmount)} refunded`}
                message={c.resolution.refundMethod === 'credit' ? 'As Evolt credit' : `To ${c.order.paymentLabel}`}
              />
            )}

            {/* Actions */}
            {(c.canRefund || c.canResolve) && (
              <View style={styles.actions}>
                {c.canRefund && (
                  <Button title="Refund" icon="cash-outline" variant="outline" onPress={() => setSheet('refund')} style={styles.flex} />
                )}
                {c.canResolve && <Button title="Resolve" icon="checkmark-done" onPress={() => setSheet('resolve')} style={styles.flex} />}
              </View>
            )}

            <View style={styles.section}>
              <AppText variant="caption" style={styles.caption}>
                CONVERSATION
              </AppText>
              <Thread messages={messages} viewer="agent" />
            </View>
            {error && <Banner tone="danger" title={error} />}
          </ScrollView>

          {c.canMessage && c.status !== 'resolved' && (
            <View style={styles.composer}>
              <Composer onSend={send} placeholder="Reply to the customer" />
            </View>
          )}
        </KeyboardAvoidingView>
      )}

      {c && sheet === 'refund' && <RefundSheet complaint={c} onClose={() => setSheet(null)} onDone={reload} />}
      {c && sheet === 'resolve' && <ResolveSheet complaint={c} onClose={() => setSheet(null)} onDone={reload} />}

      <Modal visible={!!viewing} transparent animationType="fade" onRequestClose={() => setViewing(null)}>
        <Pressable style={styles.viewer} onPress={() => setViewing(null)} accessibilityLabel="Close photo">
          {viewing && <AuthImage path={viewing} style={styles.big} label="Customer photo" />}
        </Pressable>
      </Modal>
    </SafeAreaView>
  );
}

function Sheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>{title}</Text>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** Choose an amount: quick picks (full order, delivery fee, half) or a custom GH₵ amount. */
function RefundSheet({ complaint: c, onClose, onDone }: { complaint: ComplaintDetail; onClose: () => void; onDone: () => Promise<void> }) {
  const max = c.order.refundable;
  const picks = [
    { label: 'Full order', amount: max },
    { label: 'Half', amount: Math.round(max / 2 / 50) * 50 },
    { label: 'Delivery fee', amount: Math.min(c.order.deliveryFee, max) },
  ].filter((p) => p.amount > 0);
  const [cedis, setCedis] = useState((max / 100).toFixed(2));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amount = Math.round(Number(cedis.replace(',', '.')) * 100);
  const valid = Number.isFinite(amount) && amount >= 1 && amount <= max;
  const destination = c.refundMethod === 'credit' ? 'Evolt credit' : c.order.paymentLabel;

  async function submit() {
    if (!(await confirm('Issue refund?', `${formatMoney(amount)} to ${destination}. This can't be undone.`, 'Refund'))) return;
    setBusy(true);
    setError(null);
    try {
      await refundComplaint(c.id, amount);
      await onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Refund" onClose={onClose}>
      <AppText variant="small">
        Goes to {destination}
        {c.refundMethod === 'credit' ? ' (the customer chose credit)' : ' (original payment method)'}. Up to {formatMoney(max)}.
      </AppText>
      <View style={styles.picks}>
        {picks.map((p) => (
          <Pressable
            key={p.label}
            onPress={() => setCedis((p.amount / 100).toFixed(2))}
            accessibilityRole="button"
            style={[styles.pick, amount === p.amount && styles.pickOn]}>
            <Text style={styles.pickLabel}>{p.label}</Text>
            <Text style={styles.pickAmount}>{formatMoney(p.amount)}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.amountRow}>
        <Text style={styles.currency}>GH₵</Text>
        <TextInput
          value={cedis}
          onChangeText={setCedis}
          keyboardType="decimal-pad"
          style={styles.amountInput}
          accessibilityLabel="Refund amount in cedis"
        />
      </View>
      {!valid && <Text style={styles.err}>Enter an amount between GH₵0.01 and {formatMoney(max)}.</Text>}
      {error && <Banner tone="danger" title={error} />}
      <Button title={valid ? `Refund ${formatMoney(amount)}` : 'Refund'} onPress={submit} loading={busy} disabled={!valid} />
    </Sheet>
  );
}

function ResolveSheet({ complaint: c, onClose, onDone }: { complaint: ComplaintDetail; onClose: () => void; onDone: () => Promise<void> }) {
  const [note, setNote] = useState(
    c.refundedAt ? 'We’ve refunded you and shared your feedback with the restaurant. Sorry again.' : '',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = note.trim().length >= 5;

  async function submit() {
    if (!c.refundedAt && !(await confirm('Resolve without a refund?', 'The customer will see your note and the report closes.', 'Resolve'))) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await resolveComplaint(c.id, note.trim());
      await onDone();
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title="Resolve report" onClose={onClose}>
      <AppText variant="small">Your note is sent to the customer and closes the report.</AppText>
      <TextInput
        value={note}
        onChangeText={(t) => setNote(t.slice(0, 500))}
        placeholder="What did we decide, and what happens next?"
        placeholderTextColor={colors.textMuted}
        multiline
        style={styles.note}
        accessibilityLabel="Note for the customer"
      />
      <Text style={styles.counter}>{note.length}/500</Text>
      {error && <Banner tone="danger" title={error} />}
      <Button title="Resolve" icon="checkmark-done" onPress={submit} loading={busy} disabled={!valid} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  pad: { padding: spacing.lg },
  content: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  section: { gap: spacing.sm },
  caption: { letterSpacing: 0.5 },
  block: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  title: { color: colors.text, fontSize: 18, fontWeight: '700' },
  reason: { color: colors.warning, fontSize: 14, fontWeight: '600' },
  desc: { color: colors.text, fontSize: 15, lineHeight: 21 },
  flag: { color: colors.danger, fontSize: 14, fontWeight: '600' },
  photos: { flexDirection: 'row', gap: spacing.sm },
  photo: { width: 96, height: 96, borderRadius: radius.card, backgroundColor: colors.elevated },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  lineText: { flex: 1, color: colors.text, fontSize: 15 },
  small: { fontSize: 15 },
  total: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
  strong: { color: colors.text, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: spacing.sm },
  composer: { padding: spacing.md, paddingBottom: spacing.sm },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', alignItems: 'center', justifyContent: 'center' },
  big: { width: '100%', height: '75%' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.card * 1.5,
    borderTopRightRadius: radius.card * 1.5,
    padding: spacing.lg,
    gap: spacing.md,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.textMuted },
  sheetTitle: { color: colors.text, fontSize: 20, fontWeight: '700' },
  picks: { flexDirection: 'row', gap: spacing.sm },
  pick: { flex: 1, padding: spacing.md, borderRadius: radius.card, backgroundColor: colors.elevated, borderWidth: 1, borderColor: colors.elevated, gap: 2 },
  pickOn: { borderColor: colors.green },
  pickLabel: { color: colors.textSecondary, fontSize: 12 },
  pickAmount: { color: colors.text, fontSize: 15, fontWeight: '600' },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.elevated, borderRadius: radius.card, paddingHorizontal: spacing.md },
  currency: { color: colors.textSecondary, fontSize: 18 },
  amountInput: { flex: 1, color: colors.text, fontSize: 24, fontWeight: '700', paddingVertical: spacing.md, fontVariant: ['tabular-nums'] },
  err: { color: colors.warning, fontSize: 13 },
  note: { minHeight: 110, color: colors.text, fontSize: 16, backgroundColor: colors.elevated, borderRadius: radius.card, padding: spacing.md, textAlignVertical: 'top' },
  counter: { color: colors.textMuted, fontSize: 12, textAlign: 'right' },
});
