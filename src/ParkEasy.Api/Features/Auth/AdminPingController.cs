using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ParkEasy.Api.Features.Auth;

/// <summary>Temporary Admin-only endpoint proving role authorization; removed in Phase 3 (D-17).</summary>
[ApiController]
[Route("api/admin/ping")]
[Authorize(Roles = "Admin")]
public class AdminPingController : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(StatusCodes.Status403Forbidden)]
    public IActionResult Ping() => Ok(new { status = "ok", role = "Admin" });
}
