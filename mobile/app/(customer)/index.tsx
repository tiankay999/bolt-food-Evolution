import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText, Banner, Card, ListRow, Screen } from '@/components';
import { useAuth } from '@/store/auth';
import { spacing } from '@/theme/tokens';
import { allergenList } from '@/utils/allergens';

/** Home. Restaurant list arrives in a later phase. */
export default function HomeScreen() {
  const user = useAuth((s) => s.user);
  if (!user) return null;

  const firstName = user.name.split(' ')[0];
  const address = user.savedAddresses[0];

  return (
    <Screen>
      <View style={styles.header}>
        <AppText variant="small">Deliver to</AppText>
        <Card padded={false}>
          <ListRow
            icon="location-outline"
            title={address?.label ?? 'Add a delivery address'}
            subtitle={address?.landmark || undefined}
            onPress={() => router.push('/profile')}
          />
        </Card>
      </View>

      <AppText variant="title">Hi {firstName}, hungry?</AppText>

      {user.allergies.length > 0 && (
        <Banner
          tone="danger"
          icon="warning-outline"
          title={`Allergy: ${allergenList(user.allergies)}`}
          message="We'll flag dishes that contain these and tell the restaurant on every order."
        />
      )}

      <Card>
        <AppText variant="heading">Restaurants near you</AppText>
        <AppText variant="small" style={styles.muted}>
          Restaurant list and menus come in the next phase.
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.sm },
  muted: { marginTop: spacing.xs },
});
