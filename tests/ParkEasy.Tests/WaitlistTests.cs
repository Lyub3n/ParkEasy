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
    public async Task Join_NoMatchingSpots_Returns409()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var plain = await api.CreateSpotAsync(admin, zone, label: "P1");
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var date = TestDate();
        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(a, plain, date)).StatusCode);

        var ev = await JoinAsync(b, zone, date, ev: true);
        Assert.Equal(HttpStatusCode.Conflict, ev.StatusCode);
        Assert.Equal("no_matching_spots", await TestApiClient.CodeAsync(ev));
        var acc = await JoinAsync(b, zone, date, acc: true);
        Assert.Equal(HttpStatusCode.Conflict, acc.StatusCode);
        Assert.Equal("no_matching_spots", await TestApiClient.CodeAsync(acc));
    }

    [Fact]
    public async Task Join_MatchingButBookedSpot_StillJoins()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var evSpot = await api.CreateSpotAsync(admin, zone, ev: true, label: "E1");
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var date = TestDate();
        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(a, evSpot, date)).StatusCode);

        Assert.Equal(HttpStatusCode.Created, (await JoinAsync(b, zone, date, ev: true)).StatusCode);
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

    // ---- Task 2: queue fairness, ProcessWaitingAsync ----

    private async Task<Guid> JoinOkAsync(HttpClient c, Guid zone, DateOnly date, bool ev = false, bool acc = false)
    {
        // The shared test clock is frozen; advance it so CreatedAt gives a strict FIFO order.
        factory.Time.Advance(TimeSpan.FromSeconds(1));
        var r = await JoinAsync(c, zone, date, ev, acc);
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await TestApiClient.JsonAsync(r)).GetProperty("id").GetGuid();
    }

    private async Task<WaitlistStatus> StatusAsync(Guid entryId) => (await EntryAsync(entryId)).Status;

    [Fact]
    public async Task Fifo_OffersInOrder_AndDeclineChainsToNext()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var (c, _) = await api.EmployeeAsync();
        var (d, _) = await api.EmployeeAsync();
        var date = TestDate();

        var resId = await ReservationIdAsync(await api.ReserveAsync(a, spot, date));
        var eb = await JoinOkAsync(b, zone, date);
        var ec = await JoinOkAsync(c, zone, date);
        var ed = await JoinOkAsync(d, zone, date);

        await a.DeleteAsync($"/api/reservations/{resId}");
        Assert.Equal(WaitlistStatus.Offered, await StatusAsync(eb));
        Assert.Equal(WaitlistStatus.Waiting, await StatusAsync(ec));
        var offerB = (await EntryAsync(eb)).OfferedReservationId!.Value;

        // non-owner cannot decline (404)
        Assert.Equal(HttpStatusCode.NotFound, (await c.PostAsync($"/api/reservations/{offerB}/decline", null)).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await b.PostAsync($"/api/reservations/{offerB}/decline", null)).StatusCode);
        Assert.Equal(WaitlistStatus.Cancelled, await StatusAsync(eb));
        Assert.Equal(ReservationStatus.Declined, (await ReservationAsync(offerB)).Status);
        Assert.Equal(WaitlistStatus.Offered, await StatusAsync(ec));
        Assert.Equal(WaitlistStatus.Waiting, await StatusAsync(ed));

        // DELETE of a Pending reservation behaves as decline (D-05)
        var offerC = (await EntryAsync(ec)).OfferedReservationId!.Value;
        Assert.Equal(HttpStatusCode.NoContent, (await c.DeleteAsync($"/api/reservations/{offerC}")).StatusCode);
        Assert.Equal(ReservationStatus.Declined, (await ReservationAsync(offerC)).Status);
        Assert.Equal(WaitlistStatus.Offered, await StatusAsync(ed));

        // leaving an Offered entry is a decline; empty queue leaves the spot free
        Assert.Equal(HttpStatusCode.NoContent, (await d.DeleteAsync($"/api/waitlist/{ed}")).StatusCode);
        Assert.Equal(WaitlistStatus.Cancelled, await StatusAsync(ed));
        var free = await api.ReserveAsync(a, spot, date);
        Assert.Equal(HttpStatusCode.Created, free.StatusCode);
    }

    [Fact]
    public async Task Offer_SkipsUserWithReservation_AndHonorsFilters()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var otherZone = await api.CreateZoneAsync(admin);
        var plain = await api.CreateSpotAsync(admin, zone);
        var ev = await api.CreateSpotAsync(admin, zone, ev: true);
        var otherSpot = await api.CreateSpotAsync(admin, otherZone);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var (busy, _) = await api.EmployeeAsync();
        var (evUser, _) = await api.EmployeeAsync();
        var (plainUser, _) = await api.EmployeeAsync();
        var date = TestDate();

        var resA = await ReservationIdAsync(await api.ReserveAsync(a, plain, date));
        await api.ReserveAsync(b, ev, date);

        var eBusy = await JoinOkAsync(busy, zone, date);
        var eEv = await JoinOkAsync(evUser, zone, date, ev: true);
        var ePlain = await JoinOkAsync(plainUser, zone, date);
        // busy now holds a Confirmed reservation elsewhere that day
        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(busy, otherSpot, date)).StatusCode);

        await a.DeleteAsync($"/api/reservations/{resA}");
        Assert.Equal(WaitlistStatus.Superseded, await StatusAsync(eBusy)); // closed when its Confirmed was created (WAIT-07)
        Assert.Equal(WaitlistStatus.Waiting, await StatusAsync(eEv));   // skipped: needs EV, spot is plain
        Assert.Equal(WaitlistStatus.Offered, await StatusAsync(ePlain));
        Assert.Equal(plain, (await ReservationAsync((await EntryAsync(ePlain)).OfferedReservationId!.Value)).SpotId);
    }

    [Fact]
    public async Task Accept_AfterExpiry_Returns410()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var date = TestDate();
        var resId = await ReservationIdAsync(await api.ReserveAsync(a, spot, date));
        var eb = await JoinOkAsync(b, zone, date);
        await a.DeleteAsync($"/api/reservations/{resId}");
        var offerId = (await EntryAsync(eb)).OfferedReservationId!.Value;

        await using (var scope = factory.CreateDbScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Reservations.Where(r => r.Id == offerId)
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.OfferExpiresAt, DateTime.UtcNow.AddMinutes(-1)));
        }
        var accept = await b.PostAsync($"/api/reservations/{offerId}/accept", null);
        Assert.Equal(HttpStatusCode.Gone, accept.StatusCode);
        Assert.Equal("offer_expired", await TestApiClient.CodeAsync(accept));
    }

    [Fact]
    public async Task ProcessWaiting_NewAndActivatedSpot_ProduceOffers()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var dormant = await api.CreateSpotAsync(admin, zone);
        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsync($"/api/spots/{dormant}/deactivate", null)).StatusCode);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var (c, _) = await api.EmployeeAsync();
        var date = TestDate();

        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(a, spot, date)).StatusCode);
        var eb = await JoinOkAsync(b, zone, date);
        var ec = await JoinOkAsync(c, zone, date);

        // a brand new spot is offered to the first waiting user
        await api.CreateSpotAsync(admin, zone);
        Assert.Equal(WaitlistStatus.Offered, await StatusAsync(eb));
        Assert.Equal(WaitlistStatus.Waiting, await StatusAsync(ec));

        // activating a spot offers it to the next one
        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsync($"/api/spots/{dormant}/activate", null)).StatusCode);
        Assert.Equal(WaitlistStatus.Offered, await StatusAsync(ec));
    }

    [Fact]
    public async Task ProcessWaiting_OffersToUserSkippedEarlier()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var otherZone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var otherSpot = await api.CreateSpotAsync(admin, otherZone);
        var (a, _) = await api.EmployeeAsync();
        var (h, _) = await api.EmployeeAsync();
        var (w, _) = await api.EmployeeAsync();
        var date = TestDate();

        var resA = await ReservationIdAsync(await api.ReserveAsync(a, spot, date));
        var resH = await ReservationIdAsync(await api.ReserveAsync(h, otherSpot, date));
        var ew = await JoinOkAsync(w, zone, date);
        var ewOther = await JoinOkAsync(w, otherZone, date);

        // w receives a Pending offer in the other zone (Pending closes nothing, WAIT-07)
        await h.DeleteAsync($"/api/reservations/{resH}");
        var otherOffer = (await EntryAsync(ewOther)).OfferedReservationId!.Value;

        await a.DeleteAsync($"/api/reservations/{resA}"); // w is skipped (holds a Pending), spot stays free
        Assert.Equal(WaitlistStatus.Waiting, await StatusAsync(ew));

        await w.PostAsync($"/api/reservations/{otherOffer}/decline", null);
        await using (var scope = factory.CreateDbScope())
        {
            await scope.ServiceProvider.GetRequiredService<WaitlistOfferService>()
                .ProcessWaitingAsync(zone, date, CancellationToken.None);
        }
        Assert.Equal(WaitlistStatus.Offered, await StatusAsync(ew));
    }

    [Fact]
    public async Task JoinRacingCancel_NeverLeavesWaitingUserWithFreeSpot()
    {
        var admin = await api.AdminAsync();
        var date = TestDate();
        for (var round = 0; round < 10; round++)
        {
            var zone = await api.CreateZoneAsync(admin);
            var spot = await api.CreateSpotAsync(admin, zone);
            var (a, _) = await api.EmployeeAsync();
            var (b, _) = await api.EmployeeAsync();
            var resId = await ReservationIdAsync(await api.ReserveAsync(a, spot, date));

            var gate = new TaskCompletionSource();
            var join = Task.Run(async () => { await gate.Task; return await JoinAsync(b, zone, date); });
            var cancel = Task.Run(async () => { await gate.Task; return await a.DeleteAsync($"/api/reservations/{resId}"); });
            gate.SetResult();
            var joinResponse = await join;
            Assert.Equal(HttpStatusCode.NoContent, (await cancel).StatusCode);
            Assert.True(joinResponse.StatusCode is HttpStatusCode.Created or HttpStatusCode.Conflict);

            await using var scope = factory.CreateDbScope();
            await scope.ServiceProvider.GetRequiredService<WaitlistOfferService>()
                .ProcessWaitingAsync(zone, date, CancellationToken.None);
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var waiting = await db.WaitlistEntries.AnyAsync(w => w.ZoneId == zone && w.Status == WaitlistStatus.Waiting);
            var held = await db.Reservations.AnyAsync(r => r.SpotId == spot && r.Date == date
                && (r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed));
            Assert.False(waiting && !held, $"round {round}: Waiting user alongside a free spot");
            if (joinResponse.StatusCode == HttpStatusCode.Created)
            {
                Assert.True(held, $"round {round}: joined user should hold the offer");
            }
        }
    }
}
