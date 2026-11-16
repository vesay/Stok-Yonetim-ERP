using System.Diagnostics;
using FluentValidation;
using Microsoft.Extensions.Logging;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Domain.Common;

namespace StokYonetim.Application.Common;

/// <summary>Her isteğin süresini loglar; yavaş istekleri uyarı olarak işaretler.</summary>
internal sealed class LoggingBehavior<TRequest, TResponse>(ILogger<LoggingBehavior<TRequest, TResponse>> logger)
    : IPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    private const int SlowRequestThresholdMs = 500;

    public async Task<TResponse> Handle(TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken cancellationToken)
    {
        var name = typeof(TRequest).Name;
        var stopwatch = Stopwatch.StartNew();
        try
        {
            var response = await next();
            stopwatch.Stop();

            if (stopwatch.ElapsedMilliseconds > SlowRequestThresholdMs)
                logger.LogWarning("Yavaş istek: {RequestName} {ElapsedMs} ms sürdü", name, stopwatch.ElapsedMilliseconds);
            else
                logger.LogDebug("{RequestName} {ElapsedMs} ms içinde tamamlandı", name, stopwatch.ElapsedMilliseconds);

            return response;
        }
        catch (Exception ex) when (ex is not (DomainException or RequestValidationException or NotFoundException or ConflictException))
        {
            logger.LogError(ex, "{RequestName} işlenirken beklenmeyen hata", name);
            throw;
        }
    }
}

/// <summary>İstek için kayıtlı tüm FluentValidation doğrulayıcılarını çalıştırır.</summary>
internal sealed class ValidationBehavior<TRequest, TResponse>(IEnumerable<IValidator<TRequest>> validators)
    : IPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    public async Task<TResponse> Handle(TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken cancellationToken)
    {
        if (!validators.Any())
            return await next();

        var context = new ValidationContext<TRequest>(request);
        var results = await Task.WhenAll(validators.Select(v => v.ValidateAsync(context, cancellationToken)));

        var errors = results
            .SelectMany(r => r.Errors)
            .Where(f => f is not null)
            .GroupBy(f => f.PropertyName, f => f.ErrorMessage)
            .ToDictionary(g => g.Key, g => g.Distinct().ToArray());

        if (errors.Count > 0)
            throw new RequestValidationException(errors);

        return await next();
    }
}

/// <summary>
/// Komutlar başarıyla işlendiğinde değişiklikleri tek bir transaction ile kaydeder.
/// Handler'lar SaveChanges çağırmaz; böylece her komut atomik olur.
/// </summary>
internal sealed class UnitOfWorkBehavior<TRequest, TResponse>(IUnitOfWork unitOfWork)
    : IPipelineBehavior<TRequest, TResponse>
    where TRequest : notnull
{
    public async Task<TResponse> Handle(TRequest request, RequestHandlerDelegate<TResponse> next, CancellationToken cancellationToken)
    {
        if (request is not IBaseCommand)
            return await next();

        var response = await next();
        await unitOfWork.SaveChangesAsync(cancellationToken);
        return response;
    }
}
