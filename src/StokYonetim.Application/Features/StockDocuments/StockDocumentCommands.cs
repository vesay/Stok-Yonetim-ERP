using FluentValidation;
using StokYonetim.Application.Abstractions;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Domain.Common;
using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Products;
using StokYonetim.Domain.Warehouses;

namespace StokYonetim.Application.Features.StockDocuments;

public sealed record StockDocumentLineInput(Guid ProductId, decimal Quantity, decimal? UnitCost);

// =============== Taslak fiş oluştur ===============

public sealed record CreateStockDocumentCommand(
    StockDocumentType Type,
    Guid WarehouseId,
    Guid? DestinationWarehouseId,
    DateTime? DocumentDate,
    string? Description,
    IReadOnlyList<StockDocumentLineInput>? Lines) : ICommand<Guid>;

internal sealed class CreateStockDocumentValidator : AbstractValidator<CreateStockDocumentCommand>
{
    public CreateStockDocumentValidator()
    {
        RuleFor(x => x.Type).IsInEnum().WithName("Fiş türü");
        RuleFor(x => x.WarehouseId).NotEmpty().WithName("Depo");
        RuleFor(x => x.DestinationWarehouseId).NotEmpty()
            .When(x => x.Type == StockDocumentType.Transfer)
            .WithMessage("Transfer fişi için hedef depo seçilmelidir.");
        RuleFor(x => x.DestinationWarehouseId).NotEqual(x => x.WarehouseId)
            .When(x => x.Type == StockDocumentType.Transfer && x.DestinationWarehouseId is not null)
            .WithMessage("Kaynak ve hedef depo aynı olamaz.");
        RuleFor(x => x.Description).MaximumLength(StockDocument.DescriptionMaxLength).WithName("Açıklama");
        RuleFor(x => x.DocumentDate).Must(StockDocumentGuards.NotInFuture!)
            .When(x => x.DocumentDate is not null)
            .WithMessage("Fiş tarihi ileri bir tarih olamaz.");

        RuleForEach(x => x.Lines).ChildRules(line =>
        {
            line.RuleFor(l => l.ProductId).NotEmpty().WithName("Ürün");
            line.RuleFor(l => l.Quantity).GreaterThanOrEqualTo(0).WithName("Miktar");
            line.RuleFor(l => l.UnitCost).GreaterThanOrEqualTo(0).When(l => l.UnitCost is not null).WithName("Birim maliyet");
        });
        RuleFor(x => x.Lines)
            .Must(lines => lines is null || lines.Select(l => l.ProductId).Distinct().Count() == lines.Count)
            .WithMessage("Aynı ürün bir fişte birden fazla satırda yer alamaz.");
    }
}

internal sealed class CreateStockDocumentHandler(
    IStockDocumentRepository documents,
    IWarehouseRepository warehouses,
    IProductRepository products,
    IStockBalanceRepository balances,
    IDocumentNumberGenerator numberGenerator,
    TimeProvider timeProvider) : ICommandHandler<CreateStockDocumentCommand, Guid>
{
    public async Task<Guid> Handle(CreateStockDocumentCommand command, CancellationToken cancellationToken)
    {
        var warehouseIds = new[] { command.WarehouseId, command.DestinationWarehouseId ?? Guid.Empty }
            .Where(id => id != Guid.Empty).Distinct().ToList();
        var found = await warehouses.GetByIdsAsync(warehouseIds, cancellationToken);
        var missingWarehouse = warehouseIds.FirstOrDefault(id => found.All(w => w.Id != id));
        if (missingWarehouse != Guid.Empty)
            throw new NotFoundException("Depo", missingWarehouse);

        var lines = command.Lines ?? Array.Empty<StockDocumentLineInput>();
        await StockDocumentGuards.EnsureProductsExistAsync(products, lines.Select(l => l.ProductId), cancellationToken);

        var documentDate = (command.DocumentDate ?? timeProvider.GetUtcNow().UtcDateTime).Date;
        var number = await numberGenerator.NextAsync(command.Type, documentDate, cancellationToken);

        var document = StockDocument.Create(number, command.Type, command.WarehouseId,
            command.DestinationWarehouseId, documentDate, command.Description);

        var snapshot = await StockDocumentGuards.CountSnapshotAsync(balances, document, lines.Select(l => l.ProductId), cancellationToken);
        foreach (var line in lines)
            document.AddLine(line.ProductId, line.Quantity, line.UnitCost, snapshot.GetValueOrDefault(line.ProductId));

        documents.Add(document);
        return document.Id;
    }
}

// =============== Başlık güncelle ===============

public sealed record UpdateStockDocumentCommand(Guid Id, DateTime DocumentDate, string? Description) : ICommand;

