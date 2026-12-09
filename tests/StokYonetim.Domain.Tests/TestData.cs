using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Products;
using StokYonetim.Domain.Warehouses;

namespace StokYonetim.Domain.Tests;

internal static class TestData
{
    public static readonly DateTime Now = new(2026, 1, 15, 10, 0, 0, DateTimeKind.Utc);

    public static Product NewProduct(string sku = "URUN-1", decimal minimum = 0) =>
        Product.Create(sku, "Test Ürünü", Guid.NewGuid(), UnitOfMeasure.Piece, 20m, minimum);

    public static Warehouse NewWarehouse(string code = "MRK") => Warehouse.Create(code, "Merkez Depo");

    public static StockDocument NewDocument(StockDocumentType type, Warehouse warehouse, Warehouse? destination = null) =>
        StockDocument.Create("FIS-" + Guid.NewGuid().ToString("N")[..10], type, warehouse.Id, destination?.Id, Now.Date);

    public static PostingContext Context(IEnumerable<Product> products, IEnumerable<Warehouse> warehouses,
        IEnumerable<StockBalance>? balances = null) =>
        new(products, warehouses, balances ?? []);
}
