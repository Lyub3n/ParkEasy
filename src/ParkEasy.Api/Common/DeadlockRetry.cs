using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace ParkEasy.Api.Common;

/// <summary>Retries an operation up to 3 attempts when PostgreSQL reports a deadlock (40P01, D-04).</summary>
public static class DeadlockRetry
{
    public const int MaxAttempts = 3;

    public static bool IsDeadlock(Exception ex) =>
        ex is PostgresException { SqlState: PostgresErrorCodes.DeadlockDetected }
        || (ex.InnerException is not null && IsDeadlock(ex.InnerException));

    public static async Task<T> RunAsync<T>(Func<Task<T>> operation, Action? onRetry = null)
    {
        for (var attempt = 1; ; attempt++)
        {
            try
            {
                return await operation();
            }
            catch (Exception ex) when (IsDeadlock(ex) && attempt < MaxAttempts)
            {
                onRetry?.Invoke();
                await Task.Delay(Random.Shared.Next(10, 50) * attempt);
            }
        }
    }
}
