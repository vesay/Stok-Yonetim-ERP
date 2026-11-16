using StokYonetim.Domain.Common;

namespace StokYonetim.Domain.Inventory;

public sealed record StockDocumentApprovedEvent(
    Guid DocumentId,
    string DocumentNumber,
    StockDocumentType Type) : DomainEvent;

public sealed record StockDocumentCancelledEvent(
    Guid DocumentId,
    string DocumentNumber,
    bool WasApproved,
    string Reason) : DomainEvent;

/// <summary>Bir depodaki stok, ürünün kritik stok seviyesine veya altına düştüğünde üretilir.</summary>
public sealed record LowStockLevelReachedEvent(
    Guid ProductId,
    Guid WarehouseId,
    decimal CurrentQuantity,
    decimal MinimumStockLevel) : DomainEvent;
