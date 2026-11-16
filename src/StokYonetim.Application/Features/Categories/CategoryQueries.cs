using Microsoft.EntityFrameworkCore;
using StokYonetim.Application.Abstractions;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;

namespace StokYonetim.Application.Features.Categories;

public sealed record CategoryDto(
    Guid Id,
    string Name,
    string? Description,
    Guid? ParentId,
    int ProductCount,
    DateTime CreatedAtUtc);

public sealed record GetCategoriesQuery(string? Search = null) : IQuery<IReadOnlyList<CategoryDto>>;

internal sealed class GetCategoriesHandler(IReadDbContext db) : IQueryHandler<GetCategoriesQuery, IReadOnlyList<CategoryDto>>
{
    public async Task<IReadOnlyList<CategoryDto>> Handle(GetCategoriesQuery query, CancellationToken cancellationToken)
    {
        var categories = db.Categories;
        if (!string.IsNullOrWhiteSpace(query.Search))
            categories = categories.Where(c => EF.Functions.Like(c.Name, $"%{query.Search.Trim()}%"));

        return await categories
            .OrderBy(c => c.Name)
            .Select(c => new CategoryDto(
                c.Id, c.Name, c.Description, c.ParentId,
                db.Products.Count(p => p.CategoryId == c.Id),
                c.CreatedAtUtc))
            .ToListAsync(cancellationToken);
    }
}

public sealed record GetCategoryByIdQuery(Guid Id) : IQuery<CategoryDto>;

internal sealed class GetCategoryByIdHandler(IReadDbContext db) : IQueryHandler<GetCategoryByIdQuery, CategoryDto>
{
    public async Task<CategoryDto> Handle(GetCategoryByIdQuery query, CancellationToken cancellationToken) =>
        await db.Categories
            .Where(c => c.Id == query.Id)
            .Select(c => new CategoryDto(
                c.Id, c.Name, c.Description, c.ParentId,
                db.Products.Count(p => p.CategoryId == c.Id),
                c.CreatedAtUtc))
            .FirstOrDefaultAsync(cancellationToken)
        ?? throw new NotFoundException("Kategori", query.Id);
}
