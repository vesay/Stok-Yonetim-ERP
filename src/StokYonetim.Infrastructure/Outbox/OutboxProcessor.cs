using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using StokYonetim.Application.Abstractions;
using StokYonetim.Domain.Common;
using StokYonetim.Infrastructure.Persistence;

namespace StokYonetim.Infrastructure.Outbox;

/// <summary>
/// Bekleyen Outbox mesajlarını okuyup ilgili <see cref="IDomainEventHandler{TEvent}"/>'lara iletir.
/// Hata alan mesajlar <see cref="OutboxOptions.MaxAttempts"/> kadar yeniden denenir.
/// </summary>
public sealed class OutboxProcessor(
    AppDbContext db,
    IServiceProvider serviceProvider,
    TimeProvider timeProvider,
    IOptions<OutboxOptions> options,
    ILogger<OutboxProcessor> logger)
{
    private static readonly System.Reflection.Assembly DomainAssembly = typeof(IDomainEvent).Assembly;

    /// <returns>Başarıyla işlenen mesaj sayısı.</returns>
    public async Task<int> ProcessPendingAsync(CancellationToken cancellationToken = default)
    {
        var settings = options.Value;
        var messages = await db.OutboxMessages
            .Where(m => m.ProcessedOnUtc == null && m.Attempts < settings.MaxAttempts)
            .OrderBy(m => m.OccurredOnUtc)
            .Take(settings.BatchSize)
            .ToListAsync(cancellationToken);

        var processed = 0;
        foreach (var message in messages)
        {
            try
            {
                var eventType = DomainAssembly.GetType(message.Type)
                    ?? throw new InvalidOperationException($"Event tipi çözümlenemedi: {message.Type}");

                var domainEvent = (IDomainEvent)(JsonSerializer.Deserialize(message.Content, eventType, OutboxMessage.SerializerOptions)
                    ?? throw new InvalidOperationException("Event içeriği boş."));

                await DispatchAsync(domainEvent, cancellationToken);

                message.ProcessedOnUtc = timeProvider.GetUtcNow().UtcDateTime;
                message.Error = null;
                processed++;
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                message.Attempts++;
                message.Error = ex.ToString()[..Math.Min(ex.ToString().Length, 2000)];
                logger.LogError(ex, "Outbox mesajı işlenemedi: {MessageId} ({Type}), deneme {Attempts}",
                    message.Id, message.Type, message.Attempts);
            }
        }

        if (messages.Count > 0)
            await db.SaveChangesAsync(cancellationToken);

        return processed;
    }

    private async Task DispatchAsync(IDomainEvent domainEvent, CancellationToken cancellationToken)
    {
        var handlerType = typeof(IDomainEventHandler<>).MakeGenericType(domainEvent.GetType());
        var handleMethod = handlerType.GetMethod(nameof(IDomainEventHandler<IDomainEvent>.Handle))!;

        foreach (var handler in serviceProvider.GetServices(handlerType))
            await (Task)handleMethod.Invoke(handler, [domainEvent, cancellationToken])!;
    }
}

/// <summary>Outbox'ı belirli aralıklarla işleyen arka plan servisi.</summary>
public sealed class OutboxBackgroundService(
    IServiceScopeFactory scopeFactory,
    IOptions<OutboxOptions> options,
    ILogger<OutboxBackgroundService> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.Value.Enabled)
        {
            logger.LogInformation("Outbox arka plan işleyicisi devre dışı.");
            return;
        }

        var interval = TimeSpan.FromMilliseconds(Math.Max(100, options.Value.PollingIntervalMs));

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await using var scope = scopeFactory.CreateAsyncScope();
                var processor = scope.ServiceProvider.GetRequiredService<OutboxProcessor>();
                await processor.ProcessPendingAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogError(ex, "Outbox işlenirken beklenmeyen hata");
            }

            try
            {
                await Task.Delay(interval, stoppingToken);
            }
            catch (OperationCanceledException)
            {
                break;
            }
        }
    }
}
