using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Logging.Abstractions;
using ParkEasy.Api.Common;
using ParkEasy.Api.Domain;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using ParkEasy.Api.Data;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class DemoDataSeederTests(ApiFactory factory)
{
    private const string DemoPassword = "demo-test-password1";

    /// <summary>Each test gets its own freshly migrated database on the shared container.</summary>
    private WebApplicationFactory<Program> CreateFreshHost(bool enabled, string? password)
    {
        var cs = new NpgsqlConnectionStringBuilder(factory.ConnectionString) { Database = $"demoseed_{Guid.NewGuid():N}" };
        return factory.WithWebHostBuilder(b =>
        {
            b.UseSetting("ConnectionStrings:Default", cs.ConnectionString);
            b.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Default"] = cs.ConnectionString,
                ["Seed:Demo:Enabled"] = enabled ? "true" : "false",
                ["Seed:Demo:Password"] = password ?? "",
            }));
        });
    }

    private static async Task<int> DemoUserCountAsync(WebApplicationFactory<Program> host)
    {
        using var client = host.CreateClient(); // ensures startup (migrate + seed) has run
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.Users.CountAsync(u => u.Email.EndsWith(".demo@example.com"));
    }

    [Fact]
    public async Task FlagOff_SeedsNoDemoUsers()
    {
        using var host = CreateFreshHost(false, DemoPassword);
        Assert.Equal(0, await DemoUserCountAsync(host));
    }

    [Fact]
    public async Task MissingPassword_SeedsNoDemoUsers()
    {
        using var host = CreateFreshHost(true, "");
        Assert.Equal(0, await DemoUserCountAsync(host));
    }

    [Fact]
    public async Task ShortPassword_SeedsNoDemoUsers()
    {
        using var host = CreateFreshHost(true, "short");
        Assert.Equal(0, await DemoUserCountAsync(host));
    }

    [Fact]
    public async Task Enabled_SeedsUser_WhoCanLogIn()
    {
        using var host = CreateFreshHost(true, DemoPassword);
        Assert.True(await DemoUserCountAsync(host) >= 1);

        using var client = host.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login",
            new { email = "anna.demo@example.com", password = DemoPassword });

        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
    }

    private static IConfiguration DemoConfig(bool enabled) => new ConfigurationBuilder()
        .AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Seed:Demo:Enabled"] = enabled ? "true" : "false",
            ["Seed:Demo:Password"] = DemoPassword,
        }).Build();

    private static async Task SeedAgainAsync(IServiceProvider sp, AppDbContext db) =>
        await DemoDataSeeder.SeedAsync(db, sp.GetRequiredService<IPasswordHasher<User>>(), DemoConfig(true),
            TimeProvider.System, NullLogger.Instance);

    [Fact]
    public async Task Enabled_SeedsEightExampleEmployees_NoAdmins()
    {
        using var host = CreateFreshHost(true, DemoPassword);
        using var client = host.CreateClient();
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var demo = await db.Users.Where(u => u.Email.EndsWith(".demo@example.com")).ToListAsync();

        Assert.Equal(8, demo.Count);
        Assert.All(demo, u => Assert.Equal(UserRole.Employee, u.Role));
    }

    [Fact]
    public async Task Enabled_SeedsHistoryAndUpcoming_WithMixedStatuses()
    {
        using var host = CreateFreshHost(true, DemoPassword);
        using var client = host.CreateClient();
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var today = host.Services.GetRequiredService<OfficeClock>().Today;

        var all = await db.Reservations.ToListAsync();

        Assert.True(all.Select(r => r.Status).Distinct().Count() >= 3);
        Assert.Contains(all, r => r.Date > today);
        Assert.Contains(all, r => r.Date < today && r.Date >= today.AddDays(-30));
        Assert.DoesNotContain(all, r => r.Date < today.AddDays(-30));
        Assert.Contains(all, r => r.Status is ReservationStatus.Expired or ReservationStatus.Declined);
        Assert.All(
            all.Where(r => r.Status is ReservationStatus.Expired or ReservationStatus.Declined),
            r => Assert.Equal(ReservationSource.Waitlist, r.Source));
        Assert.All(
            all.Where(r => r.Status is not (ReservationStatus.Expired or ReservationStatus.Declined)),
            r => Assert.Equal(ReservationSource.Direct, r.Source));
    }

    [Fact]
    public async Task Enabled_RespectsUniqueActiveInvariants()
    {
        using var host = CreateFreshHost(true, DemoPassword);
        using var client = host.CreateClient();
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var active = await db.Reservations
            .Where(r => r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed).ToListAsync();

        Assert.NotEmpty(active);
        Assert.Equal(active.Count, active.Select(r => (r.UserId, r.Date)).Distinct().Count());
        Assert.Equal(active.Count, active.Select(r => (r.SpotId, r.Date)).Distinct().Count());
    }

    [Fact]
    public async Task Enabled_LeavesZoneCFree_OnAndAfterOfficeToday()
    {
        using var host = CreateFreshHost(true, DemoPassword);
        using var client = host.CreateClient();
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var today = host.Services.GetRequiredService<OfficeClock>().Today;
        var zoneC = await db.Zones.SingleAsync(z => z.Name == "Zone C");

        var zoneCSpots = await db.Spots.Where(s => s.ZoneId == zoneC.Id).Select(s => s.Id).ToListAsync();

        Assert.False(await db.Reservations.AnyAsync(r => zoneCSpots.Contains(r.SpotId) && r.Date >= today));
        Assert.False(await db.WaitlistEntries.AnyAsync());
    }

    [Fact]
    public async Task SecondRun_AddsNothing()
    {
        using var host = CreateFreshHost(true, DemoPassword);
        using var client = host.CreateClient();
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var users = await db.Users.CountAsync();
        var reservations = await db.Reservations.CountAsync();
        Assert.True(reservations > 0);

        await SeedAgainAsync(scope.ServiceProvider, db);

        Assert.Equal(users, await db.Users.CountAsync());
        Assert.Equal(reservations, await db.Reservations.CountAsync());
    }

    [Fact]
    public async Task PreExistingReservation_SkipsReservationSeeding()
    {
        using var host = CreateFreshHost(false, "");
        using var client = host.CreateClient();
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var today = host.Services.GetRequiredService<OfficeClock>().Today;
        var owner = new User
        {
            Id = Guid.NewGuid(), Email = $"owner-{Guid.NewGuid():N}@example.com", FullName = "Owner",
            Role = UserRole.Employee, PasswordHash = "x", CreatedAt = DateTime.UtcNow,
        };
        db.Users.Add(owner);
        db.Reservations.Add(new Reservation
        {
            Id = Guid.NewGuid(), SpotId = (await db.Spots.FirstAsync()).Id, UserId = owner.Id,
            Date = today.AddDays(1), Status = ReservationStatus.Confirmed, Source = ReservationSource.Direct,
            CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow,
        });
        await db.SaveChangesAsync();

        await SeedAgainAsync(scope.ServiceProvider, db);

        Assert.Equal(1, await db.Reservations.CountAsync());
    }

    [Fact]
    public async Task AdminDashboardSummary_ShowsSeededReservations()
    {
        using var host = CreateFreshHost(true, DemoPassword);
        using var client = host.CreateClient();
        var today = host.Services.GetRequiredService<OfficeClock>().Today;
        var login = await client.PostAsJsonAsync("/api/auth/login",
            new { email = ApiFactory.SeedAdminEmail, password = ApiFactory.SeedAdminPassword });
        using var loginJson = JsonDocument.Parse(await login.Content.ReadAsStringAsync());
        client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", loginJson.RootElement.GetProperty("accessToken").GetString());

        var response = await client.GetAsync(
            $"/api/admin/dashboard/summary?from={today.AddDays(-30):yyyy-MM-dd}&to={today.AddDays(7):yyyy-MM-dd}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.True(json.RootElement.GetProperty("totalReservations").GetInt32() > 0);
    }

    [Fact]
    public async Task DefaultFactory_SeedsNoDemoUsers_EvenIfDeveloperSecretsSet()
    {
        using var client = factory.CreateClient();
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        Assert.False(await db.Users.AnyAsync(u => u.Email == "anna.demo@example.com"));
        var config = scope.ServiceProvider.GetRequiredService<IConfiguration>();
        Assert.Equal("false", config["Seed:Demo:Enabled"]);
        Assert.True(string.IsNullOrEmpty(config["Seed:Demo:Password"]));
    }
}
