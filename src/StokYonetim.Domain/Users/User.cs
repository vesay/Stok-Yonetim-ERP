using StokYonetim.Domain.Common;

namespace StokYonetim.Domain.Users;

/// <summary>Sisteme giriş yapan kullanıcı. Rolü, yapabileceği işlemleri belirler.</summary>
public sealed class User : AuditableAggregateRoot<Guid>
{
    public const int UserNameMaxLength = 50;
    public const int FullNameMaxLength = 100;
    public const int MaxFailedAttempts = 5;
    public static readonly TimeSpan LockoutDuration = TimeSpan.FromMinutes(5);

    /// <summary>Küçük harfe çevrilmiş, benzersiz kullanıcı adı.</summary>
    public string UserName { get; private set; } = null!;
    public string FullName { get; private set; } = null!;
    public string PasswordHash { get; private set; } = null!;
    public UserRole Role { get; private set; }
    public bool IsActive { get; private set; }

    /// <summary>İlk kurulumda veya şifre sıfırlamada true; kullanıcı ilk girişte şifresini değiştirmelidir.</summary>
    public bool MustChangePassword { get; private set; }

    public int FailedLoginCount { get; private set; }
    public DateTime? LockoutEndUtc { get; private set; }
    public DateTime? LastLoginAtUtc { get; private set; }

    private User() { }

    public static User Create(string userName, string fullName, UserRole role, string passwordHash, bool mustChangePassword = true)
    {
        var user = new User
        {
            Id = Guid.NewGuid(),
            UserName = NormalizeUserName(userName),
            IsActive = true,
            MustChangePassword = mustChangePassword
        };
        user.Update(fullName, role);
        user.SetPasswordHash(passwordHash, mustChangePassword);
        return user;
    }

    public static string NormalizeUserName(string userName)
    {
        var normalized = Guard.NotEmpty(userName, UserErrors.InvalidUserName, "Kullanıcı adı boş olamaz.", UserNameMaxLength)
            .ToLowerInvariant();
        if (normalized.Length < 3 || !normalized.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '_' or '-'))
            throw new DomainException(UserErrors.InvalidUserName,
                "Kullanıcı adı en az 3 karakter olmalı ve yalnızca harf, rakam, '.', '_' veya '-' içermelidir.");
        return normalized;
    }

    public void Update(string fullName, UserRole role)
    {
        FullName = Guard.NotEmpty(fullName, UserErrors.InvalidFullName, "Ad soyad boş olamaz.", FullNameMaxLength);
        if (!Enum.IsDefined(role))
            throw new DomainException(UserErrors.InvalidRole, "Geçersiz rol.");
        Role = role;
    }

    public void SetPasswordHash(string passwordHash, bool mustChangePassword)
    {
        PasswordHash = Guard.NotEmpty(passwordHash, UserErrors.InvalidPassword, "Şifre boş olamaz.", 1000);
        MustChangePassword = mustChangePassword;
        FailedLoginCount = 0;
        LockoutEndUtc = null;
    }

    public void Activate() => IsActive = true;

    public void Deactivate() => IsActive = false;

    public bool IsLockedOut(DateTime utcNow) => LockoutEndUtc is { } end && end > utcNow;

    public void RecordFailedLogin(DateTime utcNow)
    {
        FailedLoginCount++;
        if (FailedLoginCount >= MaxFailedAttempts)
        {
            LockoutEndUtc = utcNow + LockoutDuration;
            FailedLoginCount = 0;
        }
    }

    public void RecordSuccessfulLogin(DateTime utcNow)
    {
        FailedLoginCount = 0;
        LockoutEndUtc = null;
        LastLoginAtUtc = utcNow;
    }
}

/// <summary>Yetki seviyeleri; her rol bir öncekinin tüm yetkilerine sahiptir.</summary>
public enum UserRole
{
    /// <summary>Yalnızca görüntüleme.</summary>
    Viewer = 1,
    /// <summary>Taslak fiş, ürün/kategori/depo oluşturma ve düzenleme, uyarı onaylama.</summary>
    Operator = 2,
    /// <summary>Fiş onaylama/iptal, kayıt silme ve pasife alma.</summary>
    Manager = 3,
    /// <summary>Kullanıcı ve sistem yönetimi.</summary>
    Admin = 4
}

public static class UserErrors
{
    public const string InvalidUserName = "User.InvalidUserName";
    public const string InvalidFullName = "User.InvalidFullName";
    public const string InvalidRole = "User.InvalidRole";
    public const string InvalidPassword = "User.InvalidPassword";
    public const string LastAdmin = "User.LastAdmin";
}

public interface IUserRepository
{
    Task<User?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default);
    Task<User?> GetByUserNameAsync(string normalizedUserName, CancellationToken cancellationToken = default);
    Task<bool> AnyAsync(CancellationToken cancellationToken = default);
    Task<int> CountActiveAdminsAsync(CancellationToken cancellationToken = default);
    void Add(User user);
}
