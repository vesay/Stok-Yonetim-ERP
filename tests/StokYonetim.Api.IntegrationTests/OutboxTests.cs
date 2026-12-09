using System.Net;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using StokYonetim.Api.Controllers;
using StokYonetim.Infrastructure.Outbox;
using StokYonetim.Infrastructure.Persistence;

namespace StokYonetim.Api.IntegrationTests;

public sealed class OutboxTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly TestApi _api = new(factory.CreateClientAsync().GetAwaiter().GetResult());

    private async Task<Guid> InsertMessageAsync(string type, DateTime? processedOn = null, DateTime? occurredOn = null)
    {
        await using var scope = factory.Services.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var message = new OutboxMessage
        {
            Id = Guid.NewGuid(), Type = type, Content = "{}",
            OccurredOnUtc = occurredOn ?? DateTime.UtcNow, ProcessedOnUtc = processedOn
        };
        db.OutboxMessages.Add(message);
        await db.SaveChangesAsync();
        return message.Id;
    }

    [Fact]
    public async Task Old_processed_messages_are_cleaned_up_recent_ones_kept()
    {
        var old = await InsertMessageAsync("x", processedOn: DateTime.UtcNow.AddDays(-30), occurredOn: DateTime.UtcNow.AddDays(-30));
        var recent = await InsertMessageAsync("x", processedOn: DateTime.UtcNow);

        await using var scope = factory.Services.CreateAsyncScope();
        var processor = scope.ServiceProvider.GetRequiredService<OutboxProcessor>();
        var deleted = await processor.CleanupAsync();

        deleted.Should().BeGreaterThanOrEqualTo(1);
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.OutboxMessages.Any(m => m.Id == old).Should().BeFalse();
        db.OutboxMessages.Any(m => m.Id == recent).Should().BeTrue();
    }

    [Fact]
    public async Task Failed_message_degrades_health_and_can_be_retried()
    {
        var id = await InsertMessageAsync("Olmayan.Bir.Tip");
        for (var i = 0; i < 5; i++)
            await factory.ProcessOutboxAsync();

        var failed = await _api.Client.GetJson<List<FailedOutboxMessageDto>>("/api/system/outbox/failed");
        failed.Should().Contain(m => m.Id == id && m.Attempts == 5);

        var health = await _api.Client.GetAsync("/health");
        health.StatusCode.Should().Be(HttpStatusCode.OK); // Degraded, 200 döner
        using (var json = JsonDocument.Parse(await health.Content.ReadAsStringAsync()))
        {
            json.RootElement.GetProperty("status").GetString().Should().Be("Degraded");
            json.RootElement.GetProperty("checks").GetProperty("database").GetProperty("status").GetString().Should().Be("Healthy");
        }

        (await _api.Client.PostAsync($"/api/system/outbox/{id}/retry", null)).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await _api.Client.GetJson<List<FailedOutboxMessageDto>>("/api/system/outbox/failed")).Should().NotContain(m => m.Id == id);
    }
}
