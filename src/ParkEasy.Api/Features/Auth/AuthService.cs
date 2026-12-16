using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Npgsql;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Features.Auth;

public record AuthResult(AuthResponse Response, string RefreshToken, DateTime RefreshExpiresAt);

public enum RefreshFailure { InvalidRefreshToken, RefreshConflict }

/// <param name="ClearCookie">True only on the reuse path; never on refresh_conflict.</param>
public record RefreshResult(AuthResult? Success, RefreshFailure? Failure, bool ClearCookie = false);

public class AuthService(
    AppDbContext db,
    TokenService tokens,
    TimeProvider time,
    IOptions<RefreshOptions> refreshOptions,
    ILogger<AuthService> logger)
{
    private static readonly PasswordHasher<User> Hasher = new();
    private static readonly User DummyUser = new();
    private static readonly string DummyHash = Hasher.HashPassword(DummyUser, "dummy-password-for-timing");

    public static string NormalizeEmail(string email) => email.Trim().ToLowerInvariant();

    /// <summary>Registers an Employee. Returns null when the email is already taken (unique index, race-safe).</summary>
    public async Task<AuthResult?> RegisterAsync(RegisterRequest request, CancellationToken ct)
    {
        var now = time.GetUtcNow().UtcDateTime;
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

    /// <summary>Returns null for unknown email or wrong password (indistinguishable, D-11).</summary>
    public async Task<AuthResult?> LoginAsync(LoginRequest request, CancellationToken ct)
    {
        var email = NormalizeEmail(request.Email);
        var user = await db.Users.FirstOrDefaultAsync(u => u.Email == email, ct);

        // Verify against a dummy hash when the user is missing to equalize timing.
        var verification = Hasher.VerifyHashedPassword(user ?? DummyUser, user?.PasswordHash ?? DummyHash, request.Password);
        if (user is null || verification == PasswordVerificationResult.Failed)
        {
            logger.LogWarning("Login failed");
            return null;
        }

        var result = IssueRefreshToken(user, time.GetUtcNow().UtcDateTime);
        await db.SaveChangesAsync(ct);
        return result;
    }

    /// <summary>Rotates the presented refresh token (AUTH-03, D-14) with conflict window and reuse detection.</summary>
    public async Task<RefreshResult> RefreshAsync(string? rawToken, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(rawToken))
        {
            return new RefreshResult(null, RefreshFailure.InvalidRefreshToken);
        }

        var now = time.GetUtcNow().UtcDateTime;
        var hash = TokenService.Hash(rawToken);
        var token = await db.RefreshTokens.AsNoTracking().Include(t => t.User)
            .FirstOrDefaultAsync(t => t.TokenHash == hash, ct);
        if (token?.User is null || token.ExpiresAt <= now)
        {
            return new RefreshResult(null, RefreshFailure.InvalidRefreshToken);
        }

        if (token.RevokedAt is not null)
        {
            return await HandleRevokedAsync(token, now, ct);
        }

        var newRaw = tokens.CreateRefreshToken();
        var newHash = TokenService.Hash(newRaw);
        var expires = tokens.RefreshExpiry(now);

        await using var tx = await db.Database.BeginTransactionAsync(ct);
        // Conditional revoke: only one concurrent caller can win the rotation.
        var rows = await db.RefreshTokens
            .Where(t => t.Id == token.Id && t.RevokedAt == null)
            .ExecuteUpdateAsync(s => s
                .SetProperty(t => t.RevokedAt, now)
                .SetProperty(t => t.ReplacedByTokenHash, newHash), ct);
        if (rows == 0)
        {
            await tx.RollbackAsync(ct);
            var current = await db.RefreshTokens.AsNoTracking().FirstAsync(t => t.Id == token.Id, ct);
            return await HandleRevokedAsync(current, now, ct);
        }

        db.RefreshTokens.Add(new RefreshToken
        {
            Id = Guid.NewGuid(),
            UserId = token.UserId,
            TokenHash = newHash,
            ExpiresAt = expires,
            CreatedAt = now,
        });
        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        var user = token.User;
        var response = new AuthResponse(
            tokens.CreateAccessToken(user),
            tokens.AccessTokenSeconds,
            new UserDto(user.Id, user.Email, user.FullName, user.Role.ToString()));
        return new RefreshResult(new AuthResult(response, newRaw, expires), null);
    }

    private async Task<RefreshResult> HandleRevokedAsync(RefreshToken token, DateTime now, CancellationToken ct)
    {
        var window = TimeSpan.FromSeconds(refreshOptions.Value.ConflictWindowSeconds);
        if (token.ReplacedByTokenHash is not null && token.RevokedAt is { } revokedAt && now - revokedAt < window)
        {
            // Concurrent refresh (e.g. two tabs): revoke nothing, leave the cookie alone.
            return new RefreshResult(null, RefreshFailure.RefreshConflict);
        }

        // Reuse of a revoked token: revoke the user's whole active chain.
        await db.RefreshTokens
            .Where(t => t.UserId == token.UserId && t.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, now), ct);
        logger.LogWarning("Refresh token reuse detected; active tokens revoked");
        return new RefreshResult(null, RefreshFailure.InvalidRefreshToken, ClearCookie: true);
    }

    /// <summary>Idempotent logout: revokes the token when it is still active (D-15).</summary>
    public async Task LogoutAsync(string? rawToken, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(rawToken))
        {
            return;
        }

        var hash = TokenService.Hash(rawToken);
        var now = time.GetUtcNow().UtcDateTime;
        await db.RefreshTokens
            .Where(t => t.TokenHash == hash && t.RevokedAt == null)
            .ExecuteUpdateAsync(s => s.SetProperty(t => t.RevokedAt, now), ct);
    }

    public async Task<UserDto?> GetUserAsync(Guid id, CancellationToken ct)
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id, ct);
        return user is null ? null : new UserDto(user.Id, user.Email, user.FullName, user.Role.ToString());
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
