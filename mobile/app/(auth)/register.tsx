import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { AppText, Banner, Button, Screen, TextField } from '@/components';
import { useAuth } from '@/store/auth';
import { spacing } from '@/theme/tokens';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterScreen() {
  const register = useAuth((s) => s.register);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Same rules as the server, checked here first for quick feedback.
  const fieldErrors = {
    name: name.trim() ? undefined : 'Enter your name',
    email: EMAIL.test(email.trim()) ? undefined : 'Enter a valid email',
    password: password.length >= 8 ? undefined : 'At least 8 characters',
  };
  const valid = !fieldErrors.name && !fieldErrors.email && !fieldErrors.password;

  async function submit() {
    setTouched(true);
    if (!valid || loading) return;
    setError(null);
    setLoading(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        ...(phone.trim() ? { phone: phone.trim() } : {}),
      });
    } catch (err) {
      setError(errorMessage(err));
      setLoading(false);
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <Button title="Back" variant="outline" icon="chevron-back" compact onPress={() => router.back()} style={styles.back} />
        <AppText variant="title">Create account</AppText>
        <AppText variant="small">Customer accounts only. Staff use the demo accounts.</AppText>
      </View>

      {error && <Banner tone="danger" title="Couldn't create account" message={error} />}

      <View style={styles.form}>
        <TextField
          label="Full name"
          value={name}
          onChangeText={setName}
          placeholder="Akua Boateng"
          autoComplete="name"
          textContentType="name"
          error={touched ? fieldErrors.name : undefined}
        />
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="emailAddress"
          error={touched ? fieldErrors.email : undefined}
        />
        <TextField
          label="Phone (optional)"
          value={phone}
          onChangeText={setPhone}
          placeholder="024 000 0000"
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="At least 8 characters"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          error={touched ? fieldErrors.password : undefined}
          onSubmitEditing={submit}
        />
        <Button title="Create account" onPress={submit} loading={loading} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.xs },
  back: { alignSelf: 'flex-start', marginBottom: spacing.md },
  form: { gap: spacing.md },
});
