using ParkEasy.Tests.Infrastructure;

namespace ParkEasy.Tests;

[Collection(ApiCollection.Name)]
public class SwaggerSmokeTests(ApiFactory factory)
{
    [Fact]
    public async Task SwaggerDocument_ListsHealthEndpoint()
    {
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/swagger/v1/swagger.json");

        Assert.Equal(System.Net.HttpStatusCode.OK, response.StatusCode);
        Assert.Contains("/health", await response.Content.ReadAsStringAsync());
    }
}
