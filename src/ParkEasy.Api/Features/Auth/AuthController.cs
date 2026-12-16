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
}
