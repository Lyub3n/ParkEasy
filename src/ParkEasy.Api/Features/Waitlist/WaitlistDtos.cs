using System.ComponentModel.DataAnnotations;

namespace ParkEasy.Api.Features.Waitlist;

public class JoinWaitlistRequest
{
    [Required]
    public Guid? ZoneId { get; set; }

    [Required]
    public DateOnly? Date { get; set; }

    public bool RequireEvCharger { get; set; }

    public bool RequireAccessible { get; set; }
}

public record WaitlistEntryDto(
    Guid Id, Guid ZoneId, string ZoneName, DateOnly Date, bool RequireEvCharger, bool RequireAccessible,
    string Status, Guid? OfferedReservationId, DateTime? OfferExpiresAt, DateTime CreatedAt);
