import { Image, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';

import { API_URL } from '@/api/config';
import { getToken } from '@/api/token';
import { useLoad } from '@/hooks/useLoad';

/**
 * An image from a private API route (proof and complaint photos). Sends the JWT in the
 * Authorization header, since those photos are never public.
 */
export function AuthImage({ path, style, label }: { path: string; style?: StyleProp<ImageStyle>; label: string }) {
  const { data: token } = useLoad(() => getToken(), []);
  if (!token) return <Image style={style} accessibilityLabel={label} />;
  return (
    <Image
      source={{ uri: `${API_URL}${path}`, headers: { Authorization: `Bearer ${token}` } }}
      style={style}
      contentFit="cover"
      transition={150}
      accessibilityLabel={label}
    />
  );
}
