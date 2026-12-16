using Microsoft.AspNetCore.Mvc;

namespace ParkEasy.Api.Common;

/// <summary>Builds ProblemDetails responses carrying a machine-readable <c>code</c> (D-10).</summary>
public static class ApiErrors
{
    public static ProblemDetails Problem(int status, string title, string code, string? detail = null)
    {
        var problem = new ProblemDetails { Status = status, Title = title, Detail = detail };
        problem.Extensions["code"] = code;
        return problem;
    }

    public static ObjectResult Result(int status, string title, string code, string? detail = null) =>
        new(Problem(status, title, code, detail))
        {
            StatusCode = status,
            ContentTypes = { "application/problem+json" },
        };

    public static ObjectResult NotFound(string detail = "Resource not found.") =>
        Result(StatusCodes.Status404NotFound, "Not found", "not_found", detail);

    public static ObjectResult DuplicateName() =>
        Result(StatusCodes.Status409Conflict, "Name already in use", "duplicate_name");

    public static ObjectResult HasFutureReservations() =>
        Result(StatusCodes.Status409Conflict, "Active future reservations exist", "has_future_reservations");

    public static ObjectResult EmailTaken() =>
        Result(StatusCodes.Status409Conflict, "Email already registered", "email_taken");

    public static ObjectResult InvalidRefreshToken() =>
        Result(StatusCodes.Status401Unauthorized, "Invalid refresh token", "invalid_refresh_token");

    public static ObjectResult RefreshConflict() =>
        Result(StatusCodes.Status401Unauthorized, "Refresh token was just rotated", "refresh_conflict");

    public static ObjectResult InvalidCredentials() =>
        Result(StatusCodes.Status401Unauthorized, "Invalid credentials", "invalid_credentials",
            "Invalid email or password.");
}
