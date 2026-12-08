import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { fetchComplaints } from '@/api/complaints';
import { AppText, Banner, Card, Header, ListRow, Screen, StatusPill } from '@/components';
import { ISSUE_TYPES, STATUS_LABEL, STATUS_TONE } from '@/components/complaint/issueTypes';
import { useLoad } from '@/hooks/useLoad';
import { colors, spacing } from '@/theme/tokens';
import { formatClock } from '@/utils/time';

/** Profile → My reports: every complaint and its status (FR-4.3). */
export default function MyReportsScreen() {
  const { data, error, reload } = useLoad((signal) => fetchComplaints(signal), []);

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <Header title="My reports" />
      {error && <Banner tone="danger" title="Couldn't load your reports" message={error} actionLabel="Retry" onAction={reload} />}
      {!data && !error && <ActivityIndicator color={colors.green} style={{ marginTop: spacing.xxl }} />}
      {data && data.length === 0 && (
        <Card style={styles.empty}>
          <AppText variant="heading">No reports</AppText>
          <AppText variant="small" style={styles.center}>
            If something goes wrong with an order, report it from the order within 24 hours of delivery.
          </AppText>
        </Card>
      )}
      {data && data.length > 0 && (
        <Card padded={false}>
          {data.map((c) => (
            <ListRow
              key={c.id}
              icon={ISSUE_TYPES.find((t) => t.type === c.type)?.icon}
              title={`${c.typeLabel} · ${c.restaurantName}`}
              subtitle={`Reported ${formatClock(c.createdAt)}`}
              right={<StatusPill label={STATUS_LABEL[c.status]} tone={STATUS_TONE[c.status]} />}
              onPress={() => router.push({ pathname: '/complaint/[id]', params: { id: c.id } })}
            />
          ))}
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
  center: { textAlign: 'center' },
});
