using StokYonetim.Domain.Common;
using StokYonetim.Domain.Products;
using StokYonetim.Domain.Warehouses;

namespace StokYonetim.Domain.Inventory;

/// <summary>
/// Domain servisi: Fiş (StockDocument) ile stok bakiyeleri (StockBalance) arasındaki
/// koordinasyonu tek bir tutarlı işlemde yönetir. Altyapıdan bağımsızdır (IO yapmaz).
/// </summary>
public sealed class StockPostingService
{
    /// <summary>Taslak fişi onaylar, bakiyeleri günceller ve hareket kayıtlarını üretir.</summary>
    public IReadOnlyList<StockMovement> Approve(StockDocument document, PostingContext context, DateTime utcNow)
    {
        document.EnsureCanBeApproved();

        EnsureWarehouseActive(context.GetWarehouse(document.WarehouseId));
        if (document.DestinationWarehouseId is { } destinationId)
            EnsureWarehouseActive(context.GetWarehouse(destinationId));

        var posting = new Posting(document, context, utcNow);

        foreach (var line in document.Lines)
        {
            var product = context.GetProduct(line.ProductId);
            if (!product.IsActive)
                throw new DomainException(InventoryErrors.ProductInactive,
                    $"Pasif ürün için stok hareketi onaylanamaz: {product.Sku}");

            switch (document.Type)
            {
                case StockDocumentType.Receipt:
                    posting.In(product, document.WarehouseId, line.Quantity, line.UnitCost!.Value);
                    break;

                case StockDocumentType.Issue:
                    posting.Out(product, document.WarehouseId, line.Quantity);
                    break;

                case StockDocumentType.Transfer:
                    // Hedef depoya, kaynak deponun ortalama maliyetiyle giriş yapılır.
                    var transferCost = posting.Out(product, document.WarehouseId, line.Quantity);
                    posting.In(product, document.DestinationWarehouseId!.Value, line.Quantity, transferCost);
                    break;

                case StockDocumentType.Count:
                    // Fark, sayım anındaki sistem miktarına göre hesaplanır ve güncel bakiyeye uygulanır.
                    var balance = context.GetOrCreateBalance(product.Id, document.WarehouseId);
                    var difference = line.Quantity - (line.SystemQuantity ?? balance.Quantity);
                    if (difference > 0)
                        posting.In(product, document.WarehouseId, difference, balance.AverageCost); // sayım fazlası
                    else if (difference < 0)
                        posting.Out(product, document.WarehouseId, -difference);                    // sayım eksiği
                    break;

                default:
                    throw new DomainException(InventoryErrors.InvalidType, "Geçersiz fiş türü.");
            }
        }

        document.MarkAsApproved(utcNow);
        return posting.Movements;
    }

