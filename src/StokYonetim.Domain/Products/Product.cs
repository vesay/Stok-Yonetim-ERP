using StokYonetim.Domain.Common;

namespace StokYonetim.Domain.Products;

public sealed class Product : SoftDeletableAggregateRoot<Guid>
{
    public const int NameMaxLength = 200;
    public const int DescriptionMaxLength = 1000;
    public static readonly decimal[] CommonVatRates = [0m, 1m, 10m, 20m];

    public Sku Sku { get; private set; } = null!;
    public string Name { get; private set; } = null!;
    public string? Description { get; private set; }
    public string? Barcode { get; private set; }
    public Guid CategoryId { get; private set; }
    public UnitOfMeasure Unit { get; private set; }

    /// <summary>KDV oranı (yüzde). Örn: 20 = %20.</summary>
    public decimal VatRate { get; private set; }

    /// <summary>Kritik stok seviyesi. Bir depodaki stok bu seviyeye inerse uyarı üretilir. 0 = takip yok.</summary>
    public decimal MinimumStockLevel { get; private set; }

    public bool IsActive { get; private set; }

    private Product() { }

    public static Product Create(
        string sku,
        string name,
        Guid categoryId,
        UnitOfMeasure unit,
        decimal vatRate,
        decimal minimumStockLevel = 0,
        string? description = null,
        string? barcode = null)
    {
        var product = new Product
        {
            Id = Guid.NewGuid(),
            Sku = Sku.Create(sku),
            IsActive = true
        };

        product.Update(name, description, barcode, categoryId, unit, vatRate, minimumStockLevel);
        return product;
    }

    public void Update(
        string name,
        string? description,
        string? barcode,
        Guid categoryId,
        UnitOfMeasure unit,
        decimal vatRate,
        decimal minimumStockLevel)
    {
        Name = Guard.NotEmpty(name, ProductErrors.InvalidName, "Ürün adı boş olamaz.", NameMaxLength);
        Description = Guard.Optional(description, DescriptionMaxLength, ProductErrors.InvalidDescription,
            $"Ürün açıklaması en fazla {DescriptionMaxLength} karakter olabilir.");
        Barcode = ValidateBarcode(barcode);
        CategoryId = Guard.NotEmpty(categoryId, ProductErrors.InvalidCategory, "Ürün bir kategoriye bağlı olmalıdır.");

        if (!Enum.IsDefined(unit))
            throw new DomainException(ProductErrors.InvalidUnit, "Geçersiz ölçü birimi.");
        Unit = unit;

        if (vatRate is < 0 or > 100)
            throw new DomainException(ProductErrors.InvalidVatRate, "KDV oranı 0 ile 100 arasında olmalıdır.");
        VatRate = vatRate;

        if (minimumStockLevel < 0)
            throw new DomainException(ProductErrors.InvalidMinimumStock, "Kritik stok seviyesi negatif olamaz.");
        MinimumStockLevel = minimumStockLevel;
    }

    public void Activate() => IsActive = true;

    public void Deactivate() => IsActive = false;

    /// <summary>KDV dahil fiyatı hesaplar.</summary>
    public decimal CalculatePriceWithVat(decimal netPrice) =>
        Math.Round(netPrice * (1 + VatRate / 100m), 2, MidpointRounding.AwayFromZero);

    private static string? ValidateBarcode(string? barcode)
    {
        if (string.IsNullOrWhiteSpace(barcode))
            return null;

        var trimmed = barcode.Trim();
        if (trimmed.Length is < 8 or > 14 || !trimmed.All(char.IsAsciiDigit))
            throw new DomainException(ProductErrors.InvalidBarcode, "Barkod 8-14 haneli ve yalnızca rakamlardan oluşmalıdır.");

        return trimmed;
    }
}

public static class ProductErrors
{
    public const string InvalidSku = "Product.InvalidSku";
    public const string InvalidName = "Product.InvalidName";
    public const string InvalidDescription = "Product.InvalidDescription";
    public const string InvalidBarcode = "Product.InvalidBarcode";
    public const string InvalidCategory = "Product.InvalidCategory";
    public const string InvalidUnit = "Product.InvalidUnit";
    public const string InvalidVatRate = "Product.InvalidVatRate";
    public const string InvalidMinimumStock = "Product.InvalidMinimumStock";
}
