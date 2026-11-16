using StokYonetim.Domain.Common;
using StokYonetim.Domain.Products;
using StokYonetim.Domain.Warehouses;

namespace StokYonetim.Domain.Inventory;

/// <summary>
/// Stok kaydı (posting) sırasında ihtiyaç duyulan ürün, depo ve bakiye nesnelerini bir arada tutar.
/// Var olmayan bakiyeler talep edildiğinde oluşturulur ve <see cref="NewBalances"/> içinde raporlanır.
/// </summary>
public sealed class PostingContext
{
    private readonly Dictionary<Guid, Product> _products;
    private readonly Dictionary<Guid, Warehouse> _warehouses;
    private readonly Dictionary<(Guid ProductId, Guid WarehouseId), StockBalance> _balances;
    private readonly List<StockBalance> _newBalances = new();

    public PostingContext(
        IEnumerable<Product> products,
        IEnumerable<Warehouse> warehouses,
        IEnumerable<StockBalance> existingBalances)
    {
        _products = products.ToDictionary(p => p.Id);
        _warehouses = warehouses.ToDictionary(w => w.Id);
        _balances = existingBalances.ToDictionary(b => (b.ProductId, b.WarehouseId));
    }

    /// <summary>Bu işlem sırasında ilk kez oluşturulan bakiyeler (kalıcılaştırılmaları gerekir).</summary>
    public IReadOnlyList<StockBalance> NewBalances => _newBalances;

    public Product GetProduct(Guid productId) =>
        _products.TryGetValue(productId, out var product)
            ? product
            : throw new DomainException(InventoryErrors.ProductNotFound, $"Ürün bulunamadı: {productId}");

    public Product? FindProduct(Guid productId) => _products.GetValueOrDefault(productId);

    public Warehouse GetWarehouse(Guid warehouseId) =>
        _warehouses.TryGetValue(warehouseId, out var warehouse)
            ? warehouse
            : throw new DomainException(InventoryErrors.WarehouseNotFound, $"Depo bulunamadı: {warehouseId}");

    public StockBalance GetOrCreateBalance(Guid productId, Guid warehouseId)
    {
        if (_balances.TryGetValue((productId, warehouseId), out var balance))
            return balance;

        balance = StockBalance.Create(productId, warehouseId);
        _balances.Add((productId, warehouseId), balance);
        _newBalances.Add(balance);
        return balance;
    }
}
