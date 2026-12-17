using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ParkEasy.Api.Common;

namespace ParkEasy.Api.Features.Reservations;

[ApiController]
[Route("api/reservations")]
[Authorize]
public class ReservationsController(ReservationService reservations) : ControllerBase
{
    private Guid UserId => Guid.Parse(User.FindFirstValue("sub")!);

    private bool IsAdmin => User.IsInRole("Admin");

    private IActionResult Map<T>(ResResult<T> r, Func<T, IActionResult> ok) =>
        r.Error is not null ? r.Error : ok(r.Value!);

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateReservationRequest request, CancellationToken ct) =>
        Map(await reservations.CreateAsync(UserId, request.SpotId, request.Date!.Value, ct),
            r => Created($"/api/reservations/{r.Id}", r));

    [HttpGet("mine")]
    public async Task<IActionResult> Mine([FromQuery] DateOnly? from, [FromQuery] DateOnly? to,
        [FromQuery] string? status, [FromQuery] string? view, [FromQuery] int page = 1, [FromQuery] int pageSize = 20,
        CancellationToken ct = default) =>
        Map(await reservations.MineAsync(UserId, from, to, status, page, pageSize, ct, view), Ok);

    [HttpGet("{id:guid}")]
    public async Task<IActionResult> Get(Guid id, CancellationToken ct) =>
        Map(await reservations.GetAsync(id, UserId, IsAdmin, ct), Ok);

    [HttpPost("{id:guid}/accept")]
    public async Task<IActionResult> Accept(Guid id, CancellationToken ct) =>
        Map(await reservations.AcceptAsync(id, UserId, ct), Ok);

    [HttpPost("{id:guid}/decline")]
    public async Task<IActionResult> Decline(Guid id, CancellationToken ct) =>
        Map(await reservations.DeclineAsync(id, UserId, ct), _ => NoContent());

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Cancel(Guid id, CancellationToken ct) =>
        Map(await reservations.CancelAsync(id, UserId, IsAdmin, ct), _ => NoContent());
}
