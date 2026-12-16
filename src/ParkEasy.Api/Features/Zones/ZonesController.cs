using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ParkEasy.Api.Common;

namespace ParkEasy.Api.Features.Zones;

[ApiController]
[Route("api/zones")]
[Authorize]
public class ZonesController(ZoneService zones) : ControllerBase
{
    internal static IActionResult Map<T>(ServiceResult<T> r, Func<T, IActionResult> ok) => r.Outcome switch
    {
        ZoneOutcome.Ok => ok(r.Value!),
        ZoneOutcome.NotFound => ApiErrors.NotFound(),
        ZoneOutcome.Duplicate => ApiErrors.DuplicateName(),
        ZoneOutcome.HasFutureReservations => ApiErrors.HasFutureReservations(),
        _ => throw new InvalidOperationException(),
    };

    [HttpGet]
    public async Task<IActionResult> List([FromQuery] bool includeInactive, CancellationToken ct) =>
        Ok(await zones.ListAsync(includeInactive && User.IsInRole("Admin"), ct));

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct)
    {
        var zone = await zones.GetAsync(id, ct);
        return zone is null ? ApiErrors.NotFound() : Ok(zone);
    }

    [HttpPost]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Create([FromBody] ZoneRequest request, CancellationToken ct) =>
        Map(await zones.CreateAsync(request, ct), z => CreatedAtAction(nameof(Get), new { id = z.Id }, z));

    [HttpPut("{id:guid}")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Update(Guid id, [FromBody] ZoneRequest request, CancellationToken ct) =>
        Map(await zones.UpdateAsync(id, request, ct), Ok);

    [HttpPost("{id:guid}/deactivate")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Deactivate(Guid id, CancellationToken ct) =>
        Map(await zones.SetZoneActiveAsync(id, false, ct), Ok);

    [HttpPost("{id:guid}/activate")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> Activate(Guid id, CancellationToken ct) =>
        Map(await zones.SetZoneActiveAsync(id, true, ct), Ok);

    [HttpGet("{zoneId:guid}/spots")]
    public async Task<IActionResult> ListSpots(Guid zoneId, [FromQuery] bool includeInactive, CancellationToken ct) =>
        Map(await zones.ListSpotsAsync(zoneId, includeInactive && User.IsInRole("Admin"), ct), Ok);

    [HttpPost("{zoneId:guid}/spots")]
    [Authorize(Roles = "Admin")]
    public async Task<IActionResult> CreateSpot(Guid zoneId, [FromBody] SpotRequest request, CancellationToken ct) =>
        Map(await zones.CreateSpotAsync(zoneId, request, ct),
            s => Created($"/api/spots/{s.Id}", s));
}
