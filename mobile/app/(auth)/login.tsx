import { Link, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { API_URL } from '@/api/config';
import { errorMessage } from '@/api/client';
import { AppText, Banner, Button, Card, ListRow, Screen, TextField, type IconName } from '@/components';
import { useAuth } from '@/store/auth';
import { colors, spacing } from '@/theme/tokens';

const DEMO_PASSWORD = 'demo1234';

const DEMO_ACCOUNTS: { email: string; title: string; subtitle: string; icon: IconName }[] = [
  { email: 'customer@demo.com', title: 'Customer', subtitle: 'Akua · peanut allergy, student', icon: 'person-outline' },
  { email: 'courier@demo.com', title: 'Courier', subtitle: 'Kofi · Honda Ace 125', icon: 'bicycle-outline' },
  { email: 'restaurant@demo.com', title: 'Restaurant', subtitle: 'Golden Wok kitchen', icon: 'restaurant-outline' },
  { email: 'agent@demo.com', title: 'Support agent', subtitle: 'Efua · complaints & refunds', icon: 'headset-outline' },
];

export default function LoginScreen() {
  const signIn = useAuth((s) => s.signIn);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  /** Which button is busy: 'form' or a demo email. */
  const [busy, setBusy] = useState<string | null>(null);

  async function submit(which: string, e: string, p: string) {
    if (busy) return;
    setError(null);
    setBusy(which);
    try {
      await signIn(e, p);
      // The root layout switches to the right screens for this role.
    } catch (err) {
      setError(errorMessage(err));
      setBusy(null);
    }
  }

  const canSubmit = email.trim().length > 0 && password.length > 0;

  return (
    <Screen>
      {router.canGoBack() && (
        <Button title="Back" variant="outline" icon="chevron-back" compact onPress={() => router.back()} style={styles.back} />
      )}
      <View style={styles.header}>
        <AppText style={styles.brand}>Evolt</AppText>
        <AppText variant="title">Welcome back</AppText>
        <AppText variant="small">Sign in to order, deliver or manage orders.</AppText>
      </View>

      {error && <Banner tone="danger" title="Couldn't sign in" message={error} />}

      <View style={styles.form}>
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          returnKeyType="next"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
          secureTextEntry
          autoComplete="password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={() => canSubmit && submit('form', email, password)}
        />
        <Button
          title="Sign in"
          onPress={() => submit('form', email, password)}
          loading={busy === 'form'}
          disabled={!canSubmit || (!!busy && busy !== 'form')}
        />
      </View>

      <View style={styles.section}>
        <AppText variant="caption" style={styles.sectionLabel}>
          DEMO ACCOUNTS · ONE TAP
        </AppText>
        <Card padded={false}>
          {DEMO_ACCOUNTS.map((a) => (
            <ListRow
              key={a.email}
              icon={a.icon}
              iconColor={colors.green}
              title={a.title}
              subtitle={busy === a.email ? 'Signing in…' : a.subtitle}
              onPress={() => submit(a.email, a.email, DEMO_PASSWORD)}
            />
          ))}
        </Card>
      </View>

      <View style={styles.footer}>
        <AppText variant="small">New here? </AppText>
        <Link href="/register" style={styles.link}>
          Create an account
        </Link>
      </View>

      <AppText variant="caption" style={styles.meta}>
        Evolt is a student project for DCIT 321. Not affiliated with Bolt.{'\n'}API: {API_URL}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start' },
  header: { gap: spacing.xs, marginTop: spacing.md },
  brand: { color: colors.brand, fontSize: 28, fontWeight: '800', letterSpacing: -1, marginBottom: spacing.sm },
  form: { gap: spacing.md },
  section: { gap: spacing.sm },
  sectionLabel: { letterSpacing: 0.5 },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  link: { color: colors.green, fontSize: 14, fontWeight: '600' },
  meta: { textAlign: 'center', lineHeight: 18 },
});
