namespace ParkEasy.Api.Features.Dashboard;

/// <summary>
/// Summary over [From, To] (inclusive, office days).
/// TotalReservations: all Reservation rows of any status whose Date is in the period.
/// Cancellations: rows with Status Cancelled only (Declined offers are not counted, D-16).
/// WaitingNow: waitlist entries with Status Waiting right now (not period-bound).
/// AverageOccupancy: mean over active zones and days of Confirmed / active spots (0 when a zone has no active spots).
/// </summary>
public record DashboardSummaryDto(
    DateOnly From, DateOnly To, int TotalReservations, double AverageOccupancy, int Cancellations, int WaitingNow);

/// <summary>Occupancy of a zone on a day = Confirmed reservations / active spots (D-14).</summary>
public record OccupancyPointDto(
    DateOnly Date, Guid ZoneId, string ZoneName, int ActiveSpots, int Confirmed, double Occupancy);

public record TopUserDto(Guid UserId, string FullName, int ConfirmedCount);

public record AdminReservationDto(
    Guid Id, DateOnly Date, string Status, string Source, Guid UserId, string UserName,
    Guid SpotId, string SpotLabel, Guid ZoneId, string ZoneName);

public record AdminReservationPageDto(
    IReadOnlyList<AdminReservationDto> Items, int Total, int Page, int PageSize);
