using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class ZoneSpotTests(ApiFactory factory)
{
    private static string Unique(string prefix) => $"{prefix}-{Guid.NewGuid():N}"[..20];

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage r)
    {
        using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync());
        return doc.RootElement.Clone();
    }

    private async Task<HttpClient> LoginAsync(string email, string password)
    {
        var client = factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var token = (await JsonAsync(login)).GetProperty("accessToken").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private Task<HttpClient> AdminAsync() => LoginAsync(ApiFactory.SeedAdminEmail, ApiFactory.SeedAdminPassword);

    private async Task<(HttpClient Client, Guid UserId)> EmployeeAsync()
    {
        var email = $"emp-{Guid.NewGuid():N}@example.com";
        using var anon = factory.CreateClient();
        var reg = await anon.PostAsJsonAsync("/api/auth/register",
            new { email, password = "password1", fullName = "Emp" });
        Assert.True(reg.IsSuccessStatusCode);
        var client = await LoginAsync(email, "password1");
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var id = (await db.Users.SingleAsync(u => u.Email == email)).Id;
        return (client, id);
    }

    private static async Task<Guid> CreateZoneAsync(HttpClient admin, string? name = null)
    {
        var r = await admin.PostAsJsonAsync("/api/zones", new { name = name ?? Unique("Z"), description = "d" });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await JsonAsync(r)).GetProperty("id").GetGuid();
    }

    [Fact]
    public async Task CreateZone_WithoutToken_Returns401_AndEmployee403()
    {
        using var anon = factory.CreateClient();
        var r1 = await anon.PostAsJsonAsync("/api/zones", new { name = "x" });
        Assert.Equal(HttpStatusCode.Unauthorized, r1.StatusCode);

        var (emp, _) = await EmployeeAsync();
        var r2 = await emp.PostAsJsonAsync("/api/zones", new { name = "x" });
        Assert.Equal(HttpStatusCode.Forbidden, r2.StatusCode);
    }

    [Fact]
    public async Task AdminCreatesZone_DuplicateNameReturns409()
    {
        var admin = await AdminAsync();
        var name = Unique("Dup");
        var first = await admin.PostAsJsonAsync("/api/zones", new { name });
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        var second = await admin.PostAsJsonAsync("/api/zones", new { name = name.ToUpperInvariant() });

        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
        Assert.Contains("\"code\":\"duplicate_name\"", await second.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task EmployeeReadsZones_AndUnknownIdIs404()
    {
        var admin = await AdminAsync();
        var id = await CreateZoneAsync(admin);
        var (emp, _) = await EmployeeAsync();

        var list = await emp.GetAsync("/api/zones");
        Assert.Equal(HttpStatusCode.OK, list.StatusCode);
        Assert.Contains(id.ToString(), await list.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.OK, (await emp.GetAsync($"/api/zones/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await emp.GetAsync($"/api/zones/{Guid.NewGuid()}")).StatusCode);
    }

    [Fact]
    public async Task AdminPing_IsGone()
    {
        var admin = await AdminAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync("/api/admin/ping")).StatusCode);
        using var anon = factory.CreateClient();
        var swagger = await anon.GetStringAsync("/swagger/v1/swagger.json");
        Assert.DoesNotContain("/api/admin/ping", swagger);
    }

    [Fact]
    public void OfficeClock_Today_UsesOfficeTimeZone()
    {
        var time = new TestTimeProvider();
        time.SetUtcNow(new DateTimeOffset(2026, 6, 30, 22, 30, 0, TimeSpan.Zero));
        var clock = new OfficeClock(time, new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string, string?> { ["Office:TimeZone"] = "Europe/Sofia" }).Build());

        Assert.Equal(new DateOnly(2026, 7, 1), clock.Today);
    }

    // ---- Task 2 ----

    private static async Task<Guid> CreateSpotAsync(HttpClient admin, Guid zoneId, string? label = null,
        bool ev = false, bool acc = false)
    {
        var r = await admin.PostAsJsonAsync($"/api/zones/{zoneId}/spots",
            new { label = label ?? Unique("S"), hasEvCharger = ev, isAccessible = acc });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await JsonAsync(r)).GetProperty("id").GetGuid();
    }

    private async Task<DateOnly> TodayAsync()
    {
        await using var scope = factory.CreateDbScope();
        return scope.ServiceProvider.GetRequiredService<OfficeClock>().Today;
    }

    private async Task AddReservationAsync(Guid spotId, Guid userId, DateOnly date, ReservationStatus status)
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var now = DateTime.UtcNow;
        db.Reservations.Add(new Reservation
        {
            Id = Guid.NewGuid(),
            SpotId = spotId,
            UserId = userId,
            Date = date,
            Status = status,
            Source = ReservationSource.Direct,
            OfferExpiresAt = status == ReservationStatus.Pending ? now.AddHours(1) : null,
            CreatedAt = now,
            UpdatedAt = now,
        });
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task AdminCreatesAndListsSpot_EmployeeWriteIs403()
    {
        var admin = await AdminAsync();
        var zoneId = await CreateZoneAsync(admin);
        var spotId = await CreateSpotAsync(admin, zoneId, "A1", ev: true);
        var (emp, _) = await EmployeeAsync();

        var list = await emp.GetAsync($"/api/zones/{zoneId}/spots");
        Assert.Equal(HttpStatusCode.OK, list.StatusCode);
        Assert.Contains(spotId.ToString(), await list.Content.ReadAsStringAsync());
        var write = await emp.PostAsJsonAsync($"/api/zones/{zoneId}/spots", new { label = "B1" });
        Assert.Equal(HttpStatusCode.Forbidden, write.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync($"/api/zones/{Guid.NewGuid()}/spots")).StatusCode);
    }

    [Fact]
    public async Task EditSpot_AllowedEvenWithActiveReservation()
    {
        var admin = await AdminAsync();
        var (_, userId) = await EmployeeAsync();
        var zoneId = await CreateZoneAsync(admin);
        var spotId = await CreateSpotAsync(admin, zoneId, "E1");
        await AddReservationAsync(spotId, userId, await TodayAsync(), ReservationStatus.Confirmed);

        var r = await admin.PutAsJsonAsync($"/api/spots/{spotId}",
            new { label = "E1x", hasEvCharger = true, isAccessible = true });

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        var body = await JsonAsync(r);
        Assert.Equal("E1x", body.GetProperty("label").GetString());
        Assert.True(body.GetProperty("hasEvCharger").GetBoolean());
        Assert.True(body.GetProperty("isAccessible").GetBoolean());
    }

    [Fact]
    public async Task DeactivateSpot_WithConfirmedToday_Returns409()
    {
        var admin = await AdminAsync();
        var (_, userId) = await EmployeeAsync();
        var zoneId = await CreateZoneAsync(admin);
        var spotId = await CreateSpotAsync(admin, zoneId);
        await AddReservationAsync(spotId, userId, await TodayAsync(), ReservationStatus.Confirmed);

        var r = await admin.PostAsync($"/api/spots/{spotId}/deactivate", null);

        Assert.Equal(HttpStatusCode.Conflict, r.StatusCode);
        Assert.Contains("\"code\":\"has_future_reservations\"", await r.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task DeactivateSpot_WithOnlyCancelledOrPast_Succeeds()
    {
        var admin = await AdminAsync();
        var (_, userId) = await EmployeeAsync();
        var zoneId = await CreateZoneAsync(admin);
        var spotId = await CreateSpotAsync(admin, zoneId);
        var today = await TodayAsync();
        await AddReservationAsync(spotId, userId, today, ReservationStatus.Cancelled);
        await AddReservationAsync(spotId, userId, today.AddDays(-1), ReservationStatus.Confirmed);

        var r = await admin.PostAsync($"/api/spots/{spotId}/deactivate", null);

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        Assert.False((await JsonAsync(r)).GetProperty("isActive").GetBoolean());
    }

    [Fact]
    public async Task DeactivateZone_WithPendingReservation_Returns409()
    {
        var admin = await AdminAsync();
        var (_, userId) = await EmployeeAsync();
        var zoneId = await CreateZoneAsync(admin);
        var spotId = await CreateSpotAsync(admin, zoneId);
        await AddReservationAsync(spotId, userId, (await TodayAsync()).AddDays(2), ReservationStatus.Pending);

        var r = await admin.PostAsync($"/api/zones/{zoneId}/deactivate", null);

        Assert.Equal(HttpStatusCode.Conflict, r.StatusCode);
        Assert.Contains("has_future_reservations", await r.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task DeactivateZone_KeepsSpotsActive_AndCancelsOnlyWaitingEntries()
    {
        var admin = await AdminAsync();
        var (_, userId) = await EmployeeAsync();
        var (_, user2) = await EmployeeAsync();
        var zoneId = await CreateZoneAsync(admin);
        var spotId = await CreateSpotAsync(admin, zoneId);
        var date = (await TodayAsync()).AddDays(1);
        Guid waiting = Guid.NewGuid(), offered = Guid.NewGuid();
        await using (var scope = factory.CreateDbScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var now = DateTime.UtcNow;
            db.WaitlistEntries.Add(new WaitlistEntry { Id = waiting, ZoneId = zoneId, UserId = userId, Date = date, Status = WaitlistStatus.Waiting, CreatedAt = now });
            db.WaitlistEntries.Add(new WaitlistEntry { Id = offered, ZoneId = zoneId, UserId = user2, Date = date, Status = WaitlistStatus.Offered, CreatedAt = now });
            await db.SaveChangesAsync();
        }

        var r = await admin.PostAsync($"/api/zones/{zoneId}/deactivate", null);

        Assert.Equal(HttpStatusCode.OK, r.StatusCode);
        await using var verify = factory.CreateDbScope();
        var vdb = verify.ServiceProvider.GetRequiredService<AppDbContext>();
        Assert.Equal(WaitlistStatus.Cancelled, (await vdb.WaitlistEntries.AsNoTracking().SingleAsync(w => w.Id == waiting)).Status);
        Assert.Equal(WaitlistStatus.Offered, (await vdb.WaitlistEntries.AsNoTracking().SingleAsync(w => w.Id == offered)).Status);
        Assert.True((await vdb.Spots.AsNoTracking().SingleAsync(s => s.Id == spotId)).IsActive);
        Assert.False((await vdb.Zones.AsNoTracking().SingleAsync(z => z.Id == zoneId)).IsActive);
    }

    [Fact]
    public async Task Activate_IsIdempotent()
    {
        var admin = await AdminAsync();
        var zoneId = await CreateZoneAsync(admin);
        var spotId = await CreateSpotAsync(admin, zoneId);
        await admin.PostAsync($"/api/spots/{spotId}/deactivate", null);

        for (var i = 0; i < 2; i++)
        {
            var r = await admin.PostAsync($"/api/spots/{spotId}/activate", null);
            Assert.Equal(HttpStatusCode.OK, r.StatusCode);
            Assert.True((await JsonAsync(r)).GetProperty("isActive").GetBoolean());
        }
        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsync($"/api/zones/{zoneId}/activate", null)).StatusCode);
    }

    [Fact]
    public async Task DuplicateSpotLabelInZone_Returns409_ButOtherZoneAllowed()
    {
        var admin = await AdminAsync();
        var z1 = await CreateZoneAsync(admin);
        var z2 = await CreateZoneAsync(admin);
        await CreateSpotAsync(admin, z1, "D1");

        var dup = await admin.PostAsJsonAsync($"/api/zones/{z1}/spots", new { label = "d1" });
        Assert.Equal(HttpStatusCode.Conflict, dup.StatusCode);
        Assert.Contains("duplicate_name", await dup.Content.ReadAsStringAsync());
        await CreateSpotAsync(admin, z2, "D1");
    }

    [Fact]
    public async Task InactiveZonesHiddenFromEmployeeList()
    {
        var admin = await AdminAsync();
        var zoneId = await CreateZoneAsync(admin);
        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsync($"/api/zones/{zoneId}/deactivate", null)).StatusCode);
        var (emp, _) = await EmployeeAsync();

        Assert.DoesNotContain(zoneId.ToString(), await emp.GetStringAsync("/api/zones?includeInactive=true"));
        Assert.Contains(zoneId.ToString(), await admin.GetStringAsync("/api/zones?includeInactive=true"));
    }
}
