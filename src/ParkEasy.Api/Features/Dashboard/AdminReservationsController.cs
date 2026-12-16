using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ParkEasy.Api.Common;

namespace ParkEasy.Api.Features.Dashboard;

[ApiController]
[Route("api/admin/reservations")]
[Authorize(Roles = "Admin")]
public class AdminReservationsController(DashboardService dashboard) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> List(
        [FromQuery] DateOnly? date, [FromQuery] Guid? zoneId,
        [FromQuery] int page = 1, [FromQuery] int pageSize = 20, CancellationToken ct = default)
    {
        if (date is null)
        {
            return ApiErrors.ValidationError("date is required.");
        }
        if (page < 1)
        {
            return ApiErrors.ValidationError("page must be at least 1.");
        }
        if (pageSize < 1 || pageSize > DashboardService.MaxPageSize)
        {
            return ApiErrors.ValidationError($"pageSize must be between 1 and {DashboardService.MaxPageSize}.");
        }
        return Ok(await dashboard.ListReservationsAsync(date.Value, zoneId, page, pageSize, ct));
    }
}
