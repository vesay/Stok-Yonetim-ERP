namespace StokYonetim.Infrastructure.Persistence;

/// <summary>Fiş numarası sayaçları. Anahtar: önek + tarih (örn. "GRS-20261111-").</summary>
public sealed class DocumentSequence
{
    public string Key { get; set; } = null!;
    public int Value { get; set; }
}
