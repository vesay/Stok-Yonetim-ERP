namespace StokYonetim.Domain.Common;

internal static class Guard
{
    public static string NotEmpty(string? value, string code, string message, int maxLength = int.MaxValue)
    {
        if (string.IsNullOrWhiteSpace(value))
            throw new DomainException(code, message);

        var trimmed = value.Trim();
        if (trimmed.Length > maxLength)
            throw new DomainException(code, $"{message} (en fazla {maxLength} karakter)");

        return trimmed;
    }

    public static Guid NotEmpty(Guid value, string code, string message)
    {
        if (value == Guid.Empty)
            throw new DomainException(code, message);
        return value;
    }

    public static string? Optional(string? value, int maxLength, string code, string message)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;

        var trimmed = value.Trim();
        if (trimmed.Length > maxLength)
            throw new DomainException(code, message);
        return trimmed;
    }
}