internal sealed class UpdateStockDocumentValidator : AbstractValidator<UpdateStockDocumentCommand>
{
    public UpdateStockDocumentValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.DocumentDate).NotEmpty().WithName("Fiş tarihi")
            .Must(d => StockDocumentGuards.NotInFuture(d)).WithMessage("Fiş tarihi ileri bir tarih olamaz.");
        RuleFor(x => x.Description).MaximumLength(StockDocument.DescriptionMaxLength).WithName("Açıklama");
    }
}

internal sealed class UpdateStockDocumentHandler(IStockDocumentRepository documents) : ICommandHandler<UpdateStockDocumentCommand>
{
    public async Task<Unit> Handle(UpdateStockDocumentCommand command, CancellationToken cancellationToken)
    {
        var document = await documents.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Stok fişi", command.Id);

        document.UpdateHeader(command.DocumentDate, command.Description);
        return Unit.Value;
    }
}

// =============== Satır işlemleri ===============

public sealed record AddStockDocumentLineCommand(Guid DocumentId, Guid ProductId, decimal Quantity, decimal? UnitCost) : ICommand<Guid>;

internal sealed class AddStockDocumentLineValidator : AbstractValidator<AddStockDocumentLineCommand>
{
    public AddStockDocumentLineValidator()
    {
        RuleFor(x => x.DocumentId).NotEmpty();
        RuleFor(x => x.ProductId).NotEmpty().WithName("Ürün");
        RuleFor(x => x.Quantity).GreaterThanOrEqualTo(0).WithName("Miktar");
        RuleFor(x => x.UnitCost).GreaterThanOrEqualTo(0).When(x => x.UnitCost is not null).WithName("Birim maliyet");
    }
}

internal sealed class AddStockDocumentLineHandler(
    IStockDocumentRepository documents, IProductRepository products, IStockBalanceRepository balances)
    : ICommandHandler<AddStockDocumentLineCommand, Guid>
{
    public async Task<Guid> Handle(AddStockDocumentLineCommand command, CancellationToken cancellationToken)
    {
        var document = await documents.GetByIdAsync(command.DocumentId, cancellationToken)
            ?? throw new NotFoundException("Stok fişi", command.DocumentId);

        await StockDocumentGuards.EnsureProductsExistAsync(products, [command.ProductId], cancellationToken);

        var snapshot = await StockDocumentGuards.CountSnapshotAsync(balances, document, [command.ProductId], cancellationToken);
        return document.AddLine(command.ProductId, command.Quantity, command.UnitCost,
            snapshot.GetValueOrDefault(command.ProductId)).Id;
    }
}

public sealed record UpdateStockDocumentLineCommand(Guid DocumentId, Guid LineId, decimal Quantity, decimal? UnitCost) : ICommand;

internal sealed class UpdateStockDocumentLineHandler(IStockDocumentRepository documents, IStockBalanceRepository balances)
    : ICommandHandler<UpdateStockDocumentLineCommand>
{
    public async Task<Unit> Handle(UpdateStockDocumentLineCommand command, CancellationToken cancellationToken)
    {
        var document = await documents.GetByIdAsync(command.DocumentId, cancellationToken)
            ?? throw new NotFoundException("Stok fişi", command.DocumentId);

        // Sayım satırı güncellenirse yeni sayım kabul edilir; sistem miktarı da yeniden alınır.
        var productId = document.Lines.FirstOrDefault(l => l.Id == command.LineId)?.ProductId;
        var snapshot = productId is { } pid
            ? await StockDocumentGuards.CountSnapshotAsync(balances, document, [pid], cancellationToken)
            : new Dictionary<Guid, decimal?>();
        document.UpdateLine(command.LineId, command.Quantity, command.UnitCost,
            productId is { } id ? snapshot.GetValueOrDefault(id) : null);
        return Unit.Value;
    }
}

public sealed record RemoveStockDocumentLineCommand(Guid DocumentId, Guid LineId) : ICommand;

internal sealed class RemoveStockDocumentLineHandler(IStockDocumentRepository documents)
    : ICommandHandler<RemoveStockDocumentLineCommand>
{
    public async Task<Unit> Handle(RemoveStockDocumentLineCommand command, CancellationToken cancellationToken)
    {
        var document = await documents.GetByIdAsync(command.DocumentId, cancellationToken)
            ?? throw new NotFoundException("Stok fişi", command.DocumentId);

        document.RemoveLine(command.LineId);
        return Unit.Value;
    }
}

// =============== Onay ===============

public sealed record ApproveStockDocumentCommand(Guid Id) : ICommand;

