import { useAuth } from '@/store/auth';
import { useCart } from '@/store/cart';
import type { SavedAddress } from '@/types/domain';

/** The saved address the customer chose to deliver to (first one by default), or null if none saved. */
export function useDeliveryAddress(): SavedAddress | null {
  const addresses = useAuth((s) => s.user?.savedAddresses ?? []);
  const index = useCart((s) => s.addressIndex);
  return addresses[index] ?? addresses[0] ?? null;
}
