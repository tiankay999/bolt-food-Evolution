import { Stack } from 'expo-router';

import { colors } from '@/theme/tokens';

/** Customer area: the tabs, with restaurant / item / review / order / rider / arriving / chat / report / complaint screens pushed on top. */
export default function CustomerLayout() {
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="restaurant/[id]" />
      <Stack.Screen name="item/[id]" />
      <Stack.Screen name="review" />
      <Stack.Screen name="order/[id]" options={{ gestureEnabled: false }} />
      <Stack.Screen name="chat/[id]" />
      <Stack.Screen name="rider/[id]" />
      <Stack.Screen name="arriving/[id]" />
      <Stack.Screen name="demo" />
      <Stack.Screen name="report/[orderId]" />
      <Stack.Screen name="complaint/[id]" />
      <Stack.Screen name="complaints" />
    </Stack>
  );
}
