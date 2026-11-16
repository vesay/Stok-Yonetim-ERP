namespace StokYonetim.Domain.Products;

public interface IProductRepository
{
    Task<Product?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<Product>> GetByIdsAsync(IEnumerable<Guid> ids, CancellationToken cancellationToken = default);
    Task<bool> ExistsAsync(Guid id, CancellationToken cancellationToken = default);
    Task<bool> SkuExistsAsync(Sku sku, Guid? excludeId = null, CancellationToken cancellationToken = default);
    Task<bool> BarcodeExistsAsync(string barcode, Guid? excludeId = null, CancellationToken cancellationToken = default);
    Task<bool> AnyInCategoryAsync(Guid categoryId, CancellationToken cancellationToken = default);
    void Add(Product product);

    /// <summary>Kaydı siler (altyapı tarafından soft delete'e çevrilir).</summary>
    void Remove(Product product);
}
