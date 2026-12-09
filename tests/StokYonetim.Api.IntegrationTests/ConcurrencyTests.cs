using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using StokYonetim.Domain.Inventory;
using StokYonetim.Infrastructure.Persistence;

namespace StokYonetim.Api.IntegrationTests;

public sealed class ConcurrencyTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly TestApi _api = new(factory.CreateClientAsync().GetAwaiter().GetResult());

    /// <summary>
    /// İki kullanıcı aynı taslak fişi aynı anda açar: biri iptal eder, diğeri onaylar.
    /// İkinci kaydetme reddedilmeli; aksi halde fiş "iptal" görünürken stok işlenmiş kalırdı.
    /// </summary>
    [Fact]
    public async Task Concurrent_cancel_and_approve_on_same_draft_is_rejected()
    {
        var wh = await _api.CreateWarehouseAsync("C1");
        var product = await _api.CreateProductAsync("C1-URUN");
        var docId = await _api.CreateDocumentAsync(StockDocumentType.Receipt, wh, null, (product, 5, 10m));

        await using var scopeA = factory.Services.CreateAsyncScope();
        await using var scopeB = factory.Services.CreateAsyncScope();
        var dbA = scopeA.ServiceProvider.GetRequiredService<AppDbContext>();
        var dbB = scopeB.ServiceProvider.GetRequiredService<AppDbContext>();

        var docA = await dbA.StockDocuments.Include(d => d.Lines).SingleAsync(d => d.Id == docId);
        var docB = await dbB.StockDocuments.Include(d => d.Lines).SingleAsync(d => d.Id == docId);

        // A: taslağı iptal eder ve kaydeder.
        new StockPostingService().Cancel(docA, "Vazgeçildi", [], new PostingContext([], [], []), DateTime.UtcNow);
        await dbA.SaveChangesAsync();

        // B: eski kopya üzerinden onaylamaya çalışır.
        var productEntity = await dbB.Products.SingleAsync(p => p.Id == product);
        var warehouseEntity = await dbB.Warehouses.SingleAsync(w => w.Id == wh);
        var ctx = new PostingContext([productEntity], [warehouseEntity], []);
        var movements = new StockPostingService().Approve(docB, ctx, DateTime.UtcNow);
        dbB.StockBalances.AddRange(ctx.NewBalances);
        dbB.StockMovements.AddRange(movements);

        await FluentActions.Invoking(() => dbB.SaveChangesAsync())
            .Should().ThrowAsync<DbUpdateConcurrencyException>();

        var final = await _api.GetDocumentAsync(docId);
        final.Status.Should().Be(StockDocumentStatus.Cancelled);
        (await _api.GetBalanceAsync(product, wh)).Should().BeNull("iptal edilen fiş stoka yansımamalı");
    }

    [Fact]
    public async Task Approving_twice_sequentially_is_rejected()
    {
        var wh = await _api.CreateWarehouseAsync("C2");
        var product = await _api.CreateProductAsync("C2-URUN");
        var docId = await _api.CreateDocumentAsync(StockDocumentType.Receipt, wh, null, (product, 5, 10m));

        await _api.ApproveAsync(docId).EnsureOk();
        var second = await _api.ApproveAsync(docId);

        second.StatusCode.Should().Be(System.Net.HttpStatusCode.UnprocessableEntity);
        (await _api.GetBalanceAsync(product, wh))!.Quantity.Should().Be(5);
    }
}
