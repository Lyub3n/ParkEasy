using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Features.Reservations;

public class ReservationService(AppDbContext db, OfficeClock clock)
{
    public const string SpotDateIndex = "UX_Reservation_Spot_Date_Active";
    public const string UserDateIndex = "UX_Reservation_User_Date_Active";

    private static ReservationDto ToDto(Reservation r, Spot s, Zone z) =>
        new(r.Id, r.SpotId, s.Label, s.ZoneId, z.Name, r.Date, r.Status.ToString(), r.Source.ToString(), r.OfferExpiresAt);

    // ---- Create (RES-03, RES-04, D-10, D-18) ----

    public Task<ResResult<ReservationDto>> CreateAsync(Guid userId, Guid spotId, DateOnly date, CancellationToken ct) =>
        DeadlockRetry.RunAsync(() => CreateOnceAsync(userId, spotId, date, ct), db.ChangeTracker.Clear);

    private async Task<ResResult<ReservationDto>> CreateOnceAsync(Guid userId, Guid spotId, DateOnly date, CancellationToken ct)
    {
        if (!clock.IsWithinHorizon(date))
        {
            return new(ApiErrors.DateOutOfRange());
        }

        var zoneId = await db.Spots.AsNoTracking().Where(s => s.Id == spotId)
            .Select(s => (Guid?)s.ZoneId).FirstOrDefaultAsync(ct);
        if (zoneId is null)
        {
            return new(ApiErrors.NotFound("Spot not found."));
        }

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Lock order is always zone, then spot (matches deactivation).
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Zones\" WHERE \"Id\" = {zoneId.Value} FOR SHARE", ct);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Spots\" WHERE \"Id\" = {spotId} FOR SHARE", ct);

        var spot = await db.Spots.AsNoTracking().Include(s => s.Zone).FirstAsync(s => s.Id == spotId, ct);
        if (!spot.IsActive || !spot.Zone!.IsActive)
        {
            return new(ApiErrors.SpotInactive());
        }

        var now = clock.NowUtc;
        var reservation = new Reservation
        {
            Id = Guid.NewGuid(),
            SpotId = spotId,
            UserId = userId,
            Date = date,
            Status = ReservationStatus.Confirmed,
            Source = ReservationSource.Direct,
            CreatedAt = now,
            UpdatedAt = now,
        };
        db.Reservations.Add(reservation);
        try
        {
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation
        } pg)
        {
            db.ChangeTracker.Clear();
            return pg.ConstraintName switch
            {
                SpotDateIndex => new(ApiErrors.SpotTaken()),
                UserDateIndex => new(ApiErrors.UserAlreadyReserved()),
                _ => throw new InvalidOperationException("Unexpected unique violation: " + pg.ConstraintName, ex),
            };
        }
        return new(null, ToDto(reservation, spot, spot.Zone!));
    }

    // ---- Get / list (D-17, D-19) ----

    public async Task<ResResult<ReservationDto>> GetAsync(Guid id, Guid userId, bool isAdmin, CancellationToken ct)
    {
        var r = await db.Reservations.AsNoTracking().Include(x => x.Spot).ThenInclude(s => s!.Zone)
            .FirstOrDefaultAsync(x => x.Id == id, ct);
        if (r is null || (!isAdmin && r.UserId != userId))
        {
            return new(ApiErrors.NotFound());
        }
        return new(null, ToDto(r, r.Spot!, r.Spot!.Zone!));
    }

    public async Task<ResResult<PagedResult<ReservationDto>>> MineAsync(
        Guid userId, DateOnly? from, DateOnly? to, string? status, int page, int pageSize, CancellationToken ct)
    {
        if (page < 1 || pageSize < 1 || pageSize > 100)
        {
            return new(ApiErrors.ValidationError("page must be >= 1 and pageSize must be 1..100."));
        }
        ReservationStatus? parsed = null;
        if (!string.IsNullOrWhiteSpace(status))
        {
            if (!Enum.TryParse<ReservationStatus>(status, true, out var s) || !Enum.IsDefined(s))
            {
                return new(ApiErrors.ValidationError("Unknown status."));
            }
            parsed = s;
        }

        var query = db.Reservations.AsNoTracking().Where(r => r.UserId == userId);
        if (from is not null)
        {
            query = query.Where(r => r.Date >= from);
        }
        if (to is not null)
        {
            query = query.Where(r => r.Date <= to);
        }
        if (parsed is not null)
        {
            query = query.Where(r => r.Status == parsed);
        }
        var total = await query.CountAsync(ct);
        var rows = await query.OrderByDescending(r => r.Date).ThenByDescending(r => r.CreatedAt)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(r => new { r, r.Spot!.Label, r.Spot.ZoneId, ZoneName = r.Spot.Zone!.Name })
            .ToListAsync(ct);
        var items = rows.Select(x => new ReservationDto(x.r.Id, x.r.SpotId, x.Label, x.ZoneId, x.ZoneName,
            x.r.Date, x.r.Status.ToString(), x.r.Source.ToString(), x.r.OfferExpiresAt)).ToList();
        return new(null, new PagedResult<ReservationDto>(items, page, pageSize, total));
    }

    // ---- Cancel (RES-05, D-12, D-19) ----

    public async Task<ResResult<bool>> CancelAsync(Guid id, Guid userId, bool isAdmin, CancellationToken ct)
    {
        var r = await db.Reservations.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (r is null || (!isAdmin && r.UserId != userId))
        {
            return new(ApiErrors.NotFound());
        }
        if (r.Status is not (ReservationStatus.Pending or ReservationStatus.Confirmed))
        {
            return new(ApiErrors.OfferNotPending());
        }
        if (r.Date < clock.Today)
        {
            return new(ApiErrors.DateOutOfRange());
        }
        r.Status = ReservationStatus.Cancelled;
        r.UpdatedAt = clock.NowUtc;
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Someone else changed it concurrently; it is no longer active in the state we expected.
            db.ChangeTracker.Clear();
            var current = await db.Reservations.AsNoTracking().FirstOrDefaultAsync(x => x.Id == id, ct);
            return current is null ? new(ApiErrors.NotFound()) : new(ApiErrors.OfferNotPending());
        }
        return new(null, true);
    }
}
