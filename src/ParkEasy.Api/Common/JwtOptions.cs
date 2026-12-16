using System.Text;

namespace ParkEasy.Api.Common;

public class JwtOptions
{
    public const string Section = "Jwt";

    public string Key { get; set; } = string.Empty;
    public string Issuer { get; set; } = "ParkEasy";
    public string Audience { get; set; } = "ParkEasy.Client";
    public int AccessTokenMinutes { get; set; } = 15;
    public int RefreshTokenDays { get; set; } = 7;
    public int ClockSkewSeconds { get; set; } = 30;

    /// <summary>Fails fast when the signing key is missing or shorter than 32 bytes (D-13).</summary>
    public void Validate()
    {
        if (string.IsNullOrWhiteSpace(Key) || Encoding.UTF8.GetByteCount(Key) < 32)
        {
            throw new InvalidOperationException(
                "Configuration key 'Jwt:Key' is missing or shorter than the 32-byte minimum. " +
                "Set it with: dotnet user-secrets set \"Jwt:Key\" \"<at least 32 bytes>\".");
        }
    }
}
