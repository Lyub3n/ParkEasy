using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using ParkEasy.Api.Data;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class DemoDataSeederTests(ApiFactory factory)
{
    private const string DemoPassword = "demo-test-password1";

    /// <summary>Each test gets its own freshly migrated database on the shared container.</summary>
    private WebApplicationFactory<Program> CreateFreshHost(bool enabled, string? password)
    {
        var cs = new NpgsqlConnectionStringBuilder(factory.ConnectionString) { Database = $"demoseed_{Guid.NewGuid():N}" };
        return factory.WithWebHostBuilder(b =>
        {
            b.UseSetting("ConnectionStrings:Default", cs.ConnectionString);
            b.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:Default"] = cs.ConnectionString,
                ["Seed:Demo:Enabled"] = enabled ? "true" : "false",
                ["Seed:Demo:Password"] = password ?? "",
            }));
        });
    }

    private static async Task<int> DemoUserCountAsync(WebApplicationFactory<Program> host)
    {
        using var client = host.CreateClient(); // ensures startup (migrate + seed) has run
        await using var scope = host.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        return await db.Users.CountAsync(u => u.Email.EndsWith(".demo@example.com"));
    }

    [Fact]
    public async Task FlagOff_SeedsNoDemoUsers()
    {
        using var host = CreateFreshHost(false, DemoPassword);
        Assert.Equal(0, await DemoUserCountAsync(host));
    }

    [Fact]
    public async Task MissingPassword_SeedsNoDemoUsers()
    {
        using var host = CreateFreshHost(true, "");
        Assert.Equal(0, await DemoUserCountAsync(host));
    }

    [Fact]
    public async Task ShortPassword_SeedsNoDemoUsers()
    {
        using var host = CreateFreshHost(true, "short");
        Assert.Equal(0, await DemoUserCountAsync(host));
    }

    [Fact]
    public async Task Enabled_SeedsUser_WhoCanLogIn()
    {
        using var host = CreateFreshHost(true, DemoPassword);
        Assert.True(await DemoUserCountAsync(host) >= 1);

        using var client = host.CreateClient();
        var login = await client.PostAsJsonAsync("/api/auth/login",
            new { email = "anna.demo@example.com", password = DemoPassword });

        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
    }

    [Fact]
    public async Task DefaultFactory_SeedsNoDemoUsers_EvenIfDeveloperSecretsSet()
    {
        using var client = factory.CreateClient();
        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        Assert.False(await db.Users.AnyAsync(u => u.Email == "anna.demo@example.com"));
        var config = scope.ServiceProvider.GetRequiredService<IConfiguration>();
        Assert.Equal("false", config["Seed:Demo:Enabled"]);
        Assert.True(string.IsNullOrEmpty(config["Seed:Demo:Password"]));
    }
}
