using StokYonetim.Domain.Common;

namespace StokYonetim.Domain.Inventory;

/// <summary>
/// Stok fişi aggregate'i. Taslak olarak oluşturulur, satırları düzenlenir; onaylandığında
/// <see cref="StockPostingService"/> tarafından stok bakiyelerine yansıtılır.
/// Onaylı bir fiş iptal edildiğinde ters kayıt atılır.
/// </summary>
public sealed class StockDocument : AuditableAggregateRoot<Guid>
{
    public const int DocumentNumberMaxLength = 30;
    public const int DescriptionMaxLength = 500;

    private readonly List<StockDocumentLine> _lines = new();

    public string DocumentNumber { get; private set; } = null!;
    public StockDocumentType Type { get; private set; }
    public StockDocumentStatus Status { get; private set; }

    /// <summary>Giriş/Çıkış/Sayım için işlem deposu; Transfer için kaynak depo.</summary>
    public Guid WarehouseId { get; private set; }

    /// <summary>Yalnızca transfer fişlerinde hedef depo.</summary>
    public Guid? DestinationWarehouseId { get; private set; }

    public DateTime DocumentDate { get; private set; }
    public string? Description { get; private set; }

    public DateTime? ApprovedAtUtc { get; private set; }
    public DateTime? CancelledAtUtc { get; private set; }
    public string? CancellationReason { get; private set; }

    public IReadOnlyCollection<StockDocumentLine> Lines => _lines.AsReadOnly();

    private StockDocument() { }

    public static StockDocument Create(
        string documentNumber,
        StockDocumentType type,
        Guid warehouseId,
        Guid? destinationWarehouseId,
        DateTime documentDate,
        string? description = null)
    {
        if (!Enum.IsDefined(type))
            throw new DomainException(InventoryErrors.InvalidType, "Geçersiz fiş türü.");

        Guard.NotEmpty(warehouseId, InventoryErrors.InvalidWarehouse, "Fiş için depo seçilmelidir.");

        if (destinationWarehouseId == Guid.Empty)
            destinationWarehouseId = null;

        if (type == StockDocumentType.Transfer)
        {
            if (destinationWarehouseId is null)
                throw new DomainException(InventoryErrors.DestinationRequired, "Transfer fişi için hedef depo seçilmelidir.");
            if (destinationWarehouseId == warehouseId)
                throw new DomainException(InventoryErrors.SameWarehouseTransfer, "Kaynak ve hedef depo aynı olamaz.");
        }
        else if (destinationWarehouseId is not null)
        {
            throw new DomainException(InventoryErrors.DestinationNotAllowed, "Hedef depo yalnızca transfer fişlerinde kullanılabilir.");
        }

        var document = new StockDocument
        {
            Id = Guid.NewGuid(),
            DocumentNumber = Guard.NotEmpty(documentNumber, InventoryErrors.InvalidDocumentNumber,
                "Fiş numarası boş olamaz.", DocumentNumberMaxLength),
            Type = type,
            Status = StockDocumentStatus.Draft,
            WarehouseId = warehouseId,
            DestinationWarehouseId = destinationWarehouseId
        };
        document.UpdateHeader(documentDate, description);
        return document;
    }

    public bool IsDraft => Status == StockDocumentStatus.Draft;

    public void UpdateHeader(DateTime documentDate, string? description)
    {
        EnsureDraft();
        DocumentDate = documentDate.Date;
        Description = Guard.Optional(description, DescriptionMaxLength, InventoryErrors.InvalidDescription,
            $"Fiş açıklaması en fazla {DescriptionMaxLength} karakter olabilir.");
    }

    public StockDocumentLine AddLine(Guid productId, decimal quantity, decimal? unitCost = null)
    {
        EnsureDraft();
        Guard.NotEmpty(productId, InventoryErrors.ProductNotFound, "Satır için ürün seçilmelidir.");

        if (_lines.Any(l => l.ProductId == productId))
            throw new DomainException(InventoryErrors.DuplicateProduct,
                "Aynı ürün bir fişte birden fazla satırda yer alamaz; mevcut satırın miktarını güncelleyin.");

        var (validQuantity, validCost) = ValidateLine(quantity, unitCost);
        var line = new StockDocumentLine(Id, productId, validQuantity, validCost);
        _lines.Add(line);
        return line;
    }

    public void UpdateLine(Guid lineId, decimal quantity, decimal? unitCost = null)
    {
        EnsureDraft();
        var line = FindLine(lineId);
        var (validQuantity, validCost) = ValidateLine(quantity, unitCost);
        line.Change(validQuantity, validCost);
    }

    public void RemoveLine(Guid lineId)
    {
        EnsureDraft();
        _lines.Remove(FindLine(lineId));
    }

    /// <summary>Fişin onaylanabilir durumda olduğunu doğrular.</summary>
    public void EnsureCanBeApproved()
    {
        EnsureDraft();
        if (_lines.Count == 0)
            throw new DomainException(InventoryErrors.NoLines, "Satırı olmayan bir fiş onaylanamaz.");
    }

    /// <summary>Stok kayıtları atıldıktan sonra <see cref="StockPostingService"/> tarafından çağrılır.</summary>
    internal void MarkAsApproved(DateTime utcNow)
    {
        EnsureCanBeApproved();
        Status = StockDocumentStatus.Approved;
        ApprovedAtUtc = utcNow;
        RaiseDomainEvent(new StockDocumentApprovedEvent(Id, DocumentNumber, Type));
    }

    internal void MarkAsCancelled(string reason, DateTime utcNow)
    {
        if (Status == StockDocumentStatus.Cancelled)
            throw new DomainException(InventoryErrors.AlreadyCancelled, "Fiş zaten iptal edilmiş.");

        var wasApproved = Status == StockDocumentStatus.Approved;
        Status = StockDocumentStatus.Cancelled;
        CancelledAtUtc = utcNow;
        CancellationReason = Guard.NotEmpty(reason, InventoryErrors.InvalidDescription, "İptal nedeni boş olamaz.", DescriptionMaxLength);
        RaiseDomainEvent(new StockDocumentCancelledEvent(Id, DocumentNumber, wasApproved, CancellationReason));
    }

    private (decimal Quantity, decimal? UnitCost) ValidateLine(decimal quantity, decimal? unitCost)
    {
        if (Type == StockDocumentType.Count)
        {
            if (quantity < 0)
                throw new DomainException(InventoryErrors.InvalidQuantity, "Sayılan miktar negatif olamaz.");
            return (quantity, null);
        }

        if (quantity <= 0)
            throw new DomainException(InventoryErrors.InvalidQuantity, "Miktar sıfırdan büyük olmalıdır.");

        if (Type == StockDocumentType.Receipt)
        {
            if (unitCost is null)
                throw new DomainException(InventoryErrors.UnitCostRequired, "Giriş fişinde birim maliyet girilmelidir.");
            if (unitCost < 0)
                throw new DomainException(InventoryErrors.InvalidUnitCost, "Birim maliyet negatif olamaz.");
            return (quantity, unitCost);
        }

        // Çıkış ve transferde maliyet, ağırlıklı ortalama maliyetten otomatik hesaplanır.
        return (quantity, null);
    }

    private StockDocumentLine FindLine(Guid lineId) =>
        _lines.FirstOrDefault(l => l.Id == lineId)
        ?? throw new DomainException(InventoryErrors.LineNotFound, "Fiş satırı bulunamadı.");

    private void EnsureDraft()
    {
        if (Status != StockDocumentStatus.Draft)
            throw new DomainException(InventoryErrors.NotDraft, "Yalnızca taslak durumundaki fişler değiştirilebilir.");
    }
}
