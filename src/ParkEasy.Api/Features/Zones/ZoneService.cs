using Microsoft.EntityFrameworkCore;
using Npgsql;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Features.Zones;

public class ZoneService(AppDbContext db, OfficeClock clock, ParkEasy.Api.Features.Waitlist.WaitlistOfferService offers)
{
    internal static bool IsUniqueViolation(DbUpdateException ex) =>
        ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation };

    private static ZoneDto ToDto(Zone z) => new(z.Id, z.Name, z.Description, z.IsActive);

    public async Task<List<ZoneDto>> ListAsync(bool includeInactive, CancellationToken ct)
    {
        var query = db.Zones.AsNoTracking();
        if (!includeInactive)
        {
            query = query.Where(z => z.IsActive);
        }
        var zones = await query.OrderBy(z => z.Name).ToListAsync(ct);
        return zones.Select(ToDto).ToList();
    }

    public async Task<ZoneDto?> GetAsync(Guid id, CancellationToken ct)
    {
        var zone = await db.Zones.AsNoTracking().FirstOrDefaultAsync(z => z.Id == id, ct);
        return zone is null ? null : ToDto(zone);
    }

    public async Task<ServiceResult<ZoneDto>> CreateAsync(ZoneRequest request, CancellationToken ct)
    {
        var name = request.Name.Trim();
        if (await db.Zones.AnyAsync(z => z.Name.ToLower() == name.ToLower(), ct))
        {
            return new(ZoneOutcome.Duplicate);
        }
        var zone = new Zone { Id = Guid.NewGuid(), Name = name, Description = request.Description?.Trim() };
        db.Zones.Add(zone);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return new(ZoneOutcome.Duplicate);
        }
        return new(ZoneOutcome.Ok, ToDto(zone));
    }

    public async Task<ServiceResult<ZoneDto>> UpdateAsync(Guid id, ZoneRequest request, CancellationToken ct)
    {
        var zone = await db.Zones.FirstOrDefaultAsync(z => z.Id == id, ct);
        if (zone is null)
        {
            return new(ZoneOutcome.NotFound);
        }
        var name = request.Name.Trim();
        if (await db.Zones.AnyAsync(z => z.Id != id && z.Name.ToLower() == name.ToLower(), ct))
        {
            return new(ZoneOutcome.Duplicate);
        }
        zone.Name = name;
        zone.Description = request.Description?.Trim();
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return new(ZoneOutcome.Duplicate);
        }
        return new(ZoneOutcome.Ok, ToDto(zone));
    }

    // ---- Activate / deactivate (D-08, D-09, D-10) ----

    public async Task<ServiceResult<ZoneDto>> SetZoneActiveAsync(Guid id, bool active, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        var locked = await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Zones\" WHERE \"Id\" = {id} FOR UPDATE", ct);
        var zone = await db.Zones.FirstOrDefaultAsync(z => z.Id == id, ct);
        if (zone is null)
        {
            return new(ZoneOutcome.NotFound);
        }
        if (!active && zone.IsActive)
        {
            var today = clock.Today;
            var hasFuture = await db.Reservations.AnyAsync(r => r.Spot!.ZoneId == id
                && (r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed)
                && r.Date >= today, ct);
            if (hasFuture)
            {
                return new(ZoneOutcome.HasFutureReservations);
            }
            await db.WaitlistEntries
                .Where(w => w.ZoneId == id && w.Status == WaitlistStatus.Waiting)
                .ExecuteUpdateAsync(s => s.SetProperty(w => w.Status, WaitlistStatus.Cancelled), ct);
        }
        zone.IsActive = active;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        var zoneDto = ToDto(zone);
        if (active)
        {
            await offers.ProcessWaitingForZoneAsync(id, ct);
        }
        return new(ZoneOutcome.Ok, zoneDto);
    }

    // ---- Spots ----

    private static SpotDto ToDto(Spot s) => new(s.Id, s.ZoneId, s.Label, s.HasEvCharger, s.IsAccessible, s.IsActive);

    public async Task<ServiceResult<List<SpotDto>>> ListSpotsAsync(Guid zoneId, bool includeInactive, CancellationToken ct)
    {
        if (!await db.Zones.AnyAsync(z => z.Id == zoneId, ct))
        {
            return new(ZoneOutcome.NotFound);
        }
        var query = db.Spots.AsNoTracking().Where(s => s.ZoneId == zoneId);
        if (!includeInactive)
        {
            query = query.Where(s => s.IsActive);
        }
        var spots = await query.OrderBy(s => s.Label).ToListAsync(ct);
        return new(ZoneOutcome.Ok, spots.Select(ToDto).ToList());
    }

    public async Task<SpotDto?> GetSpotAsync(Guid id, CancellationToken ct)
    {
        var spot = await db.Spots.AsNoTracking().FirstOrDefaultAsync(s => s.Id == id, ct);
        return spot is null ? null : ToDto(spot);
    }

    public async Task<ServiceResult<SpotDto>> CreateSpotAsync(Guid zoneId, SpotRequest request, CancellationToken ct)
    {
        if (!await db.Zones.AnyAsync(z => z.Id == zoneId, ct))
        {
            return new(ZoneOutcome.NotFound);
        }
        var label = request.Label.Trim();
        if (await db.Spots.AnyAsync(s => s.ZoneId == zoneId && s.Label.ToLower() == label.ToLower(), ct))
        {
            return new(ZoneOutcome.Duplicate);
        }
        var spot = new Spot
        {
            Id = Guid.NewGuid(),
            ZoneId = zoneId,
            Label = label,
            HasEvCharger = request.HasEvCharger,
            IsAccessible = request.IsAccessible,
        };
        db.Spots.Add(spot);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return new(ZoneOutcome.Duplicate);
        }
        var createdDto = ToDto(spot);
        await offers.ProcessWaitingForZoneAsync(zoneId, ct);
        return new(ZoneOutcome.Ok, createdDto);
    }

    public async Task<ServiceResult<SpotDto>> UpdateSpotAsync(Guid id, SpotRequest request, CancellationToken ct)
    {
        var spot = await db.Spots.FirstOrDefaultAsync(s => s.Id == id, ct);
        if (spot is null)
        {
            return new(ZoneOutcome.NotFound);
        }
        var label = request.Label.Trim();
        if (await db.Spots.AnyAsync(s => s.ZoneId == spot.ZoneId && s.Id != id && s.Label.ToLower() == label.ToLower(), ct))
        {
            return new(ZoneOutcome.Duplicate);
        }
        spot.Label = label;
        spot.HasEvCharger = request.HasEvCharger;
        spot.IsAccessible = request.IsAccessible;
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return new(ZoneOutcome.Duplicate);
        }
        var updatedDto = ToDto(spot);
        await offers.ProcessWaitingForZoneAsync(spot.ZoneId, ct);
        return new(ZoneOutcome.Ok, updatedDto);
    }

    public async Task<ServiceResult<SpotDto>> SetSpotActiveAsync(Guid id, bool active, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Spots\" WHERE \"Id\" = {id} FOR UPDATE", ct);
        var spot = await db.Spots.FirstOrDefaultAsync(s => s.Id == id, ct);
        if (spot is null)
        {
            return new(ZoneOutcome.NotFound);
        }
        if (!active && spot.IsActive)
        {
            var today = clock.Today;
            var hasFuture = await db.Reservations.AnyAsync(r => r.SpotId == id
                && (r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed)
                && r.Date >= today, ct);
            if (hasFuture)
            {
                return new(ZoneOutcome.HasFutureReservations);
            }
        }
        spot.IsActive = active;
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        var spotDto = ToDto(spot);
        if (active)
        {
            await offers.ProcessWaitingForZoneAsync(spot.ZoneId, ct);
        }
        return new(ZoneOutcome.Ok, spotDto);
    }
}
