using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ParkEasy.Api.Common;

namespace ParkEasy.Api.Features.Dashboard;

[ApiController]
[Route("api/admin/dashboard")]
[Authorize(Roles = "Admin")]
public class DashboardController(DashboardService dashboard) : ControllerBase
{
    [HttpGet("summary")]
    public async Task<IActionResult> Summary([FromQuery] DateOnly? from, [FromQuery] DateOnly? to, CancellationToken ct)
    {
        var error = DashboardService.ValidatePeriod(from, to);
        if (error is not null)
        {
            return ApiErrors.ValidationError(error);
        }
        return Ok(await dashboard.SummaryAsync(from!.Value, to!.Value, ct));
    }

    [HttpGet("occupancy")]
    public async Task<IActionResult> Occupancy(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] Guid? zoneId, CancellationToken ct)
    {
        var error = DashboardService.ValidatePeriod(from, to);
        if (error is not null)
        {
            return ApiErrors.ValidationError(error);
        }
        return Ok(await dashboard.OccupancyAsync(from!.Value, to!.Value, zoneId, ct));
    }

    [HttpGet("top-users")]
    public async Task<IActionResult> TopUsers(
        [FromQuery] DateOnly? from, [FromQuery] DateOnly? to, [FromQuery] int take = 10, CancellationToken ct = default)
    {
        var error = DashboardService.ValidatePeriod(from, to);
        if (error is not null)
        {
            return ApiErrors.ValidationError(error);
        }
        if (take < 1)
        {
            return ApiErrors.ValidationError("take must be at least 1.");
        }
        return Ok(await dashboard.TopUsersAsync(from!.Value, to!.Value, Math.Min(take, DashboardService.MaxTake), ct));
    }
}
