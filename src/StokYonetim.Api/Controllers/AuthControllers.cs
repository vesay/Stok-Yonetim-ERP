using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using StokYonetim.Api.Infrastructure;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Features.Users;
using StokYonetim.Domain.Users;

namespace StokYonetim.Api.Controllers;

/// <summary>Oturum açma ve kullanıcının kendi hesabı.</summary>
[ApiController]
[Route("api/auth")]
[Produces("application/json")]
public sealed class AuthController(ISender sender) : ControllerBase
{
    /// <summary>Kullanıcı adı ve şifre ile giriş; JWT erişim token'ı döner. 5 hatalı denemede hesap 5 dk kilitlenir.</summary>
    [HttpPost("login")]
    [AllowAnonymous]
    [EnableRateLimiting(RateLimitSetup.LoginPolicy)]
    public Task<LoginResult> Login(LoginCommand command, CancellationToken ct) => sender.Send(command, ct);

    /// <summary>Oturumdaki kullanıcının bilgileri.</summary>
    [HttpGet("me")]
    public Task<UserDto> Me(CancellationToken ct) => sender.Send(new GetCurrentUserQuery(), ct);

    /// <summary>Şifreyi değiştirir; yeni bir token döner.</summary>
    [HttpPost("change-password")]
    public Task<LoginResult> ChangePassword(ChangePasswordCommand command, CancellationToken ct) => sender.Send(command, ct);
}

/// <summary>Kullanıcı yönetimi (yalnızca Admin).</summary>
[ApiController]
[Route("api/users")]
[Produces("application/json")]
[Authorize(Policy = Policies.Admin)]
public sealed class UsersController(ISender sender) : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<UserDto>> GetAll(CancellationToken ct) => sender.Send(new GetUsersQuery(), ct);

    [HttpPost]
    [ProducesResponseType<IdResponse>(StatusCodes.Status201Created)]
    public async Task<IActionResult> Create(CreateUserCommand command, CancellationToken ct)
    {
        var id = await sender.Send(command, ct);
        return Created($"/api/users/{id}", new IdResponse(id));
    }

    [HttpPut("{id:guid}")]
    public async Task<IActionResult> Update(Guid id, UpdateUserRequest request, CancellationToken ct)
    {
        await sender.Send(new UpdateUserCommand(id, request.FullName, request.Role, request.IsActive), ct);
        return NoContent();
    }

    /// <summary>Şifreyi sıfırlar; kullanıcı ilk girişte değiştirmek zorundadır.</summary>
    [HttpPost("{id:guid}/reset-password")]
    public async Task<IActionResult> ResetPassword(Guid id, ResetPasswordRequest request, CancellationToken ct)
    {
        await sender.Send(new ResetUserPasswordCommand(id, request.NewPassword), ct);
        return NoContent();
    }
}

public sealed record UpdateUserRequest(string FullName, UserRole Role, bool IsActive);
public sealed record ResetPasswordRequest(string NewPassword);
