using System.Net;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class DashboardTests(ApiFactory factory)
{
    private readonly TestApiClient api = new(factory);

    private static string D(DateOnly d) => d.ToString("yyyy-MM-dd");

    private async Task ClearAsync()
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.WaitlistEntries.ExecuteDeleteAsync();
        await db.Reservations.ExecuteDeleteAsync();
        await db.Spots.ExecuteDeleteAsync();
        await db.Zones.ExecuteDeleteAsync();
    }

    private async Task<Guid> AddZoneAsync(string name, int activeSpots, int inactiveSpots = 0, bool active = true)
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var zone = new Zone { Id = Guid.NewGuid(), Name = name, IsActive = active };
        db.Zones.Add(zone);
        for (var i = 0; i < activeSpots + inactiveSpots; i++)
        {
            db.Spots.Add(new Spot
            {
                Id = Guid.NewGuid(), ZoneId = zone.Id, Label = $"{name}-{i + 1}", IsActive = i < activeSpots,
            });
        }
        await db.SaveChangesAsync();
        return zone.Id;
    }

    private async Task<List<Guid>> SpotsAsync(Guid zoneId)
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.Spots.Where(s => s.ZoneId == zoneId).OrderBy(s => s.Label).Select(s => s.Id).ToListAsync();
    }

    private async Task AddReservationAsync(Guid spotId, Guid userId, DateOnly date, ReservationStatus status)
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.Reservations.Add(new Reservation
        {
            Id = Guid.NewGuid(), SpotId = spotId, UserId = userId, Date = date, Status = status,
            OfferExpiresAt = status == ReservationStatus.Pending ? DateTime.UtcNow.AddHours(1) : null,
            Source = ReservationSource.Direct, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow,
        });
        await db.SaveChangesAsync();
    }

    private async Task AddWaitingAsync(Guid zoneId, Guid userId, DateOnly date, WaitlistStatus status = WaitlistStatus.Waiting)
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.WaitlistEntries.Add(new WaitlistEntry
        {
            Id = Guid.NewGuid(), ZoneId = zoneId, UserId = userId, Date = date, Status = status,
            CreatedAt = DateTime.UtcNow,
        });
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task Summary_RequiresAdminRole()
    {
        var today = api.Today();
        var url = $"/api/admin/dashboard/summary?from={D(today)}&to={D(today)}";
        using var anon = factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync(url)).StatusCode);
        var (emp, _) = await api.EmployeeAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await emp.GetAsync(url)).StatusCode);
        var admin = await api.AdminAsync();
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync(url)).StatusCode);
    }

    [Fact]
    public async Task Summary_MatchesHandComputedValues()
    {
        await ClearAsync();
        var zone = await AddZoneAsync("SumZ", activeSpots: 2, inactiveSpots: 1);
        var spots = await SpotsAsync(zone); // [0],[1] active, [2] inactive
        var (_, u1) = await api.EmployeeAsync();
        var (_, u2) = await api.EmployeeAsync();
        var (_, u3) = await api.EmployeeAsync();
        var d1 = api.Today();
        var d2 = d1.AddDays(1);
        await AddReservationAsync(spots[0], u1, d1, ReservationStatus.Confirmed);
        await AddReservationAsync(spots[1], u2, d1, ReservationStatus.Confirmed);
        await AddReservationAsync(spots[0], u3, d2, ReservationStatus.Cancelled);
        await AddWaitingAsync(zone, u1, d2);
        await AddWaitingAsync(zone, u2, d2);
        await AddWaitingAsync(zone, u3, d1, WaitlistStatus.Cancelled);

        var admin = await api.AdminAsync();
        var json = await TestApiClient.JsonAsync(
            await admin.GetAsync($"/api/admin/dashboard/summary?from={D(d1)}&to={D(d2)}"));
        Assert.Equal(3, json.GetProperty("totalReservations").GetInt32());
        Assert.Equal(1, json.GetProperty("cancellations").GetInt32());
        Assert.Equal(2, json.GetProperty("waitingNow").GetInt32());
        // day1 = 2/2 = 1.0, day2 = 0/2 = 0.0 -> mean 0.5
        Assert.Equal(0.5, json.GetProperty("averageOccupancy").GetDouble(), 6);
    }

    [Fact]
    public async Task Summary_DeclinedNotCountedAsCancellation()
    {
        await ClearAsync();
        var zone = await AddZoneAsync("DecZ", activeSpots: 1);
        var spots = await SpotsAsync(zone);
        var (_, u1) = await api.EmployeeAsync();
        var today = api.Today();
        await AddReservationAsync(spots[0], u1, today, ReservationStatus.Declined);
        var admin = await api.AdminAsync();
        var json = await TestApiClient.JsonAsync(
            await admin.GetAsync($"/api/admin/dashboard/summary?from={D(today)}&to={D(today)}"));
        Assert.Equal(1, json.GetProperty("totalReservations").GetInt32());
        Assert.Equal(0, json.GetProperty("cancellations").GetInt32());
    }

    [Fact]
    public async Task Summary_InvalidPeriodReturnsValidationError()
    {
        var admin = await api.AdminAsync();
        var today = api.Today();
        var reversed = await admin.GetAsync($"/api/admin/dashboard/summary?from={D(today.AddDays(1))}&to={D(today)}");
        Assert.Equal(HttpStatusCode.BadRequest, reversed.StatusCode);
        Assert.Equal("validation_error", await TestApiClient.CodeAsync(reversed));
        var tooLong = await admin.GetAsync($"/api/admin/dashboard/summary?from={D(today)}&to={D(today.AddDays(92))}");
        Assert.Equal(HttpStatusCode.BadRequest, tooLong.StatusCode);
        Assert.Equal("validation_error", await TestApiClient.CodeAsync(tooLong));
    }

    [Fact]
    public async Task Occupancy_IncludesZeroDaysAndFiltersByZone()
    {
        await ClearAsync();
        var za = await AddZoneAsync("OccA", activeSpots: 4);
        var zb = await AddZoneAsync("OccB", activeSpots: 2);
        var sa = await SpotsAsync(za);
        var sb = await SpotsAsync(zb);
        var (_, u1) = await api.EmployeeAsync();
        var (_, u2) = await api.EmployeeAsync();
        var (_, u3) = await api.EmployeeAsync();
        var d1 = api.Today();
        await AddReservationAsync(sa[0], u1, d1, ReservationStatus.Confirmed);
        await AddReservationAsync(sa[1], u2, d1, ReservationStatus.Confirmed);
        await AddReservationAsync(sb[0], u3, d1.AddDays(1), ReservationStatus.Confirmed);
        // Not counted:
        await AddReservationAsync(sa[2], u3, d1, ReservationStatus.Pending);
        await AddReservationAsync(sa[3], u3, d1, ReservationStatus.Cancelled);
        await AddReservationAsync(sa[3], u1, d1.AddDays(2), ReservationStatus.Expired);
        await AddReservationAsync(sa[3], u2, d1.AddDays(2), ReservationStatus.Declined);

        var admin = await api.AdminAsync();
        var all = await TestApiClient.JsonAsync(
            await admin.GetAsync($"/api/admin/dashboard/occupancy?from={D(d1)}&to={D(d1.AddDays(2))}"));
        Assert.Equal(6, all.GetArrayLength());
        double Occ(JsonElement arr, string zone, DateOnly d) => arr.EnumerateArray()
            .Single(p => p.GetProperty("zoneName").GetString() == zone && p.GetProperty("date").GetString() == D(d))
            .GetProperty("occupancy").GetDouble();
        Assert.Equal(0.5, Occ(all, "OccA", d1), 6);
        Assert.Equal(0.0, Occ(all, "OccA", d1.AddDays(1)), 6);
        Assert.Equal(0.0, Occ(all, "OccA", d1.AddDays(2)), 6);
        Assert.Equal(0.0, Occ(all, "OccB", d1), 6);
        Assert.Equal(0.5, Occ(all, "OccB", d1.AddDays(1)), 6);

        var one = await TestApiClient.JsonAsync(
            await admin.GetAsync($"/api/admin/dashboard/occupancy?from={D(d1)}&to={D(d1.AddDays(2))}&zoneId={zb}"));
        Assert.Equal(3, one.GetArrayLength());
        Assert.All(one.EnumerateArray(), p => Assert.Equal("OccB", p.GetProperty("zoneName").GetString()));
    }

    [Fact]
    public async Task TopUsers_OrdersByConfirmedAndHidesSensitiveFields()
    {
        await ClearAsync();
        var zone = await AddZoneAsync("TopZ", activeSpots: 3);
        var spots = await SpotsAsync(zone);
        var (_, heavy) = await api.EmployeeAsync();
        var (_, light) = await api.EmployeeAsync();
        var (_, none) = await api.EmployeeAsync();
        var d1 = api.Today();
        await AddReservationAsync(spots[0], heavy, d1, ReservationStatus.Confirmed);
        await AddReservationAsync(spots[0], heavy, d1.AddDays(1), ReservationStatus.Confirmed);
        await AddReservationAsync(spots[1], light, d1, ReservationStatus.Confirmed);
        await AddReservationAsync(spots[1], none, d1.AddDays(1), ReservationStatus.Cancelled);

        var admin = await api.AdminAsync();
        var resp = await admin.GetAsync($"/api/admin/dashboard/top-users?from={D(d1)}&to={D(d1.AddDays(1))}");
        var raw = await resp.Content.ReadAsStringAsync();
        Assert.DoesNotContain("password", raw, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("email", raw, StringComparison.OrdinalIgnoreCase);
        var arr = JsonDocument.Parse(raw).RootElement;
        Assert.Equal(2, arr.GetArrayLength());
        Assert.Equal(heavy, arr[0].GetProperty("userId").GetGuid());
        Assert.Equal(2, arr[0].GetProperty("confirmedCount").GetInt32());
        Assert.Equal(light, arr[1].GetProperty("userId").GetGuid());

        var take1 = await TestApiClient.JsonAsync(
            await admin.GetAsync($"/api/admin/dashboard/top-users?from={D(d1)}&to={D(d1.AddDays(1))}&take=1"));
        Assert.Equal(1, take1.GetArrayLength());
    }

    [Fact]
    public async Task AdminReservations_ListsPagedAndValidates()
    {
        await ClearAsync();
        var za = await AddZoneAsync("ListA", activeSpots: 2);
        var zb = await AddZoneAsync("ListB", activeSpots: 1);
        var sa = await SpotsAsync(za);
        var sb = await SpotsAsync(zb);
        var (_, u1) = await api.EmployeeAsync();
        var (_, u2) = await api.EmployeeAsync();
        var (_, u3) = await api.EmployeeAsync();
        var d = api.Today();
        await AddReservationAsync(sa[0], u1, d, ReservationStatus.Confirmed);
        await AddReservationAsync(sa[1], u2, d, ReservationStatus.Confirmed);
        await AddReservationAsync(sb[0], u3, d, ReservationStatus.Confirmed);
        await AddReservationAsync(sb[0], u1, d.AddDays(1), ReservationStatus.Confirmed);

        var admin = await api.AdminAsync();
        var all = await TestApiClient.JsonAsync(await admin.GetAsync($"/api/admin/reservations?date={D(d)}"));
        Assert.Equal(3, all.GetProperty("total").GetInt32());
        Assert.Equal(20, all.GetProperty("pageSize").GetInt32());
        var first = all.GetProperty("items")[0];
        Assert.Equal("ListA", first.GetProperty("zoneName").GetString());
        Assert.False(string.IsNullOrEmpty(first.GetProperty("userName").GetString()));
        Assert.False(string.IsNullOrEmpty(first.GetProperty("spotLabel").GetString()));

        var filtered = await TestApiClient.JsonAsync(
            await admin.GetAsync($"/api/admin/reservations?date={D(d)}&zoneId={zb}"));
        Assert.Equal(1, filtered.GetProperty("total").GetInt32());

        var paged = await TestApiClient.JsonAsync(
            await admin.GetAsync($"/api/admin/reservations?date={D(d)}&page=2&pageSize=2"));
        Assert.Equal(1, paged.GetProperty("items").GetArrayLength());
        Assert.Equal(3, paged.GetProperty("total").GetInt32());

        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync($"/api/admin/reservations?date={D(d)}&pageSize=100")).StatusCode);
        foreach (var bad in new[] { "pageSize=101", "pageSize=0", "page=0" })
        {
            var r = await admin.GetAsync($"/api/admin/reservations?date={D(d)}&{bad}");
            Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
            Assert.Equal("validation_error", await TestApiClient.CodeAsync(r));
        }

        var (emp, _) = await api.EmployeeAsync();
        Assert.Equal(HttpStatusCode.Forbidden, (await emp.GetAsync($"/api/admin/reservations?date={D(d)}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await emp.GetAsync($"/api/admin/dashboard/occupancy?from={D(d)}&to={D(d)}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await emp.GetAsync($"/api/admin/dashboard/top-users?from={D(d)}&to={D(d)}")).StatusCode);
    }

    [Fact]
    public async Task Period_92DaysWorks_93DaysRejected()
    {
        await ClearAsync();
        await AddZoneAsync("PerZ", activeSpots: 1);
        var admin = await api.AdminAsync();
        var from = api.Today();
        var ok = await TestApiClient.JsonAsync(
            await admin.GetAsync($"/api/admin/dashboard/occupancy?from={D(from)}&to={D(from.AddDays(91))}"));
        Assert.Equal(92, ok.GetArrayLength());
        var bad = await admin.GetAsync($"/api/admin/dashboard/occupancy?from={D(from)}&to={D(from.AddDays(92))}");
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Equal("validation_error", await TestApiClient.CodeAsync(bad));
    }
}
