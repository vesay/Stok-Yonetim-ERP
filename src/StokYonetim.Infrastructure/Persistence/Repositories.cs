using Microsoft.EntityFrameworkCore;
using StokYonetim.Domain.Alerts;
using StokYonetim.Domain.Categories;
using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Products;
using StokYonetim.Domain.Warehouses;

namespace StokYonetim.Infrastructure.Persistence;

internal sealed class CategoryRepository(AppDbContext db) : ICategoryRepository
{
    public Task<Category?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        db.Categories.FirstOrDefaultAsync(c => c.Id == id, cancellationToken);

    public Task<bool> ExistsAsync(Guid id, CancellationToken cancellationToken = default) =>
        db.Categories.AnyAsync(c => c.Id == id, cancellationToken);

    public Task<bool> NameExistsAsync(string name, Guid? parentId, Guid? excludeId = null, CancellationToken cancellationToken = default)
    {
        var normalized = name.Trim().ToLower();
        return db.Categories.AnyAsync(c =>
            c.ParentId == parentId &&
            c.Name.ToLower() == normalized &&
            (excludeId == null || c.Id != excludeId), cancellationToken);
    }

    public Task<bool> HasChildrenAsync(Guid id, CancellationToken cancellationToken = default) =>
        db.Categories.AnyAsync(c => c.ParentId == id, cancellationToken);

    public async Task<IReadOnlyList<Guid>> GetAncestorIdsAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var chain = new List<Guid>();
        Guid? current = id;

        while (current is { } currentId && !chain.Contains(currentId))
        {
            chain.Add(currentId);
            current = await db.Categories
                .Where(c => c.Id == currentId)
                .Select(c => c.ParentId)
                .FirstOrDefaultAsync(cancellationToken);
        }

        return chain;
    }

    public void Add(Category category) => db.Categories.Add(category);
    public void Remove(Category category) => db.Categories.Remove(category);
}

internal sealed class ProductRepository(AppDbContext db) : IProductRepository
{
    public Task<Product?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        db.Products.FirstOrDefaultAsync(p => p.Id == id, cancellationToken);

    public async Task<IReadOnlyList<Product>> GetByIdsAsync(IEnumerable<Guid> ids, CancellationToken cancellationToken = default)
    {
        var idList = ids.Distinct().ToList();
        if (idList.Count == 0)
            return Array.Empty<Product>();
        return await db.Products.Where(p => idList.Contains(p.Id)).ToListAsync(cancellationToken);
    }

    public Task<bool> ExistsAsync(Guid id, CancellationToken cancellationToken = default) =>
        db.Products.AnyAsync(p => p.Id == id, cancellationToken);

    // Silinmiş ürünler de kontrol edilir: SKU üzerinde benzersiz indeks bulunur.
    public Task<bool> SkuExistsAsync(Sku sku, Guid? excludeId = null, CancellationToken cancellationToken = default) =>
        db.Products.IgnoreQueryFilters().AnyAsync(p =>
            p.Sku.Value == sku.Value && (excludeId == null || p.Id != excludeId), cancellationToken);

    public Task<bool> BarcodeExistsAsync(string barcode, Guid? excludeId = null, CancellationToken cancellationToken = default) =>
        db.Products.AnyAsync(p => p.Barcode == barcode && (excludeId == null || p.Id != excludeId), cancellationToken);

    public Task<bool> AnyInCategoryAsync(Guid categoryId, CancellationToken cancellationToken = default) =>
        db.Products.AnyAsync(p => p.CategoryId == categoryId, cancellationToken);

    public void Add(Product product) => db.Products.Add(product);
    public void Remove(Product product) => db.Products.Remove(product);
}

internal sealed class WarehouseRepository(AppDbContext db) : IWarehouseRepository
{
    public Task<Warehouse?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        db.Warehouses.FirstOrDefaultAsync(w => w.Id == id, cancellationToken);

    public async Task<IReadOnlyList<Warehouse>> GetByIdsAsync(IEnumerable<Guid> ids, CancellationToken cancellationToken = default)
    {
        var idList = ids.Distinct().ToList();
        if (idList.Count == 0)
            return Array.Empty<Warehouse>();
        return await db.Warehouses.Where(w => idList.Contains(w.Id)).ToListAsync(cancellationToken);
    }

