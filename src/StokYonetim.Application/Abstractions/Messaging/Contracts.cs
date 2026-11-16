namespace StokYonetim.Application.Abstractions.Messaging;

/// <summary>Değer döndürmeyen komutların dönüş tipi.</summary>
public readonly record struct Unit
{
    public static readonly Unit Value = new();
}

/// <summary>Dispatcher üzerinden gönderilebilen tüm istekler.</summary>
public interface IRequest<TResponse>;

/// <summary>Durumu değiştiren istekleri işaretler; UnitOfWork pipeline'ı yalnızca bunlar için kaydeder.</summary>
public interface IBaseCommand;

public interface ICommand : IRequest<Unit>, IBaseCommand;

public interface ICommand<TResponse> : IRequest<TResponse>, IBaseCommand;

/// <summary>Yalnızca okuma yapan istekler. Durum değiştirmemelidir.</summary>
public interface IQuery<TResponse> : IRequest<TResponse>;

public interface IRequestHandler<in TRequest, TResponse>
    where TRequest : IRequest<TResponse>
{
    Task<TResponse> Handle(TRequest request, CancellationToken cancellationToken);
}

public interface ICommandHandler<in TCommand> : IRequestHandler<TCommand, Unit>
    where TCommand : ICommand;

public interface ICommandHandler<in TCommand, TResponse> : IRequestHandler<TCommand, TResponse>
    where TCommand : ICommand<TResponse>;

public interface IQueryHandler<in TQuery, TResponse> : IRequestHandler<TQuery, TResponse>
    where TQuery : IQuery<TResponse>;

public delegate Task<TResponse> RequestHandlerDelegate<TResponse>();

/// <summary>Handler çağrısının etrafına sarılan ara katman (loglama, doğrulama, transaction...).</summary>
public interface IPipelineBehavior<in TRequest, TResponse>
    where TRequest : notnull
{
    Task<TResponse> Handle(TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken cancellationToken);
}

/// <summary>Komut ve sorguları ilgili handler'a ileten dispatcher.</summary>
public interface ISender
{
    Task<TResponse> Send<TResponse>(IRequest<TResponse> request, CancellationToken cancellationToken = default);
}
