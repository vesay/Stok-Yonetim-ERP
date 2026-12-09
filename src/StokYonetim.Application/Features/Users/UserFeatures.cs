using FluentValidation;
using Microsoft.EntityFrameworkCore;
using StokYonetim.Application.Abstractions;
using StokYonetim.Application.Abstractions.Messaging;
using StokYonetim.Application.Common;
using StokYonetim.Domain.Common;
using StokYonetim.Domain.Users;

namespace StokYonetim.Application.Features.Users;

public sealed record UserDto(
    Guid Id, string UserName, string FullName, UserRole Role, bool IsActive,
    bool MustChangePassword, DateTime? LastLoginAtUtc, DateTime CreatedAtUtc);

internal static class UserMapping
{
    public static UserDto ToDto(this User u) =>
        new(u.Id, u.UserName, u.FullName, u.Role, u.IsActive, u.MustChangePassword, u.LastLoginAtUtc, u.CreatedAtUtc);
}

internal static class PasswordRules
{
    public const int MinLength = 8;

    public static IRuleBuilderOptions<T, string> StrongPassword<T>(this IRuleBuilder<T, string> rule) => rule
        .NotEmpty().WithName("Şifre")
        .MinimumLength(MinLength).WithMessage($"Şifre en az {MinLength} karakter olmalıdır.")
        .MaximumLength(128)
        .Must(p => p.Any(char.IsLetter) && p.Any(char.IsDigit)).WithMessage("Şifre en az bir harf ve bir rakam içermelidir.");
}

// =============== Giriş ===============

public sealed record LoginResult(string Token, DateTime ExpiresAtUtc, UserDto User);

public sealed record LoginCommand(string UserName, string Password) : ICommand<LoginResult>;

internal sealed class LoginValidator : AbstractValidator<LoginCommand>
{
    public LoginValidator()
    {
        RuleFor(x => x.UserName).NotEmpty().WithName("Kullanıcı adı");
        RuleFor(x => x.Password).NotEmpty().WithName("Şifre");
    }
}

internal sealed class LoginHandler(
    IUserRepository users,
    IPasswordHasher hasher,
    ITokenService tokens,
    IUnitOfWork unitOfWork,
    TimeProvider timeProvider) : ICommandHandler<LoginCommand, LoginResult>
{
    private const string InvalidCredentials = "Kullanıcı adı veya şifre hatalı.";

    public async Task<LoginResult> Handle(LoginCommand command, CancellationToken cancellationToken)
    {
        var now = timeProvider.GetUtcNow().UtcDateTime;
        var userName = command.UserName.Trim().ToLowerInvariant();
        var user = await users.GetByUserNameAsync(userName, cancellationToken);

        if (user is null)
        {
            hasher.Hash(command.Password); // Zamanlama farkıyla kullanıcı adı tahminini zorlaştır.
            throw new AuthenticationFailedException(InvalidCredentials);
        }

        if (user.IsLockedOut(now))
            throw new AuthenticationFailedException(
                $"Çok fazla hatalı deneme. Hesap {user.LockoutEndUtc!.Value.ToLocalTime():HH:mm} saatine kadar kilitli.");

        if (!hasher.Verify(user.PasswordHash, command.Password))
        {
            user.RecordFailedLogin(now);
            await unitOfWork.SaveChangesAsync(cancellationToken); // Hata fırlatılsa da sayaç kaydedilmeli.
            throw new AuthenticationFailedException(InvalidCredentials);
        }

        if (!user.IsActive)
            throw new AuthenticationFailedException("Hesabınız pasif durumda. Yöneticinizle görüşün.");

        user.RecordSuccessfulLogin(now);
        var (token, expires) = tokens.CreateToken(user);
        return new LoginResult(token, expires, user.ToDto());
    }
}

// =============== Oturumdaki kullanıcı ===============

public sealed record GetCurrentUserQuery : IQuery<UserDto>;

internal sealed class GetCurrentUserHandler(ICurrentUser currentUser, IUserRepository users) : IQueryHandler<GetCurrentUserQuery, UserDto>
{
    public async Task<UserDto> Handle(GetCurrentUserQuery query, CancellationToken cancellationToken)
    {
        var id = currentUser.UserId ?? throw new AuthenticationFailedException("Oturum bulunamadı.");
        var user = await users.GetByIdAsync(id, cancellationToken) ?? throw new NotFoundException("Kullanıcı", id);
        return user.ToDto();
    }
}

/// <summary>Şifreyi değiştirir ve "şifre değiştirme zorunlu" kısıtı kalkmış yeni bir token döner.</summary>
public sealed record ChangePasswordCommand(string CurrentPassword, string NewPassword) : ICommand<LoginResult>;

internal sealed class ChangePasswordValidator : AbstractValidator<ChangePasswordCommand>
{
    public ChangePasswordValidator()
    {
        RuleFor(x => x.CurrentPassword).NotEmpty().WithName("Mevcut şifre");
        RuleFor(x => x.NewPassword).StrongPassword()
            .NotEqual(x => x.CurrentPassword).WithMessage("Yeni şifre mevcut şifreyle aynı olamaz.");
    }
}