    // Silinmiş depolar da kontrol edilir: depo kodu üzerinde benzersiz indeks bulunur.
    public Task<bool> CodeExistsAsync(string code, CancellationToken cancellationToken = default) =>
        db.Warehouses.IgnoreQueryFilters().AnyAsync(w => w.Code == code, cancellationToken);

    public void Add(Warehouse warehouse) => db.Warehouses.Add(warehouse);
    public void Remove(Warehouse warehouse) => db.Warehouses.Remove(warehouse);
}

internal sealed class StockDocumentRepository(AppDbContext db) : IStockDocumentRepository
{
    public Task<StockDocument?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        db.StockDocuments.Include(d => d.Lines).FirstOrDefaultAsync(d => d.Id == id, cancellationToken);

    public void Add(StockDocument document) => db.StockDocuments.Add(document);
}

internal sealed class StockBalanceRepository(AppDbContext db) : IStockBalanceRepository
{
    public async Task<IReadOnlyList<StockBalance>> GetAsync(
        IEnumerable<(Guid ProductId, Guid WarehouseId)> keys, CancellationToken cancellationToken = default)
    {
        var keySet = keys.ToHashSet();
        if (keySet.Count == 0)
            return Array.Empty<StockBalance>();

        var productIds = keySet.Select(k => k.ProductId).Distinct().ToList();
        var warehouseIds = keySet.Select(k => k.WarehouseId).Distinct().ToList();

        var candidates = await db.StockBalances
            .Where(b => productIds.Contains(b.ProductId) && warehouseIds.Contains(b.WarehouseId))
            .ToListAsync(cancellationToken);

        return candidates.Where(b => keySet.Contains((b.ProductId, b.WarehouseId))).ToList();
    }

    public async Task<IReadOnlyList<StockBalance>> GetByProductAsync(Guid productId, CancellationToken cancellationToken = default) =>
        await db.StockBalances.Where(b => b.ProductId == productId).ToListAsync(cancellationToken);

    public Task<bool> HasStockInWarehouseAsync(Guid warehouseId, CancellationToken cancellationToken = default) =>
        db.StockBalances.AnyAsync(b => b.WarehouseId == warehouseId && b.Quantity > 0m, cancellationToken);

    public Task<bool> HasStockForProductAsync(Guid productId, CancellationToken cancellationToken = default) =>
        db.StockBalances.AnyAsync(b => b.ProductId == productId && b.Quantity > 0m, cancellationToken);

    public void AddRange(IEnumerable<StockBalance> balances) => db.StockBalances.AddRange(balances);
}

internal sealed class StockMovementRepository(AppDbContext db) : IStockMovementRepository
{
    public async Task<IReadOnlyList<StockMovement>> GetByDocumentIdAsync(Guid documentId, CancellationToken cancellationToken = default) =>
        await db.StockMovements
            .Where(m => m.StockDocumentId == documentId)
            .OrderBy(m => m.Sequence)
            .ToListAsync(cancellationToken);

    public void AddRange(IEnumerable<StockMovement> movements) => db.StockMovements.AddRange(movements);
}

internal sealed class StockAlertRepository(AppDbContext db) : IStockAlertRepository
{
    public Task<StockAlert?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        db.StockAlerts.FirstOrDefaultAsync(a => a.Id == id, cancellationToken);

    public Task<bool> ExistsForEventAsync(Guid sourceEventId, CancellationToken cancellationToken = default) =>
        db.StockAlerts.AnyAsync(a => a.SourceEventId == sourceEventId, cancellationToken);

    public void Add(StockAlert alert) => db.StockAlerts.Add(alert);
}

internal sealed class UserRepository(AppDbContext db) : StokYonetim.Domain.Users.IUserRepository
{
    public Task<StokYonetim.Domain.Users.User?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default) =>
        db.Users.FirstOrDefaultAsync(u => u.Id == id, cancellationToken);

    public Task<StokYonetim.Domain.Users.User?> GetByUserNameAsync(string normalizedUserName, CancellationToken cancellationToken = default) =>
        db.Users.FirstOrDefaultAsync(u => u.UserName == normalizedUserName, cancellationToken);

    public Task<bool> AnyAsync(CancellationToken cancellationToken = default) => db.Users.AnyAsync(cancellationToken);

    public Task<int> CountActiveAdminsAsync(CancellationToken cancellationToken = default) =>
        db.Users.CountAsync(u => u.IsActive && u.Role == StokYonetim.Domain.Users.UserRole.Admin, cancellationToken);

    public void Add(StokYonetim.Domain.Users.User user) => db.Users.Add(user);
}
