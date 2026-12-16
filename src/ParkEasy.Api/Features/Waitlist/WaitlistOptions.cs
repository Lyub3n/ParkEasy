namespace ParkEasy.Api.Features.Waitlist;

public class WaitlistOptions
{
    public const string Section = "Waitlist";

    /// <summary>How long a waitlist offer stays open (capped at the end of the office day).</summary>
    public TimeSpan OfferTtl { get; set; } = TimeSpan.FromHours(2);

    public WorkerOptions Worker { get; set; } = new();

    public class WorkerOptions
    {
        /// <summary>Waitlist:Worker:Enabled — false disables the background worker (D-06).</summary>
        public bool Enabled { get; set; } = true;

        /// <summary>Tick interval in seconds (~30 by default).</summary>
        public double IntervalSeconds { get; set; } = 30;
    }
}
