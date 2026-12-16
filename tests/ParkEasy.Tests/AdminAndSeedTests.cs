using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Npgsql;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class AdminAndSeedTests(ApiFactory factory)
{
    private static async Task<string> AccessTokenAsync(HttpResponseMessage response)
    {
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("accessToken").GetString()!;
    }

    private static HttpRequestMessage Ping(string? token)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/zones")
        {
            Content = JsonContent.Create(new { name = $"Role-{Guid.NewGuid():N}" }),
        };
        if (token is not null)
        {
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        }
        return request;
    }

    [Fact]
    public async Task ZoneWrite_WithoutToken_Returns401()
    {
        using var client = factory.CreateClient();

        var response = await client.SendAsync(Ping(null));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Contains("\"code\":\"unauthorized\"", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task ZoneWrite_WithEmployeeToken_Returns403()
    {
        using var client = factory.CreateClient();
        var register = await client.PostAsJsonAsync("/api/auth/register",
            new { email = $"emp-{Guid.NewGuid():N}@example.com", password = "password1", fullName = "Emp" });
        var token = await AccessTokenAsync(register);

        var response = await client.SendAsync(Ping(token));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Contains("\"code\":\"forbidden\"", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task AdminZoneWrite_WithSeededAdminToken_Returns201()
    {
        using var client = factory.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login",
            new { email = ApiFactory.SeedAdminEmail, password = ApiFactory.SeedAdminPassword });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);

        var response = await client.SendAsync(Ping(await AccessTokenAsync(login)));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task Seeding_Twice_LeavesExactlyOneAdmin()
    {
        using var client = factory.CreateClient(); // ensures the host (and first seed) has run
        await using var scope = factory.CreateDbScope();
        var sp = scope.ServiceProvider;
        var db = sp.GetRequiredService<AppDbContext>();
        var config = sp.GetRequiredService<IConfiguration>();

        for (var i = 0; i < 2; i++)
        {
            await AdminSeeder.SeedAsync(db, sp.GetRequiredService<IPasswordHasher<User>>(), config,
                TimeProvider.System, NullLogger.Instance);
        }

        Assert.Equal(1, await db.Users.CountAsync(u => u.Role == UserRole.Admin));
    }

    [Fact]
    public async Task Startup_WithSeedKeysEmpty_SucceedsAndSeedsNoAdmin()
    {
        var cs = new NpgsqlConnectionStringBuilder(factory.ConnectionString) { Database = $"noseed_{Guid.NewGuid():N}" };
        using var unseeded = factory.WithWebHostBuilder(b =>
        {
            b.UseSetting("ConnectionStrings:Default", cs.ConnectionString);
            b.UseSetting("Seed:Admin:Email", "");
            b.UseSetting("Seed:Admin:Password", "");
            b.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Default"] = cs.ConnectionString,
                ["Seed:Admin:Email"] = "",
                ["Seed:Admin:Password"] = "",
            }));
        });

        using var client = unseeded.CreateClient();
        await using var scope = unseeded.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        Assert.Equal(0, await db.Users.CountAsync(u => u.Role == UserRole.Admin));
    }
}
