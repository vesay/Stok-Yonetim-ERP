using StokYonetim.Domain.Common;

namespace StokYonetim.Domain.Inventory;

/// <summary>
/// Ürün × Depo bazında anlık stok bakiyesi ve ağırlıklı ortalama maliyet.
/// Stok hiçbir koşulda eksiye düşmez.
/// </summary>
public sealed class StockBalance : AggregateRoot<Guid>
{
    private const int CostDecimals = 4;

    public Guid ProductId { get; private set; }
    public Guid WarehouseId { get; private set; }
    public decimal Quantity { get; private set; }

    /// <summary>Ağırlıklı ortalama birim maliyet (TRY, KDV hariç).</summary>
    public decimal AverageCost { get; private set; }

    public DateTime? LastMovementAtUtc { get; private set; }

    /// <summary>İyimser eşzamanlılık kontrolü için sürüm numarası.</summary>
    public int Version { get; private set; }

    public decimal TotalValue => Math.Round(Quantity * AverageCost, 2, MidpointRounding.AwayFromZero);

    private StockBalance() { }

    public static StockBalance Create(Guid productId, Guid warehouseId) => new()
    {
        Id = Guid.NewGuid(),
        ProductId = productId,
        WarehouseId = warehouseId
    };

    /// <summary>
    /// Stok girişi. Yeni ortalama = (mevcut miktar × mevcut ort. + giren miktar × giriş maliyeti) / yeni miktar.
    /// </summary>
    public void Increase(decimal quantity, decimal unitCost, DateTime utcNow)
    {
        EnsurePositive(quantity);
        if (unitCost < 0)
            throw new DomainException(InventoryErrors.InvalidMovementCost, "Birim maliyet negatif olamaz.");

        var newQuantity = Quantity + quantity;
        AverageCost = Math.Round((Quantity * AverageCost + quantity * unitCost) / newQuantity,
            CostDecimals, MidpointRounding.AwayFromZero);
        Quantity = newQuantity;
        Touch(utcNow);
    }

    /// <summary>Stok çıkışı. Ortalama maliyet değişmez; çıkış bu maliyetten yapılır.</summary>
    /// <returns>Çıkışta kullanılan birim maliyet.</returns>
    public decimal Decrease(decimal quantity, DateTime utcNow, decimal minimumStockLevel = 0)
    {
        EnsurePositive(quantity);
        EnsureAvailable(quantity);

        var previousQuantity = Quantity;
        Quantity -= quantity;
        Touch(utcNow);
        CheckLowStock(previousQuantity, minimumStockLevel);
        return AverageCost;
    }

    /// <summary>
    /// Daha önce yapılmış bir girişin geri alınması (iptal). Ortalama maliyet,
    /// giriş öncesi değere geri hesaplanır.
    /// </summary>
    public void ReverseIncrease(decimal quantity, decimal unitCost, DateTime utcNow, decimal minimumStockLevel = 0)
    {
        EnsurePositive(quantity);
        EnsureAvailable(quantity);

        var previousQuantity = Quantity;
        var newQuantity = Quantity - quantity;
        if (newQuantity > 0)
        {
            var recalculated = (Quantity * AverageCost - quantity * unitCost) / newQuantity;
            AverageCost = Math.Round(Math.Max(0, recalculated), CostDecimals, MidpointRounding.AwayFromZero);
        }

        Quantity = newQuantity;
        Touch(utcNow);
        CheckLowStock(previousQuantity, minimumStockLevel);
    }

    public bool HasEnough(decimal quantity) => Quantity >= quantity;

    /// <summary>
    /// Ürünün kritik stok seviyesi değiştiğinde çağrılır. Bakiye eski seviyeye göre kritik değilken
    /// yeni seviyeye göre kritik hale geldiyse uyarı event'i üretir (stok hareketi olmadan).
    /// </summary>
    public void ReevaluateMinimumLevel(decimal previousMinimum, decimal newMinimum)
    {
        var wasBelow = previousMinimum > 0 && Quantity <= previousMinimum;
        var isBelow = newMinimum > 0 && Quantity <= newMinimum;
        if (isBelow && !wasBelow)
            RaiseDomainEvent(new LowStockLevelReachedEvent(ProductId, WarehouseId, Quantity, newMinimum));
    }

    private void EnsureAvailable(decimal quantity)
    {
        if (quantity > Quantity)
            throw new DomainException(InventoryErrors.InsufficientStock,
                $"Yetersiz stok. Mevcut: {Quantity:0.####}, istenen: {quantity:0.####}.");
    }

    private static void EnsurePositive(decimal quantity)
    {
        if (quantity <= 0)
            throw new DomainException(InventoryErrors.InvalidMovementQuantity, "Hareket miktarı sıfırdan büyük olmalıdır.");
    }

    private void CheckLowStock(decimal previousQuantity, decimal minimumStockLevel)
    {
        // Yalnızca eşik ilk kez aşağı yönde geçildiğinde uyarı üret (her çıkışta tekrar etmesin).
        if (minimumStockLevel > 0 && previousQuantity > minimumStockLevel && Quantity <= minimumStockLevel)
            RaiseDomainEvent(new LowStockLevelReachedEvent(ProductId, WarehouseId, Quantity, minimumStockLevel));
    }

    private void Touch(DateTime utcNow)
    {
        LastMovementAtUtc = utcNow;
        Version++;
    }
}
