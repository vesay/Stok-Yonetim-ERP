using StokYonetim.Domain.Users;
using System.Linq.Expressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using StokYonetim.Application.Abstractions;
using StokYonetim.Domain.Alerts;
using StokYonetim.Domain.Categories;
using StokYonetim.Domain.Common;
using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Products;
using StokYonetim.Domain.Warehouses;
using StokYonetim.Infrastructure.Outbox;

namespace StokYonetim.Infrastructure.Persistence;

public sealed class AppDbContext(DbContextOptions<AppDbContext> options)
    : DbContext(options), IUnitOfWork, IReadDbContext
{
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<Warehouse> Warehouses => Set<Warehouse>();
    public DbSet<StockDocument> StockDocuments => Set<StockDocument>();
    public DbSet<StockBalance> StockBalances => Set<StockBalance>();
    public DbSet<StockMovement> StockMovements => Set<StockMovement>();
    public DbSet<StockAlert> StockAlerts => Set<StockAlert>();
    public DbSet<OutboxMessage> OutboxMessages => Set<OutboxMessage>();
    public DbSet<DocumentSequence> DocumentSequences => Set<DocumentSequence>();
    public DbSet<User> Users => Set<User>();

    // CQRS okuma tarafı: tüm sorgular değişiklik takibi olmadan çalışır.
    IQueryable<Category> IReadDbContext.Categories => Categories.AsNoTracking();
    IQueryable<Product> IReadDbContext.Products => Products.AsNoTracking();
    IQueryable<Warehouse> IReadDbContext.Warehouses => Warehouses.AsNoTracking();
    IQueryable<StockDocument> IReadDbContext.StockDocuments => StockDocuments.AsNoTracking();
    IQueryable<StockBalance> IReadDbContext.StockBalances => StockBalances.AsNoTracking();
    IQueryable<StockMovement> IReadDbContext.StockMovements => StockMovements.AsNoTracking();
    IQueryable<StockAlert> IReadDbContext.StockAlerts => StockAlerts.AsNoTracking();
    IQueryable<User> IReadDbContext.Users => Users.AsNoTracking();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);

        modelBuilder.Entity<DocumentSequence>(b =>
        {
            b.ToTable("DocumentSequences");
            b.HasKey(x => x.Key);
            b.Property(x => x.Key).HasMaxLength(StockDocument.DocumentNumberMaxLength);
        });

        foreach (var entityType in modelBuilder.Model.GetEntityTypes().Where(t => !t.IsOwned()))
        {
            var clrType = entityType.ClrType;

            // Domain event listesi kalıcılaştırılmaz.
            if (typeof(IHasDomainEvents).IsAssignableFrom(clrType))
                modelBuilder.Entity(clrType).Ignore(nameof(IHasDomainEvents.DomainEvents));

            // Kimlikler domain'de üretilir (Guid.NewGuid). Bu ayar, navigation üzerinden
            // eklenen yeni alt varlıkların (fiş satırı vb.) "Added" olarak algılanmasını sağlar.
            var idProperty = entityType.FindProperty("Id");
            if (idProperty?.ClrType == typeof(Guid))
                idProperty.ValueGenerated = Microsoft.EntityFrameworkCore.Metadata.ValueGenerated.Never;

            // Soft delete: silinmiş kayıtlar varsayılan olarak sorgulardan gizlenir.
            if (typeof(ISoftDeletable).IsAssignableFrom(clrType))
            {
                var parameter = Expression.Parameter(clrType, "e");
                var filter = Expression.Lambda(
                    Expression.Not(Expression.Property(parameter, nameof(ISoftDeletable.IsDeleted))),
                    parameter);
                modelBuilder.Entity(clrType).HasQueryFilter(filter);
            }
        }
    }

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // SQLite DateTime'ı Kind bilgisi olmadan saklar; okurken UTC olarak işaretle.
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        configurationBuilder.Properties<DateTime?>().HaveConversion<NullableUtcDateTimeConverter>();
        configurationBuilder.Properties<decimal>().HavePrecision(18, 4);
    }

    private sealed class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
        v => v.Kind == DateTimeKind.Utc ? v : DateTime.SpecifyKind(v, DateTimeKind.Utc),
        v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

    private sealed class NullableUtcDateTimeConverter() : ValueConverter<DateTime?, DateTime?>(
        v => v.HasValue ? (v.Value.Kind == DateTimeKind.Utc ? v : DateTime.SpecifyKind(v.Value, DateTimeKind.Utc)) : v,
        v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v);
}
