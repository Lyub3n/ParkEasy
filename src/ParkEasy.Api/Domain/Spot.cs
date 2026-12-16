namespace ParkEasy.Api.Domain;

public class Spot
{
    public Guid Id { get; set; }
    public Guid ZoneId { get; set; }
    public Zone? Zone { get; set; }
    public string Label { get; set; } = string.Empty;
    public bool HasEvCharger { get; set; }
    public bool IsAccessible { get; set; }
    public bool IsActive { get; set; } = true;
}
