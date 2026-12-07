import { DarkTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppText, Banner, Button } from '@/components';
import { useAuth } from '@/store/auth';
import { colors, spacing } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync();

const appTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: colors.green,
    background: colors.bg,
    card: colors.bg,
    text: colors.text,
    border: colors.elevated,
    notification: colors.danger,
  },
};

export default function RootLayout() {
  const status = useAuth((s) => s.status);
  const role = useAuth((s) => s.user?.role);
  const bootstrap = useAuth((s) => s.bootstrap);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync();
  }, [status]);

  const signedIn = status === 'signedIn';

  return (
    <SafeAreaProvider>
      <ThemeProvider value={appTheme}>
        <StatusBar style="light" />
        {status === 'loading' ? null : status === 'unreachable' ? (
          <ServerUnreachable />
        ) : (
          // Each role only ever sees its own screens; signed-out users only see (auth).
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
            <Stack.Protected guard={!signedIn}>
              <Stack.Screen name="(auth)" />
            </Stack.Protected>
            <Stack.Protected guard={signedIn && role === 'customer'}>
              <Stack.Screen name="(customer)" />
            </Stack.Protected>
            <Stack.Protected guard={signedIn && role === 'courier'}>
              <Stack.Screen name="courier" />
            </Stack.Protected>
            <Stack.Protected guard={signedIn && role === 'restaurant'}>
              <Stack.Screen name="restaurant" />
            </Stack.Protected>
            <Stack.Protected guard={signedIn && role === 'agent'}>
              <Stack.Screen name="agent" />
            </Stack.Protected>
          </Stack>
        )}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Saved session, but the API is down or unreachable. Never silently signs the user out. */
function ServerUnreachable() {
  const message = useAuth((s) => s.startupError);
  const bootstrap = useAuth((s) => s.bootstrap);
  const signOut = useAuth((s) => s.signOut);

  return (
    <View style={styles.center}>
      <AppText variant="heading">{"Can't connect"}</AppText>
      <Banner tone="warning" title="Server unreachable" message={message ?? undefined} />
      <Button title="Try again" icon="refresh" onPress={bootstrap} />
      <Button title="Sign out" variant="outline" onPress={signOut} />
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: colors.bg,
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.lg,
  },
});
