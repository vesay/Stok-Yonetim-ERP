using System.IdentityModel.Tokens.Jwt;
using StokYonetim.Application.Abstractions;

namespace StokYonetim.Api.Infrastructure;

/// <summary>
/// İsteği yapan kullanıcıyı doğrulanmış JWT token'ından okur. İstemcinin gönderdiği başlıklara
/// güvenilmez; token yoksa (arka plan işleri) kullanıcı "system" olarak kaydedilir.
/// </summary>
internal sealed class HttpCurrentUser(IHttpContextAccessor accessor) : ICurrentUser
{
    private const string SystemUser = "system";

    public string? UserName
    {
        get
        {
            var user = accessor.HttpContext?.User;
            return user?.Identity is { IsAuthenticated: true, Name: { Length: > 0 } name } ? name : SystemUser;
        }
    }

    public Guid? UserId =>
        Guid.TryParse(accessor.HttpContext?.User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value, out var id) ? id : null;
}
