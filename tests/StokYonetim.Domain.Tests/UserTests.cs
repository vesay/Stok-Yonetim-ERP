using StokYonetim.Domain.Common;
using StokYonetim.Domain.Users;

namespace StokYonetim.Domain.Tests;

public class UserTests
{
    private static User NewUser() => User.Create(" Ali.Veli ", "Ali Veli", UserRole.Operator, "hash");

    [Fact]
    public void User_name_is_normalized_and_new_user_must_change_password()
    {
        var user = NewUser();
        user.UserName.Should().Be("ali.veli");
        user.MustChangePassword.Should().BeTrue();
        user.IsActive.Should().BeTrue();
    }

    [Theory]
    [InlineData("ab")]
    [InlineData("ali veli")]
    [InlineData("çağrı")]
    public void Invalid_user_names_are_rejected(string name) =>
        FluentActions.Invoking(() => User.Create(name, "x", UserRole.Viewer, "hash"))
            .Should().Throw<DomainException>().Which.Code.Should().Be(UserErrors.InvalidUserName);

    [Fact]
    public void Five_failed_logins_lock_the_account_for_five_minutes()
    {
        var user = NewUser();
        for (var i = 0; i < User.MaxFailedAttempts; i++)
            user.RecordFailedLogin(TestData.Now);

        user.IsLockedOut(TestData.Now).Should().BeTrue();
        user.IsLockedOut(TestData.Now + User.LockoutDuration + TimeSpan.FromSeconds(1)).Should().BeFalse();
    }

    [Fact]
    public void Successful_login_and_password_change_reset_lockout()
    {
        var user = NewUser();
        user.RecordFailedLogin(TestData.Now);
        user.RecordSuccessfulLogin(TestData.Now);
        user.FailedLoginCount.Should().Be(0);
        user.LastLoginAtUtc.Should().Be(TestData.Now);

        user.SetPasswordHash("new-hash", mustChangePassword: false);
        user.MustChangePassword.Should().BeFalse();
    }
}
