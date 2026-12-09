using System.Text.Json;

namespace StokYonetim.Infrastructure.Outbox;

/// <summary>Kalıcılaştırılmış, henüz işlenmemiş veya işlenmiş domain event kaydı.</summary>
public sealed class OutboxMessage
{
    internal static readonly JsonSerializerOptions SerializerOptions = new(JsonSerializerDefaults.Web);

    public Guid Id { get; set; }
    public string Type { get; set; } = null!;
    public string Content { get; set; } = null!;
    public DateTime OccurredOnUtc { get; set; }
    public DateTime? ProcessedOnUtc { get; set; }
    public int Attempts { get; set; }
    public string? Error { get; set; }
}

public sealed class OutboxOptions
{
    public const string SectionName = "Outbox";

    /// <summary>Arka plan işleyicisinin bekleme aralığı (ms).</summary>
    public int PollingIntervalMs { get; set; } = 5000;

    /// <summary>Bir turda işlenecek en fazla mesaj sayısı.</summary>
    public int BatchSize { get; set; } = 50;

    /// <summary>Bir mesaj için en fazla deneme sayısı; aşılırsa mesaj atlanır.</summary>
    public int MaxAttempts { get; set; } = 5;

    /// <summary>Arka plan işleyicisi çalışsın mı? (Testlerde kapatılabilir.)</summary>
    public bool Enabled { get; set; } = true;

    /// <summary>Başarıyla işlenmiş mesajların kaç gün saklanacağı. Daha eskiler silinir.</summary>
    public int RetentionDays { get; set; } = 7;

    /// <summary>Temizlik işleminin çalışma aralığı (dakika).</summary>
    public int CleanupIntervalMinutes { get; set; } = 60;
}
