using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Api.Features.Waitlist;

namespace ParkEasy.Api.Features.Reservations;

public class ReservationService(AppDbContext db, OfficeClock clock, WaitlistOfferService offers, OfferExpiryService expiry)
{
    public const string SpotDateIndex = "UX_Reservation_Spot_Date_Active";
    public const string UserDateIndex = "UX_Reservation_User_Date_Active";

    private static ReservationDto ToDto(Reservation r, Spot s, Zone z) =>
        new(r.Id, r.SpotId, s.Label, s.ZoneId, z.Name, r.Date, r.Status.ToString(), r.Source.ToString(), r.OfferExpiresAt);

    // ---- Create (RES-03, RES-04, D-10, D-18) ----

    public async Task<ResResult<ReservationDto>> CreateAsync(Guid userId, Guid spotId, DateOnly date, CancellationToken ct)
    {
        await expiry.ProcessExpiredAsync(ct);
        return await DeadlockRetry.RunAsync(() => CreateOnceAsync(userId, spotId, date, ct), db.ChangeTracker.Clear);
    }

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
        var created = ToDto(reservation, spot, spot.Zone!);
        await SupersedeOthersAsync(userId, date, ct);
        await tx.CommitAsync(ct);
        return new(null, created);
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
        Guid userId, DateOnly? from, DateOnly? to,         string? status, int page, int pageSize, CancellationToken ct, string? view = null)
    {
        await expiry.ProcessExpiredAsync(ct);
        if (page < 1 || pageSize < 1 || pageSize > 100)
        {
            return new(ApiErrors.ValidationError("page must be >= 1 and pageSize must be 1..100."));
        }
                var history = false;
                if (!string.IsNullOrEmpty(view))
                {
                    if (!string.Equals(view, "history", StringComparison.OrdinalIgnoreCase))
                    {
                        return new(ApiErrors.ValidationError("Unknown view."));
                    }
                    history = true;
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
        if (history)
        {
            var today = clock.Today;
            query = query.Where(r => r.Date < today
                || (r.Status != ReservationStatus.Pending && r.Status != ReservationStatus.Confirmed));
        }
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

    /// <summary>Cancel a Confirmed reservation; cancelling a Pending offer is a decline (D-05).</summary>
    public Task<ResResult<bool>> CancelAsync(Guid id, Guid userId, bool isAdmin, CancellationToken ct) =>
        DeadlockRetry.RunAsync(() => ReleaseOnceAsync(id, userId, isAdmin, declineOnly: false, ct), db.ChangeTracker.Clear);

    public async Task<ResResult<bool>> DeclineAsync(Guid id, Guid userId, CancellationToken ct)
    {
        await expiry.ProcessExpiredAsync(ct);
        return await DeadlockRetry.RunAsync(() => ReleaseOnceAsync(id, userId, false, declineOnly: true, ct), db.ChangeTracker.Clear);
    }

    private async Task<ResResult<bool>> ReleaseOnceAsync(Guid id, Guid userId, bool isAdmin, bool declineOnly, CancellationToken ct)
    {
        var info = await db.Reservations.AsNoTracking().Where(x => x.Id == id)
            .Select(x => new { x.UserId, x.SpotId, x.Spot!.ZoneId }).FirstOrDefaultAsync(ct);
        if (info is null || (!isAdmin && info.UserId != userId))
        {
            return new(ApiErrors.NotFound());
        }

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Lock order: zone, then spot.
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Zones\" WHERE \"Id\" = {info.ZoneId} FOR SHARE", ct);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Spots\" WHERE \"Id\" = {info.SpotId} FOR SHARE", ct);

        var r = await db.Reservations.FirstAsync(x => x.Id == id, ct);
        var allowed = declineOnly
            ? r.Status == ReservationStatus.Pending
            : r.Status is ReservationStatus.Pending or ReservationStatus.Confirmed;
        if (!allowed)
        {
            return new(ApiErrors.OfferNotPending());
        }
        if (!declineOnly && r.Date < clock.Today)
        {
            return new(ApiErrors.DateOutOfRange());
        }

        if (r.Status == ReservationStatus.Pending)
        {
            r.Status = ReservationStatus.Declined;
            var entry = await db.WaitlistEntries.FirstOrDefaultAsync(w => w.OfferedReservationId == id, ct);
            if (entry is not null)
            {
                entry.Status = WaitlistStatus.Cancelled;
            }
        }
        else
        {
            r.Status = ReservationStatus.Cancelled;
        }
        r.UpdatedAt = clock.NowUtc;
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            // Someone else changed it concurrently; it is no longer active in the state we expected.
            db.ChangeTracker.Clear();
            return new(ApiErrors.OfferNotPending());
        }

        // The first SaveChanges is committed work within tx; the offer step has its own savepoint.
        await offers.OfferFreedSpotAsync(info.SpotId, r.Date, ct);
        await tx.CommitAsync(ct);
        return new(null, true);
    }

    // ---- Accept an offer (WAIT-04) ----

    public async Task<ResResult<ReservationDto>> AcceptAsync(Guid id, Guid userId, CancellationToken ct)
    {
        await expiry.ProcessExpiredAsync(ct);
        return await DeadlockRetry.RunAsync(() => AcceptOnceAsync(id, userId, ct), db.ChangeTracker.Clear);
    }

    private async Task<ResResult<ReservationDto>> AcceptOnceAsync(Guid id, Guid userId, CancellationToken ct)
    {
        for (var attempt = 0; attempt < 3; attempt++)
        {
            db.ChangeTracker.Clear();
            var info = await db.Reservations.AsNoTracking().Where(x => x.Id == id)
                .Select(x => new { x.UserId, x.SpotId, x.Spot!.ZoneId }).FirstOrDefaultAsync(ct);
            if (info is null || info.UserId != userId)
            {
                return new(ApiErrors.NotFound());
            }

            await using var tx = await db.Database.BeginTransactionAsync(ct);
            // Lock order: zone, then spot.
            await db.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM \"Zones\" WHERE \"Id\" = {info.ZoneId} FOR SHARE", ct);
            await db.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM \"Spots\" WHERE \"Id\" = {info.SpotId} FOR SHARE", ct);

            var r = await db.Reservations.Include(x => x.Spot).ThenInclude(s => s!.Zone)
                .FirstOrDefaultAsync(x => x.Id == id, ct);
            if (r is null || r.UserId != userId)
            {
                return new(ApiErrors.NotFound());
            }
            if (r.Status == ReservationStatus.Expired)
            {
                return new(ApiErrors.OfferExpired());
            }
            if (r.Status != ReservationStatus.Pending)
            {
                return new(ApiErrors.OfferNotPending());
            }
            var now = clock.NowUtc;
            if (r.OfferExpiresAt is { } expires && expires <= now)
            {
                return new(ApiErrors.OfferExpired());
            }
            r.Status = ReservationStatus.Confirmed;
            r.UpdatedAt = now;
            var entry = await db.WaitlistEntries.FirstOrDefaultAsync(w => w.OfferedReservationId == id, ct);
            if (entry is not null)
            {
                entry.Status = WaitlistStatus.Fulfilled;
            }
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException)
            {
                continue; // reload and respond from the current state on the next iteration
            }
            var dto = ToDto(r, r.Spot!, r.Spot!.Zone!);
            await SupersedeOthersAsync(userId, r.Date, ct);
            await tx.CommitAsync(ct);
            return new(null, dto);
        }
        return new(ApiErrors.OfferNotPending());
    }

    // ---- Superseded closing (WAIT-07, spec 4.6) ----

    /// <summary>
    /// After the user holds a Confirmed reservation for the date: their other Waiting/Offered entries become
    /// Superseded, linked Pending offers are cancelled and those spots re-offered. Runs inside the caller's
    /// transaction, after the caller's first SaveChanges. A Pending offer alone never calls this.
    /// </summary>
    private async Task SupersedeOthersAsync(Guid userId, DateOnly date, CancellationToken ct)
    {
        for (var attempt = 0; ; attempt++)
        {
            var entries = await db.WaitlistEntries.Where(w => w.UserId == userId && w.Date == date
                && (w.Status == WaitlistStatus.Waiting || w.Status == WaitlistStatus.Offered)).ToListAsync(ct);
            if (entries.Count == 0)
            {
                return;
            }
            var now = clock.NowUtc;
            var freed = new List<(Guid ZoneId, Guid SpotId)>();
            foreach (var e in entries)
            {
                if (e.Status == WaitlistStatus.Offered && e.OfferedReservationId is { } offerId)
                {
                    var pending = await db.Reservations.Include(x => x.Spot)
                        .FirstOrDefaultAsync(x => x.Id == offerId && x.Status == ReservationStatus.Pending, ct);
                    if (pending is not null)
                    {
                        pending.Status = ReservationStatus.Cancelled;
                        pending.UpdatedAt = now;
                        freed.Add((pending.Spot!.ZoneId, pending.SpotId));
                    }
                }
                e.Status = WaitlistStatus.Superseded;
            }
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateConcurrencyException) when (attempt < 2)
            {
                db.ChangeTracker.Clear();
                continue;
            }
            foreach (var (zoneId, spotId) in freed.OrderBy(f => f.ZoneId).ThenBy(f => f.SpotId))
            {
                await db.Database.ExecuteSqlInterpolatedAsync(
                    $"SELECT 1 FROM \"Zones\" WHERE \"Id\" = {zoneId} FOR SHARE", ct);
                await db.Database.ExecuteSqlInterpolatedAsync(
                    $"SELECT 1 FROM \"Spots\" WHERE \"Id\" = {spotId} FOR SHARE", ct);
                await offers.OfferFreedSpotAsync(spotId, date, ct);
            }
            return;
        }
    }
}
