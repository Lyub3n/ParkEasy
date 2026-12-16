namespace ParkEasy.Api.Features.Auth;

/// <summary>Refresh cookie attributes are identical in every environment (D-14).</summary>
public static class RefreshCookie
{
    public const string Name = "parkeasy_refresh";
    public const string CookiePath = "/api/auth";

    public static void Append(HttpResponse response, string token, DateTime expiresUtc) =>
        response.Cookies.Append(Name, token, Options(expiresUtc));

    public static void Delete(HttpResponse response) =>
        response.Cookies.Delete(Name, Options(null));

    private static CookieOptions Options(DateTime? expiresUtc) => new()
    {
        Secure = true,
        HttpOnly = true,
        SameSite = SameSiteMode.Strict,
        Path = CookiePath,
        Expires = expiresUtc is null ? null : new DateTimeOffset(expiresUtc.Value, TimeSpan.Zero),
    };
}
