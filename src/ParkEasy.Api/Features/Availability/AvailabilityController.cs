using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ParkEasy.Api.Common;

namespace ParkEasy.Api.Features.Availability;

[ApiController]
[Route("api/availability")]
[Authorize]
public class AvailabilityController(AvailabilityService availability, OfficeClock clock) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get([FromQuery] DateOnly? date, [FromQuery] Guid? zoneId,
        [FromQuery] bool? hasEvCharger, [FromQuery] bool? isAccessible, CancellationToken ct)
    {
        if (date is null)
        {
            return ApiErrors.ValidationError("date is required.");
        }
        if (!clock.IsWithinHorizon(date.Value))
        {
            return ApiErrors.DateOutOfRange();
        }
        var userId = Guid.Parse(User.FindFirstValue("sub")!);
        return Ok(await availability.GetAsync(date.Value, userId, zoneId, hasEvCharger, isAccessible, ct));
    }
}
