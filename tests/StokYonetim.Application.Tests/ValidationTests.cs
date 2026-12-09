using NSubstitute;
using Microsoft.Extensions.DependencyInjection;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Application.Features.StockDocuments;
using StokYonetim.Domain.Common;
using StokYonetim.Domain.Inventory;

namespace StokYonetim.Application.Tests;

public class ValidationTests
{
    private static readonly CreateStockDocumentValidator Validator = new();

    [Fact]
    public void Transfer_without_destination_is_invalid()
    {
        var result = Validator.Validate(new CreateStockDocumentCommand(
            StockDocumentType.Transfer, Guid.NewGuid(), null, null, null, null));

        result.IsValid.Should().BeFalse();
        result.Errors.Should().Contain(e => e.PropertyName == "DestinationWarehouseId");
    }

    [Fact]
    public void Duplicate_products_in_lines_are_invalid()
    {
        var productId = Guid.NewGuid();
        var result = Validator.Validate(new CreateStockDocumentCommand(
            StockDocumentType.Issue, Guid.NewGuid(), null, null, null,
            [new(productId, 1, null), new(productId, 2, null)]));

        result.IsValid.Should().BeFalse();
    }

    [Fact]
    public void Valid_receipt_passes()
    {
        var result = Validator.Validate(new CreateStockDocumentCommand(
            StockDocumentType.Receipt, Guid.NewGuid(), null, null, "Açılış", [new(Guid.NewGuid(), 5, 10m)]));

        result.IsValid.Should().BeTrue();
    }

    [Fact]
    public async Task Validation_behavior_throws_before_handler_runs()
    {
        var behavior = new ValidationBehavior<CreateStockDocumentCommand, Guid>([Validator]);
        var handlerCalled = false;

        var act = () => behavior.Handle(
            new CreateStockDocumentCommand(StockDocumentType.Transfer, Guid.Empty, null, null, null, null),
            () => { handlerCalled = true; return Task.FromResult(Guid.NewGuid()); },
            CancellationToken.None);

        (await act.Should().ThrowAsync<RequestValidationException>()).Which.Errors.Should().ContainKey("WarehouseId");
        handlerCalled.Should().BeFalse();
    }

    [Fact]
    public async Task Unit_of_work_saves_only_for_commands()
    {
        var uow = Substitute.For<IUnitOfWork>();

        await new UnitOfWorkBehavior<ApproveStockDocumentCommand, Unit>(uow)
            .Handle(new ApproveStockDocumentCommand(Guid.NewGuid()), () => Task.FromResult(Unit.Value), default);
        await new UnitOfWorkBehavior<GetStockDocumentByIdQuery, StockDocumentDto>(uow)
            .Handle(new GetStockDocumentByIdQuery(Guid.NewGuid()), () => Task.FromResult<StockDocumentDto>(null!), default);

        await uow.Received(1).SaveChangesAsync(Arg.Any<CancellationToken>());
    }

    [Fact]
    public async Task Sender_runs_pipeline_in_registration_order()
    {
        var calls = new List<string>();
        var services = new ServiceCollection();
        services.AddSingleton(calls);
        services.AddScoped<ISender, Sender>();
        services.AddScoped(typeof(IPipelineBehavior<,>), typeof(RecordingBehaviorA<,>));
        services.AddScoped(typeof(IPipelineBehavior<,>), typeof(RecordingBehaviorB<,>));
        services.AddScoped<IRequestHandler<PingQuery, string>, PingHandler>();
        await using var provider = services.BuildServiceProvider();

        var result = await provider.GetRequiredService<ISender>().Send(new PingQuery());

        result.Should().Be("pong");
        calls.Should().Equal("A", "B", "handler");
    }

    public sealed record PingQuery : IQuery<string>;

    internal sealed class PingHandler(List<string> calls) : IQueryHandler<PingQuery, string>
    {
        public Task<string> Handle(PingQuery request, CancellationToken cancellationToken)
        {
            calls.Add("handler");
            return Task.FromResult("pong");
        }
    }

    internal sealed class RecordingBehaviorA<TReq, TRes>(List<string> calls) : IPipelineBehavior<TReq, TRes> where TReq : notnull
    {
        public Task<TRes> Handle(TReq request, RequestHandlerDelegate<TRes> next, CancellationToken cancellationToken)
        {
            calls.Add("A");
            return next();
        }
    }

    internal sealed class RecordingBehaviorB<TReq, TRes>(List<string> calls) : IPipelineBehavior<TReq, TRes> where TReq : notnull
    {
        public Task<TRes> Handle(TReq request, RequestHandlerDelegate<TRes> next, CancellationToken cancellationToken)
        {
            calls.Add("B");
            return next();
        }
    }
}