internal sealed class ChangePasswordHandler(ICurrentUser currentUser, IUserRepository users, IPasswordHasher hasher, ITokenService tokens)
    : ICommandHandler<ChangePasswordCommand, LoginResult>
{
    public async Task<LoginResult> Handle(ChangePasswordCommand command, CancellationToken cancellationToken)
    {
        var id = currentUser.UserId ?? throw new AuthenticationFailedException("Oturum bulunamadı.");
        var user = await users.GetByIdAsync(id, cancellationToken) ?? throw new NotFoundException("Kullanıcı", id);

        if (!hasher.Verify(user.PasswordHash, command.CurrentPassword))
            throw new DomainException(UserErrors.InvalidPassword, "Mevcut şifre hatalı.");

        user.SetPasswordHash(hasher.Hash(command.NewPassword), mustChangePassword: false);
        var (token, expires) = tokens.CreateToken(user);
        return new LoginResult(token, expires, user.ToDto());
    }
}

// =============== Kullanıcı yönetimi (Admin) ===============

public sealed record GetUsersQuery : IQuery<IReadOnlyList<UserDto>>;

internal sealed class GetUsersHandler(IReadDbContext db) : IQueryHandler<GetUsersQuery, IReadOnlyList<UserDto>>
{
    public async Task<IReadOnlyList<UserDto>> Handle(GetUsersQuery query, CancellationToken cancellationToken) =>
        (await db.Users.OrderBy(u => u.UserName).ToListAsync(cancellationToken)).Select(u => u.ToDto()).ToList();
}

public sealed record CreateUserCommand(string UserName, string FullName, UserRole Role, string Password) : ICommand<Guid>;

internal sealed class CreateUserValidator : AbstractValidator<CreateUserCommand>
{
    public CreateUserValidator()
    {
        RuleFor(x => x.UserName).NotEmpty().MaximumLength(User.UserNameMaxLength).WithName("Kullanıcı adı");
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(User.FullNameMaxLength).WithName("Ad soyad");
        RuleFor(x => x.Role).IsInEnum().WithName("Rol");
        RuleFor(x => x.Password).StrongPassword();
    }
}

internal sealed class CreateUserHandler(IUserRepository users, IPasswordHasher hasher) : ICommandHandler<CreateUserCommand, Guid>
{
    public async Task<Guid> Handle(CreateUserCommand command, CancellationToken cancellationToken)
    {
        var userName = User.NormalizeUserName(command.UserName);
        if (await users.GetByUserNameAsync(userName, cancellationToken) is not null)
            throw new ConflictException($"'{userName}' kullanıcı adı zaten kullanılıyor.");

        // Yönetici tarafından belirlenen ilk şifre, kullanıcı tarafından ilk girişte değiştirilmelidir.
        var user = User.Create(userName, command.FullName, command.Role, hasher.Hash(command.Password), mustChangePassword: true);
        users.Add(user);
        return user.Id;
    }
}

public sealed record UpdateUserCommand(Guid Id, string FullName, UserRole Role, bool IsActive) : ICommand;

internal sealed class UpdateUserValidator : AbstractValidator<UpdateUserCommand>
{
    public UpdateUserValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.FullName).NotEmpty().MaximumLength(User.FullNameMaxLength).WithName("Ad soyad");
        RuleFor(x => x.Role).IsInEnum().WithName("Rol");
    }
}

internal sealed class UpdateUserHandler(IUserRepository users) : ICommandHandler<UpdateUserCommand>
{
    public async Task<Unit> Handle(UpdateUserCommand command, CancellationToken cancellationToken)
    {
        var user = await users.GetByIdAsync(command.Id, cancellationToken) ?? throw new NotFoundException("Kullanıcı", command.Id);

        var losesAdmin = user is { Role: UserRole.Admin, IsActive: true } && (command.Role != UserRole.Admin || !command.IsActive);
        if (losesAdmin && await users.CountActiveAdminsAsync(cancellationToken) <= 1)
            throw new DomainException(UserErrors.LastAdmin, "Sistemdeki son aktif yönetici (Admin) kaldırılamaz veya pasife alınamaz.");

        user.Update(command.FullName, command.Role);
        if (command.IsActive) user.Activate(); else user.Deactivate();
        return Unit.Value;
    }
}

public sealed record ResetUserPasswordCommand(Guid Id, string NewPassword) : ICommand;

internal sealed class ResetUserPasswordValidator : AbstractValidator<ResetUserPasswordCommand>
{
    public ResetUserPasswordValidator()
    {
        RuleFor(x => x.Id).NotEmpty();
        RuleFor(x => x.NewPassword).StrongPassword();
    }
}

internal sealed class ResetUserPasswordHandler(IUserRepository users, IPasswordHasher hasher) : ICommandHandler<ResetUserPasswordCommand>
{
    public async Task<Unit> Handle(ResetUserPasswordCommand command, CancellationToken cancellationToken)
    {
        var user = await users.GetByIdAsync(command.Id, cancellationToken) ?? throw new NotFoundException("Kullanıcı", command.Id);
        user.SetPasswordHash(hasher.Hash(command.NewPassword), mustChangePassword: true);
        return Unit.Value;
    }
}
