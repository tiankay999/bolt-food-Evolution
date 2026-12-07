import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet } from 'react-native';

import { AppText, Card, Screen } from '@/components';
import { colors, spacing } from '@/theme/tokens';

export default function OrdersScreen() {
  return (
    <Screen title="Orders">
      <Card style={styles.empty}>
        <Ionicons name="receipt-outline" size={40} color={colors.textMuted} />
        <AppText variant="bodyStrong">No orders yet</AppText>
        <AppText variant="small" style={styles.center}>
          Your active and past orders will show here.
        </AppText>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
  center: { textAlign: 'center' },
});
