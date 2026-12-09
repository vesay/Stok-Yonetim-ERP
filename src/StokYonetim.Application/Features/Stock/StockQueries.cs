using Microsoft.EntityFrameworkCore;
using StokYonetim.Application.Abstractions;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Products;

namespace StokYonetim.Application.Features.Stock;

// =============== Stok bakiyeleri ===============

public sealed record StockBalanceDto(
    Guid ProductId,
    string Sku,
    string ProductName,
    UnitOfMeasure Unit,
    Guid WarehouseId,
    string WarehouseCode,
    string WarehouseName,
    decimal Quantity,
    decimal AverageCost,
    decimal TotalValue,
    decimal MinimumStockLevel,
    bool IsBelowMinimum,
    DateTime? LastMovementAtUtc);

/// <summary>
/// Bakiye raporu. <see cref="Items"/> sayfalıdır; <see cref="TotalQuantity"/> ve <see cref="TotalValue"/>
/// filtreye uyan tüm satırların toplamıdır.
/// </summary>
public sealed record StockBalanceReportDto(
    IReadOnlyList<StockBalanceDto> Items,
    decimal TotalQuantity,
    decimal TotalValue,
    int Page,
    int PageSize,
    int TotalCount);

/// <param name="PageSize">Boş bırakılırsa en fazla <see cref="PagingExtensions.MaxPageSize"/> satır döner.</param>
public sealed record GetStockBalancesQuery(
    Guid? WarehouseId = null,
    Guid? ProductId = null,
    Guid? CategoryId = null,
    bool OnlyInStock = false,
    bool OnlyBelowMinimum = false,
    string? Search = null,
    int Page = 1,
    int? PageSize = null) : IQuery<StockBalanceReportDto>;

internal sealed class GetStockBalancesHandler(IReadDbContext db) : IQueryHandler<GetStockBalancesQuery, StockBalanceReportDto>
{
    public async Task<StockBalanceReportDto> Handle(GetStockBalancesQuery query, CancellationToken cancellationToken)
    {
        var rows = from b in db.StockBalances
                   join p in db.Products on b.ProductId equals p.Id
                   join w in db.Warehouses on b.WarehouseId equals w.Id
                   select new { b, p, w };

        if (query.WarehouseId is { } wid) rows = rows.Where(r => r.b.WarehouseId == wid);
        if (query.ProductId is { } pid) rows = rows.Where(r => r.b.ProductId == pid);
        if (query.CategoryId is { } cid) rows = rows.Where(r => r.p.CategoryId == cid);

        // EF Core 8, SQLite'ta decimal karşılaştırmalarını ef_compare ile sunucuda çalıştırır.
        if (query.OnlyInStock) rows = rows.Where(r => r.b.Quantity > 0m);
        if (query.OnlyBelowMinimum)
            rows = rows.Where(r => r.p.MinimumStockLevel > 0m && r.b.Quantity <= r.p.MinimumStockLevel);

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var pattern = $"%{query.Search.Trim()}%";
            rows = rows.Where(r => EF.Functions.Like(r.p.Name, pattern) || EF.Functions.Like(r.p.Sku.Value, pattern));
        }

        // SQLite decimal toplamını desteklemez: toplamlar yalnızca iki sütunluk hafif bir projeksiyonla hesaplanır.
        var amounts = await rows.Select(r => new { r.b.Quantity, r.b.AverageCost }).ToListAsync(cancellationToken);
        var totalQuantity = amounts.Sum(a => a.Quantity);
        var totalValue = amounts.Sum(a => Math.Round(a.Quantity * a.AverageCost, 2, MidpointRounding.AwayFromZero));

        var page = Math.Max(1, query.Page);
        var pageSize = Math.Clamp(query.PageSize ?? PagingExtensions.MaxPageSize, 1, PagingExtensions.MaxPageSize);

        var data = await rows
            .OrderBy(r => r.p.Name).ThenBy(r => r.w.Code)
            .Skip((page - 1) * pageSize).Take(pageSize)
            .Select(r => new
            {
                r.p.Id, Sku = r.p.Sku.Value, r.p.Name, r.p.Unit, r.p.MinimumStockLevel,
                WarehouseId = r.w.Id, WarehouseCode = r.w.Code, WarehouseName = r.w.Name,
                r.b.Quantity, r.b.AverageCost, r.b.LastMovementAtUtc
            })
            .ToListAsync(cancellationToken);

        var items = data
            .Select(r => new StockBalanceDto(
                r.Id, r.Sku, r.Name, r.Unit, r.WarehouseId, r.WarehouseCode, r.WarehouseName,
                r.Quantity, r.AverageCost,
                Math.Round(r.Quantity * r.AverageCost, 2, MidpointRounding.AwayFromZero),
                r.MinimumStockLevel,
                r.MinimumStockLevel > 0 && r.Quantity <= r.MinimumStockLevel,
                r.LastMovementAtUtc))
            .ToList();

        return new StockBalanceReportDto(items, totalQuantity, totalValue, page, pageSize, amounts.Count);
    }
}

