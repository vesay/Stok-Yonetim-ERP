using StokYonetim.Application.Common;
using StokYonetim.Application.Features.Stock;

namespace StokYonetim.Api.IntegrationTests;

public sealed class ReportTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly TestApi _api = new(factory.CreateClientAsync().GetAwaiter().GetResult());

    [Fact]
    public async Task Balances_are_paged_filtered_on_server_and_totals_cover_all_rows()
    {
        var wh = await _api.CreateWarehouseAsync("R1");
        var category = await _api.CreateCategoryAsync("R1-Kat");
        for (var i = 1; i <= 5; i++)
        {
            var product = await _api.CreateProductAsync($"R1-URUN-{i}", minimum: 3, categoryId: category);
            await _api.ReceiveAsync(wh, product, i, 10m); // 1..5 adet, her biri 10 TL
        }

        var page1 = await _api.Client.GetJson<StockBalanceReportDto>($"/api/stock/balances?warehouseId={wh}&page=1&pageSize=2");
        page1.Items.Should().HaveCount(2);
        page1.TotalCount.Should().Be(5);
        page1.TotalQuantity.Should().Be(15);
        page1.TotalValue.Should().Be(150m);

        var page3 = await _api.Client.GetJson<StockBalanceReportDto>($"/api/stock/balances?warehouseId={wh}&page=3&pageSize=2");
        page3.Items.Should().ContainSingle();

        var below = await _api.Client.GetJson<StockBalanceReportDto>($"/api/stock/balances?warehouseId={wh}&onlyBelowMinimum=true");
        below.TotalCount.Should().Be(3); // 1, 2, 3 adet <= 3
        below.Items.Should().OnlyContain(i => i.IsBelowMinimum);

        var search = await _api.Client.GetJson<StockBalanceReportDto>($"/api/stock/balances?warehouseId={wh}&search=URUN-4");
        search.Items.Should().ContainSingle().Which.Quantity.Should().Be(4);
    }

    [Fact]
    public async Task Summary_groups_by_warehouse()
    {
        var a = await _api.CreateWarehouseAsync("R2A");
        var b = await _api.CreateWarehouseAsync("R2B");
        var product = await _api.CreateProductAsync("R2-URUN");
        await _api.ReceiveAsync(a, product, 2, 50m);
        await _api.ReceiveAsync(b, product, 1, 50m);

        var summary = await _api.Client.GetJson<StockSummaryDto>("/api/stock/summary");

        summary.Warehouses.Should().Contain(w => w.WarehouseId == a && w.TotalValue == 100m);
        summary.Warehouses.Should().Contain(w => w.WarehouseId == b && w.TotalValue == 50m);
    }

    [Fact]
    public async Task Alerts_are_paged()
    {
        var alerts = await _api.Client.GetJson<PagedResult<StokYonetim.Application.Features.Alerts.StockAlertDto>>("/api/stock-alerts?pageSize=1");
        alerts.PageSize.Should().Be(1);
    }
}
