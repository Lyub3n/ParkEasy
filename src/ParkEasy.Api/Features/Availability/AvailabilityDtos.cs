namespace ParkEasy.Api.Features.Availability;

/// <summary>Spot state is free | taken | mine | offered. No user identity is ever exposed (D-13).</summary>
public record SpotAvailabilityDto(Guid Id, string Label, bool HasEvCharger, bool IsAccessible, string State);

public record ZoneAvailabilityDto(
    Guid ZoneId, string ZoneName, int Free, int Total, bool CanWaitlist, List<SpotAvailabilityDto> Spots);

public record AvailabilityDto(DateOnly Date, List<ZoneAvailabilityDto> Zones);
