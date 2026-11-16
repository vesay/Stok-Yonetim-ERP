using System.Text.RegularExpressions;
using StokYonetim.Domain.Common;

namespace StokYonetim.Domain.Products;

/// <summary>Stok kodu (Stock Keeping Unit). Büyük harfe çevrilerek saklanır.</summary>
public sealed partial record Sku
{
    public const int MaxLength = 50;

    public string Value { get; }

    private Sku(string value) => Value = value;

    public static Sku Create(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            throw new DomainException(ProductErrors.InvalidSku, "Stok kodu (SKU) boş olamaz.");

        var normalized = value.Trim().ToUpperInvariant();

        if (normalized.Length is < 2 or > MaxLength || !SkuRegex().IsMatch(normalized))
            throw new DomainException(ProductErrors.InvalidSku,
                $"Stok kodu 2-{MaxLength} karakter olmalı ve yalnızca harf, rakam, '-', '_' veya '.' içermelidir.");

        return new Sku(normalized);
    }

    public override string ToString() => Value;

    [GeneratedRegex("^[A-Z0-9._-]+$")]
    private static partial Regex SkuRegex();
}
