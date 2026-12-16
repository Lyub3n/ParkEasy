using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class MigrationTests(ApiFactory factory)
{
    private const string UniqueViolation = "23505";
    private const string CheckViolation = "23514";

    [Fact]
    public async Task Migrate_OnEmptyDatabase_CreatesAllSixTables()
    {
        var dbName = "empty_" + Guid.NewGuid().ToString("N");
        var admin = new NpgsqlConnectionStringBuilder(factory.ConnectionString);
        await using (var adminConn = new NpgsqlConnection(admin.ConnectionString))
        {
            await adminConn.OpenAsync();
            await using var create = new NpgsqlCommand($"CREATE DATABASE \"{dbName}\"", adminConn);
            await create.ExecuteNonQueryAsync();
        }

        admin.Database = dbName;
        var options = new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(admin.ConnectionString).Options;
        await using (var ctx = new AppDbContext(options))
        {
            await ctx.Database.MigrateAsync();
        }

        var tables = new List<string>();
        await using (var conn = new NpgsqlConnection(admin.ConnectionString))
        {
            await conn.OpenAsync();
            await using var cmd = new NpgsqlCommand(
                "SELECT table_name FROM information_schema.tables WHERE table_schema='public'", conn);
            await using var reader = await cmd.ExecuteReaderAsync();
            while (await reader.ReadAsync()) tables.Add(reader.GetString(0));
        }

        foreach (var expected in new[] { "Users", "RefreshTokens", "Zones", "Spots", "Reservations", "WaitlistEntries" })
        {
            Assert.Contains(expected, tables);
        }
    }

    [Fact]
    public async Task PartialUniqueIndexes_ExistWithActiveStatusFilter()
    {
        await using var conn = new NpgsqlConnection(factory.ConnectionString);
        await conn.OpenAsync();
        await using var cmd = new NpgsqlCommand(
            "SELECT indexname, indexdef FROM pg_indexes WHERE indexname LIKE 'UX_Reservation_%_Date_Active'", conn);
        var defs = new Dictionary<string, string>();
        await using (var reader = await cmd.ExecuteReaderAsync())
        {
            while (await reader.ReadAsync()) defs[reader.GetString(0)] = reader.GetString(1);
        }

        foreach (var name in new[] { "UX_Reservation_Spot_Date_Active", "UX_Reservation_User_Date_Active" })
        {
            Assert.True(defs.ContainsKey(name), $"missing index {name}");
            Assert.Contains("UNIQUE", defs[name]);
            Assert.Contains("WHERE", defs[name]);
            Assert.Contains("Pending", defs[name]);
            Assert.Contains("Confirmed", defs[name]);
        }
    }

    [Fact]
    public async Task PendingReservation_WithoutOfferExpiry_ViolatesCheck()
    {
        var (user, spot) = await SeedUserAndSpotAsync();
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.Reservations.Add(NewReservation(spot.Id, user.Id, ReservationStatus.Pending, new DateOnly(2030, 1, 1), null));

        var ex = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
        Assert.Equal(CheckViolation, Assert.IsType<PostgresException>(ex.InnerException).SqlState);
    }

    [Fact]
    public async Task User_RoundTripsByEmail_AndDuplicateEmailViolatesUnique()
    {
        var email = $"u{Guid.NewGuid():N}@example.com";
        await using (var scope = factory.CreateDbScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Users.Add(NewUser(email));
            await db.SaveChangesAsync();
        }

        await using (var scope = factory.CreateDbScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var loaded = await db.Users.SingleAsync(u => u.Email == email);
            Assert.Equal(UserRole.Employee, loaded.Role);

            db.Users.Add(NewUser(email));
            var ex = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
            Assert.Equal(UniqueViolation, Assert.IsType<PostgresException>(ex.InnerException).SqlState);
        }
    }

    [Fact]
    public async Task ActiveReservations_ForSameSpotAndDate_ViolateUnique_ButCancelledDoesNot()
    {
        var (user1, spot) = await SeedUserAndSpotAsync();
        var (user2, _) = await SeedUserAndSpotAsync();
        var user3 = await SeedUserAsync();
        var date = new DateOnly(2030, 2, 2);

        await using (var scope = factory.CreateDbScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Reservations.Add(NewReservation(spot.Id, user1.Id, ReservationStatus.Confirmed, date, null));
            db.Reservations.Add(NewReservation(spot.Id, user2.Id, ReservationStatus.Cancelled, date, null));
            await db.SaveChangesAsync();
        }

        await using (var scope = factory.CreateDbScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Reservations.Add(NewReservation(spot.Id, user3.Id, ReservationStatus.Confirmed, date, null));
            var ex = await Assert.ThrowsAsync<DbUpdateException>(() => db.SaveChangesAsync());
            Assert.Equal(UniqueViolation, Assert.IsType<PostgresException>(ex.InnerException).SqlState);
        }
    }

    [Fact]
    public async Task Factory_UsesContainerDatabase()
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var actual = new NpgsqlConnectionStringBuilder(db.Database.GetConnectionString());
        var expected = new NpgsqlConnectionStringBuilder(factory.ConnectionString);
        Assert.Equal(expected.Host, actual.Host);
        Assert.Equal(expected.Port, actual.Port);
    }

    private static User NewUser(string email) => new()
    {
        Id = Guid.NewGuid(),
        Email = email,
        PasswordHash = "hash",
        FullName = "Test User",
        Role = UserRole.Employee,
        CreatedAt = DateTime.UtcNow,
    };

    private static Reservation NewReservation(Guid spotId, Guid userId, ReservationStatus status, DateOnly date, DateTime? offerExpires) => new()
    {
        Id = Guid.NewGuid(),
        SpotId = spotId,
        UserId = userId,
        Date = date,
        Status = status,
        Source = ReservationSource.Direct,
        OfferExpiresAt = offerExpires,
        CreatedAt = DateTime.UtcNow,
        UpdatedAt = DateTime.UtcNow,
    };

    private async Task<User> SeedUserAsync()
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = NewUser($"u{Guid.NewGuid():N}@example.com");
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return user;
    }

    private async Task<(User User, Spot Spot)> SeedUserAndSpotAsync()
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = NewUser($"u{Guid.NewGuid():N}@example.com");
        var zone = new Zone { Id = Guid.NewGuid(), Name = "Z" + Guid.NewGuid().ToString("N"), IsActive = true };
        var spot = new Spot { Id = Guid.NewGuid(), ZoneId = zone.Id, Label = "A1", IsActive = true };
        db.Users.Add(user);
        db.Zones.Add(zone);
        db.Spots.Add(spot);
        await db.SaveChangesAsync();
        return (user, spot);
    }
}
