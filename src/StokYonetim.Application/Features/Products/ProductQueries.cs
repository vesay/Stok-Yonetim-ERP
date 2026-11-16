using Microsoft.EntityFrameworkCore;
using StokYonetim.Application.Abstractions;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Domain.Products;

namespace StokYonetim.Application.Features.Products;

public sealed record ProductListItemDto(
    Guid Id,
    string Sku,
    string Name,
    string? Barcode,
    Guid CategoryId,
    string? CategoryName,
    UnitOfMeasure Unit,
    decimal VatRate,
    decimal MinimumStockLevel,
    bool IsActive);

public sealed record ProductStockDto(
    Guid WarehouseId,
    string WarehouseCode,
    string WarehouseName,
    decimal Quantity,
    decimal AverageCost,
    decimal TotalValue);

public sealed record ProductDetailDto(
    Guid Id,
    string Sku,
    string Name,
    string? Description,
    string? Barcode,
    Guid CategoryId,
    string? CategoryName,
    UnitOfMeasure Unit,
    decimal VatRate,
    decimal MinimumStockLevel,
    bool IsActive,
    decimal TotalQuantity,
    decimal TotalValue,
    IReadOnlyList<ProductStockDto> Stocks,
    DateTime CreatedAtUtc,
    string? CreatedBy,
    DateTime? UpdatedAtUtc,
    string? UpdatedBy);

public sealed record GetProductsQuery(
    string? Search = null,
    Guid? CategoryId = null,
    bool? IsActive = null,
    int Page = 1,
    int PageSize = 20) : IQuery<PagedResult<ProductListItemDto>>;

internal sealed class GetProductsHandler(IReadDbContext db) : IQueryHandler<GetProductsQuery, PagedResult<ProductListItemDto>>
{
    public Task<PagedResult<ProductListItemDto>> Handle(GetProductsQuery query, CancellationToken cancellationToken)
    {
        var products = db.Products;

        if (!string.IsNullOrWhiteSpace(query.Search))
        {
            var term = query.Search.Trim();
            var pattern = $"%{term}%";
            products = products.Where(p =>
                EF.Functions.Like(p.Name, pattern) ||
                EF.Functions.Like(p.Sku.Value, pattern) ||
                p.Barcode == term);
        }

        if (query.CategoryId is { } categoryId)
            products = products.Where(p => p.CategoryId == categoryId);

        if (query.IsActive is { } isActive)
            products = products.Where(p => p.IsActive == isActive);

        return products
            .OrderBy(p => p.Name)
            .Select(p => new ProductListItemDto(
                p.Id, p.Sku.Value, p.Name, p.Barcode, p.CategoryId,
                db.Categories.Where(c => c.Id == p.CategoryId).Select(c => c.Name).FirstOrDefault(),
                p.Unit, p.VatRate, p.MinimumStockLevel, p.IsActive))
            .ToPagedResultAsync(query.Page, query.PageSize, cancellationToken);
    }
}

public sealed record GetProductByIdQuery(Guid Id) : IQuery<ProductDetailDto>;

internal sealed class GetProductByIdHandler(IReadDbContext db) : IQueryHandler<GetProductByIdQuery, ProductDetailDto>
{
    public async Task<ProductDetailDto> Handle(GetProductByIdQuery query, CancellationToken cancellationToken)
    {
        var product = await db.Products.FirstOrDefaultAsync(p => p.Id == query.Id, cancellationToken)
            ?? throw new NotFoundException("Ürün", query.Id);

        var categoryName = await db.Categories
            .Where(c => c.Id == product.CategoryId)
            .Select(c => c.Name)
            .FirstOrDefaultAsync(cancellationToken);

        var stocks = await (
            from b in db.StockBalances
            join w in db.Warehouses on b.WarehouseId equals w.Id
            where b.ProductId == product.Id
            orderby w.Code
            select new { w.Id, w.Code, w.Name, b.Quantity, b.AverageCost })
            .ToListAsync(cancellationToken);

        var stockDtos = stocks
            .Select(s => new ProductStockDto(s.Id, s.Code, s.Name, s.Quantity, s.AverageCost,
                Math.Round(s.Quantity * s.AverageCost, 2, MidpointRounding.AwayFromZero)))
            .ToList();

        return new ProductDetailDto(
            product.Id, product.Sku.Value, product.Name, product.Description, product.Barcode,
            product.CategoryId, categoryName, product.Unit, product.VatRate, product.MinimumStockLevel,
            product.IsActive,
            stockDtos.Sum(s => s.Quantity),
            stockDtos.Sum(s => s.TotalValue),
            stockDtos,
            product.CreatedAtUtc, product.CreatedBy, product.UpdatedAtUtc, product.UpdatedBy);
    }
}
