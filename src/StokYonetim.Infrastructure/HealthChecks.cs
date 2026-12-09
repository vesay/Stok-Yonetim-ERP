using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using Microsoft.Extensions.Options;
using StokYonetim.Infrastructure.Outbox;
using StokYonetim.Infrastructure.Persistence;

namespace StokYonetim.Infrastructure;

/// <summary>Veritabanına bağlanılabildiğini doğrular.</summary>
internal sealed class DatabaseHealthCheck(AppDbContext db) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        try
        {
            return await db.Database.CanConnectAsync(cancellationToken)
                ? HealthCheckResult.Healthy("Veritabanı erişilebilir.")
                : HealthCheckResult.Unhealthy("Veritabanına bağlanılamıyor.");
        }
        catch (Exception ex)
        {
            return HealthCheckResult.Unhealthy("Veritabanı hatası.", ex);
        }
    }
}

/// <summary>Kalıcı başarısız veya uzun süredir bekleyen Outbox mesajı varsa 'Degraded' döner.</summary>
internal sealed class OutboxHealthCheck(AppDbContext db, IOptions<OutboxOptions> options, TimeProvider timeProvider) : IHealthCheck
{
    private static readonly TimeSpan StaleAfter = TimeSpan.FromMinutes(10);

    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        var max = options.Value.MaxAttempts;
        var staleThreshold = timeProvider.GetUtcNow().UtcDateTime - StaleAfter;

        var failed = await db.OutboxMessages.CountAsync(m => m.ProcessedOnUtc == null && m.Attempts >= max, cancellationToken);
        var stale = options.Value.Enabled
            ? await db.OutboxMessages.CountAsync(m => m.ProcessedOnUtc == null && m.Attempts < max && m.OccurredOnUtc < staleThreshold, cancellationToken)
            : 0;

        var data = new Dictionary<string, object> { ["failed"] = failed, ["stale"] = stale };
        if (failed > 0 || stale > 0)
            return HealthCheckResult.Degraded($"{failed} başarısız, {stale} bekleyen Outbox mesajı var.", data: data);

        return HealthCheckResult.Healthy("Outbox normal.", data);
    }
}

public static class HealthCheckExtensions
{
    public static IHealthChecksBuilder AddInfrastructureChecks(this IHealthChecksBuilder builder) => builder
        .AddCheck<DatabaseHealthCheck>("database", tags: ["ready"])
        .AddCheck<OutboxHealthCheck>("outbox", tags: ["ready"]);
}
