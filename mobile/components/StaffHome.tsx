import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAuth } from '@/store/auth';
import { colors, spacing } from '@/theme/tokens';
import { AppText } from './AppText';
import { Button, type IconName } from './Button';
import { Card } from './Card';
import { ListRow } from './ListRow';
import { Screen } from './Screen';

interface StaffHomeProps {
  title: string;
  subtitle: string;
  /** What this role will be able to do, shown as a preview list. */
  upcoming: { icon: IconName; title: string; subtitle: string }[];
}

/** Placeholder home for courier, restaurant and agent roles. */
export function StaffHome({ title, subtitle, upcoming }: StaffHomeProps) {
  const user = useAuth((s) => s.user);
  const signOut = useAuth((s) => s.signOut);
  const [signingOut, setSigningOut] = useState(false);

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <View style={styles.header}>
        <AppText variant="small">Signed in as {user?.name}</AppText>
        <AppText variant="title">{title}</AppText>
        <AppText variant="small">{subtitle}</AppText>
      </View>

      <View style={styles.section}>
        <AppText variant="caption" style={styles.label}>
          COMING IN A LATER PHASE
        </AppText>
        <Card padded={false}>
          {upcoming.map((u) => (
            <ListRow key={u.title} icon={u.icon} iconColor={colors.green} title={u.title} subtitle={u.subtitle} />
          ))}
        </Card>
      </View>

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
  header: { gap: spacing.xs, marginTop: spacing.lg },
  section: { gap: spacing.sm },
  label: { letterSpacing: 0.5 },
});
