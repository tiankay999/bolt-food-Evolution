import { useAuth } from '@/store/auth';
import { useCart } from '@/store/cart';
import { OptionSheet } from './OptionSheet';

/** Choose which saved address to deliver to. */
export function AddressPicker({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const addresses = useAuth((s) => s.user?.savedAddresses ?? []);
  const index = useCart((s) => s.addressIndex);
  const setIndex = useCart((s) => s.setAddressIndex);

  return (
    <OptionSheet
      visible={visible}
      onClose={onClose}
      title="Deliver to"
      selectedKey={String(Math.min(index, Math.max(0, addresses.length - 1)))}
      onSelect={(k) => setIndex(Number(k))}
      options={addresses.map((a, i) => ({
        key: String(i),
        icon: 'location-outline',
        title: a.label,
        subtitle: a.landmark || undefined,
      }))}
      footnote={addresses.length ? undefined : 'No saved addresses yet.'}
    />
  );
}
