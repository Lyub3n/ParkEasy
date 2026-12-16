using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Common;

/// <summary>Idempotent first-Admin seeding from configuration (user-secrets), D-07.</summary>
public static class AdminSeeder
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
        var email = configuration["Seed:Admin:Email"];
        var password = configuration["Seed:Admin:Password"];
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrEmpty(password))
        {
            logger.LogInformation("Admin seed skipped: Seed:Admin:Email / Seed:Admin:Password not configured");
            return;
        }

        if (password.Length < MinPasswordLength)
        {
            logger.LogWarning("Admin seed skipped: configured password is shorter than {Min} characters", MinPasswordLength);
            return;
        }

        if (await db.Users.AnyAsync(u => u.Role == UserRole.Admin, ct))
        {
            return;
        }

        var fullName = configuration["Seed:Admin:FullName"];
        var user = new User
        {
            Id = Guid.NewGuid(),
            Email = email.Trim().ToLowerInvariant(),
            FullName = string.IsNullOrWhiteSpace(fullName) ? "Administrator" : fullName.Trim(),
            Role = UserRole.Admin,
            CreatedAt = time.GetUtcNow().UtcDateTime,
        };
        user.PasswordHash = hasher.HashPassword(user, password);
        db.Users.Add(user);
        try
        {
            await db.SaveChangesAsync(ct);
            logger.LogInformation("Seeded initial Admin user");
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            logger.LogInformation("Admin seed raced with another writer; ignoring");
        }
    }
}
