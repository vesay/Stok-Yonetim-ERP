using StokYonetim.Domain.Common;

namespace StokYonetim.Domain.Inventory;

/// <summary>
/// Değiştirilemez stok hareket kaydı (stok kartı / envanter defteri).
/// Her onay ve iptal işlemi bir veya birden çok hareket üretir.
/// </summary>
public sealed class StockMovement : Entity<Guid>
{
    public Guid ProductId { get; private set; }
    public Guid WarehouseId { get; private set; }
    public Guid StockDocumentId { get; private set; }
    public string DocumentNumber { get; private set; } = null!;
    public StockDocumentType DocumentType { get; private set; }
    public MovementDirection Direction { get; private set; }
    public decimal Quantity { get; private set; }
    public decimal UnitCost { get; private set; }
    public decimal TotalCost { get; private set; }

    /// <summary>Hareket sonrası depodaki miktar.</summary>
    public decimal BalanceAfter { get; private set; }

    /// <summary>Hareket sonrası ağırlıklı ortalama maliyet.</summary>
    public decimal AverageCostAfter { get; private set; }

    /// <summary>Bu hareket bir iptalin ters kaydı mı?</summary>
    public bool IsReversal { get; private set; }

    /// <summary>Kaydın sisteme işlendiği an (onay/iptal zamanı).</summary>
    public DateTime OccurredAtUtc { get; private set; }

    /// <summary>Hareketin ait olduğu fişin belge tarihi. Tarih bazlı raporlar bu alana göre çalışır.</summary>
    public DateTime DocumentDate { get; private set; }

    /// <summary>Fiş içindeki üretim sırası; iptalde hareketler bu sıranın tersiyle geri alınır.</summary>
    public int Sequence { get; private set; }

    private StockMovement() { }

    internal static StockMovement Create(
        StockDocument document,
        StockBalance balanceAfter,
        MovementDirection direction,
        decimal quantity,
        decimal unitCost,
        bool isReversal,
        int sequence,
        DateTime utcNow) => new()
    {
        Id = Guid.NewGuid(),
        Sequence = sequence,
        ProductId = balanceAfter.ProductId,
        WarehouseId = balanceAfter.WarehouseId,
        StockDocumentId = document.Id,
        DocumentNumber = document.DocumentNumber,
        DocumentType = document.Type,
        Direction = direction,
        Quantity = quantity,
        UnitCost = unitCost,
        TotalCost = Math.Round(quantity * unitCost, 2, MidpointRounding.AwayFromZero),
        BalanceAfter = balanceAfter.Quantity,
        AverageCostAfter = balanceAfter.AverageCost,
        IsReversal = isReversal,
        OccurredAtUtc = utcNow,
        DocumentDate = document.DocumentDate
    };
}
