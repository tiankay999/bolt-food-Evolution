import { StaffHome } from '@/components/StaffHome';

export default function CourierHome() {
  return (
    <StaffHome
      title="Courier"
      subtitle="Your assigned deliveries"
      upcoming={[
        { icon: 'navigate-outline', title: 'Assigned order & route', subtitle: 'Map with route line to restaurant and customer' },
        { icon: 'keypad-outline', title: 'Enter delivery PIN', subtitle: '4-digit PIN from the customer marks it delivered' },
        { icon: 'camera-outline', title: 'Proof photo', subtitle: 'Fallback when the customer can’t give the PIN' },
        { icon: 'chatbubbles-outline', title: 'Chat with customer', subtitle: 'From pick-up until delivered' },
      ]}
    />
  );
}
