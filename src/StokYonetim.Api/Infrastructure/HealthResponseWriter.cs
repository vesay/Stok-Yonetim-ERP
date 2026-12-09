using System.Text.Json;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace StokYonetim.Api.Infrastructure;

/// <summary>/health çıktısını her kontrolün durumunu gösteren JSON'a çevirir.</summary>
internal static class HealthResponseWriter
{
    private static readonly JsonSerializerOptions Options = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    public static Task WriteAsync(HttpContext context, HealthReport report)
    {
        context.Response.ContentType = "application/json; charset=utf-8";
        var body = new
        {
            status = report.Status.ToString(),
            durationMs = Math.Round(report.TotalDuration.TotalMilliseconds, 1),
            checks = report.Entries.ToDictionary(e => e.Key, e => new
            {
                status = e.Value.Status.ToString(),
                description = e.Value.Description,
                data = e.Value.Data.Count > 0 ? e.Value.Data : null
            })
        };
        return context.Response.WriteAsync(JsonSerializer.Serialize(body, Options));
    }
}
