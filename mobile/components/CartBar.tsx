import { router } from 'expo-router';

import { selectItemCount, selectSubtotalPreview, useCart } from '@/store/cart';
import { formatMoney } from '@/utils/money';
import { BottomBar } from './BottomBar';
import { Button } from './Button';

/** "View cart · 2 items · GH¢80.00" footer, shown while the cart has items. */
export function CartBar({ inTabs = false }: { inTabs?: boolean }) {
  const count = useCart(selectItemCount);
  const subtotal = useCart(selectSubtotalPreview);
  if (count === 0) return null;

  const button = (
    <Button
      title={`View cart · ${count} item${count === 1 ? '' : 's'} · ${formatMoney(subtotal)}`}
      icon="bag-handle-outline"
      onPress={() => router.push('/review')}
    />
  );
  // Inside tabs the tab bar already handles the bottom inset.
  return inTabs ? button : <BottomBar>{button}</BottomBar>;
}
