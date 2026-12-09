namespace StokYonetim.Domain.Inventory;

public static class InventoryErrors
{
    public const string InvalidDocumentNumber = "StockDocument.InvalidDocumentNumber";
    public const string InvalidType = "StockDocument.InvalidType";
    public const string InvalidWarehouse = "StockDocument.InvalidWarehouse";
    public const string DestinationRequired = "StockDocument.DestinationRequired";
    public const string DestinationNotAllowed = "StockDocument.DestinationNotAllowed";
    public const string SameWarehouseTransfer = "StockDocument.SameWarehouseTransfer";
    public const string NotDraft = "StockDocument.NotDraft";
    public const string AlreadyCancelled = "StockDocument.AlreadyCancelled";
    public const string NoLines = "StockDocument.NoLines";
    public const string DuplicateProduct = "StockDocument.DuplicateProduct";
    public const string LineNotFound = "StockDocument.LineNotFound";
    public const string InvalidQuantity = "StockDocument.InvalidQuantity";
    public const string InvalidUnitCost = "StockDocument.InvalidUnitCost";
    public const string UnitCostRequired = "StockDocument.UnitCostRequired";
    public const string ProductNotFound = "StockDocument.ProductNotFound";
    public const string ProductInactive = "StockDocument.ProductInactive";
    public const string WarehouseNotFound = "StockDocument.WarehouseNotFound";
    public const string WarehouseInactive = "StockDocument.WarehouseInactive";
    public const string InvalidDescription = "StockDocument.InvalidDescription";
    public const string LaterMovementsExist = "StockDocument.LaterMovementsExist";

    public const string InsufficientStock = "Stock.InsufficientStock";
    public const string InvalidMovementQuantity = "Stock.InvalidMovementQuantity";
    public const string InvalidMovementCost = "Stock.InvalidMovementCost";
}
