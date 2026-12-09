using Microsoft.EntityFrameworkCore;
using StokYonetim.Application.Abstractions;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Products;

namespace StokYonetim.Application.Features.StockDocuments;

public sealed record StockDocumentListItemDto(
    Guid Id,
    string DocumentNumber,
    StockDocumentType Type,
    StockDocumentStatus Status,
    DateTime DocumentDate,
    Guid WarehouseId,
    string? WarehouseName,
    Guid? DestinationWarehouseId,
    string? DestinationWarehouseName,
    int LineCount,
    string? Description);

public sealed record StockDocumentLineDto(
    Guid Id,
    Guid ProductId,
    string? Sku,
    string? ProductName,
    UnitOfMeasure? Unit,
    decimal Quantity,
    decimal? UnitCost,
    decimal? LineTotal,
    decimal? SystemQuantity);

public sealed record StockDocumentDto(
    Guid Id,
    string DocumentNumber,
    StockDocumentType Type,
    StockDocumentStatus Status,
    DateTime DocumentDate,
    Guid WarehouseId,
    string? WarehouseName,
    Guid? DestinationWarehouseId,
    string? DestinationWarehouseName,
    string? Description,
    DateTime? ApprovedAtUtc,
    DateTime? CancelledAtUtc,
    string? CancellationReason,
    DateTime CreatedAtUtc,
    string? CreatedBy,
    IReadOnlyList<StockDocumentLineDto> Lines);

public sealed record GetStockDocumentsQuery(
    StockDocumentType? Type = null,
    StockDocumentStatus? Status = null,
    Guid? WarehouseId = null,
    DateTime? From = null,
    DateTime? To = null,
    string? DocumentNumber = null,
    int Page = 1,
    int PageSize = 20) : IQuery<PagedResult<StockDocumentListItemDto>>;

internal sealed class GetStockDocumentsHandler(IReadDbContext db)
    : IQueryHandler<GetStockDocumentsQuery, PagedResult<StockDocumentListItemDto>>
{
    public Task<PagedResult<StockDocumentListItemDto>> Handle(GetStockDocumentsQuery query, CancellationToken cancellationToken)
    {
        var documents = db.StockDocuments;

        if (query.Type is { } type) documents = documents.Where(d => d.Type == type);
        if (query.Status is { } status) documents = documents.Where(d => d.Status == status);
        if (query.WarehouseId is { } wid)
            documents = documents.Where(d => d.WarehouseId == wid || d.DestinationWarehouseId == wid);
        if (query.From is { } from) documents = documents.Where(d => d.DocumentDate >= from.Date);
        if (query.To is { } to) documents = documents.Where(d => d.DocumentDate <= to.Date);
        if (!string.IsNullOrWhiteSpace(query.DocumentNumber))
            documents = documents.Where(d => EF.Functions.Like(d.DocumentNumber, $"%{query.DocumentNumber.Trim()}%"));

        return documents
            .OrderByDescending(d => d.DocumentDate)
            .ThenByDescending(d => d.DocumentNumber)
            .Select(d => new StockDocumentListItemDto(
                d.Id, d.DocumentNumber, d.Type, d.Status, d.DocumentDate,
                d.WarehouseId,
                db.Warehouses.IgnoreQueryFilters().Where(w => w.Id == d.WarehouseId).Select(w => w.Name).FirstOrDefault(),
                d.DestinationWarehouseId,
                db.Warehouses.IgnoreQueryFilters().Where(w => w.Id == d.DestinationWarehouseId).Select(w => w.Name).FirstOrDefault(),
                d.Lines.Count,
                d.Description))
            .ToPagedResultAsync(query.Page, query.PageSize, cancellationToken);
    }
}

public sealed record GetStockDocumentByIdQuery(Guid Id) : IQuery<StockDocumentDto>;

internal sealed class GetStockDocumentByIdHandler(IReadDbContext db) : IQueryHandler<GetStockDocumentByIdQuery, StockDocumentDto>
{
    public async Task<StockDocumentDto> Handle(GetStockDocumentByIdQuery query, CancellationToken cancellationToken)
    {
        var document = await db.StockDocuments
            .Include(d => d.Lines)
            .FirstOrDefaultAsync(d => d.Id == query.Id, cancellationToken)
            ?? throw new NotFoundException("Stok fişi", query.Id);

        var productIds = document.Lines.Select(l => l.ProductId).Distinct().ToList();
        var products = await db.Products.IgnoreQueryFilters()
            .Where(p => productIds.Contains(p.Id))
            .Select(p => new { p.Id, Sku = p.Sku.Value, p.Name, p.Unit })
            .ToDictionaryAsync(p => p.Id, cancellationToken);

        var warehouseIds = new[] { document.WarehouseId, document.DestinationWarehouseId ?? Guid.Empty };
        var warehouseNames = await db.Warehouses.IgnoreQueryFilters()
            .Where(w => warehouseIds.Contains(w.Id))
            .ToDictionaryAsync(w => w.Id, w => w.Name, cancellationToken);

        var lines = document.Lines
            .Select(l =>
            {
                products.TryGetValue(l.ProductId, out var p);
                return new StockDocumentLineDto(
                    l.Id, l.ProductId, p?.Sku, p?.Name, p?.Unit, l.Quantity, l.UnitCost,
                    l.UnitCost is { } cost ? Math.Round(cost * l.Quantity, 2, MidpointRounding.AwayFromZero) : null,
                    l.SystemQuantity);
            })
            .OrderBy(l => l.Sku)
            .ToList();

        return new StockDocumentDto(
            document.Id, document.DocumentNumber, document.Type, document.Status, document.DocumentDate,
            document.WarehouseId, warehouseNames.GetValueOrDefault(document.WarehouseId),
            document.DestinationWarehouseId,
            document.DestinationWarehouseId is { } dest ? warehouseNames.GetValueOrDefault(dest) : null,
            document.Description, document.ApprovedAtUtc, document.CancelledAtUtc, document.CancellationReason,
            document.CreatedAtUtc, document.CreatedBy, lines);
    }
}
