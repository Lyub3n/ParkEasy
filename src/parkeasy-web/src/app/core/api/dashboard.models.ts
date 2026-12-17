/** Mirrors ParkEasy.Api.Features.Dashboard DTOs; occupancy values are fractions 0..1. */
export interface DashboardSummary {
  from: string;
  to: string;
  totalReservations: number;
  averageOccupancy: number;
  cancellations: number;
  waitingNow: number;
}

export interface OccupancyPoint {
  date: string;
  zoneId: string;
  zoneName: string;
  activeSpots: number;
  confirmed: number;
  occupancy: number;
}

export interface TopUser {
  userId: string;
  fullName: string;
  confirmedCount: number;
}
