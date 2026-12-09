using StokYonetim.Api.Controllers;
using StokYonetim.Application.Features.Stock;
using StokYonetim.Application.Features.StockDocuments;
using StokYonetim.Domain.Inventory;

namespace StokYonetim.Api.IntegrationTests;

/// <summary>Testlerde sık kullanılan API çağrıları.</summary>
public sealed class TestApi(HttpClient client)
{
    public HttpClient Client { get; } = client;

    public async Task<Guid> CreateCategoryAsync(string name = "Genel") =>
        (await (await Client.PostJson("/api/categories", new { name })).ReadAsync<IdResponse>()).Id;

    public async Task<Guid> CreateWarehouseAsync(string code) =>
        (await (await Client.PostJson("/api/warehouses", new { code, name = $"Depo {code}" })).ReadAsync<IdResponse>()).Id;

    public async Task<Guid> CreateProductAsync(string sku, decimal minimum = 0, Guid? categoryId = null)
    {
        var category = categoryId ?? await CreateCategoryAsync($"Kategori {sku}");
        var body = new { sku, name = $"Ürün {sku}", categoryId = category, unit = "Piece", vatRate = 20, minimumStockLevel = minimum };
        return (await (await Client.PostJson("/api/products", body)).ReadAsync<IdResponse>()).Id;
    }

    public async Task<Guid> CreateDocumentAsync(StockDocumentType type, Guid warehouseId, Guid? destinationId,
        params (Guid ProductId, decimal Quantity, decimal? UnitCost)[] lines)
    {
        var body = new
        {
            type = type.ToString(),
            warehouseId,
            destinationWarehouseId = destinationId,
            lines = lines.Select(l => new { productId = l.ProductId, quantity = l.Quantity, unitCost = l.UnitCost }).ToArray()
        };
        return (await (await Client.PostJson("/api/stock-documents", body)).ReadAsync<IdResponse>()).Id;
    }

    public Task<HttpResponseMessage> ApproveAsync(Guid documentId) =>
        Client.PostAsync($"/api/stock-documents/{documentId}/approve", null);

    public Task<HttpResponseMessage> CancelAsync(Guid documentId, string reason = "Test iptali") =>
        Client.PostJson($"/api/stock-documents/{documentId}/cancel", new { reason });

    public async Task<Guid> ReceiveAsync(Guid warehouseId, Guid productId, decimal quantity, decimal unitCost)
    {
        var id = await CreateDocumentAsync(StockDocumentType.Receipt, warehouseId, null, (productId, quantity, unitCost));
        await ApproveAsync(id).EnsureOk();
        return id;
    }

    public async Task<StockBalanceDto?> GetBalanceAsync(Guid productId, Guid warehouseId)
    {
        var report = await Client.GetJson<StockBalanceReportDto>($"/api/stock/balances?productId={productId}&warehouseId={warehouseId}");
        return report.Items.SingleOrDefault();
    }

    public Task<StockDocumentDto> GetDocumentAsync(Guid id) => Client.GetJson<StockDocumentDto>($"/api/stock-documents/{id}");
}
