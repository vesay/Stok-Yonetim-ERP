using StokYonetim.Domain.Common;

namespace StokYonetim.Domain.Inventory;

/// <summary>Fiş satırı. Yalnızca <see cref="StockDocument"/> aggregate'i üzerinden değiştirilebilir.</summary>
public sealed class StockDocumentLine : Entity<Guid>
{
    public Guid StockDocumentId { get; private set; }
    public Guid ProductId { get; private set; }

    /// <summary>
    /// Giriş/Çıkış/Transfer için hareket miktarı; Sayım fişinde sayılan (fiili) miktar.
    /// </summary>
    public decimal Quantity { get; private set; }

    /// <summary>Yalnızca giriş fişlerinde girilen birim maliyet (KDV hariç, TRY).</summary>
    public decimal? UnitCost { get; private set; }

    /// <summary>
    /// Yalnızca sayım fişlerinde: sayımın girildiği andaki sistem (defter) miktarı.
    /// Onayda düzeltme = sayılan − bu değer olarak hesaplanır; böylece sayım ile onay arasında
    /// gerçekleşen hareketler düzeltmeyi bozmaz. Eski kayıtlarda boş olabilir (onay anındaki bakiye kullanılır).
    /// </summary>
    public decimal? SystemQuantity { get; private set; }

    private StockDocumentLine() { }

    internal StockDocumentLine(Guid stockDocumentId, Guid productId, decimal quantity, decimal? unitCost, decimal? systemQuantity)
        : base(Guid.NewGuid())
    {
        StockDocumentId = stockDocumentId;
        ProductId = productId;
        Quantity = quantity;
        UnitCost = unitCost;
        SystemQuantity = systemQuantity;
    }

    internal void Change(decimal quantity, decimal? unitCost, decimal? systemQuantity)
    {
        Quantity = quantity;
        UnitCost = unitCost;
        SystemQuantity = systemQuantity;
    }
}
