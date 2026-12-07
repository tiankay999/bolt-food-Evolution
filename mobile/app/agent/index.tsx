import { StaffHome } from '@/components/StaffHome';

export default function AgentHome() {
  return (
    <StaffHome
      title="Support"
      subtitle="Escalated complaints"
      upcoming={[
        { icon: 'alert-circle-outline', title: 'Escalated complaints', subtitle: 'After 3 bot replies, or missing order / payment dispute' },
        { icon: 'images-outline', title: 'Review evidence', subtitle: 'Description and up to 3 photos' },
        { icon: 'cash-outline', title: 'Issue refunds', subtitle: 'Original payment method by default, or credit' },
      ]}
    />
  );
}
