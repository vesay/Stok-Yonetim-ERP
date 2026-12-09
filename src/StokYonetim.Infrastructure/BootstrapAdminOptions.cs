namespace StokYonetim.Infrastructure;

/// <summary>
/// Veritabanında hiç kullanıcı yoksa ilk açılışta oluşturulacak yönetici hesabı.
/// Production'da şifre mutlaka ortam değişkeniyle verilmelidir (Bootstrap__AdminPassword).
/// Oluşturulan hesap ilk girişte şifre değiştirmeye zorlanır.
/// </summary>
public sealed class BootstrapAdminOptions
{
    public const string SectionName = "Bootstrap";

    public string AdminUserName { get; set; } = "admin";
    public string AdminFullName { get; set; } = "Sistem Yöneticisi";
    public string? AdminPassword { get; set; }
}
