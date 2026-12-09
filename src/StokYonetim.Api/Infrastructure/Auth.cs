using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;
using StokYonetim.Application.Abstractions;
using StokYonetim.Domain.Users;

namespace StokYonetim.Api.Infrastructure;

public sealed class JwtOptions
{
    public const string SectionName = "Jwt";

    /// <summary>İmzalama anahtarı; en az 32 karakter. Production'da ortam değişkeni ile verilmelidir (Jwt__Key).</summary>
    public string Key { get; set; } = "";
    public string Issuer { get; set; } = "StokYonetim";
    public string Audience { get; set; } = "StokYonetim";
    public int ExpiresMinutes { get; set; } = 480;
}

/// <summary>Rol hiyerarşisine dayalı yetki politikaları. Her rol bir alttakinin tüm yetkilerine sahiptir.</summary>
public static class Policies
{
    /// <summary>Taslak fiş ve kart oluşturma/düzenleme: Operator ve üstü.</summary>
    public const string Edit = "Edit";
    /// <summary>Fiş onay/iptal, silme, aktif/pasif: Manager ve üstü.</summary>
    public const string Approve = "Approve";
    /// <summary>Kullanıcı ve sistem yönetimi: yalnızca Admin.</summary>
    public const string Admin = "Admin";

    public static string[] RolesAtLeast(UserRole minimum) =>
        Enum.GetValues<UserRole>().Where(r => r >= minimum).Select(r => r.ToString()).ToArray();
}

internal sealed class JwtTokenService(IOptions<JwtOptions> options, TimeProvider timeProvider) : ITokenService
{
    public (string Token, DateTime ExpiresAtUtc) CreateToken(User user)
    {
        var settings = options.Value;
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var expires = now.AddMinutes(settings.ExpiresMinutes);

        var claims = new[]
        {
            new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new Claim(JwtRegisteredClaimNames.UniqueName, user.UserName),
            new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString()),
            new Claim("name", user.FullName),
            new Claim(ClaimTypes.Role, user.Role.ToString()),
            new Claim(PasswordChangeGate.ClaimType, user.MustChangePassword ? "true" : "false")
        };

        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings.Key)), SecurityAlgorithms.HmacSha256);

        var token = new JwtSecurityToken(settings.Issuer, settings.Audience, claims, now, expires, credentials);
        return (new JwtSecurityTokenHandler().WriteToken(token), expires);
    }
}

/// <summary>
/// Şifresini değiştirmesi gereken kullanıcı (ilk kurulum / sıfırlama) yalnızca oturum bilgisi ve
/// şifre değiştirme uç noktalarına erişebilir; diğer tüm API çağrıları 403 ile reddedilir.
/// </summary>
public static class PasswordChangeGate
{
    public const string ClaimType = "must_change_password";

    private static readonly string[] AllowedPaths = ["/api/auth/", "/api/v1/auth/"];

    public static IApplicationBuilder UsePasswordChangeGate(this IApplicationBuilder app) => app.Use(async (context, next) =>
    {
        var mustChange = context.User.FindFirst(ClaimType)?.Value == "true";
        var path = context.Request.Path.Value ?? "";
        if (mustChange && path.StartsWith("/api", StringComparison.OrdinalIgnoreCase) &&
            !AllowedPaths.Any(p => path.StartsWith(p, StringComparison.OrdinalIgnoreCase)))
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            await context.Response.WriteAsJsonAsync(new Microsoft.AspNetCore.Mvc.ProblemDetails
            {
                Status = StatusCodes.Status403Forbidden,
                Title = "Şifre değişikliği gerekli",
                Detail = "Devam etmeden önce şifrenizi değiştirmeniz gerekiyor.",
                Extensions = { ["code"] = "Auth.PasswordChangeRequired" }
            });
            return;
        }
        await next();
    });
}

public static class AuthSetup
{
    public static IServiceCollection AddJwtAuth(this IServiceCollection services, IConfiguration configuration, IHostEnvironment environment)
    {
        var section = configuration.GetSection(JwtOptions.SectionName);
        var settings = section.Get<JwtOptions>() ?? new JwtOptions();

        if (string.IsNullOrWhiteSpace(settings.Key) || settings.Key.Length < 32)
            throw new InvalidOperationException(
                "Jwt:Key ayarı eksik veya 32 karakterden kısa. Ortam değişkeni ile verin: Jwt__Key=<en az 32 karakter rastgele değer>");

        services.Configure<JwtOptions>(section);
        services.AddSingleton<ITokenService, JwtTokenService>();

        services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
            .AddJwtBearer(o =>
            {
                o.MapInboundClaims = false;
                o.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidIssuer = settings.Issuer,
                    ValidAudience = settings.Audience,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings.Key)),
                    ValidateIssuerSigningKey = true,
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.FromMinutes(1),
                    NameClaimType = JwtRegisteredClaimNames.UniqueName,
                    RoleClaimType = ClaimTypes.Role
                };
                // Pasife alınan veya silinen kullanıcının token'ı süresi dolmadan da geçersiz olur.
                o.Events = new JwtBearerEvents
                {
                    OnTokenValidated = async context =>
                    {
                        var sub = context.Principal?.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
                        var users = context.HttpContext.RequestServices.GetRequiredService<IUserRepository>();
                        var user = Guid.TryParse(sub, out var id) ? await users.GetByIdAsync(id, context.HttpContext.RequestAborted) : null;
                        if (user is not { IsActive: true })
                            context.Fail("Kullanıcı bulunamadı veya pasif.");
                    }
                };
            });

        services.AddAuthorizationBuilder()
            // Varsayılan: her uç nokta giriş yapmış kullanıcı ister (okuma yetkisi tüm rollerde var).
            .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build())
            .AddPolicy(Policies.Edit, p => p.RequireRole(Policies.RolesAtLeast(UserRole.Operator)))
            .AddPolicy(Policies.Approve, p => p.RequireRole(Policies.RolesAtLeast(UserRole.Manager)))
            .AddPolicy(Policies.Admin, p => p.RequireRole(UserRole.Admin.ToString()));

        return services;
    }
}
