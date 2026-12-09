using Microsoft.AspNetCore.Authorization;
using StokYonetim.Api.Infrastructure;
using Microsoft.AspNetCore.Mvc;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Application.Features.Categories;
using StokYonetim.Application.Features.Products;
using StokYonetim.Application.Features.Warehouses;
using StokYonetim.Domain.Products;

namespace StokYonetim.Api.Controllers;

public sealed record IdResponse(Guid Id);

/// <summary>Ürün kategorileri.</summary>
[ApiController]
[Route("api/categories")]
[Produces("application/json")]
public sealed class CategoriesController(ISender sender) : ControllerBase
{
    /// <summary>Kategorileri listeler.</summary>
    [HttpGet]
    public Task<IReadOnlyList<CategoryDto>> GetAll([FromQuery] string? search, CancellationToken ct) =>
        sender.Send(new GetCategoriesQuery(search), ct);

    [HttpGet("{id:guid}")]
    public Task<CategoryDto> GetById(Guid id, CancellationToken ct) => sender.Send(new GetCategoryByIdQuery(id), ct);

    /// <summary>Yeni kategori oluşturur.</summary>
    [HttpPost]
    [ProducesResponseType<IdResponse>(StatusCodes.Status201Created)]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> Create(CreateCategoryCommand command, CancellationToken ct)
    {
        var id = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id }, new IdResponse(id));
    }

    [HttpPut("{id:guid}")]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> Update(Guid id, UpdateCategoryRequest request, CancellationToken ct)
    {
        await sender.Send(new UpdateCategoryCommand(id, request.Name, request.Description, request.ParentId), ct);
        return NoContent();
    }

    /// <summary>Kategoriyi siler (soft delete). Alt kategorisi veya ürünü olan kategori silinemez.</summary>
    [HttpDelete("{id:guid}")]
    [Authorize(Policy = Policies.Approve)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await sender.Send(new DeleteCategoryCommand(id), ct);
        return NoContent();
    }
}

public sealed record UpdateCategoryRequest(string Name, string? Description, Guid? ParentId);

/// <summary>Ürün kartları.</summary>
[ApiController]
[Route("api/products")]
[Produces("application/json")]
public sealed class ProductsController(ISender sender) : ControllerBase
{
    /// <summary>Ürünleri sayfalı listeler. Arama; ad, SKU ve barkod üzerinde yapılır.</summary>
    [HttpGet]
    public Task<PagedResult<ProductListItemDto>> GetAll([FromQuery] GetProductsQuery query, CancellationToken ct) =>
        sender.Send(query, ct);

    /// <summary>Ürün detayı ve depo bazında stok durumu.</summary>
    [HttpGet("{id:guid}")]
    public Task<ProductDetailDto> GetById(Guid id, CancellationToken ct) => sender.Send(new GetProductByIdQuery(id), ct);

    [HttpPost]
    [ProducesResponseType<IdResponse>(StatusCodes.Status201Created)]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> Create(CreateProductCommand command, CancellationToken ct)
    {
        var id = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id }, new IdResponse(id));
    }

    /// <summary>Ürün bilgilerini günceller. Stok kodu (SKU) değiştirilemez.</summary>
    [HttpPut("{id:guid}")]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> Update(Guid id, UpdateProductRequest request, CancellationToken ct)
    {
        await sender.Send(new UpdateProductCommand(id, request.Name, request.Description, request.Barcode,
            request.CategoryId, request.Unit, request.VatRate, request.MinimumStockLevel), ct);
        return NoContent();
    }

    [HttpPost("{id:guid}/activate")]
    [Authorize(Policy = Policies.Approve)]
    public async Task<IActionResult> Activate(Guid id, CancellationToken ct)
    {
        await sender.Send(new SetProductStatusCommand(id, true), ct);
        return NoContent();
    }

    [HttpPost("{id:guid}/deactivate")]
    [Authorize(Policy = Policies.Approve)]
    public async Task<IActionResult> Deactivate(Guid id, CancellationToken ct)
    {
        await sender.Send(new SetProductStatusCommand(id, false), ct);
        return NoContent();
    }

    /// <summary>Ürünü siler (soft delete). Stoğu olan ürün silinemez.</summary>
    [HttpDelete("{id:guid}")]
    [Authorize(Policy = Policies.Approve)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await sender.Send(new DeleteProductCommand(id), ct);
        return NoContent();
    }
}

public sealed record UpdateProductRequest(
    string Name,
    string? Description,
    string? Barcode,
    Guid CategoryId,
    UnitOfMeasure Unit,
    decimal VatRate,
    decimal MinimumStockLevel);

/// <summary>Depolar.</summary>
[ApiController]
[Route("api/warehouses")]
[Produces("application/json")]
public sealed class WarehousesController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<WarehouseDto>> GetAll([FromQuery] bool includeInactive = true, CancellationToken ct = default) =>
        sender.Send(new GetWarehousesQuery(includeInactive), ct);

    [HttpGet("{id:guid}")]
    public Task<WarehouseDto> GetById(Guid id, CancellationToken ct) => sender.Send(new GetWarehouseByIdQuery(id), ct);

    [HttpPost]
    [ProducesResponseType<IdResponse>(StatusCodes.Status201Created)]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> Create(CreateWarehouseCommand command, CancellationToken ct)
    {
        var id = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id }, new IdResponse(id));
    }

    /// <summary>Depo bilgilerini günceller. Depo kodu değiştirilemez.</summary>
    [HttpPut("{id:guid}")]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> Update(Guid id, UpdateWarehouseRequest request, CancellationToken ct)
    {
        await sender.Send(new UpdateWarehouseCommand(id, request.Name, request.Address), ct);
        return NoContent();
    }

    [HttpPost("{id:guid}/activate")]
    [Authorize(Policy = Policies.Approve)]
    public async Task<IActionResult> Activate(Guid id, CancellationToken ct)
    {
        await sender.Send(new SetWarehouseStatusCommand(id, true), ct);
        return NoContent();
    }

    [HttpPost("{id:guid}/deactivate")]
    [Authorize(Policy = Policies.Approve)]
    public async Task<IActionResult> Deactivate(Guid id, CancellationToken ct)
    {
        await sender.Send(new SetWarehouseStatusCommand(id, false), ct);
        return NoContent();
    }

    /// <summary>Depoyu siler (soft delete). İçinde stok bulunan depo silinemez.</summary>
    [HttpDelete("{id:guid}")]
    [Authorize(Policy = Policies.Approve)]
    public async Task<IActionResult> Delete(Guid id, CancellationToken ct)
    {
        await sender.Send(new DeleteWarehouseCommand(id), ct);
        return NoContent();
    }
}

public sealed record UpdateWarehouseRequest(string Name, string? Address);
