namespace ParkEasy.Api.Common;

public class RefreshOptions
{
    public const string Section = "Jwt:Refresh";

    /// <summary>
    /// A token replaced less than this many seconds ago yields refresh_conflict (concurrent refresh);
    /// after that a replaced token counts as reuse.
    /// </summary>
    public int ConflictWindowSeconds { get; set; } = 10;
}
