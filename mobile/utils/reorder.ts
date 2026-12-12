import { router } from 'expo-router';

import { useCart } from '@/store/cart';
import type { Order } from '@/types/api';
import { confirm } from './confirm';

/**
 * "Order again": puts a past order's items back in the cart and opens Review.
 * Prices shown are the old ones until the server re-quotes on the Review screen.
 */
export async function reorder(order: Order): Promise<void> {
  const r = order.restaurantId;
  if (typeof r !== 'object' || order.items.length === 0) return;

  const cart = useCart.getState();
  const otherRestaurant = cart.lines.length > 0 && cart.restaurantId !== r.id;
  if (otherRestaurant) {
    const ok = await confirm(
      'Start a new cart?',
      `Your cart has items from ${cart.restaurantName ?? 'another restaurant'}. Ordering again from ${r.name} will clear them.`,
      'New cart',
      true,
    );
    if (!ok) return;
  }

  order.items.forEach((item, i) => {
    cart.addLine(
      { id: r.id, name: r.name },
      {
        menuItemId: item.menuItemId,
        name: item.name,
        quantity: item.quantity,
        customizations: item.customizations.map((c) => ({ action: c.action, ingredient: c.ingredient, priceDelta: c.priceDelta })),
        specialInstructions: item.specialInstructions,
        unitPrice: item.unitPrice,
      },
      { replace: i === 0 && otherRestaurant },
    );
  });
  router.push('/review');
}
