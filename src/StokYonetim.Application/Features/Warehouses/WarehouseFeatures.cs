using FluentValidation;
using Microsoft.EntityFrameworkCore;
using StokYonetim.Application.Abstractions;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Warehouses;

namespace StokYonetim.Application.Features.Warehouses;

// =============== Komutlar ===============

public sealed record CreateWarehouseCommand(string Code, string Name, string? Address) : ICommand<Guid>;

internal sealed class CreateWarehouseValidator : AbstractValidator<CreateWarehouseCommand>
{
    public CreateWarehouseValidator()
    {
        RuleFor(x => x.Code).NotEmpty().MaximumLength(Warehouse.CodeMaxLength).WithName("Depo kodu");
        RuleFor(x => x.Name).NotEmpty().MaximumLength(Warehouse.NameMaxLength).WithName("Depo adı");
        RuleFor(x => x.Address).MaximumLength(Warehouse.AddressMaxLength).WithName("Adres");
    }
}

internal sealed class CreateWarehouseHandler(IWarehouseRepository warehouses) : ICommandHandler<CreateWarehouseCommand, Guid>
{
    public async Task<Guid> Handle(CreateWarehouseCommand command, CancellationToken cancellationToken)
    {
        var warehouse = Warehouse.Create(command.Code, command.Name, command.Address);

        if (await warehouses.CodeExistsAsync(warehouse.Code, cancellationToken))
            throw new ConflictException($"'{warehouse.Code}' kodlu bir depo zaten var.");

        warehouses.Add(warehouse);
        return warehouse.Id;
    }
}

public sealed record UpdateWarehouseCommand(Guid Id, string Name, string? Address) : ICommand;

internal sealed class UpdateWarehouseValidator : AbstractValidator<UpdateWarehouseCommand>
{
    public UpdateWarehouseValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.Name).NotEmpty().MaximumLength(Warehouse.NameMaxLength).WithName("Depo adı");
        RuleFor(x => x.Address).MaximumLength(Warehouse.AddressMaxLength).WithName("Adres");
    }
}

internal sealed class UpdateWarehouseHandler(IWarehouseRepository warehouses) : ICommandHandler<UpdateWarehouseCommand>
{
    public async Task<Unit> Handle(UpdateWarehouseCommand command, CancellationToken cancellationToken)
    {
        var warehouse = await warehouses.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Depo", command.Id);

        warehouse.Update(command.Name, command.Address);
        return Unit.Value;
    }
}

public sealed record SetWarehouseStatusCommand(Guid Id, bool IsActive) : ICommand;

internal sealed class SetWarehouseStatusHandler(IWarehouseRepository warehouses) : ICommandHandler<SetWarehouseStatusCommand>
{
    public async Task<Unit> Handle(SetWarehouseStatusCommand command, CancellationToken cancellationToken)
    {
        var warehouse = await warehouses.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Depo", command.Id);

        if (command.IsActive) warehouse.Activate();
        else warehouse.Deactivate();
        return Unit.Value;
    }
}

public sealed record DeleteWarehouseCommand(Guid Id) : ICommand;

internal sealed class DeleteWarehouseHandler(IWarehouseRepository warehouses, IStockBalanceRepository balances)
    : ICommandHandler<DeleteWarehouseCommand>
{
    public async Task<Unit> Handle(DeleteWarehouseCommand command, CancellationToken cancellationToken)
    {
        var warehouse = await warehouses.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Depo", command.Id);

        if (await balances.HasStockInWarehouseAsync(warehouse.Id, cancellationToken))
            throw new ConflictException("İçinde stok bulunan bir depo silinemez. Önce stokları transfer edin.");

        warehouses.Remove(warehouse);
        return Unit.Value;
    }
}

// =============== Sorgular ===============

public sealed record WarehouseDto(
    Guid Id,
    string Code,
    string Name,
    string? Address,
    bool IsActive,
    DateTime CreatedAtUtc);

public sealed record GetWarehousesQuery(bool IncludeInactive = true) : IQuery<IReadOnlyList<WarehouseDto>>;

internal sealed class GetWarehousesHandler(IReadDbContext db) : IQueryHandler<GetWarehousesQuery, IReadOnlyList<WarehouseDto>>
{
    public async Task<IReadOnlyList<WarehouseDto>> Handle(GetWarehousesQuery query, CancellationToken cancellationToken)
    {
        var warehouses = db.Warehouses;
        if (!query.IncludeInactive)
            warehouses = warehouses.Where(w => w.IsActive);

        return await warehouses
            .OrderBy(w => w.Code)
            .Select(w => new WarehouseDto(w.Id, w.Code, w.Name, w.Address, w.IsActive, w.CreatedAtUtc))
            .ToListAsync(cancellationToken);
    }
}

public sealed record GetWarehouseByIdQuery(Guid Id) : IQuery<WarehouseDto>;

internal sealed class GetWarehouseByIdHandler(IReadDbContext db) : IQueryHandler<GetWarehouseByIdQuery, WarehouseDto>
{
    public async Task<WarehouseDto> Handle(GetWarehouseByIdQuery query, CancellationToken cancellationToken) =>
        await db.Warehouses
            .Where(w => w.Id == query.Id)
            .Select(w => new WarehouseDto(w.Id, w.Code, w.Name, w.Address, w.IsActive, w.CreatedAtUtc))
            .FirstOrDefaultAsync(cancellationToken)
        ?? throw new NotFoundException("Depo", query.Id);
}
