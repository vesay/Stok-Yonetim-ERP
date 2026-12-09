using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using StokYonetim.Application.Abstractions;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Domain.Alerts;
using StokYonetim.Domain.Common;
using StokYonetim.Domain.Inventory;

namespace StokYonetim.Application.Features.Alerts;

// =============== Domain event handler'ları (Outbox'tan çağrılır) ===============

/// <summary>Kritik stok seviyesine inildiğinde kalıcı bir uyarı kaydı oluşturur.</summary>
internal sealed class CreateAlertOnLowStockHandler(
    IStockAlertRepository alerts,
    IUnitOfWork unitOfWork,
    TimeProvider timeProvider,
    ILogger<CreateAlertOnLowStockHandler> logger) : IDomainEventHandler<LowStockLevelReachedEvent>
{
    public async Task Handle(LowStockLevelReachedEvent domainEvent, CancellationToken cancellationToken)
    {
        // Idempotency: aynı event ikinci kez işlenirse yeni uyarı üretme.
        if (await alerts.ExistsForEventAsync(domainEvent.EventId, cancellationToken))
            return;

        alerts.Add(StockAlert.Create(domainEvent.ProductId, domainEvent.WarehouseId,
            domainEvent.CurrentQuantity, domainEvent.MinimumStockLevel,
            domainEvent.EventId, timeProvider.GetUtcNow().UtcDateTime));

        await unitOfWork.SaveChangesAsync(cancellationToken);

        logger.LogWarning(
            "Kritik stok uyarısı: Ürün {ProductId}, Depo {WarehouseId}, Miktar {Quantity}, Kritik seviye {Minimum}",
            domainEvent.ProductId, domainEvent.WarehouseId, domainEvent.CurrentQuantity, domainEvent.MinimumStockLevel);
    }
}

internal sealed class LogStockDocumentEventsHandler(ILogger<LogStockDocumentEventsHandler> logger)
    : IDomainEventHandler<StockDocumentApprovedEvent>, IDomainEventHandler<StockDocumentCancelledEvent>
{
    public Task Handle(StockDocumentApprovedEvent domainEvent, CancellationToken cancellationToken)
    {
        logger.LogInformation("Stok fişi onaylandı: {DocumentNumber} ({Type})", domainEvent.DocumentNumber, domainEvent.Type);
        return Task.CompletedTask;
    }

    public Task Handle(StockDocumentCancelledEvent domainEvent, CancellationToken cancellationToken)
    {
        logger.LogInformation("Stok fişi iptal edildi: {DocumentNumber}, Onaylıydı: {WasApproved}, Neden: {Reason}",
            domainEvent.DocumentNumber, domainEvent.WasApproved, domainEvent.Reason);
        return Task.CompletedTask;
    }
}

// =============== Komutlar ===============

public sealed record AcknowledgeStockAlertCommand(Guid Id) : ICommand;

internal sealed class AcknowledgeStockAlertHandler(
    IStockAlertRepository alerts, ICurrentUser currentUser, TimeProvider timeProvider)
    : ICommandHandler<AcknowledgeStockAlertCommand>
{
    public async Task<Unit> Handle(AcknowledgeStockAlertCommand command, CancellationToken cancellationToken)
    {
        var alert = await alerts.GetByIdAsync(command.Id, cancellationToken)
            ?? throw new NotFoundException("Stok uyarısı", command.Id);

        alert.Acknowledge(currentUser.UserName, timeProvider.GetUtcNow().UtcDateTime);
        return Unit.Value;
    }
}

// =============== Sorgular ===============

public sealed record StockAlertDto(
    Guid Id,
    Guid ProductId,
    string? Sku,
    string? ProductName,
    Guid WarehouseId,
    string? WarehouseName,
    decimal Quantity,
    decimal MinimumStockLevel,
    DateTime CreatedAtUtc,
    bool IsAcknowledged,
    DateTime? AcknowledgedAtUtc,
    string? AcknowledgedBy);

public sealed record GetStockAlertsQuery(bool OnlyOpen = true, int Page = 1, int PageSize = 50)
    : IQuery<PagedResult<StockAlertDto>>;

internal sealed class GetStockAlertsHandler(IReadDbContext db) : IQueryHandler<GetStockAlertsQuery, PagedResult<StockAlertDto>>
{
    public async Task<PagedResult<StockAlertDto>> Handle(GetStockAlertsQuery query, CancellationToken cancellationToken)
    {
        var alerts = db.StockAlerts;
        if (query.OnlyOpen)
            alerts = alerts.Where(a => !a.IsAcknowledged);

        var products = db.Products.IgnoreQueryFilters();
        var warehouses = db.Warehouses.IgnoreQueryFilters();

        return await alerts
            .OrderByDescending(a => a.CreatedAtUtc)
            .Select(a => new StockAlertDto(
                a.Id, a.ProductId,
                products.Where(p => p.Id == a.ProductId).Select(p => p.Sku.Value).FirstOrDefault(),
                products.Where(p => p.Id == a.ProductId).Select(p => p.Name).FirstOrDefault(),
                a.WarehouseId,
                warehouses.Where(w => w.Id == a.WarehouseId).Select(w => w.Name).FirstOrDefault(),
                a.Quantity, a.MinimumStockLevel, a.CreatedAtUtc, a.IsAcknowledged, a.AcknowledgedAtUtc, a.AcknowledgedBy))
            .ToPagedResultAsync(query.Page, query.PageSize, cancellationToken);
    }
}
