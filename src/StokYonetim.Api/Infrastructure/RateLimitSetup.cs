using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;

namespace StokYonetim.Api.Infrastructure;

public sealed class RateLimitOptions
{
    public const string SectionName = "RateLimiting";

    public bool Enabled { get; set; } = true;

    /// <summary>Kullanıcı (veya IP) başına dakikada izin verilen istek sayısı.</summary>
    public int PermitPerMinute { get; set; } = 600;

    /// <summary>IP başına dakikada izin verilen giriş denemesi (kaba kuvvet saldırılarına karşı).</summary>
    public int LoginPermitPerMinute { get; set; } = 10;
}

public static class RateLimitSetup
{
    public const string LoginPolicy = "login";

    public static IServiceCollection AddApiRateLimiting(this IServiceCollection services, IConfiguration configuration)
    {
        var settings = configuration.GetSection(RateLimitOptions.SectionName).Get<RateLimitOptions>() ?? new RateLimitOptions();

        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = async (context, ct) =>
            {
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
                    context.HttpContext.Response.Headers.RetryAfter = ((int)retryAfter.TotalSeconds).ToString();

                await context.HttpContext.Response.WriteAsJsonAsync(new ProblemDetails
                {
                    Status = StatusCodes.Status429TooManyRequests,
                    Title = "Çok fazla istek",
                    Detail = "Kısa sürede çok fazla istek gönderildi. Lütfen biraz bekleyip tekrar deneyin."
                }, ct);
            };

            if (!settings.Enabled)
            {
                options.AddPolicy(LoginPolicy, _ => RateLimitPartition.GetNoLimiter("none"));
                return;
            }

            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(http =>
                RateLimitPartition.GetFixedWindowLimiter(
                    http.User.Identity?.Name ?? http.Connection.RemoteIpAddress?.ToString() ?? "anon",
                    _ => new FixedWindowRateLimiterOptions { PermitLimit = settings.PermitPerMinute, Window = TimeSpan.FromMinutes(1) }));

            options.AddPolicy(LoginPolicy, http =>
                RateLimitPartition.GetFixedWindowLimiter(
                    http.Connection.RemoteIpAddress?.ToString() ?? "anon",
                    _ => new FixedWindowRateLimiterOptions { PermitLimit = settings.LoginPermitPerMinute, Window = TimeSpan.FromMinutes(1) }));
        });

        return services;
    }
}
