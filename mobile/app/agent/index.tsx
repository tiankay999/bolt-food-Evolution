import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchAgentQueue } from '@/api/complaints';
import { AppText, Banner, Card, Money, SignOutButton, StatusPill } from '@/components';
import { ISSUE_TYPES } from '@/components/complaint/issueTypes';
import { useLoad } from '@/hooks/useLoad';
import { useSocketEvent } from '@/hooks/useSocketEvent';
import { useAuth } from '@/store/auth';
import { colors, radius, spacing } from '@/theme/tokens';
import { formatClock } from '@/utils/time';

/** Support agent home (FR-4.5): escalated complaints, oldest first, urgent ones flagged. */
export default function AgentHome() {
  const name = useAuth((s) => s.user?.name ?? 'Support');
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const [refreshing, setRefreshing] = useState(false);
  const { data, error, reload } = useLoad((signal) => fetchAgentQueue(tab, signal), [tab]);

  // New escalations and changes arrive on the "agents" room.
  useSocketEvent('complaint:update', () => void reload(), () => void reload());
  useEffect(() => {
    const t = setInterval(() => void reload(), 30_000);
    return () => clearInterval(t);
  }, [reload]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <AppText variant="small">{name}</AppText>
          <AppText variant="title">Escalated reports</AppText>
        </View>
        <SignOutButton />
      </View>

      <View style={styles.tabs} accessibilityRole="tablist">
        {(['open', 'resolved'] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t }}
            style={[styles.tab, tab === t && styles.tabOn]}>
            <Text style={[styles.tabText, tab === t && styles.tabTextOn]}>{t === 'open' ? 'Open' : 'Resolved'}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={colors.green}
            onRefresh={async () => {
              setRefreshing(true);
              await reload();
              setRefreshing(false);
            }}
          />
        }>
        {error && <Banner tone="danger" title="Couldn't load the queue" message={error} actionLabel="Retry" onAction={reload} />}
        {!data && !error && <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />}
        {data && data.length === 0 && (
          <Card style={styles.empty}>
            <Ionicons name={tab === 'open' ? 'checkmark-done-circle-outline' : 'archive-outline'} size={40} color={colors.textMuted} />
            <AppText variant="heading">{tab === 'open' ? 'Queue is clear' : 'Nothing resolved yet'}</AppText>
            <AppText variant="small" style={styles.center}>
              Reports land here after 3 assistant replies, or straight away for a missing order or a payment dispute.
            </AppText>
          </Card>
        )}

        {data?.map((c) => (
          <Card
            key={c.id}
            style={[styles.item, c.urgent && c.status !== 'resolved' && styles.urgent]}
            onPress={() => router.push({ pathname: '/agent/complaint/[id]', params: { id: c.id } })}
            accessibilityLabel={`${c.typeLabel} from ${c.customerName}`}>
            <View style={styles.itemHead}>
              <Ionicons name={ISSUE_TYPES.find((t) => t.type === c.type)?.icon ?? 'alert-circle-outline'} size={22} color={colors.text} />
              <View style={styles.flex}>
                <Text style={styles.itemTitle}>
                  {c.typeLabel} · {c.customerName}
                </Text>
                <AppText variant="small">
                  {c.restaurantName} · escalated {c.escalatedAt ? formatClock(c.escalatedAt) : ''}
                </AppText>
              </View>
              <Money value={c.orderTotal} style={styles.money} />
            </View>
            <Text style={styles.desc} numberOfLines={2}>
              {c.description}
            </Text>
            <View style={styles.tags}>
              {c.urgent && c.status !== 'resolved' ? (
                <StatusPill label={c.escalationLabel ?? 'Urgent'} tone="danger" />
              ) : (
                c.escalationLabel && <Text style={styles.tag}>{c.escalationLabel}</Text>
              )}
              {c.photoCount > 0 && <Text style={styles.tag}>📷 {c.photoCount}</Text>}
              <Text style={styles.tag}>{c.refundMethod === 'credit' ? 'Wants Evolt credit' : 'Original payment'}</Text>
              {c.refunded && <Text style={[styles.tag, { color: colors.green }]}>Refunded</Text>}
            </View>
          </Card>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  tabs: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  tab: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.pill, backgroundColor: colors.card },
  tabOn: { backgroundColor: colors.text },
  tabText: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
  tabTextOn: { color: colors.bg },
  content: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.md },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
  item: { gap: spacing.sm },
  urgent: { borderWidth: 1, borderColor: `${colors.danger}99` },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  itemTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  money: { fontSize: 15 },
  desc: { color: colors.textSecondary, fontSize: 14 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  tag: { color: colors.textSecondary, fontSize: 12, backgroundColor: colors.elevated, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, overflow: 'hidden' },
});
