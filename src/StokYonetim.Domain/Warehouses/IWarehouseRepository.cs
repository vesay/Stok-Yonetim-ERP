namespace StokYonetim.Domain.Warehouses;

public interface IWarehouseRepository
{
    Task<Warehouse?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<Warehouse>> GetByIdsAsync(IEnumerable<Guid> ids, CancellationToken cancellationToken = default);
    Task<bool> CodeExistsAsync(string code, CancellationToken cancellationToken = default);
    void Add(Warehouse warehouse);

    /// <summary>Kaydı siler (altyapı tarafından soft delete'e çevrilir).</summary>
    void Remove(Warehouse warehouse);
}
