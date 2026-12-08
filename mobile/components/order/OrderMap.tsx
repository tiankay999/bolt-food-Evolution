import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline, type MapStyleElement } from 'react-native-maps';

import { colors, radius } from '@/theme/tokens';
import type { IconName } from '../Button';
import { routeOf, type MapPoints } from './routePoints';

/** Dark Google map on Android (iOS uses Apple Maps in dark mode). */
const DARK_STYLE: MapStyleElement[] = [
  { elementType: 'geometry', stylers: [{ color: '#1d1d1d' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#8a8a8a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#1d1d1d' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#2c2c2c' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0e1a24' }] },
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
];

function Pin({ icon, color }: { icon: IconName; color: string }) {
  return (
    <View style={[styles.pin, { backgroundColor: color }]}>
      <Ionicons name={icon} size={16} color={colors.onGreen} />
    </View>
  );
}

/** Route line plus branch, home and courier markers. Refits when the route changes. */
export function OrderMap(props: MapPoints & { height?: number }) {
  const { branch, home, courier, customer, leg, height = 220 } = props;
  const map = useRef<MapView>(null);
  const route = routeOf(props);
  const hasCourier = !!courier;

  // Refit when the leg changes (not on every courier move, so the user can pan).
  useEffect(() => {
    map.current?.fitToCoordinates(routeOf({ branch, home, courier, leg }).map(toCoord), {
      edgePadding: { top: 48, right: 48, bottom: 48, left: 48 },
      animated: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leg, hasCourier, branch.lat, branch.lng, home.lat, home.lng]);

  return (
    <View style={[styles.wrap, { height }]}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{
          latitude: (branch.lat + home.lat) / 2,
          longitude: (branch.lng + home.lng) / 2,
          latitudeDelta: Math.abs(branch.lat - home.lat) * 2 + 0.02,
          longitudeDelta: Math.abs(branch.lng - home.lng) * 2 + 0.02,
        }}
        customMapStyle={DARK_STYLE}
        userInterfaceStyle="dark"
        toolbarEnabled={false}
        accessibilityLabel="Map with the route from the restaurant to you">
        <Polyline coordinates={route.map(toCoord)} strokeColor={colors.green} strokeWidth={4} lineDashPattern={[1]} />
        <Marker coordinate={toCoord(branch)} title="Restaurant" anchor={{ x: 0.5, y: 0.5 }}>
          <Pin icon="restaurant" color={colors.warning} />
        </Marker>
        <Marker coordinate={toCoord(home)} title="You" anchor={{ x: 0.5, y: 0.5 }}>
          <Pin icon="home" color={colors.text} />
        </Marker>
        {customer && (
          <Marker coordinate={toCoord(customer)} title="Your live location" anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.me} />
          </Marker>
        )}
        {courier && (
          <Marker coordinate={toCoord(courier)} title="Courier" anchor={{ x: 0.5, y: 0.5 }}>
            <Pin icon="bicycle" color={colors.green} />
          </Marker>
        )}
      </MapView>
    </View>
  );
}

const toCoord = (p: { lat: number; lng: number }) => ({ latitude: p.lat, longitude: p.lng });

const styles = StyleSheet.create({
  wrap: { borderRadius: radius.card, overflow: 'hidden', backgroundColor: colors.card },
  pin: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.bg,
  },
  me: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#3B82F6', borderWidth: 3, borderColor: colors.text },
});
