using Microsoft.EntityFrameworkCore;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Features.Availability;

public class AvailabilityService(AppDbContext db, ParkEasy.Api.Features.Waitlist.OfferExpiryService expiry)
{
    public async Task<AvailabilityDto> GetAsync(
        DateOnly date, Guid userId, Guid? zoneId, bool? hasEvCharger, bool? isAccessible, CancellationToken ct)
    {
        await expiry.ProcessExpiredAsync(ct);
        var zones = await db.Zones.AsNoTracking().Where(z => z.IsActive && (zoneId == null || z.Id == zoneId))
            .OrderBy(z => z.Name).ToListAsync(ct);
        var zoneIds = zones.Select(z => z.Id).ToList();

        var spotQuery = db.Spots.AsNoTracking().Where(s => s.IsActive && zoneIds.Contains(s.ZoneId));
        if (hasEvCharger == true)
        {
            spotQuery = spotQuery.Where(s => s.HasEvCharger);
        }
        if (isAccessible == true)
        {
            spotQuery = spotQuery.Where(s => s.IsAccessible);
        }
        var spots = await spotQuery.OrderBy(s => s.Label).ToListAsync(ct);

        var spotIds = spots.Select(s => s.Id).ToList();
        var active = await db.Reservations.AsNoTracking()
            .Where(r => r.Date == date && spotIds.Contains(r.SpotId)
                && (r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed))
            .Select(r => new { r.SpotId, r.UserId, r.Status })
            .ToListAsync(ct);
        var bySpot = active.ToDictionary(r => r.SpotId);

        // D-31: a caller who already holds an active reservation that day (any zone) cannot waitlist.
        var userHasActive = await db.Reservations.AsNoTracking()
            .AnyAsync(r => r.UserId == userId && r.Date == date
                && (r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed), ct);

        var result = new List<ZoneAvailabilityDto>();
        foreach (var zone in zones)
        {
            var zoneSpots = spots.Where(s => s.ZoneId == zone.Id).Select(s =>
            {
                var state = "free";
                if (bySpot.TryGetValue(s.Id, out var r))
                {
                    state = r.UserId == userId ? "mine"
                        : r.Status == ReservationStatus.Pending ? "offered" : "taken";
                }
                return new SpotAvailabilityDto(s.Id, s.Label, s.HasEvCharger, s.IsAccessible, state);
            }).ToList();
            var free = zoneSpots.Count(s => s.State == "free");
            result.Add(new ZoneAvailabilityDto(zone.Id, zone.Name, free, zoneSpots.Count,
                zoneSpots.Count > 0 && free == 0 && !userHasActive, zoneSpots));
        }
        return new AvailabilityDto(date, result);
    }
}
