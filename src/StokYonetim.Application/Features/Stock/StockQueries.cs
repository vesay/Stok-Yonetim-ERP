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

public sealed record StockBalanceReportDto(
    IReadOnlyList<StockBalanceDto> Items,
    decimal TotalQuantity,
    decimal TotalValue);

public sealed record GetStockBalancesQuery(
    Guid? WarehouseId = null,
    Guid? ProductId = null,
    Guid? CategoryId = null,
    bool OnlyInStock = false,
    bool OnlyBelowMinimum = false) : IQuery<StockBalanceReportDto>;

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

        var data = await rows
            .OrderBy(r => r.p.Name).ThenBy(r => r.w.Code)
            .Select(r => new
            {
                r.p.Id, Sku = r.p.Sku.Value, r.p.Name, r.p.Unit, r.p.MinimumStockLevel,
                WarehouseId = r.w.Id, WarehouseCode = r.w.Code, WarehouseName = r.w.Name,
                r.b.Quantity, r.b.AverageCost, r.b.LastMovementAtUtc
            })
            .ToListAsync(cancellationToken);

        // SQLite decimal karşılaştırmayı sunucu tarafında desteklemediği için miktar filtreleri bellekte uygulanır.
        var items = data
            .Select(r => new StockBalanceDto(
                r.Id, r.Sku, r.Name, r.Unit, r.WarehouseId, r.WarehouseCode, r.WarehouseName,
                r.Quantity, r.AverageCost,
                Math.Round(r.Quantity * r.AverageCost, 2, MidpointRounding.AwayFromZero),
                r.MinimumStockLevel,
                r.MinimumStockLevel > 0 && r.Quantity <= r.MinimumStockLevel,
                r.LastMovementAtUtc))
            .Where(i => !query.OnlyInStock || i.Quantity > 0)
            .Where(i => !query.OnlyBelowMinimum || i.IsBelowMinimum)
            .ToList();

        return new StockBalanceReportDto(items, items.Sum(i => i.Quantity), items.Sum(i => i.TotalValue));
    }
}

// =============== Stok hareketleri (stok kartı / envanter defteri) ===============

public sealed record StockMovementDto(
    Guid Id,
    DateTime OccurredAtUtc,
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
        if (query.From is { } from) movements = movements.Where(m => m.OccurredAtUtc >= from);
        if (query.To is { } to) movements = movements.Where(m => m.OccurredAtUtc < to.Date.AddDays(1));

        var products = db.Products.IgnoreQueryFilters();
        var warehouses = db.Warehouses.IgnoreQueryFilters();

        return movements
            .OrderByDescending(m => m.OccurredAtUtc)
            .ThenByDescending(m => m.Sequence)
            .Select(m => new StockMovementDto(
                m.Id, m.OccurredAtUtc, m.StockDocumentId, m.DocumentNumber, m.DocumentType,
                m.ProductId,
                products.Where(p => p.Id == m.ProductId).Select(p => p.Sku.Value).FirstOrDefault(),
                products.Where(p => p.Id == m.ProductId).Select(p => p.Name).FirstOrDefault(),
                m.WarehouseId,
                warehouses.Where(w => w.Id == m.WarehouseId).Select(w => w.Code).FirstOrDefault(),
                m.Direction, m.Quantity, m.UnitCost, m.TotalCost, m.BalanceAfter, m.AverageCostAfter, m.IsReversal))
            .ToPagedResultAsync(query.Page, query.PageSize, cancellationToken);
    }
}
