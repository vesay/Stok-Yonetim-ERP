using System.Net;
using StokYonetim.Application.Features.Alerts;
using StokYonetim.Domain.Inventory;

namespace StokYonetim.Api.IntegrationTests;

public sealed class StockFlowTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly TestApi _api = new(factory.CreateClientAsync().GetAwaiter().GetResult());

    [Fact]
    public async Task Receipt_and_issue_update_balance_with_weighted_average()
    {
        var wh = await _api.CreateWarehouseAsync("F1");
        var product = await _api.CreateProductAsync("F1-URUN");

        await _api.ReceiveAsync(wh, product, 10, 100m);
        await _api.ReceiveAsync(wh, product, 10, 200m);

        var issue = await _api.CreateDocumentAsync(StockDocumentType.Issue, wh, null, (product, 5, null));
        await _api.ApproveAsync(issue).EnsureOk();

        var balance = await _api.GetBalanceAsync(product, wh);
        balance!.Quantity.Should().Be(15);
        balance.AverageCost.Should().Be(150m);
        balance.TotalValue.Should().Be(2250m);
    }

    [Fact]
    public async Task Issue_with_insufficient_stock_returns_422()
    {
        var wh = await _api.CreateWarehouseAsync("F2");
        var product = await _api.CreateProductAsync("F2-URUN");
        var issue = await _api.CreateDocumentAsync(StockDocumentType.Issue, wh, null, (product, 1, null));

        var response = await _api.ApproveAsync(issue);

        response.StatusCode.Should().Be(HttpStatusCode.UnprocessableEntity);
        (await _api.GetDocumentAsync(issue)).Status.Should().Be(StockDocumentStatus.Draft);
    }

    [Fact]
    public async Task Cancelling_approved_document_reverses_stock()
    {
        var wh = await _api.CreateWarehouseAsync("F3");
        var product = await _api.CreateProductAsync("F3-URUN");
        var receipt = await _api.ReceiveAsync(wh, product, 8, 10m);

        await _api.CancelAsync(receipt).EnsureOk();

        (await _api.GetBalanceAsync(product, wh))!.Quantity.Should().Be(0);
        (await _api.GetDocumentAsync(receipt)).Status.Should().Be(StockDocumentStatus.Cancelled);
    }

    [Fact]
    public async Task Receipt_with_later_movements_cannot_be_cancelled()
    {
        var wh = await _api.CreateWarehouseAsync("F3B");
        var product = await _api.CreateProductAsync("F3B-URUN");
        var receipt = await _api.ReceiveAsync(wh, product, 10, 100m);
        await _api.ReceiveAsync(wh, product, 10, 300m);

        var response = await _api.CancelAsync(receipt);

        response.StatusCode.Should().Be(HttpStatusCode.UnprocessableEntity);
        (await response.Content.ReadAsStringAsync()).Should().Contain("StockDocument.LaterMovementsExist");
        (await _api.GetBalanceAsync(product, wh))!.AverageCost.Should().Be(200m);
    }

    [Fact]
    public async Task Transfer_moves_stock_between_warehouses()
    {
        var source = await _api.CreateWarehouseAsync("F4A");
        var target = await _api.CreateWarehouseAsync("F4B");
        var product = await _api.CreateProductAsync("F4-URUN");
        await _api.ReceiveAsync(source, product, 10, 30m);

        var transfer = await _api.CreateDocumentAsync(StockDocumentType.Transfer, source, target, (product, 4, null));
        await _api.ApproveAsync(transfer).EnsureOk();

        (await _api.GetBalanceAsync(product, source))!.Quantity.Should().Be(6);
        var targetBalance = await _api.GetBalanceAsync(product, target);
        targetBalance!.Quantity.Should().Be(4);
        targetBalance.AverageCost.Should().Be(30m);
    }

    [Fact]
    public async Task Count_document_adjusts_to_counted_quantity()
    {
        var wh = await _api.CreateWarehouseAsync("F5");
        var product = await _api.CreateProductAsync("F5-URUN");
        await _api.ReceiveAsync(wh, product, 10, 5m);

        var count = await _api.CreateDocumentAsync(StockDocumentType.Count, wh, null, (product, 7, null));
        await _api.ApproveAsync(count).EnsureOk();

        (await _api.GetBalanceAsync(product, wh))!.Quantity.Should().Be(7);
    }

    [Fact]
    public async Task Count_ignores_movements_between_counting_and_approval()
    {
        var wh = await _api.CreateWarehouseAsync("F5B");
        var product = await _api.CreateProductAsync("F5B-URUN");
        await _api.ReceiveAsync(wh, product, 10, 5m);

        var count = await _api.CreateDocumentAsync(StockDocumentType.Count, wh, null, (product, 8, null));
        (await _api.GetDocumentAsync(count)).Lines.Single().SystemQuantity.Should().Be(10);

        var issue = await _api.CreateDocumentAsync(StockDocumentType.Issue, wh, null, (product, 3, null));
        await _api.ApproveAsync(issue).EnsureOk();
        await _api.ApproveAsync(count).EnsureOk();

        (await _api.GetBalanceAsync(product, wh))!.Quantity.Should().Be(5);
    }

    [Fact]
    public async Task Low_stock_creates_alert_through_outbox()
    {
        var wh = await _api.CreateWarehouseAsync("F6");
        var product = await _api.CreateProductAsync("F6-URUN", minimum: 5);
        await _api.ReceiveAsync(wh, product, 10, 1m);

        var issue = await _api.CreateDocumentAsync(StockDocumentType.Issue, wh, null, (product, 6, null));
        await _api.ApproveAsync(issue).EnsureOk();
        await factory.ProcessOutboxAsync();

        var alerts = (await _api.Client.GetJson<StokYonetim.Application.Common.PagedResult<StockAlertDto>>("/api/stock-alerts")).Items;
        alerts.Should().Contain(a => a.ProductId == product && a.WarehouseId == wh && a.Quantity == 4);
    }

    [Fact]
    public async Task Backdated_document_movements_are_reported_on_document_date()
    {
        var wh = await _api.CreateWarehouseAsync("F7");
        var product = await _api.CreateProductAsync("F7-URUN");
        var body = new
        {
            type = "Receipt", warehouseId = wh, documentDate = "2025-03-01",
            lines = new[] { new { productId = product, quantity = 2m, unitCost = (decimal?)3m } }
        };
        var id = (await (await _api.Client.PostJson("/api/stock-documents", body)).ReadAsync<StokYonetim.Api.Controllers.IdResponse>()).Id;
        await _api.ApproveAsync(id).EnsureOk();

        var march = await _api.Client.GetJson<StokYonetim.Application.Common.PagedResult<StokYonetim.Application.Features.Stock.StockMovementDto>>(
            $"/api/stock/movements?productId={product}&from=2025-03-01&to=2025-03-01");
        march.Items.Should().ContainSingle().Which.DocumentDate.Should().Be(new DateTime(2025, 3, 1));

        var today = await _api.Client.GetJson<StokYonetim.Application.Common.PagedResult<StokYonetim.Application.Features.Stock.StockMovementDto>>(
            $"/api/stock/movements?productId={product}&from={DateTime.UtcNow:yyyy-MM-dd}");
        today.Items.Should().BeEmpty();
    }

    [Fact]
    public async Task Future_document_date_is_rejected()
    {
        var wh = await _api.CreateWarehouseAsync("F8");
        var response = await _api.Client.PostJson("/api/stock-documents",
            new { type = "Issue", warehouseId = wh, documentDate = DateTime.UtcNow.AddDays(10).ToString("yyyy-MM-dd") });
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task Raising_minimum_level_creates_alert_without_movement()
    {
        var wh = await _api.CreateWarehouseAsync("F9");
        var category = await _api.CreateCategoryAsync("F9-Kat");
        var product = await _api.CreateProductAsync("F9-URUN", categoryId: category);
        await _api.ReceiveAsync(wh, product, 3, 1m);

        await _api.Client.PutJson($"/api/products/{product}", new
        {
            name = "Ürün F9", categoryId = category, unit = "Piece", vatRate = 20, minimumStockLevel = 10
        }).EnsureOk();
        await factory.ProcessOutboxAsync();

        var alerts = (await _api.Client.GetJson<StokYonetim.Application.Common.PagedResult<StockAlertDto>>("/api/stock-alerts")).Items;
        alerts.Should().Contain(a => a.ProductId == product && a.MinimumStockLevel == 10);
    }

    [Fact]
    public async Task Validation_errors_return_400_problem_details()
    {
        var response = await _api.Client.PostJson("/api/products", new { sku = "", name = "" });
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        response.Content.Headers.ContentType!.MediaType.Should().Be("application/problem+json");
    }

    [Fact]
    public async Task Health_endpoint_is_up()
    {
        var response = await _api.Client.GetAsync("/health");
        response.StatusCode.Should().Be(HttpStatusCode.OK);
    }
}
