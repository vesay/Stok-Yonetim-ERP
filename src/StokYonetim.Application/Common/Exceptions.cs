namespace StokYonetim.Application.Common;

/// <summary>İstenen kayıt bulunamadığında fırlatılır (HTTP 404).</summary>
public sealed class NotFoundException(string entityName, object key)
    : Exception($"{entityName} bulunamadı (Id: {key}).")
{
    public string EntityName { get; } = entityName;
    public object Key { get; } = key;
}

/// <summary>Benzersizlik ihlali veya mevcut durumla çakışma (HTTP 409).</summary>
public sealed class ConflictException(string message) : Exception(message);

/// <summary>İstek doğrulama hataları (HTTP 400).</summary>
public sealed class RequestValidationException(IDictionary<string, string[]> errors)
    : Exception("Bir veya daha fazla doğrulama hatası oluştu.")
{
    public IDictionary<string, string[]> Errors { get; } = errors;
}

/// <summary>Kimlik doğrulama başarısız (HTTP 401).</summary>
public sealed class AuthenticationFailedException(string message) : Exception(message);
