using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ParkEasy.Api.Features.Waitlist;

[ApiController]
[Route("api/waitlist")]
[Authorize]
public class WaitlistController(WaitlistService waitlist) : ControllerBase
{
    private Guid UserId => Guid.Parse(User.FindFirstValue("sub")!);

    [HttpPost]
    public async Task<IActionResult> Join([FromBody] JoinWaitlistRequest request, CancellationToken ct)
    {
        var r = await waitlist.JoinAsync(UserId, request, ct);
        return r.Error is not null ? r.Error : Created("/api/waitlist/mine", r.Value);
    }

    [HttpGet("mine")]
    public async Task<IActionResult> Mine(CancellationToken ct) => Ok(await waitlist.MineAsync(UserId, ct));

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Leave(Guid id, CancellationToken ct)
    {
        var r = await waitlist.LeaveAsync(id, UserId, ct);
        return r.Error is not null ? r.Error : NoContent();
    }
}
