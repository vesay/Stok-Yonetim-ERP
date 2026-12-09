using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StokYonetim.Domain.Alerts;
using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Products;
using StokYonetim.Domain.Warehouses;
using StokYonetim.Infrastructure.Outbox;

namespace StokYonetim.Infrastructure.Persistence.Configurations;

internal sealed class StockDocumentConfiguration : IEntityTypeConfiguration<StockDocument>
{
    public void Configure(EntityTypeBuilder<StockDocument> builder)
    {
        builder.ToTable("StockDocuments");
        builder.HasKey(d => d.Id);
        builder.Property(d => d.DocumentNumber).HasMaxLength(StockDocument.DocumentNumberMaxLength).IsRequired();
        builder.Property(d => d.Type).HasConversion<string>().HasMaxLength(20);
        builder.Property(d => d.Status).HasConversion<string>().HasMaxLength(20);
        builder.Property(d => d.Description).HasMaxLength(StockDocument.DescriptionMaxLength);
        builder.Property(d => d.CancellationReason).HasMaxLength(StockDocument.DescriptionMaxLength);
        builder.Property(d => d.CreatedBy).HasMaxLength(100);
        builder.Property(d => d.UpdatedBy).HasMaxLength(100);
        builder.Ignore(d => d.IsDraft);
        builder.Property(d => d.Version).IsConcurrencyToken();

        builder.HasMany(d => d.Lines)
            .WithOne()
            .HasForeignKey(l => l.StockDocumentId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.Navigation(d => d.Lines).UsePropertyAccessMode(PropertyAccessMode.Field);

        builder.HasOne<Warehouse>().WithMany().HasForeignKey(d => d.WarehouseId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Warehouse>().WithMany().HasForeignKey(d => d.DestinationWarehouseId).OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(d => d.DocumentNumber).IsUnique();
        builder.HasIndex(d => new { d.DocumentDate, d.Type });
    }
}

internal sealed class StockDocumentLineConfiguration : IEntityTypeConfiguration<StockDocumentLine>
{
    public void Configure(EntityTypeBuilder<StockDocumentLine> builder)
    {
        builder.ToTable("StockDocumentLines");
        builder.HasKey(l => l.Id);
        builder.HasOne<Product>().WithMany().HasForeignKey(l => l.ProductId).OnDelete(DeleteBehavior.Restrict);
    }
}

internal sealed class StockBalanceConfiguration : IEntityTypeConfiguration<StockBalance>
{
    public void Configure(EntityTypeBuilder<StockBalance> builder)
    {
        builder.ToTable("StockBalances");
        builder.HasKey(b => b.Id);
        builder.Ignore(b => b.TotalValue);

        // İyimser eşzamanlılık: aynı bakiyeyi iki işlem aynı anda değiştirirse ikincisi reddedilir.
        builder.Property(b => b.Version).IsConcurrencyToken();

        builder.HasOne<Product>().WithMany().HasForeignKey(b => b.ProductId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Warehouse>().WithMany().HasForeignKey(b => b.WarehouseId).OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(b => new { b.ProductId, b.WarehouseId }).IsUnique();
    }
}

internal sealed class StockMovementConfiguration : IEntityTypeConfiguration<StockMovement>
{
    public void Configure(EntityTypeBuilder<StockMovement> builder)
    {
        builder.ToTable("StockMovements");
        builder.HasKey(m => m.Id);
        builder.Property(m => m.DocumentNumber).HasMaxLength(StockDocument.DocumentNumberMaxLength).IsRequired();
        builder.Property(m => m.DocumentType).HasConversion<string>().HasMaxLength(20);
        builder.Property(m => m.Direction).HasConversion<string>().HasMaxLength(10);

        builder.HasOne<StockDocument>().WithMany().HasForeignKey(m => m.StockDocumentId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Product>().WithMany().HasForeignKey(m => m.ProductId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Warehouse>().WithMany().HasForeignKey(m => m.WarehouseId).OnDelete(DeleteBehavior.Restrict);

        builder.HasIndex(m => new { m.ProductId, m.WarehouseId, m.OccurredAtUtc });
        builder.HasIndex(m => m.StockDocumentId);
        builder.HasIndex(m => m.DocumentDate);
    }
}

internal sealed class StockAlertConfiguration : IEntityTypeConfiguration<StockAlert>
{
    public void Configure(EntityTypeBuilder<StockAlert> builder)
    {
        builder.ToTable("StockAlerts");
        builder.HasKey(a => a.Id);
        builder.Property(a => a.AcknowledgedBy).HasMaxLength(100);
        builder.HasIndex(a => a.SourceEventId).IsUnique();
        builder.HasIndex(a => new { a.IsAcknowledged, a.CreatedAtUtc });
    }
}

internal sealed class OutboxMessageConfiguration : IEntityTypeConfiguration<OutboxMessage>
{
    public void Configure(EntityTypeBuilder<OutboxMessage> builder)
    {
        builder.ToTable("OutboxMessages");
        builder.HasKey(m => m.Id);
        builder.Property(m => m.Type).HasMaxLength(300).IsRequired();
        builder.Property(m => m.Content).IsRequired();
        builder.Property(m => m.Error).HasMaxLength(2000);
        builder.HasIndex(m => new { m.ProcessedOnUtc, m.OccurredOnUtc });
    }
}
