using Microsoft.AspNetCore.Authorization;
using StokYonetim.Api.Infrastructure;
using Microsoft.AspNetCore.Mvc;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Application.Features.Alerts;
using StokYonetim.Application.Features.Stock;
using StokYonetim.Application.Features.StockDocuments;

namespace StokYonetim.Api.Controllers;

/// <summary>
/// Stok fişleri (Giriş, Çıkış, Transfer, Sayım). Fişler taslak olarak oluşturulur,
/// onaylanınca stoka yansır; onaylı fiş iptal edilirse ters kayıt atılır.
/// </summary>
[ApiController]
[Route("api/stock-documents")]
[Produces("application/json")]
public sealed class StockDocumentsController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<PagedResult<StockDocumentListItemDto>> GetAll([FromQuery] GetStockDocumentsQuery query, CancellationToken ct) =>
        sender.Send(query, ct);

    [HttpGet("{id:guid}")]
    public Task<StockDocumentDto> GetById(Guid id, CancellationToken ct) => sender.Send(new GetStockDocumentByIdQuery(id), ct);

    /// <summary>Taslak fiş oluşturur (satırlarla birlikte veya boş).</summary>
    [HttpPost]
    [ProducesResponseType<IdResponse>(StatusCodes.Status201Created)]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> Create(CreateStockDocumentCommand command, CancellationToken ct)
    {
        var id = await sender.Send(command, ct);
        return CreatedAtAction(nameof(GetById), new { id }, new IdResponse(id));
    }

    /// <summary>Taslak fişin tarih ve açıklamasını günceller.</summary>
    [HttpPut("{id:guid}")]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> Update(Guid id, UpdateStockDocumentRequest request, CancellationToken ct)
    {
        await sender.Send(new UpdateStockDocumentCommand(id, request.DocumentDate, request.Description), ct);
        return NoContent();
    }

    [HttpPost("{id:guid}/lines")]
    [ProducesResponseType<IdResponse>(StatusCodes.Status201Created)]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> AddLine(Guid id, StockDocumentLineRequest request, CancellationToken ct)
    {
        var lineId = await sender.Send(new AddStockDocumentLineCommand(id, request.ProductId, request.Quantity, request.UnitCost), ct);
        return CreatedAtAction(nameof(GetById), new { id }, new IdResponse(lineId));
    }

    [HttpPut("{id:guid}/lines/{lineId:guid}")]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> UpdateLine(Guid id, Guid lineId, UpdateStockDocumentLineRequest request, CancellationToken ct)
    {
        await sender.Send(new UpdateStockDocumentLineCommand(id, lineId, request.Quantity, request.UnitCost), ct);
        return NoContent();
    }

    [HttpDelete("{id:guid}/lines/{lineId:guid}")]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> RemoveLine(Guid id, Guid lineId, CancellationToken ct)
    {
        await sender.Send(new RemoveStockDocumentLineCommand(id, lineId), ct);
        return NoContent();
    }

    /// <summary>Fişi onaylar ve stok bakiyelerine yansıtır.</summary>
    [HttpPost("{id:guid}/approve")]
    [Authorize(Policy = Policies.Approve)]
    public async Task<StockDocumentDto> Approve(Guid id, CancellationToken ct)
    {
        await sender.Send(new ApproveStockDocumentCommand(id), ct);
        return await sender.Send(new GetStockDocumentByIdQuery(id), ct);
    }

    /// <summary>Fişi iptal eder. Onaylı fişlerde stok hareketleri ters kayıtla geri alınır.</summary>
    [HttpPost("{id:guid}/cancel")]
    [Authorize(Policy = Policies.Approve)]
    public async Task<StockDocumentDto> Cancel(Guid id, CancelStockDocumentRequest request, CancellationToken ct)
    {
        await sender.Send(new CancelStockDocumentCommand(id, request.Reason), ct);
        return await sender.Send(new GetStockDocumentByIdQuery(id), ct);
    }
}

public sealed record UpdateStockDocumentRequest(DateTime DocumentDate, string? Description);
public sealed record StockDocumentLineRequest(Guid ProductId, decimal Quantity, decimal? UnitCost);
public sealed record UpdateStockDocumentLineRequest(decimal Quantity, decimal? UnitCost);
public sealed record CancelStockDocumentRequest(string Reason);

/// <summary>Stok durumu ve hareket raporları.</summary>
[ApiController]
[Route("api/stock")]
[Produces("application/json")]
public sealed class StockController(ISender sender) : ControllerBase
{
    /// <summary>Ürün × depo bazında anlık stok, ağırlıklı ortalama maliyet ve stok değeri.</summary>
    [HttpGet("balances")]
    public Task<StockBalanceReportDto> GetBalances([FromQuery] GetStockBalancesQuery query, CancellationToken ct) =>
        sender.Send(query, ct);

    /// <summary>Toplam stok değeri, depo bazında özet ve kritik seviyedeki bakiye sayısı.</summary>
    [HttpGet("summary")]
    public Task<StockSummaryDto> GetSummary(CancellationToken ct) => sender.Send(new GetStockSummaryQuery(), ct);

    /// <summary>Stok hareketleri (stok kartı ekstresi).</summary>
    [HttpGet("movements")]
    public Task<PagedResult<StockMovementDto>> GetMovements([FromQuery] GetStockMovementsQuery query, CancellationToken ct) =>
        sender.Send(query, ct);
}

/// <summary>Kritik stok uyarıları.</summary>
[ApiController]
[Route("api/stock-alerts")]
[Produces("application/json")]
public sealed class StockAlertsController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<PagedResult<StockAlertDto>> GetAll([FromQuery] GetStockAlertsQuery query, CancellationToken ct) =>
        sender.Send(query, ct);

    /// <summary>Uyarıyı görüldü olarak işaretler.</summary>
    [HttpPost("{id:guid}/acknowledge")]
    [Authorize(Policy = Policies.Edit)]
    public async Task<IActionResult> Acknowledge(Guid id, CancellationToken ct)
    {
        await sender.Send(new AcknowledgeStockAlertCommand(id), ct);
        return NoContent();
    }
}
