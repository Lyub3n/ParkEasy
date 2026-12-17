import { SpotAvailability } from '../../core/api/availability.models';
import { Reservation } from '../../core/api/reservations.models';

export type SpotAction = 'reserve' | 'alreadyReserved' | 'cancel' | 'acceptOffer' | 'declineOffer';

const isActive = (r: Reservation): boolean => r.status === 'Pending' || r.status === 'Confirmed';

/**
 * Actions available on a tile (D-03, D-04, D-07). `mine` is the user's reservations
 * for the selected date; only Pending/Confirmed ones count. A tile in state `offered`
 * is an offer to ANOTHER user and has no actions; the user's own Pending offer shows
 * as state `mine` and gets accept/decline.
 */
export function actionsFor(spot: SpotAvailability, mine: readonly Reservation[]): SpotAction[] {
  const active = mine.filter(isActive);
  switch (spot.state) {
    case 'free':
      return active.length > 0 ? ['alreadyReserved'] : ['reserve'];
    case 'mine':
      if (active.some((r) => r.spotId === spot.id && r.status === 'Confirmed')) {
        return ['cancel'];
      }
      return active.some((r) => r.spotId === spot.id && r.status === 'Pending') ? ['acceptOffer', 'declineOffer'] : [];
    default:
      return [];
  }
}

export function reservationForSpot(spot: SpotAvailability, mine: readonly Reservation[]): Reservation | null {
  return mine.find((r) => r.spotId === spot.id && isActive(r)) ?? null;
}
