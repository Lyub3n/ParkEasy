using System.Net;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Data;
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
}
