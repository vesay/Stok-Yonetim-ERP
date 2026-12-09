using System.Net;
using Microsoft.Data.Sqlite;
using StokYonetim.Domain.Users;
using StokYonetim.Infrastructure.Backup;

namespace StokYonetim.Api.IntegrationTests;

public sealed class BackupTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Admin_can_take_a_consistent_backup()
    {
        var admin = new TestApi(await factory.CreateClientAsync());
        await admin.CreateWarehouseAsync("YDK");

        var backup = await (await admin.Client.PostAsync("/api/system/backups", null)).ReadAsync<BackupInfo>();
        backup.SizeBytes.Should().BeGreaterThan(0);

        var path = Path.Combine(factory.BackupDirectory, backup.FileName);
        await using (var connection = new SqliteConnection($"Data Source={path};Mode=ReadOnly;Pooling=False"))
        {
            await connection.OpenAsync();
            await using var command = connection.CreateCommand();
            command.CommandText = "SELECT COUNT(*) FROM Warehouses WHERE Code = 'YDK'";
            Convert.ToInt32(await command.ExecuteScalarAsync()).Should().Be(1);
        }

        (await admin.Client.GetJson<List<BackupInfo>>("/api/system/backups")).Should().Contain(b => b.FileName == backup.FileName);
    }

    [Fact]
    public async Task Non_admin_cannot_take_backup()
    {
        var manager = await factory.CreateClientAsync(UserRole.Manager);
        (await manager.PostAsync("/api/system/backups", null)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }
}
