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

    public static ObjectResult SpotTaken() =>
        Result(StatusCodes.Status409Conflict, "Spot already reserved", "spot_taken");

    public static ObjectResult UserAlreadyReserved() =>
        Result(StatusCodes.Status409Conflict, "User already has a reservation for this date", "user_already_reserved");

    public static ObjectResult SpotsAvailable() =>
        Result(StatusCodes.Status409Conflict, "Matching spots are available", "spots_available");

    public static ObjectResult AlreadyWaiting() =>
        Result(StatusCodes.Status409Conflict, "Already on the waitlist", "already_waiting");

    public static ObjectResult NoMatchingSpots() =>
        Result(StatusCodes.Status409Conflict, "No matching spots", "no_matching_spots");

    public static ObjectResult DateOutOfRange() =>
        Result(StatusCodes.Status400BadRequest, "Date out of allowed range", "date_out_of_range");

    public static ObjectResult SpotInactive() =>
        Result(StatusCodes.Status400BadRequest, "Spot or zone is inactive", "spot_inactive");

    public static ObjectResult OfferNotPending() =>
        Result(StatusCodes.Status409Conflict, "Reservation is not active", "offer_not_pending");

    public static ObjectResult OfferExpired() =>
        Result(StatusCodes.Status410Gone, "Offer expired", "offer_expired");

    public static ObjectResult ValidationError(string detail) =>
        Result(StatusCodes.Status400BadRequest, "Validation failed", "validation_error", detail);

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
