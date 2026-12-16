using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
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
