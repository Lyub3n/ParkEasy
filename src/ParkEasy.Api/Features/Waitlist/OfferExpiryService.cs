using Microsoft.EntityFrameworkCore;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Features.Waitlist;

/// <summary>
/// Releases expired waitlist offers (WAIT-05). Runs lazily at the start of every competing entry point
/// and from <see cref="OfferExpiryWorker"/>; each offer is expired in its own short transaction.
/// </summary>
public class OfferExpiryService(AppDbContext db, OfficeClock clock, WaitlistOfferService offers)
{
    private const int BatchSize = 100;

    /// <summary>
    /// Marks overdue Pending waitlist offers Expired (entry Expired too) and offers each freed spot to the next
    /// candidate; Waiting entries for past dates become Expired (spec 4.5). Safe to call concurrently.
    /// </summary>
    public async Task ProcessExpiredAsync(CancellationToken ct)
    {
        var now = clock.NowUtc;
        var today = clock.Today;
        db.ChangeTracker.Clear();

        var ids = await db.Reservations.AsNoTracking()
            .Where(r => r.Status == ReservationStatus.Pending && r.Source == ReservationSource.Waitlist
                && r.OfferExpiresAt != null && r.OfferExpiresAt <= now)
            .OrderBy(r => r.OfferExpiresAt)
            .Select(r => r.Id).Take(BatchSize).ToListAsync(ct);
        foreach (var id in ids)
        {
            await DeadlockRetry.RunAsync(async () =>
            {
                await ExpireOneAsync(id, now, ct);
                return true;
            }, db.ChangeTracker.Clear);
        }

        await db.WaitlistEntries
            .Where(w => w.Status == WaitlistStatus.Waiting && w.Date < today)
            .ExecuteUpdateAsync(s => s.SetProperty(w => w.Status, WaitlistStatus.Expired), ct);
        db.ChangeTracker.Clear();
    }

    private async Task ExpireOneAsync(Guid id, DateTime now, CancellationToken ct)
    {
        db.ChangeTracker.Clear();
        var info = await db.Reservations.AsNoTracking().Where(x => x.Id == id)
            .Select(x => new { x.SpotId, x.Date, x.Spot!.ZoneId }).FirstOrDefaultAsync(ct);
        if (info is null)
        {
            return;
        }

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Lock order: zone, then spot.
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Zones\" WHERE \"Id\" = {info.ZoneId} FOR SHARE", ct);
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM \"Spots\" WHERE \"Id\" = {info.SpotId} FOR SHARE", ct);

        var r = await db.Reservations.FirstOrDefaultAsync(x => x.Id == id, ct);
        if (r is null || r.Status != ReservationStatus.Pending || r.OfferExpiresAt is null || r.OfferExpiresAt > now)
        {
            return; // accepted, declined or expired by someone else in the meantime
        }
        r.Status = ReservationStatus.Expired;
        r.UpdatedAt = now;
        var entry = await db.WaitlistEntries.FirstOrDefaultAsync(w => w.OfferedReservationId == id, ct);
        if (entry is not null)
        {
            entry.Status = WaitlistStatus.Expired;
        }
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateConcurrencyException)
        {
            db.ChangeTracker.Clear();
            return; // lost the race against accept/decline: their outcome stands
        }

        await offers.OfferFreedSpotAsync(info.SpotId, info.Date, ct);
        await tx.CommitAsync(ct);
        db.ChangeTracker.Clear();
    }
}
