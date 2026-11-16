using FluentValidation;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Domain.Categories;
using StokYonetim.Domain.Common;
using StokYonetim.Domain.Products;

namespace StokYonetim.Application.Features.Categories;

// ---------- Oluştur ----------
public sealed record CreateCategoryCommand(string Name, string? Description, Guid? ParentId) : ICommand<Guid>;

internal sealed class CreateCategoryValidator : AbstractValidator<CreateCategoryCommand>
{
    public CreateCategoryValidator()
    {
        RuleFor(x => x.Name).NotEmpty().MaximumLength(Category.NameMaxLength).WithName("Kategori adı");
        RuleFor(x => x.Description).MaximumLength(Category.DescriptionMaxLength).WithName("Açıklama");
    }
}

internal sealed class CreateCategoryHandler(ICategoryRepository categories) : ICommandHandler<CreateCategoryCommand, Guid>
{
    public async Task<Guid> Handle(CreateCategoryCommand command, CancellationToken cancellationToken)
    {
        var parentId = command.ParentId == Guid.Empty ? null : command.ParentId;
        if (parentId is { } pid && !await categories.ExistsAsync(pid, cancellationToken))
            throw new NotFoundException("Üst kategori", pid);

        if (await categories.NameExistsAsync(command.Name.Trim(), parentId, cancellationToken: cancellationToken))
            throw new ConflictException($"Aynı seviyede '{command.Name.Trim()}' adlı bir kategori zaten var.");

        var category = Category.Create(command.Name, command.Description, parentId);
        categories.Add(category);
        return category.Id;
    }
}

// ---------- Güncelle ----------
public sealed record UpdateCategoryCommand(Guid Id, string Name, string? Description, Guid? ParentId) : ICommand;

internal sealed class UpdateCategoryValidator : AbstractValidator<UpdateCategoryCommand>
{
    public UpdateCategoryValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(Category.NameMaxLength).WithName("Kategori adı");
        RuleFor(x => x.Description).MaximumLength(Category.DescriptionMaxLength).WithName("Açıklama");
    }
}

internal sealed class UpdateCategoryHandler(ICategoryRepository categories) : ICommandHandler<UpdateCategoryCommand>
{
    public async Task<Unit> Handle(UpdateCategoryCommand command, CancellationToken cancellationToken)
    {
        var category = await categories.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Kategori", command.Id);

        var parentId = command.ParentId == Guid.Empty ? null : command.ParentId;
        if (parentId is { } pid && pid != category.Id)
        {
            if (!await categories.ExistsAsync(pid, cancellationToken))
                throw new NotFoundException("Üst kategori", pid);

            // Yeni üst kategorinin atalarından biri bu kategori ise döngü oluşur.
            var ancestors = await categories.GetAncestorIdsAsync(pid, cancellationToken);
            if (ancestors.Contains(category.Id))
                throw new DomainException(CategoryErrors.CircularHierarchy,
                    "Bir kategori kendi alt kategorisinin altına taşınamaz.");
        }

        if (await categories.NameExistsAsync(command.Name.Trim(), parentId, category.Id, cancellationToken))
            throw new ConflictException($"Aynı seviyede '{command.Name.Trim()}' adlı bir kategori zaten var.");

        category.Update(command.Name, command.Description);
        category.ChangeParent(parentId);
        return Unit.Value;
    }
}

// ---------- Sil ----------
public sealed record DeleteCategoryCommand(Guid Id) : ICommand;

internal sealed class DeleteCategoryHandler(ICategoryRepository categories, IProductRepository products)
    : ICommandHandler<DeleteCategoryCommand>
{
    public async Task<Unit> Handle(DeleteCategoryCommand command, CancellationToken cancellationToken)
    {
        var category = await categories.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Kategori", command.Id);

        if (await categories.HasChildrenAsync(category.Id, cancellationToken))
            throw new ConflictException("Alt kategorisi olan bir kategori silinemez.");

        if (await products.AnyInCategoryAsync(category.Id, cancellationToken))
            throw new ConflictException("Ürün içeren bir kategori silinemez. Önce ürünleri başka kategoriye taşıyın.");

        categories.Remove(category);
        return Unit.Value;
    }
}
