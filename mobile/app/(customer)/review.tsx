import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ApiError, errorMessage } from '@/api/client';
import { fetchQuote, placeOrder, savePin, type OrderRequest } from '@/api/orders';
import {
  AddressPicker,
  AppText,
  Banner,
  BottomBar,
  Button,
  Card,
  Header,
  Money,
  OptionSheet,
  ProgressBar,
  QuantityStepper,
  TextField,
} from '@/components';
import { useDeliveryAddress } from '@/hooks/useDeliveryAddress';
import { useCart } from '@/store/cart';
import { colors, spacing } from '@/theme/tokens';
import type { Quote } from '@/types/api';
import type { PaymentType } from '@/types/domain';
import { allergenList } from '@/utils/allergens';
import { formatMoney } from '@/utils/money';
import { formatEtaRange } from '@/utils/time';

/** Display labels for the mocked payment methods (same as the server's). */
const PAYMENT_OPTIONS: { key: PaymentType; title: string; subtitle: string }[] = [
  { key: 'momo', title: 'MTN MoMo •••• 0291', subtitle: 'Mobile money (demo, no real charge)' },
  { key: 'card', title: 'Card •••• 0291', subtitle: 'Debit / credit card (demo, no real charge)' },
];

export default function ReviewOrderScreen() {
  const cart = useCart();
  const address = useDeliveryAddress();

  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);
  const [priceChanged, setPriceChanged] = useState(false);
  const [pickAddress, setPickAddress] = useState(false);
  const [pickPayment, setPickPayment] = useState(false);

  // What gets sent to the server: no prices, only what the customer chose.
  const request: OrderRequest | null = useMemo(() => {
    if (!cart.restaurantId || !address || cart.lines.length === 0) return null;
    return {
      restaurantId: cart.restaurantId,
      address,
      specialInstructions: cart.orderInstructions.trim(),
      items: cart.lines.map((l) => ({
        menuItemId: l.menuItemId,
        quantity: l.quantity,
        customizations: l.customizations.map(({ action, ingredient }) => ({ action, ingredient })),
        specialInstructions: l.specialInstructions,
      })),
    };
  }, [cart.restaurantId, cart.lines, cart.orderInstructions, address]);

  // The order note doesn't affect the price, so it doesn't trigger a new quote.
  const priceKey = request ? JSON.stringify({ ...request, specialInstructions: '' }) : '';

  const loadQuote = useCallback(
    async (signal?: AbortSignal) => {
      if (!request) return;
      setQuoting(true);
      setQuoteError(null);
      try {
        setQuote(await fetchQuote(request, signal));
      } catch (err) {
        if (signal?.aborted) return;
        setQuoteError(errorMessage(err));
      } finally {
        if (!signal?.aborted) setQuoting(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [priceKey],
  );

  useEffect(() => {
    const controller = new AbortController();
    const t = setTimeout(() => loadQuote(controller.signal), 150);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [loadQuote]);

  async function submit() {
    if (!request || !quote || placing) return;
    setPlacing(true);
    setPlaceError(null);
    setPriceChanged(false);
    try {
      const { order, pin } = await placeOrder({
        ...request,
        paymentType: cart.paymentType,
        expectedTotal: quote.pricing.total,
      });
      await savePin(order.id, pin);
      cart.clear(); // only now, after the server accepted the order
      router.replace(`/order/${order.id}`);
    } catch (err) {
      setPlacing(false);
      if (err instanceof ApiError && err.status === 409) {
        // Price moved under us: show the new total and let the customer confirm again.
        setPriceChanged(true);
        loadQuote();
        return;
      }
      setPlaceError(errorMessage(err)); // the cart is kept as it is
    }
  }

  // ----- Empty / no address states -----
  if (cart.lines.length === 0) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.pad}>
          <Header title="Review order" />
        </View>
        <View style={[styles.pad, styles.center]}>
          <Ionicons name="bag-outline" size={44} color={colors.textMuted} />
          <AppText variant="bodyStrong">Your cart is empty</AppText>
          <Button title="Browse restaurants" variant="outline" onPress={() => router.replace('/')} />
        </View>
      </SafeAreaView>
    );
  }

  const p = quote?.pricing;
  const fd = quote?.freeDelivery;
  const payment = PAYMENT_OPTIONS.find((o) => o.key === cart.paymentType)!;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.headerBar}>
        <Header title="Review order" />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Deliver to */}
        <Card style={styles.deliverCard}>
          <View style={styles.iconBubble}>
            <Ionicons name="location" size={20} color={colors.green} />
          </View>
          <View style={styles.flex}>
            <AppText variant="caption">DELIVER TO</AppText>
            <AppText variant="bodyStrong">{address?.label ?? 'No saved address'}</AppText>
            {!!address?.landmark && (
              <AppText variant="small" style={styles.landmark}>
                “{address.landmark}”
              </AppText>
            )}
            {quote && (
              <AppText variant="small">
                {formatEtaRange(quote.eta.minMinutes, quote.eta.maxMinutes)} · from {quote.branch.name}
              </AppText>
            )}
          </View>
          <Pressable onPress={() => setPickAddress(true)} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>Change</Text>
          </Pressable>
        </Card>

        {!address && (
          <Banner tone="warning" title="Add a delivery address" message="Save an address on your profile to place an order." />
        )}

        {quote && quote.allergyWarnings.length > 0 && (
          <Banner
            tone="danger"
            icon="warning"
            title={`Contains ${allergenList(quote.allergyWarnings).toLowerCase()} – you flagged this allergy`}
            message="The restaurant will see your allergies on this order."
          />
        )}

        {/* Items */}
        <View style={styles.section}>
          <AppText variant="heading">{cart.restaurantName}</AppText>
          <Card padded={false}>
            {cart.lines.map((line, i) => {
              const priced = quote?.lines[i];
              return (
                <View key={line.key} style={styles.itemRow}>
                  <View style={styles.flex}>
                    <Text style={styles.itemName}>{line.name}</Text>
                    {line.customizations.map((c) => (
                      <Text key={c.ingredient} style={styles.itemDetail}>
                        {c.action === 'remove' ? 'No ' : '+ '}
                        {c.ingredient}
                        {c.priceDelta !== 0 ? `  ${formatMoney(c.priceDelta, { signed: true })}` : ''}
                      </Text>
                    ))}
                    {!!line.specialInstructions && <Text style={styles.itemNote}>“{line.specialInstructions}”</Text>}
                    <Money value={priced?.lineTotal ?? line.unitPrice * line.quantity} style={styles.itemPrice} />
                  </View>
                  <QuantityStepper compact value={line.quantity} min={1} onChange={(n) => cart.setQuantity(line.key, n)} />
                </View>
              );
            })}
          </Card>
          <Button title="Add more items" variant="outline" compact icon="add" onPress={() => router.push(`/restaurant/${cart.restaurantId}`)} />
        </View>

        {/* Free-delivery progress (FR-6.2) */}
        {fd && (
          <Card style={styles.section}>
            {fd.qualified ? (
              <AppText variant="bodyStrong" style={{ color: colors.green }}>
                {"You've unlocked free delivery"}
              </AppText>
            ) : (
              <AppText variant="bodyStrong">
                Add <Text style={{ color: colors.green }}>{formatMoney(fd.amountToFreeDelivery)}</Text> more for free delivery
              </AppText>
            )}
            <ProgressBar value={p ? p.foodTotal / fd.threshold : 0} label="Progress to free delivery" />
          </Card>
        )}

        {/* Price breakdown (FR-6.1) */}
        <View style={styles.section}>
          <AppText variant="caption" style={styles.caption}>
            PRICE BREAKDOWN
          </AppText>
          <Card style={styles.breakdown}>
            {!p ? (
              quoteError ? (
                <Banner tone="danger" title="Couldn't price your order" message={quoteError} actionLabel="Retry" onAction={() => loadQuote()} />
              ) : (
                <ActivityIndicator color={colors.green} />
              )
            ) : (
              <>
                <PriceRow label="Food total" value={p.foodTotal} />
                <PriceRow
                  label="Delivery fee"
                  value={p.deliveryFee}
                  was={p.deliveryFee === 0 && p.deliveryFeeBeforeWaiver > 0 ? p.deliveryFeeBeforeWaiver : undefined}
                />
                <PriceRow label="Service fee" value={p.serviceFee} />
                <PriceRow label="VAT & levies" value={p.vatAndLevies} />
                {p.discounts.map((d) => (
                  <PriceRow key={d.type} label={d.label} value={-d.amount} discount />
                ))}
                <View style={styles.rule} />
                <View style={styles.priceRow}>
                  <AppText variant="heading">Total</AppText>
                  <Money value={p.total} style={styles.total} />
                </View>
                {quoting && <AppText variant="caption">Updating…</AppText>}
              </>
            )}
          </Card>
        </View>

        {/* Payment */}
        <Card padded={false}>
          <Pressable
            onPress={() => setPickPayment(true)}
            accessibilityRole="button"
            accessibilityLabel={`Payment method: ${payment.title}. Change`}
            style={({ pressed }) => [styles.paymentRow, pressed && { backgroundColor: colors.elevated }]}>
            <View style={[styles.iconBubble, cart.paymentType === 'momo' && styles.momo]}>
              <Ionicons
                name={cart.paymentType === 'momo' ? 'phone-portrait-outline' : 'card-outline'}
                size={18}
                color={cart.paymentType === 'momo' ? '#000' : colors.text}
              />
            </View>
            <View style={styles.flex}>
              <AppText variant="caption">PAY WITH</AppText>
              <AppText variant="bodyStrong">{payment.title}</AppText>
            </View>
            <Text style={styles.link}>Change</Text>
          </Pressable>
        </Card>

        <TextField
          label="Note for the restaurant (optional)"
          value={cart.orderInstructions}
          onChangeText={cart.setOrderInstructions}
          placeholder="e.g. Please pack cutlery"
          maxLength={300}
        />

        {priceChanged && (
          <Banner tone="warning" title="Prices changed" message="Please check the new total before placing your order." />
        )}
        {placeError && <Banner tone="danger" title="Order not placed" message={`${placeError} Your cart is saved.`} />}
      </ScrollView>

      <BottomBar>
        <Button
          title={p ? `Place order · ${formatMoney(p.total)}` : 'Place order'}
          onPress={submit}
          loading={placing}
          disabled={!p || quoting || !address}
        />
      </BottomBar>

      <AddressPicker visible={pickAddress} onClose={() => setPickAddress(false)} />
      <OptionSheet
        visible={pickPayment}
        onClose={() => setPickPayment(false)}
        title="Pay with"
        selectedKey={cart.paymentType}
        onSelect={(k) => cart.setPaymentType(k as PaymentType)}
        options={PAYMENT_OPTIONS.map((o) => ({
          ...o,
          icon: o.key === 'momo' ? 'phone-portrait-outline' : 'card-outline',
        }))}
        footnote="Payments are simulated for this demo. No card data is stored."
      />
    </SafeAreaView>
  );
}

