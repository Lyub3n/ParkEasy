using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Api.Features.Reservations;

namespace ParkEasy.Api.Features.Waitlist;

/// <summary>
/// The single place that offers a free spot to the waiting queue (D-02): used by cancel, decline,
/// ProcessWaitingAsync (and later expiry). Offers are Pending Waitlist reservations holding the spot.
/// </summary>
public class WaitlistOfferService(AppDbContext db, OfficeClock clock, IOptions<WaitlistOptions> options)
{
    public static DateTime ComputeExpiry(DateTime nowUtc, TimeSpan ttl, DateTime endOfDayUtc)
    {
        var byTtl = nowUtc + ttl;
        return byTtl < endOfDayUtc ? byTtl : endOfDayUtc;
    }

    /// <summary>
    /// Offers the freed spot to the first eligible Waiting entry (FIFO, filters, user has no active reservation).
    /// Must run inside the caller's transaction, after the caller's first SaveChanges (never rolled back here).
    /// Returns true when an offer was created.
    /// </summary>
    public async Task<bool> OfferFreedSpotAsync(Guid spotId, DateOnly date, CancellationToken ct)
    {
        var tx = db.Database.CurrentTransaction
            ?? throw new InvalidOperationException("OfferFreedSpotAsync requires an active transaction.");

        var spot = await db.Spots.AsNoTracking().Include(s => s.Zone).FirstOrDefaultAsync(s => s.Id == spotId, ct);
        if (spot is null || !spot.IsActive || !spot.Zone!.IsActive || date < clock.Today)
        {
            return false;
        }
        var taken = await db.Reservations.AnyAsync(r => r.SpotId == spotId && r.Date == date
            && (r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed), ct);
        if (taken)
        {
            return false;
        }

        var zoneId = spot.ZoneId;
        var hasEv = spot.HasEvCharger;
        var isAccessible = spot.IsAccessible;
        var skip = new List<Guid>();
        for (var attempt = 0; ; attempt++)
        {
            var skipArray = skip.ToArray();
            var candidates = await db.Database.SqlQuery<Guid>($"""
                SELECT w."Id" AS "Value"
                FROM "WaitlistEntries" w
                WHERE w."Status" = 'Waiting'
                  AND w."ZoneId" = {zoneId}
                  AND w."Date" = {date}
                  AND (NOT w."RequireEvCharger" OR {hasEv})
                  AND (NOT w."RequireAccessible" OR {isAccessible})
                  AND w."Id" <> ALL({skipArray})
                  AND NOT EXISTS (
                      SELECT 1 FROM "Reservations" r
                      WHERE r."UserId" = w."UserId" AND r."Date" = w."Date"
                        AND r."Status" IN ('Pending', 'Confirmed'))
                ORDER BY w."CreatedAt", w."Id"
                LIMIT 1
                FOR UPDATE OF w SKIP LOCKED
                """).ToListAsync(ct);
            if (candidates.Count == 0)
            {
                return false;
            }

            var entryId = candidates[0];
            var entry = await db.WaitlistEntries.FirstAsync(w => w.Id == entryId, ct);
            var now = clock.NowUtc;
            var reservation = new Reservation
            {
                Id = Guid.NewGuid(),
                SpotId = spotId,
                UserId = entry.UserId,
                Date = date,
                Status = ReservationStatus.Pending,
                Source = ReservationSource.Waitlist,
                OfferExpiresAt = ComputeExpiry(now, options.Value.OfferTtl, clock.EndOfDayUtc(date)),
                CreatedAt = now,
                UpdatedAt = now,
            };
            db.Reservations.Add(reservation);
            entry.Status = WaitlistStatus.Offered;
            entry.OfferedReservationId = reservation.Id;

            var savepoint = $"offer_{attempt}";
            await tx.CreateSavepointAsync(savepoint, ct);
            try
            {
                await db.SaveChangesAsync(ct);
                await tx.ReleaseSavepointAsync(savepoint, ct);
                return true;
            }
            catch (DbUpdateException ex) when (ex.InnerException is PostgresException
            {
                SqlState: PostgresErrorCodes.UniqueViolation
            } pg)
            {
                await tx.RollbackToSavepointAsync(savepoint, ct);
                foreach (var e in db.ChangeTracker.Entries()
                    .Where(e => e.State is EntityState.Added or EntityState.Modified).ToList())
                {
                    e.State = EntityState.Detached;
                }
                if (pg.ConstraintName == ReservationService.SpotDateIndex)
                {
                    return false;
                }
                if (pg.ConstraintName != ReservationService.UserDateIndex)
                {
                    throw;
                }
                skip.Add(entryId);
            }
        }
    }

    /// <summary>Offers every free matching spot of the zone/date to waiting users (D-03).</summary>
    public Task ProcessWaitingAsync(Guid zoneId, DateOnly date, CancellationToken ct) =>
        DeadlockRetry.RunAsync(async () =>
        {
            await ProcessWaitingOnceAsync(zoneId, date, ct);
            return true;
        }, db.ChangeTracker.Clear);

    /// <summary>Runs ProcessWaitingAsync for every (zone, date) that still has Waiting entries (worker tick).</summary>
    public async Task ProcessAllWaitingAsync(CancellationToken ct)
    {
        var today = clock.Today;
        var pairs = await db.WaitlistEntries.AsNoTracking()
            .Where(w => w.Status == WaitlistStatus.Waiting && w.Date >= today)
            .Select(w => new { w.ZoneId, w.Date }).Distinct().ToListAsync(ct);
        foreach (var p in pairs)
        {
            await ProcessWaitingAsync(p.ZoneId, p.Date, ct);
        }
        db.ChangeTracker.Clear();
    }

    /// <summary>Runs ProcessWaitingAsync for every date of the zone that still has Waiting entries.</summary>
    public async Task ProcessWaitingForZoneAsync(Guid zoneId, CancellationToken ct)
    {
        var today = clock.Today;
        var dates = await db.WaitlistEntries.AsNoTracking()
            .Where(w => w.ZoneId == zoneId && w.Status == WaitlistStatus.Waiting && w.Date >= today)
            .Select(w => w.Date).Distinct().ToListAsync(ct);
        foreach (var date in dates)
        {
            await ProcessWaitingAsync(zoneId, date, ct);
        }
    }

    private async Task ProcessWaitingOnceAsync(Guid zoneId, DateOnly date, CancellationToken ct)
    {
        if (date < clock.Today
            || !await db.WaitlistEntries.AnyAsync(w => w.ZoneId == zoneId && w.Date == date
                && w.Status == WaitlistStatus.Waiting, ct))
        {
            return;
        }

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Lock order: zone, then spot.
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Zones\" WHERE \"Id\" = {zoneId} FOR SHARE", ct);
        var freeSpots = await db.Spots.AsNoTracking()
            .Where(s => s.ZoneId == zoneId && s.IsActive && s.Zone!.IsActive
                && !db.Reservations.Any(r => r.SpotId == s.Id && r.Date == date
                    && (r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed)))
            .OrderBy(s => s.Label).Select(s => s.Id).ToListAsync(ct);
        foreach (var spotId in freeSpots)
        {
            await db.Database.ExecuteSqlInterpolatedAsync(
                $"SELECT 1 FROM \"Spots\" WHERE \"Id\" = {spotId} FOR SHARE", ct);
            await OfferFreedSpotAsync(spotId, date, ct);
        }
        await tx.CommitAsync(ct);
    }
}
