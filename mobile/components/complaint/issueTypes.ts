import type { IconName } from '@/components/Button';
import type { ComplaintStatus, ComplaintType } from '@/types/domain';

/** The five issue types of FR-4.2, including Other (fix #2). */
export const ISSUE_TYPES: { type: ComplaintType; label: string; hint: string; icon: IconName }[] = [
  { type: 'missing_item', label: 'Missing item', hint: 'Something wasn’t in the bag', icon: 'bag-remove-outline' },
  { type: 'wrong_item', label: 'Wrong item', hint: 'Not what you ordered', icon: 'swap-horizontal-outline' },
  { type: 'late_delivery', label: 'Late delivery', hint: 'Arrived much later than promised', icon: 'time-outline' },
  { type: 'cold_food', label: 'Cold food', hint: 'Food wasn’t warm', icon: 'snow-outline' },
  { type: 'other', label: 'Other', hint: 'Anything else', icon: 'ellipsis-horizontal-circle-outline' },
];

export const STATUS_LABEL: Record<ComplaintStatus, string> = {
  received: 'Received',
  under_review: 'Under review',
  resolved: 'Resolved',
};

export const STATUS_TONE: Record<ComplaintStatus, 'warning' | 'green' | 'muted'> = {
  received: 'warning',
  under_review: 'warning',
  resolved: 'green',
};
