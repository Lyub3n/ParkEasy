namespace ParkEasy.Api.Domain;

public class Zone
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public bool IsActive { get; set; } = true;

    public List<Spot> Spots { get; set; } = [];
}
