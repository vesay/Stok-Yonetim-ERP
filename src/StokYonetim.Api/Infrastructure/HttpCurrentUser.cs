using StokYonetim.Application.Abstractions;

namespace StokYonetim.Api.Infrastructure;

/// <summary>
/// Kimlik doğrulama henüz yok: kullanıcı adı "X-User-Name" başlığından okunur, yoksa "system" kullanılır.
/// JWT eklendiğinde yalnızca bu sınıf değişecek (HttpContext.User.Identity.Name).
/// </summary>
internal sealed class HttpCurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    public const string HeaderName = "X-User-Name";
    private const string SystemUser = "system";

    public string? UserName
    {
        get
        {
            var context = accessor.HttpContext;
            if (context is null)
                return SystemUser;

            if (context.User.Identity is { IsAuthenticated: true, Name: { Length: > 0 } name })
                return name;

            var header = context.Request.Headers[HeaderName].ToString();
            return string.IsNullOrWhiteSpace(header) ? SystemUser : header.Trim()[..Math.Min(header.Trim().Length, 100)];
        }
    }
}
