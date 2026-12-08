import type { TrackingLeg } from '@/types/api';
import type { LatLng } from '@/types/domain';

export interface MapPoints {
  branch: LatLng;
  home: LatLng;
  courier: LatLng | null;
  /** Where the courier is heading; decides the route line. */
  leg?: TrackingLeg;
  /** The customer's live GPS, when they share it (FR-2.4). */
  customer?: LatLng | null;
}

/** The remaining route: courier → branch → home before pick-up, courier → home after. */
export function routeOf({ branch, home, courier, leg }: MapPoints): LatLng[] {
  if (leg === 'to_customer' || leg === 'at_door') return [courier ?? branch, home];
  return courier ? [courier, branch, home] : [branch, home];
}
