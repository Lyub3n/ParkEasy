using Microsoft.EntityFrameworkCore;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Features.Dashboard;

public class DashboardService(AppDbContext db)
{
    public const int MaxPeriodDays = 92;
    public const int MaxTake = 50;
    public const int MaxPageSize = 100;

    /// <summary>Returns an error detail, or null when the period is valid.</summary>
    public static string? ValidatePeriod(DateOnly? from, DateOnly? to)
    {
        if (from is null || to is null)
        {
            return "from and to are required.";
        }
        if (from > to)
        {
            return "from must not be after to.";
        }
        if (to.Value.DayNumber - from.Value.DayNumber + 1 > MaxPeriodDays)
        {
            return $"The period must not exceed {MaxPeriodDays} days.";
        }
        return null;
    }

    public async Task<DashboardSummaryDto> SummaryAsync(DateOnly from, DateOnly to, CancellationToken ct)
    {
        var total = await db.Reservations.CountAsync(r => r.Date >= from && r.Date <= to, ct);
        var cancellations = await db.Reservations.CountAsync(
            r => r.Date >= from && r.Date <= to && r.Status == ReservationStatus.Cancelled, ct);
        var waiting = await db.WaitlistEntries.CountAsync(w => w.Status == WaitlistStatus.Waiting, ct);
        var points = await OccupancyAsync(from, to, null, ct);
        var avg = points.Count == 0 ? 0 : points.Average(p => p.Occupancy);
        return new DashboardSummaryDto(from, to, total, avg, cancellations, waiting);
    }

    public async Task<List<OccupancyPointDto>> OccupancyAsync(
        DateOnly from, DateOnly to, Guid? zoneId, CancellationToken ct)
    {
        var zones = await db.Zones.AsNoTracking()
            .Where(z => z.IsActive && (zoneId == null || z.Id == zoneId))
            .Select(z => new { z.Id, z.Name, Active = z.Spots.Count(s => s.IsActive) })
            .OrderBy(z => z.Name).ThenBy(z => z.Id)
            .ToListAsync(ct);

        var confirmed = await db.Reservations.AsNoTracking()
            .Where(r => r.Status == ReservationStatus.Confirmed && r.Date >= from && r.Date <= to
                        && (zoneId == null || r.Spot!.ZoneId == zoneId))
            .GroupBy(r => new { r.Spot!.ZoneId, r.Date })
            .Select(g => new { g.Key.ZoneId, g.Key.Date, Count = g.Count() })
            .ToListAsync(ct);
        var lookup = confirmed.ToDictionary(c => (c.ZoneId, c.Date), c => c.Count);

        var result = new List<OccupancyPointDto>();
        for (var d = from; d <= to; d = d.AddDays(1))
        {
            foreach (var z in zones)
            {
                var count = lookup.GetValueOrDefault((z.Id, d));
                var occupancy = z.Active == 0 ? 0 : (double)count / z.Active;
                result.Add(new OccupancyPointDto(d, z.Id, z.Name, z.Active, count, occupancy));
            }
        }
        return result;
    }

    public async Task<List<TopUserDto>> TopUsersAsync(DateOnly from, DateOnly to, int take, CancellationToken ct)
    {
        var rows = await db.Reservations.AsNoTracking()
            .Where(r => r.Status == ReservationStatus.Confirmed && r.Date >= from && r.Date <= to)
            .GroupBy(r => new { r.UserId, r.User!.FullName })
            .Select(g => new { g.Key.UserId, g.Key.FullName, Count = g.Count() })
            .OrderByDescending(u => u.Count).ThenBy(u => u.FullName).ThenBy(u => u.UserId)
            .Take(take)
            .ToListAsync(ct);
        return rows.Select(u => new TopUserDto(u.UserId, u.FullName, u.Count)).ToList();
    }

    public async Task<AdminReservationPageDto> ListReservationsAsync(
        DateOnly date, Guid? zoneId, int page, int pageSize, CancellationToken ct)
    {
        var query = db.Reservations.AsNoTracking()
            .Where(r => r.Date == date && (zoneId == null || r.Spot!.ZoneId == zoneId));
        var total = await query.CountAsync(ct);
        var items = await query
            .OrderBy(r => r.Spot!.Zone!.Name).ThenBy(r => r.Spot!.Label).ThenBy(r => r.CreatedAt).ThenBy(r => r.Id)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(r => new AdminReservationDto(
                r.Id, r.Date, r.Status.ToString(), r.Source.ToString(), r.UserId, r.User!.FullName,
                r.SpotId, r.Spot!.Label, r.Spot.ZoneId, r.Spot.Zone!.Name))
            .ToListAsync(ct);
        return new AdminReservationPageDto(items, total, page, pageSize);
    }
}
