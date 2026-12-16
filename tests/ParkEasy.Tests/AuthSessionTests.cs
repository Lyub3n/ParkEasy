using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using ParkEasy.Api.Data;
using ParkEasy.Api.Features.Auth;
using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class AuthSessionTests(ApiFactory factory)
{
    private const string Password = "password1";

    private static string NewEmail() => $"user-{Guid.NewGuid():N}@example.com";

    private static string? FindRefreshSetCookie(HttpResponseMessage response) =>
        response.Headers.TryGetValues("Set-Cookie", out var values)
            ? values.FirstOrDefault(h => h.StartsWith("parkeasy_refresh="))
            : null;

    private static string CookieValue(string setCookie) =>
        setCookie.Split(';')[0]["parkeasy_refresh=".Length..];

    private static HttpRequestMessage Post(string url, string? cookie)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, url);
        if (cookie is not null)
        {
            request.Headers.Add("Cookie", $"parkeasy_refresh={cookie}");
        }

        return request;
    }

    private async Task<(string Email, string Cookie, string AccessToken)> RegisterAsync(HttpClient client)
    {
        var email = NewEmail();
        var response = await client.PostAsJsonAsync("/api/auth/register", new { email, password = Password, fullName = "Test User" });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return (email, CookieValue(FindRefreshSetCookie(response)!), json.RootElement.GetProperty("accessToken").GetString()!);
    }

    private static async Task<string> CodeAsync(HttpResponseMessage response)
    {
        using var json = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return json.RootElement.GetProperty("code").GetString()!;
    }

    private async Task<T> WithDbAsync<T>(Func<AppDbContext, Task<T>> action)
    {
        await using var scope = factory.CreateDbScope();
        return await action(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    [Fact]
    public async Task Refresh_WithValidCookie_ReturnsNewAccessTokenAndDifferentCookie()
    {
        using var client = factory.CreateClient();
        var (_, cookie, _) = await RegisterAsync(client);

        var response = await client.SendAsync(Post("/api/auth/refresh", cookie));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("accessToken", await response.Content.ReadAsStringAsync());
        var newCookie = CookieValue(FindRefreshSetCookie(response)!);
        Assert.NotEqual(cookie, newCookie);
    }

    [Fact]
    public async Task Refresh_RevokesOldTokenAndLinksSuccessor()
    {
        using var client = factory.CreateClient();
        var (_, cookie, _) = await RegisterAsync(client);

        var response = await client.SendAsync(Post("/api/auth/refresh", cookie));
        var newCookie = CookieValue(FindRefreshSetCookie(response)!);

        var oldHash = TokenService.Hash(cookie);
        var newHash = TokenService.Hash(newCookie);
        var (old, successor) = await WithDbAsync(async db => (
            await db.RefreshTokens.AsNoTracking().SingleAsync(t => t.TokenHash == oldHash),
            await db.RefreshTokens.AsNoTracking().SingleAsync(t => t.TokenHash == newHash)));
        Assert.NotNull(old.RevokedAt);
        Assert.Equal(newHash, old.ReplacedByTokenHash);
        Assert.Null(successor.RevokedAt);
    }

    [Fact]
    public async Task Refresh_NewAccessToken_IsAcceptedByMe()
    {
        using var client = factory.CreateClient();
        var (email, cookie, _) = await RegisterAsync(client);

        var refresh = await client.SendAsync(Post("/api/auth/refresh", cookie));
        using var json = JsonDocument.Parse(await refresh.Content.ReadAsStringAsync());
        var token = json.RootElement.GetProperty("accessToken").GetString()!;

        var me = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        me.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var meResponse = await client.SendAsync(me);

        Assert.Equal(HttpStatusCode.OK, meResponse.StatusCode);
        using var user = JsonDocument.Parse(await meResponse.Content.ReadAsStringAsync());
        Assert.Equal(email, user.RootElement.GetProperty("email").GetString());
        Assert.Equal("Employee", user.RootElement.GetProperty("role").GetString());
        Assert.True(user.RootElement.TryGetProperty("id", out _));

        var anonymous = await client.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);
    }

    [Fact]
    public async Task Refresh_Parallel_ExactlyOneWinnerAndOneConflict()
    {
        using var client = factory.CreateClient();
        var (_, cookie, _) = await RegisterAsync(client);

        var responses = await Task.WhenAll(
            client.SendAsync(Post("/api/auth/refresh", cookie)),
            client.SendAsync(Post("/api/auth/refresh", cookie)));

        var winner = Assert.Single(responses, r => r.StatusCode == HttpStatusCode.OK);
        var loser = Assert.Single(responses, r => r.StatusCode == HttpStatusCode.Unauthorized);
        Assert.Equal("refresh_conflict", await CodeAsync(loser));
        Assert.False(loser.Headers.Contains("Set-Cookie"));

        var oldHash = TokenService.Hash(cookie);
        var active = await WithDbAsync(db => db.RefreshTokens.AsNoTracking()
            .CountAsync(t => t.RevokedAt == null && db.RefreshTokens.Any(o => o.TokenHash == oldHash && o.UserId == t.UserId)));
        Assert.Equal(1, active);

        var winnerCookie = CookieValue(FindRefreshSetCookie(winner)!);
        var next = await client.SendAsync(Post("/api/auth/refresh", winnerCookie));
        Assert.Equal(HttpStatusCode.OK, next.StatusCode);
    }

    [Fact]
    public async Task Reuse_AfterConflictWindow_RevokesChainAndClearsCookie()
    {
        using var client = factory.CreateClient();
        var (_, cookie, _) = await RegisterAsync(client);
        var first = await client.SendAsync(Post("/api/auth/refresh", cookie));
        var successor = CookieValue(FindRefreshSetCookie(first)!);

        factory.Time.Advance(TimeSpan.FromSeconds(11));
        var reuse = await client.SendAsync(Post("/api/auth/refresh", cookie));

        Assert.Equal(HttpStatusCode.Unauthorized, reuse.StatusCode);
        Assert.Equal("invalid_refresh_token", await CodeAsync(reuse));
        var deleting = FindRefreshSetCookie(reuse);
        Assert.NotNull(deleting);
        Assert.Contains("path=/api/auth", deleting!.ToLowerInvariant());

        var again = await client.SendAsync(Post("/api/auth/refresh", successor));
        Assert.Equal(HttpStatusCode.Unauthorized, again.StatusCode);
    }

    [Fact]
    public async Task Refresh_ExpiredToken_Returns401()
    {
        using var client = factory.CreateClient();
        var (_, cookie, _) = await RegisterAsync(client);
        var hash = TokenService.Hash(cookie);
        await WithDbAsync(async db =>
        {
            await db.RefreshTokens.Where(t => t.TokenHash == hash)
                .ExecuteUpdateAsync(s => s.SetProperty(t => t.ExpiresAt, DateTime.UtcNow.AddDays(-30)));
            return 0;
        });

        var response = await client.SendAsync(Post("/api/auth/refresh", cookie));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Equal("invalid_refresh_token", await CodeAsync(response));
    }

    [Fact]
    public async Task Logout_WithOnlyCookie_Returns204_ClearsCookieAndRevokes()
    {
        using var client = factory.CreateClient();
        var (_, cookie, _) = await RegisterAsync(client);

        var response = await client.SendAsync(Post("/api/auth/logout", cookie));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        var deleting = FindRefreshSetCookie(response);
        Assert.NotNull(deleting);
        Assert.Contains("path=/api/auth", deleting!.ToLowerInvariant());
        var refresh = await client.SendAsync(Post("/api/auth/refresh", cookie));
        Assert.Equal(HttpStatusCode.Unauthorized, refresh.StatusCode);
    }

    [Fact]
    public async Task Logout_WithoutOrUnknownCookie_Returns204()
    {
        using var client = factory.CreateClient();

        Assert.Equal(HttpStatusCode.NoContent, (await client.SendAsync(Post("/api/auth/logout", null))).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.SendAsync(Post("/api/auth/logout", "unknown-token"))).StatusCode);
    }

    [Fact]
    public async Task Logout_AccessTokenStillValidButRefreshFails()
    {
        using var client = factory.CreateClient();
        var (_, cookie, access) = await RegisterAsync(client);
        await client.SendAsync(Post("/api/auth/logout", cookie));

        var me = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        me.Headers.Authorization = new AuthenticationHeaderValue("Bearer", access);

        Assert.Equal(HttpStatusCode.OK, (await client.SendAsync(me)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.SendAsync(Post("/api/auth/refresh", cookie))).StatusCode);
    }

    [Fact]
    public async Task Conflict_WithinWindow_RevokesNothingAndKeepsCookie()
    {
        using var client = factory.CreateClient();
        var (_, cookie, _) = await RegisterAsync(client);
        var first = await client.SendAsync(Post("/api/auth/refresh", cookie));
        var successor = CookieValue(FindRefreshSetCookie(first)!);

        factory.Time.Advance(TimeSpan.FromSeconds(5));
        var conflict = await client.SendAsync(Post("/api/auth/refresh", cookie));

        Assert.Equal(HttpStatusCode.Unauthorized, conflict.StatusCode);
        Assert.Equal("refresh_conflict", await CodeAsync(conflict));
        Assert.False(conflict.Headers.Contains("Set-Cookie"));
        var next = await client.SendAsync(Post("/api/auth/refresh", successor));
        Assert.Equal(HttpStatusCode.OK, next.StatusCode);
    }

    [Fact]
    public async Task Conflict_WindowIsConfigurable()
    {
        await using var custom = factory.WithWebHostBuilder(b => b.UseSetting("Jwt:Refresh:ConflictWindowSeconds", "2"));
        using var client = custom.CreateClient();
        var (_, cookie, _) = await RegisterAsync(client);
        await client.SendAsync(Post("/api/auth/refresh", cookie));

        factory.Time.Advance(TimeSpan.FromSeconds(5));
        var response = await client.SendAsync(Post("/api/auth/refresh", cookie));

        Assert.Equal("invalid_refresh_token", await CodeAsync(response));
    }
}
