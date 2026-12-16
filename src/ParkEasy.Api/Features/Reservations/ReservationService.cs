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
}
