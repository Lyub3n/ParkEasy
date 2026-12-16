namespace ParkEasy.Api.Domain;

public class Reservation
{
    public Guid Id { get; set; }
    public Guid SpotId { get; set; }
    public Spot? Spot { get; set; }
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public DateOnly Date { get; set; }
    public ReservationStatus Status { get; set; }
    public ReservationSource Source { get; set; }
    public DateTime? OfferExpiresAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
    public uint Version { get; set; }
}
