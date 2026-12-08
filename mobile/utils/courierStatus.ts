import type { OrderView } from '@/types/api';

/** What the courier is doing right now, in the customer's words, plus a tone for the pill. */
export function courierStatus(order: Pick<OrderView, 'status' | 'tracking'>): { label: string; tone: 'green' | 'warning' | 'muted' } {
  if (order.status === 'delivered') return { label: 'Delivered', tone: 'muted' };
  if (order.status === 'cancelled') return { label: 'Cancelled', tone: 'muted' };
  switch (order.tracking?.leg) {
    case 'to_branch':
      return { label: 'Heading to the restaurant', tone: 'warning' };
    case 'waiting':
      return { label: 'Waiting for your food', tone: 'warning' };
    case 'to_customer':
      return { label: order.status === 'arriving' ? 'Almost there' : 'On the way to you', tone: 'green' };
    case 'at_door':
      return { label: 'At your door', tone: 'green' };
    default:
      return { label: 'Assigned to your order', tone: 'warning' };
  }
}

/** Whole minutes until the courier reaches the door (0 when there), or null before pick-up. */
export function minutesAway(order: Pick<OrderView, 'tracking'>, deviceNow: number, clockOffset = 0): number | null {
  const t = order.tracking;
  if (t?.leg === 'at_door') return 0;
  if (t?.leg !== 'to_customer') return null;
  return Math.max(0, Math.ceil((new Date(t.endAt).getTime() - clockOffset - deviceNow) / 60_000));
}
