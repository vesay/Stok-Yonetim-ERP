using Microsoft.AspNetCore.Identity;
using StokYonetim.Application.Abstractions;
using StokYonetim.Domain.Users;

namespace StokYonetim.Infrastructure.Services;

/// <summary>ASP.NET Core Identity'nin PBKDF2 (HMAC-SHA512, 100.000 iterasyon) hash'leyicisini kullanır.</summary>
internal sealed class PasswordHasher : IPasswordHasher
{
    private static readonly PasswordHasher<User> Inner = new();

    public string Hash(string password) => Inner.HashPassword(null!, password);

    public bool Verify(string hash, string password) =>
        Inner.VerifyHashedPassword(null!, hash, password) != PasswordVerificationResult.Failed;
}