// =============== Stok özeti (dashboard) ===============

public sealed record WarehouseStockSummaryDto(
    Guid WarehouseId, string Code, string Name, int ProductCount, decimal TotalQuantity, decimal TotalValue);

public sealed record StockSummaryDto(
    decimal TotalQuantity,
    decimal TotalValue,
    int BalanceCount,
    int BelowMinimumCount,
    IReadOnlyList<WarehouseStockSummaryDto> Warehouses);

public sealed record GetStockSummaryQuery : IQuery<StockSummaryDto>;

internal sealed class GetStockSummaryHandler(IReadDbContext db) : IQueryHandler<GetStockSummaryQuery, StockSummaryDto>
{
    public async Task<StockSummaryDto> Handle(GetStockSummaryQuery query, CancellationToken cancellationToken)
    {
        var rows = await (from b in db.StockBalances
                          join p in db.Products on b.ProductId equals p.Id
                          join w in db.Warehouses on b.WarehouseId equals w.Id
                          select new { b.WarehouseId, w.Code, w.Name, b.Quantity, b.AverageCost, p.MinimumStockLevel })
            .ToListAsync(cancellationToken);

        static decimal Value(decimal q, decimal c) => Math.Round(q * c, 2, MidpointRounding.AwayFromZero);

        var warehouses = rows
            .GroupBy(r => new { r.WarehouseId, r.Code, r.Name })
            .Select(g => new WarehouseStockSummaryDto(g.Key.WarehouseId, g.Key.Code, g.Key.Name,
                g.Count(r => r.Quantity > 0), g.Sum(r => r.Quantity), g.Sum(r => Value(r.Quantity, r.AverageCost))))
            .OrderByDescending(w => w.TotalValue)
            .ToList();

        return new StockSummaryDto(
            rows.Sum(r => r.Quantity),
            rows.Sum(r => Value(r.Quantity, r.AverageCost)),
            rows.Count,
            rows.Count(r => r.MinimumStockLevel > 0 && r.Quantity <= r.MinimumStockLevel),
            warehouses);
    }
}

// =============== Stok hareketleri (stok kartı / envanter defteri) ===============

public sealed record StockMovementDto(
    Guid Id,
    DateTime OccurredAtUtc,
    DateTime DocumentDate,
    Guid StockDocumentId,
    string DocumentNumber,
    StockDocumentType DocumentType,
    Guid ProductId,
    string? Sku,
    string? ProductName,
    Guid WarehouseId,
    string? WarehouseCode,
    MovementDirection Direction,
    decimal Quantity,
    decimal UnitCost,
    decimal TotalCost,
    decimal BalanceAfter,
    decimal AverageCostAfter,
    bool IsReversal);

public sealed record GetStockMovementsQuery(
    Guid? ProductId = null,
    Guid? WarehouseId = null,
    Guid? DocumentId = null,
    DateTime? From = null,
    DateTime? To = null,
    int Page = 1,
    int PageSize = 50) : IQuery<PagedResult<StockMovementDto>>;

internal sealed class GetStockMovementsHandler(IReadDbContext db)
    : IQueryHandler<GetStockMovementsQuery, PagedResult<StockMovementDto>>
{
    public Task<PagedResult<StockMovementDto>> Handle(GetStockMovementsQuery query, CancellationToken cancellationToken)
    {
        var movements = db.StockMovements;

        if (query.ProductId is { } pid) movements = movements.Where(m => m.ProductId == pid);
        if (query.WarehouseId is { } wid) movements = movements.Where(m => m.WarehouseId == wid);
        if (query.DocumentId is { } did) movements = movements.Where(m => m.StockDocumentId == did);
        // Tarih filtreleri belge (fiş) tarihine göre uygulanır; geriye tarihli fişler doğru günde görünür.
        if (query.From is { } from) movements = movements.Where(m => m.DocumentDate >= from.Date);
        if (query.To is { } to) movements = movements.Where(m => m.DocumentDate <= to.Date);

        var products = db.Products.IgnoreQueryFilters();
        var warehouses = db.Warehouses.IgnoreQueryFilters();

        return movements
            .OrderByDescending(m => m.DocumentDate)
            .ThenByDescending(m => m.OccurredAtUtc)
            .ThenByDescending(m => m.Sequence)
            .Select(m => new StockMovementDto(
                m.Id, m.OccurredAtUtc, m.DocumentDate, m.StockDocumentId, m.DocumentNumber, m.DocumentType,
                m.ProductId,
                products.Where(p => p.Id == m.ProductId).Select(p => p.Sku.Value).FirstOrDefault(),
                products.Where(p => p.Id == m.ProductId).Select(p => p.Name).FirstOrDefault(),
                m.WarehouseId,
                warehouses.Where(w => w.Id == m.WarehouseId).Select(w => w.Code).FirstOrDefault(),
                m.Direction, m.Quantity, m.UnitCost, m.TotalCost, m.BalanceAfter, m.AverageCostAfter, m.IsReversal))
            .ToPagedResultAsync(query.Page, query.PageSize, cancellationToken);
    }
}
