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
        var connectionString = configuration.GetConnectionString("Default") ?? "Data Source=stokyonetim.db";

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

        services.Configure<OutboxOptions>(configuration.GetSection(OutboxOptions.SectionName));
        services.AddScoped<OutboxProcessor>();
        services.AddHostedService<OutboxBackgroundService>();

        return services;
    }

    /// <summary>Bekleyen migration'ları uygular (veritabanı yoksa oluşturur).</summary>
    public static async Task InitializeDatabaseAsync(this IServiceProvider services, CancellationToken cancellationToken = default)
    {
        await using var scope = services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await db.Database.MigrateAsync(cancellationToken);
    }
}
