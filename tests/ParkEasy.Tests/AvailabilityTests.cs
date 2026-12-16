using System.Net;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class AvailabilityTests(ApiFactory factory)
{
    private readonly TestApiClient api = new(factory);

    private static string D(DateOnly d) => d.ToString("yyyy-MM-dd");

    [Fact]
    public async Task Availability_ShowsCountsStatesAndHidesIdentities()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var s1 = await api.CreateSpotAsync(admin, zone, label: "A1");
        var s2 = await api.CreateSpotAsync(admin, zone, label: "A2");
        var s3 = await api.CreateSpotAsync(admin, zone, label: "A3");
        var (a, _) = await api.EmployeeAsync();
        var (b, bId) = await api.EmployeeAsync();
        var (c, cId) = await api.EmployeeAsync();
        var today = api.Today();
        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(a, s1, today)).StatusCode);

        await using (var scope = factory.CreateDbScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Reservations.Add(new Reservation
            {
                Id = Guid.NewGuid(), SpotId = s2, UserId = bId, Date = today, Status = ReservationStatus.Pending,
                Source = ReservationSource.Waitlist, OfferExpiresAt = DateTime.UtcNow.AddHours(1),
                CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow,
            });
            await db.SaveChangesAsync();
        }

        var raw = await (await a.GetAsync($"/api/availability?date={D(today)}&zoneId={zone}")).Content.ReadAsStringAsync();
        Assert.DoesNotContain(bId.ToString(), raw);
        Assert.DoesNotContain("email", raw, StringComparison.OrdinalIgnoreCase);
        var json = System.Text.Json.JsonDocument.Parse(raw).RootElement;
        var z = json.GetProperty("zones")[0];
        Assert.Equal(3, z.GetProperty("total").GetInt32());
        Assert.Equal(1, z.GetProperty("free").GetInt32());
        Assert.False(z.GetProperty("canWaitlist").GetBoolean());
        var states = z.GetProperty("spots").EnumerateArray()
            .ToDictionary(s => s.GetProperty("label").GetString()!, s => s.GetProperty("state").GetString());
        Assert.Equal("mine", states["A1"]);
        Assert.Equal("offered", states["A2"]);
        Assert.Equal("free", states["A3"]);

        // Another user sees A1 as taken.
        var other = await (await c.GetAsync($"/api/availability?date={D(today)}&zoneId={zone}")).Content.ReadAsStringAsync();
        Assert.Contains("\"state\":\"taken\"", other);

        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(c, s3, today)).StatusCode);
        // 'a' already holds A1 that day, so cannot waitlist (D-31); a user without a reservation can.
        var full = await TestApiClient.JsonAsync(await a.GetAsync($"/api/availability?date={D(today)}&zoneId={zone}"));
        Assert.False(full.GetProperty("zones")[0].GetProperty("canWaitlist").GetBoolean());
        var (d, _) = await api.EmployeeAsync();
        var fullForD = await TestApiClient.JsonAsync(await d.GetAsync($"/api/availability?date={D(today)}&zoneId={zone}"));
        Assert.True(fullForD.GetProperty("zones")[0].GetProperty("canWaitlist").GetBoolean());
        _ = cId;
    }

    private async Task<bool> CanWaitlistAsync(HttpClient c, DateOnly date, string query)
    {
        var json = await TestApiClient.JsonAsync(await c.GetAsync($"/api/availability?date={D(date)}&{query}"));
        return json.GetProperty("zones")[0].GetProperty("canWaitlist").GetBoolean();
    }

    [Fact]
    public async Task CanWaitlist_FalseWhenZoneHasNoMatchingSpots()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        await api.CreateSpotAsync(admin, zone, label: "P1");
        var (u, _) = await api.EmployeeAsync();
        // EV filter excludes every spot: total=0, free=0 -> must not be waitlistable.
        Assert.False(await CanWaitlistAsync(u, api.Today(), $"zoneId={zone}&hasEvCharger=true"));
    }

    [Fact]
    public async Task CanWaitlist_FalseWhenFreeSpotsExist()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        await api.CreateSpotAsync(admin, zone, label: "P1");
        var (u, _) = await api.EmployeeAsync();
        Assert.False(await CanWaitlistAsync(u, api.Today(), $"zoneId={zone}"));
    }

    [Fact]
    public async Task CanWaitlist_TrueWhenFullAndCallerHasNoReservation()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone, label: "P1");
        var (a, _) = await api.EmployeeAsync();
        var (u, _) = await api.EmployeeAsync();
        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(a, spot, api.Today())).StatusCode);
        Assert.True(await CanWaitlistAsync(u, api.Today(), $"zoneId={zone}"));
    }

    [Fact]
    public async Task CanWaitlist_FalseWhenCallerHoldsReservationInAnotherZone()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone, label: "P1");
        var otherZone = await api.CreateZoneAsync(admin);
        var otherSpot = await api.CreateSpotAsync(admin, otherZone, label: "O1");
        var (a, _) = await api.EmployeeAsync();
        var (u, _) = await api.EmployeeAsync();
        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(a, spot, api.Today())).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(u, otherSpot, api.Today())).StatusCode);
        Assert.False(await CanWaitlistAsync(u, api.Today(), $"zoneId={zone}"));
    }

    [Fact]
    public async Task Availability_FiltersAndExcludesInactive()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        await api.CreateSpotAsync(admin, zone, label: "P1");
        await api.CreateSpotAsync(admin, zone, ev: true, label: "E1");
        await api.CreateSpotAsync(admin, zone, accessible: true, label: "H1");
        var gone = await api.CreateSpotAsync(admin, zone, ev: true, label: "X1");
        await admin.PostAsync($"/api/spots/{gone}/deactivate", null);
        var inactiveZone = await api.CreateZoneAsync(admin);
        await api.CreateSpotAsync(admin, inactiveZone);
        await admin.PostAsync($"/api/zones/{inactiveZone}/deactivate", null);
        var (a, _) = await api.EmployeeAsync();
        var today = D(api.Today());

        async Task<System.Text.Json.JsonElement> Get(string q) =>
            await TestApiClient.JsonAsync(await a.GetAsync($"/api/availability?date={today}&{q}"));

        var all = await Get($"zoneId={zone}");
        Assert.Equal(3, all.GetProperty("zones")[0].GetProperty("total").GetInt32());
        var ev = await Get($"zoneId={zone}&hasEvCharger=true");
        Assert.Equal(1, ev.GetProperty("zones")[0].GetProperty("total").GetInt32());
        var acc = await Get($"zoneId={zone}&isAccessible=true");
        Assert.Equal("H1", acc.GetProperty("zones")[0].GetProperty("spots")[0].GetProperty("label").GetString());
        var none = await Get($"zoneId={inactiveZone}");
        Assert.Equal(0, none.GetProperty("zones").GetArrayLength());
    }

    [Fact]
    public async Task Availability_RequiresDateWithinHorizon()
    {
        var (a, _) = await api.EmployeeAsync();
        var bad = await a.GetAsync($"/api/availability?date={D(api.Today().AddDays(15))}");
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Equal("date_out_of_range", await TestApiClient.CodeAsync(bad));
        Assert.Equal(HttpStatusCode.BadRequest, (await a.GetAsync("/api/availability")).StatusCode);
        using var anon = factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync($"/api/availability?date={D(api.Today())}")).StatusCode);
    }
}
