namespace ParkEasy.Api.Features.Waitlist;

public class WaitlistOptions
{
    public const string Section = "Waitlist";

    /// <summary>How long a waitlist offer stays open (capped at the end of the office day).</summary>
    public TimeSpan OfferTtl { get; set; } = TimeSpan.FromHours(2);
}
