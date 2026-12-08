import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/client';
import { acceptOrder, checkItem, fetchKitchenOrders, markOrderReady } from '@/api/staff';
import { AppText, Banner, Button, Card, SignOutButton, StatusPill } from '@/components';
import { useLoad } from '@/hooks/useLoad';
import { useSocketEvent } from '@/hooks/useSocketEvent';
import { useAuth } from '@/store/auth';
import { colors, radius, spacing } from '@/theme/tokens';
import type { KitchenOrder } from '@/types/api';
import { ALLERGEN_LABELS } from '@/utils/allergens';
import { formatClock } from '@/utils/time';

const STATUS: Record<string, { label: string; tone: 'green' | 'warning' | 'muted' }> = {
  placed: { label: 'New order', tone: 'warning' },
  accepted: { label: 'Accepted', tone: 'green' },
  preparing: { label: 'Preparing', tone: 'green' },
  ready: { label: 'Ready for pick-up', tone: 'muted' },
};

/**
 * Restaurant kitchen queue (FR-3.4 / FR-5.3): allergies in red at the top of every order,
 * an item checklist, and "Mark ready" only once every item is ticked (the server checks too).
 */
export default function RestaurantHome() {
  const name = useAuth((s) => s.user?.name ?? 'Kitchen');
  const [refreshing, setRefreshing] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);

  const { data: orders, error, reload } = useLoad((signal) => fetchKitchenOrders(signal), []);

  // Every order of this restaurant reports on its restaurant room.
  useSocketEvent('order:update', () => void reload(), () => void reload());
  useEffect(() => {
    const t = setInterval(() => void reload(), 20_000);
    return () => clearInterval(t);
  }, [reload]);

  async function act(key: string, fn: () => Promise<unknown>, success?: string) {
    setPending(key);
    setNotice(null);
    try {
      await fn();
      if (success) setNotice({ tone: 'success', text: success });
      await reload();
    } catch (err) {
      setNotice({ tone: 'danger', text: errorMessage(err) });
      await reload();
    } finally {
      setPending(null);
    }
  }

  const active = orders?.filter((o) => o.status !== 'ready') ?? [];
  const waiting = orders?.filter((o) => o.status === 'ready') ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <AppText variant="small">{name}</AppText>
          <AppText variant="title">Incoming orders</AppText>
        </View>
        <SignOutButton />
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
        {error && <Banner tone="danger" title="Couldn't load orders" message={error} actionLabel="Retry" onAction={reload} />}
        {notice && <Banner tone={notice.tone} title={notice.text} />}
        {!orders && !error && <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />}

        {orders && orders.length === 0 && (
          <Card style={styles.empty}>
            <Ionicons name="receipt-outline" size={40} color={colors.textMuted} />
            <AppText variant="heading">No orders right now</AppText>
            <AppText variant="small" style={styles.center}>
              New orders appear here the moment a customer places them.
            </AppText>
          </Card>
        )}

        {active.map((o) => (
          <KitchenCard key={o.id} order={o} pending={pending} act={act} />
        ))}

        {waiting.length > 0 && (
          <View style={styles.section}>
            <AppText variant="caption" style={styles.caption}>
              WAITING FOR THE COURIER
            </AppText>
            {waiting.map((o) => (
              <Card key={o.id} style={styles.waiting}>
                <View style={styles.flex}>
                  <Text style={styles.code}>
                    #{o.code} · {o.customer.firstName}
                  </Text>
                  <AppText variant="small">
                    {o.courier
                      ? o.courier.atRestaurant
                        ? `${o.courier.firstName} is here (${o.courier.plate})`
                        : `${o.courier.firstName} arrives${o.courier.arrivesAt ? ` ${formatClock(o.courier.arrivesAt)}` : ' soon'} · ${o.courier.plate}`
                      : 'Courier being assigned'}
                  </AppText>
                </View>
                <Ionicons name="bag-check" size={22} color={colors.green} />
              </Card>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function KitchenCard({
  order: o,
  pending,
  act,
}: {
  order: KitchenOrder;
  pending: string | null;
  act: (key: string, fn: () => Promise<unknown>, success?: string) => Promise<void>;
}) {
  const ticked = o.items.filter((i) => i.checked).length;
  const status = STATUS[o.status] ?? { label: o.status, tone: 'muted' as const };
  const canTick = o.status !== 'ready';

  return (
    <Card style={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.flex}>
          <Text style={styles.code}>
            #{o.code} · {o.customer.firstName}
          </Text>
          <AppText variant="small">
            Placed {formatClock(o.createdAt)}
            {o.predictedReadyAt ? ` · ready by ${formatClock(o.predictedReadyAt)}` : ''}
          </AppText>
        </View>
        <StatusPill label={status.label} tone={status.tone} />
      </View>

      {/* FR-5.3: allergies, prominently */}
      {o.customerAllergies.length > 0 && (
        <View style={styles.allergy} accessibilityRole="alert">
          <Ionicons name="warning" size={24} color={colors.text} />
          <View style={styles.flex}>
            <Text style={styles.allergyTitle}>ALLERGY: {o.customerAllergies.map((a) => ALLERGEN_LABELS[a]).join(', ').toUpperCase()}</Text>
            <Text style={styles.allergyText}>Keep these out of every item in this order.</Text>
          </View>
        </View>
      )}

      {!!o.specialInstructions && (
        <View style={styles.note}>
          <Ionicons name="chatbox-ellipses-outline" size={16} color={colors.warning} />
          <Text style={styles.noteText}>“{o.specialInstructions}”</Text>
        </View>
      )}

      {/* FR-3.4 checklist */}
      <View style={styles.checklist}>
        <AppText variant="caption" style={styles.caption}>
          CHECKLIST · {ticked}/{o.items.length}
        </AppText>
        {o.items.map((item) => {
          const key = `${o.id}:${item.id}`;
          const conflict = item.allergens.filter((a) => o.customerAllergies.includes(a));
          return (
            <Pressable
              key={item.id}
              onPress={() => act(key, () => checkItem(o.id, item.id, !item.checked))}
              disabled={!canTick || pending !== null}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.checked, disabled: !canTick }}
              accessibilityLabel={`${item.quantity} ${item.name}`}
              style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.elevated }]}>
              {pending === key ? (
                <ActivityIndicator color={colors.green} style={styles.box} />
              ) : (
                <View style={[styles.box, item.checked && styles.boxOn]}>
                  {item.checked && <Ionicons name="checkmark" size={18} color={colors.onGreen} />}
                </View>
              )}
              <View style={styles.flex}>
                <Text style={[styles.itemName, item.checked && styles.itemDone]}>
                  {item.quantity}× {item.name}
                </Text>
                {item.customizations.map((c) => (
                  <Text key={c.ingredient} style={styles.itemDetail}>
                    {c.action === 'remove' ? 'NO ' : '+ '}
                    {c.ingredient}
                  </Text>
                ))}
                {!!item.specialInstructions && <Text style={styles.itemDetail}>“{item.specialInstructions}”</Text>}
                {conflict.length > 0 && (
                  <Text style={styles.itemAllergy}>Contains {conflict.map((a) => ALLERGEN_LABELS[a]).join(', ')}: check!</Text>
                )}
              </View>
            </Pressable>
          );
        })}
      </View>

      {o.status === 'placed' ? (
        <Button
          title="Accept & start preparing"
          icon="flame-outline"
          onPress={() => act(`${o.id}:accept`, () => acceptOrder(o.id))}
          loading={pending === `${o.id}:accept`}
          disabled={pending !== null}
        />
      ) : (
        <View style={styles.readyBlock}>
          <Button
            title="Mark ready"
            icon="checkmark-done"
            onPress={() => act(`${o.id}:ready`, () => markOrderReady(o.id), `#${o.code} is ready for pick-up.`)}
            loading={pending === `${o.id}:ready`}
            disabled={!o.markReady.allowed || pending !== null}
          />
          {!o.markReady.allowed && o.markReady.reason && <AppText variant="small" style={styles.center}>{o.markReady.reason}</AppText>}
        </View>
      )}

      {o.status !== 'ready' && (
        <Button
          title={`Chat with ${o.customer.firstName}`}
          icon="chatbubble-ellipses-outline"
          variant="outline"
          compact
          onPress={() => router.push({ pathname: '/restaurant/chat/[id]', params: { id: o.id, title: `Chat with ${o.customer.firstName}` } })}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  content: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  section: { gap: spacing.sm },
  caption: { letterSpacing: 0.5 },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
  card: { gap: spacing.md },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  code: { color: colors.text, fontSize: 18, fontWeight: '700' },
  allergy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.card,
    backgroundColor: colors.danger,
  },
  allergyTitle: { color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: 0.5 },
  allergyText: { color: colors.text, fontSize: 13, marginTop: 2 },
  note: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  noteText: { flex: 1, color: colors.warning, fontSize: 14 },
  checklist: { gap: spacing.xs },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.card,
    minHeight: 44,
  },
  box: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.green, borderColor: colors.green },
  itemName: { color: colors.text, fontSize: 16, fontWeight: '500' },
  itemDone: { color: colors.textSecondary },
  itemDetail: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  itemAllergy: { color: colors.danger, fontSize: 13, fontWeight: '700', marginTop: 2 },
  readyBlock: { gap: spacing.xs },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
