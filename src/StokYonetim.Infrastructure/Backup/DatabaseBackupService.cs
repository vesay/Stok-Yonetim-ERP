using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using StokYonetim.Infrastructure.Persistence;

namespace StokYonetim.Infrastructure.Backup;

public sealed class BackupOptions
{
    public const string SectionName = "Backup";

    public bool Enabled { get; set; } = true;

    /// <summary>Yedeklerin yazılacağı klasör (göreli ise uygulama klasörüne göre).</summary>
    public string Directory { get; set; } = "backups";

    public int IntervalHours { get; set; } = 24;

    /// <summary>Saklanacak en fazla yedek sayısı; eskiler silinir.</summary>
    public int RetainCount { get; set; } = 14;
}

public sealed record BackupInfo(string FileName, long SizeBytes, DateTime CreatedAtUtc);

/// <summary>
/// SQLite veritabanının tutarlı bir kopyasını <c>VACUUM INTO</c> ile alır. Uygulama çalışırken
/// güvenle yedek alınabilir; dosya kopyalamanın aksine yarım kalmış işlem (WAL) sorunu yaşanmaz.
/// </summary>
public sealed class DatabaseBackupService(AppDbContext db, IOptions<BackupOptions> options, TimeProvider timeProvider)
{
    private const string Prefix = "stokyonetim-";

    public string BackupDirectory => Path.GetFullPath(options.Value.Directory, AppContext.BaseDirectory);

    public async Task<BackupInfo> CreateBackupAsync(CancellationToken cancellationToken = default)
    {
        if (!db.Database.IsSqlite())
            throw new NotSupportedException("Yerleşik yedekleme yalnızca SQLite için desteklenir.");

        System.IO.Directory.CreateDirectory(BackupDirectory);
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var path = Path.Combine(BackupDirectory, $"{Prefix}{now:yyyyMMdd-HHmmss-fff}.db");

        // VACUUM INTO parametre kabul etmez; yol uygulama tarafından üretildiği için güvenlidir, yine de tırnaklar kaçırılır.
#pragma warning disable EF1002
        await db.Database.ExecuteSqlRawAsync($"VACUUM INTO '{path.Replace("'", "''")}';", cancellationToken);
#pragma warning restore EF1002

        ApplyRetention();
        var info = new FileInfo(path);
        return new BackupInfo(info.Name, info.Length, now);
    }

    public IReadOnlyList<BackupInfo> ListBackups()
    {
        if (!System.IO.Directory.Exists(BackupDirectory))
            return [];

        return new DirectoryInfo(BackupDirectory).GetFiles($"{Prefix}*.db")
            .OrderByDescending(f => f.Name)
            .Select(f => new BackupInfo(f.Name, f.Length, f.CreationTimeUtc))
            .ToList();
    }

    private void ApplyRetention()
    {
        var keep = Math.Max(1, options.Value.RetainCount);
        foreach (var old in new DirectoryInfo(BackupDirectory).GetFiles($"{Prefix}*.db").OrderByDescending(f => f.Name).Skip(keep))
        {
            try { old.Delete(); } catch (IOException) { /* bir sonraki turda tekrar denenir */ }
        }
    }
}

/// <summary>Belirli aralıklarla otomatik yedek alan arka plan servisi.</summary>
public sealed class DatabaseBackupBackgroundService(
    IServiceScopeFactory scopeFactory,
    IOptions<BackupOptions> options,
    ILogger<DatabaseBackupBackgroundService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.Enabled)
            return;

        var interval = TimeSpan.FromHours(Math.Max(1, options.Value.IntervalHours));

        // İlk yedek, uygulama açıldıktan kısa süre sonra; ardından düzenli aralıklarla.
        try { await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken); }
        catch (OperationCanceledException) { return; }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                var backup = await scope.ServiceProvider.GetRequiredService<DatabaseBackupService>().CreateBackupAsync(stoppingToken);
                logger.LogInformation("Veritabanı yedeği alındı: {File} ({Size} bayt)", backup.FileName, backup.SizeBytes);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogError(ex, "Veritabanı yedeği alınamadı");
            }

            try { await Task.Delay(interval, stoppingToken); }
            catch (OperationCanceledException) { break; }
        }
    }
}
