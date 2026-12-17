using System.Net;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class ReservationTests(ApiFactory factory)
{
    private readonly TestApiClient api = new(factory);

    [Fact]
    public async Task Reserve_ThenSecondUserSameSpot_Returns409SpotTaken()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var today = api.Today();

        var first = await api.ReserveAsync(a, spot, today);
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        var json = await TestApiClient.JsonAsync(first);
        Assert.Equal("Confirmed", json.GetProperty("status").GetString());
        Assert.Equal("Direct", json.GetProperty("source").GetString());

        var second = await api.ReserveAsync(b, spot, today);
        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
        Assert.Equal("spot_taken", await TestApiClient.CodeAsync(second));
    }

    [Fact]
    public async Task Reserve_WithoutToken_Returns401()
    {
        using var anon = factory.CreateClient();
        var r = await api.ReserveAsync(anon, Guid.NewGuid(), api.Today());
        Assert.Equal(HttpStatusCode.Unauthorized, r.StatusCode);
    }

    [Fact]
    public async Task Reserve_SecondSpotSameDay_Returns409UserAlreadyReserved()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var s1 = await api.CreateSpotAsync(admin, zone);
        var s2 = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var today = api.Today();

        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(a, s1, today)).StatusCode);
        var second = await api.ReserveAsync(a, s2, today);

        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
        Assert.Equal("user_already_reserved", await TestApiClient.CodeAsync(second));
    }

    private async Task<Guid> SeedReservationAsync(Guid spotId, Guid userId, DateOnly date, ReservationStatus status,
        ReservationSource source = ReservationSource.Direct, DateTime? offerExpiresAt = null)
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var r = new Reservation
        {
            Id = Guid.NewGuid(), SpotId = spotId, UserId = userId, Date = date, Status = status, Source = source,
            OfferExpiresAt = offerExpiresAt, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow,
        };
        db.Reservations.Add(r);
        await db.SaveChangesAsync();
        return r.Id;
    }

    [Fact]
    public async Task Reserve_HorizonBoundaries()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var today = api.Today();

        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(a, spot, today)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(a, spot, today.AddDays(14))).StatusCode);
        foreach (var bad in new[] { today.AddDays(-1), today.AddDays(15) })
        {
            var r = await api.ReserveAsync(a, spot, bad);
            Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
            Assert.Equal("date_out_of_range", await TestApiClient.CodeAsync(r));
        }
    }

    [Fact]
    public async Task Reserve_InactiveSpotOrZone_Returns400SpotInactive()
    {
        var admin = await api.AdminAsync();
        var zone1 = await api.CreateZoneAsync(admin);
        var spot1 = await api.CreateSpotAsync(admin, zone1);
        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsync($"/api/spots/{spot1}/deactivate", null)).StatusCode);
        var zone2 = await api.CreateZoneAsync(admin);
        var spot2 = await api.CreateSpotAsync(admin, zone2);
        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsync($"/api/zones/{zone2}/deactivate", null)).StatusCode);
        var (a, _) = await api.EmployeeAsync();

        foreach (var spot in new[] { spot1, spot2 })
        {
            var r = await api.ReserveAsync(a, spot, api.Today());
            Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
            Assert.Equal("spot_inactive", await TestApiClient.CodeAsync(r));
        }
    }

    [Fact]
    public async Task Cancel_ByOwner_FreesSpot_AndKeepsHistory()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var today = api.Today();
        var created = await api.ReserveAsync(a, spot, today);
        var id = (await TestApiClient.JsonAsync(created)).GetProperty("id").GetGuid();

        Assert.Equal(HttpStatusCode.NoContent, (await a.DeleteAsync($"/api/reservations/{id}")).StatusCode);

        var get = await TestApiClient.JsonAsync(await a.GetAsync($"/api/reservations/{id}"));
        Assert.Equal("Cancelled", get.GetProperty("status").GetString());
        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(b, spot, today)).StatusCode);
        var mine = await TestApiClient.JsonAsync(await a.GetAsync("/api/reservations/mine"));
        Assert.Contains(mine.GetProperty("items").EnumerateArray(), i => i.GetProperty("id").GetGuid() == id);
    }

    [Fact]
    public async Task ForeignReservation_Returns404_ForEmployee_AdminAllowed()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var id = (await TestApiClient.JsonAsync(await api.ReserveAsync(a, spot, api.Today()))).GetProperty("id").GetGuid();

        Assert.Equal(HttpStatusCode.NotFound, (await b.GetAsync($"/api/reservations/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await b.DeleteAsync($"/api/reservations/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync($"/api/reservations/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/reservations/{id}")).StatusCode);
    }

    [Fact]
    public async Task Cancel_PastDate400_Today204_NonActive409()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, userId) = await api.EmployeeAsync();
        var today = api.Today();

        var past = await SeedReservationAsync(spot, userId, today.AddDays(-1), ReservationStatus.Confirmed);
        var pastResp = await a.DeleteAsync($"/api/reservations/{past}");
        Assert.Equal(HttpStatusCode.BadRequest, pastResp.StatusCode);
        Assert.Equal("date_out_of_range", await TestApiClient.CodeAsync(pastResp));

        var todayRes = await SeedReservationAsync(spot, userId, today, ReservationStatus.Confirmed);
        Assert.Equal(HttpStatusCode.NoContent, (await a.DeleteAsync($"/api/reservations/{todayRes}")).StatusCode);

        foreach (var st in new[] { ReservationStatus.Cancelled, ReservationStatus.Expired, ReservationStatus.Declined })
        {
            var id = await SeedReservationAsync(spot, userId, today.AddDays(1), st);
            var r = await a.DeleteAsync($"/api/reservations/{id}");
            Assert.Equal(HttpStatusCode.Conflict, r.StatusCode);
            Assert.Equal("offer_not_pending", await TestApiClient.CodeAsync(r));
        }
    }

    [Fact]
    public async Task Mine_ViewHistory_ReturnsPastAndNonActiveRows()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, userId) = await api.EmployeeAsync();
        var today = api.Today();
        await SeedReservationAsync(spot, userId, today.AddDays(1), ReservationStatus.Confirmed);
        await SeedReservationAsync(spot, userId, today.AddDays(2), ReservationStatus.Cancelled);
        await SeedReservationAsync(spot, userId, today.AddDays(-3), ReservationStatus.Confirmed);

        var all = await TestApiClient.JsonAsync(await a.GetAsync("/api/reservations/mine"));
        Assert.Equal(3, all.GetProperty("total").GetInt32());

        var hist = await TestApiClient.JsonAsync(await a.GetAsync("/api/reservations/mine?view=history"));
        Assert.Equal(2, hist.GetProperty("total").GetInt32());
        var statusDates = hist.GetProperty("items").EnumerateArray()
            .Select(i => (i.GetProperty("status").GetString(), i.GetProperty("date").GetString())).ToList();
        Assert.Contains(("Cancelled", today.AddDays(2).ToString("yyyy-MM-dd")), statusDates);
        Assert.Contains(("Confirmed", today.AddDays(-3).ToString("yyyy-MM-dd")), statusDates);
    }

    [Fact]
    public async Task Mine_ViewHistory_BoundaryPagingIsolationAndValidation()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, userId) = await api.EmployeeAsync();
        var (_, otherId) = await api.EmployeeAsync();
        var today = api.Today();
        await SeedReservationAsync(spot, userId, today, ReservationStatus.Confirmed);
        await SeedReservationAsync(spot, userId, today.AddDays(1), ReservationStatus.Pending,
            ReservationSource.Waitlist, DateTime.UtcNow.AddHours(1));
        await SeedReservationAsync(spot, userId, today.AddDays(-1), ReservationStatus.Confirmed);
        await SeedReservationAsync(spot, userId, today.AddDays(2), ReservationStatus.Declined);
        await SeedReservationAsync(spot, userId, today.AddDays(3), ReservationStatus.Expired);
        await SeedReservationAsync(spot, userId, today.AddDays(4), ReservationStatus.Declined);
        await SeedReservationAsync(spot, userId, today.AddDays(5), ReservationStatus.Cancelled);
        await SeedReservationAsync(spot, otherId, today.AddDays(-2), ReservationStatus.Cancelled);

        var p1 = await TestApiClient.JsonAsync(await a.GetAsync("/api/reservations/mine?view=HISTORY&pageSize=2"));
        Assert.Equal(5, p1.GetProperty("total").GetInt32());
        Assert.Equal(2, p1.GetProperty("items").GetArrayLength());
        var p3 = await TestApiClient.JsonAsync(await a.GetAsync("/api/reservations/mine?view=history&pageSize=2&page=3"));
        Assert.Equal(1, p3.GetProperty("items").GetArrayLength());
        Assert.Equal(5, p3.GetProperty("total").GetInt32());

        var bad = await a.GetAsync("/api/reservations/mine?view=bogus");
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Equal("validation_error", await TestApiClient.CodeAsync(bad));
    }

    [Fact]
    public async Task Mine_FiltersPaginatesAndValidates()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, userId) = await api.EmployeeAsync();
        var today = api.Today();
        for (var i = 0; i < 5; i++)
        {
            await SeedReservationAsync(spot, userId, today.AddDays(i), i == 2 ? ReservationStatus.Cancelled : ReservationStatus.Confirmed);
        }

        var all = await TestApiClient.JsonAsync(await a.GetAsync("/api/reservations/mine"));
        var dates = all.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("date").GetString()).ToList();
        Assert.Equal(5, dates.Count);
        Assert.Equal(dates.OrderByDescending(d => d).ToList(), dates);

        var cancelled = await TestApiClient.JsonAsync(await a.GetAsync("/api/reservations/mine?status=Cancelled"));
        Assert.Single(cancelled.GetProperty("items").EnumerateArray());

        var range = await TestApiClient.JsonAsync(await a.GetAsync($"/api/reservations/mine?from={today.AddDays(3):yyyy-MM-dd}&to={today.AddDays(4):yyyy-MM-dd}"));
        Assert.Equal(2, range.GetProperty("items").GetArrayLength());

        var paged = await TestApiClient.JsonAsync(await a.GetAsync("/api/reservations/mine?page=2&pageSize=2"));
        Assert.Equal(2, paged.GetProperty("items").GetArrayLength());
        Assert.Equal(5, paged.GetProperty("total").GetInt32());

        Assert.Equal(HttpStatusCode.OK, (await a.GetAsync("/api/reservations/mine?pageSize=100")).StatusCode);
        foreach (var q in new[] { "pageSize=101", "pageSize=0", "page=0" })
        {
            var r = await a.GetAsync($"/api/reservations/mine?{q}");
            Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
            Assert.Equal("validation_error", await TestApiClient.CodeAsync(r));
        }
    }
}
