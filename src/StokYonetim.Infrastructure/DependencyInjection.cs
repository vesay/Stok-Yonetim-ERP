using Microsoft.Extensions.Logging;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using StokYonetim.Application.Abstractions;
using StokYonetim.Domain.Alerts;
using StokYonetim.Domain.Categories;
using StokYonetim.Domain.Common;
using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Products;
using StokYonetim.Domain.Warehouses;
using StokYonetim.Infrastructure.Outbox;
using StokYonetim.Infrastructure.Persistence;
using StokYonetim.Infrastructure.Services;

namespace StokYonetim.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        // "Default Timeout": veritabanı meşgulse (SQLITE_BUSY) komut hata vermeden bu süre kadar (sn) yeniden dener.
        var connectionString = configuration.GetConnectionString("Default") ?? "Data Source=stokyonetim.db;Default Timeout=30";

        services.AddScoped<AuditingInterceptor>();
        services.AddSingleton<OutboxInterceptor>();

        services.AddDbContext<AppDbContext>((sp, options) => options
            .UseSqlite(connectionString)
            .AddInterceptors(
                sp.GetRequiredService<AuditingInterceptor>(),
                sp.GetRequiredService<OutboxInterceptor>()));

        services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<AppDbContext>());
        services.AddScoped<IReadDbContext>(sp => sp.GetRequiredService<AppDbContext>());

        services.AddScoped<ICategoryRepository, CategoryRepository>();
        services.AddScoped<IProductRepository, ProductRepository>();
        services.AddScoped<IWarehouseRepository, WarehouseRepository>();
        services.AddScoped<IStockDocumentRepository, StockDocumentRepository>();
        services.AddScoped<IStockBalanceRepository, StockBalanceRepository>();
        services.AddScoped<IStockMovementRepository, StockMovementRepository>();
        services.AddScoped<IStockAlertRepository, StockAlertRepository>();

        services.AddScoped<IDocumentNumberGenerator, DocumentNumberGenerator>();
        services.AddScoped<StokYonetim.Domain.Users.IUserRepository, UserRepository>();
        services.AddSingleton<IPasswordHasher, PasswordHasher>();
        services.Configure<BootstrapAdminOptions>(configuration.GetSection(BootstrapAdminOptions.SectionName));

        services.Configure<OutboxOptions>(configuration.GetSection(OutboxOptions.SectionName));
        services.AddScoped<OutboxProcessor>();
        services.AddHostedService<OutboxBackgroundService>();

        services.Configure<Backup.BackupOptions>(configuration.GetSection(Backup.BackupOptions.SectionName));
        services.AddScoped<Backup.DatabaseBackupService>();
        services.AddHostedService<Backup.DatabaseBackupBackgroundService>();

        return services;
    }

    /// <summary>
    /// Bekleyen migration'ları uygular (veritabanı yoksa oluşturur) ve SQLite'ı WAL moduna alır.
    /// WAL modunda okuyucular yazıcıyı beklemez; eşzamanlı kullanımda kilitlenmeler belirgin şekilde azalır.
    /// </summary>
    public static async Task InitializeDatabaseAsync(this IServiceProvider services, CancellationToken cancellationToken = default)
    {
        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.MigrateAsync(cancellationToken);

        if (db.Database.IsSqlite())
            await db.Database.ExecuteSqlRawAsync("PRAGMA journal_mode=WAL;", cancellationToken);

        await EnsureBootstrapAdminAsync(scope.ServiceProvider, db, cancellationToken);
    }

    private static async Task EnsureBootstrapAdminAsync(IServiceProvider provider, AppDbContext db, CancellationToken cancellationToken)
    {
        if (await db.Users.AnyAsync(cancellationToken))
            return;

        var options = provider.GetRequiredService<Microsoft.Extensions.Options.IOptions<BootstrapAdminOptions>>().Value;
        var logger = provider.GetRequiredService<Microsoft.Extensions.Logging.ILoggerFactory>().CreateLogger("Bootstrap");

        if (string.IsNullOrWhiteSpace(options.AdminPassword))
        {
            logger.LogWarning(
                "Veritabanında kullanıcı yok ve Bootstrap:AdminPassword ayarlanmamış; ilk yönetici oluşturulmadı. " +
                "Ortam değişkeni ile ayarlayın: Bootstrap__AdminPassword");
            return;
        }

        var hasher = provider.GetRequiredService<IPasswordHasher>();
        db.Users.Add(StokYonetim.Domain.Users.User.Create(options.AdminUserName, options.AdminFullName,
            StokYonetim.Domain.Users.UserRole.Admin, hasher.Hash(options.AdminPassword), mustChangePassword: true));
        await db.SaveChangesAsync(cancellationToken);
        logger.LogWarning("İlk yönetici hesabı oluşturuldu: '{UserName}'. İlk girişte şifre değiştirilmelidir.", options.AdminUserName);
    }
}
