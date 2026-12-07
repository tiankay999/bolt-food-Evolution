import { StaffHome } from '@/components/StaffHome';

export default function RestaurantHome() {
  return (
    <StaffHome
      title="Restaurant"
      subtitle="Incoming orders for your kitchen"
      upcoming={[
        { icon: 'receipt-outline', title: 'Incoming orders', subtitle: 'Accept and start preparing' },
        { icon: 'warning-outline', title: 'Customer allergies', subtitle: 'Shown prominently on every order' },
        { icon: 'checkbox-outline', title: 'Item checklist', subtitle: 'Tick every item before marking ready' },
        { icon: 'chatbubbles-outline', title: 'Chat with customer', subtitle: 'Until the order is ready' },
      ]}
    />
  );
}
