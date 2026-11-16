namespace StokYonetim.Domain.Common;

/// <summary>Oluşturma/güncelleme bilgileri altyapı tarafından otomatik doldurulur.</summary>
public interface IAuditableEntity
{
    DateTime CreatedAtUtc { get; }
    string? CreatedBy { get; }
    DateTime? UpdatedAtUtc { get; }
    string? UpdatedBy { get; }

    void SetCreated(DateTime utcNow, string? user);
    void SetUpdated(DateTime utcNow, string? user);
}

/// <summary>Fiziksel olarak silinmeyen, yalnızca silindi olarak işaretlenen varlıklar.</summary>
public interface ISoftDeletable
{
    bool IsDeleted { get; }
    DateTime? DeletedAtUtc { get; }
    string? DeletedBy { get; }

    void MarkAsDeleted(DateTime utcNow, string? user);
}

/// <summary>Audit alanlarını hazır sunan aggregate tabanı.</summary>
public abstract class AuditableAggregateRoot<TId> : AggregateRoot<TId>, IAuditableEntity
    where TId : notnull
{
    protected AuditableAggregateRoot() { }
    protected AuditableAggregateRoot(TId id) : base(id) { }

    public DateTime CreatedAtUtc { get; private set; }
    public string? CreatedBy { get; private set; }
    public DateTime? UpdatedAtUtc { get; private set; }
    public string? UpdatedBy { get; private set; }

    public void SetCreated(DateTime utcNow, string? user)
    {
        CreatedAtUtc = utcNow;
        CreatedBy = user;
    }

    public void SetUpdated(DateTime utcNow, string? user)
    {
        UpdatedAtUtc = utcNow;
        UpdatedBy = user;
    }
}

/// <summary>Audit + soft delete davranışını hazır sunan aggregate tabanı.</summary>
public abstract class SoftDeletableAggregateRoot<TId> : AuditableAggregateRoot<TId>, ISoftDeletable
    where TId : notnull
{
    protected SoftDeletableAggregateRoot() { }
    protected SoftDeletableAggregateRoot(TId id) : base(id) { }

    public bool IsDeleted { get; private set; }
    public DateTime? DeletedAtUtc { get; private set; }
    public string? DeletedBy { get; private set; }

    public void MarkAsDeleted(DateTime utcNow, string? user)
    {
        IsDeleted = true;
        DeletedAtUtc = utcNow;
        DeletedBy = user;
    }
}
