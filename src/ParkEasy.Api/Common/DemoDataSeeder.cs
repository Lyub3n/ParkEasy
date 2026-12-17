using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Common;

/// <summary>
/// Optional Development-only demo users (and later reservation history). Off by default behind
/// Seed:Demo:Enabled; the shared password comes from Seed:Demo:Password (user-secrets), never hardcoded (D-04, D-07).
/// </summary>
public static class DemoDataSeeder
{
    private const int MinPasswordLength = 8;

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

        const string email = "anna.demo@example.com";
        if (await db.Users.AnyAsync(u => u.Email == email, ct))
        {
            return;
        }

        var user = new User
        {
            Id = Guid.NewGuid(),
            Email = email,
            FullName = "Anna Demo",
            Role = UserRole.Employee,
            CreatedAt = time.GetUtcNow().UtcDateTime,
        };
        user.PasswordHash = hasher.HashPassword(user, password);
        db.Users.Add(user);
        try
        {
            await db.SaveChangesAsync(ct);
            logger.LogInformation("Seeded demo user");
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            db.Entry(user).State = EntityState.Detached;
            logger.LogInformation("Demo seed raced with another writer; ignoring");
        }
    }
}
