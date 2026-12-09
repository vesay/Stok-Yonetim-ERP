using StokYonetim.Domain.Common;
using StokYonetim.Domain.Inventory;

namespace StokYonetim.Domain.Tests;

public class StockDocumentTests
{
    [Fact]
    public void New_document_is_draft()
    {
        var doc = TestData.NewDocument(StockDocumentType.Issue, TestData.NewWarehouse());
        doc.Status.Should().Be(StockDocumentStatus.Draft);
    }

    [Fact]
    public void Transfer_requires_a_different_destination()
    {
        var wh = TestData.NewWarehouse();

        FluentActions.Invoking(() => StockDocument.Create("TRF-1", StockDocumentType.Transfer, wh.Id, null, TestData.Now))
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.DestinationRequired);

        FluentActions.Invoking(() => StockDocument.Create("TRF-1", StockDocumentType.Transfer, wh.Id, wh.Id, TestData.Now))
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.SameWarehouseTransfer);
    }

    [Fact]
    public void Destination_is_only_allowed_for_transfers()
    {
        FluentActions.Invoking(() => StockDocument.Create("GRS-1", StockDocumentType.Receipt, Guid.NewGuid(), Guid.NewGuid(), TestData.Now))
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.DestinationNotAllowed);
    }

    [Fact]
    public void Receipt_line_requires_unit_cost()
    {
        var doc = TestData.NewDocument(StockDocumentType.Receipt, TestData.NewWarehouse());

        doc.Invoking(d => d.AddLine(Guid.NewGuid(), 5, null))
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.UnitCostRequired);
    }

    [Fact]
    public void Same_product_cannot_be_added_twice()
    {
        var doc = TestData.NewDocument(StockDocumentType.Issue, TestData.NewWarehouse());
        var productId = Guid.NewGuid();
        doc.AddLine(productId, 1);

        doc.Invoking(d => d.AddLine(productId, 2))
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.DuplicateProduct);
    }

    [Fact]
    public void Count_line_allows_zero_but_other_types_do_not()
    {
        var count = TestData.NewDocument(StockDocumentType.Count, TestData.NewWarehouse());
        count.AddLine(Guid.NewGuid(), 0).Quantity.Should().Be(0);

        var issue = TestData.NewDocument(StockDocumentType.Issue, TestData.NewWarehouse());
        issue.Invoking(d => d.AddLine(Guid.NewGuid(), 0))
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.InvalidQuantity);
    }

    [Fact]
    public void Document_without_lines_cannot_be_approved()
    {
        var doc = TestData.NewDocument(StockDocumentType.Issue, TestData.NewWarehouse());
        doc.Invoking(d => d.EnsureCanBeApproved())
            .Should().Throw<DomainException>().Which.Code.Should().Be(InventoryErrors.NoLines);
    }

    [Fact]
    public void Line_can_be_updated_and_removed_while_draft()
    {
        var doc = TestData.NewDocument(StockDocumentType.Receipt, TestData.NewWarehouse());
        var line = doc.AddLine(Guid.NewGuid(), 1, 10m);

        doc.UpdateLine(line.Id, 3, 12m);
        line.Quantity.Should().Be(3);
        line.UnitCost.Should().Be(12m);

        doc.RemoveLine(line.Id);
        doc.Lines.Should().BeEmpty();
    }
}
