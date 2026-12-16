using Microsoft.EntityFrameworkCore;
using ParkEasy.Api.Domain;

namespace ParkEasy.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<Zone> Zones => Set<Zone>();
    public DbSet<Spot> Spots => Set<Spot>();
    public DbSet<Reservation> Reservations => Set<Reservation>();
    public DbSet<WaitlistEntry> WaitlistEntries => Set<WaitlistEntry>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<User>(e =>
        {
            e.HasKey(x => x.Id);
            e.Property(x => x.Email).HasMaxLength(256).IsRequired();
            e.Property(x => x.PasswordHash).IsRequired();
            e.Property(x => x.FullName).HasMaxLength(100).IsRequired();
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.CreatedAt).HasColumnType("timestamp with time zone");
            e.HasIndex(x => x.Email).IsUnique();
        });

        modelBuilder.Entity<RefreshToken>(e =>
        {
            e.HasKey(x => x.Id);
            e.Property(x => x.TokenHash).HasMaxLength(128).IsRequired();
            e.Property(x => x.ReplacedByTokenHash).HasMaxLength(128);
            e.Property(x => x.ExpiresAt).HasColumnType("timestamp with time zone");
            e.Property(x => x.RevokedAt).HasColumnType("timestamp with time zone");
            e.Property(x => x.CreatedAt).HasColumnType("timestamp with time zone");
            e.HasIndex(x => x.TokenHash).IsUnique();
            e.HasOne(x => x.User).WithMany(u => u.RefreshTokens)
                .HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Zone>(e =>
        {
            e.HasKey(x => x.Id);
            e.Property(x => x.Name).HasMaxLength(100).IsRequired();
            e.HasIndex(x => x.Name).IsUnique();
        });

        modelBuilder.Entity<Spot>(e =>
        {
            e.HasKey(x => x.Id);
            e.Property(x => x.Label).HasMaxLength(20).IsRequired();
            e.HasIndex(x => new { x.ZoneId, x.Label }).IsUnique();
            e.HasIndex(x => new { x.ZoneId, x.IsActive });
            e.HasOne(x => x.Zone).WithMany(z => z.Spots)
                .HasForeignKey(x => x.ZoneId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Reservation>(e =>
        {
            e.HasKey(x => x.Id);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Source).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.OfferExpiresAt).HasColumnType("timestamp with time zone");
            e.Property(x => x.CreatedAt).HasColumnType("timestamp with time zone");
            e.Property(x => x.UpdatedAt).HasColumnType("timestamp with time zone");
            e.Property(x => x.Version).IsRowVersion();

            e.HasIndex(x => new { x.SpotId, x.Date }, "UX_Reservation_Spot_Date_Active")
                .IsUnique().HasFilter("\"Status\" IN ('Pending','Confirmed')");
            e.HasIndex(x => new { x.UserId, x.Date }, "UX_Reservation_User_Date_Active")
                .IsUnique().HasFilter("\"Status\" IN ('Pending','Confirmed')");
            e.HasIndex(x => new { x.UserId, x.Date }, "IX_Reservation_User_Date")
                .IsDescending(false, true);
            e.HasIndex(x => new { x.Date, x.Status }, "IX_Reservation_Date_Status");
            e.HasIndex(x => x.OfferExpiresAt, "IX_Reservation_Pending_Expiry")
                .HasFilter("\"Status\" = 'Pending'");

            e.ToTable(t => t.HasCheckConstraint(
                "CK_Reservation_Pending_OfferExpiresAt",
                "\"Status\" <> 'Pending' OR \"OfferExpiresAt\" IS NOT NULL"));

            e.HasOne(x => x.Spot).WithMany()
                .HasForeignKey(x => x.SpotId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.User).WithMany()
                .HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<WaitlistEntry>(e =>
        {
            e.HasKey(x => x.Id);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.CreatedAt).HasColumnType("timestamp with time zone");
            e.Property(x => x.Version).IsRowVersion();

            e.HasIndex(x => new { x.UserId, x.ZoneId, x.Date }, "UX_Waitlist_User_Zone_Date_Active")
                .IsUnique().HasFilter("\"Status\" IN ('Waiting','Offered')");
            e.HasIndex(x => new { x.ZoneId, x.Date, x.CreatedAt }, "IX_Waitlist_Fifo")
                .HasFilter("\"Status\" = 'Waiting'");

            e.HasOne(x => x.Zone).WithMany()
                .HasForeignKey(x => x.ZoneId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.User).WithMany()
                .HasForeignKey(x => x.UserId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.OfferedReservation).WithMany()
                .HasForeignKey(x => x.OfferedReservationId).OnDelete(DeleteBehavior.Restrict);
        });
    }
}
