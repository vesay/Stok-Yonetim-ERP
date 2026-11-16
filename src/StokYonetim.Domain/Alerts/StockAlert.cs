using StokYonetim.Domain.Common;

namespace StokYonetim.Domain.Alerts;

/// <summary>
/// Kritik stok uyarısı. <c>LowStockLevelReachedEvent</c> Outbox üzerinden işlendiğinde oluşturulur.
/// </summary>
public sealed class StockAlert : AggregateRoot<Guid>
{
    public Guid ProductId { get; private set; }
    public Guid WarehouseId { get; private set; }
    public decimal Quantity { get; private set; }
    public decimal MinimumStockLevel { get; private set; }
    public DateTime CreatedAtUtc { get; private set; }

    /// <summary>Uyarıyı üreten domain event'in kimliği (tekrar işlemeye karşı koruma).</summary>
    public Guid SourceEventId { get; private set; }

    public bool IsAcknowledged { get; private set; }
    public DateTime? AcknowledgedAtUtc { get; private set; }
    public string? AcknowledgedBy { get; private set; }

    private StockAlert() { }

    public static StockAlert Create(
        Guid productId, Guid warehouseId, decimal quantity, decimal minimumStockLevel,
        Guid sourceEventId, DateTime utcNow) => new()
    {
        Id = Guid.NewGuid(),
        ProductId = productId,
        WarehouseId = warehouseId,
        Quantity = quantity,
        MinimumStockLevel = minimumStockLevel,
        SourceEventId = sourceEventId,
        CreatedAtUtc = utcNow
    };

    public void Acknowledge(string? user, DateTime utcNow)
    {
        if (IsAcknowledged)
            throw new DomainException("StockAlert.AlreadyAcknowledged", "Bu uyarı zaten onaylanmış.");

        IsAcknowledged = true;
        AcknowledgedAtUtc = utcNow;
        AcknowledgedBy = user;
    }
}

public interface IStockAlertRepository
{
    Task<StockAlert?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<bool> ExistsForEventAsync(Guid sourceEventId, CancellationToken cancellationToken = default);
    void Add(StockAlert alert);
}
