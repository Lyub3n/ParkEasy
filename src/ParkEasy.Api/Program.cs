using System.Text;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.IdentityModel.Tokens;
using ParkEasy.Api.Common;
using ParkEasy.Api.Data;
using ParkEasy.Api.Features.Auth;
using ParkEasy.Api.Features.Zones;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers()
    .ConfigureApiBehaviorOptions(options =>
    {
        options.InvalidModelStateResponseFactory = context =>
        {
            var problem = ApiErrors.Problem(StatusCodes.Status400BadRequest, "Validation failed", "validation_error");
            problem.Extensions["errors"] = context.ModelState
                .Where(e => e.Value?.Errors.Count > 0)
                .ToDictionary(e => e.Key, e => e.Value!.Errors.Select(x => x.ErrorMessage).ToArray());
            return new ObjectResult(problem)
            {
                StatusCode = StatusCodes.Status400BadRequest,
                ContentTypes = { "application/problem+json" },
            };
        };
    });
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new() { Title = "ParkEasy API", Version = "v1" });
    options.AddSecurityDefinition("Bearer", new Microsoft.OpenApi.OpenApiSecurityScheme
    {
        Type = Microsoft.OpenApi.SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        Description = "Paste the access token without the 'Bearer ' prefix.",
    });
    options.OperationFilter<BearerSecurityOperationFilter>();
});
builder.Services.AddProblemDetails();

var jwtOptions = builder.Configuration.GetSection(JwtOptions.Section).Get<JwtOptions>() ?? new JwtOptions();
jwtOptions.Validate();
builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection(JwtOptions.Section));
builder.Services.Configure<RefreshOptions>(builder.Configuration.GetSection(RefreshOptions.Section));
builder.Services.TryAddSingleton(TimeProvider.System);
builder.Services.AddScoped<TokenService>();
builder.Services.AddScoped<AuthService>();
builder.Services.AddSingleton<OfficeClock>();
builder.Services.AddScoped<ZoneService>();
builder.Services.AddScoped<ParkEasy.Api.Features.Reservations.ReservationService>();
builder.Services.AddScoped<ParkEasy.Api.Features.Availability.AvailabilityService>();
builder.Services.Configure<ParkEasy.Api.Features.Waitlist.WaitlistOptions>(
    builder.Configuration.GetSection(ParkEasy.Api.Features.Waitlist.WaitlistOptions.Section));
builder.Services.AddScoped<ParkEasy.Api.Features.Waitlist.WaitlistOfferService>();
builder.Services.AddScoped<ParkEasy.Api.Features.Waitlist.OfferExpiryService>();
builder.Services.AddScoped<ParkEasy.Api.Features.Waitlist.WaitlistService>();
if (builder.Configuration.GetValue("Waitlist:Worker:Enabled", true))
{
    builder.Services.AddHostedService<ParkEasy.Api.Features.Waitlist.OfferExpiryWorker>();
}
builder.Services.AddScoped<ParkEasy.Api.Features.Dashboard.DashboardService>();

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.Key)),
            ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
            ValidateIssuer = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtOptions.Audience,
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromSeconds(jwtOptions.ClockSkewSeconds),
            RoleClaimType = "role",
            NameClaimType = "sub",
        };
        options.Events = new JwtBearerEvents
        {
            OnChallenge = async context =>
            {
                context.HandleResponse();
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                await context.Response.WriteAsJsonAsync(
                    ApiErrors.Problem(StatusCodes.Status401Unauthorized, "Unauthorized", "unauthorized"),
                    (System.Text.Json.JsonSerializerOptions?)null, "application/problem+json", context.HttpContext.RequestAborted);
            },
            OnForbidden = async context =>
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                await context.Response.WriteAsJsonAsync(
                    ApiErrors.Problem(StatusCodes.Status403Forbidden, "Forbidden", "forbidden"),
                    (System.Text.Json.JsonSerializerOptions?)null, "application/problem+json", context.HttpContext.RequestAborted);
            },
        };
    });
builder.Services.AddSingleton<Microsoft.AspNetCore.Identity.IPasswordHasher<ParkEasy.Api.Domain.User>,
    Microsoft.AspNetCore.Identity.PasswordHasher<ParkEasy.Api.Domain.User>>();
builder.Services.AddAuthorization();

var authPermitLimit = builder.Configuration.GetValue("RateLimiting:Auth:PermitLimit", 10);
var authWindowSeconds = builder.Configuration.GetValue("RateLimiting:Auth:WindowSeconds", 60);
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("auth", httpContext => RateLimitPartition.GetFixedWindowLimiter(
        httpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = authPermitLimit,
            Window = TimeSpan.FromSeconds(authWindowSeconds),
            QueueLimit = 0,
        }));
    options.OnRejected = async (context, ct) =>
    {
        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
        {
            context.HttpContext.Response.Headers.RetryAfter =
                ((int)Math.Ceiling(retryAfter.TotalSeconds)).ToString(System.Globalization.CultureInfo.InvariantCulture);
        }
        context.HttpContext.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        await context.HttpContext.Response.WriteAsJsonAsync(
            ApiErrors.Problem(StatusCodes.Status429TooManyRequests, "Too many requests", "rate_limited"),
            (System.Text.Json.JsonSerializerOptions?)null, "application/problem+json", ct);
    };
});

var connectionString = builder.Configuration.GetConnectionString("Default");
if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(
        "Configuration key 'ConnectionStrings:Default' is missing or empty. Set it with user-secrets.");
}
builder.Services.AddDbContext<AppDbContext>(options => options.UseNpgsql(connectionString));

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    using var scope = app.Services.CreateScope();
    var sp = scope.ServiceProvider;
    var db = sp.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    // Seeding, like migrations (D-06), runs in Development only in this phase (D-07).
    await AdminSeeder.SeedAsync(
        db,
        sp.GetRequiredService<Microsoft.AspNetCore.Identity.IPasswordHasher<ParkEasy.Api.Domain.User>>(),
        app.Configuration,
        sp.GetRequiredService<TimeProvider>(),
        app.Logger);
    await DemoSeeder.SeedAsync(db, app.Logger);
    await DemoDataSeeder.SeedAsync(
        db,
        sp.GetRequiredService<Microsoft.AspNetCore.Identity.IPasswordHasher<ParkEasy.Api.Domain.User>>(),
        app.Configuration,
        sp.GetRequiredService<TimeProvider>(),
        app.Logger);
}

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI(options => options.SwaggerEndpoint("/swagger/v1/swagger.json", "ParkEasy API v1"));
}

app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.Run();

public partial class Program;
