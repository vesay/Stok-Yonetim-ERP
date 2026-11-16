namespace StokYonetim.Domain.Common;

/// <summary>Bir iş kuralı ihlal edildiğinde fırlatılır.</summary>
public class DomainException : Exception
{
    public string Code { get; }

    public DomainException(string code, string message) : base(message) => Code = code;
}
