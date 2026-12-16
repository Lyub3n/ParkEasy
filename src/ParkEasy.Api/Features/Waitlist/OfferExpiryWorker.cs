using Microsoft.Extensions.Options;

namespace ParkEasy.Api.Features.Waitlist;

/// <summary>
/// Background tick (~30 s, D-03): expires overdue offers and offers free spots to waiting users.
/// Disabled by Waitlist:Worker:Enabled=false (registration is conditional in Program.cs, D-06).
/// </summary>
public class OfferExpiryWorker(
    IServiceScopeFactory scopes, IOptions<WaitlistOptions> options, ILogger<OfferExpiryWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var seconds = Math.Max(0.05, options.Value.Worker.IntervalSeconds);
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(seconds));
        try
        {
            while (await timer.WaitForNextTickAsync(stoppingToken))
            {
                await RunOnceAsync(stoppingToken);
            }
        }
        catch (OperationCanceledException)
        {
            // shutting down
        }
    }

    /// <summary>One tick; never throws (T-03-18), so a bad tick cannot crash the host.</summary>
    public async Task RunOnceAsync(CancellationToken ct)
    {
        try
        {
            await using var scope = scopes.CreateAsyncScope();
            await scope.ServiceProvider.GetRequiredService<OfferExpiryService>().ProcessExpiredAsync(ct);
            await scope.ServiceProvider.GetRequiredService<WaitlistOfferService>().ProcessAllWaitingAsync(ct);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Offer expiry worker tick failed.");
        }
    }
}
