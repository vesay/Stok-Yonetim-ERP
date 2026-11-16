namespace StokYonetim.Domain.Categories;

public interface ICategoryRepository
{
    Task<Category?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<bool> ExistsAsync(Guid id, CancellationToken cancellationToken = default);
    Task<bool> NameExistsAsync(string name, Guid? parentId, Guid? excludeId = null, CancellationToken cancellationToken = default);
    Task<bool> HasChildrenAsync(Guid id, CancellationToken cancellationToken = default);

    /// <summary>Verilen kategoriden köke kadar olan zinciri (kendisi dahil) döndürür; döngü kontrolü için kullanılır.</summary>
    Task<IReadOnlyList<Guid>> GetAncestorIdsAsync(Guid id, CancellationToken cancellationToken = default);

    void Add(Category category);

    /// <summary>Kaydı siler (altyapı tarafından soft delete'e çevrilir).</summary>
    void Remove(Category category);
}
