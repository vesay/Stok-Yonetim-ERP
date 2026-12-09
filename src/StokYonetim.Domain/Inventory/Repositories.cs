namespace StokYonetim.Domain.Inventory;

public interface IStockDocumentRepository
{
    /// <summary>Fişi satırlarıyla birlikte yükler.</summary>
    Task<StockDocument?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    void Add(StockDocument document);
}

public interface IStockBalanceRepository
{
    Task<IReadOnlyList<StockBalance>> GetAsync(
        IEnumerable<(Guid ProductId, Guid WarehouseId)> keys,
        CancellationToken cancellationToken = default);

    /// <summary>Ürünün tüm depolardaki bakiyelerini (değişiklik takibiyle) yükler.</summary>
    Task<IReadOnlyList<StockBalance>> GetByProductAsync(Guid productId, CancellationToken cancellationToken = default);

    Task<bool> HasStockInWarehouseAsync(Guid warehouseId, CancellationToken cancellationToken = default);
    Task<bool> HasStockForProductAsync(Guid productId, CancellationToken cancellationToken = default);
    void AddRange(IEnumerable<StockBalance> balances);
}

public interface IStockMovementRepository
{
    Task<IReadOnlyList<StockMovement>> GetByDocumentIdAsync(Guid documentId, CancellationToken cancellationToken = default);
    void AddRange(IEnumerable<StockMovement> movements);
}
