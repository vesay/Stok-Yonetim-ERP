using StokYonetim.Domain.Alerts;
using StokYonetim.Domain.Categories;
using StokYonetim.Domain.Common;
using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Products;
using StokYonetim.Domain.Warehouses;

namespace StokYonetim.Application.Abstractions;

/// <summary>İsteği yapan kullanıcı. Kimlik doğrulama eklendiğinde token'dan doldurulacak.</summary>
public interface ICurrentUser
{
    string? UserName { get; }
}

/// <summary>Fiş türüne göre sıralı fiş numarası üretir (örn: GRS-20261111-0001).</summary>
public interface IDocumentNumberGenerator
{
    Task<string> NextAsync(StockDocumentType type, DateTime documentDate, CancellationToken cancellationToken = default);
}

/// <summary>
/// CQRS okuma tarafı: değişiklik takibi kapalı (no-tracking) sorgulanabilir kümeler.
/// Sorgu handler'ları doğrudan DTO'ya projeksiyon yapar.
/// </summary>
public interface IReadDbContext
{
    IQueryable<Category> Categories { get; }
    IQueryable<Product> Products { get; }
    IQueryable<Warehouse> Warehouses { get; }
    IQueryable<StockDocument> StockDocuments { get; }
    IQueryable<StockBalance> StockBalances { get; }
    IQueryable<StockMovement> StockMovements { get; }
    IQueryable<StockAlert> StockAlerts { get; }
}

/// <summary>Outbox'tan okunan domain event'leri işleyen handler'lar.</summary>
public interface IDomainEventHandler<in TEvent>
    where TEvent : IDomainEvent
{
    Task Handle(TEvent domainEvent, CancellationToken cancellationToken);
}
