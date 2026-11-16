using System.Globalization;
using Microsoft.EntityFrameworkCore;
using StokYonetim.Application.Abstractions;
using StokYonetim.Domain.Inventory;
using StokYonetim.Infrastructure.Persistence;

namespace StokYonetim.Infrastructure.Services;

/// <summary>
/// Fiş numarası: {ÖNEK}-{yyyyMMdd}-{sıra}. Örn: GRS-20261111-0001.
/// Önekler: GRS (giriş), CKS (çıkış), TRF (transfer), SAY (sayım).
/// Eşzamanlı çakışmalar DocumentNumber üzerindeki benzersiz indeks ile engellenir.
/// </summary>
internal sealed class DocumentNumberGenerator(AppDbContext db) : IDocumentNumberGenerator
{
    public async Task<string> NextAsync(StockDocumentType type, DateTime documentDate, CancellationToken cancellationToken = default)
    {
        var prefix = $"{GetPrefix(type)}-{documentDate:yyyyMMdd}-";

        var last = await db.StockDocuments
            .Where(d => d.DocumentNumber.StartsWith(prefix))
            .OrderByDescending(d => d.DocumentNumber)
            .Select(d => d.DocumentNumber)
            .FirstOrDefaultAsync(cancellationToken);

        var next = last is not null && int.TryParse(last[prefix.Length..], NumberStyles.None, CultureInfo.InvariantCulture, out var n)
            ? n + 1
            : 1;

        return $"{prefix}{next:D4}";
    }

    private static string GetPrefix(StockDocumentType type) => type switch
    {
        StockDocumentType.Receipt => "GRS",
        StockDocumentType.Issue => "CKS",
        StockDocumentType.Transfer => "TRF",
        StockDocumentType.Count => "SAY",
        _ => "FIS"
    };
}
