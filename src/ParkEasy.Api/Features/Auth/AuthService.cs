using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Npgsql;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Features.Auth;

public record AuthResult(AuthResponse Response, string RefreshToken, DateTime RefreshExpiresAt);

public class AuthService(AppDbContext db, TokenService tokens, ILogger<AuthService> logger)
{
    private static readonly PasswordHasher<User> Hasher = new();

    public static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();

    /// <summary>Registers an Employee. Returns null when the email is already taken (unique index, race-safe).</summary>
    public async Task<AuthResult?> RegisterAsync(RegisterRequest request, CancellationToken ct)
    {
        var now = DateTime.UtcNow;
        var user = new User
        {
            Id = Guid.NewGuid(),
            Email = NormalizeEmail(request.Email),
            FullName = request.FullName.Trim(),
            Role = UserRole.Employee,
            CreatedAt = now,
        };
        user.PasswordHash = Hasher.HashPassword(user, request.Password);

        var result = IssueRefreshToken(user, now);
        db.Users.Add(user);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation })
        {
            logger.LogWarning("Registration rejected: email already registered");
            return null;
        }

        return result;
    }

    private AuthResult IssueRefreshToken(User user, DateTime now)
    {
        var raw = tokens.CreateRefreshToken();
        var expires = tokens.RefreshExpiry(now);
        db.RefreshTokens.Add(new RefreshToken
        {
            Id = Guid.NewGuid(),
            User = user,
            TokenHash = TokenService.Hash(raw),
            ExpiresAt = expires,
            CreatedAt = now,
        });
        var response = new AuthResponse(
            tokens.CreateAccessToken(user),
            tokens.AccessTokenSeconds,
            new UserDto(user.Id, user.Email, user.FullName, user.Role.ToString()));
        return new AuthResult(response, raw, expires);
    }
}
