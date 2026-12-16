using Microsoft.EntityFrameworkCore;
using Npgsql;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Features.Zones;

public class ZoneService(AppDbContext db, OfficeClock clock)
{
    internal static bool IsUniqueViolation(DbUpdateException ex) =>
        ex.InnerException is PostgresException { SqlState: PostgresErrorCodes.UniqueViolation };

    private static ZoneDto ToDto(Zone z) => new(z.Id, z.Name, z.Description, z.IsActive);

    public async Task<List<ZoneDto>> ListAsync(bool includeInactive, CancellationToken ct)
    {
        var query = db.Zones.AsNoTracking();
        if (!includeInactive)
        {
            query = query.Where(z => z.IsActive);
        }
        var zones = await query.OrderBy(z => z.Name).ToListAsync(ct);
        return zones.Select(ToDto).ToList();
    }

    public async Task<ZoneDto?> GetAsync(Guid id, CancellationToken ct)
    {
        var zone = await db.Zones.AsNoTracking().FirstOrDefaultAsync(z => z.Id == id, ct);
        return zone is null ? null : ToDto(zone);
    }

    public async Task<ServiceResult<ZoneDto>> CreateAsync(ZoneRequest request, CancellationToken ct)
    {
        var name = request.Name.Trim();
        if (await db.Zones.AnyAsync(z => z.Name.ToLower() == name.ToLower(), ct))
        {
            return new(ZoneOutcome.Duplicate);
        }
        var zone = new Zone { Id = Guid.NewGuid(), Name = name, Description = request.Description?.Trim() };
        db.Zones.Add(zone);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return new(ZoneOutcome.Duplicate);
        }
        return new(ZoneOutcome.Ok, ToDto(zone));
    }

    public async Task<ServiceResult<ZoneDto>> UpdateAsync(Guid id, ZoneRequest request, CancellationToken ct)
    {
        var zone = await db.Zones.FirstOrDefaultAsync(z => z.Id == id, ct);
        if (zone is null)
        {
            return new(ZoneOutcome.NotFound);
        }
        var name = request.Name.Trim();
        if (await db.Zones.AnyAsync(z => z.Id != id && z.Name.ToLower() == name.ToLower(), ct))
        {
            return new(ZoneOutcome.Duplicate);
        }
        zone.Name = name;
        zone.Description = request.Description?.Trim();
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (IsUniqueViolation(ex))
        {
            return new(ZoneOutcome.Duplicate);
        }
        return new(ZoneOutcome.Ok, ToDto(zone));
    }
}
