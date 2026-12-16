namespace ParkEasy.Api.Common;

/// <summary>"Today" and end-of-day in Office:TimeZone over TimeProvider (D-11). The DB stores UTC.</summary>
public class OfficeClock
{
    private readonly TimeProvider _time;
    private readonly TimeZoneInfo _zone;

    public int HorizonDays { get; }

    public OfficeClock(TimeProvider time, IConfiguration config)
    {
        _time = time;
        _zone = TimeZoneInfo.FindSystemTimeZoneById(config["Office:TimeZone"] ?? "Europe/Sofia");
        HorizonDays = config.GetValue("Booking:HorizonDays", 14);
    }

    public DateTime NowUtc => _time.GetUtcNow().UtcDateTime;

    public DateOnly Today => DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(NowUtc, _zone));

    /// <summary>First instant (UTC) after the given office-local day ends.</summary>
    public DateTime EndOfDayUtc(DateOnly date)
    {
        var localMidnightNext = date.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(localMidnightNext, _zone);
    }

    public bool IsWithinHorizon(DateOnly date) => date >= Today && date <= Today.AddDays(HorizonDays);
}
