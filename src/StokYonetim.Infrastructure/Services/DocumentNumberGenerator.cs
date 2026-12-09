using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using StokYonetim.Application.Abstractions;
using StokYonetim.Domain.Inventory;
using StokYonetim.Infrastructure.Persistence;

namespace StokYonetim.Infrastructure.Services;

/// <summary>
/// Fiş numarası: {ÖNEK}-{yyyyMMdd}-{sıra}. Örn: GRS-20261111-0001.
/// Önekler: GRS (giriş), CKS (çıkış), TRF (transfer), SAY (sayım).
/// <para>
/// Sıra numarası <c>DocumentSequences</c> tablosundan tek bir atomik SQL ifadesiyle
/// (INSERT ... ON CONFLICT DO UPDATE ... RETURNING) alınır. Böylece aynı anda açılan iki fiş
/// asla aynı numarayı almaz. İlk kullanımda sayaç, mevcut fişlerin en büyük numarasından başlatılır.
/// Kaydedilmeyen bir fiş numarada boşluk bırakabilir; bu bilinçli bir tercihtir.
/// </para>
/// </summary>
internal sealed class DocumentNumberGenerator(AppDbContext db) : IDocumentNumberGenerator
{
    private const string Sql = """
        INSERT INTO "DocumentSequences" ("Key", "Value")
        VALUES (@key, COALESCE((
            SELECT MAX(CAST(substr("DocumentNumber", length(@key) + 1) AS INTEGER))
            FROM "StockDocuments"
            WHERE substr("DocumentNumber", 1, length(@key)) = @key), 0) + 1)
        ON CONFLICT ("Key") DO UPDATE SET "Value" = "Value" + 1
        RETURNING "Value";
        """;

    public async Task<string> NextAsync(StockDocumentType type, DateTime documentDate, CancellationToken cancellationToken = default)
    {
        var prefix = $"{GetPrefix(type)}-{documentDate:yyyyMMdd}-";

        var connection = db.Database.GetDbConnection();
        var shouldClose = connection.State != ConnectionState.Open;
        if (shouldClose)
            await connection.OpenAsync(cancellationToken);

        try
        {
            await using var command = connection.CreateCommand();
            command.CommandText = Sql;
            command.Transaction = db.Database.CurrentTransaction?.GetDbTransaction();
            var parameter = command.CreateParameter();
            parameter.ParameterName = "@key";
            parameter.Value = prefix;
            command.Parameters.Add(parameter);

            var next = Convert.ToInt32(await command.ExecuteScalarAsync(cancellationToken));
            return $"{prefix}{next:D4}";
        }
        finally
        {
            if (shouldClose)
                await connection.CloseAsync();
        }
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
