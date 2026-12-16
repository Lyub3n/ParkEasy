using System.ComponentModel.DataAnnotations;

namespace ParkEasy.Api.Features.Zones;

public class ZoneRequest
{
    [Required, MaxLength(100)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(500)]
    public string? Description { get; set; }
}

public class SpotRequest
{
    [Required, MaxLength(20)]
    public string Label { get; set; } = string.Empty;

    public bool HasEvCharger { get; set; }
    public bool IsAccessible { get; set; }
}

public record ZoneDto(Guid Id, string Name, string? Description, bool IsActive);

public record SpotDto(Guid Id, Guid ZoneId, string Label, bool HasEvCharger, bool IsAccessible, bool IsActive);

public enum ZoneOutcome { Ok, NotFound, Duplicate, HasFutureReservations }

public record ServiceResult<T>(ZoneOutcome Outcome, T? Value = default)
{
    public bool Succeeded => Outcome == ZoneOutcome.Ok;
}
