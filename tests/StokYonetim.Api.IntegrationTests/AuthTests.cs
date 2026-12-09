using System.Net;
using System.Net.Http.Headers;
using Microsoft.AspNetCore.Hosting;
using StokYonetim.Api.Controllers;
using StokYonetim.Application.Features.Users;
using StokYonetim.Domain.Inventory;
using StokYonetim.Domain.Users;

namespace StokYonetim.Api.IntegrationTests;

public sealed class AuthTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private async Task<TestApi> As(UserRole role) => new(await factory.CreateClientAsync(role));

    [Theory]
    [InlineData("/api/products")]
    [InlineData("/api/stock/balances")]
    [InlineData("/api/stock-documents")]
    public async Task Requests_without_token_get_401(string url)
    {
        var response = await factory.CreateClient().GetAsync(url);
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Forged_user_header_is_ignored_and_rejected()
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-User-Name", "admin");
        (await client.GetAsync("/api/products")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Invalid_token_gets_401()
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", "uydurma.token.degeri");
        (await client.GetAsync("/api/products")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Viewer_can_read_but_cannot_write()
    {
        var viewer = await As(UserRole.Viewer);
        (await viewer.Client.GetAsync("/api/products")).StatusCode.Should().Be(HttpStatusCode.OK);
        (await viewer.Client.PostJson("/api/categories", new { name = "X" })).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Operator_can_create_drafts_but_only_manager_can_approve()
    {
        var admin = await As(UserRole.Admin);
        var wh = await admin.CreateWarehouseAsync("A1");
        var product = await admin.CreateProductAsync("A1-URUN");

        var op = await As(UserRole.Operator);
        var doc = await op.CreateDocumentAsync(StockDocumentType.Receipt, wh, null, (product, 1, 1m));
        (await op.ApproveAsync(doc)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await op.Client.DeleteAsync($"/api/products/{product}")).StatusCode.Should().Be(HttpStatusCode.Forbidden);

        var manager = await As(UserRole.Manager);
        (await manager.ApproveAsync(doc)).StatusCode.Should().Be(HttpStatusCode.OK);
        (await manager.Client.GetAsync("/api/users")).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task Audit_fields_record_the_real_user()
    {
        var op = await As(UserRole.Operator);
        var admin = await As(UserRole.Admin);
        var wh = await admin.CreateWarehouseAsync("A2");

        var doc = await op.CreateDocumentAsync(StockDocumentType.Issue, wh, null);

        (await op.GetDocumentAsync(doc)).CreatedBy.Should().Be("test-operator");
    }

    [Fact]
    public async Task Wrong_password_five_times_locks_the_account()
    {
        var admin = await As(UserRole.Admin);
        await admin.Client.PostJson("/api/users",
            new { userName = "kilit", fullName = "Kilit Test", role = "Viewer", password = "Gecici123" }).EnsureOk();

        var anon = factory.CreateClient();
        for (var i = 0; i < 5; i++)
            (await anon.PostJson("/api/auth/login", new { userName = "kilit", password = "yanlis-sifre1" }))
                .StatusCode.Should().Be(HttpStatusCode.Unauthorized);

        var correct = await anon.PostJson("/api/auth/login", new { userName = "kilit", password = "Gecici123" });
        correct.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
        (await correct.Content.ReadAsStringAsync()).Should().Contain("kilitli");
    }

    [Fact]
    public async Task Bootstrap_admin_must_change_password_before_using_api()
    {
        var client = factory.CreateClient();
        await factory.CreateClientAsync(); // uygulamayı başlat
        var login = await (await client.PostJson("/api/auth/login",
            new { userName = "admin", password = ApiFactory.BootstrapPassword })).ReadAsync<LoginResult>();
        login.User.MustChangePassword.Should().BeTrue();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.Token);

        var blocked = await client.GetAsync("/api/products");
        blocked.StatusCode.Should().Be(HttpStatusCode.Forbidden);
        (await blocked.Content.ReadAsStringAsync()).Should().Contain("Auth.PasswordChangeRequired");

        var weak = await client.PostJson("/api/auth/change-password", new { currentPassword = ApiFactory.BootstrapPassword, newPassword = "kisa" });
        weak.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        var changed = await (await client.PostJson("/api/auth/change-password",
            new { currentPassword = ApiFactory.BootstrapPassword, newPassword = "YeniSifre2026" })).ReadAsync<LoginResult>();
        changed.User.MustChangePassword.Should().BeFalse();

        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", changed.Token);
        (await client.GetAsync("/api/products")).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Admin_manages_users_and_last_admin_is_protected()
    {
        var admin = await As(UserRole.Admin);
        var id = (await (await admin.Client.PostJson("/api/users",
            new { userName = "Yeni.Kullanici", fullName = "Yeni Kullanıcı", role = "Operator", password = "Baslangic1" }))
            .ReadAsync<IdResponse>()).Id;

        var users = await admin.Client.GetJson<List<UserDto>>("/api/users");
        users.Should().Contain(u => u.Id == id && u.UserName == "yeni.kullanici" && u.MustChangePassword);
        users.Should().NotContain(u => u.UserName.Contains("hash", StringComparison.OrdinalIgnoreCase));

        (await admin.Client.PostJson("/api/users", new { userName = "yeni.kullanici", fullName = "x", role = "Viewer", password = "Baslangic1" }))
            .StatusCode.Should().Be(HttpStatusCode.Conflict);

        (await admin.Client.PostJson($"/api/users/{id}/reset-password", new { newPassword = "Sifirla123" }))
            .StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await factory.CreateClient().PostJson("/api/auth/login", new { userName = "yeni.kullanici", password = "Sifirla123" }))
            .StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Deactivated_user_token_stops_working_immediately()
    {
        var admin = await As(UserRole.Admin);
        var id = (await (await admin.Client.PostJson("/api/users",
            new { userName = "gecici", fullName = "Geçici", role = "Viewer", password = "Gecici123" })).ReadAsync<IdResponse>()).Id;

        // Kullanıcı kendi şifresini değiştirip (zorunlu) token alır.
        var client = factory.CreateClient();
        var first = await (await client.PostJson("/api/auth/login", new { userName = "gecici", password = "Gecici123" })).ReadAsync<LoginResult>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", first.Token);
        var changed = await (await client.PostJson("/api/auth/change-password",
            new { currentPassword = "Gecici123", newPassword = "Gecici456" })).ReadAsync<LoginResult>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", changed.Token);
        (await client.GetAsync("/api/products")).StatusCode.Should().Be(HttpStatusCode.OK);

        await admin.Client.PutJson($"/api/users/{id}", new { fullName = "Geçici", role = "Viewer", isActive = false }).EnsureOk();

        (await client.GetAsync("/api/products")).StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Fact]
    public async Task Unknown_api_route_returns_404()
    {
        var viewer = await As(UserRole.Viewer);
        (await viewer.Client.GetAsync("/api/olmayan-uc-nokta")).StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task Versioned_route_works()
    {
        var viewer = await As(UserRole.Viewer);
        (await viewer.Client.GetAsync("/api/v1/products")).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task Health_is_anonymous_and_security_headers_are_set()
    {
        var response = await factory.CreateClient().GetAsync("/health");
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        response.Headers.GetValues("X-Content-Type-Options").Should().Contain("nosniff");
    }
}

/// <summary>Son aktif yönetici korunur (veriyi değiştirdiği için ayrı bir veritabanında çalışır).</summary>
public sealed class LastAdminTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Last_active_admin_cannot_be_demoted_or_deactivated()
    {
        var admin = new TestApi(await factory.CreateClientAsync(UserRole.Admin));
        var admins = (await admin.Client.GetJson<List<UserDto>>("/api/users"))
            .Where(u => u.Role == UserRole.Admin && u.IsActive).ToList();
        admins.Should().HaveCountGreaterThan(1);

        // Biri hariç hepsini düşür: başarılı olmalı.
        foreach (var a in admins.Skip(1))
            await admin.Client.PutJson($"/api/users/{a.Id}", new { fullName = a.FullName, role = "Viewer", isActive = true }).EnsureOk();

        var last = admins[0];
        (await admin.Client.PutJson($"/api/users/{last.Id}", new { fullName = last.FullName, role = "Viewer", isActive = true }))
            .StatusCode.Should().Be(HttpStatusCode.UnprocessableEntity);
        (await admin.Client.PutJson($"/api/users/{last.Id}", new { fullName = last.FullName, role = "Admin", isActive = false }))
            .StatusCode.Should().Be(HttpStatusCode.UnprocessableEntity);
    }
}

/// <summary>Giriş uç noktasında IP başına istek sınırı.</summary>
public sealed class LoginRateLimitTests(LoginRateLimitTests.Factory factory) : IClassFixture<LoginRateLimitTests.Factory>
{
    public sealed class Factory : ApiFactory
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.UseSetting("RateLimiting:Enabled", "true");
            builder.UseSetting("RateLimiting:LoginPermitPerMinute", "3");
        }
    }

    [Fact]
    public async Task Too_many_login_attempts_return_429()
    {
        var client = factory.CreateClient();
        var codes = new List<HttpStatusCode>();
        for (var i = 0; i < 5; i++)
            codes.Add((await client.PostJson("/api/auth/login", new { userName = "x", password = "y" })).StatusCode);

        codes.Take(3).Should().AllBeEquivalentTo(HttpStatusCode.Unauthorized);
        codes.Last().Should().Be(HttpStatusCode.TooManyRequests);
    }
}
