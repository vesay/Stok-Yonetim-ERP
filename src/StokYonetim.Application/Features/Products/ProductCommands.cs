using FluentValidation;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Domain.Categories;
using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Products;

namespace StokYonetim.Application.Features.Products;

// ---------- Oluştur ----------
public sealed record CreateProductCommand(
    string Sku,
    string Name,
    string? Description,
    string? Barcode,
    Guid CategoryId,
    UnitOfMeasure Unit,
    decimal VatRate,
    decimal MinimumStockLevel) : ICommand<Guid>;

internal sealed class CreateProductValidator : AbstractValidator<CreateProductCommand>
{
    public CreateProductValidator()
    {
        RuleFor(x => x.Sku).NotEmpty().MaximumLength(Domain.Products.Sku.MaxLength).WithName("Stok kodu");
        RuleFor(x => x.Name).NotEmpty().MaximumLength(Product.NameMaxLength).WithName("Ürün adı");
        RuleFor(x => x.Description).MaximumLength(Product.DescriptionMaxLength).WithName("Açıklama");
        RuleFor(x => x.Barcode).Matches("^[0-9]{8,14}$").When(x => !string.IsNullOrWhiteSpace(x.Barcode))
            .WithMessage("Barkod 8-14 haneli ve yalnızca rakamlardan oluşmalıdır.");
        RuleFor(x => x.CategoryId).NotEmpty().WithName("Kategori");
        RuleFor(x => x.Unit).IsInEnum().WithName("Birim");
        RuleFor(x => x.VatRate).InclusiveBetween(0, 100).WithName("KDV oranı");
        RuleFor(x => x.MinimumStockLevel).GreaterThanOrEqualTo(0).WithName("Kritik stok seviyesi");
    }
}

internal sealed class CreateProductHandler(IProductRepository products, ICategoryRepository categories)
    : ICommandHandler<CreateProductCommand, Guid>
{
    public async Task<Guid> Handle(CreateProductCommand command, CancellationToken cancellationToken)
    {
        if (!await categories.ExistsAsync(command.CategoryId, cancellationToken))
            throw new NotFoundException("Kategori", command.CategoryId);

        var sku = Sku.Create(command.Sku);
        if (await products.SkuExistsAsync(sku, cancellationToken: cancellationToken))
            throw new ConflictException($"'{sku}' stok kodu başka bir ürün tarafından kullanılıyor.");

        if (!string.IsNullOrWhiteSpace(command.Barcode) &&
            await products.BarcodeExistsAsync(command.Barcode.Trim(), cancellationToken: cancellationToken))
            throw new ConflictException($"'{command.Barcode.Trim()}' barkodu başka bir ürün tarafından kullanılıyor.");

        var product = Product.Create(sku.Value, command.Name, command.CategoryId, command.Unit, command.VatRate,
            command.MinimumStockLevel, command.Description, command.Barcode);

        products.Add(product);
        return product.Id;
    }
}

// ---------- Güncelle ----------
public sealed record UpdateProductCommand(
    Guid Id,
    string Name,
    string? Description,
    string? Barcode,
    Guid CategoryId,
    UnitOfMeasure Unit,
    decimal VatRate,
    decimal MinimumStockLevel) : ICommand;

internal sealed class UpdateProductValidator : AbstractValidator<UpdateProductCommand>
{
    public UpdateProductValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(Product.NameMaxLength).WithName("Ürün adı");
        RuleFor(x => x.Description).MaximumLength(Product.DescriptionMaxLength).WithName("Açıklama");
        RuleFor(x => x.Barcode).Matches("^[0-9]{8,14}$").When(x => !string.IsNullOrWhiteSpace(x.Barcode))
            .WithMessage("Barkod 8-14 haneli ve yalnızca rakamlardan oluşmalıdır.");
        RuleFor(x => x.CategoryId).NotEmpty().WithName("Kategori");
        RuleFor(x => x.Unit).IsInEnum().WithName("Birim");
        RuleFor(x => x.VatRate).InclusiveBetween(0, 100).WithName("KDV oranı");
        RuleFor(x => x.MinimumStockLevel).GreaterThanOrEqualTo(0).WithName("Kritik stok seviyesi");
    }
}

internal sealed class UpdateProductHandler(
    IProductRepository products, ICategoryRepository categories, IStockBalanceRepository balances)
    : ICommandHandler<UpdateProductCommand>
{
    public async Task<Unit> Handle(UpdateProductCommand command, CancellationToken cancellationToken)
    {
        var product = await products.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Ürün", command.Id);

        if (product.CategoryId != command.CategoryId && !await categories.ExistsAsync(command.CategoryId, cancellationToken))
            throw new NotFoundException("Kategori", command.CategoryId);

        if (!string.IsNullOrWhiteSpace(command.Barcode) &&
            await products.BarcodeExistsAsync(command.Barcode.Trim(), product.Id, cancellationToken))
            throw new ConflictException($"'{command.Barcode.Trim()}' barkodu başka bir ürün tarafından kullanılıyor.");

        var previousMinimum = product.MinimumStockLevel;
        product.Update(command.Name, command.Description, command.Barcode, command.CategoryId,
            command.Unit, command.VatRate, command.MinimumStockLevel);

        // Kritik seviye yükseltildiyse, artık kritik duruma düşen depolar için uyarı üret.
        if (product.MinimumStockLevel != previousMinimum)
            foreach (var balance in await balances.GetByProductAsync(product.Id, cancellationToken))
                balance.ReevaluateMinimumLevel(previousMinimum, product.MinimumStockLevel);

        return Unit.Value;
    }
}

// ---------- Aktif / Pasif ----------
public sealed record SetProductStatusCommand(Guid Id, bool IsActive) : ICommand;

internal sealed class SetProductStatusHandler(IProductRepository products) : ICommandHandler<SetProductStatusCommand>
{
    public async Task<Unit> Handle(SetProductStatusCommand command, CancellationToken cancellationToken)
    {
        var product = await products.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Ürün", command.Id);

        if (command.IsActive) product.Activate();
        else product.Deactivate();
        return Unit.Value;
    }
}

// ---------- Sil ----------
public sealed record DeleteProductCommand(Guid Id) : ICommand;

internal sealed class DeleteProductHandler(IProductRepository products, IStockBalanceRepository balances)
    : ICommandHandler<DeleteProductCommand>
{
    public async Task<Unit> Handle(DeleteProductCommand command, CancellationToken cancellationToken)
    {
        var product = await products.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Ürün", command.Id);

        if (await balances.HasStockForProductAsync(product.Id, cancellationToken))
            throw new ConflictException("Stoğu bulunan bir ürün silinemez. Önce stok çıkışı yapın veya ürünü pasife alın.");

        products.Remove(product);
        return Unit.Value;
    }
}
