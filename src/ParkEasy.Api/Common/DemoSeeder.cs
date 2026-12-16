using Microsoft.EntityFrameworkCore;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Common;

/// <summary>Development-only demo data: 3 zones, one with just 2 spots for easy waitlist demos (D-20).</summary>
public static class DemoSeeder
{
    public static async Task SeedAsync(AppDbContext db, ILogger logger, CancellationToken ct = default)
    {
        if (await db.Zones.AnyAsync(ct))
        {
            return;
        }

        var plan = new (string Name, string Description, int Spots)[]
        {
            ("Zone A", "Ground floor, near the main entrance", 6),
            ("Zone B", "Underground level", 6),
            ("Zone C", "Small visitor lot (2 spots) - ideal for the waitlist demo", 2),
        };

        foreach (var (name, description, count) in plan)
        {
            var zone = new Zone { Id = Guid.NewGuid(), Name = name, Description = description };
            for (var i = 1; i <= count; i++)
            {
                zone.Spots.Add(new Spot
                {
                    Id = Guid.NewGuid(),
                    Label = $"{name[^1]}{i}",
                    HasEvCharger = i == 1,
                    IsAccessible = i == count,
                });
            }
            db.Zones.Add(zone);
        }
        await db.SaveChangesAsync(ct);
        logger.LogInformation("Demo seed created {Count} zones.", plan.Length);
    }
}
