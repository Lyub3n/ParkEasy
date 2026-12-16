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
}
