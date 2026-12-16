using Microsoft.EntityFrameworkCore;
using Npgsql;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Api.Features.Reservations;

namespace ParkEasy.Api.Features.Waitlist;

public class WaitlistService(AppDbContext db, OfficeClock clock, WaitlistOfferService offers,
    ReservationService reservations, OfferExpiryService expiry)
{
    public const string UserZoneDateIndex = "UX_Waitlist_User_Zone_Date_Active";

    private IQueryable<WaitlistEntryDto> Project(IQueryable<WaitlistEntry> q) =>
        q.Select(w => new WaitlistEntryDto(w.Id, w.ZoneId, w.Zone!.Name, w.Date, w.RequireEvCharger,
            w.RequireAccessible, w.Status.ToString(), w.OfferedReservationId,
            w.OfferedReservation != null ? w.OfferedReservation.OfferExpiresAt : null, w.CreatedAt));

    // ---- Join (WAIT-01) ----

    public async Task<ResResult<WaitlistEntryDto>> JoinAsync(Guid userId, JoinWaitlistRequest request, CancellationToken ct)
    {
        await expiry.ProcessExpiredAsync(ct);
        var zoneId = request.ZoneId!.Value;
        var date = request.Date!.Value;
        if (!clock.IsWithinHorizon(date))
        {
            return new(ApiErrors.DateOutOfRange());
        }
        var zone = await db.Zones.AsNoTracking().FirstOrDefaultAsync(z => z.Id == zoneId, ct);
        if (zone is null)
        {
            return new(ApiErrors.NotFound("Zone not found."));
        }
        if (!zone.IsActive)
        {
            return new(ApiErrors.SpotInactive());
        }
        if (await db.Reservations.AnyAsync(r => r.UserId == userId && r.Date == date
            && (r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed), ct))
        {
            return new(ApiErrors.UserAlreadyReserved());
        }
        if (await db.WaitlistEntries.AnyAsync(w => w.UserId == userId && w.ZoneId == zoneId && w.Date == date
            && (w.Status == WaitlistStatus.Waiting || w.Status == WaitlistStatus.Offered), ct))
        {
            return new(ApiErrors.AlreadyWaiting());
        }
        var ev = request.RequireEvCharger;
        var acc = request.RequireAccessible;
        // D-32: reject entries that can never be satisfied (no active spot matches the requirements).
        var anyMatching = await db.Spots.AsNoTracking().AnyAsync(s => s.ZoneId == zoneId && s.IsActive
            && (!ev || s.HasEvCharger) && (!acc || s.IsAccessible), ct);
        if (!anyMatching)
        {
            return new(ApiErrors.NoMatchingSpots());
        }
        var freeExists = await db.Spots.AsNoTracking().AnyAsync(s => s.ZoneId == zoneId && s.IsActive
            && (!ev || s.HasEvCharger) && (!acc || s.IsAccessible)
            && !db.Reservations.Any(r => r.SpotId == s.Id && r.Date == date
                && (r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed)), ct);
        if (freeExists)
        {
            return new(ApiErrors.SpotsAvailable());
        }

        var entry = new WaitlistEntry
        {
            Id = Guid.NewGuid(),
            ZoneId = zoneId,
            UserId = userId,
            Date = date,
            RequireEvCharger = ev,
            RequireAccessible = acc,
            Status = WaitlistStatus.Waiting,
            CreatedAt = clock.NowUtc,
        };
        db.WaitlistEntries.Add(entry);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException
        {
            SqlState: PostgresErrorCodes.UniqueViolation,
            ConstraintName: UserZoneDateIndex,
        })
        {
            db.ChangeTracker.Clear();
            return new(ApiErrors.AlreadyWaiting());
        }

        // Closes the race with a cancel that freed a spot just before this entry became visible (D-03).
        await offers.ProcessWaitingAsync(zoneId, date, ct);
        db.ChangeTracker.Clear();
        var dto = await Project(db.WaitlistEntries.AsNoTracking().Where(w => w.Id == entry.Id)).FirstAsync(ct);
        return new(null, dto);
    }

    public async Task<List<WaitlistEntryDto>> MineAsync(Guid userId, CancellationToken ct)
    {
        await expiry.ProcessExpiredAsync(ct);
        var rows = await Project(db.WaitlistEntries.AsNoTracking().Where(w => w.UserId == userId)).ToListAsync(ct);
        return rows.OrderByDescending(x => x.Date).ThenByDescending(x => x.CreatedAt).ToList();
    }

    // ---- Leave (D-05, D-19) ----

    public async Task<ResResult<bool>> LeaveAsync(Guid id, Guid userId, CancellationToken ct)
    {
        for (var attempt = 0; attempt < 3; attempt++)
        {
            db.ChangeTracker.Clear();
            var entry = await db.WaitlistEntries.FirstOrDefaultAsync(w => w.Id == id, ct);
            if (entry is null || entry.UserId != userId)
            {
                return new(ApiErrors.NotFound());
            }
            if (entry.Status == WaitlistStatus.Offered && entry.OfferedReservationId is { } reservationId)
            {
                return await reservations.DeclineAsync(reservationId, userId, ct);
            }
            if (entry.Status != WaitlistStatus.Waiting)
            {
                return new(ApiErrors.OfferNotPending());
            }
            entry.Status = WaitlistStatus.Cancelled;
            try
            {
                await db.SaveChangesAsync(ct);
                return new(null, true);
            }
            catch (DbUpdateConcurrencyException)
            {
                // The entry changed (e.g. an offer was just made); reload and respond from current state.
            }
        }
        return new(ApiErrors.OfferNotPending());
    }
}