function PriceRow({ label, value, was, discount }: { label: string; value: number; was?: number; discount?: boolean }) {
  return (
    <View style={styles.priceRow}>
      <Text style={[styles.priceLabel, discount && { color: colors.green }]}>{label}</Text>
      <View style={styles.priceValue}>
        {was !== undefined && <Money value={was} strike style={styles.priceSmall} />}
        {was !== undefined ? (
          <Text style={[styles.priceSmall, { color: colors.green, fontWeight: '600' }]}>Free</Text>
        ) : (
          <Money value={value} positive={discount} style={styles.priceSmall} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: spacing.lg },
  center: { alignItems: 'center', gap: spacing.md, marginTop: spacing.xxl },
  headerBar: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  content: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.lg, paddingBottom: spacing.xl },
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  caption: { letterSpacing: 0.5 },
  deliverCard: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  iconBubble: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  momo: { backgroundColor: '#FFCC00' },
  landmark: { fontStyle: 'italic' },
  link: { color: colors.green, fontSize: 15, fontWeight: '600' },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  itemName: { color: colors.text, fontSize: 16, fontWeight: '600' },
  itemDetail: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  itemNote: { color: colors.textMuted, fontSize: 13, fontStyle: 'italic', marginTop: 2 },
  itemPrice: { fontSize: 15, marginTop: spacing.xs },
  breakdown: { gap: spacing.md },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  priceLabel: { color: colors.textSecondary, fontSize: 15, flex: 1 },
  priceValue: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  priceSmall: { fontSize: 15 },
  /** Inset rule inside the card, not a full-width divider (Figma fix #6). */
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: colors.elevated, marginVertical: spacing.xs },
  total: { fontSize: 20 },
  paymentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
});
