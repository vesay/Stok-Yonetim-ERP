using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.Extensions.DependencyInjection;
using StokYonetim.Application.Abstractions;
using StokYonetim.Application.Features.Users;
using StokYonetim.Domain.Users;
using StokYonetim.Infrastructure.Outbox;
using StokYonetim.Infrastructure.Persistence;

namespace StokYonetim.Api.IntegrationTests;

/// <summary>
/// Her test sınıfı için ayrı, geçici bir SQLite dosyası kullanan uygulama fabrikası.
/// Outbox arka plan servisi kapatılır; testler <see cref="ProcessOutboxAsync"/> ile elle tetikler.
/// </summary>
public class ApiFactory : WebApplicationFactory<Program>
{
    public const string TestPassword = "Test1234!";
    public const string BootstrapPassword = "Bootstrap123!";
    private readonly SemaphoreSlim _seedLock = new(1, 1);
    private bool _seeded;

    private readonly string _dbPath = Path.Combine(Path.GetTempPath(), $"stok-test-{Guid.NewGuid():N}.db");

    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        Converters = { new JsonStringEnumConverter() }
    };

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Development");
        builder.UseSetting("ConnectionStrings:Default", $"Data Source={_dbPath}");
        builder.UseSetting("Outbox:Enabled", "false");
        builder.UseSetting("Bootstrap:AdminPassword", BootstrapPassword);
        builder.UseSetting("RateLimiting:Enabled", "false");
        builder.UseSetting("Logging:File:Path", "");
        builder.UseSetting("Backup:Enabled", "false");
        builder.UseSetting("Backup:Directory", BackupDirectory);
    }

    public string BackupDirectory { get; } = Path.Combine(Path.GetTempPath(), $"stok-test-backups-{Guid.NewGuid():N}");

    /// <summary>Her rol için şifre değiştirme zorunluluğu olmayan bir test kullanıcısı oluşturur (kullanıcı adı: rol adı).</summary>
    private async Task EnsureTestUsersAsync()
    {
        if (_seeded) return;
        await _seedLock.WaitAsync();
        try
        {
            if (_seeded) return;
            _ = Server; // uygulamayı (ve migration'ları) başlat
            await using var scope = Services.CreateAsyncScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
            foreach (var role in Enum.GetValues<UserRole>())
                db.Users.Add(User.Create($"test-{role.ToString().ToLowerInvariant()}", $"Test {role}", role,
                    hasher.Hash(TestPassword), mustChangePassword: false));
            await db.SaveChangesAsync();
            _seeded = true;
        }
        finally
        {
            _seedLock.Release();
        }
    }

    /// <summary>Belirtilen rolde giriş yapmış bir HttpClient döner.</summary>
    public async Task<HttpClient> CreateClientAsync(UserRole role = UserRole.Admin)
    {
        await EnsureTestUsersAsync();
        var client = CreateClient();
        var login = await client.PostJson("/api/auth/login",
            new { userName = $"test-{role.ToString().ToLowerInvariant()}", password = TestPassword });
        var result = await login.ReadAsync<LoginResult>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", result.Token);
        return client;
    }

    public async Task<int> ProcessOutboxAsync()
    {
        await using var scope = Services.CreateAsyncScope();
        return await scope.ServiceProvider.GetRequiredService<OutboxProcessor>().ProcessPendingAsync();
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        SqliteConnection.ClearAllPools();
        foreach (var file in new[] { _dbPath, _dbPath + "-wal", _dbPath + "-shm" })
        {
            try { File.Delete(file); } catch (IOException) { }
        }
        try { if (Directory.Exists(BackupDirectory)) Directory.Delete(BackupDirectory, recursive: true); } catch (IOException) { }
    }
}

public static class HttpExtensions
{
    public static async Task<T> ReadAsync<T>(this HttpResponseMessage response)
    {
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException(
                $"{(int)response.StatusCode} {response.StatusCode}: {await response.Content.ReadAsStringAsync()}");
        return (await response.Content.ReadFromJsonAsync<T>(ApiFactory.Json))!;
    }

    public static async Task<HttpResponseMessage> EnsureOk(this Task<HttpResponseMessage> request)
    {
        var response = await request;
        if (!response.IsSuccessStatusCode)
            throw new HttpRequestException(
                $"{(int)response.StatusCode} {response.StatusCode}: {await response.Content.ReadAsStringAsync()}");
        return response;
    }

    public static Task<HttpResponseMessage> PostJson<T>(this HttpClient client, string url, T body) =>
        client.PostAsJsonAsync(url, body, ApiFactory.Json);

    public static Task<HttpResponseMessage> PutJson<T>(this HttpClient client, string url, T body) =>
        client.PutAsJsonAsync(url, body, ApiFactory.Json);

    public static async Task<T> GetJson<T>(this HttpClient client, string url) =>
        await (await client.GetAsync(url)).ReadAsync<T>();
}
