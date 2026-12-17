export type ReservationStatus = 'Pending' | 'Confirmed' | 'Cancelled' | 'Expired' | 'Declined';
export type ReservationSource = 'Direct' | 'Waitlist';

/** Mirrors ReservationDto. */
export interface Reservation {
  id: string;
  spotId: string;
  spotLabel: string;
  zoneId: string;
  zoneName: string;
  date: string;
  status: ReservationStatus;
  source: ReservationSource;
  offerExpiresAt: string | null;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export interface MineQuery {
  from?: string;
  to?: string;
  status?: string;
  view?: string;
  page?: number;
  pageSize?: number;
}
