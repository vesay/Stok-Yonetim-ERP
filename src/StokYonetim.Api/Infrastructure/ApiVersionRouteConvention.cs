using Microsoft.AspNetCore.Mvc.ApplicationModels;

namespace StokYonetim.Api.Infrastructure;

/// <summary>
/// API sürümleme: "api/..." ile başlayan her controller rotasına "api/v1/..." eşdeğerini ekler.
/// Mevcut istemciler bozulmadan çalışmaya devam eder; yeni istemciler sürümlü adresi kullanabilir.
/// İleride kırıcı bir değişiklik gerektiğinde v2 controller'ları ayrı rotayla eklenir.
/// </summary>
internal sealed class ApiVersionRouteConvention : IApplicationModelConvention
{
    public const string CurrentVersion = "v1";

    public void Apply(ApplicationModel application)
    {
        foreach (var controller in application.Controllers)
        {
            var routed = controller.Selectors.Where(s => s.AttributeRouteModel?.Template?.StartsWith("api/") == true).ToList();
            foreach (var selector in routed)
            {
                var template = selector.AttributeRouteModel!.Template!;
                if (template.StartsWith($"api/{CurrentVersion}/"))
                    continue;

                controller.Selectors.Add(new SelectorModel
                {
                    AttributeRouteModel = new AttributeRouteModel
                    {
                        Template = $"api/{CurrentVersion}/" + template["api/".Length..],
                        Name = null
                    }
                });
            }
        }
    }
}
