using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using StokYonetim.Application.Common;
using StokYonetim.Domain.Common;

namespace StokYonetim.Api.Infrastructure;

/// <summary>
/// Uygulama hatalarını RFC 7807 ProblemDetails formatına çevirir.
/// 400: doğrulama, 404: bulunamadı, 409: çakışma, 422: iş kuralı ihlali, 500: beklenmeyen hata.
/// </summary>
internal sealed class GlobalExceptionHandler(
    IProblemDetailsService problemDetailsService,
    ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext httpContext, Exception exception, CancellationToken cancellationToken)
    {
        var problem = exception switch
        {
            RequestValidationException ex => new ValidationProblemDetails(ex.Errors)
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Doğrulama hatası",
                Detail = ex.Message
            },
            AuthenticationFailedException ex => Create(StatusCodes.Status401Unauthorized, "Kimlik doğrulama başarısız", ex.Message),
            NotFoundException ex => Create(StatusCodes.Status404NotFound, "Kayıt bulunamadı", ex.Message),
            ConflictException ex => Create(StatusCodes.Status409Conflict, "Çakışma", ex.Message),
            DomainException ex => Create(StatusCodes.Status422UnprocessableEntity, "İş kuralı ihlali", ex.Message, ex.Code),
            DbUpdateConcurrencyException => Create(StatusCodes.Status409Conflict, "Eşzamanlılık çakışması",
                "Kayıt başka bir işlem tarafından değiştirildi. Lütfen tekrar deneyin."),
            DbUpdateException { InnerException: SqliteException { SqliteErrorCode: 19 } } => Create(
                StatusCodes.Status409Conflict, "Çakışma", "Kayıt, benzersizlik veya ilişki kuralını ihlal ediyor."),
            _ => null
        };

        if (problem is null)
        {
            logger.LogError(exception, "Beklenmeyen hata: {Path}", httpContext.Request.Path);
            problem = Create(StatusCodes.Status500InternalServerError, "Sunucu hatası", "Beklenmeyen bir hata oluştu.");
        }

        httpContext.Response.StatusCode = problem.Status!.Value;
        return await problemDetailsService.TryWriteAsync(new ProblemDetailsContext
        {
            HttpContext = httpContext,
            ProblemDetails = problem,
            Exception = exception
        });
    }

    private static ProblemDetails Create(int status, string title, string detail, string? code = null)
    {
        var problem = new ProblemDetails { Status = status, Title = title, Detail = detail };
        if (code is not null)
            problem.Extensions["code"] = code;
        return problem;
    }
}
