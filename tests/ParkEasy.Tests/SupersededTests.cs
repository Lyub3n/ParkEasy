using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Api.Features.Waitlist;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

/// <summary>WAIT-05 worker (D-06) and WAIT-07 Superseded closing.</summary>
[Collection(ApiCollection.Name)]
public class SupersededTests(ApiFactory factory)
{
    private readonly TestApiClient api = new(factory);

    private DateOnly TestDate() => api.Today().AddDays(1);

    private async Task<Guid> JoinOkAsync(HttpClient c, Guid zone, DateOnly date)
    {
        factory.Time.Advance(TimeSpan.FromSeconds(1));
        var r = await c.PostAsJsonAsync("/api/waitlist", new { zoneId = zone, date = date.ToString("yyyy-MM-dd") });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await TestApiClient.JsonAsync(r)).GetProperty("id").GetGuid();
    }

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

    /// <summary>A full zone (one spot held by a fresh holder) on the date.</summary>
    private async Task<(Guid Zone, Guid Spot, HttpClient Holder, Guid HolderRes)> FullZoneAsync(HttpClient admin, DateOnly date)
    {
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (holder, _) = await api.EmployeeAsync();
        var res = (await TestApiClient.JsonAsync(await api.ReserveAsync(holder, spot, date))).GetProperty("id").GetGuid();
        return (zone, spot, holder, res);
    }

    [Fact]
    public async Task Worker_IsNotRegistered_WhenDisabledByConfig()
    {
        Assert.Empty(factory.Services.GetServices<IHostedService>().OfType<OfferExpiryWorker>());
        await Task.CompletedTask;
    }

    [Fact]
    public async Task Worker_WhenRunning_ExpiresOfferWithoutHttpTraffic()
    {
        var admin = await api.AdminAsync();
        var date = TestDate();
        var z = await FullZoneAsync(admin, date);
        var (b, _) = await api.EmployeeAsync();
        var (c, _) = await api.EmployeeAsync();
        var eb = await JoinOkAsync(b, z.Zone, date);
        var ec = await JoinOkAsync(c, z.Zone, date);
        Assert.Equal(HttpStatusCode.NoContent, (await z.Holder.DeleteAsync($"/api/reservations/{z.HolderRes}")).StatusCode);
        var offerB = (await EntryAsync(eb)).OfferedReservationId!.Value;
        var past = factory.Services.GetRequiredService<OfficeClock>().NowUtc.AddMinutes(-1);
        await using (var scope = factory.CreateDbScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Reservations.Where(r => r.Id == offerB)
                .ExecuteUpdateAsync(s => s.SetProperty(r => r.OfferExpiresAt, past));
        }

        var options = Options.Create(new WaitlistOptions { Worker = { Enabled = true, IntervalSeconds = 0.2 } });
        using var worker = new OfferExpiryWorker(
            factory.Services.GetRequiredService<IServiceScopeFactory>(), options, NullLogger<OfferExpiryWorker>.Instance);
        await worker.StartAsync(CancellationToken.None);
        try
        {
            var deadline = DateTime.UtcNow.AddSeconds(20);
            while (DateTime.UtcNow < deadline && (await EntryAsync(ec)).Status != WaitlistStatus.Offered)
            {
                await Task.Delay(100);
            }
        }
        finally
        {
            await worker.StopAsync(CancellationToken.None);
        }

        Assert.Equal(ReservationStatus.Expired, (await ReservationAsync(offerB)).Status);
        Assert.Equal(WaitlistStatus.Expired, (await EntryAsync(eb)).Status);
        Assert.Equal(WaitlistStatus.Offered, (await EntryAsync(ec)).Status);
    }

    [Fact]
    public async Task DirectConfirmed_SupersedesWaitingEntriesInOtherZones()
    {
        var admin = await api.AdminAsync();
        var date = TestDate();
        var a = await FullZoneAsync(admin, date);
        var b = await FullZoneAsync(admin, date);
        var freeZone = await api.CreateZoneAsync(admin);
        var freeSpot = await api.CreateSpotAsync(admin, freeZone);
        var (u, _) = await api.EmployeeAsync();
        var ea = await JoinOkAsync(u, a.Zone, date);
        var eb = await JoinOkAsync(u, b.Zone, date);

        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(u, freeSpot, date)).StatusCode);

        Assert.Equal(WaitlistStatus.Superseded, (await EntryAsync(ea)).Status);
        Assert.Equal(WaitlistStatus.Superseded, (await EntryAsync(eb)).Status);
    }

    [Fact]
    public async Task Accept_SupersedesOtherEntries_AndLeavesOtherUsersQueuedIntact()
    {
        var admin = await api.AdminAsync();
        var date = TestDate();
        var a = await FullZoneAsync(admin, date);
        var b = await FullZoneAsync(admin, date);
        var (u, _) = await api.EmployeeAsync();
        var (v, _) = await api.EmployeeAsync();
        var ua = await JoinOkAsync(u, a.Zone, date);
        var ub = await JoinOkAsync(u, b.Zone, date);
        var vb = await JoinOkAsync(v, b.Zone, date);

        Assert.Equal(HttpStatusCode.NoContent, (await a.Holder.DeleteAsync($"/api/reservations/{a.HolderRes}")).StatusCode);
        var offer = (await EntryAsync(ua)).OfferedReservationId!.Value;
        Assert.Equal(WaitlistStatus.Waiting, (await EntryAsync(ub)).Status); // Pending closes nothing

        Assert.Equal(HttpStatusCode.OK, (await u.PostAsync($"/api/reservations/{offer}/accept", null)).StatusCode);

        Assert.Equal(ReservationStatus.Confirmed, (await ReservationAsync(offer)).Status);
        Assert.Equal(WaitlistStatus.Fulfilled, (await EntryAsync(ua)).Status);
        Assert.Equal(WaitlistStatus.Superseded, (await EntryAsync(ub)).Status);
        Assert.Equal(WaitlistStatus.Waiting, (await EntryAsync(vb)).Status);

        // zone B's spot is later freed: the next in line is V (U no longer queued)
        Assert.Equal(HttpStatusCode.NoContent, (await b.Holder.DeleteAsync($"/api/reservations/{b.HolderRes}")).StatusCode);
        Assert.Equal(WaitlistStatus.Offered, (await EntryAsync(vb)).Status);
    }

    [Fact]
    public async Task PendingOffer_BlocksDirectReservation_AndClosesNothing()
    {
        // A user cannot hold Offered + Confirmed at once (UX_Reservation_User_Date_Active), so the Offered
        // branch of the closing logic is defensive; here a refused direct booking must close nothing.
        var admin = await api.AdminAsync();
        var date = TestDate();
        var a = await FullZoneAsync(admin, date);
        var b = await FullZoneAsync(admin, date);
        var (u, uid) = await api.EmployeeAsync();
        var (v, _) = await api.EmployeeAsync();
        var ua = await JoinOkAsync(u, a.Zone, date);
        var va = await JoinOkAsync(v, a.Zone, date);
        Assert.Equal(HttpStatusCode.NoContent, (await a.Holder.DeleteAsync($"/api/reservations/{a.HolderRes}")).StatusCode);
        var offerU = (await EntryAsync(ua)).OfferedReservationId!.Value;
        Assert.Equal(WaitlistStatus.Waiting, (await EntryAsync(va)).Status);

        Assert.Equal(HttpStatusCode.NoContent, (await b.Holder.DeleteAsync($"/api/reservations/{b.HolderRes}")).StatusCode);
        var denied = await api.ReserveAsync(u, b.Spot, date);
        Assert.Equal(HttpStatusCode.Conflict, denied.StatusCode);
        Assert.Equal("user_already_reserved", await TestApiClient.CodeAsync(denied));
        Assert.Equal(WaitlistStatus.Offered, (await EntryAsync(ua)).Status);
        Assert.Equal(ReservationStatus.Pending, (await ReservationAsync(offerU)).Status);
        Assert.NotEqual(Guid.Empty, uid);
    }

    [Fact]
    public async Task PendingOnly_ClosesNothing_AndDeclineKeepsOtherQueues()
    {
        var admin = await api.AdminAsync();
        var date = TestDate();
        var a = await FullZoneAsync(admin, date);
        var b = await FullZoneAsync(admin, date);
        var (u, _) = await api.EmployeeAsync();
        var ua = await JoinOkAsync(u, a.Zone, date);
        var ub = await JoinOkAsync(u, b.Zone, date);

        Assert.Equal(HttpStatusCode.NoContent, (await a.Holder.DeleteAsync($"/api/reservations/{a.HolderRes}")).StatusCode);
        var offer = (await EntryAsync(ua)).OfferedReservationId!.Value;
        Assert.Equal(WaitlistStatus.Offered, (await EntryAsync(ua)).Status);
        Assert.Equal(WaitlistStatus.Waiting, (await EntryAsync(ub)).Status);

        Assert.Equal(HttpStatusCode.NoContent, (await u.PostAsync($"/api/reservations/{offer}/decline", null)).StatusCode);
        Assert.Equal(WaitlistStatus.Cancelled, (await EntryAsync(ua)).Status);
        Assert.Equal(WaitlistStatus.Waiting, (await EntryAsync(ub)).Status);
    }
}