    /// <summary>
    /// Fişi iptal eder. Taslak fişte yalnızca durum değişir; onaylı fişte ise
    /// orijinal hareketler üretim sırasının tersiyle geri alınır (ters kayıt).
    /// </summary>
    public IReadOnlyList<StockMovement> Cancel(
        StockDocument document,
        string reason,
        IReadOnlyCollection<StockMovement> originalMovements,
        PostingContext context,
        DateTime utcNow)
    {
        if (document.Status == StockDocumentStatus.Cancelled)
            throw new DomainException(InventoryErrors.AlreadyCancelled, "Fiş zaten iptal edilmiş.");

        if (document.Status == StockDocumentStatus.Draft)
        {
            document.MarkAsCancelled(reason, utcNow);
            return Array.Empty<StockMovement>();
        }

        var toReverse = originalMovements
            .Where(m => m.StockDocumentId == document.Id && !m.IsReversal)
            .OrderByDescending(m => m.Sequence)
            .ToList();

        var sequence = originalMovements.Count == 0 ? 0 : originalMovements.Max(m => m.Sequence);
        var reversals = new List<StockMovement>();

        foreach (var movement in toReverse)
        {
            var product = context.FindProduct(movement.ProductId);
            var balance = context.GetOrCreateBalance(movement.ProductId, movement.WarehouseId);

            if (movement.Direction == MovementDirection.In)
            {
                // Girişten sonra aynı ürün/depoda başka hareket olduysa ortalama maliyet artık
                // kesin olarak geri hesaplanamaz; bu durumda iptal yerine düzeltme fişi kesilmelidir.
                if (balance.LastMovementAtUtc > movement.OccurredAtUtc)
                    throw new DomainException(InventoryErrors.LaterMovementsExist,
                        $"Fiş iptal edilemez: {product?.Sku.Value ?? movement.ProductId.ToString()} ürününün bu depoda " +
                        "fişten sonra başka hareketleri var. Önce sonraki fişleri iptal edin veya bir düzeltme (çıkış) fişi kesin.");

                if (!balance.HasEnough(movement.Quantity))
                    throw InsufficientStock(product, movement.Quantity, balance,
                        "Fiş iptal edilemez; giriş yapılan stokun bir kısmı kullanılmış.");

                balance.ReverseIncrease(movement.Quantity, movement.UnitCost, utcNow, product?.MinimumStockLevel ?? 0);
                reversals.Add(StockMovement.Create(document, balance, MovementDirection.Out,
                    movement.Quantity, movement.UnitCost, isReversal: true, ++sequence, utcNow));
            }
            else
            {
                balance.Increase(movement.Quantity, movement.UnitCost, utcNow);
                reversals.Add(StockMovement.Create(document, balance, MovementDirection.In,
                    movement.Quantity, movement.UnitCost, isReversal: true, ++sequence, utcNow));
            }
        }

        document.MarkAsCancelled(reason, utcNow);
        return reversals;
    }

    private static void EnsureWarehouseActive(Warehouse warehouse)
    {
        if (!warehouse.IsActive)
            throw new DomainException(InventoryErrors.WarehouseInactive,
                $"Pasif depoda stok hareketi yapılamaz: {warehouse.Code}");
    }

    private static DomainException InsufficientStock(Product? product, decimal requested, StockBalance balance, string prefix) =>
        new(InventoryErrors.InsufficientStock,
            $"{prefix} Ürün: {product?.Sku.Value ?? balance.ProductId.ToString()}, " +
            $"mevcut: {balance.Quantity:0.####}, istenen: {requested:0.####}.");

    /// <summary>Tek bir onay işleminin hareketlerini sıra numarasıyla üreten yardımcı.</summary>
    private sealed class Posting(StockDocument document, PostingContext context, DateTime utcNow)
    {
        private readonly List<StockMovement> _movements = new();

        public IReadOnlyList<StockMovement> Movements => _movements;

        public void In(Product product, Guid warehouseId, decimal quantity, decimal unitCost)
        {
            var balance = context.GetOrCreateBalance(product.Id, warehouseId);
            balance.Increase(quantity, unitCost, utcNow);
            Add(balance, MovementDirection.In, quantity, unitCost);
        }

        /// <returns>Çıkışta kullanılan birim maliyet (ağırlıklı ortalama).</returns>
        public decimal Out(Product product, Guid warehouseId, decimal quantity)
        {
            var balance = context.GetOrCreateBalance(product.Id, warehouseId);
            if (!balance.HasEnough(quantity))
            {
                var warehouse = context.GetWarehouse(warehouseId);
                throw InsufficientStock(product, quantity, balance, $"'{warehouse.Name}' deposunda yetersiz stok.");
            }

            var unitCost = balance.Decrease(quantity, utcNow, product.MinimumStockLevel);
            Add(balance, MovementDirection.Out, quantity, unitCost);
            return unitCost;
        }

        private void Add(StockBalance balance, MovementDirection direction, decimal quantity, decimal unitCost) =>
            _movements.Add(StockMovement.Create(document, balance, direction, quantity, unitCost,
                isReversal: false, sequence: _movements.Count + 1, utcNow));
    }
}
