import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { submitComplaint } from '@/api/complaints';
import { fetchOrder } from '@/api/orders';
import type { PickedImage } from '@/api/upload';
import { AppText, Banner, Button, FoodPhoto, Header, Money, Screen } from '@/components';
import { ISSUE_TYPES } from '@/components/complaint/issueTypes';
import { useLoad } from '@/hooks/useLoad';
import { colors, radius, spacing } from '@/theme/tokens';
import type { ComplaintType } from '@/types/domain';
import { confirm } from '@/utils/confirm';
import { formatClock } from '@/utils/time';

/** "today at 1:42 PM" / "tomorrow at 1:42 PM" (the 24 h window ends at most a day away). */
function formatDeadline(iso: string) {
  const d = new Date(iso);
  const sameDay = d.toDateString() === new Date().toDateString();
  return `${sameDay ? 'today' : 'tomorrow'} at ${formatClock(d)}`;
}

const MAX_PHOTOS = 3;
const MIN_TEXT = 10;
const MAX_TEXT = 500;

/**
 * "Report an issue" (FR-4.1 / 4.2): order card, the five issue types (Other included, fix #2),
 * up to 3 photos, a description with a counter, Submit.
 * Opened with ?missing=1 from "Order not delivered?" to preselect a missing order, or ?type=… to preselect a type.
 */
