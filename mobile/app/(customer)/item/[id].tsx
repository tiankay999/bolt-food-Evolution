import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { fetchMenuItem, priceMenuItem } from '@/api/catalog';
import { errorMessage } from '@/api/client';
import {
  AppText,
  Banner,
  BottomBar,
  Button,
  Card,
  FoodPhoto,
  Header,
  Money,
  QuantityStepper,
  Rating,
  TextField,
  type IconName,
} from '@/components';
import { useLoad } from '@/hooks/useLoad';
import { useAuth } from '@/store/auth';
import { useCart } from '@/store/cart';
import { colors, radius, spacing } from '@/theme/tokens';
import type { Ingredient, ItemPrice, MenuItem } from '@/types/api';
import type { Allergen } from '@/types/domain';
import { allergenList } from '@/utils/allergens';
import { formatMoney } from '@/utils/money';

type Loaded = { item: MenuItem; restaurant: { id: string; name: string; cuisine: string; photo: string } };

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userAllergies = useAuth((s) => s.user?.allergies ?? []);
  const addLine = useCart((s) => s.addLine);

  const { data, error: loadError, reload: load } = useLoad<Loaded>(() => fetchMenuItem(id), [id]);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState('');

  /** Last server answer, tagged with the request it answers. */
  const [result, setResult] = useState<{ key: string; price?: ItemPrice; error?: string } | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  // Customizations in ingredient order, as the server expects.
  const customizations = useMemo((): { action: 'remove' | 'add'; ingredient: string }[] => {
    if (!data) return [];
    return data.item.ingredients.flatMap((ing): { action: 'remove' | 'add'; ingredient: string }[] => {
      if (ing.included && removed.has(ing.name)) return [{ action: 'remove', ingredient: ing.name }];
      if (!ing.included && added.has(ing.name)) return [{ action: 'add', ingredient: ing.name }];
      return [];
    });
  }, [data, removed, added]);

  // Live price from the server (FR-5.2). Debounced; a newer change cancels the older request.
  const customized = customizations.length > 0;
  const requestKey = `${JSON.stringify(customizations)}#${retryTick}`;
  useEffect(() => {
    if (!data || customizations.length === 0) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      priceMenuItem(data.item.id, customizations, controller.signal)
        .then((price) => setResult({ key: requestKey, price }))
        .catch((err) => {
          if (!controller.signal.aborted) setResult({ key: requestKey, error: errorMessage(err) });
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // `requestKey` stands in for `customizations` so equal lists don't refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, requestKey]);

  const current = result?.key === requestKey ? result : null;
  const pricing = customized && !current;
  const priceError = customized ? (current?.error ?? null) : null;
  // While a new price loads, keep showing the last one rather than flicking back to the base price.
  const price = customized ? (current?.price ?? result?.price ?? null) : null;

  if (!data) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.pad}>
          <Header />
        </View>
        {loadError ? (
          <View style={styles.pad}>
            <Banner tone="danger" title="Couldn't load this dish" message={loadError} actionLabel="Retry" onAction={load} />
          </View>
        ) : (
          <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />
        )}
      </SafeAreaView>
    );
  }

  const { item, restaurant } = data;
  const unitPrice = price?.unitPrice ?? item.basePrice;
  const warnings = price?.allergyWarnings ?? item.allergyWarnings;
  const flagged = new Set(userAllergies);
  const conflicts = (ing: Ingredient) => ing.allergens.filter((a) => flagged.has(a));
  const blockedByRequired = item.ingredients.some((i) => i.required && conflicts(i).length > 0);
  const removedAllergens = item.allergyWarnings.filter((a) => !warnings.includes(a));

  const included = item.ingredients.filter((i) => i.included);
  const extras = item.ingredients.filter((i) => !i.included);

  const toggle = (ing: Ingredient) => {
    const update = (set: Set<string>, setter: (s: Set<string>) => void) => {
      const next = new Set(set);
      if (next.has(ing.name)) next.delete(ing.name);
      else next.add(ing.name);
      setter(next);
    };
    if (ing.included) {
      if (ing.required || !ing.removable) return;
      update(removed, setRemoved);
    } else {
      update(added, setAdded);
    }
  };

  const addToCart = () => {
    const line = {
      menuItemId: item.id,
      name: item.name,
      quantity,
      customizations: price?.customizations ?? [],
      specialInstructions: instructions.trim(),
      unitPrice,
    };
    const ok = addLine({ id: restaurant.id, name: restaurant.name }, line);
    if (ok) return router.back();

    const current = useCart.getState().restaurantName ?? 'another restaurant';
    Alert.alert('Start a new cart?', `Your cart has items from ${current}. Adding this will clear them.`, [
      { text: 'Keep cart', style: 'cancel' },
      {
        text: 'New cart',
        style: 'destructive',
        onPress: () => {
          addLine({ id: restaurant.id, name: restaurant.name }, line, { replace: true });
          router.back();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View>
          <FoodPhoto uri={item.photo} cuisine={restaurant.cuisine} style={styles.hero} emojiSize={88} />
          <View style={styles.heroHeader}>
            <Header />
          </View>
        </View>

        <View style={styles.titleBlock}>
          <AppText variant="small">{restaurant.name}</AppText>
          <AppText variant="title">{item.name}</AppText>
          {!!item.description && <AppText variant="small">{item.description}</AppText>}
          <View style={styles.priceRow}>
            <Money value={unitPrice} style={styles.price} />
            {unitPrice !== item.basePrice && <Money value={item.basePrice} strike />}
            <View style={styles.flex} />
            {item.rating > 0 && <Rating value={item.rating} count={item.ratingCount} />}
          </View>
        </View>

        {warnings.length > 0 ? (
          <Banner
            tone="danger"
            icon="warning"
            title={`Contains ${allergenList(warnings).toLowerCase()} – you flagged this allergy`}
            message={
              blockedByRequired
                ? "This dish can't be made without it."
                : 'Tap the ingredients marked in red to remove them.'
            }
          />
        ) : (
          removedAllergens.length > 0 && (
            <Banner tone="success" title={`${allergenList(removedAllergens)} removed from your meal`} />
          )
        )}

        {priceError && (
          <Banner
            tone="danger"
            title="Couldn't update the price"
            message={priceError}
            actionLabel="Retry"
            onAction={() => setRetryTick((n) => n + 1)}
          />
        )}

        <View style={styles.section}>
          <AppText variant="heading">Customize your meal</AppText>
          <Card padded={false}>
            {included.map((ing) => (
              <IngredientRow
                key={ing.name}
                ing={ing}
                state={ing.required || !ing.removable ? 'required' : removed.has(ing.name) ? 'removed' : 'included'}
                conflicts={conflicts(ing)}
                onPress={() => toggle(ing)}
              />
            ))}
          </Card>
        </View>

        {extras.length > 0 && (
          <View style={styles.section}>
            <AppText variant="caption" style={styles.caption}>
              EXTRAS
            </AppText>
            <Card padded={false}>
              {extras.map((ing) => (
                <IngredientRow
                  key={ing.name}
                  ing={ing}
                  state={added.has(ing.name) ? 'added' : 'extra'}
                  conflicts={conflicts(ing)}
                  onPress={() => toggle(ing)}
                />
              ))}
            </Card>
          </View>
        )}

        <TextField
          label="Special instructions"
          value={instructions}
          onChangeText={setInstructions}
          placeholder="e.g. Extra spicy, sauce on the side"
          maxLength={300}
          multiline
          style={styles.instructions}
        />
      </ScrollView>

      <BottomBar>
        <View style={styles.footer}>
          <QuantityStepper value={quantity} onChange={(n) => setQuantity(Math.max(1, n))} />
          <Button
            title={`Add to cart · ${formatMoney(unitPrice * quantity)}`}
            onPress={addToCart}
            loading={pricing}
            disabled={!!priceError}
            style={styles.flex}
          />
        </View>
      </BottomBar>
    </SafeAreaView>
  );
}

type RowState = 'required' | 'included' | 'removed' | 'extra' | 'added';

function IngredientRow({
  ing,
  state,
  conflicts,
  onPress,
}: {
  ing: Ingredient;
  state: RowState;
  conflicts: Allergen[];
  onPress: () => void;
}) {
  const hasAllergy = conflicts.length > 0;
  const tappable = state !== 'required';

  const icon: { name: IconName; color: string } = {
    required: { name: 'lock-closed', color: colors.textMuted },
    included: { name: 'checkmark-circle', color: colors.green },
    removed: { name: 'ellipse-outline', color: colors.textMuted },
    extra: { name: 'add-circle-outline', color: colors.textSecondary },
    added: { name: 'checkmark-circle', color: colors.green },
  }[state] as { name: IconName; color: string };

  // Subtitle: allergy notes take priority (FR-5.3).
  let subtitle: { text: string; danger?: boolean } | null = null;
  if (hasAllergy && state === 'included') subtitle = { text: 'Allergy – tap to remove', danger: true };
  else if (hasAllergy && state === 'required') subtitle = { text: "Allergy – can't be removed", danger: true };
  else if (hasAllergy && state === 'extra') subtitle = { text: `Contains ${allergenList(conflicts).toLowerCase()}`, danger: true };
  else if (state === 'removed') subtitle = { text: 'Removed' };
  else if (state === 'included' && ing.extraPrice > 0) subtitle = { text: `Remove to save ${formatMoney(ing.extraPrice)}` };

  // Right side: "Required", "−GH¢5.00" when removed (Figma fix #1), "+GH¢x" for extras.
  let right: React.ReactNode = null;
  if (state === 'required') right = <Text style={styles.required}>Required</Text>;
  else if (state === 'removed') {
    right = ing.extraPrice > 0 ? <Money value={-ing.extraPrice} positive style={styles.delta} /> : null;
  } else if (state === 'extra' || state === 'added') {
    right = <Money value={ing.extraPrice} signed positive={state === 'added'} style={styles.delta} />;
  }

  const a11yState = state === 'included' || state === 'added' ? 'on' : state === 'required' ? 'required' : 'off';

  return (
    <Pressable
      onPress={onPress}
      disabled={!tappable}
      accessibilityRole={tappable ? 'checkbox' : undefined}
      accessibilityState={tappable ? { checked: state === 'included' || state === 'added' } : undefined}
      accessibilityLabel={`${ing.name}, ${a11yState}${subtitle ? `, ${subtitle.text}` : ''}`}
      style={({ pressed }) => [styles.ingRow, pressed && { backgroundColor: colors.elevated }]}>
      <Ionicons name={icon.name} size={22} color={hasAllergy && state === 'included' ? colors.danger : icon.color} />
      <View style={styles.flex}>
        <Text style={[styles.ingName, state === 'removed' && styles.struck]}>{ing.name}</Text>
        {subtitle && <Text style={[styles.ingSub, subtitle.danger && { color: colors.danger }]}>{subtitle.text}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  pad: { padding: spacing.lg },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xl },
  hero: { height: 220, borderRadius: radius.card },
  heroHeader: { position: 'absolute', top: spacing.md, left: spacing.md, right: spacing.md },
  titleBlock: { gap: spacing.xs },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xs },
  price: { fontSize: 20, color: colors.green },
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  caption: { letterSpacing: 0.5 },
  ingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 56,
  },
  ingName: { color: colors.text, fontSize: 16 },
  struck: { textDecorationLine: 'line-through', color: colors.textMuted },
  ingSub: { color: colors.textSecondary, fontSize: 13, marginTop: 2 },
  required: { color: colors.textMuted, fontSize: 14 },
  delta: { fontSize: 15 },
  instructions: { height: 88, paddingTop: spacing.md, textAlignVertical: 'top' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
