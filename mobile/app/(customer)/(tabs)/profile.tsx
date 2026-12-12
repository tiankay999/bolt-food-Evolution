import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';

import { fetchMe, updateMe } from '@/api/auth';
import { errorMessage } from '@/api/client';
import { AppText, Banner, Button, Card, Chip, ListRow, Screen } from '@/components';
import { useAuth } from '@/store/auth';
import { colors, spacing } from '@/theme/tokens';
import { ALLERGENS, type Allergen } from '@/types/domain';
import { ALLERGEN_LABELS } from '@/utils/allergens';
import { formatMoney } from '@/utils/money';

export default function ProfileScreen() {
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const signOut = useAuth((s) => s.signOut);

  const [selected, setSelected] = useState<Set<Allergen>>(new Set(user?.allergies ?? []));
  const [savingAllergies, setSavingAllergies] = useState(false);
  const [savingStudent, setSavingStudent] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  // Refresh counters that change on the server (completed orders, Bolt credit from refunds).
  useFocusEffect(
    useCallback(() => {
      fetchMe()
        .then(setUser)
        .catch(() => undefined); // keep showing the saved profile if offline
    }, [setUser]),
  );

  if (!user) return null;

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const saved = new Set(user.allergies);
  const dirty = selected.size !== saved.size || [...selected].some((a) => !saved.has(a));

  const toggleAllergy = (a: Allergen) => {
    const next = new Set(selected);
    if (next.has(a)) next.delete(a);
    else next.add(a);
    setSelected(next);
    setNotice(null);
  };

  async function saveAllergies() {
    setSavingAllergies(true);
    setNotice(null);
    try {
      // Keep the canonical order so the list reads the same everywhere.
      const updated = await updateMe({ allergies: ALLERGENS.filter((a) => selected.has(a)) });
      setUser(updated);
      setNotice({ tone: 'success', text: 'Allergies saved. Menus will flag them from now on.' });
    } catch (err) {
      setNotice({ tone: 'danger', text: errorMessage(err) });
    } finally {
      setSavingAllergies(false);
    }
  }

  async function setStudent(value: boolean) {
    setSavingStudent(true);
    setNotice(null);
    try {
      setUser(await updateMe({ isStudent: value }));
    } catch (err) {
      setNotice({ tone: 'danger', text: errorMessage(err) }); // switch stays at the saved value
    } finally {
      setSavingStudent(false);
    }
  }

  return (
    <Screen title="Profile">
      <Card style={styles.userCard}>
        <View style={styles.avatar}>
          <AppText variant="heading" style={{ color: colors.onGreen }}>
            {initials}
          </AppText>
        </View>
        <View style={styles.userText}>
          <AppText variant="heading">{user.name}</AppText>
          <AppText variant="small">{user.email}</AppText>
        </View>
      </Card>

      {notice && <Banner tone={notice.tone} title={notice.text} />}

      {/* Allergies (FR-5.3) */}
      <View style={styles.section}>
        <AppText variant="heading">Allergies</AppText>
        <AppText variant="small">
          We show a red warning on dishes that contain these, and the restaurant sees them on every order.
        </AppText>
        <View style={styles.chips}>
          {ALLERGENS.map((a) => (
            <Chip
              key={a}
              label={ALLERGEN_LABELS[a]}
              selected={selected.has(a)}
              tone="danger"
              onPress={() => toggleAllergy(a)}
              disabled={savingAllergies}
            />
          ))}
        </View>
        {dirty && (
          <View style={styles.saveRow}>
            <Button
              title="Cancel"
              variant="outline"
              compact
              onPress={() => setSelected(new Set(user.allergies))}
              disabled={savingAllergies}
              style={styles.flex}
            />
            <Button title="Save allergies" compact onPress={saveAllergies} loading={savingAllergies} style={styles.flex} />
          </View>
        )}
      </View>

      {/* Student status (FR-6.3) */}
      <Card style={styles.studentRow}>
        <View style={styles.flex}>
          <AppText variant="bodyStrong">Student</AppText>
          <AppText variant="small">
            {user.isStudent ? 'Student discount is applied automatically.' : 'Turn on to get the student discount.'}
          </AppText>
        </View>
        <Switch
          value={user.isStudent}
          onValueChange={setStudent}
          disabled={savingStudent}
          trackColor={{ true: colors.green, false: colors.elevated }}
          thumbColor={colors.text}
          accessibilityLabel="Student status"
        />
      </Card>

      <Card padded={false}>
        <ListRow
          icon="location-outline"
          title="Saved addresses"
          subtitle={user.savedAddresses.map((a) => a.label).join(' · ') || 'None saved'}
        />
        <ListRow icon="star-outline" title="Completed orders" right={String(user.completedOrders)} />
        <ListRow icon="wallet-outline" title="Evolt credit" right={formatMoney(user.boltCredit ?? 0)} />
        <ListRow icon="chatbox-ellipses-outline" title="My reports" subtitle="Issues you reported and their status" onPress={() => router.push('/complaints')} />
      </Card>

      <Card padded={false}>
        <ListRow
          icon="construct-outline"
          title="Demo controls"
          subtitle="Make an order late, change branch, assign a courier, arrive"
          onPress={() => router.push('/demo')}
        />
      </Card>

      <Button
        title="Sign out"
        variant="danger"
        icon="log-out-outline"
        loading={signingOut}
        onPress={async () => {
          setSigningOut(true);
          await signOut();
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  userCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userText: { flex: 1, gap: 2 },
  section: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
  saveRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  studentRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
