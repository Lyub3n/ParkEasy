using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Api.Features.Waitlist;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class WaitlistTests(ApiFactory factory)
{
    private readonly TestApiClient api = new(factory);

    private DateOnly TestDate() => api.Today().AddDays(1);

    private static Task<HttpResponseMessage> JoinAsync(HttpClient c, Guid zone, DateOnly date, bool ev = false, bool acc = false) =>
        c.PostAsJsonAsync("/api/waitlist", new
        {
            zoneId = zone,
            date = date.ToString("yyyy-MM-dd"),
            requireEvCharger = ev,
            requireAccessible = acc,
        });

    private async Task<WaitlistEntry> EntryAsync(Guid id)
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.WaitlistEntries.AsNoTracking().SingleAsync(w => w.Id == id);
    }

    private async Task<Reservation> ReservationAsync(Guid id)
    {
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.Reservations.AsNoTracking().SingleAsync(r => r.Id == id);
    }

    private static async Task<Guid> ReservationIdAsync(HttpResponseMessage r) =>
        (await TestApiClient.JsonAsync(r)).GetProperty("id").GetGuid();

    [Fact]
    public async Task Tracer_JoinCancelOfferAccept()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var date = TestDate();

        var reserved = await api.ReserveAsync(a, spot, date);
        Assert.Equal(HttpStatusCode.Created, reserved.StatusCode);
        var resId = await ReservationIdAsync(reserved);

        var join = await JoinAsync(b, zone, date);
        Assert.Equal(HttpStatusCode.Created, join.StatusCode);
        var joinJson = await TestApiClient.JsonAsync(join);
        Assert.Equal("Waiting", joinJson.GetProperty("status").GetString());
        var entryId = joinJson.GetProperty("id").GetGuid();

        var cancel = await a.DeleteAsync($"/api/reservations/{resId}");
        Assert.Equal(HttpStatusCode.NoContent, cancel.StatusCode);

        var mine = await TestApiClient.JsonAsync(await b.GetAsync("/api/waitlist/mine"));
        var item = mine.EnumerateArray().Single(x => x.GetProperty("id").GetGuid() == entryId);
        Assert.Equal("Offered", item.GetProperty("status").GetString());
        Assert.NotEqual(System.Text.Json.JsonValueKind.Null, item.GetProperty("offerExpiresAt").ValueKind);
        var offerId = item.GetProperty("offeredReservationId").GetGuid();
        var offer = await ReservationAsync(offerId);
        Assert.Equal(ReservationStatus.Pending, offer.Status);
        Assert.Equal(ReservationSource.Waitlist, offer.Source);
        Assert.Equal(spot, offer.SpotId);

        var accept = await b.PostAsync($"/api/reservations/{offerId}/accept", null);
        Assert.Equal(HttpStatusCode.OK, accept.StatusCode);
        Assert.Equal("Confirmed", (await TestApiClient.JsonAsync(accept)).GetProperty("status").GetString());
        Assert.Equal(WaitlistStatus.Fulfilled, (await EntryAsync(entryId)).Status);

        // double accept is not pending any more
        var again = await b.PostAsync($"/api/reservations/{offerId}/accept", null);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
        Assert.Equal("offer_not_pending", await TestApiClient.CodeAsync(again));
    }

    [Fact]
    public async Task Join_Rejections_SpotsAvailable_UserReserved_AlreadyWaiting()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var date = TestDate();

        var free = await JoinAsync(b, zone, date);
        Assert.Equal(HttpStatusCode.Conflict, free.StatusCode);
        Assert.Equal("spots_available", await TestApiClient.CodeAsync(free));

        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(a, spot, date)).StatusCode);

        var holder = await JoinAsync(a, zone, date);
        Assert.Equal(HttpStatusCode.Conflict, holder.StatusCode);
        Assert.Equal("user_already_reserved", await TestApiClient.CodeAsync(holder));

        Assert.Equal(HttpStatusCode.Created, (await JoinAsync(b, zone, date)).StatusCode);
        var dup = await JoinAsync(b, zone, date);
        Assert.Equal(HttpStatusCode.Conflict, dup.StatusCode);
        Assert.Equal("already_waiting", await TestApiClient.CodeAsync(dup));
    }

    [Fact]
    public async Task PendingOffer_HoldsTheSpot()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var (c, _) = await api.EmployeeAsync();
        var date = TestDate();

        var resId = await ReservationIdAsync(await api.ReserveAsync(a, spot, date));
        Assert.Equal(HttpStatusCode.Created, (await JoinAsync(b, zone, date)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await a.DeleteAsync($"/api/reservations/{resId}")).StatusCode);

        var taken = await api.ReserveAsync(c, spot, date);
        Assert.Equal(HttpStatusCode.Conflict, taken.StatusCode);
        Assert.Equal("spot_taken", await TestApiClient.CodeAsync(taken));
    }

    [Fact]
    public async Task OfferExpiry_DefaultTtl_IsMinOfTtlAndEndOfDay()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var date = api.Today();
        var clock = factory.Services.GetRequiredService<OfficeClock>();

        var resId = await ReservationIdAsync(await api.ReserveAsync(a, spot, date));
        var entryId = (await TestApiClient.JsonAsync(await JoinAsync(b, zone, date))).GetProperty("id").GetGuid();
        var before = clock.NowUtc;
        Assert.Equal(HttpStatusCode.NoContent, (await a.DeleteAsync($"/api/reservations/{resId}")).StatusCode);
        var after = clock.NowUtc;

        var offer = await ReservationAsync((await EntryAsync(entryId)).OfferedReservationId!.Value);
        var lower = WaitlistOfferService.ComputeExpiry(before, TimeSpan.FromHours(2), clock.EndOfDayUtc(date));
        var upper = WaitlistOfferService.ComputeExpiry(after, TimeSpan.FromHours(2), clock.EndOfDayUtc(date));
        Assert.InRange(offer.OfferExpiresAt!.Value, lower.AddSeconds(-1), upper.AddSeconds(1));
    }

    [Fact]
    public void ComputeExpiry_CustomTtl_And_EndOfDayCap()
    {
        var now = new DateTime(2030, 1, 10, 10, 0, 0, DateTimeKind.Utc);
        var endOfDay = new DateTime(2030, 1, 10, 22, 0, 0, DateTimeKind.Utc);
        Assert.Equal(now.AddMinutes(10), WaitlistOfferService.ComputeExpiry(now, TimeSpan.FromMinutes(10), endOfDay));
        Assert.Equal(now.AddHours(2), WaitlistOfferService.ComputeExpiry(now, TimeSpan.FromHours(2), endOfDay));
        var late = new DateTime(2030, 1, 10, 21, 30, 0, DateTimeKind.Utc);
        Assert.Equal(endOfDay, WaitlistOfferService.ComputeExpiry(late, TimeSpan.FromHours(2), endOfDay));
    }
}
