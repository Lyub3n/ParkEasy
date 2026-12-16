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

    public static ObjectResult EmailTaken() =>
        Result(StatusCodes.Status409Conflict, "Email already registered", "email_taken");

    public static ObjectResult InvalidCredentials() =>
        Result(StatusCodes.Status401Unauthorized, "Invalid credentials", "invalid_credentials",
            "Invalid email or password.");
}
