import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, radius, spacing } from '@/theme/tokens';

/** Message box with optional quick-reply chips (shown while the bot handles the report). */
export function Composer({
  onSend,
  suggestions = [],
  placeholder = 'Message',
}: {
  onSend: (text: string) => Promise<boolean>;
  suggestions?: string[];
  placeholder?: string;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(value: string) {
    const body = value.trim();
    if (!body || busy) return;
    setBusy(true);
    const ok = await onSend(body);
    setBusy(false);
    if (ok) setText('');
  }

  return (
    <View style={styles.wrap}>
      {suggestions.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          {suggestions.map((s) => (
            <Pressable
              key={s}
              onPress={() => send(s)}
              disabled={busy}
              accessibilityRole="button"
              style={({ pressed }) => [styles.chip, pressed && { opacity: 0.7 }]}>
              <Text style={styles.chipText}>{s}</Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      <View style={styles.row}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          multiline
          maxLength={1000}
          accessibilityLabel={placeholder}
        />
        <Pressable
          onPress={() => send(text)}
          disabled={!text.trim() || busy}
          accessibilityRole="button"
          accessibilityLabel="Send"
          style={({ pressed }) => [styles.send, (!text.trim() || busy) && { opacity: 0.4 }, pressed && { opacity: 0.7 }]}>
          {busy ? <ActivityIndicator color={colors.onGreen} /> : <Ionicons name="send" size={18} color={colors.onGreen} />}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  chips: { gap: spacing.sm, paddingRight: spacing.lg },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.elevated,
  },
  chipText: { color: colors.text, fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    color: colors.text,
    fontSize: 16,
    backgroundColor: colors.card,
    borderRadius: 22,
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    paddingBottom: 12,
  },
  send: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
});
