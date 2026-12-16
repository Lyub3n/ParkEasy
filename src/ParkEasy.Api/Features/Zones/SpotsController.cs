using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ParkEasy.Api.Common;

namespace ParkEasy.Api.Features.Zones;

[ApiController]
[Route("api/spots")]
[Authorize]
public class SpotsController(ZoneService zones) : ControllerBase
{
    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct)
    {
        var spot = await zones.GetSpotAsync(id, ct);
        return spot is null ? ApiErrors.NotFound() : Ok(spot);
    }

    [HttpPut("{id:guid}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Update(Guid id, [FromBody] SpotRequest request, CancellationToken ct) =>
        ZonesController.Map(await zones.UpdateSpotAsync(id, request, ct), Ok);

    [HttpPost("{id:guid}/deactivate")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Deactivate(Guid id, CancellationToken ct) =>
        ZonesController.Map(await zones.SetSpotActiveAsync(id, false, ct), Ok);

    [HttpPost("{id:guid}/activate")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Activate(Guid id, CancellationToken ct) =>
        ZonesController.Map(await zones.SetSpotActiveAsync(id, true, ct), Ok);
}
