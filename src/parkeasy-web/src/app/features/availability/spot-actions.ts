import { SpotAvailability } from '../../core/api/availability.models';
import { Reservation } from '../../core/api/reservations.models';

export type SpotAction = 'reserve' | 'alreadyReserved' | 'cancel';

const isActive = (r: Reservation): boolean => r.status === 'Pending' || r.status === 'Confirmed';

/**
 * Actions available on a tile (D-03, D-04). `mine` is the user's reservations
 * for the selected date; only Pending/Confirmed ones count.
 * Offer actions for Pending/offered tiles belong to plan 05-03.
 */
export function actionsFor(spot: SpotAvailability, mine: readonly Reservation[]): SpotAction[] {
  const active = mine.filter(isActive);
  switch (spot.state) {
    case 'free':
      return active.length > 0 ? ['alreadyReserved'] : ['reserve'];
    case 'mine':
      return active.some((r) => r.spotId === spot.id && r.status === 'Confirmed') ? ['cancel'] : [];
    default:
      return [];
  }
}

export function reservationForSpot(spot: SpotAvailability, mine: readonly Reservation[]): Reservation | null {
  return mine.find((r) => r.spotId === spot.id && isActive(r)) ?? null;
}
