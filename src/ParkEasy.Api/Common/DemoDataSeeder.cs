using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Common;

/// <summary>
/// Optional Development-only demo data: ~8 employees plus a deterministic reservation history and a few upcoming
/// reservations. Off by default behind Seed:Demo:Enabled; the shared password comes from Seed:Demo:Password
/// (user-secrets), never hardcoded or logged (D-04, D-07). Zone C is left free on/after office today and no waitlist
/// rows are seeded so the live demo flow starts clean (D-08).
/// </summary>
public static class DemoDataSeeder
{
    private const int MinPasswordLength = 8;
    private const int HistoryDays = 30;
    private const int UpcomingDays = 7;

    private static readonly (string Email, string FullName)[] DemoUsers =
    [
        ("anna.demo@example.com", "Anna Petrova"),
        ("boris.demo@example.com", "Boris Georgiev"),
        ("vera.demo@example.com", "Vera Dimitrova"),
        ("georgi.demo@example.com", "Georgi Ivanov"),
        ("daniela.demo@example.com", "Daniela Koleva"),
        ("emil.demo@example.com", "Emil Stoyanov"),
        ("zhana.demo@example.com", "Zhana Hristova"),
        ("iliya.demo@example.com", "Iliya Marinov"),
    ];

    public static async Task SeedAsync(
        AppDbContext db,
        IPasswordHasher<User> hasher,
        IConfiguration configuration,
        TimeProvider time,
        ILogger logger,
        CancellationToken ct = default)
    {
        if (!configuration.GetValue("Seed:Demo:Enabled", false))
        {
            logger.LogInformation("Demo data seed skipped: Seed:Demo:Enabled is not true");
            return;
        }

        var password = configuration["Seed:Demo:Password"];
        if (string.IsNullOrEmpty(password) || password.Length < MinPasswordLength)
        {
            logger.LogWarning(
                "Demo data seed skipped: Seed:Demo:Password is missing or shorter than {Min} characters", MinPasswordLength);
            return;
        }

        var users = await SeedUsersAsync(db, hasher, password, time, logger, ct);
        if (users is null)
        {
            return;
        }

        await SeedReservationsAsync(db, users, new OfficeClock(time, configuration), time, logger, ct);
    }

    private static async Task<List<User>?> SeedUsersAsync(
        AppDbContext db, IPasswordHasher<User> hasher, string password, TimeProvider time, ILogger logger, CancellationToken ct)
    {
        var emails = DemoUsers.Select(u => u.Email).ToArray();
        var existing = await db.Users.Where(u => emails.Contains(u.Email)).Select(u => u.Email).ToListAsync(ct);
        var added = new List<User>();
        foreach (var (email, fullName) in DemoUsers)
        {
            if (existing.Contains(email))
            {
                continue;
            }
            var user = new User
            {
                Id = Guid.NewGuid(),
                Email = email,
                FullName = fullName,
                Role = UserRole.Employee,
                CreatedAt = time.GetUtcNow().UtcDateTime,
            };
            user.PasswordHash = hasher.HashPassword(user, password);
            db.Users.Add(user);
            added.Add(user);
        }

        if (added.Count > 0)
        {
            try
            {
                await db.SaveChangesAsync(ct);
                logger.LogInformation("Seeded {Count} demo users", added.Count);
            }
            catch (DbUpdateException ex) when (IsUniqueViolation(ex))
            {
                foreach (var u in added)
                {
                    db.Entry(u).State = EntityState.Detached;
                }
                logger.LogWarning("Demo user seed raced with another writer; demo data NOT applied");
                return null;
            }
        }

        // Fixed order so the deterministic reservation pattern is stable.
        var loaded = await db.Users.Where(u => emails.Contains(u.Email)).ToListAsync(ct);
        return emails.Select(e => loaded.First(u => u.Email == e)).ToList();
    }

    private static async Task SeedReservationsAsync(
        AppDbContext db, List<User> users, OfficeClock clock, TimeProvider time, ILogger logger, CancellationToken ct)
    {
        if (await db.Reservations.AnyAsync(ct))
        {
            logger.LogInformation("Demo reservation seed skipped: Reservations table is not empty");
            return;
        }

        var anySpots = await db.Spots.Where(s => s.IsActive).Include(s => s.Zone)
            .Where(s => s.Zone != null).OrderBy(s => s.Zone!.Name).ThenBy(s => s.Label).ToListAsync(ct);
        var abSpots = anySpots.Where(s => s.Zone!.Name != "Zone C").ToList();
        if (abSpots.Count < users.Count)
        {
            logger.LogWarning("Demo reservation seed skipped: not enough active spots outside Zone C");
            return;
        }

        var today = clock.Today;
        var now = time.GetUtcNow().UtcDateTime;
        var usedSpotDays = new HashSet<(Guid, DateOnly)>();
        var rows = new List<Reservation>();

        for (var offset = -HistoryDays; offset <= UpcomingDays; offset++)
        {
            if (offset == 0)
            {
                continue; // keep today clean for the live demo
            }
            var date = today.AddDays(offset);
            if (date.DayOfWeek is DayOfWeek.Saturday or DayOfWeek.Sunday)
            {
                continue;
            }

            var isFuture = offset > 0;
            var pool = isFuture ? abSpots : anySpots;
            var day = Math.Abs(offset);
            for (var u = 0; u < users.Count; u++)
            {
                if (isFuture ? (day + u) % 3 == 0 : (day * 7 + u * 3) % 10 >= 6)
                {
                    continue;
                }

                var bucket = (day + u * 5) % 10;
                var status = isFuture || bucket < 7
                    ? ReservationStatus.Confirmed
                    : bucket == 7 ? ReservationStatus.Cancelled
                    : bucket == 8 ? ReservationStatus.Expired
                    : ReservationStatus.Declined;

                var active = status == ReservationStatus.Confirmed;
                var start = (u + day) % pool.Count;
                Spot? spot = null;
                for (var i = 0; i < pool.Count; i++)
                {
                    var candidate = pool[(start + i) % pool.Count];
                    if (!active || usedSpotDays.Add((candidate.Id, date)))
                    {
                        spot = candidate;
                        break;
                    }
                }
                if (spot is null)
                {
                    continue;
                }

                var created = DateTime.SpecifyKind(date.AddDays(-1).ToDateTime(new TimeOnly(9, 0)), DateTimeKind.Utc);
                if (created > now)
                {
                    created = now;
                }
                rows.Add(new Reservation
                {
                    Id = Guid.NewGuid(),
                    SpotId = spot.Id,
                    UserId = users[u].Id,
                    Date = date,
                    Status = status,
                    Source = status is ReservationStatus.Expired or ReservationStatus.Declined
                        ? ReservationSource.Waitlist
                        : ReservationSource.Direct,
                    CreatedAt = created,
                    UpdatedAt = created,
                });
            }
        }

        db.Reservations.AddRange(rows);
        try
        {
            await db.SaveChangesAsync(ct);
            logger.LogInformation("Seeded {Count} demo reservations", rows.Count);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            foreach (var r in rows)
            {
                db.Entry(r).State = EntityState.Detached;
            }
            logger.LogWarning("Demo reservation seed hit a unique violation; reservations were NOT seeded");
        }
    }

    private static bool IsUniqueViolation(DbUpdateException ex) =>
        ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation };
}
