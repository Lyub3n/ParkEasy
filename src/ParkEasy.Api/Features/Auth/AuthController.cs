using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace ParkEasy.Api.Features.Auth;

[ApiController]
[Route("api/auth")]
public class AuthController(AuthService auth) : ControllerBase
{
    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [HttpPost("register")]
    [ProducesResponseType<AuthResponse>(StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    [ProducesResponseType(StatusCodes.Status429TooManyRequests)]
    public async Task<IActionResult> Register(RegisterRequest request, CancellationToken ct)
    {
        var result = await auth.RegisterAsync(request, ct);
        if (result is null)
        {
            return Common.ApiErrors.EmailTaken();
        }

        RefreshCookie.Append(Response, result.RefreshToken, result.RefreshExpiresAt);
        return StatusCode(StatusCodes.Status201Created, result.Response);
    }

    [AllowAnonymous]
    [EnableRateLimiting("auth")]
    [HttpPost("login")]
    [ProducesResponseType<AuthResponse>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Login(LoginRequest request, CancellationToken ct)
    {
        var result = await auth.LoginAsync(request, ct);
        if (result is null)
        {
            return Common.ApiErrors.InvalidCredentials();
        }

        RefreshCookie.Append(Response, result.RefreshToken, result.RefreshExpiresAt);
        return Ok(result.Response);
    }

    [AllowAnonymous]
    [HttpPost("refresh")]
    [ProducesResponseType<AuthResponse>(StatusCodes.Status200OK)]
    public async Task<IActionResult> Refresh(CancellationToken ct)
    {
        var result = await auth.RefreshAsync(Request.Cookies[RefreshCookie.Name], ct);
        if (result.Success is { } success)
        {
            RefreshCookie.Append(Response, success.RefreshToken, success.RefreshExpiresAt);
            return Ok(success.Response);
        }

        if (result.Failure == RefreshFailure.RefreshConflict)
        {
            // The browser already holds the new token: do not touch the cookie.
            return Common.ApiErrors.RefreshConflict();
        }

        if (result.ClearCookie)
        {
            RefreshCookie.Delete(Response);
        }

        return Common.ApiErrors.InvalidRefreshToken();
    }

    [AllowAnonymous]
    [HttpPost("logout")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        await auth.LogoutAsync(Request.Cookies[RefreshCookie.Name], ct);
        RefreshCookie.Delete(Response);
        return NoContent();
    }

    [Authorize]
    [HttpGet("me")]
    [ProducesResponseType<UserDto>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    public async Task<IActionResult> Me(CancellationToken ct)
    {
        var sub = User.FindFirst("sub")?.Value;
        if (!Guid.TryParse(sub, out var id))
        {
            return Unauthorized();
        }

        var user = await auth.GetUserAsync(id, ct);
        return user is null ? Unauthorized() : Ok(user);
    }
}
