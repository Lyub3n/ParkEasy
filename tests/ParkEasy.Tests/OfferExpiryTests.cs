using System.Net;
using System.Net.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

/// <summary>WAIT-05 / QA-02: lazy offer expiry runs before every competing action (worker disabled in tests).</summary>
[Collection(ApiCollection.Name)]
public class OfferExpiryTests(ApiFactory factory)
{
    private readonly TestApiClient api = new(factory);

    private DateOnly TestDate() => api.Today().AddDays(1);

    private Task<HttpResponseMessage> JoinAsync(HttpClient c, Guid zone, DateOnly date) =>
        c.PostAsJsonAsync("/api/waitlist", new { zoneId = zone, date = date.ToString("yyyy-MM-dd") });

    private async Task<Guid> JoinOkAsync(HttpClient c, Guid zone, DateOnly date)
    {
        factory.Time.Advance(TimeSpan.FromSeconds(1)); // strict FIFO order on CreatedAt
        var r = await JoinAsync(c, zone, date);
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

    private async Task ExpireNowAsync(Guid reservationId)
    {
        var past = factory.Services.GetRequiredService<OfficeClock>().NowUtc.AddMinutes(-1);
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Reservations.Where(r => r.Id == reservationId)
            .ExecuteUpdateAsync(s => s.SetProperty(r => r.OfferExpiresAt, past));
    }

    /// <summary>One spot held by A on tomorrow; B then C wait; A cancels so B holds a Pending offer.</summary>
    private async Task<(Guid Zone, Guid Spot, HttpClient B, HttpClient C, Guid EntryB, Guid EntryC, Guid OfferB, DateOnly Date)>
        ArrangeOfferToBAsync()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, _) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var (c, _) = await api.EmployeeAsync();
        var date = TestDate();
        var resA = (await TestApiClient.JsonAsync(await api.ReserveAsync(a, spot, date))).GetProperty("id").GetGuid();
        var eb = await JoinOkAsync(b, zone, date);
        var ec = await JoinOkAsync(c, zone, date);
        Assert.Equal(HttpStatusCode.NoContent, (await a.DeleteAsync($"/api/reservations/{resA}")).StatusCode);
        var offerB = (await EntryAsync(eb)).OfferedReservationId!.Value;
        await ExpireNowAsync(offerB);
        return (zone, spot, b, c, eb, ec, offerB, date);
    }

    [Fact]
    public async Task Availability_ExpiresOverdueOffer_AndOffersToNext()
    {
        var s = await ArrangeOfferToBAsync();
        var (viewer, _) = await api.EmployeeAsync();

        var r = await viewer.GetAsync($"/api/availability?date={s.Date:yyyy-MM-dd}&zoneId={s.Zone}");
        Assert.Equal(HttpStatusCode.OK, r.StatusCode);

        Assert.Equal(ReservationStatus.Expired, (await ReservationAsync(s.OfferB)).Status);
        Assert.Equal(WaitlistStatus.Expired, (await EntryAsync(s.EntryB)).Status);
        var entryC = await EntryAsync(s.EntryC);
        Assert.Equal(WaitlistStatus.Offered, entryC.Status);
        var offerC = await ReservationAsync(entryC.OfferedReservationId!.Value);
        Assert.Equal(ReservationStatus.Pending, offerC.Status);
        Assert.Equal(s.Spot, offerC.SpotId);
        Assert.NotEqual(s.OfferB, offerC.Id);
    }

    [Fact]
    public async Task DirectReservation_AfterExpiry_DoesNotOvertakeQueue()
    {
        var s = await ArrangeOfferToBAsync();
        var (newcomer, _) = await api.EmployeeAsync();

        var r = await api.ReserveAsync(newcomer, s.Spot, s.Date);

        Assert.Equal(HttpStatusCode.Conflict, r.StatusCode);
        Assert.Equal("spot_taken", await TestApiClient.CodeAsync(r));
        Assert.Equal(WaitlistStatus.Offered, (await EntryAsync(s.EntryC)).Status);
        Assert.Equal(WaitlistStatus.Expired, (await EntryAsync(s.EntryB)).Status);
    }

    [Fact]
    public async Task Accept_AfterExpiry_Returns410_AndSecondAcceptReturns409()
    {
        var s = await ArrangeOfferToBAsync();
        var late = await s.B.PostAsync($"/api/reservations/{s.OfferB}/accept", null);
        Assert.Equal(HttpStatusCode.Gone, late.StatusCode);
        Assert.Equal("offer_expired", await TestApiClient.CodeAsync(late));

        var offerC = (await EntryAsync(s.EntryC)).OfferedReservationId!.Value;
        Assert.Equal(HttpStatusCode.OK, (await s.C.PostAsync($"/api/reservations/{offerC}/accept", null)).StatusCode);
        var twice = await s.C.PostAsync($"/api/reservations/{offerC}/accept", null);
        Assert.Equal(HttpStatusCode.Conflict, twice.StatusCode);
        Assert.Equal("offer_not_pending", await TestApiClient.CodeAsync(twice));
    }

    [Fact]
    public async Task WaitlistMine_And_ReservationsMine_TriggerExpiry()
    {
        var s = await ArrangeOfferToBAsync();
        var mine = await s.B.GetAsync("/api/waitlist/mine");
        Assert.Equal(HttpStatusCode.OK, mine.StatusCode);
        Assert.Equal(WaitlistStatus.Expired, (await EntryAsync(s.EntryB)).Status);
        Assert.Equal(WaitlistStatus.Offered, (await EntryAsync(s.EntryC)).Status);

        var s2 = await ArrangeOfferToBAsync();
        var res = await s2.B.GetAsync("/api/reservations/mine");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Equal(ReservationStatus.Expired, (await ReservationAsync(s2.OfferB)).Status);
        Assert.Equal(WaitlistStatus.Offered, (await EntryAsync(s2.EntryC)).Status);
    }

    [Fact]
    public async Task Join_And_Decline_TriggerExpiry()
    {
        var s = await ArrangeOfferToBAsync();
        var (late, _) = await api.EmployeeAsync();
        var join = await JoinAsync(late, s.Zone, s.Date);
        Assert.Equal(HttpStatusCode.Created, join.StatusCode);
        Assert.Equal(WaitlistStatus.Expired, (await EntryAsync(s.EntryB)).Status);

        var s2 = await ArrangeOfferToBAsync();
        var decline = await s2.B.PostAsync($"/api/reservations/{s2.OfferB}/decline", null);
        // processed first: the offer is already Expired, so it is no longer declinable
        Assert.Equal(HttpStatusCode.Conflict, decline.StatusCode);
        Assert.Equal(WaitlistStatus.Offered, (await EntryAsync(s2.EntryC)).Status);
    }
}
