using StokYonetim.Domain.Categories;
using StokYonetim.Domain.Common;
using StokYonetim.Domain.Products;
using StokYonetim.Domain.Warehouses;

namespace StokYonetim.Domain.Tests;

public class CatalogTests
{
    [Theory]
    [InlineData(" abc-1 ", "ABC-1")]
    [InlineData("x.y_z", "X.Y_Z")]
    public void Sku_is_normalized(string input, string expected) => Sku.Create(input).Value.Should().Be(expected);

    [Theory]
    [InlineData("")]
    [InlineData("a")]
    [InlineData("ÜRÜN 1")]
    public void Invalid_sku_is_rejected(string input) =>
        FluentActions.Invoking(() => Sku.Create(input)).Should().Throw<DomainException>();

    [Theory]
    [InlineData("1234567")]
    [InlineData("123456789012345")]
    [InlineData("12345abc")]
    public void Invalid_barcode_is_rejected(string barcode) =>
        FluentActions.Invoking(() => Product.Create("SKU-1", "Ad", Guid.NewGuid(), UnitOfMeasure.Piece, 20, barcode: barcode))
            .Should().Throw<DomainException>().Which.Code.Should().Be(ProductErrors.InvalidBarcode);

    [Fact]
    public void Price_with_vat_is_calculated()
    {
        var product = Product.Create("SKU-1", "Ad", Guid.NewGuid(), UnitOfMeasure.Piece, 20);
        product.CalculatePriceWithVat(100m).Should().Be(120m);
    }

    [Fact]
    public void Category_cannot_be_its_own_parent()
    {
        var category = Category.Create("Elektronik");
        category.Invoking(c => c.ChangeParent(category.Id))
            .Should().Throw<DomainException>().Which.Code.Should().Be(CategoryErrors.SelfParent);
    }

    [Fact]
    public void Warehouse_code_is_normalized_and_validated()
    {
        Warehouse.Create(" ist-01 ", "İstanbul").Code.Should().Be("IST-01");
        FluentActions.Invoking(() => Warehouse.Create("İST", "x")).Should().Throw<DomainException>();
    }
}
