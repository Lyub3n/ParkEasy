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

/// <summary>QA-01 / WAIT-06: genuinely parallel HTTP calls against real PostgreSQL (worker disabled).</summary>
[Collection(ApiCollection.Name)]
public class WaitlistConcurrencyTests(ApiFactory factory)
{
    private readonly TestApiClient api = new(factory);

    private DateOnly TestDate() => api.Today().AddDays(1);

    private async Task<Guid> JoinOkAsync(HttpClient c, Guid zone, DateOnly date)
    {
        factory.Time.Advance(TimeSpan.FromSeconds(1)); // strict FIFO order on CreatedAt
        var r = await c.PostAsJsonAsync("/api/waitlist", new { zoneId = zone, date = date.ToString("yyyy-MM-dd") });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await TestApiClient.JsonAsync(r)).GetProperty("id").GetGuid();
    }

    private static async Task<Guid> IdAsync(HttpResponseMessage r) =>
        (await TestApiClient.JsonAsync(r)).GetProperty("id").GetGuid();

    private async Task<T> WithDbAsync<T>(Func<AppDbContext, Task<T>> f)
    {
        await using var scope = factory.CreateDbScope();
        return await f(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private static async Task<T[]> RunTogetherAsync<T>(params Func<Task<T>>[] actions)
    {
        var gate = new TaskCompletionSource();
        var tasks = actions.Select(a => Task.Run(async () => { await gate.Task; return await a(); })).ToArray();
        gate.SetResult();
        return await Task.WhenAll(tasks);
    }

    [Fact]
    public async Task TwoZones_SimultaneousCancel_UserGetsExactlyOnePending()
    {
        var admin = await api.AdminAsync();
        var date = TestDate();
        for (var round = 0; round < 10; round++)
        {
            var zoneA = await api.CreateZoneAsync(admin);
            var zoneB = await api.CreateZoneAsync(admin);
            var spotA = await api.CreateSpotAsync(admin, zoneA);
            var spotB = await api.CreateSpotAsync(admin, zoneB);
            var (holderA, _) = await api.EmployeeAsync();
            var (holderB, _) = await api.EmployeeAsync();
            var (u, uid) = await api.EmployeeAsync();
            var (w, wid) = await api.EmployeeAsync();
            var resA = await IdAsync(await api.ReserveAsync(holderA, spotA, date));
            var resB = await IdAsync(await api.ReserveAsync(holderB, spotB, date));
            await JoinOkAsync(u, zoneA, date);
            await JoinOkAsync(u, zoneB, date);
            await JoinOkAsync(w, zoneA, date);
            await JoinOkAsync(w, zoneB, date);

            var results = await RunTogetherAsync(
                () => holderA.DeleteAsync($"/api/reservations/{resA}"),
                () => holderB.DeleteAsync($"/api/reservations/{resB}"));

            Assert.All(results, r => Assert.Equal(HttpStatusCode.NoContent, r.StatusCode));
            await WithDbAsync(async db =>
            {
                var cancelled = await db.Reservations.CountAsync(r => (r.Id == resA || r.Id == resB)
                    && r.Status == ReservationStatus.Cancelled);
                Assert.Equal(2, cancelled);
                var pending = await db.Reservations.Where(r => (r.SpotId == spotA || r.SpotId == spotB)
                    && r.Date == date && r.Status == ReservationStatus.Pending).ToListAsync();
                Assert.Equal(1, pending.Count(p => p.UserId == uid));
                Assert.Equal(1, pending.Count(p => p.UserId == wid));
                Assert.Equal(2, pending.Count);
                Assert.Equal(2, pending.Select(p => p.SpotId).Distinct().Count());
                return true;
            });
        }
    }

    [Fact]
    public async Task TwoParallelCancels_OneZone_ProduceTwoDistinctOffers()
    {
        var admin = await api.AdminAsync();
        var date = TestDate();
        for (var round = 0; round < 10; round++)
        {
            var zone = await api.CreateZoneAsync(admin);
            var spot1 = await api.CreateSpotAsync(admin, zone);
            var spot2 = await api.CreateSpotAsync(admin, zone);
            var (h1, _) = await api.EmployeeAsync();
            var (h2, _) = await api.EmployeeAsync();
            var (b, bid) = await api.EmployeeAsync();
            var (c, cid) = await api.EmployeeAsync();
            var res1 = await IdAsync(await api.ReserveAsync(h1, spot1, date));
            var res2 = await IdAsync(await api.ReserveAsync(h2, spot2, date));
            await JoinOkAsync(b, zone, date);
            await JoinOkAsync(c, zone, date);

            var results = await RunTogetherAsync(
                () => h1.DeleteAsync($"/api/reservations/{res1}"),
                () => h2.DeleteAsync($"/api/reservations/{res2}"));

            Assert.All(results, r => Assert.Equal(HttpStatusCode.NoContent, r.StatusCode));
            await WithDbAsync(async db =>
            {
                var pending = await db.Reservations.Where(r => (r.SpotId == spot1 || r.SpotId == spot2)
                    && r.Date == date && r.Status == ReservationStatus.Pending).ToListAsync();
                Assert.Equal(2, pending.Count);
                Assert.Equal(2, pending.Select(p => p.SpotId).Distinct().Count());
                Assert.Equal(new[] { bid, cid }.Order(), pending.Select(p => p.UserId).Order());
                var offered = await db.WaitlistEntries.CountAsync(w => w.ZoneId == zone && w.Status == WaitlistStatus.Offered);
                Assert.Equal(2, offered);
                return true;
            });
        }
    }

    [Fact]
    public async Task AcceptRacingExpiry_And_AcceptRacingDecline_EndInOneTerminalState()
    {
        var admin = await api.AdminAsync();
        var date = TestDate();
        for (var round = 0; round < 5; round++)
        {
            // accept vs expiry on an overdue offer
            var (zone, spot, holder, holderRes) = await FullZoneAsync(admin, date);
            var (b, _) = await api.EmployeeAsync();
            var eb = await JoinOkAsync(b, zone, date);
            Assert.Equal(HttpStatusCode.NoContent, (await holder.DeleteAsync($"/api/reservations/{holderRes}")).StatusCode);
            var offer = (await WithDbAsync(db => db.WaitlistEntries.AsNoTracking().SingleAsync(w => w.Id == eb))).OfferedReservationId!.Value;
            var past = factory.Services.GetRequiredService<OfficeClock>().NowUtc.AddMinutes(-1);
            await WithDbAsync(db => db.Reservations.Where(r => r.Id == offer)
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.OfferExpiresAt, past)));

            var results = await RunTogetherAsync(
                () => b.PostAsync($"/api/reservations/{offer}/accept", null),
                async () =>
                {
                    await using var scope = factory.CreateDbScope();
                    await scope.ServiceProvider.GetRequiredService<OfferExpiryService>().ProcessExpiredAsync(CancellationToken.None);
                    return new HttpResponseMessage(HttpStatusCode.NoContent);
                });

            Assert.True(results[0].StatusCode is HttpStatusCode.Gone or HttpStatusCode.Conflict,
                $"round {round}: accept returned {(int)results[0].StatusCode}");
            var final = await WithDbAsync(db => db.Reservations.AsNoTracking().SingleAsync(r => r.Id == offer));
            Assert.Equal(ReservationStatus.Expired, final.Status);

            // accept vs decline on a live offer: exactly one wins
            var z2 = await FullZoneAsync(admin, date);
            var (c, _) = await api.EmployeeAsync();
            var ec = await JoinOkAsync(c, z2.Zone, date);
            Assert.Equal(HttpStatusCode.NoContent, (await z2.Holder.DeleteAsync($"/api/reservations/{z2.HolderRes}")).StatusCode);
            var live = (await WithDbAsync(db => db.WaitlistEntries.AsNoTracking().SingleAsync(w => w.Id == ec))).OfferedReservationId!.Value;

            var pair = await RunTogetherAsync(
                () => c.PostAsync($"/api/reservations/{live}/accept", null),
                () => c.PostAsync($"/api/reservations/{live}/decline", null));

            var acceptWon = pair[0].StatusCode == HttpStatusCode.OK;
            var declineWon = pair[1].StatusCode == HttpStatusCode.NoContent;
            Assert.True(acceptWon ^ declineWon, $"round {round}: accept {(int)pair[0].StatusCode}, decline {(int)pair[1].StatusCode}");
            Assert.All(pair, r => Assert.NotEqual(HttpStatusCode.InternalServerError, r.StatusCode));
            var terminal = await WithDbAsync(db => db.Reservations.AsNoTracking().SingleAsync(r => r.Id == live));
            Assert.Equal(acceptWon ? ReservationStatus.Confirmed : ReservationStatus.Declined, terminal.Status);
            _ = spot;
        }
    }

    private async Task<(Guid Zone, Guid Spot, HttpClient Holder, Guid HolderRes)> FullZoneAsync(HttpClient admin, DateOnly date)
    {
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (holder, _) = await api.EmployeeAsync();
        var res = await IdAsync(await api.ReserveAsync(holder, spot, date));
        return (zone, spot, holder, res);
    }
}
