using System.Net;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class ReservationConcurrencyTests(ApiFactory factory)
{
    private readonly TestApiClient api = new(factory);

    private static async Task<T[]> RunTogetherAsync<T>(IEnumerable<Func<Task<T>>> work)
    {
        var gate = new TaskCompletionSource();
        var tasks = work.Select(async w =>
        {
            await gate.Task;
            return await w();
        }).ToArray();
        await Task.Delay(50);
        gate.SetResult();
        return await Task.WhenAll(tasks);
    }

    [Fact]
    public async Task TwentyParallelReservations_SameSpotAndDate_ExactlyOneWins()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var today = api.Today();
        var clients = new List<HttpClient>();
        for (var i = 0; i < 20; i++)
        {
            clients.Add((await api.EmployeeAsync()).Client);
        }

        var responses = await RunTogetherAsync(clients.Select(c => (Func<Task<HttpResponseMessage>>)(() => api.ReserveAsync(c, spot, today))));

        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.Created));
        var losers = responses.Where(r => r.StatusCode != HttpStatusCode.Created).ToList();
        Assert.Equal(19, losers.Count);
        foreach (var l in losers)
        {
            Assert.Equal(HttpStatusCode.Conflict, l.StatusCode);
            Assert.Equal("spot_taken", await TestApiClient.CodeAsync(l));
        }
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var rows = await db.Reservations.Where(r => r.SpotId == spot && r.Date == today).ToListAsync();
        Assert.Single(rows);
        Assert.Equal(ReservationStatus.Confirmed, rows[0].Status);
    }

    [Fact]
    public async Task OneUserTwoSpotsInParallel_ExactlyOneWins()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var (emp, userId) = await api.EmployeeAsync();
        var today = api.Today();

        for (var round = 0; round < 10; round++)
        {
            var date = today.AddDays(round + 1);
            var s1 = await api.CreateSpotAsync(admin, zone);
            var s2 = await api.CreateSpotAsync(admin, zone);

            var responses = await RunTogetherAsync(new[] { s1, s2 }
                .Select(s => (Func<Task<HttpResponseMessage>>)(() => api.ReserveAsync(emp, s, date))));

            Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.Created));
            var loser = responses.Single(r => r.StatusCode != HttpStatusCode.Created);
            Assert.Equal(HttpStatusCode.Conflict, loser.StatusCode);
            Assert.Equal("user_already_reserved", await TestApiClient.CodeAsync(loser));
            await using var scope = factory.CreateDbScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            Assert.Equal(1, await db.Reservations.CountAsync(r => r.UserId == userId && r.Date == date
                && (r.Status == ReservationStatus.Pending || r.Status == ReservationStatus.Confirmed)));
        }
    }

    [Fact]
    public async Task ZoneDeactivationRacingReservation_NeverLeavesReservationOnInactiveZone()
    {
        var admin = await api.AdminAsync();
        var today = api.Today();
        for (var round = 0; round < 10; round++)
        {
            var zone = await api.CreateZoneAsync(admin);
            var spot = await api.CreateSpotAsync(admin, zone);
            var (emp, _) = await api.EmployeeAsync();

            var results = await RunTogetherAsync(new Func<Task<HttpResponseMessage>>[]
            {
                () => admin.PostAsync($"/api/zones/{zone}/deactivate", null),
                () => api.ReserveAsync(emp, spot, today),
            });
            var deactivate = results[0];
            var reserve = results[1];

            if (deactivate.StatusCode == HttpStatusCode.OK)
            {
                Assert.Equal(HttpStatusCode.BadRequest, reserve.StatusCode);
                Assert.Equal("spot_inactive", await TestApiClient.CodeAsync(reserve));
            }
            else
            {
                Assert.Equal(HttpStatusCode.Conflict, deactivate.StatusCode);
                Assert.Equal("has_future_reservations", await TestApiClient.CodeAsync(deactivate));
                Assert.Equal(HttpStatusCode.Created, reserve.StatusCode);
            }

            await using var scope = factory.CreateDbScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var zoneRow = await db.Zones.AsNoTracking().SingleAsync(z => z.Id == zone);
            var active = await db.Reservations.CountAsync(r => r.Spot!.ZoneId == zone
                && r.Status == ReservationStatus.Confirmed);
            Assert.True(zoneRow.IsActive || active == 0, "Confirmed reservation on inactive zone");
        }
    }

    [Fact]
    public async Task UniqueIndexes_AllowCancelledPlusNewConfirmed_ForSameSpotAndDate()
    {
        var admin = await api.AdminAsync();
        var zone = await api.CreateZoneAsync(admin);
        var spot = await api.CreateSpotAsync(admin, zone);
        var (a, aId) = await api.EmployeeAsync();
        var (b, _) = await api.EmployeeAsync();
        var today = api.Today();

        await using (var scope = factory.CreateDbScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Reservations.Add(new Reservation
            {
                Id = Guid.NewGuid(), SpotId = spot, UserId = aId, Date = today, Status = ReservationStatus.Cancelled,
                Source = ReservationSource.Direct, CreatedAt = DateTime.UtcNow, UpdatedAt = DateTime.UtcNow,
            });
            await db.SaveChangesAsync();
        }

        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(b, spot, today)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await api.ReserveAsync(a, spot, today.AddDays(1))).StatusCode);
    }
}
