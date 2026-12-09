using System.Reflection;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.OpenApi.Models;
using StokYonetim.Api.Infrastructure;
using StokYonetim.Application;
using StokYonetim.Application.Abstractions;
using StokYonetim.Infrastructure;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

builder.AddSerilogLogging();

builder.Services
    .AddApplication()
    .AddInfrastructure(config);

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ICurrentUser, HttpCurrentUser>();

builder.Services.AddJwtAuth(config, builder.Environment);
builder.Services.AddApiRateLimiting(config);

builder.Services.AddExceptionHandler<GlobalExceptionHandler>();
builder.Services.AddProblemDetails();

builder.Services
    .AddControllers(o => o.Conventions.Add(new ApiVersionRouteConvention()))
    .AddJsonOptions(o => o.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));

// CORS: yalnızca frontend API'den farklı bir adreste yayınlanıyorsa gerekir (Cors:AllowedOrigins).
var allowedOrigins = config.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
if (allowedOrigins.Length > 0)
    builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod()));

// Ters proxy (nginx, IIS, Azure vb.) arkasında gerçek istemci IP'si ve şema (https) bilgisini al.
builder.Services.Configure<ForwardedHeadersOptions>(o =>
{
    o.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
    o.KnownNetworks.Clear();
    o.KnownProxies.Clear();
});

builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(options =>
{
    options.SwaggerDoc("v1", new()
    {
        Title = "Stok Yönetim API",
        Version = "v1",
        Description = "Clean Architecture + DDD + CQRS ile geliştirilmiş ERP / Stok Yönetim sistemi. " +
                      "Uç noktalar hem /api/... hem /api/v1/... adresinden erişilebilir."
    });

    var bearer = new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "POST /api/auth/login ile alınan token'ı girin.",
        Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
    };
    options.AddSecurityDefinition("Bearer", bearer);
    options.AddSecurityRequirement(new OpenApiSecurityRequirement { [bearer] = [] });

    var xmlPath = Path.Combine(AppContext.BaseDirectory, $"{Assembly.GetExecutingAssembly().GetName().Name}.xml");
    if (File.Exists(xmlPath))
        options.IncludeXmlComments(xmlPath);
});

builder.Services.AddHealthChecks().AddInfrastructureChecks();

var app = builder.Build();

app.UseForwardedHeaders();
app.UseRequestLogging();
app.UseExceptionHandler();

if (!app.Environment.IsDevelopment())
    app.UseHsts();
if (config.GetValue("Https:Redirect", false))
    app.UseHttpsRedirection();

app.Use(async (context, next) =>
{
    var headers = context.Response.Headers;
    headers.XContentTypeOptions = "nosniff";
    headers.XFrameOptions = "DENY";
    headers["Referrer-Policy"] = "no-referrer";
    await next();
});

// Swagger: Development'ta varsayılan açık; diğer ortamlarda Swagger:Enabled=true ile açılır.
if (config.GetValue("Swagger:Enabled", app.Environment.IsDevelopment()))
{
    app.UseSwagger();
    app.UseSwaggerUI(o => o.DocumentTitle = "Stok Yönetim API");
}

// Derlenmiş frontend (wwwroot) varsa API ile aynı adresten sunulur: tek sunucu, CORS gerekmez.
app.UseDefaultFiles();
app.UseStaticFiles();

if (allowedOrigins.Length > 0)
    app.UseCors();

app.UseAuthentication();
app.UsePasswordChangeGate();
app.UseRateLimiter();
app.UseAuthorization();

app.MapControllers();
app.MapHealthChecks("/health", new HealthCheckOptions { ResponseWriter = HealthResponseWriter.WriteAsync })
    .AllowAnonymous()
    .DisableRateLimiting();

// Bilinmeyen API adresleri her zaman 404 döner (SPA'ya düşmez).
app.MapFallback("/api/{**path}", () => Results.Problem(statusCode: StatusCodes.Status404NotFound, title: "Uç nokta bulunamadı"))
    .AllowAnonymous();

// SPA yönlendirmesi: /api dışındaki bilinmeyen adresler index.html'e düşer (React Router).
if (File.Exists(Path.Combine(app.Environment.WebRootPath ?? "wwwroot", "index.html")))
    app.MapFallbackToFile("{*path:nonfile}", "index.html").AllowAnonymous();

// Bulunamayan statik dosyalar (örn. eski bir JS paketi) 404 döner, giriş istemez.
app.MapFallback("{**path}", () => Results.NotFound()).AllowAnonymous();

await app.Services.InitializeDatabaseAsync();

app.Run();

/// <summary>Entegrasyon testlerinde WebApplicationFactory için erişilebilir.</summary>
public partial class Program;
