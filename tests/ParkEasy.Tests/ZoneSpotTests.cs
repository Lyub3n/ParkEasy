using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class ZoneSpotTests(ApiFactory factory)
{
    private static string Unique(string prefix) => $"{prefix}-{Guid.NewGuid():N}"[..20];

    private static async Task<JsonElement> JsonAsync(HttpResponseMessage r)
    {
        using var doc = JsonDocument.Parse(await r.Content.ReadAsStringAsync());
        return doc.RootElement.Clone();
    }

    private async Task<HttpClient> LoginAsync(string email, string password)
    {
        var client = factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login", new { email, password });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var token = (await JsonAsync(login)).GetProperty("accessToken").GetString()!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return client;
    }

    private Task<HttpClient> AdminAsync() => LoginAsync(ApiFactory.SeedAdminEmail, ApiFactory.SeedAdminPassword);

    private async Task<(HttpClient Client, Guid UserId)> EmployeeAsync()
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

    private static async Task<Guid> CreateZoneAsync(HttpClient admin, string? name = null)
    {
        var r = await admin.PostAsJsonAsync("/api/zones", new { name = name ?? Unique("Z"), description = "d" });
        Assert.Equal(HttpStatusCode.Created, r.StatusCode);
        return (await JsonAsync(r)).GetProperty("id").GetGuid();
    }

    [Fact]
    public async Task CreateZone_WithoutToken_Returns401_AndEmployee403()
    {
        using var anon = factory.CreateClient();
        var r1 = await anon.PostAsJsonAsync("/api/zones", new { name = "x" });
        Assert.Equal(HttpStatusCode.Unauthorized, r1.StatusCode);

        var (emp, _) = await EmployeeAsync();
        var r2 = await emp.PostAsJsonAsync("/api/zones", new { name = "x" });
        Assert.Equal(HttpStatusCode.Forbidden, r2.StatusCode);
    }

    [Fact]
    public async Task AdminCreatesZone_DuplicateNameReturns409()
    {
        var admin = await AdminAsync();
        var name = Unique("Dup");
        var first = await admin.PostAsJsonAsync("/api/zones", new { name });
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);

        var second = await admin.PostAsJsonAsync("/api/zones", new { name = name.ToUpperInvariant() });

        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
        Assert.Contains("\"code\":\"duplicate_name\"", await second.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task EmployeeReadsZones_AndUnknownIdIs404()
    {
        var admin = await AdminAsync();
        var id = await CreateZoneAsync(admin);
        var (emp, _) = await EmployeeAsync();

        var list = await emp.GetAsync("/api/zones");
        Assert.Equal(HttpStatusCode.OK, list.StatusCode);
        Assert.Contains(id.ToString(), await list.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.OK, (await emp.GetAsync($"/api/zones/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await emp.GetAsync($"/api/zones/{Guid.NewGuid()}")).StatusCode);
    }

    [Fact]
    public async Task AdminPing_IsGone()
    {
        var admin = await AdminAsync();
        Assert.Equal(HttpStatusCode.NotFound, (await admin.GetAsync("/api/admin/ping")).StatusCode);
        using var anon = factory.CreateClient();
        var swagger = await anon.GetStringAsync("/swagger/v1/swagger.json");
        Assert.DoesNotContain("/api/admin/ping", swagger);
    }

    [Fact]
    public void OfficeClock_Today_UsesOfficeTimeZone()
    {
        var time = new TestTimeProvider();
        time.SetUtcNow(new DateTimeOffset(2026, 6, 30, 22, 30, 0, TimeSpan.Zero));
        var clock = new OfficeClock(time, new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string, string?> { ["Office:TimeZone"] = "Europe/Sofia" }).Build());

        Assert.Equal(new DateOnly(2026, 7, 1), clock.Today);
    }
}
