using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class SwaggerSmokeTests(ApiFactory factory)
{
    private async Task<System.Text.Json.JsonDocument> LoadSwaggerAsync()
    {
        using var client = factory.CreateClient();
        var response = await client.GetAsync("/swagger/v1/swagger.json");
        Assert.Equal(System.Net.HttpStatusCode.OK, response.StatusCode);
        return System.Text.Json.JsonDocument.Parse(await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task SwaggerDocument_ListsHealthEndpoint()
    {
        using var doc = await LoadSwaggerAsync();

        Assert.True(doc.RootElement.GetProperty("paths").TryGetProperty("/health", out _));
    }

    [Theory]
    [InlineData("/api/auth/register")]
    [InlineData("/api/auth/login")]
    [InlineData("/api/auth/refresh")]
    [InlineData("/api/auth/logout")]
    [InlineData("/api/auth/me")]
    [InlineData("/api/zones")]
    [InlineData("/api/zones/{id}")]
    [InlineData("/api/zones/{zoneId}/spots")]
    [InlineData("/api/spots/{id}")]
    [InlineData("/api/availability")]
    [InlineData("/api/waitlist")]
    [InlineData("/api/waitlist/{id}")]
    [InlineData("/api/waitlist/mine")]
    [InlineData("/api/reservations/{id}/accept")]
    [InlineData("/api/reservations/{id}/decline")]
    [InlineData("/health")]
    public async Task SwaggerDocument_ListsPath(string path)
    {
        using var doc = await LoadSwaggerAsync();

        Assert.True(doc.RootElement.GetProperty("paths").TryGetProperty(path, out _), $"missing {path}");
    }

    [Fact]
    public async Task SwaggerDocument_DefinesBearerJwtScheme()
    {
        using var doc = await LoadSwaggerAsync();

        var scheme = doc.RootElement.GetProperty("components").GetProperty("securitySchemes").GetProperty("Bearer");
        Assert.Equal("http", scheme.GetProperty("type").GetString());
        Assert.Equal("bearer", scheme.GetProperty("scheme").GetString());
        Assert.Equal("JWT", scheme.GetProperty("bearerFormat").GetString());
    }

    [Theory]
    [InlineData("/api/auth/me", true)]
    [InlineData("/api/zones", true)]
    [InlineData("/api/auth/login", false)]
    public async Task SwaggerDocument_SecurityRequirementOnlyOnProtectedOperations(string path, bool expected)
    {
        using var doc = await LoadSwaggerAsync();

        var operation = doc.RootElement.GetProperty("paths").GetProperty(path).EnumerateObject().First().Value;
        Assert.Equal(expected, operation.TryGetProperty("security", out var security) && security.GetArrayLength() > 0);
    }
}