export default function ReportIssueScreen() {
  const { orderId, missing, type: preset } = useLocalSearchParams<{ orderId: string; missing?: string; type?: string }>();
  const [type, setType] = useState<ComplaintType | null>(
    missing ? 'missing_item' : (ISSUE_TYPES.find((t) => t.type === preset)?.type ?? null),
  );
  const [wholeOrder, setWholeOrder] = useState(!!missing);
  const [photos, setPhotos] = useState<PickedImage[]>([]);
  const [text, setText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: order, error: loadError, reload } = useLoad((signal) => fetchOrder(orderId, signal), [orderId]);

  const rule = order?.rules.complain;
  const open = order?.complaint && order.complaint.status !== 'resolved' ? order.complaint : null;
  const trimmed = text.trim();
  const canSubmit = !!type && trimmed.length >= MIN_TEXT && !!rule?.allowed && !open && !submitting;

  async function addPhotos(source: 'camera' | 'library') {
    setError(null);
    const left = MAX_PHOTOS - photos.length;
    if (left <= 0) return;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return setError('Camera permission is needed to take a photo. You can allow it in Settings.');
    }
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.6,
            allowsMultipleSelection: true,
            selectionLimit: left,
          });
    if (result.canceled) return;
    setPhotos((p) => [...p, ...result.assets.map((a) => ({ uri: a.uri, mimeType: a.mimeType, fileName: a.fileName }))].slice(0, MAX_PHOTOS));
  }

  async function submit() {
    if (!type || !order) return;
    setSubmitting(true);
    setError(null);
    try {
      const complaint = await submitComplaint({ orderId, type, description: trimmed, wholeOrderMissing: type === 'missing_item' && wholeOrder, photos });
      router.replace({ pathname: '/complaint/[id]', params: { id: complaint.id } });
    } catch (err) {
      setError(errorMessage(err)); // the form stays filled in
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <Header title="Report an issue" />

      {loadError && <Banner tone="danger" title="Couldn't load the order" message={loadError} actionLabel="Retry" onAction={reload} />}
      {!order && !loadError && <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />}

      {order && (
        <>
          {/* Order card */}
          <View style={styles.orderCard}>
            <FoodPhoto uri={order.restaurant.photo} cuisine={order.restaurant.cuisine} style={styles.orderPhoto} emojiSize={26} />
            <View style={styles.flex}>
              <Text style={styles.orderName} numberOfLines={1}>
                {order.restaurant.name}
              </Text>
              <AppText variant="small" numberOfLines={1}>
                {order.deliveredAt ? `Delivered ${formatClock(order.deliveredAt)}` : `Ordered ${formatClock(order.createdAt)}`} ·{' '}
                {order.items.reduce((n, i) => n + i.quantity, 0)} items
              </AppText>
            </View>
            <Money value={order.pricing.total} />
          </View>

          {open ? (
            <Banner
              tone="warning"
              title="You already reported this order"
              message="Follow it or add details on your report."
              actionLabel="View"
              onAction={() => router.replace({ pathname: '/complaint/[id]', params: { id: open.id } })}
            />
          ) : (
            rule &&
            !rule.allowed && <Banner tone="warning" title="Can't report this order" message={rule.reason} />
          )}
          {rule?.allowed && rule.deadline && !open && (
            <AppText variant="small">You can report issues on this order until {formatDeadline(rule.deadline)}.</AppText>
          )}

          {/* Issue type */}
          <View style={styles.section}>
            <AppText variant="heading">What went wrong?</AppText>
            <View style={styles.grid} accessibilityRole="radiogroup">
              {ISSUE_TYPES.map((t) => {
                const selected = type === t.type;
                return (
                  <Pressable
                    key={t.type}
                    onPress={() => setType(t.type)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${t.label}. ${t.hint}`}
                    style={({ pressed }) => [styles.typeCard, selected && styles.typeSelected, pressed && { opacity: 0.8 }]}>
                    <Ionicons name={t.icon} size={24} color={selected ? colors.green : colors.text} />
                    <Text style={styles.typeLabel}>{t.label}</Text>
                    <Text style={styles.typeHint} numberOfLines={2}>
                      {t.hint}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            {type === 'missing_item' && (
              <View style={styles.wholeRow}>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">I didn&apos;t get my order at all</AppText>
                  <AppText variant="small">Goes straight to a support agent.</AppText>
                </View>
                <Switch
                  value={wholeOrder}
                  onValueChange={setWholeOrder}
                  trackColor={{ true: colors.green, false: colors.elevated }}
                  thumbColor={colors.text}
                  accessibilityLabel="I didn't get my order at all"
                />
              </View>
            )}
          </View>

          {/* Photos */}
          <View style={styles.section}>
            <AppText variant="heading">Add photos</AppText>
            <AppText variant="small">Optional, up to {MAX_PHOTOS}. Photos help us sort it out faster.</AppText>
            <View style={styles.photos}>
              {photos.map((p, i) => (
                <View key={p.uri} style={styles.thumb}>
                  <Image source={{ uri: p.uri }} style={StyleSheet.absoluteFill} contentFit="cover" accessibilityLabel={`Photo ${i + 1}`} />
                  <Pressable
                    onPress={() => setPhotos(photos.filter((x) => x.uri !== p.uri))}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove photo ${i + 1}`}
                    hitSlop={6}
                    style={styles.remove}>
                    <Ionicons name="close" size={14} color={colors.text} />
                  </Pressable>
                </View>
              ))}
              {photos.length < MAX_PHOTOS && (
                <>
                  <Pressable onPress={() => addPhotos('camera')} accessibilityRole="button" accessibilityLabel="Take a photo" style={styles.addTile}>
                    <Ionicons name="camera-outline" size={24} color={colors.textSecondary} />
                    <Text style={styles.addText}>Camera</Text>
                  </Pressable>
                  <Pressable onPress={() => addPhotos('library')} accessibilityRole="button" accessibilityLabel="Choose photos" style={styles.addTile}>
                    <Ionicons name="images-outline" size={24} color={colors.textSecondary} />
                    <Text style={styles.addText}>Gallery</Text>
                  </Pressable>
                </>
              )}
            </View>
            <Text style={styles.counter}>
              {photos.length}/{MAX_PHOTOS} photos
            </Text>
          </View>

          {/* Description */}
          <View style={styles.section}>
            <AppText variant="heading">Describe the problem</AppText>
            <TextInput
              value={text}
              onChangeText={(t) => setText(t.slice(0, MAX_TEXT))}
              placeholder="e.g. The Kung Pao Chicken was missing from the bag"
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={MAX_TEXT}
              style={styles.input}
              accessibilityLabel="Describe the problem"
            />
            <View style={styles.counterRow}>
              <Text style={styles.counterHint}>
                {trimmed.length > 0 && trimmed.length < MIN_TEXT ? `At least ${MIN_TEXT} characters` : ' '}
              </Text>
              <Text style={[styles.counter, text.length >= MAX_TEXT && { color: colors.warning }]}>
                {text.length}/{MAX_TEXT}
              </Text>
            </View>
          </View>

          {error && <Banner tone="danger" title="Couldn't send your report" message={error} />}

          <Button
            title="Submit"
            onPress={async () => {
              if (photos.length === 0 && type !== 'late_delivery' && type !== 'other') {
                const go = await confirm('Send without photos?', 'Photos help the team check quickly. You can still send it now.', 'Send');
                if (!go) return;
              }
              await submit();
            }}
            loading={submitting}
            disabled={!canSubmit}
          />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  orderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  orderPhoto: { width: 52, height: 52, borderRadius: 10 },
  orderName: { color: colors.text, fontSize: 16, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  typeCard: {
    flexBasis: '48%',
    flexGrow: 1,
    gap: 4,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.card,
    borderWidth: 1.5,
    borderColor: colors.card,
    minHeight: 96,
  },
  typeSelected: { borderColor: colors.green, backgroundColor: `${colors.green}14` },
  typeLabel: { color: colors.text, fontSize: 15, fontWeight: '600', marginTop: 2 },
  typeHint: { color: colors.textSecondary, fontSize: 12 },
  wholeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.card,
  },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  thumb: { width: 92, height: 92, borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.elevated },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTile: {
    width: 92,
    height: 92,
    borderRadius: radius.card,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addText: { color: colors.textSecondary, fontSize: 12 },
  input: {
    minHeight: 120,
    color: colors.text,
    fontSize: 16,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    padding: spacing.md,
    textAlignVertical: 'top',
  },
  counterRow: { flexDirection: 'row', justifyContent: 'space-between' },
  counterHint: { color: colors.warning, fontSize: 12 },
  counter: { color: colors.textMuted, fontSize: 12, textAlign: 'right' },
});
