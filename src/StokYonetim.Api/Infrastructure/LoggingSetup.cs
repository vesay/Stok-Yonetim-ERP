using Serilog;
using Serilog.Events;

namespace StokYonetim.Api.Infrastructure;

/// <summary>
/// Serilog: konsola ve günlük dönen dosyalara (logs/stokyonetim-YYYYMMDD.log) yazar.
/// Logging:File:Path boş bırakılırsa dosyaya yazılmaz; Logging:File:RetainDays kadar gün saklanır.
/// Seviyeler "Logging:LogLevel" bölümünden okunur (Default, Microsoft.AspNetCore vb.).
/// </summary>
public static class LoggingSetup
{
    public static void AddSerilogLogging(this WebApplicationBuilder builder)
    {
        builder.Host.UseSerilog((context, services, logger) =>
        {
            var config = context.Configuration;
            logger
                .MinimumLevel.Is(ParseLevel(config["Logging:LogLevel:Default"], LogEventLevel.Information))
                .Enrich.FromLogContext()
                .Enrich.WithProperty("Application", "StokYonetim")
                .WriteTo.Console(outputTemplate: "[{Timestamp:HH:mm:ss} {Level:u3}] {SourceContext}: {Message:lj}{NewLine}{Exception}");

            foreach (var entry in config.GetSection("Logging:LogLevel").GetChildren().Where(e => e.Key != "Default"))
                logger.MinimumLevel.Override(entry.Key, ParseLevel(entry.Value, LogEventLevel.Information));

            var path = config.GetValue("Logging:File:Path", "logs/stokyonetim-.log");
            if (!string.IsNullOrWhiteSpace(path))
                logger.WriteTo.File(
                    Path.IsPathRooted(path) ? path : Path.Combine(context.HostingEnvironment.ContentRootPath, path),
                    rollingInterval: RollingInterval.Day,
                    retainedFileCountLimit: config.GetValue("Logging:File:RetainDays", 30),
                    outputTemplate: "{Timestamp:yyyy-MM-dd HH:mm:ss.fff zzz} [{Level:u3}] {SourceContext} {Message:lj} {Properties:j}{NewLine}{Exception}");
        });
    }

    /// <summary>Her HTTP isteğini tek satırda (yöntem, yol, durum kodu, süre, kullanıcı) loglar.</summary>
    public static void UseRequestLogging(this WebApplication app) => app.UseSerilogRequestLogging(o =>
    {
        o.MessageTemplate = "HTTP {RequestMethod} {RequestPath} => {StatusCode} ({Elapsed:0} ms) [{UserName}]";
        o.EnrichDiagnosticContext = (diag, http) => diag.Set("UserName", http.User.Identity?.Name ?? "-");
        o.GetLevel = (http, _, ex) => ex is not null || http.Response.StatusCode >= 500 ? LogEventLevel.Error
            : http.Request.Path.StartsWithSegments("/health") ? LogEventLevel.Verbose
            : LogEventLevel.Information;
    });

    private static LogEventLevel ParseLevel(string? value, LogEventLevel fallback) => value switch
    {
        "Trace" => LogEventLevel.Verbose,
        "Debug" => LogEventLevel.Debug,
        "Information" => LogEventLevel.Information,
        "Warning" => LogEventLevel.Warning,
        "Error" => LogEventLevel.Error,
        "Critical" => LogEventLevel.Fatal,
        "None" => LogEventLevel.Fatal,
        _ => fallback
    };
}
