using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Data;
using Testcontainers.PostgreSql;

namespace ParkEasy.Tests.Infrastructure;

/// <summary>
/// WebApplicationFactory backed by a Testcontainers PostgreSQL. Shared by all test classes
/// through <see cref="ApiCollection"/>.
/// </summary>
public class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public const string SeedAdminEmail = "seed-admin@parkeasy.test";
    public const string SeedAdminPassword = "seed-admin-password1";

    private readonly PostgreSqlContainer _container = new PostgreSqlBuilder("postgres:17").Build();

    /// <summary>Extra settings applied via UseSetting; later plans add Jwt, Seed and RateLimiting keys.</summary>
    public Dictionary<string, string?> Settings { get; } = new();

    /// <summary>Controllable clock registered as the API's TimeProvider.</summary>
    public TestTimeProvider Time { get; } = new();

    public string ConnectionString => _container.GetConnectionString();

    public Task InitializeAsync() => _container.StartAsync();

    Task IAsyncLifetime.DisposeAsync() => DisposeContainerAsync();

    private async Task DisposeContainerAsync()
    {
        await base.DisposeAsync();
        await _container.DisposeAsync();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("ConnectionStrings:Default", ConnectionString);
        builder.UseSetting("Jwt:Key", "test-only-signing-key-0123456789-abcdefghijklmnop");
        builder.UseSetting("Jwt:Issuer", "ParkEasy.Tests");
        builder.UseSetting("Jwt:Audience", "ParkEasy.Tests.Client");
        builder.UseSetting("RateLimiting:Auth:PermitLimit", "100000");
        builder.UseSetting("Waitlist:Worker:Enabled", "false");
        builder.UseSetting("Seed:Admin:Email", SeedAdminEmail);
        builder.UseSetting("Seed:Admin:Password", SeedAdminPassword);
        builder.UseSetting("Seed:Demo:Enabled", "false");
        builder.UseSetting("Seed:Demo:Password", "");
        foreach (var (key, value) in Settings)
        {
            builder.UseSetting(key, value);
        }

        // In-memory config is added last and so wins over developer user-secrets (tests must not depend on them).
        builder.ConfigureAppConfiguration((_, config) => config.AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["Jwt:Key"] = "test-only-signing-key-0123456789-abcdefghijklmnop",
            ["Waitlist:Worker:Enabled"] = "false",
            ["Seed:Admin:Email"] = SeedAdminEmail,
            ["Seed:Admin:Password"] = SeedAdminPassword,
            ["Seed:Demo:Enabled"] = "false",
            ["Seed:Demo:Password"] = "",
        }));
        builder.ConfigureServices(services => services.AddSingleton<TimeProvider>(Time));
    }

    /// <summary>Creates a scope; resolve <see cref="AppDbContext"/> from its ServiceProvider.</summary>
    public AsyncServiceScope CreateDbScope() => Services.CreateAsyncScope();
}

[CollectionDefinition(Name)]
public class ApiCollection : ICollectionFixture<ApiFactory>
{
    public const string Name = "Api";
}
