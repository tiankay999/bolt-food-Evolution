import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/client';
import { fetchChat, fetchOrder, postChat } from '@/api/orders';
import { getSocket } from '@/api/socket';
import { Banner, Header } from '@/components';
import { useLoad } from '@/hooks/useLoad';
import { useOrderRoom } from '@/hooks/useOrderRoom';
import { colors, radius, spacing } from '@/theme/tokens';
import type { ChatMessage, ChatThread } from '@/types/api';
import { formatClock } from '@/utils/time';

/**
 * Order chat (FR-1.1 / 1.2): customer ↔ restaurant until the food is ready,
 * customer ↔ courier from pick-up until delivery. Messages are stored on the server
 * and arrive live over the socket.
 */
export default function ChatScreen() {
  const { id, thread: rawThread } = useLocalSearchParams<{ id: string; thread?: string }>();
  const thread: ChatThread = rawThread === 'courier' ? 'courier' : 'restaurant';
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [incoming, setIncoming] = useState<ChatMessage[]>([]);
  const list = useRef<FlatList<ChatMessage>>(null);

  const { data, error, reload } = useLoad(
    async (signal) => {
      const [chat, order] = await Promise.all([fetchChat(id, thread, signal), fetchOrder(id, signal)]);
      setIncoming([]); // history now includes them
      return { ...chat, order };
    },
    [id, thread],
  );

  useOrderRoom(id, {
    onUpdate: () => void reload(), // status changes can open or close the chat
    onChat: (t, message) => {
      if (t === thread) setIncoming((m) => (m.some((x) => x.id === message.id) ? m : [...m, message]));
    },
  });

  const known = new Set(data?.messages.map((m) => m.id));
  const messages = [...(data?.messages ?? []), ...incoming.filter((m) => !known.has(m.id))];
  const other = data
    ? thread === 'courier'
      ? (data.order.courier?.firstName ?? 'Courier')
      : data.order.restaurant.name
    : '';

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setSendError(null);
    try {
      const socket = getSocket();
      let message: ChatMessage;
      if (socket.connected) {
        const ack = await socket
          .timeout(8000)
          .emitWithAck('chat:send', { orderId: id, thread, text: body })
          .catch(() => ({ error: 'The message did not go through. Try again.' }));
        if ('error' in ack) throw new Error(ack.error);
        message = ack.message;
      } else {
        message = await postChat(id, thread, body);
      }
      setIncoming((m) => (m.some((x) => x.id === message.id) ? m : [...m, message]));
      setText('');
    } catch (err) {
      setSendError(errorMessage(err));
      void reload();
    } finally {
      setSending(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <Header title={other ? `Chat with ${other}` : 'Chat'} />
      </View>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {!data ? (
          error ? (
            <View style={styles.pad}>
              <Banner tone="danger" title="Couldn't load the chat" message={error} actionLabel="Retry" onAction={reload} />
            </View>
          ) : (
            <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />
          )
        ) : (
          <>
            <FlatList
              ref={list}
              data={messages}
              keyExtractor={(m) => m.id}
              contentContainerStyle={styles.list}
              onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
              ListEmptyComponent={
                <Text style={styles.empty}>
                  {thread === 'restaurant'
                    ? 'Ask the restaurant about your order, like a change to a dish.'
                    : 'Tell your courier where to find you.'}
                </Text>
              }
              renderItem={({ item }) => {
                const mine = item.senderRole === 'customer';
                return (
                  <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                    <Text style={[styles.text, mine && { color: colors.onGreen }]}>{item.text}</Text>
                    <Text style={[styles.time, mine && { color: `${colors.onGreen}99` }]}>
                      {formatClock(item.createdAt)}
                    </Text>
                  </View>
                );
              }}
            />

            {sendError && <Banner tone="danger" title={sendError} style={styles.notice} />}
            {data.canSend ? (
              <View style={styles.composer}>
                <TextInput
                  value={text}
                  onChangeText={setText}
                  placeholder="Message"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                  multiline
                  maxLength={1000}
                  accessibilityLabel="Message"
                />
                <Pressable
                  onPress={send}
                  disabled={!text.trim() || sending}
                  accessibilityRole="button"
                  accessibilityLabel="Send"
                  style={({ pressed }) => [styles.send, (!text.trim() || sending) && { opacity: 0.4 }, pressed && { opacity: 0.7 }]}>
                  {sending ? <ActivityIndicator color={colors.onGreen} /> : <Ionicons name="send" size={18} color={colors.onGreen} />}
                </Pressable>
              </View>
            ) : (
              <View style={styles.closed}>
                <Ionicons name="lock-closed-outline" size={16} color={colors.textMuted} />
                <Text style={styles.closedText}>{data.reason ?? 'This chat is closed.'}</Text>
              </View>
            )}
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  pad: { padding: spacing.lg },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  list: { padding: spacing.lg, gap: spacing.sm, flexGrow: 1 },
  empty: { color: colors.textMuted, fontSize: 14, textAlign: 'center', marginTop: spacing.xxl },
  bubble: { maxWidth: '80%', paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.card, gap: 2 },
  mine: { alignSelf: 'flex-end', backgroundColor: colors.green, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: colors.card, borderBottomLeftRadius: 4 },
  text: { color: colors.text, fontSize: 15 },
  time: { color: colors.textMuted, fontSize: 11, alignSelf: 'flex-end' },
  notice: { marginHorizontal: spacing.lg, marginBottom: spacing.sm },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, padding: spacing.md, backgroundColor: colors.card },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    color: colors.text,
    fontSize: 16,
    backgroundColor: colors.elevated,
    borderRadius: 22,
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    paddingBottom: 12,
  },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  closed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.lg },
  closedText: { color: colors.textMuted, fontSize: 14, flexShrink: 1, textAlign: 'center' },
});
