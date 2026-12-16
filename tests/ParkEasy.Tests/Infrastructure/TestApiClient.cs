using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;

namespace ParkEasy.Tests.Infrastructure;

/// <summary>Reusable helper for API-level tests: users, admin, zones, spots, reservations.</summary>
public class TestApiClient(ApiFactory factory)
{
    public static string Unique(string prefix) => $"{prefix}-{Guid.NewGuid():N}"[..20];

    public static async Task<JsonElement> JsonAsync(HttpResponseMessage r)
    {
        using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync());
        return doc.RootElement.Clone();
    }

    public static async Task<string?> CodeAsync(HttpResponseMessage r)
    {
        var json = await JsonAsync(r);
        return json.TryGetProperty("code", out var c) ? c.GetString() : null;
    }

    public async Task<HttpClient> LoginAsync(string email, string password)
    {
        var client = factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var token = (await JsonAsync(login)).GetProperty("accessToken").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    public Task<HttpClient> AdminAsync() => LoginAsync(ApiFactory.SeedAdminEmail, ApiFactory.SeedAdminPassword);

    public async Task<(HttpClient Client, Guid UserId)> EmployeeAsync()
    {
        var email = $"emp-{Guid.NewGuid():N}@example.com";
        using var anon = factory.CreateClient();
        var reg = await anon.PostAsJsonAsync("/api/auth/register",
            new { email, password = "password1", fullName = "Emp" });
        Assert.True(reg.IsSuccessStatusCode);
        var client = await LoginAsync(email, "password1");
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var id = (await db.Users.SingleAsync(u => u.Email == email)).Id;
        return (client, id);
    }

    public async Task<Guid> CreateZoneAsync(HttpClient admin, string? name = null)
    {
        var r = await admin.PostAsJsonAsync("/api/zones", new { name = name ?? Unique("Z"), description = "d" });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await JsonAsync(r)).GetProperty("id").GetGuid();
    }

    public async Task<Guid> CreateSpotAsync(HttpClient admin, Guid zoneId, bool ev = false, bool accessible = false, string? label = null)
    {
        var r = await admin.PostAsJsonAsync($"/api/zones/{zoneId}/spots",
            new { label = label ?? Unique("S"), hasEvCharger = ev, isAccessible = accessible });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await JsonAsync(r)).GetProperty("id").GetGuid();
    }

    public Task<HttpResponseMessage> ReserveAsync(HttpClient client, Guid spotId, DateOnly date) =>
        client.PostAsJsonAsync("/api/reservations", new { spotId, date = date.ToString("yyyy-MM-dd") });

    public DateOnly Today()
    {
        var clock = factory.Services.GetRequiredService<OfficeClock>();
        return clock.Today;
    }
}
