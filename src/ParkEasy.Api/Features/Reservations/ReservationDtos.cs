using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Mvc;

namespace ParkEasy.Api.Features.Reservations;

public class CreateReservationRequest
{
    [Required]
    public Guid SpotId { get; set; }

    [Required]
    public DateOnly? Date { get; set; }
}

public record ReservationDto(
    Guid Id, Guid SpotId, string SpotLabel, Guid ZoneId, string ZoneName,
    DateOnly Date, string Status, string Source, DateTime? OfferExpiresAt);

public record PagedResult<T>(List<T> Items, int Page, int PageSize, int Total);

/// <summary>Service result: either an error response or a value.</summary>
public record ResResult<T>(ObjectResult? Error, T? Value = default)
{
    public bool Succeeded => Error is null;
}
