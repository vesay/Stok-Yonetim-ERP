using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StokYonetim.Api.Infrastructure;
using StokYonetim.Infrastructure.Backup;
using StokYonetim.Infrastructure.Outbox;

namespace StokYonetim.Api.Controllers;

/// <summary>Sistem yönetimi: başarısız Outbox mesajlarının izlenmesi ve yeniden denenmesi.</summary>
[ApiController]
[Route("api/system")]
[Authorize(Policy = Policies.Admin)]
[Produces("application/json")]
public sealed class SystemController(OutboxProcessor outbox, DatabaseBackupService backups) : ControllerBase
{
    /// <summary>Alınmış veritabanı yedekleri (en yeni önce).</summary>
    [HttpGet("backups")]
    public IReadOnlyList<BackupInfo> GetBackups() => backups.ListBackups();

    /// <summary>Hemen bir veritabanı yedeği alır.</summary>
    [HttpPost("backups")]
    public async Task<BackupInfo> CreateBackup(CancellationToken ct) => await backups.CreateBackupAsync(ct);

    /// <summary>Deneme hakkı bitmiş (kalıcı başarısız) Outbox mesajları.</summary>
    [HttpGet("outbox/failed")]
    public async Task<IEnumerable<FailedOutboxMessageDto>> GetFailedOutbox(CancellationToken ct) =>
        (await outbox.GetFailedAsync(ct)).Select(m => new FailedOutboxMessageDto(m.Id, m.Type, m.OccurredOnUtc, m.Attempts, m.Error));

    /// <summary>Başarısız mesajı yeniden kuyruğa alır.</summary>
    [HttpPost("outbox/{id:guid}/retry")]
    public async Task<IActionResult> RetryOutbox(Guid id, CancellationToken ct) =>
        await outbox.RetryAsync(id, ct) ? NoContent() : NotFound();
}

public sealed record FailedOutboxMessageDto(Guid Id, string Type, DateTime OccurredOnUtc, int Attempts, string? Error);
