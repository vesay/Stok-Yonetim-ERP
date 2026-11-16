namespace StokYonetim.Domain.Inventory;

/// <summary>Stok fişi türü.</summary>
public enum StockDocumentType
{
    /// <summary>Giriş fişi (satın alma, üretimden giriş, açılış vb.).</summary>
    Receipt = 1,
    /// <summary>Çıkış fişi (sarf, fire, satış vb.).</summary>
    Issue = 2,
    /// <summary>Depolar arası transfer.</summary>
    Transfer = 3,
    /// <summary>Sayım fişi; sayılan miktar ile sistem miktarı arasındaki fark kadar düzeltme yapar.</summary>
    Count = 4
}

public enum StockDocumentStatus
{
    Draft = 1,
    Approved = 2,
    Cancelled = 3
}

public enum MovementDirection
{
    In = 1,
    Out = 2
}
