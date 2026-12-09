using StokYonetim.Domain.Common;
using StokYonetim.Domain.Inventory;

namespace StokYonetim.Domain.Tests;

public class StockPostingServiceTests
{
    private readonly StockPostingService _service = new();

    [Fact]
    public void Approving_a_receipt_increases_stock_and_creates_movement()
    {
        var product = TestData.NewProduct();
        var wh = TestData.NewWarehouse();
        var doc = TestData.NewDocument(StockDocumentType.Receipt, wh);
        doc.AddLine(product.Id, 10, 25m);
        var ctx = TestData.Context([product], [wh]);

        var movements = _service.Approve(doc, ctx, TestData.Now);

        doc.Status.Should().Be(StockDocumentStatus.Approved);
        ctx.NewBalances.Should().ContainSingle().Which.Quantity.Should().Be(10);
        movements.Should().ContainSingle();
        movements[0].Direction.Should().Be(MovementDirection.In);
        movements[0].TotalCost.Should().Be(250m);
    }

    [Fact]
    public void Issue_with_insufficient_stock_fails()
    {
        var product = TestData.NewProduct();
        var wh = TestData.NewWarehouse();
        var doc = TestData.NewDocument(StockDocumentType.Issue, wh);
        doc.AddLine(product.Id, 1);

        _service.Invoking(s => s.Approve(doc, TestData.Context([product], [wh]), TestData.Now))
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.InsufficientStock);
        doc.Status.Should().Be(StockDocumentStatus.Draft);
    }

    [Fact]
    public void Transfer_moves_stock_with_source_average_cost()
    {
        var product = TestData.NewProduct();
        var source = TestData.NewWarehouse("SRC");
        var target = TestData.NewWarehouse("DST");
        var sourceBalance = StockBalance.Create(product.Id, source.Id);
        sourceBalance.Increase(10, 40m, TestData.Now);

        var doc = TestData.NewDocument(StockDocumentType.Transfer, source, target);
        doc.AddLine(product.Id, 4);
        var ctx = TestData.Context([product], [source, target], [sourceBalance]);

        var movements = _service.Approve(doc, ctx, TestData.Now);

        sourceBalance.Quantity.Should().Be(6);
        var targetBalance = ctx.NewBalances.Should().ContainSingle().Subject;
        targetBalance.Quantity.Should().Be(4);
        targetBalance.AverageCost.Should().Be(40m);
        movements.Should().HaveCount(2);
    }

    [Fact]
    public void Inactive_warehouse_or_product_blocks_approval()
    {
        var product = TestData.NewProduct();
        var wh = TestData.NewWarehouse();
        var doc = TestData.NewDocument(StockDocumentType.Receipt, wh);
        doc.AddLine(product.Id, 1, 1m);

        wh.Deactivate();
        _service.Invoking(s => s.Approve(doc, TestData.Context([product], [wh]), TestData.Now))
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.WarehouseInactive);

        wh.Activate();
        product.Deactivate();
        _service.Invoking(s => s.Approve(doc, TestData.Context([product], [wh]), TestData.Now))
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.ProductInactive);
    }

    [Fact]
    public void Cancelling_an_approved_receipt_reverses_stock()
    {
        var product = TestData.NewProduct();
        var wh = TestData.NewWarehouse();
        var doc = TestData.NewDocument(StockDocumentType.Receipt, wh);
        doc.AddLine(product.Id, 10, 5m);
        var ctx = TestData.Context([product], [wh]);
        var original = _service.Approve(doc, ctx, TestData.Now);
        var balance = ctx.NewBalances.Single();

        var reversals = _service.Cancel(doc, "Hatalı giriş", original,
            TestData.Context([product], [wh], [balance]), TestData.Now.AddMinutes(1));

        doc.Status.Should().Be(StockDocumentStatus.Cancelled);
        balance.Quantity.Should().Be(0);
        reversals.Should().ContainSingle().Which.IsReversal.Should().BeTrue();
    }

    [Fact]
    public void Cancelling_a_draft_creates_no_movements()
    {
        var doc = TestData.NewDocument(StockDocumentType.Issue, TestData.NewWarehouse());

        var reversals = _service.Cancel(doc, "Vazgeçildi", [], TestData.Context([], []), TestData.Now);

        reversals.Should().BeEmpty();
        doc.Status.Should().Be(StockDocumentStatus.Cancelled);
    }

    [Fact]
    public void Cancelled_document_cannot_be_cancelled_again()
    {
        var doc = TestData.NewDocument(StockDocumentType.Issue, TestData.NewWarehouse());
        _service.Cancel(doc, "x", [], TestData.Context([], []), TestData.Now);

        _service.Invoking(s => s.Cancel(doc, "x", [], TestData.Context([], []), TestData.Now))
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.AlreadyCancelled);
    }

    [Fact]
    public void Count_uses_snapshot_taken_when_counted_not_balance_at_approval()
    {
        var product = TestData.NewProduct();
        var wh = TestData.NewWarehouse();
        var balance = StockBalance.Create(product.Id, wh.Id);
        balance.Increase(10, 5m, TestData.Now);

        // Sayım: sistemde 10 varken 8 sayıldı (2 eksik).
        var count = TestData.NewDocument(StockDocumentType.Count, wh);
        count.AddLine(product.Id, 8, systemQuantity: 10);

        // Sayım ile onay arasında 3 adet satıldı.
        balance.Decrease(3, TestData.Now);

        _service.Approve(count, TestData.Context([product], [wh], [balance]), TestData.Now);

        // Doğru sonuç: 10 - 3 - 2 = 5. (Eski davranış stoku 8'e çekip satışı yok sayardı.)
        balance.Quantity.Should().Be(5);
    }

    [Fact]
    public void Count_without_snapshot_falls_back_to_current_balance()
    {
        var product = TestData.NewProduct();
        var wh = TestData.NewWarehouse();
        var balance = StockBalance.Create(product.Id, wh.Id);
        balance.Increase(10, 5m, TestData.Now);

        var count = TestData.NewDocument(StockDocumentType.Count, wh);
        count.AddLine(product.Id, 12);
        _service.Approve(count, TestData.Context([product], [wh], [balance]), TestData.Now);

        balance.Quantity.Should().Be(12);
        balance.AverageCost.Should().Be(5m);
    }

    [Fact]
    public void Receipt_cannot_be_cancelled_after_later_movements_on_same_balance()
    {
        var product = TestData.NewProduct();
        var wh = TestData.NewWarehouse();

        var receipt = TestData.NewDocument(StockDocumentType.Receipt, wh);
        receipt.AddLine(product.Id, 10, 100m);
        var ctx = TestData.Context([product], [wh]);
        var original = _service.Approve(receipt, ctx, TestData.Now);
        var balance = ctx.NewBalances.Single();

        var second = TestData.NewDocument(StockDocumentType.Receipt, wh);
        second.AddLine(product.Id, 10, 300m);
        _service.Approve(second, TestData.Context([product], [wh], [balance]), TestData.Now.AddHours(1));

        _service.Invoking(s => s.Cancel(receipt, "geç iptal", original,
                TestData.Context([product], [wh], [balance]), TestData.Now.AddHours(2)))
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.LaterMovementsExist);

        receipt.Status.Should().Be(StockDocumentStatus.Approved);
        balance.Quantity.Should().Be(20);
        balance.AverageCost.Should().Be(200m);
    }

    [Fact]
    public void Latest_receipt_cancellation_restores_exact_previous_cost()
    {
        var product = TestData.NewProduct();
        var wh = TestData.NewWarehouse();
        var balance = StockBalance.Create(product.Id, wh.Id);
        balance.Increase(3, 10m, TestData.Now);

        var receipt = TestData.NewDocument(StockDocumentType.Receipt, wh);
        receipt.AddLine(product.Id, 7, 13.3333m);
        var original = _service.Approve(receipt, TestData.Context([product], [wh], [balance]), TestData.Now.AddHours(1));

        _service.Cancel(receipt, "iptal", original, TestData.Context([product], [wh], [balance]), TestData.Now.AddHours(2));

        balance.Quantity.Should().Be(3);
        balance.AverageCost.Should().BeApproximately(10m, 0.001m);
    }
}
