namespace ParkEasy.Api.Domain;

public class WaitlistEntry
{
    public Guid Id { get; set; }
    public Guid ZoneId { get; set; }
    public Zone? Zone { get; set; }
    public Guid UserId { get; set; }
    public User? User { get; set; }
    public DateOnly Date { get; set; }
    public bool RequireEvCharger { get; set; }
    public bool RequireAccessible { get; set; }
    public WaitlistStatus Status { get; set; }
    public Guid? OfferedReservationId { get; set; }
    public Reservation? OfferedReservation { get; set; }
    public DateTime CreatedAt { get; set; }
    public uint Version { get; set; }
}
