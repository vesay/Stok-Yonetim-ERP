using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using StokYonetim.Application.Abstractions;
using StokYonetim.Domain.Common;
using StokYonetim.Infrastructure.Outbox;

namespace StokYonetim.Infrastructure.Persistence;

/// <summary>
/// Audit alanlarını (oluşturan/güncelleyen) doldurur ve silme işlemlerini soft delete'e çevirir.
/// </summary>
public sealed class AuditingInterceptor(ICurrentUser currentUser, TimeProvider timeProvider) : SaveChangesInterceptor
{
    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        Apply(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        Apply(eventData.Context);
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    private void Apply(DbContext? context)
    {
        if (context is null)
            return;

        context.ChangeTracker.DetectChanges();
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var user = currentUser.UserName;

        foreach (var entry in context.ChangeTracker.Entries().ToList())
        {
            if (entry is { State: EntityState.Deleted, Entity: ISoftDeletable softDeletable })
            {
                entry.State = EntityState.Modified;
                softDeletable.MarkAsDeleted(now, user);

                // Aynı tabloda tutulan owned tipler (örn. Sku) de silinmiş işaretlenir; bunları geri al.
                foreach (var reference in entry.References)
                {
                    if (reference.TargetEntry is { } target && target.Metadata.IsOwned())
                        target.State = EntityState.Unchanged;
                }
            }

            if (entry.Entity is not IAuditableEntity auditable)
                continue;

            switch (entry.State)
            {
                case EntityState.Added:
                    auditable.SetCreated(now, user);
                    break;
                case EntityState.Modified:
                    auditable.SetUpdated(now, user);
                    break;
            }
        }
    }
}

/// <summary>
/// Aggregate'lerde biriken domain event'leri, aynı transaction içinde OutboxMessages tablosuna yazar.
/// Böylece veri değişikliği ile event kaydı ya birlikte başarılı olur ya da birlikte geri alınır.
/// </summary>
public sealed class OutboxInterceptor : SaveChangesInterceptor
{
    public override InterceptionResult<int> SavingChanges(DbContextEventData eventData, InterceptionResult<int> result)
    {
        WriteOutbox(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
    {
        WriteOutbox(eventData.Context);
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    private static void WriteOutbox(DbContext? context)
    {
        if (context is null)
            return;

        var events = context.ChangeTracker
            .Entries<IHasDomainEvents>()
            .Select(e => e.Entity)
            .SelectMany(aggregate =>
            {
                var pending = aggregate.DomainEvents.ToList();
                aggregate.ClearDomainEvents();
                return pending;
            })
            .ToList();

        if (events.Count == 0)
            return;

        context.Set<OutboxMessage>().AddRange(events.Select(e => new OutboxMessage
        {
            Id = e.EventId,
            Type = e.GetType().FullName!,
            Content = JsonSerializer.Serialize(e, e.GetType(), OutboxMessage.SerializerOptions),
            OccurredOnUtc = e.OccurredOnUtc
        }));
    }
}
