import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { shareLiveLocation } from '@/api/orders';
import { colors, spacing } from '@/theme/tokens';
import type { LatLng } from '@/types/domain';
import { AppText } from '../AppText';
import { Card } from '../Card';

/**
 * FR-2.4: share live GPS with the courier for the final leg. Off by default; stops when
 * turned off, when the screen closes, or when the order leaves the final leg.
 */
export function LiveLocationToggle({
  orderId,
  onLocation,
  disabledReason,
}: {
  orderId: string;
  onLocation?: (p: LatLng | null) => void;
  /** Set when sharing isn't possible yet (before pick-up): shown instead of the switch working. */
  disabledReason?: string;
}) {
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sub = useRef<Location.LocationSubscription | null>(null);

  const stop = () => {
    const wasOn = !!sub.current;
    sub.current?.remove();
    sub.current = null;
    if (wasOn) shareLiveLocation(orderId, null).catch(() => undefined);
  };

  // Stop sharing when the screen closes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => stop, [orderId]);

  async function toggle(value: boolean) {
    setError(null);
    if (!value) {
      stop();
      setOn(false);
      onLocation?.(null);
      return;
    }
    setBusy(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location permission was not given. You can allow it in Settings.');
        return;
      }
      sub.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.Balanced, timeInterval: 10_000, distanceInterval: 15 },
        ({ coords }) => {
          const p = { lat: coords.latitude, lng: coords.longitude };
          onLocation?.(p);
          shareLiveLocation(orderId, p).catch((err) => setError(errorMessage(err)));
        },
      );
      setOn(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.row}>
      <View style={styles.text}>
        <AppText variant="bodyStrong">Share my live location</AppText>
        <AppText variant="small">
          {disabledReason ??
            (on ? 'Your courier can see where you are until delivery.' : 'Helps your courier find you for the last few metres.')}
        </AppText>
        {error && <AppText variant="small" style={{ color: colors.danger }}>{error}</AppText>}
      </View>
      <Switch
        value={on}
        onValueChange={toggle}
        disabled={busy || !!disabledReason}
        trackColor={{ true: colors.green, false: colors.elevated }}
        thumbColor={colors.text}
        accessibilityLabel="Share my live location with the courier"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  text: { flex: 1, gap: 2 },
});
