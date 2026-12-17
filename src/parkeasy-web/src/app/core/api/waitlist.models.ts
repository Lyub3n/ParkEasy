export type WaitlistStatus = 'Waiting' | 'Offered' | 'Fulfilled' | 'Cancelled' | 'Expired' | 'Superseded' | string;

/** Mirrors WaitlistEntryDto. `date` is yyyy-MM-dd; `createdAt` and `offerExpiresAt` are UTC. */
export interface WaitlistEntry {
  id: string;
  zoneId: string;
  zoneName: string;
  date: string;
  requireEvCharger: boolean;
  requireAccessible: boolean;
  status: WaitlistStatus;
  offeredReservationId: string | null;
  offerExpiresAt: string | null;
  createdAt: string;
}

export interface JoinWaitlistRequest {
  zoneId: string;
  date: string;
  requireEvCharger: boolean;
  requireAccessible: boolean;
}
