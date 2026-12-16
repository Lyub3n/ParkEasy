using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Data;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class AuthRegisterLoginTests(ApiFactory factory)
{
    private const string Password = "password1";

    private static string NewEmail() => $"user-{Guid.NewGuid():N}@example.com";

    private static object RegisterBody(string email, string password = Password, string? fullName = "Test User") =>
        new { email, password, fullName };

    private static string RefreshCookieHeader(HttpResponseMessage response) =>
        Assert.Single(response.Headers.GetValues("Set-Cookie"), h => h.StartsWith("parkeasy_refresh=")); 

    private static string CookieValue(string setCookie) =>
        setCookie.Split(';')[0]["parkeasy_refresh=".Length..];

    [Fact]
    public async Task Register_ReturnsAccessTokenAndEmployeeRole_WithNormalizedEmail()
    {
        using var client = factory.CreateClient();
        var email = NewEmail();

        var response = await client.PostAsJsonAsync("/api/auth/register", RegisterBody($"  {email.ToUpperInvariant()}  "));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.False(string.IsNullOrWhiteSpace(json.RootElement.GetProperty("accessToken").GetString()));
        var user = json.RootElement.GetProperty("user");
        Assert.Equal(email, user.GetProperty("email").GetString());
        Assert.Equal("Employee", user.GetProperty("role").GetString());
    }

    [Fact]
    public async Task Register_SetsStrictRefreshCookie()
    {
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/api/auth/register", RegisterBody(NewEmail()));

        var cookie = RefreshCookieHeader(response).ToLowerInvariant();
        Assert.Contains("secure", cookie);
        Assert.Contains("httponly", cookie);
        Assert.Contains("samesite=strict", cookie);
        Assert.Contains("path=/api/auth", cookie);
    }

    [Fact]
    public async Task Login_WithCorrectCredentials_ReturnsTokenAndCookie()
    {
        using var client = factory.CreateClient();
        var email = NewEmail();
        await client.PostAsJsonAsync("/api/auth/register", RegisterBody(email));

        var response = await client.PostAsJsonAsync("/api/auth/login", new { email = $" {email.ToUpperInvariant()} ", password = Password });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("accessToken", await response.Content.ReadAsStringAsync());
        Assert.StartsWith("parkeasy_refresh=", RefreshCookieHeader(response));
    }

    [Fact]
    public async Task Register_DuplicateEmail_Returns409EmailTaken()
    {
        using var client = factory.CreateClient();
        var email = NewEmail();
        await client.PostAsJsonAsync("/api/auth/register", RegisterBody(email));

        var response = await client.PostAsJsonAsync("/api/auth/register", RegisterBody($"  {email.ToUpperInvariant()} "));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Contains("\"code\":\"email_taken\"", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Register_ConcurrentSameEmail_OneSucceedsOneConflict()
    {
        using var client = factory.CreateClient();
        var email = NewEmail();

        var responses = await Task.WhenAll(
            client.PostAsJsonAsync("/api/auth/register", RegisterBody(email)),
            client.PostAsJsonAsync("/api/auth/register", RegisterBody(email)));

        Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Created);
        var conflict = Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Conflict);
        Assert.Contains("email_taken", await conflict.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Login_WrongPasswordAndUnknownEmail_ReturnIdentical401()
    {
        using var client = factory.CreateClient();
        var email = NewEmail();
        await client.PostAsJsonAsync("/api/auth/register", RegisterBody(email));

        var wrong = await client.PostAsJsonAsync("/api/auth/login", new { email, password = "wrong-password" });
        var unknown = await client.PostAsJsonAsync("/api/auth/login", new { email = NewEmail(), password = "wrong-password" });

        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, unknown.StatusCode);
        var wrongBody = await wrong.Content.ReadAsStringAsync();
        Assert.Contains("\"code\":\"invalid_credentials\"", wrongBody);
        Assert.Equal(wrongBody, await unknown.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData("a@example.com", "1234567", "Name")]
    [InlineData("not-an-email", "password1", "Name")]
    [InlineData("b@example.com", "password1", null)]
    public async Task Register_InvalidInput_Returns400WithCode(string email, string password, string? fullName)
    {
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/api/auth/register", RegisterBody(email, password, fullName));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains("\"code\":\"validation_error\"", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Register_PasswordWithoutDigits_IsAccepted()
    {
        using var client = factory.CreateClient();

        var response = await client.PostAsJsonAsync("/api/auth/register", RegisterBody(NewEmail(), "onlyletters"));

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    [Fact]
    public async Task Login_ExceedingRateLimit_Returns429RateLimited()
    {
        using var limited = factory.WithWebHostBuilder(b => b.UseSetting("RateLimiting:Auth:PermitLimit", "3"));
        using var client = limited.CreateClient();
        var body = new { email = NewEmail(), password = "whatever1" };

        for (var i = 0; i < 3; i++)
        {
            var ok = await client.PostAsJsonAsync("/api/auth/login", body);
            Assert.Equal(HttpStatusCode.Unauthorized, ok.StatusCode);
        }
        var response = await client.PostAsJsonAsync("/api/auth/login", body);

        Assert.Equal(HttpStatusCode.TooManyRequests, response.StatusCode);
        Assert.Contains("\"code\":\"rate_limited\"", await response.Content.ReadAsStringAsync());
    }

    [Theory]
    [InlineData("")]
    [InlineData("0123456789012345678901234567890")] // 31 bytes
    public void Startup_WithWeakJwtKey_Throws(string key)
    {
        using var weak = factory.WithWebHostBuilder(b =>
        {
            b.UseSetting("Jwt:Key", key);
            b.ConfigureAppConfiguration((_, config) =>
                config.AddInMemoryCollection(new Dictionary<string, string?> { ["Jwt:Key"] = key }));
        });

        var ex = Assert.ThrowsAny<Exception>(() => weak.CreateClient());
        Assert.Contains("Jwt:Key", ex.ToString());
    }

    [Fact]
    public async Task Register_StoresOnlyHashOfRefreshToken()
    {
        using var client = factory.CreateClient();
        var email = NewEmail();

        var response = await client.PostAsJsonAsync("/api/auth/register", RegisterBody(email));
        var raw = CookieValue(RefreshCookieHeader(response));

        await using var scope = factory.CreateDbScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var hashes = await db.RefreshTokens.Where(t => t.User!.Email == email).Select(t => t.TokenHash).ToListAsync();
        var hash = Assert.Single(hashes);
        Assert.NotEqual(raw, hash);
    }
}