internal sealed class ApproveStockDocumentHandler(
    IStockDocumentRepository documents,
    IProductRepository products,
    IWarehouseRepository warehouses,
    IStockBalanceRepository balances,
    IStockMovementRepository movements,
    StockPostingService postingService,
    TimeProvider timeProvider) : ICommandHandler<ApproveStockDocumentCommand>
{
    public async Task<Unit> Handle(ApproveStockDocumentCommand command, CancellationToken cancellationToken)
    {
        var document = await documents.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Stok fişi", command.Id);

        var productIds = document.Lines.Select(l => l.ProductId).Distinct().ToList();
        var warehouseIds = new[] { document.WarehouseId, document.DestinationWarehouseId ?? Guid.Empty }
            .Where(id => id != Guid.Empty).Distinct().ToList();

        var keys = productIds.SelectMany(p => warehouseIds.Select(w => (p, w))).ToList();

        var context = new PostingContext(
            await products.GetByIdsAsync(productIds, cancellationToken),
            await warehouses.GetByIdsAsync(warehouseIds, cancellationToken),
            await balances.GetAsync(keys, cancellationToken));

        var newMovements = postingService.Approve(document, context, timeProvider.GetUtcNow().UtcDateTime);

        balances.AddRange(context.NewBalances);
        movements.AddRange(newMovements);
        return Unit.Value;
    }
}

// =============== İptal ===============

public sealed record CancelStockDocumentCommand(Guid Id, string Reason) : ICommand;

internal sealed class CancelStockDocumentValidator : AbstractValidator<CancelStockDocumentCommand>
{
    public CancelStockDocumentValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.Reason).NotEmpty().MaximumLength(StockDocument.DescriptionMaxLength).WithName("İptal nedeni");
    }
}

internal sealed class CancelStockDocumentHandler(
    IStockDocumentRepository documents,
    IProductRepository products,
    IWarehouseRepository warehouses,
    IStockBalanceRepository balances,
    IStockMovementRepository movements,
    StockPostingService postingService,
    TimeProvider timeProvider) : ICommandHandler<CancelStockDocumentCommand>
{
    public async Task<Unit> Handle(CancelStockDocumentCommand command, CancellationToken cancellationToken)
    {
        var document = await documents.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Stok fişi", command.Id);

        var original = await movements.GetByDocumentIdAsync(document.Id, cancellationToken);
        var keys = original.Select(m => (m.ProductId, m.WarehouseId)).Distinct().ToList();

        var context = new PostingContext(
            await products.GetByIdsAsync(original.Select(m => m.ProductId).Distinct(), cancellationToken),
            await warehouses.GetByIdsAsync(original.Select(m => m.WarehouseId).Distinct(), cancellationToken),
            await balances.GetAsync(keys, cancellationToken));

        var reversals = postingService.Cancel(document, command.Reason, original, context,
            timeProvider.GetUtcNow().UtcDateTime);

        balances.AddRange(context.NewBalances);
        movements.AddRange(reversals);
        return Unit.Value;
    }
}

internal static class StockDocumentGuards
{
    /// <summary>Saat dilimi farklarını tolere etmek için UTC'ye göre bir gün ileriye kadar izin verilir.</summary>
    public static bool NotInFuture(DateTime? date) => date is null || date.Value.Date <= DateTime.UtcNow.Date.AddDays(1);

    /// <summary>Sayım fişleri için ürünlerin depodaki güncel (sayım anındaki) miktarlarını döndürür.</summary>
    public static async Task<Dictionary<Guid, decimal?>> CountSnapshotAsync(
        IStockBalanceRepository balances, StockDocument document, IEnumerable<Guid> productIds, CancellationToken cancellationToken)
    {
        var ids = productIds.Distinct().ToList();
        if (document.Type != StockDocumentType.Count || ids.Count == 0)
            return new Dictionary<Guid, decimal?>();

        var existing = await balances.GetAsync(ids.Select(p => (p, document.WarehouseId)), cancellationToken);
        return ids.ToDictionary(id => id, id => (decimal?)(existing.FirstOrDefault(b => b.ProductId == id)?.Quantity ?? 0m));
    }

    public static async Task EnsureProductsExistAsync(
        IProductRepository products, IEnumerable<Guid> productIds, CancellationToken cancellationToken)
    {
        var ids = productIds.Distinct().ToList();
        if (ids.Count == 0)
            return;

        var found = await products.GetByIdsAsync(ids, cancellationToken);
        var missing = ids.FirstOrDefault(id => found.All(p => p.Id != id));
        if (missing != Guid.Empty)
            throw new NotFoundException("Ürün", missing);

        var inactive = found.FirstOrDefault(p => !p.IsActive);
        if (inactive is not null)
            throw new DomainException(InventoryErrors.ProductInactive, $"Pasif ürün fişe eklenemez: {inactive.Sku}");
    }
}
