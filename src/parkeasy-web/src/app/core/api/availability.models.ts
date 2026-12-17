export type SpotState = 'free' | 'taken' | 'mine' | 'offered';

export interface SpotAvailability {
  id: string;
  label: string;
  hasEvCharger: boolean;
  isAccessible: boolean;
  state: SpotState;
}

export interface ZoneAvailability {
  zoneId: string;
  zoneName: string;
  free: number;
  total: number;
  /** Parsed from the API but intentionally not rendered in Phase 4. */
  canWaitlist: boolean;
  spots: SpotAvailability[];
}

export interface Availability {
  date: string;
  zones: ZoneAvailability[];
}

export interface AvailabilityQuery {
  date: string;
  zoneId?: string | null;
  hasEvCharger?: boolean;
  isAccessible?: boolean;
}
