// Program.cs of an ASP.NET Core project, such as "dotnet new web" creates
using PermitSDK;

var builder = WebApplication.CreateBuilder(args);

// Create one client for the whole application. It reads PERMIT_API_KEY,
// and PERMIT_PDP_URL if your PDP is not at http://localhost:7766.
builder.Services.AddSingleton(services =>
    Permit.FromEnvironment(services.GetRequiredService<ILoggerFactory>())
);
var app = builder.Build();

// Open http://localhost:4000 to see the result of the permission check
app.MapGet("/", async (Permit permit, ILogger<Program> logger) =>
{
    // In a real app, take the key from the session that you authenticated
    const string userKey = "{{USER_ID}}";
    try
    {
        return await permit.CheckAsync(userKey, "{{ACTIONS}}", "{{RESOURCES}}")
            ? Results.Text("{{USER_NAME}} is PERMITTED to {{ACTIONS}} {{RESOURCES}}!")
            : Results.Text(
                "{{USER_NAME}} is NOT PERMITTED to {{ACTIONS}} {{RESOURCES}}!",
                statusCode: 403
            );
    }
    catch (PermitException error)
    {
        // The check failed, so there is no decision: don't allow the action
        logger.LogError(error, "The permission check failed");
        return Results.Text("The permission check failed", statusCode: 503);
    }
});

app.Run("http://localhost:4000");
