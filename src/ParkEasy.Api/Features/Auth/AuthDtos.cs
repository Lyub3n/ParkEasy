using System.ComponentModel.DataAnnotations;

namespace ParkEasy.Api.Features.Auth;

public class RegisterRequest
{
    [Required, EmailAddress, MaxLength(256)]
    public string Email { get; set; } = string.Empty;

    [Required, MinLength(8)]
    public string Password { get; set; } = string.Empty;

    [Required, MaxLength(100)]
    public string FullName { get; set; } = string.Empty;
}

public class LoginRequest
{
    [Required]
    public string Email { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;
}

public record UserDto(Guid Id, string Email, string FullName, string Role);

public record AuthResponse(string AccessToken, int ExpiresIn, UserDto User);
