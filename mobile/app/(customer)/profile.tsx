import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Card, ListRow, Screen } from '@/components';
import { useAuth } from '@/store/auth';
import { colors, radius, spacing } from '@/theme/tokens';
import { allergenList } from '@/utils/allergens';

export default function ProfileScreen() {
  const user = useAuth((s) => s.user);
  const signOut = useAuth((s) => s.signOut);
  const [signingOut, setSigningOut] = useState(false);
  if (!user) return null;

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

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

      <Card padded={false}>
        <ListRow
          icon="warning-outline"
          iconColor={user.allergies.length ? colors.danger : undefined}
          title="Allergies"
          subtitle={user.allergies.length ? allergenList(user.allergies) : 'None saved'}
        />
        <ListRow
          icon="school-outline"
          title="Student status"
          subtitle={user.isStudent ? 'Student discount applies automatically' : 'Not a student'}
          right={user.isStudent ? <View style={styles.badge}><AppText variant="caption" style={styles.badgeText}>STUDENT</AppText></View> : undefined}
        />
        <ListRow
          icon="location-outline"
          title="Saved addresses"
          subtitle={`${user.savedAddresses.length} saved`}
        />
        <ListRow icon="star-outline" title="Completed orders" right={String(user.completedOrders)} />
      </Card>

      <Card padded={false}>
        <ListRow icon="construct-outline" title="Demo controls" subtitle="Force late order, branch change, courier… (later phase)" />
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
  badge: {
    backgroundColor: `${colors.green}26`,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: { color: colors.green, fontWeight: '700' },
});
