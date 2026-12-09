using StokYonetim.Domain.Inventory;

namespace StokYonetim.Api.IntegrationTests;

public sealed class DocumentNumberTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly TestApi _api = new(factory.CreateClientAsync().GetAwaiter().GetResult());

    [Fact]
    public async Task Numbers_are_sequential_per_type_and_day()
    {
        var wh = await _api.CreateWarehouseAsync("N1");

        var first = await _api.GetDocumentAsync(await _api.CreateDocumentAsync(StockDocumentType.Issue, wh, null));
        var second = await _api.GetDocumentAsync(await _api.CreateDocumentAsync(StockDocumentType.Issue, wh, null));

        first.DocumentNumber.Should().StartWith("CKS-").And.EndWith("-0001");
        second.DocumentNumber.Should().EndWith("-0002");
    }

    [Fact]
    public async Task Parallel_creation_never_produces_duplicate_numbers()
    {
        var wh = await _api.CreateWarehouseAsync("N2");

        var tasks = Enumerable.Range(0, 20)
            .Select(_ => Task.Run(() => _api.CreateDocumentAsync(StockDocumentType.Receipt, wh, null)))
            .ToList();
        var ids = await Task.WhenAll(tasks);

        var numbers = new List<string>();
        foreach (var id in ids)
            numbers.Add((await _api.GetDocumentAsync(id)).DocumentNumber);

        numbers.Should().OnlyHaveUniqueItems().And.HaveCount(20);
    }
}
