using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ParkEasy.Api.Features.Auth;

[ApiController]
[Route("api/auth")]
public class AuthController(AuthService auth) : ControllerBase
{
    [AllowAnonymous]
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
}
